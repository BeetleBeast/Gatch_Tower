export interface EnemyGroupDefinition {
    /** How often this group turns up compared to the others. */
    weight: number;
    enemies: readonly { name: string; dropItemId: string }[];
    /** Chance (0-1) that each enemy leaves its item behind. */
    dropRate: number;
    amountRange: readonly [min: number, max: number];
    /** Time of one quick-time round in milliseconds. */
    speedRange: readonly [min: number, max: number];
}

/** The group rolled for this run of the cavern. */
export interface EnemyEncounter {
    name: string;
    count: number;
    speedMs: number;
    dropRate: number;
    dropItemId: string;
    looted: boolean;
}
