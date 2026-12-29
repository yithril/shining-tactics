import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import type { AIProfileDef, Skill } from '../schemas/gameSchemas';
import { dealOut, decideEnemyAction } from './ai';
import { BattleEngine, type BattleUnitState } from './battleEngine';
import { TEST_MAP } from './testMap';

const d = loadValidatedGameData();
const start = (map = TEST_MAP) => new BattleEngine(map, d.tiles, d.characters, d.disciplines, d.comboTitles, d.skills, false, undefined, d.aiProfiles, d.items);

describe('whom an enemy goes for', () => {
  /** A raider with three heroes in reach: the leader, a healer and a tough one with little health. */
  const setUp = () => {
    const e = start();
    const foe = e.getUnit('goblin_raider')!;
    const leader = e.units.find((u) => u.isLeader)!;
    const [healer, tough, near] = ['healer', 'tough', 'near'].map((id) => ({ ...leader, id, isLeader: false }));
    e.units.splice(0, e.units.length, foe, leader, healer, tough, near);
    for (const u of [leader, healer, tough, near]) Object.assign(u, { skills: [], hp: 10, stats: { ...u.stats, hp: 20, att: 5, def: 5 } });
    healer.skills = ['heal'];
    Object.assign(tough, { hp: 9, stats: { ...tough.stats, att: 30 } });
    [[foe, 10, 3], [near, 10, 4], [leader, 12, 3], [healer, 10, 1], [tough, 8, 3]].forEach(([u, col, row]) => Object.assign(u as object, { col, row }));
    const hits = (p: Partial<AIProfileDef>, luck = 1) => {
      foe.aiProfile = 'mine';
      const act = decideEnemyAction(foe, e.units, e.map, e.runtimeTiles, e.tileRegistry, e.skillRegistry, [{ id: 'mine', name: 'Mine', aggression: 100, healThresholdPct: 0, guardRadius: 0, description: '', ...p }], luck);
      return act.kind === 'attack' ? act.targetId : act.kind;
    };
    return { hits, leader, healer, tough, near };
  };

  it('follows its behaviour', () => {
    const { hits, leader, healer, tough, near } = setUp();
    near.hp = 4;
    expect([hits({}), hits({ goesFor: 'weakest' }), hits({ goesFor: 'healer' }), hits({ goesFor: 'closest' }), hits({ goesFor: 'toughest' }), hits({ goesFor: 'leader' })])
      .toEqual([near.id, near.id, healer.id, near.id, tough.id, leader.id]);
  });

  it('is sometimes drawn to a leader close by, but not to one far away', () => {
    const { hits, leader, healer } = setUp();
    const hunter = { goesFor: 'healer', leaderPull: 65 } as const;
    expect([hits(hunter, 0.1), hits(hunter, 0.9)]).toEqual([leader.id, healer.id]);
    Object.assign(leader, { col: 14, row: 3 });
    expect(hits(hunter, 0.1)).toBe(healer.id);
  });
});

describe('an enemy on guard', () => {
  it('joins the fight for good once hurt, or once enough friends have fallen', () => {
    const moves = (change: (e: BattleEngine) => void, joinsAfter?: number) => {
      const e = start();
      const boss = e.getUnit('boss_varn')!;
      change(e);
      const mine = { id: 'mine', name: 'Mine', aggression: 0, healThresholdPct: 0, guardRadius: 1, description: '', joinsAfter };
      boss.aiProfile = 'mine';
      const { moveTo } = decideEnemyAction(boss, e.units, e.map, e.runtimeTiles, e.tileRegistry, e.skillRegistry, [mine]);
      return moveTo.col !== boss.col || moveTo.row !== boss.row;
    };
    const hurt = (e: BattleEngine) => { e['lose'](e.getUnit('boss_varn')!, 1); e.getUnit('boss_varn')!.hp += 1; };
    const lost = (e: BattleEngine) => { e.getUnit('goblin_raider')!.alive = false; };
    expect([moves(() => undefined, 1), moves(hurt, 1), moves(lost, 1), moves(lost, 2), moves(hurt)]).toEqual([false, true, true, false, false]);
  });
});

describe('an enemy healer', () => {
  const act = (change: (friend: BattleUnitState, healer: BattleUnitState) => void) => {
    const e = start();
    const healer = e.getUnit('boss_varn')!;
    const friend = e.getUnit('goblin_raider')!;
    const hero = e.units.find((u) => u.isLeader)!;
    e.units.splice(0, e.units.length, healer, friend, hero);
    const map = { ...e.map, rows: 1, cols: 20 };
    const tiles = Array.from({ length: 20 }, () => ({ ...e.runtimeTiles[0], baseTileId: 'grass', currentTileId: 'grass' }));
    Object.assign(healer, { skills: ['heal'], mp: 10, row: 0, col: 19, aiProfile: 'mine', stats: { ...healer.stats, mov: 5 } });
    Object.assign(friend, { row: 0, col: 15, hp: friend.stats.hp });
    Object.assign(hero, { row: 0, col: 0 });
    change(friend, healer);
    const mine = { id: 'mine', name: 'Mine', aggression: 30, healThresholdPct: 100, guardRadius: 0, description: '' };
    return decideEnemyAction(healer, e.units, map, tiles, e.tileRegistry, e.skillRegistry, [mine]);
  };

  it('heals any hurt friend, walks to one too far away, keeps up with them otherwise, and fights once out of magic', () => {
    expect(act((f) => { f.hp -= 1; })).toMatchObject({ kind: 'skill', moveTo: { col: 18 }, aim: { col: 15 } });
    expect(act((f) => { f.hp -= 1; f.col = 8; })).toMatchObject({ kind: 'stay', moveTo: { col: 14 } });
    expect(act(() => undefined)).toMatchObject({ kind: 'stay', moveTo: { col: 17 } });
    expect(act((f, healer) => { f.hp -= 1; f.col = 18; healer.mp = 0; f.row = 5; })).toMatchObject({ kind: 'stay', moveTo: { col: 14 } });
  });
});

describe('an enemy with magic that hurts', () => {
  it('throws it from as far away as it reaches, walks closer when nobody is near, and hits by hand once out of magic', () => {
    const e = start();
    const mage = e.getUnit('goblin_raider')!;
    const hero = e.units.find((u) => u.isLeader)!;
    e.units.splice(0, e.units.length, mage, hero);
    const far = 3;
    const bolt: Skill = { id: 'bolt', name: 'Bolt', mpCost: 2, range: [1, far], shape: 'single', element: 'fire', power: 5, effects: ['damage'], description: '' };
    const skills = new Map([[bolt.id, bolt]]);
    const tiles = Array.from({ length: 30 }, () => ({ ...e.runtimeTiles[0], baseTileId: 'grass', currentTileId: 'grass' }));
    const mine = { id: 'mine', name: 'Mine', aggression: 100, healThresholdPct: 0, guardRadius: 0, description: '' };
    const act = (col: number, mp: number) => {
      Object.assign(mage, { skills: [bolt.id], mp, row: 0, col, aiProfile: 'mine', stats: { ...mage.stats, mov: 5 } });
      Object.assign(hero, { row: 0, col: 0 });
      return decideEnemyAction(mage, e.units, { ...e.map, rows: 1, cols: 30 }, tiles, e.tileRegistry, skills, [mine]);
    };
    expect(act(1, 50)).toMatchObject({ kind: 'skill', skillId: bolt.id, moveTo: { col: far }, aim: { col: 0 } });
    expect(act(20, 50)).toMatchObject({ kind: 'stay', moveTo: { col: 15 } });
    expect(act(3, 0)).toMatchObject({ kind: 'attack', moveTo: { col: 1 } });
  });
});

describe('strategies for a kind of enemy in one battle', () => {
  it('are shared out before any is used twice', () => {
    expect(dealOut(['a', 'b', 'c'], 3, Math.random).sort()).toEqual(['a', 'b', 'c']);
    expect(new Set(dealOut(['a', 'b'], 4, Math.random).slice(2)).size).toBe(2);
  });

  it('leave alone whoever has their own orders', () => {
    const raider = TEST_MAP.placements.find((p) => p.characterId === 'goblin_raider')!;
    const e = start({ ...TEST_MAP, strategies: { goblin_raider: ['hunt_healer'] }, placements: [raider, { ...raider, row: raider.row + 2, aiProfile: 'hunt_toughest' }] });
    e.rollInitiative();
    expect(e.units.filter((u) => u.characterId === 'goblin_raider').map((u) => u.aiProfile)).toEqual(['hunt_healer', 'hunt_toughest']);
  });
});
