import { over, rgb, type Color } from "../lib/dither";
import { bend } from "./crt";

/** The frame around the screen, in its own pixels. */
const EDGE = { left: 8, top: 8, right: 8, bottom: 12 };
const ROUND = 5; // the corners of the glass

const OUTLINE = rgb("#050507");
const SHINE = rgb("#8b8d94");
const LIGHT = rgb("#4b4d54");
const BODY = rgb("#36383e");
const SHADE = rgb("#26272c");
const DARK = rgb("#141519");
const LIP = rgb("#05050a");
const LAMP = rgb("#ff5d73");
const GLOW = rgb("#ffd6a5");

// dithr
const LETTERS = [
    "..#.#.#..#.....",
    "..#...##.#.....",
    "###.#.#..###.##",
    "#.#.#.#..#.#.#.",
    "###.#.##.#.#.#.",
];

export interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}

/**
 * Draws a monitor into a room, as large as it lets it be, and returns where its glass is, in
 * CSS pixels. With a shape, the width of the glass for each of its height, it keeps to that.
 */
export function drawMonitor(
    canvas: HTMLCanvasElement,
    room: { width: number; height: number },
    shape?: number,
): Box {
    const ratio = devicePixelRatio || 1;
    // A pixel of the frame is a whole number of the screen's
    const dot = Math.max(1, Math.round((Math.min(room.width, room.height) / 240) * ratio)) / ratio;
    const across = EDGE.left + EDGE.right;
    const down = EDGE.top + EDGE.bottom;
    let width = Math.max(16, Math.floor(room.width / dot) - across);
    let height = Math.max(16, Math.floor(room.height / dot) - down);
    if (shape && width > height * shape) width = Math.round(height * shape);
    else if (shape) height = Math.round(width / shape);

    const wide = width + across;
    const high = height + down;
    const snap = (length: number): number => Math.floor(length * ratio) / ratio;
    const left = Math.max(0, snap((room.width - wide * dot) / 2));
    const top = Math.max(0, snap((room.height - high * dot) / 2));
    Object.assign(canvas.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${wide * dot}px`,
        height: `${high * dot}px`,
    });
    if (canvas.width !== wide || canvas.height !== high) {
        canvas.width = wide;
        canvas.height = high;
        paint(canvas, width, height);
    }
    return {
        left: left + EDGE.left * dot,
        top: top + EDGE.top * dot,
        width: width * dot,
        height: height * dot,
    };
}

function paint(canvas: HTMLCanvasElement, width: number, height: number): void {
    const context = canvas.getContext("2d");
    if (!context) return;
    const { width: wide, height: high } = canvas;
    const image = context.createImageData(wide, high);

    /** Whether a pixel is on the glass, or within so many pixels of it. */
    function glass(x: number, y: number, more = 0): boolean {
        const [u, v] = bend(
            ((x + 0.5 - EDGE.left) / width) * 2 - 1,
            ((y + 0.5 - EDGE.top) / height) * 2 - 1,
        );
        const right = (Math.abs(u) - 1) * (width / 2) - more + ROUND;
        const below = (Math.abs(v) - 1) * (height / 2) - more + ROUND;
        if (right > ROUND || below > ROUND) return false;
        return right <= 0 || below <= 0 || Math.hypot(right, below) <= ROUND;
    }

    function shade(x: number, y: number): Color | null {
        const fromLeft = Math.min(x, wide - 1 - x);
        const fromTop = Math.min(y, high - 1 - y);
        // The case has its corners cut in steps
        const cut = fromLeft + fromTop;
        if (cut < 3 && Math.min(fromLeft, fromTop) < 2) return null;
        if (fromLeft === 0 || fromTop === 0 || cut === 3) return OUTLINE;
        if (glass(x, y)) return null;
        const above = y < high / 2;
        if (glass(x, y, 1)) return LIP;
        // The slope down to the glass: the light comes from above, and falls on the lower one
        if (glass(x, y, 3)) {
            const side = Math.abs(x - wide / 2) / width > Math.abs(y - high / 2) / height;
            if (side) return x < wide / 2 ? DARK : SHADE;
            return above ? DARK : LIGHT;
        }
        if (y === 1 || (x === 1 && over(1 - y / high, x, y))) return SHINE;
        if (y === high - 2 || x === wide - 2) return SHADE;
        const depth = y / high;
        if (depth < 0.5) return over(1 - depth * 2, x, y) ? LIGHT : BODY;
        return over(depth * 2 - 1, x, y) ? SHADE : BODY;
    }

    const set = (x: number, y: number, color: Color): void =>
        image.data.set([...color, 255], (y * wide + x) * 4);
    for (let y = 0; y < high; y++) {
        for (let x = 0; x < wide; x++) {
            const color = shade(x, y);
            if (color) set(x, y, color);
        }
    }
    // The maker's name, and the lamp that says it is on
    const line = high - EDGE.bottom + 4;
    const start = Math.floor((wide - LETTERS[0]!.length) / 2);
    LETTERS.forEach((row, y) =>
        [...row].forEach((mark, x) => mark === "#" && set(start + x, line + y, SHINE)),
    );
    const lamp = wide - EDGE.right - 14;
    for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 6; x++) {
            const rim = y === 0 || y === 3 || x === 0 || x === 5;
            set(lamp + x, line + y, rim ? OUTLINE : x === 1 && y === 1 ? GLOW : LAMP);
        }
    }
    context.putImageData(image, 0, 0);
}
