import type { MenuController } from "./menuController";

/** 1-9 pick a choice, I opens the inventory, Escape closes a window. Returns a function that unbinds. */
export function bindKeyboard(
    target: Document,
    root: HTMLElement,
    menu: Pick<MenuController, "isOpen" | "close" | "toggle">,
): () => void {
    const onKeyDown = (event: KeyboardEvent): void => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
        if (event.target instanceof HTMLInputElement && event.target.type !== "checkbox") return;

        if (event.key === "Escape") {
            if (menu.isOpen()) menu.close();
        } else if (event.key.toLowerCase() === "i") {
            menu.toggle("inventory");
        } else if (!menu.isOpen()) {
            const digit = /^(?:Digit|Numpad)([1-9])$/u.exec(event.code)?.[1];
            if (digit) root.querySelector<HTMLButtonElement>(`button[data-key="${digit}"]`)?.click();
        }
    };

    target.addEventListener("keydown", onKeyDown);
    return () => target.removeEventListener("keydown", onKeyDown);
}
