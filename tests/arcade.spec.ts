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

const frame = (page: Page) => page.locator(".screen iframe");
const onShelf = (page: Page, id: string) => page.locator(`[data-game="${id}"]`);

async function plays(page: Page, id: string): Promise<void> {
    await expect(frame(page)).toHaveAttribute("src", `/dithr/${id}/`);
    await expect(frame(page)).not.toHaveAttribute("hidden");
    await expect(page.locator(".shelf [aria-current]")).toHaveCount(1);
    await expect(onShelf(page, id)).toHaveAttribute("aria-current", "true");
    await expect(page.locator(".ghost")).toHaveCount(0);
}

test("a click puts a cartridge in, and the game has the keyboard", async ({ page }) => {
    await page.goto("/arcade/");
    await onShelf(page, "ritekeeper").click();
    await plays(page, "ritekeeper");
    await expect(page).toHaveURL(/#ritekeeper$/);
    await expect(page.locator(".sign")).toHaveText("Ritekeeper");
    await expect(page.locator("#now h2")).toHaveText("Ritekeeper");
    await expect(frame(page)).toBeFocused();
    await page.keyboard.press("z");
    await expect(page.frameLocator(".screen iframe").locator("body")).toHaveAttribute(
        "data-key",
        "z",
    );
});

test("only the top of a cartridge shows in the slot", async ({ page }) => {
    await page.goto("/arcade/#gravebell");
    await plays(page, "gravebell");
    const shown = await page.evaluate(() => {
        const cart = document.querySelector("#machine .cart")!.getBoundingClientRect();
        const slot = document.querySelector("#machine .slot")!.getBoundingClientRect();
        return (slot.bottom - cart.top) / cart.height;
    });
    // The four lights and the logo end at row 32 of the cartridge's 300, and its art starts at 38
    expect(shown).toBeGreaterThan(32 / 300);
    expect(shown).toBeLessThanOrEqual(38.5 / 300);
});

test("the last of several quick clicks wins", async ({ page }) => {
    await page.goto("/arcade/");
    for (const [i, id] of ["gravebell", "hello-world", "synth-demo", "cinderdeep"].entries()) {
        await onShelf(page, id).click();
        await page.waitForTimeout(150 + i * 170);
    }
    await plays(page, "cinderdeep");
    await expect(frame(page)).toHaveCount(1);
});

test("ejecting stops the game and puts the cartridge back", async ({ page }) => {
    await page.goto("/arcade/#lamplighter");
    await plays(page, "lamplighter");
    await page.locator("#eject").click();
    await expect(frame(page)).toHaveCount(0);
    await expect(page.locator(".shelf [aria-current]")).toHaveCount(0);
    await expect(page.locator("#now h2")).toHaveText("Nothing is in the slot");
    await expect(page.locator("#eject")).toBeDisabled();
    await onShelf(page, "lamplighter").click();
    await plays(page, "lamplighter");
});

test("the back button goes to the cartridge before", async ({ page }) => {
    await page.goto("/arcade/#gravebell");
    await plays(page, "gravebell");
    await onShelf(page, "keybreaker").click();
    await plays(page, "keybreaker");
    await page.goBack();
    await plays(page, "gravebell");
});

test("without motion the cartridge is in at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/arcade/");
    await onShelf(page, "spritemark").click();
    await plays(page, "spritemark");
});

for (const deviceScaleFactor of [1, 2]) {
    test(`a game fills the glass with whole pixels at ${deviceScaleFactor}x`, async ({
        browser,
        baseURL,
    }) => {
        const context = await browser.newContext({ deviceScaleFactor, baseURL: baseURL! });
        const page = await context.newPage();
        await page.route("**/dithr/**", (route) =>
            route.fulfill({ contentType: "text/html", body: "game" }),
        );
        for (const id of ["gravebell", "cinderdeep", "lamplighter"]) {
            const game = GAMES.find((one) => one.id === id)!;
            await page.goto(`/arcade/#${id}`);
            await page.reload();
            await plays(page, id);
            const [inner, shown, glass] = await page.evaluate(() => {
                const one = document.querySelector<HTMLIFrameElement>(".screen iframe")!;
                return [
                    one.clientWidth,
                    one.getBoundingClientRect().width,
                    one.parentElement!.getBoundingClientRect().width,
                ] as const;
            });
            const scale = (inner * deviceScaleFactor) / game.width;
            expect(Math.abs(scale - Math.round(scale))).toBeLessThan(0.01);
            expect(scale).toBeGreaterThanOrEqual(1);
            expect(shown).toBeCloseTo(glass, 0);
        }
        await context.close();
    });
}

test("without the script the shelf links to the games' own pages", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL! });
    const page = await context.newPage();
    await page.goto("/arcade/");
    for (const { id } of GAMES) {
        await expect(onShelf(page, id)).toHaveAttribute("href", `/dithr/${id}/`);
    }
    await context.close();
});

test("the link of the game that plays can be copied, and its code is a click away", async ({
    page,
    context,
    baseURL,
}) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/arcade/#synth-demo");
    await plays(page, "synth-demo");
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

test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

    test("a tap opens the game's own page, and back leads to the shelf", async ({ page }) => {
        await page.goto("/arcade/");
        await expect(page.locator("#machine")).toBeHidden();
        await expect(onShelf(page, "gravebell")).toContainText("tap Z and X");
        await onShelf(page, "gravebell").tap();
        await expect(page).toHaveURL(/\/dithr\/gravebell\/$/);
        await page.goBack();
        await expect(page).toHaveURL(/\/arcade\/$/);
        await expect(onShelf(page, "gravebell")).toBeVisible();
    });

    test("a link that brings a cartridge along goes to its page too", async ({ page }) => {
        await page.goto("/");
        await page.locator(".made a").nth(1).tap();
        await expect(page).toHaveURL(/\/dithr\/ritekeeper\/$/);
        await page.goBack();
        await expect(page).toHaveURL(/:\d+\/$/);
    });
});
