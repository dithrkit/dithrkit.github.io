import { GLASS, setUp } from "./crt";

const FRAGMENT = `${GLASS}
uniform vec2 open; // how far the beam has opened: 1 is all of the glass
uniform float fuzz; // of a channel with nothing on it, from 0 to 1
uniform float time;
float chance(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453);
}
void main() {
    vec2 bent = bent();
    vec2 wide = bent / open;
    vec2 place = (wide * .5 + .5) * pixels;
    float unit = pixels.y / max(lines, 1.);
    vec2 grain = floor(place / unit);
    place.x += fuzz * 14. * unit * (chance(vec2(grain.y, 1.)) - .5) *
        step(.6, chance(vec2(floor(grain.y / 9.), 2.)));
    vec4 color = sharp(place, size);
    color = mix(color, vec4(vec3(chance(grain)) * .75, 1), fuzz * .85);
    color.rgb = mix(vec3(color.a), color.rgb, smoothstep(0., .6, min(open.x, open.y)));
    color.rgb = tube(color.rgb, bent);
    color *= step(max(abs(wide.x), abs(wide.y)), 1.);
    if (max(abs(bent.x), abs(bent.y)) > 1. || min(open.x, open.y) < 1.) color.a = 1.;
    gl_FragColor = color * vec4(vec3(step(max(abs(bent.x), abs(bent.y)), 1.)), 1);
}`;

export interface Look {
    open: readonly [number, number];
    fuzz: number;
    /** How many lines the glass has, and whether they show */
    rows: number;
    lined: boolean;
    time: number;
}

/**
 * The arcade's own screen: shows a canvas on the glass, bent and with lines, and lets through
 * what is below where the canvas is clear. Null if the browser can't.
 */
export function makeGlass(
    canvas: HTMLCanvasElement,
    redraw: () => void,
): ((picture: HTMLCanvasElement, look: Look) => void) | null {
    const gl = canvas.getContext("webgl", { antialias: false });
    if (!gl) return null;
    let setting = setUp(gl, FRAGMENT);
    if (!setting) return null;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    // A phone takes the canvas away from a page that is out of sight for long
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => {
        setting = setUp(gl, FRAGMENT);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        redraw();
    });
    return (picture, { open, fuzz, rows, lined, time }) => {
        if (!setting || gl.isContextLost()) return;
        const { width, height } = canvas;
        gl.viewport(0, 0, width, height);
        gl.uniform2f(setting("size"), width, height);
        gl.uniform2f(setting("pixels"), picture.width, picture.height);
        gl.uniform2f(setting("open"), Math.max(open[0], 0.0001), Math.max(open[1], 0.0001));
        gl.uniform1f(setting("fuzz"), fuzz);
        gl.uniform1f(setting("time"), time % 97);
        gl.uniform1f(setting("lines"), lined ? (height < rows * 2.2 ? rows / 2 : rows) : 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
}
