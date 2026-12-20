import type { ContentFloor } from "../shared/types/content";

export type DeathSceneId = "death_0";

/** Where every death leads, whatever caused it. */
export const deathScenes: Readonly<ContentFloor<DeathSceneId>> = {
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
