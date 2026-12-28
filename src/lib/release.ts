import saved from "../data/release.json";
import { readRelease, type Release } from "./changelog";

async function get(url: string): Promise<Response> {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return response;
}

async function newest(): Promise<Release> {
    const sdk = await get("https://registry.npmjs.org/@dithrkit/sdk/latest");
    const { version } = (await sdk.json()) as { version: string };
    const log = await get(
        `https://raw.githubusercontent.com/dithrkit/dithr/v${version}/CHANGELOG.md`,
    );
    const release = readRelease(await log.text(), version);
    if (release.news.length === 0) throw new Error(`no news found for ${version}`);
    return release;
}

/** dithr's newest release, looked up when the site is built. Without it, the saved one. */
export const release: Release = await newest().catch((error: unknown) => {
    // A build of its own accord only runs for a newer release: better none than an older page
    if (process.env["RELEASE_NEEDED"] === "true") throw error;
    console.warn("The newest release could not be read, so the saved one is shown:", error);
    return saved;
});
