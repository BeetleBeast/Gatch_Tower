import { migrateGameState } from "../migration/Save";
import type { GameState, SaveSlot } from "../types";

const SAVE_KEY = "gatch-tower.game.v8";
const SAVED_AT_KEY = "gatch-tower.game.savedAt";
const SLOT_KEY_PREFIX = "gatch-tower.slot.";
const PREVIOUS_SAVE_KEYS = ["gatch-tower.game.v7", "gatch-tower.game.v6", "gatch-tower.game.v5", "gatch-tower.game.v4", "gatch-tower.game.v3", "gatch-tower.game.v2", "gatch-tower.game.v1"] as const;

export const SAVE_SLOT_COUNT = 5;

export class SaveStorage {
    private readonly storage: Storage;
    private readonly now: () => number;

    constructor(storage: Storage, now: () => number = Date.now) {
        this.storage = storage;
        this.now = now;
    }

    /** The autosave. */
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
        this.storage.setItem(SAVED_AT_KEY, String(this.now()));
    }

    public latestSlot(): SaveSlot | null {
        try {
            const state = this.load();
            return state ? { name: "Latest", savedAt: Number(this.storage.getItem(SAVED_AT_KEY) ?? 0), state } : null;
        } catch (error) {
            console.error("The latest save could not be read.", error);
            return null;
        }
    }

    /** The named slots; an empty or unreadable one is null. */
    public listSlots(): (SaveSlot | null)[] {
        return Array.from({ length: SAVE_SLOT_COUNT }, (_, index) => this.readSlot(index));
    }

    public saveSlot(index: number, name: string, state: GameState): void {
        const slot: SaveSlot = { name, savedAt: this.now(), state };
        this.storage.setItem(slotKey(index), JSON.stringify(slot));
    }

    public deleteSlot(index: number): void {
        this.storage.removeItem(slotKey(index));
    }

    private readSlot(index: number): SaveSlot | null {
        const serialized = this.storage.getItem(slotKey(index));
        if (serialized === null) return null;

        try {
            const slot = JSON.parse(serialized) as Partial<SaveSlot>;
            const state = migrateGameState(slot.state);
            if (!state || typeof slot.name !== "string" || typeof slot.savedAt !== "number") return null;
            return { name: slot.name, savedAt: slot.savedAt, state };
        } catch (error) {
            console.error(`Save slot ${index + 1} could not be read.`, error);
            return null;
        }
    }
}

function slotKey(index: number): string {
    if (!Number.isInteger(index) || index < 0 || index >= SAVE_SLOT_COUNT) {
        throw new RangeError(`There is no save slot ${index + 1}.`);
    }
    return `${SLOT_KEY_PREFIX}${index + 1}`;
}
