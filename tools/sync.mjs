// Takes the pictures the site shows from a checkout of dithr: npm run sync -- ../dithr
// Run it when an example, its art or the editor's pictures change there.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drawCabinet } from "./cabinet.mjs";
import { readRelease } from "../src/lib/changelog.ts";

const repo = path.resolve(process.argv[2] ?? "../dithr");
const site = fileURLToPath(new URL("..", import.meta.url));
const sdk = createRequire(path.join(repo, "packages/sdk/lib/"));
const { drawCartridge, readLabel } = sdk("./cartridge.js");
const { encodePng } = sdk("./png.js");
const { LOGO } = sdk("./logo.js");

const GAMES = [
    "gravebell",
    "ritekeeper",
    "cinderdeep",
    "keybreaker",
    "knavefall",
    "lamplighter",
    "spritemark",
    "synth_demo",
    "touch_demo",
    "hello_world",
];
/** Pictures of games, from dithr's docs */
const SCREENS = {
    gravebell: ["art/title", "art/village"],
    ritekeeper: ["title", "hunt"],
    cinderdeep: ["redraw/title", "redraw/last-floor"],
    keybreaker: ["title", "flight"],
    knavefall: ["title", "table"],
    lamplighter: ["cavern"],
};
const EDITOR = [
    "code",
    "font",
    "sprites",
    "map",
    "sfx",
    "music",
    "game",
    "complete",
    "sprites-onion",
    "map-flags",
    "wave",
    "game-paused",
];

const out = (...parts) => path.join(site, "public", ...parts);
for (const folder of ["art", "carts", "screens", "editor"])
    mkdirSync(out(folder), { recursive: true });

for (const name of GAMES) {
    const dir = path.join(repo, "examples", name);
    const id = name.replaceAll("_", "-");
    const cart = JSON.parse(readFileSync(path.join(dir, "cart.json"), "utf8"));
    writeFileSync(out("carts", `${id}.png`), drawCartridge(cart, readLabel(dir, cart)));
    copyFileSync(path.join(dir, "cover.png"), out("screens", `${id}-cover.png`));
    for (const picture of SCREENS[name] ?? []) {
        copyFileSync(
            path.join(repo, "docs", name, `${picture}.png`),
            out("screens", `${id}-${path.basename(picture)}.png`),
        );
    }
}
for (const name of EDITOR) {
    copyFileSync(path.join(repo, "docs/editor", `${name}.png`), out("editor", `${name}.png`));
}
copyFileSync(
    path.join(repo, "docs/editor-redesign/code-errors.png"),
    out("editor/code-errors.png"),
);

writeFileSync(out("art/cabinet.png"), drawCabinet(encodePng));
const pixels = LOGO.flatMap((row, y) =>
    [...row].flatMap((pixel, x) => (pixel === "#" ? [`M${x} ${y}h1v1h-1z`] : [])),
);
writeFileSync(
    out("art/logo.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOGO[0].length} ${LOGO.length}" ` +
        `shape-rendering="crispEdges" fill="#f4efe3"><path d="${pixels.join("")}"/></svg>\n`,
);

// What the home page says is new, for a build that can't look it up
const { version } = JSON.parse(readFileSync(path.join(repo, "packages/sdk/package.json"), "utf8"));
const changelog = readFileSync(path.join(repo, "CHANGELOG.md"), "utf8");
const latest = /^## (\d+\.\d+\.\d+)/m.exec(changelog)?.[1] ?? version;
writeFileSync(
    path.join(site, "src/data/release.json"),
    `${JSON.stringify(readRelease(changelog, latest), null, 2)}\n`,
);
