import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { useWorkbenchStore } from '../store/workbenchStore';
import { heroesAt, playOnce, sumUp, verdict } from './difficulty';
import { BattleEngine } from './battleEngine';
import { boxOf, lift, press } from './stamps';
import { copyTalk, firstStock, READY } from './villagers';

const data = loadValidatedGameData();
const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };

describe('stamps', () => {
  const map = { ground: ['GGGG', 'GUUG', 'GSDG'], tops: ['....', '.T..', '....'] };
  it('lifts both layers and puts them down again', () => {
    const piece = lift(map, boxOf({ col: 2, row: 2 }, { col: 1, row: 1 }));
    expect(piece).toEqual({ ground: ['UU', 'SD'], tops: ['T.', '..'] });
    expect(press({ ground: ['GGG', 'GGG'], tops: ['FFF', '...'] }, piece, 1, 0)).toEqual({ ground: ['GUU', 'GSD'], tops: ['FT.', '...'] });
  });
  it('leaves out what hangs over the edge', () => {
    expect(press({ ground: ['GG'], tops: ['..'] }, { ground: ['UU', 'SD'], tops: ['..', '..'] }, 1, 0)).toEqual({ ground: ['GU'], tops: ['..'] });
  });
  it('the ones that come with the game use tiles that exist', () => {
    const codes = new Set(['.', ...data.tiles.map((t) => t.code)]);
    for (const x of data.stamps) for (const c of [...x.ground, ...x.tops].join('')) expect(codes.has(c)).toBe(true);
  });
  it('keep a tile from being deleted, and follow it between layers', () => {
    const s = useWorkbenchStore.getState();
    const id = s.addTileDef('Hedge');
    const { code } = useWorkbenchStore.getState().tiles.find((t) => t.id === id)!;
    const stamp = s.addStamp({ name: 'Hedge row', ground: [`G${code}`], tops: ['..'] });
    s.deleteTileDef(id);
    expect(useWorkbenchStore.getState().tiles.some((t) => t.id === id)).toBe(true);
    s.setTileStands(id, true);
    expect(useWorkbenchStore.getState().stamps.find((x) => x.id === stamp)).toMatchObject({ ground: ['GG'], tops: [`.${code}`] });
  });
});

describe('villagers', () => {
  it('come ready with something to say, and shopkeepers with something to sell', () => {
    expect(READY.every((v) => v.says && v.artWords)).toBe(true);
    expect(firstStock(data.items).length).toBeGreaterThan(0);
  });
  it('copy what someone says, spoken by the copy', () => {
    const town = data.townMaps.find((t) => t.id === 'oakhaven_town')!;
    const from = town.things.find((t) => data.storyLinks.some((l) => l.when === 'talk' && l.target === t.id))!;
    const out = copyTalk(data.storyLinks, from, { id: 'twin', mapId: 'elsewhere' });
    expect(out.length).toBeGreaterThan(0);
    expect(JSON.stringify(out)).not.toContain(`"${from.id}"`);
    expect(out.every((l) => l.mapId === 'elsewhere' && l.target === 'twin' && !('id' in l))).toBe(true);
  });
});

describe('how hard a battle is', () => {
  const map = data.battleMaps[0];
  const ids = data.characters.filter((c) => c.faction === 'player' && (c.isLeader || c.joins === 'start')).map((c) => c.id);
  const wins = (level: number) => sumUp(Array.from({ length: 12 }, (_, i) => playOnce(data, map, heroesAt(data, ids, level), seeded(i * 77 + 5))));
  it('gets easier as the heroes get stronger, and always ends', () => {
    const [weak, strong] = [wins(1), wins(10)];
    expect(strong.won).toBeGreaterThanOrEqual(weak.won);
    expect(strong.won).toBeGreaterThan(9);
    expect([weak.tooLong, strong.tooLong]).toEqual([0, 0]);
  });
  it('notices a battle nobody can win', () => {
    const boss = map.placements.find((p) => data.characters.find((c) => c.id === p.characterId)?.isBoss)!;
    const crowd = { ...map, placements: [0, 1, 2, 3, 4, 5, 6].map((row) => ({ ...boss, col: 10, row })) };
    const how = sumUp(Array.from({ length: 6 }, (_, i) => playOnce(data, crowd, heroesAt(data, ids, 1), seeded(i + 9))));
    expect([how.won < 3, how.harmsMost, Boolean(how.fallsMost)]).toEqual([true, boss.characterId, true]);
  });
  it('raises heroes by what their class usually gains', () => {
    const [one, ten] = [heroesAt(data, ids, 1), heroesAt(data, ids, 10)];
    expect(ten[0].level).toBe(10);
    expect(ten[0].stats.hp).toBeGreaterThan(one[0].stats.hp);
  });
  it('puts it in words', () => {
    expect([20, 14, 6, 1, 0].map((won) => verdict({ won, played: 20 }))).toEqual(['Easy', 'About right', 'Hard', 'Very hard', 'Too hard']);
  });
});

describe('free herbs', () => {
  it('gives each hero as many as the Workbench says', () => {
    const d = loadValidatedGameData();
    const left = (n?: number) => new BattleEngine(d.battleMaps[0], d.tiles, d.characters, d.disciplines, d.comboTitles, d.skills, false, undefined, d.aiProfiles, d.items, n).units.map((u) => [u.faction, u.herbsLeft]);
    expect(left(0).every(([, n]) => n === 0)).toBe(true);
    expect(left().filter(([f]) => f === 'player').every(([, n]) => n === 2)).toBe(true);
  });

  it('are one thing together with the Healing Herbs in the bag, and are used first', () => {
    const d = loadValidatedGameData();
    const e = new BattleEngine(d.battleMaps[0], d.tiles, d.characters, d.disciplines, d.comboTitles, d.skills, false, undefined, d.aiProfiles, d.items, 1);
    const hero = e.units.find((u) => u.faction === 'player')!;
    e.activeUnitId = hero.id;
    e.bag = ['healing_herb'];
    const shown = () => e.bagChoices().map((c) => [c.item.name, c.count]);
    expect(shown()).toEqual([['Healing Herb', 2]]);
    hero.hp = 1;
    expect(e.performItem('healing_herb')).toMatchObject({ actionName: 'Healing Herb' });
    expect([shown(), e.bag]).toEqual([[['Healing Herb', 1]], ['healing_herb']]);
    hero.hp = 1;
    e.performItem('healing_herb');
    expect([shown(), e.bag, hero.hp]).toEqual([[], [], Math.min(hero.stats.hp, 11)]);
  });
});
