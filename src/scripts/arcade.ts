import { GAMES, sourceOf, type Game } from "../data/games";
import { GAMES_URL } from "../lib/games-url";
import { playChime } from "./boot";
import { bend, bendScreen, hasStarted, skipBoot, unbend, type BentScreen } from "./crt";
import { makeGlass } from "./glass";
import { drawMonitor, type Box, type Key, type Monitor } from "./monitor";
import { clamp } from "./pixels";
import { INSERT, Screen, type Row, type State } from "./screen";
import { calm, find } from "./util";

const REST = 0.08; // the time without a move after which a swipe has ended, in seconds
const FADE = 3000; // the time without a touch after which the ✕ goes
const FUZZ = 0.32; // of the picture between a game and the arcade, in seconds
const TUBE = 0.4; // the longest that it takes to go on or off
const PATIENCE = 20000; // the longest that a game loads unseen: then its page may say why

const stage = find("#stage");
const glass = find("#glass");
const picture = find<HTMLCanvasElement>("#picture");
const monitor = find<HTMLCanvasElement>("#monitor");
const controls = find("#controls");
const play = find<HTMLAnchorElement>("#play");
const about = find("#about");
const menu = find("#menu");
const leave = find<HTMLButtonElement>("#leave");
const keys = {
    eject: find<HTMLButtonElement>("#eject"),
    menu: find<HTMLButtonElement>("#open"),
    power: find<HTMLButtonElement>("#power"),
};
const spots = [...controls.querySelectorAll<HTMLElement>("[data-spot]")];
const places = spots.filter((one): one is HTMLAnchorElement => Boolean(one.dataset["game"]));
const touch = matchMedia("(pointer: coarse)");

const screen = new Screen(GAMES);
const show = makeGlass(picture, () => screen.change());

let inside: Game | null = null;
let frame: HTMLIFrameElement | null = null;
/** Counts what the visitor asked for, so that a game on its way gives up for a newer one */
let job = 0;
let bent: BentScreen | null = null;
let stopSkipping: (() => void) | null = null;
let hush: (() => void) | null = null;
let lined = stored(localStorage, "arcade-crt") !== "off";
/** Whether a phone's game has all of the window, without the monitor */
let bare = false;
let turnedAt = -9;
let fuzzAt = -9;
let pressed: Key | null = null;

const seconds = (): number => performance.now() / 1000;
const page = (game: Game): string => `${GAMES_URL}${game.id}/`;
const front = (): Game => GAMES[screen.chosen]!;

function stored(where: Storage, name: string, value?: string): string | null {
    try {
        if (value !== undefined) where.setItem(name, value);
        return where.getItem(name);
    } catch {
        return null; // Nothing can be kept here
    }
}

/** Puts an element over a box, in CSS pixels. */
function cover(element: HTMLElement, { left, top, width, height }: Box): void {
    Object.assign(element.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
    });
}

// --- What is where ---

function drawCase(): Monitor {
    const room = { width: stage.clientWidth, height: stage.clientHeight };
    const side = isSide();
    const look = { on: screen.state !== "off", loaded: Boolean(inside), pressed };
    return drawMonitor(monitor, room, { touch: touch.matches, side }, look);
}

/** Whether this is a phone on its side, whose height is what is short */
function isSide(): boolean {
    const { clientWidth: width, clientHeight: height } = stage;
    return touch.matches && width > height && height < 520;
}

function layOut(): void {
    if (!stage.clientWidth || !stage.clientHeight) return;
    const { glass: box, keys: at } = drawCase();
    monitor.hidden = bare;
    find("#keys").hidden = bare;
    const all = { left: 0, top: 0, width: stage.clientWidth, height: stage.clientHeight };
    cover(glass, bare ? all : box);
    for (const [key, place] of Object.entries(at)) cover(keys[key as Key], place);
    const dots = devicePixelRatio || 1;
    picture.width = Math.round(glass.clientWidth * dots);
    picture.height = Math.round(glass.clientHeight * dots);
    screen.resize(picture.width, picture.height, touch.matches, isSide());
    fitFrame();
}

/**
 * The game's page has all of the glass. For a game that keeps its shape it has whole screen
 * pixels for each of the game's, and is scaled down so that the game is as large as it can be.
 */
function fitFrame(): void {
    screen.hint = null;
    if (!frame || !inside) return;
    const { clientWidth: wide, clientHeight: high } = glass;
    let scale = 1;
    if (!inside.fills) {
        const dots = devicePixelRatio || 1;
        const each = Math.min(wide / inside.width, high / inside.height);
        const whole = Math.max(1, Math.ceil(each * dots - 0.02));
        scale = whole / dots / each;
        const upright = touch.matches && wide < high;
        if (upright && screen.state === "play") {
            screen.hint = 0.5 + (each * inside.height) / high / 2;
        }
    }
    Object.assign(frame.style, {
        width: `${Math.ceil(wide * scale)}px`,
        height: `${Math.ceil(high * scale)}px`,
        transform: scale === 1 ? "" : `scale(${1 / scale})`,
    });
    screen.change();
}

/** Lays the links and buttons over what was drawn for them. */
function placeSpots(): void {
    const { clientWidth: width, clientHeight: height } = glass;
    /** Where a place of the screen shows on the glass, in CSS pixels */
    const at = (x: number, y: number): [number, number] => {
        const [u, v] = unbend((x / screen.width) * 2 - 1, (y / screen.height) * 2 - 1);
        return [((u + 1) / 2) * width, ((v + 1) / 2) * height];
    };
    for (const one of spots) {
        const box = screen.spots.get(one.dataset["spot"]!);
        one.classList.toggle("away", !box);
        if (!box) continue;
        const [left, top] = at(box.left, box.top);
        const [right, bottom] = at(box.left + box.width, box.top + box.height);
        cover(one, { left, top, width: right - left, height: bottom - top });
    }
}

// --- What the glass shows ---

function setState(state: State): void {
    screen.go(state, seconds());
    stage.dataset["state"] = state;
    keys.eject.disabled = !inside;
    keys.power.setAttribute("aria-pressed", String(state !== "off"));
    drawCase();
}

/** How far the beam of the tube has opened, across and up. */
function opening(now: number): readonly [number, number] {
    const since = calm.matches ? 9 : now - turnedAt;
    if (screen.state !== "off") {
        return [clamp(since / 0.14, 0.01), clamp((since - 0.12) / 0.2, 0.006)];
    }
    return [clamp(1.15 - Math.max(0, since - 0.16) / 0.2), Math.max(0.006, 1 - since / 0.16)];
}

let wasMoving = false;
function draw(): void {
    requestAnimationFrame(draw);
    const now = seconds();
    if (screen.state === "boot" && screen.booted(now)) setState("home");
    const fuzz = calm.matches ? 0 : clamp(1 - (now - fuzzAt) / FUZZ);
    const moving = fuzz > 0 || now - turnedAt < TUBE + 0.1;
    // One more after the last, which shows it at rest
    const drawn = screen.draw(now);
    if (!drawn && !moving && !wasMoving) return;
    wasMoving = moving;
    if (drawn) placeSpots();
    const open = opening(now);
    show?.(screen.canvas, { open, fuzz, rows: screen.height, lined, time: now });
}

/** Shows a game's cartridge in front, without starting it. */
function choose(game: Game, { focus = false, jump = false } = {}): void {
    const i = GAMES.indexOf(game);
    if (jump) screen.jump(i);
    screen.chosen = i;
    screen.change();
    play.href = page(game);
    play.setAttribute("aria-label", `Play ${game.title}`);
    const how = touch.matches ? game.touch : game.keys;
    about.textContent = `${game.title}. ${game.text} ${how}`;
    if (!focus) return;
    const place = places[i]!;
    // One that comes from outside the glass has no place there yet
    place.classList.remove("away");
    place.focus({ preventScroll: true });
}

function boot(sound: boolean): void {
    stored(sessionStorage, "arcade-booted", "yes");
    if (calm.matches) return setState("home");
    screen.skipped = -1;
    setState("boot");
    hush = sound ? playChime() : null;
}

function skip(): void {
    if (screen.state !== "boot" || screen.skipped >= 0) return;
    screen.skipped = seconds();
    hush?.();
}

function power(): void {
    closeMenu();
    hush?.();
    turnedAt = seconds();
    if (screen.state === "off") return boot(true);
    const playing = Boolean(inside);
    takeOut();
    setState("off");
    if (playing) history.back();
}

// --- Games ---

/** Bends the game's picture once there is one. */
function bendSoon(mine: number): void {
    if (mine !== job || bent) return;
    // The page of another site can't be read: there the game stays flat in the monitor
    if (!frame?.contentDocument) return;
    if (hasStarted(frame)) bent = bendScreen(frame, lined);
    else setTimeout(bendSoon, 50, mine);
}

/** Resolves once a game's page has something to show: the game, or what went wrong. */
async function opened(loading: HTMLIFrameElement): Promise<void> {
    await new Promise((done) => loading.addEventListener("load", done, { once: true }));
    const { contentDocument: inner, contentWindow: player } = loading;
    if (!inner?.querySelector("#canvas")) return;
    let failed = false;
    player?.addEventListener("dithr:error", () => (failed = true));
    const until = performance.now() + PATIENCE;
    while (loading.isConnected && !failed && performance.now() < until) {
        if (hasStarted(loading) && !inner.getElementById("dithr-boot")) return;
        await new Promise((done) => setTimeout(done, 16));
    }
}

async function insert(game: Game): Promise<void> {
    const mine = ++job;
    choose(game);
    screen.place = screen.chosen;
    inside = game;
    setState(calm.matches ? "load" : "insert");

    const loading = document.createElement("iframe");
    loading.title = game.title;
    loading.allow = "autoplay; fullscreen; gamepad; screen-wake-lock";
    loading.className = "waits";
    loading.src = page(game);
    frame = loading;
    fitFrame();
    picture.before(loading);
    stopSkipping = skipBoot(loading);
    let ready = false;
    const open = opened(loading).then(() => (ready = true));
    if (!calm.matches) await new Promise((done) => setTimeout(done, INSERT * 1000));
    if (mine !== job) return;
    if (!ready) setState("load");
    await open;
    if (mine !== job) return;

    stopSkipping();
    fuzzAt = seconds();
    setState("play");
    loading.classList.remove("waits");
    fitFrame();
    if (!screen.menu) loading.focus({ preventScroll: true });
    bendSoon(mine);
    for (const type of ["pointerdown", "pointermove"]) {
        loading.contentDocument?.addEventListener(type, reveal, { passive: true });
    }
}

function takeOut(): void {
    job++;
    stopSkipping?.();
    frame?.remove();
    frame = null;
    bent = null;
    inside = null;
    unfill();
}

/** Starts the one in front, as a step of its own in the history. */
function start(): void {
    if (screen.state !== "home") return;
    const { id } = front();
    history.replaceState(null, "", `#${id}`);
    history.pushState(null, "", `#${id}`);
    void insert(front());
}

/**
 * The address has the game that was chosen, and playing it is a step of its own in the
 * history. So Back takes the cartridge out, and no link or step starts a game by itself.
 */
function follow(): void {
    closeMenu();
    const played = inside;
    takeOut();
    const game = GAMES.find(({ id }) => id === location.hash.slice(1));
    if (game) choose(game, { jump: true });
    if (!played) return;
    fuzzAt = seconds();
    setState("home");
    // Where it was taken from, so that the next one is a key away
    choose(game ?? played, { focus: true });
}

// --- All of the screen ---

let fading = 0;

/** Shows the ✕ for a while. */
function reveal(): void {
    clearTimeout(fading);
    leave.classList.remove("faded");
    // The touches on a page of another site can't be seen, so there it could not come back
    if (!bare || !frame?.contentDocument) return;
    fading = window.setTimeout(() => leave.classList.add("faded"), FADE);
}

const isFull = (): boolean => bare || Boolean(document.fullscreenElement);

/**
 * Gives the monitor the whole screen. On a phone a game gets all of it, without the monitor, or
 * all of the window where a page can't have the screen.
 */
async function fill(): Promise<void> {
    if (touch.matches && inside) {
        bare = true;
        leave.hidden = false;
        reveal();
        layOut();
    }
    try {
        await stage.requestFullscreen({ navigationUI: "hide" });
    } catch {
        // Refused, or there is no such thing
    }
}

function unfill(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    if (!bare) return;
    bare = false;
    leave.hidden = true;
    layOut();
    frame?.focus({ preventScroll: true });
}

// --- The menu ---

/** The rows of the menu that make sense now, as they are on the page. */
function rows(): HTMLElement[] {
    const now = inside ? "play" : "home";
    const canFill = document.fullscreenEnabled || (touch.matches && Boolean(inside));
    return [...menu.querySelectorAll<HTMLElement>("[data-spot]")].filter((row) => {
        if (row.dataset["spot"] === "full" && !canFill && !isFull()) return false;
        return !row.dataset["for"] || row.dataset["for"] === now;
    });
}

function fillMenu(): void {
    find("[data-spot=resume]", menu).textContent = inside ? "Keep playing" : "Back";
    find("[data-spot=full]", menu).textContent = isFull() ? "Exit fullscreen" : "Fullscreen";
    find("[data-spot=crt]", menu).setAttribute("aria-pressed", String(lined));
    find<HTMLAnchorElement>("[data-spot=source]", menu).href = sourceOf(front());
    const shown = rows();
    for (const row of menu.querySelectorAll<HTMLElement>("[data-spot]")) {
        row.hidden = !shown.includes(row);
    }
    if (!screen.menu) return;
    screen.menu.rows = shown.map((row): Row => {
        const name = row.dataset["spot"]!;
        const label = row.textContent.trim();
        return {
            name,
            label,
            hot: name === "out",
            ...(name === "crt" && { value: lined ? "On" : "Off" }),
        };
    });
    screen.change();
}

function openMenu(): void {
    if (screen.menu || ["off", "boot", "insert"].includes(screen.state)) return;
    const game = inside;
    const how = touch.matches ? game?.touch : game?.keys;
    const title = game?.title ?? "Menu";
    screen.menu = { title, text: how ?? "", rows: [], row: 0, since: seconds() };
    fillMenu();
    menu.hidden = false;
    controls.classList.add("asked");
    // Laid out before it takes the keyboard, as what is away can't
    for (const row of rows()) row.classList.remove("away");
    rows()[0]!.focus({ preventScroll: true });
}

function closeMenu(): void {
    if (!screen.menu) return;
    screen.menu = null;
    menu.hidden = true;
    controls.classList.remove("asked");
    screen.change();
    if (screen.state === "play") frame?.focus({ preventScroll: true });
    else keys.menu.focus({ preventScroll: true });
}

function setLines(): void {
    lined = !lined;
    stored(localStorage, "arcade-crt", lined ? "on" : "off");
    bent?.setLines(lined);
    fillMenu();
}

async function copyLink(): Promise<void> {
    if (!inside) return;
    const link = new URL(page(inside), location.href).href;
    try {
        await navigator.clipboard.writeText(link);
        closeMenu();
        screen.say("Link copied", seconds());
    } catch {
        location.assign(link);
    }
}

const ACTS: Record<string, () => void> = {
    resume: closeMenu,
    full: () => {
        const full = isFull();
        closeMenu();
        if (full) unfill();
        else void fill();
    },
    crt: setLines,
    share: () => void copyLink(),
    out: () => history.back(),
    play: start,
};

// --- Fingers, pointers and keys ---

/** Whether a click is for this page, and not to open a tab. */
const isPlain = (event: MouseEvent): boolean =>
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

interface Drag {
    from: number;
    place: number;
    x: number;
    time: number;
    speed: number;
    moved: boolean;
}

function listen(): void {
    let drag: Drag | null = null;
    /** Where a pointer is across the screen, in its own pixels */
    function across(event: PointerEvent): number {
        const { left, top, width, height } = glass.getBoundingClientRect();
        const [x] = bend(
            ((event.clientX - left) / width) * 2 - 1,
            ((event.clientY - top) / height) * 2 - 1,
        );
        return ((x + 1) / 2) * screen.width;
    }
    controls.addEventListener("pointerdown", (event) => {
        if (screen.state === "boot") return skip();
        if (screen.state !== "home" || screen.menu || event.button) return;
        const x = across(event);
        const time = seconds();
        drag = { from: x, place: screen.place, x, time, speed: 0, moved: false };
    });
    addEventListener("pointermove", (event) => {
        if (!drag) return;
        const x = across(event);
        const by = x - drag.from;
        if (!drag.moved && Math.abs(by) < 6) return;
        drag.moved = true;
        const time = seconds();
        const passed = Math.max(0.004, time - drag.time);
        // What was before a rest counts for nothing
        const before = passed > REST ? 0 : 0.6 * drag.speed;
        Object.assign(drag, { x, time, speed: before + (0.4 * (x - drag.x)) / passed });
        screen.held = true;
        screen.place = clamp(drag.place - by / screen.gap, -0.35, GAMES.length - 0.65);
        const near = GAMES[clamp(Math.round(screen.place), 0, GAMES.length - 1)]!;
        if (near !== front()) choose(near);
    });
    let dragged = false;
    function letGo(): void {
        if (!drag) return;
        const { moved } = drag;
        const speed = seconds() - drag.time > REST ? 0 : drag.speed;
        drag = null;
        screen.held = false;
        dragged = moved;
        if (!moved) return;
        // A quick swipe goes on for a bit
        const to = Math.round(screen.place - (speed * 0.16) / screen.gap);
        choose(GAMES[clamp(to, 0, GAMES.length - 1)]!);
    }
    addEventListener("pointerup", letGo);
    addEventListener("pointercancel", letGo);
    controls.addEventListener("dragstart", (event) => event.preventDefault());

    controls.addEventListener("click", (event) => {
        const wasDragged = dragged;
        dragged = false;
        const { target } = event;
        const one = target instanceof Element ? target.closest<HTMLElement>("[data-spot]") : null;
        if (wasDragged) return event.preventDefault();
        if (screen.state === "off") return power();
        // Beside the menu, but not on its frame
        if (!one && screen.menu) {
            const panel = screen.spots.get("panel");
            const { left, top, width, height } = glass.getBoundingClientRect();
            const x = ((event.clientX - left) / width) * screen.width;
            const y = ((event.clientY - top) / height) * screen.height;
            const within =
                panel &&
                x >= panel.left &&
                y >= panel.top &&
                x < panel.left + panel.width &&
                y < panel.top + panel.height;
            if (!within) closeMenu();
        }
        if (!one || !isPlain(event)) return;
        const { spot, game: id } = one.dataset;
        const game = GAMES.find((other) => other.id === id);
        const act = game ? () => (game === front() ? start() : choose(game)) : ACTS[spot!];
        if (!act) return;
        event.preventDefault();
        act();
    });
    let turned = 0;
    controls.addEventListener(
        "wheel",
        (event) => {
            const { deltaX, deltaY } = event;
            if (screen.state !== "home" || screen.menu) return;
            if (Math.abs(deltaX) < Math.abs(deltaY)) return;
            event.preventDefault();
            turned += deltaX;
            if (Math.abs(turned) < 60) return;
            choose(GAMES[clamp(screen.chosen + Math.sign(turned), 0, GAMES.length - 1)]!);
            turned = 0;
        },
        { passive: false },
    );
    for (const one of spots) {
        const name = one.dataset["spot"]!;
        const row = (): number => screen.menu?.rows.findIndex((each) => each.name === name) ?? -1;
        one.addEventListener("pointerenter", (event) => {
            if (event.pointerType === "touch") return;
            screen.over = name;
            if (screen.menu && row() >= 0) screen.menu.row = row();
        });
        one.addEventListener("pointerleave", () => (screen.over = ""));
        one.addEventListener("focus", () => {
            if (screen.menu && row() >= 0) screen.menu.row = row();
            const game = GAMES.find(({ id }) => id === one.dataset["game"]);
            // By the Tab key, and not by a click, which chooses by itself
            if (game && one.matches(":focus-visible")) choose(game);
        });
    }

    for (const [key, act] of [
        ["eject", () => inside && history.back()],
        ["menu", () => (screen.menu ? closeMenu() : openMenu())],
        ["power", power],
    ] as const) {
        const button = keys[key];
        button.addEventListener("click", act);
        for (const type of ["pointerdown", "pointerup", "pointerleave", "pointercancel"]) {
            button.addEventListener(type, () => {
                pressed = type === "pointerdown" ? key : null;
                drawCase();
            });
        }
    }
    addEventListener("keydown", onKey);
    leave.addEventListener("click", unfill);
    document.addEventListener("fullscreenchange", () => {
        if (!document.fullscreenElement) unfill();
        if (screen.menu) fillMenu();
    });
    addEventListener("popstate", () => {
        // A step back that taking the plug out made
        if (screen.state !== "off") follow();
    });
}

function onKey(event: KeyboardEvent): void {
    if (event.metaKey || event.altKey || event.ctrlKey) return;
    const { key } = event;
    if (screen.state === "boot") {
        if (key.length > 1 && !/^(Enter|Escape|Arrow)/.test(key)) return;
        event.preventDefault();
        return skip();
    }
    if (key === "Escape") {
        // The one that leaves fullscreen is the browser's
        if (screen.menu) closeMenu();
        else openMenu();
        return;
    }
    if (screen.menu) {
        const step = { ArrowUp: -1, ArrowDown: 1 }[key];
        const all = rows();
        if (step) event.preventDefault();
        if (step) all[(screen.menu.row + step + all.length) % all.length]!.focus();
        if (key !== "Tab") return;
        // The keyboard stays in the menu
        const at = all.indexOf(document.activeElement as HTMLElement) + (event.shiftKey ? -1 : 1);
        event.preventDefault();
        all[(at + all.length) % all.length]!.focus();
        return;
    }
    if (screen.state !== "home") return;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[key];
    const next = step && GAMES[screen.chosen + step];
    if (next) {
        event.preventDefault();
        choose(next, { focus: true });
    } else if (key === "Enter" && !(event.target as Element).closest("a, button")) {
        start();
    }
}

document.documentElement.classList.remove("starting");
if (show) {
    stage.classList.add("on");
    history.scrollRestoration = "manual";
    choose(GAMES[0]!, { jump: true });
    follow();
    listen();
    turnedAt = seconds();
    if (stored(sessionStorage, "arcade-booted")) setState("home");
    else boot(true);
    new ResizeObserver(layOut).observe(stage);
    layOut();
    requestAnimationFrame(draw);
}
