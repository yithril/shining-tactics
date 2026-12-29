import Phaser from 'phaser';
import type { SpellSpot } from '../schemas/gameSchemas';
import { embers, flame, flyingFire, shed, smoke, sparks } from './fire';
import { moving, sizeOf, still } from './painted';

/** Magic for the battle close-up, drawn by the game so it costs no pictures. */
interface Spot { x: number; y: number }
const DEEP = 0x1f5fa8;
const ICE = 0x74d4ff;
const PALE = 0xc9f4ff;
const WHITE = 0xffffff;
export const FRONT = 4;
/** Behind everyone. The place itself lies at FAR, and what darkens it at SHADE. */
export const BACK = -1;
export const SHADE = -1.5;
export const FAR = -2;
/** The boxes with names, health and words stay readable whatever goes on. */
export const BOXES = 4.8;

export type Pen = Phaser.GameObjects.Graphics;
export const TURN = Math.PI * 2;
export const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
export const at2 = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
/** Comes in quickly, stays, and fades. */
export const seen = (t: number) => Phaser.Math.Clamp(Math.min(t * 7, (1 - t) * 3.5), 0, 1);
/** How far something that starts late has come. */
export const since = (t: number, start: number, long: number) => Phaser.Math.Clamp((t - start) / long, 0, 1);

/** Draws something anew all the time from start (0) to end (1), then clears it away. */
export function film(scene: Phaser.Scene, ms: number, paint: (g: Pen, t: number) => void, depth = FRONT) {
  const g = scene.add.graphics().setDepth(depth);
  const clock = { t: 0 };
  scene.tweens.add({ targets: clock, t: 1, duration: Math.max(1, ms), onUpdate: () => { g.clear(); paint(g, clock.t); }, onComplete: () => g.destroy() });
}

/** Dims or tints the place behind everyone, then lets the light back in. */
export function dim(scene: Phaser.Scene, color: number, alpha: number, ms: number) {
  const dark = scene.add.rectangle(480 / 2, 270 / 2, 480, 270, color).setAlpha(0);
  dark.setDepth(SHADE);
  scene.tweens.chain({ targets: dark, onComplete: () => dark.destroy(), tweens: [{ alpha, duration: ms * 0.15 }, { alpha: 0, delay: ms * 0.5, duration: ms * 0.35 }] });
}

/** A ring racing outward along the ground. */
export function shockwave(scene: Phaser.Scene, x: number, y: number, color: number, wide: number, ms: number) {
  film(scene, ms, (g, t) => {
    const k = 1 - (1 - t) ** 2;
    const [rx, ry] = [20 + (wide / 2 - 20) * k, 6 + (wide / 7.6 - 6) * k];
    const thick = 0.24 - 0.12 * k;
    const spot = (i: number, r: number) => at2(x + Math.cos((i / 48) * TURN) * rx * r, y + Math.sin((i / 48) * TURN) * ry * r);
    g.fillStyle(color, 1 - k);
    // Drawn piece by piece, since a thick outline leaves stray marks where it bends sharply.
    for (let i = 0; i < 48; i++) g.fillPoints([spot(i, 1), spot(i + 1, 1), spot(i + 1, 1 - thick), spot(i, 1 - thick)], true);
  });
}

const run = (scene: Phaser.Scene, targets: object, duration: number, props: Record<string, unknown>) =>
  new Promise<void>((done) => scene.tweens.add({ targets, duration: Math.max(1, duration), ...props, onComplete: () => done() }));

/** A long crystal pointing right: rough, cracked and frosted. The smallest bits are only a glint, drawn plainly. */
export function crystal(scene: Phaser.Scene, length: number, thick: number): Bolt {
  if (length >= 26) {
    const { w, h } = sizeOf('shard');
    const k = length / w;
    return scene.add.container(0, 0, [still(scene, 'shard', 0, 0).setScale(k, Phaser.Math.Clamp((thick * 1.25) / h, k * 0.8, k * 1.5) * (Math.random() < 0.5 ? -1 : 1))]).setDepth(FRONT);
  }
  const g = scene.add.graphics().setDepth(FRONT);
  const gem = (color: number, l: number, t: number, dy = 0) => {
    const at = (x: number, y: number) => new Phaser.Math.Vector2(x * l, y * t + dy);
    g.fillStyle(color, 1).fillPoints([at(0.5, 0), at(0.2, -0.5), at(-0.32, -0.36), at(-0.5, 0), at(-0.32, 0.36), at(0.2, 0.5)], true);
  };
  gem(DEEP, length + 3, thick + 3);
  gem(ICE, length, thick);
  gem(PALE, length * 0.8, thick * 0.45, -thick * 0.16);
  return g;
}

/** Cold air rolling off something, low over the ground. */
export function frost(scene: Phaser.Scene, x: number, y: number, wide: number, n: number, ms: number) {
  for (let i = 0; i < n; i++) smoke(scene, x + Phaser.Math.FloatBetween(-wide, wide), y - Phaser.Math.Between(0, 12), { size: Phaser.Math.FloatBetween(0.6, 1.05), ms: ms * 0.7, delay: Math.random() * ms * 0.35, rise: Phaser.Math.Between(4, 20), drift: Phaser.Math.Between(-46, 46), alpha: 0.42, depth: i % 3 ? BACK : FRONT, tint: 0xd8f4ff });
}

/** A glowing ball, for magic that is not ice. */
function ball(scene: Phaser.Scene, color: number, r: number) {
  const g = scene.add.graphics().setDepth(FRONT);
  g.fillStyle(color, 0.3).fillCircle(0, 0, r * 1.6);
  g.fillStyle(color, 1).fillCircle(0, 0, r);
  g.fillStyle(WHITE, 0.75).fillCircle(-r * 0.2, -r * 0.2, r * 0.5);
  return g;
}
const FLAMES = [0x8f2413, 0xe04a1c, 0xff8a3c, 0xffd75e, 0xfff6cf];
/** A single burning flame, for anything small that is on fire. */
export function fireball(scene: Phaser.Scene, r: number) {
  const k = r / 26;
  return scene.add.container(0, 0, [glow(scene, r * 2.6, FLAMES[2], 0.5), moving(scene, 'tongue', 0, r * 1.3).setOrigin(0.5, 1).setScale(k)]).setDepth(FRONT);
}
/** Repaints something a few times a second for as long as it is there, so it never looks like a still picture. */
export function alive(scene: Phaser.Scene, every: number, paint: (g: Phaser.GameObjects.Graphics) => void) {
  const g = scene.add.graphics().setDepth(FRONT);
  let next = 0;
  const tick = (time: number) => {
    if (time < next) return;
    next = time + every;
    paint(g.clear());
  };
  tick(0);
  scene.events.on('update', tick);
  g.once('destroy', () => scene.events.off('update', tick));
  return g;
}

const SPARK = 0xffe45c;
const HOT = 0xfffbe0;
/** Splits a line in the middle again and again, each time throwing the middle aside, which is how lightning really bends. */
function broken(from: Spot, to: Spot, wild: number): Phaser.Math.Vector2[] {
  let points = [at2(from.x, from.y), at2(to.x, to.y)];
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  let aside = Math.min(long * 0.22, wild * 1.9);
  for (let bit = long; bit > 9 && points.length < 90; bit /= 2) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const far = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const off = Phaser.Math.FloatBetween(-aside, aside);
      next.push(at2((a.x + b.x) / 2 - ((b.y - a.y) / far) * off, (a.y + b.y) / 2 + ((b.x - a.x) / far) * off), b);
    }
    points = next;
    aside *= 0.58;
  }
  return points;
}
/** Lightning: a soft glow, a yellow edge and a thin white middle, with forks that tear off to the side. Never the same twice. */
export function jag(g: Phaser.GameObjects.Graphics, from: Spot, to: Spot, wild: number, thick: number) {
  const points = broken(from, to, wild);
  const draw = (line: Phaser.Math.Vector2[], fat: number) => {
    g.lineStyle(fat * 5.5, 0xffa92e, 0.09).strokePoints(line);
    g.lineStyle(fat * 3, SPARK, 0.24).strokePoints(line);
    g.lineStyle(fat * 1.45, SPARK, 1).strokePoints(line);
    g.lineStyle(Math.max(1, fat * 0.62), HOT, 1).strokePoints(line);
  };
  if (thick >= 1.8) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const long = Math.max(1, Math.hypot(dx, dy));
    for (let i = 3; i < points.length - 2; i++) {
      if (Math.random() > 0.11) continue;
      const turn = Math.atan2(dy, dx) + Phaser.Math.RND.sign() * Phaser.Math.FloatBetween(0.35, 1);
      const far = long * Phaser.Math.FloatBetween(0.08, 0.22);
      draw(broken(points[i], { x: points[i].x + Math.cos(turn) * far, y: points[i].y + Math.sin(turn) * far }, wild * 0.7), thick * 0.45);
    }
  }
  draw(points, thick);
  return points;
}
/** A ball of lightning that spits short sparks in every direction. */
const sparkBall = (scene: Phaser.Scene, r: number) => alive(scene, 50, (g) => {
  g.fillStyle(SPARK, 0.2).fillCircle(0, 0, r * 2.1).fillStyle(SPARK, 1).fillCircle(0, 0, r * 0.9).fillStyle(HOT, 1).fillCircle(0, 0, r * 0.62);
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const far = r * Phaser.Math.FloatBetween(1.5, 2.6);
    jag(g, { x: Math.cos(a) * r * 0.6, y: Math.sin(a) * r * 0.6 }, { x: Math.cos(a) * far, y: Math.sin(a) * far }, 5, 1.5);
  }
});

const GLOOM = [0x14081f, 0x3a1261, 0x7a2fc4, 0xc98bff];
/** A whirlpool of darkness, turning and pulling everything in. */
export function darkBall(scene: Phaser.Scene, r: number) {
  const k = (r * 3) / sizeOf('vortex').w;
  const whirls = [still(scene, 'vortex', 0, 0, 1).setScale(k * 1.25).setAlpha(0.45), still(scene, 'vortex', 0, 0, 0).setScale(k)];
  const all = scene.add.container(0, 0, [glow(scene, r * 2.6, GLOOM[2], 0.55), ...whirls]).setDepth(FRONT);
  whirls.forEach((w, i) => scene.tweens.add({ targets: w, angle: i ? 360 : -360, duration: i ? 620 : 1100, repeat: -1 }));
  all.once('destroy', () => scene.tweens.killTweensOf(whirls));
  return all;
}

/** What flies: a crystal when no colour is given, fire, lightning, darkness, or a ball of that colour. */
export interface Missile { spot: SpellSpot; color?: number; fire?: boolean; of?: 'lightning' | 'shadow'; /** Stronger spells throw something bigger. */ size?: number; /** Which way fire flies. */ way?: number }
export type Bolt = Phaser.GameObjects.Graphics | Phaser.GameObjects.Container;
const shape = (scene: Phaser.Scene, m: Missile, length: number, width: number): Bolt => {
  if (m.fire) return flyingFire(scene, m.way ?? 1, 0.42 * (m.size ?? 1));
  const [long, thick] = [length, width].map((v) => v * (m.size ?? 1));
  const r = thick * 0.8;
  if (m.of === 'lightning') return sparkBall(scene, r);
  if (m.of === 'shadow') return darkBall(scene, r);
  return m.color === undefined ? crystal(scene, long, thick) : ball(scene, m.color, r);
};

/** Where magic takes shape around the one casting it. */
export function spotAt(at: Spot & { scale: number }, dir: number, spot: SpellSpot): Spot {
  if (spot === 'hand') return { x: at.x + dir * 62, y: at.y - 34 };
  if (spot === 'ground') return { x: at.x + dir * 78 * at.scale, y: at.y + 36 * at.scale };
  // Never up under the names and health at the top.
  return { x: at.x + dir * 30, y: Math.max(66, at.y - 78 * at.scale) };
}

/** Power is pulled in and grows into something to throw, which waits near the caster. */
export async function formBolt(scene: Phaser.Scene, at: Spot & { scale: number }, dir: number, ms: number, m: Missile) {
  const to = spotAt(at, dir, m.spot);
  const upright = m.spot === 'ground' || m.spot === 'sky';
  const bolt = shape(scene, m, 58, 18).setPosition(to.x, to.y).setScale(0).setRotation(m.fire ? 0 : upright ? -Math.PI / 2 : dir > 0 ? 0 : Math.PI);
  for (let i = 0; i < 22; i++) {
    const angle = i * 2.4;
    const far = 46 + (i % 4) * 11;
    const flake = scene.add.rectangle(to.x + Math.cos(angle) * far, to.y + Math.sin(angle) * far * 0.8, i % 3 ? 3 : 5, i % 3 ? 3 : 5, i % 2 ? (m.color ?? PALE) : WHITE).setDepth(FRONT).setAlpha(0);
    scene.tweens.add({ targets: flake, x: to.x, y: to.y, alpha: { from: 1, to: 0.7 }, delay: (i / 22) * ms * 0.6, duration: Math.max(1, ms * 0.35), ease: 'Quad.easeIn', onComplete: () => flake.destroy() });
  }
  await run(scene, bolt, ms, { scale: 1, ease: 'Back.easeOut' });
  return bolt;
}

/** Leaves small bits hanging in the air behind something flying. */
function trail(scene: Phaser.Scene, bolt: Spot, m: Missile) {
  if (m.fire) { shed(scene, bolt, m.way ?? 1); return; }
  if (m.of === 'shadow' && Math.random() < 0.6) smoke(scene, bolt.x, bolt.y, { size: Phaser.Math.FloatBetween(0.3, 0.55), ms: 420, rise: 8, alpha: 0.8, tint: Phaser.Math.RND.pick([0x4a2278, 0x2a1048]) });
  if (!m.of && m.color === undefined && Math.random() < 0.5) smoke(scene, bolt.x, bolt.y, { size: 0.4, ms: 460, rise: 4, alpha: 0.4, tint: 0xd8f4ff });
  const bit = scene.add.rectangle(bolt.x + Phaser.Math.Between(-8, 8), bolt.y + Phaser.Math.Between(-7, 7), 4, 4, m.color ?? (Math.random() < 0.5 ? PALE : ICE)).setDepth(FRONT);
  scene.tweens.add({ targets: bit, y: bit.y + 12, alpha: 0, duration: 320, onComplete: () => bit.destroy() });
}

/** Leaves the caster: across the screen, up into the sky, or down into the ground. */
export async function throwBolt(scene: Phaser.Scene, bolt: Bolt, dir: number, ms: number, m: Missile) {
  const to = m.spot === 'sky' ? { y: -70 } : m.spot === 'ground' ? { y: bolt.y + 44, scale: 0.2, alpha: 0 } : { x: dir > 0 ? 540 : -60, y: bolt.y - 16 };
  await run(scene, bolt, ms, { ...to, ease: 'Quad.easeIn', onUpdate: () => trail(scene, bolt, m) });
  bolt.destroy();
}

/** Straight from one to the other, when both can be seen. Resolves as it hits. */
export async function hurlBolt(scene: Phaser.Scene, bolt: Bolt, at: Spot, ms: number, m: Missile) {
  bolt.setRotation(m.color === undefined ? Math.atan2(at.y - bolt.y, at.x - bolt.x) : 0);
  await run(scene, bolt, ms, { x: at.x, y: at.y - 6, scale: 1.5, ease: 'Quad.easeIn', onUpdate: () => { trail(scene, bolt, m); trail(scene, bolt, m); } });
  bolt.destroy();
}

/** Into the target, from wherever it was sent. Resolves as it hits. */
export async function landBolt(scene: Phaser.Scene, at: Spot & { scale: number }, dir: number, ms: number, m: Missile) {
  const to = { x: at.x - dir * 18, y: at.y - 6 };
  const from = m.spot === 'sky' ? { x: at.x - dir * 36, y: -60 } : m.spot === 'ground' ? { x: at.x, y: at.y + 78 * at.scale } : { x: dir > 0 ? -60 : 540, y: at.y - (m.spot === 'head' ? 96 : 58) };
  const bolt = shape(scene, m, 66, 20).setPosition(from.x, from.y).setRotation(m.fire ? 0 : Math.atan2(to.y - from.y, to.x - from.x));
  await run(scene, bolt, ms, { ...to, onUpdate: () => trail(scene, bolt, m) });
  bolt.destroy();
}

/** Magic that does no harm still falls from the sky or rises from the ground. */
export function pour(scene: Phaser.Scene, at: Spot & { scale: number }, color: number, ms: number, down: boolean) {
  for (let i = 0; i < 30; i++) {
    const x = at.x + Phaser.Math.Between(-36, 36);
    const [from, to] = down ? [-10, at.y + 40 * at.scale] : [at.y + 58 * at.scale, at.y - 74 * at.scale];
    const bit = scene.add.rectangle(x, from, 3, down ? 16 : 9, i % 3 ? color : WHITE).setDepth(FRONT).setAlpha(0);
    scene.tweens.add({ targets: bit, y: to, alpha: { from: 1, to: 0.15 }, delay: (i / 30) * ms * 0.5, duration: Math.max(1, ms * 0.5), onComplete: () => bit.destroy() });
  }
}

/** Fire flares up around someone, behind and in front of them, and dies down again. */
export function blazeUp(scene: Phaser.Scene, at: Spot & { scale: number }, ms: number) {
  const ground = at.y + 58 * at.scale;
  for (const [i, [x, y, size]] of [[0, -6, 1], [-28, -4, 0.7], [29, -4, 0.66], [-20, 5, 0.4], [22, 6, 0.38]].entries()) flame(scene, at.x + x * at.scale, ground + y * at.scale, { size: size * at.scale, ms: Math.max(560, ms - i * 40), delay: i * 40, depth: i < 3 ? BACK : FRONT, kind: i % 2 ? 'tongue' : 'flames' });
  sparks(scene, at.x, at.y, 12, 70);
  embers(scene, at.x, ground - 8, 36, 18, ms);
}

/** Shards of every size shoot in from all sides, no two alike, stab in where they land, and melt. */
export function shardsFromEverywhere(scene: Phaser.Scene, at: Spot, count: number, size: { near: number; far: number; short: number; long: number }, ms: number) {
  const some = Phaser.Math.FloatBetween;
  for (let i = 0; i < count; i++) {
    const a = some(0, TURN);
    const far = some(size.near, size.far);
    // Mostly small ones, now and then a great one.
    const long = size.short + (size.long - size.short) * Math.pow(Math.random(), 1.8);
    const end = { x: at.x + Math.cos(a) * far * 1.25, y: Math.min(202, at.y + Math.sin(a) * far) };
    // Not quite aimed at the middle, so they cross each other.
    const way = a + some(-0.55, 0.55);
    const shard = crystal(scene, long, long * some(0.2, 0.34)).setRotation(way + Math.PI).setPosition(end.x + Math.cos(way) * 330, end.y + Math.sin(way) * 330).setDepth(Math.random() < 0.35 ? BACK : FRONT);
    const delay = some(0, ms * 0.34);
    scene.tweens.add({ targets: shard, ...end, delay, duration: some(130, 230), ease: 'Quad.easeIn' });
    scene.tweens.add({ targets: shard, alpha: 0, delay: ms * some(0.62, 0.8), duration: Math.max(1, ms * 0.2), onComplete: () => shard.destroy() });
  }
}

/** The bolt breaking apart, with ice spikes bursting up around the feet. */
export function shatter(scene: Phaser.Scene, at: Spot, feet: number, ms: number) {
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
    const far = Phaser.Math.Between(48, 92);
    const shard = crystal(scene, Phaser.Math.Between(9, 18), 6).setPosition(at.x, at.y - 6).setRotation(angle);
    scene.tweens.add({ targets: shard, x: at.x + Math.cos(angle) * far, y: at.y + Math.sin(angle) * far * 0.8 + 18, alpha: { from: 1, to: 0 }, duration: Phaser.Math.Between(380, 620), ease: 'Quad.easeOut', onComplete: () => shard.destroy() });
  }
  frost(scene, at.x, at.y + feet, 50, 7, ms);
  shardsFromEverywhere(scene, { x: at.x, y: at.y + feet * 0.25 }, 11, { near: 8, far: 46, short: 24, long: 58 }, ms);
}

/** Snow whirling around someone, with gusts of wind. */
export function blizzard(scene: Phaser.Scene, at: Spot, ms: number) {
  const g = scene.add.graphics().setDepth(FRONT);
  const flakes = Array.from({ length: 110 }, (_, i) => ({
    angle: Math.random() * Math.PI * 2,
    wide: Phaser.Math.Between(20, 92),
    y: Phaser.Math.Between(-70, 56),
    speed: Phaser.Math.FloatBetween(1.6, 2.8),
    big: i % 5 === 0,
  }));
  const gusts = Array.from({ length: 14 }, () => ({ y: Phaser.Math.Between(-62, 50), start: Math.random(), long: Phaser.Math.Between(22, 50) }));
  const clock = { t: 0 };
  void run(scene, clock, ms, {
    t: 1,
    onUpdate: () => {
      const { t } = clock;
      const seen = Math.min(1, t * 8, (1 - t) * 3);
      g.clear();
      for (const w of gusts) {
        const along = (w.start + t * 3) % 1;
        g.fillStyle(WHITE, 0.55 * seen * Math.sin(Math.PI * along)).fillRect(at.x - 96 + along * 160, at.y + w.y - along * 10, w.long, 2);
      }
      for (const f of flakes) {
        const a = f.angle + (t * f.speed * ms) / 330;
        const near = Math.sin(a) > 0;
        const x = Math.round(at.x + Math.cos(a) * f.wide);
        const y = Math.round(at.y + f.y + Math.sin(a) * 12);
        g.fillStyle(near ? WHITE : PALE, seen * (near ? 1 : 0.5));
        if (f.big && near) g.fillRect(x - 3, y - 1, 7, 2).fillRect(x - 1, y - 3, 2, 7);
        else g.fillRect(x, y, near ? 3 : 2, near ? 3 : 2);
      }
    },
  }).then(() => g.destroy());
}

const GOLD = 0xffd23e;
const CREAM = 0xfff6c8;
/** A small four-pointed twinkle. */
const twinkle = (scene: Phaser.Scene, x: number, y: number, size: number, color: number) => scene.add.star(x, y, 4, size * 0.28, size, color).setDepth(FRONT);

/** Soft light that fades out evenly and brightens whatever is behind it. */
export function glow(scene: Phaser.Scene, r: number, color: number, alpha: number) {
  const key = 'soft_glow';
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, 128, 128)!;
    const fade = tex.context.createRadialGradient(64, 64, 0, 64, 64, 64);
    [[0, 1], [0.25, 0.62], [0.5, 0.26], [0.75, 0.07], [1, 0]].forEach(([at, a]) => fade.addColorStop(at, `rgba(255,255,255,${a})`));
    tex.context.fillStyle = fade;
    tex.context.fillRect(0, 0, 128, 128);
    tex.refresh();
  }
  return scene.add.image(0, 0, key).setDisplaySize(r * 2, r * 2).setTint(color).setAlpha(alpha).setBlendMode(Phaser.BlendModes.ADD);
}

/** A ball of golden light that glitters by itself for as long as it is there. */
function goldenBall(scene: Phaser.Scene, r: number) {
  const g = scene.add.graphics();
  const halo = [glow(scene, r * 6.5, GOLD, 0.6), glow(scene, r * 3.2, CREAM, 0.75)];
  g.fillStyle(GOLD, 1).fillCircle(0, 0, r);
  g.fillStyle(CREAM, 1).fillCircle(0, 0, r * 0.68);
  g.fillStyle(WHITE, 1).fillCircle(-r * 0.16, -r * 0.16, r * 0.38);
  const rays = [scene.add.star(0, 0, 4, r * 0.35, r * 2.3, CREAM, 0.85), scene.add.star(0, 0, 4, r * 0.25, r * 1.7, GOLD, 0.9).setAngle(45)];
  const made = scene.add.container(0, 0, [...halo, ...rays, g]).setDepth(FRONT);
  scene.tweens.add({ targets: rays, angle: '+=360', duration: 2600, repeat: -1 });
  scene.tweens.add({ targets: rays, scale: { from: 0.75, to: 1.15 }, duration: 260, yoyo: true, repeat: -1 });
  scene.tweens.add({ targets: halo, alpha: '-=0.22', duration: 420, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
  made.once('destroy', () => scene.tweens.killTweensOf([...rays, ...halo]));
  return made;
}

/** Glitter left hanging behind the golden ball. */
function glitter(scene: Phaser.Scene, at: Spot, wide: number) {
  const bit = twinkle(scene, at.x + Phaser.Math.Between(-wide, wide), at.y + Phaser.Math.Between(-wide, wide), Phaser.Math.Between(3, 7), Math.random() < 0.4 ? WHITE : GOLD);
  scene.tweens.add({ targets: bit, y: bit.y + 16, angle: 90, scale: 0, duration: 520, onComplete: () => bit.destroy() });
}

/** The healer gathers light into a golden ball and lets it rise. `power` is the spell's level. */
export async function raiseLight(scene: Phaser.Scene, at: Spot & { scale: number }, dir: number, ms: number, power: number) {
  const to = { x: at.x + dir * 34, y: Math.max(84, at.y - 62 * at.scale) };
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.4;
    const far = 50 + (i % 4) * 12;
    const bit = twinkle(scene, to.x + Math.cos(angle) * far, to.y + Math.sin(angle) * far * 0.8, i % 3 ? 4 : 7, i % 3 ? GOLD : WHITE).setAlpha(0);
    scene.tweens.add({ targets: bit, x: to.x, y: to.y, angle: 180, alpha: { from: 1, to: 0.8 }, delay: (i / 26) * ms * 0.6, duration: Math.max(1, ms * 0.35), ease: 'Quad.easeIn', onComplete: () => bit.destroy() });
  }
  const orb = goldenBall(scene, 9 + power * 2).setPosition(to.x, to.y).setScale(0);
  await run(scene, orb, ms, { scale: 1, ease: 'Back.easeOut' });
  return orb;
}

export async function sendLight(scene: Phaser.Scene, orb: Phaser.GameObjects.Container, ms: number) {
  await run(scene, orb, ms, { y: -60, ease: 'Quad.easeIn', onUpdate: () => glitter(scene, orb, 9) });
  orb.destroy();
}

/**
 * The golden ball drifts in like a fairy and heals someone, circles around them, then drifts away.
 * It is over once the healing starts; `gone` ends when the ball has left.
 */
export async function healingLight(scene: Phaser.Scene, at: Spot & { scale: number }, ms: number, power: number): Promise<{ gone: Promise<void> }> {
  const size = 9 + power * 2;
  const wide = 58 * at.scale;
  const orb = goldenBall(scene, size);
  /** Flies along a path, bobbing a little on the way. */
  const fly = (time: number, ease: string, path: (t: number) => Spot) => {
    const way = { t: 0 };
    return run(scene, way, time, { t: 1, ease, onUpdate: () => {
      const to = path(way.t);
      orb.setPosition(to.x, to.y);
      glitter(scene, orb, size * 0.7);
      // Some sparkles stay behind in the air and twinkle out slowly.
      if (Math.random() < 0.35) {
        const left = twinkle(scene, to.x + Phaser.Math.Between(-size, size), to.y + Phaser.Math.Between(-size, size), Phaser.Math.Between(5, 9), Math.random() < 0.5 ? WHITE : CREAM);
        scene.tweens.add({ targets: left, y: left.y + 26, angle: 120, scale: { from: 1, to: 0 }, duration: 1100, ease: 'Sine.easeIn', onComplete: () => left.destroy() });
      }
    } });
  };
  const over = at.y - 44 * at.scale;
  orb.setPosition(at.x - 190, -30);
  await fly(ms, 'Sine.easeInOut', (t) => ({ x: at.x - 190 * (1 - t) ** 1.4, y: -30 + (over + 30) * t + Math.sin(t * Math.PI * 3) * 16 * (1 - t) }));
  const gone = (async () => {
    // Once around, passing behind them.
    await fly(ms * 0.95, 'Sine.easeInOut', (t) => {
      const a = -Math.PI / 2 + t * Math.PI * 2;
      orb.setDepth(Math.sin(a) < 0 && t > 0.6 ? BACK : FRONT);
      return { x: at.x + Math.cos(a) * wide, y: over + (Math.sin(a) + 1) * 30 * at.scale };
    });
    orb.setDepth(FRONT);
    await fly(ms * 0.9, 'Sine.easeIn', (t) => ({ x: at.x + 190 * t ** 1.3, y: over - (over + 50) * t + Math.sin(t * Math.PI * 2) * 14 }));
    orb.destroy();
  })();
  const flash = scene.add.circle(at.x, at.y - 8, 16, CREAM, 0.9).setDepth(FRONT);
  scene.tweens.add({ targets: flash, scale: 3.4 + power * 0.5, alpha: 0, duration: 420, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
  for (let ring = 0; ring < Math.min(3, power); ring++) {
    const hoop = scene.add.ellipse(at.x, at.y + 50 * at.scale, 96, 26).setStrokeStyle(3, GOLD, 1).setDepth(FRONT);
    scene.tweens.add({ targets: hoop, y: at.y - 58 * at.scale, scale: 0.6, alpha: { from: 1, to: 0 }, delay: ring * 170, duration: 800, ease: 'Sine.easeOut', onComplete: () => hoop.destroy() });
  }
  const many = 26 + power * 12;
  for (let i = 0; i < many; i++) {
    const turn = i * 0.7;
    const low = at.y + 50 * at.scale;
    const bit = twinkle(scene, at.x, low, 3 + (i % 4) * 2, i % 3 ? GOLD : WHITE).setAlpha(0);
    const climb = { t: 0 };
    scene.tweens.add({ targets: climb, t: 1, delay: (i / many) * 620, duration: 760, onUpdate: () => {
      const a = turn + climb.t * 5;
      bit.setPosition(at.x + Math.cos(a) * (46 - climb.t * 14), low - climb.t * 118 * at.scale + Math.sin(a) * 9).setAlpha(Math.min(1, (1 - climb.t) * 2)).setAngle(climb.t * 180).setDepth(Math.sin(a) > 0 ? FRONT : BACK);
    }, onComplete: () => bit.destroy() });
  }
  return { gone };
}

/** An arrow or a shot, pointing the way it flies. */
export function missileOf(scene: Phaser.Scene, kind: string) {
  const g = scene.add.graphics().setDepth(FRONT);
  if (kind !== 'bow') return g.fillStyle(0x20242f, 1).fillCircle(0, 0, 6).fillStyle(0xaab4c8, 1).fillCircle(0, 0, 4).fillStyle(WHITE, 1).fillCircle(-1, -1, 1.5);
  g.fillStyle(0x20140c, 1).fillRect(-24, -2.5, 44, 5).fillTriangle(29, 0, 15, -7, 15, 7);
  g.fillStyle(0xb07a45, 1).fillRect(-23, -1.5, 42, 3);
  g.fillStyle(0xeaf1ff, 1).fillTriangle(27, 0, 17, -5, 17, 5);
  g.fillStyle(0xe04658, 1).fillTriangle(-26, -7, -12, 0, -20, 0).fillTriangle(-26, 7, -12, 0, -20, 0);
  return g;
}

/** Fire and smoke bursting out of a gun, toward `dir`. */
export function gunshot(scene: Phaser.Scene, at: Spot, dir: number) {
  const light = glow(scene, 46, 0xffa030, 0.95).setPosition(at.x + dir * 12, at.y).setDepth(FRONT);
  const flash = scene.add.graphics({ x: at.x, y: at.y }).setDepth(FRONT);
  for (const [long, tint] of [[46, 0xff7a1c], [34, 0xffc545], [20, 0xfffbe0]] as const) {
    flash.fillStyle(tint, 1);
    for (const [turn, k] of [[0, 1], [-0.42, 0.72], [0.42, 0.72], [-0.95, 0.42], [0.95, 0.42]] as const) {
      const [x, y] = [Math.cos(turn) * long * k * dir, Math.sin(turn) * long * k];
      const [sx, sy] = [-Math.sin(turn) * long * 0.17 * dir, Math.cos(turn) * long * 0.17];
      flash.fillTriangle(-sx, -sy, sx, sy, x, y);
    }
  }
  scene.tweens.add({ targets: flash, alpha: 0, scale: 1.25, delay: 70, duration: 90, onComplete: () => flash.destroy() });
  scene.tweens.add({ targets: light, alpha: 0, delay: 60, duration: 220, onComplete: () => light.destroy() });
  sparks(scene, at.x + dir * 8, at.y, 7, 44);
  for (let i = 0; i < 5; i++) smoke(scene, at.x + dir * (4 + i * 9), at.y + (i % 2 ? 5 : -5), { size: 0.55 + i * 0.1, ms: 800 + i * 110, delay: i * 25, rise: 26 + i * 5, drift: dir * (12 + i * 7), alpha: 0.6, depth: FRONT, tint: 0xd8d4cc });
}

/** A handful of shot, spreading out on its way. */
export async function pellets(scene: Phaser.Scene, from: Spot, to: Spot, ms: number) {
  await Promise.all([-22, -11, 0, 10, 21].map((wide, i) => new Promise<void>((done) => {
    const g = scene.add.graphics({ x: from.x, y: from.y }).setDepth(FRONT);
    g.fillStyle(0xffd27a, 0.5).fillRect(-16, -1.5, 16, 3).fillStyle(0x20242f, 1).fillCircle(0, 0, 4).fillStyle(0xe8d9a8, 1).fillCircle(0, 0, 2.5);
    g.setRotation(Math.atan2(to.y + wide - from.y, to.x - from.x));
    scene.tweens.add({ targets: g, x: to.x + (i % 2 ? 6 : -4), y: to.y + wide, duration: ms + (i % 3) * 14, onComplete: () => { g.destroy(); done(); } });
  })));
}

/** Lightning comes down from the sky, again and again, and runs off along the ground. `power` is the spell's level. */
export function thunder(scene: Phaser.Scene, at: Spot & { scale: number }, ms: number, power: number) {
  const low = at.y + 54 * at.scale;
  const strikes = 2 + Math.min(4, power);
  for (let n = 0; n < strikes; n++) {
    scene.time.delayedCall((n / strikes) * ms * 0.75, () => {
      const g = scene.add.graphics().setDepth(n % 2 ? BACK : FRONT);
      const foot = { x: at.x + (n ? Phaser.Math.Between(-30, 30) : 0), y: low };
      const main = jag(g, { x: foot.x + Phaser.Math.Between(-50, 50), y: -12 }, foot, 15, 3 + Math.min(3, power) * 0.6);
      for (let k = 0; k < 2; k++) { const p = main[Phaser.Math.Between(2, main.length - 3)]; jag(g, p, { x: p.x + Phaser.Math.Between(-60, 60), y: Math.min(low, p.y + Phaser.Math.Between(20, 70)) }, 11, 1.4); }
      sparks(scene, foot.x, low - 4, 5, 52, [SPARK, HOT, 0xffb52e]);
      for (const way of [-1, 1]) jag(g, foot, { x: foot.x + way * Phaser.Math.Between(34, 62), y: low + Phaser.Math.Between(-4, 6) }, 6, 1.4);
      const light = glow(scene, 74, SPARK, 0.75).setPosition(foot.x, low - 26).setDepth(FRONT);
      scene.tweens.add({ targets: [g, light], alpha: 0, delay: 70, duration: 170, onComplete: () => { g.destroy(); light.destroy(); } });
    });
  }
  // What is left keeps crackling over them.
  const after = alive(scene, 60, (g) => {
    for (let i = 0; i < 3; i++) {
      const p = { x: at.x + Phaser.Math.Between(-30, 30), y: at.y + Phaser.Math.Between(-40, 44) * at.scale };
      jag(g, p, { x: p.x + Phaser.Math.Between(-20, 20), y: p.y + Phaser.Math.Between(-18, 18) }, 6, 1.2);
    }
  });
  scene.tweens.add({ targets: after, alpha: 0, delay: ms * 0.6, duration: Math.max(1, ms * 0.4), onComplete: () => after.destroy() });
}

const VENOM = [0x1d3a12, 0x3f7a1c, 0x7dbb2c, 0xc6ee5a];
/** Thick green vapour rolls in from the ground, swallows someone, and bubbles. */
export function poisonCloud(scene: Phaser.Scene, at: Spot & { scale: number }, ms: number) {
  const low = at.y + 46 * at.scale;
  for (let i = 0; i < 24; i++) {
    const behind = i % 3 === 0;
    const from = Phaser.Math.Between(-62, 62);
    smoke(scene, at.x + from, low + Phaser.Math.Between(-6, 8), { size: Phaser.Math.FloatBetween(0.55, 1), ms: ms * 0.62, delay: (i / 24) * ms * 0.42, rise: Phaser.Math.Between(6, 84) * at.scale, drift: Phaser.Math.Between(-36, 36) - from * 0.6, alpha: behind ? 0.85 : 0.55, depth: behind ? BACK : FRONT, tint: Phaser.Math.RND.pick([VENOM[1], VENOM[2], 0x5a9a24]) });
  }
  for (let i = 0; i < 20; i++) {
    const r = Phaser.Math.Between(3, 6);
    const bubble = scene.add.graphics().setDepth(FRONT).setPosition(at.x + Phaser.Math.Between(-38, 38), low - Phaser.Math.Between(0, 30)).setScale(0);
    bubble.fillStyle(VENOM[1], 1).fillCircle(0, 0, r).fillStyle(VENOM[3], 1).fillCircle(0, 0, r - 1.5).fillStyle(WHITE, 1).fillRect(-r * 0.4, -r * 0.5, 2, 2);
    const wait = ms * 0.15 + (i / 20) * ms * 0.55;
    scene.tweens.chain({ targets: bubble, onComplete: () => bubble.destroy(), tweens: [
      { scale: 1, y: bubble.y - Phaser.Math.Between(26, 54), x: bubble.x + Phaser.Math.Between(-8, 8), delay: wait, duration: ms * 0.26, ease: 'Sine.easeOut' },
      { scale: 1.9, alpha: 0, duration: 110 },
    ] });
  }
}

/** Darkness is sucked in round someone until it closes over them, then tears open. */
export function gloom(scene: Phaser.Scene, at: Spot & { scale: number }, ms: number, power: number) {
  // It is drawn in along a spiral, faster and faster.
  const strands = many(30, (i) => ({ a: i * 2.4, far: Phaser.Math.Between(80, 135), start: (i / 30) * 0.24, tint: GLOOM[1 + (i % 3)], fat: Phaser.Math.FloatBetween(1.5, 4) }));
  film(scene, ms, (g, t) => { for (const s of strands) {
    const spot = (k: number) => { const a = s.a + k * k * 4.2; const r = s.far * (1 - k * k); return at2(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * 0.8); };
    const k = since(t, s.start, 0.24);
    if (k > 0 && k < 1) g.lineStyle(s.fat, s.tint, Math.min(1, k * 4)).strokePoints(many(8, (i) => spot(Math.max(0, k - i * 0.035))));
  } });
  const hole = darkBall(scene, 17 + Math.min(4, power) * 3).setPosition(at.x, at.y).setScale(0);
  scene.tweens.chain({ targets: hole, onComplete: () => hole.destroy(), tweens: [
    // The strongest have something of their own to show, so there it stays small.
    { scale: power < 3 ? 1.45 : 0.6, duration: ms * (power < 3 ? 0.4 : 0.2), ease: 'Quad.easeIn' },
    { scale: power < 3 ? 2.3 : 0.9, alpha: 0, duration: ms * 0.25, ease: 'Quad.easeOut' },
  ] });
  // Once it has torn open, black smoke curls away.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TURN;
    smoke(scene, at.x + Math.cos(a) * 22, at.y + 8 + Math.sin(a) * 26, { size: Phaser.Math.FloatBetween(0.5, 0.95), ms: ms * 0.5, delay: ms * 0.4, rise: Phaser.Math.Between(20, 60), drift: Math.cos(a) * 44, alpha: 0.8, depth: i % 2 ? FRONT : BACK, tint: Phaser.Math.RND.pick([0x4a2278, 0x2a1048, 0x6a3aa8]) });
  }
}
