import { defineConfig } from "astro/config";

export default defineConfig({
    devToolbar: { enabled: false },
    site: "https://dithrkit.com",
    trailingSlash: "always",
    vite: {
        // The games are deployed from the dithr repository
        server: { proxy: { "/dithr": { target: "https://dithrkit.com", changeOrigin: true } } },
    },
});
