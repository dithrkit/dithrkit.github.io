import { drawScene } from "./scenes";
import { calm, find, setSign, wait } from "./util";

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
    button.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(button.dataset["copy"]!);
            button.textContent = "Copied";
        } catch {
            button.textContent = "Select it";
        }
        setTimeout(() => (button.textContent = "Copy"), 1600);
    });
}

// The cabinet shows two pictures of each game in turn, and changes its cartridge
const SHOWS = [
    { id: "gravebell", title: "Gravebell", pictures: ["title", "village"] },
    { id: "ritekeeper", title: "Ritekeeper", pictures: ["title", "hunt"] },
    { id: "cinderdeep", title: "Cinderdeep", pictures: ["title", "last-floor"] },
    { id: "keybreaker", title: "Keybreaker", pictures: ["title", "flight"] },
    { id: "knavefall", title: "Knavefall", pictures: ["title", "table"] },
    { id: "lamplighter", title: "Lamplighter", pictures: ["cover", "cavern"] },
];
const demo = find<HTMLAnchorElement>("#demo");
const cart = find<HTMLImageElement>(".cart", demo);
const picture = find<HTMLImageElement>(".shot", demo);
const pause = find<HTMLButtonElement>("#pause");
let paused = false;
pause.hidden = calm.matches;
calm.addEventListener("change", () => (pause.hidden = calm.matches));
pause.addEventListener("click", () => {
    paused = !paused;
    pause.textContent = paused ? "Go on" : "Pause";
});

function show(turn: number): void {
    const { id, title, pictures } = SHOWS[turn >> 1]!;
    demo.href = `/arcade/#${id}`;
    setSign(demo, title);
    cart.src = `/carts/${id}.png`;
    cart.hidden = false;
    picture.src = `/screens/${id}-${pictures[turn & 1]}.png`;
    picture.hidden = false;
}

let turn = 0;
show(turn);
drawScene(demo);
setInterval(async () => {
    if (paused || calm.matches || document.hidden || demo.matches(":hover, :focus")) return;
    turn = (turn + 1) % (SHOWS.length * 2);
    if (turn % 2 === 0) {
        picture.hidden = true;
        cart.classList.add("up");
        await wait(460);
    }
    show(turn);
    cart.classList.remove("up");
}, 3200);
