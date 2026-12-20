import type { BarQteView } from "../qte/build";
import type { StoryTextRenderer } from "../text/renderer";
import type { QteSequenceResult, StoryScene, StoryViewRenderOptions, TextRenderRequest, ActiveCombat, CombatEncounterDefinition, CombatEvent, CombatViewActions } from "../shared/types";
import { StoryContentView } from "./build/content";
import type { SidebarView } from "../game/build/sidebar";
import { CombatView } from "../combat/build";

export class StoryView {
    private readonly root: HTMLElement;
    private readonly textRenderer: Pick<StoryTextRenderer, "render" | "skip">;
    private readonly qteView: Pick<BarQteView, "play">;
    private readonly contentView: StoryContentView;
    private readonly combatView: CombatView;
    private readonly sidebar: SidebarView | undefined;
    private currentTextElements: HTMLElement[] = [];
    private currentSceneController: AbortController | null = null;
    private readonly isSlowTyping: () => boolean;

    constructor(root: HTMLElement, textRenderer: Pick<StoryTextRenderer, "render" | "skip">, qteView: Pick<BarQteView, "play">, sidebar?: SidebarView, isSlowTyping: () => boolean = () => true) {
        this.isSlowTyping = isSlowTyping;
        this.root = root;
        this.textRenderer = textRenderer;
        this.qteView = qteView;
        this.contentView = new StoryContentView(textRenderer);
        this.combatView = new CombatView(root);
        this.sidebar = sidebar;
    }

    public render(scene: StoryScene, options: StoryViewRenderOptions): void {
        this.cancelCurrentScene();

        const content = this.contentView.create(scene, options, () => this.finishTyping());
        this.sidebar?.render({
            scene,
            statuses: options.statuses,
            manaUnlocked: options.manaUnlocked,
            characterChoices: options.characterChoices,
            effects: options.activeEffects,
            discoveries: options.discoveries,
            isDead: options.isDead,
            ...(options.mapUnlocked !== undefined ? { mapUnlocked: options.mapUnlocked } : {}),
        });
        this.currentTextElements = content.textRequests.map(({ target }) => target);
        const blinded = Object.values(options.activeEffects)
            .find((effect) => effect.kind === "debuff" && effect.target === "Blinded");
        if (blinded) content.element.style.opacity = String(Math.max(0.1, 1 - blinded.magnitude / 100));
        this.root.replaceChildren(content.element);

        this.renderText(content.textRequests);
        if (scene.qte && content.qteContainer && options.qteResult) {
            this.showQteResult(content.qteContainer, options.qteResult);
        } else if (scene.qte && content.qteContainer) {
            this.playQte(scene, content.qteContainer, content.choiceButtons, options.onQteResult);
        }

    }

    /** Draws the combat and replays `events`. `onPlaybackDone` runs once the replay ends or is skipped. */
    public renderCombat(
        encounter: CombatEncounterDefinition, combat: ActiveCombat, actions: CombatViewActions, events: CombatEvent[],
        onPlaybackDone?: () => void,
    ): void {
        this.cancelCurrentScene();
        this.combatView.render(encounter, combat, actions, events, onPlaybackDone);
    }

    private cancelCurrentScene(): void {
        this.combatView.cancel();
        this.currentSceneController?.abort();
        this.currentSceneController = null;
        this.currentTextElements.forEach((element) => this.textRenderer.skip(element));
        this.currentTextElements = [];
    }

    /** Prints any text still being typed. True if there was some. */
    private finishTyping(): boolean {
        return this.currentTextElements.map((element) => this.textRenderer.skip(element)).includes(true);
    }

    private renderText(requests: readonly TextRenderRequest[]): void {
        for (const request of requests) {
            const shown = this.isSlowTyping()
                ? request
                : { ...request, options: { ...request.options, printImmediately: true } };
            void this.textRenderer.render(shown).catch((error: unknown) => {
                this.showError(`Could not render story text: ${String(error)}`);
            });
        }
    }

    private playQte(
        scene: StoryScene,
        container: HTMLElement,
        choiceButtons: readonly HTMLButtonElement[],
        onQteResult: (result: QteSequenceResult) => void,
    ): void {
        if (!scene.qte) return;

        const controller = new AbortController();
        this.currentSceneController = controller;
        void this.qteView.play(container, scene.qte, controller.signal)
            .then((result) => {
                if (controller.signal.aborted) return;
                this.showQteResult(container, result);
                enableChoices(choiceButtons);
                onQteResult(result);
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return;
                this.showError(`Could not run the quick-time event: ${String(error)}`);
                enableChoices(choiceButtons);
            });
    }

    private showQteResult(container: HTMLElement, result: QteSequenceResult): void {
        const summary = document.createElement("p");
        summary.className = `qte-summary qte-summary--${result.result}`;
        summary.setAttribute("role", "status");
        summary.textContent = `QTE ${result.result}: ${result.score} points`
            + ` (${result.perfectCount} perfect, ${result.successCount} success, ${result.failCount} missed).`;
        container.append(summary);
    }

    public showError(message: string): void {
        let errorElement = this.root.querySelector<HTMLParagraphElement>("[data-story-error]");
        if (!errorElement) {
            errorElement = document.createElement("p");
            errorElement.dataset.storyError = "true";
            errorElement.setAttribute("role", "alert");
            this.root.append(errorElement);
        }

        errorElement.textContent = message;
    }
}

function enableChoices(buttons: readonly HTMLButtonElement[]): void {
    for (const button of buttons) button.disabled = button.dataset.blocked === "true";
}
