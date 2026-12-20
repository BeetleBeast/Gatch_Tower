import type { GameState } from "./game";

export type MenuPanel = "saves" | "settings" | "inventory" | "map" | "info";

export type SidebarAction = MenuPanel;

export interface SaveSlot {
    name: string;
    savedAt: number;
    state: GameState;
}

export interface Settings {
    slowTyping: boolean;
}
