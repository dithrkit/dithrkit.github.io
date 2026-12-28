// The small game that the clip plays, as files in a folder: node tools/clip/make.mjs <folder>
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const folder = process.argv[2];
if (!folder) throw new Error("Which folder?");

// The 16 colors of a new project, and three greens after them
const PALETTE =
    "000000 1d2b53 7e2553 008751 ab5236 5f574f c2c3c7 fff1e8 ff004d ffa300 ffec27 00e436 " +
    "29adff 83769c ff77a8 ffccaa 2c6e3f 3f9a4e 68bd58";
const COLOR = { ".": 0, n: 1, b: 4, w: 7, r: 8, o: 9, y: 10, p: 14, d: 16, g: 17, l: 18 };

// Sprite 1, the dog, is empty: the clip draws it
const SPRITES = {
    2: [
        "gggggggg",
        "gggggggg",
        "gggggggg",
        "gggggggg",
        "gggggggg",
        "gggggggg",
        "gggggggg",
        "gggggggg",
    ],
    3: [
        "gggggggg",
        "gggggggg",
        "ggglggGG",
        "glglgggg",
        "gglglggg",
        "gglllggg",
        "gggggggg",
        "gggggggg",
    ],
    4: [
        "gggggggg",
        "ggggwggg",
        "gggwywgg",
        "ggggwggg",
        "gggglggg",
        "ggglgggg",
        "gggggggg",
        "gggggggg",
    ],
    5: [
        "ggllllgg",
        "gllglllg",
        "lglllgll",
        "lllgllld",
        "lgllldld",
        "dlldlldd",
        "gddddddg",
        "gggddggg",
    ],
    6: [
        "........",
        "ww...ww.",
        "wwwwwww.",
        ".wwwww..",
        "wwwwwww.",
        "ww...ww.",
        "........",
        "........",
    ],
    7: [
        ".rr.rr..",
        "rrrrrrr.",
        "rrrrrrr.",
        ".rrrrr..",
        "..rrr...",
        "...r....",
        "........",
        "........",
    ],
};

const GROUND = [
    "####################",
    "#,....#...,.....,..#",
    "#.........#...*....#",
    "#..*...,..#.......,#",
    "#.........#..,.#...#",
    "###..#....#....##.##",
    "#.........#.......*#",
    "#.,...*...#..,.....#",
    "#.................,#",
    "#...,...###..*.....#",
    "####################",
];
const BONES = [
    [5, 2],
    [9, 2],
    [9, 6],
    [13, 8],
    [18, 8],
    [18, 6],
];

const hex = (n) => n.toString(16).padStart(2, "0");
const sheet = Array.from({ length: 128 }, () => Array(128).fill(0));
for (const [sprite, rows] of Object.entries(SPRITES))
    rows.forEach((row, y) =>
        [...row.toLowerCase()].forEach((cell, x) => (sheet[y][sprite * 8 + x] = COLOR[cell])),
    );
const flags = Array.from({ length: 64 }, () => Array(32).fill(0));
flags[0][5 * 2 + 1] = 1; // two bytes a sprite, the high one first
const layer = (name, cells) => ({ name, type: "tilelayer", data: cells.flat() });
const ground = GROUND.map((row) => [...row].map((c) => ({ ".": 3, ",": 4, "*": 5, "#": 6 })[c]));
const bones = GROUND.map((row) => [...row].map(() => 0));
for (const [x, y] of BONES) bones[y][x] = 7;

const text = (rows) => rows.map((row) => row.map(hex).join("")).join("\n") + "\n";
const json = (value) => JSON.stringify(value, null, 4) + "\n";
mkdirSync(join(folder, "src"), { recursive: true });
cpSync(new URL("cart/src/main.ts", import.meta.url), join(folder, "src/main.ts"));
writeFileSync(join(folder, "palette.hex"), PALETTE.split(" ").join("\n") + "\n");
writeFileSync(join(folder, "sprites.hex"), text(sheet));
writeFileSync(join(folder, "flags.hex"), text(flags));
writeFileSync(
    join(folder, "garden.json"),
    json({
        name: "garden",
        width: GROUND[0].length,
        height: GROUND.length,
        layers: [layer("ground", ground), layer("bones", bones)],
    }),
);
const cart = JSON.parse(readFileSync(join(folder, "cart.json"), "utf8"));
Object.assign(cart, { title: "Good Dog", maps: ["garden.json"] });
Object.assign(cart.display, { width: 160, height: 88 });
Object.assign(cart.sprites, { sheet: "sprites.hex", flags: "flags.hex", flagNames: ["solid"] });
writeFileSync(join(folder, "cart.json"), json(cart));
