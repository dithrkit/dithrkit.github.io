import { GAMES, sourceOf, type Game } from "../data/games";
import { GAMES_URL } from "../lib/games-url";
import { drawScene } from "./scenes";
import { calm, find, setSign, wait } from "./util";

const FLIGHT = 480; // from the shelf to the cabinet
const SLIDE = 460; // into the slot, a little longer than its transition in site.css
const BOOT = 900; // the least time the logo shows

const machine = find("#machine");
const cart = find<HTMLImageElement>(".cart", machine);
const screen = find(".screen", machine);
const idle = find(".idle", screen);
const label = find("p", idle);
const ejector = find<HTMLButtonElement>("#eject");
const now = find("#now");
const empty = now.innerHTML;

/** On a phone or tablet the cabinet's screen is small, so a game opens on its own page */
const handheld = matchMedia("(pointer: coarse)");

let inside: Game | null = null;
let frame: HTMLIFrameElement | null = null;
/** Counts what the visitor asked for, so that a cartridge on its way gives up for a newer one */
let job = 0;

const page = (game: Game): string => `${GAMES_URL}${game.id}/`;
const onShelf = (game: Game): HTMLElement => find(`[data-game="${game.id}"]`);

/**
 * Gives the game a page of whole screen pixels for each of its own, at least as large as
 * the glass, and scales that down to the glass. A game that only draws at whole scales
 * would otherwise leave bars, or be a small picture in the middle.
 */
function fitFrame(): void {
    if (!frame || !inside) return;
    const glass = screen.getBoundingClientRect().width;
    const dots = devicePixelRatio || 1;
    const scale = Math.max(1, Math.ceil((glass * dots) / inside.width - 0.02));
    const width = Math.ceil((inside.width * scale) / dots);
    const height = Math.ceil((inside.height * scale) / dots);
    frame.style.width = `${width}px`;
    frame.style.height = `${height}px`;
    frame.style.transform = `scale(${glass / width})`;
}

function button(text: string, press: () => void): HTMLButtonElement {
    const made = document.createElement("button");
    made.type = "button";
    made.textContent = text;
    made.addEventListener("click", press);
    return made;
}

function describe(game: Game | null): void {
    if (!game) {
        now.innerHTML = empty;
        return;
    }
    const title = document.createElement("h2");
    title.textContent = game.title;
    const text = document.createElement("p");
    text.textContent = game.text;
    const keys = document.createElement("p");
    keys.append(Object.assign(document.createElement("b"), { textContent: game.keys }));
    const acts = document.createElement("div");
    acts.className = "acts";
    if (document.fullscreenEnabled) {
        acts.append(
            button("Fullscreen", () => {
                frame?.requestFullscreen().catch(() => location.assign(page(game)));
                frame?.focus();
            }),
        );
    }
    const own = document.createElement("a");
    own.className = "btn alt";
    own.href = page(game);
    own.textContent = "Open its own page";
    // Its own page, as a preview of that link shows the game
    const share = button("Copy link", async () => {
        try {
            await navigator.clipboard.writeText(new URL(page(game), location.href).href);
            share.textContent = "Copied";
        } catch {
            location.assign(page(game));
            return;
        }
        setTimeout(() => (share.textContent = "Copy link"), 1600);
    });
    share.className = "plain";
    const source = document.createElement("a");
    source.className = "btn plain";
    source.href = sourceOf(game);
    source.textContent = "See how it's made";
    acts.append(own, share, source);
    now.replaceChildren(title, text, keys, acts);
}

function switchOff(): void {
    frame?.remove();
    frame = null;
    setSign(machine);
    machine.classList.remove("on", "boot");
    label.textContent = "Insert a cartridge";
    idle.hidden = false;
    ejector.disabled = true;
}

async function eject(mine: number): Promise<void> {
    switchOff();
    if (!inside) return;
    cart.classList.add("up");
    if (!calm.matches) await wait(SLIDE);
    if (mine !== job) return;
    onShelf(inside).removeAttribute("aria-current");
    cart.hidden = true;
    inside = null;
}

/** The cartridge's way from its place on the shelf to above the slot. */
async function fly(from: DOMRect): Promise<void> {
    const to = cart.getBoundingClientRect();
    const ghost = Object.assign(new Image(), { src: cart.src, className: "ghost", alt: "" });
    Object.assign(ghost.style, {
        left: `${to.left}px`,
        top: `${to.top}px`,
        width: `${to.width}px`,
        transformOrigin: "0 0",
    });
    document.body.append(ghost);
    const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`;
    await ghost.animate([{ transform: start }, { transform: "none" }], {
        duration: FLIGHT,
        easing: "cubic-bezier(.3, .1, .2, 1)",
    }).finished;
    ghost.remove();
}

/** Loads the game's page into the screen, and shows it once it is there. */
async function start(game: Game, mine: number): Promise<void> {
    machine.classList.add("on", "boot");
    setSign(machine, game.title);
    label.textContent = "Loading";
    ejector.disabled = false;
    const loading = document.createElement("iframe");
    loading.title = game.title;
    loading.allow = "autoplay; fullscreen; gamepad; screen-wake-lock";
    loading.hidden = true;
    loading.src = page(game);
    const loaded = new Promise((done) => loading.addEventListener("load", done, { once: true }));
    frame = loading;
    fitFrame();
    screen.append(loading);
    await Promise.all([loaded, wait(calm.matches ? 0 : BOOT)]);
    if (mine !== job) return;
    machine.classList.remove("boot");
    idle.hidden = true;
    loading.hidden = false;
    // The game gets the keyboard, unless the visitor has gone on to something else
    const active = document.activeElement;
    if (!active || active === document.body || active === onShelf(game)) loading.focus();
}

async function insert(game: Game): Promise<void> {
    const mine = ++job;
    await eject(mine);
    if (mine !== job) return;
    describe(game);
    const place = onShelf(game);
    const from = find("img", place).getBoundingClientRect();
    inside = game;
    cart.src = `/carts/${game.id}.png`;
    cart.hidden = false;
    cart.classList.add("up");
    if (!calm.matches) {
        cart.style.visibility = "hidden";
        await cart.decode().catch(() => undefined);
        if (mine !== job) return;
        // decode can end before the raised place is laid out without its slide
        cart.style.transition = "none";
        place.setAttribute("aria-current", "true");
        await fly(from);
        cart.style.visibility = "";
        cart.style.transition = "";
        if (mine !== job) return;
        cart.getBoundingClientRect(); // so that the slide starts from above
    }
    place.setAttribute("aria-current", "true");
    cart.classList.remove("up");
    if (!calm.matches) await wait(SLIDE);
    if (mine === job) await start(game, mine);
}

/** The address says which cartridge is in, so that a link can bring one along. */
function follow(): void {
    const game = GAMES.find(({ id }) => id === location.hash.slice(1));
    if (game && handheld.matches) {
        location.replace(page(game));
        return;
    }
    if (game) {
        if (game !== inside || !frame) void insert(game);
        return;
    }
    describe(null);
    void eject(++job);
}

for (const place of document.querySelectorAll<HTMLAnchorElement>("[data-game]")) {
    place.addEventListener("click", (event) => {
        // A click that opens a tab still goes to the game's own page
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (handheld.matches) return;
        event.preventDefault();
        if (machine.getBoundingClientRect().top < 60) scrollTo({ top: 0 });
        const hash = `#${place.dataset["game"]}`;
        if (location.hash === hash) follow();
        else location.hash = hash;
    });
}
ejector.addEventListener("click", () => {
    location.hash = "";
});
addEventListener("hashchange", follow);
new ResizeObserver(fitFrame).observe(screen);

drawScene(machine);
follow();
