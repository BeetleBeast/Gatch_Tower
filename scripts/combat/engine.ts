import { OBSTACLE_SHAPES } from "../chapters/obstacles";
import { COMBAT_LIMITS, HAZARD_EFFECTS } from "../shared/constants/combat";
import type {
    ActionPreview,
    ActiveCombat,
    CombatEncounterDefinition,
    CombatEvent,
    CombatStep,
    CombatUnit,
    Hex,
    Obstacle,
} from "../shared/types";
import { applyAbility, abilityOf, previewAbility } from "./abilities";
import { addLog, hazardAt, obstacleAt, setupBoard, unitAt } from "./board";
import { boardHexes, directionIndex, hexDistance, hexKey, isOnBoard, sameHex } from "./hex";
import { planIntents, resolveIntent, threatsAt } from "./intents";
import { findPath, inReach, pathToward } from "./pathing";
import { NO_ROOM, enterHex, obstacleHasRoom, pushObstacle, pushUnit } from "./push";
import { createRandom } from "./random";
import { validateEncounter } from "./validate";

const PLAYER_ID = "player";
const UNAVAILABLE = "That player unit is not available.";
const NO_ACTIONS = "No team actions left";

type HitCause = Extract<CombatEvent, { type: "hit" }>["cause"];
export type DamageUnit = (
    c: ActiveCombat, events: CombatEvent[], unit: CombatUnit, amount: number, sourceId: string | null, cause: HitCause,
) => void;

/** The only place a combat seed may come from Math.random. */
function randomizeSeed(): number {
    return Math.floor(Math.random() * 0x7fffffff) + 1;
}

function copyCombat(c: ActiveCombat): ActiveCombat {
    return structuredClone(c);
}

function fail(reason: string, kind: ActionPreview["kind"] = "none"): ActionPreview {
    return { ok: false, reason, kind, path: [], cost: 0, threatenedBy: [] };
}

function succeed(kind: ActionPreview["kind"], path: Hex[] = [], threatenedBy: string[] = []): ActionPreview {
    return { ok: true, reason: "", kind, path, cost: 1, threatenedBy };
}

export class CombatEngine {
    public createCombat(e: CombatEncounterDefinition, playerHealth: number = e.player.health): ActiveCombat {
        validateEncounter(e);
        if (!Number.isFinite(playerHealth) || playerHealth <= 0) {
            throw new RangeError("Player health must be greater than zero when combat starts.");
        }
        const seed = e.board.randomizeSeed ? randomizeSeed() : e.board.seed ?? 1;
        const random = createRandom(seed);
        const board = setupBoard(e, random, OBSTACLE_SHAPES, playerHealth);
        const combat: ActiveCombat = {
            encounterId: e.id,
            seed: random.seed,
            round: 1,
            cols: e.board.cols,
            rows: e.board.rows,
            ...board,
            intents: [],
            playerActions: e.player.actions,
            playerActionsRemaining: e.player.actions,
            phase: "player",
            movingCellInterval: e.board.movingCellInterval ?? COMBAT_LIMITS.defaultMovingCellInterval,
            actionsSinceTerrainMove: 0,
            log: [],
        };
        combat.intents = planIntents(combat, random);
        combat.seed = random.seed;
        return combat;
    }

    public previewAction(c: ActiveCombat, unitId: string, target: Hex): ActionPreview {
        if (c.result || c.phase !== "player") return fail(NO_ACTIONS);
        const unit = this.playerUnit(c, unitId);
        if (!unit) return fail(UNAVAILABLE);
        // Every action resolved here costs 1 (abilities preview separately).
        if (c.playerActionsRemaining < 1) return fail(NO_ACTIONS);
        if (!isOnBoard(target, c.cols, c.rows)) return fail("Tile is blocked");
        if (sameHex(target, unit.position)) return fail("");

        const occupant = unitAt(c, target);
        if (occupant && occupant.side !== "player") {
            return inReach(c, unit, target) ? succeed("attack") : fail("Out of reach", "attack");
        }
        if (occupant || obstacleAt(c, target)) return this.previewInteract(c, unitId, target);

        if (unit.hasMoved) return fail("Already moved this round", "move");
        const path = findPath(c, unit.id, target);
        if (!path) return fail("Tile is blocked", "move");
        const range = unit.moveRange - unit.slow;
        if (path.length > range) return fail(`Can't move above limit '${range}'`, "move");
        return succeed("move", path, threatsAt(c, target, unit.id));
    }

    /** Preview for shoving the unit on `target` or pushing the obstacle there. Costs 1 action. */
    public previewInteract(c: ActiveCombat, unitId: string, target: Hex): ActionPreview {
        if (c.result || c.phase !== "player") return fail(NO_ACTIONS);
        const unit = this.playerUnit(c, unitId);
        if (!unit) return fail(UNAVAILABLE);
        if (c.playerActionsRemaining < 1) return fail(NO_ACTIONS);
        if (!isOnBoard(target, c.cols, c.rows)) return fail("Tile is blocked");
        if (sameHex(target, unit.position)) return fail("");
        const adjacent = hexDistance(unit.position, target) === 1;
        const occupant = unitAt(c, target);
        if (occupant) {
            if (adjacent) return succeed("shove");
            return fail(occupant.side === "player" ? "Tile is occupied" : "Out of reach", "shove");
        }
        const obstacle = obstacleAt(c, target);
        if (obstacle && adjacent && obstacle.pushable) {
            return obstacleHasRoom(c, obstacle, directionIndex(unit.position, target)) ? succeed("interact") : fail(NO_ROOM, "interact");
        }
        return fail("Tile is blocked", "interact");
    }

    public move(c: ActiveCombat, unitId: string, target: Hex): CombatStep {
        const preview = this.require(c, unitId, target);
        if (preview.kind !== "move") throw new Error(preview.kind === "interact" ? "Tile is blocked" : "Tile is occupied");
        const next = copyCombat(c);
        const events: CombatEvent[] = [];
        const unit = this.playerUnit(next, unitId) as CombatUnit;
        const walked: Hex[] = [];
        const from = unit.position;
        const entered: CombatEvent[] = [];
        for (const hex of preview.path) {
            unit.position = hex;
            walked.push(hex);
            if (enterHex(next, entered, unit, hex, this.damageUnit).stop || next.result || unit.health <= 0) break;
        }
        unit.hasMoved = true;
        events.push({ type: "moved", unitId, from, path: walked }, ...entered);
        this.spend(next, events, preview.cost);
        return { combat: next, events };
    }

    public attack(c: ActiveCombat, unitId: string, targetId: string): CombatStep {
        const target = c.units.find((u) => u.id === targetId && u.health > 0);
        const actor = this.playerUnit(c, unitId);
        if (actor && (!target || target.side === "player")) throw new Error("Select a living hostile target.");
        const preview = this.require(c, unitId, target?.position ?? { q: Number.NaN, r: Number.NaN });
        if (preview.kind !== "attack") throw new Error("Select a living hostile target.");
        const next = copyCombat(c);
        const events: CombatEvent[] = [];
        const attacker = this.playerUnit(next, unitId) as CombatUnit;
        const victim = next.units.find((u) => u.id === targetId) as CombatUnit;
        this.damageUnit(next, events, victim, attacker.weapon.damage, attacker.id, "attack");
        this.spend(next, events, preview.cost);
        return { combat: next, events };
    }

    /** Shoves the unit on `target` one hex, or pushes the obstacle there one hex. Costs 1 action. */
    public interact(c: ActiveCombat, unitId: string, target: Hex): CombatStep {
        const preview = this.previewInteract(c, unitId, target);
        if (!preview.ok) throw new Error(preview.reason || "Tile is occupied");
        const actor = this.playerUnit(c, unitId) as CombatUnit;
        const victim = unitAt(c, target);
        const obstacle = victim ? undefined : obstacleAt(c, target);
        const direction = directionIndex(actor.position, target);
        const next = copyCombat(c);
        const events: CombatEvent[] = [];
        if (victim) pushUnit(next, events, victim.id, direction, 1, 1, this.damageUnit);
        else if (obstacle) pushObstacle(next, events, obstacle.id, direction);
        this.spend(next, events, 1);
        return { combat: next, events };
    }

    public previewAbility(c: ActiveCombat, unitId: string, target: Hex): ActionPreview {
        return previewAbility(c, this.playerUnit(c, unitId), target);
    }

    /** Uses the unit's ability on `target`. Costs the ability's action cost and starts its cooldown. */
    public useAbility(c: ActiveCombat, unitId: string, target: Hex): CombatStep {
        const preview = this.previewAbility(c, unitId, target);
        if (!preview.ok) throw new Error(preview.reason);
        const next = copyCombat(c);
        const events: CombatEvent[] = [];
        const actor = this.playerUnit(next, unitId) as CombatUnit;
        applyAbility(next, events, actor, abilityOf(actor)!, target, this.damageUnit);
        this.spend(next, events, preview.cost);
        return { combat: next, events };
    }

    public retreat(c: ActiveCombat): CombatStep {
        if (c.result || c.phase !== "player" || c.playerActionsRemaining < 1) throw new Error(NO_ACTIONS);
        if (!this.playerUnit(c, PLAYER_ID)) throw new Error(UNAVAILABLE);
        const next = copyCombat(c);
        const events: CombatEvent[] = [];
        next.result = "retreat";
        addLog(next, "You retreat.");
        this.spend(next, events, 1);
        return { combat: next, events };
    }

    /** Gives leftover team actions to the allies, runs the enemy and neutral phases, then ends the round. */
    public endPlayerTurn(c: ActiveCombat): CombatStep {
        const next = copyCombat(c);
        const events: CombatEvent[] = [];
        this.runEndTurn(next, events);
        return { combat: next, events };
    }

    private runEndTurn(c: ActiveCombat, events: CombatEvent[]): void {
        if (c.result || c.phase !== "player") return;
        this.runAllies(c, events);
        if (c.result) return;
        for (const phase of ["enemy", "neutral"] as const) {
            const intents = c.intents
                .filter((intent) => c.units.some((u) => u.id === intent.unitId && u.side === phase))
                .sort((a, b) => a.order - b.order);
            if (phase === "neutral" && intents.length === 0) continue;
            c.phase = phase;
            events.push({ type: "phase", phase });
            for (const intent of intents) {
                if (!c.units.some((u) => u.id === intent.unitId && u.health > 0)) continue;
                resolveIntent(c, events, intent, this.damageUnit);
                if (c.result) return;
                this.advanceMovingCells(c, events, 1);
            }
        }
        this.endRound(c, events);
    }

    /** Leftover team actions: allies take turns attacking the nearest hostile in reach, else moving toward one. */
    private runAllies(c: ActiveCombat, events: CombatEvent[]): void {
        while (c.playerActionsRemaining > 0 && !c.result) {
            const allies = c.units.filter((u) => u.side === "player" && u.id !== PLAYER_ID && u.health > 0);
            if (allies.length === 0) break;
            const ally = allies[(c.playerActions - c.playerActionsRemaining) % allies.length] as CombatUnit;
            this.allyAction(c, events, ally);
            c.playerActionsRemaining -= 1;
            if (c.result) break;
            this.advanceMovingCells(c, events, 1);
        }
        c.playerActionsRemaining = 0;
    }

    private allyAction(c: ActiveCombat, events: CombatEvent[], ally: CombatUnit): void {
        const hostiles = c.units
            .filter((u) => u.side !== "player" && u.health > 0)
            .sort((a, b) => hexDistance(ally.position, a.position) - hexDistance(ally.position, b.position));
        const target = hostiles.find((u) => inReach(c, ally, u.position));
        if (target) {
            this.damageUnit(c, events, target, ally.weapon.damage, ally.id, "attack");
            return;
        }
        const nearest = hostiles[0];
        if (!nearest || ally.hasMoved) return;
        const path = pathToward(c, ally.id, nearest.position, ally.moveRange - ally.slow, true);
        if (path.length === 0) return;
        const walked: Hex[] = [];
        const from = ally.position;
        const entered: CombatEvent[] = [];
        for (const hex of path) {
            ally.position = hex;
            walked.push(hex);
            if (enterHex(c, entered, ally, hex, this.damageUnit).stop || c.result || ally.health <= 0) break;
        }
        ally.hasMoved = true;
        events.push({ type: "moved", unitId: ally.id, from, path: walked }, ...entered);
        addLog(c, `${ally.name} moves toward ${nearest.name}.`);
    }

    /** Round-end hazards and slow, cooldowns, expiring obstacles, then the next round's intents. */
    private endRound(c: ActiveCombat, events: CombatEvent[]): void {
        events.push({ type: "phase", phase: "roundEnd" });
        for (const unit of c.units) {
            if (unit.health <= 0) continue;
            const hazard = hazardAt(c, unit.position);
            if (hazard?.kind === "thorns") this.damageUnit(c, events, unit, HAZARD_EFFECTS.thorns.damage, null, "hazard");
            else if (hazard?.kind === "spore") unit.pendingSlow = HAZARD_EFFECTS.spore.slow;
            if (c.result) return;
        }
        for (const unit of c.units) {
            unit.slow = unit.pendingSlow;
            unit.pendingSlow = 0;
            unit.hasMoved = false;
            unit.cooldownRemaining = Math.max(0, unit.cooldownRemaining - 1);
        }
        const expired = c.obstacles.filter((o) => o.expiresAfterRound === c.round);
        c.obstacles = c.obstacles.filter((o) => !expired.includes(o));
        for (const o of expired) events.push({ type: "obstacle", id: o.id, change: "expired" });
        c.round += 1;
        c.playerActionsRemaining = c.playerActions;
        const random = createRandom(c.seed);
        c.intents = planIntents(c, random);
        c.seed = random.seed;
        events.push({ type: "phase", phase: "player" });
        c.phase = "player";
    }

    /** Applies damage (guard for attacks and strikes, minimum 1), emits hit/died, logs, then checks the result. */
    private readonly damageUnit: DamageUnit = (c, events, unit, amount, sourceId, cause) => {
        if (unit.health <= 0) return;
        const guarded = cause === "attack" || cause === "strike";
        const dealt = guarded ? Math.max(1, amount - (unit.guard ?? 0)) : amount;
        // The event carries the health actually removed, so playback can rewind a killing blow to the right HP.
        const removed = Math.min(dealt, unit.health);
        unit.health -= removed;
        events.push({ type: "hit", targetId: unit.id, sourceId, amount: removed, cause });
        const source = sourceId === null ? undefined : c.units.find((u) => u.id === sourceId);
        addLog(c, source ? `${source.name} hit ${unit.name} for ${dealt}.` : `${unit.name} took ${dealt} damage.`);
        if (unit.health === 0) {
            events.push({ type: "died", unitId: unit.id });
            addLog(c, `${unit.name} fell.`);
        }
        this.checkResult(c);
    };

    /** Spends team actions, advances moving cells, and ends the player turn at 0. */
    private spend(c: ActiveCombat, events: CombatEvent[], cost: number): void {
        c.playerActionsRemaining = Math.max(0, c.playerActionsRemaining - cost);
        if (c.result) return;
        this.advanceMovingCells(c, events, cost);
        if (c.playerActionsRemaining === 0) this.runEndTurn(c, events);
    }

    private advanceMovingCells(c: ActiveCombat, events: CombatEvent[], actions: number): void {
        c.actionsSinceTerrainMove += actions;
        if (!(c.movingCellInterval >= 1)) return; // a bad interval must not loop forever
        while (c.actionsSinceTerrainMove >= c.movingCellInterval) {
            c.actionsSinceTerrainMove -= c.movingCellInterval;
            this.moveCells(c, events);
        }
    }

    /** Moves every moving cell to its marked next hex and marks a new seeded next hex. */
    private moveCells(c: ActiveCombat, events: CombatEvent[]): void {
        const movers = c.obstacles.filter((o): o is Obstacle & { moving: { next: Hex } } => o.moving !== undefined);
        if (movers.length === 0) return;
        const random = createRandom(c.seed);
        const pick = (hexes: Hex[]): Hex | undefined =>
            hexes.length === 0 ? undefined : hexes[Math.min(hexes.length - 1, Math.floor(random.next() * hexes.length))];
        for (const mover of movers) {
            const isFree = (h: Hex) => isOnBoard(h, c.cols, c.rows) && !unitAt(c, h)
                && !c.obstacles.some((o) => o !== mover && o.cells.some((cell) => sameHex(cell, h)));
            const free = () => boardHexes(c.cols, c.rows).filter(isFree);
            const destination = isFree(mover.moving.next) ? mover.moving.next : pick(free());
            if (!destination) continue;
            mover.cells = [destination];
            const taken = new Set(c.obstacles.filter((o) => o !== mover && o.moving).map((o) => hexKey(o.moving!.next)));
            const nextHex = pick(free().filter((h) => !sameHex(h, destination) && !taken.has(hexKey(h))));
            mover.moving = { next: nextHex ?? destination };
            events.push({ type: "obstacle", id: mover.id, change: "moved" });
        }
        c.seed = random.seed;
    }

    /** Defeat if the protagonist is dead, otherwise victory if no non-player unit is alive. */
    private checkResult(c: ActiveCombat): void {
        if (c.result) return;
        if (!c.units.some((u) => u.id === PLAYER_ID && u.health > 0)) c.result = "defeat";
        else if (!c.units.some((u) => u.side !== "player" && u.health > 0)) c.result = "victory";
    }

    private playerUnit(c: ActiveCombat, unitId: string): CombatUnit | undefined {
        return c.units.find((u) => u.id === unitId && u.side === "player" && u.health > 0);
    }

    /** Previews the action and throws its reason when it isn't allowed. */
    private require(c: ActiveCombat, unitId: string, target: Hex): ActionPreview {
        const preview = this.previewAction(c, unitId, target);
        if (!preview.ok) throw new Error(preview.reason || "Tile is occupied");
        return preview;
    }
}
