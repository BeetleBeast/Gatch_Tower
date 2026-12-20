import type { SeededRandom } from "../shared/types";

export function createRandom(seed: number): SeededRandom {
    let currentSeed = seed >>> 0;
    return {
        get seed() {
            return currentSeed;
        },
        next() {
            currentSeed = (currentSeed + 0x6d2b79f5) >>> 0;
            let value = currentSeed;
            value = Math.imul(value ^ (value >>> 15), value | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        },
    };
}

export function weightedPick<T extends { weight: number }>(items: readonly T[], random: SeededRandom): T {
    const total = items.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
    if (total <= 0) throw new RangeError("weightedPick needs at least one item with a positive weight.");
    let roll = random.next() * total;
    let lastPositive: T | undefined;
    for (const item of items) {
        if (item.weight <= 0) continue;
        lastPositive = item;
        if (roll < item.weight) return item;
        roll -= item.weight;
    }
    return lastPositive!;
}
