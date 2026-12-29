import { describe, expect, it } from 'vitest';
import type { TileDef, TownMapDef } from '../schemas/gameSchemas';
import { pieceAt, readHouses, roofBetween } from './houses';
import { resizeMap } from './resize';
import { lift, press } from './stamps';
import { createStoryState } from './storyEngine';
import { createTownState, getFacedThing, tryMoveOrPushInTown, wanderStep } from './townEngine';

const tile = (code: string, foot: number | null, more: Partial<TileDef> = {}): TileDef => ({
  id: `t_${code}`, name: code, code, defBonusPct: 0, moveCosts: { foot, mounted: foot, flyer: foot, aquatic: null }, transforms: {}, revertHazard: 'none',
  palette: { base: '#000000', accent: '#000000', highlight: '#000000' }, ...more,
});
const TILES = [
  tile('g', 1), tile('f', 1), tile('i', null),
  tile('w', null, { stands: true, joins: 'row' }), tile('c', null, { stands: true, joins: 'row', talkOver: true }),
  tile('r', 1, { roof: true, joins: 'block' }), tile('d', 1, { roof: true }), tile('o', 1, { roof: true }),
];
/** Two houses. The door of the left one is at 2,3; there is a window at 1,3. */
const map = (things: TownMapDef['things'] = []): TownMapDef => ({
  id: 'm', name: 'm', kind: 'town', cols: 8, rows: 5,
  groundRows: ['iiigiiig', 'fffgfffg', 'fffgfffg', 'gfggggfg', 'gggggggg'],
  topRows: ['........', 'cc......', '........', 'w.w.ww.w', '........'],
  roofRows: ['rrr.rrr.', 'rrr.rrr.', 'rrr.rrr.', 'od....d.', '........'],
  things, start: { col: 1, row: 4 }, portals: [],
});
const at = (col: number, row: number, things: TownMapDef['things'] = []) => ({ ...createTownState(map(things), TILES, createStoryState()), playerCol: col, playerRow: row });
const person = (col: number, row: number, more = {}) => ({ id: 'p', kind: 'person', name: 'p', col, row, ...more }) as unknown as TownMapDef['things'][number];

describe('houses', () => {
  it('tells buildings apart, and leaves windows on the wall', () => {
    const h = readHouses(map().topRows!, map().roofRows, TILES);
    expect(h.roofs.map((g) => g.length)).toEqual([10, 10]);
    expect(h.fixed.map((c) => [c.col, c.row])).toEqual([[0, 3]]);
  });

  it('picks corners, edges and the middle', () => {
    expect(pieceAt('block', (x, y) => x > 0 || y > 0)).toEqual({ x: 0, y: 0 });
    expect(pieceAt('block', () => true)).toEqual({ x: 1, y: 1 });
    expect(pieceAt('row', (x) => x < 0)).toEqual({ x: 2, y: 0 });
  });

  it('lets people in and out by the door only', () => {
    const step = (c: number, r: number, dx: number, dy: number) => tryMoveOrPushInTown(at(c, r), dx, dy).moved;
    expect(step(1, 4, 0, -1)).toBe(true);
    expect(step(1, 3, 0, -1)).toBe(true);
    expect(step(2, 2, 1, 0)).toBe(false);
    expect(step(3, 2, -1, 0)).toBe(false);
    expect(roofBetween(map().roofRows, TILES, { col: 0, row: 2 }, { col: 1, row: 2 })).toBe(false);
  });

  it('talks across a counter but not through a wall', () => {
    expect(getFacedThing(at(0, 2, [person(0, 0)]), 0, -1)?.id).toBe('p');
    expect(getFacedThing(at(3, 2, [person(2, 2)]), -1, 0)).toBeUndefined();
  });

  it('keeps wanderers inside and out of doorways', () => {
    const s = at(6, 4, [person(1, 2, { wander: 3 })]);
    for (let n = 0; n < 1; n += 0.1) { const to = wanderStep(s, 'p', () => n); expect(to && [to.col, to.row]).not.toEqual([1, 3]); }
    const edge = at(6, 4, [person(2, 2, { wander: 3 })]);
    for (let n = 0; n < 1; n += 0.1) expect(wanderStep(edge, 'p', () => n)?.col).not.toBe(3);
  });

  it('copies a whole house with its roof, and clears the roof where a stamp has none', () => {
    const m = map();
    const layers = { ground: m.groundRows, tops: m.topRows!, roofs: m.roofRows! };
    const house = lift(layers, { col: 0, row: 0, cols: 3, rows: 4 });
    expect(house.roofs).toEqual(['rrr', 'rrr', 'rrr', 'od.']);
    const bare = { ground: layers.ground, tops: layers.tops, roofs: layers.roofs.map(() => '........') };
    expect(press(bare, house, 4, 0).roofs![0]).toBe('....rrr.');
    expect(press(layers, { ground: ['g'], tops: ['.'] }, 0, 0).roofs![0]).toBe('.rr.rrr.');
  });

  it('moves the roofs along when the map grows', () => {
    const out = resizeMap({ battleMaps: [], townMaps: [map()], worldMap: { cols: 0, rows: 0, rowsData: [], portals: [] } as never, storyLinks: [] }, 'm', { left: 1, right: 0, top: 1, bottom: 0 }, 'g');
    if ('problem' in out) throw new Error(out.problem);
    expect(out.townMaps![0].roofRows!.slice(0, 2)).toEqual(['.........', '.rrr.rrr.']);
  });
});
