export interface ItemDefinition {
    name: string;
    quality: "curse" | "common" | "uncommon" | "rare" | "epic";
    color: string;
    discoveryText: string;
    /** Using an item that has this kills the player. */
    deathReason?: string;
}
