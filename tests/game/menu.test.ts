import { beforeEach, describe, expect, it, vi } from "vitest";
import { MenuController } from "../../scripts/game/menuController";
import { MenuView } from "../../scripts/game/build/menu";
import { bindKeyboard } from "../../scripts/game/keyboard";
import { NewGameFactory } from "../../scripts/game/newGame";
import { SaveStorage } from "../../scripts/shared/db/Storage";
import { SettingsStorage } from "../../scripts/shared/db/SettingsStorage";
import type { GameState } from "../../scripts/shared/types";

const storage = window.localStorage;

beforeEach(() => {
    storage.clear();
    document.body.replaceChildren();
});

function setup(state: GameState | null, confirmAnswer = true) {
    const host = document.createElement("div");
    document.body.append(host);
    const session = { getState: () => state, loadState: vi.fn(), useItem: vi.fn(), restart: vi.fn() };
    const savedAt = new Date(2026, 0, 2, 3, 4, 5).getTime();
    const saves = new SaveStorage(storage, () => savedAt);
    const confirm = vi.fn(() => confirmAnswer);
    const menu = new MenuController(new MenuView(host), session, saves, new SettingsStorage(storage), confirm);
    const find = <Found extends Element = HTMLElement>(selector: string) => host.querySelector<Found & HTMLElement>(selector);
    return { host, session, saves, confirm, menu, find };
}

describe("saves panel", () => {
    it("saves the current game under the typed name and loads it back", () => {
        const state = new NewGameFactory("0_3").create();
        const { menu, saves, session, find } = setup(state);
        menu.open("saves");

        const row = '[data-slot="1"]';
        expect(find<HTMLInputElement>(`${row} .save-name`)?.value).toBe("Main");
        find<HTMLInputElement>(`${row} .save-name`)!.value = "Cave run";
        find(`${row} [data-save-action="save"]`)!.click();

        expect(saves.listSlots()[0]?.name).toBe("Cave run");
        expect(find(`${row} .save-label`)?.textContent).toBe("Cave run | 2/1/2026 | 3:4:5");

        find(`${row} [data-save-action="load"]`)!.click();

        expect(session.loadState).toHaveBeenCalledWith(state);
        expect(menu.isOpen()).toBe(false);
    });

    it("deletes a slot", () => {
        const { menu, saves, find } = setup(new NewGameFactory("0_3").create());
        saves.saveSlot(2, "Main", new NewGameFactory("0_3").create());
        menu.open("saves");

        find('[data-slot="3"] [data-save-action="delete"]')!.click();

        expect(saves.listSlots()[2]).toBeNull();
        expect(find('[data-slot="3"] .save-label')?.textContent).toBe("Empty slot");
    });

    it("can load but not save before a game is started", () => {
        const { menu, saves, find } = setup(null);
        saves.save(new NewGameFactory("0_5").create());
        menu.open("saves");

        expect(find('[data-slot="1"] [data-save-action="save"]')).toBeNull();
        expect(find('[data-slot="latest"] .save-label')?.textContent).toContain("Latest");
        expect(find('[data-slot="latest"] [data-save-action="load"]')).not.toBeNull();
        expect(find('[data-slot="latest"] [data-save-action="delete"]')).toBeNull();
    });
});

describe("inventory panel", () => {
    it("lists what the player carries and uses the clicked item", () => {
        const state = { ...new NewGameFactory("0_3").create(), inventory: { "soul-redeemer": 1, "goblin-blood": 2 } };
        const { menu, session, find } = setup(state);
        menu.open("inventory");

        expect(find('[data-item-id="goblin-blood"]')?.textContent).toBe("goblin blood x2");
        find('[data-item-id="soul-redeemer"]')!.click();

        expect(session.useItem).toHaveBeenCalledWith("soul-redeemer");
        expect(menu.isOpen()).toBe(false);
    });

    it("stays shut for a dead player", () => {
        const { menu } = setup({ ...new NewGameFactory("death_0").create(), isDead: true });

        menu.open("inventory");

        expect(menu.isOpen()).toBe(false);
    });
});

describe("settings panel", () => {
    it("remembers whether text is typed slowly", () => {
        const { menu, find } = setup(null);
        menu.open("settings");
        const toggle = find<HTMLInputElement>('[data-setting="slowTyping"]')!;
        expect(toggle.checked).toBe(true);

        toggle.click();

        expect(new SettingsStorage(storage).load().slowTyping).toBe(false);
        expect(find('[data-setting="restart"]')).toBeNull();
    });

    it("restarts only after the player confirms", () => {
        const refused = setup(new NewGameFactory("0_3").create(), false);
        refused.menu.open("settings");
        refused.find('[data-setting="restart"]')!.click();

        expect(refused.confirm).toHaveBeenCalledWith("Do you want to reset the game( all unsaved actions will be lost! ).");
        expect(refused.session.restart).not.toHaveBeenCalled();

        const accepted = setup(new NewGameFactory("0_3").create(), true);
        accepted.menu.open("settings");
        accepted.find('[data-setting="restart"]')!.click();

        expect(accepted.session.restart).toHaveBeenCalledOnce();
        expect(accepted.menu.isOpen()).toBe(false);
    });
});

describe("tower map panel", () => {
    it("shows reached floors and hides the names of the locked ones", () => {
        const { menu, host } = setup({ ...new NewGameFactory("2_5").create(), mapUnlocked: true });
        menu.open("map");

        const floors = Array.from(host.querySelectorAll<HTMLLIElement>(".map-floor"), (floor) => [floor.textContent, floor.dataset.status]);

        expect(floors).toEqual([
            ...Array.from({ length: 6 }, () => ["???", "locked"]),
            ["Broken World", "available"],
            ["Base", "completed"],
            ["Cavern", "completed"],
            ["Bottomless-lake", "completed"],
        ]);
    });

    it("cannot be opened before it is unlocked", () => {
        const { menu } = setup(new NewGameFactory("2_0").create());

        menu.open("map");

        expect(menu.isOpen()).toBe(false);
    });
});

describe("keyboard", () => {
    const press = (key: string, code: string, target: EventTarget = document) =>
        target.dispatchEvent(new KeyboardEvent("keydown", { key, code, bubbles: true }));

    it("picks a choice by number, toggles the inventory with I and closes with Escape", () => {
        const root = document.createElement("main");
        const choice = document.createElement("button");
        choice.dataset.key = "2";
        const picked = vi.fn();
        choice.addEventListener("click", picked);
        root.append(choice);
        document.body.append(root);
        let open = false;
        const menu = {
            isOpen: () => open,
            close: vi.fn(() => { open = false; }),
            toggle: vi.fn(() => { open = !open; }),
        };
        const unbind = bindKeyboard(document, root, menu);

        press("2", "Digit2");
        press("2", "Numpad2");
        expect(picked).toHaveBeenCalledTimes(2);

        press("i", "KeyI");
        expect(menu.toggle).toHaveBeenCalledWith("inventory");
        press("2", "Digit2");
        expect(picked).toHaveBeenCalledTimes(2);

        press("Escape", "Escape");
        expect(menu.close).toHaveBeenCalledOnce();

        const nameField = document.createElement("input");
        document.body.append(nameField);
        press("2", "Digit2", nameField);
        expect(picked).toHaveBeenCalledTimes(2);
        unbind();
    });
});
