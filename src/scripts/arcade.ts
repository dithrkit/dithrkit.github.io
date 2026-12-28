import { GAMES, sourceOf, type Game } from "../data/games";
import { over } from "../lib/dither";
import { GAMES_URL } from "../lib/games-url";
import { bendScreen, canBend, hasStarted } from "./crt";
import { drawMonitor, type Box } from "./monitor";
import { calm, find } from "./util";

const FLIGHT = 420; // from the shelf to the bar
const FADE = 3000; // the time without a touch after which the ✕ goes
const SETTLE = 600; // the longest that the shelf takes to bring a cartridge along

const stage = find("#stage");
const glass = find("#glass");
const still = find<HTMLImageElement>("#still");
const scrim = find<HTMLCanvasElement>("#scrim");
const about = find("#about");
const play = find<HTMLAnchorElement>("#play");
const track = find("#track");
const port = find<HTMLImageElement>(".port .cart");
const full = find<HTMLButtonElement>("#full");
const leave = find<HTMLButtonElement>("#leave");
const more = find<HTMLDetailsElement>("#more");
const share = find<HTMLButtonElement>("#share");
const monitor = find<HTMLCanvasElement>("#monitor");
const crt = find<HTMLButtonElement>("#crt");
const places = [...track.querySelectorAll<HTMLAnchorElement>("[data-game]")];
const touch = matchMedia("(pointer: coarse)");

let shown: Game | null = null;
let inside: Game | null = null;
let frame: HTMLIFrameElement | null = null;
/** Counts what the visitor asked for, so that a game on its way gives up for a newer one */
let job = 0;
/** Takes the bent screen off the game that plays */
let flatten: (() => void) | null = null;

const page = (game: Game): string => `${GAMES_URL}${game.id}/`;
const gameOf = (place: HTMLElement): Game => GAMES.find(({ id }) => id === place.dataset["game"])!;
const placeOf = (game: Game): HTMLAnchorElement =>
    places.find((place) => place.dataset["game"] === game.id)!;

/** Shows a game on the stage, without starting it. */
function show(game: Game): void {
    if (game === shown) return;
    shown = game;
    for (const place of places) place.classList.toggle("shown", gameOf(place) === game);
    still.src = `/screens/${game.still}.png`;
    still.classList.remove("new");
    still.getBoundingClientRect(); // so that the animation starts over
    still.classList.add("new");
    const [text, keys] = about.querySelectorAll("p");
    find("h1", about).textContent = game.title;
    text!.textContent = game.text;
    keys!.textContent = touch.matches ? game.touch : game.keys;
    play.href = page(game);
    drawScrim();
}

/** Darkens the picture behind the words, by the same dither as the rest of the site. */
function drawScrim(): void {
    const scale = 4;
    const width = (scrim.width = Math.ceil(glass.clientWidth / scale));
    const height = (scrim.height = Math.ceil(glass.clientHeight / scale));
    const context = scrim.getContext("2d");
    if (!context || !width || !height) return;
    const image = context.createImageData(width, height);
    const words = about.getBoundingClientRect();
    const box = glass.getBoundingClientRect();
    const narrow = box.width < 700;
    const right = (words.right - box.left) / scale;
    const top = (words.top - box.top) / scale;
    for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i += 4) {
            // All dark behind the words, and thinner away from them
            const dark = narrow ? 1 - (top + 8 - y) / 26 : 1 - (x - right) / (width * 0.3);
            image.data.set([12, 31, 46, over(dark, x, y) ? 242 : 0], i);
        }
    }
    context.putImageData(image, 0, 0);
}

/**
 * The largest box of the game's shape on the stage, or the glass of the monitor on it, which
 * takes any shape for a game that fills.
 */
function roomFor(game: Game): Box {
    const { clientWidth: wide, clientHeight: high } = glass;
    const shape = game.width / game.height;
    if (stage.classList.contains("crt")) {
        return drawMonitor(monitor, { width: wide, height: high }, game.fills ? undefined : shape);
    }
    const width = Math.min(wide, high * shape);
    const height = width / shape;
    return { left: (wide - width) / 2, top: (high - height) / 2, width, height };
}

/**
 * A game that fills gets all of the stage or the glass. One that keeps its shape gets a page of
 * whole screen pixels for each of its own, which is scaled down to its box.
 */
function fitFrame(): void {
    if (!frame || !inside) return;
    if (inside.fills && !stage.classList.contains("crt")) {
        Object.assign(frame.style, { inset: "0", width: "100%", height: "100%", transform: "" });
        return;
    }
    const box = roomFor(inside);
    let { width, height } = box;
    if (!inside.fills) {
        const dots = devicePixelRatio || 1;
        const scale = Math.max(1, Math.ceil((width * dots) / inside.width - 0.02));
        width = Math.ceil((inside.width * scale) / dots);
        height = Math.ceil((inside.height * scale) / dots);
    }
    Object.assign(frame.style, {
        inset: "auto",
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${width}px`,
        height: `${height}px`,
        transform: inside.fills ? "" : `scale(${box.width / width}, ${box.height / height})`,
    });
}

/** Whether the monitor is wanted: as chosen before, or else where a mouse is, not a finger. */
function wantsMonitor(): boolean {
    try {
        const chosen = localStorage.getItem("arcade-crt");
        if (chosen) return chosen === "on";
    } catch {
        // Nothing can be kept here
    }
    return !touch.matches;
}

/** Puts the monitor around the game, or takes it away. */
function setMonitor(on: boolean): void {
    stage.classList.toggle("crt", on);
    crt.setAttribute("aria-pressed", String(on));
    flatten?.();
    flatten = null;
    fitFrame();
    if (on) bendSoon(job);
}

/** Bends the game's picture once there is one. */
function bendSoon(mine: number): void {
    if (mine !== job || flatten || !stage.classList.contains("crt")) return;
    // The page of another site can't be read: there the game stays flat in the monitor
    if (!frame?.contentDocument) return;
    if (hasStarted(frame)) flatten = bendScreen(frame);
    else setTimeout(bendSoon, 50, mine);
}

/** The cartridge's way from its place on the shelf into the bar. */
async function fly(game: Game, from: DOMRect): Promise<void> {
    port.src = `/carts/${game.id}.png`;
    port.hidden = false;
    if (calm.matches) return;
    const to = port.getBoundingClientRect();
    if (!to.width) return; // a phone on its side has no such place
    const ghost = Object.assign(new Image(), { src: port.src, className: "ghost", alt: "" });
    ghost.style.cssText = `left:${to.left}px;top:${to.top}px;width:${to.width}px`;
    document.body.append(ghost);
    port.classList.add("up");
    const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`;
    await ghost.animate(
        [
            { transform: start },
            { transform: "translateY(-70px)", offset: 0.8 },
            { transform: "none" },
        ],
        { duration: FLIGHT, easing: "steps(18)" },
    ).finished;
    ghost.remove();
    port.classList.remove("up");
}

async function insert(game: Game): Promise<void> {
    const mine = ++job;
    show(game);
    frame?.remove();
    flatten = null;
    const from = find("img", placeOf(game)).getBoundingClientRect();
    inside = game;
    stage.dataset["state"] = "load";
    stage.dataset["shape"] = game.fills ? "any" : "wide";
    find("#title").textContent = game.title;
    find("#keys").textContent = game.keys;
    find("#how").textContent = touch.matches ? game.touch : game.keys;
    find<HTMLAnchorElement>("#own").href = page(game);
    find<HTMLAnchorElement>("#source").href = sourceOf(game);
    more.open = false;
    scrollTo({ top: 0 });

    const loading = document.createElement("iframe");
    loading.title = game.title;
    loading.allow = "autoplay; fullscreen; gamepad; screen-wake-lock";
    loading.hidden = true;
    loading.src = page(game);
    const loaded = new Promise((done) => loading.addEventListener("load", done, { once: true }));
    frame = loading;
    fitFrame();
    monitor.before(loading);
    await Promise.all([loaded, fly(game, from)]);
    if (mine !== job) return;
    stage.dataset["state"] = "play";
    loading.hidden = false;
    loading.focus({ preventScroll: true });
    bendSoon(mine);
    for (const type of ["pointerdown", "pointermove"]) {
        loading.contentDocument?.addEventListener(type, reveal, { passive: true });
    }
}

let fading = 0;

/** Shows the ✕ for a while. */
function reveal(): void {
    clearTimeout(fading);
    leave.classList.remove("faded");
    // The touches on a page of another site can't be seen, so there it could not come back
    if (!frame?.contentDocument) return;
    fading = window.setTimeout(() => leave.classList.add("faded"), FADE);
}

/** Gives the game the whole screen, or the whole window where a page can't have the screen. */
async function fill(): Promise<void> {
    more.open = false;
    stage.classList.add("full");
    reveal();
    frame?.focus({ preventScroll: true });
    try {
        await stage.requestFullscreen({ navigationUI: "hide" });
    } catch {
        // Refused, or there is no such thing: the window it is
    }
}

function unfill(): void {
    stage.classList.remove("full");
    if (document.fullscreenElement) void document.exitFullscreen();
    frame?.focus({ preventScroll: true });
}

function eject(): void {
    if (!inside) return;
    unfill();
    const game = inside;
    job++;
    frame?.remove();
    frame = null;
    flatten = null;
    inside = null;
    port.hidden = true;
    stage.dataset["state"] = "pick";
    scrollTo({ top: 0, behavior: "instant" });
    // Where it was taken from, so that the next one is a swipe or a key away
    bring(game, "instant");
    placeOf(game).focus({ preventScroll: true });
}

let bringing = 0;

/** How far the shelf scrolls to have a cartridge in the middle, or as near as it gets. */
function middleOf(place: HTMLElement): number {
    const to = place.offsetLeft + place.offsetWidth / 2 - track.clientWidth / 2;
    return Math.min(Math.max(to, 0), track.scrollWidth - track.clientWidth);
}

/**
 * Scrolls the shelf to a cartridge. Not by scrollIntoView, which scrolls the page too while
 * the shelf is still on its way up.
 */
function bring(game: Game, behavior: ScrollBehavior = calm.matches ? "instant" : "smooth"): void {
    const place = placeOf(game);
    const { offsetLeft: left, offsetWidth: width } = place;
    const { clientWidth: view, scrollLeft: at } = track;
    const margin = 56; // the buttons at the shelf's ends
    let to = at;
    if (touch.matches) to = middleOf(place);
    else if (left < at + margin) to = left - margin;
    else if (left + width > at + view - margin) to = left + width - view + margin;
    // The cartridges that pass the middle on the way are not the one that was chosen
    clearTimeout(bringing);
    bringing = window.setTimeout(() => (bringing = 0), SETTLE);
    track.scrollTo({ left: to, behavior });
}

function choose(game: Game): void {
    show(game);
    bring(game);
}

/**
 * The address has the game that was chosen, and playing it is a step of its own in the
 * history. So Back takes the cartridge out, and no link or step starts a game by itself.
 */
function follow(): void {
    eject();
    const game = GAMES.find(({ id }) => id === location.hash.slice(1));
    if (!game) return;
    show(game);
    bring(game, "instant");
}

/** Without the script, and for a click that opens a tab, a link has the game's own page. */
function onClick(link: HTMLAnchorElement, act: () => void): void {
    link.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        act();
    });
}

onClick(play, () => {
    if (!shown || inside) return;
    history.replaceState(null, "", `#${shown.id}`);
    history.pushState(null, "", `#${shown.id}`);
    void insert(shown);
});
for (const place of places) {
    onClick(place, () => {
        choose(gameOf(place));
        play.focus({ preventScroll: true }); // so that Enter, once more, plays it
    });
    place.addEventListener("focus", () => show(gameOf(place)));
}
track.addEventListener("pointerdown", () => {
    clearTimeout(bringing);
    bringing = 0;
});
/** The width the shelf had when it was last put in order */
let width = track.clientWidth;
track.addEventListener("scroll", () => {
    if (!touch.matches || inside || bringing) return;
    // A phone that is turned moves the shelf by itself, which chooses nothing
    if (track.clientWidth !== width) return;
    const away = (place: HTMLElement) => Math.abs(middleOf(place) - track.scrollLeft);
    const least = Math.min(...places.map(away));
    // On a tablet the first few can't get to the middle, and the one chosen of them stays
    const near = places.filter((place) => away(place) < least + 1);
    if (shown && near.includes(placeOf(shown))) return;
    show(gameOf(near[0]!));
});
addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || inside || event.metaKey || event.altKey || event.ctrlKey) return;
    const next = places[places.findIndex((place) => gameOf(place) === shown) + step];
    if (!next) return;
    event.preventDefault();
    next.focus({ preventScroll: true });
    bring(gameOf(next));
});
for (const [id, way] of [
    ["#back", -1],
    ["#on", 1],
] as const) {
    find(id).addEventListener("click", () => {
        track.scrollBy({
            left: way * track.clientWidth * 0.7,
            behavior: calm.matches ? "instant" : "smooth",
        });
    });
}
function ends(): void {
    find("#back").hidden = track.scrollLeft < 8;
    find("#on").hidden = track.scrollLeft > track.scrollWidth - track.clientWidth - 8;
}
track.addEventListener("scroll", ends);
find("#eject").addEventListener("click", () => history.back());
full.addEventListener("click", () => void fill());
leave.addEventListener("click", unfill);
document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) unfill();
});
share.addEventListener("click", async () => {
    if (!inside) return;
    try {
        await navigator.clipboard.writeText(new URL(page(inside), location.href).href);
        share.textContent = "Copied";
        setTimeout(() => (share.textContent = "Copy link"), 1600);
    } catch {
        location.assign(page(inside));
    }
});
if (canBend()) {
    // A phone's bar has no room left for it
    if (touch.matches) find("#how").after(crt);
    setMonitor(wantsMonitor());
    crt.addEventListener("click", () => {
        const on = !stage.classList.contains("crt");
        setMonitor(on);
        try {
            localStorage.setItem("arcade-crt", on ? "on" : "off");
        } catch {
            // Then it lasts for this visit
        }
        if (!more.open) frame?.focus({ preventScroll: true });
    });
} else {
    crt.hidden = true;
}
addEventListener("popstate", follow);
history.scrollRestoration = "manual";
new ResizeObserver(() => {
    fitFrame();
    drawScrim();
    if (track.clientWidth !== width) {
        width = track.clientWidth;
        if (shown && !inside) bring(shown, "instant");
    }
    ends();
}).observe(glass);

show(GAMES[0]!);
follow();
