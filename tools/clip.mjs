// Records public/editor/clip.mp4 and its still picture: a scripted session in the real editor.
//
//     node tools/clip.mjs [../dithr] [work folder]
//
// Needs a Mac with Xcode's tools, and a dithr checkout at the release that the site shows, with
// its debug build made by Ninja (`cmake --preset debug -G Ninja`, then `ninja -C build/debug
// test_editor_ui_1`) and `npm ci --ignore-scripts` run in packages/editor and packages/sdk.
// tools/clip/script.txt is the session, tools/clip/make.mjs the game in it.
import { execFileSync, execSync } from "node:child_process";
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("clip/", import.meta.url));
const shown = fileURLToPath(new URL("../public/editor/", import.meta.url));
const dithr = resolve(process.argv[2] ?? join(here, "../../../dithr"));
const work = process.argv[3]
    ? resolve(process.argv[3])
    : mkdtempSync(join(tmpdir(), "dithr-clip-"));
const build = join(dithr, "build/debug");
const sdk = join(dithr, "packages/sdk");
const runtime = join(sdk, "node_modules/@dithrkit/darwin-arm64");
const cart = join(work, "good-dog");
const at = (name) => join(work, name);
const node = (args, options) =>
    execFileSync(process.execPath, args, { stdio: "inherit", ...options });

// session.c, with the compile and link lines of one of dithr's own tests
const lines = execSync(`ninja -C "${build}" -t commands test_editor_ui_1`, { maxBuffer: 1e8 })
    .toString()
    .trimEnd()
    .split("\n");
const object = "tests/CMakeFiles/test_editor_ui_1.dir/test_editor_ui.c.o";
const compile = lines
    .find((line) => line.includes(`-o ${object} -c `))
    .replace(/ -MD -MT \S+ -MF \S+/, "")
    .replace(/ -o \S+ -c \S+/, ` -o "${at("session.o")}" -c "${here}session.c"`);
const link = lines
    .find((line) => line.includes("-o tests/test_editor_ui_1 "))
    .replace(object, `"${at("session.o")}"`)
    .replace("-o tests/test_editor_ui_1", `-o "${at("session")}"`);
mkdirSync(work, { recursive: true });
execSync(compile, { cwd: build, stdio: "inherit" });
execSync(link, { cwd: build, stdio: "inherit" });
execFileSync("swiftc", ["-O", "-suppress-warnings", `${here}encode.swift`, "-o", at("encode")], {
    stdio: "inherit",
});

// The game, as a project of its own
for (const old of ["good-dog", "settings"]) rmSync(at(old), { recursive: true, force: true });
mkdirSync(at("settings"));
node([join(sdk, "bin/dithrkit.js"), "create", "good-dog"], { cwd: work, stdio: "ignore" });
node([`${here}make.mjs`, cart]);
mkdirSync(join(cart, "node_modules/@dithrkit"), { recursive: true });
symlinkSync(sdk, join(cart, "node_modules/@dithrkit/sdk"));
cpSync(join(sdk, "node_modules/typescript"), join(cart, "node_modules/typescript"), {
    recursive: true,
});

// `dithrkit dev` starts the session in place of dithr-dev
const stands = [join(runtime, "dev.js"), join(runtime, "bin/dithr-dev")];
copyFileSync(join(dithr, "packages/darwin-arm64/dev.js"), stands[0]);
writeFileSync(stands[1], `#!/bin/sh\nexec "${at("session")}" "$@"\n`);
chmodSync(stands[1], 0o755);
try {
    node([join(sdk, "bin/dithrkit.js"), "dev"], {
        cwd: cart,
        env: {
            ...process.env,
            CLIP_SCRIPT: `${here}script.txt`,
            CLIP_SETTINGS: at("settings"),
            CLIP_FRAMES: at("frames.raw"),
        },
    });
} finally {
    for (const stand of stands) rmSync(stand, { force: true });
}

execFileSync(at("encode"), [at("frames.raw"), "800", "500", at("clip.mp4")], { stdio: "inherit" });
copyFileSync(at("clip.mp4"), join(shown, "clip.mp4"));
copyFileSync(join(cart, "poster.png"), join(shown, "clip.png"));
rmSync(at("frames.raw"));
console.log(`${Math.round(statSync(join(shown, "clip.mp4")).size / 1024)} KB, made in ${work}`);
