import type { HazardKind } from "../types";

export const COMBAT_LIMITS = {
    minCols: 4,
    maxCols: 9,
    minRows: 3,
    maxRows: 9,
    bumpDamage: 1,
    maxObstacleShare: 0.4,
    placementAttempts: 20,
    logLength: 20,
    defaultMovingCellInterval: 3,
} as const;

export const HAZARD_EFFECTS = {
    thorns: { damage: 3 },
    spore: { slow: 1 },
    deepMoss: { stopsMovement: true },
} as const satisfies Record<HazardKind, object>;
