import { describe, expect, it } from 'vitest';
import { evenness, sidesAgree } from './pictureChecks';
import { countFigures } from './tidySheet';

type Dot = [number, number, number, number, number];
/** Boxes of x, y, width, height and brightness. */
const paint = (w: number, h: number, boxes: Dot[]) => {
  const px = new Uint8ClampedArray(w * h * 4);
  for (const [x, y, bw, bh, v] of boxes) for (let j = y; j < y + bh; j++) for (let i = x; i < x + bw; i++) px.set([v, v, v, 255], (j * w + i) * 4);
  return px;
};
const face = (eyeA: number, eyeB: number): Dot[] => [[10, 4, 20, 30, 200], [eyeA, 9, 3, 3, 10], [eyeB, 9, 3, 3, 10]];

describe('checking pictures', () => {
  it('scores a straight face above a turned one', () => {
    const straight = evenness(paint(40, 40, face(13, 24)), 40, 40);
    expect(straight).toBeGreaterThan(0.99);
    expect(evenness(paint(40, 40, face(20, 27)), 40, 40)).toBeLessThan(straight);
    expect(evenness(new Uint8ClampedArray(40 * 40 * 4), 40, 40)).toBe(0);
  });
  it('notices a side view facing the wrong way', () => {
    const side = (n: number, flip: boolean): Dot[] => [[n * 32 + 8, 36, 16, 24, 200], [n * 32 + (flip ? 8 : 18), 39, 6, 8, 10]];
    expect(sidesAgree(paint(96, 96, [...side(0, false), ...side(1, false), ...side(2, false)]), 32)).toBe(true);
    expect(sidesAgree(paint(96, 96, [...side(0, false), ...side(1, false), ...side(2, true)]), 32)).toBe(false);
  });
  it('counts whole figures and ignores specks', () => {
    expect(countFigures(paint(64, 64, [[4, 4, 12, 24, 9], [36, 4, 12, 24, 9], [4, 40, 1, 1, 9]]), 64, 64, 32)).toBe(2);
  });
});
