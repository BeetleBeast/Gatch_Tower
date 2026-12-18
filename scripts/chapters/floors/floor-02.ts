import type { SceneId, StoryScene } from "../../shared/types";

export const floor02Scenes: Readonly<Record<SceneId, StoryScene>> = {
    "2_0": {
        id: "2_0",
        title: "Cavern",
        text: [
            "Light spilled from a crack above—sunlight",
            "You see paths leading to dark corridors",
            "You hear a strange sound comming from the depths",
        ],
        hiddenText: [
            { id: "light-sound", text: "You hear a distant unclear sound comming from the light\nmaybe a bird?" },
        ],
        choices: [
            { id: "goToSound", label: "Go to the sound", destination: { type: "scene", sceneId: "2_1" } },
            {
                id: "observeLight",
                label: "Observe the light",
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
            { id: "continue", label: "Continue", destination: { type: "scene", sceneId: "2_2" } },
        ],
    },
    "2_2": {
        id: "2_2",
        title: "Cavern",
        text: [
            "After an hour of crawling through tight, crumbling passages, you emerged into a vast open cavern.",
            "Fresh air rushes in, just 200 meters ahead a blinding light marked the exit.",
        ],
        // Add when 2_3 and 2_4 are ported: "wait & Observe" -> 2_3, "run to the exit" -> 2_4.
        choices: [],
    },
};
