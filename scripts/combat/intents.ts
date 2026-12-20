import type { ActiveCombat, CombatEvent, CombatUnit, Hex, Intent, SeededRandom } from "../shared/types";
import { addLog, enterHex, unitAt } from "./board";
import type { DamageUnit } from "./engine";
import { DIRECTIONS, addHex, directionIndex, hexDistance, isOnBoard, sameHex } from "./hex";
import { findPath, inReach, pathToward } from "./pathing";
import { weightedPick } from "./random";

function isTargetOf(actor: CombatUnit, other: CombatUnit): boolean {
    if (other.health <= 0 || other.id === actor.id) return false;
    return actor.side === "enemy" ? other.side === "player" : other.side !== "neutral";
}

/** Path length to stand next to `target` (0 when already adjacent), or the hex distance when there is no path. */
function distanceTo(c: ActiveCombat, actor: CombatUnit, target: CombatUnit): number {
    if (hexDistance(actor.position, target.position) <= 1) return 0;
    const path = pathToward(c, actor.id, target.position, Infinity);
    return path.length > 0 ? path.length : hexDistance(actor.position, target.position);
}

/** Nearest valid target by path length. Ties keep `units` order. */
function nearestTarget(c: ActiveCombat, actor: CombatUnit): CombatUnit | undefined {
    let best: CombatUnit | undefined;
    let bestDistance = Infinity;
    for (const other of c.units) {
        if (!isTargetOf(actor, other)) continue;
        const distance = distanceTo(c, actor, other);
        if (distance < bestDistance) {
            best = other;
            bestDistance = distance;
        }
    }
    return best;
}

function planFor(c: ActiveCombat, actor: CombatUnit, order: number, random: SeededRandom): Intent | null {
    const plans = actor.plans ?? [];
    if (plans.length === 0) return null;
    const target = nearestTarget(c, actor);
    if (!target) return null;
    const plan = weightedPick(plans, random);
    const intent: Intent = {
        unitId: actor.id, order, planId: plan.id, planName: plan.name,
        moveTo: null, moveSteps: 0, strikeTiles: [], tileDamage: 0, strikeUnit: null,
    };
    for (const step of plan.steps) {
        if (step.type === "approach") {
            const path = pathToward(c, actor.id, target.position, step.steps);
            intent.moveTo = path[path.length - 1] ?? null;
            intent.moveSteps = step.steps;
        } else if (step.type === "strikeTile") {
            const anchor = intent.moveTo ?? actor.position;
            const direction = DIRECTIONS[directionIndex(anchor, target.position)] as Hex;
            const count = step.pattern === "adjacent" ? 1 : step.length;
            const tiles: Hex[] = [];
            let hex = anchor;
            for (let i = 0; i < count; i += 1) {
                hex = addHex(hex, direction);
                if (isOnBoard(hex, c.cols, c.rows)) tiles.push(hex);
            }
            // Current content has at most one strikeTile step per plan; a later one replaces the earlier.
            intent.strikeTiles = tiles;
            intent.tileDamage = step.damage;
        } else {
            intent.strikeUnit = { targetId: target.id, damage: step.damage };
        }
    }
    return intent;
}

/** One intent per living enemy, then per living neutral, in `units` order. `order` runs 1..n. */
export function planIntents(c: ActiveCombat, random: SeededRandom): Intent[] {
    const actors = [
        ...c.units.filter((u) => u.side === "enemy" && u.health > 0),
        ...c.units.filter((u) => u.side === "neutral" && u.health > 0),
    ];
    const intents: Intent[] = [];
    for (const actor of actors) {
        const intent = planFor(c, actor, intents.length + 1, random);
        if (intent) intents.push(intent);
    }
    return intents;
}

/** Shifts the intent by `delta`. Strike hexes that leave the board are dropped; `moveTo` is kept as is. */
export function translateIntent(intent: Intent, delta: Hex, cols: number, rows: number): Intent {
    return {
        ...intent,
        moveTo: intent.moveTo ? addHex(intent.moveTo, delta) : null,
        strikeTiles: intent.strikeTiles.map((h) => addHex(h, delta)).filter((h) => isOnBoard(h, cols, rows)),
        strikeUnit: intent.strikeUnit ? { ...intent.strikeUnit } : null,
    };
}

/** Ids of the units whose intents would hit `unitId` if it stood on `hex`. */
export function threatsAt(c: ActiveCombat, hex: Hex, unitId: string): string[] {
    const ids: string[] = [];
    for (const intent of c.intents) {
        const actor = c.units.find((u) => u.id === intent.unitId && u.health > 0);
        if (!actor) continue;
        const tileHit = intent.strikeTiles.some((h) => sameHex(h, hex));
        const unitHit = intent.strikeUnit?.targetId === unitId
            && inReach(c, { ...actor, position: intent.moveTo ?? actor.position }, hex);
        if ((tileHit || unitHit) && !ids.includes(actor.id)) ids.push(actor.id);
    }
    return ids;
}

/**
 * Carries out one intent: move, then tile strike, then unit strike. Does nothing for a dead actor.
 * Stops as soon as the actor dies or the combat has a result.
 */
export function resolveIntent(c: ActiveCombat, events: CombatEvent[], intent: Intent, damageUnit: DamageUnit): void {
    const actor = c.units.find((u) => u.id === intent.unitId && u.health > 0);
    if (!actor || c.result) return;
    const stopped = () => actor.health <= 0 || c.result !== undefined;

    if (intent.moveTo && intent.moveSteps > 0) {
        const route = findPath(c, actor.id, intent.moveTo) ?? pathToward(c, actor.id, intent.moveTo, intent.moveSteps);
        const walked: Hex[] = [];
        const from = actor.position;
        const entered: CombatEvent[] = [];
        for (const hex of route.slice(0, intent.moveSteps)) {
            actor.position = hex;
            walked.push(hex);
            if (enterHex(c, entered, actor, hex, damageUnit).stop || stopped()) break;
        }
        if (walked.length > 0) {
            events.push({ type: "moved", unitId: actor.id, from, path: walked }, ...entered);
            addLog(c, `${actor.name} moves.`);
        }
        if (stopped()) return;
    }

    if (intent.strikeTiles.length > 0) {
        // The reach the plan was drawn with, measured from where the actor meant to stand.
        const anchor = intent.moveTo ?? actor.position;
        const reachLimit = Math.max(...intent.strikeTiles.map((h) => hexDistance(anchor, h)));
        addLog(c, `${actor.name} uses ${intent.planName}.`);
        let short = false;
        let landed = false;
        for (const tile of intent.strikeTiles) {
            if (hexDistance(actor.position, tile) > reachLimit) {
                events.push({ type: "missed", unitId: actor.id, reason: "Out of reach" });
                if (!short) addLog(c, `${actor.name}'s ${intent.planName} falls short.`);
                short = true;
                continue;
            }
            const victim = unitAt(c, tile);
            if (victim && victim.id !== actor.id) {
                landed = true;
                damageUnit(c, events, victim, intent.tileDamage, actor.id, "strike");
            }
            if (stopped()) return;
        }
        // A strike whose in-reach tiles were all empty whiffs once (fully short strikes already emitted misses).
        const reached = intent.strikeTiles.some((h) => hexDistance(actor.position, h) <= reachLimit);
        if (reached && !landed) {
            events.push({ type: "missed", unitId: actor.id, reason: "Hit nothing" });
            addLog(c, `${actor.name}'s ${intent.planName} hits nothing.`);
        }
    }

    if (intent.strikeUnit) {
        const target = c.units.find((u) => u.id === intent.strikeUnit?.targetId);
        if (!target || target.health <= 0) {
            events.push({ type: "missed", unitId: actor.id, reason: "Target gone" });
            addLog(c, `${actor.name}'s ${intent.planName} finds no target.`);
        } else if (!inReach(c, actor, target.position)) {
            events.push({ type: "missed", unitId: actor.id, reason: "Out of reach" });
            addLog(c, `${actor.name}'s ${intent.planName} misses ${target.name}.`);
        } else {
            damageUnit(c, events, target, intent.strikeUnit.damage, actor.id, "strike");
        }
    }
}
