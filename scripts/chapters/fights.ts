import type { CombatEncounterDefinition } from "../shared/types";
import type { ContentEncounter } from "../shared/types/content";
import { keyedById } from "../shared/utils/keyedById";

const encounters = keyedById<ContentEncounter>()({
    mossCrawler: {
        id: "mossCrawler",
        title: "The Moss Crawler",
        description: "A cave crawler blocks the mossy passage. Move onto an adjacent tile and strike when you are ready.",
        board: { cols: 7, rows: 5, seed: 1042 },
        obstacles: [{ shapeId: "rock-small" }],
        hazards: [{ kind: "thorns", position: { col: 3, row: 2 } }],
        player: {
            health: 100,
            actions: 3,
            moveRange: 2,
            weapon: { reach: 1, damage: 10, kind: "melee" },
            abilityId: "heave",
        },
        allies: [{
            id: "moss-ally",
            name: "Mossling",
            side: "player",
            health: 20,
            actions: 1,
            moveRange: 2,
            weapon: { reach: 1, damage: 5, kind: "melee" },
            abilityId: "overgrow",
            position: { col: 1, row: 2 },
        }],
        enemies: [{
            id: "crawler",
            name: "Cave Crawler",
            side: "enemy",
            health: 20,
            actions: 2,
            moveRange: 1,
            guard: 2,
            weapon: { reach: 1, damage: 8, kind: "melee" },
            plans: [
                {
                    id: "bite",
                    name: "Bite",
                    weight: 2,
                    steps: [
                        { type: "approach", steps: 1 },
                        { type: "strikeTile", pattern: "adjacent", length: 1, damage: 8 },
                    ],
                },
                {
                    id: "lunge",
                    name: "Lunge",
                    weight: 1,
                    steps: [{ type: "strikeTile", pattern: "line", length: 2, damage: 6 }],
                },
            ],
        }],
        outcomes: {
            victory: {
                message: "The passage is quiet again. You continue toward the hidden alcove.",
                destination: "1_6",
                statusRewards: { health: 10 },
            },
            retreat: {
                message: "You fall back to the mossy passage.",
                destination: "1_1",
            },
            defeat: {
                message: "The cave crawler overpowers you.",
                deathReason: "the cave crawler overpowered you",
                gameOver: true,
            },
        },
    },
});

export type EncounterId = keyof typeof encounters;

export const COMBAT_ENCOUNTERS: Readonly<Record<string, CombatEncounterDefinition>> = encounters;
