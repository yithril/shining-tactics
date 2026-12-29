import Phaser from 'phaser';
import type { SfxKind } from '../engine/audio';
import type { ElementType } from '../schemas/gameSchemas';
import { boom, embers, flame, smoke as puff, sparks } from './fire';
import { moving, still } from './painted';
import { at2, BACK, crystal, dim, film, FRONT, frost, glow, jag, many, type Pen, seen, shardsFromEverywhere, shockwave, since, thunder, TURN } from './spellFx';
import { burstOut, darkDoor, fangs, iceKeep, ironBalls, leaves, shellUp, starSign, sunrise, venomBlade } from './signs';
import { banner, coneOfCold, coneOpen, holyCross, swarm } from './topSpells';
import { ELEMENT_TINT, orb, runeBand } from './wards';

/** Spells that help, hinder or trick someone instead of hurting them. Each family has its own look, and each level adds to the one below. */
interface Spot { x: number; y: number }
type Target = Spot & { scale: number };
const WIDE = 480;
const WHITE = 0xffffff;
const between = Phaser.Math.Between;
const some = Phaser.Math.FloatBetween;
const low = (at: Target) => at.y + 56 * at.scale;

// ── Pieces ───────────────────────────────────────────────────────────────

/** A circle of magic writing turning on the ground. */
export function runes(scene: Phaser.Scene, at: Target, color: number, might: number, ms: number) {
  const r = 46 + might * 11;
  film(scene, ms, (g, t) => {
    const a = seen(t);
    const wide = r * Math.min(1, t * 5);
    const spot = (angle: number, far: number) => at2(at.x + Math.cos(angle) * wide * far, low(at) + Math.sin(angle) * wide * far * 0.27);
    const loop = (far: number, thick: number, tint: number, alpha: number) => g.lineStyle(thick, tint, alpha * a).strokePoints(many(41, (i) => spot((i / 40) * TURN, far)));
    loop(1, 6, color, 0.3);
    loop(1, 2, color, 1);
    loop(0.78, 1.5, WHITE, 0.8);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * TURN + t * 2.6;
      const [p, q] = [spot(angle, 0.82), spot(angle + (i % 2 ? 0.14 : -0.1), 0.96)];
      g.lineStyle(2, i % 3 ? color : WHITE, a).lineBetween(p.x, p.y, q.x, q.y);
    }
    // A star inside, from the second level on.
    if (might >= 2) for (const way of [0, Math.PI / 3]) g.lineStyle(1.5, color, 0.9 * a).strokePoints(many(4, (i) => spot(way + (i / 3) * TURN - t * 1.8, 0.76)));
  }, BACK);
}

/** Light standing from the ground to the top of the picture. */
function beam(scene: Phaser.Scene, at: Target, color: number, wide: number, ms: number) {
  film(scene, ms, (g, t) => {
    const w = wide * Math.min(1, t * 6) * Math.min(1, (1 - t) * 3) * some(0.94, 1.06);
    [[1.5, color, 0.16], [1, color, 0.3], [0.62, WHITE, 0.32], [0.28, WHITE, 0.6]].forEach(([k, tint, alpha]) => g.fillStyle(tint, alpha).fillRect(at.x - w * k, 0, w * k * 2, low(at)).fillEllipse(at.x, low(at), w * k * 2, w * k * 0.5));
  }, BACK);
  const light = glow(scene, wide * 3.2, color, 0.7).setPosition(at.x, at.y).setDepth(FRONT);
  scene.tweens.add({ targets: light, alpha: 0, delay: ms * 0.5, duration: ms * 0.4, onComplete: () => light.destroy() });
}

/** Small lights climbing, close by or over the whole field. */
export function motes(scene: Phaser.Scene, at: Target, color: number, count: number, ms: number, wide = 44) {
  const bits = many(count, (i) => ({ x: some(-wide, wide), start: Math.random() * 0.6, up: some(50, 125), side: i % 4 ? 3 : 5, tint: i % 3 ? color : WHITE, sway: some(0, 6) }));
  film(scene, ms, (g, t) => { for (const b of bits) {
    const k = since(t, b.start, 0.4);
    if (k > 0 && k < 1) g.fillStyle(b.tint, Math.sin(k * Math.PI)).fillRect(Math.round(at.x + b.x + Math.sin(k * 5 + b.sway) * 5), Math.round(low(at) - k * b.up), b.side, b.side);
  } });
}

/** Feathers drifting down, white unless told otherwise: the shaded side, then the bright one. */
export function feathers(scene: Phaser.Scene, count: number, ms: number, [shade, bright]: readonly [number, number] = [0xb9cdf0, WHITE]) {
  const bits = many(count, () => ({ x: some(0, WIDE), start: Math.random() * 0.45, sway: some(0, 6), long: some(6, 11) }));
  film(scene, ms, (g, t) => { for (const b of bits) {
    const k = since(t, b.start, 0.55);
    if (!k || k === 1) continue;
    const tilt = Math.sin(k * 9 + b.sway);
    const [x, y] = [b.x + tilt * 14, 30 + k * 175];
    g.fillStyle(shade, Math.min(1, (1 - k) * 3)).fillTriangle(x - b.long, y + tilt * 5 + 1, x + b.long, y - tilt * 5 + 1, x, y + 5).fillStyle(bright, Math.min(1, (1 - k) * 3)).fillTriangle(x - b.long, y + tilt * 5, x + b.long, y - tilt * 5, x, y + 3);
  } });
}

/** Wings of light that unfold behind someone. */
export function wings(scene: Phaser.Scene, at: Target, size: number, ms: number, color = 0xffe59a, down = false) {
  film(scene, ms, (g, t) => {
    const open = Phaser.Math.Easing.Back.Out(Math.min(1, t * 3.2));
    for (const way of [-1, 1]) for (let i = 0; i < 8; i++) {
      const angle = (down ? -1 : 1) * (-Math.PI / 2 + way * (0.3 + i * (down ? 0.1 : 0.235) * open + Math.sin(t * 9) * 0.04)) + (down ? -way * 0.42 : 0);
      const far = size * (1 - i * 0.075) * Math.min(1, t * 5);
      const root = at2(at.x + way * 7, at.y - 8);
      const tip = at2(root.x + Math.cos(angle) * far, root.y + Math.sin(angle) * far);
      const side = at2(Math.cos(angle + way * 1.57) * size * 0.1, Math.sin(angle + way * 1.57) * size * 0.1);
      const mid = at2((root.x + tip.x) / 2, (root.y + tip.y) / 2);
      const leaf = (k: number) => [root, at2(mid.x + side.x * k, mid.y + side.y * k), tip, at2(mid.x - side.x * k * 0.6, mid.y - side.y * k * 0.6)];
      g.fillStyle(color, 0.4 * seen(t)).fillPoints(leaf(1.7), true).fillStyle(i % 2 ? 0xfff6d8 : WHITE, 0.92 * seen(t)).fillPoints(leaf(1), true);
    }
  }, BACK);
}

/** A ball of six-sided plates that snaps shut around someone. */
function dome(scene: Phaser.Scene, at: Target, color: number, might: number, ms: number) {
  const r = (51 + might * 7) * at.scale;
  const [back, front] = [BACK, FRONT].map((depth) => scene.add.graphics().setDepth(depth));
  const shut = 0.3;
  film(scene, ms, (_g, t) => {
    const a = seen(t);
    orb(back.clear(), front.clear(), at, r, color, t * 5, a, (height) => since(t, ((1 - height) / 2) * 0.18, 0.12));
    const flash = Math.max(0, 1 - Math.abs(t - shut) * 14);
    if (flash) front.fillStyle(WHITE, 0.45 * flash).fillCircle(at.x, at.y, r);
    const whole = since(t, shut, 0.08) * a;
    // From the second level, smaller shields patrol around the big one, turning as they go.
    if (might >= 2) for (let i = 0; i < 2 + might; i++) {
      const c = (i / (2 + might)) * TURN + t * 6;
      const near = Math.sin(c) > 0;
      const [x, y, s] = [at.x + Math.cos(c) * (r + 20), at.y + Math.sin(c) * (r + 6) * 0.45, 0.95 + Math.sin(c) * 0.25];
      crest(near ? front : back, x, y, 0.2 * s, Math.cos(c) * 0.9, color, whole);
    }
  });
  scene.time.delayedCall(ms, () => { back.destroy(); front.destroy(); });
}

/** A solid shield, turned by `yaw` (0 is straight at us): a thick rim, a rounded face with a ridge, and a cross that stands out. */
function crest(g: Pen, x: number, y: number, size: number, yaw: number, color: number, a: number) {
  const mix = (to: number, k: number) => { const [p, q] = [color, to].map((c) => Phaser.Display.Color.IntegerToColor(c)); const m = Phaser.Display.Color.Interpolate.ColorWithColor(p, q, 100, k * 100); return Phaser.Display.Color.GetColor(m.r, m.g, m.b); };
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  // Each point has a depth, so the whole thing can really turn.
  const spot = (px: number, py: number, z: number) => at2(x + (px * c + z * s) * size, y + py * size);
  const half = [[0, -58], [20, -52], [40, -46], [39, -18], [36, 8], [21, 38], [0, 56]] as const;
  const outline = (k: number, z: number) => [...half.map(([px, py]) => spot(px * k, py * k, z)), ...half.slice(1, -1).reverse().map(([px, py]) => spot(-px * k, py * k, z))];
  // Its thickness, from the back to the front.
  for (let z = -13; z <= 0; z += 2) g.fillStyle(mix(0x0a1230, 0.78 - (z + 13) * 0.015), a).fillPoints(outline(1, z), true);
  g.fillStyle(mix(0xffffff, 0.55), a).fillPoints(outline(1, 1), true).fillStyle(mix(0x0a1230, 0.5), a).fillPoints(outline(0.9, 1), true);
  // The face bulges toward us, lit on one side of the ridge and in shade on the other.
  for (const side of [-1, 1]) for (let k = 0.85, i = 0; k > 0.1; k -= 0.15, i++) {
    const z = 3 + (1 - k * k) * 20;
    g.fillStyle(side < 0 ? mix(0xffffff, 0.08 + i * 0.07) : mix(0x0a1850, 0.42 - i * 0.06), a).fillPoints(half.map(([px, py]) => spot(side * px * k, py * k, px ? z : z + 3)), true);
  }
  for (const [lift, tint] of [[17, mix(0x0a1230, 0.7)], [21, 0xfffbe8]] as const) {
    const [ox, oy] = lift < 20 ? [2, 3] : [0, 0];
    for (const [w, h, cy] of [[5, 33, 0], [23, 5, -9]]) g.fillStyle(tint, a).fillPoints([[-w, -h], [w, -h], [w, h], [-w, h]].map(([px, py]) => spot(px + ox, py + cy + oy, lift)), true);
  }
}

/** Thick smoke rolling over someone. */
function smoke(scene: Phaser.Scene, at: Target, tints: readonly number[], count: number, ms: number, wide = 48) {
  for (let i = 0; i < count; i++) puff(scene, at.x + some(-wide, wide), low(at) - some(-4, 14), { size: some(0.75, 1.5), ms: ms * 0.66, delay: (i / count) * ms * 0.34, rise: some(8, 100) * at.scale, drift: some(-26, 26), alpha: 0.92, depth: i % 4 ? FRONT : BACK, tint: tints[i % tints.length] });
}

export const star = (g: Pen, x: number, y: number, r: number, turn = 0, points = 5, thin = 0.45) => g.fillPoints(many(points * 2, (i) => { const a = turn - Math.PI / 2 + (i / (points * 2)) * TURN; const far = i % 2 ? r * thin : r; return at2(x + Math.cos(a) * far, y + Math.sin(a) * far); }), true);
const heart = (g: Pen, x: number, y: number, r: number) => g.fillCircle(x - r * 0.48, y - r * 0.25, r * 0.56).fillCircle(x + r * 0.48, y - r * 0.25, r * 0.56).fillTriangle(x - r * 0.99, y - r * 0.02, x + r * 0.99, y - r * 0.02, x, y + r);
const outlined = (g: Pen, dark: number, tint: number, alpha: number, draw: (size: number) => void, r: number) => { g.fillStyle(dark, alpha); draw(r + 2.5); g.fillStyle(tint, alpha); draw(r); };
/** The part of the moon that is lit. */
const moon = (g: Pen, x: number, y: number, r: number) => g.fillPoints([...many(17, (i) => { const a = Math.PI * 0.35 + (i / 16) * Math.PI * 1.3; return at2(x + Math.cos(a) * r, y + Math.sin(a) * r); }), ...many(17, (i) => { const a = Math.PI * 1.65 - (i / 16) * Math.PI * 1.3; return at2(x + r * 0.3 + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.89); })], true);

// ── Families ─────────────────────────────────────────────────────────────

type Show = (scene: Phaser.Scene, at: Target, might: number, ms: number, dir: number, element: ElementType) => void;

/** Light bursting out of someone and going on bursting. */
function sunburst(scene: Phaser.Scene, at: Target, ms: number, tints: readonly number[] = [0xffb52e, 0xffdf6a, 0xfffbe0]) {
  const rays = many(18, (i) => ({ a: (i / 18) * TURN, far: i % 2 ? 1 : 0.68, beat: some(0, 6) }));
  film(scene, ms, (g, t) => { const out = Math.min(1, t * 6); for (const [k, tint, alpha] of [[1.25, tints[0], 0.4], [1, tints[1], 0.8], [0.7, tints[2], 0.95]]) for (const r of rays) {
    const a = r.a + t * 1.4;
    const far = 128 * r.far * k * out * (0.86 + 0.14 * Math.sin(t * 38 + r.beat));
    g.fillStyle(tint, alpha * seen(t)).fillTriangle(at.x + Math.cos(a - 0.17) * 46 * out, at.y + Math.sin(a - 0.17) * 46 * out, at.x + Math.cos(a + 0.17) * 46 * out, at.y + Math.sin(a + 0.17) * 46 * out, at.x + Math.cos(a) * far, at.y + Math.sin(a) * far);
  } }, BACK);
  for (let i = 0; i < 5; i++) scene.time.delayedCall(i * ms * 0.14, () => shockwave(scene, at.x, at.y, tints[i % 2 ? 2 : 1], 230, ms * 0.3));
  const light = glow(scene, 120, tints[1], 0.75).setPosition(at.x, at.y).setDepth(FRONT);
  scene.tweens.add({ targets: light, alpha: 0.35, duration: ms * 0.09, yoyo: true, repeat: 3, onComplete: () => light.destroy() });
}

/** A light opens above someone and holy drops rain down on them. */
function holyRain(scene: Phaser.Scene, at: Target, ms: number) {
  const drops = many(90, (i) => ({ x: some(-1, 1), start: (i / 90) * 0.68, long: some(8, 17), tint: i % 3 ? 0xffe06a : WHITE }));
  film(scene, ms, (g, t) => {
    for (const [w, h, tint, a] of [[150, 34, 0xffb52e, 0.3], [118, 24, 0xffe06a, 0.7], [82, 13, 0xfffbe0, 1]]) g.fillStyle(tint, a * seen(t)).fillEllipse(at.x, 58, w * Math.min(1, t * 5), h);
    for (const d of drops) {
      const k = since(t, d.start, 0.17);
      const x = at.x + d.x * 54;
      const floor = low(at) - (Math.abs(d.x) < 0.4 ? 42 : 0);
      if (k > 0 && k < 1) g.fillStyle(d.tint, 1).fillTriangle(x - 2.5, 60 + k * (floor - 60), x + 2.5, 60 + k * (floor - 60), x, 60 + k * (floor - 60) - d.long).fillCircle(x, 60 + k * (floor - 60), 2.5);
      const z = since(t, d.start + 0.17, 0.09);
      if (z > 0 && z < 1) g.lineStyle(1.5, d.tint, 1 - z).strokeEllipse(x, floor, 5 + z * 20, 2 + z * 6);
    }
  });
}

/** Tiny angels with beating wings, circling someone. */
function angels(scene: Phaser.Scene, at: Target, count: number, ms: number) {
  const all = many(count, (i) => ({ who: still(scene, 'angel', 0, 0, i % 6), light: glow(scene, 26, 0xffe59a, 0.5) }));
  film(scene, ms, (_g, t) => all.forEach(({ who, light }, i) => {
    const a = (i / count) * TURN + t * 3.4;
    const near = 0.72 + Math.sin(a) * 0.1;
    const rise = (1 - Phaser.Math.Easing.Sine.Out(Math.min(1, t * 3))) * 120;
    const [x, y] = [at.x + Math.cos(a) * 84, Math.max(62, at.y - 14 + Math.sin(a) * 30 + Math.sin(t * 20 + i * 2) * 4 - rise)];
    // Squeezing and stretching a little is enough to beat their wings.
    const beat = Math.sin(t * 58 + i);
    who.setPosition(x, y + beat).setScale(near * (1 + beat * 0.09), near).setAlpha(seen(t)).setDepth(Math.sin(a) > 0 ? FRONT : BACK);
    light.setPosition(x, y).setAlpha(0.5 * seen(t)).setDepth(BACK);
  }));
  scene.time.delayedCall(ms, () => all.forEach(({ who, light }) => { who.destroy(); light.destroy(); }));
}

function clockFace(g: Pen, x: number, y: number, r: number, a: number) {
  g.fillStyle(0x3a1c08, a).fillCircle(x, y, r * 1.1).fillStyle(0xd8a03c, a).fillCircle(x, y, r * 1.06).fillStyle(0xfff0b0, a).fillCircle(x, y, r * 0.97).fillStyle(0x16265c, 0.95 * a).fillCircle(x, y, r * 0.92).fillStyle(0x2c4a9c, 0.6 * a).fillCircle(x, y, r * 0.6);
  for (let i = 0; i < 60; i++) { const [c, s, big] = [Math.cos((i / 60) * TURN), Math.sin((i / 60) * TURN), i % 5 === 0]; g.lineStyle(big ? r * 0.045 : 1, 0xffe9a0, a).lineBetween(x + c * r * 0.88, y + s * r * 0.88, x + c * r * (big ? 0.72 : 0.84), y + s * r * (big ? 0.72 : 0.84)); }
}
function clockHands(g: Pen, x: number, y: number, r: number, hour: number, minute: number, a: number) {
  for (const [angle, far, fat] of [[hour, 0.5, 0.075], [minute, 0.82, 0.05]]) for (const [more, tint] of [[1.9, 0x3a1c08], [1, 0xfff6cc]]) {
    const [c, s, w] = [Math.cos(angle - Math.PI / 2), Math.sin(angle - Math.PI / 2), r * fat * more];
    g.fillStyle(tint, a).fillPoints([at2(x - c * r * 0.16, y - s * r * 0.16), at2(x - s * w + c * r * far * 0.3, y + c * w + s * r * far * 0.3), at2(x + c * r * far, y + s * r * far), at2(x + s * w + c * r * far * 0.3, y - c * w + s * r * far * 0.3)], true);
  }
  g.fillStyle(0x3a1c08, a).fillCircle(x, y, r * 0.085).fillStyle(0xffd23e, a).fillCircle(x, y, r * 0.06);
}
/** Time runs faster for them: a clock whose hands race. The second level brings a clock as tall as the sky, with its wheels. */
const haste: Show = (scene, at, might, ms) => {
  const big = might >= 2;
  const r = big ? 104 : 62;
  const [x, y] = [at.x, big ? Math.min(at.y - 6, 122) : at.y - 8];
  // Slow at first, then faster and faster.
  const turned = (t: number) => t * t * TURN * (big ? 13 : 7);
  if (big) {
    dim(scene, 0x0c1238, 0.72, ms);
    const wheels = [[-128, 38, 34, 10], [-84, 74, 22, 8], [92, 72, 26, 9]];
    film(scene, ms, (g, t) => wheels.forEach(([dx, dy, size, teeth], i) => {
      const turn = turned(t) * (i % 2 ? -0.42 : 0.3);
      const cog = (k: number) => many(teeth * 4, (j) => at2(x + dx + Math.cos(turn + (j / (teeth * 4)) * TURN) * size * k * (j % 4 < 2 ? 1 : 0.78), y + dy + Math.sin(turn + (j / (teeth * 4)) * TURN) * size * k * (j % 4 < 2 ? 1 : 0.78)));
      g.fillStyle(0x3a1c08, seen(t)).fillPoints(cog(1.1), true).fillStyle(i % 2 ? 0xb87a2c : 0xd8a03c, seen(t)).fillPoints(cog(1), true).fillStyle(0x3a1c08, seen(t)).fillCircle(x + dx, y + dy, size * 0.3);
    }), BACK);
    const rush = many(34, () => ({ y: some(24, 212), start: Math.random(), long: some(40, 130) }));
    film(scene, ms, (g, t) => { for (const s of rush) { const k = (s.start + t * 4) % 1; g.fillStyle(0xfff3b0, 0.5 * seen(t)).fillRect(-140 + k * 760, s.y, s.long, 2); } }, BACK);
  }
  film(scene, ms, (g, t) => clockFace(g, x, y, r * Phaser.Math.Easing.Back.Out(Math.min(1, t * 4)), seen(t)), BACK);
  film(scene, ms, (g, t) => { const m = turned(t); for (let i = big ? 5 : 3; i > 0; i--) clockHands(g, x, y, r, m / 12, m - i * 0.17 * Math.min(1, t * 2), 0.12 * seen(t)); clockHands(g, x, y, r, m / 12, m, 0.92 * seen(t)); });
  // Every chime sends a ring out.
  for (let i = 0; i < (big ? 4 : 2); i++) scene.time.delayedCall(ms * (0.3 + i * 0.13), () => shockwave(scene, at.x, low(at), i % 2 ? WHITE : 0xffe05a, big ? 420 : 210, 380));
  // Small wings at the heels.
  film(scene, ms, (g, t) => { for (const way of [-1, 1]) for (let f = 0; f < 4; f++) {
    const a = (way > 0 ? 0 : Math.PI) - way * (0.25 + f * 0.33 + Math.sin(t * 40) * 0.16);
    const [wx, wy, far] = [at.x + way * 22 * at.scale, low(at) - 8, (24 + might * 6) * (1 - f * 0.16) * Math.min(1, t * 6)];
    g.fillStyle(f % 2 ? 0xffe9a0 : WHITE, seen(t)).fillTriangle(wx, wy - 4, wx, wy + 4, wx + Math.cos(a) * far, wy + Math.sin(a) * far);
  } });
};

const sleep: Show = (scene, at, might, ms, dir) => {
  const big = might >= 2;
  if (big) {
    dim(scene, 0x070a26, 0.82, ms);
    const sky = many(46, () => ({ x: some(0, WIDE), y: some(6, 150), twinkle: some(0, 6), r: some(1.5, 4) }));
    film(scene, ms, (g, t) => { for (const s of sky) { g.fillStyle(0xdfe6ff, seen(t) * (0.55 + 0.45 * Math.sin(t * 16 + s.twinkle))); star(g, s.x, s.y, s.r, 0, 4, 0.3); } }, BACK);
  }
  // Little moons float up from below, a few of them, or a whole sky full.
  const moons = many(big ? 26 : 6, (i) => ({ x: big ? ((i + 0.5) / 26) * WIDE + some(-14, 14) : at.x - 66 + i * 26 + some(-7, 7), start: (big ? (i * 7) % 26 : (i * 5) % 6) / (big ? 26 : 6) * 0.42, r: big ? some(7, 17) : some(8, 12), sway: some(0, 6), top: some(56, 92) }));
  for (const front of [true, false]) film(scene, ms, (g, t) => moons.forEach((m, i) => {
    const k = since(t, m.start, 0.58);
    if ((i % 3 === 0) !== front || !k || k === 1) return;
    const [x, y, a] = [m.x + Math.sin(k * 5 + m.sway) * 9, 226 + (m.top - 226) * Phaser.Math.Easing.Sine.Out(k), Math.min(1, k * 6, (1 - k) * 4)];
    g.fillStyle(0x9aa7ff, 0.2 * a).fillCircle(x, y, m.r * 1.8).fillStyle(0x4a55a8, a); moon(g, x, y, m.r + 2); g.fillStyle(0xf4efc4, a); moon(g, x, y, m.r);
  }), front ? FRONT : BACK);
  // Sand sifts down over the eyes, and the letters of sleep float away.
  const sand = many(big ? 70 : 34, () => ({ x: some(-40, 40), start: Math.random() * 0.6 }));
  const zs = many(big ? 9 : 4, (i) => ({ start: 0.12 + i * (big ? 0.075 : 0.15), size: (big ? 9 : 7) + (i % 3) * 3, way: i % 2 ? 1 : 0.6 }));
  film(scene, ms, (g, t) => {
    for (const s of sand) { const k = since(t, s.start, 0.35); if (k > 0 && k < 1) g.fillStyle(k % 0.2 < 0.1 ? 0xffe9a0 : 0xb7c0ff, 1 - k * 0.6).fillRect(at.x + s.x * (1 - k * 0.4) + Math.sin(k * 8) * 6, at.y - 70 * at.scale + k * 90, 2, 2); }
    for (const z of zs) {
      const k = since(t, z.start, 0.42);
      if (!k || k === 1) continue;
      const [x, y, s] = [at.x - dir * (18 + k * 52 * z.way) + Math.sin(k * 7) * 6, at.y - 26 - k * 60, z.size * (0.6 + k * 0.7)];
      for (const [fat, tint] of [[5, 0x20265c], [2.5, 0xdfe6ff]]) g.lineStyle(fat, tint, Math.min(1, (1 - k) * 3)).strokePoints([at2(x - s / 2, y - s / 2), at2(x + s / 2, y - s / 2), at2(x - s / 2, y + s / 2), at2(x + s / 2, y + s / 2)]);
    }
  });
};

const confusion: Show = (scene, at, might, ms) => {
  const big = might >= 2;
  const swirl = (g: Pen, x: number, y: number, r: number, turn: number, alpha: number, fat: number) => { for (const [arm, tint] of [[0, 0xff7ad9], [Math.PI, 0x7af0ff]]) g.lineStyle(fat, tint, alpha).strokePoints(many(120, (i) => { const k = i / 119; const a = arm + turn + k * TURN * 2.2; return at2(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * 0.9); })); };
  if (big) { dim(scene, 0x1d0a2c, 0.75, ms); film(scene, ms, (g, t) => swirl(g, at.x, at.y, 170 * Math.min(1, t * 3), t * 13, 0.8 * seen(t), 13), BACK); }
  const top = Math.max(76, at.y - 48 * at.scale);
  const n = big ? 8 : 5;
  film(scene, ms, (g, t) => {
    swirl(g, at.x, top, big ? 26 : 19, -t * 20, seen(t), 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TURN + t * 11;
      outlined(g, 0x3a1450, i % 2 ? 0xffe45c : 0xff9be8, seen(t), (r) => star(g, at.x + Math.cos(a) * (big ? 58 : 40), top + Math.sin(a) * 13, r, t * 8), Math.sin(a) > 0 ? 8 : 5);
    }
  });
};

const charm: Show = (scene, at, _might, ms) => {
  dim(scene, 0x3a0a26, 0.6, ms);
  runes(scene, at, 0xff6fa8, 2, ms);
  // A great heart beats behind them.
  film(scene, ms, (g, t) => { const r = (62 + Math.abs(Math.sin(t * 13)) * 13) * Math.min(1, t * 5); for (const [k, tint, a] of [[1.35, 0xff6fa8, 0.2], [1.12, 0x7a1240, 1], [1, 0xf0427e, 1], [0.7, 0xff8ab4, 0.8]]) { g.fillStyle(tint, a * seen(t)); heart(g, at.x, at.y - 6, r * k); } }, BACK);
  const all = many(26, (i) => ({ turn: i * 2.4, start: (i / 26) * 0.55, r: some(4, 9) }));
  film(scene, ms, (g, t) => { for (const h of all) { const k = since(t, h.start, 0.42); if (k > 0 && k < 1) outlined(g, 0x7a1240, h.r > 6 ? 0xff6fa8 : 0xffc4dc, Math.min(1, (1 - k) * 3), (r) => heart(g, at.x + Math.cos(h.turn + k * 5) * (54 - k * 12), low(at) - k * 120, r), h.r); } });
};

const fear: Show = (scene, at, might, ms, dir) => {
  const big = might >= 2;
  dim(scene, 0x06030c, big ? 0.9 : 0.6, ms);
  // Something with a face rises behind them and grins.
  const [x, base, size] = [at.x - dir * (big ? 44 : 34), big ? 216 : low(at) + 18, big ? 1.1 : 0.74];
  const it = moving(scene, 'terror', x, base + 60).setOrigin(0.5, 1).setDepth(BACK).setScale(size * 0.8).setAlpha(0);
  const halo = glow(scene, 130 * size, 0x7a2fc4, 0).setPosition(x, base - 90 * size).setDepth(BACK - 0.1);
  scene.tweens.add({ targets: halo, alpha: 0.6, duration: ms * 0.2, yoyo: true, hold: ms * 0.5, onComplete: () => halo.destroy() });
  scene.tweens.chain({ targets: it, onComplete: () => it.destroy(), tweens: [{ y: base, scale: size, alpha: 1, duration: ms * 0.3, ease: 'Back.easeOut' }, { scale: size * 1.1, duration: ms * 0.4, ease: 'Sine.easeIn' }, { alpha: 0, scale: size * 1.35, duration: ms * 0.2 }] });
  for (let i = 0; i < (big ? 18 : 9); i++) puff(scene, x + some(-70, 70) * size, base - some(0, 20), { size: some(0.7, 1.3), ms: ms * 0.6, delay: Math.random() * ms * 0.4, rise: some(20, 70), alpha: 0.7, tint: Phaser.Math.RND.pick([0x4a2278, 0x2a1048, 0x1c0a30]) });
  if (!big) return;
  scene.time.delayedCall(ms * 0.3, () => { scene.cameras.main.shake(420, 0.009); shockwave(scene, at.x, at.y, 0xb48cff, 420, 520); });
  const eyes = many(16, () => ({ x: some(10, WIDE - 10), y: some(40, 160), blink: some(0, 6) }));
  film(scene, ms, (g, t) => { for (const e of eyes) if (Math.sin(t * 13 + e.blink) > -0.4) g.fillStyle(0xff5a5a, seen(t)).fillTriangle(e.x - 8, e.y - 3, e.x - 2, e.y, e.x - 7, e.y + 2).fillTriangle(e.x + 8, e.y - 3, e.x + 2, e.y, e.x + 7, e.y + 2); }, BACK);
};

const weakness: Show = (scene, at, might, ms) => {
  const chains = 2 + might;
  if (might >= 2) { dim(scene, 0x120a1c, 0.75, ms); ironBalls(scene, at, ms); }
  // Chains whip round them and pull tight.
  const wound = (front: boolean) => (g: Pen, t: number) => { for (let c = 0; c < chains; c++) {
    const k = Phaser.Math.Easing.Cubic.Out(since(t, c * 0.07, 0.24));
    if (!k) continue;
    const r = 40 * at.scale + (1 - k) * 120 + (t > 0.32 && t < 0.4 ? some(-2, 2) : 0);
    const tilt = c % 2 ? 0.34 : -0.34;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TURN + (1 - k) * 5;
      if (Math.sin(a) > 0 !== front) continue;
      const [x, y] = [at.x + Math.cos(a) * r, at.y + (c - (chains - 1) / 2) * 27 + Math.sin(a) * r * 0.26 + Math.cos(a) * r * tilt];
      const [w, h] = i % 2 ? [11, 6] : [6, 8];
      g.lineStyle(5, 0x140a1e, k * seen(t)).strokeEllipse(x, y, w, h).lineStyle(2.4, i % 2 ? 0xc79ae0 : 0x8a5fb0, k * seen(t)).strokeEllipse(x, y, w, h);
    }
  } };
  film(scene, ms, wound(true));
  film(scene, ms, wound(false), BACK);
  // Strength drains away downward.
  const drops = many(6 + might * 6, (i) => ({ x: some(-56, 56), start: 0.2 + (i / (6 + might * 6)) * 0.4 }));
  film(scene, ms, (g, t) => { for (const d of drops) {
    const k = since(t, d.start, 0.3);
    if (!k || k === 1) continue;
    const [x, y, s] = [at.x + d.x, at.y - 56 + k * 104, 6 + might];
    outlined(g, 0x240f36, 0xc58be8, Math.sin(k * Math.PI), (r) => g.fillTriangle(x - r, y, x + r, y, x, y + r * 1.2).fillRect(x - r * 0.35, y - r * 1.1, r * 0.7, r * 1.2), s);
  } });
};

const corrode: Show = (scene, at, might, ms) => {
  const wide = might >= 2 ? 150 : 40;
  if (might >= 2) dim(scene, 0x1a2008, 0.7, ms);
  const drops = many(might >= 2 ? 120 : 40, () => ({ x: some(-wide, wide), start: Math.random() * 0.6, long: some(7, 16) }));
  film(scene, ms, (g, t) => { for (const d of drops) {
    const k = since(t, d.start, 0.17);
    if (!k) continue;
    const x = at.x + d.x;
    const floor = Math.abs(d.x) < 30 ? at.y + d.long * 2 : low(at);
    if (k < 1) g.fillStyle(0x46560e, 1).fillRect(x - 2, k * floor - d.long, 5, d.long + 2).fillStyle(0xd8f04a, 1).fillRect(x - 1, k * floor - d.long, 3, d.long);
    // Every drop hisses where it lands.
    else { const z = since(t, d.start + 0.17, 0.18); if (z < 1) g.fillStyle(0xeef7a8, 0.6 * (1 - z)).fillCircle(x, floor - z * 26, 3 + z * 8); }
  } });
  // Bits of armour break off.
  const bits = many(10 + might * 8, () => ({ a: some(-2.8, -0.3), far: some(40, 80 + might * 14), start: some(0.25, 0.55), side: some(4, 8) }));
  film(scene, ms, (g, t) => { for (const b of bits) { const k = since(t, b.start, 0.35); if (k > 0 && k < 1) { const [x, y] = [at.x + Math.cos(b.a) * b.far * k, at.y + Math.sin(b.a) * b.far * k + 110 * k * k]; g.fillStyle(0x20260c, 1).fillRect(x - 1, y - 1, b.side + 2, b.side + 2).fillStyle(k * 9 % 1 < 0.5 ? 0x9aa56a : 0xc9d488, 1).fillRect(x, y, b.side, b.side); } } });
  // It gathers in a bubbling pool under them.
  const blobs = many(9, (i) => ({ a: (i / 9) * TURN, r: some(0.82, 1.06) }));
  film(scene, ms, (g, t) => {
    const w = (58 + might * 46) * Math.min(1, t * 2.4);
    const y = low(at) + 2;
    const a = seen(t);
    // An uneven edge, darker toward it, with light that slides over the top.
    const pool = (k: number, dy: number) => many(36, (i) => { const c = (i / 36) * TURN; const b = blobs[Math.floor(i / 4)]; const r = w * k * (0.95 + (b.r - 0.94) * Math.sin(((i % 4) / 4) * Math.PI) + 0.03 * Math.sin(c * 5 + t * 14)); return at2(at.x + Math.cos(c) * r, y + dy + Math.sin(c) * r * 0.18); });
    for (const [k, dy, tint] of [[1.05, 2, 0x2a3308], [1, 0, 0x5f7a16], [0.86, -0.5, 0x86a51f], [0.6, -1, 0xa8c42c]]) g.fillStyle(tint, 0.95 * a).fillPoints(pool(k, dy), true);
    for (let i = 0; i < 6; i++) { const x = at.x + Math.sin(i * 2.1 + t * 3) * w * 0.62; g.fillStyle(0xe6f58a, 0.75 * a).fillEllipse(x, y + Math.cos(i * 3.3) * w * 0.09, w * 0.16, 2); }
    for (let i = 0; i < 9; i++) { const k = (t * 5 + i / 9) % 1; g.lineStyle(1.5, 0xf4ffb8, (1 - k) * a).strokeCircle(at.x + Math.sin(i * 2.4) * w * 0.8, y - k * 7, 2 + k * 5); }
  }, BACK);
  for (let i = 0; i < 5 + might * 4; i++) puff(scene, at.x + some(-1, 1) * wide * 0.6, low(at) - 4, { size: some(0.4, 0.75), ms: ms * 0.45, delay: ms * some(0.15, 0.5), rise: some(30, 60), alpha: 0.35, depth: i % 2 ? FRONT : BACK, tint: 0xd8e88a });
};

/** One great shield that plants itself in front of someone. */
const greatShield = (color: number): Show => (scene, at, _might, ms, dir) => {
  runes(scene, at, color, 1, ms);
  film(scene, ms, (g, t) => {
    const drop = Phaser.Math.Easing.Bounce.Out(Math.min(1, t * 3));
    const [x, y, a] = [at.x + dir * -12, at.y + 6 - (1 - drop) * 130, seen(t)];
    // It swings round as it comes down, and then sways a little so that its thickness is seen.
    crest(g, x, y, 1.02, (1 - Math.min(1, t * 3)) * 1.1 + dir * -0.4 + Math.sin(t * 7) * 0.2, color, 0.92 * a);
    const gleam = since(t, 0.42, 0.18);
    if (gleam > 0 && gleam < 1) { g.fillStyle(WHITE, 1); star(g, x - 30 + gleam * 58, y - 34, 18 * Math.sin(gleam * Math.PI), 0, 4, 0.2); }
  });
  scene.time.delayedCall(ms * 0.13, () => { scene.cameras.main.shake(140, 0.006); shockwave(scene, at.x, low(at), color, 190, 380); });
};
const guard = (color: number): Show => (scene, at, might, ms) => {
  dome(scene, at, color, might, ms);
  runes(scene, at, color, might, ms);
  scene.time.delayedCall(ms * 0.3, () => shockwave(scene, at.x, at.y, color, 90 + might * 90, 420));
  if (might >= 2) dim(scene, 0x0b1430, 0.6, ms);
};
/** Bands of runes write themselves round someone, close in, and stay. */
const wards: Show = (scene, at, _might, ms, _dir, element) => {
  const tint = ELEMENT_TINT[element] ?? [0xff7a30, 0x74d4ff, 0xffe45c, 0xb06cff];
  const main = typeof tint === 'number' ? tint : 0xe8ecff;
  dim(scene, 0x0b1430, 0.66, ms);
  runes(scene, at, main, 3, ms);
  const bands = [{ y: -42, tilt: 0.12, way: 1 }, { y: -14, tilt: -0.18, way: -1 }, { y: 14, tilt: 0.18, way: 1 }, { y: 42, tilt: -0.12, way: -1 }];
  for (const front of [true, false]) film(scene, ms, (g, t) => bands.forEach((b, i) => {
    const k = Phaser.Math.Easing.Cubic.Out(since(t, i * 0.07, 0.3));
    if (k) runeBand(g, front, { x: at.x, y: at.y + b.y * at.scale }, 66 * at.scale + (1 - k) * 170, { count: 11, turn: b.way * (t * 5 + (1 - k) * 4), size: 8.5, tint, alpha: k * seen(t), tilt: b.tilt, flat: 0.24 });
  }), front ? FRONT : BACK);
  scene.time.delayedCall(ms * 0.42, () => { shockwave(scene, at.x, low(at), main, 330, 460); });
  motes(scene, at, main, 30, ms, 60);
};

const iceShield: Show = (scene, at, might, ms) => {
  if (might >= 2) return iceKeep(scene, at, ms);
  runes(scene, at, 0x8fe0ff, 1, ms);
  const n = 5 + might * 3;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TURN;
    const gem = crystal(scene, 22 + might * 9, 11 + might * 2).setScale(0);
    const clock = { t: 0 };
    // They fly in, stand guard in a turning ring, and melt.
    scene.tweens.add({ targets: clock, t: 1, duration: ms, onUpdate: () => {
      const turn = a + clock.t * 4;
      const far = (52 + might * 8) * at.scale + (1 - Math.min(1, clock.t * 4)) * 90;
      gem.setPosition(at.x + Math.cos(turn) * far, at.y + 8 + Math.sin(turn) * far * 0.42).setRotation(-Math.PI / 2 + Math.cos(turn) * 0.3).setDepth(Math.sin(turn) > 0 ? FRONT : BACK).setScale(seen(clock.t)).setAlpha(seen(clock.t));
    }, onComplete: () => gem.destroy() });
  }
};

/** A block of ice that climbs up over someone and closes. */
function iceBlock(scene: Phaser.Scene, at: Target, ms: number) {
  const version = between(0, 3);
  // Deep ice behind them, clear ice in front, so that they are seen caught inside.
  for (const front of [false, true]) {
    const ice = still(scene, 'block', at.x, low(at) + 8, version).setOrigin(0.5, 1).setDepth(front ? FRONT : BACK).setAlpha(front ? 0.36 : 1);
    const [w, h] = [1.22 * at.scale, 1.24 * at.scale];
    ice.setScale(w * 1.1, 0);
    scene.tweens.chain({ targets: ice, onComplete: () => ice.destroy(), tweens: [{ scaleX: w, scaleY: h, duration: ms * 0.28, ease: 'Quad.easeOut' }, { scaleX: w * 1.03, scaleY: h * 1.02, duration: 90, yoyo: true }, { alpha: 0, delay: ms * 0.42, duration: ms * 0.18 }] });
  }
  frost(scene, at.x, low(at) + 6, 60, 12, ms);
  film(scene, ms, (g, t) => { const gleam = since(t, 0.36, 0.2); if (gleam > 0 && gleam < 1) { g.fillStyle(WHITE, 1); star(g, at.x - 40 + gleam * 80, at.y - 36, 17 * Math.sin(gleam * Math.PI), 0, 4, 0.2); } });
}
const deepFreeze: Show = (scene, at, _might, ms) => {
  dim(scene, 0x0a2348, 0.75, ms);
  shockwave(scene, at.x, low(at), 0xc9f4ff, 360, ms * 0.4);
  iceBlock(scene, at, ms);
  shardsFromEverywhere(scene, at, 16, { near: 44, far: 74, short: 22, long: 66 }, ms);
  for (let i = -4; i <= 4; i += between(1, 2)) {
    const tall = between(18, 48);
    const spike = crystal(scene, tall * 1.6, 15).setPosition(at.x + i * 22, low(at) + 4 - tall * 0.5).setRotation(-Math.PI / 2 + i * 0.12 + some(-0.3, 0.3)).setScale(0).setDepth(i % 2 ? BACK : FRONT);
    scene.tweens.chain({ targets: spike, onComplete: () => spike.destroy(), tweens: [{ scale: 1, delay: Math.abs(i) * 40, duration: 160, ease: 'Back.easeOut' }, { alpha: 0, delay: ms * 0.6, duration: ms * 0.2 }] });
  }
};

const stormForm: Show = (scene, at, might, ms) => {
  dim(scene, 0x0a0a24, 0.75, ms);
  thunder(scene, at, ms * 0.6, might);
  runes(scene, at, 0xffe45c, might, ms);
  film(scene, ms, (g, t) => {
    if (t < 0.12) return;
    // Lightning runs up and down them and leaps to the ground.
    for (let i = 0; i < 6; i++) { const a = Math.random() * TURN; jag(g, { x: at.x + Math.cos(a) * 20, y: at.y + Math.sin(a) * 36 }, { x: at.x + Math.cos(a) * 66, y: at.y + Math.sin(a) * 62 }, 9, 1.6 * seen(t)); }
    g.lineStyle(3, 0xffe45c, 0.8 * seen(t)).strokeEllipse(at.x, at.y, 88 + some(-5, 5), 128 + some(-5, 5));
  });
};

const RAINBOW = [0xff4a5e, 0xff9a2e, 0xffe14a, 0x5ee06a, 0x46c8ff, 0x6a7dff, 0xd46aff];
/** Ribbons of every colour swirl up round them. The second level is a whole rainbow, both ways round, that bursts at the end. */
const boost: Show = (scene, at, might, ms) => {
  const big = might >= 2;
  const colours = big ? RAINBOW : [RAINBOW[0], RAINBOW[2], RAINBOW[3], RAINBOW[4], RAINBOW[6]];
  const swirl = (front: boolean, way: number, wide: number, thick: number) => (g: Pen, t: number) => colours.forEach((tint, c) => {
    const [head, tail] = [Math.min(1, t * 2.6), since(t, 0.68, 0.3)];
    const spot = (u: number) => { const a = way * (u * TURN * 1.5 + t * 15) + (c / colours.length) * TURN; const r = wide * (1.12 - u * 0.5); return { x: at.x + Math.cos(a) * r, y: low(at) + 4 - u * 124 * at.scale + Math.sin(a) * r * 0.27, near: Math.sin(a) > 0 }; };
    for (let i = 0; i < 44; i++) {
      const [u, v] = [i / 44, (i + 1.3) / 44];
      if (u > head || u < tail) continue;
      const [p, q] = [spot(u), spot(v)];
      if (p.near !== front) continue;
      const fat = thick * Math.sin(Math.min(1, u * 1.1 + 0.12) * Math.PI) + 1.5;
      g.lineStyle(fat + 3, tint, 0.3).lineBetween(p.x, p.y, q.x, q.y).lineStyle(fat, tint, 1).lineBetween(p.x, p.y, q.x, q.y).lineStyle(fat * 0.3, WHITE, 0.75).lineBetween(p.x, p.y - fat * 0.2, q.x, q.y - fat * 0.2);
    }
  });
  for (const front of [true, false]) film(scene, ms, swirl(front, 1, big ? 74 : 58, 7), front ? FRONT : BACK);
  const sparks = many(big ? 60 : 24, (i) => ({ a: i * 2.4, start: (i / (big ? 60 : 24)) * 0.6, r: some(3, big ? 7 : 5), tint: RAINBOW[i % 7] }));
  film(scene, ms, (g, t) => { for (const s of sparks) { const k = since(t, s.start, 0.32); if (k > 0 && k < 1) { g.fillStyle(k % 0.3 < 0.12 ? WHITE : s.tint, Math.sin(k * Math.PI)); star(g, at.x + Math.cos(s.a + k * 5) * (62 - k * 22), low(at) - k * 130, s.r, k * 6, 4, 0.35); } } });
  shockwave(scene, at.x, low(at), 0xffe14a, 100 + might * 80, ms * 0.35);
  if (!big) return;
  dim(scene, 0x140e2e, 0.66, ms);
  for (const front of [true, false]) film(scene, ms, swirl(front, -1, 112, 5), BACK);
  runes(scene, at, 0xfff0c0, might, ms);
  // All of it breaks out at once.
  RAINBOW.forEach((tint, i) => scene.time.delayedCall(ms * 0.62 + i * 55, () => shockwave(scene, at.x, low(at), tint, 480, 460)));
  film(scene, ms, (g, t) => { const k = since(t, 0.62, 0.3); if (k > 0 && k < 1) RAINBOW.concat(RAINBOW).forEach((tint, i) => { const a = (i / 14) * TURN + k; const [near, far] = [20 + k * 120, 60 + k * 230]; g.fillStyle(tint, 1 - k).fillTriangle(at.x + Math.cos(a - 0.09) * near, at.y + Math.sin(a - 0.09) * near, at.x + Math.cos(a + 0.09) * near, at.y + Math.sin(a + 0.09) * near, at.x + Math.cos(a) * far, at.y + Math.sin(a) * far); }); }, BACK);
};

const protection: Show = (scene, at, might, ms) => {
  // One pair of wings, then two, then three like the highest angels.
  wings(scene, at, might === 1 ? 74 : 98, ms);
  if (might >= 2) wings(scene, { ...at, y: at.y + 10 }, 96, ms, 0xffd27a, true);
  if (might >= 3) film(scene, ms, (g, t) => { const open = Phaser.Math.Easing.Back.Out(Math.min(1, t * 2.6)); for (const way of [-1, 1]) for (let i = 0; i < 6; i++) { const a = -0.42 + i * 0.16 + Math.sin(t * 9) * 0.05; const far = (188 - i * 17) * open; const [x, y] = [at.x + way * 8, at.y]; for (const [w, tint] of [[13, 0xffc95a], [8, i % 2 ? 0xfff6d8 : WHITE]]) g.fillStyle(tint, seen(t)).fillPoints([at2(x, y), at2(x + way * Math.cos(a) * far * 0.55, y + Math.sin(a) * far * 0.55 - w), at2(x + way * Math.cos(a) * far, y + Math.sin(a) * far), at2(x + way * Math.cos(a) * far * 0.55, y + Math.sin(a) * far * 0.55 + w)], true); } }, BACK);
  const top = Math.max(72, at.y - 60 * at.scale);
  film(scene, ms, (g, t) => { for (let i = 0; i < might; i++) g.lineStyle(5, 0xffb52e, 0.4 * seen(t)).strokeEllipse(at.x, top - i * 7, 42 + i * 18, 12 + i * 4).lineStyle(2.4, 0xfff3b8, seen(t)).strokeEllipse(at.x, top - i * 7, 42 + i * 18, 12 + i * 4); });
  motes(scene, at, 0xffe59a, 14 + might * 12, ms);
  if (might < 2) return;
  dim(scene, 0x1c1a34, 0.6, ms);
  runes(scene, at, 0xffd23e, might, ms);
  if (might < 3) return;
  feathers(scene, 36, ms);
  shockwave(scene, at.x, low(at), 0xfff0b0, 520, ms * 0.6);
};

const favor: Show = (scene, at, might, ms) => {
  if (might >= 2) { dim(scene, 0x0d1236, 0.72, ms); runes(scene, at, 0xfff0a0, might, ms); starSign(scene, at, ms); }
  // Stars fall to them out of the sky.
  const stars = many(might >= 2 ? 22 : 7, (i) => ({ x: i ? some(-1, 1) * (might >= 2 ? 170 : 40) : 0, start: i ? Math.random() * 0.5 : 0, r: i ? some(4, 9) : 13 }));
  film(scene, ms, (g, t) => { for (const s of stars) {
    const k = since(t, s.start, 0.24);
    if (!k) continue;
    const end = Math.abs(s.x) < 40 ? at.y - 10 : low(at);
    const [x, y] = [at.x + s.x + (1 - k) * 70, end * k * k];
    if (k < 1) { for (let q = 1; q < 6; q++) g.fillStyle(0xffe9a0, 0.4 - q * 0.06).fillCircle(x + q * 6, y - q * 9 * k, s.r * (0.8 - q * 0.12)); outlined(g, 0xc98a1a, 0xfffbe0, 1, (r) => star(g, x, y, r, t * 14), s.r); }
    else { const z = since(t, s.start + 0.24, 0.16); if (z < 1) { g.fillStyle(0xfff6c8, 1 - z); star(g, x, end, s.r * (1 + z * 3), 0, 4, 0.18); } }
  } });
  motes(scene, at, 0xfff0a0, 16 + might * 12, ms);
};

const antidote: Show = (scene, at, _might, ms) => {
  runes(scene, at, 0x8ff0c0, 1, ms);
  // The poison is drawn out, turns clear, and pops.
  const drops = many(30, (i) => ({ a: i * 2.4, start: (i / 30) * 0.5, r: some(3, 7) }));
  film(scene, ms, (g, t) => { for (const d of drops) {
    const k = since(t, d.start, 0.42);
    if (!k || k === 1) continue;
    const [x, y] = [at.x + Math.cos(d.a + k * 4) * (14 + k * 46), at.y + 30 - k * 100];
    outlined(g, k < 0.5 ? 0x24400f : 0x2f8f86, k < 0.5 ? 0x7dbb2c : 0xc8fff0, Math.min(1, (1 - k) * 4), (r) => g.fillCircle(x, y, r), d.r);
    g.fillStyle(WHITE, 1 - k).fillRect(x - 2, y - 2, 2, 2);
  } });
  motes(scene, at, 0xa8ffe0, 26, ms);
};

const dispel: Show = (scene, at, _might, ms) => {
  dim(scene, 0x120f30, 0.6, ms);
  const r = 62;
  const bits = many(40, (i) => ({ a: (i / 40) * TURN, far: some(60, 190), turn: some(-6, 6) }));
  film(scene, ms, (g, t) => {
    if (t < 0.42) {
      // A seal appears over them, strains, and breaks.
      const a = Math.min(1, t * 9);
      const wob = t > 0.28 ? some(-3, 3) : 0;
      for (const [far, thick, tint] of [[1, 4, 0x8f7bff], [0.86, 1.5, WHITE], [0.5, 2, 0x8f7bff]]) g.lineStyle(thick, tint, a).strokeCircle(at.x + wob, at.y, r * far);
      for (const way of [0, Math.PI / 3]) g.lineStyle(2, 0xcfc4ff, a).strokePoints(many(4, (i) => at2(at.x + wob + Math.cos(way + (i / 3) * TURN + t * 7) * r * 0.86, at.y + Math.sin(way + (i / 3) * TURN + t * 7) * r * 0.86)));
      if (t > 0.28) for (let i = 0; i < 5; i++) jag(g, at, { x: at.x + Math.cos(i * 1.26) * r, y: at.y + Math.sin(i * 1.26) * r }, 8, 1);
      return;
    }
    const k = since(t, 0.42, 0.45);
    for (const b of bits) { const [x, y] = [at.x + Math.cos(b.a) * (r + b.far * k), at.y + Math.sin(b.a) * (r + b.far * k * 0.7) + 50 * k * k]; g.fillStyle(b.far % 2 < 1 ? 0xcfc4ff : WHITE, 1 - k); star(g, x, y, 8, b.turn * k, 3, 0.4); }
  });
  scene.time.delayedCall(ms * 0.42, () => { shockwave(scene, at.x, at.y, 0xcfc4ff, 420, 480); });
};

const resurrect: Show = (scene, at, _might, ms) => sunrise(scene, at, ms);

const soulRend: Show = (scene, at, _might, ms, dir) => {
  dim(scene, 0x07030c, 0.9, ms);
  // Three great rents are torn in the air, right through them.
  film(scene, ms, (g, t) => { for (let i = 0; i < 3; i++) { const k = since(t, 0.06 + i * 0.06, 0.1); if (!k) continue; const x = at.x - 46 + i * 40; const [y0, y1] = [at.y - 84, at.y - 84 + 160 * k]; for (const [w, tint, a] of [[13, 0x7af0ff, 0.35], [8, 0xc8fbff, 1], [4.5, 0x04141c, 1]]) g.fillStyle(tint, a * seen(t)).fillPoints([at2(x + 30, y0), at2(x + 15 - 15 * k + w, (y0 + y1) / 2), at2(x + 30 - 44 * k, y1), at2(x + 15 - 15 * k - w, (y0 + y1) / 2)], true); } }, BACK);
  // A pale shape is torn up out of the body.
  const soul = moving(scene, 'wraith', at.x, at.y + 6).setDepth(FRONT).setScale(0.3).setAlpha(0);
  const pale = glow(scene, 80, 0x7af0ff, 0).setDepth(FRONT);
  const rise = { t: 0 };
  scene.tweens.add({ targets: rise, t: 1, delay: ms * 0.24, duration: ms * 0.72, onUpdate: () => {
    const { t } = rise;
    soul.setPosition(at.x - dir * 16 * t + Math.sin(t * 20) * 5, at.y + 6 - t * 58).setScale(0.45 + Math.min(0.6, t * 1.4)).setAlpha(Math.min(0.9, t * 5, (1 - t) * 4));
    pale.setPosition(soul.x, soul.y).setAlpha(soul.alpha * 0.5);
  }, onComplete: () => { soul.destroy(); pale.destroy(); } });
  scene.time.delayedCall(ms * 0.24, () => { scene.cameras.main.shake(500, 0.012); shockwave(scene, at.x, at.y, 0x7af0ff, 380, 520); });
};

const taunt: Show = (scene, at, _might, ms) => {
  dim(scene, 0x3a0808, 0.5, ms);
  for (let i = 0; i < 3; i++) scene.time.delayedCall(i * 170, () => shockwave(scene, at.x, at.y, 0xff5a5a, 300, 480));
  const [x, y] = [at.x + 26 * at.scale, Math.max(80, at.y - 46 * at.scale)];
  // The mark of a temper about to go.
  film(scene, ms, (g, t) => { const s = 11 * (1 + Math.abs(Math.sin(t * 20)) * 0.35); for (const [fat, tint] of [[8, 0x3a0808], [4, 0xff3a3a]]) for (const [h, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.lineStyle(fat, tint, seen(t)).strokePoints([at2(x + h * s, y + v * 3), at2(x + h * 4, y + v * 4), at2(x + h * 3, y + v * s)]); });
};

/** To arms: the flag is planted and swords are raised all round it. */
const rally: Show = (scene, at, _might, ms) => {
  dim(scene, 0x2c1a06, 0.5, ms);
  banner(scene, at, ms);
  const ground = low(at) - 14;
  const swords = many(8, (i) => ({ x: at.x + (i - 3.5) * 30, start: 0.16 + Math.abs(i - 3.5) * 0.045, tall: 78 - Math.abs(i - 3.5) * 7 }));
  film(scene, ms, (g, t) => { for (const s of swords) {
    const up = Phaser.Math.Easing.Back.Out(since(t, s.start, 0.14));
    if (up < 0.35) continue;
    // All of them are thrust up together, twice.
    const cheer = Math.max(0, Math.sin(since(t, 0.45, 0.36) * TURN * 2)) * 11;
    const hilt = ground + (1 - up) * 60 - 8 - cheer;
    const tip = hilt - s.tall * up;
    const a = seen(t);
    for (const [w, tint] of [[5, 0x2a1a10], [3.4, 0xb8c4d8]]) g.fillStyle(tint, a).fillPoints([at2(s.x - w, hilt), at2(s.x - w, tip + 9), at2(s.x, tip - (w > 4 ? 2 : 0)), at2(s.x + w, tip + 9), at2(s.x + w, hilt)], true);
    g.fillStyle(WHITE, a).fillRect(s.x - 1, tip + 8, 1.6, hilt - tip - 8).fillStyle(0x2a1a10, a).fillRect(s.x - 11, hilt - 2, 22, 7).fillRect(s.x - 3, hilt, 6, 16).fillStyle(0xffc93c, a).fillRect(s.x - 9, hilt, 18, 3);
    const gleam = since(t, s.start + 0.12, 0.12);
    if (gleam && gleam < 1) { g.fillStyle(0xfff3b8, 1); star(g, s.x, tip + 4, 11 * Math.sin(gleam * Math.PI), gleam * 2, 4, 0.2); }
  } }, BACK);
  for (const k of [0.5, 0.68]) scene.time.delayedCall(ms * k, () => shockwave(scene, at.x, low(at), 0xffd23e, 360, 420));
};
/** Their own heart is given away, and goes up as light. */
const sacrifice: Show = (scene, at, _might, ms) => {
  dim(scene, 0x2a0a12, 0.65, ms);
  runes(scene, at, 0xffb0c0, 2, ms);
  film(scene, ms, (g, t) => { const up = Phaser.Math.Easing.Sine.InOut(since(t, 0.25, 0.6)); const r = (19 + Math.abs(Math.sin(t * 16)) * 6) * Math.min(1, t * 6); const a = 1 - since(t, 0.72, 0.2); for (const [k, tint, alpha] of [[2, 0xffd0a0, 0.3], [1.3, 0x7a1024, 1], [1, 0xe83a50, 1], [0.6, 0xffa0a8, 0.9]]) { g.fillStyle(tint, alpha * a); heart(g, at.x, at.y - 4 - up * 62, r * k); } });
  scene.time.delayedCall(ms * 0.45, () => { beam(scene, at, 0xffd0a0, 22, ms * 0.5); motes(scene, at, 0xffb0c0, 40, ms * 0.5, 54); });
};
/** Slow breath in, slow breath out. */
const calm: Show = (scene, at, _might, ms) => {
  dim(scene, 0x0a2440, 0.4, ms);
  runes(scene, at, 0x8fd0ff, 2, ms);
  film(scene, ms, (g, t) => { for (let i = 0; i < 4; i++) { const k = (t * 1.6 + i / 4) % 1; g.lineStyle(3, 0xaee4ff, (1 - k) * 0.8 * seen(t)).strokeCircle(at.x, at.y, 22 + k * 82); } }, BACK);
  motes(scene, at, 0xaee4ff, 70, ms, 66);
};
const blood: Show = (scene, at, _might, ms) => {
  dim(scene, 0x2a0306, 0.7, ms);
  runes(scene, at, 0xe0202c, 2, ms);
  const drops = many(46, (i) => ({ a: i * 2.4, start: (i / 46) * 0.5, r: some(2.5, 6) }));
  film(scene, ms, (g, t) => { for (const d of drops) { const k = since(t, d.start, 0.42); if (k > 0 && k < 1) outlined(g, 0x3a0408, 0xe0202c, Math.min(1, (1 - k) * 4), (r) => g.fillCircle(at.x + Math.cos(d.a + k * 6) * (56 - k * 44), low(at) - k * 96, r), d.r); } });
};

const feast: Show = (scene, at, might, ms) => {
  runes(scene, at, 0xffc93c, might, ms);
  // Apples, drumsticks and loaves dance round them.
  film(scene, ms, (g, t) => { for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TURN + t * 6;
    const [x, y, s] = [at.x + Math.cos(a) * 72, at.y + Math.sin(a) * 30 - Math.abs(Math.sin(t * 16 + i)) * 12, seen(t)];
    if (i % 3 === 0) outlined(g, 0x4a0a0e, 0xe0303a, s, (r) => g.fillCircle(x, y, r), 8); else if (i % 3 === 1) outlined(g, 0x3a1c08, 0xb8682c, s, (r) => g.fillEllipse(x, y, r * 2.2, r * 1.5), 7); else outlined(g, 0x4a2a0a, 0xe8ae5a, s, (r) => g.fillEllipse(x, y, r * 2.8, r * 1.4), 6);
    if (i % 3 === 0) g.fillStyle(0x4fae3a, s).fillEllipse(x + 4, y - 9, 8, 4);
    if (i % 3 === 1) g.fillStyle(0xfff4e0, s).fillRect(x + 7, y - 2, 9, 4).fillCircle(x + 17, y - 3, 3).fillCircle(x + 17, y + 3, 3);
  } });
};

const SHOWS: Record<string, Show> = {
  haste, sleep, confusion, charm, fear, weakness, corrode, boost, feast, antidote, dispel, resurrect, taunt, combustion: (scene, at, _might, ms) => burstOut(scene, at, ms),
  rally, divine_favor: favor, divine_protection: protection, soul_rend: soulRend, deep_freeze: deepFreeze, lightning_form: stormForm,
  shield: (scene, at, might, ms, dir, element) => (might < 2 ? greatShield : guard)(0x7fb2ff)(scene, at, might, ms, dir, element), into_the_shell: (scene, at, _might, ms) => shellUp(scene, at, ms), ice_shield: iceShield, elemental_shield: wards, poison_weapon: (scene, at, _might, ms) => venomBlade(scene, at, ms),
  plague: (scene, at, _might, ms) => { dim(scene, 0x1c1c0c, 0.7, ms); swarm(scene, at, ms); },
  smoke_screen: (scene, at, _might, ms) => { smoke(scene, at, [0x6a7282, 0x9aa2b2, 0xc4cad6], 46, ms, 84); shockwave(scene, at.x, low(at), 0xb8bfcc, 200, ms * 0.3); }, vanish: (scene, at, _might, ms) => leaves(scene, at, ms), shadow_step: (scene, at, _might, ms) => darkDoor(scene, at, ms),
  meditation: calm, blood_pact: blood, sacrifice,
};
const familyOf = (skillId = '') => skillId.split(':')[0].replace(/_\d+$/, '');
export const hasShow = (skillId?: string) => familyOf(skillId) in SHOWS;
/** Plays a helping, hindering or tricky spell on someone. */
export function aid(scene: Phaser.Scene, at: Target, skillId: string | undefined, might: number, ms: number, dir: number, element: ElementType) { SHOWS[familyOf(skillId)]?.(scene, at, might, ms, dir, element); }
/** Healing above the first level: a burst that goes on, then a shower, then a pillar of light with little angels. */
export function greaterHealing(scene: Phaser.Scene, at: Target, level: number, ms: number) {
  if (level === 2) { sunburst(scene, at, ms); motes(scene, at, 0xffe06a, 22, ms); return; }
  if (level === 3) { dim(scene, 0x2a2110, 0.45, ms); holyRain(scene, at, ms); motes(scene, at, 0xffe06a, 24, ms, 60); return; }
  dim(scene, 0x14183a, 0.75, ms);
  runes(scene, at, 0xffd23e, 4, ms);
  beam(scene, at, 0xffe06a, 46, ms);
  angels(scene, at, 6, ms);
  feathers(scene, 14, ms);
  motes(scene, { ...at, x: WIDE / 2 }, 0xffe06a, 60, ms, WIDE / 2);
}

const WARDS = /^(shield|ice_shield|elemental_shield|divine_protection|into_the_shell)$/;
const CURSES = /^(confusion|charm|fear|weakness|corrode|soul_rend|taunt|blood_pact)$/;
export const isWard = (skillId?: string) => WARDS.test(familyOf(skillId));
/** What it sounds like when it takes hold. */
export function aidSound(skillId: string | undefined, might: number): SfxKind | undefined {
  const family = familyOf(skillId);
  if (family === 'sleep') return 'lullaby';
  if (WARDS.test(family)) return 'ward';
  if (CURSES.test(family)) return might >= 2 ? 'hex_big' : 'hex';
  if (/^(haste|boost|rally|feast|divine_favor|resurrect)$/.test(family)) return might >= 2 ? 'boon_big' : 'boon';
  if (/^(vanish|smoke_screen|shadow_step)$/.test(family)) return 'burst';
  return undefined;
}

/** Holy light that burns the dead: lances out of the sky, more of them with every level. */
export function smite(scene: Phaser.Scene, at: Target, might: number, ms: number) {
  dim(scene, 0x1c1a34, 0.45 + might * 0.12, ms);
  if (might >= 2) holyCross(scene, at, ms);
  const lances = many(might >= 2 ? 7 : 5, (i) => ({ x: i ? some(-1, 1) * (30 + might * 45) : 0, start: 0.05 + i * 0.055 }));
  film(scene, ms, (g, t) => { for (const l of lances) {
    const k = since(t, l.start, 0.09);
    const a = k * Math.min(1, Math.max(0, 1 - (t - l.start - 0.3) * 4));
    const [x, y] = [at.x + l.x, -90 + k * (low(at) + 90)];
    if (a > 0) g.fillStyle(0xffc93c, 0.5 * a).fillTriangle(x - 10, y - 92, x + 10, y - 92, x, y + 4).fillStyle(WHITE, a).fillTriangle(x - 5, y - 90, x + 5, y - 90, x, y).fillRect(x - 15, y - 82, 30, 5);
  } });
  shockwave(scene, at.x, low(at), 0xfff0a0, 120 + might * 130, ms * 0.5);
}

/** Life leaves someone in red drops, and flies back to whoever took it. */
export function drainLife(scene: Phaser.Scene, at: Target, might: number, ms: number, dir: number) {
  if (might >= 3) fangs(scene, at, ms);
  const drops = many(26 * might, (i) => ({ a: i * 2.4, start: (i / (20 * might)) * 0.5, r: some(1.5, 3.4 + might * 0.5), bend: some(-50, 50) }));
  const soft = many(5, () => glow(scene, 26, 0xff2030, 0));
  scene.time.delayedCall(ms, () => soft.forEach((o) => o.destroy()));
  film(scene, ms, (g, t) => { for (const d of drops) {
    const k = since(t, d.start, 0.45);
    if (!k || k === 1) continue;
    // Each drop is drawn out to a point along the way it flies, with a wet shine on it.
    const where = (u: number) => { const f = u * u; return at2(at.x + Math.cos(d.a) * 26 * (1 - f) - dir * f * 420, at.y + Math.sin(d.a) * 34 * (1 - f) + Math.sin(u * Math.PI) * d.bend); };
    const [p, q] = [where(k), where(Math.max(0, k - 0.022))];
    const far = Math.max(1, Math.hypot(q.x - p.x, q.y - p.y));
    const [nx, ny] = [(-(q.y - p.y) / far) * d.r, ((q.x - p.x) / far) * d.r];
    g.fillStyle(0x8a0a1a, 1).fillTriangle(p.x + nx, p.y + ny, p.x - nx, p.y - ny, q.x, q.y).fillStyle(0x3a0408, 1).fillCircle(p.x, p.y, d.r + 1).fillStyle(0xc01424, 1).fillCircle(p.x, p.y, d.r).fillStyle(0xff8a90, 1).fillCircle(p.x - d.r * 0.3, p.y - d.r * 0.35, d.r * 0.32);
    const light = soft[drops.indexOf(d)];
    light?.setPosition(p.x, p.y).setAlpha(0.5 * Math.sin(k * Math.PI));
  } });
}

const STREAM: Partial<Record<ElementType, readonly number[]>> = { ice: [0x1f5fa8, 0x74d4ff, 0xe8fbff], lightning: [0x8a6a10, 0xffe45c, 0xfffbe0] };
/** A dragon's own fire: a roaring stream, and from the third level a wall of flame that rolls right over them. */
function dragonFire(scene: Phaser.Scene, at: Target, level: number, ms: number, dir: number) {
  dim(scene, 0x2a0c12, 0.2 + level * 0.14, ms);
  const from = dir > 0 ? -40 : WIDE + 40;
  const n = 66 + level * 12;
  for (let i = 0; i < n; i++) scene.time.delayedCall((i / n) * ms * 0.6, () => {
    const lick = moving(scene, 'ball', from, at.y - 34 + some(-6, 6)).setOrigin(dir > 0 ? 0.7 : 0.3, 0.5).setFlipX(dir < 0).setScale(0.5).setDepth(i % 4 ? BACK : FRONT).setAlpha(i % 4 ? 1 : 0.8);
    const y = at.y + some(-1, 1) * (16 + level * 12);
    lick.setRotation(Math.atan2(y - lick.y, Math.abs(at.x - from)) * dir);
    scene.tweens.add({ targets: lick, x: at.x + dir * some(20, 110), y, scale: (some(0.55, 0.8) + level * 0.14) * (i % 4 ? 1 : 0.6), duration: some(260, 360), ease: 'Quad.easeOut' });
    scene.tweens.add({ targets: lick, alpha: 0, delay: 250, duration: 130, onComplete: () => lick.destroy() });
    if (i % 5 === 0) puff(scene, at.x + dir * some(0, 60), y - 20, { size: some(0.6, 1), ms: 900, delay: 260, rise: 60, drift: dir * 50, alpha: 0.55 });
  });
  scene.time.delayedCall(240, () => { boom(scene, at.x, at.y, 0.6 + level * 0.14); sparks(scene, at.x, at.y, 10 + level * 5, 90); });
  embers(scene, at.x, low(at), 60 + level * 16, 16 + level * 12, ms, 120);
  if (level >= 2) for (const [x, size] of [[-46, 0.7], [44, 0.62], [0, 0.9]]) flame(scene, at.x + x, low(at) - 2, { size, ms: ms * 0.7, delay: ms * 0.18, depth: BACK });
  if (level < 3) return;
  for (let i = 0; i < 15; i++) {
    const x = dir > 0 ? i * 36 - 20 : WIDE + 20 - i * 36;
    flame(scene, x, low(at) + (i % 2 ? 14 : -4), { size: i % 2 ? 0.75 : 1.35, ms: ms * 0.42, delay: ms * 0.1 + i * 42, depth: i % 2 ? FRONT : BACK, kind: i % 3 ? 'flames' : 'tongue' });
  }
  scene.time.delayedCall(ms * 0.3, () => scene.cameras.main.shake(500, 0.008 + level * 0.002));
}

/** Breath that pours over someone: first a gust, then flying lances, then a wave as high as they are. */
export function breath(scene: Phaser.Scene, at: Target, element: ElementType, level: number, ms: number, dir: number) {
  if (element !== 'ice' && element !== 'lightning') return dragonFire(scene, at, level, ms, dir);
  const tints = STREAM[element]!;
  const from = dir > 0 ? -30 : WIDE + 30;
  const bits = many((70 + level * 30) * (element === 'ice' ? 1 : 0.7), () => ({ start: Math.random() * 0.6, y: some(-1, 1), r: some(6, 12 + level * 2) * (element === 'ice' ? 1 : 0.5) }));
  film(scene, ms, (g, t) => { for (const [layer, tint] of tints.entries()) for (const b of bits) {
    const k = since(t, b.start, 0.24);
    if (!k || k === 1) continue;
    const x = from + dir * k * (Math.abs(at.x - from) + 90);
    const y = at.y - 24 * (1 - k) + b.y * (8 + k * (30 + level * 13));
    const r = b.r * (0.5 + k) * (1 - layer * 0.28);
    g.fillStyle(tint, 0.75 * Math.min(1, (1 - k) * 4));
    if (element === 'ice') star(g, x, y, r, k * 6, 6, 0.35); else g.fillCircle(x, y, r);
  } });
  if (element === 'lightning') film(scene, ms * 0.75, (g, t) => { for (let i = 0; i < 1 + level; i++) jag(g, { x: from, y: at.y - 22 }, { x: at.x + some(-20, 20), y: at.y + some(-34, 34) }, 12, 2.4 * seen(t)); });
  if (level < 2) return;
  dim(scene, element === 'ice' ? 0x0a2348 : 0x0a0a24, 0.4 + level * 0.09, ms);
  if (level === 2 && element === 'ice') for (let i = 0; i < 4 + level * 3; i++) {
    const lance = crystal(scene, some(44, 74), 14);
    const y = at.y + some(-46, 46);
    lance.setPosition(from, y - 20).setRotation(dir > 0 ? 0 : Math.PI);
    scene.tweens.add({ targets: lance, x: at.x + dir * some(10, 130), y, delay: ms * 0.12 + i * ms * 0.04, duration: 210, onComplete: () => { shockwave(scene, lance.x, lance.y, tints[2], 70, 200); lance.destroy(); } });
  }
  if (level < 3) return;
  // The third level rolls right over them: ice rears up out of the ground, lightning strikes its way across.
  if (element === 'ice') for (let i = 0; i < 26; i++) {
    const x = dir > 0 ? i * 20 - 10 : WIDE + 10 - i * 20;
    const near = i % 3 === 0;
    const tall = near ? some(34, 56) : some(80, 138);
    const spike = crystal(scene, tall, tall * 0.26).setRotation(-Math.PI / 2 + dir * some(0.15, 0.5)).setPosition(x, low(at) + (near ? 24 : 10)).setScale(0.1).setDepth(near ? FRONT : BACK).setVisible(false);
    scene.tweens.chain({ targets: spike, onComplete: () => spike.destroy(), tweens: [{ y: spike.y - tall * 0.42, scale: 1, delay: ms * 0.1 + i * 26, duration: 130, ease: 'Back.easeOut', onStart: () => spike.setVisible(true) }, { alpha: 0, delay: ms * 0.3, duration: 200 }] });
  } else for (let i = 0; i < 12; i++) scene.time.delayedCall(ms * 0.08 + i * 60, () => {
    const x = dir > 0 ? i * 44 : WIDE - i * 44;
    const [top, foot] = [x + some(-50, 50), low(at) + some(-4, 16)];
    film(scene, 260, (g, t) => { jag(g, { x: top, y: -10 }, { x, y: foot }, 26, 4.5 * (1 - t)); jag(g, { x: top, y: -10 }, { x: x + some(-26, 26), y: foot - some(0, 60) }, 34, 2 * (1 - t)); }, i % 3 ? BACK : FRONT);
    shockwave(scene, x, foot, tints[1], 60, 260);
    sparks(scene, x, foot, 6, 60);
  });
  scene.time.delayedCall(ms * 0.3, () => scene.cameras.main.shake(500, 0.008 + level * 0.002));
}

/** The cone of cold reaching someone: wider and fuller with every level. All of it flies the way the wind blows. */
export function coneHits(scene: Phaser.Scene, at: Target, level: number, ms: number, dir: number) {
  dim(scene, 0x0a2348, 0.22 + level * 0.12, ms);
  const tip = { x: dir > 0 ? -90 : WIDE + 90, y: at.y - 14 };
  coneOfCold(scene, tip, dir, level, ms);
  // Ice caught in the storm races past them, near and far. The highest levels carry huge pieces.
  const open = coneOpen(level);
  const pieces = many(level * 9, (i) => ({ long: level > 2 && i % 4 === 0 ? some(70, level > 3 ? 150 : 100) : some(16, 30 + level * 6), lean: (i / (level * 9 - 1) - 0.5) * 1.9 * open, start: some(0, 0.62) }));
  for (const p of pieces) {
    const shard = crystal(scene, p.long, p.long * 0.24).setRotation((dir > 0 ? 0 : Math.PI) + p.lean * dir).setPosition(tip.x, tip.y).setDepth(p.long > 60 || Math.random() < 0.4 ? BACK : FRONT);
    scene.tweens.add({ targets: shard, x: tip.x + dir * Math.cos(p.lean) * 760, y: tip.y + Math.sin(p.lean) * 760, delay: ms * p.start, duration: some(420, 620), onComplete: () => shard.destroy() });
  }
  if (level < 3) return;
  scene.time.delayedCall(ms * 0.15, () => scene.cameras.main.shake(500, 0.004 + level * 0.002));
  if (level < 4) return;
  // Ice builds up on them and is blown out behind them in long spikes.
  for (let i = 0; i < 13; i++) {
    const [y, long] = [at.y - 46 + (i * 41) % 96, some(60, 118)];
    const slant = Math.atan2((y - at.y) * 0.35, long);
    const spike = crystal(scene, long, some(16, 26)).setDepth(BACK).setRotation(dir > 0 ? slant : Math.PI - slant).setPosition(at.x, y).setScale(0.1);
    scene.tweens.chain({ targets: spike, onComplete: () => spike.destroy(), tweens: [{ x: at.x + dir * long * 0.42, scale: 1, delay: ms * some(0.16, 0.42), duration: ms * 0.12, ease: 'Back.easeOut', onStart: () => spike.setVisible(true) }, { alpha: 0, delay: ms * 0.3, duration: ms * 0.14 }] });
    spike.setVisible(false);
  }
}
