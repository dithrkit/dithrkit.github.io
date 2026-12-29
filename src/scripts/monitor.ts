import { over, rgb, type Color } from "../lib/dither";
import { bend } from "./crt";
import { contextOf, PAINT, stamp, widthOf, write, type Context } from "./pixels";

export interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}
export type Key = "eject" | "menu" | "power";
export interface Look {
    on: boolean;
    /** Whether there is a cartridge to eject */
    loaded: boolean;
    pressed: Key | null;
}
export interface Monitor {
    /** Where the glass and the buttons are, in CSS pixels */
    glass: Box;
    keys: Record<Key, Box>;
}

const ROUND = 5; // the corners of the glass
const LEAST = 14; // the height of a button that its lettering fits in

const OUTLINE = rgb("#050507");
const SHINE = rgb("#8b8d94");
const LIGHT = rgb("#4b4d54");
const BODY = rgb("#36383e");
const SHADE = rgb("#26272c");
const DARK = rgb("#141519");
const LIP = rgb("#05050a");

// dithr
const NAME = [
    "..#.#.#..#.....",
    "..#...##.#.....",
    "###.#.#..###.##",
    "#.#.#.#..#.#.#.",
    "###.#.##.#.#.#.",
];
const ICONS: Record<Key, string[]> = {
    eject: ["...#...", "..###..", ".#####.", "#######", ".......", "#######"],
    menu: ["#######", ".......", "#######", ".......", "#######"],
    power: ["...#...", ".#.#.#.", "#..#..#", "#.....#", "#.....#", ".#...#.", "..###.."],
};

/**
 * Draws a monitor that is as large as the room, and says where its glass and buttons are. Below
 * the glass, or to the right of it on a phone on its side, are the buttons.
 */
export function drawMonitor(
    canvas: HTMLCanvasElement,
    room: { width: number; height: number },
    { touch, side }: { touch: boolean; side: boolean },
    look: Look,
): Monitor {
    const ratio = devicePixelRatio || 1;
    // A pixel of the case is a whole number of the screen's
    const small = Math.min(room.width, room.height) / (touch ? 236 : 260);
    const dot = Math.max(1, Math.round(small * ratio)) / ratio;
    // Room for a finger, or for a pointer, and for the lettering where the pixels are large
    const chin = Math.max(LEAST, Math.ceil((touch ? 40 : 34) / dot)) + 6;
    const rim = touch ? 6 : 8;
    const edge = side
        ? { left: rim, top: rim, right: chin, bottom: rim }
        : { left: rim, top: rim, right: rim, bottom: chin };
    const wide = Math.floor(room.width / dot);
    const high = Math.floor(room.height / dot);
    const snap = (length: number): number => Math.floor(length * ratio) / ratio;
    const left = snap((room.width - wide * dot) / 2);
    const top = snap((room.height - high * dot) / 2);
    Object.assign(canvas.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${wide * dot}px`,
        height: `${high * dot}px`,
    });
    canvas.width = wide;
    canvas.height = high;
    const context = contextOf(canvas);
    paintCase(context, edge);
    const spots = side ? paintSide(context, edge, look) : paintChin(context, edge, look);
    const place = (box: Box): Box => ({
        left: left + box.left * dot,
        top: top + box.top * dot,
        width: box.width * dot,
        height: box.height * dot,
    });
    return {
        glass: place({
            left: edge.left,
            top: edge.top,
            width: wide - edge.left - edge.right,
            height: high - edge.top - edge.bottom,
        }),
        keys: { eject: place(spots.eject), menu: place(spots.menu), power: place(spots.power) },
    };
}

interface Edge {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

function paintCase(context: Context, edge: Edge): void {
    const { width: wide, height: high } = context.canvas;
    const width = wide - edge.left - edge.right;
    const height = high - edge.top - edge.bottom;
    const image = context.createImageData(wide, high);

    /** Whether a pixel is on the glass, or within so many pixels of it. */
    function glass(x: number, y: number, more = 0): boolean {
        const [u, v] = bend(
            ((x + 0.5 - edge.left) / width) * 2 - 1,
            ((y + 0.5 - edge.top) / height) * 2 - 1,
        );
        const right = (Math.abs(u) - 1) * (width / 2) - more + ROUND;
        const below = (Math.abs(v) - 1) * (height / 2) - more + ROUND;
        if (right > ROUND || below > ROUND) return false;
        return right <= 0 || below <= 0 || Math.hypot(right, below) <= ROUND;
    }

    const middle = { x: edge.left + width / 2, y: edge.top + height / 2 };
    function shade(x: number, y: number): Color | null {
        const fromLeft = Math.min(x, wide - 1 - x);
        const fromTop = Math.min(y, high - 1 - y);
        // The case has its corners cut in steps
        const cut = fromLeft + fromTop;
        if (cut < 3 && Math.min(fromLeft, fromTop) < 2) return null;
        if (fromLeft === 0 || fromTop === 0 || cut === 3) return OUTLINE;
        if (glass(x, y)) return null;
        if (glass(x, y, 1)) return LIP;
        // The slope down to the glass: the light comes from above, and falls on the lower one
        if (glass(x, y, 3)) {
            const side = Math.abs(x - middle.x) / width > Math.abs(y - middle.y) / height;
            if (side) return x < middle.x ? DARK : SHADE;
            return y < middle.y ? DARK : LIGHT;
        }
        if (y === 1 || (x === 1 && over(1 - y / high, x, y))) return SHINE;
        if (y === high - 2 || x === wide - 2) return SHADE;
        const depth = y / high;
        if (depth < 0.5) return over(1 - depth * 2, x, y) ? LIGHT : BODY;
        return over(depth * 2 - 1, x, y) ? SHADE : BODY;
    }

    for (let y = 0; y < high; y++) {
        for (let x = 0; x < wide; x++) {
            const color = shade(x, y);
            if (color) image.data.set([...color, 255], (y * wide + x) * 4);
        }
    }
    context.putImageData(image, 0, 0);
}

function paintKey(context: Context, key: Key, look: Look, label: string, box: Box): Box {
    const { left, top, width, height } = box;
    const down = look.pressed === key;
    const bar = (color: string, y: number, high: number): void => {
        context.fillStyle = color;
        context.fillRect(left + 1, top + y, width - 2, high);
    };
    context.fillStyle = "#050507";
    context.fillRect(left, top, width, height);
    bar(down ? "#26272c" : "#4b4d54", 1, height - 2);
    bar(down ? "#1b1c20" : "#8b8d94", 1, 1);
    bar("#26272c", height - 2, 1);
    let color = PAINT.cream;
    if (key === "eject") color = look.loaded ? "#ff8f7a" : "#2c2e34";
    const icon = ICONS[key];
    const wide = 7 + (label ? 4 + widthOf("smallBold", label) : 0);
    const x = Math.floor(left + (width - wide) / 2);
    const sunk = down ? 1 : 0;
    context.fillStyle = color;
    stamp(context, icon, x, Math.floor(top + (height - icon.length) / 2) + sunk);
    if (label) {
        write(
            context,
            "smallBold",
            label,
            x + 11,
            Math.floor(top + (height - 7) / 2) + sunk,
            color,
        );
    }
    return box;
}

function paintLamp(context: Context, on: boolean, x: number, y: number): void {
    const dab = (color: string, inset: number, wide: number, high: number): void => {
        context.fillStyle = color;
        context.fillRect(x + inset, y + inset, wide, high);
    };
    dab("#050507", 0, 6, 4);
    dab(on ? PAINT.coral : "#4a1f28", 1, 4, 2);
    if (on) dab(PAINT.peach, 1, 1, 1);
}

function paintName(context: Context, x: number, y: number): void {
    context.fillStyle = "#8b8d94";
    stamp(context, NAME, x, y);
}

function paintChin(context: Context, edge: Edge, look: Look): Record<Key, Box> {
    const { width: wide, height: high } = context.canvas;
    const height = edge.bottom - 6;
    const top = high - height - 2;
    const middle = top + Math.floor(height / 2) - 2;
    const width = 52;
    const left = edge.left + 2;
    const eject = paintKey(context, "eject", look, "Eject", { left, top, width, height });
    const next = left + width + 4;
    const menu = paintKey(context, "menu", look, "Menu", { left: next, top, width, height });
    const short = Math.max(28, height);
    const last = wide - edge.right - 2 - short;
    const power = paintKey(context, "power", look, "", { left: last, top, width: short, height });
    paintLamp(context, look.on, last - 11, middle);
    // In the middle of the monitor, or of the room that a narrow one has left for it
    const least = next + width + 8;
    const between = Math.floor((next + width + last - 11 - NAME[0]!.length) / 2);
    const center = Math.floor(wide / 2) - 7;
    paintName(context, center < least ? between : center, middle);
    return { eject, menu, power };
}

function paintSide(context: Context, edge: Edge, look: Look): Record<Key, Box> {
    const { width: wide, height: high } = context.canvas;
    const width = edge.right - 6;
    const height = Math.min(width + 2, Math.floor((high - 40) / 3));
    const left = wide - width - 3;
    const box = (top: number): Box => ({ left, top, width, height });
    const eject = paintKey(context, "eject", look, "", box(8));
    const menu = paintKey(context, "menu", look, "", box(12 + height));
    const last = high - 14 - height;
    const power = paintKey(context, "power", look, "", box(last));
    paintLamp(context, look.on, left + Math.floor(width / 2) - 3, high - 10);
    const between = Math.floor((12 + 2 * height + last) / 2) - 2;
    paintName(context, left + Math.floor((width - NAME[0]!.length) / 2), between);
    return { eject, menu, power };
}
