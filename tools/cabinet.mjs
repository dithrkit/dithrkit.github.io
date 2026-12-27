// Draws the arcade cabinet, pixel by pixel. src/styles/site.css places the parts that
// move (the sign, the screen, the cartridge, the light and the button) by the same pixels.
const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
class C {
    constructor(w, h) {
        this.w = w;
        this.h = h;
        this.p = Buffer.alloc(w * h * 4);
    }
    s(x, y, c) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
        const i = (y * this.w + x) * 4;
        if (c === null) {
            this.p.fill(0, i, i + 4);
            return;
        }
        if (typeof c === "function") c = c(x, y);
        this.p[i] = c >> 16;
        this.p[i + 1] = (c >> 8) & 255;
        this.p[i + 2] = c & 255;
        this.p[i + 3] = 255;
    }
    r(x, y, w, h, c) {
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.s(i, j, c);
    }
    plate(x, y, w, h, k, c) {
        for (let j = 0; j < h; j++) {
            const e = Math.max(0, k - j, k - (h - 1 - j));
            this.r(x + e, y + j, w - 2 * e, 1, c);
        }
    }
    disc(cx, cy, q, c) {
        for (let y = -Math.ceil(q); y <= q; y++)
            for (let x = -Math.ceil(q); x <= q; x++)
                if (x * x + y * y <= q * q + q * 0.8) this.s(cx + x, cy + y, c);
    }
    line(x0, y0, x1, y1, c, t = 1) {
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let i = 0; i <= n; i++)
            this.r(
                Math.round(x0 + ((x1 - x0) * i) / n),
                Math.round(y0 + ((y1 - y0) * i) / n),
                t,
                1,
                c,
            );
    }
}
const mix = (a, b, t) => (x, y) =>
    (typeof t === "function" ? t(x, y) : t) * 16 > B[(y & 3) * 4 + (x & 3)] + 0.5 ? b : a;
const CREAM = 0xeadfc8,
    LIGHT = 0xfaf4e4,
    SHADE = 0xcdbd9f,
    DEEP = 0xa08f76,
    EDGE = 0x5d5148,
    DARK = 0x3b332e,
    INK = 0x14151d,
    SOFT = 0x2c2f3e,
    HOLE = 0x0a0a10;
const CORAL = 0xff5d73,
    RED = 0xc23a52,
    WINE = 0x7d2440,
    PINK = 0xff9aa8,
    PEACH = 0xffd6a5;
const LIGHTS = [CORAL, 0xffb347, 0x5fd38d, 0x4aa8ff],
    LOW = [RED, 0xc97a1e, 0x2f9561, 0x2872bd],
    HIGH = [PINK, 0xffd894, 0xa3ecbf, 0x9cd0ff];
const button = (c, x, y, q, n) => {
    c.disc(x, y + 2, q + 1, INK);
    c.disc(x, y + 1, q, LOW[n]);
    c.disc(x, y, q, LIGHTS[n]);
    c.r(
        x - Math.round(q / 2),
        y - Math.round(q * 0.6),
        Math.max(2, Math.round(q / 2)),
        Math.max(1, Math.round(q / 4)),
        HIGH[n],
    );
};
const eject = (c, x, y, w, h) => {
    c.plate(x, y, w, h, 2, EDGE);
    c.r(x + 2, y + 1, w - 4, h - 3, CORAL);
    c.r(x + 2, y + 1, w - 4, 2, PINK);
    c.r(x + 2, y + h - 4, w - 4, 2, RED);
    const m = x + (w >> 1),
        t = y + Math.round((h - 8) / 2);
    for (let i = 0; i < 4; i++) c.r(m - i, t + i, 1 + 2 * i, 1, INK);
    c.r(m - 3, t + 5, 7, 1, INK);
};

export function drawCabinet(encodePng) {
    const b = new C(292, 304);
    const side = mix(RED, WINE, (x, y) => (y - 120) / 230);
    // body, with a cream edge all round
    b.plate(4, 34, 284, 270, 3, EDGE);
    b.plate(5, 35, 282, 268, 3, CREAM);
    b.r(8, 35, 276, 269, side);
    b.r(8, 35, 2, 269, CORAL);
    b.r(282, 35, 2, 269, WINE);
    // sign
    b.plate(0, 0, 292, 40, 4, EDGE);
    b.plate(1, 1, 290, 38, 4, CREAM);
    b.r(5, 1, 282, 1, LIGHT);
    b.plate(5, 4, 282, 32, 3, INK);
    b.r(1, 37, 290, 2, DEEP);
    // speaker under the sign
    b.r(12, 40, 268, 8, mix(INK, WINE, 0.2));
    for (let i = 0; i < 30; i++) b.r(28 + i * 8, 43, 5, 2, HOLE);
    // bezel and glass
    b.r(12, 48, 268, 152, INK);
    b.r(12, 48, 268, 1, SOFT);
    b.line(12, 48, 25, 57, SOFT);
    b.line(279, 48, 266, 57, SOFT);
    b.line(12, 199, 25, 192, SOFT);
    b.line(279, 199, 266, 192, SOFT);
    b.r(25, 56, 242, 137, SOFT);
    b.r(26, 57, 240, 135, 0x05070c);
    // control panel: the top, seen from above, then its edge
    for (let y = 0; y < 34; y++) {
        const e = Math.max(0, Math.round((14 - y) / 3));
        b.r(
            e,
            200 + y,
            292 - 2 * e,
            1,
            y === 0
                ? SOFT
                : mix(
                      0x1d3547,
                      0x14606b,
                      (x) => Math.max(0, 1 - Math.abs(x - 146) / 150) * 0.6 + y / 90,
                  ),
        );
    }
    b.r(0, 234, 292, 9, EDGE);
    b.r(1, 234, 290, 7, CREAM);
    b.r(1, 234, 290, 2, LIGHT);
    b.r(1, 239, 290, 2, DEEP);
    // stripes on the panel
    for (let i = 0; i < 4; i++) b.r(1, 228 + i, 290, 1, i < 2 ? CORAL : 0xffb347);
    // stick: all of it stays on the panel, clear of the glass
    for (let y = -4; y <= 4; y++) {
        const q = Math.round(9 * Math.sqrt(1 - (y * y) / 20));
        b.r(56 - q, 222 + y, 2 * q + 1, 1, INK);
    }
    for (let y = -3; y <= 2; y++) {
        const q = Math.round(7 * Math.sqrt(1 - (y * y) / 12));
        b.r(56 - q, 221 + y, 2 * q + 1, 1, SOFT);
    }
    b.r(55, 211, 3, 11, DEEP);
    b.r(55, 211, 1, 11, LIGHT);
    b.disc(56, 208, 6, INK);
    b.disc(56, 208, 5, CORAL);
    b.r(53, 205, 3, 2, PINK);
    b.r(54, 212, 5, 1, RED);
    // buttons
    [
        [180, 209, 0],
        [200, 206, 1],
        [220, 206, 2],
        [184, 222, 3],
        [204, 219, 0],
        [224, 219, 1],
    ].forEach(([x, y, n]) => button(b, x, y, 5, n));
    [
        [122, 214],
        [142, 214],
    ].forEach(([x, y]) => {
        b.disc(x, y + 1, 5, INK);
        b.disc(x, y, 4, LIGHT);
        b.r(x - 1, y - 2, 2, 4, DEEP);
    });
    // the foot of the body
    b.r(8, 243, 276, 6, mix(WINE, INK, 0.5));
    // the slot: a dark mouth, and in front of it the lip that hides the rest of the cartridge
    b.plate(66, 250, 160, 37, 3, EDGE);
    b.plate(67, 251, 158, 35, 3, CREAM);
    b.r(70, 251, 152, 1, LIGHT);
    b.r(73, 254, 146, 17, HOLE);
    b.r(73, 254, 146, 2, 0x050508);
    b.r(73, 254, 1, 17, DEEP);
    b.r(218, 254, 1, 17, DEEP);
    b.r(70, 271, 152, 12, mix(CREAM, SHADE, 0.35));
    b.r(70, 271, 152, 2, LIGHT);
    b.r(68, 284, 156, 1, DEEP);
    for (let i = 0; i < 4; i++) b.r(143 + i, 276 + i, 7 - 2 * i, 1, DEEP);
    b.r(100, 277, 34, 1, DEEP);
    b.r(159, 277, 34, 1, DEEP);
    // sunset stripes on both sides of it
    for (const x of [10, 250])
        for (let i = 0; i < 4; i++)
            b.r(x, 284 + i * 5, 32, 3, [CORAL, 0xff8f7a, 0xffb347, PEACH][i]);
    eject(b, 231, 257, 34, 15);
    b.r(269, 261, 7, 7, EDGE);
    b.r(270, 262, 5, 5, DARK);
    // coin return, to balance the button
    b.plate(24, 256, 24, 18, 2, EDGE);
    b.r(26, 257, 20, 15, DEEP);
    b.r(28, 259, 16, 11, INK);
    b.r(28, 259, 16, 2, HOLE);
    b.r(26, 257, 20, 1, LIGHT);

    return encodePng(b.w, b.h, b.p);
}
