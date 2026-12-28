import { expect, test, type Page } from "@playwright/test";

for (const path of [
    "/",
    "/features/",
    "/arcade/",
    "/404.html",
    "/docs/",
    "/docs/editor/",
    "/docs/cart-format/",
    "/docs/api/gfx/",
]) {
    for (const width of [360, 760, 1440]) {
        test(`${path} fits a window ${width} wide and has all its files`, async ({ page }) => {
            const wrong: string[] = [];
            page.on("pageerror", (error) => wrong.push(error.message));
            page.on("response", (answer) => {
                if (answer.status() >= 400) wrong.push(`${answer.status()} ${answer.url()}`);
            });
            await page.setViewportSize({ width, height: 900 });
            await page.goto(path);
            // The pictures further down load as they come near
            for (const picture of await page.locator("img[src]:visible").all()) {
                await picture.scrollIntoViewIfNeeded();
                await expect(picture).not.toHaveJSProperty("naturalWidth", 0);
            }
            const over = await page.evaluate(
                () => document.documentElement.scrollWidth - innerWidth,
            );
            expect(over).toBeLessThanOrEqual(0);
            expect(wrong).toEqual([]);
        });
    }
}

test("links within the site go somewhere", async ({ page, request }) => {
    for (const path of ["/", "/features/", "/arcade/", "/404.html"]) {
        await page.goto(path);
        const links = await page
            .locator("a[href^='/'], a[href^='#']")
            .evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
        for (const link of new Set(links)) {
            const { pathname, hash } = new URL(link);
            if (pathname.startsWith("/dithr/")) continue; // deployed by the dithr repository
            const answer = await request.get(pathname);
            expect(answer.status(), link).toBe(200);
            const id = hash.slice(1);
            const mark = pathname === "/arcade/" ? `data-game="${id}"` : `id="${id}"`;
            if (id) expect(await answer.text(), link).toContain(mark);
        }
    }
});

test("the page a visitor is on is the one marked in the header", async ({ page }) => {
    const marked = page.locator("header [aria-current]");
    await page.goto("/");
    await expect(marked).toHaveCount(0);
    await page.goto("/features/");
    await expect(marked).toHaveText(["Features"]);
    await page.goto("/arcade/");
    await expect(marked).toHaveText(["Arcade"]);
});

test("the home page says what the newest release added", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#new h2")).toHaveText(/^New in \d+\.\d+\.\d+$/);
    await expect(page.locator("#new h3").first()).toBeVisible();
});

test("the editor's tabs change with a click and with the arrow keys", async ({ page }) => {
    await page.goto("/features/");
    const picture = page.locator("#tabpanel img");
    await page.getByRole("tab", { name: "Music" }).click();
    await expect(picture).toHaveAttribute("src", "/editor/music.png");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("tab", { name: "Game" })).toBeFocused();
    await expect(picture).toHaveAttribute("src", "/editor/game.png");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("tab", { selected: true })).toContainText("Code");
});

test("a command can be copied", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await page.locator("#start button").first().click();
    await expect(page.locator("#start button").first()).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        "npm create @dithrkit my-game",
    );
});

test("search engines may read the site, and find its pages", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).not.toContain("Disallow");
    expect(robots).toContain("Sitemap: https://dithrkit.com/sitemap.xml");
    const sitemap = await (await request.get("/sitemap.xml")).text();
    for (const path of ["/", "/features/", "/arcade/", "/docs/api/gfx/", "/dithr/gravebell/"]) {
        expect(sitemap).toContain(`<loc>https://dithrkit.com${path}</loc>`);
    }
});

test("the pictures on the home page's cabinet can be paused", async ({ page }) => {
    await page.clock.install();
    await page.goto("/");
    const shot = page.locator("#demo .shot");
    await expect(shot).toHaveAttribute("src", "/screens/gravebell-title.png");
    await page.clock.runFor(3300);
    await expect(shot).toHaveAttribute("src", "/screens/gravebell-village.png");
    await page.locator("#pause").click();
    await page.mouse.move(0, 0);
    await page.clock.runFor(10_000);
    await expect(shot).toHaveAttribute("src", "/screens/gravebell-village.png");
    await page.locator("#pause").click();
    await page.locator("#pause").blur();
    await page.mouse.move(0, 0);
    await page.clock.runFor(4000);
    await expect(shot).toHaveAttribute("src", "/screens/ritekeeper-title.png");
});

// The tests' Chromium cannot play the clip's format, so these stand in for its player
async function countPlays(page: Page) {
    await page.addInitScript(() => {
        const media = HTMLMediaElement.prototype;
        media.canPlayType = () => "probably";
        media.play = function () {
            this.dataset["now"] = "playing";
            Object.defineProperty(this, "paused", { value: false, configurable: true });
            return Promise.resolve();
        };
        media.pause = function () {
            this.dataset["now"] = "paused";
            Object.defineProperty(this, "paused", { value: true, configurable: true });
        };
    });
    await page.goto("/");
    return page.locator("#clip");
}

test("the editor's clip plays while it is on the screen, and can be paused", async ({ page }) => {
    const clip = await countPlays(page);
    await expect(clip).toHaveAttribute("data-now", "paused");
    await clip.scrollIntoViewIfNeeded();
    await expect(clip).toHaveAttribute("data-now", "playing");
    await page.getByRole("button", { name: "Pause the clip" }).click();
    await expect(clip).toHaveAttribute("data-now", "paused");
    await page.getByRole("button", { name: "Play the clip" }).click();
    await expect(clip).toHaveAttribute("data-now", "playing");
    await page.locator("footer").scrollIntoViewIfNeeded();
    await expect(clip).toHaveAttribute("data-now", "paused");
});

test("the editor's clip waits for its button with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const clip = await countPlays(page);
    await clip.scrollIntoViewIfNeeded();
    const play = page.getByRole("button", { name: "Play the clip" });
    await expect(play).toBeVisible();
    await expect(clip).toHaveAttribute("data-now", "paused");
    await play.click();
    await expect(clip).toHaveAttribute("data-now", "playing");
});

test("the editor's clip and its picture are there", async ({ request }) => {
    for (const [file, type] of [
        ["clip.mp4", "video/mp4"],
        ["clip.png", "image/png"],
    ]) {
        const answer = await request.get(`/editor/${file}`);
        expect(answer.status()).toBe(200);
        expect(answer.headers()["content-type"]).toBe(type);
    }
});

test("the games on the home page fill their rows", async ({ page }) => {
    for (const width of [360, 760, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/");
        const [grid, last] = await page.evaluate(() => {
            const made = document.querySelector(".made")!;
            return [made, made.lastElementChild!].map((e) => e.getBoundingClientRect().right);
        });
        expect(last).toBeCloseTo(grid!, 0);
    }
});
