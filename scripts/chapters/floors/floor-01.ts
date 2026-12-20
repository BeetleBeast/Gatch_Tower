import type { ContentFloor } from "../../shared/types/content";

export type Floor01SceneId = "1_0" | "1_1" | "1_2" | "1_3" | "1_4" | "1_5" | "1_6" | "1_7" | "1_8" | "1_9" | "1_10" | "1_12";
export type Floor01DiscoveryId = "hidden-alcove" | "green-gemstone";

export const floor01Scenes: Readonly<ContentFloor<Floor01SceneId>> = {
    "1_0": {
        id: "1_0",
        title: "Cave Exploration",
        text: "As you wander through the cave's labyrinth-like passages, you encounter a variety of pathways, each offering its own unique allure. One path is adorned with vibrant green moss, another lined with glittering crystals, while another disappears into shadowed depths. Further along, you find yourself following the course of an underground stream, and eventually, you stumble upon a cavern illuminated by bioluminescent fungi. Each pathway beckons with its own mysteries, inviting you to explore deeper into the heart of the cave's secrets.",
        choices: [
            { id: "mossyPassage", label: "The Mossy Passage", destination: { type: "scene", sceneId: "1_1" } },
            { id: "crystalTunnel", label: "The Crystal Tunnel", destination: { type: "scene", sceneId: "1_2" } },
            { id: "shadowedCorridor", label: "The Shadowed Corridor", destination: { type: "scene", sceneId: "1_3" } },
            { id: "undergroundStream", label: "The Subterranean Stream", destination: { type: "scene", sceneId: "1_4" } },
            { id: "fungalGrove", label: "The Fungal Grove", destination: { type: "scene", sceneId: "1_5" } },
        ],
    },
    "1_1": {
        id: "1_1",
        title: "Cave Exploration",
        text: "The current area is enveloped in a verdant embrace, with lush green moss covering every surface. The air is cool and fresh, carrying the earthy scent of vegetation. Shafts of dim light filter through the canopy above, casting dappled patterns on the moss-covered ground.",
        choices: [
            { id: "previous", label: "Previously", destination: { type: "back" } },
            { id: "fightCrawler", label: "Confront the cave crawler", destination: { type: "combat", encounterId: "mossCrawler" } },
            { id: "followMoss", label: "Follow the moss deeper into the passage", destination: { type: "scene", sceneId: "1_6" } },
        ],
    },
    "1_2": {
        id: "1_2",
        title: "Cave Exploration",
        text: "In this area, the walls sparkle with the mesmerizing glow of crystals, illuminating the surroundings with a soft, ethereal light. The air feels charged with energy, and the ground beneath your feet shimmers with crystalline formations. Every step echoes softly in the cavernous space, creating a sense of wonder and awe.",
        choices: [
            { id: "previous", label: "Previously", destination: { type: "back" } },
            { id: "continue", label: "Next", destination: { type: "scene", sceneId: "1_7" } },
        ],
    },
    "1_3": {
        id: "1_3",
        title: "Cave Exploration",
        text: "As you navigate this area, darkness presses in from all sides, enveloping you in an oppressive gloom. The air feels heavy and stifling, and the sound of your own footsteps echoes eerily in the silence. Shapes shift and morph in the shadows, playing tricks on your senses and heightening your sense of unease.",
        choices: [
            { id: "previous", label: "Previously", destination: { type: "back" } },
            { id: "continue", label: "Next", destination: { type: "scene", sceneId: "1_8" } },
        ],
    },
    "1_4": {
        id: "1_4",
        title: "Cave Exploration",
        text: "Here, the area is defined by the presence of a crystal-clear stream that meanders through the cavern. The sound of rushing water fills the air, accompanied by the gentle drip of stalactites above. The walls are slick with moisture, and patches of bioluminescent fungi cast a soft, eerie glow on the surroundings.",
        choices: [
            { id: "previous", label: "Previously", destination: { type: "back" } },
            { id: "continue", label: "Next", destination: { type: "scene", sceneId: "1_9" } },
        ],
    },
    "1_5": {
        id: "1_5",
        title: "Cave Exploration",
        text: "In this area, the cavern is alive with the soft glow of bioluminescent fungi, casting an otherworldly light on the surroundings. The air is thick with the earthy scent of mushrooms, and strange shapes loom in the shadows. The ground beneath your feet is spongy with fungal growth, adding to the surreal atmosphere of the grove.",
        choices: [
            { id: "previous", label: "Previously", destination: { type: "back" } },
            { id: "continue", label: "Next", destination: { type: "scene", sceneId: "1_10" } },
        ],
    },
    "1_6": {
        id: "1_6",
        title: "Cave Exploration",
        confusedTitle: "Finding an exit?",
        text: [
            "As you traverse the mossy passage, you stumble upon a hidden alcove where a delicate flower blooms amidst the verdant foliage. Its petals shimmer with an otherworldly glow, emitting a faint, melodic hum. The flower seems to beckon to you, offering a sense of peace and serenity amidst the chaos of the cave.",
            "What shall you do",
        ],
        hiddenText: [
            { id: "hidden-alcove", text: "You have discovered a hidden alcove nestled within the mossy passage, its entrance partially obscured by verdant foliage." },
        ],
        choices: [
            { id: "leave", label: "Leave the area undisturbed", confusedLabel: "Leave the area disturbed", destination: { type: "scene", sceneId: "1_1" } },
            {
                id: "investigate",
                label: "Investigate the hidden alcove.",
                destination: { type: "scene", sceneId: "1_12" },
                condition: { type: "discovery", discoveryId: "hidden-alcove", discovered: true },
            },
            {
                id: "listen",
                label: "Listen to the soothing melody of the flower.",
                confusedLabel: "gain strength by listening to the soothing melody of the flower.",
                destination: { type: "None" },
                effects: [
                    { type: "applyStatus", status: "fatigue", amount: -10 },
                    { type: "applyEffect", effectId: "flower-pacified", kind: "debuff", target: "Pacified", magnitude: 20, durationChoices: 1 },
                    { type: "applyEffect", effectId: "flower-confusion", kind: "debuff", target: "Confusion", magnitude: 20, durationChoices: 1 },
                ],
            },
            { id: "continue", label: "Continue exploring the passage", destination: { type: "scene", sceneId: "2_0" } },
            {
                id: "rest",
                label: "Sit quietly and observe the surroundings",
                destination: { type: "None" },
                effects: [{ type: "applyStatus", status: "fatigue", amount: -20 }],
            },
            {
                id: "feelMoss",
                label: "Feel the texture of the moss beneath your fingertips.",
                confusedLabel: "gain extra lives by touching the mesmerizing moss.",
                destination: { type: "None" },
                condition: { type: "discovery", discoveryId: "hidden-alcove", discovered: false },
                effects: [{ type: "discover", discoveryId: "hidden-alcove" }],
            },
        ],
    },
    "1_7": {
        id: "1_7",
        title: "Cave Exploration",
        text: [
            "In the heart of the crystal tunnel, you discover a shimmering pool of water, its surface reflecting the myriad hues of the surrounding crystals. As you approach, you notice a faint figure standing at the water's edge, its form obscured by the dancing light.",
            "What shall you do",
        ],
        choices: [
            { id: "leave", label: "Leave the area undisturbed", destination: { type: "scene", sceneId: "1_2" } },
            { id: "approachFigure", label: "Approach the figure cautiously.", destination: { type: "None" }, todo: true },
            { id: "observePool", label: "Sit quietly by the pool and observe.", destination: { type: "None" }, todo: true },
            { id: "castStone", label: "Cast a stone into the pool.", destination: { type: "None" }, todo: true },
            { id: "communicate", label: "Attempt to communicate with the figure.", destination: { type: "None" }, todo: true },
            {
                id: "feelWalls",
                label: "Feel the cool crystal walls with your hands.",
                destination: { type: "None" },
                effects: [{ type: "applyStatus", status: "health", amount: -15, deathReason: "of an ambiguous pond of glazend color" }],
            },
        ],
    },
    "1_8": {
        id: "1_8",
        title: "Cave Exploration",
        text: [
            "Within the shadowed corridor, you come across a series of ancient runes etched into the cavern walls, their meanings lost to time. As you study the intricate symbols, you sense a faint stirring in the darkness, as if the very shadows themselves are alive with unseen energy.",
            "What shall you do",
        ],
        choices: [
            { id: "leave", label: "Leave the area undisturbed", destination: { type: "scene", sceneId: "1_3" } },
            { id: "touchRunes", label: "Reach out to touch the ancient runes.", destination: { type: "None" }, todo: true },
            { id: "readChant", label: "Attempt to read the chant or incantation.", destination: { type: "None" }, todo: true },
            { id: "continueCorridor", label: "Continue down the corridor.", destination: { type: "None" }, todo: true },
            { id: "meditate", label: "Meditate in front of the runes.", destination: { type: "None" }, todo: true },
            { id: "feelWalls", label: "Feel the texture of the walls for any irregularities.", destination: { type: "None" }, todo: true },
        ],
    },
    "1_9": {
        id: "1_9",
        title: "Cave Exploration",
        text: [
            "Along the banks of the subterranean stream, you encounter a family of glowing fish, their scales shimmering with iridescent light as they dart through the crystal-clear waters. They seem to be communicating with one another through a series of intricate patterns and movements, creating a mesmerizing display of aquatic ballet.",
            "What shall you do",
        ],
        choices: [
            { id: "leave", label: "Leave the area undisturbed", destination: { type: "scene", sceneId: "1_4" } },
            { id: "followStream", label: "Follow the stream to its source.", destination: { type: "None" }, todo: true },
            { id: "offerFood", label: "Offer a small offering of food to the fish.", destination: { type: "None" }, todo: true },
            { id: "admire", label: "Take a moment to admire the surroundings.", destination: { type: "None" }, todo: true },
            { id: "feelWater", label: "Feel the water with your hands.", destination: { type: "None" }, todo: true },
            { id: "listenStream", label: "Listen to the soothing sound of the rushing stream.", destination: { type: "None" }, todo: true },
        ],
    },
    "1_10": {
        id: "1_10",
        title: "Cave Exploration",
        text: [
            "Deep within the fungal grove, you stumble upon a cluster of luminous mushrooms, their caps pulsating with a soft, ethereal light. As you approach, you feel a sense of peace wash over you, as if the mushrooms are emitting a calming energy that soothes your weary soul.",
            "What shall you do",
        ],
        choices: [
            { id: "leave", label: "Leave the area undisturbed", destination: { type: "scene", sceneId: "1_5" } },
            { id: "sitMushrooms", label: "Sit amongst the mushrooms and observe.", destination: { type: "None" }, todo: true },
            { id: "touchMushrooms", label: "Reach out to touch the mushrooms.", destination: { type: "None" }, todo: true },
            { id: "inhale", label: "Inhale deeply, breathing in the aroma.", destination: { type: "None" }, todo: true },
            { id: "feelGround", label: "Feel the texture of the ground beneath your feet.", destination: { type: "None" }, todo: true },
            { id: "listenGrove", label: "Listen for any sounds emanating from the grove.", destination: { type: "None" }, todo: true },
        ],
    },
    "1_12": {
        id: "1_12",
        title: "Cave Exploration",
        text: [
            "You have found a hidden alcove tucked away within the mossy passage, concealed by lush greenery. Inside, the alcove opens into a small chamber adorned with shimmering crystals that reflect the dim light filtering through cracks in the ceiling. The air is cool and refreshing, carrying a faint hint of earthiness and mystery. Amidst the crystals, you spot a glimmering object half-buried in the moss—a small, intricately carved wooden box",
            "With careful hands, you consider the small, intricately carved wooden box half-buried in the moss. You have the option to:",
        ],
        hiddenText: [
            { id: "green-gemstone", color: "green", text: "You have found an uncommon green gemstone nestled within the intricately carved wooden box. Its hue is vibrant and captivating, catching the dim light with a mesmerizing sparkle. This discovery adds a unique and valuable treasure to your journey through the mossy passage." },
        ],
        choices: [
            { id: "leave", label: "Leave the box undisturbed and leave the alcove", destination: { type: "scene", sceneId: "1_6" } },
            {
                id: "openBox",
                label: "Pick up the box and examine its contents",
                destination: { type: "None" },
                condition: { type: "discovery", discoveryId: "green-gemstone", discovered: false },
                effects: [
                    { type: "discover", discoveryId: "green-gemstone" },
                    { type: "addItem", itemId: "green-gemstone" },
                ],
            },
        ],
    },
};
