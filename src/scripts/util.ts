export const calm = matchMedia("(prefers-reduced-motion: reduce)");

export function wait(milliseconds: number): Promise<void> {
    return new Promise((done) => setTimeout(done, milliseconds));
}

export function find<T extends Element = HTMLElement>(
    selector: string,
    root: ParentNode = document,
): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Nothing on the page is ${selector}`);
    return found;
}

/** Puts a game's name on a cabinet's sign, in place of the logo. */
export function setSign(cabinet: HTMLElement, title: string): void {
    const sign = find(".sign", cabinet);
    sign.querySelector("b")?.remove();
    find("img", sign).hidden = true;
    const name = document.createElement("b");
    name.textContent = title;
    sign.append(name);
}
