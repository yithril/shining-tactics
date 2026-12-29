import { describe, expect, it } from 'vitest';
import type { TileDef, TownMapDef, TownThing } from '../schemas/gameSchemas';
import { busyPicture } from './busy';
import { resizeMap } from './resize';
import { addFlag, createStoryState } from './storyEngine';
import { applyStoryToTown, createTownState, getFacedThing, getSolidAt, restingPlaces } from './townEngine';

const tile = (code: string, foot: number | null, more = {}) => ({ id: code, name: code, code, moveCosts: { foot, mounted: foot, flyer: foot, aquatic: null }, ...more }) as unknown as TileDef;
const tiles = [tile('f', 1), tile('a', null, { talkOver: true, stands: true })];
const thing = (id: string, col: number, row: number, more: Partial<TownThing> = {}): TownThing => ({ id, kind: 'object', name: id, col, row, ...more });
const map: TownMapDef = {
  id: 'room', name: 'Room', kind: 'hq', cols: 5, rows: 5,
  groundRows: Array(5).fill('fffff'),
  topRows: ['.....', '.....', '..a..', '.....', '.....'],
  things: [
    thing('crate', 0, 0, { goesWhen: 'brewing' }),
    thing('keg', 0, 0, { showsWhen: 'brewing' }),
    thing('rug', 1, 1, { flat: true }),
    thing('friar', 2, 1, { kind: 'person' }),
  ],
  lineup: [{ col: 1, row: 3 }],
  lounge: [{ col: 3, row: 3, heroId: 'amos' }],
  start: { col: 2, row: 3 },
  portals: [],
};
const fresh = createStoryState();

describe('a headquarters that changes with the story', () => {
  it('swaps things when a story moment happens', () => {
    const before = createTownState(map, tiles, fresh);
    expect(getSolidAt(before, 0, 0)?.id).toBe('crate');
    expect(getSolidAt(applyStoryToTown(before, map, addFlag(fresh, 'brewing')), 0, 0)?.id).toBe('keg');
  });

  it('lets a scene overrule the story moment', () => {
    const story = { ...addFlag(fresh, 'brewing'), things: { room: { keg: { hidden: true } } } };
    expect(getSolidAt(createTownState(map, tiles, story), 0, 0)).toBeUndefined();
  });

  it('lets people walk over what lies flat', () => {
    expect(getSolidAt(createTownState(map, tiles, fresh), 1, 1)).toBeUndefined();
  });

  it('lets the player speak across an altar', () => {
    expect(getFacedThing({ ...createTownState(map, tiles, fresh), playerCol: 2, playerRow: 3 }, 0, -1)?.id).toBe('friar');
  });

  it('moves a resting hero to their own corner once it exists, and keeps it free of others', () => {
    const lounge = [{ col: 0, row: 1, heroId: 'thane' }, { col: 0, row: 2 }, { col: 4, row: 4, heroId: 'thane', when: 'brewing' }];
    const at = (story: typeof fresh, ids: string[]) => restingPlaces(createTownState({ ...map, lounge }, tiles, story).lounge!, ids);
    expect(at(fresh, ['thane']).get('thane')).toMatchObject({ col: 0, row: 1 });
    const brewing = addFlag(fresh, 'brewing');
    expect(at(brewing, ['thane', 'kel']).get('thane')).toMatchObject({ col: 4, row: 4 });
    expect([...at(brewing, ['kel', 'grum', 'rook']).values()].some((s) => s.col === 4)).toBe(false);
  });

  it('lets heroes rest most of the time, at uneven moments, and leaves out the toast for someone alone', () => {
    const beer = { beat: 100, rest: 6000, alone: 5 };
    const seen = (alone: boolean) => Array.from({ length: 1000 }, (_, i) => busyPicture(i * 100, beer, 12, alone));
    const starts = seen(false).flatMap((p, i) => (p === 0 ? [i] : []));
    expect(starts.length).toBeGreaterThan(8);
    expect(seen(false).filter((p) => p === null).length).toBeGreaterThan(700);
    expect(new Set(starts.slice(1).map((s, i) => s - starts[i])).size).toBeGreaterThan(4);
    expect(seen(true).some((p) => p !== null && p < 5)).toBe(false);
    expect(seen(true)).toContain(5);
  });

  it('moves the places of the heroes along when the map grows', () => {
    const out = resizeMap({ battleMaps: [], townMaps: [map], worldMap: { cols: 0, rows: 0, rowsData: [], portals: [] } as never, storyLinks: [] }, 'room', { left: 1, right: 0, top: 2, bottom: 0 }, 'f');
    if ('problem' in out) throw new Error(out.problem);
    expect(out.townMaps![0].lineup).toEqual([{ col: 2, row: 5 }]);
    expect(out.townMaps![0].lounge).toEqual([{ col: 4, row: 5, heroId: 'amos' }]);
  });
});
