import type { Settings } from "../types";

const SETTINGS_KEY = "gatch-tower.settings.v1";
const DEFAULT_SETTINGS: Settings = { slowTyping: true };

/** Player preferences, kept apart from the saves so they apply to all of them. */
export class SettingsStorage {
    private readonly storage: Storage;

    constructor(storage: Storage) {
        this.storage = storage;
    }

    public load(): Settings {
        try {
            const stored = JSON.parse(this.storage.getItem(SETTINGS_KEY) ?? "null") as Partial<Settings> | null;
            return {
                slowTyping: typeof stored?.slowTyping === "boolean" ? stored.slowTyping : DEFAULT_SETTINGS.slowTyping,
            };
        } catch {
            return { ...DEFAULT_SETTINGS };
        }
    }

    public save(settings: Settings): void {
        this.storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    }
}
