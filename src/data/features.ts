import type { Field } from "../lib/fade";

export const REPO = "https://github.com/dithrkit/dithr";
export const DOCS = `${REPO}/blob/main/docs`;

export interface Card {
    id: string;
    title: string;
    text: string;
    image: string;
    /** Where the frame crops the picture; without it the picture fills the frame */
    at?: string;
}

/** The home page's overview: each card goes to its group on the Features page */
export const CARDS: Card[] = [
    {
        id: "code",
        title: "Code",
        text: "Write TypeScript with completion, type checks and the API reference beside it.",
        image: "/editor/complete.png",
        at: "-20px 0",
    },
    {
        id: "sprites",
        title: "Sprites and fonts",
        text: "Draw sprites, tiles, animations and your own letters, pixel by pixel.",
        image: "/editor/sprites-onion.png",
        at: "-205px -46px",
    },
    {
        id: "maps",
        title: "Maps",
        text: "Paint worlds in layers, and place objects your code can find by name.",
        image: "/editor/map.png",
        at: "-330px -80px",
    },
    {
        id: "sound",
        title: "Sound and music",
        text: "Draw notes, waves and envelopes, then put them together as songs.",
        image: "/editor/sfx.png",
        at: "-232px -262px",
    },
    {
        id: "testing",
        title: "Testing",
        text: "Press F5 to play. Change the game while it runs, or step through it frame by frame.",
        image: "/editor/game-paused.png",
        at: "-20px -170px",
    },
    {
        id: "export",
        title: "Exporting",
        text: "Share one cart file, a web page, or a program for Windows, Linux and macOS.",
        image: "/carts/cinderdeep.png",
    },
];

export const TABS = [
    { id: "code", name: "Code", text: "TypeScript, with completion and type checks" },
    { id: "font", name: "Fonts", text: "Letters of your own, tried on a line of text" },
    { id: "sprites", name: "Sprites", text: "Pixels, palettes and animation" },
    { id: "map", name: "Maps", text: "Tiles in layers, and objects" },
    { id: "sfx", name: "Sounds", text: "Notes, waves and envelopes" },
    { id: "music", name: "Music", text: "Sounds in patterns on four channels" },
    { id: "game", name: "Game", text: "Press F5 and play" },
];
/** The tab that is shown first */
export const FIRST_TAB = 3;

export interface Group {
    id: string;
    field: Field;
    title: string;
    lead: string;
    image: string;
    alt: string;
    at?: string;
    /** The frame's height in pixels, for a picture that needs more than the others */
    height?: number;
    /** Each a name and one sentence, which may hold <code> */
    items: [string, string][];
}

export const GROUPS: Group[] = [
    {
        id: "code",
        field: "teal",
        title: "Code",
        lead: "TypeScript, in an editor that knows the console.",
        image: "/editor/code-errors.png",
        alt: "A line of code with an error underlined and its message shown",
        at: "-150px -120px",
        items: [
            [
                "Completion",
                "Type <code>gfx.</code> and every drawing function is listed with its arguments.",
            ],
            ["API help", "What a function does, beside the line that calls it."],
            ["Errors in place", "Build and type errors are underlined, and F8 goes to the next."],
            ["Go to anything", "Find a function, a sound or an object on a map by its name."],
        ],
    },
    {
        id: "sprites",
        field: "ink",
        title: "Sprites and fonts",
        lead: "Tiles, characters and animations share one sheet of up to 1024×1024 pixels.",
        image: "/editor/sprites-onion.png",
        alt: "The Sprites tab with a character on the canvas",
        at: "-190px -40px",
        items: [
            ["Onion skin", "The frame before shows through while you draw the next."],
            ["Tiled view", "A tile among copies of itself, to check its seams."],
            ["Your palette", "Up to 256 colors, each one yours to choose."],
            ["Fonts", "Five sizes come with dithr, and you can draw up to 16 fonts."],
        ],
    },
    {
        id: "maps",
        field: "teal",
        title: "Maps",
        lead: "Paint with one tile, or with a stamp of several.",
        image: "/editor/map-flags.png",
        alt: "A map with its solid tiles outlined, and the list of flags open",
        at: "-170px -190px",
        items: [
            ["Layers", "Drawn from the bottom up. Hide one to work on another."],
            ["Objects", "Named places with properties, for doors, enemies and starts."],
            ["Rooms", "Guides for a game that shows one screen at a time."],
            ["Flags", "See at a glance which tiles are walls."],
        ],
    },
    {
        id: "sound",
        field: "ink",
        title: "Sound and music",
        lead: "Made in the editor and played by the synth, so there are no audio files to find.",
        image: "/editor/wave.png",
        alt: "Drawing a wave called bell in 64 steps",
        at: "-238px -166px",
        items: [
            ["Notes", "Draw them as bars, or play them on the keyboard."],
            ["Waves", "Eight to start with, and eight you draw yourself."],
            ["Envelopes", "How each note swells, holds and dies out."],
            ["Songs", "Patterns on four channels, with an intro and a loop."],
        ],
    },
    {
        id: "testing",
        field: "teal",
        title: "Testing",
        lead: "The game plays in the editor, and takes your changes as it runs.",
        image: "/editor/game-paused.png",
        alt: "The game paused on the Game tab",
        at: "0 0",
        height: 380,
        items: [
            [
                "Live changes",
                "Art, maps and sounds change at once. Saved code reloads, and can keep the state.",
            ],
            ["Pause and step", "Freeze the game and go on one frame at a time."],
            ["Performance", "How long each frame took, and what took it."],
            ["Problems", "Finds a sound that is not there, or a tile past the sheet."],
        ],
    },
    {
        id: "engine",
        field: "ink",
        title: "The engine",
        lead: "Pixel graphics drawn in software, so a game looks the same everywhere.",
        image: "/screens/keybreaker-flight.png",
        alt: "Keybreaker: a ship shooting letters off the enemies",
        items: [
            ["Input", "Keyboard, mouse, gamepads and ten fingers, with named actions."],
            ["Motion", "A camera that follows, tweens with easing, and particles."],
            ["Collisions", "Tests for points, rectangles and circles."],
            ["Menus", "Ready-made buttons, sliders and lists that work with a gamepad."],
        ],
    },
    {
        id: "export",
        field: "peach",
        title: "Exporting",
        lead: "One project makes all of these.",
        image: "/carts/gravebell.png",
        alt: "Gravebell's cartridge",
        items: [
            ["Cart file", "One <code>.dithr</code> file, up to 4 MiB."],
            ["Cartridge", "A picture with the whole game inside."],
            ["Web page", "Plays on desktops and phones, and can be installed."],
            ["Desktop", "Programs for Windows, Linux and macOS."],
        ],
    },
];
