import { ABILITIES } from "../chapters/abilities";
import { OBSTACLE_SHAPES } from "../chapters/obstacles";
import { COMBAT_LIMITS } from "../shared/constants/combat";
import type {
    AbilityDefinition,
    CombatEncounterDefinition,
    ObstacleShape,
    OffsetCoord,
    Weapon,
} from "../shared/types";
import { hexKey, isOnBoard, offsetToHex } from "./hex";

export function validateEncounter(
    e: CombatEncounterDefinition,
    shapes: Readonly<Record<string, ObstacleShape>> = OBSTACLE_SHAPES,
    abilities: Readonly<Record<string, AbilityDefinition>> = ABILITIES,
): void {
    const fail = (message: string): never => {
        throw new Error(`Encounter '${e.id}': ${message}`);
    };
    const { cols, rows } = e.board;
    const { minCols, maxCols, minRows, maxRows } = COMBAT_LIMITS;
    if (!Number.isInteger(cols) || cols < minCols || cols > maxCols) fail(`cols ${cols} must be ${minCols}-${maxCols}`);
    if (!Number.isInteger(rows) || rows < minRows || rows > maxRows) fail(`rows ${rows} must be ${minRows}-${maxRows}`);
    const interval = e.board.movingCellInterval;
    if (interval !== undefined && (!Number.isInteger(interval) || interval < 1)) {
        fail(`movingCellInterval ${interval} must be a whole number of at least 1`);
    }

    const checkPosition = (label: string, position: OffsetCoord | undefined): void => {
        if (position && !isOnBoard(offsetToHex(position), cols, rows)) {
            fail(`${label} position (${position.col}, ${position.row}) is off the board`);
        }
    };
    const checkAbility = (label: string, abilityId: string | undefined): void => {
        if (abilityId !== undefined && !abilities[abilityId]) fail(`${label} has unknown ability '${abilityId}'`);
    };
    const checkUnit = (label: string, moveRange: number, weapon: Weapon): void => {
        if (weapon.reach < 1) fail(`${label} weapon reach must be at least 1`);
        if (moveRange < 0) fail(`${label} moveRange must not be negative`);
    };

    for (const rule of e.obstacles ?? []) {
        if ("shapeId" in rule && !shapes[rule.shapeId]) fail(`unknown obstacle shape '${rule.shapeId}'`);
    }
    for (const hazard of e.hazards ?? []) checkPosition(`hazard '${hazard.kind}'`, hazard.position);

    checkUnit("player", e.player.moveRange, e.player.weapon);
    checkAbility("player", e.player.abilityId);

    const ids = new Set<string>(["player"]);
    // The protagonist always starts at col 0 of the middle row (see placeUnits in board.ts).
    const PROTAGONIST_START: OffsetCoord = { col: 0, row: Math.floor(rows / 2) };
    const taken = new Map<string, string>([[hexKey(offsetToHex(PROTAGONIST_START)), "the protagonist"]]);
    const claimHex = (label: string, position: OffsetCoord | undefined): void => {
        if (!position) return;
        const key = hexKey(offsetToHex(position));
        const other = taken.get(key);
        if (other) fail(`${label} is on the same hex as ${other} (${position.col}, ${position.row})`);
        taken.set(key, label);
    };
    const claimId = (id: string): void => {
        if (ids.has(id)) fail(`duplicate unit id '${id}'`);
        ids.add(id);
    };

    for (const ally of e.allies ?? []) {
        claimId(ally.id);
        if (ally.side !== "player") fail(`ally '${ally.id}' must be on the player side`);
        checkUnit(`ally '${ally.id}'`, ally.moveRange, ally.weapon);
        checkAbility(`ally '${ally.id}'`, ally.abilityId);
        checkPosition(`ally '${ally.id}'`, ally.position);
        claimHex(`ally '${ally.id}'`, ally.position);
    }

    for (const enemy of e.enemies) {
        claimId(enemy.id);
        if (enemy.side === "player") fail(`enemy '${enemy.id}' must not be on the player side`);
        checkUnit(`enemy '${enemy.id}'`, enemy.moveRange, enemy.weapon);
        checkAbility(`enemy '${enemy.id}'`, enemy.abilityId);
        checkPosition(`enemy '${enemy.id}'`, enemy.position);
        claimHex(`enemy '${enemy.id}'`, enemy.position);
        if (!enemy.plans || enemy.plans.length === 0) fail(`enemy '${enemy.id}' needs at least one plan`);
        for (const plan of enemy.plans ?? []) {
            if (plan.weight <= 0) fail(`plan '${plan.id}' of '${enemy.id}' needs a positive weight`);
            if (plan.steps.length > enemy.actions) {
                fail(`plan '${plan.id}' of '${enemy.id}' has more steps than the ${enemy.actions} actions`);
            }
        }
    }
}
