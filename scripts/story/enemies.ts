import { ENEMY_GROUPS } from "../chapters/enemies";
import { ITEMS } from "../chapters/items";
import type { EnemyEncounter, StoryScene } from "../shared/types";

/** Used if a cavern scene is opened without a rolled group. */
const FALLBACK_ENEMIES: EnemyEncounter = {
    name: "Goblin",
    count: 1,
    speedMs: 2000,
    dropRate: 0.1,
    dropItemId: "goblin-blood",
    looted: false,
};

export function rollEnemies(random: () => number): EnemyEncounter {
    const totalWeight = ENEMY_GROUPS.reduce((total, group) => total + group.weight, 0);
    let roll = random() * totalWeight;
    const group = ENEMY_GROUPS.find((candidate) => (roll -= candidate.weight) < 0) ?? ENEMY_GROUPS[0]!;
    const enemy = group.enemies[Math.floor(random() * group.enemies.length)] ?? group.enemies[0]!;

    return {
        name: enemy.name,
        count: pickBetween(group.amountRange, random),
        speedMs: pickBetween(group.speedRange, random),
        dropRate: group.dropRate,
        dropItemId: enemy.dropItemId,
        looted: false,
    };
}

/** Fills the group into the scene text and sets up its quick-time event. */
export function describeEnemies(scene: StoryScene, enemies: EnemyEncounter | null): StoryScene {
    const group = enemies ?? FALLBACK_ENEMIES;
    const fill = (line: string): string => line
        .replace("{count}", String(group.count))
        .replace("{enemy}", group.name)
        .replace("{plural}", group.count > 1 ? "s" : "");

    return {
        ...scene,
        text: Array.isArray(scene.text) ? scene.text.map(fill) : fill(scene.text),
        ...(scene.enemyQte ? { qte: { ...scene.enemyQte, amount: group.count, durationMs: group.speedMs } } : {}),
    };
}

/** Rolls once per enemy for what it left behind. */
export function collectDrop(
    enemies: EnemyEncounter | null,
    random: () => number,
): { group: EnemyEncounter; quantity: number; notice: string } {
    const group = { ...(enemies ?? FALLBACK_ENEMIES), looted: true };
    let quantity = 0;
    for (let enemy = 0; enemy < group.count; enemy += 1) {
        if (random() < group.dropRate) quantity += 1;
    }

    const discovery = ITEMS[group.dropItemId]?.discoveryText ?? "";
    const notice = quantity === 0
        ? "There is nothing worth picking up."
        : quantity === 1 ? discovery : `${discovery} (x${quantity})`;

    return { group, quantity, notice };
}

function pickBetween([min, max]: readonly [number, number], random: () => number): number {
    return min + Math.floor(random() * (max - min + 1));
}
