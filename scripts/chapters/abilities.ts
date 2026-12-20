import type { AbilityDefinition } from "../shared/types";
import type { ContentAbility } from "../shared/types/content";
import { keyedById } from "../shared/utils/keyedById";

const abilities = keyedById<ContentAbility>()({
    heave: {
        id: "heave",
        name: "Heave",
        description: "Hurl an adjacent unit two hexes away. Collisions deal double bump damage.",
        cost: 2,
        cooldown: 1,
        target: "unit",
        range: 1,
        effects: [{ type: "push", distance: 2, bumpMultiplier: 2 }],
    },
    overgrow: {
        id: "overgrow",
        name: "Overgrow",
        description: "Raise a tangle of moss on a nearby hex. It blocks movement for two rounds.",
        cost: 2,
        cooldown: 2,
        target: "tile",
        range: 2,
        effects: [{ type: "createObstacle", shapeId: "moss-1", rounds: 2 }],
    },
});

export type AbilityId = keyof typeof abilities;

export const ABILITIES: Readonly<Record<string, AbilityDefinition>> = abilities;
