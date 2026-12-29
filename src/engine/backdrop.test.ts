import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { BACKDROP, backdropWords, fightPlace, paintBackdrop, placePicture } from './backdrop';
import { backdropRequest } from './heroArt';
import { resizeMap } from './resize';
import { picturesNeeded } from './uses';
import { TEST_MAP } from './testMap';

const data = loadValidatedGameData();
const bridge = TEST_MAP;
const cave = { ...TEST_MAP, cols: 5, rows: 5, rowsData: ['MMMMM', 'MAAAM', 'MAAAM', 'MAAAM', 'MMMMM'], topRows: undefined };
const tile = (id: string) => data.tiles.find((t) => t.id === id)!;
const landmark = (id: string, col: number, row: number, reach: number, assetId?: string) => ({ id, name: id, col, row, reach, assetId });

describe('where a fight is seen', () => {
  it('uses the ground under the one being attacked', () => {
    expect(fightPlace(bridge, data.tiles, { col: 5, row: 3 }, { col: 6, row: 3 }).tile?.id).toBe('bridge');
    expect(fightPlace(bridge, data.tiles, { col: 6, row: 3 }, { col: 5, row: 3 }).tile?.id).toBe('road');
  });

  it('follows ground that changed, such as frozen water', () => {
    expect(fightPlace(bridge, data.tiles, { col: 6, row: 1 }, { col: 7, row: 1 }, () => tile('frozen_ice')).tile?.id).toBe('frozen_ice');
  });

  it('shows the ground, not the tree that stands on it', () => {
    expect(fightPlace(bridge, data.tiles, { col: 1, row: 0 }, { col: 0, row: 0 }).tile?.id).toBe('grass');
  });

  it('shows a landmark when either fighter is close, and the most exact one of several', () => {
    const map = { ...bridge, landmarks: [landmark('everywhere', 0, 0, 99, 'sky'), landmark('tower', 10, 2, 2, 'tower_pic')] };
    const at = (a: number, b: number) => placePicture(fightPlace(map, data.tiles, { col: a, row: 2 }, { col: b, row: 2 }));
    expect(at(8, 4)).toBe('tower_pic');
    expect(at(3, 12)).toBe('tower_pic');
    expect(at(3, 4)).toBe('sky');
  });

  it('knows a cave from open country, and a hall from both', () => {
    const at = { col: 2, row: 2 };
    expect(fightPlace(bridge, data.tiles, at, at).around).toBe('open');
    expect(fightPlace(cave, data.tiles, at, at)).toMatchObject({ around: 'cave', rock: { id: 'mountain' } });
    expect(fightPlace(bridge, data.tiles, at, at, () => tile('hall_floor')).around).toBe('walls');
  });

  it('a landmark without a picture falls back to the tile', () => {
    const tiles = data.tiles.map((t) => (t.id === 'grass' ? { ...t, fightAssetId: 'meadow' } : t));
    expect(placePicture(fightPlace({ ...bridge, landmarks: [landmark('new', 0, 1, 2)] }, tiles, { col: 1, row: 1 }, { col: 0, row: 1 }))).toBe('meadow');
  });
});

it('fills every pixel of the simple scenes', () => {
  const ground = { w: 2, h: 2, pixels: new Uint8ClampedArray([10, 200, 10, 255, 20, 180, 20, 255, 10, 200, 10, 255, 20, 180, 20, 255]) };
  for (const around of ['open', 'walls', 'cave'] as const) {
    const out = paintBackdrop(ground, around, tile('grass').palette);
    expect(out).toHaveLength(BACKDROP.w * BACKDROP.h * 4);
    expect(out.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
  }
});

it('asks for a background within PixelLab limits, with room for the fighters', () => {
  const pic = { base64: 'x', w: 480, h: 270 };
  const { body } = backdropRequest(data.gameStyle, 'A ruined tower. '.repeat(20), { layout: pic, ground: pic });
  expect((body.description as string).length).toBeLessThan(4000);
  expect((body.reference_images as Array<{ usage_description: string }>).every((r) => r.usage_description.length <= 500)).toBe(true);
  expect(backdropWords('A tower.')).toContain('No people');
});

it('moves landmarks with the map, and counts their pictures as used', () => {
  const map = { ...bridge, landmarks: [landmark('tower', 10, 2, 2, 'tower_pic')] };
  const d = { ...data, battleMaps: [map] };
  const next = resizeMap(d, map.id, { left: 2, right: 0, top: 1, bottom: 0 }, 'G');
  expect('battleMaps' in next && next.battleMaps![0].landmarks![0]).toMatchObject({ col: 12, row: 3 });
  expect(picturesNeeded(d).some((p) => p.id === 'tower_pic')).toBe(true);
});
