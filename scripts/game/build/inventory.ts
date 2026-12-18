import { ITEMS } from "../../chapters/items";

export function createInventoryPanel(
    inventory: Readonly<Record<string, number>>,
    onUse: (itemId: string) => void,
): HTMLElement {
    const grid = document.createElement("div");
    grid.className = "inventory-grid";

    for (const [id, quantity] of Object.entries(inventory)) {
        const item = ITEMS[id];
        const button = document.createElement("button");
        button.type = "button";
        button.className = "inventory-item";
        button.dataset.itemId = id;
        button.textContent = `${item?.name ?? id} x${quantity}`;
        if (item) {
            button.style.color = item.color;
            button.title = item.quality;
        }
        button.addEventListener("click", () => onUse(id));
        grid.append(button);
    }

    if (grid.childElementCount === 0) grid.textContent = "You carry nothing.";
    return grid;
}
