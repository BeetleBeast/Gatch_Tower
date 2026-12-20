import { describe, expect, it } from "vitest";
import { hexDistance, neighbors, offsetToHex, sameHex } from "../../scripts/combat/hex";
import { findPath, hasLineOfSight, inReach, pathToward } from "../../scripts/combat/pathing";
import type { ActiveCombat, CombatUnit, Hazard, Hex, Obstacle } from "../../scripts/shared/types";

const at = (col: number, row: number): Hex => offsetToHex({ col, row });

function rock(id: string, cell: Hex): Obstacle {
    return { id, shapeId: "rock-small", cells: [cell], blocksMovement: true, blocksReach: true, pushable: true };
}

function unit(id: string, position: Hex, kind: "melee" | "ranged" = "melee", reach = 1): CombatUnit {
    return {
        id, name: id, side: id === "player" ? "player" : "enemy", health: 5, maxHealth: 5, actions: 1, moveRange: 3,
        weapon: { reach, damage: 1, kind }, position, hasMoved: false, slow: 0, pendingSlow: 0, cooldownRemaining: 0,
    };
}

function combat(opts: { cols?: number; rows?: number; units?: CombatUnit[]; obstacles?: Obstacle[]; hazards?: Hazard[] } = {}): ActiveCombat {
    return {
        encounterId: "test", seed: 1, round: 1, cols: opts.cols ?? 7, rows: opts.rows ?? 5,
        units: opts.units ?? [unit("player", at(0, 2))], obstacles: opts.obstacles ?? [], hazards: opts.hazards ?? [],
        intents: [], playerActions: 3, playerActionsRemaining: 3, phase: "player",
        movingCellInterval: 3, actionsSinceTerrainMove: 0, log: [],
    };
}

describe("findPath", () => {
    it("goes around a rock", () => {
        const c = combat({ obstacles: [rock("r", at(2, 2))] });
        const path = findPath(c, "player", at(4, 2));
        expect(path).not.toBeNull();
        const steps = path as Hex[];
        expect(sameHex(steps[steps.length - 1] as Hex, at(4, 2))).toBe(true);
        expect(steps.some((h) => sameHex(h, at(2, 2)))).toBe(false);
        let previous = at(0, 2);
        for (const h of steps) {
            expect(hexDistance(previous, h)).toBe(1);
            previous = h;
        }
    });

    it("is null when the target is walled in", () => {
        const target = at(4, 2);
        const c = combat({ obstacles: neighbors(target).map((h, i) => rock(`w${i}`, h)) });
        expect(findPath(c, "player", target)).toBeNull();
    });

    it("may end on deep moss but never passes through it", () => {
        const wall = [rock("a", at(2, 0)), rock("b", at(2, 2))];
        const c = combat({
            cols: 5, rows: 3, units: [unit("player", at(0, 1))], obstacles: wall,
            hazards: [{ kind: "deepMoss", position: at(2, 1) }],
        });
        expect(findPath(c, "player", at(3, 1))).toBeNull();
        const onto = findPath(c, "player", at(2, 1));
        expect(onto).toHaveLength(2);
        expect(sameHex((onto as Hex[])[1] as Hex, at(2, 1))).toBe(true);
    });
});

describe("pathToward", () => {
    it("heads for a hex next to the target and cuts to maxSteps", () => {
        const c = combat({ units: [unit("player", at(0, 2)), unit("e", at(5, 2))] });
        const full = pathToward(c, "player", at(5, 2), 10);
        expect(hexDistance(full[full.length - 1] as Hex, at(5, 2))).toBe(1);
        expect(pathToward(c, "player", at(5, 2), 2)).toEqual(full.slice(0, 2));
    });

    it("is empty when already adjacent or unreachable", () => {
        const c = combat({ units: [unit("player", at(0, 2)), unit("e", at(1, 2))] });
        expect(pathToward(c, "player", at(1, 2), 3)).toEqual([]);
        const target = at(4, 2);
        const walled = combat({ units: [unit("player", at(0, 2)), unit("e", target)], obstacles: neighbors(target).map((h, i) => rock(`w${i}`, h)) });
        expect(pathToward(walled, "player", target, 3)).toEqual([]);
    });
});

describe("line of sight and reach", () => {
    it("blocks a ranged weapon behind a rock, but not units", () => {
        const archer = unit("player", at(0, 2), "ranged", 6);
        const c = combat({ units: [archer, unit("mid", at(2, 2))], obstacles: [rock("r", at(3, 2))] });
        expect(hasLineOfSight(c, at(0, 2), at(2, 2))).toBe(true);
        expect(inReach(c, archer, at(2, 2))).toBe(true);
        expect(inReach(c, archer, at(4, 2))).toBe(false);
        expect(inReach(c, archer, at(7, 2))).toBe(false);
    });

    it("lets a melee weapon hit an adjacent target next to a rock", () => {
        const fighter = unit("player", at(0, 2));
        const c = combat({ units: [fighter], obstacles: [rock("r", at(2, 2))] });
        expect(inReach(c, fighter, at(1, 2))).toBe(true);
        expect(inReach(c, fighter, at(2, 2))).toBe(false);
    });
});
