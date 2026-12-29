import BOOT from "../data/boot.json";

// dithr's boot screen, as the web player draws it (packages/sdk/templates/dithr-web.js) and
// the engine (src/boot.c): a shooting star writes the logo to a chime. The arcade shows it once
// for all of its games, which then leave out theirs.

/** When the shooting star starts to write the logo, and when the picture gives way, in seconds */
const LOGO_AT = 0.998;
export const SHOWN = 3.2;
export const LEAVES = 0.8;
export const SKIPS = 0.32;
const GAIN = 0.7;
/** The latest the chime may join in, where a browser takes its time to let it */
const LATE = 0.6;

// As pixels in memory: alpha, blue, green, red
const BACK = 0xff1d1514;
const NIGHT = 0xff532b1d;
const FAINT = 0xff784a3a;
const STAR = 0xffe0b49f;
const CREAM = 0xffe3eff4;
const PEACH = 0xffa5d6ff;
const WHITE = 0xffffffff;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x: number, y: number): number => BAYER[(y & 3) * 4 + (x & 3)]! / 16;

export const LOGO = BOOT.logo;

/** A number from 0 to 1 that is always the same for the same two */
function scatter(one: number, two: number): number {
    let hash = (Math.imul(one, 374761393) + Math.imul(two, 668265263)) >>> 0;
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
    return ((hash ^ (hash >>> 16)) >>> 8) / 16777216;
}

/** Draws the picture at a time, with a share of its pixels that has given way. */
export function drawBoot(image: ImageData, time: number, gone: number): void {
    const { width, height } = image;
    const pixels = new Uint32Array(image.data.buffer);
    const wide = LOGO[0]!.length;
    const high = LOGO.length;
    const left = Math.trunc((width - wide) / 2);
    const top = Math.trunc((height - high) / 2);
    function plot(x: number, y: number, color: number): void {
        if (x >= 0 && y >= 0 && x < width && y < height) pixels[y * width + x] = color;
    }

    // The sky, which rises as the first stars come out, and the stars that are out
    const risen = Math.min(time / 0.6, 1);
    for (let y = 0; y < height; y++) {
        const blue = (y / height - 0.55) * 1.5 * risen;
        for (let x = 0; x < width; x++) {
            pixels[y * width + x] = blue > dither(x, y) ? NIGHT : BACK;
        }
    }
    const count = Math.floor((width * height) / 260);
    for (let i = 0; i < count; i++) {
        const age = time - (i / count) * LOGO_AT;
        const glow = Math.sin(time * 3 + i * 2.4);
        const x = Math.floor(scatter(i, 3) * width);
        const y = Math.floor(scatter(i, 11) * height);
        // The sky is clear where the logo goes
        const kept = x > left - 4 && x < left + wide + 4 && y > top - 4 && y < top + high + 14;
        if (age < 0 || kept) continue;
        let color = STAR;
        if (age < 0.12) color = WHITE;
        else if (glow > 0.3) color = CREAM;
        else if (glow <= -0.6) color = FAINT;
        plot(x, y, color);
        if (i % 6 === 0 && (age < 0.16 || glow > 0.75)) {
            plot(x - 1, y, STAR);
            plot(x + 1, y, STAR);
            plot(x, y - 1, STAR);
            plot(x, y + 1, STAR);
        }
    }

    // The shooting star, its dust, and as much of the logo as it has written
    const since = time - LOGO_AT;
    if (since >= 0) {
        const from = left - 14;
        const way = wide + 30;
        const front = from + (since / 0.42) * way;
        const flight = (at: number): number => {
            const along = at - left;
            return top + 12 - along * 0.18 - Math.sin((along / wide) * Math.PI) * 5;
        };
        for (let y = 0; y < high; y++) {
            for (let x = 0; x < wide; x++) {
                const behind = front - (left + x) - dither(x, y) * 5;
                if (LOGO[y]![x] !== "#" || behind <= 0) continue;
                const ink = behind < 24 + dither(x, y) * 9 ? PEACH : CREAM;
                plot(left + x, top + y, behind < 7 ? WHITE : ink);
            }
        }
        for (let i = 0; i < 26; i++) {
            const x = Math.round(front - i);
            const y = Math.round(flight(x));
            if (x < -1 || x > width || dither(x, y) <= i / 26 - 0.1) continue;
            plot(x, y, i < 5 ? WHITE : PEACH);
            if (i < 5) plot(x, y + 1, WHITE);
        }
        for (let i = 0; i < 34; i++) {
            const start = left - 6 + scatter(i, 5) * (wide + 14);
            const fallen = since - ((start - from) / way) * 0.42;
            if (fallen < 0 || fallen > 0.55 || (fallen >= 0.3 && dither(i, 3) <= 0.5)) continue;
            plot(
                Math.round(start - fallen * 6),
                Math.round(flight(start) + fallen * fallen * 50 + scatter(i, 9) * 3),
                i % 2 ? PEACH : STAR,
            );
        }
    }

    if (gone <= 0) return;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) if (dither(x, y) < gone) pixels[y * width + x] = 0;
    }
}

const RATE = 44100;

/** The chime as dithr's synth plays it. */
function chime(): Float32Array<ArrayBuffer> {
    const { voices, noteSamples, fadeIn, fadeOut } = BOOT;
    const scores = voices.map((voice) =>
        voice.split(",").map((note) => note.split(" ").map(Number)),
    );
    const mix = new Float32Array(noteSamples * scores[0]!.length);
    for (const notes of scores) {
        let volume = 0;
        let noise = 0x12345678;
        let phase = 0;
        notes.forEach(([pitch = 0, shape = 0, loud = 0], at) => {
            if (loud === 0) {
                phase = 0;
                return;
            }
            const step = (440 * 2 ** ((pitch - 58) / 12)) / RATE;
            for (let i = 0; i < noteSamples; i++) {
                volume += (loud / 7 - volume) * 0.005;
                phase = (phase + step) % 1;
                // The triangle; the phaser adds a second one at twice the pitch; or noise
                let wave = (1 - Math.abs(4 * phase - 2)) / 2;
                if (shape === 7) wave = (2 - Math.abs(8 * phase - 4) + 2 * wave) / 6;
                if (shape === 6) {
                    noise ^= noise << 13;
                    noise ^= noise >>> 17;
                    noise ^= noise << 5;
                    wave = noise / 4294967294;
                }
                mix[at * noteSamples + i]! += wave * volume;
            }
        });
    }
    return mix.map((sample, i) => {
        const level =
            Math.min(i / (fadeIn * noteSamples), 1) *
            Math.min((mix.length - 1 - i) / (fadeOut * noteSamples), 1);
        // Squared, a fade sounds even
        return Math.max(-1, Math.min(1, sample * level * level));
    });
}

/**
 * Plays the chime, where the browser lets a page play before it is touched. Returns what fades
 * it out.
 */
export function playChime(): () => void {
    let context: AudioContext;
    try {
        context = new AudioContext();
    } catch {
        return () => undefined; // a device with no sound
    }
    const began = performance.now();
    const gain = context.createGain();
    let started = false;
    let done = false;
    function close(): void {
        if (done) return;
        done = true;
        context.close().catch(() => undefined);
    }
    function start(): void {
        if (done || started || context.state !== "running") return;
        started = true;
        const samples = chime();
        const buffer = context.createBuffer(1, samples.length, RATE);
        buffer.copyToChannel(samples, 0);
        const source = context.createBufferSource();
        source.buffer = buffer;
        gain.gain.value = GAIN;
        source.connect(gain).connect(context.destination);
        source.onended = close;
        // In time with the picture, also when it joins in late
        source.start(0, (performance.now() - began) / 1000);
    }
    context.addEventListener("statechange", start);
    context.resume().catch(() => undefined);
    start();
    setTimeout(() => started || close(), LATE * 1000);
    return () => {
        if (!started) return close();
        if (done) return;
        gain.gain.setValueAtTime(GAIN, context.currentTime);
        gain.gain.linearRampToValueAtTime(0, context.currentTime + 0.3);
        setTimeout(close, 350);
    };
}
