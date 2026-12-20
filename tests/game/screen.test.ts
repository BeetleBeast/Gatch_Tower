import { afterEach, describe, expect, it, vi } from "vitest";
import type { BarQteView } from "../../scripts/qte/build";
import { StoryTextRenderer } from "../../scripts/text/renderer";
import type { StoryScene, StoryViewRenderOptions } from "../../scripts/shared/types";
import { StoryView } from "../../scripts/story/build";
import { SidebarView } from "../../scripts/game/build/sidebar";
import { StartScreen } from "../../scripts/game/build/startScreen";
import { storyScenes } from "../../scripts/chapters/scenes";

const result = { result: "perfect" as const, score: 2, perfectCount: 1, successCount: 0, failCount: 0 };

function options(overrides: Partial<StoryViewRenderOptions> = {}): StoryViewRenderOptions {
    return {
        events: [],
        statuses: {},
        manaUnlocked: false,
        characterChoices: {},
        discoveries: [],
        activeEffects: {},
        isDead: false,
        onChoice: vi.fn(),
        onEventChoice: vi.fn(),
        onQteResult: vi.fn(),
        onRestart: vi.fn(),
        onRespawn: vi.fn(),
        ...overrides,
    };
}

function view(skip: (target: HTMLElement) => boolean = () => false, isSlowTyping = () => true) {
    const textRenderer: Pick<StoryTextRenderer, "render" | "skip"> = { render: vi.fn(async () => undefined), skip: vi.fn(skip) };
    const qteView: Pick<BarQteView, "play"> = { play: vi.fn(async () => result) };
    const root = document.createElement("main");
    return { root, textRenderer, qteView, story: new StoryView(root, textRenderer, qteView, undefined, isSlowTyping) };
}

const scene: StoryScene = {
    id: "2_3",
    title: "Cavern",
    text: "Text.",
    choices: [
        { id: "fight", label: "Fight", duration: "0:05", destination: { type: "None" }, blocked: true },
        { id: "run", label: "Run", destination: { type: "None" } },
    ],
};

describe("choice buttons", () => {
    it("shows the time a choice takes and greys out a blocked one", () => {
        const { root, story } = view();

        story.render(scene, options());

        const buttons = root.querySelectorAll<HTMLButtonElement>(".story-choice");
        expect(buttons[0]?.textContent).toBe("(1) Fight (0:05)");
        expect(buttons[0]?.disabled).toBe(true);
        expect(buttons[1]?.disabled).toBe(false);
    });

    it("numbers event choices after the scene's, so each has its own key", () => {
        const { root, story } = view();
        const event = {
            id: 1, name: "Test" as const, text: "A dev.", weight: 1, allowed_scenes: "All" as const,
            allowMultipleEvent: false, includeOriginalScene: true,
            choices: [{ id: "1", label: "Talk", destination: { type: "None" as const } }],
        };

        story.render(scene, options({ events: [event] }));

        expect(Array.from(root.querySelectorAll<HTMLButtonElement>(".story-choice"), (button) => button.dataset.key))
            .toEqual(["1", "2", "3"]);
    });

    it("first finishes the typing, and only then takes the choice", () => {
        let typing = true;
        const { root, story } = view(() => {
            const wasTyping = typing;
            typing = false;
            return wasTyping;
        });
        const onChoice = vi.fn();
        story.render(scene, options({ onChoice }));
        const run = root.querySelector<HTMLButtonElement>('[data-choice-id="run"]')!;

        run.click();
        expect(onChoice).not.toHaveBeenCalled();
        run.click();
        run.click();

        expect(onChoice).toHaveBeenCalledOnce();
    });

    it("prints at once when slow typing is off", () => {
        const { textRenderer, story } = view(undefined, () => false);

        story.render(scene, options());

        expect(textRenderer.render).toHaveBeenCalledWith(expect.objectContaining({
            options: expect.objectContaining({ printImmediately: true }),
        }));
    });

    it("does not replay a quick-time event that is already done", () => {
        const { root, qteView, story } = view();

        story.render({ ...scene, qte: { amount: 1, durationMs: 100, countdownSeconds: 0, input: "Space" } }, options({ qteResult: result }));

        expect(qteView.play).not.toHaveBeenCalled();
        expect(root.querySelector<HTMLButtonElement>('[data-choice-id="run"]')?.disabled).toBe(false);
        expect(root.querySelector(".qte-summary")?.textContent).toContain("2 points");
    });

    it("offers to respawn after death and shows messages above the scene", () => {
        const { root, story } = view();
        const onRespawn = vi.fn();

        story.render({ id: "death_0", title: "Death", text: "You died.", choices: [], gameOver: true }, options({ isDead: true, onRespawn }));
        root.querySelector<HTMLButtonElement>(".story-respawn")!.click();

        expect(onRespawn).toHaveBeenCalledOnce();
        expect(root.querySelector(".main")?.classList.contains("story-dead")).toBe(true);

        story.render(scene, options({ notice: "You found something." }));
        expect(root.querySelector('[role="status"]')?.textContent).toBe("You found something.");
    });
});

describe("sidebar", () => {
    const base = { scene, manaUnlocked: false, characterChoices: {}, discoveries: [], isDead: false };

    it("describes how bad each influence is in the legacy words and colours", () => {
        const root = document.createElement("aside");

        new SidebarView(root, []).render({ ...base, statuses: { pain: 1, fear: 100, control: 70 }, effects: {} });

        const text = (id: string) => root.querySelector(`[data-influence="${id}"] .sidebar-influence-text`)?.textContent;
        expect(text("pain")).toBe("Barely noticeable discomfort");
        expect(text("fear")).toBe("Absolute terror");
        expect(text("control")).toBe("Strong self-control");
        expect(root.querySelector<HTMLElement>('[data-influence="pain"] progress')?.style.accentColor).toBe("#33FF00");
    });

    it("explains active effects", () => {
        const root = document.createElement("aside");

        new SidebarView(root, []).render({
            ...base,
            statuses: {},
            effects: { flower: { kind: "debuff", target: "Pacified", magnitude: 20, remainingChoices: 1 } },
        });

        expect(root.querySelector<HTMLElement>(".sidebar-effects-list li")?.title)
            .toBe("Character is unable to use aggressive actions or abilities by 20");
    });

    it("opens panels, hiding the map until unlocked and the inventory when dead", () => {
        const root = document.createElement("aside");
        const onAction = vi.fn();
        const sidebar = new SidebarView(root, [], onAction);
        const action = (name: string) => root.querySelector<HTMLButtonElement>(`[data-sidebar-action="${name}"]`);

        sidebar.render({ ...base, statuses: {}, effects: {} });
        expect(action("map")).toBeNull();
        action("saves")!.click();
        action("inventory")!.click();
        expect(onAction.mock.calls).toEqual([["saves"], ["inventory"]]);

        sidebar.render({ ...base, statuses: {}, effects: {}, mapUnlocked: true, isDead: true });
        expect(action("map")).not.toBeNull();
        expect(action("inventory")).toBeNull();
    });
});

describe("start screen", () => {
    it("can load a save or open the settings", () => {
        const root = document.createElement("main");
        const actions = { onContinue: vi.fn(), onNewGame: vi.fn(), onLoad: vi.fn(), onSettings: vi.fn() };
        new StartScreen(root).show(actions);

        for (const button of root.querySelectorAll("button")) button.click();

        expect(actions.onLoad).toHaveBeenCalledOnce();
        expect(actions.onSettings).toHaveBeenCalledOnce();
    });
});

describe("character description", () => {
    const creation = Object.values(storyScenes).flatMap((entry) => entry.choices)
        .filter((choice) => choice.effects?.some((effect) => effect.type === "setCharacterChoice"));

    function describeCharacter(characterChoices: Record<string, string>): HTMLElement {
        const root = document.createElement("aside");
        new SidebarView(root, Object.values(storyScenes))
            .render({ scene, statuses: {}, manaUnlocked: false, characterChoices, effects: {}, discoveries: [], isDead: false });
        return root.querySelector<HTMLElement>(".sidebar-character-description")!;
    }

    const full = { eyes: "blue", hair: "lightblue", skin: "beige", stature: "green", attire: "darkgrey", gender: "pink" };

    it("reads as one sentence, without capitals in the middle of it", () => {
        const text = describeCharacter(full).textContent;

        expect(text).toContain("Your piercing blue eyes, your cascading waves stylish hair, your porcelain fair complexion");
        expect(text).toContain("While your gender is Feminine");
    });

    it("drops the unexplored ending once the gender is chosen", () => {
        expect(describeCharacter(full).textContent).not.toContain("unexplored");
        const { gender: _gender, ...withoutGender } = full;
        expect(describeCharacter(withoutGender).textContent).toContain("leaving the rest of you unexplored.");
    });

    it("has a colour for every trait that can be picked", () => {
        for (const choice of creation) {
            const effect = choice.effects!.find((entry) => entry.type === "setCharacterChoice")!;
            const description = describeCharacter((effect as { record: Record<string, string> }).record);

            expect(description.querySelector<HTMLElement>(".sidebar-character-trait")!.style.color, choice.label).not.toBe("");
        }
    });
});

describe("story text colours", () => {
    async function show(shown: StoryScene, overrides: Partial<StoryViewRenderOptions>) {
        const root = document.createElement("main");
        const renderer = new StoryTextRenderer({ animate: async (target, text) => { target.textContent = text; }, skip: () => {} });
        new StoryView(root, renderer, { play: async () => result }).render(shown, options(overrides));
        await vi.advanceTimersByTimeAsync(0);
        return root;
    }

    afterEach(() => vi.useRealTimers());

    it("is red on the death screen", async () => {
        vi.useFakeTimers();
        const root = await show(storyScenes["death_0"]!, { isDead: true });

        expect(root.querySelector<HTMLElement>(".TextBlock")!.style.color).toBe("rgb(255, 123, 112)");
    });

    it.each([
        ["2_0", "light-sound", "var(--GreyedOut)"],
        ["1_6", "hidden-alcove", "blue"],
        ["1_12", "green-gemstone", "green"],
    ] as const)("shows what was discovered in %s in its own colour for a second", async (sceneId, discovery, color) => {
        vi.useFakeTimers();
        const root = await show(storyScenes[sceneId]!, { discoveries: [discovery] });
        const line = root.querySelector<HTMLElement>(".story-discovery .story-text-line")!;
        expect(line.style.color).toBe(color);

        await vi.advanceTimersByTimeAsync(1000);
        expect(line.style.color).toBe("");
    });
});
