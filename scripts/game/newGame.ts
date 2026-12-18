import type { GameState, SceneId } from "../shared/types";
import { DEFAULT_GAME_STATUSES } from "../shared/constants";

export class NewGameFactory {
    private readonly initialSceneId: SceneId;

    constructor(initialSceneId: SceneId) {
        this.initialSceneId = initialSceneId;
    }

    public create(): GameState {
        return {
            schemaVersion: 7,
            currentSceneId: this.initialSceneId,
            sceneHistory: [],
            choicesMade: {},
            characterChoices: {},
            statuses: { ...DEFAULT_GAME_STATUSES },
            manaUnlocked: false,
            discoveries: [],
            isDead: false,
            effects: {},
            qteResults: {},
            events: {},
            activeCombat: null,
        };
    }
}
