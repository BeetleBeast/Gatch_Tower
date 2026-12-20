import type { ActiveEffect, SceneId } from "./story";
import type { QteSequenceResult } from "./qte";
import type { Event } from "./events";
import type { ActiveCombat } from "./combat";
import type { EnemyEncounter } from "./enemies";

export interface GameState {
    schemaVersion: 8;
    currentSceneId: SceneId;
    sceneHistory: SceneId[];
    choicesMade: Record<SceneId, string>;
    characterChoices: Record<string, string>;
    statuses: Record<string, number>;
    manaUnlocked: boolean;
    discoveries: string[];
    isDead: boolean;
    effects: Record<string, ActiveEffect>;
    events: Record<string, Event>;
    qteResults: Record<SceneId, QteSequenceResult>;
    activeCombat: ActiveCombat | null;
    /** Item id to quantity. */
    inventory: Record<string, number>;
    checkpoint: SceneId;
    deathReason: string | null;
    enemyGroup: EnemyEncounter | null;
    mapUnlocked: boolean;
    /** One-off message shown above the next scene. */
    notice?: string;
}

export interface StartScreenActions {
    onContinue: () => void;
    onNewGame: () => void;
    onLoad: () => void;
    onSettings: () => void;
}
