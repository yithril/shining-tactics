import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { addItem, createInitialEconomyState, wearItem } from './economy';
import { buildForce, toCandidates } from './force';
import { GameSession } from './gameSession';
import { earnExp, expForFoe, growthLines, growthOf } from './growth';
import { lookOf, POSES, recolor, stepShifts, walkFrame, walkSheet, weaponOf } from './looks';
import { createInitialRoster } from './roster';

const data = loadValidatedGameData();
const top = () => 0.5;

describe('levels', () => {
  it('stronger foes teach more, and one action never gives a whole level', () => {
    const foe = { maxHp: 20, dealt: 20, ko: true };
    expect(expForFoe(1, { ...foe, level: 1 })).toBe(24);
    expect(expForFoe(1, { ...foe, level: 3 })).toBeGreaterThan(24);
    expect(expForFoe(9, { ...foe, level: 1 })).toBeLessThan(5);
    expect(expForFoe(1, { ...foe, dealt: 0, ko: false, level: 1 })).toBe(0);
    expect(earnExp({ level: 1, exp: 0 }, 500, growthOf(['warrior'], data.disciplines), top).earned).toBe(49);
  });

  it('levels up at 100, keeps the rest, and says so', () => {
    const r = earnExp({ level: 1, exp: 80 }, 30, growthOf(['centaur', 'warrior'], data.disciplines), top);
    expect([r.level, r.exp, r.levelsUp]).toEqual([2, 10, 1]);
    expect(r.gains.hp).toBeGreaterThan(0);
    const lines = growthLines('Kael', r, ['Haste']);
    expect(lines.slice(0, 2)).toEqual(['Kael gains 30 experience.', 'Kael is now level 2!']);
    expect(lines.at(-1)).toBe('Kael learns Haste!');
  });

  it('a battle hands experience, levels and gold back to the Force, even when lost', () => {
    const g = new GameSession(data, { testing: true });
    g.startAt('ch1_frozen_bridge');
    while (g.playing) g.advance();
    const b = g.battle!;
    const hero = b.units.find((u) => u.characterId === 'kael')!;
    const foe = b.units.find((u) => u.faction === 'enemy' && u.level === 1)!;
    hero.exp = 90;
    foe.hp = 1;
    b.activeUnitId = hero.id;
    const seen = b.performBasicAttack(foe.id, top)!;
    expect(seen.after[0]).toBe('Kael gains 24 experience.');
    expect(seen.after).toContain('Kael is now level 2!');
    expect(seen.after.at(-1)).toBe(`Found ${foe.gold} gold.`);
    const gold = g.economy.gold;
    b.outcome = 'defeat';
    g.battleOver();
    // Losing costs half of everything, what was just found included.
    expect(g.economy.gold).toBe(Math.ceil((gold + foe.gold) / 2));
    expect(g.roster.progress.kael).toMatchObject({ level: 2, exp: 14 });
    // The next battle starts from there, and a save remembers it.
    const again = new GameSession(data, { testing: true });
    again.load(g.toSave());
    const kael = buildForce(data.characters, again.roster, again.economy, data.items)[0];
    expect(kael.level).toBe(2);
    expect(kael.stats.hp).toBe(data.characters[0].stats.hp + g.roster.progress.kael.gains.hp);
  });
});

describe('looks', () => {
  it('shows the weapon the player gave them', () => {
    const roster = createInitialRoster(toCandidates(data.characters));
    const staff = data.items.find((i) => i.id === 'oak_staff')!;
    let bag = addItem(createInitialEconomyState(), staff);
    bag = wearItem(bag, 'lyra', 'weapon', bag.inventory[0].instanceId);
    const force = buildForce(data.characters, roster, bag, data.items);
    expect(force.find((c) => c.id === 'lyra')!.weapon!.kind).toBe('staff');
    expect(force.find((c) => c.id === 'toren')!.weapon!.kind).toBe('none');
    expect(weaponOf(undefined).kind).toBe('none');
  });

  it('new colours reuse the pictures; a new look falls back until each picture exists', () => {
    const c = { ...data.characters[0], assetId: 'old_map', portraitAssetId: 'old_face' };
    const palette = { primary: '#ffffff', secondary: '#000000', cape: '#ff0000', accent: '#00ff00' };
    expect(lookOf(c, { disciplineId: 'mage', name: '', look: 'colors', palette })).toMatchObject({ assetId: 'old_map', palette, drawnIn: c.spritePalette });
    // A new face alone is shown as painted, with the rest in the new colours.
    expect(lookOf(c, { disciplineId: 'mage', name: '', look: 'colors', palette, portraitAssetId: 'new_face' })).toMatchObject({ assetId: 'old_map', portraitAssetId: 'new_face', fresh: ['new_face'] });
    expect(lookOf(c, { disciplineId: 'mage', name: '', look: 'new', palette, assetId: 'new_map' })).toMatchObject({ assetId: 'new_map', portraitAssetId: 'old_face' });
  });

  it('recolours cloth with its shading, and leaves outlines and skin alone', () => {
    const from = { primary: '#2050c0', secondary: '#4a352a', cape: '#c02030', accent: '#f0c040' };
    const px = new Uint8ClampedArray([32, 80, 192, 255, 16, 40, 96, 255, 20, 16, 30, 255, 232, 189, 148, 255]);
    recolor(px, from, { ...from, primary: '#c06020' });
    expect([...px.slice(0, 4)]).toEqual([192, 96, 32, 255]);
    expect([...px.slice(4, 8)]).toEqual([96, 48, 16, 255]);
    expect([...px.slice(8)]).toEqual([20, 16, 30, 255, 232, 189, 148, 255]);
  });

  it('steps in place on a shared beat, and takes one step a square when walking', () => {
    expect([0, 300, 600, 900].map((t) => walkFrame('front', t, null))).toEqual([0, 1, 2, 1]);
    expect([0, 0.5, 1, 1.5, 2].map((d) => walkFrame('side', 0, d))).toEqual([3, 4, 5, 4, 3]);
    expect(walkSheet(192, 192)).toEqual({ rows: 3, size: 64 });
    expect(walkSheet(192, 64)).toEqual({ rows: 1, size: 64 });
    expect(walkSheet(64, 64)).toBeNull();
    expect(Object.values(POSES).reduce((n, p) => n + p.count, 0)).toBe(14);
  });

  it('keeps the head still while stepping, even when a leg or tail sticks out', () => {
    const px = new Uint8ClampedArray(30 * 10 * 4);
    const dot = (x: number, y: number) => { px[(y * 30 + x) * 4 + 3] = 255; };
    [6, 14, 21].forEach((x) => { for (let y = 0; y < 10; y++) dot(x, y); });
    dot(9, 9);
    expect(stepShifts(px, 30, 10, 1)).toEqual([-2, 0, 3]);
  });
});
