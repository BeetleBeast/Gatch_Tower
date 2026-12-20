import { DEATH_TEXT_COLOR, DEFAULT_DISCOVERY_COLOR } from "../../shared/constants";
import type { StoryTextRenderer } from "../../text/renderer";
import type { StoryContent, StoryScene, StoryViewRenderOptions, TextRenderRequest } from "../../shared/types";
import { createStoryChoiceList } from "./choices";
import { StoryEventView } from "./event";

export class StoryContentView {
    private readonly textRenderer: Pick<StoryTextRenderer, "render" | "skip">;
    private readonly eventView: StoryEventView;

    constructor(textRenderer: Pick<StoryTextRenderer, "render" | "skip">) {
        this.textRenderer = textRenderer;
        this.eventView = new StoryEventView(textRenderer);
    }

    public create(scene: StoryScene, options: StoryViewRenderOptions, interrupt: () => boolean): StoryContent {
        const { events, discoveries, onChoice, onEventChoice, onRestart, onRespawn, notice } = options;
        const element = document.createElement("section");
        element.className = "main";
        if (options.isDead) element.classList.add("story-dead");

        const textRequests: TextRenderRequest[] = [];
        const choiceButtons: HTMLButtonElement[] = [];
        const includeOriginalScene = events.every((event) => event.includeOriginalScene);
        const waitsForQte = Boolean(scene.qte) && !options.qteResult;
        let qteContainer: HTMLElement | null = null;
        let nextNumber = 1;

        if (includeOriginalScene) {
            if (notice) {
                const outcome = document.createElement("p");
                outcome.className = "story-notice";
                outcome.setAttribute("role", "status");
                outcome.textContent = notice;
                element.append(outcome);
            }
            element.append(this.createSceneTitle(scene.title));
            const sceneText = this.createTextElement();
            element.append(sceneText);
            textRequests.push({
                target: sceneText,
                text: scene.text,
                position: scene.position ?? "Left",
                ...(options.isDead
                    ? { options: { ...scene.textOptions, defaultColor: DEATH_TEXT_COLOR } }
                    : scene.textOptions ? { options: scene.textOptions } : {}),
            });

            for (const hiddenText of scene.hiddenText ?? []) {
                if (!discoveries.includes(hiddenText.id)) continue;
                const discoveredText = this.createTextElement();
                discoveredText.classList.add("story-discovery");
                element.append(discoveredText);
                textRequests.push({
                    target: discoveredText,
                    text: hiddenText.text,
                    position: scene.position ?? "Left",
                    options: {
                        Coloring: { OnlySnippet: false, Color: hiddenText.color ?? DEFAULT_DISCOVERY_COLOR, duration: 1 },
                    },
                });
            }

            if (scene.qte) {
                qteContainer = document.createElement("div");
                qteContainer.className = "qte-container";
                qteContainer.setAttribute("aria-label", "Quick-time event");
                element.append(qteContainer);
            }

            const sceneChoices = createStoryChoiceList(
                scene.choices,
                (choice) => onChoice(choice.id),
                "Story choices",
                { disabled: waitsForQte, interrupt },
            );
            choiceButtons.push(...sceneChoices.buttons);
            nextNumber += sceneChoices.buttons.length;
            if (scene.choices.length === 0 && !scene.gameOver) {
                const note = document.createElement("p");
                note.textContent = "This is the end of the story content migrated so far.";
                sceneChoices.navigation.append(note);
            }
            element.append(sceneChoices.navigation);

            if (scene.gameOver) {
                const respawnButton = document.createElement("button");
                respawnButton.type = "button";
                respawnButton.className = "story-respawn";
                respawnButton.textContent = "Respawn at last checkpoint";
                respawnButton.dataset.key = "1";
                respawnButton.addEventListener("click", onRespawn, { once: true });
                element.append(respawnButton);

                const restartButton = document.createElement("button");
                restartButton.type = "button";
                restartButton.className = "story-restart";
                restartButton.textContent = "Start a new game";
                restartButton.addEventListener("click", onRestart, { once: true });
                element.append(restartButton);
            }

            if (scene.contentNotice) {
                const notice = document.createElement("p");
                notice.className = "story-content-note";
                notice.setAttribute("role", "note");
                notice.textContent = scene.contentNotice;
                element.append(notice);
            }
        }

        for (const event of events) {
            const eventContent = this.eventView.create(event, onEventChoice, {
                disabled: includeOriginalScene && waitsForQte,
                startNumber: nextNumber,
                interrupt,
            });
            nextNumber += eventContent.choiceButtons.length;
            element.append(eventContent.element);
            textRequests.push(eventContent.textRequest);
            choiceButtons.push(...eventContent.choiceButtons);
        }

        return { element, textRequests, choiceButtons, qteContainer };
    }

    private createSceneTitle(titleText: string): HTMLHeadingElement {
        const title = document.createElement("h1");
        title.className = "Quest_Title";
        title.textContent = titleText;
        return title;
    }

    private createTextElement(): HTMLElement {
        const text = document.createElement("p");
        text.className = "TextBlock";
        text.tabIndex = 0;
        text.setAttribute("role", "button");
        text.setAttribute("aria-label", "Skip text animation");
        text.addEventListener("click", () => this.textRenderer.skip(text));
        text.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                this.textRenderer.skip(text);
            }
        });
        return text;
    }

}
