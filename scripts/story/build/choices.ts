import { STORY_CHOICE_COLORS } from "../../shared/constants";
import type { StoryChoiceList, StoryChoice } from "../../shared/types";

export function createStoryChoiceList(
    choices: readonly StoryChoice[],
    onSelect: (choice: StoryChoice) => void,
    label: string,
    options: { eventId?: number; disabled?: boolean } = {},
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
        button.textContent = `(${index + 1}) ${choice.label}`;
        button.disabled = options.disabled ?? false;
        button.addEventListener("click", () => onSelect(choice), { once: true });
        navigation.append(button);
        return button;
    });

    return { navigation, buttons };
}
