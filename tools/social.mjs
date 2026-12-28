// Takes the picture that a link to the site is shown with, and draws the icon for a phone's
// home screen from the favicon. Build the site first:
// npm run build && npx astro preview, and then node tools/social.mjs
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 690 } });
await page.goto(process.argv[2] ?? "http://localhost:4321/");
await page.addStyleTag({
    content: ".pitch .acts, .pitch .small, #pause { display: none !important }",
});
await page.waitForTimeout(500);
await page.screenshot({
    path: "public/social.png",
    clip: { x: 0, y: 60, width: 1200, height: 630 },
});
// 9 pixels for each of the favicon's 16, with a border, as phones round the corners off
const icon = readFileSync("public/favicon.svg", "utf8");
await page.setViewportSize({ width: 180, height: 180 });
await page.setContent(
    `<style>body { margin: 0; height: 180px; display: grid; place-items: center; background: #ffd6a5 }
    svg { width: 144px }</style>${icon}`,
);
await page.screenshot({ path: "public/icon-180.png" });
await browser.close();
