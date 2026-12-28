/** How far the picture bends: 0 is flat. The monitor's frame is cut along the same curve. */
const CURVE = 0.022;

/**
 * The place in the flat picture of a place on the bent screen. Both run from -1 to 1, and what is
 * past either is behind the frame.
 */
export function bend(x: number, y: number): [number, number] {
    return [x * (1 + CURVE * y * y), y * (1 + CURVE * x * x)];
}

const VERTEX = `
attribute vec2 corner;
varying vec2 at;
void main() {
    at = corner;
    gl_Position = vec4(corner, 0, 1);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D game;
uniform vec2 size; // of the screen, in its own pixels
uniform vec2 pixels; // of the game
uniform float lines;
void main() {
    vec2 bent = at * (1. + ${CURVE} * at.yx * at.yx);
    vec2 place = (bent * .5 + .5) * pixels;
    // The middle of the game's pixel, but for one screen pixel at its edges, which blends
    vec2 off = fract(place) - .5;
    vec2 blend = max(abs(off) - .5 + .5 * pixels / size, 0.) * size / pixels;
    vec3 color = texture2D(game, (floor(place) + .5 + sign(off) * blend) / pixels).rgb;
    // The lines thin out where they are too close to show evenly, and where the picture is
    // bright, as on a real one
    float line = .5 + .5 * cos((bent.y * .5 + .5) * lines * 6.2831853);
    float depth = .4 * smoothstep(1.4, 3.2, size.y / lines);
    float light = dot(color, vec3(.3, .6, .1));
    depth *= 1. - .5 * light;
    color *= (1. - depth * line) / (1. - depth * .5); // as bright, on average, as without them
    // Darker to the edges of the glass
    vec2 edge = 1. - bent * bent;
    color *= mix(.7, 1., smoothstep(0., .35, sqrt(max(edge.x * edge.y, 0.))));
    gl_FragColor = vec4(color * step(max(abs(bent.x), abs(bent.y)), 1.), 1);
}`;

interface Player extends Window {
    __dithrReady?: boolean;
    __dithrFramebufferWidth?: number;
    __dithrFramebufferHeight?: number;
}

function build(gl: WebGLRenderingContext): WebGLProgram | null {
    const program = gl.createProgram();
    for (const [type, text] of [
        [gl.VERTEX_SHADER, VERTEX],
        [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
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
 * Shows the game of a frame as a CRT monitor would, on a canvas over the game's own. That canvas
 * is on the game's page, below what the page puts over the game, such as the hint that its sound
 * is off. Returns what takes it away again, or null if this browser or game doesn't allow it.
 */
export function bendScreen(frame: HTMLIFrameElement): (() => void) | null {
    const page = frame.contentDocument;
    const player = frame.contentWindow as Player | null;
    const game = page?.querySelector<HTMLCanvasElement>("#canvas");
    if (!page || !player || !game) return null;
    const source = game.getContext("webgl2") ?? game.getContext("webgl");
    const screen = page.createElement("canvas");
    const gl = source && screen.getContext("webgl", { alpha: false, antialias: false });
    const program = gl && build(gl);
    if (!source || !gl || !program) return null;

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
    const size = gl.getUniformLocation(program, "size");
    const pixels = gl.getUniformLocation(program, "pixels");
    const lines = gl.getUniformLocation(program, "lines");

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
        // A line for each row of the game, or for two where one is too small to show it
        gl.uniform1f(lines, high < rows * 2.2 ? rows / 2 : rows);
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
    return () => {
        stop.abort();
        // What was put on the context hides the methods that all contexts share
        Reflect.deleteProperty(source, "drawArrays");
        Reflect.deleteProperty(source, "drawElements");
        screen.remove();
        gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
}
