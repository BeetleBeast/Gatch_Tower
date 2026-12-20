import type { ActiveCombat, CombatUnit, Hex } from "../shared/types";
import { hazardAt, isPassable } from "./board";
import { hexDistance, hexKey, hexLine, neighbors, sameHex } from "./hex";

/** Breadth-first search from the unit's hex. Returns the hexes after the start up to the first hex that satisfies `isGoal`, or null. */
function search(c: ActiveCombat, unit: CombatUnit, isGoal: (h: Hex) => boolean, avoid: (h: Hex) => boolean = () => false): Hex[] | null {
    if (isGoal(unit.position)) return [];
    const parents = new Map<string, Hex>();
    const seen = new Set([hexKey(unit.position)]);
    const queue: Hex[] = [unit.position];
    for (let head = 0; head < queue.length; head += 1) {
        const here = queue[head] as Hex;
        // Deep moss ends movement on entry, so it is never passed through. The start hex is always left.
        if (head > 0 && hazardAt(c, here)?.kind === "deepMoss") continue;
        for (const n of neighbors(here)) {
            const key = hexKey(n);
            if (seen.has(key) || !isPassable(c, n, unit.id) || avoid(n)) continue;
            seen.add(key);
            parents.set(key, here);
            if (isGoal(n)) {
                const path: Hex[] = [n];
                for (let step = parents.get(key); step && !sameHex(step, unit.position); step = parents.get(hexKey(step))) path.unshift(step);
                return path;
            }
            queue.push(n);
        }
    }
    return null;
}

export function findPath(c: ActiveCombat, unitId: string, to: Hex): Hex[] | null {
    const unit = c.units.find((u) => u.id === unitId);
    if (!unit || !isPassable(c, to, unitId)) return null;
    return search(c, unit, (h) => sameHex(h, to));
}

/**
 * The first `maxSteps` hexes of a shortest path to a hex next to `target`. With `avoidHazards`, it routes around hazard
 * hexes when any other way exists, and drops trailing hazard hexes so the move stops short instead of ending on one.
 */
export function pathToward(c: ActiveCombat, unitId: string, target: Hex, maxSteps: number, avoidHazards = false): Hex[] {
    const unit = c.units.find((u) => u.id === unitId);
    if (!unit) return [];
    const isGoal = (h: Hex) => hexDistance(h, target) === 1;
    const onHazard = (h: Hex) => hazardAt(c, h) !== undefined;
    const path = (avoidHazards ? search(c, unit, isGoal, onHazard) : null) ?? search(c, unit, isGoal);
    const steps = path ? path.slice(0, Math.max(0, maxSteps)) : [];
    if (avoidHazards) while (steps.length > 0 && onHazard(steps[steps.length - 1] as Hex)) steps.pop();
    return steps;
}

export function hasLineOfSight(c: ActiveCombat, from: Hex, to: Hex): boolean {
    return !hexLine(from, to).slice(1, -1).some((h) =>
        c.obstacles.some((o) => o.blocksReach && o.cells.some((cell) => sameHex(cell, h))));
}

export function inReach(c: ActiveCombat, attacker: CombatUnit, target: Hex): boolean {
    if (hexDistance(attacker.position, target) > attacker.weapon.reach) return false;
    return attacker.weapon.kind === "melee" || hasLineOfSight(c, attacker.position, target);
}
