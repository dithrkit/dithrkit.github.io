import { LOGO } from "./boot";
import { contextOf, MARKS, PAINT, stamp, surface, type Context } from "./pixels";

/** A cartridge's size on the screen, in its pixels, when it is the chosen one. */
export const CART = { width: 172, height: 128 };

const LABEL = { left: 6, top: 17, width: 160, height: 90 };

/** The logo at half its size: each of its pixels is two of the letters' own */
export const SMALL_LOGO = LOGO.filter((_, y) => y % 2 === 0).map((row) =>
    [...row].filter((_, x) => x % 2 === 0).join(""),
);

/**
 * Draws a picture as clearly as a size lets it be: whole pixels where they fit, and else an
 * even mix, from whole pixels at first for one that has to grow.
 */
function fit(to: Context, picture: HTMLImageElement, width: number, height: number): void {
    const { naturalWidth: wide, naturalHeight: high } = picture;
    let from: CanvasImageSource = picture;
    to.imageSmoothingEnabled = false;
    if (width % wide !== 0) {
        if (width > wide) {
            const times = Math.ceil(width / wide);
            const large = surface(wide * times, high * times);
            const context = contextOf(large);
            context.imageSmoothingEnabled = false;
            context.drawImage(picture, 0, 0, large.width, large.height);
            from = large;
        }
        to.imageSmoothingEnabled = true;
        to.imageSmoothingQuality = "high";
    }
    to.drawImage(from, 0, 0, width, height);
}

/**
 * Draws a cartridge with a cover. Its shell is in the screen's pixels, and each of those has
 * `detail` by `detail` of the picture, so that the cover keeps its own, smaller ones: they are
 * what makes the words on it readable. `size` is 1 for the chosen one and 0.5 for the others.
 */
export function drawCart(
    cover: HTMLImageElement,
    size: 1 | 0.5,
    detail: number,
    dark = 0,
): HTMLCanvasElement {
    const big = size === 1;
    const width = CART.width * size;
    const height = CART.height * size;
    const canvas = surface(width * detail, height * detail);
    const context = contextOf(canvas);
    context.scale(detail, detail);
    const cut = big ? 5 : 3;
    for (let y = 0; y < height; y++) {
        const inset = Math.max(0, cut - Math.min(y, height - 1 - y));
        const edge = Math.max(1, inset);
        context.fillStyle = y === 0 ? PAINT.faint : "#5a6285";
        context.fillRect(inset, y, width - inset * 2, 1);
        if (y === 0 || y === height - 1) continue;
        context.fillStyle = "#262a3d";
        context.fillRect(edge, y, width - edge * 2, 1);
    }
    const left = LABEL.left * size;
    const top = big ? LABEL.top : 9;
    const wide = LABEL.width * size;
    const high = LABEL.height * size;
    MARKS.forEach((color, i) => {
        context.fillStyle = color;
        if (big) context.fillRect(left + 1 + i * 6, 6, 4, 5);
        else context.fillRect(left + 1 + i * 4, 4, 2, 2);
    });
    context.fillStyle = PAINT.cream;
    if (big) stamp(context, SMALL_LOGO, width - 8 - SMALL_LOGO[0]!.length, 4);
    context.fillRect(left, top - 1, wide, high + 2);
    context.fillStyle = "#0b0c12";
    context.fillRect(left, top, wide, high);
    if (cover.naturalWidth) {
        const label = surface(wide * detail, high * detail);
        fit(contextOf(label), cover, label.width, label.height);
        context.imageSmoothingEnabled = false;
        context.drawImage(label, left, top, wide, high);
    }
    context.fillStyle = "#0b0c12";
    context.fillRect(left, height - (big ? 16 : 9), wide, big ? 13 : 7);
    context.fillStyle = "#d9a441";
    for (let x = 3; x < wide - 4; x += big ? 7 : 4) {
        context.fillRect(left + x, height - (big ? 14 : 8), big ? 4 : 2, big ? 11 : 6);
    }
    if (dark) {
        context.globalCompositeOperation = "source-atop";
        context.fillStyle = `rgb(20 21 29 / ${dark})`;
        context.fillRect(0, 0, width, height);
    }
    return canvas;
}
