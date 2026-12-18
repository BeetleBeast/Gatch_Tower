import type { SaveSlot } from "../../shared/types";

export interface SavesPanelActions {
    onSave: (index: number, name: string) => void;
    onLoad: (slot: SaveSlot) => void;
    onDelete: (index: number) => void;
}

/** The autosave on top, then the named slots. `canSave` is false before a game is running. */
export function createSavesPanel(
    latest: SaveSlot | null,
    slots: readonly (SaveSlot | null)[],
    canSave: boolean,
    actions: SavesPanelActions,
): HTMLElement {
    const list = document.createElement("ul");
    list.className = "save-list";

    const latestRow = createRow("latest", latest);
    if (latest) latestRow.append(createButton("load", "Load", () => actions.onLoad(latest)));
    list.append(latestRow);

    slots.forEach((slot, index) => {
        const row = createRow(String(index + 1), slot);
        if (canSave) {
            const name = document.createElement("input");
            name.className = "save-name";
            name.value = slot?.name ?? "Main";
            name.maxLength = 40;
            name.setAttribute("aria-label", `Name for slot ${index + 1}`);
            row.append(name, createButton("save", "Save", () => actions.onSave(index, name.value.trim() || "Main")));
        }
        if (slot) {
            row.append(
                createButton("load", "Load", () => actions.onLoad(slot)),
                createButton("delete", "Delete", () => actions.onDelete(index)),
            );
        }
        list.append(row);
    });

    return list;
}

function createRow(id: string, slot: SaveSlot | null): HTMLLIElement {
    const row = document.createElement("li");
    row.className = "save-row";
    row.dataset.slot = id;
    const label = document.createElement("span");
    label.className = "save-label";
    label.textContent = slot ? `${slot.name} | ${formatDate(slot.savedAt)}` : "Empty slot";
    if (slot) label.classList.add(id === "latest" ? "save-label--latest" : slot.name === "Main" ? "save-label--main" : "save-label--named");
    row.append(label);
    return row;
}

function createButton(action: string, text: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "menu-button";
    button.dataset.saveAction = action;
    button.textContent = text;
    button.addEventListener("click", onClick);
    return button;
}

/** "d/m/yyyy | h:m:s", as the saves always showed it. */
function formatDate(savedAt: number): string {
    const date = new Date(savedAt);
    return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()} | ${date.getHours()}:${date.getMinutes()}:${date.getSeconds()}`;
}
