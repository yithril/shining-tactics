import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { BattleEngine } from './battleEngine';
import { buildForce } from './force';
import { GameSession } from './gameSession';
import { canRecruitMember, dismissMember } from './roster';

const data = loadValidatedGameData();
/** A strip of ground with Kael, Lyra and Toren on the left and a goblin wherever it is wanted. */
function strip(row: string, foeCol: number, heroes: number[] = [0], tiles = data.tiles) {
  const map = { ...data.battleMaps[0], rows: 1, cols: row.length, rowsData: [row], topRows: undefined, landmarks: [], exitSquare: undefined, win: { kind: 'all' as const }, startSquares: heroes.map((col) => ({ col, row: 0 })), placements: [{ characterId: 'goblin_raider', col: foeCol, row: 0 }] };
  return new BattleEngine(map, tiles, data.characters, data.disciplines, data.comboTitles, data.skills);
}
/** Ground that is only there for `turns` more rounds. */
const lay = (e: BattleEngine, col: number, tile: string, turns: number) => {
  e.runtimeTiles[col] = { ...e.runtimeTiles[col], currentTileId: tile, remainingTurns: turns };
};
const endRound = (e: BattleEngine) => { while (!e.endActiveTurn().newTurn && e.outcome === 'ongoing'); };
const turnOf = (e: BattleEngine, id: string) => { while (e.activeUnitId !== id) e.endActiveTurn(); };

describe('when the ground gives way', () => {
  it('drops someone into the water unhurt, and climbing out takes their whole turn', () => {
    const e = strip('GWWWGGGGGG', 9, [1]);
    lay(e, 1, 'frozen_ice', 1);
    const kael = e.getUnit('kael')!;
    turnOf(e, 'kael');
    expect(e.aboutToGive(kael)).toBe('water');
    endRound(e);
    expect([kael.col, kael.hp, kael.alive, e.inWater(kael)]).toEqual([1, kael.stats.hp, true, true]);
    expect(e.takeNews().map((n) => n.text)).toEqual(['The ice melts!', 'Kael falls into the water!']);
    turnOf(e, 'kael');
    expect(e.isClimbingOut()).toBe(true);
    // Two squares at most, and no running on from the shore.
    expect([...e.getStoppableFromTurnOrigin().keys()].sort()).toEqual(['0,0', '1,0', '2,0', '3,0']);
    kael.hp -= 5;
    expect(e.performHerb()).toBeNull();
    expect(e.performBasicAttack(e.units[1].id)).toBeNull();
    expect(e.stepActiveUnitTo(0, 0)).toBe(true);
    // Still wet: reaching land does not give the turn back.
    expect(e.performHerb()).toBeNull();
    endRound(e);
    turnOf(e, 'kael');
    expect(e.isClimbingOut()).toBe(false);
  });

  it('does not trouble flyers and swimmers', () => {
    for (const mv of ['flyer', 'aquatic'] as const) {
      const e = strip('GWWGGGGGG', 8, [1]);
      lay(e, 1, 'frozen_ice', 1);
      e.getUnit('kael')!.movementClass = mv;
      endRound(e);
      expect([e.inWater(e.getUnit('kael')!), e.takeNews().map((n) => n.text)]).toEqual([false, ['The ice melts!']]);
    }
  });

  it('monsters climb out too', () => {
    const e = strip('GGGGGWWWWG', 6);
    turnOf(e, e.units[1].id);
    e.stepEnemyAI();
    expect(e.units[1].col).toBe(4);
    expect(e.getUnit('kael')!.hp).toBe(e.getUnit('kael')!.stats.hp);
  });

  it('a hole defeats a monster, and pays its gold but no experience', () => {
    const e = strip('GGGGPG', 4);
    lay(e, 4, 'bridge', 1);
    endRound(e);
    expect([e.units[1].alive, e.units[1].fell, e.goldFound, e.getUnit('kael')!.exp]).toEqual([false, true, e.units[1].gold, 0]);
    expect(e.outcome).toBe('victory');
  });

  it('losing the leader down a hole loses the battle, and flyers stay up', () => {
    const e = strip('PGGGG', 4);
    lay(e, 0, 'bridge', 1);
    endRound(e);
    expect(e.outcome).toBe('defeat');
    const f = strip('PGGGG', 4);
    lay(f, 0, 'bridge', 1);
    f.getUnit('kael')!.movementClass = 'flyer';
    endRound(f);
    expect(f.outcome).toBe('ongoing');
  });

  it('a spell that takes the ground away pays its caster', () => {
    const tiles = data.tiles.map((t) => (t.id === 'bridge' ? { ...t, transforms: { ice: { into: 'pit', durationTurns: null } } } : t));
    const e = strip('GGGBG', 3, [4, 0, 1], tiles);
    const mage = e.units.find((u) => u.skills.includes('frost_bolt'))!;
    const foe = e.units.find((u) => u.faction === 'enemy')!;
    foe.hp = foe.stats.hp = 99;
    turnOf(e, mage.id);
    const at = Math.abs(mage.col - 3) <= 4;
    expect(at).toBe(true);
    expect(e.performSkill('frost_bolt', 3, 0).ok).toBe(true);
    expect([foe.alive, foe.fell, e.goldFound]).toEqual([false, true, foe.gold]);
    expect(mage.exp).toBeGreaterThan(0);
  });
});

describe('the fallen', () => {
  const lostLyra = () => {
    const g = new GameSession(data, { testing: true });
    g.startAt('ch1_frozen_bridge');
    while (g.playing) g.advance();
    g.battle!.getUnit('lyra')!.alive = false;
    g.battle!.outcome = 'egressed';
    g.battleOver();
    while (g.playing) g.advance();
    return g;
  };

  it('keep their place in the Force but stay out of battle, also after saving', () => {
    const g = lostLyra();
    expect([g.roster.fallen, g.roster.activeIds.includes('lyra')]).toEqual([['lyra'], true]);
    expect(buildForce(data.characters, g.roster, g.economy).map((f) => f.id)).toEqual(['kael', 'toren']);
    const again = new GameSession(data, { testing: true });
    again.load(JSON.parse(JSON.stringify(g.toSave())));
    expect(again.roster.fallen).toEqual(['lyra']);
    // Saves from before anyone could fall.
    const old = g.toSave();
    delete (old.roster as Partial<typeof old.roster>).fallen;
    again.load(old);
    expect(again.roster.fallen).toEqual([]);
  });

  it('can be left behind, but not brought along again until they are raised', () => {
    const { state } = dismissMember(lostLyra().roster, 'lyra');
    expect(state.activeIds).not.toContain('lyra');
    expect(canRecruitMember(state, 'lyra').ok).toBe(false);
    expect(canRecruitMember({ ...state, fallen: [] }, 'lyra').ok).toBe(true);
  });

  it.each([['oakhaven_town', 'priest_aldous'], ['oakhaven_hq', 'hq_priest']])('a priest in %s brings them back for gold', (mapId, who) => {
    const g = lostLyra();
    g.visitMap(mapId);
    while (g.playing) g.advance();
    const ask = () => {
      const priest = (g.town ?? g.hall)!.things.find((t) => t.id === who)!;
      g.interact(priest, priest);
      for (let i = 0; g.overlay && g.overlay.kind !== 'ask' && i < 20; i++) g.advance();
    };
    g.economy = { ...g.economy, gold: 9 };
    ask();
    expect(g.overlay).toMatchObject({ kind: 'ask', answers: ['Lyra: 10 gold', 'Not now'] });
    g.answer(0);
    expect(g.overlay).toMatchObject({ kind: 'say' });
    while (g.playing) g.advance();
    expect([g.roster.fallen, g.economy.gold]).toEqual([['lyra'], 9]);
    g.economy = { ...g.economy, gold: 25 };
    ask();
    g.answer(1);
    expect([g.playing, g.economy.gold]).toEqual([false, 25]);
    ask();
    g.answer(0);
    while (g.playing) g.advance();
    expect([g.roster.fallen, g.economy.gold]).toEqual([[], 15]);
    // Nobody left to bring back: they only talk.
    ask();
    expect(g.playing).toBe(false);
  });

  it('a priest shows a few at a time when many are down', () => {
    const g = lostLyra();
    g.roster = { ...g.roster, fallen: ['lyra', 'toren', 'bram', 'fen'] };
    g.visitMap('oakhaven_hq');
    const priest = g.hall!.things.find((t) => t.id === 'hq_priest')!;
    g.interact(priest, priest);
    while (g.overlay?.kind === 'say') g.advance();
    g.answer(3);
    expect(g.overlay).toMatchObject({ answers: ['Fen: 10 gold', 'Someone else', 'Not now'] });
    g.answer(2);
    expect(g.playing).toBe(false);
  });

  it('losing the leader is game over and costs half the gold, and the leader never stays down', () => {
    const g = new GameSession(data, { testing: true });
    g.startAt('ch1_frozen_bridge');
    while (g.playing) g.advance();
    g.economy = { ...g.economy, gold: 101 };
    g.battle!.getUnit('kael')!.alive = false;
    g.battle!.outcome = 'defeat';
    g.battleOver();
    expect(g.overlay).toEqual({ kind: 'title', text: 'Game over' });
    g.advance();
    expect(g.overlay).toMatchObject({ text: 'You lost 50 gold.' });
    while (g.playing) g.advance();
    expect([g.view, g.economy.gold, g.roster.fallen]).toEqual(['town', 51, []]);
  });
});
