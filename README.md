# dithrkit.com

The website of [dithr](https://github.com/dithrkit/dithr), a pixel-art game engine for
TypeScript: an overview, the editor's features, and an arcade where the example games
play in the browser.

It is a static site, built with [Astro](https://astro.build/).

```bash
npm ci
npm run dev      # http://localhost:4321, with the games from the live site
npm run build    # to dist/
npm test         # tests the built site; needs `npx playwright install chromium` once
npm run format   # before a commit
```

## Where things are

- `src/data/`: the games on the shelf, and the texts of the features
- `src/lib/docs.ts`: makes the pages under `/docs/` from the guides of dithr's newest release, and
  `src/data/docs.ts` lists them. The guides themselves are in the dithr repository
- `src/pages/`: the pages. `src/scripts/` has what moves on them
- `src/scripts/arcade.ts`: the arcade, which is a monitor on all of its page. It lays the page's real
  links and buttons, unseen, over what `screen.ts` draws. `glass.ts` and `crt.ts` bend that and the
  games' pictures, `monitor.ts` draws the case, and `boot.ts` is dithr's boot screen, which the games
  in it leave out
- `src/data/pixel-fonts.json` and `boot.json`: dithr's font, logo and chime for the arcade. They come
  from the dithr repository as well, by `npm run sync`
- `src/lib/release.ts`: looks up dithr's newest release when the site is built, for "What's new".
  Without a connection it shows the one in `src/data/release.json`
- `public/art`, `carts`, `editor` and `screens`: pictures taken from the dithr repository, by
  `npm run sync -- ../path/to/dithr`. Don't edit them here
- `tools/clip.mjs`: records the home page's clip, a scripted session in the real editor. Run it again
  when the editor's look changes; it says at its top what it needs
- `tools/cabinet.mjs`: draws the home page's arcade cabinet
- `tools/fonts.py`: turns dithr's Mavee font into the web fonts in `public/fonts`

## The docs

A build takes the guides from the tag of dithr's newest release, so they say what `npm create` gives,
and keeps them in `node_modules/.cache/dithr-docs`. To see the ones of a checkout, unreleased changes
included:

```bash
DITHR_DOCS=../path/to/dithr npm run dev
```

To add a guide, list it in `src/data/docs.ts`. It can be listed before the release that has it: until
then it is left out.

## The games

The games are not in this repository. dithr's own Pages workflow deploys them to
`/dithr/<game>/`, which is on the same domain as this site, and the arcade shows those pages on
its screen. Both need to stay on one domain: a player's saves belong to it, and the arcade
(`src/scripts/crt.ts`) reads the game's picture and presses its boot screen away. `npm run dev` passes `/dithr/` on to the
live site.

To add a game, deploy it from the dithr repository, add it to `src/data/games.ts` and to
`tools/sync.mjs`, and run `npm run sync`.

## Going live

A push to `main` builds and tests the site. It is deployed too once GitHub Pages is on, with
GitHub Actions as its source, and the repository has an Actions variable `DEPLOY` that is `true`.

Each day at 9:17 UTC it is also built and deployed once more, so that "What's new" follows a release of
dithr within a day. To have it at once, run the Site workflow by hand. GitHub turns the daily
run off after 60 days without a commit here.

Set the custom domain only after its DNS points to GitHub. From that moment
`dithrkit.github.io` sends every visitor to the domain, those of the games included.

## License

The code is under the [MIT License](LICENSE). Pictures of Gravebell, Ritekeeper, Cinderdeep,
Keybreaker, Knavefall, Puppy Capers and Lamplighter are under CC BY-NC 4.0, as
[dithr's license of the examples](https://github.com/dithrkit/dithr/blob/main/examples/LICENSE.md)
says.
