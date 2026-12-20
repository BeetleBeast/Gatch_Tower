// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";
import { CombatView } from "../../scripts/combat/build";
import { renderBoard } from "../../scripts/combat/build/board";
import { commitPreview, DragController, drawArrow } from "../../scripts/combat/build/drag";
import { CombatEngine } from "../../scripts/combat/engine";
import { hexDistance, offsetToHex } from "../../scripts/combat/hex";
import type { ActionPreview, ActiveCombat, CombatViewActions, Hex } from "../../scripts/shared/types";

const at = (q: number, r: number): Hex => ({ q, r });
const okMove: ActionPreview = { ok: true, reason: "", kind: "move", path: [at(1, 0), at(2, 0)], cost: 1, threatenedBy: [] };
const bad: ActionPreview = { ok: false, reason: "Tile is blocked", kind: "move", path: [], cost: 0, threatenedBy: [] };

function controller(preview: ActionPreview) {
    const commit = vi.fn();
    return { drag: new DragController(() => preview, commit), commit };
}

describe("DragController", () => {
    it("does not commit an invalid drop", () => {
        const { drag, commit } = controller(bad);
        drag.start("player", at(0, 0));
        expect(drag.over(at(3, 0))?.ok).toBe(false);
        drag.drop();
        expect(commit).not.toHaveBeenCalled();
        expect(drag.active).toBe(false);
    });

    it("commits a valid move once with the preview", () => {
        const { drag, commit } = controller(okMove);
        drag.start("player", at(0, 0));
        drag.over(at(2, 0));
        drag.drop();
        drag.drop();
        expect(commit).toHaveBeenCalledTimes(1);
        expect(commit).toHaveBeenCalledWith("player", at(2, 0), okMove);
    });

    it("cancel clears the drag", () => {
        const { drag, commit } = controller(okMove);
        drag.start("player", at(0, 0));
        drag.over(at(2, 0));
        drag.cancel();
        expect(drag.active).toBe(false);
        expect(drag.last).toBeNull();
        drag.drop();
        expect(commit).not.toHaveBeenCalled();
    });

    it("leaving the board clears the preview and drops nothing", () => {
        const { drag, commit } = controller(okMove);
        drag.start("player", at(0, 0));
        drag.over(at(2, 0));
        expect(drag.over(null)).toBeNull();
        drag.drop();
        expect(commit).not.toHaveBeenCalled();
    });

    it("dropping on the unit's own hex cancels", () => {
        const { drag, commit } = controller(okMove);
        drag.start("player", at(0, 0));
        drag.over(at(0, 0));
        drag.drop();
        expect(commit).not.toHaveBeenCalled();
    });

    it("passes attacks through for the view to map to the target", () => {
        const attack: ActionPreview = { ...okMove, kind: "attack", path: [] };
        const { drag, commit } = controller(attack);
        drag.start("player", at(0, 0));
        drag.over(at(1, 0));
        drag.drop();
        expect(commit).toHaveBeenCalledWith("player", at(1, 0), attack);
    });
});

describe("drawArrow", () => {
    const svg = () => renderBoard(new CombatEngine().createCombat(COMBAT_ENCOUNTERS["mossCrawler"]!), { selectedUnitId: "player" });

    it("marks invalid arrows and shows the reason", () => {
        const board = svg();
        drawArrow(board, at(0, 0), bad, at(3, 0));
        expect(board.querySelector(".combat-arrow--invalid")).not.toBeNull();
        expect(board.querySelector(".combat-arrow-message")?.textContent).toBe("Tile is blocked");
    });

    it("shows the step count on a move and replaces the previous arrow", () => {
        const board = svg();
        drawArrow(board, at(0, 0), okMove);
        drawArrow(board, at(0, 0), okMove);
        expect(board.querySelectorAll(".combat-arrow").length).toBe(1);
        expect(board.querySelector(".combat-arrow-tip")?.textContent).toBe("2");
        expect(board.querySelector(".combat-arrow--invalid")).toBeNull();
    });

    it("uses glyphs for attack and interact and flags threats", () => {
        const board = svg();
        drawArrow(board, at(0, 0), { ...okMove, kind: "attack", path: [], threatenedBy: ["x"] }, at(1, 0));
        expect(board.querySelector(".combat-arrow-tip")?.textContent).toBe("\u2694");
        expect(board.querySelector(".combat-arrow--threatened")).not.toBeNull();
        drawArrow(board, at(0, 0), { ...okMove, kind: "shove", path: [] }, at(1, 0));
        expect(board.querySelector(".combat-arrow-tip")?.textContent).toBe("\u270B");
    });
});

describe("commitPreview", () => {
    const combat = new CombatEngine().createCombat(COMBAT_ENCOUNTERS["mossCrawler"]!);
    const mk = () => ({ onMove: vi.fn(), onAttack: vi.fn(), onInteract: vi.fn() }) as unknown as CombatViewActions & Record<string, ReturnType<typeof vi.fn>>;
    it("maps attack to onAttack with the target's id", () => {
        const enemy = combat.units.find((u) => u.side === "enemy")!;
        const a = mk();
        commitPreview(a, combat, "player", enemy.position, { ...okMove, kind: "attack", path: [] });
        expect(a.onAttack).toHaveBeenCalledWith("player", enemy.id);
    });
    it("maps shove to onInteract and move to onMove", () => {
        const a = mk();
        commitPreview(a, combat, "player", at(1, 1), { ...okMove, kind: "shove", path: [] });
        expect(a.onInteract).toHaveBeenCalledWith("player", at(1, 1));
        commitPreview(a, combat, "player", at(1, 1), okMove);
        expect(a.onMove).toHaveBeenCalledWith("player", at(1, 1));
    });
});

describe("intent overlay", () => {
    const engine = new CombatEngine();
    it("draws moves, strike tiles with badges, and hot intents", () => {
        const combat = engine.createCombat(COMBAT_ENCOUNTERS["mossCrawler"]!);
        const intent = combat.intents[0]!;
        const hot = renderBoard(combat, { selectedUnitId: "player", hotIntentUnitIds: [intent.unitId] });
        expect(hot.querySelector(".intent.is-hot")).not.toBeNull();
        expect(hot.querySelectorAll(".intent-strike").length).toBe(intent.strikeTiles.length);
        if (intent.strikeTiles.length) expect(hot.querySelector(".intent-badge")?.textContent).toContain(String(intent.order));
        const cold = renderBoard(combat, { selectedUnitId: "player" });
        expect(cold.querySelector(".intent.is-hot")).toBeNull();
    });
});

describe("CombatView drag", () => {
    const engine = new CombatEngine();
    const encounter = COMBAT_ENCOUNTERS["mossCrawler"]!;
    let root: HTMLElement;
    let combat: ActiveCombat;
    let actions: CombatViewActions & Record<string, ReturnType<typeof vi.fn>>;

    function mount(mutate: (c: ActiveCombat) => void = () => {}): void {
        combat = engine.createCombat(encounter);
        mutate(combat);
        actions = {
            preview: vi.fn((u, t) => engine.previewAction(combat, u, t)),
            previewInteract: vi.fn((u, t) => engine.previewInteract(combat, u, t)),
            previewAbility: vi.fn((u, t) => engine.previewAbility(combat, u, t)),
            onMove: vi.fn(), onAttack: vi.fn(), onInteract: vi.fn(), onAbility: vi.fn(),
            onEndTurn: vi.fn(), onRetreat: vi.fn(),
        } as never;
        new CombatView(root).render(encounter, combat, actions, []);
    }
    const polyAt = (h: Hex) => root.querySelector(`polygon[data-q='${h.q}'][data-r='${h.r}']`)!;
    const fire = (el: Element, type: string, init: MouseEventInit = {}) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));

    beforeEach(() => {
        root = document.createElement("div");
        document.body.replaceChildren(root);
    });

    it("shows an invalid arrow for a move beyond the limit and does not move", () => {
        mount();
        const player = combat.units.find((u) => u.id === "player")!;
        const far = [...root.querySelectorAll("polygon[data-q]")].find((p) =>
            hexDistance(player.position, at(Number(p.getAttribute("data-q")), Number(p.getAttribute("data-r")))) === 3
            && actions.preview("player", at(Number(p.getAttribute("data-q")), Number(p.getAttribute("data-r")))).reason === "Can't move above limit '2'")!;
        expect(far).toBeDefined();
        fire(root.querySelector("g[data-unit-id='player']")!, "pointerdown", { button: 0 });
        fire(far, "pointermove");
        fire(far, "pointerup");
        expect(root.querySelector(".combat-arrow--invalid")).not.toBeNull();
        expect(root.querySelector(".combat-arrow-message")?.textContent).toBe("Can't move above limit '2'");
        expect(actions.onMove).not.toHaveBeenCalled();
    });

    it("commits a valid drag through onMove", () => {
        mount();
        const near = [...root.querySelectorAll("polygon[data-q]")].find((p) => {
            const h = at(Number(p.getAttribute("data-q")), Number(p.getAttribute("data-r")));
            const pv = engine.previewAction(combat, "player", h);
            return pv.ok && pv.kind === "move";
        })!;
        fire(root.querySelector("g[data-unit-id='player']")!, "pointerdown", { button: 0 });
        fire(near, "pointermove");
        expect(root.querySelector(".combat-arrow")).not.toBeNull();
        fire(near, "pointerup");
        expect(actions.onMove).toHaveBeenCalledTimes(1);
    });

    it("cancels on Escape and on dropping on its own hex", () => {
        mount();
        const near = [...root.querySelectorAll("polygon[data-q]")].find((p) => {
            const h = at(Number(p.getAttribute("data-q")), Number(p.getAttribute("data-r")));
            const pv = engine.previewAction(combat, "player", h);
            return pv.ok && pv.kind === "move";
        })!;
        fire(root.querySelector("g[data-unit-id='player']")!, "pointerdown", { button: 0 });
        fire(near, "pointermove");
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        fire(near, "pointerup");
        expect(actions.onMove).not.toHaveBeenCalled();
        expect(root.querySelector(".combat-arrow")).toBeNull();

        const own = polyAt(combat.units.find((u) => u.id === "player")!.position);
        fire(root.querySelector("g[data-unit-id='player']")!, "pointerdown", { button: 0 });
        fire(own, "pointermove");
        fire(own, "pointerup");
        expect(actions.onMove).not.toHaveBeenCalled();
    });

    it("does not start a drag on an enemy token", () => {
        mount();
        const enemy = combat.units.find((u) => u.side === "enemy")!;
        fire(root.querySelector(`g[data-unit-id='${enemy.id}']`) ?? polyAt(enemy.position), "pointerdown", { button: 0 });
        fire(polyAt(offsetToHex({ col: 0, row: 1 })), "pointermove");
        expect(root.querySelector(".combat-arrow")).toBeNull();
    });

    it("tapping a token selects it", () => {
        mount();
        fire(root.querySelector("g[data-unit-id='moss-ally']")!, "pointerdown", { button: 0 });
        fire(root.querySelector("g[data-unit-id='moss-ally']")!, "pointerup");
        expect(root.querySelector(".combat-card[data-unit-id='moss-ally']")!.getAttribute("aria-pressed")).toBe("true");
    });

    it("never commits a drag released off the board, even in Interact mode", () => {
        mount();
        (root.querySelector("button[data-combat-mode='interact']") as HTMLButtonElement).click();
        const ally = root.querySelector("g[data-unit-id='moss-ally']")!;
        fire(ally, "pointerdown", { button: 0 });
        fire(root.querySelector("polygon[data-q]")!, "pointermove");
        fire(document.body, "pointerup");
        expect(actions.onInteract).not.toHaveBeenCalled();
        expect(actions.onAbility).not.toHaveBeenCalled();
        expect(root.querySelector(".combat-arrow--invalid, .combat-arrow")).toBeNull();
    });

    it("recovers from pointercancel so a new drag works", () => {
        mount();
        const token = root.querySelector("g[data-unit-id='player']")!;
        fire(token, "pointerdown", { button: 0 });
        document.dispatchEvent(new Event("pointercancel", { bubbles: true }));
        const near = [...root.querySelectorAll("polygon[data-q]")].find((p) => {
            const pv = engine.previewAction(combat, "player", at(Number(p.getAttribute("data-q")), Number(p.getAttribute("data-r"))));
            return pv.ok && pv.kind === "move";
        })!;
        fire(root.querySelector("g[data-unit-id='player']")!, "pointerdown", { button: 0 });
        fire(near, "pointermove");
        fire(near, "pointerup");
        expect(actions.onMove).toHaveBeenCalledTimes(1);
    });

    it("marks an invalid drop as dropped so only then it fades", () => {
        mount();
        const player = combat.units.find((u) => u.id === "player")!;
        const far = [...root.querySelectorAll("polygon[data-q]")].find((p) => {
            const h = at(Number(p.getAttribute("data-q")), Number(p.getAttribute("data-r")));
            return hexDistance(player.position, h) === 3 && actions.preview("player", h).reason === "Can't move above limit '2'";
        })!;
        fire(root.querySelector("g[data-unit-id='player']")!, "pointerdown", { button: 0 });
        fire(far, "pointermove");
        expect(root.querySelector(".combat-arrow--dropped")).toBeNull();
        fire(far, "pointerup");
        expect(root.querySelector(".combat-arrow--dropped")).not.toBeNull();
    });

    it("heats an intent while the drag is over its strike tile, and cools it after", () => {
        const reachable = (c: ActiveCombat): Hex[] => [...root.querySelectorAll("polygon[data-q]")]
            .map((p) => at(Number(p.getAttribute("data-q")), Number(p.getAttribute("data-r"))))
            .filter((h) => { const pv = engine.previewAction(c, "player", h); return pv.ok && pv.kind === "move"; });
        // Find a tile first, then build the intent around it.
        mount();
        const [tile, other] = reachable(combat) as [Hex, Hex];
        const enemy = combat.units.find((u) => u.side === "enemy")!;
        mount((c) => {
            c.intents = [{ unitId: enemy.id, order: 1, planId: "t", planName: "t", moveTo: null, moveSteps: 0, strikeTiles: [tile], tileDamage: 2, strikeUnit: null }];
        });
        const selector = `.intent[data-intent-unit='${enemy.id}']`;
        expect(root.querySelector(selector)).not.toBeNull();
        expect(root.querySelector(selector)!.classList.contains("is-hot")).toBe(false);
        fire(root.querySelector("g[data-unit-id='player']")!, "pointerdown", { button: 0 });
        fire(polyAt(tile), "pointermove");
        expect(actions.preview("player", tile).threatenedBy).toContain(enemy.id);
        expect(root.querySelector(selector)!.classList.contains("is-hot")).toBe(true);
        fire(polyAt(other), "pointermove");
        expect(root.querySelector(selector)!.classList.contains("is-hot")).toBe(false);
    });
});
