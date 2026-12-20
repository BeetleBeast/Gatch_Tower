import { describe, expect, it } from "vitest";
import { storyScenes } from "../../scripts/chapters/scenes";
import { ALL_EVENTS } from "../../scripts/chapters/events";
import { NewGameFactory } from "../../scripts/game/newGame";
import { StoryEngine } from "../../scripts/story/engine";
import { RandomEncounters } from "../../scripts/story/encounters";
import type { GameState, SceneId } from "../../scripts/shared/types";

/** An engine whose "dice" return the given numbers in order, then 0. */
function engineRolling(...rolls: number[]): StoryEngine {
    return new StoryEngine(storyScenes, ALL_EVENTS, () => rolls.shift() ?? 0);
}

const startingAt = (sceneId: SceneId) => new NewGameFactory(sceneId).create();
const scene = (engine: StoryEngine, state: GameState) => engine.getSceneForState(state);
const choiceIds = (engine: StoryEngine, state: GameState) => scene(engine, state).choices.map((choice) => choice.id);
const confused = { kind: "debuff" as const, target: "Confusion", magnitude: 20, remainingChoices: 1 };
const pacified = { kind: "debuff" as const, target: "Pacified", magnitude: 20, remainingChoices: 1 };

describe("the open cavern", () => {
    it("offers to wait or to run, with the time each takes", () => {
        const choices = scene(engineRolling(), startingAt("2_2")).choices;

        expect(choices.map((choice) => [choice.id, choice.duration])).toEqual([["waitObserve", "0:05"], ["runToExit", undefined]]);
    });

    it("rolls a random enemy group when the player waits and observes", () => {
        // group roll 0.0 = Common, item 0.0 = Goblin, count 0.0 = 2, speed 0.0 = 2000ms
        const engine = engineRolling(0, 0, 0, 0);
        const observed = engine.choose(startingAt("2_2"), "waitObserve");

        expect(observed.enemyGroup).toMatchObject({ name: "Goblin", count: 2, speedMs: 2000, dropRate: 0.3 });
        expect(scene(engine, observed).text).toEqual([
            "You observe your surroundings and find 2 Goblins.",
            "They don't notice your presence.",
        ]);
    });

    it("can roll the rare lone enemy without a plural", () => {
        const engine = engineRolling(0.95, 0, 0, 0);
        const observed = engine.choose(startingAt("2_2"), "waitObserve");

        expect((scene(engine, observed).text as string[])[0]).toBe("You observe your surroundings and find 1 young Orc.");
    });

    it("turns the observed group into one quick-time round per enemy", () => {
        const engine = engineRolling(0, 0, 0.99, 0.5);
        const observed = engine.choose(startingAt("2_2"), "waitObserve");
        const caught = engine.choose(observed, "fight");

        expect(caught.currentSceneId).toBe("2_4");
        expect(caught.enemyGroup).toEqual(observed.enemyGroup);
        expect(scene(engine, caught).text).toEqual(["You are caught by 5 Goblins."]);
        expect(scene(engine, caught).qte).toEqual({
            amount: 5,
            durationMs: 2500,
            countdownSeconds: 3,
            input: "Space",
            angles: [45, 60, -60],
        });
    });

    it("is more likely to catch a runner than a sneaker", () => {
        const observed = startingAt("2_3");

        expect(engineRolling(0.4).choose(observed, "runPast").currentSceneId).toBe("2_4");
        expect(engineRolling(0.4).choose(observed, "sneakPast").currentSceneId).toBe("2_5");
        expect(engineRolling(0.1).choose(observed, "sneakPast").currentSceneId).toBe("2_4");
        expect(engineRolling(0.9).choose(observed, "runPast").currentSceneId).toBe("2_5");
    });

    it("drops one item per successful roll, only once", () => {
        const engine = engineRolling(0, 0, 0.99, 0, 0.1, 0.9, 0.2, 0.9, 0.9);
        const caught = engine.choose(engine.choose(startingAt("2_2"), "waitObserve"), "fight");

        const looted = engine.choose(caught, "pickUpDrop");

        expect(looted.inventory["goblin-blood"]).toBe(2);
        expect(looted.notice).toBe("You have discovered goblin blood, a common item that can be used for various purposes. (x2)");
        expect(choiceIds(engine, looted)).toEqual(["runToExit"]);
    });

    it("says so when nothing drops", () => {
        const engine = engineRolling(0.9, 0.9);
        const looted = engine.choose(startingAt("2_4"), "pickUpDrop");

        expect(looted.inventory).toEqual({ "soul-redeemer": 1 });
        expect(looted.notice).toBe("There is nothing worth picking up.");
    });

    it("reaches the meadow and unlocks the tower map", () => {
        const meadow = engineRolling().choose(startingAt("2_4"), "runToExit");

        expect(meadow.currentSceneId).toBe("2_5");
        expect(meadow.mapUnlocked).toBe(true);
        expect(meadow.enemyGroup).toBeNull();
        expect(choiceIds(engineRolling(), meadow)).toEqual(["climbTree", "walk", "calculateTime"]);
    });

    it("replays the quick-time event on a new visit", () => {
        const engine = engineRolling();
        const state = {
            ...startingAt("2_2"),
            qteResults: { "2_4": { result: "fail" as const, score: 0, perfectCount: 0, successCount: 0, failCount: 1 } },
        };

        expect(engine.choose(state, "runToExit").qteResults["2_4"]).toBeUndefined();
    });
});

describe("items", () => {
    it("puts the gemstone from the alcove box in the inventory", () => {
        const opened = engineRolling().choose(startingAt("1_12"), "openBox");

        expect(opened.inventory["green-gemstone"]).toBe(1);
    });

    it("starts a new game holding the Soul Redeemer, which kills its user", () => {
        const engine = engineRolling();
        const state = startingAt("1_6");
        expect(state.inventory).toEqual({ "soul-redeemer": 1 });

        const dead = engine.useItem(state, "soul-redeemer");

        expect(dead.isDead).toBe(true);
        expect(scene(engine, dead).text).toBe("You died because you used the soul redeemer");
    });

    it("does nothing when a gemstone is used", () => {
        const state = { ...startingAt("1_6"), inventory: { "green-gemstone": 1 } };

        expect(engineRolling().useItem(state, "green-gemstone")).toEqual(state);
    });

    it("refuses to use an item the player does not carry", () => {
        expect(() => engineRolling().useItem(startingAt("1_6"), "green-gemstone")).toThrow(/do not have/u);
    });
});

describe("death and checkpoints", () => {
    it("names what killed the player", () => {
        const engine = engineRolling();
        const dead = engine.choose({ ...startingAt("1_7"), statuses: { health: 15 } }, "feelWalls");

        expect(scene(engine, dead).text).toBe("You died because of an ambiguous pond of glazend color");
    });

    it("remembers the last checkpoint passed", () => {
        const engine = engineRolling();

        expect(engine.choose(startingAt("1_6"), "continue").checkpoint).toBe("2_0");
    });

    it("respawns at the checkpoint with full health, keeping what was found", () => {
        const engine = engineRolling();
        const dead = engine.useItem({
            ...startingAt("1_6"),
            checkpoint: "0_9",
            sceneHistory: ["1_1"],
            discoveries: ["hidden-alcove"],
            statuses: { health: 60, fear: 3, mana: 5 },
        }, "soul-redeemer");

        const alive = engine.respawn(dead);

        expect(alive).toMatchObject({
            currentSceneId: "0_9",
            isDead: false,
            deathReason: null,
            sceneHistory: [],
            discoveries: ["hidden-alcove"],
            statuses: { health: 100, fear: 3, mana: 5 },
            inventory: { "soul-redeemer": 1 },
        });
    });

    it("only respawns the dead", () => {
        expect(() => engineRolling().respawn(startingAt("1_6"))).toThrow(/alive/u);
    });
});

describe("the flower's effects", () => {
    it("confuses the title and button labels of the flower scene", () => {
        const engine = engineRolling();
        const listened = engine.choose(startingAt("1_6"), "listen");
        const shown = scene(engine, listened);

        expect(shown.title).toBe("Finding an exit?");
        expect(shown.choices.map((choice) => choice.label)).toContain("Leave the area disturbed");
        expect(shown.choices.map((choice) => choice.label)).toContain("gain strength by listening to the soothing melody of the flower.");
    });

    it("wears off after the next choice", () => {
        const engine = engineRolling();
        const rested = engine.choose(engine.choose(startingAt("1_6"), "listen"), "rest");

        expect(scene(engine, rested).title).toBe("Cave Exploration");
    });

    it("leaves scenes without confused wording alone", () => {
        const state = { ...startingAt("2_1"), effects: { flower: confused } };

        expect(scene(engineRolling(), state).title).toBe("Cavern");
    });

    it("blocks aggressive choices while pacified", () => {
        const engine = engineRolling();
        const state = { ...startingAt("2_3"), effects: { flower: pacified } };

        expect(scene(engine, state).choices.find((choice) => choice.id === "fight")?.blocked).toBe(true);
        expect(() => engine.choose(state, "fight")).toThrow(/cannot/u);
        expect(engine.choose(state, "runPast").currentSceneId).toBe("2_4");
    });
});

describe("the dev ride", () => {
    it("is offered in the early chapters and leads to the cavern", () => {
        const offered = new RandomEncounters(ALL_EVENTS, () => 0.9).tryRandomEncounter("1_2");
        const ride = offered?.find((event) => event.name === "Teleportation");

        expect(ride).toBeDefined();
        expect(engineRolling().chooseEvent(startingAt("1_2"), ride!, "1").currentSceneId).toBe("2_0");
    });

    it("is not offered from chapter 2 on", () => {
        expect(new RandomEncounters(ALL_EVENTS, () => 0.1).tryRandomEncounter("2_0")).toBeNull();
    });
});
