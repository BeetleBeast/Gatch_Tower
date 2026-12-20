import { EffectEngine } from "./effects";
import { collectDrop, describeEnemies, rollEnemies } from "./enemies";
import { ITEMS } from "../chapters/items";
import { STATUS_LIMITS } from "../shared/constants";
import type { CombatOutcomeDefinition, CombatResult, Event, GameState, SceneDestination, SceneId, StoryChoice, StoryCondition, StoryScene } from "../shared/types";

const DEFAULT_DEATH_REASON = "of your injuries";

export class StoryEngine {
    private readonly scenes: Readonly<Record<SceneId, StoryScene>>;
    private readonly effectEngine: EffectEngine;
    private readonly discoveryIds: ReadonlySet<string>;
    private readonly gameOverSceneId: SceneId | undefined;
    private readonly random: () => number;

    constructor(scenes: Readonly<Record<SceneId, StoryScene>>, events: readonly Event[] = [], random: () => number = Math.random) {
        this.random = random;
        this.scenes = scenes;
        this.effectEngine = new EffectEngine();
        const discoveryIds = new Set<string>();
        const gameOverScenes = Object.values(scenes).filter((scene) => scene.gameOver);
        if (gameOverScenes.length > 1) throw new Error("The story can define only one game-over scene.");
        this.gameOverSceneId = gameOverScenes[0]?.id;
        for (const [sceneKey, scene] of Object.entries(scenes)) {
            if (scene.id !== sceneKey) {
                throw new Error(`Scene key "${sceneKey}" does not match its id "${scene.id}".`);
            }
            if (scene.deathSceneId && !scenes[scene.deathSceneId]) {
                throw new Error(`Death scene "${scene.deathSceneId}" referenced by "${scene.id}" does not exist.`);
            }
            if (scene.deathSceneId && !scenes[scene.deathSceneId]?.gameOver) {
                throw new Error(`Death scene "${scene.deathSceneId}" must be marked as a game-over scene.`);
            }
            this.validateChoices(scene.choices, scene);
            for (const variant of scene.variants ?? []) this.validateChoices(variant.choices, scene);
            for (const discovery of scene.hiddenText ?? []) {
                if (discoveryIds.has(discovery.id)) throw new Error(`Discovery id "${discovery.id}" is used more than once.`);
                discoveryIds.add(discovery.id);
            }
        }
        for (const event of events) {
            for (const choice of event.choices) {
                this.validateDestination(choice.destination, undefined, `event "${event.name}"`);
            }
        }
        this.discoveryIds = discoveryIds;
    }

    private validateChoices(choices: readonly StoryChoice[], sourceScene: StoryScene): void {
        for (const choice of choices) {
            this.validateDestination(choice.destination, sourceScene, `choice "${choice.id}" in scene "${sourceScene.id}"`);
        }
    }

    private validateDestination(
        destination: SceneDestination,
        sourceScene: StoryScene | undefined,
        sourceDescription: string,
    ): void {
        if (destination.type === "scene" && !this.scenes[destination.sceneId]) {
            throw new Error(`Destination scene "${destination.sceneId}" referenced by ${sourceDescription} does not exist.`);
        }
        if (destination.type === "chance") {
            for (const sceneId of [destination.hit, destination.miss]) {
                if (!this.scenes[sceneId]) throw new Error(`Destination scene "${sceneId}" referenced by ${sourceDescription} does not exist.`);
            }
        }
        if (destination.type === "death" && sourceScene && !sourceScene.deathSceneId) {
            throw new Error(`${sourceDescription} uses a death destination, but the scene does not define a death scene.`);
        }
    }

    public getScene(sceneId: SceneId): StoryScene {
        const scene = this.scenes[sceneId];
        if (!scene) throw new Error(`The story does not contain a scene with id "${sceneId}".`);

        return scene;
    }

    /** The scene as the player should see it right now. */
    public getSceneForState(state: GameState): StoryScene {
        if (state.isDead) return this.getDeathScene(state);
        if ((state.statuses.health ?? 0) <= 0) throw new Error("A player with no Health must be marked dead.");

        const scene = this.getScene(state.currentSceneId);
        const variant = scene.variants?.find((candidate) => conditionMatches(candidate.condition, state));
        const confused = hasDebuff(state, "Confusion");
        const pacified = hasDebuff(state, "Pacified");
        const choices = (variant?.choices ?? scene.choices)
            .filter((choice) => choiceIsAvailable(choice, state))
            .map((choice) => ({
                ...choice,
                ...(confused && choice.confusedLabel ? { label: choice.confusedLabel } : {}),
                ...(pacified && choice.aggressive ? { blocked: true } : {}),
            }));
        const view: StoryScene = {
            ...scene,
            ...(variant ? { text: variant.text } : {}),
            ...(confused && scene.confusedTitle ? { title: scene.confusedTitle } : {}),
            choices,
        };

        return scene.hasEnemies ? describeEnemies(view, state.enemyGroup) : view;
    }

    private getDeathScene(state: GameState): StoryScene {
        if (!this.gameOverSceneId) throw new Error("The story does not define a game-over scene.");
        const scene = this.getScene(this.gameOverSceneId);
        const reason = state.deathReason ?? DEFAULT_DEATH_REASON;
        const fill = (line: string): string => line.replace("{reason}", reason);

        return { ...scene, text: Array.isArray(scene.text) ? scene.text.map(fill) : fill(scene.text) };
    }

    public getEventForState(event: Event, state: GameState): Event {
        const sourceScene = this.getScene(state.currentSceneId);
        this.validateChoices(event.choices, sourceScene);

        return {
            ...event,
            choices: event.choices.filter((choice) => choiceIsAvailable(choice, state)),
        };
    }

    private findChoice(scene: StoryScene, choiceId: string): StoryChoice {
        const choice = scene.choices.find((candidate) => candidate.id === choiceId);
        if (!choice) throw new Error(`Choice "${choiceId}" is not available in scene "${scene.id}".`);

        return choice;
    }

    private resolveDestination(
        destination: SceneDestination,
        state: GameState,
        currentScene: StoryScene,
    ): { sceneId: SceneId; sceneHistory: SceneId[] } {
        if (destination.type === "scene" || destination.type === "chance") {
            const target = destination.type === "scene"
                ? destination.sceneId
                : this.random() < destination.odds ? destination.hit : destination.miss;
            this.getScene(target);

            return {
                sceneId: target,
                sceneHistory: pathBefore([...state.sceneHistory, currentScene.id], target),
            };
        }

        if (destination.type === "combat") {
            return { sceneId: currentScene.id, sceneHistory: [...state.sceneHistory] };
        }

        if (destination.type === "back") {
            const sceneHistory = pathBefore(state.sceneHistory, currentScene.id);
            const sceneId = sceneHistory.pop();

            if (!sceneId) throw new Error(`There is no previous scene before "${currentScene.id}".`);

            this.getScene(sceneId);

            return { sceneId, sceneHistory };
        }

        if (destination.type === "None") {
            return { sceneId: currentScene.id, sceneHistory: [...state.sceneHistory] };
        }

        if (destination.type === "death") {
            if (!currentScene.deathSceneId) throw new Error(`Scene "${currentScene.id}" does not define a death scene.`);
            return {
                sceneId: currentScene.deathSceneId,
                sceneHistory: [...state.sceneHistory, currentScene.id],
            };
        }

        return assertNever(destination);
    }

    private applyEffects(state: GameState, choice: StoryChoice): Pick<GameState, "characterChoices" | "statuses" | "manaUnlocked" | "discoveries" | "effects" | "inventory" | "enemyGroup" | "notice" | "deathReason"> {
        const characterChoices = { ...state.characterChoices };
        const statuses = { ...state.statuses };
        let manaUnlocked = state.manaUnlocked;
        const discoveries = [...state.discoveries];
        const inventory = { ...state.inventory };
        let enemyGroup = state.enemyGroup;
        let notice: string | undefined;
        let deathReason: string | null = null;

        for (const effect of choice.effects ?? []) {
            switch (effect.type) {
                case "setCharacterChoice":
                    Object.assign(characterChoices, effect.record);
                    break;
                case "applyStatus":
                    statuses[effect.status] = clampStatus(effect.status, (statuses[effect.status] ?? 0) + effect.amount);
                    if (effect.status === "mana" && effect.amount > 0) manaUnlocked = true;
                    if (effect.status === "health" && statuses.health === 0) deathReason = effect.deathReason ?? null;
                    break;
                case "discover":
                    if (!this.discoveryIds.has(effect.discoveryId)) {
                        throw new Error(`Discovery "${effect.discoveryId}" is not defined by any scene.`);
                    }
                    if (!discoveries.includes(effect.discoveryId)) discoveries.push(effect.discoveryId);
                    break;
                case "addItem":
                    if (!ITEMS[effect.itemId]) throw new Error(`Item "${effect.itemId}" is not defined.`);
                    inventory[effect.itemId] = (inventory[effect.itemId] ?? 0) + 1;
                    break;
                case "collectDrop": {
                    const drop = collectDrop(state.enemyGroup, this.random);
                    enemyGroup = drop.group;
                    notice = drop.notice;
                    if (drop.quantity > 0) inventory[drop.group.dropItemId] = (inventory[drop.group.dropItemId] ?? 0) + drop.quantity;
                    break;
                }
                case "applyEffect":
                case "removeEffect":
                    break;
            }
        }

        return {
            characterChoices,
            statuses,
            manaUnlocked,
            discoveries,
            effects: this.effectEngine.applyChoiceEffects(state.effects, choice.effects ?? []),
            inventory,
            enemyGroup,
            deathReason,
            ...(notice !== undefined ? { notice } : {}),
        };
    }

    public choose(state: GameState, choiceId: string): GameState {
        this.assertAlive(state);
        const scene = this.getSceneForState(state);
        const choice = this.findChoice(scene, choiceId);
        if (choice.blocked) throw new Error(`Choice "${choiceId}" cannot be picked while pacified.`);
        return this.applyChoice(state, choice, choiceId);
    }

    public chooseEvent(state: GameState, event: Event, choiceId: string): GameState {
        this.assertAlive(state);
        const choice = this.getEventForState(event, state).choices.find((candidate) => candidate.id === choiceId);
        if (!choice) throw new Error(`Choice "${choiceId}" is not available in event "${event.name}".`);

        return this.applyChoice(state, choice, `event:${event.id}:${choiceId}`);
    }

    public completeCombat(state: GameState, result: CombatResult, outcome: CombatOutcomeDefinition): GameState {
        if (!state.activeCombat) throw new Error("There is no active combat to complete.");
        const sceneId = outcome.destination ?? state.currentSceneId;
        this.getScene(sceneId);
        const statuses = { ...state.statuses };
        const player = state.activeCombat.units.find((unit) => unit.id === "player");
        statuses.health = clampStatus("health", player?.health ?? (statuses.health ?? 0));
        for (const [status, amount] of Object.entries(outcome.statusRewards ?? {})) {
            if (!Number.isFinite(amount)) throw new RangeError(`Combat reward for "${status}" must be finite.`);
            statuses[status] = clampStatus(status, (statuses[status] ?? 0) + amount);
        }

        const isDead = outcome.gameOver === true || (statuses.health ?? 0) <= 0;
        if (isDead) statuses.health = 0;
        const finalSceneId = isDead ? this.gameOverSceneId : sceneId;
        if (isDead && !finalSceneId) throw new Error("The story does not define a game-over scene for combat defeat.");
        const discoveries = [...state.discoveries];
        for (const discovery of outcome.discoveries ?? []) {
            if (!discovery.trim()) throw new Error("Combat discoveries must have non-empty ids.");
            if (!this.discoveryIds.has(discovery)) throw new Error(`Discovery "${discovery}" is not defined by any scene.`);
            if (!discoveries.includes(discovery)) discoveries.push(discovery);
        }

        const { notice: _notice, ...stateWithoutNotice } = state;
        const completed: GameState = {
            ...stateWithoutNotice,
            currentSceneId: finalSceneId ?? sceneId,
            sceneHistory: sceneId === state.currentSceneId
                ? [...state.sceneHistory]
                : [...state.sceneHistory, state.currentSceneId],
            statuses: isDead ? { ...statuses, health: 0 } : statuses,
            discoveries,
            isDead,
            deathReason: isDead ? outcome.deathReason ?? null : null,
            activeCombat: null,
            ...(outcome.message !== undefined ? { notice: outcome.message } : {}),
        };
        return completed.currentSceneId === state.currentSceneId ? completed : this.enterScene(completed);
    }

    /** Using an item from the inventory. Most do nothing. */
    public useItem(state: GameState, itemId: string): GameState {
        this.assertAlive(state);
        if (!state.inventory[itemId]) throw new Error(`You do not have the item "${itemId}".`);
        const reason = ITEMS[itemId]?.deathReason;
        if (!reason) return state;
        if (!this.gameOverSceneId) throw new Error("The story does not define a game-over scene.");

        const { notice: _notice, ...rest } = state;
        return {
            ...rest,
            currentSceneId: this.gameOverSceneId,
            sceneHistory: [...state.sceneHistory, state.currentSceneId],
            statuses: { ...state.statuses, health: 0 },
            isDead: true,
            deathReason: reason,
            activeCombat: null,
        };
    }

    /** Returns a dead player to the last checkpoint with full Health. */
    public respawn(state: GameState): GameState {
        if (!state.isDead) throw new Error("A player who is alive cannot respawn.");
        this.getScene(state.checkpoint);

        const { notice: _notice, ...rest } = state;
        return this.enterScene({
            ...rest,
            currentSceneId: state.checkpoint,
            sceneHistory: [],
            statuses: { ...state.statuses, health: 100 },
            effects: {},
            isDead: false,
            deathReason: null,
            activeCombat: null,
            enemyGroup: null,
        });
    }

    /** Everything that happens on arriving in a scene. */
    private enterScene(state: GameState): GameState {
        const scene = this.getScene(state.currentSceneId);
        const { [scene.id]: _previousResult, ...qteResults } = state.qteResults;

        return {
            ...state,
            qteResults,
            checkpoint: scene.checkpoint ? scene.id : state.checkpoint,
            mapUnlocked: state.mapUnlocked || scene.unlocksMap === true,
            enemyGroup: scene.hasEnemies ? state.enemyGroup ?? rollEnemies(this.random) : null,
        };
    }

    private applyChoice(state: GameState, choice: StoryChoice, recordedChoiceId: string): GameState {
        const scene = this.getScene(state.currentSceneId);
        const destination = this.resolveDestination(choice.destination, state, scene);
        const effects = this.applyEffects(state, choice);
        const isDirectDeath = choice.destination.type === "death";
        const statuses = isDirectDeath ? { ...effects.statuses, health: 0 } : effects.statuses;
        const isDead = isDirectDeath || (statuses.health ?? 0) <= 0;
        const deathSceneId = this.gameOverSceneId;
        if (isDead && !deathSceneId) throw new Error(`The story does not define a game-over scene for "${scene.id}".`);
        const sceneId = isDead ? deathSceneId : destination.sceneId;
        const sceneHistory = isDead && !destination.sceneHistory.includes(scene.id)
            ? [...destination.sceneHistory, scene.id]
            : destination.sceneHistory;

        const { notice: _notice, ...stateWithoutNotice } = state;
        const nextState: GameState = {
            ...stateWithoutNotice,
            currentSceneId: sceneId ?? destination.sceneId,
            sceneHistory,
            choicesMade: {
                ...state.choicesMade,
                [scene.id]: recordedChoiceId,
            },
            ...effects,
            statuses: isDead ? { ...statuses, health: 0 } : statuses,
            isDead,
            deathReason: isDead ? effects.deathReason : null,
        };
        return nextState.currentSceneId === state.currentSceneId ? nextState : this.enterScene(nextState);
    }

    private assertAlive(state: GameState): void {
        if (state.isDead || (state.statuses.health ?? 0) <= 0) {
            throw new Error("A dead player cannot make story or event choices.");
        }
    }
}

function conditionMatches(condition: StoryCondition, state: GameState): boolean {
    switch (condition.type) {
        case "characterChoice":
            return Object.entries(condition.record)
                .every(([key, value]) => state.characterChoices[key] === value);
        case "discovery":
            return state.discoveries.includes(condition.discoveryId) === condition.discovered;
        case "statusAtLeast":
            return (state.statuses[condition.status] ?? 0) >= condition.amount;
        case "statusBelow":
            return (state.statuses[condition.status] ?? 0) < condition.amount;
        case "dropAvailable":
            return state.enemyGroup?.looted !== true;
        case "allOf":
            return condition.conditions.every((candidate) => conditionMatches(candidate, state));
    }
}

function choiceIsAvailable(choice: StoryChoice, state: GameState): boolean {
    return (choice.destination.type !== "back" || pathBefore(state.sceneHistory, state.currentSceneId).length > 0)
        && (!choice.condition || conditionMatches(choice.condition, state));
}

/** The way to a scene. Walking back into one rewinds to it, so "Previously" never goes round in circles. */
function pathBefore(history: readonly SceneId[], sceneId: SceneId): SceneId[] {
    const visited = history.indexOf(sceneId);
    return visited < 0 ? [...history] : history.slice(0, visited);
}

function hasDebuff(state: GameState, target: string): boolean {
    return Object.values(state.effects).some((effect) => effect.kind === "debuff" && effect.target === target);
}

function clampStatus(status: string, value: number): number {
    const limits = STATUS_LIMITS[status];
    if (!limits) return value;
    return Math.max(limits.min, Math.min(limits.max ?? Number.POSITIVE_INFINITY, value));
}

function assertNever(value: never): never {
    throw new Error(`Unsupported scene destination: ${JSON.stringify(value)}.`);
}
