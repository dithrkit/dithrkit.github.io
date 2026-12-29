import type { Game } from "../data/games";
import { over } from "../lib/dither";
import { drawBoot, LEAVES, SHOWN, SKIPS } from "./boot";
import { CART, drawCart, SMALL_LOGO } from "./cartridge";
import {
    clamp,
    contextOf,
    MARKS,
    PAINT,
    sieve,
    stamp,
    surface,
    widthOf,
    wrap,
    wrapEven,
    write,
} from "./pixels";
import type { Box } from "./monitor";
import { calm } from "./util";

// What the arcade's screen shows, but for the games themselves. All of it is in the pixels of a
// small screen, and the covers of the cartridges have smaller ones of their own.

export type State = "off" | "boot" | "home" | "insert" | "load" | "play";

export interface Row {
    /** What the row's element is called, and where it is found again */
    name: string;
    label: string;
    value?: string;
    hot?: boolean;
}

/** How long the cartridge takes from its place into the slot, in seconds */
export const INSERT = 0.72;
const CHANGE = 0.4; // of the picture behind the cartridges
const NOTE = 1.8;

type Way = "tall" | "wide" | "side";

const HOMELY: State[] = ["off", "boot", "home", "insert"];

export class Screen {
    readonly canvas = surface(480, 270);
    private readonly context = contextOf(this.canvas);
    /** The size in its own pixels, and how many the canvas has for each */
    width = 480;
    height = 270;
    private detail = 1;
    private way: Way = "wide";
    /** What is large enough for a finger */
    private finger = 27;

    state: State = "home";
    /** When the state began, in seconds */
    since = 0;
    chosen = 0;
    /** Where the row of cartridges is: the number of the one in front, and parts on the way */
    place = 0;
    held = false;
    touch = false;
    /** When the boot screen was pressed away, or less than 0 */
    skipped = -1;
    /** The one that the pointer is over */
    over = "";
    menu: { title: string; text: string; rows: Row[]; row: number; since: number } | null = null;
    note = { text: "", since: -9 };
    /** Whether the game that plays wants the phone turned, and where its picture ends */
    hint: number | null = null;
    /** Where each of the things that can be pressed was drawn, by its name */
    readonly spots = new Map<string, Box>();

    private readonly covers: HTMLImageElement[];
    private readonly stills = new Map<number, HTMLImageElement>();
    private readonly carts = new Map<string, HTMLCanvasElement>();
    private readonly behind = new Map<number, HTMLCanvasElement>();
    private back = { now: 0, before: 0, since: -9 };
    private last = 0;
    private seen = "";
    private fresh = true;
    private sheet = surface(1, 1);
    private boot: { canvas: HTMLCanvasElement; image: ImageData } | null = null;

    constructor(private readonly games: readonly Game[]) {
        this.covers = games.map((game, i) => {
            const image = new Image();
            image.addEventListener("load", () => {
                for (const key of this.carts.keys()) {
                    if (key.startsWith(`${i} `)) this.carts.delete(key);
                }
                this.change();
            });
            image.src = `/screens/${game.id}-cover.png`;
            return image;
        });
    }

    /** Has the next draw do something, also when nothing moves. */
    change(): void {
        this.fresh = true;
    }

    go(state: State, now: number): void {
        this.state = state;
        this.since = now;
        this.change();
    }

    /** Puts a cartridge in front without a move. */
    jump(chosen: number): void {
        this.chosen = this.place = this.back.now = this.back.before = chosen;
        this.change();
    }

    say(text: string, now: number): void {
        this.note = { text, since: now };
        this.change();
    }

    /**
     * Takes the size of the glass, in the pixels of the visitor's screen. Its own are as large as
     * leaves room for a cartridge and the words.
     */
    resize(wide: number, high: number, touch: boolean, side: boolean): void {
        this.touch = touch;
        const tall = wide < high;
        const [want, least] = tall ? [222, 290] : side ? [200, 180] : [272, 256];
        let dots = Math.max(1, Math.round(Math.min(wide, high) / want));
        while (dots > 1 && high / dots < least) dots--;
        this.width = Math.round(wide / dots);
        this.height = Math.round(high / dots);
        if (tall) this.way = "tall";
        else this.way = side && this.height < 256 ? "side" : "wide";
        this.finger = clamp(Math.ceil((40 * devicePixelRatio) / dots), 24, 32);
        // More than three would make each move of the large canvas slow
        const detail = Math.min(dots, 3);
        if (detail !== this.detail) this.carts.clear();
        this.detail = detail;
        this.canvas.width = this.width * detail;
        this.canvas.height = this.height * detail;
        this.behind.clear();
        this.change();
    }

    /** How far the next cartridge is from the one in front. */
    get gap(): number {
        return { tall: 128, wide: 142, side: 84 }[this.way];
    }

    /** Draws a moment, and says whether anything is new since the one before. */
    draw(now: number): boolean {
        const passed = Math.min(0.05, now - this.last);
        this.last = now;
        const moves = this.move(now, passed);
        const bob = calm.matches ? 0 : Math.round(1.5 + 1.5 * Math.sin(now * 2.2));
        const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        const seen = [bob, time, this.over, this.chosen, this.menu?.row].join(" ");
        const still = !moves && !this.fresh && (seen === this.seen || !HOMELY.includes(this.state));
        if (still && !this.menu) return false;
        if (still && this.menu && now - this.menu.since > 0.3 && seen === this.seen) return false;
        this.seen = seen;
        this.fresh = false;

        const { context, detail } = this;
        this.spots.clear();
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, this.canvas.width, this.canvas.height);
        context.setTransform(detail, 0, 0, detail, 0, 0);
        context.imageSmoothingEnabled = false;
        if (this.state === "load") this.drawLoad(now);
        else if (this.state === "play") this.drawHint();
        else this.drawHome(now, bob, time);
        if (this.state === "boot") {
            this.spots.clear();
            this.drawBoot(now);
        }
        // Nothing can be pressed on a dark screen
        if (this.state === "off") this.spots.clear();
        if (this.menu) this.drawMenu(now, this.menu);
        this.drawNote(now);
        return true;
    }

    /** Moves what is on its way, and says whether anything is. */
    private move(now: number, passed: number): boolean {
        const { back } = this;
        const away = this.chosen - this.place;
        if (!this.held) {
            if (Math.abs(away) < 0.004 || calm.matches) this.place = this.chosen;
            else this.place += away * Math.min(1, passed * 11);
        }
        // The picture behind follows once the cartridges have nearly come to rest
        const settled = Math.abs(this.chosen - this.place) < 0.3 && now - back.since > CHANGE;
        if (back.now !== this.chosen && settled) {
            this.back = { now: this.chosen, before: back.now, since: now };
        }
        return (
            this.held ||
            away !== 0 ||
            this.back.now !== this.chosen ||
            now - this.back.since < CHANGE + 0.1 ||
            now - this.note.since < NOTE + 0.1 ||
            ["boot", "insert", "load"].includes(this.state)
        );
    }

    private fill(color: string | CanvasPattern, x: number, y: number, w: number, h: number): void {
        this.context.fillStyle = color;
        this.context.fillRect(x, y, w, h);
    }

    private spot(name: string, left: number, top: number, width: number, height: number): boolean {
        this.spots.set(name, { left, top, width, height });
        return this.over === name;
    }

    private stillOf(i: number): HTMLImageElement {
        let still = this.stills.get(i);
        if (!still) {
            still = new Image();
            still.addEventListener("load", () => {
                this.behind.delete(i);
                this.change();
            });
            still.src = `/screens/${this.games[i]!.still}.png`;
            this.stills.set(i, still);
        }
        return still;
    }

    /** The line that the cartridges stand on */
    private get floor(): number {
        const { height, way } = this;
        if (way === "side") return Math.round(height / 2 + 74);
        if (way === "tall") {
            const spare = Math.max(0, height - 326);
            return 176 - clamp(326 - height, 0, 16) + Math.round(spare * 0.3);
        }
        return 162 + Math.round((height - 268) * (height < 268 ? 0.5 : 0.45));
    }

    /** A game being played, darkened, and gone by dither where the words are. */
    private behindOf(i: number): HTMLCanvasElement {
        const known = this.behind.get(i);
        if (known) return known;
        const { width, height, floor, way } = this;
        const canvas = surface(width, height);
        const context = contextOf(canvas);
        context.fillStyle = PAINT.back;
        context.fillRect(0, 0, width, height);
        const still = this.stillOf(i);
        const game = this.games[i]!;
        if (still.naturalWidth) {
            const room = Math.min(height, floor + 40);
            const grown = Math.max(width / game.width, room / game.height, 1);
            const wide = Math.round(game.width * grown);
            const high = Math.round(game.height * grown);
            const [x, y] = [Math.round((width - wide) / 2), Math.round((room - high) / 2)];
            context.imageSmoothingEnabled = false;
            context.drawImage(still, x, y, wide, high);
        }
        context.fillStyle = "rgb(20 21 29 / 0.62)";
        context.fillRect(0, 0, width, height);
        context.fillStyle = PAINT.back;
        const to = way === "side" ? height : floor + 8;
        for (let y = 0; y < height; y++) {
            const gone = Math.max((y - to + 90) / 90, (26 - y) / 22);
            for (let x = 0; x < width; x++) {
                const aside = way === "side" ? (x / width - 0.42) / 0.24 : 0;
                if (over(Math.max(gone, aside), x, y)) context.fillRect(x, y, 1, 1);
            }
        }
        this.behind.set(i, canvas);
        return canvas;
    }

    private drawBehind(now: number): void {
        const { context, width, height, back } = this;
        const share = (now - back.since) / CHANGE;
        context.drawImage(this.behindOf(share < 1 ? back.before : back.now), 0, 0);
        if (share >= 1) return;
        const { sheet } = this;
        if (sheet.width !== width || sheet.height !== height) {
            sheet.width = width;
            sheet.height = height;
        }
        const over = contextOf(sheet);
        over.globalCompositeOperation = "copy";
        over.fillStyle = sieve(over, share);
        over.fillRect(0, 0, width, height);
        over.globalCompositeOperation = "source-in";
        over.drawImage(this.behindOf(back.now), 0, 0);
        context.drawImage(sheet, 0, 0);
    }

    private cartOf(i: number, size: 1 | 0.5, far: number): HTMLCanvasElement {
        const dark = size === 1 ? 0 : clamp(Math.round(far), 1, 2) * 0.25;
        const key = `${i} ${size} ${dark}`;
        let cart = this.carts.get(key);
        if (!cart) {
            cart = drawCart(this.covers[i]!, size, this.detail, dark);
            this.carts.set(key, cart);
        }
        return cart;
    }

    /** The middle of the cartridge in front */
    private get middle(): number {
        return Math.round(this.width * (this.way === "side" ? 0.31 : 0.5));
    }

    private drawHome(now: number, bob: number, time: string): void {
        const leaving = this.state === "insert" ? now - this.since : -1;
        this.drawBehind(now);
        this.drawCarts(bob, leaving);
        if (leaving >= 0) {
            this.drawSlot(leaving);
            return;
        }
        this.drawWords();
        this.drawBar(time);
        this.drawDots();
        if (this.way !== "wide" || this.touch) return;
        const y = this.height - 13;
        write(this.context, "small", "Arrows to choose", 14, y, PAINT.faint);
        write(this.context, "small", "Enter to play", this.width - 14, y, PAINT.faint, 1);
    }

    private drawCarts(bob: number, leaving: number): void {
        const { context, floor, middle, gap, place, width, height } = this;
        const reach = this.way === "side" ? 1.4 : 4;
        const out = clamp(leaving / 0.25);
        const near = this.games
            .map((_, i) => ({ i, away: i - place, far: Math.abs(i - place) }))
            .filter(({ far }) => far < reach)
            .sort((one, two) => two.far - one.far);
        for (const { i, away, far } of near) {
            const front = far < 0.02 && i === this.chosen;
            const scale = Math.max(0.5, 1 - far * 0.5);
            const w = Math.round(CART.width * scale);
            const h = Math.round(CART.height * scale);
            const side = Math.sign(away);
            const from = Math.min(far, 1) * gap + Math.max(0, far - 1) * 96 + out * width * 0.7;
            const x = Math.round(middle + side * from - w / 2);
            let y = floor - h;
            if (front && leaving < 0) y -= bob;
            if (front && leaving >= 0) {
                // A little up, and then down into the slot
                const fall = Math.max(0, (leaving - 0.3) / 0.32) ** 2;
                const lift = 10 * Math.sin(Math.min(leaving / 0.3, 1) * Math.PI * 0.5);
                y += Math.round(fall * (height - floor + h + 10) - lift);
            }
            if (x > width || x + w < 0) continue;
            const cart = this.cartOf(i, scale > 0.62 ? 1 : 0.5, far);
            // On its way it has a size that no pixels fit
            context.imageSmoothingEnabled = scale !== 1 && scale !== 0.5;
            if (leaving < 0) {
                // What the floor gives back of it
                context.save();
                context.globalAlpha = 0.22;
                context.translate(x, 2 * floor - y - h + 1);
                context.scale(1, -1);
                context.beginPath();
                context.rect(0, -14, w, 14);
                context.clip();
                context.drawImage(cart, 0, -h, w, h);
                context.restore();
            }
            context.drawImage(cart, x, y, w, h);
            if (leaving < 0) this.spot(`cart-${this.games[i]!.id}`, x, floor - h, w, h);
        }
        context.imageSmoothingEnabled = false;
    }

    private drawSlot(leaving: number): void {
        const { width, height } = this;
        const up = Math.round(clamp(leaving / 0.25) * 20);
        const wide = 204;
        const x = Math.round(this.middle - wide / 2);
        const y = height - up;
        this.fill(PAINT.back, 0, y + 6, width, up);
        this.fill("#36383e", x, y, wide, up);
        this.fill("#8b8d94", x, y, wide, 1);
        this.fill("#050507", x + 12, y + 5, wide - 24, 4);
        this.fill(leaving > 0.62 ? PAINT.coral : "#4a1f28", x + wide - 9, y + 5, 4, 3);
    }

    private drawWords(): void {
        const { context, width, height, floor, way, middle, touch } = this;
        const game = this.games[this.chosen]!;
        const side = way === "side";
        const x = side ? Math.round(width * 0.63) : middle;
        const room = side ? width - x - 14 : Math.min(width - 24, 430);
        const align = side ? 0 : 0.5;
        const high = touch ? this.finger : 20;
        let y = floor + 15;
        if (side) y = Math.max(28, Math.round(height / 2 - 78));
        else if (way === "tall") y = floor + (height < 326 ? 17 : 24);

        let top = y + 23 + 26 + 5;
        if (side) top = height - 46;
        else if (way === "tall") top = Math.min(height - 48, floor + 24 + 23 + 52 + 10);
        const wide = side ? room : way === "tall" ? width - 40 : 108;
        this.drawPlay(side ? x : Math.round(x - wide / 2), top, wide, high);

        // Between two cartridges there is nothing to say
        if (Math.abs(this.place - this.chosen) > 0.45) return;
        if (game.demo) {
            const mark = widthOf("small", "Demo") + 6;
            const all = widthOf("large", game.title) + 7 + mark;
            const from = side ? x : Math.round(x - all / 2);
            const at = from + write(context, "large", game.title, from, y, PAINT.white) + 7;
            this.fill(PAINT.aqua, at, y + 5, mark, 11);
            write(context, "small", "Demo", at + 3, y + 7, PAINT.ink);
        } else {
            write(context, "large", game.title, x, y, PAINT.white, align);
        }
        y += 23;
        const text = touch && game.touch.includes("keyboard") ? game.touch : "";
        const words = `${game.text} ${text}`.trim();
        const space = top - 2 - y;
        // In small letters where the large ones have no room
        const large = wrap("text", words, room).length * 13 <= space;
        const [font, step] = large ? (["text", 13] as const) : (["small", 11] as const);
        const lines = side ? wrap(font, words, room) : wrapEven(font, words, room);
        for (const line of lines.slice(0, Math.floor(space / step))) {
            write(context, font, line, x, y, PAINT.soft, align);
            y += step;
        }
    }

    private drawPlay(x: number, y: number, wide: number, high: number): void {
        const { context } = this;
        const lit = this.spot("play", x, y, wide, high);
        this.fill(lit ? PAINT.white : PAINT.peach, x + 1, y, wide - 2, high);
        context.fillRect(x, y + 1, wide, high - 2);
        this.fill("#d98f5f", x + 1, y + high - 2, wide - 2, 2);
        const at = Math.round(x + (wide - widthOf("textBold", "Play") - 12) / 2);
        context.fillStyle = PAINT.ink;
        for (let i = 0; i < 4; i++) {
            context.fillRect(at + i * 2, Math.round(y + high / 2) - 5 + i, 2, 8 - i * 2);
        }
        write(context, "textBold", "Play", at + 12, y + Math.round((high - 15) / 2) + 1, PAINT.ink);
    }

    private drawBar(time: string): void {
        const { context, width, way } = this;
        const lit = this.spot("logo", 6, 1, 39, 21);
        context.fillStyle = lit ? PAINT.white : PAINT.cream;
        stamp(context, SMALL_LOGO, 12, 7);
        const space = way === "tall" ? 11 : 14;
        let x = width - 12;
        if (way !== "tall") x -= write(context, "small", time, x, 8, PAINT.faint, 1) + space;
        for (const [name, label] of [
            ["github", "GitHub"],
            ["docs", "Docs"],
            ["features", "Features"],
        ] as const) {
            const wide = widthOf("smallBold", label);
            const under = this.spot(name, x - wide - 5, 1, wide + 10, 21);
            write(context, "smallBold", label, x, 8, under ? PAINT.white : PAINT.peach, 1);
            x -= wide + space;
        }
    }

    /** Where in the row the one in front is. The demos stand apart. */
    private drawDots(): void {
        const wide = this.games.length * 7 + 5;
        const y = this.height - (this.way === "tall" ? 12 : 8);
        let x = Math.round(this.middle - wide / 2);
        this.games.forEach(({ demo }, i) => {
            if (demo && !this.games[i - 1]?.demo) x += 5;
            this.fill(i === this.chosen ? PAINT.peach : "#4a5068", x, y, 3, 3);
            x += 7;
        });
    }

    private drawLoad(now: number): void {
        const { context, width, height, touch } = this;
        const game = this.games[this.chosen]!;
        this.fill(PAINT.back, 0, 0, width, height);
        const x = width / 2;
        const y = Math.round(height / 2) - 34;
        write(context, "large", game.title, x, y, PAINT.white, 0.5);
        const lines = wrap("text", touch ? game.touch : game.keys, Math.min(width - 24, 300));
        lines.forEach((line, i) => {
            write(context, "text", line, x, y + 26 + i * 13, PAINT.soft, 0.5);
        });
        MARKS.forEach((color, i) => {
            const on = ((now - this.since) % 1.2) - i * 0.12;
            if (on >= 0 && on < 0.7) this.fill(color, Math.round(x) - 17 + i * 10, y + 72, 4, 4);
        });
    }

    private drawHint(): void {
        const { context, width, height, hint } = this;
        if (hint === null || this.menu) return;
        const y = Math.round(hint * height) + 20;
        write(context, "textBold", "Turn your phone", width / 2, y, PAINT.peach, 0.5);
        write(context, "textBold", "for a bigger picture", width / 2, y + 15, PAINT.peach, 0.5);
    }

    private drawMenu(now: number, menu: NonNullable<Screen["menu"]>): void {
        const { context, width, height, touch } = this;
        const { title, rows, since } = menu;
        this.spots.clear();
        const wide = Math.min(width - 20, 196);
        const row = touch ? (height < 215 ? 22 : 25) : 19;
        const all = 27 + rows.length * row + 6;
        // How the game is played, if there is room to say it
        let lines = menu.text ? wrap("small", menu.text, wide - 24) : [];
        if (all + lines.length * 10 + 5 > height - 8) lines = [];
        const told = lines.length ? lines.length * 10 + 5 : 0;
        const high = all + told;
        const x = Math.round((width - wide) / 2);
        const y = Math.max(3, Math.round((height - high) / 2));
        this.fill(sieve(context, clamp((now - since) / 0.16) * 0.56), 0, 0, width, height);
        this.fill(PAINT.aqua, x - 2, y - 2, wide + 4, high + 4);
        this.fill(PAINT.ink, x, y, wide, high);
        this.spot("panel", x, y, wide, high);
        write(context, "textBold", title, x + 12, y + 8, PAINT.white);
        lines.forEach((line, i) => {
            write(context, "small", line, x + 12, y + 25 + i * 10, PAINT.soft);
        });
        rows.forEach(({ name, label, value, hot }, i) => {
            const top = y + 27 + told + i * row;
            const text = top + Math.floor((row - 13) / 2);
            this.spot(name, x + 4, top, wide - 8, row);
            const on = i === menu.row;
            if (on) this.fill(hot ? PAINT.coral : PAINT.teal, x + 4, top, wide - 8, row);
            const plain = hot ? PAINT.coral : PAINT.cream;
            write(context, "text", label, x + 12, text, on && hot ? PAINT.ink : plain);
            if (value) write(context, "text", value, x + wide - 12, text, PAINT.peach, 1);
        });
    }

    private drawNote(now: number): void {
        const { text, since } = this.note;
        if (!text || now - since > NOTE) return;
        const wide = widthOf("text", text) + 20;
        this.fill(PAINT.peach, Math.round((this.width - wide) / 2), 26, wide, 23);
        write(this.context, "text", text, this.width / 2, 31, PAINT.ink, 0.5);
    }

    private drawBoot(now: number): void {
        const { width, height, since, skipped } = this;
        const times = Math.round(Math.min(height / 120, width / 137));
        const dot = Math.max(1, times);
        const [wide, high] = [Math.ceil(width / dot), Math.ceil(height / dot)];
        if (this.boot?.canvas.width !== wide || this.boot.canvas.height !== high) {
            this.boot = { canvas: surface(wide, high), image: new ImageData(wide, high) };
        }
        const { canvas, image } = this.boot;
        // Pressed away it goes straight to the finished logo, and is quick to give way
        const time = skipped < 0 ? Math.max(0, now - since) : SHOWN + now - skipped;
        const gone = (time - SHOWN) / (skipped < 0 ? LEAVES : SKIPS);
        drawBoot(image, time, gone);
        contextOf(canvas).putImageData(image, 0, 0);
        this.context.drawImage(canvas, 0, 0, wide * dot, high * dot);
    }

    /** Whether the boot screen has given way to the cartridges. */
    booted(now: number): boolean {
        const { since, skipped } = this;
        return skipped < 0 ? now - since >= SHOWN + LEAVES : now - skipped >= SKIPS;
    }
}
