import type { Event } from "./events";
import type { QteSequenceResult, QteConfig } from "./qte";
import type { TextPosition, TextRenderOptionsInput, TextRenderRequest } from "./text";

export type ChapterId = number;
export type SceneNumber = number;
export type SceneId = `${ChapterId}_${SceneNumber}` | `death_${SceneNumber}`;

export interface StoryChoice {
    id: string;
    label: string;
    destination: SceneDestination;
    effects?: StoryEffect[];
    condition?: StoryCondition;
    /** Time the action takes, shown after the label, e.g. "0:30". */
    duration?: string;
    /** Label shown instead while the player is confused. */
    confusedLabel?: string;
    /** A pacified player cannot pick this. */
    aggressive?: boolean;
    /** Set by the engine when the choice is shown but cannot be picked. */
    blocked?: boolean;
}
export type StoryEffect =
    | { type: "setCharacterChoice"; record: Record<string, string>; }
    | { type: "applyStatus"; status: string; amount: number; deathReason?: string }
    | { type: "addItem"; itemId: string }
    | { type: "collectDrop" }
    | { type: "discover"; discoveryId: string }
    | { type: "applyEffect"; effectId: string; kind: ActiveEffectKind; target: string; magnitude: number; durationChoices?: number }
    | { type: "removeEffect"; effectId: string };

export type ActiveEffectKind = "buff" | "debuff";

export interface ActiveEffect {
    kind: ActiveEffectKind;
    target: string;
    magnitude: number;
    remainingChoices: number | null;
}

export type SceneDestination =
    | { type: "scene"; sceneId: SceneId }
    | { type: "combat"; encounterId: string }
    /** `odds` (0-1) is the chance of ending up in `hit` instead of `miss`. */
    | { type: "chance"; odds: number; hit: SceneId; miss: SceneId }
    | { type: "back" }
    | { type: "death" }
    | { type: 'None' };


export interface StoryScene {
    id: SceneId;
    title: string;
    text: string | string[];
    /* - text position **/
    position?: TextPosition;
    textOptions?: TextRenderOptionsInput;
    choices: StoryChoice[];
    variants?: SceneVariant[];
    contentNotice?: string;
    qte?: QteConfig;
    /** `color` is what the text flashes in when shown. */
    hiddenText?: { id: string; text: string; color?: string }[];
    deathSceneId?: SceneId;
    gameOver?: boolean;
    sidebarTitle?: string;
    /** Title shown instead while the player is confused. */
    confusedTitle?: string;
    /** Dying respawns the player at the last checkpoint passed. */
    checkpoint?: boolean;
    unlocksMap?: boolean;
    /** Rolls a random enemy group; `{count}`, `{enemy}` and `{plural}` in the text describe it. */
    hasEnemies?: boolean;
    /** A quick-time event with one round per enemy in the group. */
    enemyQte?: Pick<QteConfig, "countdownSeconds" | "input" | "angles">;
}

interface SceneVariant {
    condition: StoryCondition;
    text: string | string[];
    choices: StoryChoice[];
}

export type StoryCondition =
    | { type: "characterChoice"; record: Record<string, string> }
    | { type: "discovery"; discoveryId: string; discovered: boolean }
    | { type: "statusAtLeast"; status: string; amount: number }
    | { type: "statusBelow"; status: string; amount: number }
    | { type: "dropAvailable" }
    | { type: "allOf"; conditions: StoryCondition[] };

/** Everything the story screen needs to draw one scene. */
export interface StoryViewRenderOptions {
    events: readonly Event[];
    statuses: Readonly<Record<string, number>>;
    manaUnlocked: boolean;
    characterChoices: Readonly<Record<string, string>>;
    discoveries: readonly string[];
    activeEffects: Readonly<Record<string, ActiveEffect>>;
    isDead: boolean;
    mapUnlocked?: boolean;
    notice?: string;
    /** Set when this visit's quick-time event is already done. */
    qteResult?: QteSequenceResult;
    onRespawn: () => void;
    onChoice: (choiceId: string) => void;
    onEventChoice: (event: Event, choice: StoryChoice) => void;
    onQteResult: (result: QteSequenceResult) => void;
    onRestart: () => void;
}

export interface StoryChoiceList {
    navigation: HTMLElement;
    buttons: HTMLButtonElement[];
}

export interface StoryContent {
    element: HTMLElement;
    textRequests: TextRenderRequest[];
    choiceButtons: HTMLButtonElement[];
    qteContainer: HTMLElement | null;
}

export interface StoryEventContent {
    element: HTMLElement;
    textRequest: TextRenderRequest;
    choiceButtons: HTMLButtonElement[];
}

export interface SidebarRenderOptions {
    scene: StoryScene;
    statuses: Readonly<Record<string, number>>;
    manaUnlocked: boolean;
    characterChoices: Readonly<Record<string, string>>;
    effects: Readonly<Record<string, ActiveEffect>>;
    discoveries: readonly string[];
    isDead: boolean;
    mapUnlocked?: boolean;
}
