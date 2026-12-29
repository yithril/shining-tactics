import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { guessEdge } from './edges';
import { paintGround, SQUARE, standingOn } from './terrain';

const { tiles } = loadValidatedGameData();
const px = new Uint8ClampedArray(SQUARE * SQUARE * 4).fill(255);
const bare = (rows: string[]) => rows.map((r) => '.'.repeat(r.length));

describe('ground that draws its own edges', () => {
  it('shows every square as what it is in its middle, also a single pond or a thin road', () => {
    const rows = ['GGGGGG', 'GWGGGG', 'GGGRRR', 'GGGRGG', 'WWGRGG'];
    const g = paintGround(rows, bare(rows), tiles, () => px)!;
    const middle = (c: number, r: number) => g.data[((r * SQUARE + 40) * g.w + c * SQUARE + 32) * 4 + 3];
    expect([g.base[1][1], g.base[4][0]]).toEqual(['W', 'W']);
    // Water is the moving tile below, so the picture on top stays open there.
    expect(middle(1, 1)).toBeLessThan(255);
    expect(middle(0, 0)).toBeLessThan(255);
  });
  it('leaves floors and walls alone', () => {
    expect(paintGround(['SSS', 'HHH'], bare(['SSS', 'HHH']), tiles, () => px)).toBeNull();
  });
  it('stands everything on the map once, and only adds trees around squares with trees', () => {
    const tops = ['....', '.E..', '...X'];
    expect(standingOn(tops, tiles).map((s) => s.code)).toEqual(['E', 'X']);
    const wood = standingOn(['TT..', 'TT..', '....', '....'], tiles.map((t) => (t.code === 'T' ? { ...t, forest: true } : t)));
    expect(wood.length).toBeGreaterThan(4);
    expect(wood.every((s) => s.x < 2.2 && s.y < 2.2)).toBe(true);
    expect(wood.map((s) => s.y)).toEqual(wood.map((s) => s.y).sort((a, b) => a - b));
  });
  it('guesses from the name', () => {
    expect([guessEdge('Mossy cobblestone path'), guessEdge('Deep water'), guessEdge('Snow'), guessEdge('Wood floor')]).toEqual([2, 1, 3, undefined]);
  });
});
