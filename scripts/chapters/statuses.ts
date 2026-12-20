/** How each influence reads at levels 0-11: nothing, then every ten percent, then completely full. */
export const STATUS_LEVEL_TEXTS: Readonly<Record<string, readonly string[]>> = {
    pain: ["No pain", "Barely noticeable discomfort", "Mild twinge or ache", "Slight discomfort with movement", "Noticeable discomfort", "Moderate pain", "Significant pain", "Intense pain", "Severe pain", "Excruciating pain", "Agonizing pain", "Ultimate agony"],
    fatigue: ["No fatigue", "Minimal tiredness", "Slight weariness", "Noticeable fatigue", "Moderate tiredness", "Mild exhaustion", "Significant fatigue", "Heavy weariness", "Severe exhaustion", "Nearing sleepiness", "Struggling to stay awake", "Can fall asleep anytime"],
    fear: ["No fear", "Slight unease", "Mild apprehension", "Noticeable concern", "Moderate worry", "Growing anxiety", "Significant fear", "Intense dread", "Severe panic", "Overwhelming terror", "Paralyzing fear", "Absolute terror"],
    stress: ["No stress", "Minimal tension", "Mild unease", "Noticeable stress", "Moderate pressure", "Increasing strain", "Significant stress", "Intense pressure", "Severe strain", "Overwhelming stress", "Near breaking point", "Extreme distress"],
    trauma: ["No trauma", "Mild distress", "Emotional discomfort", "Noticeable unease", "Moderate distress", "Increasing anxiety", "Significant trauma", "Intense emotional pain", "Severe distress", "Overwhelming trauma", "Near-breaking point", "Extreme anguish"],
    addiction: ["No addiction", "Mild craving", "Occasional urges", "Noticeable dependency", "Moderate addiction", "Increasing compulsion", "Significant dependency", "Intense craving", "Severe addiction", "Overwhelming obsession", "Near-irresistible urge", "Extreme dependence"],
    sickness: ["No sickness", "Mild discomfort", "Slight illness", "Noticeable symptoms", "Moderate sickness", "Increasing discomfort", "Significant illness", "Intense symptoms", "Severe sickness", "Overwhelming ailment", "Critical condition", "Near death"],
    bleed: ["No bleeding", "Minor cut or scrape", "Slow trickle of blood", "Noticeable bleeding", "Moderate hemorrhage", "Increasing blood flow", "Significant blood loss", "Heavy bleeding", "Severe hemorrhaging", "Critical blood loss", "Life-threatening bleed", "Near exsanguination"],
    control: ["No control", "Limited restraint", "Basic discipline", "Developing control", "Moderate self-regulation", "Steady discipline", "Growing mastery", "Strong self-control", "Advanced discipline", "Near mastery", "Masterful control", "Complete mastery"],
};

/** Green to red by level. */
export const STATUS_LEVEL_COLORS = ["#00FF00", "#33FF00", "#66FF00", "#99FF00", "#CCFF00", "#FFFF00", "#FFCC00", "#FF9900", "#FF6600", "#FF3300", "#FF0000", "#FF0000"] as const;

/** Control is the one where a full bar is good. */
export const CONTROL_LEVEL_COLORS = ["#FF0000", "#FF0000", "#FF3300", "#FF6600", "#FF9900", "#FFCC00", "#FFFF00", "#CCFF00", "#99FF00", "#66FF00", "#33FF00", "#00FF00"] as const;

const effectDescriptions = {
    Weakened: "Character's strength or attack power is reduced by",
    Slowed: "Character's movement speed is decreased by",
    Blinded: "Character's vision is impaired, affecting accuracy or perception by",
    Confused: "Character's actions become randomized or uncontrollable by",
    Silenced: "Character is unable to use verbal abilities or spells by",
    Crippled: "Character's agility or dexterity is decreased, affecting evasion or finesse by",
    Vulnerable: "Character takes increased damage from attacks by",
    Disarmed: "Character is unable to use weapons or equipment by",
    Diseased: "Character suffers from a temporary illness, reducing health or attributes by",
    Fear: "Character is afflicted with fear, causing them to flee or become hesitant in combat by",
    Stunned: "Character is temporarily incapacitated, unable to act by",
    Hexed: "Character is cursed with negative magical effects, such as reduced resistances or altered abilities by",
    Drained: "Character's energy or mana reserves are depleted, hindering spellcasting or special abilities by",
    Sapped: "Character's vitality is drained, reducing maximum health temporarily by",
    Marked: "Character becomes the target of increased aggression from enemies by",
    Burning: "Character suffers from ongoing fire damage of temperture's of",
    Chilled: "Character's movement speed is reduced due to extreme cold by",
    Rooted: "Character is immobilized and unable to move.",
    Pacified: "Character is unable to use aggressive actions or abilities by",
    Cursed: "Character is afflicted with a curse that causes various negative effects over time by",
    Fatigue: "Reduces energy levels and slows down character movement or actions by",
    Confusion: "Causes disorientation, making character actions unpredictable or uncontrollable by",
    Strength: "Increases physical power and damage output by",
    Speed: "Boosts movement speed, allowing characters to navigate the game world more quickly by",
    Protection: "Provides increased defense or resistance against incoming attacks by",
    Regeneration: "Grants the ability to slowly regain health over time by",
    Evasion: "Improves the chance to dodge or evade incoming attacks by",
    Attack: "Damage Boost: Temporarily increases the damage dealt by attacks by",
    Critical: "Hit Chance: Raises the likelihood of landing critical hits, dealing extra damage by",
    Healing: "Provides instant restoration of health points by",
    Stamina: "Increases endurance and reduces fatigue, allowing for prolonged activity by",
    Elemental_fire: "Resistance: Grants resistance against specific types of elemental damage, such as fir by",
    Elemental_ice: "Resistance: Grants resistance against specific types of elemental damage, such as ice, or electricity by",
    Elemental_water: "Resistance: Grants resistance against specific types of elemental damage, such as wate by",
    Elemental_electricity: "Resistance: Grants resistance against specific types of elemental damage, such as electricity by",
    Elemental_earth: "Resistance: Grants resistance against specific types of elemental damage, such as eart by",
    Elemental_holy: "Resistance: Grants resistance against specific types of elemental damage, such as holy by",
    Elemental_darkness: "Resistance: Grants resistance against specific types of elemental damage, such as darkness by",
} satisfies Record<string, string>;

export type EffectTarget = keyof typeof effectDescriptions;

/** Shown when hovering an active effect, followed by its strength. */
export const EFFECT_DESCRIPTIONS: Readonly<Record<string, string>> = effectDescriptions;
