export type Race = "Human" | "Ork" | "Elf";
export type Gender = "Male" | "Female";
export type Profession = "Warrior" | "Mage" | "Rogue";
export type PlayerAttribute = "Strength" | "Intelligence" | "Charisma" | "Agility" | "Luck";

export interface PlayerAttributes {
    Strength: number;
    Intelligence: number;
    Charisma: number;
    Agility: number;
    Luck: number;
}

export interface PlayerConfig {
    name: string;
    race: Race;
    gender: Gender;
    age: number;
    profession: Profession;
    attributes: PlayerAttributes;
    level?: number;
    maxHealth?: number;
    health?: number;
}
