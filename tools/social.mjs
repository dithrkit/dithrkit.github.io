// Takes the picture that a link to the site is shown with. Build the site first:
// npm run build && npx astro preview, and then node tools/social.mjs
import { chromium } from "@playwright/test";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 690 } });
await page.goto(process.argv[2] ?? "http://localhost:4321/");
await page.addStyleTag({ content: ".pitch .acts, .pitch .small { display: none !important }" });
await page.waitForTimeout(500);
await page.screenshot({
    path: "public/social.png",
    clip: { x: 0, y: 60, width: 1200, height: 630 },
});
await browser.close();
