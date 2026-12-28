import { describe, expect, it } from 'vitest';
import { CLEAR, GROUND, edgeMask, edgesAt, guessEdge, LINE, paintEdge } from './edges';

const ranks = new Map([['G', 3], ['R', 2], ['W', 1]]);

describe('edges that draw themselves', () => {
  it('lets the higher ground grow over the lower one, never the other way', () => {
    const rows = ['GGG', 'GWR', 'GGG'];
    expect(edgesAt(rows, ranks, 1, 1)).toEqual([{ code: 'R', bits: 2 }, { code: 'G', bits: 1 | 4 | 8 }]);
    expect(edgesAt(rows, ranks, 0, 1)).toEqual([]);
    expect(edgesAt(rows, ranks, 2, 1)).toEqual([{ code: 'G', bits: 1 | 4 }]);
  });
  it('fills in a corner only when neither side beside it is higher', () => {
    expect(edgesAt(['GWW', 'WWW', 'WWW'], ranks, 1, 1)).toEqual([{ code: 'G', bits: 128 }]);
  });
  it('leaves tiles with straight edges alone, and the edge of the map', () => {
    expect(edgesAt(['BBB', 'BWB', 'BBB'], ranks, 1, 1)).toEqual([]);
    expect(edgesAt(['W'], ranks, 0, 0)).toEqual([]);
  });
  it('lines up from one square to the next', () => {
    const [a, size] = [edgeMask(1, 64), 64];
    const depth = (x: number) => { let y = 0; while (a[y * size + x] === GROUND || a[y * size + x] === LINE) y++; return y; };
    expect(Math.abs(depth(0) - depth(size - 1))).toBeLessThanOrEqual(2);
    expect(depth(30)).toBeGreaterThan(2);
    expect(a[40 * size + 30]).toBe(CLEAR);
  });
  it('shows the higher ground, and leaves the rest see-through', () => {
    const over = new Uint8ClampedArray([10, 20, 30, 255, 10, 20, 30, 255]);
    expect([...paintEdge(new Uint8Array([GROUND, CLEAR]), over)]).toEqual([10, 20, 30, 255, 0, 0, 0, 0]);
  });
  it('guesses from the name', () => {
    expect([guessEdge('Mossy cobblestone path'), guessEdge('Deep water'), guessEdge('Snow'), guessEdge('Wood floor')]).toEqual([2, 1, 3, undefined]);
  });
});
