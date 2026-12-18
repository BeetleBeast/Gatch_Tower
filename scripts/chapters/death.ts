import type { SceneId, StoryScene } from "../shared/types";

/** Where every death leads, whatever caused it. */
export const deathScenes: Readonly<Record<SceneId, StoryScene>> = {
    "death_0": {
        id: "death_0",
        title: "Death",
        sidebarTitle: "Game Over",
        text: "You died.",
        choices: [],
        gameOver: true,
    },
};
