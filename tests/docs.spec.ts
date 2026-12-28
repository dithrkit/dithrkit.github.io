import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { excerpt, lookUp, type Entry } from "../src/lib/look-up";

const DIST = path.resolve("dist");
const read = (name: string) => readFileSync(path.join(DIST, name), "utf8");
const pages = new Map(
    readdirSync(DIST, { recursive: true, encoding: "utf8" })
        .filter((name) => name.endsWith(".html"))
        .map((name) => [`/${name.replace(/index\.html$/, "")}`, read(name)]),
);
const files = new Set(
    readdirSync(DIST, { recursive: true, encoding: "utf8" }).map((name) => `/${name}`),
);

function goesNowhere(link: string, from: string): boolean {
    const { pathname, hash } = new URL(link.replaceAll("&amp;", "&"), `http://site${from}`);
    if (pathname.startsWith("/dithr/")) return false; // deployed by the dithr repository
    const page = pages.get(pathname);
    if (page === undefined) return !files.has(pathname);
    const id = decodeURIComponent(hash.slice(1));
    return id !== "" && pathname !== "/arcade/" && !page.includes(` id="${id}"`);
}

test("every link and picture of the docs goes somewhere, and no place is named twice", () => {
    const wrong: string[] = [];
    for (const [page, html] of pages) {
        if (!page.startsWith("/docs/")) continue;
        const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
        if (new Set(ids).size !== ids.length) wrong.push(`${page} has an id twice`);
        for (const [, link] of html.matchAll(/ (?:href|src)="([^"]+)"/g)) {
            if (!/^\w+:/.test(link!) && goesNowhere(link!, page)) wrong.push(`${page}: ${link}`);
        }
    }
    const entries = JSON.parse(read("docs/search.json")) as Entry[];
    for (const { url } of entries) if (goesNowhere(url, "/")) wrong.push(`search: ${url}`);
    expect(wrong).toEqual([]);
    expect(entries.length).toBeGreaterThan(300);
});

test("the API has a page for each namespace, with its functions", () => {
    const spaces = [...pages.keys()].filter((page) => /^\/docs\/api\/\w+\/$/.test(page));
    expect(spaces.length).toBeGreaterThanOrEqual(19);
    for (const page of spaces) expect(pages.get(page), page).toContain('<dl class="calls">');
    expect(pages.get("/docs/api/gfx/")).toContain('id="gfx.spr"');
});

const entry = (title: string, text = "", page = "API reference: gfx"): Entry => ({
    url: `/#${title}`,
    title,
    page,
    text,
});

test("the search puts a function before what only names it", () => {
    const entries = [
        entry("Drawing with gfx.spr", "gfx.spr gfx.spr", "Performance"),
        entry("Sprites", "spr draws one"),
        entry("gfx.sspr(sx?)", "Stretch"),
        entry("gfx.spr(idx?, x?)", "Draw a sprite"),
    ];
    for (const words of ["spr", "gfx.spr", "gfx.spr()", "GFX.SPR("]) {
        expect(lookUp(entries, words)[0]?.title, words).toBe("gfx.spr(idx?, x?)");
    }
    expect(lookUp(entries, "sprite stretch")).toEqual([]);
    expect(lookUp(entries, "  ")).toEqual([]);
});

test("a result shows the part of the text that has the word", () => {
    const text = `${"before ".repeat(40)}palette ${"after ".repeat(40)}`;
    const part = excerpt(text, "Palette");
    expect(part).toContain("palette");
    expect(part.length).toBeLessThan(140);
    expect(excerpt("short", "nothing")).toBe("short");
});

test("the search opens with a key, and its first result with Enter", async ({ page }) => {
    await page.goto("/docs/editor/");
    await page.keyboard.press("/");
    await expect(page.locator("#search")).toBeFocused();
    await page.keyboard.type("gfx.spr");
    await expect(page.locator("#found b").first()).toContainText("gfx.spr(");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#found a").first()).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/docs\/api\/gfx\/#gfx\.spr$/);
    await expect(page.locator('[id="gfx.spr"]')).toBeInViewport();
});

test("the search says when it finds nothing, and Escape closes it", async ({ page }) => {
    await page.goto("/docs/");
    await page.locator("#search").fill("xyzzy");
    await expect(page.locator("#found")).toContainText("Nothing found");
    await page.keyboard.press("Escape");
    await expect(page.locator("#found")).toBeHidden();
});

test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

    test("the lists of the docs fold away", async ({ page }) => {
        await page.goto("/docs/first-game/");
        const all = page.locator(".fold", { hasText: "All docs" });
        await expect(all.locator("a").first()).toBeHidden();
        await all.locator("summary").tap();
        await all.getByRole("link", { name: "Cart format" }).tap();
        await expect(page).toHaveURL(/\/docs\/cart-format\/$/);
        await page.locator(".here summary").tap();
        await page.locator(".here a", { hasText: "Persistence" }).tap();
        await expect(page.locator("#persistence")).toBeInViewport();
        await expect(page.locator(".here a").first()).toBeHidden();
    });
});
