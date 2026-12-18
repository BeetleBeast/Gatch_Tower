import type { SceneId, StoryScene } from "../shared/types";

/** Where every death leads, whatever caused it. */
export const deathScenes: Readonly<Record<SceneId, StoryScene>> = {
    "death_0": {
        id: "death_0",
        title: "Death",
        sidebarTitle: "Game Over",
        // {reason} is filled in with what killed the player.
        text: "You died because {reason}",
        choices: [],
        gameOver: true,
    },
};
