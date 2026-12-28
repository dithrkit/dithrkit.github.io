import { over, ramp, rgb, type Color, type Stops } from "../lib/dither";

type Painter = (x: number, y: number) => Color;
type Scene = (width: number, height: number, scale: number) => Painter;

const INK = rgb("#0c1f2e");
const TEAL = rgb("#14606b");
const AQUA = rgb("#3fb8af");
const PEACH = rgb("#ffd6a5");
const CORAL = rgb("#ff5d73");
const ROSE = rgb("#ff8f7a");
const AMBER = rgb("#ffb347");
const SEA = rgb("#0f4a57");
const SAND = rgb("#d9895f");
const WET = rgb("#8f4a45");
const SHADOW = rgb("#5e2c33");
const SKY: Stops = [
    [0, INK],
    [0.6, TEAL],
    [0.86, AQUA],
    [1, PEACH],
];

function paint(canvas: HTMLCanvasElement, width: number, height: number, colorAt: Painter): void {
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return;
    const image = context.createImageData(width, height);
    for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i += 4) {
            image.data.set(colorAt(x, y), i);
            image.data[i + 3] = 255;
        }
    }
    context.putImageData(image, 0, 0);
}

/** Where a cabinet stands on its canvas, in the canvas's pixels */
function place(cabinet: HTMLElement, canvas: HTMLElement, scale: number) {
    const box = cabinet.getBoundingClientRect();
    const view = canvas.getBoundingClientRect();
    return {
        x: (box.left - view.left + box.width / 2) / scale,
        top: (box.top - view.top) / scale,
        width: box.width / scale,
        height: box.height / scale,
    };
}

/** The home page: a sunset on a beach, with the sun behind the cabinet */
function sunset(cabinet: HTMLElement, canvas: HTMLElement): Scene {
    return (_width, height, scale) => {
        const at = place(cabinet, canvas, scale);
        const wide = innerWidth >= 900;
        const sunX = Math.round(at.x);
        const sunY = Math.round(at.top + at.height * 0.4);
        const radius = Math.round(at.width * (wide ? 0.62 : 0.52));
        const horizon = Math.round(at.top + at.height * 0.7);
        const foot = at.top + at.height;
        const shore = Math.round(foot) - 9;
        return (x, y) => {
            if (y < horizon) {
                if (Math.hypot(x - sunX, y - sunY) < radius) {
                    return over((y - sunY + radius) / (radius * 1.6), x, y) ? ROSE : CORAL;
                }
                const star = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
                if (y < height * 0.4 && star - Math.floor(star) > 0.9985) return PEACH;
                return ramp(SKY, y / horizon, x, y);
            }
            const edge = shore + Math.round(Math.sin(x / 23) * 2 + Math.sin(x / 9));
            if (y < edge) {
                // The sun on the water, in broken lines
                const row = y - horizon;
                const reach = radius * 1.05 - row * 0.5 + ((row * 13) % 7) * 2;
                if (row % 3 !== 2 && Math.abs(x - sunX) < reach) {
                    return over(0.75 - row / (height * 0.24), x, y) ? ROSE : SEA;
                }
                return over(0.45 - row / (height * 0.2), x, y) ? AQUA : SEA;
            }
            const below = y - foot;
            if (below > -5 && below < 4 && Math.abs(x - sunX) < at.width / 2 + 6 - Math.abs(below))
                return SHADOW;
            if (y < edge + 2) return PEACH;
            return over((y - edge) / (height - shore), x, y) ? WET : SAND;
        };
    };
}

/** The arcade: a dark wall that the cabinet lights, and a carpet with a pattern */
function room(cabinet: HTMLElement, canvas: HTMLElement): Scene {
    const wall: Stops = [
        [0, rgb("#7d2440")],
        [0.55, rgb("#3a1a3c")],
        [1.1, rgb("#160f24")],
    ];
    const carpet = rgb("#1c1433");
    const pile = rgb("#271a45");
    const skirting = rgb("#0b0815");
    const marks = [CORAL, AQUA, AMBER];
    return (width, height, scale) => {
        // On a phone there is no cabinet: a light over the shelf, and the carpet at the end
        const at = cabinet.clientWidth
            ? place(cabinet, canvas, scale)
            : { x: width / 2, top: 0, width: Math.max(width, 240), height: height - 60 / scale };
        const middle = cabinet.clientWidth ? at.top + at.height * 0.42 : 0;
        const floor = Math.round(at.top + at.height * (cabinet.clientWidth ? 0.96 : 1));
        return (x, y) => {
            if (y < floor) {
                if (y > floor - 5) return skirting;
                return ramp(wall, Math.hypot(x - at.x, (y - middle) * 1.2) / at.width, x, y);
            }
            const depth = y - floor;
            if (depth > 3 && depth < 40) {
                const n = (Math.floor(x / 26) * 7 + Math.floor(depth / 20) * 13) % 11;
                const off = Math.abs((x % 26) - 5 - n) + Math.abs((depth % 20) - 5 - (n % 7));
                if (off < 3 + (n % 2)) return marks[(n + Math.floor(x / 26)) % 3]!;
            }
            return over(0.35, x, y) ? pile : carpet;
        };
    };
}

const SCENES = { sunset, room };

/** Paints the page's scene round its cabinet, and again when either changes size. */
export function drawScene(cabinet: HTMLElement): void {
    const canvas = document.querySelector<HTMLCanvasElement>(".scene")!;
    const scene = SCENES[canvas.dataset["scene"] as keyof typeof SCENES](cabinet, canvas);
    const draw = (): void => {
        const { clientWidth, clientHeight } = canvas;
        if (!clientWidth || !clientHeight) return;
        const scale = clientWidth < 600 ? 2 : 3;
        const width = Math.ceil(clientWidth / scale);
        const height = Math.ceil(clientHeight / scale);
        paint(canvas, width, height, scene(width, height, scale));
    };
    const watch = new ResizeObserver(draw);
    watch.observe(canvas);
    watch.observe(cabinet);
}
