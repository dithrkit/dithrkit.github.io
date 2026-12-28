import { calm, find } from "./util";

// The clip plays while it is on the screen, until it is paused. With reduced motion it waits
// for its button. Where it cannot play, its picture stays and there is no button.
const clip = find<HTMLVideoElement>("#clip");
const button = find<HTMLButtonElement>("#clip-pause");
let wanted = !calm.matches;
let seen = false;

function update(): void {
    button.textContent = wanted ? "Pause" : "Play";
    button.setAttribute("aria-label", wanted ? "Pause the clip" : "Play the clip");
    if (!wanted || !seen) clip.pause();
    else if (clip.paused) {
        clip.play().catch((error: Error) => {
            if (error.name === "NotAllowedError") {
                // The browser asks for a click first, as a phone that saves power does
                wanted = false;
                update();
            } else if (error.name === "NotSupportedError") button.hidden = true;
        });
    }
}

button.hidden = clip.canPlayType('video/mp4; codecs="avc1.64002a"') === "";
button.addEventListener("click", () => {
    wanted = !wanted;
    update();
});
calm.addEventListener("change", () => {
    wanted = !calm.matches;
    update();
});
new IntersectionObserver(
    ([entry]) => {
        seen = entry!.isIntersecting;
        update();
    },
    { threshold: 0.4 },
).observe(clip);
