import type { ContentFloor } from "../../shared/types/content";

export type Floor02SceneId = "2_0" | "2_1" | "2_2" | "2_3" | "2_4" | "2_5";
export type Floor02DiscoveryId = "light-sound";

export const floor02Scenes: Readonly<ContentFloor<Floor02SceneId>> = {
    "2_0": {
        id: "2_0",
        title: "Cavern",
        checkpoint: true,
        text: [
            "Light spilled from a crack above—sunlight",
            "You see paths leading to dark corridors",
            "You hear a strange sound coming from the depths",
        ],
        hiddenText: [
            { id: "light-sound", color: "var(--GreyedOut)", text: "You hear a distant unclear sound coming from the light\nmaybe a bird?" },
        ],
        choices: [
            { id: "goToSound", label: "Go to the sound", duration: "0:30", destination: { type: "scene", sceneId: "2_1" } },
            {
                id: "observeLight",
                label: "Observe the light",
                duration: "0:02",
                destination: { type: "None" },
                condition: { type: "discovery", discoveryId: "light-sound", discovered: false },
                effects: [
                    { type: "discover", discoveryId: "light-sound" },
                    { type: "applyStatus", status: "fear", amount: 1 },
                ],
            },
        ],
    },
    "2_1": {
        id: "2_1",
        title: "Cavern",
        text: [
            "Deeper in the cave, the air grew warmer, the silence broken by a distant sound.",
            "Light flickered through narrow cracks, guiding the way.",
        ],
        choices: [
            { id: "continue", label: "Continue", duration: "1:30", destination: { type: "scene", sceneId: "2_2" } },
        ],
    },
    "2_2": {
        id: "2_2",
        title: "Cavern",
        text: [
            "After an hour of crawling through tight, crumbling passages, you emerged into a vast open cavern.",
            "Fresh air rushes in, just 200 meters ahead a blinding light marked the exit.",
        ],
        choices: [
            { id: "waitObserve", label: "wait & Observe", duration: "0:05", destination: { type: "scene", sceneId: "2_3" } },
            { id: "runToExit", label: "run to the exit", destination: { type: "scene", sceneId: "2_4" } },
        ],
    },
    "2_3": {
        id: "2_3",
        title: "Cavern",
        hasEnemies: true,
        text: [
            "You observe your surroundings and find {count} {enemy}{plural}.",
            "They don't notice your presence.",
        ],
        choices: [
            {
                id: "fight",
                label: "Fight | increase critical hit",
                duration: "0:05",
                aggressive: true,
                destination: { type: "scene", sceneId: "2_4" },
            },
            {
                id: "runPast",
                label: "Run past | increased chance of being caught",
                duration: "0:01",
                destination: { type: "chance", odds: 0.6, hit: "2_4", miss: "2_5" },
            },
            {
                id: "sneakPast",
                label: "sneak past | decreased chance of being caught",
                duration: "1:00",
                destination: { type: "chance", odds: 0.2, hit: "2_4", miss: "2_5" },
            },
        ],
    },
    "2_4": {
        id: "2_4",
        title: "Cavern",
        hasEnemies: true,
        text: ["You are caught by {count} {enemy}{plural}."],
        enemyQte: { countdownSeconds: 3, input: "Space", angles: [45, 60, -60] },
        choices: [
            {
                id: "pickUpDrop",
                label: "pick up drop",
                duration: "0:05",
                destination: { type: "None" },
                condition: { type: "dropAvailable" },
                effects: [{ type: "collectDrop" }],
            },
            { id: "runToExit", label: "run to the exit", destination: { type: "scene", sceneId: "2_5" } },
        ],
    },
    "2_5": {
        id: "2_5",
        title: "end of the cavern",
        unlocksMap: true,
        text: [
            "With your enemy's behind you, you rush towards the end of the cavern.",
            "Blinded by the light, you smell flowers that haven't been cultivated or trampled on what seems like a century.",
            "You feel the warmth of the sun on your skin, a sensation you haven't felt in what seems like an eternity.",
            "there doesn't seem to be any danger here, just a peaceful meadow.",
        ],
        choices: [
            { id: "climbTree", label: "climb the nearest tree", duration: "0:20", destination: { type: "None" }, todo: true },
            { id: "walk", label: "walk in a direction", destination: { type: "None" }, todo: true },
            { id: "calculateTime", label: "calculate the time | depends on knowledge", destination: { type: "None" }, todo: true },
        ],
        contentNotice: "This is the end of the story so far.",
    }
};
