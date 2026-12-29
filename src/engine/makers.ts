import type { CharacterDef, Discipline, ItemDef, StatBlock, WeaponKind } from '../schemas/gameSchemas';

/** Quick starts for classes and items, so nobody has to begin from bare numbers. */

// ---------- Classes ----------
export type Stat = keyof Discipline['growthRanges'];
export const STATS: Stat[] = ['hp', 'mp', 'att', 'def', 'agi'];
export const GRADES = ['None', 'Weak', 'Good', 'Strong'] as const;
export type Grade = (typeof GRADES)[number];

const GROWTH: Record<Stat, Partial<Record<Grade, [number, number]>>> = {
  hp: { Weak: [1, 2], Good: [1, 3], Strong: [2, 4] },
  mp: { None: [0, 0], Weak: [0, 1], Good: [1, 3], Strong: [2, 5] },
  att: { None: [0, 0], Weak: [0, 1], Good: [1, 2], Strong: [1, 3] },
  def: { None: [0, 0], Weak: [0, 1], Good: [1, 2], Strong: [1, 3] },
  agi: { None: [0, 0], Weak: [0, 1], Good: [1, 2], Strong: [1, 3] },
};
export const gradesFor = (k: Stat): Grade[] => GRADES.filter((g) => GROWTH[k][g]);
export const growthFor = (k: Stat, g: Grade): [number, number] => [...(GROWTH[k][g] ?? [0, 0])];

const middle = ([a, b]: readonly [number, number]) => (a + b) / 2;
/** The word that fits these numbers best. */
export const gradeOf = (k: Stat, range: readonly [number, number]): Grade =>
  gradesFor(k).reduce((best, g) => (Math.abs(middle(growthFor(k, g)) - middle(range)) < Math.abs(middle(growthFor(k, best)) - middle(range)) ? g : best));

/** What a number has usually become by a later level. */
export const statAt = (start: number, from: number, to: number, range: readonly [number, number]) => Math.round(start + Math.max(0, to - from) * middle(range));

// ---------- Items ----------
export const ITEM_STARTS = ['Sword', 'Axe', 'Spear', 'Bow', 'Staff', 'Shield', 'Potion', 'Magic drink', 'Story item'] as const;
export type ItemStart = (typeof ITEM_STARTS)[number];
export const TIERS = ['Starter', 'Better', 'Great', 'Best'] as const;
export type Tier = (typeof TIERS)[number];

const WEAPONS: Partial<Record<ItemStart, WeaponKind>> = { Sword: 'sword', Axe: 'axe', Spear: 'spear', Bow: 'bow', Staff: 'staff' };
const POWER = [2, 5, 9, 14];
const PRICE = [70, 200, 500, 1100];
const BONUS: Record<Exclude<ItemStart, 'Story item'>, (n: number) => ItemDef['statBonus']> = {
  Sword: (n) => ({ att: POWER[n] }),
  Axe: (n) => ({ att: POWER[n] + 1 }),
  Spear: (n) => ({ att: POWER[n] + 1 }),
  Bow: (n) => ({ att: POWER[n] }),
  Staff: (n) => ({ att: Math.ceil(POWER[n] / 2), mp: POWER[n] }),
  Shield: (n) => ({ def: POWER[n] }),
  Potion: (n) => ({ healHp: [10, 25, 50, 100][n] }),
  'Magic drink': (n) => ({ mp: [5, 12, 25, 50][n] }),
};

/** Everything that makes an item this kind of thing at this strength. Its name and picture stay as they are. */
export function itemAs(start: ItemStart, tier: Tier): Pick<ItemDef, 'kind' | 'statBonus' | 'buyPrice' | 'sellPrice' | 'weaponKind'> {
  if (start === 'Story item') return { kind: 'story', statBonus: {}, buyPrice: 0, sellPrice: 0, weaponKind: undefined };
  const n = TIERS.indexOf(tier);
  const drink = start === 'Potion' || start === 'Magic drink';
  const buyPrice = drink ? [25, 60, 140, 300][n] : start === 'Axe' || start === 'Spear' || start === 'Shield' ? PRICE[n] + 20 * (n + 1) : PRICE[n];
  return { kind: drink ? 'consumable' : start === 'Shield' ? 'shield' : 'weapon', statBonus: BONUS[start](n), buyPrice, sellPrice: Math.floor(buyPrice / 2), weaponKind: WEAPONS[start] };
}

/** What an item is, from its own settings. */
export function startOf(i: ItemDef): ItemStart {
  if (i.kind === 'story') return 'Story item';
  if (i.kind === 'shield') return 'Shield';
  if (i.kind === 'consumable') return i.statBonus.mp && !i.statBonus.healHp ? 'Magic drink' : 'Potion';
  return ITEM_STARTS.find((x) => WEAPONS[x] === (i.weaponKind ?? 'sword')) ?? (i.weaponKind === 'gun' ? 'Bow' : 'Sword');
}
const strength = (b: ItemDef['statBonus']) => (b.att ?? 0) + (b.def ?? 0) + (b.mp ?? 0) + (b.healHp ?? 0);
/** The step closest to how strong an item really is. */
export function tierOf(i: ItemDef): Tier {
  const at = startOf(i);
  if (at === 'Story item') return 'Starter';
  const off = (t: Tier) => Math.abs(strength(itemAs(at, t).statBonus) - strength(i.statBonus));
  return TIERS.reduce((best, t) => (off(t) < off(best) ? t : best));
}

/** One number of a hero with what they hold now, and with this item in its place. */
export function ifHeld(c: CharacterDef, item: ItemDef, items: readonly ItemDef[]): { stat: 'att' | 'def'; now: number; then: number } {
  const stat = item.kind === 'shield' ? 'def' : 'att';
  const held = (id?: string) => items.find((i) => i.id === id)?.statBonus[stat] ?? 0;
  const [weapon, shield] = [held(c.gear?.weaponId), held(c.gear?.shieldId)];
  const base = c.stats[stat as keyof StatBlock];
  return { stat, now: base + weapon + shield, then: base + (item.statBonus[stat] ?? 0) + (item.kind === 'shield' ? weapon : shield) };
}
