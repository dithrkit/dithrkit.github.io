import type { APIRoute } from "astro";
import { docs } from "../../lib/docs";

/** All that the search looks through. A page takes it once its search is used. */
export const GET: APIRoute = () =>
    new Response(JSON.stringify(docs.pages.flatMap(({ entries }) => entries)), {
        headers: { "Content-Type": "application/json" },
    });
