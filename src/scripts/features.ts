import { find } from "./util";

const tabs = [...document.querySelectorAll<HTMLButtonElement>("[role=tab]")];
const panel = find("#tabpanel");
const picture = find<HTMLImageElement>("img", panel);

function choose(chosen: HTMLButtonElement): void {
    for (const tab of tabs) {
        tab.setAttribute("aria-selected", String(tab === chosen));
        tab.tabIndex = tab === chosen ? 0 : -1;
    }
    panel.setAttribute("aria-labelledby", chosen.id);
    picture.src = chosen.dataset["image"]!;
    picture.alt = `dithr's editor on its ${find("b", chosen).textContent} tab`;
}
const STEPS: Record<string, number> = {
    ArrowDown: 1,
    ArrowRight: 1,
    ArrowUp: -1,
    ArrowLeft: -1,
};
tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => choose(tab));
    tab.addEventListener("keydown", (event) => {
        const step = STEPS[event.key];
        if (!step) return;
        event.preventDefault();
        const next = tabs[(i + step + tabs.length) % tabs.length]!;
        choose(next);
        next.focus();
    });
});

// The code sample, drawn by this page as the player would draw it
const WIDTH = 320;
const HEIGHT = 180;
const RADIUS = 14;
const SPEED = 120;
const canvas = find<HTMLCanvasElement>("#sample");
const pen = canvas.getContext("2d")!;
const ball = { x: 160, y: 90 };
const held = new Set<string>();

function draw(): void {
    pen.fillStyle = "#1d2b53";
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    pen.fillStyle = "#ffa300";
    for (let y = -RADIUS; y <= RADIUS; y++) {
        const half = Math.round(Math.sqrt((RADIUS + 0.4) ** 2 - y * y));
        pen.fillRect(Math.round(ball.x) - half, Math.round(ball.y) + y, half * 2 + 1, 1);
    }
    pen.fillStyle = "#fff1e8";
    pen.font = "15px Mavee";
    pen.textBaseline = "top";
    pen.fillText("hello, dithr!", 8, 8);
}

function move(x: number, y: number): void {
    ball.x = Math.min(WIDTH - RADIUS, Math.max(RADIUS, x));
    ball.y = Math.min(HEIGHT - RADIUS, Math.max(RADIUS, y));
    draw();
}

let last = 0;
function step(now: number): void {
    const far = SPEED * Math.min(0.05, (now - last) / 1000);
    last = now;
    const across = Number(held.has("ArrowRight")) - Number(held.has("ArrowLeft"));
    const down = Number(held.has("ArrowDown")) - Number(held.has("ArrowUp"));
    move(ball.x + across * far, ball.y + down * far);
    if (held.size) requestAnimationFrame(step);
}
canvas.addEventListener("keydown", (event) => {
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    if (!held.size) {
        last = performance.now();
        requestAnimationFrame(step);
    }
    held.add(event.key);
});
canvas.addEventListener("keyup", (event) => held.delete(event.key));
canvas.addEventListener("blur", () => held.clear());

function drag(event: PointerEvent): void {
    const box = canvas.getBoundingClientRect();
    move(
        ((event.clientX - box.left - canvas.clientLeft) / canvas.clientWidth) * WIDTH,
        ((event.clientY - box.top - canvas.clientTop) / canvas.clientHeight) * HEIGHT,
    );
}
canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    drag(event);
});
canvas.addEventListener("pointermove", (event) => {
    if (event.buttons) drag(event);
});
draw();
void document.fonts.load("15px Mavee").then(draw);
