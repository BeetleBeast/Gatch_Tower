import type { ObstacleShape } from "../shared/types";
import { keyedById } from "../shared/utils/keyedById";

const shapes = keyedById<ObstacleShape>()({
    "rock-small": {
        id: "rock-small",
        tags: ["rock"],
        size: "small",
        cells: [{ q: 0, r: 0 }],
        blocksMovement: true,
        blocksReach: true,
        interaction: "push",
    },
    "rock-pair": {
        id: "rock-pair",
        tags: ["rock"],
        size: "small",
        cells: [{ q: 0, r: 0 }, { q: 1, r: 0 }],
        blocksMovement: true,
        blocksReach: true,
    },
    "rock-arc": {
        id: "rock-arc",
        tags: ["rock"],
        size: "medium",
        cells: [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 1, r: -1 }],
        blocksMovement: true,
        blocksReach: true,
    },
    boulder: {
        id: "boulder",
        tags: ["rock"],
        size: "large",
        cells: [
            { q: 0, r: 0 },
            { q: 1, r: 0 },
            { q: 1, r: -1 },
            { q: 0, r: -1 },
            { q: -1, r: 0 },
            { q: -1, r: 1 },
            { q: 0, r: 1 },
        ],
        blocksMovement: true,
        blocksReach: true,
        pushable: false,
    },
    "moss-1": {
        id: "moss-1",
        tags: ["moss"],
        size: "small",
        cells: [{ q: 0, r: 0 }],
        blocksMovement: true,
        blocksReach: false,
        pushable: false,
    },
});

export type ShapeId = keyof typeof shapes;

export const OBSTACLE_SHAPES: Readonly<Record<string, ObstacleShape>> = shapes;
