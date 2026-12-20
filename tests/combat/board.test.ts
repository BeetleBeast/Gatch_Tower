import { afterEach, describe, expect, it, vi } from "vitest";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";
import { hazardAt, isPassable, obstacleAt, setupBoard, unitAt } from "../../scripts/combat/board";
import { boardHexes, hexKey, hexToOffset, isOnBoard, neighbors, offsetToHex, sameHex } from "../../scripts/combat/hex";
import { createRandom } from "../../scripts/combat/random";
import type { ActiveCombat, CombatEncounterDefinition } from "../../scripts/shared/types";

const moss = COMBAT_ENCOUNTERS.mossCrawler as CombatEncounterDefinition;

function setup(e: CombatEncounterDefinition, seed: number) {
    return setupBoard(e, createRandom(seed));
}

function asCombat(e: CombatEncounterDefinition, seed: number): ActiveCombat {
    const board = setup(e, seed);
    return {
        encounterId: e.id, seed, round: 1, cols: e.board.cols, rows: e.board.rows, ...board,
        intents: [], playerActions: 3, playerActionsRemaining: 3, phase: "player",
        movingCellInterval: 3, actionsSinceTerrainMove: 0, log: [],
    };
}

function reachableAll(c: ActiveCombat): boolean {
    const start = c.units.find((u) => u.id === "player")!.position;
    const seen = new Set([hexKey(start)]);
    const queue = [start];
    while (queue.length) {
        const h = queue.shift()!;
        for (const n of neighbors(h)) {
            if (!isOnBoard(n, c.cols, c.rows) || seen.has(hexKey(n))) continue;
            if (c.obstacles.some((o) => o.blocksMovement && o.cells.some((x) => sameHex(x, n)))) continue;
            seen.add(hexKey(n));
            queue.push(n);
        }
    }
    return c.units.every((u) => seen.has(hexKey(u.position)));
}

afterEach(() => vi.restoreAllMocks());

describe("setupBoard", () => {
    it("is identical for the same seed and differs for another", () => {
        expect(setup(moss, 1042)).toEqual(setup(moss, 1042));
        expect(setup(moss, 1043)).not.toEqual(setup(moss, 1042));
    });

    it("places the protagonist, authored units and thorns", () => {
        const b = setup(moss, 1042);
        const player = b.units.find((u) => u.id === "player")!;
        expect(player.position).toEqual(offsetToHex({ col: 0, row: 2 }));
        expect(player.name).toBe("You");
        expect(b.hazards[0]).toEqual({ kind: "thorns", position: offsetToHex({ col: 3, row: 2 }) });
        expect(b.units.find((u) => u.id === "moss-ally")!.position).toEqual(offsetToHex({ col: 1, row: 2 }));
    });

    it("puts unplaced enemies in the enemy start area", () => {
        for (let seed = 0; seed < 30; seed += 1) {
            const b = setup(moss, seed);
            const { col, row } = hexToOffset(b.units.find((u) => u.id === "crawler")!.position);
            expect(col).toBeGreaterThanOrEqual(row % 2 === 0 ? 7 - 3 : 7 - 2);
        }
    });

    it("caps protagonist health", () => {
        const b = setupBoard(moss, createRandom(1), undefined, 40);
        const player = b.units.find((u) => u.id === "player")!;
        expect(player.health).toBe(40);
        expect(player.maxHealth).toBe(40);
    });

    it("falls back to no obstacles with a warning when layout is impossible", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const e: CombatEncounterDefinition = {
            ...moss, board: { cols: 4, rows: 3, seed: 1 },
            obstacles: Array.from({ length: 6 }, () => ({ shapeId: "boulder" })), hazards: [],
        };
        expect(setup(e, 1).obstacles).toEqual([]);
        expect(warn).toHaveBeenCalled();
    });

    it("keeps obstacles off units and every unit reachable", () => {
        const e: CombatEncounterDefinition = {
            ...moss, board: { cols: 9, rows: 7, seed: 1 },
            obstacles: [{ shapeId: "rock-arc" }, { shapeId: "rock-arc" }, { shapeId: "rock-arc" }],
        };
        vi.spyOn(console, "warn").mockImplementation(() => {});
        let placed = 0;
        for (let seed = 0; seed < 50; seed += 1) {
            const c = asCombat(e, seed);
            if (c.obstacles.length === 3) placed += 1;
            const keys = c.obstacles.flatMap((o) => o.cells.map(hexKey));
            expect(new Set(keys).size).toBe(keys.length);
            for (const o of c.obstacles) for (const cell of o.cells) {
                expect(isOnBoard(cell, 9, 7)).toBe(true);
                expect(c.units.some((u) => sameHex(u.position, cell))).toBe(false);
            }
            expect(reachableAll(c)).toBe(true);
        }
        expect(placed).toBeGreaterThanOrEqual(40);
    });

    it("keeps every obstacle cell out of both start areas", () => {
        const e: CombatEncounterDefinition = {
            ...moss, board: { cols: 7, rows: 5, seed: 1 },
            obstacles: [{ shapeId: "rock-arc" }, { shapeId: "rock-pair" }],
        };
        vi.spyOn(console, "warn").mockImplementation(() => {});
        let cells = 0;
        for (let seed = 0; seed < 50; seed += 1) {
            for (const o of setup(e, seed).obstacles) for (const cell of o.cells) {
                cells += 1;
                const { col, row } = hexToOffset(cell);
                expect(col).toBeGreaterThan(1);
                expect(col).toBeLessThan(row % 2 === 0 ? 7 - 3 : 7 - 2);
            }
        }
        expect(cells).toBeGreaterThan(0);
    });

    it("adds moving cells last, with a next hex", () => {
        const e: CombatEncounterDefinition = { ...moss, board: { cols: 7, rows: 5, movingCells: 2 }, obstacles: [] };
        const b = setup(e, 5);
        expect(b.obstacles).toHaveLength(2);
        for (const o of b.obstacles) {
            expect(o.shapeId).toBe("rock-small");
            expect(o.moving).toBeDefined();
        }
    });

    it("places counted hazards outside start areas", () => {
        const e: CombatEncounterDefinition = { ...moss, hazards: [{ kind: "spore", count: 3 }] };
        const b = setup(e, 9);
        expect(b.hazards).toHaveLength(3);
        for (const h of b.hazards) expect(hexToOffset(h.position).col).toBeGreaterThan(1);
    });
});

describe("board queries", () => {
    const c = asCombat(moss, 1042);
    it("finds units, hazards and obstacles", () => {
        expect(unitAt(c, offsetToHex({ col: 0, row: 2 }))?.id).toBe("player");
        expect(hazardAt(c, offsetToHex({ col: 3, row: 2 }))?.kind).toBe("thorns");
        const rock = c.obstacles[0]!;
        expect(obstacleAt(c, rock.cells[0]!)?.id).toBe(rock.id);
    });
    it("computes passability", () => {
        expect(isPassable(c, offsetToHex({ col: 0, row: 2 }))).toBe(false);
        expect(isPassable(c, offsetToHex({ col: 0, row: 2 }), "player")).toBe(true);
        expect(isPassable(c, offsetToHex({ col: 9, row: 9 }))).toBe(false);
        expect(isPassable(c, c.obstacles[0]!.cells[0]!)).toBe(false);
        const free = boardHexes(7, 5).find((h) => isPassable(c, h));
        expect(free).toBeDefined();
    });
    it("ignores dead units", () => {
        const dead = { ...c, units: c.units.map((u) => (u.id === "player" ? { ...u, health: 0 } : u)) };
        expect(unitAt(dead, offsetToHex({ col: 0, row: 2 }))).toBeUndefined();
    });
});
