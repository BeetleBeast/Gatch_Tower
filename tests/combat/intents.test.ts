import { describe, expect, it } from "vitest";
import { COMBAT_ENCOUNTERS } from "../../scripts/chapters/fights";
import { CombatEngine } from "../../scripts/combat/engine";
import { hexDistance, offsetToHex } from "../../scripts/combat/hex";
import { planIntents, threatsAt, translateIntent } from "../../scripts/combat/intents";
import { createRandom } from "../../scripts/combat/random";
import type {
    ActiveCombat,
    CombatEncounterDefinition,
    CombatUnitDefinition,
    EnemyPlanDefinition,
    Hex,
    Intent,
} from "../../scripts/shared/types";

const engine = new CombatEngine();
const at = (col: number, row: number): Hex => offsetToHex({ col, row });

const BITE: EnemyPlanDefinition = {
    id: "bite", name: "Bite", weight: 1,
    steps: [
        { type: "approach", steps: 1 },
        { type: "strikeTile", pattern: "adjacent", length: 1, damage: 8 },
    ],
};
const LUNGE: EnemyPlanDefinition = {
    id: "lunge", name: "Lunge", weight: 1,
    steps: [{ type: "strikeTile", pattern: "line", length: 2, damage: 6 }],
};

/** 7x5 board, no allies, one crawler. */
function encounter(plans: EnemyPlanDefinition[], extra: CombatUnitDefinition[] = []): CombatEncounterDefinition {
    return {
        id: "intents", title: "Intents", description: "",
        board: { cols: 7, rows: 5, seed: 11 },
        player: { health: 30, actions: 3, moveRange: 3, weapon: { reach: 1, damage: 5, kind: "melee" } },
        enemies: [{
            id: "crawler", name: "Crawler", side: "enemy", health: 20, actions: 2, moveRange: 1,
            weapon: { reach: 1, damage: 8, kind: "melee" }, position: { col: 3, row: 2 }, plans,
        }, ...extra],
        outcomes: { victory: {}, retreat: {}, defeat: {} },
    };
}

function setup(plans: EnemyPlanDefinition[], mutate: (c: ActiveCombat) => void, extra: CombatUnitDefinition[] = []): ActiveCombat {
    const c = engine.createCombat(encounter(plans, extra));
    c.obstacles = [];
    c.hazards = [];
    mutate(c);
    return c;
}
const unit = (c: ActiveCombat, id: string) => c.units.find((u) => u.id === id)!;
const place = (c: ActiveCombat, id: string, h: Hex) => { unit(c, id).position = h; };
const plan = (c: ActiveCombat, seed = 5) => planIntents(c, createRandom(seed));

function intent(overrides: Partial<Intent>): Intent {
    return {
        unitId: "crawler", order: 1, planId: "p", planName: "P", moveTo: null, moveSteps: 0,
        strikeTiles: [], tileDamage: 0, strikeUnit: null, ...overrides,
    };
}

describe("planIntents", () => {
    it("gives the Moss Crawler the same plan for the same seed", () => {
        const moss = COMBAT_ENCOUNTERS.mossCrawler as CombatEncounterDefinition;
        const first = engine.createCombat(moss);
        const second = engine.createCombat(moss);
        expect(first.intents).toHaveLength(1);
        expect(first.intents).toEqual(second.intents);
        expect(["bite", "lunge"]).toContain(first.intents[0]?.planId);
        expect(planIntents(first, createRandom(99))).toEqual(planIntents(first, createRandom(99)));
    });

    it("folds Bite into an approach and one strike tile toward the protagonist", () => {
        const c = setup([BITE], (s) => { place(s, "player", at(0, 2)); place(s, "crawler", at(3, 2)); });
        const [bite] = plan(c);
        expect(bite).toEqual({
            unitId: "crawler", order: 1, planId: "bite", planName: "Bite",
            moveTo: at(2, 2), moveSteps: 1, strikeTiles: [at(1, 2)], tileDamage: 8, strikeUnit: null,
        });
        expect(hexDistance(bite!.moveTo!, at(0, 2))).toBe(2);
    });

    it("strikes from its own hex when already adjacent", () => {
        const c = setup([BITE], (s) => { place(s, "player", at(2, 2)); place(s, "crawler", at(3, 2)); });
        expect(plan(c)[0]).toMatchObject({ moveTo: null, strikeTiles: [at(2, 2)] });
    });

    it("folds Lunge into 2 strike tiles in a straight line", () => {
        const c = setup([LUNGE], (s) => { place(s, "player", at(0, 2)); place(s, "crawler", at(3, 2)); });
        expect(plan(c)[0]).toMatchObject({
            planId: "lunge", moveTo: null, moveSteps: 0, strikeTiles: [at(2, 2), at(1, 2)], tileDamage: 6,
        });
    });

    it("drops strike tiles that fall off the board", () => {
        const c = setup([LUNGE], (s) => { place(s, "player", at(0, 2)); place(s, "crawler", at(1, 2)); });
        expect(plan(c)[0]?.strikeTiles).toEqual([at(0, 2)]);
    });

    it("builds a unit strike against the target", () => {
        const strike: EnemyPlanDefinition = { id: "s", name: "Sting", weight: 1, steps: [{ type: "strikeUnit", damage: 4 }] };
        const c = setup([strike], (s) => { place(s, "player", at(0, 2)); place(s, "crawler", at(3, 2)); });
        expect(plan(c)[0]).toMatchObject({ strikeUnit: { targetId: "player", damage: 4 }, strikeTiles: [] });
    });

    it("targets the nearest player-side unit and numbers enemies then neutrals", () => {
        const neutral: CombatUnitDefinition = {
            id: "beast", name: "Beast", side: "neutral", health: 5, actions: 1, moveRange: 1,
            weapon: { reach: 1, damage: 1, kind: "melee" }, position: { col: 6, row: 1 }, plans: [LUNGE],
        };
        const c = setup([BITE], (s) => {
            // Neutral listed first in units: order still goes enemies first.
            s.units.sort((a, b) => (a.side === "neutral" ? -1 : b.side === "neutral" ? 1 : 0));
            place(s, "player", at(0, 0)); place(s, "crawler", at(5, 4)); place(s, "beast", at(5, 3));
        }, [neutral]);
        const intents = plan(c);
        expect(intents.map((i) => [i.unitId, i.order])).toEqual([["crawler", 1], ["beast", 2]]);
        // The neutral's nearest non-neutral is the crawler right below it.
        expect(intents[1]?.strikeTiles[0]).toEqual(at(5, 4));
    });

    it("skips dead units and units without a target", () => {
        const c = setup([BITE], (s) => { unit(s, "player").health = 0; });
        expect(plan(c)).toEqual([]);
        const d = setup([BITE], (s) => { unit(s, "crawler").health = 0; });
        expect(plan(d)).toEqual([]);
    });
});

describe("threatsAt", () => {
    it("lists the crawler when moving onto its strike tile", () => {
        const c = setup([BITE], (s) => {
            place(s, "player", at(0, 2)); place(s, "crawler", at(3, 2));
            s.intents = plan(s);
        });
        expect(threatsAt(c, at(1, 2), "player")).toEqual(["crawler"]);
        expect(engine.previewAction(c, "player", at(1, 2)).threatenedBy).toEqual(["crawler"]);
        expect(engine.previewAction(c, "player", at(0, 1)).threatenedBy).toEqual([]);
    });
});

describe("translateIntent", () => {
    it("shifts moveTo and strike tiles when the crawler is shoved 1 hex", () => {
        const c = setup([BITE], (s) => {
            place(s, "player", at(1, 2)); place(s, "crawler", at(2, 2));
            s.intents = [intent({ moveTo: at(2, 1), moveSteps: 1, strikeTiles: [at(1, 1)], tileDamage: 8 })];
        });
        const { combat } = engine.interact(c, "player", at(2, 2));
        expect(unit(combat, "crawler").position).toEqual(at(3, 2));
        expect(combat.intents[0]).toMatchObject({ moveTo: at(3, 1), strikeTiles: [at(2, 1)] });
    });

    it("drops strike tiles that a shove along the edge pushes off the board (Review Focus 3)", () => {
        const c = setup([LUNGE], (s) => {
            place(s, "player", at(2, 0)); place(s, "crawler", at(3, 0));
            s.intents = [intent({ strikeTiles: [at(4, 0), at(5, 0)], tileDamage: 6 })];
        });
        const { combat } = engine.interact(c, "player", at(3, 0));
        expect(unit(combat, "crawler").position).toEqual(at(4, 0));
        expect(combat.intents[0]?.strikeTiles).toEqual([at(5, 0)]);
    });

    it("keeps moveTo even when it ends up off the board", () => {
        const moved = translateIntent(intent({ moveTo: at(5, 0), strikeTiles: [at(5, 1), at(6, 1)] }), { q: 1, r: 0 }, 7, 5);
        expect(moved.moveTo).toEqual({ q: 6, r: 0 });
        expect(moved.strikeTiles).toEqual([{ q: 5, r: 1 }]);
    });
});
