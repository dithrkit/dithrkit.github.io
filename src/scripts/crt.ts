/** How far the picture bends: 0 is flat. The monitor's case is cut along the same curve. */
const CURVE = 0.022;

/**
 * The place in the flat picture of a place on the bent screen. Both run from -1 to 1, and what is
 * past either is behind the frame.
 */
export function bend(x: number, y: number): [number, number] {
    return [x * (1 + CURVE * y * y), y * (1 + CURVE * x * x)];
}

/** The place on the bent screen where a place of the flat picture shows: `bend` the other way. */
export function unbend(x: number, y: number): [number, number] {
    let [u, v] = [x, y];
    for (let i = 0; i < 3; i++) [u, v] = [x / (1 + CURVE * v * v), y / (1 + CURVE * u * u)];
    return [u, v];
}

const VERTEX = `
attribute vec2 corner;
varying vec2 at;
void main() {
    at = corner;
    gl_Position = vec4(corner, 0, 1);
}`;

/**
 * What the shaders of the game and of the arcade's own screen share. `sharp` reads a picture so
 * that the middle of a pixel fills it, but for one screen pixel at its edges, which blends.
 * `tube` puts the lines on a color, and darkens it to the edges of the glass.
 */
export const GLASS = `
precision highp float;
varying vec2 at;
uniform sampler2D picture;
uniform vec2 size; // of the screen, in its own pixels
uniform vec2 pixels; // of the picture
uniform float lines; // on all of the glass, or 0 for none
vec2 bent() { return at * (1. + ${CURVE} * at.yx * at.yx); }
vec4 sharp(vec2 place, vec2 dots) {
    vec2 off = fract(place) - .5;
    vec2 blend = max(abs(off) - .5 + .5 * pixels / dots, 0.) * dots / pixels;
    return texture2D(picture, (floor(place) + .5 + sign(off) * blend) / pixels);
}
vec3 tube(vec3 color, vec2 bent) {
    // The lines thin out where they are too close to show evenly, and where the picture is
    // bright, as on a real one
    float line = .5 + .5 * cos((bent.y * .5 + .5) * lines * 6.2831853);
    float depth = .4 * step(1., lines) * smoothstep(1.4, 3.2, size.y / max(lines, 1.));
    depth *= 1. - .5 * dot(color, vec3(.3, .6, .1));
    color *= (1. - depth * line) / (1. - depth * .5); // as bright, on average, as without them
    vec2 edge = 1. - bent * bent;
    return color * mix(.7, 1., smoothstep(0., .35, sqrt(max(edge.x * edge.y, 0.))));
}`;

const FRAGMENT = `${GLASS}
uniform vec2 part; // of the glass that the game has, from 0 to 1
void main() {
    vec2 bent = bent();
    vec2 place = bent / part;
    vec3 color = sharp((place * .5 + .5) * pixels, size * part).rgb;
    color *= step(max(abs(place.x), abs(place.y)), 1.);
    gl_FragColor = vec4(tube(color, bent) * step(max(abs(bent.x), abs(bent.y)), 1.), 1);
}`;

interface Player extends Window {
    __dithrReady?: boolean;
    __dithrFramebufferWidth?: number;
    __dithrFramebufferHeight?: number;
}

/**
 * Sets a canvas up to draw one picture on all of it, and returns what finds the shader's
 * settings. Null if the browser can't.
 */
export function setUp(
    gl: WebGLRenderingContext,
    fragment: string,
): ((name: string) => WebGLUniformLocation | null) | null {
    const program = gl.createProgram();
    for (const [type, text] of [
        [gl.VERTEX_SHADER, VERTEX],
        [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const places = new Map<string, WebGLUniformLocation | null>();
    return (name) => {
        if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
        return places.get(name) ?? null;
    };
}

/** Whether the browser can draw the screen at all. */
export function canBend(): boolean {
    const gl = document.createElement("canvas").getContext("webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
}

/** Whether the game of a frame has started. Before, asking for its context would make one. */
export function hasStarted(frame: HTMLIFrameElement): boolean {
    return Boolean((frame.contentWindow as Player | null)?.__dithrReady);
}

/**
 * Presses a game's boot screen away as it comes, before it shows or sounds: the arcade has shown
 * its own. The game waits behind it, and starts as it goes. Returns what stops looking for it.
 */
export function skipBoot(frame: HTMLIFrameElement): () => void {
    let watcher: MutationObserver | null = null;
    function press(page: Document): void {
        const screen = page.getElementById("dithr-boot");
        const player = page.defaultView as (Window & typeof globalThis) | null;
        if (!screen || !player) return;
        watcher?.disconnect();
        for (const type of ["pointerdown", "pointerup"]) {
            screen.dispatchEvent(
                new player.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1 }),
            );
        }
    }
    // A frame has an empty page until its own has begun to arrive
    const timer = setInterval(() => {
        const page = frame.contentDocument;
        if (!page || page.URL === "about:blank") return;
        clearInterval(timer);
        watcher = new MutationObserver(() => press(page));
        watcher.observe(page, { childList: true, subtree: true });
        press(page);
    }, 4);
    return () => {
        clearInterval(timer);
        watcher?.disconnect();
    };
}

export interface BentScreen {
    /** Turns the lines of the tube on or off */
    setLines(on: boolean): void;
    remove(): void;
}

/**
 * Shows the game of a frame as a CRT monitor would, on a canvas over the game's own, which can
 * have a part of the page or all of it. That canvas is on the game's page, below what the page
 * puts over the game, such as the hint that its sound is off. Returns null if this browser or
 * game doesn't allow it.
 */
export function bendScreen(frame: HTMLIFrameElement, withLines: boolean): BentScreen | null {
    const page = frame.contentDocument;
    const player = frame.contentWindow as Player | null;
    const game = page?.querySelector<HTMLCanvasElement>("#canvas");
    if (!page || !player || !game) return null;
    const source = game.getContext("webgl2") ?? game.getContext("webgl");
    const screen = page.createElement("canvas");
    const gl = source && screen.getContext("webgl", { alpha: false, antialias: false });
    const setting = gl && setUp(gl, FRAGMENT);
    if (!source || !gl || !setting) return null;
    const size = setting("size");
    const pixels = setting("pixels");
    const lines = setting("lines");
    const part = setting("part");
    let lined = withLines;

    function draw(): void {
        due = false;
        if (!gl || !game || !game.width || !game.height) return;
        const { width, height } = frame.getBoundingClientRect();
        const wide = Math.max(1, Math.round(width * devicePixelRatio));
        const high = Math.max(1, Math.round(height * devicePixelRatio));
        if (screen.width !== wide || screen.height !== high) {
            screen.width = wide;
            screen.height = high;
            gl.viewport(0, 0, wide, high);
        }
        gl.uniform2f(size, wide, high);
        // A game can change these as it plays, when the window gets another shape
        const across = player?.__dithrFramebufferWidth || game.width;
        const rows = player?.__dithrFramebufferHeight || game.height;
        gl.uniform2f(pixels, across, rows);
        const { width: gameWide, height: gameHigh } = game.getBoundingClientRect();
        const { innerWidth, innerHeight } = player ?? window;
        const [x, y] = [gameWide / innerWidth, gameHigh / innerHeight];
        gl.uniform2f(part, x, y);
        // A line for each row of the game, or for two where one is too small to show it
        const count = high * y < rows * 2.2 ? rows / 2 : rows;
        gl.uniform1f(lines, lined ? count / y : 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, game);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // The game's picture can only be read until the browser has shown it. So the copy is made
    // right after the task that drew it, and not at all in a frame that the game leaves out
    let due = false;
    const drawArrays = source.drawArrays;
    const drawElements = source.drawElements;
    function soon(): void {
        if (due) return;
        due = true;
        queueMicrotask(draw);
    }
    source.drawArrays = (...all) => {
        drawArrays.apply(source, all);
        soon();
    };
    source.drawElements = (...all) => {
        drawElements.apply(source, all);
        soon();
    };

    // The pointer is over a place of the bent picture, and the game has to hear of the flat one
    const stop = new AbortController();
    function straighten(event: Event): void {
        if (event.target !== game || !player) return;
        const { clientX, clientY } = event as MouseEvent;
        const { innerWidth: width, innerHeight: height } = player;
        const [x, y] = bend((clientX / width) * 2 - 1, (clientY / height) * 2 - 1);
        Object.defineProperties(event, {
            clientX: { value: ((x + 1) / 2) * width },
            clientY: { value: ((y + 1) / 2) * height },
        });
    }
    for (const type of ["down", "move", "up", "enter", "leave", "cancel"]) {
        player.addEventListener(`pointer${type}`, straighten, {
            capture: true,
            signal: stop.signal,
        });
    }

    screen.style.cssText =
        "position:fixed;inset:0;width:100%;height:100%;margin:0;pointer-events:none";
    game.after(screen);
    function remove(): void {
        stop.abort();
        // What was put on the context hides the methods that all contexts share
        if (source) Reflect.deleteProperty(source, "drawArrays");
        if (source) Reflect.deleteProperty(source, "drawElements");
        screen.remove();
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
    }
    return {
        remove,
        // The next picture of the game has it
        setLines: (on) => (lined = on),
    };
}
