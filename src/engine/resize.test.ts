import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { TownMapDefSchema, BattleMapSchema } from '../schemas/gameSchemas';
import { mainTile, resizeMap, type Maps } from './resize';
import { TEST_MAP } from './testMap';

const none = { left: 0, right: 0, top: 0, bottom: 0 };
const ok = (r: ReturnType<typeof resizeMap>) => { if ('problem' in r) throw new Error(r.problem); return r as Maps; };

describe('making a map bigger or smaller', () => {
  it('moves everyone along when squares are added on the left and top', () => {
    const d = loadValidatedGameData();
    const cove = d.townMaps.find((t) => t.id === 'mermaid_cove')!;
    const next = ok(resizeMap(d, cove.id, { ...none, left: 3, top: 2 }, 'A'));
    const after = next.townMaps.find((t) => t.id === cove.id)!;
    expect(TownMapDefSchema.safeParse(after).success).toBe(true);
    expect([after.cols, after.rows]).toEqual([cove.cols + 3, cove.rows + 2]);
    expect(after.groundRows).toHaveLength(after.rows);
    expect(after.groundRows.every((r) => r.length === after.cols)).toBe(true);
    expect(after.groundRows[2].slice(3)).toBe(cove.groundRows[0]);
    expect(after.things[0].col).toBe(cove.things[0].col + 3);
    expect(after.start.row).toBe(cove.start.row + 2);
    const [was, now] = [d, next].map((x) => x.storyLinks.find((l) => l.id === 'cave_enter')!);
    expect([now.col, now.row]).toEqual([was.col! + 3, was.row! + 2]);
    // The way back in from other maps still leads to the same spot.
    const doors = (m: Maps) => [...m.townMaps, m.worldMap].flatMap((t) => t.portals).filter((p) => p.targetMapId === cove.id && (p.targetCol || p.targetRow));
    doors(d).forEach((p, i) => expect(doors(next)[i].targetCol).toBe(p.targetCol + 3));
  });
  it('makes battles bigger, and leaves other maps alone', () => {
    const d = { ...loadValidatedGameData(), battleMaps: [TEST_MAP] };
    const map = TEST_MAP;
    const next = ok(resizeMap(d, map.id, { ...none, right: 5, bottom: 4 }, 'G'));
    const after = next.battleMaps[0];
    expect(BattleMapSchema.safeParse(after).success).toBe(true);
    expect(after.placements).toEqual(map.placements);
    expect(after.rowsData[0].endsWith('GGGGG')).toBe(true);
    expect(next.townMaps).toEqual(d.townMaps);
    expect(ok(resizeMap(next, map.id, { ...none, right: -5, bottom: -4 }, 'G')).battleMaps).toEqual(d.battleMaps);
  });
  it('will not cut anyone off', () => {
    const d = loadValidatedGameData();
    const map = { ...TEST_MAP, placements: [{ characterId: 'boss_varn', col: 14, row: 4 }] };
    expect(resizeMap({ ...d, battleMaps: [map] }, map.id, { ...none, right: -1 }, 'G')).toEqual({ problem: 'An enemy is in the way. Move it first.' });
    expect(resizeMap(d, map.id, { ...none, right: 60 }, 'G')).toHaveProperty('problem');
  });
  it('knows the tile a map uses most', () => {
    expect(mainTile(['TTTT', 'TGGA'], (c) => c !== 'T')).toBe('G');
  });
});
