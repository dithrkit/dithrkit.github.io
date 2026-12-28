import { expect, test, type Page } from "@playwright/test";
import { GAMES } from "../src/data/games";

// The games are not in this repository: a small page stands in for each
test.beforeEach(async ({ page }) => {
    await page.route("**/dithr/**", (route) =>
        route.fulfill({
            contentType: "text/html",
            body: `<body>${new URL(route.request().url()).pathname}<script>
                addEventListener("keydown", (e) => { document.body.dataset.key = e.key; });
            </script>`,
        }),
    );
});

const stage = (page: Page) => page.locator("#stage");
const frame = (page: Page) => page.locator("#glass iframe");
const onShelf = (page: Page, id: string) => page.locator(`[data-game="${id}"]`);

async function plays(page: Page, id: string): Promise<void> {
    await expect(frame(page)).toHaveAttribute("src", `/dithr/${id}/`);
    await expect(stage(page)).toHaveAttribute("data-state", "play");
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator(".ghost")).toHaveCount(0);
}

/** Chooses a game by the address, as a link does, and plays it */
async function start(page: Page, id: string): Promise<void> {
    await page.goto(`/arcade/#${id}`);
    await page.locator("#play").click();
    await plays(page, id);
}

async function shows(page: Page, title: string): Promise<void> {
    await expect(stage(page)).toHaveAttribute("data-state", "pick");
    await expect(frame(page)).toHaveCount(0);
    await expect(page.locator("#about h1")).toHaveText(title);
    await expect(page.locator(".shown")).toHaveText(title);
}

test("only the button starts a game, and the game has the keyboard", async ({ page }) => {
    await page.goto("/arcade/");
    await shows(page, "Gravebell");
    await onShelf(page, "ritekeeper").click();
    await shows(page, "Ritekeeper");
    await onShelf(page, "ritekeeper").click();
    await page.waitForTimeout(700);
    await shows(page, "Ritekeeper");
    await page.locator("#play").click();
    await plays(page, "ritekeeper");
    await expect(page.locator("#title")).toHaveText("Ritekeeper");
    await expect(frame(page)).toBeFocused();
    await page.keyboard.press("z");
    await expect(page.frameLocator("#glass iframe").locator("body")).toHaveAttribute(
        "data-key",
        "z",
    );
});

test("a link chooses a game, and neither it nor a reload starts one", async ({ page }) => {
    await page.goto("/arcade/#knavefall");
    await page.waitForTimeout(700);
    await shows(page, "Knavefall");
    await page.locator("#play").click();
    await plays(page, "knavefall");
    await page.reload();
    await page.waitForTimeout(700);
    await shows(page, "Knavefall");
});

test("a pointer on its way to the button changes nothing", async ({ page }) => {
    await page.goto("/arcade/");
    await onShelf(page, "lamplighter").click();
    await onShelf(page, "cinderdeep").hover();
    await page.waitForTimeout(300);
    await shows(page, "Lamplighter");
});

test("a game can be chosen and played with the keyboard", async ({ page }) => {
    await page.goto("/arcade/");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await shows(page, "Cinderdeep");
    await page.keyboard.press("Enter");
    await shows(page, "Cinderdeep");
    await expect(page.locator("#play")).toBeFocused();
    await page.keyboard.press("Enter");
    await plays(page, "cinderdeep");
});

test("the arrow keys and the buttons reach the last cartridge", async ({ page }) => {
    await page.goto("/arcade/");
    await expect(page.locator("#back")).toBeHidden();
    for (let i = 1; i < GAMES.length; i++) await page.keyboard.press("ArrowRight");
    await shows(page, GAMES.at(-1)!.title);
    await expect(onShelf(page, GAMES.at(-1)!.id)).toBeInViewport({ ratio: 0.95 });
    await expect(page.locator("#on")).toBeHidden();
    await page.locator("#back").click();
    await expect(page.locator("#on")).toBeVisible();
});

test("ejecting stops the game and leads back to its cartridge", async ({ page }) => {
    await start(page, "lamplighter");
    await page.locator("#eject").click();
    await shows(page, "Lamplighter");
    await expect(onShelf(page, "lamplighter")).toBeFocused();
    await page.locator("#play").click();
    await plays(page, "lamplighter");
});

test("a game can be ejected while it loads", async ({ page }) => {
    await page.goto("/arcade/");
    await page.locator("#play").click();
    await page.locator("#eject").click();
    await page.waitForTimeout(900);
    await shows(page, "Gravebell");
    await expect(page.locator(".ghost")).toHaveCount(0);
});

test("the back button takes the cartridge out, and Forward doesn't start it", async ({ page }) => {
    await page.goto("/arcade/#gravebell");
    await onShelf(page, "keybreaker").click();
    await page.locator("#play").click();
    await plays(page, "keybreaker");
    await page.goBack();
    await shows(page, "Keybreaker");
    await page.goForward();
    await page.waitForTimeout(700);
    await shows(page, "Keybreaker");
});

test("the page is at its top after ejecting", async ({ page }) => {
    for (const height of [900, 640]) {
        await page.setViewportSize({ width: 1280, height });
        await start(page, "hello-world");
        await page.locator("#eject").click();
        await shows(page, "Hello World");
        await page.waitForTimeout(700);
        expect(await page.evaluate(() => scrollY)).toBe(0);
        await expect(onShelf(page, "hello-world")).toBeInViewport({ ratio: 0.95 });
    }
});

test("without motion a game starts all the same", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await start(page, "spritemark");
});

for (const deviceScaleFactor of [1, 2]) {
    test(`a game is as large as the stage lets it be at ${deviceScaleFactor}x`, async ({
        browser,
        baseURL,
    }) => {
        const context = await browser.newContext({ deviceScaleFactor, baseURL: baseURL! });
        const page = await context.newPage();
        await page.route("**/dithr/**", (route) =>
            route.fulfill({ contentType: "text/html", body: "game" }),
        );
        await page.addInitScript(() => localStorage.setItem("arcade-crt", "off"));
        for (const id of ["gravebell", "cinderdeep", "lamplighter"]) {
            const game = GAMES.find((one) => one.id === id)!;
            await page.goto("about:blank");
            await start(page, id);
            const [inner, shown, glass] = await page.evaluate(() => {
                const one = document.querySelector<HTMLIFrameElement>("#glass iframe")!;
                const size = (of: Element) => {
                    const { width, height } = of.getBoundingClientRect();
                    return { width, height };
                };
                return [one.clientWidth, size(one), size(one.parentElement!)] as const;
            });
            if (game.fills) {
                expect(shown).toEqual(glass);
                continue;
            }
            // Whole screen pixels for each of its own, scaled down to the largest box that fits
            const scale = (inner * deviceScaleFactor) / game.width;
            expect(Math.abs(scale - Math.round(scale))).toBeLessThan(0.01);
            const box = Math.min(glass.width, (glass.height * game.width) / game.height);
            expect(shown.width).toBeCloseTo(box, 0);
        }
        await context.close();
    });
}

test.describe("the CRT screen", () => {
    // A game as dithr's page has it: all red, and it tells where it hears the pointer
    test.beforeEach(async ({ page }) => {
        await page.route("**/dithr/**", (route) =>
            route.fulfill({
                contentType: "text/html",
                body: `<!DOCTYPE html><style>body { margin: 0 }
                    canvas { display: block; width: 100vw; height: 100vh }</style>
                <canvas id="canvas" width="960" height="540"></canvas><script>
                    const canvas = document.querySelector("canvas");
                    const gl = canvas.getContext("webgl2");
                    const make = (type, text) => {
                        const shader = gl.createShader(type);
                        gl.shaderSource(shader, text);
                        gl.compileShader(shader);
                        gl.attachShader(program, shader);
                    };
                    const program = gl.createProgram();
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
                        const at = [e.clientX / innerWidth, e.clientY / innerHeight];
                        document.body.dataset.heard = at.map((one) => one.toFixed(3)).join(" ");
                    });
                    __dithrFramebufferWidth = 480;
                    __dithrFramebufferHeight = 270;
                    setTimeout(() => (__dithrReady = true), 200);
                </script>`,
            }),
        );
    });

    const game = (page: Page) => page.frameLocator("#glass iframe");
    const bent = (page: Page) => game(page).locator("#canvas + canvas");
    const button = (page: Page) => page.getByRole("button", { name: "CRT screen" });

    /** Moves the pointer to a place of the screen, from 0 to 1, and says where the game hears it */
    async function point(page: Page, x: number, y: number): Promise<string | null> {
        const { left, top, width, height } = await frame(page).evaluate((one) => {
            const { left, top, width, height } = one.getBoundingClientRect();
            return { left, top, width, height };
        });
        await page.mouse.move(left + width / 2, top + height / 2);
        await page.mouse.move(left + width * x, top + height * y);
        return game(page).locator("body").getAttribute("data-heard");
    }

    test("shows the game bent, in a monitor that fits the stage", async ({ page }) => {
        await start(page, "gravebell");
        await expect(button(page)).toHaveAttribute("aria-pressed", "true");
        await expect(bent(page)).toBeVisible();
        const [around, glass, inside] = await page.evaluate(() =>
            ["#glass", "#monitor", "#glass iframe"].map((one) => {
                const { left, top, right, bottom } = document
                    .querySelector(one)!
                    .getBoundingClientRect();
                return { left, top, right, bottom };
            }),
        );
        for (const [outer, inner] of [
            [around!, glass!],
            [glass!, inside!],
        ] as const) {
            expect(inner.left).toBeGreaterThanOrEqual(outer.left);
            expect(inner.top).toBeGreaterThanOrEqual(outer.top);
            expect(inner.right).toBeLessThanOrEqual(outer.right);
            expect(inner.bottom).toBeLessThanOrEqual(outer.bottom);
        }
        const shape = (inside!.right - inside!.left) / (inside!.bottom - inside!.top);
        expect(shape).toBeCloseTo(16 / 9, 1);
        // The game's picture is read, and not found blank
        const [red, green] = await bent(page).evaluate(
            (screen: HTMLCanvasElement) =>
                new Promise<number[]>((done) => {
                    const gl = screen.getContext("webgl")!;
                    const { drawArrays } = gl;
                    gl.drawArrays = (...all) => {
                        drawArrays.apply(gl, all);
                        const one = new Uint8Array(4);
                        const [x, y] = [screen.width >> 1, screen.height >> 1];
                        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
                        done([...one]);
                    };
                }),
        );
        expect(red).toBeGreaterThan(120);
        expect(green).toBe(0);
    });

    test("tells the game what is under the pointer, not where it is", async ({ page }) => {
        await start(page, "gravebell");
        await expect(bent(page)).toBeVisible();
        expect(await point(page, 0.5, 0.5)).toBe("0.500 0.500");
        const [x, y] = (await point(page, 0.1, 0.1))!.split(" ").map(Number);
        expect(x).toBeCloseTo(0.0944, 2);
        expect(x).toBeLessThan(0.097);
        expect(y).toBeLessThan(0.097);
        await button(page).click();
        await expect(bent(page)).toHaveCount(0);
        const flat = (await point(page, 0.1, 0.1))!.split(" ").map(Number);
        expect(flat[0]).toBeGreaterThan(0.098);
        expect(flat[1]).toBeGreaterThan(0.098);
    });

    test("can be turned off and on as the game plays, and stays so", async ({ page }) => {
        await start(page, "ritekeeper");
        await expect(bent(page)).toBeVisible();
        const body = game(page).locator("body");
        await body.evaluate((one) => (one.dataset["mark"] = "same game"));
        await button(page).click();
        await expect(bent(page)).toHaveCount(0);
        await expect(page.locator("#monitor")).toBeHidden();
        await expect(frame(page)).toBeFocused();
        await button(page).click();
        await expect(bent(page)).toBeVisible();
        await expect(body).toHaveAttribute("data-mark", "same game");
        await button(page).click();
        await page.reload();
        await page.locator("#play").click();
        await plays(page, "ritekeeper");
        await expect(button(page)).toHaveAttribute("aria-pressed", "false");
        await expect(page.locator("#monitor")).toBeHidden();
    });

    test("comes back with the next cartridge", async ({ page }) => {
        await start(page, "gravebell");
        await expect(bent(page)).toBeVisible();
        await page.locator("#eject").click();
        await shows(page, "Gravebell");
        await expect(page.locator("#monitor")).toBeHidden();
        await onShelf(page, "lamplighter").click();
        await page.locator("#play").click();
        await plays(page, "lamplighter");
        await expect(bent(page)).toBeVisible();
    });

    test("is not offered where the browser can't draw it", async ({ page }) => {
        await page.addInitScript(() => {
            if (window === top) HTMLCanvasElement.prototype.getContext = () => null;
        });
        await start(page, "gravebell");
        await expect(button(page)).toBeHidden();
        await expect(page.locator("#monitor")).toBeHidden();
    });

    test.describe("on a phone", () => {
        test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

        test("is off, and a choice under More", async ({ page }) => {
            await start(page, "ritekeeper");
            await expect(page.locator("#monitor")).toBeHidden();
            await expect(button(page)).toBeHidden();
            await page.locator("#more summary").tap();
            await button(page).tap();
            await expect(bent(page)).toBeVisible();
            await expect(page.locator("#monitor")).toBeVisible();
        });
    });
});

test("without the script the arcade links to the games' own pages", async ({
    browser,
    baseURL,
}) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL! });
    const page = await context.newPage();
    await page.goto("/arcade/");
    for (const { id } of GAMES) {
        await expect(onShelf(page, id)).toHaveAttribute("href", `/dithr/${id}/`);
    }
    await expect(page.locator("#play")).toHaveAttribute("href", "/dithr/gravebell/");
    await context.close();
});

test("the link of the game that plays can be copied, and its code is a click away", async ({
    page,
    context,
    baseURL,
}) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await start(page, "synth-demo");
    await page.locator("#more summary").click();
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        `${baseURL}/dithr/synth-demo/`,
    );
    await expect(page.getByRole("link", { name: "See how it's made" })).toHaveAttribute(
        "href",
        "https://github.com/dithrkit/dithr/tree/main/examples/synth_demo",
    );
});

test("a game can have the whole screen, and give it back", async ({ page }) => {
    await start(page, "gravebell");
    await page.getByRole("button", { name: "Fullscreen", exact: true }).click();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe("stage");
    await expect(page.locator("#bar")).toBeHidden();
    await expect(frame(page)).toBeFocused();
    await page.getByRole("button", { name: "Exit fullscreen" }).click();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
    await expect(page.locator("#bar")).toBeVisible();
    await expect(page.locator("#leave")).toBeHidden();
    await plays(page, "gravebell");
});

test("no hint to turn the screen on a computer", async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await start(page, "gravebell");
    await expect(page.locator(".turned")).toBeHidden();
});

test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

    test("a swipe or a tap shows a cartridge, and the button plays it", async ({ page }) => {
        await page.goto("/arcade/");
        await expect(page.locator("#about")).toContainText("tap Z and X");
        await onShelf(page, "ritekeeper").tap();
        await page.waitForTimeout(700);
        await shows(page, "Ritekeeper");
        await page.locator("#track").evaluate((track) => track.scrollBy(168, 0));
        await shows(page, "Cinderdeep");
        await page.locator("#play").tap();
        await plays(page, "cinderdeep");
        await page.goBack();
        await shows(page, "Cinderdeep");
        await page.waitForTimeout(700);
        expect(await page.evaluate(() => scrollY)).toBe(0);
    });

    // Else Safari's bar, which goes and comes with a scroll, makes the page jump
    for (const [width, height] of [
        [390, 664],
        [402, 714],
        [320, 454],
        [750, 342],
        [820, 1106],
    ] as const) {
        test(`the page is one screen, with nothing to scroll, at ${width}x${height}`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height });
            await page.goto("/arcade/");
            await shows(page, "Gravebell");
            const left = await page.evaluate(
                () => document.documentElement.scrollHeight - innerHeight,
            );
            expect(left).toBe(0);
            await expect(page.locator("#play")).toBeInViewport({ ratio: 1 });
            await expect(page.locator("#about h1")).toBeInViewport({ ratio: 1 });
        });
    }

    test("turning the phone keeps the cartridge that is shown", async ({ page }) => {
        await page.goto("/arcade/#knavefall");
        await shows(page, "Knavefall");
        for (const [width, height] of [
            [750, 342],
            [390, 664],
        ] as const) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(900);
            await shows(page, "Knavefall");
            await expect(onShelf(page, "knavefall")).toBeInViewport({ ratio: 1 });
        }
    });

    test("the first cartridge stands at the left, and the others get to the middle", async ({
        page,
    }) => {
        const box = async (id: string) => (await onShelf(page, id).boundingBox())!;
        await page.goto("/arcade/");
        await shows(page, "Gravebell");
        expect((await box("gravebell")).x).toBeLessThan(12);
        for (const [i, game] of GAMES.slice(1, -1).entries()) {
            // Swipes, by what is left to the middle of the next
            const { x, width } = await box(game.id);
            await page
                .locator("#track")
                .evaluate((track, by) => track.scrollBy(by, 0), x + width / 2 - 195);
            await shows(page, game.title);
            const after = await box(game.id);
            expect(Math.abs(after.x + after.width / 2 - 195), `${i}: ${game.id}`).toBeLessThan(2);
        }
        await page.locator("#track").evaluate((track) => track.scrollTo(0, 0));
        await shows(page, "Gravebell");
    });

    for (const native of [true, false]) {
        test(`fullscreen ${native ? "" : "on an iPhone, that has none, "}hides the bar`, async ({
            page,
        }) => {
            if (!native) {
                await page.addInitScript(() => {
                    delete (Element.prototype as Partial<Element>).requestFullscreen;
                });
            }
            await start(page, "ritekeeper");
            const button = page.getByRole("button", { name: "Fullscreen", exact: true });
            await expect(button).toBeInViewport({ ratio: 1 });
            await button.tap();
            await expect(page.locator("#bar")).toBeHidden();
            const [width, height] = await page.evaluate(() => {
                const { width, height } = document
                    .querySelector("#glass iframe")!
                    .getBoundingClientRect();
                return [width / innerWidth, height / innerHeight];
            });
            expect([width, height]).toEqual([1, 1]);
            // The \u2715 goes after a while, and a touch on the game brings it back
            const leave = page.locator("#leave");
            await expect(leave).toHaveClass(/faded/);
            await page.frameLocator("#glass iframe").locator("body").tap();
            await expect(leave).not.toHaveClass(/faded/);
            await leave.tap();
            await expect(page.locator("#bar")).toBeVisible();
            await plays(page, "ritekeeper");
        });
    }

    test("Back leaves fullscreen as well", async ({ page }) => {
        await start(page, "ritekeeper");
        await page.locator("#full").tap();
        await expect(page.locator("#bar")).toBeHidden();
        await page.goBack();
        await shows(page, "Ritekeeper");
        await expect(stage(page)).not.toHaveClass(/full/);
    });

    test("a game gets the whole screen, and the bar stays below it", async ({ page }) => {
        await start(page, "ritekeeper");
        await page.locator("#more summary").tap();
        const [top, bar] = await page.evaluate(() => [
            document.querySelector("#glass")!.getBoundingClientRect().top,
            innerHeight - document.querySelector("#bar")!.getBoundingClientRect().bottom,
        ]);
        expect(top).toBe(0);
        expect(bar).toBe(0);
    });

    test("a wide game asks for the phone to be turned, and goes on when it is", async ({
        page,
    }) => {
        const hint = page.locator(".turned");
        await page.goto("/arcade/");
        await expect(hint).toBeHidden();
        for (const id of ["gravebell", "lamplighter"]) {
            await page.goto("about:blank");
            await start(page, id);
            await expect(hint).toBeVisible();
            const [game, words, bar] = await page.evaluate(() =>
                ["#glass iframe", ".turned", "#bar"].map((one) => {
                    const { top, bottom } = document.querySelector(one)!.getBoundingClientRect();
                    return { top, bottom };
                }),
            );
            expect(words!.top).toBeGreaterThanOrEqual(game!.bottom - 1);
            expect(words!.bottom).toBeLessThanOrEqual(bar!.top + 1);
        }
        const body = page.frameLocator("#glass iframe").locator("body");
        await body.evaluate((one) => (one.dataset["mark"] = "same game"));
        await page.setViewportSize({ width: 750, height: 342 });
        await expect(hint).toBeHidden();
        await expect(body).toHaveAttribute("data-mark", "same game");
        await expect(page.locator("#eject")).toBeInViewport({ ratio: 1 });
        await expect(page.locator("#full")).toBeInViewport({ ratio: 1 });
    });

    test("a game that fills an upright phone doesn't ask", async ({ page }) => {
        await start(page, "knavefall");
        await expect(page.locator(".turned")).toBeHidden();
    });

    test("a link from the home page brings a cartridge along", async ({ page }) => {
        await page.goto("/");
        await page.locator(".made a").nth(1).tap();
        await shows(page, "Ritekeeper");
        await page.goBack();
        await expect(page).toHaveURL(/:\d+\/$/);
    });
});
