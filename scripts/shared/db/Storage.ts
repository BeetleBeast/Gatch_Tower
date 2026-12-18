import { migrateGameState } from "../migration/Save";
import type { GameState } from "../types";

const SAVE_KEY = "gatch-tower.game.v7";
const PREVIOUS_SAVE_KEYS = ["gatch-tower.game.v6", "gatch-tower.game.v5", "gatch-tower.game.v4", "gatch-tower.game.v3", "gatch-tower.game.v2", "gatch-tower.game.v1"] as const;

export class SaveStorage {
    private readonly storage: Storage;

    constructor(storage: Storage) {
        this.storage = storage;
    }

    public load(): GameState | null {
        const serializedState = this.storage.getItem(SAVE_KEY)
            ?? PREVIOUS_SAVE_KEYS.map((key) => this.storage.getItem(key)).find((value) => value !== null)
            ?? null;
        if (serializedState === null) {
            return null;
        }

        const parsedState: unknown = JSON.parse(serializedState);
        const state = migrateGameState(parsedState);
        if (!state) {
            throw new Error(`The save under "${SAVE_KEY}" does not match the current save format.`);
        }

        if (this.storage.getItem(SAVE_KEY) === null) {
            this.save(state);
        }

        return state;
    }

    public save(state: GameState): void {
        this.storage.setItem(SAVE_KEY, JSON.stringify(state));
    }
}
