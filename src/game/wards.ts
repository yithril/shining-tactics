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

const mix = (a: number, b: number, k: number) => [16, 8, 0].reduce((sum, s) => sum | (Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k) << s), 0);
type V3 = [x: number, y: number, z: number];
const unit = ([x, y, z]: V3): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
/** Where the light comes from: above, to the left, and from us. */
const SUN = unit([-0.55, 0.65, 0.55]);
/** Six-sided plates spread over a ball: the middle of each, and its corners. */
const plates = (rows: number, around: number) => many(rows, (row) => {
  const up = ((row + 0.5) / rows - 0.5) * Math.PI;
  const n = Math.max(3, Math.round(around * Math.cos(up)));
  const size = (Math.PI / rows) * 0.62;
  return many(n, (i) => {
    const a = ((i + (row % 2) / 2) / n) * TURN;
    const [e, u]: V3[] = [[Math.cos(a), 0, -Math.sin(a)], [-Math.sin(up) * Math.sin(a), Math.cos(up), -Math.sin(up) * Math.cos(a)]];
    const mid: V3 = [Math.cos(up) * Math.sin(a), Math.sin(up), Math.cos(up) * Math.cos(a)];
    const corner = (k: number) => { const [c, s] = [Math.cos((k / 6) * TURN + 0.524) * size, Math.sin((k / 6) * TURN + 0.524) * size]; return unit([mid[0] + e[0] * c + u[0] * s, mid[1] + e[1] * c + u[1] * s, mid[2] + e[2] * c + u[2] * s]); };
    return { mid, corners: many(6, corner) };
  });
}).flat();
const [FINE, COARSE] = [plates(8, 16), plates(5, 9)];

/**
 * A ball of glassy plates that turns round someone: the far side is seen through it, the near side shines.
 * `shut` tells how far each plate has come in, by its height from -1 (bottom) to 1.
 */
export function orb(back: Pen, front: Pen, at: { x: number; y: number }, r: number, tint: number, clock: number, alpha: number, shut: (height: number) => number = () => 1) {
  const [c, s, tc, ts] = [Math.cos(clock * 0.5), Math.sin(clock * 0.5), Math.cos(0.32), Math.sin(0.32)];
  // It turns, and we look down on it a little.
  const turned = ([x, y, z]: V3): V3 => { const [x1, z1] = [x * c + z * s, z * c - x * s]; return [x1, y * tc - z1 * ts, z1 * tc + y * ts]; };
  const [deep, pale] = [mix(tint, 0x0a1850, 0.6), mix(tint, WHITE, 0.65)];
  const whole = shut(1);
  const gleam = ((clock * 0.4) % 1) * 4 - 2;
  // The far wall and the light it throws on the ground.
  back.fillStyle(deep, 0.3 * alpha * whole).fillCircle(at.x, at.y, r).fillStyle(tint, 0.25 * alpha * whole).fillEllipse(at.x, at.y + r * 0.9, r * 1.7, r * 0.34);
  for (const p of r < 30 ? COARSE : FINE) {
    const k = shut(p.mid[1]);
    if (!k) continue;
    const mid = turned(p.mid);
    const near = mid[2] > 0;
    const far = 1 + (1 - k) * 1.1;
    const points = (small: number) => p.corners.map((q) => { const v = turned(q); return at2(at.x + (mid[0] + (v[0] - mid[0]) * small) * r * far, at.y - (mid[1] + (v[1] - mid[1]) * small) * r * far); });
    const lit = Math.max(0, mid[0] * SUN[0] + mid[1] * SUN[1] + mid[2] * SUN[2]);
    const a = alpha * k;
    if (!near) { back.lineStyle(Math.max(0.5, r * 0.012), deep, 0.75 * a).strokePoints(points(0.9), true); continue; }
    // Glass is clear where we look straight through it and thick toward the edge.
    const edge = 1 - mid[2];
    const flash = Math.max(0, 1 - Math.abs(mid[0] - mid[1] - gleam) * 3);
    front.fillStyle(mix(deep, pale, Math.min(1, lit * 0.95 + flash * 0.5)), Math.min(0.8, 0.07 + edge * 0.36 + lit ** 3 * 0.17 + flash * 0.25) * a).fillPoints(points(0.93), true);
    front.lineStyle(Math.max(0.5, r * 0.016), mix(tint, WHITE, lit * 0.8), (0.28 + lit * 0.45 + flash * 0.3) * a).strokePoints(points(0.93), true);
  }
  if (!whole) return;
  const a = alpha * whole;
  // The edge: dark underneath, bright where the light falls.
  const rim = (from: number, long: number, inside: number, wide: number, color: number, solid: number) => front.fillStyle(color, solid * a).fillPoints([...many(25, (i) => { const q = from + (i / 24) * long; return at2(at.x + Math.cos(q) * r, at.y + Math.sin(q) * r); }), ...many(25, (i) => { const u = 1 - i / 24; const q = from + u * long; const d = r * (inside - wide * Math.sin(u * Math.PI)); return at2(at.x + Math.cos(q) * d, at.y + Math.sin(q) * d); })], true);
  rim(-0.35, Math.PI * 1.05, 1, 0.2, deep, 0.42);
  rim(Math.PI * 0.72, Math.PI * 1.05, 1, 0.1, pale, 0.5);
  front.lineStyle(Math.max(1, r * 0.03), tint, 0.9 * a).strokeCircle(at.x, at.y, r);
  // The window of light that every shiny ball has, and its small echo on the other side.
  const shine = (x: number, y: number, w: number, h: number, turn: number, solid: number) => front.fillStyle(WHITE, solid * a).fillPoints(many(18, (i) => { const q = (i / 18) * TURN; const [px, py] = [Math.cos(q) * w * r, Math.sin(q) * h * r]; return at2(at.x + x * r + px * Math.cos(turn) - py * Math.sin(turn), at.y + y * r + px * Math.sin(turn) + py * Math.cos(turn)); }), true);
  shine(-0.5, -0.6, 0.25, 0.1, -0.7, 0.4);
  shine(-0.52, -0.62, 0.15, 0.05, -0.7, 0.85);
  shine(0.6, 0.6, 0.12, 0.03, -0.78, 0.5);
}

/** Draws everything that guards someone around the middle of their own picture. `r` is how far it reaches, `clock` is in seconds. */
export function drawWards(back: Pen, front: Pen, wards: readonly Ward[], r: number, clock: number, alpha = 1) {
  back.clear();
  front.clear();
  if (!alpha) return;
  const middle = { x: 0, y: 0 };
  for (const w of wards) {
    if (w.id === 'shielded') orb(back, front, middle, r, 0x7fb2ff, clock, alpha);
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
