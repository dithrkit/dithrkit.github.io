import GithubSlugger from "github-slugger";
import { Marked, type Token, type Tokens } from "marked";
import { createCssVariablesTheme, createHighlighter } from "shiki";
import { API, SHELVES, type Guide } from "../data/docs";
import { onGitHub, readDoc } from "./docs-source";

export interface Heading {
    id: string;
    text: string;
    depth: number;
}

/** Something the search finds: a section, or a function of the API */
export interface Entry {
    url: string;
    title: string;
    /** The page it is on */
    page: string;
    text: string;
}

export interface DocPage {
    /** Under /docs/, without slashes at its ends */
    path: string;
    title: string;
    /** After the title of a namespace: what it is for */
    about: string;
    description: string;
    html: string;
    headings: Heading[];
    entries: Entry[];
    guide: Guide;
    source: string;
}

export interface Picture {
    data: Buffer;
    width: number;
    height: number;
}

/** A page before its Markdown is made into HTML */
interface Draft {
    path: string;
    title: string;
    about: string;
    description: string;
    guide: Guide;
    tokens: Token[];
    /** The API's namespace, whose functions are written with its name */
    space?: string;
}

const LANGUAGES = ["ts", "js", "json", "jsonc", "bash", "powershell"];

const escape = (text: string): string =>
    text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const url = (path: string): string => `/docs/${path}/`;

/** The words of Markdown tokens, without what formats them */
function words(tokens: Token[] | undefined): string {
    let text = "";
    for (const token of tokens ?? []) {
        if (token.type === "table") {
            const { header, rows } = token as Tokens.Table;
            for (const row of [header, ...rows]) {
                text += `${row.map((cell) => words(cell.tokens)).join(" ")}\n`;
            }
        } else if (token.type === "list") {
            for (const item of (token as Tokens.List).items) text += `${words(item.tokens)}\n`;
        } else if (token.type === "br") {
            text += " ";
        } else if ("tokens" in token && token.tokens) {
            text += words(token.tokens);
            if (token.type === "paragraph" || token.type === "blockquote") text += "\n";
        } else if ("text" in token && token.type !== "html") {
            text += token.text;
            if (token.type === "code") text += "\n";
        }
    }
    return text;
}

const heading = (token: Token, depth?: number): token is Tokens.Heading =>
    token.type === "heading" && (depth === undefined || token["depth"] === depth);

/** A list of links into the page itself: the site makes one of its own */
function isContents(token: Token): boolean {
    if (token.type !== "list") return false;
    const links: string[] = [];
    const only = (tokens: Token[]): boolean =>
        tokens.every((one) => {
            if (one.type === "space") return true;
            if (one.type === "link") return links.push(one["href"]) > 0;
            if (one.type === "list") return (one as Tokens.List).items.every((i) => only(i.tokens));
            return "tokens" in one && one.tokens ? only(one.tokens) : false;
        });
    return (
        (token as Tokens.List).items.every((item) => only(item.tokens)) &&
        links.every((href) => href.startsWith("#"))
    );
}

/** The API's file as a page for each namespace, and one for all that is not in one */
function splitApi(guide: Guide, title: string, tokens: Token[]): Draft[] {
    const whole: Draft = {
        path: guide.path,
        title,
        about: "",
        description: guide.text,
        guide,
        tokens: [],
    };
    const drafts = [whole];
    let draft = whole;
    for (const token of tokens) {
        if (heading(token, 2)) {
            const [, space, about] = /^`(\w+)` — (.+)$/.exec(token.text) ?? [];
            draft = whole;
            if (space && about) {
                draft = {
                    path: `${guide.path}/${space}`,
                    title: space,
                    about,
                    description: `${space}: ${about}. Part of dithr's API reference.`,
                    guide,
                    tokens: [],
                    space,
                };
                drafts.push(draft);
            }
        }
        draft.tokens.push(token);
    }
    return drafts;
}

/** A PNG's size, from its header */
function measure(data: Buffer): Picture {
    return { data, width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

async function load(): Promise<{ pages: DocPage[]; pictures: Map<string, Picture> }> {
    const lexer = new Marked();
    const drafts: Draft[] = [];
    /** Where each heading of dithr's files is here, by the address GitHub gives it */
    const places = new Map<string, string>();
    const ids = new Map<Token, string>();
    const pictures = new Map<string, Picture>();

    const guides = SHELVES.flatMap((shelf) => shelf.guides);
    const files = await Promise.all(guides.map(({ file }) => readDoc(`${file}.md`)));
    for (const [i, guide] of guides.entries()) {
        const text = files[i]?.toString("utf8");
        if (!text) continue;
        const all = lexer.lexer(text);
        const first = all.find((token) => heading(token, 1)) as Tokens.Heading | undefined;
        const title = first ? words(first.tokens) : guide.name;
        const tokens = all.filter(
            (token) => token !== first && token.type !== "hr" && !isContents(token),
        );
        const made =
            guide.path === API
                ? splitApi(guide, title, tokens)
                : [
                      {
                          path: guide.path,
                          title,
                          about: "",
                          description: guide.text,
                          guide,
                          tokens,
                      },
                  ];
        drafts.push(...made);

        const slugger = new GithubSlugger();
        places.set(`${guide.file}.md`, url(guide.path));
        if (first) places.set(`${guide.file}.md#${slugger.slug(title)}`, url(guide.path));
        const owner = new Map(made.flatMap((draft) => draft.tokens.map((token) => [token, draft])));
        for (const token of tokens) {
            if (!heading(token)) continue;
            const id = slugger.slug(words(token.tokens));
            const draft = owner.get(token)!;
            ids.set(token, id);
            // A namespace's own heading is the title of its page
            const top = draft.space !== undefined && token.depth === 2;
            places.set(`${guide.file}.md#${id}`, url(draft.path) + (top ? "" : `#${id}`));
        }
    }
    if (drafts.length === 0) throw new Error("None of dithr's guides could be read");

    // The pictures come first, as a page says how large each is
    const wanted = new Set<string>();
    lexer.walkTokens(
        drafts.flatMap((draft) => draft.tokens),
        (token) => {
            if (token.type === "image" && !/^\w+:/.test(token["href"])) wanted.add(token["href"]);
        },
    );
    await Promise.all(
        [...wanted].map(async (name) => {
            const data = await readDoc(name);
            if (data) pictures.set(name, measure(data));
            else console.warn(`The docs show ${name}, which is not there`);
        }),
    );

    const theme = createCssVariablesTheme({ name: "site", variablePrefix: "--code-" });
    const painter = await createHighlighter({ themes: [theme], langs: LANGUAGES });

    function render(draft: Draft): DocPage {
        const { guide, space } = draft;
        const file = `${guide.file}.md`;
        const headings: Heading[] = [];
        const entries: Entry[] = [];
        // The namespace's heading is the page's title, so what is under it goes up by one
        const up = space ? 1 : 0;
        let section: Entry = {
            url: url(draft.path),
            title: draft.about ? `${draft.title}: ${draft.about}` : draft.title,
            page: guide.name,
            text: "",
        };
        entries.push(section);

        const marked = new Marked({
            renderer: {
                heading({ tokens, depth }) {
                    const id = ids.get(current!)!;
                    const level = depth - up;
                    const text = words(tokens);
                    headings.push({ id, text, depth: level });
                    return (
                        `<h${level} id="${id}">${this.parser.parseInline(tokens)}` +
                        ` <a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${level}>\n`
                    );
                },
                link({ href, title, tokens }) {
                    let to = href;
                    if (!/^\w+:/.test(href)) {
                        const [name, id] = href.split("#") as [string, string?];
                        const target = name || file;
                        const place =
                            places.get(id ? `${target}#${id}` : target) ?? places.get(target);
                        if (id && !places.has(`${target}#${id}`)) {
                            console.warn(`${file} leads to ${href}, which is not there`);
                        }
                        to = place ?? onGitHub(href);
                    }
                    const about = title ? ` title="${escape(title)}"` : "";
                    return `<a href="${escape(to)}"${about}>${this.parser.parseInline(tokens)}</a>`;
                },
                image({ href, text }) {
                    const picture = pictures.get(href);
                    if (!picture) return escape(text);
                    const src = `/docs/img/${href}`;
                    const img =
                        `<img src="${src}" alt="${escape(text)}" loading="lazy" ` +
                        `width="${picture.width}" height="${picture.height}">`;
                    // The page may show it smaller than it is
                    return picture.width > 700 ? `<a class="full" href="${src}">${img}</a>` : img;
                },
                code({ text, lang }) {
                    const language = lang && LANGUAGES.includes(lang) ? lang : "text";
                    const html = painter.codeToHtml(text, { lang: language, theme: "site" });
                    const copy =
                        language === "text"
                            ? ""
                            : `<button type="button" data-copy="${escape(text)}">Copy</button>`;
                    return `<div class="listing">${html}${copy}</div>\n`;
                },
                table(token) {
                    const names = token.header.map((cell) => words(cell.tokens));
                    const cells = (row: Tokens.TableCell[]) =>
                        row.map((cell) => this.parser.parseInline(cell.tokens));
                    if (space && names.join() === "Function,Parameters,Returns,Description") {
                        const functions = token.rows.map((row) => {
                            const [name, given, back] = row.map((cell) =>
                                words(cell.tokens).trim(),
                            );
                            const full = `${space}.${name}`;
                            // A function can have a row for each way to call it
                            const times = entries.filter(({ title }) =>
                                title.startsWith(`${full}(`),
                            ).length;
                            const id = times ? `${full}-${times + 1}` : full;
                            const call = `${full}(${given === "—" ? "" : given})`;
                            entries.push({
                                url: `${url(draft.path)}#${id}`,
                                title: call,
                                page: `${guide.name}: ${space}`,
                                text: words(row[3]!.tokens),
                            });
                            const gives =
                                back && back !== "—"
                                    ? ` <span>returns ${cells(row)[2]!}</span>`
                                    : "";
                            return (
                                `<dt id="${id}"><a href="#${id}"><code><b>${space}.</b>${escape(name!)}` +
                                `<i>(${escape(given === "—" ? "" : given!)})</i></code></a>${gives}</dt>` +
                                `<dd>${cells(row)[3]!}</dd>`
                            );
                        });
                        return `<dl class="calls">${functions.join("\n")}</dl>\n`;
                    }
                    const head = cells(token.header).map((cell) => `<th scope="col">${cell}</th>`);
                    const rows = token.rows.map(
                        (row) =>
                            `<tr>${cells(row)
                                .map((cell) => `<td>${cell}</td>`)
                                .join("")}</tr>`,
                    );
                    return (
                        `<div class="table" tabindex="0" role="region" aria-label="Table"><table>` +
                        `<thead><tr>${head.join("")}</tr></thead>` +
                        `<tbody>${rows.join("\n")}</tbody></table></div>\n`
                    );
                },
            },
        });

        let current: Token | undefined;
        let html = "";
        for (const token of draft.tokens) {
            if (heading(token)) {
                if (space && token.depth === 2) continue;
                current = token;
                section = {
                    url: `${url(draft.path)}#${ids.get(token)}`,
                    title: words(token.tokens),
                    page: space ? `${guide.name}: ${space}` : guide.name,
                    text: "",
                };
                entries.push(section);
            } else {
                const calls =
                    space && token.type === "table" && words([token]).startsWith("Function Par");
                if (!calls) section.text += words([token]);
            }
            html += marked.parser([token]);
        }
        return {
            path: draft.path,
            title: draft.title,
            about: draft.about,
            description: draft.description,
            html,
            headings,
            entries: entries.map((entry) => ({
                ...entry,
                text: entry.text.replace(/\s+/g, " ").trim(),
            })),
            guide,
            source: onGitHub(file),
        };
    }

    return { pages: drafts.map(render), pictures };
}

/** dithr's guides as pages of this site, read once for a build */
export const docs = await load();
