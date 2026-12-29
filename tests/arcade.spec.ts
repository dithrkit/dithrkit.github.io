import { expect, test, type Page } from "@playwright/test";
import { GAMES } from "../src/data/games";

/**
 * Stands in for each game's page, as the games are not in this repository: all red, with dithr's
 * boot screen, which waits for a press, and it tells what it hears of the pointer and the keys
 */
const GAME = `<!DOCTYPE html><style>
    body { margin: 0; height: 100vh; display: grid; place-items: center }
    #dithr-boot { position: fixed; inset: 0 }</style>
<canvas id="canvas" width="960" height="540"></canvas><script>
    const { dataset } = document.body;
    const canvas = document.querySelector("canvas");
    // As the player fits a game: all of the page for one that fills, or whole pixels
    const fills = !/spritemark|hello-world/.test(location.pathname);
    const fit = () => {
        const each = Math.floor(Math.min(innerWidth / 320, innerHeight / 180) * devicePixelRatio + 1e-6) / devicePixelRatio;
        canvas.style.width = (fills ? innerWidth : 320 * each) + "px";
        canvas.style.height = (fills ? innerHeight : 180 * each) + "px";
    };
    fit();
    addEventListener("resize", fit);
    const gl = canvas.getContext("webgl2");
    const program = gl.createProgram();
    const make = (type, text) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    };
    make(gl.VERTEX_SHADER, "void main() { gl_PointSize = 1024.; gl_Position = vec4(0, 0, 0, 1); }");
    make(gl.FRAGMENT_SHADER, "void main() { gl_FragColor = vec4(1, 0, 0, 1); }");
    gl.linkProgram(program);
    gl.useProgram(program);
    const draw = () => {
        gl.drawArrays(gl.POINTS, 0, 1);
        requestAnimationFrame(draw);
    };
    draw();
    canvas.addEventListener("pointermove", (e) => {
        const { left, top, width, height } = canvas.getBoundingClientRect();
        dataset.heard = [(e.clientX - left) / width, (e.clientY - top) / height].map((one) => one.toFixed(3)).join(" ");
    });
    addEventListener("keydown", (e) => (dataset.key = e.key));
    __dithrFramebufferWidth = 480;
    __dithrFramebufferHeight = 270;
    const boot = document.createElement("canvas");
    boot.id = "dithr-boot";
    boot.addEventListener("pointerdown", () => {
        dataset.skipped = performance.now() - dataset.came < 16 ? "at once" : "late";
        setTimeout(() => boot.remove(), 100);
    });
    setTimeout(() => {
        dataset.came = performance.now();
        document.body.append(boot);
        __dithrReady = true;
    }, 50);
</script>`;

test.beforeEach(async ({ page }) => {
    await page.route("**/dithr/**", (route) =>
        route.fulfill({ contentType: "text/html", body: GAME }),
    );
});

const stage = (page: Page) => page.locator("#stage");
const frame = (page: Page) => page.locator("#glass iframe");
const game = (page: Page) => page.frameLocator("#glass iframe").locator("body");
const bent = (page: Page) => game(page).locator("#canvas + canvas");
const cart = (page: Page, id: string) => page.locator(`[data-game="${id}"]`);
const play = (page: Page) => page.locator("#play");
const eject = (page: Page) => page.locator("#eject");
const row = (page: Page, name: string) =>
    page.getByRole("dialog", { name: "Menu" }).getByText(name, { exact: true });
/** The first row stands for the menu, which has no size of its own */
const menuOf = (page: Page) => page.locator("#menu [data-spot=resume]");

/** Opens the arcade as it is after its boot screen has played once */
async function open(page: Page, hash = ""): Promise<void> {
    await page.addInitScript(() => sessionStorage.setItem("arcade-booted", "yes"));
    await page.goto(`/arcade/${hash}`);
    await expect(stage(page)).toHaveAttribute("data-state", "home");
}

async function shows(page: Page, title: string): Promise<void> {
    await expect(stage(page)).toHaveAttribute("data-state", "home");
    await expect(frame(page)).toHaveCount(0);
    await expect(play(page)).toHaveAccessibleName(`Play ${title}`);
    await expect(page.locator("#about")).toContainText(title);
}

async function plays(page: Page, id: string): Promise<void> {
    await expect(frame(page)).toHaveAttribute("src", `/dithr/${id}/`);
    await expect(stage(page)).toHaveAttribute("data-state", "play");
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
}

async function start(page: Page, id: string): Promise<void> {
    await open(page, `#${id}`);
    await play(page).click();
    await plays(page, id);
}

async function openMenu(page: Page): Promise<void> {
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await expect(menuOf(page)).toBeVisible();
}

/** Once the cartridges stand still: two looks at one, a frame apart, find it in one place */
async function rests(page: Page, id: string): Promise<void> {
    let last = "";
    await expect
        .poll(async () => {
            const box = JSON.stringify(await cart(page, id).boundingBox());
            const same = box === last;
            last = box;
            return same;
        })
        .toBe(true);
}

/** The colors that the arcade's own screen shows at places of the glass, from 0 to 1 */
async function colors(page: Page, places: [number, number][]): Promise<number[][]> {
    const shot = (await page.locator("#glass").screenshot()).toString("base64");
    return page.evaluate(
        async ([data, at]) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = document.createElement("canvas");
            canvas.width = image.width;
            canvas.height = image.height;
            const context = canvas.getContext("2d")!;
            context.drawImage(image, 0, 0);
            return at.map(([x, y]) => [
                ...context.getImageData(x * image.width, y * image.height, 1, 1).data,
            ]);
        },
        [shot, places] as const,
    );
}

test("the boot screen plays once for a visit, and then the cartridges are there", async ({
    page,
}) => {
    await page.goto("/arcade/#cinderdeep");
    await expect(stage(page)).toHaveAttribute("data-state", "boot");
    await expect(cart(page, "cinderdeep")).toBeHidden();
    await expect(stage(page)).toHaveAttribute("data-state", "home", { timeout: 8000 });
    await shows(page, "Cinderdeep");
    await page.reload();
    await expect(stage(page)).toHaveAttribute("data-state", "home", { timeout: 1000 });
});

test("any press skips the boot screen", async ({ page }) => {
    for (const press of [
        () => page.keyboard.press("z"),
        () => page.locator("#glass").click({ position: { x: 200, y: 200 } }),
    ]) {
        await page.goto("/arcade/");
        await page.evaluate(() => sessionStorage.clear());
        await page.reload();
        await expect(stage(page)).toHaveAttribute("data-state", "boot");
        await press();
        await expect(stage(page)).toHaveAttribute("data-state", "home", { timeout: 1500 });
        await shows(page, "Gravebell");
    }
});

test("without motion there is no boot screen, and a game starts all the same", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/arcade/#spritemark");
    await shows(page, "Spritemark");
    await play(page).click();
    await plays(page, "spritemark");
});

test("a click brings a cartridge to the front, and one on the front plays it", async ({ page }) => {
    await open(page);
    await shows(page, "Gravebell");
    await cart(page, "ritekeeper").click();
    await shows(page, "Ritekeeper");
    await rests(page, "ritekeeper");
    await cart(page, "ritekeeper").click();
    await plays(page, "ritekeeper");
    await expect(frame(page)).toBeFocused();
    await page.keyboard.press("z");
    await expect(game(page)).toHaveAttribute("data-key", "z");
});

test("a game leaves its boot screen out, before it shows", async ({ page }) => {
    await start(page, "knavefall");
    await expect(game(page)).toHaveAttribute("data-skipped", "at once");
    await expect(game(page).locator("#dithr-boot")).toHaveCount(0);
});

test("a link chooses a game, and neither it nor a reload starts one", async ({ page }) => {
    await open(page, "#knavefall");
    await page.waitForTimeout(700);
    await shows(page, "Knavefall");
    await play(page).click();
    await plays(page, "knavefall");
    await page.reload();
    await page.waitForTimeout(700);
    await shows(page, "Knavefall");
});

test("a pointer on its way to the button changes nothing", async ({ page }) => {
    await open(page, "#knavefall");
    await rests(page, "lamplighter");
    await cart(page, "lamplighter").hover();
    await page.waitForTimeout(300);
    await shows(page, "Knavefall");
});

test("the arcade can be used with the keyboard alone", async ({ page }) => {
    await open(page);
    await page.keyboard.press("ArrowLeft");
    await shows(page, "Gravebell");
    for (const { id, title } of GAMES.slice(1)) {
        await page.keyboard.press("ArrowRight");
        await shows(page, title);
        await expect(cart(page, id)).toBeFocused();
    }
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await shows(page, GAMES.at(-2)!.title);
    await page.keyboard.press("Enter");
    await plays(page, GAMES.at(-2)!.id);
    await eject(page).click();
    await shows(page, GAMES.at(-2)!.title);
    await expect(cart(page, GAMES.at(-2)!.id)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(row(page, "Back")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(row(page, "Licenses")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(row(page, "Back")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menuOf(page)).toBeHidden();
});

test("a drag and a sideways wheel move the row", async ({ page }) => {
    await open(page);
    const { x, y, width, height } = (await page.locator("#glass").boundingBox())!;
    const [middle, line] = [x + width / 2, y + height * 0.35];
    const { x: from } = (await cart(page, "gravebell").boundingBox())!;
    const { x: next } = (await cart(page, "ritekeeper").boundingBox())!;
    await page.mouse.move(middle, line);
    await page.mouse.down();
    await page.mouse.move(middle - (next - from), line, { steps: 12 });
    await page.waitForTimeout(150);
    await page.mouse.move(middle - (next - from) - 1, line);
    await page.mouse.up();
    // And its end is no click on what is there
    await page.waitForTimeout(500);
    await shows(page, "Ritekeeper");
    await page.mouse.wheel(80, 0);
    await shows(page, "Cinderdeep");
});

test("the site's pages are links in the screen", async ({ page }) => {
    await open(page);
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const [name, address] of [
        ["dithr, home", "/"],
        ["Features", "/features/"],
        ["Docs", "/docs/"],
        ["GitHub", "https://github.com/dithrkit/dithr"],
    ] as const) {
        const link = nav.getByRole("link", { name, exact: true });
        await expect(link).toHaveAttribute("href", address);
        await expect(link).toBeInViewport({ ratio: 1 });
    }
    await nav.getByRole("link", { name: "Features" }).click();
    await expect(page).toHaveURL(/\/features\/$/);
    await page.goBack();
    await shows(page, "Gravebell");
});

test("ejecting stops the game and leads back to its cartridge", async ({ page }) => {
    await start(page, "lamplighter");
    await eject(page).click();
    await shows(page, "Lamplighter");
    await expect(eject(page)).toBeDisabled();
    await play(page).click();
    await plays(page, "lamplighter");
});

test("a game can be ejected while it goes in", async ({ page }) => {
    await open(page);
    await play(page).click();
    await eject(page).click();
    await page.waitForTimeout(1200);
    await shows(page, "Gravebell");
});

test("the back button takes the cartridge out, and Forward doesn't start it", async ({ page }) => {
    await open(page, "#gravebell");
    await rests(page, "cinderdeep");
    await cart(page, "cinderdeep").click();
    await play(page).click();
    await plays(page, "cinderdeep");
    await page.goBack();
    await shows(page, "Cinderdeep");
    await page.goForward();
    await page.waitForTimeout(700);
    await shows(page, "Cinderdeep");
});

test("the power button turns it off, game and all, and on again", async ({ page }) => {
    await start(page, "ritekeeper");
    const power = page.getByRole("button", { name: "Power" });
    await power.click();
    await expect(stage(page)).toHaveAttribute("data-state", "off");
    await expect(frame(page)).toHaveCount(0);
    await page.waitForTimeout(700);
    await expect(stage(page)).toHaveAttribute("data-state", "off");
    await expect(cart(page, "ritekeeper")).toBeHidden();
    expect(Math.max(...(await colors(page, [[0.5, 0.3]]))[0]!.slice(0, 3))).toBeLessThan(8);
    await power.click();
    await expect(stage(page)).toHaveAttribute("data-state", "boot");
    await page.keyboard.press("Enter");
    await shows(page, "Ritekeeper");
});

for (const deviceScaleFactor of [1, 2]) {
    test(`a game is as large as the glass lets it be at ${deviceScaleFactor}x`, async ({
        browser,
        baseURL,
    }) => {
        const context = await browser.newContext({ deviceScaleFactor, baseURL: baseURL! });
        const page = await context.newPage();
        await page.route("**/dithr/**", (route) =>
            route.fulfill({ contentType: "text/html", body: GAME }),
        );
        for (const id of ["spritemark", "cinderdeep"]) {
            await page.goto("about:blank");
            await start(page, id);
            const { glass, page: shown } = await page.evaluate(() => {
                const size = (of: Element) => {
                    const { width, height } = of.getBoundingClientRect();
                    return { width, height };
                };
                const one = document.querySelector("#glass iframe")!;
                return { glass: size(one.parentElement!), page: size(one) };
            });
            expect(shown.width).toBeCloseTo(glass.width, -0.5);
            expect(shown.height).toBeCloseTo(glass.height, -0.5);
            const [wide, high] = await game(page).evaluate(() => {
                const { width, height } = document.querySelector("canvas")!.getBoundingClientRect();
                return [width / innerWidth, height / innerHeight];
            });
            // One side reaches from edge to edge, and both do for a game that fills
            const [least, most] = [Math.min(wide!, high!), Math.max(wide!, high!)];
            expect(id === "cinderdeep" ? least : most).toBeGreaterThan(0.99);
            expect(most).toBeLessThan(1.005);
        }
        await context.close();
    });
}

test.describe("the CRT screen", () => {
    /** Moves the pointer to a place of the glass, from 0 to 1, and says where the game hears it */
    async function point(page: Page, x: number, y: number): Promise<number[]> {
        const { x: left, y: top, width, height } = (await page.locator("#glass").boundingBox())!;
        await page.mouse.move(left + width / 2, top + height / 2);
        await page.mouse.move(left + width * x, top + height * y);
        return (await game(page).getAttribute("data-heard"))!.split(" ").map(Number);
    }

    test("shows the game bent, in the monitor", async ({ page }) => {
        await start(page, "cinderdeep");
        await expect(bent(page)).toBeVisible();
        await page.waitForTimeout(500);
        const [middle, corner] = await colors(page, [
            [0.5, 0.5],
            [0.002, 0.004],
        ]);
        expect(middle![0]).toBeGreaterThan(120);
        expect(middle![1]).toBeLessThan(20);
        // The glass is round there, and no game is on it
        expect(corner![0]! - corner![1]!).toBeLessThan(20);
    });

    test("tells the game what is under the pointer, not where it is", async ({ page }) => {
        await start(page, "cinderdeep");
        await expect(bent(page)).toBeVisible();
        const [x, y] = await point(page, 0.1, 0.1);
        expect(x).toBeCloseTo(0.0944, 2);
        expect(x).toBeLessThan(0.097);
        expect(y).toBeLessThan(0.097);
        const [middle] = await point(page, 0.5, 0.5);
        expect(middle).toBeCloseTo(0.5, 2);
    });

    test("can lose its lines as the game plays, and keeps to that", async ({ page }) => {
        await start(page, "ritekeeper");
        await game(page).evaluate((one) => (one.dataset["mark"] = "same game"));
        await openMenu(page);
        await expect(row(page, "CRT lines")).toHaveAttribute("aria-pressed", "true");
        await row(page, "CRT lines").click();
        await expect(row(page, "CRT lines")).toHaveAttribute("aria-pressed", "false");
        await row(page, "Keep playing").click();
        await expect(menuOf(page)).toBeHidden();
        await expect(frame(page)).toBeFocused();
        await expect(bent(page)).toBeVisible();
        await expect(game(page)).toHaveAttribute("data-mark", "same game");
        await page.reload();
        await openMenu(page);
        await expect(row(page, "CRT lines")).toHaveAttribute("aria-pressed", "false");
    });

    test("comes back with the next cartridge", async ({ page }) => {
        await start(page, "gravebell");
        await expect(bent(page)).toBeVisible();
        await eject(page).click();
        await shows(page, "Gravebell");
        await rests(page, "ritekeeper");
        await cart(page, "ritekeeper").click();
        await play(page).click();
        await plays(page, "ritekeeper");
        await expect(bent(page)).toBeVisible();
    });
});

for (const [why, javaScriptEnabled] of [
    ["the script", false],
    ["WebGL", true],
] as const) {
    test(`without ${why} the arcade is a list of the games' own pages`, async ({
        browser,
        baseURL,
    }) => {
        const context = await browser.newContext({ javaScriptEnabled, baseURL: baseURL! });
        const page = await context.newPage();
        await page.addInitScript(() => {
            const { getContext } = HTMLCanvasElement.prototype;
            HTMLCanvasElement.prototype.getContext = function (
                this: HTMLCanvasElement,
                kind: string,
            ) {
                return kind === "webgl" ? null : getContext.call(this, kind as "2d");
            } as typeof getContext;
        });
        await page.goto("/arcade/");
        await expect(page.getByRole("heading", { name: "The dithr arcade" })).toBeVisible();
        for (const { id } of GAMES) {
            await expect(cart(page, id)).toBeVisible();
            await expect(cart(page, id)).toHaveAttribute("href", `/dithr/${id}/`);
        }
        await expect(play(page)).toBeHidden();
        await expect(page.locator("#open")).toBeHidden();
        await context.close();
    });
}

test("the link of the game that plays can be copied, and its code is a click away", async ({
    page,
    context,
    baseURL,
}) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await start(page, "synth-demo");
    await openMenu(page);
    await expect(row(page, "See how it's made")).toHaveAttribute(
        "href",
        "https://github.com/dithrkit/dithr/tree/main/examples/synth_demo",
    );
    await row(page, "Copy link").click();
    await expect(menuOf(page)).toBeHidden();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        `${baseURL}/dithr/synth-demo/`,
    );
});

test("a click beside the menu closes it, and one on it does not", async ({ page }) => {
    await start(page, "gravebell");
    await openMenu(page);
    const { x, y, width } = (await row(page, "Keep playing").boundingBox())!;
    await page.mouse.click(x + width / 2, y - 12);
    await expect(menuOf(page)).toBeVisible();
    await page.locator("#controls").click({ position: { x: 60, y: 60 } });
    await expect(menuOf(page)).toBeHidden();
    await openMenu(page);
    await row(page, "Eject").click();
    await shows(page, "Gravebell");
});

test("the monitor can have the whole screen, and give it back", async ({ page }) => {
    await start(page, "gravebell");
    await openMenu(page);
    await row(page, "Fullscreen").click();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe("stage");
    await expect(frame(page)).toBeFocused();
    await expect(eject(page)).toBeInViewport({ ratio: 1 });
    await openMenu(page);
    await row(page, "Exit fullscreen").click();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
    await plays(page, "gravebell");
});

test("nothing of the arcade scrolls or is cut off, whatever the window", async ({ page }) => {
    for (const [width, height] of [
        [1920, 1080],
        [1280, 600],
        [1024, 768],
        [600, 900],
        [380, 620],
    ] as const) {
        await page.setViewportSize({ width, height });
        await open(page, "#lamplighter");
        await rests(page, "lamplighter");
        for (const one of [play(page), cart(page, "lamplighter"), page.locator("#power")]) {
            await expect(one).toBeInViewport({ ratio: 1 });
        }
        const left = await page.evaluate(() => {
            const { scrollWidth, scrollHeight } = document.documentElement;
            return [scrollWidth - innerWidth, scrollHeight - innerHeight];
        });
        expect(left).toEqual([0, 0]);
    }
});

test("the lettering stays in the monitor's buttons, however large its pixels", async ({ page }) => {
    for (const [width, height] of [
        [1000, 600],
        [1920, 1080],
        [2560, 1440],
        [3840, 2160],
    ] as const) {
        await page.setViewportSize({ width, height });
        await open(page);
        // The outline around each button is of one color, with nothing drawn over it
        const outlines = await page.evaluate(() => {
            const monitor = document.querySelector<HTMLCanvasElement>("#monitor")!;
            const all = monitor.getBoundingClientRect();
            const dot = all.width / monitor.width;
            const context = monitor.getContext("2d")!;
            return ["#eject", "#open", "#power"].map((id) => {
                const box = document.querySelector(id)!.getBoundingClientRect();
                const at = [box.left - all.left, box.top - all.top, box.width, box.height];
                const [x, y, wide, high] = at.map((length) => Math.round(length / dot));
                const ends = [y!, y! + high! - 1].map((row) => {
                    const { data } = context.getImageData(x!, row, wide!, 1);
                    return new Set(new Uint32Array(data.buffer)).size;
                });
                return Math.max(...ends);
            });
        });
        expect(outlines, `${width}x${height}`).toEqual([1, 1, 1]);
    }
});

test.describe("on a phone", () => {
    test.use({
        viewport: { width: 390, height: 664 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
    });

    test("a swipe or a tap brings a cartridge, and the button plays it", async ({ page }) => {
        await open(page);
        await expect(page.locator("#about")).toContainText("tap Z and X");
        const client = await page.context().newCDPSession(page);
        const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
            client.send("Input.dispatchTouchEvent", {
                type,
                touchPoints: x === undefined ? [] : [{ x, y: 220 }],
            });
        await touch("touchStart", 300);
        for (let x = 290; x >= 100; x -= 10) await touch("touchMove", x);
        await page.waitForTimeout(150);
        await touch("touchMove", 99);
        await touch("touchEnd");
        await shows(page, "Ritekeeper");
        await rests(page, "cinderdeep");
        const { x, y } = (await cart(page, "cinderdeep").boundingBox())!;
        await page.touchscreen.tap(x + 10, y + 40);
        await shows(page, "Cinderdeep");
        await play(page).tap();
        await plays(page, "cinderdeep");
        await page.goBack();
        await shows(page, "Cinderdeep");
    });

    // Else Safari's bar, which goes and comes with a scroll, makes the page jump
    for (const [width, height] of [
        [390, 664],
        [402, 714],
        [320, 454],
        [750, 342],
        [667, 320],
        [820, 1106],
    ] as const) {
        test(`all of it fits, with nothing to scroll, at ${width}x${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await rests(page, "gravebell");
            const left = await page.evaluate(
                () => document.documentElement.scrollHeight - innerHeight,
            );
            expect(left).toBe(0);
            for (const one of [play(page), cart(page, "gravebell")]) {
                await expect(one).toBeInViewport({ ratio: 1 });
            }
            for (const id of ["#eject", "#open", "#power", "#play"]) {
                const box = (await page.locator(id).boundingBox())!;
                expect(Math.min(box.width, box.height), id).toBeGreaterThanOrEqual(36);
                expect(Math.max(box.width, box.height), id).toBeGreaterThanOrEqual(40);
                await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
            }
        });
    }

    test("turning the phone keeps the cartridge, and the game that plays", async ({ page }) => {
        await open(page, "#gravebell");
        await page.setViewportSize({ width: 750, height: 342 });
        await shows(page, "Gravebell");
        await expect(play(page)).toBeInViewport({ ratio: 1 });
        await play(page).tap();
        await plays(page, "gravebell");
        await game(page).evaluate((one) => (one.dataset["mark"] = "same game"));
        await page.setViewportSize({ width: 390, height: 664 });
        await expect(eject(page)).toBeInViewport({ ratio: 1 });
        await expect(game(page)).toHaveAttribute("data-mark", "same game");
    });

    test("only a game that leaves room asks for the phone to be turned", async ({ page }) => {
        // The words are drawn, in peach, below the game
        const asks = async (): Promise<boolean> => {
            await page.waitForTimeout(600);
            const places = Array.from({ length: 4000 }, (_, i): [number, number] => [
                0.2 + (i % 100) * 0.006,
                0.62 + ((i / 100) | 0) * 0.004,
            ]);
            return (await colors(page, places)).some(
                ([red, green, blue]) => red! > 190 && green! > 150 && blue! > 110 && blue! < red!,
            );
        };
        await start(page, "spritemark");
        expect(await asks()).toBe(true);
        for (const id of ["knavefall", "gravebell"]) {
            await page.goto("about:blank");
            await start(page, id);
            expect(await asks()).toBe(false);
        }
    });

    for (const native of [true, false]) {
        test(`fullscreen ${native ? "" : "on an iPhone, that has none, "}gives a game all of it`, async ({
            page,
        }) => {
            if (!native) {
                await page.addInitScript(() => {
                    delete (Element.prototype as Partial<Element>).requestFullscreen;
                    Object.defineProperty(document, "fullscreenEnabled", { value: false });
                });
            }
            await start(page, "ritekeeper");
            await openMenu(page);
            await row(page, "Fullscreen").tap();
            await expect(page.locator("#open")).toBeHidden();
            await expect(page.locator("#monitor")).toBeHidden();
            await expect
                .poll(() =>
                    page.evaluate(() => {
                        const { width, height } = document
                            .querySelector("#glass iframe")!
                            .getBoundingClientRect();
                        return [width / innerWidth, height / innerHeight];
                    }),
                )
                .toEqual([1, 1]);
            // The ✕ goes after a while, and a touch on the game brings it back
            const leave = page.locator("#leave");
            await expect(leave).toHaveClass(/faded/);
            await game(page).locator("#canvas").tap();
            await expect(leave).not.toHaveClass(/faded/);
            await leave.tap();
            await expect(page.locator("#open")).toBeVisible();
            await expect(leave).toBeHidden();
            await plays(page, "ritekeeper");
        });
    }

    test("Back leaves fullscreen as well", async ({ page }) => {
        await start(page, "ritekeeper");
        await openMenu(page);
        await row(page, "Fullscreen").tap();
        await expect(page.locator("#open")).toBeHidden();
        await page.goBack();
        await shows(page, "Ritekeeper");
        await expect(page.locator("#open")).toBeVisible();
    });

    test("a link from the home page brings a cartridge along", async ({ page }) => {
        await page.addInitScript(() => sessionStorage.setItem("arcade-booted", "yes"));
        await page.goto("/");
        await page.locator(".made a").nth(1).tap();
        await shows(page, "Ritekeeper");
        await page.goBack();
        await expect(page).toHaveURL(/:\d+\/$/);
    });
});
