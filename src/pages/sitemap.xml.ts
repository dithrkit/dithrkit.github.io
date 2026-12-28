import type { APIRoute } from "astro";
import { GAMES } from "../data/games";
import { docs } from "../lib/docs";

/** The site's pages, and the page of each game, which dithr's repository deploys */
export const GET: APIRoute = ({ site }) => {
    const paths = [
        "/",
        "/features/",
        "/arcade/",
        "/docs/",
        ...docs.pages.map((page) => `/docs/${page.path}/`),
        ...GAMES.map((game) => `/dithr/${game.id}/`),
    ];
    const urls = paths.map((path) => `    <url><loc>${new URL(path, site)}</loc></url>`);
    const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls,
        "</urlset>",
        "",
    ].join("\n");
    return new Response(xml, { headers: { "Content-Type": "application/xml" } });
};
