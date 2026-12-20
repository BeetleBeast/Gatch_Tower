import type { SceneId, StoryScene } from "../shared/types";
import type { ContentFloor, GameSceneId } from "../shared/types/content";
import { floor00Scenes } from "./floors/floor-00";
import { floor01Scenes } from "./floors/floor-01";
import { floor02Scenes } from "./floors/floor-02";
import { deathScenes } from "./death";

// Typed with every listed id, so a floor that is left out here does not compile.
const scenes: ContentFloor<GameSceneId> = {
    ...floor00Scenes,
    ...floor01Scenes,
    ...floor02Scenes,
    ...deathScenes,
};

export const storyScenes: Readonly<Record<SceneId, StoryScene>> = scenes;
