/** A guide of dithr's docs folder, and where the site has it */
export interface Guide {
    /** Its file there, without .md */
    file: string;
    /** Its address here, under /docs/ */
    path: string;
    name: string;
    /** What it is good for: its description in a search engine too */
    text: string;
}

export const API = "api";

/** The guides in the order they are read. One that the newest release has not is left out. */
export const SHELVES: { name: string; guides: Guide[] }[] = [
    {
        name: "Start here",
        guides: [
            {
                file: "getting-started",
                path: "getting-started",
                name: "Getting started",
                text: "Set up a project, run it and export it.",
            },
            {
                file: "first-game",
                path: "first-game",
                name: "Your first game",
                text: "Make a small game from nothing, all of it in the editor, in about half an hour.",
            },
        ],
    },
    {
        name: "Guides",
        guides: [
            {
                file: "editor",
                path: "editor",
                name: "The editor",
                text: "What each tab does: code, fonts, sprites, maps, sounds, music and the game.",
            },
            {
                file: "uikit",
                path: "uikit",
                name: "Menus and controls",
                text: "Buttons, sliders, lists and pop-ups that work with keys, a gamepad, a mouse and touch.",
            },
            {
                file: "localization",
                path: "languages",
                name: "Several languages",
                text: "Texts, letters and room for a game in more than one language.",
            },
            {
                file: "performance-guide",
                path: "performance",
                name: "Performance",
                text: "What a frame has time for, what drawing costs, and how to measure it.",
            },
        ],
    },
    {
        name: "Reference",
        guides: [
            {
                file: "api-reference",
                path: API,
                name: "API reference",
                text: "Every function a game can call, by namespace.",
            },
            {
                file: "cart-format",
                path: "cart-format",
                name: "Cart format",
                text: "Everything cart.json can say, and the files of a cart.",
            },
            {
                file: "cli",
                path: "cli",
                name: "Command line",
                text: "The dithrkit commands and their options.",
            },
        ],
    },
];
