import { ABILITIES } from "../chapters/abilities";
import { OBSTACLE_SHAPES } from "../chapters/obstacles";
import type { AbilityDefinition, ActionPreview, ActiveCombat, CombatEvent, CombatUnit, Hex, Obstacle } from "../shared/types";
import { isPassable, unitAt } from "./board";
import { addHex, directionIndex, hexDistance, isOnBoard, sameHex } from "./hex";
import type { DamageUnit } from "./engine";
import { pushUnit } from "./push";

const NO_ACTIONS = "No team actions left";

function fail(reason: string): ActionPreview {
    return { ok: false, reason, kind: "interact", path: [], cost: 0, threatenedBy: [] };
}

export function abilityOf(unit: CombatUnit): AbilityDefinition | undefined {
    return unit.abilityId === undefined ? undefined : ABILITIES[unit.abilityId];
}

/** Cells the ability's obstacle would occupy when placed at `target`. */
function shapeCells(shapeId: string, target: Hex): Hex[] {
    const shape = OBSTACLE_SHAPES[shapeId];
    return (shape?.cells ?? [{ q: 0, r: 0 }]).map((cell) => addHex(target, cell));
}

function validTarget(c: ActiveCombat, actor: CombatUnit, ability: AbilityDefinition, target: Hex): boolean {
    // A unit ability never targets its own user: a push from its own hex has no direction.
    if (ability.target === "unit") return unitAt(c, target) !== undefined && !sameHex(target, actor.position);
    if (!isOnBoard(target, c.cols, c.rows)) return false;
    const create = ability.effects.find((e) => e.type === "createObstacle");
    const cells = create ? shapeCells(create.shapeId, target) : [target];
    return cells.every((cell) => isPassable(c, cell) && !c.obstacles.some((o) => o.cells.some((x) => x.q === cell.q && x.r === cell.r)));
}

export function previewAbility(c: ActiveCombat, actor: CombatUnit | undefined, target: Hex): ActionPreview {
    if (!actor) return fail("That player unit is not available.");
    const ability = abilityOf(actor);
    if (!ability) return fail("No ability");
    if (actor.cooldownRemaining > 0) return fail(`Ability on cooldown (${actor.cooldownRemaining})`);
    if (c.result || c.phase !== "player" || c.playerActionsRemaining < ability.cost) return fail(NO_ACTIONS);
    if (hexDistance(actor.position, target) > ability.range) return fail("Out of range");
    if (!validTarget(c, actor, ability, target)) return fail("No valid target");
    return { ok: true, reason: "", kind: "interact", path: [], cost: ability.cost, threatenedBy: [] };
}

/** Applies the ability's effects in order, then starts its cooldown. `c` must already be a copy. */
export function applyAbility(
    c: ActiveCombat, events: CombatEvent[], actor: CombatUnit, ability: AbilityDefinition, target: Hex,
    damageUnit: DamageUnit,
): void {
    const direction = directionIndex(actor.position, target);
    const victimId = ability.target === "unit" ? unitAt(c, target)?.id : undefined;
    for (const effect of ability.effects) {
        if (c.result) break;
        if (effect.type === "push") {
            if (victimId !== undefined) pushUnit(c, events, victimId, direction, effect.distance, effect.bumpMultiplier, damageUnit);
        } else {
            const shape = OBSTACLE_SHAPES[effect.shapeId];
            if (!shape) throw new Error(`There is no obstacle shape '${effect.shapeId}'.`);
            const count = c.obstacles.filter((o) => o.shapeId === shape.id).length;
            const obstacle: Obstacle = {
                id: `${shape.id}-r${c.round}-${count}`,
                shapeId: shape.id,
                cells: shapeCells(shape.id, target),
                blocksMovement: shape.blocksMovement,
                blocksReach: shape.blocksReach,
                pushable: shape.pushable ?? shape.cells.length === 1,
                expiresAfterRound: c.round + effect.rounds - 1,
            };
            c.obstacles.push(obstacle);
            events.push({ type: "obstacle", id: obstacle.id, change: "created" });
        }
    }
    actor.cooldownRemaining = ability.cooldown;
}
