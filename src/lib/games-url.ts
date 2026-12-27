/**
 * Where the games' own pages are. The dithr repository deploys them, to /dithr/ of the
 * domain this site has, so a game's saves are shared by its page and the arcade. The dev
 * server has no /dithr/, and takes them from the live site.
 */
export const GAMES_URL = import.meta.env.DEV ? "https://dithrkit.github.io/dithr/" : "/dithr/";
