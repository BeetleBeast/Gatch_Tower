import { describe, expect, it } from "vitest";
import { BarQteView } from "../../scripts/qte/build";
import type { QteSequence } from "../../scripts/qte/sequence";
import type { QteRoundRunner } from "../../scripts/shared/types";

describe("BarQteView", () => {
    it("shows one bar at a time, turned to the next angle each round", async () => {
        const container = document.createElement("div");
        const seen: string[] = [];
        const sequence = {
            run: async (_config: unknown, runRound: QteRoundRunner, _countdown: unknown, signal: AbortSignal) => {
                for (let round = 0; round < 4; round += 1) {
                    const running = runRound(round, signal);
                    seen.push(container.querySelector<HTMLElement>(".qte-round")!.style.transform);
                    expect(container.querySelectorAll(".qte-round")).toHaveLength(1);
                    container.querySelector(".qte-bar")!.dispatchEvent(new MouseEvent("pointerdown", { button: 0 }));
                    await running;
                }
                return { result: "fail" as const, score: 0, perfectCount: 0, successCount: 0, failCount: 4 };
            },
        } as unknown as QteSequence;

        await new BarQteView(sequence).play(
            container,
            { amount: 4, durationMs: 1000, countdownSeconds: 0, input: "Space", angles: [45, 60, -60] },
            new AbortController().signal,
        );

        expect(seen).toEqual(["rotate(45deg)", "rotate(60deg)", "rotate(-60deg)", "rotate(45deg)"]);
    });
});
