import { TOWER_FLOORS } from "../../chapters/map";

/** The tower from top to bottom. Floors beyond the next one stay unnamed. */
export function createMapPanel(chapter: number): HTMLElement {
    const list = document.createElement("ol");
    list.className = "map-floors";

    for (let floor = TOWER_FLOORS.length - 1; floor >= 0; floor -= 1) {
        const status = chapter >= floor ? "completed" : chapter === floor - 1 ? "available" : "locked";
        const item = document.createElement("li");
        item.className = "map-floor";
        item.dataset.status = status;
        item.textContent = status === "locked" ? "???" : TOWER_FLOORS[floor]!;
        list.append(item);
    }

    return list;
}
