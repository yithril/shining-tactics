import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import type { Skill } from '../schemas/gameSchemas';
import { BattleEngine } from './battleEngine';
import { buildPreviewCutscene } from './cutscenePreview';
import { TEST_MAP } from './testMap';

const data = loadValidatedGameData();
/** Toren at the left end of one row, with a goblin and maybe Lyra further along it. */
function row(ground: string, foe: number, over: Partial<Skill> & { id: string }, lyra?: number) {
  const skills = [...data.skills.filter((s) => s.id !== over.id), { ...(data.skills.find((s) => s.id === over.id) ?? data.skills.find((s) => s.id === 'frost_bolt')!), ...over }];
  const hero = (id: string) => ({ ...data.characters.find((c) => c.id === id)!, isLeader: id === 'toren' });
  const map = { ...TEST_MAP, rows: 1, cols: ground.length, rowsData: [ground], topRows: undefined, landmarks: [], exitSquare: undefined, win: { kind: 'all' as const }, startSquares: [0, ...(lyra === undefined ? [] : [lyra])].map((col) => ({ col, row: 0 })), placements: [{ characterId: 'goblin_raider', col: foe, row: 0 }] };
  const e = new BattleEngine(map, data.tiles, data.characters, data.disciplines, data.comboTitles, skills, false, [hero('toren'), ...(lyra === undefined ? [] : [hero('lyra')])]);
  while (e.activeUnitId !== 'toren') e.endActiveTurn();
  const goblin = e.units.find((u) => u.faction === 'enemy')!;
  goblin.hp = goblin.stats.hp = 50;
  e.getUnit('toren')!.mp = 50;
  return { e, goblin, toren: e.getUnit('toren')! };
}

describe('spells that do several things', () => {
  it('hurts and slows in one cast, shown as one scene', () => {
    const { e, goblin } = row('GGGGG', 2, { id: 'mix', effects: ['damage', 'apply_slow'], power: 8 });
    const res = e.performSkill('mix', 2, 0);
    expect([goblin.hp, goblin.agiMod]).toEqual([42, -3]);
    expect(res.cutscene).toMatchObject({ targets: [{ hpBefore: 50, hp: 42, note: '-8 SLOWER', line: 'Goblin Raider takes 8 damage. Goblin Raider slows down!' }] });
  });

  it('hurts foes and heals friends in the same line, and freezes the water between them', () => {
    const { e, goblin } = row('GGWGG', 3, { id: 'mix', effects: ['damage', 'heal', 'transform_tile'], power: 5 }, 1);
    const lyra = e.getUnit('lyra')!;
    lyra.hp = 2;
    e.performSkill('mix', 1, 0);
    expect([goblin.hp, lyra.hp, e.getTileAt(2, 0)!.currentTileId]).toEqual([45, 7, 'frozen_ice']);
  });

  it('a spell can say how long the ground stays changed', () => {
    for (const [groundTurns, turns] of [[undefined, 3], [5, 5]] as const) {
      const { e } = row('GWWGG', 4, { id: 'frost_bolt', groundTurns });
      e.performSkill('frost_bolt', 1, 0);
      expect(e.getTileAt(1, 0)!.remainingTurns).toBe(turns);
    }
  });

  it('a spell that hurts has no target when only water is in reach, and never aims at plain grass', () => {
    const over = { id: 'mix', effects: ['damage', 'transform_tile'] as Skill['effects'], shape: 'single' as const, element: 'ice' as const, range: [1, 3] as [number, number] };
    const far = row('GWGGGGG', 6, over).e;
    expect([far.getLockOnTargets('mix'), far.usefulAims('mix')]).toEqual([[], []]);
    const near = row('GWGGGGG', 3, over).e;
    expect(near.getLockOnTargets('mix')[0]).toEqual({ col: 3, row: 0 });
    expect(near.usefulAims('mix').map((p) => p.col)).toEqual([1, 3]);
  });

  it('a spell that only changes the ground can be aimed and cast', () => {
    const { e, goblin } = row('GWGGG', 3, { id: 'mix', effects: ['transform_tile'], power: 9 });
    expect(e.getLockOnTargets('mix')).toEqual([{ col: 1, row: 0 }]);
    expect(e.performSkill('mix', 1, 0).cutscene).toMatchObject({ targets: [], message: 'The ground changes!' });
    expect(goblin.hp).toBe(50);
  });

  it('a kind spell on an empty square still reaches its caster', () => {
    const { e, toren } = row('GGGGG', 4, { id: 'mix', effects: ['heal', 'apply_haste'], shape: 'single', range: [0, 3], power: 5 });
    toren.hp = 1;
    e.performSkill('mix', 2, 0);
    expect([toren.hp, toren.agiMod, toren.exp]).toEqual([6, 4, 16]);
  });

  it('previews every mix without a battle', () => {
    const [a, b] = [data.characters[0], data.characters.find((c) => c.faction === 'enemy')!];
    const show = (effects: Skill['effects']) => buildPreviewCutscene(a, b, 'x', 'hit', new Map([['x', { ...data.skills[1], id: 'x', effects, power: 4 }]]));
    expect(show(['damage', 'apply_slow'])).toMatchObject({ targets: [{ note: '-4 SLOWER' }] });
    expect(show(['heal', 'apply_haste'])).toMatchObject({ targets: [{ note: '+4 FASTER' }] });
    expect(show(['transform_tile'])).toMatchObject({ targets: [] });
  });
});

describe('Fire Bolt and Rock Slide', () => {
  it('Fire Bolt hurts a monster on ice and drops it in the water', () => {
    const { e, goblin } = row('GGWGG', 2, { id: 'fire_bolt' });
    e.runtimeTiles[2] = { ...e.runtimeTiles[2], currentTileId: 'frozen_ice', remainingTurns: 3 };
    e.performSkill('fire_bolt', 2, 0);
    expect([goblin.hp, goblin.alive, e.inWater(goblin)]).toEqual([40, true, true]);
    expect(e.takeNews().map((n) => n.text)).toEqual(['Goblin Raider falls into the water!']);
  });

  it('Rock Slide bridges a pit, which can then be crossed until it gives way', () => {
    const { e } = row('GPPGG', 4, { id: 'rock_slide' });
    expect(e.getReachableForActive().has('3,0')).toBe(false);
    e.performSkill('rock_slide', 1, 0);
    expect(e.getReachableForActive().has('3,0')).toBe(true);
    for (let i = 0; i < 3; i++) while (!e.endActiveTurn().newTurn);
    expect(e.getTileAt(1, 0)!.currentTileId).toBe('pit');
  });

  it('can be aimed at the ground even with someone else in reach', () => {
    const { e } = row('GPPGG', 3, { id: 'rock_slide' });
    expect(e.getLockOnTargets('rock_slide').length).toBeGreaterThan(0);
  });
});
