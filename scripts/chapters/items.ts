import type { ItemDefinition } from "../shared/types";

const items = {
    "soul-redeemer": {
        name: "Soul Redeemer",
        quality: "curse",
        color: "#ff5c5c",
        discoveryText: "You have discovered a Soul Redeemer, a legendary item that holds immense power.",
        deathReason: "you used the soul redeemer",
    },
    "rock": {
        name: "rock",
        quality: "common",
        color: "#b0b0b0",
        discoveryText: "You have discovered a rock, a common item that can be used for various purposes.",
    },
    "stick": {
        name: "stick",
        quality: "common",
        color: "#b0b0b0",
        discoveryText: "You have discovered a stick, a common item that can be used for various purposes.",
    },
    "green-gemstone": {
        name: "green gemstone",
        quality: "uncommon",
        color: "#70d28b",
        discoveryText: "You have found an uncommon green gemstone nestled within the intricately carved wooden box. Its hue is vibrant and captivating, catching the dim light with a mesmerizing sparkle. This discovery adds a unique and valuable treasure to your journey through the mossy passage.",
    },
    "red-gemstone": {
        name: "red gemstone",
        quality: "uncommon",
        color: "#70d28b",
        discoveryText: "You have discovered a red gemstone, an uncommon item that can be used for various purposes.",
    },
    "blue-gemstone": {
        name: "blue gemstone",
        quality: "uncommon",
        color: "#70d28b",
        discoveryText: "You have discovered a blue gemstone, an uncommon item that can be used for various purposes.",
    },
    "brown-gemstone": {
        name: "brown gemstone",
        quality: "uncommon",
        color: "#70d28b",
        discoveryText: "You have discovered a brown gemstone, an uncommon item that can be used for various purposes.",
    },
    "white-gemstone": {
        name: "white gemstone",
        quality: "rare",
        color: "#72a7ff",
        discoveryText: "You have discovered a white gemstone, a rare item that can be used for various purposes.",
    },
    "dark-gemstone": {
        name: "dark gemstone",
        quality: "rare",
        color: "#72a7ff",
        discoveryText: "You have discovered a dark gemstone, a rare item that can be used for various purposes.",
    },
    "purple-gemstone": {
        name: "purple gemstone",
        quality: "epic",
        color: "#c58cff",
        discoveryText: "You have discovered a purple gemstone, an epic item that can be used for various purposes.",
    },
    "goblin-blood": {
        name: "goblin blood",
        quality: "common",
        color: "#b0b0b0",
        discoveryText: "You have discovered goblin blood, a common item that can be used for various purposes.",
    },
    "slime-core": {
        name: "slime core",
        quality: "common",
        color: "#b0b0b0",
        discoveryText: "You have discovered a slime core, a common item that can be used for various purposes.",
    },
    "knife": {
        name: "knife",
        quality: "uncommon",
        color: "#70d28b",
        discoveryText: "You have discovered a knife, an uncommon item that can be used for various purposes.",
    },
    "wolf-hide": {
        name: "wolf hide",
        quality: "uncommon",
        color: "#70d28b",
        discoveryText: "You have discovered a wolf hide, an uncommon item that can be used for various purposes.",
    },
    "orc-husk": {
        name: "orc husk",
        quality: "rare",
        color: "#72a7ff",
        discoveryText: "You have discovered a orc husk, an rare item that can be used for various purposes.",
    },
} satisfies Record<string, ItemDefinition>;

export type ItemId = keyof typeof items;

export const ITEMS: Readonly<Record<string, ItemDefinition>> = items;
