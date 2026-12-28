import { describe, expect, it } from 'vitest';
import { tidySheet } from './tidySheet';

const CELL = 20;
function sheet(boxes: Array<[number, number, number, number]>) {
  const px = new Uint8ClampedArray(CELL * 2 * CELL * 2 * 4);
  boxes.forEach(([x, y, w, h], n) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px.set([n + 1, 0, 0, 255], (j * CELL * 2 + i) * 4); });
  return px;
}
const box = (px: Uint8ClampedArray, n: number) => {
  const at = [...Array(CELL * 2 * CELL * 2).keys()].filter((i) => px[i * 4] === n && px[i * 4 + 3]);
  const [xs, ys] = [at.map((i) => i % (CELL * 2)), at.map((i) => Math.floor(i / (CELL * 2)))];
  return at.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), at.length] : null;
};
const tidy = (px: Uint8ClampedArray) => tidySheet(px, CELL * 2, CELL * 2, CELL, 18);

describe('tidying a sheet', () => {
  it('lifts figures whose feet hang into the square below, keeping every pixel', () => {
    const out = tidy(sheet([[5, 10, 6, 13], [25, 8, 6, 15], [5, 28, 6, 8]]));
    expect(box(out, 1)).toEqual([5, 6, 10, 18, 78]);
    expect(box(out, 2)).toEqual([25, 4, 30, 18, 90]);
    expect(box(out, 3)).toEqual([5, 31, 10, 38, 48]);
  });
  it('keeps a jump higher than the others in its row', () => {
    const out = tidy(sheet([[5, 6, 6, 12], [25, 2, 6, 12]]));
    expect(box(out, 1)![3] - box(out, 2)![3]).toBe(4);
  });
  it('keeps loose bits that sit close, and drops far specks', () => {
    const out = tidy(sheet([[5, 5, 6, 13], [13, 8, 2, 2], [36, 37, 1, 1]]));
    expect(box(out, 2)![4]).toBe(4);
    expect(box(out, 3)).toBeNull();
  });
  it('leaves the sheet alone when figures touch', () => {
    const px = sheet([[2, 5, 36, 10]]);
    expect(tidy(px)).toBe(px);
  });
});
