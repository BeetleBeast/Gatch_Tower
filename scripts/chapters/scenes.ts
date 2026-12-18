import type { SceneId, StoryScene } from "../shared/types";
import { floor00Scenes } from "./floors/floor-00";
import { floor01Scenes } from "./floors/floor-01";
import { floor02Scenes } from "./floors/floor-02";
import { deathScenes } from "./death";

export const storyScenes: Readonly<Record<SceneId, StoryScene>> = {
    ...floor00Scenes,
    ...floor01Scenes,
    ...floor02Scenes,
    ...deathScenes,
};
