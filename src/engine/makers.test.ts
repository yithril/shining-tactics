import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { ItemDefSchema, type ItemDef } from '../schemas/gameSchemas';
import { gradeOf, gradesFor, growthFor, ifHeld, itemAs, ITEM_STARTS, startOf, statAt, STATS, TIERS, tierOf } from './makers';

const data = loadValidatedGameData();

describe('quick starts', () => {
  it('reads back every grade it writes', () => {
    for (const k of STATS) for (const g of gradesFor(k)) expect(gradeOf(k, growthFor(k, g))).toBe(g);
  });
  it('finds a word for the classes already made', () => {
    const mage = data.disciplines.find((d) => d.id === 'mage')!;
    expect([gradeOf('mp', mage.growthRanges.mp), gradeOf('att', mage.growthRanges.att)]).toEqual(['Strong', 'Weak']);
  });
  it('works out a later level', () => {
    expect([statAt(12, 1, 11, [1, 3]), statAt(12, 5, 5, [1, 3]), statAt(12, 20, 10, [1, 3])]).toEqual([32, 12, 12]);
  });
  it('makes items that are valid, get stronger, and read back as what they are', () => {
    for (const start of ITEM_STARTS) {
      const made = TIERS.map((t) => ItemDefSchema.parse({ id: 'x', name: 'X', ...itemAs(start, t) }) as ItemDef);
      made.forEach((i, n) => {
        expect(startOf(i)).toBe(start);
        if (start !== 'Story item') expect(tierOf(i)).toBe(TIERS[n]);
        if (n && start !== 'Story item') expect(i.buyPrice).toBeGreaterThan(made[n - 1].buyPrice);
      });
    }
  });
  it('compares with what a hero holds now', () => {
    const kael = data.characters.find((c) => c.isLeader && c.faction === 'player')!;
    const held = data.items.find((i) => i.id === kael.gear?.weaponId);
    const better = { ...data.items[0], ...itemAs('Sword', 'Best') };
    const r = ifHeld(kael, better, data.items);
    expect(r.then - r.now).toBe(14 - (held?.statBonus.att ?? 0));
  });
});
