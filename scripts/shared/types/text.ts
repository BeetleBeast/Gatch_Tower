export type TextEffectName = "typewriter" | "fade" | "scramble";
export type TextPosition = "Left" | "Right" | "Centered" | "default";

export interface TextAnimationTiming {
    totalRevealTime: number;
    cycleSpeed: number;
    delayPerChar: number;
}

export type TextTiming = TextAnimationTiming;

export interface TextAnimationRequest {
    effect: TextEffectName;
    timing: TextAnimationTiming;
    printImmediately: boolean;
}

export interface TextPreferences {
    slowTyping: boolean;
    effect: TextEffectName;
    timing: TextAnimationTiming;
}

export interface TextRenderOptions {
    printImmediately: boolean;
    replace: boolean;
    secondaryElement: boolean;
    secondaryElementTitle: string | null;
    Coloring: TextColoringOptions;
    defaultColor: string;
    timeSettings: TextTiming;
    effect: TextEffectName;
}

export type TextRenderOptionsInput =
    & Partial<Omit<TextRenderOptions, "Coloring" | "timeSettings">>
    & {
        Coloring?: TextColoringOptions;
        timeSettings?: Partial<TextTiming>;
    };

interface TextColoringBase {
    Background?: string;
    duration: number;
    Color?: string;
}

export type TextColoringOptions =
    | (TextColoringBase & {
        OnlySnippet: true;
        snippet: string[];
    })
    | (TextColoringBase & {
        OnlySnippet: false;
    });

/**
 * Input to the TypeScript replacement for the legacy `typeText()` function.
 * Text position and the resolved target element are explicit instead of being
 * hidden in a selector and a `sceneTexts` object.
 */
export interface TextRenderRequest {
    target: HTMLElement;
    text: string | string[];
    position: TextPosition;
    options?: TextRenderOptionsInput;
}

export interface RenderSession {
    elements: HTMLElement[];
    skipped: boolean;
    cancelled: boolean;
}

export interface ActiveAnimation {
    controller: AbortController;
    text: string;
}

export interface ActiveTextEffect {
    effect: TextEffect;
}

/** Anything that can play one text animation and be skipped. */
export interface TextEffect {
    play(target: HTMLElement, text: string, timing: TextAnimationTiming): Promise<void>;
    skip(target: HTMLElement): void;
}

export interface TextMatch {
    text: string;
    start: number;
    colorIndex: number;
}
