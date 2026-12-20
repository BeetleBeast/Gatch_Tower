import { describe, expect, it, vi } from "vitest";
import { CombatEngine } from "../../scripts/combat/engine";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";
import { offsetToHex } from "../../scripts/combat/hex";
import type { ActiveCombat, CombatEncounterDefinition, Hazard, HazardKind, Hex, Obstacle } from "../../scripts/shared/types";

const engine = new CombatEngine();
const at = (col: number, row: number) => offsetToHex({ col, row });

function encounter(): CombatEncounterDefinition {
    return {
        id: "push", title: "Push", description: "",
        board: { cols: 7, rows: 5, seed: 3 },
        player: { health: 30, actions: 3, moveRange: 3, weapon: { reach: 1, damage: 5, kind: "melee" } },
        allies: [{
            id: "ally", name: "Mossling", side: "player", health: 10, actions: 1, moveRange: 2,
            weapon: { reach: 1, damage: 1, kind: "melee" }, position: { col: 3, row: 2 },
        }],
        enemies: [{
            id: "crawler", name: "Crawler", side: "enemy", health: 20, actions: 1, moveRange: 1, guard: 5,
            weapon: { reach: 1, damage: 1, kind: "melee" }, position: { col: 2, row: 2 },
            plans: [{ id: "bite", name: "Bite", weight: 1, steps: [{ type: "strikeUnit", damage: 1 }] }],
        }],
        outcomes: { victory: {}, retreat: {}, defeat: {} },
    };
}

function rock(id: string, cells: Hex[], pushable = true): Obstacle {
    return { id, shapeId: "rock-small", cells, blocksMovement: true, blocksReach: true, pushable };
}
const hazard = (kind: HazardKind, position: Hex): Hazard => ({ kind, position });

function setup(mutate: (c: ActiveCombat) => void): ActiveCombat {
    const c = engine.createCombat(encounter());
    c.obstacles = [];
    c.hazards = [];
    mutate(c);
    return c;
}
const unit = (c: ActiveCombat, id: string) => c.units.find((u) => u.id === id)!;
const place = (c: ActiveCombat, id: string, h: Hex) => { unit(c, id).position = h; };

describe("shoves", () => {
    it("bumps an enemy into a rock for 1 damage, ignoring guard", () => {
        const c = setup((s) => {
            place(s, "player", at(1, 2)); place(s, "crawler", at(2, 2)); place(s, "ally", at(0, 0));
            s.obstacles = [rock("r", [at(3, 2)])];
        });
        const { combat, events } = engine.interact(c, "player", at(2, 2));
        expect(unit(combat, "crawler").position).toEqual(at(2, 2));
        expect(unit(combat, "crawler").health).toBe(19);
        expect(events).toContainEqual({ type: "bumped", unitId: "crawler", into: "obstacle" });
        expect(combat.playerActionsRemaining).toBe(2);
    });

    it("bumps both units when shoved into an ally", () => {
        const c = setup((s) => { place(s, "player", at(1, 2)); place(s, "crawler", at(2, 2)); place(s, "ally", at(3, 2)); });
        const { combat } = engine.interact(c, "player", at(2, 2));
        expect(unit(combat, "crawler").health).toBe(19);
        expect(unit(combat, "ally").health).toBe(9);
        expect(unit(combat, "crawler").position).toEqual(at(2, 2));
    });

    it("deals 3 when shoved onto thorns", () => {
        const c = setup((s) => {
            place(s, "player", at(1, 2)); place(s, "crawler", at(2, 2)); place(s, "ally", at(0, 0));
            s.hazards = [hazard("thorns", at(3, 2))];
        });
        const { combat } = engine.interact(c, "player", at(2, 2));
        expect(unit(combat, "crawler").position).toEqual(at(3, 2));
        expect(unit(combat, "crawler").health).toBe(17);
    });

    it("emits pushed before the hazard hit it lands on, so playback slides first", () => {
        const c = setup((s) => {
            place(s, "player", at(1, 2)); place(s, "crawler", at(2, 2)); place(s, "ally", at(0, 0));
            s.hazards = [hazard("thorns", at(3, 2))];
        });
        const { events } = engine.interact(c, "player", at(2, 2));
        const pushed = events.findIndex((e) => e.type === "pushed");
        const hit = events.findIndex((e) => e.type === "hit");
        expect(pushed).toBeGreaterThanOrEqual(0);
        expect(hit).toBeGreaterThan(pushed);
    });

    it("emits pushed before the bump that stops a push part way", () => {
        const c = setup((s) => {
            place(s, "player", at(1, 2)); place(s, "crawler", at(2, 2)); place(s, "ally", at(0, 0));
            s.obstacles = [rock("r", [at(4, 2)])];
        });
        const unitAbility = { ...unit(c, "player"), abilityId: "heave" };
        c.units = c.units.map((u) => u.id === "player" ? unitAbility : u);
        const { events } = engine.useAbility(c, "player", at(2, 2));
        const types = events.map((e) => e.type);
        expect(types.indexOf("pushed")).toBeLessThan(types.indexOf("bumped"));
        expect(types.indexOf("bumped")).toBeLessThan(types.indexOf("hit"));
    });

    it("reports only the health a killing hit actually removed", () => {
        const c = setup((s) => {
            place(s, "player", at(1, 2)); place(s, "crawler", at(2, 2)); place(s, "ally", at(0, 0));
            unit(s, "crawler").health = 2;
            s.hazards = [hazard("thorns", at(3, 2))];
        });
        const { events } = engine.interact(c, "player", at(2, 2));
        expect(events).toContainEqual({ type: "hit", targetId: "crawler", sourceId: null, amount: 2, cause: "hazard" });
    });

    it("moves a unit onto an empty hex with no damage", () => {
        const c = setup((s) => { place(s, "player", at(1, 2)); place(s, "crawler", at(2, 2)); place(s, "ally", at(0, 0)); });
        const { combat, events } = engine.interact(c, "player", at(2, 2));
        expect(unit(combat, "crawler").position).toEqual(at(3, 2));
        expect(unit(combat, "crawler").health).toBe(20);
        expect(events).toContainEqual({ type: "pushed", id: "crawler", from: at(2, 2), to: at(3, 2) });
        expect(events.some((e) => e.type === "hit")).toBe(false);
    });
});

describe("obstacle pushes", () => {
    it("moves every cell of the obstacle", () => {
        const c = setup((s) => {
            place(s, "player", at(1, 2)); place(s, "ally", at(0, 0)); place(s, "crawler", at(6, 0));
            s.obstacles = [rock("r", [at(2, 2), at(2, 3)])];
        });
        const before = c.obstacles[0]!.cells.map((h) => ({ ...h }));
        const { combat } = engine.interact(c, "player", at(2, 2));
        expect(combat.obstacles[0]!.cells).toEqual(before.map((h) => ({ q: h.q + 1, r: h.r })));
    });

    it("throws when a unit is in the way", () => {
        const c = setup((s) => {
            place(s, "player", at(1, 2)); place(s, "ally", at(3, 2)); place(s, "crawler", at(6, 0));
            s.obstacles = [rock("r", [at(2, 2)])];
        });
        expect(() => engine.interact(c, "player", at(2, 2))).toThrow("There is no room to push that way.");
    });

    it("throws when pushed off the board", () => {
        const c = setup((s) => {
            place(s, "player", at(5, 3)); place(s, "ally", at(0, 0)); place(s, "crawler", at(6, 0));
            s.obstacles = [rock("r", [at(6, 3)])];
        });
        expect(() => engine.interact(c, "player", at(6, 3))).toThrow("There is no room to push that way.");
    });

    it("throws when pushed into another obstacle", () => {
        const c = setup((s) => {
            place(s, "player", at(1, 2)); place(s, "ally", at(0, 0)); place(s, "crawler", at(6, 0));
            s.obstacles = [rock("r", [at(2, 2)]), rock("wall", [at(3, 2)], false)];
        });
        expect(() => engine.interact(c, "player", at(2, 2))).toThrow("There is no room to push that way.");
    });
});

describe("previewInteract", () => {
    const c0 = () => setup((s) => {
        place(s, "player", at(1, 2)); place(s, "ally", at(5, 4)); place(s, "crawler", at(4, 2));
        s.obstacles = [rock("r", [at(1, 1)]), rock("big", [at(0, 1), at(0, 0)], false)];
    });
    it("matches the specified reasons", () => {
        const c = c0();
        expect(engine.previewInteract(c, "player", at(30, 30)).reason).toBe("Tile is blocked");
        expect(engine.previewInteract(c, "player", at(1, 2)).reason).toBe("");
        expect(engine.previewInteract(c, "player", at(5, 4)).reason).toBe("Tile is occupied");
        expect(engine.previewInteract(c, "player", at(4, 2)).reason).toBe("Out of reach");
        expect(engine.previewInteract(c, "player", at(0, 1)).reason).toBe("Tile is blocked");
        expect(engine.previewInteract(c, "player", at(2, 2)).reason).toBe("Tile is blocked");
        expect(engine.previewInteract({ ...c, playerActionsRemaining: 0 }, "player", at(1, 1)).reason).toBe("No team actions left");
    });
    it("accepts adjacent units and pushable obstacles", () => {
        const c = c0();
        c.units.find((u) => u.id === "crawler")!.position = at(2, 2);
        // The boulder sits behind the rock at (0, 0); clear it so the rock has room to move.
        c.obstacles = c.obstacles.filter((o) => o.id !== "big");
        expect(engine.previewInteract(c, "player", at(2, 2))).toMatchObject({ ok: true, kind: "shove", cost: 1 });
        expect(engine.previewInteract(c, "player", offsetToHex({ col: 1, row: 1 }))).toMatchObject({ ok: true, kind: "interact" });
    });
    it("fails a rock push with no room, like interact does", () => {
        const offEdge = setup((s) => {
            place(s, "player", at(5, 3)); place(s, "ally", at(0, 0)); place(s, "crawler", at(6, 0));
            s.obstacles = [rock("r", [at(6, 3)])];
        });
        expect(engine.previewInteract(offEdge, "player", at(6, 3))).toMatchObject({ ok: false, reason: "There is no room to push that way.", kind: "interact" });
        const unitInWay = setup((s) => {
            place(s, "player", at(1, 2)); place(s, "ally", at(3, 2)); place(s, "crawler", at(6, 0));
            s.obstacles = [rock("r", [at(2, 2)])];
        });
        expect(engine.previewInteract(unitInWay, "player", at(2, 2)).reason).toBe("There is no room to push that way.");
        expect(engine.previewAction(unitInWay, "player", at(2, 2)).ok).toBe(false);
    });

    it("fails the Moss Crawler bottom-edge rock push in preview", () => {
        const c = engine.createCombat(COMBAT_ENCOUNTERS.mossCrawler as CombatEncounterDefinition);
        c.units.find((u) => u.id === "player")!.position = at(2, 3);
        c.obstacles = [rock("rock-small-1", [at(2, 4)])];
        const preview = engine.previewInteract(c, "player", at(2, 4));
        expect(preview.ok).toBe(false);
        expect(preview.reason).toBe("There is no room to push that way.");
        expect(() => engine.interact(c, "player", at(2, 4))).toThrow("There is no room to push that way.");
    });

    it("interact throws the preview reason", () => {
        expect(() => engine.interact(c0(), "player", at(5, 4))).toThrow("Tile is occupied");
    });
});

describe("moving through hazards", () => {
    it("stops on deep moss in mid-path and drops the rest of the path", () => {
        const c = setup((s) => {
            place(s, "player", at(0, 2)); place(s, "ally", at(0, 0)); place(s, "crawler", at(6, 0));
            s.hazards = [hazard("spore", at(1, 2)), hazard("deepMoss", at(2, 2))];
        });
        const path = [at(1, 2), at(2, 2), at(3, 2)];
        // Pathing never routes through moss, so hand the engine a path that does.
        vi.spyOn(engine, "previewAction").mockReturnValueOnce({ ok: true, reason: "", kind: "move", path, cost: 1, threatenedBy: [] });
        const { combat, events } = engine.move(c, "player", at(3, 2));
        vi.restoreAllMocks();
        expect(unit(combat, "player").position).toEqual(at(2, 2));
        expect(unit(combat, "player").pendingSlow).toBe(1);
        expect(combat.playerActionsRemaining).toBe(2);
        expect(events[0]).toEqual({ type: "moved", unitId: "player", from: at(0, 2), path: [at(1, 2), at(2, 2)] });
    });

    it("stops walking when the mover dies on thorns", () => {
        const c = setup((s) => {
            place(s, "player", at(0, 2)); place(s, "ally", at(0, 3)); place(s, "crawler", at(6, 0));
            unit(s, "ally").health = 2;
            s.hazards = [hazard("thorns", at(1, 3))];
        });
        const { combat, events } = engine.move(c, "ally", at(2, 3));
        expect(unit(combat, "ally").health).toBe(0);
        expect(unit(combat, "ally").position).toEqual(at(1, 3));
        expect(events.filter((e) => e.type === "hit")).toHaveLength(1);
        expect(events.find((e) => e.type === "moved")).toMatchObject({ path: [at(1, 3)] });
    });

    it("defeats the protagonist on thorns without an enemy phase", () => {
        const c = setup((s) => {
            place(s, "player", at(0, 2)); place(s, "ally", at(0, 0)); place(s, "crawler", at(6, 0));
            unit(s, "player").health = 2;
            s.hazards = [hazard("thorns", at(1, 2))];
            s.intents = [{
                unitId: "crawler", order: 0, planId: "p", planName: "P", moveTo: null, moveSteps: 0,
                strikeTiles: [], tileDamage: 0, strikeUnit: null,
            }];
        });
        const { combat, events } = engine.move(c, "player", at(1, 2));
        expect(combat.result).toBe("defeat");
        expect(events.some((e) => e.type === "phase" && e.phase === "enemy")).toBe(false);
        expect(combat.intents).toEqual(c.intents);
    });

    it("does not damage the blocker once a shove bump decides the fight", () => {
        const c = setup((s) => {
            place(s, "ally", at(1, 2)); place(s, "player", at(2, 2)); place(s, "crawler", at(3, 2));
            unit(s, "player").health = 1;
        });
        const { combat, events } = engine.interact(c, "ally", at(2, 2));
        expect(combat.result).toBe("defeat");
        expect(unit(combat, "crawler").health).toBe(20);
        expect(events.filter((e) => e.type === "hit")).toHaveLength(1);
    });
});
