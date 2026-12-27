import { over } from "./dither";

export const FIELDS = {
    ink: "#0c1f2e",
    teal: "#14606b",
    peach: "#ffd6a5",
    deep: "#071520",
    sand: "#8f4a45",
    carpet: "#1c1433",
} as const;
export type Field = keyof typeof FIELDS;

/** The style of a section that the one above dissolves into: a tile of 4 by 16 pixels. */
export function fade(from: Field, to: Field): string {
    let path = "";
    for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 4; x++) {
            if (over((y + 1) / 17, x, y)) path += `M${x} ${y}h1v1h-1z`;
        }
    }
    const svg =
        `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='64' viewBox='0 0 4 16' ` +
        `shape-rendering='crispEdges'><path fill='${FIELDS[from]}' d='M0 0h4v16H0z'/>` +
        `<path fill='${FIELDS[to]}' d='${path}'/></svg>`;
    return `--fade:url("data:image/svg+xml,${encodeURIComponent(svg).replaceAll("'", "%27")}")`;
}
