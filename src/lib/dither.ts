export type Color = readonly [number, number, number];

// The order in which a 4x4 block of pixels turns from one color to the next
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Whether the pixel at x, y has turned when t of a block, from 0 to 1, has. */
export function over(t: number, x: number, y: number): boolean {
    return t * 16 > (BAYER[(y & 3) * 4 + (x & 3)] ?? 0) + 0.5;
}

export function rgb(hex: string): Color {
    const value = parseInt(hex.slice(1), 16);
    return [value >> 16, (value >> 8) & 255, value & 255];
}

export type Stops = readonly (readonly [number, Color])[];

/** The color at t of a list of [place, color], dithered between neighbors. */
export function ramp(stops: Stops, t: number, x: number, y: number): Color {
    let i = 0;
    while (i < stops.length - 2 && t > stops[i + 1]![0]) i++;
    const [from, first] = stops[i]!;
    const [to, second] = stops[i + 1]!;
    return over(Math.min(1, Math.max(0, (t - from) / (to - from))), x, y) ? second : first;
}
