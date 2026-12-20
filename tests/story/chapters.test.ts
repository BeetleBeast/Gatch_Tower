import { describe, expect, it } from "vitest";
import { storyScenes } from "../../scripts/chapters/scenes";
import { NewGameFactory } from "../../scripts/game/newGame";
import { StoryEngine } from "../../scripts/story/engine";
import type { GameState, SceneId } from "../../scripts/shared/types";

describe("migrated story content", () => {
    it("includes the supported opening scenes through the first feature boundary", () => {
        expect(Object.keys(storyScenes)).toEqual([
            "0_0",
            "0_1",
            "0_2",
            "0_3",
            "0_4",
            "0_5",
            "0_6",
            "0_7",
            "0_8",
            "0_9",
            "1_0",
            "1_1",
            "1_2",
            "1_3",
            "1_4",
            "1_5",
            "1_6",
            "1_7",
            "1_8",
            "1_9",
            "1_10",
            "1_12",
            "2_0",
            "2_1",
            "2_2",
            "2_3",
            "2_4",
            "2_5",
            "death_0",
        ]);
    });

    it("does not contain explicit destinations outside the migrated content", () => {
        for (const scene of Object.values(storyScenes)) {
            for (const choice of scene.choices) {
                if (choice.destination.type === "scene") {
                    expect(storyScenes[choice.destination.sceneId]).toBeDefined();
                }
            }
        }
    });

    const engine = new StoryEngine(storyScenes);
    const startingAt = (sceneId: SceneId) => new NewGameFactory(sceneId).create();
    const choiceIds = (state: GameState) => engine.getSceneForState(state).choices.map((choice) => choice.id);

    it("leads each cave passage into its own deeper scene and back", () => {
        const passages: [SceneId, SceneId][] = [["1_1", "1_6"], ["1_2", "1_7"], ["1_3", "1_8"], ["1_4", "1_9"], ["1_5", "1_10"]];

        for (const [passage, deeper] of passages) {
            const onward = passage === "1_1" ? "followMoss" : "continue";
            expect(engine.choose(startingAt(passage), onward).currentSceneId).toBe(deeper);
        }
        for (const [passage, deeper] of passages.slice(1)) {
            expect(engine.choose(startingAt(deeper), "leave").currentSceneId).toBe(passage);
        }
    });

    it("reveals the hidden alcove only after feeling the moss", () => {
        const moss = startingAt("1_6");
        expect(choiceIds(moss)).not.toContain("investigate");

        const felt = engine.choose(moss, "feelMoss");

        expect(felt.discoveries).toContain("hidden-alcove");
        expect(choiceIds(felt)).toContain("investigate");
        expect(engine.choose(felt, "investigate").currentSceneId).toBe("1_12");
        expect(engine.choose(felt, "continue").currentSceneId).toBe("2_0");
    });

    it("finds the gemstone in the alcove box once", () => {
        const opened = engine.choose(startingAt("1_12"), "openBox");

        expect(opened.discoveries).toContain("green-gemstone");
        expect(choiceIds(opened)).not.toContain("openBox");
    });

    it("kills the player who keeps feeling the crystal walls", () => {
        let state = startingAt("1_7");
        for (let touch = 0; touch < 6; touch += 1) state = engine.choose(state, "feelWalls");
        expect(state.statuses.health).toBe(10);
        expect(state.isDead).toBe(false);

        state = engine.choose(state, "feelWalls");

        expect(state.isDead).toBe(true);
        expect(state.currentSceneId).toBe("death_0");
        expect(engine.getSceneForState(state).gameOver).toBe(true);
    });

    it("opens chapter 2 up to the first open cavern", () => {
        const observed = engine.choose(startingAt("2_0"), "observeLight");

        expect(observed.statuses.fear).toBe(1);
        expect(observed.discoveries).toContain("light-sound");
        expect(choiceIds(observed)).toEqual(["goToSound"]);

        const climbing = engine.choose(observed, "goToSound");
        const cavern = engine.choose(climbing, "continue");

        expect(climbing.currentSceneId).toBe("2_1");
        expect(cavern.currentSceneId).toBe("2_2");
        expect(choiceIds(cavern)).toEqual(["waitObserve", "runToExit"]);
    });

    // The compiler cannot read the story text, so this is checked here.
    it("uses enemy placeholders only in scenes that roll enemies", () => {
        const unfilled = Object.values(storyScenes)
            .filter((scene) => !scene.hasEnemies && /\{(count|enemy|plural)\}/.test(JSON.stringify(scene)))
            .map((scene) => scene.id);

        expect(unfilled).toEqual([]);
    });

    it("records the chosen character attributes with their legacy alternate values", () => {
        expect(storyScenes["0_2"]?.choices.find((choice) => choice.id === "grey")?.effects)
            .toEqual([{ type: "setCharacterChoice", record: { eyes: "lightgrey" } }]);
        expect(storyScenes["0_5"]?.choices.find((choice) => choice.id === "lightpink")?.effects)
            .toEqual([{ type: "setCharacterChoice", record: { stature: "lightpink" } }]);
        expect(storyScenes["0_6"]?.choices.find((choice) => choice.id === "darkgrey")?.effects)
            .toEqual([{ type: "setCharacterChoice", record: { attire: "darkgrey" } }]);
        expect(storyScenes["0_7"]?.choices.find((choice) => choice.id === "pink")?.effects)
            .toEqual([{ type: "setCharacterChoice", record: { gender: "pink" } }]);
    });
});
