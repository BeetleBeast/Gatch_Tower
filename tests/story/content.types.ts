/**
 * Mistakes in game content that must not compile. Checked by `npm run typecheck`, never run.
 * If a line below starts compiling, its `@ts-expect-error` becomes the error.
 */
import type { AbilityId } from "../../scripts/chapters/abilities";
import type { ItemId } from "../../scripts/chapters/items";
import type { ShapeId } from "../../scripts/chapters/obstacles";
import type { EffectTarget } from "../../scripts/chapters/statuses";
import type { StatusId } from "../../scripts/shared/constants/game";
import type { ContentChoice, ContentEncounter, ContentEnemyGroup, ContentEvent, ContentFloor, ContentScene } from "../../scripts/shared/types/content";
import { keyedById } from "../../scripts/shared/utils/keyedById";

// --- Names from tables ---

// @ts-expect-error: no such item
export const wrongItem: ItemId = "rok";
// @ts-expect-error: no such status
export const wrongStatus: StatusId = "comprehention";
// @ts-expect-error: no such effect
export const wrongEffect: EffectTarget = "Confused?";
// @ts-expect-error: no such ability
export const wrongAbility: AbilityId = "heve";
// @ts-expect-error: no such obstacle shape
export const wrongShape: ShapeId = "rock-smal";

export const wrongTableId = keyedById<{ id: string }>()({
    // @ts-expect-error: the id does not repeat the key
    heave: { id: "heve" },
});

// --- Scenes: these must compile ---

const base = { id: "2_0", title: "Cavern", text: "Dark." } as const;
const button = { id: "a", label: "A" } as const;
const next = { ...button, destination: { type: "scene", sceneId: "2_1" } } as const;
const stay = { ...button, destination: { type: "None" } } as const;

export const scene: ContentScene = { ...base, choices: [next] };
export const enemyScene: ContentScene = { ...base, hasEnemies: true, enemyQte: { countdownSeconds: 3, input: "Space" }, choices: [{ ...stay, condition: { type: "allOf", conditions: [{ type: "dropAvailable" }] }, effects: [{ type: "collectDrop" }] }] };
export const placeholder: ContentChoice = { ...stay, todo: true };

// --- Scenes: these must not ---

// @ts-expect-error: a listed scene is missing
export const missingScene: ContentFloor<"2_0" | "2_1"> = { "2_0": { ...base, choices: [next] } };
export const wrongSceneKey: ContentFloor<"2_0" | "2_1"> = {
    "2_0": { ...base, choices: [next] },
    // @ts-expect-error: the id does not repeat the key
    "2_1": { ...base, id: "2_0", choices: [next] },
};
export const unlistedScene: ContentFloor<"2_0"> = {
    "2_0": { ...base, choices: [next] },
    // @ts-expect-error: written but not in the list
    "2_1": { ...base, id: "2_1", choices: [next] },
};
// @ts-expect-error: a scene needs a button
export const noButtons: ContentScene = { ...base, choices: [] };
// @ts-expect-error: a game-over scene has no buttons
export const buttonsAfterDeath: ContentScene = { ...base, gameOver: true, choices: [next] };
// @ts-expect-error: enemyQte needs hasEnemies
export const qteWithoutEnemies: ContentScene = { ...base, enemyQte: { countdownSeconds: 3, input: "Space" }, choices: [next] };
// @ts-expect-error: collectDrop needs hasEnemies
export const dropWithoutEnemies: ContentScene = { ...base, choices: [{ ...stay, effects: [{ type: "collectDrop" }] }] };
// @ts-expect-error: dropAvailable needs hasEnemies, even inside allOf
export const dropCheckWithoutEnemies: ContentScene = { ...base, choices: [{ ...next, condition: { type: "allOf", conditions: [{ type: "dropAvailable" }] } }] };
// @ts-expect-error: a variant button follows the same rules
export const emptyVariantButton: ContentScene = { ...base, choices: [next], variants: [{ condition: { type: "allOf", conditions: [] }, text: "x", choices: [stay] }] };

// @ts-expect-error: stays put and does nothing
export const doesNothing: ContentChoice = { ...stay };
// @ts-expect-error: no such scene
export const wrongDestination: ContentChoice = { ...button, destination: { type: "scene", sceneId: "9_99" } };
// @ts-expect-error: no such scene
export const wrongChance: ContentChoice = { ...button, destination: { type: "chance", odds: 0.5, hit: "2_1", miss: "2_9" } };
// @ts-expect-error: no such fight
export const wrongFight: ContentChoice = { ...button, destination: { type: "combat", encounterId: "mossCraler" } };
// @ts-expect-error: deaths go through a health effect with a deathReason
export const directDeath: ContentChoice = { ...button, destination: { type: "death" } };
// @ts-expect-error: no such discovery
export const wrongDiscovery: ContentChoice = { ...next, condition: { type: "discovery", discoveryId: "light-sund", discovered: true } };
// @ts-expect-error: no such character trait
export const wrongTrait: ContentChoice = { ...next, effects: [{ type: "setCharacterChoice", record: { eye: "blue" } }] };
// @ts-expect-error: a duration reads like 0:30
export const wrongDuration: ContentChoice = { ...next, duration: "30" };

// --- Fights ---

type Outcome = ContentEncounter["outcomes"]["defeat"];
const fighter = { health: 1, actions: 1, moveRange: 1, weapon: { reach: 1, damage: 1, kind: "melee" } } as const;

// @ts-expect-error: a fight that ends the game needs a deathReason
export const deathWithoutReason: Outcome = { gameOver: true };
// @ts-expect-error: no such scene
export const wrongOutcomeScene: Outcome = { destination: "9_99" };
// @ts-expect-error: no such status
export const wrongReward: Outcome = { statusRewards: { helth: 10 } };
// @ts-expect-error: no such discovery
export const wrongOutcomeDiscovery: Outcome = { discoveries: ["light-sund"] };
// @ts-expect-error: no such ability
export const wrongUnitAbility: ContentEncounter["player"] = { ...fighter, abilityId: "heve" };
// @ts-expect-error: no such obstacle shape
export const wrongObstacle: NonNullable<ContentEncounter["obstacles"]>[number] = { shapeId: "rock-smal" };

// --- Events and enemies ---

/** A bare `None` is fine here: it dismisses the event. */
export const dismiss: ContentEvent["choices"][number] = { ...stay };

// @ts-expect-error: no such scene
export const wrongEventScene: ContentEvent["choices"][number] = { ...button, destination: { type: "scene", sceneId: "9_99" } };
// @ts-expect-error: no such scene
export const wrongEventPlace: ContentEvent["allowed_scenes"] = "9_99";
// @ts-expect-error: no such item
export const wrongDrop: ContentEnemyGroup["enemies"][number] = { name: "slime", dropItemId: "slime-cor" };
