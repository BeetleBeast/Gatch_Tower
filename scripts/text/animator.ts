import type { ActiveTextEffect, TextAnimationRequest, TextEffect, TextEffectName } from "../shared/types";

export class TextAnimator {
    private readonly effects: Readonly<Record<TextEffectName, TextEffect>>;
    private readonly activeEffects = new Map<HTMLElement, ActiveTextEffect>();

    constructor(effects: Readonly<Record<TextEffectName, TextEffect>>) {
        this.effects = effects;
    }

    public async animate(target: HTMLElement, text: string, request: TextAnimationRequest): Promise<void> {
        this.skip(target);

        if (request.printImmediately) {
            target.textContent = text;
            return;
        }

        const activeEffect = { effect: this.effects[request.effect] };
        this.activeEffects.set(target, activeEffect);

        try {
            await activeEffect.effect.play(target, text, request.timing);
        } finally {
            if (this.activeEffects.get(target) === activeEffect) this.activeEffects.delete(target);
        }
    }

    public skip(target: HTMLElement): void {
        this.activeEffects.get(target)?.effect.skip(target);
        this.activeEffects.delete(target);
    }
}
