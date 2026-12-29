import type { Ward } from '../engine/conditions';
import type { ElementType } from '../schemas/gameSchemas';
import { tortoise } from './signs';
import { at2, many, type Pen, TURN } from './spellFx';

/** Shields and wards that stay on someone for as long as they last, on the map and in fights. */
const WHITE = 0xffffff;
export const ELEMENT_TINT: Partial<Record<ElementType, number>> = { fire: 0xff7a30, ice: 0x74d4ff, lightning: 0xffe45c, shadow: 0xb06cff };
const NO_ELEMENT = [0xff7a30, 0x74d4ff, 0xffe45c, 0xb06cff];

/** Letters of an old alphabet, each a few strokes in a square from -1 to 1. */
const RUNES: number[][][] = [
  [[0, -1, 0, 1], [0, -0.9, 0.7, -0.3], [0, -0.3, 0.7, 0.3]],
  [[-0.5, 1, -0.5, -1], [-0.5, -1, 0.5, -0.2], [0.5, -0.2, 0.5, 1]],
  [[0, -1, 0, 1], [0, -0.5, 0.7, 0], [0.7, 0, 0, 0.5]],
  [[-0.6, -1, 0.6, 1], [0.6, -1, -0.6, 1]],
  [[0, -1, 0, 1], [0, -1, -0.7, -0.3], [0, -1, 0.7, -0.3]],
  [[-0.5, -1, -0.5, 1], [0.5, -1, 0.5, 1], [-0.5, -0.4, 0.5, 0.4]],
  [[0, -1, 0.6, 0], [0.6, 0, 0, 1], [0, 1, -0.6, 0], [-0.6, 0, 0, -1]],
  [[0.5, -1, -0.5, 0], [-0.5, 0, 0.5, 1]],
];

/** A band of runes turning round someone. Call once for the half in front and once for the half behind. */
export function runeBand(g: Pen, front: boolean, at: { x: number; y: number }, r: number, how: { count: number; turn: number; size: number; tint: number | readonly number[]; alpha: number; tilt?: number; flat?: number }) {
  const { count, turn, size, alpha, tilt = 0, flat = 0.3 } = how;
  const spot = (a: number) => at2(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * flat + Math.cos(a) * r * tilt);
  const tintOf = (i: number) => (typeof how.tint === 'number' ? how.tint : how.tint[i % how.tint.length]);
  const half = front ? 0 : Math.PI;
  g.lineStyle(Math.max(0.8, size * 0.14), tintOf(0), alpha * 0.45);
  for (const dy of [-1.5, 1.5]) g.strokePoints(many(17, (i) => { const p = spot(half + (i / 16) * Math.PI); return at2(p.x, p.y + dy * size); }));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TURN + turn;
    if (Math.sin(a) > 0 !== front) continue;
    const p = spot(a);
    // Seen from the side they are narrow.
    const wide = size * Math.max(0.25, Math.abs(Math.sin(a)));
    // Small ones on the map are all colour, so that the element can still be told.
    for (const [fat, tint, k] of size > 5 ? [[0.62, tintOf(i), 0.6], [0.24, WHITE, 1]] : [[0.95, 0x10142a, 0.8], [0.42, tintOf(i), 1]]) {
      g.lineStyle(Math.max(1, size * fat), tint, alpha * k * (front ? 1 : 0.7));
      for (const [x1, y1, x2, y2] of RUNES[i % RUNES.length]) g.lineBetween(p.x + x1 * wide, p.y + y1 * size, p.x + x2 * wide, p.y + y2 * size);
    }
  }
}

function shell(g: Pen, r: number, tint: number, clock: number, alpha: number) {
  const beat = 0.85 + Math.sin(clock * 2.4) * 0.15;
  g.fillStyle(tint, 0.13 * alpha).fillCircle(0, 0, r);
  // Six-sided plates light up one after another as a gleam runs across.
  const cell = r * 0.235;
  const gleam = ((clock * 0.45) % 1) * 4 - 2;
  for (let row = -4; row <= 4; row++) for (let col = -4; col <= 4; col++) {
    const [x, y] = [(col + (row % 2 ? 0.5 : 0)) * cell * 1.8, row * cell * 1.55];
    if (Math.hypot(x, y) > r - cell * 0.8) continue;
    const lit = Math.max(0, 1 - Math.abs((x + y) / r - gleam) * 3);
    const six = many(6, (i) => at2(x + Math.cos((i / 6) * TURN + 0.524) * cell, y + Math.sin((i / 6) * TURN + 0.524) * cell));
    if (lit) g.fillStyle(WHITE, 0.4 * lit * alpha).fillPoints(six, true);
    g.lineStyle(Math.max(0.5, r * 0.018), tint, (0.32 + lit * 0.5) * alpha).strokePoints(six, true);
  }
  g.lineStyle(Math.max(1.2, r * 0.05), tint, 0.85 * beat * alpha).strokeCircle(0, 0, r).lineStyle(Math.max(0.7, r * 0.02), WHITE, 0.8 * beat * alpha).strokeCircle(0, 0, r * 0.96);
}

/** Draws everything that guards someone around the middle of their own picture. `r` is how far it reaches, `clock` is in seconds. */
export function drawWards(back: Pen, front: Pen, wards: readonly Ward[], r: number, clock: number, alpha = 1) {
  back.clear();
  front.clear();
  if (!alpha) return;
  const middle = { x: 0, y: 0 };
  for (const w of wards) {
    if (w.id === 'shielded') shell(front, r, 0x7fb2ff, clock, alpha);
    if (w.id === 'shelled') tortoise(front, 0, 0, r * 0.95, alpha, 0.34);
    if (w.id === 'iced') for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TURN + clock * 1.1;
      const g = Math.sin(a) > 0 ? front : back;
      const [x, y, h] = [Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.34 + Math.sin(clock * 2 + i) * r * 0.05, r * (0.3 + (i % 3) * 0.07)];
      const gem = (k: number) => [at2(x, y - h * k), at2(x + h * 0.36 * k, y - h * 0.25 * k), at2(x + h * 0.27 * k, y + h * 0.6 * k), at2(x, y + h * k), at2(x - h * 0.27 * k, y + h * 0.6 * k), at2(x - h * 0.36 * k, y - h * 0.25 * k)];
      g.fillStyle(0x1f5fa8, alpha).fillPoints(gem(1.18), true).fillStyle(0x74d4ff, alpha).fillPoints(gem(0.92), true).fillStyle(0xe8fbff, alpha).fillTriangle(x, y - h * 0.8, x - h * 0.2, y, x, y + h * 0.5);
    }
    if (w.id === 'warded') {
      const tint = ELEMENT_TINT[w.element ?? 'none'] ?? NO_ELEMENT;
      front.fillStyle(typeof tint === 'number' ? tint : WHITE, 0.07 * alpha).fillCircle(0, 0, r);
      for (const [g, near] of [[back, false], [front, true]] as const) {
        if (r < 30) { runeBand(g, near, { x: 0, y: r * 0.15 }, r, { count: 7, turn: clock * 0.9, size: 4, tint, alpha }); continue; }
        runeBand(g, near, middle, r, { count: 9, turn: clock * 0.9, size: r * 0.15, tint, alpha, tilt: 0.32 });
        runeBand(g, near, middle, r, { count: 9, turn: -clock * 0.9, size: r * 0.15, tint, alpha, tilt: -0.32 });
      }
    }
    if (w.id === 'protected') {
      const y = -r * 0.98 + Math.sin(clock * 2) * r * 0.04;
      front.lineStyle(Math.max(2, r * 0.09), 0xffb52e, 0.55 * alpha).strokeEllipse(0, y, r * 0.8, r * 0.24).lineStyle(Math.max(1, r * 0.035), 0xfff3b8, alpha).strokeEllipse(0, y, r * 0.8, r * 0.24);
      back.fillStyle(0xffe59a, (0.16 + Math.sin(clock * 2) * 0.05) * alpha).fillCircle(0, 0, r);
    }
  }
}
