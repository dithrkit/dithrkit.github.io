import { defineConfig } from "@playwright/test";

// The tests look at the built site: run `npm run build` first
export default defineConfig({
    testDir: "tests",
    fullyParallel: true,
    forbidOnly: Boolean(process.env["CI"]),
    reporter: "list",
    use: { baseURL: "http://localhost:4329", serviceWorkers: "block" },
    webServer: {
        command: "npx astro preview --port 4329 --ignore-lock",
        url: "http://localhost:4329",
        reuseExistingServer: false,
    },
});
