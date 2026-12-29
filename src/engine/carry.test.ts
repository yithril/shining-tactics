import { describe, expect, it } from 'vitest';
import { loadValidatedGameData, type GameData } from '../data';
import { holdersOf, stealOdds } from './carry';
import { addItem, buyTownItem, createInitialEconomyState, giveStartingGear, sellInventoryItem } from './economy';
import { GameSession } from './gameSession';
import { soundFiles, SOUND_GROUPS, swingSound } from './sounds';
import { brokenPointers, usesOf } from './uses';
import type { Carried } from '../schemas/gameSchemas';

const base = loadValidatedGameData();
const MAP = 'ch1_frozen_bridge';
const crown = { id: 'crown', name: 'Moon Crown', kind: 'story' as const, buyPrice: 0, sellPrice: 0, statBonus: {}, oneOfAKind: true };
const blade = { id: 'moon_blade', name: 'Moonblade', kind: 'weapon' as const, buyPrice: 900, sellPrice: 450, statBonus: { att: 9 }, weaponKind: 'sword' as const, oneOfAKind: true };
const foeAt = base.battleMaps.find((m) => m.id === MAP)!.placements.findIndex((p) => base.characters.find((c) => c.id === p.characterId)?.level === 1);

/** The bridge, where Kael is a thief and the first goblin has something on them. */
function game(carries: Carried[], gear?: { weaponId?: string }): GameSession {
  const data: GameData = {
    ...base,
    items: [...base.items, crown, blade],
    characters: base.characters.map((c) => (c.id === 'kael' ? { ...c, disciplines: [...c.disciplines.slice(0, 1), 'thief'] } : c)),
    battleMaps: base.battleMaps.map((m) => (m.id === MAP ? { ...m, placements: m.placements.map((p, i) => (i === foeAt ? { ...p, carries, gear } : p)) } : m)),
  };
  const g = new GameSession(data, { testing: true });
  g.startAt(MAP);
  while (g.playing) g.advance();
  return g;
}
function face(g: GameSession) {
  const b = g.battle!;
  const thief = b.units.find((u) => u.characterId === 'kael')!;
  const foe = b.units.filter((u) => u.faction === 'enemy')[foeAt];
  b.activeUnitId = thief.id;
  // Next to them, whatever the ground is like.
  [foe.col, foe.row] = [thief.col + 1, thief.row];
  for (const u of b.units) if (u !== foe && u !== thief && u.col === foe.col && u.row === foe.row) u.row += 1;
  return { b, thief, foe };
}
const has = (g: GameSession, id: string) => g.economy.inventory.filter((i) => i.itemId === id).length;

describe('stealing', () => {
  it('shows the chance, and quick hands help a little', () => {
    expect([stealOdds('easy', 5, 5), stealOdds('normal', 5, 5), stealOdds('hard', 5, 5), stealOdds('never', 50, 1)]).toEqual([90, 60, 35, 0]);
    expect(stealOdds('hard', 10, 5)).toBe(45);
    expect(stealOdds('easy', 99, 1)).toBe(95);
  });

  it('a thief takes the thing they went for, and it goes home with the Force', () => {
    const g = game([{ itemId: 'healing_herb', steal: 'easy' }, { itemId: 'iron_sword', steal: 'hard' }, { itemId: 'oak_staff', steal: 'never' }]);
    const { b, thief, foe } = face(g);
    expect(thief.skills).toContain('steal');
    expect(b.lootOf(foe).map((l) => l.item.id)).toEqual(['healing_herb', 'iron_sword']);
    expect(b.getLockOnTargets('steal')).toEqual([{ col: foe.col, row: foe.row }]);
    const before = has(g, 'iron_sword');
    const health = foe.hp;
    const won = b.performSkill('steal', foe.col, foe.row, () => 0, 'iron_sword');
    expect(foe.hp).toBe(health);
    expect(won.cutscene).toMatchObject({ kind: 'steal', got: true, itemName: 'Iron Sword' });
    expect(b.lootOf(foe).map((l) => l.item.id)).toEqual(['healing_herb']);
    // It is theirs however the battle ends.
    b.outcome = 'egressed';
    g.battleOver();
    expect(has(g, 'iron_sword')).toBe(before + 1);
  });

  it('can fail, and then the monster keeps it', () => {
    const g = game([{ itemId: 'healing_herb', steal: 'normal' }]);
    const { b, foe } = face(g);
    expect(b.performSkill('steal', foe.col, foe.row, () => 0.99).cutscene).toMatchObject({ got: false });
    expect(b.lootOf(foe)).toHaveLength(1);
    expect(b.found).toEqual([]);
  });

  it('a stolen herb can be used at once, and is then gone', () => {
    const g = game([{ itemId: 'healing_herb', steal: 'easy' }]);
    const home = has(g, 'healing_herb');
    const { b, thief, foe } = face(g);
    b.performSkill('steal', foe.col, foe.row, () => 0);
    expect(b.bag.filter((x) => x === 'healing_herb')).toHaveLength(home + 1);
    thief.hp = 1;
    b.performItem('healing_herb');
    b.outcome = 'egressed';
    g.battleOver();
    expect(has(g, 'healing_herb')).toBe(home);
  });

  it('has nobody to steal from when they carry nothing', () => {
    const { b, foe } = face(game([]));
    expect(b.getLockOnTargets('steal')).toEqual([]);
    expect(b.performSkill('steal', foe.col, foe.row, () => 0).ok).toBe(false);
  });
});

describe('what monsters have', () => {
  it('a weapon makes them stronger', () => {
    const plain = face(game([])).foe;
    const armed = face(game([], { weaponId: 'iron_sword' })).foe;
    expect(armed.stats.att).toBe(plain.stats.att + 2);
    expect(armed.weapon.kind).toBe('sword');
  });

  it('drops what it should, and the player is told', () => {
    const g = game([{ itemId: 'iron_shield', steal: 'normal', drops: true }, { itemId: 'oak_staff', steal: 'normal' }]);
    const { b, foe } = face(g);
    foe.hp = 1;
    const seen = b.performBasicAttack(foe.id, () => 0.5)!;
    expect(seen.after).toContain(`${foe.name} dropped Iron Shield!`);
    expect(b.found).toEqual(['iron_shield']);
  });
});

describe('one of a kind', () => {
  it('is dropped when beaten, even when they only hold it', () => {
    const { b, foe } = face(game([{ itemId: 'crown', steal: 'never' }], { weaponId: 'moon_blade' }));
    expect(b.lootOf(foe)).toEqual([]);
    foe.hp = 1;
    b.performBasicAttack(foe.id, () => 0.5);
    expect([...b.found].sort()).toEqual(['crown', 'moon_blade']);
  });

  it('is found after the battle when its holder is still standing', () => {
    const g = game([{ itemId: 'crown', steal: 'hard' }]);
    const { b, foe } = face(g);
    // The battle is won by beating the one who must fall.
    b.map.win = { kind: 'survive', turns: 1 };
    b.turnNumber = 5;
    b.endActiveTurn();
    expect(b.outcome).toBe('victory');
    expect(foe.alive).toBe(true);
    g.battleOver();
    expect(g.overlay).toMatchObject({ kind: 'say', text: 'Found Moon Crown!' });
    expect(has(g, 'crown')).toBe(1);
  });

  it('is never found, bought or given twice, and never sold', () => {
    const g = game([{ itemId: 'crown', steal: 'easy' }]);
    let e = addItem(createInitialEconomyState(), blade);
    expect(addItem(e, blade)).toBe(e);
    expect(buyTownItem({ ...e, gold: 9999 }, blade).ok).toBe(false);
    expect(sellInventoryItem(e, e.inventory[0].instanceId, [blade]).ok).toBe(false);
    e = giveStartingGear(e, { ...base.characters[0], gear: { weaponId: blade.id } }, [blade]);
    expect(e.inventory).toHaveLength(1);
    g.economy = addItem(g.economy, crown);
    g.visitMap(MAP);
    while (g.playing) g.advance();
    const { b, foe } = face(g);
    expect(b.lootOf(foe)).toEqual([]);
  });
});

describe('looking things up', () => {
  it('knows who has an item, and does not let it be deleted', () => {
    const { data } = game([{ itemId: 'crown', steal: 'easy' }]);
    expect(holdersOf(data, 'crown')).toMatchObject([{ battleId: MAP, at: foeAt, how: 'carries' }]);
    expect(usesOf(data, 'items', 'crown')[0]).toContain('has it in');
    expect(brokenPointers({ ...data, items: base.items }).join()).toContain('something an enemy has was deleted');
    expect(brokenPointers(data)).toEqual([]);
  });

  it('every sound is listed once, and a chosen one replaces the starter', () => {
    const kinds = SOUND_GROUPS.flatMap((g) => g.sounds.map((s) => s.kind));
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(soundFiles({ swing: '/mine.wav' }).find((s) => s.kind === 'swing')!.file).toBe('/mine.wav');
    expect([swingSound(true, 'bow'), swingSound(false, 'none', 'claw'), swingSound(false, 'sword'), swingSound(false, 'gun')]).toEqual(['arrow', 'claw', 'swing', 'gunshot']);
  });
});
