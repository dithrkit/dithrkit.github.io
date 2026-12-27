import { expect, test } from "@playwright/test";
import { readRelease } from "../src/lib/changelog";

const CHANGELOG = `# Changelog

## Unreleased

### Added

- **Not out yet.** It must not show.

## 1.2.0

### Added

- **Games can be installed.** A player can put a \`game\` on
  a phone: fullscreen on Android. More about it.
- **\`web.icon\` in \`cart.json\`** names a picture.
- **See [the guide](docs/guide.md).** It has [five steps](docs/five.md). And more.

### Fixed

- **A bug.** It is gone.

## 1.1.0

### Added

- **Old news.** It must not show.
`;

test("a release's news are the titles and first sentences of what it added", () => {
    expect(readRelease(CHANGELOG, "1.2.0")).toEqual({
        version: "1.2.0",
        news: [
            { title: "Games can be installed", text: "A player can put a game on a phone." },
            { title: "See the guide", text: "It has five steps." },
        ],
    });
});

test("a version that the changelog does not have has no news", () => {
    expect(readRelease(CHANGELOG, "1.2")).toEqual({ version: "1.2", news: [] });
});
