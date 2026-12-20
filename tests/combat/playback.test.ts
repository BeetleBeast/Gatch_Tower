// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CombatView } from "../../scripts/combat/build";
import { renderBoard } from "../../scripts/combat/build/board";
import { playEvents, rewindBoard } from "../../scripts/combat/build/playback";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";
import { CombatEngine } from "../../scripts/combat/engine";
import type { CombatEvent, CombatViewActions, Hex } from "../../scripts/shared/types";

const at = (q: number, r: number): Hex => ({ q, r });
const STEP = 450;

function setup() {
    const engine = new CombatEngine();
    const encounter = COMBAT_ENCOUNTERS["mossCrawler"]!;
    const combat = engine.createCombat(encounter);
    const root = document.createElement("div");
    const screen = document.createElement("section");
    screen.className = "combat-screen";
    screen.append(renderBoard(combat, { selectedUnitId: "player" }));
    root.append(screen);
    document.body.append(root);
    return { engine, encounter, combat, root, screen };
}

describe("playEvents", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

    it("plays three events one step apart, then calls onDone", () => {
        const { root } = setup();
        const onDone = vi.fn();
        const events: CombatEvent[] = [
            { type: "phase", phase: "enemy" },
            { type: "missed", unitId: "player", reason: "x" },
            { type: "phase", phase: "player" },
        ];
        playEvents(root, events, { stepMs: STEP, onDone });
        expect(root.querySelector(".combat-banner")?.textContent).toBe("Enemy turn");
        vi.advanceTimersByTime(STEP);
        expect(root.querySelector(".combat-float")?.textContent).toBe("miss");
        vi.advanceTimersByTime(STEP);
        expect(root.querySelector(".combat-banner")?.textContent).toBe("Your turn");
        expect(onDone).not.toHaveBeenCalled();
        vi.advanceTimersByTime(STEP);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("adds combat-shake when the player is hit", () => {
        const { root, screen } = setup();
        playEvents(root, [{ type: "hit", targetId: "player", sourceId: "crawler", amount: 3, cause: "strike" }], { stepMs: STEP, onDone: vi.fn() });
        expect(screen.classList.contains("combat-shake")).toBe(true);
        expect(root.querySelector(".combat-float")?.textContent).toBe("-3");
        vi.advanceTimersByTime(300);
        expect(screen.classList.contains("combat-shake")).toBe(false);
    });

    it("skip calls onDone immediately, once", () => {
        const { root } = setup();
        const onDone = vi.fn();
        const skip = playEvents(root, [{ type: "phase", phase: "enemy" }, { type: "phase", phase: "player" }], { stepMs: STEP, onDone });
        skip();
        expect(onDone).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(STEP * 5);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("calls onDone at once when there are no events", () => {
        const { root } = setup();
        const onDone = vi.fn();
        playEvents(root, [], { stepMs: STEP, onDone });
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("slides a token along a moved path", () => {
        const { root, combat } = setup();
        const player = combat.units.find((u) => u.id === "player")!;
        const token = root.querySelector<SVGElement>('[data-unit-id="player"]')!;
        const before = token.style.transform;
        playEvents(root, [{ type: "moved", unitId: "player", from: player.position, path: [at(player.position.q + 1, player.position.r)] }], { stepMs: STEP, onDone: vi.fn() });
        vi.advanceTimersByTime(STEP);
        expect(token.style.transform).not.toBe(before);
    });
});

describe("rewindBoard", () => {
    it("starts a moved token at its origin", () => {
        const { root, combat } = setup();
        const token = root.querySelector<SVGElement>('[data-unit-id="player"]')!;
        const final = token.getAttribute("transform");
        const from = at(0, 0);
        rewindBoard(root, combat, [{ type: "moved", unitId: "player", from, path: [combat.units.find((u) => u.id === "player")!.position] }]);
        expect(token.style.transform).not.toBe("");
        expect(token.getAttribute("transform")).toBe(final);
    });
});

describe("CombatView playback", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

    function view(events: CombatEvent[], onDone?: () => void) {
        const { engine, encounter, combat } = setup();
        const root = document.createElement("div");
        document.body.append(root);
        const actions = {
            preview: (u: string, h: Hex) => engine.previewAction(combat, u, h),
            previewAbility: (u: string, h: Hex) => engine.previewAbility(combat, u, h),
            previewInteract: (u: string, h: Hex) => engine.previewInteract(combat, u, h),
            onMove: vi.fn(), onAttack: vi.fn(), onInteract: vi.fn(), onAbility: vi.fn(), onEndTurn: vi.fn(), onRetreat: vi.fn(),
        } as unknown as CombatViewActions;
        const combatView = new CombatView(root);
        combatView.render(encounter, combat, actions, events, onDone);
        return Object.assign(root, { combat, actions, combatView, encounter });
    }

    it("locks the action bar during playback and unlocks it after", () => {
        const root = view([{ type: "phase", phase: "enemy" }, { type: "phase", phase: "player" }]);
        expect(root.querySelector(".combat-action-bar")?.hasAttribute("inert")).toBe(true);
        expect(root.querySelector(".combat-board")?.hasAttribute("inert")).toBe(true);
        vi.advanceTimersByTime(STEP * 2);
        expect(root.querySelector(".combat-action-bar")?.hasAttribute("inert")).toBe(false);
    });

    it("skips playback when the board area is clicked", () => {
        const root = view([{ type: "phase", phase: "enemy" }, { type: "phase", phase: "player" }]);
        root.querySelector<HTMLElement>(".combat-board-wrap")!.click();
        expect(root.querySelector(".combat-action-bar")?.hasAttribute("inert")).toBe(false);
    });

    it("is not inert when there are no events", () => {
        const root = view([]);
        expect(root.querySelector(".combat-action-bar")?.hasAttribute("inert")).toBe(false);
    });

    it("animates the board token, not the unit card", () => {
        const probe = setup().combat.units.find((u) => u.id === "player")!;
        const root = view([{ type: "moved", unitId: "player", from: at(probe.position.q - 1, probe.position.r), path: [probe.position] }]);
        const token = root.querySelector<SVGElement>(".board-tokens [data-unit-id='player']")!;
        const card = root.querySelector<HTMLElement>("button.combat-card[data-unit-id='player']")!;
        expect(token.style.transform).not.toBe("");
        expect(card.style.transform).toBe("");
    });

    it("clamps the rewound health to max health", () => {
        const { root, combat } = setup();
        rewindBoard(root, combat, [{ type: "hit", targetId: "player", sourceId: null, amount: 999, cause: "hazard" }]);
        const token = root.querySelector(".board-tokens [data-unit-id='player']")!;
        const max = combat.units.find((u) => u.id === "player")!.maxHealth;
        expect(token.getAttribute("data-hp")).toBe(String(max));
    });

    it("ignores End Turn, Retreat and card clicks during playback, then accepts them", () => {
        const root = view([{ type: "phase", phase: "enemy" }, { type: "phase", phase: "player" }]);
        const { actions } = root;
        root.querySelector<HTMLElement>(".combat-end-turn")!.click();
        root.querySelector<HTMLElement>(".combat-retreat-button")!.click();
        root.querySelector<HTMLElement>(".combat-card")!.click();
        expect(actions.onEndTurn).not.toHaveBeenCalled();
        expect(root.querySelector(".combat-retreat-button")).not.toBeNull();
        expect(root.querySelector(".combat-banner")).not.toBeNull();
        vi.advanceTimersByTime(STEP * 2);
        root.querySelector<HTMLElement>(".combat-end-turn")!.click();
        expect(actions.onEndTurn).toHaveBeenCalledTimes(1);
    });

    it("hides the next round's intents until playback ends", () => {
        const root = view([{ type: "phase", phase: "enemy" }, { type: "phase", phase: "player" }]);
        expect(root.combat.intents.length).toBeGreaterThan(0);
        expect(root.querySelector(".board-intents")?.getAttribute("visibility")).toBe("hidden");
        vi.advanceTimersByTime(STEP * 2);
        expect(root.querySelector(".board-intents")).not.toBeNull();
        expect(root.querySelector(".board-intents")?.getAttribute("visibility")).toBeNull();
    });

    it("shows intents at once when there are no events", () => {
        const root = view([]);
        expect(root.querySelector(".board-intents")?.getAttribute("visibility")).toBeNull();
    });

    it("calls onDone once, after the replay ends", () => {
        const onDone = vi.fn();
        view([{ type: "phase", phase: "enemy" }, { type: "phase", phase: "player" }], onDone);
        expect(onDone).not.toHaveBeenCalled();
        vi.advanceTimersByTime(STEP);
        expect(onDone).not.toHaveBeenCalled();
        vi.advanceTimersByTime(STEP * 5);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("calls onDone when the replay is skipped", () => {
        const onDone = vi.fn();
        const root = view([{ type: "phase", phase: "enemy" }, { type: "phase", phase: "player" }], onDone);
        root.querySelector<HTMLElement>(".combat-board-wrap")!.click();
        expect(onDone).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(STEP * 5);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("does not call onDone when the replay is cancelled", () => {
        const onDone = vi.fn();
        const root = view([{ type: "phase", phase: "enemy" }, { type: "phase", phase: "player" }], onDone);
        root.combatView.cancel();
        vi.advanceTimersByTime(STEP * 5);
        expect(onDone).not.toHaveBeenCalled();
    });

    it("calls onDone at once when there are no events", () => {
        const onDone = vi.fn();
        view([], onDone);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("does not redraw after cancel", () => {
        const root = view([{ type: "phase", phase: "enemy" }, { type: "phase", phase: "player" }]);
        root.combatView.cancel();
        root.replaceChildren(document.createElement("p"));
        vi.advanceTimersByTime(STEP * 5);
        expect(root.querySelector(".combat-screen")).toBeNull();
    });
});
