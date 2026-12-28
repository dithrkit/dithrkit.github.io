import type { APIRoute, GetStaticPaths } from "astro";
import { docs } from "../../../lib/docs";

export const getStaticPaths = (() =>
    [...docs.pictures].map(([file, { data }]) => ({
        params: { file },
        props: { data },
    }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
    new Response(new Uint8Array(props["data"] as Buffer), {
        headers: { "Content-Type": "image/png" },
    });
