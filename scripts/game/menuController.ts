import type { GameController } from "./controller";
import type { MenuView } from "./build/menu";
import type { SaveStorage } from "../shared/db/Storage";
import type { SettingsStorage } from "../shared/db/SettingsStorage";
import type { GameState, MenuPanel } from "../shared/types";
import { createSavesPanel } from "./build/saves";
import { createInventoryPanel } from "./build/inventory";
import { createInfoPanel, createSettingsPanel } from "./build/settings";
import { createMapPanel } from "./build/map";

const RESTART_QUESTION = "Do you want to reset the game( all unsaved actions will be lost! ).";

type GameSession = Pick<GameController, "getState" | "loadState" | "useItem" | "restart">;

/** Opens the inventory, saves, settings, map and info windows and acts on what is clicked in them. */
export class MenuController {
    private readonly view: MenuView;
    private readonly session: GameSession;
    private readonly saves: SaveStorage;
    private readonly settings: SettingsStorage;
    private readonly confirm: (message: string) => boolean;

    constructor(
        view: MenuView,
        session: GameSession,
        saves: SaveStorage,
        settings: SettingsStorage,
        confirm: (message: string) => boolean,
    ) {
        this.view = view;
        this.session = session;
        this.saves = saves;
        this.settings = settings;
        this.confirm = confirm;
    }

    public isOpen(): boolean {
        return this.view.openPanel !== null;
    }

    public close(): void {
        this.view.close();
    }

    public toggle(panel: MenuPanel): void {
        if (this.view.openPanel === panel) this.close();
        else this.open(panel);
    }

    /** Does nothing for a panel that is not available right now. */
    public open(panel: MenuPanel): void {
        const state = this.session.getState();
        switch (panel) {
            case "inventory":
                if (state && !state.isDead) this.openInventory(state);
                break;
            case "map":
                if (state?.mapUnlocked) this.view.open(panel, "Tower", createMapPanel(chapterOf(state)));
                break;
            case "saves":
                this.openSaves(state);
                break;
            case "settings":
                this.openSettings(state);
                break;
            case "info":
                this.view.open(panel, "Info", createInfoPanel());
                break;
        }
    }

    private openInventory(state: GameState): void {
        this.view.open("inventory", "Inventory", createInventoryPanel(state.inventory, (itemId) => {
            this.close();
            this.session.useItem(itemId);
        }));
    }

    private openSaves(state: GameState | null): void {
        const panel = createSavesPanel(this.saves.latestSlot(), this.saves.listSlots(), state !== null, {
            onSave: (index, name) => {
                const current = this.session.getState();
                if (!current) return;
                this.saves.saveSlot(index, name, current);
                this.open("saves");
            },
            onLoad: (slot) => {
                this.close();
                this.session.loadState(slot.state);
            },
            onDelete: (index) => {
                this.saves.deleteSlot(index);
                this.open("saves");
            },
        });
        this.view.open("saves", "Saves", panel);
    }

    private openSettings(state: GameState | null): void {
        const restart = (): void => {
            if (!this.confirm(RESTART_QUESTION)) return;
            this.close();
            this.session.restart();
        };
        this.view.open("settings", "Settings", createSettingsPanel(this.settings.load(), {
            onSlowTyping: (slowTyping) => this.settings.save({ slowTyping }),
            ...(state ? { onRestart: restart } : {}),
        }));
    }
}

/** A dead player is on the floor they will respawn on. */
function chapterOf(state: GameState): number {
    const sceneId = state.isDead ? state.checkpoint : state.currentSceneId;
    return Number(sceneId.split("_")[0]);
}
