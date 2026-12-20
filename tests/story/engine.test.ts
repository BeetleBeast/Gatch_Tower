import { describe, expect, it } from "vitest";
import { StoryEngine } from "../../scripts/story/engine";
import { CombatEngine } from "../../scripts/combat/engine";
import { storyScenes } from "../../scripts/chapters/scenes";
import { ALL_EVENTS } from "../../scripts/chapters/events";
import type { CombatEncounterDefinition, Event, GameState, SceneId, StoryScene } from "../../scripts/shared/types";

const scenes: Readonly<Record<SceneId, StoryScene>> = {
    "0_0": {
        id: "0_0",
        title: "Opening",
        text: "Start",
        choices: [
            {
                id: "continue",
                label: "Continue",
                destination: { type: "scene", sceneId: "0_1" },
                effects: [{ type: "setCharacterChoice", record: { eyes: "lightgrey" } }],
            },
            {
                id: "direct",
                label: "Jump ahead",
                destination: { type: "scene", sceneId: "1_0" },
            },
        ],
    },
    "0_1": {
        id: "0_1",
        title: "Middle",
        text: "Middle",
        choices: [
            { id: "previous", label: "Previously", destination: { type: "back" } },
            {
                id: "continue",
                label: "Continue",
                destination: { type: "scene", sceneId: "0_2" },
                effects: [{ type: "applyStatus", status: "focus", amount: 2 }],
            },
            {
                id: "focusBoost",
                label: "Focus boost",
                destination: { type: "scene", sceneId: "0_2" },
                effects: [{
                    type: "applyEffect",
                    effectId: "focus-boost",
                    kind: "buff",
                    target: "focus",
                    magnitude: 3,
                    durationChoices: 2,
                }],
            },
        ],
    },
    "0_2": {
        id: "0_2",
        title: "Later",
        text: "Later",
        choices: [
            { id: "previous", label: "Previously", destination: { type: "back" } },
            { id: "continue", label: "Continue", destination: { type: "scene", sceneId: "1_0" } },
        ],
    },
    "1_0": {
        id: "1_0",
        title: "Final",
        text: "Final",
        choices: [
            { id: "previous", label: "Previously", destination: { type: "back" } },
            { id: "continue", label: "Continue", destination: { type: "None" } },
        ],
    },
};

function createState(currentSceneId: SceneId = "0_0"): GameState {
    return {
        schemaVersion: 9,
        currentSceneId,
        sceneHistory: [],
        choicesMade: {},
        characterChoices: {},
        statuses: { health: 100, mana: 100, comprehension: 0 },
        manaUnlocked: true,
        discoveries: [],
        isDead: false,
        effects: {},
        events: {},
        qteResults: {},
        activeCombat: null,
        inventory: {},
        checkpoint: "0_0",
        deathReason: null,
        enemyGroup: null,
        mapUnlocked: false,
    };
}

describe("StoryEngine", () => {
    it("follows an authored scene edge and remembers the navigation path", () => {
        const engine = new StoryEngine(scenes);
        const state = engine.choose(createState(), "continue");

        expect(state.currentSceneId).toBe("0_1");
        expect(state.sceneHistory).toEqual(["0_0"]);
        expect(state.choicesMade).toEqual({ "0_0": "continue" });
        expect(engine.getScene(state.currentSceneId).title).toBe("Middle");
    });

    it("returns to the actual previous scene and removes it from the navigation stack", () => {
        const engine = new StoryEngine(scenes);
        const first = engine.choose(createState(), "continue");
        const second = engine.choose(first, "continue");
        const previous = engine.choose(second, "previous");

        expect(second.currentSceneId).toBe("0_2");
        expect(second.sceneHistory).toEqual(["0_0", "0_1"]);
        expect(previous.currentSceneId).toBe("0_1");
        expect(previous.sceneHistory).toEqual(["0_0"]);
        expect(previous.characterChoices).toEqual({ eyes: "lightgrey" });

        expect(engine.getSceneForState(createState("0_2")).choices.map((choice) => choice.id)).not.toContain("previous");
        expect(() => engine.choose(createState("0_2"), "previous"))
            .toThrow('Choice "previous" is not available in scene "0_2".');
    });

    it("does not offer a back choice without history and returns to the actual branch point", () => {
        const engine = new StoryEngine(storyScenes);
        const state = createState("1_2");

        expect(engine.getSceneForState(state).choices.map((choice) => choice.id)).not.toContain("previous");
        expect(() => engine.choose(state, "previous"))
            .toThrow('Choice "previous" is not available in scene "1_2".');

        const enteredCrystalBranch = engine.choose(createState("1_0"), "crystalTunnel");
        const returnedToBranchPoint = engine.choose(enteredCrystalBranch, "previous");
        expect(returnedToBranchPoint.currentSceneId).toBe("1_0");
    });

    it("does not allow returning to floor 0 after entering floor 1", () => {
        const engine = new StoryEngine(storyScenes);
        const state = { ...createState("1_0"), sceneHistory: ["0_9"] as SceneId[] };

        expect(engine.getSceneForState(state).choices.map((choice) => choice.id)).not.toContain("previous");
    });

    it("follows explicit edges regardless of scene numbering", () => {
        const outOfOrderScenes: Readonly<Record<SceneId, StoryScene>> = {
            "0_10": {
                id: "0_10",
                title: "Ten",
                text: "Ten",
                choices: [],
            },
            "0_9": {
                id: "0_9",
                title: "Nine",
                text: "Nine",
                choices: [{ id: "continue", label: "Continue", destination: { type: "scene", sceneId: "1_0" } }],
            },
            "1_0": {
                id: "1_0",
                title: "Next chapter",
                text: "Next",
                choices: [],
            },
        };
        const engine = new StoryEngine(outOfOrderScenes);

        expect(engine.choose(createState("0_9"), "continue").currentSceneId).toBe("1_0");
    });

    it("uses explicit destinations and continues correctly after navigating back", () => {
        const engine = new StoryEngine(scenes);
        const jumped = engine.choose(createState(), "direct");

        expect(jumped.currentSceneId).toBe("1_0");
        expect(jumped.sceneHistory).toEqual(["0_0"]);

        const previous = engine.choose(jumped, "previous");
        expect(previous.currentSceneId).toBe("0_0");
        expect(previous.sceneHistory).toEqual([]);

        const continued = engine.choose(previous, "continue");
        expect(continued.currentSceneId).toBe("0_1");
        expect(continued.sceneHistory).toEqual(["0_0"]);
    });

    it("rejects scene and event edges that point to missing scenes", () => {
        expect(() => new StoryEngine(storyScenes, ALL_EVENTS)).not.toThrow();

        const invalidScene: StoryScene = {
            id: "0_0",
            title: "Broken edge",
            text: "A broken edge.",
            choices: [{ id: "continue", label: "Continue", destination: { type: "scene", sceneId: "0_1" } }],
        };
        expect(() => new StoryEngine({ "0_0": invalidScene }))
            .toThrow('Destination scene "0_1" referenced by choice "continue" in scene "0_0" does not exist.');

        const invalidVariantScene: StoryScene = {
            id: "0_0",
            title: "Broken variant",
            text: "A broken variant edge.",
            choices: [],
            variants: [{
                condition: { type: "statusAtLeast", status: "health", amount: 1 },
                text: "Variant text.",
                choices: [{
                    id: "continue",
                    label: "Continue",
                    destination: { type: "scene", sceneId: "0_1" },
                }],
            }],
        };
        expect(() => new StoryEngine({ "0_0": invalidVariantScene }))
            .toThrow('Destination scene "0_1" referenced by choice "continue" in scene "0_0" does not exist.');

        const invalidEvent: Event = {
            id: 10,
            name: "Test",
            text: "An event with a broken edge.",
            weight: 1,
            choices: [{ id: "continue", label: "Continue", destination: { type: "scene", sceneId: "2_0" } }],
            allowed_scenes: "All",
            allowMultipleEvent: false,
            includeOriginalScene: true,
        };
        expect(() => new StoryEngine(scenes, [invalidEvent]))
            .toThrow('Destination scene "2_0" referenced by event "Test" does not exist.');
    });

    it("lets a defeat outcome choose a nonfatal story consequence", () => {
        const state = createState();
        const encounter: CombatEncounterDefinition = {
            id: "loss",
            title: "Loss",
            description: "Test.",
            board: { cols: 4, rows: 3, seed: 1 },
            player: { health: 100, actions: 1, moveRange: 1, weapon: { reach: 1, damage: 1, kind: "melee" } },
            enemies: [{ id: "enemy", name: "Enemy", side: "enemy", health: 1, actions: 1, moveRange: 1, weapon: { reach: 1, damage: 1, kind: "melee" }, plans: [{ id: "hit", name: "Hit", weight: 1, steps: [{ type: "strikeUnit", damage: 1 }] }] }],
            outcomes: { victory: {}, retreat: {}, defeat: {} },
        };
        const combat = new CombatEngine().createCombat(encounter);
        const player = combat.units.find((unit) => unit.id === "player")!;
        player.health = 0;
        state.activeCombat = { ...combat, result: "defeat" };

        const result = new StoryEngine(scenes).completeCombat(state, "defeat", {
            destination: "0_1",
            message: "You were driven back, but survived.",
            statusRewards: { health: 10 },
        });

        expect(result).toMatchObject({
            currentSceneId: "0_1",
            statuses: { health: 10 },
            isDead: false,
            activeCombat: null,
            notice: "You were driven back, but survived.",
        });
    });

    it("applies random event choices through the same navigation and effect rules", () => {
        const event: Event = {
            id: 7,
            name: "Teleportation",
            text: "A dev offers you a ride.",
            weight: 1,
            choices: [{
                id: "accept",
                label: "Accept",
                destination: { type: "scene", sceneId: "1_0" },
                effects: [{ type: "applyStatus", status: "teleportations", amount: 1 }],
            }],
            allowed_scenes: "All",
            allowMultipleEvent: true,
            includeOriginalScene: true,
        };
        const result = new StoryEngine(scenes).chooseEvent(createState(), event, "accept");

        expect(result.currentSceneId).toBe("1_0");
        expect(result.sceneHistory).toEqual(["0_0"]);
        expect(result.choicesMade["0_0"]).toBe("event:7:accept");
        expect(result.statuses).toEqual({ health: 100, mana: 100, comprehension: 0, teleportations: 1 });
    });

    it("keeps the current scene when an event choice has no destination", () => {
        const event: Event = {
            id: 8,
            name: "Test",
            text: "What will you do?",
            weight: 1,
            choices: [{ id: "dismiss", label: "Dismiss", destination: { type: "None" } }],
            allowed_scenes: "All",
            allowMultipleEvent: false,
            includeOriginalScene: true,
        };
        const result = new StoryEngine(scenes).chooseEvent(createState("0_1"), event, "dismiss");

        expect(result.currentSceneId).toBe("0_1");
        expect(result.sceneHistory).toEqual([]);
    });

    it("filters event choices using the same state conditions as story choices", () => {
        const event: Event = {
            id: 9,
            name: "Test",
            text: "A hidden prompt.",
            weight: 1,
            choices: [
                {
                    id: "secret",
                    label: "Reveal the secret",
                    destination: { type: "None" },
                    condition: { type: "discovery", discoveryId: "mark", discovered: true },
                },
                { id: "dismiss", label: "Dismiss", destination: { type: "None" } },
            ],
            allowed_scenes: "All",
            allowMultipleEvent: false,
            includeOriginalScene: true,
        };
        const engine = new StoryEngine(scenes);
        const state = { ...createState(), discoveries: ["mark"] };

        expect(engine.getEventForState(event, state).choices.map((choice) => choice.id)).toEqual(["secret", "dismiss"]);
        expect(() => engine.chooseEvent(createState(), event, "secret")).toThrow(/not available/u);
    });

    it("applies selected-choice effects without mutating the prior state", () => {
        const engine = new StoryEngine(scenes);
        const initial = createState();
        const afterEyes = engine.choose(initial, "continue");
        const afterStatus = engine.choose(
            { ...afterEyes, currentSceneId: "0_1" },
            "continue",
        );

        expect(initial.characterChoices).toEqual({});
        expect(afterEyes.characterChoices).toEqual({ eyes: "lightgrey" });
        expect(afterStatus.statuses).toEqual({ health: 100, mana: 100, comprehension: 0, focus: 2 });
    });

    it("bounds legacy influence meters when story choices change them", () => {
        const influenceScene: StoryScene = {
            id: "0_0",
            title: "Test",
            text: "A test scene.",
            choices: [{
                id: "apply-influences",
                label: "Apply influences",
                destination: { type: "None" },
                effects: [
                    { type: "applyStatus", status: "pain", amount: 10 },
                    { type: "applyStatus", status: "control", amount: -100 },
                ],
            }],
        };
        const engine = new StoryEngine({ "0_0": influenceScene });
        const initial = {
            ...createState(),
            statuses: { health: 100, mana: 100, comprehension: 0, pain: 95, control: 70 },
        };

        const result = engine.choose(initial, "apply-influences");

        expect(result.statuses.pain).toBe(100);
        expect(result.statuses.control).toBe(0);
        expect(initial.statuses.pain).toBe(95);
        expect(initial.statuses.control).toBe(70);
    });

    it("unlocks mana when it is first gained and keeps it unlocked when depleted", () => {
        const manaScene: StoryScene = {
            id: "0_0",
            title: "Mana",
            text: "A test scene.",
            choices: [
                {
                    id: "gain",
                    label: "Gain mana",
                    destination: { type: "None" },
                    effects: [{ type: "applyStatus", status: "mana", amount: 20 }],
                },
                {
                    id: "spend",
                    label: "Spend mana",
                    destination: { type: "None" },
                    effects: [{ type: "applyStatus", status: "mana", amount: -20 }],
                },
            ],
        };
        const engine = new StoryEngine({ "0_0": manaScene });
        const initial = {
            ...createState(),
            statuses: { health: 100, mana: 0, comprehension: 0 },
            manaUnlocked: false,
        };

        const gained = engine.choose(initial, "gain");
        const depleted = engine.choose(gained, "spend");

        expect(gained.statuses.mana).toBe(20);
        expect(gained.manaUnlocked).toBe(true);
        expect(depleted.statuses.mana).toBe(0);
        expect(depleted.manaUnlocked).toBe(true);
    });

    it("applies timed effects and expires them as choices advance", () => {
        const engine = new StoryEngine(scenes);
        const applied = engine.choose(createState("0_1"), "focusBoost");

        expect(applied.effects["focus-boost"]).toEqual({
            kind: "buff",
            target: "focus",
            magnitude: 3,
            remainingChoices: 2,
        });

        const oneChoiceLater = engine.choose(applied, "continue");
        expect(oneChoiceLater.effects["focus-boost"]?.remainingChoices).toBe(1);

        const afterExpiry = engine.choose(oneChoiceLater, "previous");
        expect(afterExpiry.effects["focus-boost"]).toBeUndefined();
    });

    it("records discoveries, clamps resource values, and reveals condition-gated choices", () => {
        const discoveryScenes: Readonly<Record<SceneId, StoryScene>> = {
            "1_0": {
                id: "1_0",
                title: "Hidden mark",
                text: "A mark is concealed in the stone.",
                hiddenText: [{ id: "mark", text: "The mark points to the exit." }],
                variants: [{
                    condition: { type: "discovery", discoveryId: "mark", discovered: true },
                    text: "The hidden mark is now clear.",
                    choices: [{
                        id: "follow",
                        label: "Follow the mark",
                        destination: { type: "scene", sceneId: "1_1" },
                        condition: {
                            type: "statusAtLeast",
                            status: "comprehension",
                            amount: 1,
                        },
                    }],
                }],
                choices: [
                    {
                        id: "inspect",
                        label: "Inspect the mark",
                        destination: { type: "None" },
                        condition: { type: "discovery", discoveryId: "mark", discovered: false },
                        effects: [
                            { type: "discover", discoveryId: "mark" },
                            { type: "applyStatus", status: "comprehension", amount: 1 },
                            { type: "applyStatus", status: "mana", amount: -200 },
                        ],
                    },
                    {
                        id: "follow",
                        label: "Follow the mark",
                        destination: { type: "scene", sceneId: "1_1" },
                        condition: {
                            type: "allOf",
                            conditions: [
                                { type: "discovery", discoveryId: "mark", discovered: true },
                                { type: "statusAtLeast", status: "comprehension", amount: 1 },
                            ],
                        },
                    },
                ],
            },
            "1_1": { id: "1_1", title: "Exit", text: "Outside.", choices: [] },
        };
        const engine = new StoryEngine(discoveryScenes);
        const initial = createState("1_0");

        expect(engine.getSceneForState(initial).choices.map((choice) => choice.id)).toEqual(["inspect"]);
        const discovered = engine.choose(initial, "inspect");

        expect(discovered.discoveries).toEqual(["mark"]);
        expect(discovered.statuses).toMatchObject({ comprehension: 1, mana: 0 });
        expect(engine.getSceneForState(discovered).choices.map((choice) => choice.id)).toEqual(["follow"]);
        expect(engine.getSceneForState(discovered).text).toBe("The hidden mark is now clear.");
        expect(() => engine.choose(discovered, "inspect")).toThrow(/not available/u);
    });

    it("routes direct death and zero health to the scene's game-over scene", () => {
        const deathScenes: Readonly<Record<SceneId, StoryScene>> = {
            "1_0": {
                id: "1_0",
                title: "Pool",
                text: "The water waits.",
                deathSceneId: "1_1",
                choices: [{
                    id: "fall",
                    label: "Fall in",
                    destination: { type: "death" },
                    effects: [{ type: "applyStatus", status: "health", amount: -15 }],
                }, {
                    id: "hurt",
                    label: "Take a fatal hit",
                    destination: { type: "scene", sceneId: "1_2" },
                    effects: [{ type: "applyStatus", status: "health", amount: -100 }],
                }],
            },
            "1_1": { id: "1_1", title: "Lost", text: "The end.", choices: [], gameOver: true },
            "1_2": { id: "1_2", title: "After", text: "After.", choices: [] },
        };
        const engine = new StoryEngine(deathScenes);
        const result = engine.choose(
            { ...createState("1_0"), statuses: { health: 20, mana: 100, comprehension: 0 } },
            "fall",
        );
        const fatalHit = engine.choose(
            { ...createState("1_0"), statuses: { health: 20, mana: 100, comprehension: 0 } },
            "hurt",
        );

        expect(result.currentSceneId).toBe("1_1");
        expect(result.statuses.health).toBe(0);
        expect(result.isDead).toBe(true);
        expect(result.sceneHistory).toEqual(["1_0"]);
        expect(fatalHit.currentSceneId).toBe("1_1");
        expect(fatalHit.statuses.health).toBe(0);
        expect(fatalHit.isDead).toBe(true);
        expect(engine.getSceneForState({ ...fatalHit, currentSceneId: "1_0" }).id).toBe("1_1");
        expect(() => engine.choose(fatalHit, "fall")).toThrow(/dead player cannot make/u);
        expect(() => engine.chooseEvent(fatalHit, {
            id: 1,
            name: "Test",
            text: "Event",
            weight: 1,
            choices: [{ id: "escape", label: "Escape", destination: { type: "scene", sceneId: "1_2" } }],
            allowed_scenes: "All",
            allowMultipleEvent: false,
            includeOriginalScene: true,
        }, "escape")).toThrow(/dead player cannot make/u);
    });

    it("rejects unavailable choices and unknown scenes", () => {
        const engine = new StoryEngine(scenes);
        const finalState = { ...createState("1_0"), sceneHistory: [] };

        expect(() => engine.choose(createState(), "missing")).toThrow(
            'Choice "missing" is not available in scene "0_0".',
        );
        expect(engine.choose(finalState, "continue").currentSceneId).toBe("1_0");
        expect(() => engine.getScene("9_9")).toThrow(
            'The story does not contain a scene with id "9_9".',
        );
    });
});

describe("going back", () => {
    const walk = (state: GameState, ...choiceIds: string[]) => {
        const engine = new StoryEngine(storyScenes);
        return choiceIds.reduce((current, choiceId) => engine.choose(current, choiceId), state);
    };

    it("leads to the room before, not the one just walked back from", () => {
        const returned = walk(createState("1_0"), "mossyPassage", "followMoss", "leave");
        expect(returned.currentSceneId).toBe("1_1");

        expect(walk(returned, "previous").currentSceneId).toBe("1_0");
    });

    it("also does so for a save whose history already goes round in a circle", () => {
        const saved = { ...createState("1_1"), sceneHistory: ["1_0", "1_1", "1_6"] as SceneId[] };

        const previous = walk(saved, "previous");

        expect(previous.currentSceneId).toBe("1_0");
        expect(previous.sceneHistory).toEqual([]);
    });
});
