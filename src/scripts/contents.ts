// Marks where the reader is in the list at the side of a docs page
const links = [...document.querySelectorAll<HTMLAnchorElement>(".contents a")];
const places = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))));

function mark(): void {
    let at = -1;
    places.forEach((place, i) => {
        if (place && place.getBoundingClientRect().top < 140) at = i;
    });
    links.forEach((link, i) => link.classList.toggle("at", i === at));
}

if (links.length) {
    let waiting = false;
    addEventListener(
        "scroll",
        () => {
            if (waiting) return;
            waiting = true;
            requestAnimationFrame(() => {
                waiting = false;
                mark();
            });
        },
        { passive: true },
    );
    mark();
}
for (const link of document.querySelectorAll(".fold.here a")) {
    link.addEventListener("click", () => link.closest("details")!.removeAttribute("open"));
}
