import { describe, expect, it } from "vitest";
import { CombatEngine } from "../../scripts/combat/engine";
import { offsetToHex } from "../../scripts/combat/hex";
import type { ActiveCombat, CombatEncounterDefinition, Hex, Obstacle } from "../../scripts/shared/types";

const engine = new CombatEngine();
const at = (col: number, row: number) => offsetToHex({ col, row });

function encounter(abilityId: string): CombatEncounterDefinition {
    return {
        id: "abilities", title: "Abilities", description: "",
        board: { cols: 7, rows: 5, seed: 3 },
        player: { health: 30, actions: 3, moveRange: 3, weapon: { reach: 1, damage: 5, kind: "melee" }, abilityId },
        enemies: [{
            id: "crawler", name: "Crawler", side: "enemy", health: 20, actions: 1, moveRange: 1,
            weapon: { reach: 1, damage: 1, kind: "melee" }, position: { col: 2, row: 2 },
            plans: [{ id: "bite", name: "Bite", weight: 1, steps: [{ type: "strikeUnit", damage: 1 }] }],
        }],
        outcomes: { victory: {}, retreat: {}, defeat: {} },
    };
}

function rock(id: string, cells: Hex[]): Obstacle {
    return { id, shapeId: "rock-small", cells, blocksMovement: true, blocksReach: true, pushable: true };
}

function setup(abilityId: string, mutate: (c: ActiveCombat) => void = () => {}): ActiveCombat {
    const c = engine.createCombat(encounter(abilityId));
    c.obstacles = [];
    c.hazards = [];
    c.units.find((u) => u.id === "player")!.position = at(1, 2);
    c.units.find((u) => u.id === "crawler")!.position = at(2, 2);
    mutate(c);
    return c;
}
const unit = (c: ActiveCombat, id: string) => c.units.find((u) => u.id === id)!;

describe("heave", () => {
    it("pushes the enemy 2 hexes", () => {
        const { combat } = engine.useAbility(setup("heave"), "player", at(2, 2));
        expect(unit(combat, "crawler").position).toEqual(at(4, 2));
        expect(unit(combat, "crawler").health).toBe(20);
        expect(combat.playerActionsRemaining).toBe(1);
    });

    it("bumps double damage into a rock after 1 hex", () => {
        const c = setup("heave", (s) => { s.obstacles = [rock("r", [at(4, 2)])]; });
        const { combat } = engine.useAbility(c, "player", at(2, 2));
        expect(unit(combat, "crawler").position).toEqual(at(3, 2));
        expect(unit(combat, "crawler").health).toBe(18);
    });

    it("costs 2 and is unusable with 1 action left", () => {
        const c = setup("heave", (s) => { s.playerActionsRemaining = 1; });
        const preview = engine.previewAbility(c, "player", at(2, 2));
        expect(preview.ok).toBe(false);
        expect(preview.reason).toBe("No team actions left");
        expect(engine.previewAbility(setup("heave"), "player", at(2, 2)).cost).toBe(2);
    });

    it("is blocked in the same round and usable after one round end", () => {
        const { combat } = engine.useAbility(setup("heave"), "player", at(2, 2));
        expect(unit(combat, "player").cooldownRemaining).toBe(1);
        combat.units.find((u) => u.id === "crawler")!.position = at(2, 2);
        expect(engine.previewAbility(combat, "player", at(2, 2)).reason).toBe("Ability on cooldown (1)");
        const round2 = engine.endPlayerTurn(combat).combat;
        expect(unit(round2, "player").cooldownRemaining).toBe(0);
        round2.units.find((u) => u.id === "crawler")!.position = at(2, 2);
        expect(engine.previewAbility(round2, "player", at(2, 2)).ok).toBe(true);
    });

    it("rejects out of range and empty targets", () => {
        expect(engine.previewAbility(setup("heave"), "player", at(4, 2)).reason).toBe("Out of range");
        expect(engine.previewAbility(setup("heave"), "player", at(1, 1)).reason).toBe("No valid target");
    });

    it("cannot target its own user", () => {
        const c = setup("heave");
        expect(engine.previewAbility(c, "player", at(1, 2))).toMatchObject({ ok: false, reason: "No valid target" });
        expect(() => engine.useAbility(c, "player", at(1, 2))).toThrow("No valid target");
    });

    it("reports no ability", () => {
        const c = setup("heave", (s) => { delete unit(s, "player").abilityId; });
        expect(engine.previewAbility(c, "player", at(2, 2)).reason).toBe("No ability");
    });
});

describe("overgrow", () => {
    it("creates a moss obstacle at range 2 that blocks movement", () => {
        const { combat, events } = engine.useAbility(setup("overgrow"), "player", at(3, 2));
        const moss = combat.obstacles.find((o) => o.shapeId === "moss-1")!;
        expect(moss.cells).toEqual([at(3, 2)]);
        expect(moss.blocksMovement).toBe(true);
        expect(events).toContainEqual({ type: "obstacle", id: moss.id, change: "created" });
        expect(engine.previewAction(combat, "player", at(3, 2)).ok).toBe(false);
    });

    it("lasts 2 rounds then expires", () => {
        const { combat } = engine.useAbility(setup("overgrow"), "player", at(3, 2));
        const r2 = engine.endPlayerTurn(combat);
        expect(r2.combat.obstacles).toHaveLength(1);
        const r3 = engine.endPlayerTurn(r2.combat);
        expect(r3.combat.obstacles).toHaveLength(0);
        expect(r3.events.some((e) => e.type === "obstacle" && e.change === "expired")).toBe(true);
    });

    it("is blocked after one round end and usable after two", () => {
        const { combat } = engine.useAbility(setup("overgrow"), "player", at(3, 2));
        expect(engine.previewAbility(combat, "player", at(3, 1)).reason).toBe("Ability on cooldown (2)");
        const r2 = engine.endPlayerTurn(combat).combat;
        expect(engine.previewAbility(r2, "player", at(3, 1)).reason).toBe("Ability on cooldown (1)");
        const r3 = engine.endPlayerTurn(r2).combat;
        expect(engine.previewAbility(r3, "player", at(3, 1)).ok).toBe(true);
    });

    it("rejects an occupied hex", () => {
        const preview = engine.previewAbility(setup("overgrow"), "player", at(2, 2));
        expect(preview.ok).toBe(false);
        expect(preview.reason).toBe("No valid target");
    });
});
