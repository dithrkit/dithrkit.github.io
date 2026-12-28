import type { Entry } from "./docs";

export type { Entry };

const SHOWN = 12;

/** How well an entry answers one word, or 0 when it does not have it */
function weigh(entry: Entry, word: string): number {
    const title = entry.title.toLowerCase();
    const name = title.replace(/\(.*$/, "");
    if (name === word || (title !== name && name.endsWith(`.${word}`))) return 100;
    if (name.startsWith(word) || name.includes(`.${word}`)) return 60;
    if (name.includes(` ${word}`)) return 45;
    if (name.includes(word)) return 30;
    if (title.includes(word)) return 12;
    if (entry.page.toLowerCase().includes(word)) return 6;
    const found = entry.text.toLowerCase().split(word).length - 1;
    return found ? 2 + Math.min(found, 4) : 0;
}

/** The entries that have every word, the best first */
export function lookUp(entries: Entry[], text: string): Entry[] {
    const words = text
        .toLowerCase()
        .split(/\s+/)
        .map((word) => word.replace(/\($|\(\)$/, ""))
        .filter(Boolean);
    if (words.length === 0) return [];
    return entries
        .map((entry) => {
            const weights = words.map((word) => weigh(entry, word));
            return { entry, weight: weights.includes(0) ? 0 : weights.reduce((a, b) => a + b) };
        })
        .filter(({ weight }) => weight > 0)
        .sort((a, b) => b.weight - a.weight)
        .slice(0, SHOWN)
        .map(({ entry }) => entry);
}

/** The part of a text round the first of the words that it has */
export function excerpt(text: string, words: string): string {
    const low = text.toLowerCase();
    const found = words
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => low.indexOf(word))
        .filter((at) => at >= 0);
    const at = found.length ? Math.min(...found) : 0;
    const from = at < 50 ? 0 : text.lastIndexOf(" ", at - 30) + 1;
    const part = text.slice(from, from + 130);
    return (from ? "… " : "") + (from + 130 < text.length ? part.replace(/\s\S*$/, " …") : part);
}
