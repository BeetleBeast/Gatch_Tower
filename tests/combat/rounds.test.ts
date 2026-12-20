import { describe, expect, it } from "vitest";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";
import { CombatEngine } from "../../scripts/combat/engine";
import { addHex, hexDistance, hexToOffset, offsetToHex, sameHex, subHex } from "../../scripts/combat/hex";
import { inReach } from "../../scripts/combat/pathing";
import type {
    ActiveCombat,
    CombatEncounterDefinition,
    CombatEvent,
    CombatUnitDefinition,
    Hex,
    Intent,
} from "../../scripts/shared/types";

const engine = new CombatEngine();
const at = (col: number, row: number): Hex => offsetToHex({ col, row });

function enemy(id: string, position: Hex, overrides: Partial<CombatUnitDefinition> = {}): CombatUnitDefinition {
    return {
        id, name: id, side: "enemy", health: 20, actions: 1, moveRange: 1,
        weapon: { reach: 1, damage: 8, kind: "melee" },
        plans: [{ id: "sting", name: "Sting", weight: 1, steps: [{ type: "strikeUnit", damage: 8 }] }],
        position: hexToOffset(position),
        ...overrides,
    };
}

/** 7x5 board, protagonist and the ally "ally", plus the given enemies. Obstacles and hazards are cleared. */
function setup(enemies: CombatUnitDefinition[], mutate: (c: ActiveCombat) => void = () => {}): ActiveCombat {
    const e: CombatEncounterDefinition = {
        id: "rounds", title: "Rounds", description: "",
        board: { cols: 7, rows: 5, seed: 21 },
        player: { health: 30, actions: 3, moveRange: 2, weapon: { reach: 1, damage: 10, kind: "melee" } },
        allies: [{
            id: "ally", name: "Mossling", side: "player", health: 20, actions: 1, moveRange: 2,
            weapon: { reach: 1, damage: 5, kind: "melee" }, position: { col: 0, row: 4 },
        }],
        enemies,
        outcomes: { victory: {}, retreat: {}, defeat: {} },
    };
    const c = engine.createCombat(e);
    c.obstacles = [];
    c.hazards = [];
    mutate(c);
    return c;
}

const unit = (c: ActiveCombat, id: string) => c.units.find((u) => u.id === id)!;
const place = (c: ActiveCombat, id: string, h: Hex) => { unit(c, id).position = h; };
const hitsOn = (events: CombatEvent[], id: string) =>
    events.filter((e): e is Extract<CombatEvent, { type: "hit" }> => e.type === "hit" && e.targetId === id);

/** Walls on every hex except `open`, so the tests can carve corridors. */
function boardWithout(c: ActiveCombat, open: Hex[]): ActiveCombat["obstacles"] {
    const walls: ActiveCombat["obstacles"] = [];
    for (let row = 0; row < c.rows; row += 1) {
        for (let col = 0; col < c.cols; col += 1) {
            const h = at(col, row);
            if (open.some((o) => sameHex(o, h))) continue;
            walls.push({ id: `wall-${col}-${row}`, shapeId: "boulder", cells: [h], blocksMovement: true, blocksReach: true, pushable: false });
        }
    }
    return walls;
}

function intent(unitId: string, order: number, overrides: Partial<Intent>): Intent {
    return {
        unitId, order, planId: "p", planName: "P", moveTo: null, moveSteps: 0,
        strikeTiles: [], tileDamage: 0, strikeUnit: null, ...overrides,
    };
}

describe("endPlayerTurn: the Moss Crawler aha", () => {
    function mossSetup(): ActiveCombat {
        const moss = COMBAT_ENCOUNTERS.mossCrawler as CombatEncounterDefinition;
        const c = engine.createCombat(moss);
        c.obstacles = [];
        c.hazards = [{ kind: "thorns", position: at(4, 2) }];
        place(c, "player", at(2, 2));
        place(c, "crawler", at(3, 2));
        place(c, "moss-ally", at(3, 1));
        c.intents = [intent("crawler", 1, { planId: "bite", planName: "Bite", strikeTiles: [at(3, 1)], tileDamage: 8 })];
        return c;
    }

    it("lands the Bite on the Mossling when nobody heaves (control)", () => {
        const c = mossSetup();
        c.playerActionsRemaining = 0;
        const { combat, events } = engine.endPlayerTurn(c);
        expect(hitsOn(events, "moss-ally")).toEqual([
            { type: "hit", targetId: "moss-ally", sourceId: "crawler", amount: 8, cause: "strike" },
        ]);
        expect(unit(combat, "moss-ally").health).toBe(12);
        expect(unit(combat, "crawler").health).toBe(20);
    });

    it("heaves the crawler over the thorns so its Bite lands on an empty hex", () => {
        const c = mossSetup();
        const heaved = engine.useAbility(c, "player", at(3, 2)).combat;
        const crawler = unit(heaved, "crawler");
        const shifted = addHex(at(3, 1), subHex(crawler.position, at(3, 2)));
        expect(crawler.position).toEqual(at(5, 2));
        expect(heaved.intents[0]?.strikeTiles).toEqual([shifted]);
        expect(sameHex(shifted, at(3, 1))).toBe(false);

        unit(heaved, "moss-ally").hasMoved = true;
        const { combat, events } = engine.endPlayerTurn(heaved);
        expect(unit(combat, "crawler").health).toBe(17);
        expect(unit(combat, "moss-ally").health).toBe(20);
        expect(hitsOn(events, "moss-ally")).toEqual([]);
        expect(events).toContainEqual({ type: "missed", unitId: "crawler", reason: "Hit nothing" });
        expect(combat.log).toContain("Cave Crawler uses Bite.");
        expect(combat.result).toBeUndefined();
    });
});

describe("endPlayerTurn: resolving intents", () => {
    it("lets an enemy tile strike hit an ally (friendly fire is on)", () => {
        const c = setup([enemy("crawler", at(1, 3))], (s) => {
            place(s, "ally", at(1, 4));
            unit(s, "ally").hasMoved = true;
            s.playerActionsRemaining = 0;
            s.intents = [intent("crawler", 1, { strikeTiles: [at(1, 4)], tileDamage: 8 })];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(unit(combat, "ally").health).toBe(12);
        expect(hitsOn(events, "ally")).toEqual([{ type: "hit", targetId: "ally", sourceId: "crawler", amount: 8, cause: "strike" }]);
    });

    it("misses a unit strike when the target moved out of reach", () => {
        const c = setup([enemy("crawler", at(1, 2))], (s) => {
            s.intents = [intent("crawler", 1, { strikeUnit: { targetId: "player", damage: 8 } })];
        });
        expect(inReach(c, unit(c, "crawler"), unit(c, "player").position)).toBe(true);
        const moved = engine.move(c, "player", at(0, 0)).combat;
        expect(inReach(moved, unit(moved, "crawler"), unit(moved, "player").position)).toBe(false);
        moved.playerActionsRemaining = 0;
        const { combat, events } = engine.endPlayerTurn(moved);
        expect(unit(combat, "player").health).toBe(30);
        expect(events).toContainEqual({ type: "missed", unitId: "crawler", reason: "Out of reach" });
    });

    it("misses a unit strike on a target that died earlier in the phase", () => {
        const c = setup([enemy("a", at(1, 3)), enemy("b", at(0, 3))], (s) => {
            place(s, "ally", at(1, 4));
            unit(s, "ally").health = 1;
            s.playerActionsRemaining = 0;
            s.intents = [
                intent("a", 1, { strikeTiles: [at(1, 4)], tileDamage: 8 }),
                intent("b", 2, { strikeUnit: { targetId: "ally", damage: 8 } }),
            ];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(unit(combat, "ally").health).toBe(0);
        expect(hitsOn(events, "ally")).toHaveLength(1);
        expect(events).toContainEqual({ type: "missed", unitId: "b", reason: "Target gone" });
    });

    it("walks part way when the planned hex is blocked, then strikes from there", () => {
        const c = setup([enemy("crawler", at(4, 2))], (s) => {
            s.obstacles = [{
                id: "rock", shapeId: "rock-small", cells: [at(2, 2)],
                blocksMovement: true, blocksReach: true, pushable: true,
            }];
            place(s, "player", at(3, 1));
            unit(s, "ally").hasMoved = true;
            s.playerActionsRemaining = 0;
            s.intents = [intent("crawler", 1, { moveTo: at(2, 2), moveSteps: 2, strikeUnit: { targetId: "player", damage: 8 } })];
        });
        expect(inReach(c, unit(c, "crawler"), at(3, 1))).toBe(false);
        const { combat, events } = engine.endPlayerTurn(c);
        expect(events).toContainEqual({ type: "moved", unitId: "crawler", from: at(4, 2), path: [at(3, 2)] });
        expect(unit(combat, "crawler").position).toEqual(at(3, 2));
        expect(hitsOn(events, "player")).toEqual([{ type: "hit", targetId: "player", sourceId: "crawler", amount: 8, cause: "strike" }]);
    });

    it("walks an enemy toward its planned hex and emits moved", () => {
        const c = setup([enemy("crawler", at(4, 2))], (s) => {
            s.playerActionsRemaining = 0;
            s.intents = [intent("crawler", 1, { moveTo: at(3, 2), moveSteps: 1 })];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(unit(combat, "crawler").position).toEqual(at(3, 2));
        expect(events).toContainEqual({ type: "moved", unitId: "crawler", from: at(4, 2), path: [at(3, 2)] });
    });

    it("gives defeat when the protagonist dies mid-phase and stops further intents", () => {
        const c = setup([enemy("a", at(1, 2)), enemy("b", at(1, 3))], (s) => {
            unit(s, "player").health = 5;
            place(s, "ally", at(0, 3));
            unit(s, "ally").hasMoved = true;
            s.playerActionsRemaining = 0;
            s.intents = [
                intent("a", 1, { strikeUnit: { targetId: "player", damage: 8 } }),
                intent("b", 2, { strikeUnit: { targetId: "ally", damage: 8 } }),
            ];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(combat.result).toBe("defeat");
        expect(unit(combat, "ally").health).toBe(20);
        expect(hitsOn(events, "ally")).toEqual([]);
        expect(events).not.toContainEqual({ type: "phase", phase: "roundEnd" });
    });

    it("skips the intent of a unit killed earlier in the phase (Review Focus 1)", () => {
        const c = setup([enemy("a", at(3, 2)), enemy("b", at(2, 2), { health: 1 })], (s) => {
            place(s, "player", at(1, 2));
            unit(s, "ally").hasMoved = true;
            s.playerActionsRemaining = 0;
            s.intents = [
                intent("a", 1, { strikeTiles: [at(2, 2)], tileDamage: 8 }),
                intent("b", 2, { strikeUnit: { targetId: "player", damage: 8 } }),
            ];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(unit(combat, "b").health).toBe(0);
        expect(unit(combat, "player").health).toBe(30);
        expect(events.filter((e) => e.type === "died")).toEqual([{ type: "died", unitId: "b" }]);
        expect(combat.result).toBeUndefined();
    });

    it("applies both strikes when two tile strikes overlap an enemy (Review Focus 2)", () => {
        const c = setup([enemy("a", at(3, 2)), enemy("b", at(5, 2)), enemy("c", at(4, 2))], (s) => {
            unit(s, "ally").hasMoved = true;
            s.playerActionsRemaining = 0;
            s.intents = [
                intent("a", 1, { strikeTiles: [at(4, 2)], tileDamage: 5 }),
                intent("b", 2, { strikeTiles: [at(4, 2)], tileDamage: 6 }),
                intent("c", 3, {}),
            ];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(unit(combat, "c").health).toBe(9);
        expect(hitsOn(events, "c").map((e) => e.sourceId)).toEqual(["a", "b"]);
    });

    it("gives the same result after a JSON round-trip of a mid-round save (Review Focus 4)", () => {
        const moss = COMBAT_ENCOUNTERS.mossCrawler as CombatEncounterDefinition;
        const start = engine.createCombat({ ...moss, board: { ...moss.board, movingCells: 1, movingCellInterval: 2 } });
        const target = [at(1, 1), at(1, 3), at(0, 1), at(0, 3)].find((h) => engine.previewAction(start, "player", h).ok)!;
        const midRound = engine.move(start, "player", target).combat;
        const direct = engine.endPlayerTurn(midRound);
        const reloaded = engine.endPlayerTurn(JSON.parse(JSON.stringify(midRound)) as ActiveCombat);
        expect(reloaded).toEqual(direct);
    });
});

describe("endPlayerTurn: ally AI and the next round", () => {
    it("spends leftover actions on an ally attacking an adjacent enemy", () => {
        const c = setup([enemy("crawler", at(1, 3), { guard: 2 })], (s) => {
            place(s, "ally", at(1, 4));
            s.intents = [];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        const allyHits = hitsOn(events, "crawler").filter((e) => e.sourceId === "ally");
        expect(allyHits).toHaveLength(3);
        expect(allyHits[0]).toEqual({ type: "hit", targetId: "crawler", sourceId: "ally", amount: 3, cause: "attack" });
        expect(unit(combat, "crawler").health).toBe(11);
    });

    it("moves an ally toward the nearest hostile when none is in reach, once per round", () => {
        const c = setup([enemy("crawler", at(5, 2))], (s) => { s.intents = []; });
        const before = unit(c, "ally").position;
        const { combat, events } = engine.endPlayerTurn(c);
        const moves = events.filter((e) => e.type === "moved" && e.unitId === "ally");
        expect(moves).toHaveLength(1);
        expect(hexDistance(before, at(5, 2)) - hexDistance(unit(combat, "ally").position, at(5, 2))).toBe(2);
    });

    it("keeps the Mossling out of the thorns in the shipped Moss Crawler fight", () => {
        const moss = COMBAT_ENCOUNTERS.mossCrawler as CombatEncounterDefinition;
        const c = engine.createCombat(moss);
        const thorns = at(3, 2);
        const { combat, events } = engine.endPlayerTurn(c);
        expect(hitsOn(events, "moss-ally").filter((e) => e.cause === "hazard")).toEqual([]);
        const moved = events.find((e): e is Extract<CombatEvent, { type: "moved" }> => e.type === "moved" && e.unitId === "moss-ally");
        expect(moved?.path.some((h) => sameHex(h, thorns)) ?? false).toBe(false);
        expect(sameHex(unit(combat, "moss-ally").position, thorns)).toBe(false);
    });

    it("walks an ally around a hazard when another way exists", () => {
        const c = setup([enemy("crawler", at(5, 2))], (s) => {
            place(s, "ally", at(1, 2));
            place(s, "player", at(0, 0));
            s.hazards = [{ kind: "thorns", position: at(2, 2) }];
            s.intents = [];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(hitsOn(events, "ally").filter((e) => e.cause === "hazard")).toEqual([]);
        expect(hexDistance(unit(combat, "ally").position, at(5, 2))).toBeLessThan(hexDistance(at(1, 2), at(5, 2)));
    });

    it("stops an ally short rather than end its move on a hazard", () => {
        // A one-hex corridor: every way forward crosses the thorns, and the move would end on them.
        const c = setup([enemy("crawler", at(5, 2))], (s) => {
            place(s, "ally", at(1, 2));
            place(s, "player", at(0, 0));
            unit(s, "ally").moveRange = 1;
            const corridor = [at(2, 2)];
            s.obstacles = boardWithout(s, [...corridor, at(1, 2), at(0, 0), at(3, 2), at(4, 2), at(5, 2)]);
            s.hazards = [{ kind: "thorns", position: at(2, 2) }];
            s.intents = [];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(hitsOn(events, "ally").filter((e) => e.cause === "hazard")).toEqual([]);
        expect(unit(combat, "ally").position).toEqual(at(1, 2));
    });

    it("still walks an ally through a hazard when it is the only way and the move ends past it", () => {
        const c = setup([enemy("crawler", at(5, 2))], (s) => {
            place(s, "ally", at(1, 2));
            place(s, "player", at(0, 0));
            s.obstacles = boardWithout(s, [at(2, 2), at(1, 2), at(0, 0), at(3, 2), at(4, 2), at(5, 2)]);
            s.hazards = [{ kind: "thorns", position: at(2, 2) }];
            s.intents = [];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(hitsOn(events, "ally").filter((e) => e.cause === "hazard")).toHaveLength(1);
        expect(unit(combat, "ally").position).toEqual(at(3, 2));
    });

    it("starts round 2 with refilled actions, fresh moves and a fresh intent per living enemy", () => {
        const c = setup([enemy("a", at(4, 2)), enemy("b", at(5, 3))]);
        const moved = engine.move(c, "player", at(1, 2)).combat;
        const { combat, events } = engine.endPlayerTurn(moved);
        expect(combat.round).toBe(2);
        expect(combat.phase).toBe("player");
        expect(combat.playerActionsRemaining).toBe(3);
        expect(combat.units.every((u) => !u.hasMoved)).toBe(true);
        expect(combat.intents.map((i) => i.unitId)).toEqual(["a", "b"]);
        expect(events.filter((e) => e.type === "phase")).toEqual([
            { type: "phase", phase: "enemy" },
            { type: "phase", phase: "roundEnd" },
            { type: "phase", phase: "player" },
        ]);
    });
});

describe("endPlayerTurn: round end", () => {
    it("fires thorns for units still standing on them and turns spore into slow", () => {
        const c = setup([enemy("crawler", at(5, 2)), enemy("other", at(5, 0))], (s) => {
            s.hazards = [{ kind: "thorns", position: at(5, 2) }, { kind: "spore", position: at(5, 0) }];
            unit(s, "ally").hasMoved = true;
            s.playerActionsRemaining = 0;
            s.intents = [];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(unit(combat, "crawler").health).toBe(17);
        expect(hitsOn(events, "crawler")).toEqual([{ type: "hit", targetId: "crawler", sourceId: null, amount: 3, cause: "hazard" }]);
        expect(unit(combat, "other").slow).toBe(1);
        expect(unit(combat, "other").pendingSlow).toBe(0);
    });

    it("counts ally actions and resolved intents toward moving cells", () => {
        const c = setup([enemy("crawler", at(5, 2))], (s) => {
            s.obstacles = [{
                id: "mover", shapeId: "rock-small", cells: [at(3, 0)],
                blocksMovement: true, blocksReach: true, pushable: true, moving: { next: at(3, 4) },
            }];
            s.movingCellInterval = 2;
            s.actionsSinceTerrainMove = 0;
            unit(s, "ally").hasMoved = true;
            s.playerActionsRemaining = 1;
            s.intents = [intent("crawler", 1, {})];
        });
        const { combat, events } = engine.endPlayerTurn(c);
        expect(events).toContainEqual({ type: "obstacle", id: "mover", change: "moved" });
        expect(combat.obstacles[0]?.cells).toEqual([at(3, 4)]);
        expect(combat.actionsSinceTerrainMove).toBe(0);
    });

    function moverSetup(interval: number, counted: number): ActiveCombat {
        return setup([enemy("crawler", at(1, 2))], (s) => {
            unit(s, "player").abilityId = "heave";
            s.obstacles = [{
                id: "mover", shapeId: "rock-small", cells: [at(3, 0)],
                blocksMovement: true, blocksReach: true, pushable: true, moving: { next: at(3, 4) },
            }];
            s.movingCellInterval = interval;
            s.actionsSinceTerrainMove = counted;
        });
    }
    const terrainMoves = (events: CombatEvent[]) =>
        events.filter((e) => e.type === "obstacle" && e.change === "moved").length;

    it("keeps the overshoot when one action pushes the counter past the interval", () => {
        const step = engine.useAbility(moverSetup(2, 1), "player", at(1, 2));
        expect(terrainMoves(step.events)).toBe(1);
        expect(step.combat.actionsSinceTerrainMove).toBe(1);
    });

    it("moves cells once per full interval when one action covers several", () => {
        const step = engine.useAbility(moverSetup(1, 0), "player", at(1, 2));
        expect(terrainMoves(step.events)).toBe(2);
        expect(step.combat.actionsSinceTerrainMove).toBe(0);
    });
});
