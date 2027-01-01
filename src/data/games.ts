import { REPO } from "./features";

export interface Game {
    id: string;
    title: string;
    /** Its screen, as cart.json gives it: the arcade scales by whole pixels of it */
    width: number;
    height: number;
    text: string;
    keys: string;
    /** How it plays on a phone or tablet, or that it doesn't */
    touch: string;
    /** The picture for the home page, in public/screens */
    picture: string;
    /** A picture of it being played, in public/screens, for behind its cartridge in the arcade */
    still: string;
    /** Its cart.json says "expand": it draws more of its world instead of leaving bars */
    fills?: true;
    /** A demo of the engine comes after the games */
    demo?: true;
}

export const GAMES: Game[] = [
    {
        id: "gravebell",
        title: "Gravebell",
        width: 480,
        height: 270,
        text: "The night will not end. Bury what rose from three open graves, and the Gravebell will toll in the dawn.",
        keys: "Arrows or WASD walk, Z swings the spade, X rings the bell hammer.",
        touch: "Drag on the left to walk, and tap Z and X on the right.",
        picture: "gravebell-title",
        still: "gravebell-village",
        fills: true,
    },
    {
        id: "ritekeeper",
        title: "Ritekeeper",
        width: 480,
        height: 270,
        text: "Hold out for ten minutes while the seal closes, and banish what comes through it.",
        keys: "Arrows or WASD walk. The weapons fire by themselves.",
        touch: "Drag anywhere to walk. The weapons fire by themselves.",
        picture: "ritekeeper-hunt",
        still: "ritekeeper-hunt",
        fills: true,
    },
    {
        id: "cinderdeep",
        title: "Cinderdeep",
        width: 640,
        height: 360,
        text: "Go down eight floors for the Eternal Ember, then climb back out with it.",
        keys: "Arrows or WASD move, a click travels, X explores, I opens the pack.",
        touch: "Tap a place to travel there, or use the pad and buttons on the screen.",
        picture: "cinderdeep-cover",
        still: "cinderdeep-last-floor",
        fills: true,
    },
    {
        id: "keybreaker",
        title: "Keybreaker",
        width: 480,
        height: 270,
        text: "Learn to touch type by shooting ships apart, one letter at a time.",
        keys: "Type the words on the ships. It needs a keyboard.",
        touch: "It needs a keyboard.",
        picture: "keybreaker-flight",
        still: "keybreaker-flight",
        fills: true,
    },
    {
        id: "knavefall",
        title: "Knavefall",
        width: 480,
        height: 270,
        text: "A dungeon in a deck of cards. Take three from each room, leave one, and get out alive.",
        keys: "Click a card, or choose it with the arrows and Z. A avoids the room, U takes a card back.",
        touch: "Tap a card to see what it does, and again to take it.",
        picture: "knavefall-table",
        still: "knavefall-table",
        fills: true,
    },
    {
        id: "puppy-capers",
        title: "Puppy Capers",
        width: 480,
        height: 270,
        text: "A famous French museum, six gems and three minutes. Steal what you can, and be back at the car in time.",
        keys: "Arrows or WASD walk, Shift runs, E takes, Q throws a baguette, Tab shows the plan.",
        touch: "Drag on the left to walk, and tap the buttons on the right.",
        picture: "puppy-capers-title",
        still: "puppy-capers-rounds",
    },
    {
        id: "lamplighter",
        title: "Lamplighter",
        width: 480,
        height: 270,
        text: "Light every lamp before your oil runs out, through caverns that are new each time, down to the lair of the Moth Queen.",
        keys: "Arrows, WASD or a drag walk, P pauses.",
        touch: "Drag to walk.",
        picture: "lamplighter-cover",
        still: "lamplighter-cavern",
        fills: true,
    },
    {
        id: "spritemark",
        title: "Spritemark",
        width: 320,
        height: 180,
        text: "A benchmark: how many sprites can your browser move at once?",
        keys: "Click or press Space for more sprites.",
        touch: "Tap for more sprites.",
        picture: "spritemark-cover",
        still: "spritemark-cover",
        demo: true,
    },
    {
        id: "synth-demo",
        title: "Synth Demo",
        width: 320,
        height: 180,
        text: "Sounds made in code with the synth API.",
        keys: "Up and down choose a sound, Z plays it.",
        touch: "It needs a keyboard.",
        picture: "synth-demo-cover",
        still: "synth-demo-cover",
        demo: true,
    },
    {
        id: "touch-demo",
        title: "Touch Demo",
        width: 320,
        height: 180,
        text: "Every finger on the screen draws a trail of its own.",
        keys: "Touch the screen with several fingers.",
        touch: "Touch the screen with several fingers.",
        picture: "touch-demo-cover",
        still: "touch-demo-cover",
        demo: true,
    },
    {
        id: "hello-world",
        title: "Hello World",
        width: 320,
        height: 180,
        text: "The smallest cart there is, to start from.",
        keys: "Nothing to press.",
        touch: "Nothing to press.",
        picture: "hello-world-cover",
        still: "hello-world-cover",
        demo: true,
    },
];

/** Where a game's code is, in dithr's repository */
export const sourceOf = (game: Game): string =>
    `${REPO}/tree/main/examples/${game.id.replaceAll("-", "_")}`;
