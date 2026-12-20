import type { EnemyGroupDefinition } from "../shared/types";
import type { ContentEnemyGroup } from "../shared/types/content";

const groups: readonly ContentEnemyGroup[] = [
    {
        weight: 60,
        enemies: [{ name: "Goblin", dropItemId: "goblin-blood" }, { name: "slime", dropItemId: "slime-core" }],
        dropRate: 0.3,
        amountRange: [2, 5],
        speedRange: [2000, 3000],
    },
    {
        weight: 30,
        enemies: [{ name: "Bandit", dropItemId: "knife" }, { name: "Wolf", dropItemId: "wolf-hide" }],
        dropRate: 0.15,
        amountRange: [1, 3],
        speedRange: [1200, 2000],
    },
    {
        weight: 10,
        enemies: [{ name: "young Orc", dropItemId: "orc-husk" }],
        dropRate: 0.01,
        amountRange: [1, 1],
        speedRange: [800, 1000],
    },
];

/** The groups that can turn up in the cavern: common, uncommon, rare. */
export const ENEMY_GROUPS: readonly EnemyGroupDefinition[] = groups;
