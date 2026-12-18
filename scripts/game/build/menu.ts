import type { MenuPanel } from "../../shared/types";

/** The window that opens over the game; what goes inside is up to the panel. */
export class MenuView {
    private readonly host: HTMLElement;
    private overlay: HTMLElement | null = null;
    private panel: MenuPanel | null = null;

    constructor(host: HTMLElement) {
        this.host = host;
    }

    public get openPanel(): MenuPanel | null {
        return this.panel;
    }

    public open(panel: MenuPanel, title: string, content: HTMLElement): void {
        this.close();
        const overlay = document.createElement("div");
        overlay.className = "menu-overlay";

        const dialog = document.createElement("section");
        dialog.className = `menu-panel menu-panel--${panel}`;
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-label", title);

        const header = document.createElement("header");
        header.className = "menu-header";
        const heading = document.createElement("h2");
        heading.textContent = title;
        const closeButton = document.createElement("button");
        closeButton.type = "button";
        closeButton.className = "menu-close";
        closeButton.textContent = "×";
        closeButton.setAttribute("aria-label", "Close");
        closeButton.addEventListener("click", () => this.close());
        header.append(heading, closeButton);

        dialog.append(header, content);
        overlay.append(dialog);
        this.host.append(overlay);
        this.overlay = overlay;
        this.panel = panel;
    }

    public close(): void {
        this.overlay?.remove();
        this.overlay = null;
        this.panel = null;
    }
}
