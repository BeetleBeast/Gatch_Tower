import type { StartScreen } from "./build/startScreen";
import type { NewGameFactory } from "./newGame";
import type { StoryView } from "../story/build";
import type { StoryEngine } from "../story/engine";
import type { RandomEncounters } from "../story/encounters";
import type { SaveStorage } from "../shared/db/Storage";
import type { ActiveCombat, CombatEvent, CombatStep, Event, GameState, MenuPanel, QteSequenceResult, SceneId, StoryScene, CombatEncounterDefinition, CombatResult, CombatViewActions, StartScreenActions } from "../shared/types";
import { CombatEngine } from "../combat/engine";

export class GameController {
    private readonly startScreen: Pick<StartScreen, "show" | "showMessage" | "hide">;
    private readonly storyView: Pick<StoryView, "render" | "renderCombat" | "showError">;
    private readonly saveRepository: Pick<SaveStorage, "load" | "save">;
    private readonly newGameFactory: Pick<NewGameFactory, "create">;
    private readonly storyEngine: StoryEngine;
    private readonly randomEncounters: Pick<RandomEncounters, "tryRandomEncounter">;
    private readonly combatEngine = new CombatEngine();
    private readonly combatEncounters: Readonly<Record<string, CombatEncounterDefinition>>;
    private readonly openPanel: (panel: MenuPanel) => void;
    /** The state on screen; null until a game is started or loaded. */
    private currentState: GameState | null = null;

    constructor(
        startScreen: Pick<StartScreen, "show" | "showMessage" | "hide">,
        storyView: Pick<StoryView, "render" | "renderCombat" | "showError">,
        saveRepository: Pick<SaveStorage, "load" | "save">,
        newGameFactory: Pick<NewGameFactory, "create">,
        storyEngine: StoryEngine,
        randomEncounters: Pick<RandomEncounters, "tryRandomEncounter">,
        combatEncounters: Readonly<Record<string, CombatEncounterDefinition>> = {},
        openPanel: (panel: MenuPanel) => void = () => {},
    ) {
        this.openPanel = openPanel;
        this.startScreen = startScreen;
        this.storyView = storyView;
        this.saveRepository = saveRepository;
        this.newGameFactory = newGameFactory;
        this.storyEngine = storyEngine;
        this.randomEncounters = randomEncounters;
        this.combatEncounters = combatEncounters;
    }

    public start(): void {
        const actions: StartScreenActions = {
            onContinue: () => this.continueGame(),
            onNewGame: () => this.beginNewGame(),
            onLoad: () => this.openPanel("saves"),
            onSettings: () => this.openPanel("settings"),
        }
        this.startScreen.show(actions);
    }

    public getState(): GameState | null {
        return this.currentState;
    }

    /** Continues from a save slot. */
    public loadState(state: GameState): void {
        try {
            this.saveRepository.save(state);
            this.openGame(state);
        } catch (error) {
            this.reportLoadError("Could not load the save.", error);
        }
    }

    public restart(): void {
        this.beginNewGame();
    }

    public useItem(itemId: string): void {
        const state = this.currentState;
        if (!state) return;
        this.advance(state, () => this.storyEngine.useItem(state, itemId), "Could not use this item.");
    }

    private reportLoadError(message: string, error: unknown): void {
        this.reportError(message, error, this.currentState ? this.storyView : this.startScreen);
    }

    /** Applies a change to the state, then saves and draws it if anything changed. */
    private advance(state: GameState, change: () => GameState, failure: string): void {
        try {
            const nextState = change();
            if (nextState === state) return;
            this.saveRepository.save(nextState);
            this.renderScene(nextState, this.storyEngine.getSceneForState(nextState));
        } catch (error) {
            this.reportError(failure, error, this.storyView);
        }
    }

    private continueGame(): void {
        try {
            const state = this.saveRepository.load();
            if (!state) return this.startScreen.showMessage("There is no TypeScript save yet. Start a new game.");

            this.openGame(state);
        } catch (error) {
            this.reportError("Could not load the save.", error, this.startScreen);
        }
    }

    private beginNewGame(): void {
        try {
            const state = this.newGameFactory.create();
            this.saveRepository.save(state);
            this.openGame(state);
        } catch (error) {
            this.reportLoadError("Could not start a new game.", error);
        }
    }

    private openGame(state: GameState): void {
        try {
            const scene = this.storyEngine.getSceneForState(state);
            this.startScreen.hide();
            this.renderScene(state, scene);
        } catch (error) {
            this.reportLoadError("Could not open this scene.", error);
        }
    }

    private choose(state: GameState, choiceId: string, currentEvents: readonly Event[]): void {
        try {
            const choice = this.storyEngine.getSceneForState(state).choices.find((candidate) => candidate.id === choiceId);
            if (!choice) throw new Error(`Choice "${choiceId}" is not available in scene "${state.currentSceneId}".`);
            const nextState = this.storyEngine.choose(state, choiceId);
            const nextCombatState = this.beginCombatIfRequested(nextState, choice.destination);
            this.saveRepository.save(nextCombatState);
            // Events are rolled on entering a scene, so a choice that stays here keeps them.
            const stayed = nextCombatState.currentSceneId === state.currentSceneId;
            this.renderScene(nextCombatState, this.storyEngine.getSceneForState(nextCombatState), stayed ? currentEvents : undefined);
        } catch (error) {
            this.reportError("Could not save or advance this choice.", error, this.storyView);
        }
    }

    private chooseEvent(state: GameState, event: Event, choiceId: string, currentEvents: readonly Event[]): void {
        try {
            const choice = event.choices.find((candidate) => candidate.id === choiceId);
            if (!choice) throw new Error(`Choice "${choiceId}" is not available in event "${event.name}".`);
            const nextState = this.storyEngine.chooseEvent(state, event, choiceId);
            const nextCombatState = this.beginCombatIfRequested(nextState, choice.destination);
            this.saveRepository.save(nextCombatState);
            const nextScene = this.storyEngine.getSceneForState(nextCombatState);
            const remainingEvents = choice.destination.type === "None"
                ? currentEvents.filter((candidate) => candidate.id !== event.id)
                : undefined;
            this.renderScene(nextCombatState, nextScene, remainingEvents);
        } catch (error) {
            this.reportError("Could not save or advance this event choice.", error, this.storyView);
        }
    }

    private renderScene(state: GameState, scene: StoryScene, selectedEvents?: readonly Event[]): void {
        this.currentState = state;
        if (state.activeCombat) {
            this.renderCombat(state);
            return;
        }
        let sceneState = state;
        const selected = state.isDead
            ? []
            : selectedEvents ?? this.randomEncounters.tryRandomEncounter(scene.id) ?? [];
        const events = selected.map((event) => this.storyEngine.getEventForState(event, state));
        this.storyView.render(
            scene,
            {
                events,
                statuses: state.statuses,
                manaUnlocked: state.manaUnlocked,
                characterChoices: state.characterChoices,
                discoveries: state.discoveries,
                activeEffects: state.effects,
                isDead: state.isDead,
                mapUnlocked: state.mapUnlocked,
                ...(state.notice !== undefined ? { notice: state.notice } : {}),
                ...(scene.qte && state.qteResults[scene.id] ? { qteResult: state.qteResults[scene.id]! } : {}),
                onChoice: (choiceId) => this.choose(sceneState, choiceId, events),
                onEventChoice: (event, choice) => this.chooseEvent(sceneState, event, choice.id, events),
                onRestart: () => this.beginNewGame(),
                onRespawn: () => this.advance(sceneState, () => this.storyEngine.respawn(sceneState), "Could not respawn."),
                onQteResult: (result) => {
                    sceneState = this.saveQteResult(sceneState, scene.id, result);
                },
            },
        );
    }

    private beginCombatIfRequested(
        state: GameState,
        destination: StoryScene["choices"][number]["destination"],
    ): GameState {
        if (destination.type !== "combat") return state;
        const encounter = this.combatEncounters[destination.encounterId];
        if (!encounter) throw new Error(`Combat encounter "${destination.encounterId}" is not defined.`);
        const combat = this.combatEngine.createCombat(encounter, state.statuses.health ?? encounter.player.health);
        return { ...state, activeCombat: combat };
    }

    private renderCombat(state: GameState, events: CombatEvent[] = [], onPlaybackDone?: () => void): void {
        if (!state.activeCombat) return;
        this.currentState = state;
        const encounter = this.combatEncounters[state.activeCombat.encounterId];
        if (!encounter) throw new Error(`Active combat references unknown encounter "${state.activeCombat.encounterId}".`);
        const engine = this.combatEngine;
        const actions: CombatViewActions = {
            preview: (unitId, target) => engine.previewAction(state.activeCombat as ActiveCombat, unitId, target),
            previewInteract: (unitId, target) => engine.previewInteract(state.activeCombat as ActiveCombat, unitId, target),
            previewAbility: (unitId, target) => engine.previewAbility(state.activeCombat as ActiveCombat, unitId, target),
            onMove: (unitId, target) => this.applyCombatAction(state, (combat) => engine.move(combat, unitId, target)),
            onAttack: (unitId, targetId) => this.applyCombatAction(state, (combat) => engine.attack(combat, unitId, targetId)),
            onInteract: (unitId, target) => this.applyCombatAction(state, (combat) => engine.interact(combat, unitId, target)),
            onAbility: (unitId, target) => this.applyCombatAction(state, (combat) => engine.useAbility(combat, unitId, target)),
            onEndTurn: () => this.applyCombatAction(state, (combat) => engine.endPlayerTurn(combat)),
            onRetreat: () => this.applyCombatAction(state, (combat) => engine.retreat(combat)),
        };
        this.storyView.renderCombat(encounter, state.activeCombat, actions, events, onPlaybackDone);
    }

    private applyCombatAction(state: GameState, action: (combat: ActiveCombat) => CombatStep): void {
        try {
            if (!state.activeCombat) throw new Error("There is no active combat.");
            const step = action(state.activeCombat);
            const updatedState: GameState = { ...state, activeCombat: step.combat };
            if (step.combat.result) {
                const result: CombatResult = step.combat.result;
                const encounter = this.combatEncounters[step.combat.encounterId];
                if (!encounter) throw new Error(`Active combat references unknown encounter "${step.combat.encounterId}".`);
                const completed = this.storyEngine.completeCombat(updatedState, result, encounter.outcomes[result]);
                // Saved before playback, so a reload during the replay can't fight again.
                this.saveRepository.save(completed);
                const showOutcome = (): void => {
                    try {
                        this.renderScene(completed, this.storyEngine.getSceneForState(completed), []);
                    } catch (error) {
                        this.reportError("Could not complete the combat action.", error, this.storyView);
                    }
                };
                if (step.events.length === 0) {
                    showOutcome();
                    return;
                }
                // Replay the fight-ending step (the killing blow) first, then move on to the outcome scene.
                this.renderCombat(updatedState, step.events, showOutcome);
                this.currentState = completed;
                return;
            }

            this.saveRepository.save(updatedState);
            this.renderCombat(updatedState, step.events);
        } catch (error) {
            this.reportError("Could not complete the combat action.", error, this.storyView);
        }
    }

    private saveQteResult(state: GameState, sceneId: SceneId, result: QteSequenceResult): GameState {
        const updatedState: GameState = {
            ...state,
            qteResults: {
                ...state.qteResults,
                [sceneId]: result,
            },
        };

        this.currentState = updatedState;
        try {
            this.saveRepository.save(updatedState);
        } catch (error) {
            this.reportError("Could not save the quick-time event result.", error, this.storyView);
        }

        return updatedState;
    }

    private reportError(message: string, error: unknown, target: Pick<StartScreen, "showMessage"> | Pick<StoryView, "showError">): void {
        console.error(message, error);

        if ("showMessage" in target) target.showMessage(`${message} Check the console for details.`);
        else target.showError(`${message} Check the console for details.`);
    }
}
