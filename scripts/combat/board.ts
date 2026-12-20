import { OBSTACLE_SHAPES } from "../chapters/obstacles";
import { COMBAT_LIMITS, HAZARD_EFFECTS } from "../shared/constants/combat";
import type {
    ActiveCombat,
    CombatEncounterDefinition,
    CombatEvent,
    CombatUnit,
    CombatUnitDefinition,
    Hazard,
    Hex,
    Obstacle,
    ObstacleShape,
    SeededRandom,
} from "../shared/types";
import type { DamageUnit } from "./engine";
import { addHex, boardHexes, hexKey, hexToOffset, isOnBoard, neighbors, offsetToHex, rotateHex, sameHex } from "./hex";

/** The part of a combat the board rules read. An ActiveCombat fits. */
interface BoardState {
    cols: number;
    rows: number;
    units: readonly Pick<CombatUnit, "id" | "position" | "health">[];
    obstacles: readonly Obstacle[];
    hazards: readonly Hazard[];
}

export function obstacleAt(c: Pick<BoardState, "obstacles">, h: Hex): Obstacle | undefined {
    return c.obstacles.find((o) => o.cells.some((cell) => sameHex(cell, h)));
}

export function unitAt<U extends Pick<CombatUnit, "position" | "health">>(c: { units: readonly U[] }, h: Hex): U | undefined {
    return c.units.find((u) => u.health > 0 && sameHex(u.position, h));
}

export function hazardAt(c: Pick<BoardState, "hazards">, h: Hex): Hazard | undefined {
    return c.hazards.find((hz) => sameHex(hz.position, h));
}

export function isPassable(c: ActiveCombat | BoardState, h: Hex, ignoreUnitId?: string): boolean {
    if (!isOnBoard(h, c.cols, c.rows)) return false;
    if (c.obstacles.some((o) => o.blocksMovement && o.cells.some((cell) => sameHex(cell, h)))) return false;
    return !c.units.some((u) => u.health > 0 && u.id !== ignoreUnitId && sameHex(u.position, h));
}

/** Adds a line to the combat log, keeping the newest `logLength` lines. */
export function addLog(c: Pick<ActiveCombat, "log">, line: string): void {
    c.log.push(line);
    if (c.log.length > COMBAT_LIMITS.logLength) c.log.splice(0, c.log.length - COMBAT_LIMITS.logLength);
}

/** Applies the hazard on `hex` to a unit that just entered it. `stop` ends its movement. */
export function enterHex(
    c: ActiveCombat, events: CombatEvent[], unit: CombatUnit, hex: Hex, damageUnit: DamageUnit,
): { stop: boolean } {
    const hazard = hazardAt(c, hex);
    if (!hazard) return { stop: false };
    if (hazard.kind === "thorns") {
        damageUnit(c, events, unit, HAZARD_EFFECTS.thorns.damage, null, "hazard");
        return { stop: false };
    }
    if (hazard.kind === "spore") {
        unit.pendingSlow = HAZARD_EFFECTS.spore.slow;
        return { stop: false };
    }
    return { stop: HAZARD_EFFECTS.deepMoss.stopsMovement };
}

function inPlayerArea(h: Hex): boolean {
    return hexToOffset(h).col <= 1;
}

function inEnemyArea(h: Hex, cols: number): boolean {
    const { col, row } = hexToOffset(h);
    return col >= (row % 2 === 0 ? cols - 3 : cols - 2);
}

function pickIndex(length: number, random: SeededRandom): number {
    return Math.min(length - 1, Math.floor(random.next() * length));
}

function pickFrom<T>(items: readonly T[], random: SeededRandom): T | undefined {
    return items.length === 0 ? undefined : items[pickIndex(items.length, random)];
}

function makeUnit(def: CombatUnitDefinition, position: Hex): CombatUnit {
    const { position: _authored, ...rest } = def;
    return { ...rest, position, maxHealth: def.health, hasMoved: false, slow: 0, pendingSlow: 0, cooldownRemaining: 0 };
}

function floodReachesAll(state: BoardState, start: Hex, targets: readonly Hex[]): boolean {
    const seen = new Set([hexKey(start)]);
    const queue = [start];
    for (let head = 0; head < queue.length; head += 1) {
        const here = queue[head] as Hex;
        for (const n of neighbors(here)) {
            const key = hexKey(n);
            if (seen.has(key) || !isOnBoard(n, state.cols, state.rows)) continue;
            if (state.obstacles.some((o) => o.blocksMovement && o.cells.some((cell) => sameHex(cell, n)))) continue;
            seen.add(key);
            queue.push(n);
        }
    }
    return targets.every((t) => seen.has(hexKey(t)));
}

function placeUnits(e: CombatEncounterDefinition, random: SeededRandom, playerHealth: number): CombatUnit[] {
    const { cols, rows } = e.board;
    const hexes = boardHexes(cols, rows);
    const protagonist: CombatUnitDefinition = {
        id: "player", name: "You", side: "player",
        health: Math.min(playerHealth, e.player.health), actions: e.player.actions,
        moveRange: e.player.moveRange, weapon: e.player.weapon,
        ...(e.player.abilityId ? { abilityId: e.player.abilityId } : {}),
    };
    const units: CombatUnit[] = [makeUnit(protagonist, offsetToHex({ col: 0, row: Math.floor(rows / 2) }))];
    const defs = [...(e.allies ?? []), ...e.enemies];
    for (const def of defs) {
        if (def.position) units.push(makeUnit(def, offsetToHex(def.position)));
    }
    for (const def of defs) {
        if (def.position) continue;
        const free = hexes.filter((h) => !units.some((u) => sameHex(u.position, h)));
        const area = free.filter((h) =>
            def.side === "enemy" ? inEnemyArea(h, cols) : def.side === "player" ? inPlayerArea(h) : true);
        const spot = pickFrom(area.length > 0 ? area : free, random);
        if (!spot) throw new RangeError(`No free hex for unit '${def.id}'.`);
        units.push(makeUnit(def, spot));
    }
    return units;
}

function placeHazards(e: CombatEncounterDefinition, units: readonly CombatUnit[], random: SeededRandom): Hazard[] {
    const { cols, rows } = e.board;
    const hazards: Hazard[] = [];
    for (const rule of e.hazards ?? []) {
        if (rule.position) {
            hazards.push({ kind: rule.kind, position: offsetToHex(rule.position) });
            continue;
        }
        for (let i = 0; i < (rule.count ?? 0); i += 1) {
            const free = boardHexes(cols, rows).filter((h) =>
                !inPlayerArea(h) && !inEnemyArea(h, cols)
                && !units.some((u) => sameHex(u.position, h))
                && !hazards.some((hz) => sameHex(hz.position, h)));
            const spot = pickFrom(free, random);
            if (spot) hazards.push({ kind: rule.kind, position: spot });
        }
    }
    return hazards;
}

function toObstacle(shape: ObstacleShape, id: string, cells: Hex[]): Obstacle {
    return {
        id, shapeId: shape.id, cells,
        blocksMovement: shape.blocksMovement, blocksReach: shape.blocksReach,
        pushable: shape.pushable ?? shape.cells.length === 1,
    };
}

function tryLayout(
    e: CombatEncounterDefinition, state: BoardState, random: SeededRandom, shapes: Readonly<Record<string, ObstacleShape>>,
): Obstacle[] | null {
    const { cols, rows } = e.board;
    const hexes = boardHexes(cols, rows);
    const anchors = hexes.filter((h) => !inPlayerArea(h) && !inEnemyArea(h, cols));
    const limit = Math.floor(hexes.length * COMBAT_LIMITS.maxObstacleShare);
    const protagonist = state.units[0] as Pick<CombatUnit, "position">;
    const obstacles: Obstacle[] = [];
    let total = 0;
    type Request = { shapeId: string } | { tag: string; size: ObstacleShape["size"] };
    const requests: Request[] = (e.obstacles ?? []).flatMap((rule): Request[] =>
        "shapeId" in rule ? [{ shapeId: rule.shapeId }] : Array.from({ length: rule.count }, () => ({ tag: rule.tag, size: rule.size })));
    let failed = false;
    for (const request of requests) {
        let shape: ObstacleShape | undefined;
        if ("shapeId" in request) shape = shapes[request.shapeId];
        else shape = pickFrom(Object.values(shapes).filter((s) => s.tags.includes(request.tag) && s.size === request.size), random);
        if (!shape) throw new RangeError("No obstacle shape matches an obstacle rule.");
        const rotation = pickIndex(6, random);
        const anchor = pickFrom(anchors, random);
        if (failed || !anchor) { failed = true; continue; }
        const cells = shape.cells.map((cell) => addHex(anchor, rotateHex(cell, rotation)));
        total += cells.length;
        const taken = (h: Hex) =>
            obstacles.some((o) => o.cells.some((x) => sameHex(x, h)))
            || state.units.some((u) => sameHex(u.position, h))
            || state.hazards.some((hz) => sameHex(hz.position, h));
        if (total > limit || cells.some((h) => !isOnBoard(h, cols, rows) || inPlayerArea(h) || inEnemyArea(h, cols) || taken(h))) { failed = true; continue; }
        obstacles.push(toObstacle(shape, `${shape.id}-${obstacles.length + 1}`, cells));
        if (!floodReachesAll({ ...state, obstacles }, protagonist.position, state.units.map((u) => u.position))) failed = true;
    }
    return failed ? null : obstacles;
}

function addMovingCells(
    e: CombatEncounterDefinition, state: BoardState, obstacles: Obstacle[], random: SeededRandom,
    shapes: Readonly<Record<string, ObstacleShape>>,
): Obstacle[] {
    const shape = shapes["rock-small"];
    const { cols, rows } = e.board;
    if (!shape || !e.board.movingCells) return obstacles;
    const result = [...obstacles];
    const limit = Math.floor(boardHexes(cols, rows).length * COMBAT_LIMITS.maxObstacleShare);
    const protagonist = state.units[0] as Pick<CombatUnit, "position">;
    for (let i = 0; i < e.board.movingCells; i += 1) {
        const free = () => boardHexes(cols, rows).filter((h) =>
            !result.some((o) => o.cells.some((x) => sameHex(x, h) || (o.moving && sameHex(o.moving.next, h))))
            && !state.units.some((u) => sameHex(u.position, h))
            && !state.hazards.some((hz) => sameHex(hz.position, h)));
        for (let attempt = 0; attempt < COMBAT_LIMITS.placementAttempts; attempt += 1) {
            const here = pickFrom(free(), random);
            if (!here) break;
            const next = pickFrom(free().filter((h) => !sameHex(h, here)), random);
            if (!next) break;
            const candidate = { ...toObstacle(shape, `moving-${i + 1}`, [here]), moving: { next } };
            const trial = [...result, candidate];
            const cellCount = trial.reduce((n, o) => n + o.cells.length, 0);
            if (cellCount > limit) break;
            if (!floodReachesAll({ ...state, obstacles: trial }, protagonist.position, state.units.map((u) => u.position))) continue;
            result.push(candidate);
            break;
        }
    }
    return result;
}

export function setupBoard(
    e: CombatEncounterDefinition,
    random: SeededRandom,
    shapes: Readonly<Record<string, ObstacleShape>> = OBSTACLE_SHAPES,
    playerHealth: number = e.player.health,
): { units: CombatUnit[]; obstacles: Obstacle[]; hazards: Hazard[] } {
    const units = placeUnits(e, random, playerHealth);
    const hazards = placeHazards(e, units, random);
    const base: BoardState = { cols: e.board.cols, rows: e.board.rows, units, obstacles: [], hazards };
    let obstacles: Obstacle[] | null = [];
    if ((e.obstacles ?? []).length > 0) {
        obstacles = null;
        for (let attempt = 0; attempt < COMBAT_LIMITS.placementAttempts && !obstacles; attempt += 1) {
            obstacles = tryLayout(e, base, random, shapes);
        }
        if (!obstacles) {
            console.warn(`Combat '${e.id}': could not place obstacles after ${COMBAT_LIMITS.placementAttempts} attempts; using none.`);
            obstacles = [];
        }
    }
    obstacles = addMovingCells(e, base, obstacles, random, shapes);
    return { units, obstacles, hazards };
}
