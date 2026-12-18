import { describe, expect, it, vi } from "vitest";
import type { AnimationClock } from "../../scripts/shared/utils/AnimationClock";
import type { TextEffect, TextAnimationRequest, TextEffectName } from "../../scripts/shared/types";
import { TypewriterEffect } from "../../scripts/text/effects/typewriterEffect";
import { TextAnimator } from "../../scripts/text/animator";

const request: TextAnimationRequest = {
    effect: "typewriter",
    timing: { totalRevealTime: 10, cycleSpeed: 2, delayPerChar: 1 },
    printImmediately: false,
};

function createEffect(): TextEffect {
    return {
        play: vi.fn(async (target: HTMLElement, text: string) => {
            target.textContent = text;
        }),
        skip: vi.fn((target: HTMLElement) => {
            target.textContent = "complete";
        }),
    };
}

function createAnimator(effect: TextEffect): TextAnimator {
    const effects = {
        typewriter: effect,
        fade: createEffect(),
        scramble: createEffect(),
    } satisfies Record<TextEffectName, TextEffect>;
    return new TextAnimator(effects);
}

describe("TextAnimator", () => {
    it("dispatches to the requested effect", async () => {
        const effect = createEffect();
        const animator = createAnimator(effect);
        const target = document.createElement("div");

        await animator.animate(target, "Hello", request);

        expect(effect.play).toHaveBeenCalledWith(target, "Hello", request.timing);
        expect(target.textContent).toBe("Hello");
    });

    it("prints immediately without starting an effect", async () => {
        const effect = createEffect();
        const animator = createAnimator(effect);
        const target = document.createElement("div");

        await animator.animate(target, "Instant", { ...request, printImmediately: true });

        expect(target.textContent).toBe("Instant");
        expect(effect.play).not.toHaveBeenCalled();
    });

    it("forwards skip to the active effect", async () => {
        const clock: Pick<AnimationClock, "now" | "wait"> = {
            now: () => 0,
            wait: vi.fn((_milliseconds: number, signal?: AbortSignal) => new Promise<void>((resolve) => {
                signal?.addEventListener("abort", () => resolve(), { once: true });
            })),
        };
        const effect = new TypewriterEffect(clock);
        const animator = createAnimator(effect);
        const target = document.createElement("div");
        const animation = animator.animate(target, "Typing", request);

        await Promise.resolve();
        animator.skip(target);
        await animation;

        expect(target.textContent).toBe("Typing");
        expect(clock.wait).toHaveBeenCalledTimes(1);
    });
});
