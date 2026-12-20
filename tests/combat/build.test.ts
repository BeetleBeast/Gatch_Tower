// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";
import { CombatView } from "../../scripts/combat/build";
import { hexCenter, renderBoard } from "../../scripts/combat/build/board";
import { CombatEngine } from "../../scripts/combat/engine";
import { offsetToHex } from "../../scripts/combat/hex";
import type { ActiveCombat, CombatViewActions } from "../../scripts/shared/types";

const engine = new CombatEngine();
const encounter = COMBAT_ENCOUNTERS["mossCrawler"]!;

function makeActions(combat: ActiveCombat): CombatViewActions & Record<string, ReturnType<typeof vi.fn>> {
    return {
        preview: vi.fn((u, t) => engine.previewAction(combat, u, t)),
        previewInteract: vi.fn((u, t) => engine.previewInteract(combat, u, t)),
        previewAbility: vi.fn((u, t) => engine.previewAbility(combat, u, t)),
        onMove: vi.fn(), onAttack: vi.fn(), onInteract: vi.fn(), onAbility: vi.fn(),
        onEndTurn: vi.fn(), onRetreat: vi.fn(),
    } as never;
}

let root: HTMLElement;
let combat: ActiveCombat;
let actions: ReturnType<typeof makeActions>;

function mount(mutate: (c: ActiveCombat) => void = () => {}): void {
    combat = engine.createCombat(encounter);
    mutate(combat);
    actions = makeActions(combat);
    new CombatView(root).render(encounter, combat, actions, []);
}
const button = (text: string): HTMLButtonElement =>
    [...root.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(text)) as HTMLButtonElement;

beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
});

describe("CombatView", () => {
    it("draws 32 hexes on the 7x5 board", () => {
        mount();
        expect(root.querySelectorAll("svg polygon[data-q]").length).toBe(32);
    });

    it("shows one card per player-side unit", () => {
        mount();
        expect(root.querySelectorAll(".combat-card").length).toBe(2);
    });

    it("shows the team actions in the top-left hex", () => {
        mount();
        const hex = root.querySelector(".combat-actions-hex")!;
        expect(hex.textContent).toContain("3");
        expect(hex.getAttribute("role")).toBe("status");
        expect(hex.getAttribute("aria-label")).toBe("Team actions: 3 of 3");
    });

    it("asks before retreating", () => {
        mount();
        button("Retreat").click();
        expect(actions.onRetreat).not.toHaveBeenCalled();
        expect(root.textContent).toContain("Retreat from this fight? (1 action)");
        button("Yes").click();
        expect(actions.onRetreat).toHaveBeenCalledTimes(1);
    });

    it("No cancels the retreat", () => {
        mount();
        button("Retreat").click();
        button("No").click();
        expect(root.textContent).not.toContain("Retreat from this fight?");
        expect(actions.onRetreat).not.toHaveBeenCalled();
    });

    it("hints at unused actions and ends the turn without confirmation", () => {
        mount((c) => { c.playerActionsRemaining = 2; });
        expect(root.textContent).toContain("2 actions unused");
        button("End Turn").click();
        expect(actions.onEndTurn).toHaveBeenCalledTimes(1);
    });

    it("disables Attack with the reason when no enemy is in reach", () => {
        mount();
        const attack = button("Attack");
        expect(attack.disabled).toBe(true);
        expect(attack.title).toBe("No enemy in reach");
    });

    it("shows at most 5 log lines", () => {
        mount((c) => { c.log = Array.from({ length: 8 }, (_, i) => `line ${i + 1}`); });
        const lines = root.querySelectorAll("details.combat-log li");
        expect(lines.length).toBe(5);
        expect(lines[4]!.textContent).toBe("line 8");
    });

    it("moves through the preview when a hex is clicked in move mode", () => {
        mount();
        const hexOf = (p: Element) => ({ q: Number(p.getAttribute("data-q")), r: Number(p.getAttribute("data-r")) });
        const reachable = [...root.querySelectorAll("svg polygon[data-q]")].find((p) => {
            const preview = engine.previewAction(combat, "player", hexOf(p));
            return preview.ok && preview.kind === "move";
        })!;
        reachable.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(actions.onMove).toHaveBeenCalledWith("player", hexOf(reachable));
    });
});

describe("CombatView state across renders", () => {
    it("keeps the selected unit when rendered again with new combat state", () => {
        mount();
        const view = new CombatView(root);
        view.render(encounter, combat, actions, []);
        (root.querySelector(".combat-card[data-unit-id='moss-ally']") as HTMLElement).click();
        const next = structuredClone(combat);
        next.playerActionsRemaining = 2;
        view.render(encounter, next, makeActions(next), []);
        expect(root.querySelector(".combat-card[data-unit-id='moss-ally']")!.getAttribute("aria-pressed")).toBe("true");
        expect(root.querySelector(".combat-card[data-unit-id='player']")!.getAttribute("aria-pressed")).toBe("false");
    });

    it("activates a focusable hex with the keyboard and keeps focus after redraw", () => {
        mount();
        const hexOf = (p: Element) => ({ q: Number(p.getAttribute("data-q")), r: Number(p.getAttribute("data-r")) });
        const polys = [...root.querySelectorAll("svg polygon[data-q]")];
        expect(polys[0]!.getAttribute("tabindex")).toBe("0");
        expect(polys[0]!.getAttribute("aria-label")).toMatch(/^Row \d+, column \d+/);
        const reachable = polys.find((p) => {
            const preview = engine.previewAction(combat, "player", hexOf(p));
            return preview.ok && preview.kind === "move";
        })!;
        reachable.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        expect(actions.onMove).toHaveBeenCalledWith("player", hexOf(reachable));
        const card = root.querySelector<HTMLElement>(".combat-card[data-unit-id='moss-ally']")!;
        card.focus();
        card.click();
        expect(document.activeElement?.getAttribute("data-focus-key")).toBe("card:moss-ally");
    });
});

describe("renderBoard", () => {
    it("draws unit tokens with HP bars and the right obstacle and hazard classes", () => {
        combat = engine.createCombat(encounter);
        const svg = renderBoard(combat, { selectedUnitId: "player" });
        expect(svg.querySelectorAll("g[data-unit-id]").length).toBe(combat.units.length);
        expect(svg.querySelector("g[data-unit-id='player'] .token-hp")).not.toBeNull();
        expect(svg.querySelectorAll(".hazard").length).toBe(combat.hazards.length);
        expect(svg.querySelectorAll(".obstacle").length).toBeGreaterThan(0);
    });

    it("keeps unfilled tiles clickable, since enemy tokens and terrain let taps through to them", () => {
        // A browser only hit-tests an SVG shape's painted fill; tiles are drawn with `fill: none`.
        combat = engine.createCombat(encounter);
        const svg = renderBoard(combat, { selectedUnitId: "player" });
        const tiles = [...svg.querySelectorAll<SVGPolygonElement>(".hex[data-q]")];
        expect(tiles.length).toBe(combat.cols * combat.rows - Math.ceil(combat.rows / 2));
        for (const tile of tiles) expect(tile.style.pointerEvents).toBe("all");
        expect(svg.querySelector<SVGGElement>("g[data-unit-id='crawler']")!.style.pointerEvents).toBe("none");
    });

    it("places a short-row hex between two long-row hexes", () => {
        const a = hexCenter(offsetToHex({ col: 1, row: 1 }), 30);
        const b = hexCenter(offsetToHex({ col: 2, row: 1 }), 30);
        const mid = hexCenter(offsetToHex({ col: 1, row: 0 }), 30);
        expect(mid.x).toBeCloseTo((a.x + b.x) / 2);
        expect(mid.y).toBeLessThan(a.y);
    });
});
