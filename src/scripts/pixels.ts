import FONTS from "../data/pixel-fonts.json";
import { over } from "../lib/dither";

/** The colors of the arcade's screen. */
export const PAINT = {
    back: "#14151d",
    ink: "#0c1f2e",
    white: "#ffffff",
    cream: "#f4efe3",
    peach: "#ffd6a5",
    coral: "#ff5d73",
    soft: "#b9ccd0",
    faint: "#8791b0",
    teal: "#14606b",
    aqua: "#3fb8af",
};
/** The four colors of dithr's cartridges */
export const MARKS = ["#ff5d73", "#ffb347", "#5fd38d", "#4aa8ff"];

export type Font = keyof typeof FONTS;
export type Context = CanvasRenderingContext2D;

export function surface(width: number, height: number): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    return canvas;
}

export function contextOf(canvas: HTMLCanvasElement): Context {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser draws nothing");
    return context;
}

export const clamp = (value: number, least = 0, most = 1): number =>
    Math.min(most, Math.max(least, value));

/** Tiles of 4x4 pixels, from the one with none of them to the one with all */
const TILES = Array.from({ length: 17 }, (_, share) => {
    const tile = surface(4, 4);
    const context = contextOf(tile);
    for (let i = 0; i < 16; i++) {
        if (over(share / 16, i & 3, i >> 2)) context.fillRect(i & 3, i >> 2, 1, 1);
    }
    return tile;
});

/** What fills a share of the pixels, from 0 to 1, with black. */
export function sieve(context: Context, share: number): CanvasPattern {
    return context.createPattern(TILES[Math.round(clamp(share) * 16)]!, "repeat")!;
}

interface Letter {
    step: number;
    left: number;
    top: number;
    /** 16 bits for each row, the leftmost pixel first */
    rows: number[];
}

const letters = new Map<string, Letter>();
function letterOf(font: Font, sign: string): Letter {
    const key = font + sign;
    const known = letters.get(key);
    if (known) return known;
    const all: Record<string, string> = FONTS[font].letters;
    const [step, left, top, bits] = (all[sign] ?? all["?"]!).split(" ");
    const rows = bits!.match(/.{4}/g)!.map((row) => parseInt(row, 16));
    const letter = { step: Number(step), left: Number(left), top: Number(top), rows };
    letters.set(key, letter);
    return letter;
}

export function widthOf(font: Font, text: string): number {
    let width = 0;
    for (const sign of text) width += letterOf(font, sign).step;
    return width;
}

const written = new Map<string, HTMLCanvasElement>();

/**
 * Writes a line and returns its width. The line starts at x, is around it for an align of 0.5,
 * and ends there for 1.
 */
export function write(
    to: Context,
    font: Font,
    text: string,
    x: number,
    y: number,
    color: string,
    align = 0,
): number {
    const key = `${font} ${color} ${text}`;
    const width = widthOf(font, text);
    let line = written.get(key);
    if (!line) {
        line = surface(width + 2, FONTS[font].height);
        const context = contextOf(line);
        context.fillStyle = color;
        let at = 0;
        for (const sign of text) {
            const { step, left, top, rows } = letterOf(font, sign);
            rows.forEach((bits, row) => {
                for (let i = 0; i < 16; i++) {
                    if (bits & (0x8000 >> i)) context.fillRect(at + left + i, top + row, 1, 1);
                }
            });
            at += step;
        }
        if (written.size > 400) written.clear();
        written.set(key, line);
    }
    to.drawImage(line, Math.round(x - width * align), Math.round(y));
    return width;
}

export function wrap(font: Font, text: string, width: number): string[] {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(" ")) {
        const longer = line ? `${line} ${word}` : word;
        if (line && widthOf(font, longer) > width) {
            lines.push(line);
            line = word;
        } else {
            line = longer;
        }
    }
    return [...lines, line];
}

/** Wraps so that the lines are about as long as each other, and no more than they have to be. */
export function wrapEven(font: Font, text: string, width: number): string[] {
    const lines = wrap(font, text, width);
    let best = lines;
    for (let less = width - 8; less > width / 2; less -= 8) {
        const next = wrap(font, text, less);
        if (next.length > lines.length) break;
        best = next;
    }
    return best;
}

/** Draws rows of "#" and "." */
export function stamp(to: Context, rows: readonly string[], x: number, y: number): void {
    rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) if (row[i] === "#") to.fillRect(x + i, y + j, 1, 1);
    });
}
