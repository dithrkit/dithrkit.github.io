import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { release } from "./release";

/** A checkout of dithr whose docs to show in place of the release's: DITHR_DOCS=../dithr */
const checkout = process.env["DITHR_DOCS"];
const ref = `v${release.version}`;
const kept = path.resolve("node_modules/.cache/dithr-docs", ref);

async function get(url: string): Promise<Buffer | null> {
    for (let attempt = 1; ; attempt++) {
        try {
            const answer = await fetch(url, { signal: AbortSignal.timeout(20_000) });
            if (answer.status === 404) return null;
            if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
            return Buffer.from(await answer.arrayBuffer());
        } catch (error) {
            if (attempt === 3) throw error;
            await new Promise((done) => setTimeout(done, attempt * 1000));
        }
    }
}

/**
 * A file of dithr's docs folder as its newest release has it, or null when it has none. A
 * tag does not change, so what was fetched once is kept.
 */
export async function readDoc(name: string): Promise<Buffer | null> {
    if (checkout) return readFile(path.join(checkout, "docs", name)).catch(() => null);
    const file = path.join(kept, name);
    const saved = await readFile(file).catch(() => null);
    if (saved) return saved;
    const data = await get(
        `https://raw.githubusercontent.com/dithrkit/dithr/${ref}/docs/${encodeURI(name)}`,
    );
    if (data) {
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, data);
    }
    return data;
}

/** Where something of the repository is on GitHub, from the docs folder */
export function onGitHub(name: string): string {
    const place = path.posix.normalize(`docs/${name}`);
    const kind = /\.\w+$/.test(place) ? "blob" : "tree";
    return `https://github.com/dithrkit/dithr/${kind}/${ref}/${place}`;
}
