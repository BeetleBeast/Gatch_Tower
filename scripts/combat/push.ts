import { COMBAT_LIMITS } from "../shared/constants/combat";
import type { ActiveCombat, CombatEvent, CombatUnit, Hex, Obstacle } from "../shared/types";
import { enterHex, unitAt } from "./board";
import { DIRECTIONS, addHex, isOnBoard, sameHex, subHex } from "./hex";
import { translateIntent } from "./intents";
import type { DamageUnit } from "./engine";

export { enterHex };

export const NO_ROOM = "There is no room to push that way.";

function unitById(c: ActiveCombat, unitId: string): CombatUnit {
    const unit = c.units.find((u) => u.id === unitId);
    if (!unit) throw new Error(`There is no unit '${unitId}'.`);
    return unit;
}

/** Pushes a unit up to `distance` hexes, one at a time. Returns the hex it ends on. */
export function pushUnit(
    c: ActiveCombat, events: CombatEvent[], unitId: string, direction: number, distance: number,
    bumpMultiplier: number, damageUnit: DamageUnit,
): Hex {
    const unit = unitById(c, unitId);
    const step = DIRECTIONS[((direction % 6) + 6) % 6] as Hex;
    const from = unit.position;
    const bump = COMBAT_LIMITS.bumpDamage * bumpMultiplier;
    // Hazard and bump events are held back so `pushed` comes first and playback slides the token before the hits land.
    const after: CombatEvent[] = [];
    for (let i = 0; i < distance && unit.health > 0 && !c.result; i += 1) {
        const next = addHex(unit.position, step);
        const blocker = unitAt(c, next);
        let into: "obstacle" | "unit" | "edge" | null = null;
        if (!isOnBoard(next, c.cols, c.rows)) into = "edge";
        else if (c.obstacles.some((o) => o.blocksMovement && o.cells.some((cell) => sameHex(cell, next)))) into = "obstacle";
        else if (blocker) into = "unit";
        if (into) {
            after.push({ type: "bumped", unitId: unit.id, into });
            damageUnit(c, after, unit, bump, null, "bump");
            if (blocker && into === "unit" && !c.result) damageUnit(c, after, blocker, bump, null, "bump");
            break;
        }
        unit.position = next;
        if (enterHex(c, after, unit, next, damageUnit).stop) break;
    }
    const to = unit.position;
    const moved = !sameHex(from, to);
    if (moved) events.push({ type: "pushed", id: unit.id, from, to });
    events.push(...after);
    if (moved) {
        const index = c.intents.findIndex((intent) => intent.unitId === unit.id);
        const intent = c.intents[index];
        if (intent && unit.health > 0) c.intents[index] = translateIntent(intent, subHex(to, from), c.cols, c.rows);
    }
    return to;
}

/** The cells an obstacle would occupy after a one-hex push. */
function pushedCells(obstacle: Obstacle, direction: number): Hex[] {
    const step = DIRECTIONS[((direction % 6) + 6) % 6] as Hex;
    return obstacle.cells.map((cell) => addHex(cell, step));
}

/** True when every cell of the obstacle can move one hex: on the board, with no unit or other obstacle there. */
export function obstacleHasRoom(c: ActiveCombat, obstacle: Obstacle, direction: number): boolean {
    return pushedCells(obstacle, direction).every((cell) =>
        isOnBoard(cell, c.cols, c.rows)
        && unitAt(c, cell) === undefined
        && !c.obstacles.some((o) => o !== obstacle && o.cells.some((x) => sameHex(x, cell))));
}

/** Moves every cell of an obstacle one hex. Throws when any destination is off the board, an obstacle or a unit. */
export function pushObstacle(c: ActiveCombat, events: CombatEvent[], obstacleId: string, direction: number): void {
    const obstacle = c.obstacles.find((o) => o.id === obstacleId);
    if (!obstacle) throw new Error(`There is no obstacle '${obstacleId}'.`);
    if (!obstacleHasRoom(c, obstacle, direction)) throw new Error(NO_ROOM);
    const cells = pushedCells(obstacle, direction);
    const from = obstacle.cells[0] as Hex;
    obstacle.cells = cells;
    events.push({ type: "pushed", id: obstacle.id, from, to: cells[0] as Hex });
}
