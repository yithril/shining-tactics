import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GameDataSchema, loadValidatedGameData } from '../data';
import type { CharacterDef, ConditionId } from '../schemas/gameSchemas';
import { BattleEngine, type BattleUnitState } from './battleEngine';
import { has } from './conditions';
import { addItem, createInitialEconomyState, packOf, roomFor, wearItem } from './economy';
import { buildForce, toCandidates } from './force';
import { groupSpells } from './kit';
import { createInitialRoster } from './roster';
import { TEST_MAP } from './testMap';

/** Every skill from the design sheet, used for real on a small field. */
const real = (name: string) => JSON.parse(fs.readFileSync(`src/data/${name}.json`, 'utf8'));
const data = GameDataSchema.parse({
  ...loadValidatedGameData(),
  characters: real('characters'), skills: real('skills'), items: real('items'), disciplines: real('disciplines'), comboTitles: real('combo-titles'),
});
const GRASS = Array.from({ length: 9 }, () => 'GGGGGGGGGGG');
/** Dice that always hit, never crit and never resist. */
const sure = () => 0.5;

/** The caster at 4,4, a friend at 4,5 and one goblin for each spot, all easy to read numbers. */
function field(foes: Array<[number, number]>, { rows = GRASS, foe = {}, friend = [4, 5] as [number, number], caster = {} }: { rows?: string[]; foe?: Partial<CharacterDef>; friend?: [number, number]; caster?: Partial<CharacterDef> } = {}) {
  const hero = (id: string, over: Partial<CharacterDef>) => ({ ...data.characters.find((c) => c.id === id)!, ...over });
  const goblin = { ...data.characters.find((c) => c.id === 'goblin_raider')!, ...foe };
  const map = {
    ...TEST_MAP, rows: rows.length, cols: rows[0].length, rowsData: rows, topRows: undefined, landmarks: [], exitSquare: undefined, win: { kind: 'all' as const },
    startSquares: [{ col: 4, row: 4 }, { col: friend[0], row: friend[1] }],
    placements: foes.map(([col, row]) => ({ characterId: 'goblin_raider', col, row })),
  };
  const e = new BattleEngine(map, data.tiles, [...data.characters.filter((c) => c.id !== 'goblin_raider'), goblin], data.disciplines, data.comboTitles, data.skills, false, [hero('amos', { ...caster }), hero('thane', { isLeader: false })], [], data.items);
  for (const u of e.units) Object.assign(u, { hp: 100, mp: 100, stats: { hp: 100, mp: 100, att: 30, def: 10, agi: 5, mov: 5 } });
  const me = e.getUnit('amos')!;
  turnOf(e, me);
  // A fresh round, in the order of the numbers above: Amos, the goblins, Thane.
  e.endActiveTurn(sure);
  turnOf(e, me);
  return { e, me, pal: e.getUnit('thane')!, foes: e.units.filter((u) => u.faction === 'enemy') };
}
function turnOf(e: BattleEngine, u: BattleUnitState) {
  for (let i = 0; i < 40 && e.activeUnitId !== u.id; i++) e.endActiveTurn(sure);
  expect(e.activeUnitId).toBe(u.id);
}
const use = (e: BattleEngine, id: string, col: number, row: number, rng = sure) => {
  const res = e.performSkill(id, col, row, rng);
  expect(res.ok, res.message).toBe(true);
  return res;
};

describe('every skill in the sheet', () => {
  it('is built', () => expect(data.skills.some((s) => s.soon)).toBe(false));

  for (const s of data.skills.filter((x) => x.id !== 'egress')) {
    it(`${s.name} finds a target and does something`, () => {
      const { e, me, pal, foes } = field([[3, 4], [4, 3]], { foe: { undead: true, carries: [{ itemId: 'herb', steal: 'easy' }] } });
      if (s.effects.includes('execute')) foes.forEach((f) => { f.hp = 10; });
      if (s.effects.includes('revive')) Object.assign(pal, { hp: 0, alive: false });
      else for (const u of [me, pal]) Object.assign(u, { hp: 50, mp: 85, conditions: s.effects.includes('cure_poison') ? [{ id: 'poisoned', left: null }] : s.effects.includes('dispel') ? [{ id: 'weakened', left: 3 }] : [] });
      const id = s.choices ? `${s.id}:${s.choices[0]}` : s.id;
      me.skills = [id];
      const [aim] = e.getLockOnTargets(id);
      expect(aim, 'nobody to aim at').toBeDefined();
      const picture = () => JSON.stringify([e.units.map((u) => [u.hp, u.col, u.row, u.alive, u.conditions, u.carries]), e.clouds, e.found]);
      const before = picture();
      use(e, id, aim.col, aim.row, () => 0.2);
      expect(picture()).not.toBe(before);
    });
  }
});

describe('poison', () => {
  it('hurts at the start of their own turn, and more every time', () => {
    const { e, me, foes: [g] } = field([[4, 2]]);
    use(e, 'poison_1', 4, 2);
    expect(g.hp).toBe(100);
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      turnOf(e, g);
      seen.push(g.hp);
      turnOf(e, me);
      expect(g.hp).toBe(seen[i]);
    }
    expect(seen).toEqual([95, 85, 70, 50, 30]);
  });


  it('can beat someone before they act, and pays whoever poisoned them', () => {
    const { e, me, foes: [g] } = field([[4, 2], [9, 8]]);
    use(e, 'poison_1', 4, 2);
    g.hp = 3;
    const { goldFound } = e;
    while (g.alive) e.endActiveTurn(sure);
    expect(e.activeUnitId).not.toBe(g.id);
    expect(e.goldFound).toBe(goldFound + g.gold);
    expect(me.exp).toBeGreaterThan(0);
  });

  it('plague jumps to neighbours, but only on their own side', () => {
    const { e, pal, foes: [a, b, c] } = field([[4, 6], [4, 7], [9, 1]]);
    use(e, 'plague', 4, 6);
    turnOf(e, a);
    e.endActiveTurn(sure);
    expect([has(b, 'plagued'), has(c, 'plagued'), has(pal, 'plagued')]).toEqual([true, false, false]);
  });

  it('a cloud poisons enemies who end their turn in it, drifts, and is gone after three rounds', () => {
    const { e, pal, foes: [g] } = field([[4, 2]]);
    use(e, 'miasma_1', 4, 3);
    turnOf(e, g);
    e.endActiveTurn(sure);
    expect([has(g, 'poisoned'), has(pal, 'poisoned')]).toEqual([true, false]);
    for (let i = 0; i < 12; i++) e.endActiveTurn(sure);
    expect(e.clouds).toEqual([]);
  });
});

describe('losing control', () => {
  const loses = (id: ConditionId, turns: number, hurt = false) => {
    const { e, me, foes: [g] } = field([[4, 2]]);
    g.conditions = [{ id, left: turns }];
    if (hurt) use(e, 'shadow_bolt_1', 4, 2);
    let lost = 0;
    for (let round = 0; round < 4; round++) {
      const start = e.turnNumber;
      let acted = false;
      while (e.turnNumber === start) { e.endActiveTurn(sure); if (e.activeUnitId === g.id) acted = true; }
      if (!acted) lost += 1;
    }
    expect(me.alive).toBe(true);
    return lost;
  };
  it('sleep takes turns until it wears off or they are hurt', () => {
    expect(loses('asleep', 3)).toBeGreaterThanOrEqual(2);
    expect(loses('asleep', 3, true)).toBe(0);
  });
  it('the charmed fight their own side, standing across from them', () => {
    const { e, foes: [g, other] } = field([[4, 2], [5, 2]]);
    use(e, 'charm', 4, 2);
    turnOf(e, g);
    const res = e.stepEnemyAI(sure);
    expect(other.hp).toBeLessThan(100);
    expect(res.cutscene).toMatchObject({ kind: 'attack', attacker: { id: g.id, faction: 'player', turned: true }, defender: { id: other.id, faction: 'enemy' } });
    expect(e.outcome).toBe('ongoing');
  });
  it('the furious go for whoever taunted them, even past someone weaker', () => {
    const { e, me, pal, foes: [g] } = field([[3, 5]]);
    pal.hp = 5;
    use(e, 'taunt', 4, 4);
    turnOf(e, g);
    expect(e.stepEnemyAI(sure).cutscene).toMatchObject({ defender: { id: me.id } });
  });
  it('nobody picks out someone who has vanished, until they attack', () => {
    const { e, me, foes: [g] } = field([[4, 3]], { friend: [10, 8] });
    use(e, 'vanish', 4, 4);
    turnOf(e, g);
    expect(e.stepEnemyAI(sure).cutscene).toBeUndefined();
    [g.col, g.row] = [4, 3];
    turnOf(e, me);
    e.performBasicAttack(g.id, sure);
    expect(has(me, 'vanished')).toBe(false);
  });
});

describe('stronger, weaker and safer', () => {
  it('whoever protects a friend takes the damage instead', () => {
    const { e, me, pal, foes: [g] } = field([[4, 6]]);
    use(e, 'divine_protection_1', 4, 5);
    const paid = me.hp;
    turnOf(e, g);
    e.performBasicAttack(pal.id, sure);
    expect(pal.hp).toBe(100);
    expect(me.hp).toBeLessThan(paid);
  });
  it('a ward halves its own element only', () => {
    const { e, me, pal } = field([[9, 8]]);
    use(e, 'elemental_shield:fire', 4, 5);
    turnOf(e, me);
    pal.faction = 'enemy';
    use(e, 'blaze_1', 4, 5);
    const lost = 100 - pal.hp;
    expect(lost).toBe(data.skills.find((s) => s.id === 'blaze_1')!.power / 2);
  });
  it('the shell stops nearly everything until their next turn', () => {
    const { e, me, foes: [g] } = field([[4, 3]]);
    me.hp = 50;
    use(e, 'into_the_shell', 4, 4);
    expect(me.hp).toBe(60);
    turnOf(e, g);
    e.performBasicAttack(me.id, sure);
    expect(me.hp).toBeGreaterThanOrEqual(56);
    turnOf(e, me);
    expect(has(me, 'shelled')).toBe(false);
  });
});

describe('weapon skills', () => {
  it('follow the damage rule in the sheet: attack minus defense (12 on grass)', () => {
    const { e, foes: [g] } = field([[4, 3]]);
    e.performBasicAttack(g.id, sure);
    expect(g.hp).toBe(82);
  });
  it('Backstab only pays off with a friend on the other side', () => {
    for (const [friend, hp] of [[[10, 8], 82], [[4, 2], 68]] as const) {
      const { e, foes: [g] } = field([[4, 3]], { friend: [...friend] });
      use(e, 'backstab', 4, 3);
      expect(g.hp).toBe(hp);
    }
  });
  it('Trample pushes, into the water if there is any', () => {
    const { e, foes: [g] } = field([[4, 3]], { rows: GRASS.map((r, i) => (i === 2 ? r.replace(/G/g, 'W') : r)) });
    use(e, 'trample', 4, 3);
    expect([g.row, e.inWater(g)]).toEqual([2, true]);
  });
  it('Grappling Hook pulls two squares', () => {
    const { e, foes: [g] } = field([[4, 0]]);
    use(e, 'grappling_hook', 4, 0);
    expect(g.row).toBe(2);
  });
  it('Cleave, Thrash and Volley hit everyone they cover, and no friends', () => {
    const { e, pal, foes } = field([[3, 3], [4, 3], [5, 3]]);
    use(e, 'cleave', 4, 3);
    expect(foes.map((f) => f.hp)).toEqual([86, 86, 86]);
    expect(pal.hp).toBe(100);
  });
  it('Dive lands next to them, Shadow Strike behind them', () => {
    const { e, me } = field([[4, 1]]);
    use(e, 'dive', 4, 1);
    expect([me.col, me.row]).toEqual([4, 2]);
    const two = field([[4, 1]]);
    use(two.e, 'shadow_strike', 4, 1);
    expect([two.me.col, two.me.row]).toEqual([4, 0]);
  });
});

describe('the odd ones', () => {
  it('Resurrect brings a friend back with a quarter of their health, and they act again', () => {
    const { e, pal } = field([[9, 8]]);
    Object.assign(pal, { hp: 0, alive: false });
    use(e, 'resurrect', 4, 5);
    expect([pal.alive, pal.hp]).toEqual([true, 25]);
    turnOf(e, pal);
  });
  it('Sacrifice and Blood Pact never take the last point', () => {
    const { e, me, pal } = field([[9, 8]]);
    [me.hp, pal.hp] = [10, 20];
    use(e, 'sacrifice', 4, 5);
    expect([me.hp, pal.hp]).toEqual([1, 29]);
    me.mp = 0;
    use(e, 'blood_pact', 4, 4);
    expect([me.hp, me.mp]).toEqual([1, 40]);
  });
});

describe('passives', () => {
  /** Gives someone in the field passives, whoever they are. */
  const teach = (u: BattleUnitState, ...names: string[]) => { u.kit = { ...data.characters.find((c) => c.id === 'sylia')!.kit!, passives: names.map((name) => ({ name, level: 1 })) }; };
  /** Each roll in turn, then sure ones. */
  const dice = (...rolls: number[]) => () => rolls.shift() ?? 0.5;

  it('Riposte hits back at whoever missed, in the same scene', () => {
    const { e, me, foes: [g] } = field([[4, 3]]);
    teach(me, 'Riposte');
    turnOf(e, g);
    // Dodged, then a roll low enough to hit back.
    const scene = e.performBasicAttack(me.id, dice(0, 0))!;
    expect(scene.then?.map((b) => b.kind)).toEqual(['riposte']);
    expect([me.hp, g.hp < 100]).toEqual([100, true]);
  });
  it('anyone with an answer may throw a spell back when hit, but not when missed, out of reach or beaten', () => {
    const answer = { skillId: 'blaze_1', chance: 50 };
    const swing = (rolls: number[], hp = 100) => {
      const { e, me, foes: [g] } = field([[4, 3]]);
      Object.assign(g, { answer, hp });
      return { me, scene: e.performBasicAttack(g.id, dice(...rolls))! };
    };
    const { me, scene } = swing([0.5, 0.5, 0.5, 0.1]);
    expect(scene.then?.map((b) => [b.kind, b.on])).toEqual([['answer', me.id]]);
    expect(me.hp).toBeLessThan(100);
    expect(swing([0.5, 0.5, 0.5, 0.9]).scene.then).toBeUndefined();
    expect(swing([0, 0.1]).scene.then).toBeUndefined();
    expect(swing([0.5, 0.5, 0.5, 0.1], 1).scene.then).toBeUndefined();
  });
  it('Cheap Shot joins any friend within two squares, and nobody further away', () => {
    for (const [friend, joins] of [[[4, 1], true], [[4, 0], false]] as const) {
      const { e, pal, foes: [g] } = field([[4, 3]], { friend: [...friend] });
      teach(pal, 'Cheap Shot');
      // Hits, no crit, usual damage, then a lucky roll for the duelist.
      const scene = e.performBasicAttack(g.id, dice(0.5, 0.5, 0.5, 0))!;
      expect(Boolean(scene.then)).toBe(joins);
    }
  });
  it('Sand in the Eyes makes the attack miss', () => {
    const { e, me, foes: [g] } = field([[4, 3]]);
    teach(me, 'Sand in the Eyes');
    turnOf(e, g);
    expect(e.performBasicAttack(me.id, dice(0))!.strikes).toEqual([{ hit: false, crit: false, damage: 0, sand: true }]);
  });
  it('Paralyzing Crit takes one turn, but never two in a row', () => {
    const { e, me, foes: [g] } = field([[4, 3]]);
    teach(me, 'Paralyzing Crit');
    const crit = () => e.performBasicAttack(g.id, dice(0.5, 0));
    crit();
    expect(has(g, 'stunned')).toBe(true);
    turnOf(e, e.getUnit('thane')!);
    turnOf(e, me);
    crit();
    expect(has(g, 'stunned')).toBe(false);
  });
  it('Last Stand works once', () => {
    const { e, me, foes: [g] } = field([[4, 3]]);
    teach(me, 'Last Stand');
    turnOf(e, g);
    me.hp = 5;
    e.performBasicAttack(me.id, sure);
    expect(me.hp).toBe(1);
    e.performBasicAttack(me.id, sure);
    expect(me.alive).toBe(false);
  });
  it('change the numbers of a blow', () => {
    const lost = (names: string[], set: (x: ReturnType<typeof field>) => void = () => undefined) => {
      const x = field([[4, 3]]);
      teach(x.me, ...names);
      set(x);
      const before = x.foes[0].hp;
      x.e.performBasicAttack(x.foes[0].id, sure);
      return before - x.foes[0].hp;
    };
    const usual = lost([]);
    expect(lost(['Rage'], ({ me }) => { me.hp = 20; })).toBeGreaterThan(usual);
    expect(lost(['Blood Frenzy'], ({ foes }) => { foes[0].hp = 40; })).toBeGreaterThan(usual);
    expect(lost([], ({ pal }) => teach(pal, 'Inspiring Leader'))).toBeGreaterThan(usual);
    expect(lost(['Long Throw'], ({ foes }) => { foes[0].row = 2; })).toBeLessThan(usual);
    expect(lost([], ({ me, foes }) => { me.weapon = { kind: 'bow' }; teach(foes[0], 'Flight'); })).toBeGreaterThan(usual);
  });
  it('shrug things off', () => {
    const { e, me, foes: [a, b] } = field([[4, 3], [5, 4]]);
    teach(a, 'Living Armor', 'Immovable');
    teach(b, 'Unshakable');
    use(e, 'poison_1', 4, 3);
    me.mp = 100;
    use(e, 'confusion_1', 5, 4);
    use(e, 'trample', 4, 3);
    expect([a.conditions, b.conditions, a.row]).toEqual([[], [], 3]);
    const before = a.hp;
    use(e, 'blaze_1', 4, 3);
    expect(before - a.hp).toBe(skillPower('blaze_1') / 2);
  });
});
const skillPower = (id: string) => data.skills.find((s) => s.id === id)!.power;

describe('items', () => {
  const item = (id: string) => data.items.find((i) => i.id === id)!;
  const kael = data.characters.find((c) => c.id === 'amos')!;

  it('can be handed to a friend next to them, but not further away', () => {
    for (const [friend, works] of [[[4, 5], true], [[4, 7], false]] as const) {
      const { e, me, pal } = field([[9, 8]], { friend: [...friend] });
      pal.hp = 50;
      me.pack = ['herb'];
      expect(Boolean(e.performItem('herb', pal.id))).toBe(works);
      expect([pal.hp, me.pack.length]).toEqual(works ? [65, 0] : [50, 1]);
    }
  });
  it('do what the sheet says', () => {
    const { e, me, pal } = field([[9, 8]]);
    me.pack = ['might_seed', 'antidote', 'campfire_stew', 'homeward_bell'];
    e.performItem('might_seed');
    expect([me.stats.att, me.gains.att]).toEqual([32, 2]);
    me.conditions = [{ id: 'poisoned', left: null }];
    e.performItem('antidote');
    expect(me.conditions).toEqual([]);
    [me.hp, pal.hp] = [50, 50];
    e.performItem('campfire_stew');
    expect([me.hp, pal.hp]).toEqual([70, 70]);
    e.performItem('homeward_bell');
    expect(e.outcome).toBe('egressed');
  });
  it('worn, they change what someone can do', () => {
    let bag = createInitialEconomyState(data.items, [kael]);
    const wear = (id: string) => {
      bag = addItem(bag, item(id));
      bag = wearItem(bag, 'amos', item(id).kind as 'weapon' | 'ring', bag.inventory[bag.inventory.length - 1].instanceId);
      return buildForce(data.characters, createInitialRoster(toCandidates(data.characters)), bag, data.items).find((f) => f.id === 'amos')!;
    };
    expect(wear('traveler_ring').stats.mov).toBe(kael.stats.mov + 1);
    expect(wear('blood_ring').charms?.hurts).toBe(10);
    const { e, me, foes: [g] } = field([[4, 3]], { caster: { charms: wear('ember_staff').charms } as never });
    expect(me.skills).toContain('blaze_1:free');
    use(e, 'blaze_1:free', 4, 3);
    expect([g.hp < 100, me.mp]).toEqual([true, 100]);
    expect(e.performSkill('blaze_1:free', 4, 3).ok).toBe(false);
  });
  it('four places each, weapon and ring included', () => {
    let bag = createInitialEconomyState(data.items, [kael]);
    for (let i = 0; i < 5; i++) bag = addItem(bag, item('herb'));
    expect([packOf(bag, 'amos').length, roomFor(bag, 'amos')]).toEqual([3, 0]);
    bag = addItem(bag, item('power_ring'));
    bag = wearItem(bag, 'amos', 'ring', bag.inventory[bag.inventory.length - 1].instanceId);
    expect(packOf(bag, 'amos')).toHaveLength(2);
  });
});

describe('choosing a spell', () => {
  const chosen = (...ids: string[]) => {
    const { e } = field([[9, 8]]);
    return groupSpells(ids.map((id) => e.skillRegistry.get(id)!)).map((g) => g.steps.map((s) => s.id));
  };
  it('levels of one spell are picked together, and elements too', () => {
    expect(chosen('blaze_2', 'cleave', 'blaze_1')).toEqual([['blaze_1', 'blaze_2'], ['cleave']]);
    expect(chosen('elemental_shield:fire', 'elemental_shield:ice')).toHaveLength(1);
    expect(chosen('dragon_breath_1:fire', 'dragon_breath_1:ice', 'dragon_breath_2:fire')).toEqual([['dragon_breath_1:fire', 'dragon_breath_2:fire'], ['dragon_breath_1:ice']]);
  });
  it('no hero has more spells than squares', () => {
    for (const c of data.characters.filter((x) => x.kit)) {
      const { me, e } = field([[9, 8]], { caster: { kit: c.kit, level: 40, promoted: true } as never });
      expect(groupSpells(me.skills.map((id) => e.skillRegistry.get(id)!)).length).toBeLessThanOrEqual(4);
    }
  });
});

describe('who goes first', () => {
  it('is rolled once with speed added, and stays the same every round', () => {
    const { e, me, pal } = field([[8, 8]]);
    const rolled = (dice: number[]) => { let i = 0; e.rollInitiative(() => dice[i++]); return e.getUpcomingOrder().map((u) => u.id); };
    const [mine, pals] = [e.units.indexOf(me), e.units.indexOf(pal)];
    const dice = (a: number, b: number) => e.units.map((_, i) => (i === mine ? a : i === pals ? b : 0.5));
    expect(rolled(dice(0.9, 0.1))[0]).toBe(me.id);
    const order = rolled(dice(0.1, 0.9));
    expect([order[0], order[2]]).toEqual([pal.id, me.id]);
    for (let i = 0; i < 3; i++) e.endActiveTurn(sure);
    expect(e.getUpcomingOrder().map((u) => u.id)).toEqual(order);
    // Someone much faster beats any roll.
    pal.stats = { ...pal.stats, agi: 0 }; me.stats = { ...me.stats, agi: 12 };
    expect(rolled(dice(0, 0.99))[0]).toBe(me.id);
  });
});
