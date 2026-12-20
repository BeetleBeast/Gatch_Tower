import type { SceneId } from "./story";

export interface Hex {
    q: number;
    r: number;
}
export interface OffsetCoord {
    col: number;
    row: number;
}

export type CombatSide = "player" | "enemy" | "neutral";
export type CombatPhase = "player" | "enemy" | "neutral";
export type CombatResult = "victory" | "retreat" | "defeat";
export type HazardKind = "thorns" | "spore" | "deepMoss";

export interface Weapon {
    reach: number;
    damage: number;
    kind: "melee" | "ranged";
}

export type AbilityEffect =
    | { type: "push"; distance: number; bumpMultiplier: number }
    | { type: "createObstacle"; shapeId: string; rounds: number };

export interface AbilityDefinition {
    id: string;
    name: string;
    description: string;
    cost: number;
    cooldown: number;
    target: "unit" | "tile";
    range: number;
    effects: AbilityEffect[];
}

export type PlanStep =
    | { type: "approach"; steps: number }
    | { type: "strikeTile"; pattern: "adjacent" | "line"; length: number; damage: number }
    | { type: "strikeUnit"; damage: number };

export interface EnemyPlanDefinition {
    id: string;
    name: string;
    weight: number;
    steps: PlanStep[];
}

export interface CombatUnitDefinition {
    id: string;
    name: string;
    side: CombatSide;
    health: number;
    actions: number;
    moveRange: number;
    weapon: Weapon;
    guard?: number;
    abilityId?: string;
    plans?: EnemyPlanDefinition[];
    position?: OffsetCoord;
}

export interface ObstacleShape {
    id: string;
    tags: string[];
    size: "small" | "medium" | "large";
    cells: Hex[]; // relative axial offsets, first cell {q:0,r:0}
    blocksMovement: boolean;
    blocksReach: boolean;
    pushable?: boolean; // default: cells.length === 1
    interaction?: "push";
}
export type ObstacleRule = { shapeId: string } | { tag: string; size: ObstacleShape["size"]; count: number };
export interface HazardRule {
    kind: HazardKind;
    position?: OffsetCoord;
    count?: number;
}

export interface CombatOutcomeDefinition {
    message?: string;
    destination?: SceneId;
    statusRewards?: Record<string, number>;
    discoveries?: string[];
    deathReason?: string;
    gameOver?: boolean;
}

export interface CombatEncounterDefinition {
    id: string;
    title: string;
    description: string;
    board: {
        cols: number;
        rows: number;
        seed?: number;
        randomizeSeed?: boolean;
        movingCells?: number;
        movingCellInterval?: number;
    };
    obstacles?: ObstacleRule[];
    hazards?: HazardRule[];
    player: { health: number; actions: number; moveRange: number; weapon: Weapon; abilityId?: string };
    allies?: CombatUnitDefinition[];
    enemies: CombatUnitDefinition[];
    outcomes: Record<CombatResult, CombatOutcomeDefinition>;
}

export interface CombatUnit extends Omit<CombatUnitDefinition, "position"> {
    position: Hex;
    maxHealth: number;
    hasMoved: boolean;
    slow: number; // move-range penalty for this round
    pendingSlow: number; // set by spore, becomes `slow` at round end
    cooldownRemaining: number;
}

export interface Obstacle {
    id: string;
    shapeId: string;
    cells: Hex[]; // absolute
    blocksMovement: boolean;
    blocksReach: boolean;
    pushable: boolean;
    expiresAfterRound?: number;
    moving?: { next: Hex }; // moving cells show their next hex
}

export interface Hazard {
    kind: HazardKind;
    position: Hex;
}

export interface Intent {
    unitId: string;
    order: number;
    planId: string;
    planName: string;
    moveTo: Hex | null; // absolute planned end position
    moveSteps: number;
    strikeTiles: Hex[]; // absolute
    tileDamage: number;
    strikeUnit: { targetId: string; damage: number } | null;
}

export interface ActiveCombat {
    encounterId: string;
    seed: number;
    round: number;
    cols: number;
    rows: number;
    units: CombatUnit[];
    obstacles: Obstacle[];
    hazards: Hazard[];
    intents: Intent[];
    playerActions: number;
    playerActionsRemaining: number;
    phase: CombatPhase;
    movingCellInterval: number;
    actionsSinceTerrainMove: number;
    log: string[]; // newest last, capped at 20
    result?: CombatResult;
}

export type CombatEvent =
    | { type: "moved"; unitId: string; from: Hex; path: Hex[] }
    | { type: "hit"; targetId: string; sourceId: string | null; amount: number; cause: "attack" | "strike" | "bump" | "hazard" }
    | { type: "missed"; unitId: string; reason: string }
    | { type: "pushed"; id: string; from: Hex; to: Hex } // unit or obstacle id
    | { type: "bumped"; unitId: string; into: "obstacle" | "unit" | "edge" }
    | { type: "died"; unitId: string }
    | { type: "phase"; phase: CombatPhase | "roundEnd" }
    | { type: "obstacle"; id: string; change: "created" | "expired" | "moved" };

export interface CombatStep {
    combat: ActiveCombat;
    events: CombatEvent[];
}

export interface ActionPreview {
    ok: boolean;
    reason: string;
    kind: "move" | "attack" | "shove" | "interact" | "none";
    path: Hex[];
    cost: number;
    threatenedBy: string[]; // unit ids whose intents would hit the unit at the target
}

export interface CombatViewActions {
    preview: (unitId: string, target: Hex) => ActionPreview;
    previewInteract: (unitId: string, target: Hex) => ActionPreview;
    previewAbility: (unitId: string, target: Hex) => ActionPreview;
    onMove: (unitId: string, target: Hex) => void;
    onAttack: (unitId: string, targetId: string) => void;
    onInteract: (unitId: string, target: Hex) => void; // shove a unit or push an obstacle
    onAbility: (unitId: string, target: Hex) => void;
    onEndTurn: () => void;
    onRetreat: () => void;
}

export interface SeededRandom {
    seed: number;
    next: () => number;
}
