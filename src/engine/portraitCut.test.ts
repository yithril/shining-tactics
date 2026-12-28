import { describe, expect, it } from 'vitest';
import { cutBehind, flatBehind } from './portraitCut';

const W = 12;
const BACK = [11, 99, 33];
/** A figure in the middle on a flat colour, reaching the bottom edge. */
const make = (figure: (x: number, y: number) => number[] | null, back = (_x: number, _y: number) => BACK) => {
  const px = new Uint8ClampedArray(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) px.set([...(x > 3 && x < 8 && y > 3 ? figure(x, y) ?? BACK : back(x, y)), 255], (y * W + x) * 4);
  return px;
};
const alpha = (px: ArrayLike<number>, x: number, y: number) => px[(y * W + x) * 4 + 3];

describe('cutting out a portrait', () => {
  it('clears what is behind and keeps the person', () => {
    const out = cutBehind(make(() => [200, 60, 60]), W, W, false)!;
    expect([alpha(out, 0, 0), alpha(out, 11, 11), alpha(out, 5, 6), alpha(out, 5, 11)]).toEqual([0, 0, 255, 255]);
  });
  it('clears gaps inside a painted picture, but keeps matching pixels in pixel art', () => {
    const px = make((x, y) => (x === 5 && y === 8 ? null : [200, 60, 60]));
    expect(alpha(cutBehind(px, W, W, true)!, 5, 8)).toBe(0);
    expect(alpha(cutBehind(px, W, W, false)!, 5, 8)).toBe(255);
  });
  it('takes the green out of a mixed edge', () => {
    const out = cutBehind(make((x) => (x === 4 ? [80, 92, 41] : [200, 60, 60])), W, W, true)!;
    const i = (6 * W + 4) * 4;
    expect(out[i] - out[i + 1]).toBeGreaterThan(-5);
    expect(out[i + 3]).toBeLessThan(255);
  });
  it('leaves a picture with a real scene behind it alone', () => {
    const px = make(() => [200, 60, 60], (x, y) => [x * 20, y * 20, (x * y * 7) % 255]);
    expect(flatBehind(px, W, W)).toBeNull();
    expect(cutBehind(px, W, W, true)).toBeNull();
  });
});
