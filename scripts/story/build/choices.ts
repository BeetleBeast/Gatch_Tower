import { STORY_CHOICE_COLORS } from "../../shared/constants";
import type { StoryChoiceList, StoryChoice } from "../../shared/types";

export function createStoryChoiceList(
    choices: readonly StoryChoice[],
    onSelect: (choice: StoryChoice) => void,
    label: string,
    options: { eventId?: number; disabled?: boolean; startNumber?: number; interrupt?: () => boolean } = {},
): StoryChoiceList {
    const navigation = document.createElement("nav");
    navigation.className = "story-choices";
    if (options.eventId !== undefined) navigation.classList.add("story-event-choices");
    navigation.setAttribute("aria-label", label);

    const buttons = choices.map((choice, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = choice.destination.type === "back"
            ? "story-choice story-choice--back"
            : "story-choice";
        button.dataset.choiceId = choice.id;
        if (options.eventId !== undefined) {
            button.dataset.eventId = String(options.eventId);
            button.dataset.eventChoiceId = choice.id;
        }
        const choiceColor = STORY_CHOICE_COLORS[choice.id];
        if (choiceColor) button.style.color = choiceColor;
        const number = (options.startNumber ?? 1) + index;
        button.dataset.key = String(number);
        const duration = choice.duration ? ` (${choice.duration})` : "";
        button.textContent = `(${number}) ${choice.label}${duration}`;
        if (choice.blocked) button.dataset.blocked = "true";
        button.disabled = choice.blocked === true || (options.disabled ?? false);
        let picked = false;
        button.addEventListener("click", () => {
            // A click while text is still typing only finishes the text.
            if (picked || options.interrupt?.()) return;
            picked = true;
            onSelect(choice);
        });
        navigation.append(button);
        return button;
    });

    return { navigation, buttons };
}
