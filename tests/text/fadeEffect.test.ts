import { describe, expect, it, vi } from "vitest";
import type { AnimationClock } from "../../scripts/shared/utils/AnimationClock";
import { FadeEffect } from "../../scripts/text/effects/fadeEffect";

describe("FadeEffect", () => {
    it("clears animation styling when skipped", async () => {
        const clock: Pick<AnimationClock, "now" | "wait"> = {
            now: () => 0,
            wait: vi.fn((_milliseconds: number, signal?: AbortSignal) => new Promise<void>((resolve) => {
                signal?.addEventListener("abort", () => resolve(), { once: true });
            })),
        };
        const effect = new FadeEffect(clock);
        const target = document.createElement("div");
        const animation = effect.play(target, "Faded text", {
            totalRevealTime: 100,
            cycleSpeed: 10,
            delayPerChar: 2,
        });

        await Promise.resolve();
        effect.skip(target);
        await animation;

        expect(target.textContent).toBe("Faded text");
        expect(target.classList.contains("story-text-entering")).toBe(false);
        expect(target.style.opacity).toBe("");
        expect(target.style.animationDelay).toBe("");
    });
});
