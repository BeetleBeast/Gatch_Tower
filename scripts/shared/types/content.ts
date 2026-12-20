/**
 * Strict versions of the story types, for the files in `scripts/chapters/`.
 * Each one is a narrower form of the type the game reads, so the game code needs none of them.
 */
import type { DeathSceneId } from "../../chapters/death";
import type { EncounterId } from "../../chapters/fights";
import type { Floor00SceneId } from "../../chapters/floors/floor-00";
import type { Floor01DiscoveryId, Floor01SceneId } from "../../chapters/floors/floor-01";
import type { Floor02DiscoveryId, Floor02SceneId } from "../../chapters/floors/floor-02";
import type { ItemId } from "../../chapters/items";
import type { ShapeId } from "../../chapters/obstacles";
import type { EffectTarget } from "../../chapters/statuses";
import type { StatusId } from "../constants/game";
import type { AbilityId } from "../../chapters/abilities";
import type { AbilityDefinition, AbilityEffect, CombatEncounterDefinition, CombatOutcomeDefinition, CombatResult, CombatUnitDefinition, ObstacleRule } from "./combat";
import type { EnemyGroupDefinition } from "./enemies";
import type { Event, StoryLocationDetails } from "./events";
import type { ActiveEffectKind, StoryChoice, StoryScene } from "./story";

// --- Names ---

/** A new floor adds its lists here. */
export type GameSceneId = Floor00SceneId | Floor01SceneId | Floor02SceneId | DeathSceneId;
export type DiscoveryId = Floor01DiscoveryId | Floor02DiscoveryId;
export type CharacterTrait = "eyes" | "hair" | "skin" | "stature" | "attire" | "gender";

// --- Buttons ---

type NonEmpty<T> = [T, ...T[]];
type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
type TraitValues = Partial<Record<CharacterTrait, string>>;

export type ContentCondition<Extra = never> =
    | { type: "characterChoice"; record: TraitValues }
    | { type: "discovery"; discoveryId: DiscoveryId; discovered: boolean }
    | { type: "statusAtLeast"; status: StatusId; amount: number }
    | { type: "statusBelow"; status: StatusId; amount: number }
    | { type: "allOf"; conditions: ContentCondition<Extra>[] }
    | Extra;

export type ContentEffect =
    | { type: "setCharacterChoice"; record: TraitValues }
    | { type: "applyStatus"; status: StatusId; amount: number; deathReason?: string }
    | { type: "addItem"; itemId: ItemId }
    | { type: "discover"; discoveryId: DiscoveryId }
    | { type: "applyEffect"; effectId: string; kind: ActiveEffectKind; target: EffectTarget; magnitude: number; durationChoices?: number }
    | { type: "removeEffect"; effectId: string };

/** There is no `death` here: a death is a health effect with a `deathReason`. */
export type ContentDestination =
    | { type: "scene"; sceneId: GameSceneId }
    | { type: "combat"; encounterId: EncounterId }
    | { type: "chance"; odds: number; hit: GameSceneId; miss: GameSceneId }
    | { type: "back" };

type ChoiceDetails = Pick<StoryChoice, "id" | "label" | "confusedLabel" | "aggressive"> & {
    duration?: `${number}:${Digit}${Digit}`;
};

/**
 * A button that stays put needs an effect, or `todo: true` while it is unfinished.
 * Keep this order: the compiler words its errors from the last line, which allows any destination,
 * so a misspelled scene is reported as that and not as a wrong kind of destination.
 */
type ChoiceOutcome<Effect> =
    | { destination: ContentDestination; effects?: Effect[]; todo?: never }
    | { destination: { type: "None" }; todo: true; effects?: never }
    | { destination: ContentDestination | { type: "None" }; effects: NonEmpty<Effect>; todo?: never };

type Choice<Effect, Condition> = ChoiceDetails & { condition?: Condition } & ChoiceOutcome<Effect>;

export type ContentChoice = Choice<ContentEffect, ContentCondition>;
/** Buttons in a scene with `hasEnemies` may also deal with what the enemies drop. */
export type EnemyChoice = Choice<ContentEffect | { type: "collectDrop" }, ContentCondition<{ type: "dropAvailable" }>>;

// --- Scenes ---

type SceneDetails =
    & Pick<StoryScene, "title" | "text" | "position" | "textOptions" | "contentNotice" | "qte" | "sidebarTitle" | "confusedTitle" | "checkpoint" | "unlocksMap">
    & { id: GameSceneId; hiddenText?: { id: DiscoveryId; text: string; color?: string }[] };

type Variant<SceneChoice, Condition> = { condition: Condition; text: string | string[]; choices: NonEmpty<SceneChoice> };

export type ContentScene = SceneDetails & (
    | {
        gameOver?: never;
        hasEnemies?: never;
        enemyQte?: never;
        choices: NonEmpty<ContentChoice>;
        variants?: Variant<ContentChoice, ContentCondition>[];
    }
    | {
        gameOver?: never;
        hasEnemies: true;
        enemyQte?: NonNullable<StoryScene["enemyQte"]>;
        choices: NonEmpty<EnemyChoice>;
        variants?: Variant<EnemyChoice, ContentCondition<{ type: "dropAvailable" }>>[];
    }
    | { gameOver: true; hasEnemies?: never; enemyQte?: never; choices: []; variants?: never }
);

/** Every scene in the list must be written, under a key that matches its `id`. */
export type ContentFloor<Id extends GameSceneId> = { [Key in Id]: ContentScene & { id: Key } };

// --- Random events ---

/** A bare `None` is allowed here, because it dismisses the event. */
type ContentEventChoice = ChoiceDetails & {
    condition?: ContentCondition;
    destination: ContentDestination | { type: "None" };
    effects?: ContentEffect[];
};

export type ContentEvent = Omit<Event, "choices" | "allowed_scenes"> & {
    choices: ContentEventChoice[];
    allowed_scenes: StoryLocationDetails | "All" | "None" | GameSceneId;
};

// --- Combat ---

export type ContentEnemyGroup = Omit<EnemyGroupDefinition, "enemies"> & {
    enemies: readonly { name: string; dropItemId: ItemId }[];
};

type ContentUnit = Omit<CombatUnitDefinition, "abilityId"> & { abilityId?: AbilityId };

/** A result that ends the game has to say what killed the player. */
type ContentOutcome =
    & Pick<CombatOutcomeDefinition, "message">
    & { destination?: GameSceneId; statusRewards?: Partial<Record<StatusId, number>>; discoveries?: DiscoveryId[] }
    & ({ gameOver?: false; deathReason?: string } | { gameOver: true; deathReason: string });

export type ContentEncounter = Omit<CombatEncounterDefinition, "player" | "allies" | "enemies" | "obstacles" | "outcomes"> & {
    player: Omit<CombatEncounterDefinition["player"], "abilityId"> & { abilityId?: AbilityId };
    allies?: ContentUnit[];
    enemies: ContentUnit[];
    obstacles?: (Extract<ObstacleRule, { tag: string }> | { shapeId: ShapeId })[];
    outcomes: Record<CombatResult, ContentOutcome>;
};

export type ContentAbility = Omit<AbilityDefinition, "effects"> & {
    effects: (
        | Extract<AbilityEffect, { type: "push" }>
        | (Extract<AbilityEffect, { type: "createObstacle" }> & { shapeId: ShapeId })
    )[];
};
