import { describe, expect, it } from "vitest";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";
import { obstacleAt, unitAt } from "../../scripts/combat/board";
import { CombatEngine } from "../../scripts/combat/engine";
import { hexDistance, isOnBoard, neighbors, offsetToHex, sameHex } from "../../scripts/combat/hex";
import type {
    ActiveCombat,
    CombatEncounterDefinition,
    CombatUnitDefinition,
    OffsetCoord,
} from "../../scripts/shared/types";

const engine = new CombatEngine();
const at = (col: number, row: number) => offsetToHex({ col, row });

interface EncounterOptions {
    playerActions?: number;
    moveRange?: number;
    damage?: number;
    enemy?: Partial<CombatUnitDefinition>;
    allyPosition?: OffsetCoord;
    board?: Partial<CombatEncounterDefinition["board"]>;
}

/** 7x5 board, no obstacles. The protagonist starts at (0, 2). */
function createEncounter(options: EncounterOptions = {}): CombatEncounterDefinition {
    return {
        id: "test",
        title: "Test",
        description: "A test fight.",
        board: { cols: 7, rows: 5, seed: 7, ...options.board },
        player: {
            health: 30,
            actions: options.playerActions ?? 3,
            moveRange: options.moveRange ?? 2,
            weapon: { reach: 1, damage: options.damage ?? 10, kind: "melee" },
        },
        allies: [{
            id: "ally", name: "Mossling", side: "player", health: 20, actions: 1, moveRange: 2,
            weapon: { reach: 1, damage: 5, kind: "melee" },
            position: options.allyPosition ?? { col: 0, row: 4 },
        }],
        enemies: [{
            id: "crawler", name: "Cave Crawler", side: "enemy", health: 20, actions: 1, moveRange: 1, guard: 2,
            weapon: { reach: 1, damage: 8, kind: "melee" },
            plans: [{ id: "bite", name: "Bite", weight: 1, steps: [{ type: "strikeUnit", damage: 8 }] }],
            position: { col: 3, row: 2 },
            ...options.enemy,
        }],
        outcomes: { victory: {}, retreat: {}, defeat: {} },
    };
}

function unit(c: ActiveCombat, id: string) {
    const found = c.units.find((u) => u.id === id);
    if (!found) throw new Error(`no unit ${id}`);
    return found;
}

describe("CombatEngine.createCombat", () => {
    it("starts round 1 in the player phase with an empty log", () => {
        const c = engine.createCombat(createEncounter());
        expect(c.round).toBe(1);
        expect(c.log).toEqual([]);
        expect(c.phase).toBe("player");
        expect(c.playerActionsRemaining).toBe(3);
        expect(c.intents).toMatchObject([{ unitId: "crawler", order: 1, planId: "bite", strikeUnit: { targetId: "player", damage: 8 } }]);
        expect(unit(c, "player").position).toEqual(at(0, 2));
        expect(unit(c, "crawler").position).toEqual(at(3, 2));
    });

    it("is reproducible for the Moss Crawler and caps the protagonist's health", () => {
        const moss = COMBAT_ENCOUNTERS.mossCrawler as CombatEncounterDefinition;
        expect(engine.createCombat(moss)).toEqual(engine.createCombat(moss));
        expect(unit(engine.createCombat(moss, 40), "player").health).toBe(40);
    });

    it("rejects invalid encounters and a non-positive starting health", () => {
        expect(() => engine.createCombat(createEncounter({ board: { cols: 12 } }))).toThrow(/cols/);
        expect(() => engine.createCombat(createEncounter(), 0)).toThrow(RangeError);
    });
});

describe("CombatEngine.previewAction", () => {
    it("explains why a move is too long", () => {
        const c = engine.createCombat(createEncounter({ moveRange: 2 }));
        const target = at(2, 0);
        expect(hexDistance(unit(c, "player").position, target)).toBe(3);
        const preview = engine.previewAction(c, "player", target);
        expect(preview).toMatchObject({ ok: false, reason: "Can't move above limit '2'" });
    });

    it("blocks obstacles, non-adjacent allies and out-of-reach enemies", () => {
        const c = engine.createCombat(createEncounter());
        c.obstacles.push({
            id: "rock-1", shapeId: "rock-small", cells: [at(1, 1)],
            blocksMovement: true, blocksReach: true, pushable: false,
        });
        expect(engine.previewAction(c, "player", at(1, 1)).reason).toBe("Tile is blocked");
        expect(engine.previewAction(c, "player", at(0, 4)).reason).toBe("Tile is occupied");
        expect(hexDistance(unit(c, "player").position, at(3, 2))).toBe(3);
        expect(engine.previewAction(c, "player", at(3, 2)).reason).toBe("Out of reach");
        expect(engine.previewAction(c, "player", { q: -5, r: 2 }).reason).toBe("Tile is blocked");
    });

    it("resolves the kind of action from what is on the target", () => {
        const c = engine.createCombat(createEncounter({ enemy: { position: { col: 1, row: 2 } }, allyPosition: { col: 0, row: 1 } }));
        c.obstacles.push({
            // (1, 1) leaves room behind it at (1, 0); a rock at (0, 3) would be pushed off the board.
            id: "rock-1", shapeId: "rock-small", cells: [at(1, 1)],
            blocksMovement: true, blocksReach: true, pushable: true,
        });
        expect(engine.previewAction(c, "player", at(1, 2))).toMatchObject({ ok: true, kind: "attack", cost: 1 });
        expect(engine.previewAction(c, "player", at(0, 1))).toMatchObject({ ok: true, kind: "shove", cost: 1 });
        expect(engine.previewAction(c, "player", at(1, 1))).toMatchObject({ ok: true, kind: "interact", cost: 1 });
        expect(engine.previewAction(c, "player", at(0, 2))).toMatchObject({ ok: false, kind: "none", reason: "" });
    });

    it("lists the intents that threaten the target hex", () => {
        const c = engine.createCombat(createEncounter());
        c.intents = [{
            unitId: "crawler", order: 1, planId: "bite", planName: "Bite", moveTo: null, moveSteps: 0,
            strikeTiles: [at(1, 2)], tileDamage: 8, strikeUnit: null,
        }];
        const preview = engine.previewAction(c, "player", at(1, 2));
        expect(preview).toMatchObject({ ok: true, kind: "move", cost: 1, threatenedBy: ["crawler"] });
        expect(preview.path).toEqual([at(1, 2)]);
        expect(engine.previewAction(c, "player", at(1, 1)).threatenedBy).toEqual([]);
    });

    it("lists a unit strike when its unit would reach the target", () => {
        const c = engine.createCombat(createEncounter());
        c.intents = [{
            unitId: "crawler", order: 1, planId: "bite", planName: "Bite", moveTo: at(2, 2), moveSteps: 1,
            strikeTiles: [], tileDamage: 0, strikeUnit: { targetId: "player", damage: 8 },
        }];
        expect(engine.previewAction(c, "player", at(1, 2)).threatenedBy).toEqual(["crawler"]);
        expect(engine.previewAction(c, "player", at(0, 1)).threatenedBy).toEqual([]);
    });

    it("refuses everything once the combat has a result", () => {
        const c = { ...engine.createCombat(createEncounter()), result: "retreat" as const };
        expect(engine.previewAction(c, "player", at(1, 2)).reason).toBe("No team actions left");
    });
});

describe("CombatEngine.move", () => {
    it("moves 2 hexes for 1 action and marks the unit as moved", () => {
        const c = engine.createCombat(createEncounter());
        const step = engine.move(c, "player", at(2, 2));
        const player = unit(step.combat, "player");
        expect(player.position).toEqual(at(2, 2));
        expect(player.hasMoved).toBe(true);
        expect(step.combat.playerActionsRemaining).toBe(2);
        expect(step.events).toEqual([{ type: "moved", unitId: "player", from: at(0, 2), path: [at(1, 2), at(2, 2)] }]);
    });

    it("refuses a second move in the same round", () => {
        const c = engine.createCombat(createEncounter());
        const moved = engine.move(c, "player", at(1, 2)).combat;
        expect(() => engine.move(moved, "player", at(1, 1))).toThrow("Already moved this round");
    });

    it("only lets the player act with living player-side units", () => {
        const c = engine.createCombat(createEncounter());
        expect(() => engine.move(c, "crawler", at(4, 2))).toThrow("That player unit is not available.");
        expect(() => engine.move(c, "ghost", at(1, 2))).toThrow("That player unit is not available.");
    });

    it("ends the player turn when the last team action is spent", () => {
        const c = engine.createCombat(createEncounter({ playerActions: 1 }));
        const step = engine.move(c, "player", at(1, 2));
        expect(step.combat.round).toBe(2);
        expect(step.combat.phase).toBe("player");
        expect(step.combat.playerActionsRemaining).toBe(1);
        expect(unit(step.combat, "player").hasMoved).toBe(false);
        expect(step.events.filter((e) => e.type === "phase")).toEqual([
            { type: "phase", phase: "enemy" },
            { type: "phase", phase: "roundEnd" },
            { type: "phase", phase: "player" },
        ]);
    });

    it("advances moving cells to their marked next hex", () => {
        const c = engine.createCombat(createEncounter({ board: { movingCells: 1, movingCellInterval: 1 } }));
        const rock = c.obstacles.find((o) => o.moving);
        expect(rock).toBeDefined();
        const next = rock!.moving!.next;
        const destination = neighbors(unit(c, "player").position).find((h) =>
            isOnBoard(h, c.cols, c.rows) && !sameHex(h, next) && !obstacleAt(c, h) && !unitAt(c, h));
        const step = engine.move(c, "player", destination!);
        const moved = step.combat.obstacles.find((o) => o.id === rock!.id)!;
        expect(moved.cells).toEqual([next]);
        expect(moved.moving!.next).not.toEqual(next);
        expect(step.combat.actionsSinceTerrainMove).toBe(0);
        expect(step.combat.seed).not.toBe(c.seed);
        expect(step.events).toContainEqual({ type: "obstacle", id: rock!.id, change: "moved" });
    });
});

describe("CombatEngine.attack", () => {
    const adjacent = { enemy: { position: { col: 1, row: 2 } } };

    it("reduces weapon damage by guard", () => {
        const c = engine.createCombat(createEncounter(adjacent));
        const step = engine.attack(c, "player", "crawler");
        expect(unit(step.combat, "crawler").health).toBe(12);
        expect(step.events).toContainEqual({ type: "hit", targetId: "crawler", sourceId: "player", amount: 8, cause: "attack" });
        expect(step.combat.playerActionsRemaining).toBe(2);
    });

    it("always deals at least 1 through guard", () => {
        const c = engine.createCombat(createEncounter({ ...adjacent, damage: 2 }));
        expect(unit(engine.attack(c, "player", "crawler").combat, "crawler").health).toBe(19);
    });

    it("logs the hit and leaves the input combat untouched", () => {
        const c = engine.createCombat(createEncounter(adjacent));
        const before = structuredClone(c);
        const step = engine.attack(c, "player", "crawler");
        expect(step.combat.log.at(-1)).toBe("You hit Cave Crawler for 8.");
        expect(c).toEqual(before);
    });

    it("wins when the last enemy dies", () => {
        const c = engine.createCombat(createEncounter({ ...adjacent, damage: 30 }));
        const step = engine.attack(c, "player", "crawler");
        expect(step.combat.result).toBe("victory");
        expect(step.events).toContainEqual({ type: "died", unitId: "crawler" });
        expect(step.events.some((e) => e.type === "phase")).toBe(false);
    });

    it("refuses targets that are out of reach or not hostile", () => {
        const c = engine.createCombat(createEncounter());
        expect(() => engine.attack(c, "player", "crawler")).toThrow("Out of reach");
        expect(() => engine.attack(c, "player", "ally")).toThrow("Select a living hostile target.");
    });
});

describe("CombatEngine.retreat", () => {
    it("ends the fight with a retreat and spends 1 action", () => {
        const c = engine.createCombat(createEncounter());
        const step = engine.retreat(c);
        expect(step.combat.result).toBe("retreat");
        expect(step.combat.playerActionsRemaining).toBe(2);
        expect(c.result).toBeUndefined();
    });
});
