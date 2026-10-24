import type { Store, Tx } from "../store/types.ts";


interface Money {
  amount: number;
  currency: string;
}

type MoneyData = Record<string, Money>;

interface Character {
  guid: string;
  name: string; 
  level: number;
  money: MoneyData;
  rank: number;
  experience: number;
}

type ItemType = "weapon" | "armor" | "consumable" | "misc";
type ItemRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

interface ItemInfo {
    type: ItemType;
    rarity: ItemRarity;
    stats: Record<string, number>;
}

interface ItemData {
  id: string;
  name: string;
  description: string;
  info: ItemInfo;
}

interface CharacterInventory {
    slots: Record<string, string>; // Mapping of slot names to item IDs
}

