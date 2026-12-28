import { excerpt, lookUp, type Entry } from "../lib/look-up";
import { find } from "./util";

const box = find(".search");
const field = find<HTMLInputElement>("input", box);
const found = find("#found", box);
const status = find("[role=status]", found);
const list = find("ol", found);
let entries: Promise<Entry[]> | undefined;

/** Fetched when the field is first used, and again if that failed */
function load(): Promise<Entry[]> {
    entries ??= fetch("/docs/search.json")
        .then((answer) => {
            if (!answer.ok) throw new Error(String(answer.status));
            return answer.json() as Promise<Entry[]>;
        })
        .catch((error: unknown) => {
            entries = undefined;
            throw error;
        });
    return entries;
}

function item(entry: Entry, text: string): HTMLLIElement {
    const link = document.createElement("a");
    link.href = entry.url;
    const title = document.createElement("b");
    title.textContent = entry.title;
    const page = document.createElement("small");
    page.textContent = entry.page;
    const part = document.createElement("span");
    part.textContent = excerpt(entry.text, text);
    link.append(title, page, part);
    const made = document.createElement("li");
    made.append(link);
    return made;
}

async function show(): Promise<void> {
    const text = field.value.trim();
    if (!text) {
        found.hidden = true;
        return;
    }
    let results: Entry[];
    try {
        results = lookUp(await load(), text);
    } catch {
        list.replaceChildren();
        status.textContent = "The search could not be loaded. Try again.";
        found.hidden = false;
        return;
    }
    if (field.value.trim() !== text) return; // typed on meanwhile
    list.replaceChildren(...results.map((entry) => item(entry, text)));
    status.textContent = results.length ? "" : `Nothing found for “${text}”`;
    found.hidden = false;
}

field.addEventListener("focus", () => void load().catch(() => undefined));
field.addEventListener("input", () => void show());
box.addEventListener("keydown", (event) => {
    const links = [...list.querySelectorAll("a")];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === "Escape") {
        found.hidden = true;
        field.focus();
    } else if (event.key === "ArrowDown" && !found.hidden) {
        event.preventDefault();
        links[Math.min(at + 1, links.length - 1)]?.focus();
    } else if (event.key === "ArrowUp" && at >= 0) {
        event.preventDefault();
        (links[at - 1] ?? field).focus();
    } else if (event.key === "Enter" && document.activeElement === field) {
        links[0]?.click();
    }
});
list.addEventListener("click", () => (found.hidden = true));
document.addEventListener("click", (event) => {
    if (!box.contains(event.target as Node)) found.hidden = true;
});
document.addEventListener("keydown", (event) => {
    const typing = (event.target as Element).closest?.("input, textarea, select");
    if (event.key !== "/" || typing || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    field.focus();
});
