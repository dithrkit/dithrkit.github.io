const TILE = 8;
const SOLID = 0; // the flag of the bushes
const DOG = 1;
const BONE = 6;
const HEART = 7;
const SPEED = 62; // pixels a second

let x = 2 * TILE;
let y = 2 * TILE;
let left = false;
let walked = 0;
let bones = 0;
let found = 0;
let since = 0; // seconds since the last bone

export function _init(): void {
    for (let cy = 0; cy < map.height(); cy++) {
        for (let cx = 0; cx < map.width(); cx++) {
            if (map.get(cx, cy, 1) === BONE + 1) bones++;
        }
    }
}

export function _update(dt: number): void {
    const step = SPEED * dt;
    let dx = 0;
    let dy = 0;
    if (input.btn("left")) dx -= step;
    if (input.btn("right")) dx += step;
    if (input.btn("up")) dy -= step;
    if (input.btn("down")) dy += step;
    if (dx !== 0) left = dx < 0;
    walked = dx !== 0 || dy !== 0 ? walked + dt : 0;

    // To the edge of a bush, and no further
    if (!map.hits(x + dx, y, TILE, TILE, SOLID)) x += dx;
    else x = Math.round(x / TILE) * TILE;
    if (!map.hits(x, y + dy, TILE, TILE, SOLID)) y += dy;
    else y = Math.round(y / TILE) * TILE;

    since += dt;
    const cx = math.flr((x + TILE / 2) / TILE);
    const cy = math.flr((y + TILE / 2) / TILE);
    if (map.get(cx, cy, 1) === BONE + 1) {
        map.set(cx, cy, 0, 1);
        found++;
        since = 0;
    }
}

function say(text: string, tx: number, ty: number): void {
    gfx.print(text, tx + 1, ty + 1, 1);
    gfx.print(text, tx, ty, 7);
}

export function _draw(): void {
    gfx.cls(3);
    map.draw(0, 0, 0, 0);
    map.draw(0, 0, 0, 0, map.width(), map.height(), 1);

    const px = Math.round(x);
    const py = Math.round(y);
    const done = found === bones;
    const hop = done ? Math.abs(Math.sin(since * 9)) * 4 : Math.abs(Math.sin(walked * 16)) * 2;
    gfx.rectfill(px + 1, py + 7, px + 6, py + 8, 16);
    gfx.spr(DOG, px, py - Math.round(hop), 1, 1, left);
    if (found > 0 && (done || since < 0.5)) {
        gfx.spr(HEART, px, py - 9 - Math.round(Math.min(since, 0.5) * 8));
    }

    say(done ? "good dog!" : `bones ${found}/${bones}`, 3, 1);
}
