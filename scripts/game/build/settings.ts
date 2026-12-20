import type { Settings } from "../../shared/types";

export interface SettingsPanelActions {
    onSlowTyping: (slowTyping: boolean) => void;
    /** Left out before a game is running. */
    onRestart?: () => void;
}

export function createSettingsPanel(settings: Settings, actions: SettingsPanelActions): HTMLElement {
    const panel = document.createElement("div");
    panel.className = "settings-list";

    const label = document.createElement("label");
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.dataset.setting = "slowTyping";
    toggle.checked = settings.slowTyping;
    toggle.addEventListener("change", () => actions.onSlowTyping(toggle.checked));
    label.append(toggle, " Type the story out slowly");
    panel.append(label);

    if (actions.onRestart) {
        const restart = document.createElement("button");
        restart.type = "button";
        restart.className = "menu-button";
        restart.dataset.setting = "restart";
        restart.textContent = "Restart game";
        restart.addEventListener("click", actions.onRestart);
        panel.append(restart);
    }

    return panel;
}

export function createInfoPanel(): HTMLElement {
    const list = document.createElement("dl");
    list.className = "info-list";
    const controls: readonly (readonly [string, string])[] = [
        ["1 - 9", "Pick a choice"],
        ["Click the text", "Finish typing it"],
        ["I", "Open the inventory"],
        ["Escape", "Close this window"],
        ["Space", "Quick-time events"],
    ];
    for (const [key, action] of controls) {
        const term = document.createElement("dt");
        term.textContent = key;
        const description = document.createElement("dd");
        description.textContent = action;
        list.append(term, description);
    }
    return list;
}
