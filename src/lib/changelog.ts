export interface Release {
    version: string;
    news: { title: string; text: string }[];
}

const SHOWN = 3;

/** Markdown of one line as plain text: no links, no code marks. */
function plain(text: string): string {
    return text
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/[`*]/g, "")
        .trim();
}

/**
 * What a version added, from dithr's CHANGELOG.md: the bold sentence that starts an entry
 * is its title, and the first sentence after it, or its part before a colon, is its text. An entry whose bold part is
 * only the start of a sentence is left out, as it does not read well on its own.
 */
export function readRelease(changelog: string, version: string): Release {
    const section = changelog.split(/^## /m).find((part) => part.split(/\s/, 1)[0] === version);
    const added = section?.split(/^### /m).find((part) => part.startsWith("Added")) ?? "";
    const news: Release["news"] = [];
    for (const entry of added.split(/^- /m).slice(1)) {
        const line = entry.replace(/\s+/g, " ").trim();
        const match = /^\*\*(.+?)\.\*\* (.+?[.!?])(?: |$)(?=[A-Z`[*]|$)/.exec(line);
        if (match)
            news.push({ title: plain(match[1]!), text: plain(match[2]!).replace(/: .*$/, ".") });
    }
    return { version, news: news.slice(0, SHOWN) };
}
