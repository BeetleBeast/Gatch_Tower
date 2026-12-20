import { describe, expect, it } from "vitest";
import { ABILITIES } from "../../scripts/chapters/abilities";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";
import { OBSTACLE_SHAPES } from "../../scripts/chapters/obstacles";
import { validateEncounter } from "../../scripts/combat/validate";
import type { CombatEncounterDefinition, CombatUnitDefinition } from "../../scripts/shared/types";

const base = COMBAT_ENCOUNTERS.mossCrawler as CombatEncounterDefinition;
const crawler = base.enemies[0] as CombatUnitDefinition;
const mossling = base.allies?.[0] as CombatUnitDefinition;

function withEnemy(patch: Partial<CombatUnitDefinition>): CombatEncounterDefinition {
    return { ...base, enemies: [{ ...crawler, ...patch }] };
}

describe("validateEncounter", () => {
    it("accepts the Moss Crawler", () => {
        expect(() => validateEncounter(base)).not.toThrow();
    });

    it("rejects cols out of range", () => {
        expect(() => validateEncounter({ ...base, board: { ...base.board, cols: 3 } })).toThrow();
        expect(() => validateEncounter({ ...base, board: { ...base.board, cols: 10 } })).toThrow();
    });

    it("rejects rows out of range", () => {
        expect(() => validateEncounter({ ...base, board: { ...base.board, rows: 2 } })).toThrow();
        expect(() => validateEncounter({ ...base, board: { ...base.board, rows: 10 } })).toThrow();
    });

    it("rejects an unknown shapeId", () => {
        expect(() => validateEncounter({ ...base, obstacles: [{ shapeId: "nope" }] })).toThrow();
    });

    it("rejects an unknown abilityId on the player", () => {
        expect(() => validateEncounter({ ...base, player: { ...base.player, abilityId: "nope" } })).toThrow();
    });

    it("rejects an unknown abilityId on a unit", () => {
        expect(() => validateEncounter(withEnemy({ abilityId: "nope" }))).toThrow();
    });

    it("rejects an enemy without plans", () => {
        expect(() => validateEncounter(withEnemy({ plans: [] }))).toThrow();
        const { plans: _plans, ...noPlans } = crawler;
        expect(() => validateEncounter({ ...base, enemies: [noPlans] })).toThrow();
    });

    it("rejects a plan with more steps than actions", () => {
        const step = { type: "approach", steps: 1 } as const;
        const plans = [{ id: "long", name: "Long", weight: 1, steps: [step, step, step] }];
        expect(() => validateEncounter(withEnemy({ plans }))).toThrow();
    });

    it("rejects a plan with non-positive weight", () => {
        const plans = [{ id: "p", name: "P", weight: 0, steps: [{ type: "approach", steps: 1 } as const] }];
        expect(() => validateEncounter(withEnemy({ plans }))).toThrow();
    });

    it("rejects weapon reach below 1", () => {
        expect(() => validateEncounter(withEnemy({ weapon: { reach: 0, damage: 1, kind: "melee" } }))).toThrow();
        expect(() => validateEncounter({ ...base, player: { ...base.player, weapon: { reach: 0, damage: 1, kind: "melee" } } })).toThrow();
    });

    it("rejects negative moveRange", () => {
        expect(() => validateEncounter(withEnemy({ moveRange: -1 }))).toThrow();
        expect(() => validateEncounter({ ...base, player: { ...base.player, moveRange: -1 } })).toThrow();
    });

    it("rejects duplicate unit ids", () => {
        expect(() => validateEncounter({ ...base, enemies: [crawler, { ...crawler }] })).toThrow();
        expect(() => validateEncounter(withEnemy({ id: mossling.id }))).toThrow();
    });

    it("rejects an ally on the wrong side", () => {
        expect(() => validateEncounter({ ...base, allies: [{ ...mossling, side: "enemy" }] })).toThrow();
    });

    it("rejects an enemy on the player side", () => {
        expect(() => validateEncounter(withEnemy({ side: "player" }))).toThrow();
    });

    it("rejects an off-board authored position", () => {
        expect(() => validateEncounter({ ...base, allies: [{ ...mossling, position: { col: 9, row: 2 } }] })).toThrow();
        // row 2 is short: 7 cols means 6 hexes, so col 6 is off the board
        expect(() => validateEncounter(withEnemy({ position: { col: 6, row: 2 } }))).toThrow();
    });

    it("rejects an off-board hazard position", () => {
        expect(() => validateEncounter({ ...base, hazards: [{ kind: "thorns", position: { col: 0, row: 9 } }] })).toThrow();
    });

    it("rejects a moving cell interval below 1 or not a whole number", () => {
        expect(() => validateEncounter({ ...base, board: { ...base.board, movingCellInterval: 0 } })).toThrow();
        expect(() => validateEncounter({ ...base, board: { ...base.board, movingCellInterval: -2 } })).toThrow();
        expect(() => validateEncounter({ ...base, board: { ...base.board, movingCellInterval: 1.5 } })).toThrow();
        expect(() => validateEncounter({ ...base, board: { ...base.board, movingCellInterval: Number.NaN } })).toThrow();
        expect(() => validateEncounter({ ...base, board: { ...base.board, movingCellInterval: 3 } })).not.toThrow();
    });

    it("rejects two authored units on the same hex", () => {
        expect(() => validateEncounter(withEnemy({ position: mossling.position! }))).toThrow(/same hex/);
    });

    it("rejects an ally on the protagonist's start hex", () => {
        // The protagonist starts at col 0 of the middle row.
        const start = { col: 0, row: Math.floor(base.board.rows / 2) };
        expect(() => validateEncounter({ ...base, allies: [{ ...mossling, position: start }] })).toThrow(/same hex/);
        expect(() => validateEncounter(withEnemy({ position: start }))).toThrow(/same hex/);
    });

    it("uses injected shape and ability libraries", () => {
        expect(() => validateEncounter(base, {}, ABILITIES)).toThrow();
        expect(() => validateEncounter(base, OBSTACLE_SHAPES, {})).toThrow();
    });
});

describe("obstacle shapes", () => {
    it("starts every shape at the origin", () => {
        for (const shape of Object.values(OBSTACLE_SHAPES)) {
            expect(shape.cells[0]).toEqual({ q: 0, r: 0 });
        }
    });

    it("defines the documented shapes", () => {
        expect(OBSTACLE_SHAPES["rock-small"]?.cells).toHaveLength(1);
        expect(OBSTACLE_SHAPES["rock-pair"]?.cells).toHaveLength(2);
        expect(OBSTACLE_SHAPES["rock-arc"]?.cells).toHaveLength(3);
        expect(OBSTACLE_SHAPES["boulder"]?.cells).toHaveLength(7);
        expect(OBSTACLE_SHAPES["boulder"]?.pushable).toBe(false);
        expect(OBSTACLE_SHAPES["moss-1"]?.blocksReach).toBe(false);
    });
});

describe("Moss Crawler content", () => {
    it("matches the design", () => {
        expect(base.board).toEqual({ cols: 7, rows: 5, seed: 1042 });
        expect(base.hazards).toEqual([{ kind: "thorns", position: { col: 3, row: 2 } }]);
        expect(crawler.guard).toBe(2);
        expect(crawler.plans?.map((p) => p.weight)).toEqual([2, 1]);
    });
});
