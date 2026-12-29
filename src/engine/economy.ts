import type { CharacterDef, ItemDef } from '../schemas/gameSchemas';
import { cantSell } from './carry';

export interface InventoryItem {
  instanceId: string;
  itemId: string;
  name: string;
  tier: 0 | 1;
  bonusAtt: number;
  bonusDef: number;
  bonusMp: number;
  bonusAgi?: number;
}

export interface EconomyState {
  gold: number;
  inventory: InventoryItem[];
  hqSpecialists: string[];
  nextInstanceNum: number;
  /** What each hero is wearing: heroId -> slot -> instanceId. */
  worn: Record<string, Partial<Record<GearSlot, string>>>;
}

export type GearSlot = 'weapon' | 'shield' | 'ring';

export interface EconomyResult {
  state: EconomyState;
  ok: boolean;
  message: string;
}

export function createInitialEconomyState(
  items: readonly ItemDef[] = [],
  heroes: readonly CharacterDef[] = [],
): EconomyState {
  let state: EconomyState = { gold: 320, inventory: [], hqSpecialists: ['garrick'], nextInstanceNum: 1, worn: {} };
  for (const hero of heroes) state = giveStartingGear(state, hero, items);
  const herb = items.find((i) => i.id === 'herb' || i.id === 'healing_herb');
  return herb ? addItem(state, herb) : state;
}

/** There is only one, and the Force has it. */
export const hasTheOnlyOne = (state: EconomyState, item: ItemDef) => Boolean(item.oneOfAKind) && state.inventory.some((i) => i.itemId === item.id);

/** Puts an item in the bag. A second one of something that only exists once is never added. */
export function addItem(state: EconomyState, itemDef: ItemDef): EconomyState {
  if (hasTheOnlyOne(state, itemDef)) return state;
  return {
    ...state,
    inventory: [
      ...state.inventory,
      {
        instanceId: `item_${state.nextInstanceNum}`,
        itemId: itemDef.id,
        name: itemDef.name,
        tier: 0,
        bonusAtt: itemDef.statBonus.att ?? 0,
        bonusDef: itemDef.statBonus.def ?? 0,
        bonusMp: itemDef.statBonus.mp ?? 0,
        ...(itemDef.statBonus.agi ? { bonusAgi: itemDef.statBonus.agi } : {}),
      },
    ],
    nextInstanceNum: state.nextInstanceNum + 1,
  };
}

export function giveStartingGear(state: EconomyState, hero: CharacterDef, items: readonly ItemDef[]): EconomyState {
  let next = state;
  for (const [slot, id] of [['weapon', hero.gear?.weaponId], ['shield', hero.gear?.shieldId]] as const) {
    const def = items.find((i) => i.id === id);
    if (!def || hasTheOnlyOne(next, def)) continue;
    next = addItem(next, def);
    next = wearItem(next, hero.id, slot, next.inventory[next.inventory.length - 1].instanceId);
  }
  return next;
}

/** Who is wearing an item, if anyone. */
export function wearerOf(state: EconomyState, instanceId: string): string | undefined {
  return Object.keys(state.worn).find((id) => Object.values(state.worn[id]).includes(instanceId));
}

/** Gives a hero something to wear, taking it off whoever had it. With null, takes it off. */
export function wearItem(state: EconomyState, heroId: string, slot: GearSlot, instanceId: string | null): EconomyState {
  const worn: EconomyState['worn'] = {};
  for (const [id, slots] of Object.entries(state.worn)) {
    worn[id] = Object.fromEntries(Object.entries(slots).filter(([, inst]) => inst !== instanceId));
  }
  worn[heroId] = { ...worn[heroId], [slot]: instanceId ?? undefined };
  return { ...state, worn };
}

export function gearBonus(state: EconomyState, heroId: string): { att: number; def: number; mp: number; agi: number } {
  const total = { att: 0, def: 0, mp: 0, agi: 0 };
  for (const inst of Object.values(state.worn[heroId] ?? {})) {
    const item = state.inventory.find((i) => i.instanceId === inst);
    if (!item) continue;
    total.att += item.bonusAtt;
    total.def += item.bonusDef;
    total.mp += item.bonusMp;
    total.agi += item.bonusAgi ?? 0;
  }
  return total;
}

export function buyTownItem(state: EconomyState, itemDef: ItemDef): EconomyResult {
  if (hasTheOnlyOne(state, itemDef)) return { state, ok: false, message: `There is only one ${itemDef.name}, and you have it.` };
  if (state.gold < itemDef.buyPrice) {
    return {
      state,
      ok: false,
      message: `Need ${itemDef.buyPrice}G for ${itemDef.name} (you have ${state.gold}G).`,
    };
  }
  return {
    state: { ...addItem(state, itemDef), gold: state.gold - itemDef.buyPrice },
    ok: true,
    message: `Bought ${itemDef.name} for ${itemDef.buyPrice}G.`,
  };
}

export function sellInventoryItem(
  state: EconomyState,
  instanceId: string,
  items: readonly ItemDef[],
): EconomyResult {
  const target = state.inventory.find((i) => i.instanceId === instanceId);
  if (!target) {
    return { state, ok: false, message: 'Item not found in inventory.' };
  }
  const def = items.find((d) => d.id === target.itemId);
  if (cantSell(def)) {
    return { state, ok: false, message: `${target.name} is too important to sell.` };
  }
  const wearer = wearerOf(state, instanceId);
  if (wearer) {
    return { state, ok: false, message: `Take ${target.name} off first. Someone is wearing it.` };
  }
  const baseSell = def?.sellPrice ?? 15;
  const sellPrice = target.tier > 0 ? Math.round(baseSell * 1.75) : baseSell;

  return {
    state: {
      ...state,
      gold: state.gold + sellPrice,
      inventory: state.inventory.filter((i) => i.instanceId !== instanceId),
    },
    ok: true,
    message: `Sold ${target.name} for ${sellPrice}G.`,
  };
}

export function upgradeItemAtHq(
  state: EconomyState,
  instanceId: string,
  items: readonly ItemDef[],
): EconomyResult {
  const target = state.inventory.find((i) => i.instanceId === instanceId);
  if (!target) {
    return { state, ok: false, message: 'Item not found.' };
  }
  if (target.tier > 0) {
    return { state, ok: false, message: `${target.name} is already forged.` };
  }
  const def = items.find((d) => d.id === target.itemId);
  const upg = def?.upgradeTo;
  if (!upg) {
    return { state, ok: false, message: `${target.name} cannot be upgraded.` };
  }
  if (!state.hqSpecialists.includes(upg.specialistId)) {
    return {
      state,
      ok: false,
      message: `Recruit HQ specialist "${upg.specialistId}" to forge ${upg.name}.`,
    };
  }
  if (state.gold < upg.cost) {
    return {
      state,
      ok: false,
      message: `Need ${upg.cost}G to forge ${upg.name} (you have ${state.gold}G).`,
    };
  }

  const upgraded: InventoryItem = {
    ...target,
    name: upg.name,
    tier: 1,
    bonusAtt: target.bonusAtt + (upg.bonusDelta.att ?? 0),
    bonusDef: target.bonusDef + (upg.bonusDelta.def ?? 0),
    bonusMp: target.bonusMp + (upg.bonusDelta.mp ?? 0),
  };

  return {
    state: {
      ...state,
      gold: state.gold - upg.cost,
      inventory: state.inventory.map((i) => (i.instanceId === instanceId ? upgraded : i)),
    },
    ok: true,
    message: `Forged ${target.name} → ${upg.name} for ${upg.cost}G!`,
  };
}
