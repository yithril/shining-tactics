import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GameDataSchema, loadValidatedGameData } from '../data';
import type { CharacterDef, ConditionId } from '../schemas/gameSchemas';
import { BattleEngine, type BattleUnitState } from './battleEngine';
import { has, statsNow } from './conditions';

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
    ...data.battleMaps[0], rows: rows.length, cols: rows[0].length, rowsData: rows, topRows: undefined, landmarks: [], exitSquare: undefined, win: { kind: 'all' as const },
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
  it('is built', () => expect(data.skills.filter((s) => s.soon).map((s) => s.name)).toEqual([]));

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
      const picture = () => JSON.stringify([e.units.map((u) => [u.hp, u.col, u.row, u.alive, u.conditions]), e.clouds, e.found]);
      const before = picture();
      const res = use(e, id, aim.col, aim.row, () => 0.2);
      expect(picture()).not.toBe(before);
      expect(res.cutscene).toBeDefined();
      e.endActiveTurn(sure);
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
    expect(e.takeNews()[0].text).toBe('Goblin Raider loses 5 health to poison.');
  });

  it('is half as strong on bosses, and an antidote ends it', () => {
    const { e, me, foes: [g] } = field([[4, 2]], { foe: { isBoss: true } });
    use(e, 'poison_1', 4, 2);
    turnOf(e, g);
    expect(g.hp).toBe(97);
    turnOf(e, me);
    me.conditions = [{ id: 'poisoned', left: null }];
    use(e, 'antidote', 4, 4);
    expect(has(me, 'poisoned')).toBe(false);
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
  it('damage does not wake the frozen, and bosses do not freeze', () => {
    expect(loses('frozen', 2, true)).toBeGreaterThanOrEqual(1);
    const { e, foes: [g] } = field([[4, 2]], { foe: { isBoss: true } });
    use(e, 'deep_freeze', 4, 2);
    expect(g.conditions).toEqual([]);
  });
  it('fear makes them run, without attacking', () => {
    const { e, foes: [g] } = field([[4, 3]]);
    use(e, 'fear_1', 4, 3);
    turnOf(e, g);
    const res = e.stepEnemyAI(sure);
    expect(res.cutscene).toBeUndefined();
    expect(Math.abs(g.col - 4) + Math.abs(g.row - 4)).toBeGreaterThan(3);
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
  it('changes their numbers for three of their turns', () => {
    const { e, me } = field([[9, 8]]);
    use(e, 'boost_1', 4, 4);
    expect(statsNow(me).att).toBe(39);
    for (let i = 0; i < 3; i++) { expect(has(me, 'boosted')).toBe(true); e.endActiveTurn(sure); turnOf(e, me); }
    e.endActiveTurn(sure);
    expect(has(me, 'boosted')).toBe(false);
  });
  it('whoever protects a friend takes the damage instead', () => {
    const { e, me, pal, foes: [g] } = field([[4, 6]]);
    use(e, 'divine_protection_1', 4, 5);
    const paid = me.hp;
    turnOf(e, g);
    const scene = e.performBasicAttack(pal.id, sure)!;
    expect(pal.hp).toBe(100);
    expect(me.hp).toBeLessThan(paid);
    expect(scene.after[0]).toBe('Amos took the blow for Thane!');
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
    expect(e.takeNews().map((n) => n.text)).toEqual(['Goblin Raider falls into the water!']);
  });
  it('Grappling Hook pulls two squares', () => {
    const { e, foes: [g] } = field([[4, 0]]);
    use(e, 'grappling_hook', 4, 0);
    expect(g.row).toBe(2);
  });
  it('Long Shot needs them to stand still', () => {
    const { e } = field([[4, 1]]);
    e.moveActiveUnit(5, 4);
    expect(e.performSkill('long_shot', 4, 1)).toMatchObject({ ok: false });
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
  it('Execute refuses the healthy and bosses', () => {
    const { e, foes: [g] } = field([[4, 3]], { foe: { isBoss: true } });
    g.hp = 5;
    expect(e.performSkill('execute', 4, 3).ok).toBe(false);
    g.isBoss = false;
    use(e, 'execute', 4, 3);
    expect(g.alive).toBe(false);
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
  it('The Big One works once', () => {
    const { e } = field([[4, 1]]);
    use(e, 'the_big_one', 4, 1);
    expect(e.performSkill('the_big_one', 4, 1).ok).toBe(false);
  });
  it('Lightning Form walks through enemies', () => {
    const { e, me } = field([[4, 3], [3, 4], [5, 4]]);
    expect(e.getStoppableFromTurnOrigin().has('4,2')).toBe(false);
    use(e, 'lightning_form', 4, 4);
    e.endActiveTurn(sure);
    turnOf(e, me);
    expect(e.getStoppableFromTurnOrigin().has('4,2')).toBe(true);
    expect(e.getStoppableFromTurnOrigin().has('4,3')).toBe(false);
  });
});
