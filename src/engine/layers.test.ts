import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { useWorkbenchStore } from '../store/workbenchStore';
import { BattleEngine } from './battleEngine';
import { cutOut } from './ground';
import { codeAt, EMPTY, layDown, rowsOf, setOf, standUp, tileSets, topAt, topsOf } from './layers';
import { resizeMap } from './resize';
import { createTownState, isTownTileWalkable } from './townEngine';
import { TEST_MAP } from './testMap';

const real = loadValidatedGameData();
const map = TEST_MAP;
const data = { ...real, battleMaps: [map] };
const town = data.townMaps.find((t) => t.kind === 'town')!;
const standing = new Set(data.tiles.filter((t) => t.stands).map((t) => t.code));
const story = { flags: [], things: {} } as unknown as Parameters<typeof createTownState>[2];

describe('ground and what stands on it', () => {
  it('no map has a tree in its ground, or ground on its top layer', () => {
    for (const m of [...real.battleMaps, ...real.townMaps]) {
      expect(rowsOf(m).join('')).toSatisfy((s: string) => [...s].every((c) => !standing.has(c)));
      expect(topsOf(m).join('')).toSatisfy((s: string) => [...s].every((c) => c === EMPTY || standing.has(c)));
    }
  });

  it('a tree blocks the square, and the ground beneath is kept for drawing', () => {
    const engine = new BattleEngine(map, data.tiles, data.characters, data.disciplines, data.comboTitles, data.skills);
    expect(topAt(map, 0, 0)).toBe('T');
    expect(engine.getTileDefAt(0, 0)?.id).toBe('tree');
    expect(engine.getTileAt(0, 0)?.underTileId).toBe('grass');
    expect(engine.getTileAt(4, 2)?.underTileId).toBeUndefined();
    const t = createTownState({ ...town, things: [], topRows: topsOf(town).map((r, i) => (i === 7 ? `...${'T'}`.padEnd(town.cols, EMPTY) : r)) }, data.tiles, story);
    expect(isTownTileWalkable(t, 3, 7)).toBe(false);
    expect(isTownTileWalkable(t, 4, 7)).toBe(true);
    expect(t.topIds[7][3]).toBe('tree');
  });

  it('lifting a tile up and putting it back gives the same map', () => {
    const flat = { ground: ['GGC', 'GTC', 'WWW'], tops: ['...', '...', '...'] };
    const up = standUp(flat, 'T', data.tiles);
    expect(up).toEqual({ ground: ['GGC', 'GGC', 'WWW'], tops: ['...', '.T.', '...'] });
    expect(layDown(up, 'T')).toEqual(flat);
    expect(standUp(flat, 'T', data.tiles, 'C').ground[1]).toBe('GCC');
  });

  it('what stands on the ground moves along when the map grows', () => {
    const next = resizeMap(data, map.id, { left: 2, right: 0, top: 1, bottom: 0 }, 'G');
    if ('problem' in next) throw new Error(next.problem);
    const m = next.battleMaps!.find((x) => x.id === map.id)!;
    expect(topAt(m, 2, 1)).toBe('T');
    expect(topAt(m, 0, 0)).toBeUndefined();
  });

  it('cutting out leaves only the thing', () => {
    const grass = new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]);
    expect([...cutOut(new Uint8ClampedArray([1, 2, 3, 255, 9, 9, 9, 255]), grass)]).toEqual([0, 0, 0, 0, 9, 9, 9, 255]);
  });
});

describe('painting in the Workbench', () => {
  useWorkbenchStore.setState({ battleMaps: [map] });
  const now = () => useWorkbenchStore.getState();
  const here = () => now().battleMaps.find((m) => m.id === map.id)!;

  it('painting a tree keeps the ground, painting ground keeps the tree, erasing takes only the tree', () => {
    now().paintTile(map.id, 5, 4, 'T');
    expect([rowsOf(here())[4][5], codeAt(here(), 5, 4)]).toEqual(['G', 'T']);
    now().paintTile(map.id, 5, 4, 'A');
    expect([rowsOf(here())[4][5], codeAt(here(), 5, 4)]).toEqual(['A', 'T']);
    now().paintTile(map.id, 5, 4, EMPTY);
    expect(codeAt(here(), 5, 4)).toBe('A');
  });

  it('a new town keeps its trees off the ground', () => {
    const t = now().townMaps.find((x) => x.id === now().addTownMap('Test town', 'town')) ?? now().townMaps.at(-1)!;
    expect(rowsOf(t).join('')).not.toContain('T');
    expect(topAt(t, 0, 0)).toBe('T');
  });

  it('every tile is in a set, and renaming a set takes its tiles and maps along', () => {
    expect(tileSets(data.tiles)).toEqual(['Indoors', 'Outdoors', 'Village']);
    now().renameTileSet('Outdoors', 'Forest');
    expect(now().tiles.some((t) => setOf(t) === 'Outdoors')).toBe(false);
    expect(here().tileSet).toBe('Forest');
  });
});
