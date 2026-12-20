import { beforeEach, describe, expect, it } from "vitest";
import { NewGameFactory } from "../../scripts/game/newGame";
import { SaveStorage } from "../../scripts/shared/db/Storage";
import { SettingsStorage } from "../../scripts/shared/db/SettingsStorage";
import { migrateGameState } from "../../scripts/shared/migration/Save";
import type { GameState } from "../../scripts/shared/types";
import { CombatEngine } from "../../scripts/combat/engine";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";

const storage = window.localStorage;
const state = (sceneId: "0_3" | "2_4" = "0_3") => new NewGameFactory(sceneId).create();

beforeEach(() => storage.clear());

describe("upgrading a version 7 save", () => {
    const versionSeven = {
        schemaVersion: 7,
        currentSceneId: "1_12",
        sceneHistory: ["1_6"],
        choicesMade: {},
        characterChoices: {},
        statuses: { health: 90 },
        manaUnlocked: false,
        discoveries: ["green-gemstone"],
        isDead: false,
        effects: {},
        events: {},
        qteResults: {},
        activeCombat: null,
        combatMessage: "You fall back.",
    };

    it("gives the items already found and a starting checkpoint", () => {
        storage.setItem("gatch-tower.game.v7", JSON.stringify(versionSeven));

        expect(new SaveStorage(storage).load()).toMatchObject({
            schemaVersion: 9,
            inventory: { "soul-redeemer": 1, "green-gemstone": 1 },
            checkpoint: "0_0",
            deathReason: null,
            enemyGroup: null,
            mapUnlocked: false,
            notice: "You fall back.",
        });
        expect(storage.getItem("gatch-tower.game.v8")).not.toBeNull();
    });

    it("keeps everything a version 8 save holds", () => {
        const repository = new SaveStorage(storage);
        const saved = {
            ...state("2_4"),
            inventory: { "goblin-blood": 3 },
            checkpoint: "2_0" as const,
            mapUnlocked: true,
            enemyGroup: { name: "Goblin", count: 2, speedMs: 2500, dropRate: 0.3, dropItemId: "goblin-blood", looted: true },
        };

        repository.save(saved);

        expect(repository.load()).toEqual(saved);
    });

    it("rejects a version 8 save with a broken inventory", () => {
        storage.setItem("gatch-tower.game.v8", JSON.stringify({ ...state(), inventory: { rock: "two" } }));

        expect(() => new SaveStorage(storage).load()).toThrow(/does not match/u);
    });
});

describe("save slots", () => {
    it("has five empty slots to start with", () => {
        expect(new SaveStorage(storage).listSlots()).toEqual([null, null, null, null, null]);
        expect(new SaveStorage(storage).latestSlot()).toBeNull();
    });

    it("names and dates a saved slot without touching the autosave", () => {
        const repository = new SaveStorage(storage, () => 1000);

        repository.saveSlot(2, "Before the cavern", state());

        expect(repository.listSlots()[2]).toEqual({ name: "Before the cavern", savedAt: 1000, state: state() });
        expect(repository.load()).toBeNull();
    });

    it("shows the autosave as the latest save", () => {
        const repository = new SaveStorage(storage, () => 2000);

        repository.save(state());

        expect(repository.latestSlot()).toEqual({ name: "Latest", savedAt: 2000, state: state() });
    });

    it("deletes a slot", () => {
        const repository = new SaveStorage(storage);
        repository.saveSlot(0, "Main", state());

        repository.deleteSlot(0);

        expect(repository.listSlots()[0]).toBeNull();
    });

    it("treats an unreadable slot as empty", () => {
        storage.setItem("gatch-tower.slot.1", "{not json");

        expect(new SaveStorage(storage).listSlots()[0]).toBeNull();
    });

    it("refuses a slot number that does not exist", () => {
        expect(() => new SaveStorage(storage).saveSlot(5, "Main", state())).toThrow(RangeError);
    });
});

describe("settings", () => {
    it("types slowly unless switched off", () => {
        const settings = new SettingsStorage(storage);
        expect(settings.load()).toEqual({ slowTyping: true });

        settings.save({ slowTyping: false });

        expect(new SettingsStorage(storage).load()).toEqual({ slowTyping: false });
    });

    it("falls back to the defaults when the stored settings are broken", () => {
        storage.setItem("gatch-tower.settings.v1", "[]");

        expect(new SettingsStorage(storage).load()).toEqual({ slowTyping: true });
    });
});

describe("combat inside a save", () => {
    const oldCombat = {
        encounterId: "mossCrawler", seed: 3, width: 5, height: 5, cells: [],
        units: [{ id: "player", name: "You", side: "player", health: 50, actions: 1, actionsRemaining: 1, damage: 5, position: { x: 0, y: 0 } }],
        playerActions: 1, playerActionsRemaining: 1, phase: "player", movingCellInterval: 3, actionsSinceTerrainMove: 0,
    };

    it("resets a fight from a version 8 save and keeps the rest", () => {
        const saved = { ...state("2_4"), schemaVersion: 8, statuses: { health: 42 }, activeCombat: oldCombat };
        storage.setItem("gatch-tower.game.v8", JSON.stringify(saved));

        expect(new SaveStorage(storage).load()).toMatchObject({
            schemaVersion: 9,
            currentSceneId: "2_4",
            statuses: { health: 42 },
            activeCombat: null,
            notice: "This fight was reset after a game update.",
        });
    });

    it("round-trips a fresh fight unchanged", () => {
        const combat = new CombatEngine().createCombat(COMBAT_ENCOUNTERS.mossCrawler!);
        const saved: GameState = { ...state("2_4"), activeCombat: combat };
        storage.setItem("gatch-tower.game.v8", JSON.stringify(saved));

        expect(migrateGameState(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
        expect(new SaveStorage(storage).load()).toEqual(saved);
    });

    it("rejects a fight with a unit off the board", () => {
        const combat = new CombatEngine().createCombat(COMBAT_ENCOUNTERS.mossCrawler!);
        combat.units[0]!.position = { q: 99, r: 0 };

        expect(migrateGameState({ ...state("2_4"), activeCombat: combat })).toBeNull();
    });

    it("rejects a fight without a player unit or with a broken round", () => {
        const combat = new CombatEngine().createCombat(COMBAT_ENCOUNTERS.mossCrawler!);

        expect(migrateGameState({ ...state(), activeCombat: { ...combat, units: combat.units.filter((unit) => unit.id !== "player") } })).toBeNull();
        expect(migrateGameState({ ...state(), activeCombat: { ...combat, round: 0 } })).toBeNull();
        expect(migrateGameState({ ...state(), activeCombat: { ...combat, cols: 20 } })).toBeNull();
    });
});
