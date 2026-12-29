import Phaser from 'phaser';
import { heat, hitStop, lamp } from './light';
import { moving, sizeOf, still } from './painted';
import { BACK, dim, film, FRONT, glow, since } from './spellFx';

/** Fire: flames, embers, sparks and smoke for every spell that burns, and Blaze with its four levels. */
interface Spot { x: number; y: number }
interface Hit extends Spot { scale: number; body: Phaser.GameObjects.Container }

const EMBERS = [0xff5a1c, 0xff8a3c, 0xffc04a, 0xfff0b0];
const ORANGE = 0xff7a24;
const { Between: between, FloatBetween: some } = Phaser.Math;

export const isBlaze = (skillId?: string) => /^blaze_\d/.test(skillId ?? '');
/** How long the phoenix is on its way down before it strikes. */
export const STOOP_MS = 420;
export const RED = 0xff3a30;

/** A flame that stands on the ground at x, y: it leaps up, burns, and sinks away. */
export function flame(scene: Phaser.Scene, x: number, y: number, how: { size: number; ms: number; delay?: number; depth?: number; kind?: 'flames' | 'tongue' }) {
  const { size, ms, delay = 0, depth = FRONT, kind = 'flames' } = how;
  scene.time.delayedCall(delay, () => {
    const f = moving(scene, kind, x, y).setOrigin(0.5, 1).setDepth(depth).setFlipX(Math.random() < 0.5).setScale(size * 0.5, 0);
    // The hottest part shines.
    const core = glow(scene, 34 * size, 0xffa040, 0).setPosition(x, y - 24 * size).setDepth(depth);
    scene.tweens.chain({ targets: f, onComplete: () => { f.destroy(); core.destroy(); }, tweens: [
      { scaleX: size, scaleY: size * 1.18, duration: 130, ease: 'Quad.easeOut' },
      { scaleY: size, duration: 110, ease: 'Sine.easeInOut' },
      { scaleX: size * 0.45, scaleY: 0, delay: Math.max(1, ms - 520), duration: 280, ease: 'Quad.easeIn' },
    ] });
    scene.tweens.chain({ targets: core, tweens: [{ alpha: 0.5, duration: 130 }, { alpha: 0.3, duration: 90, yoyo: true, repeat: Math.max(0, Math.floor((ms - 480) / 180)) }, { alpha: 0, duration: 240 }] });
  });
}

/** Glowing bits that ride the hot air up and go out. */
export function embers(scene: Phaser.Scene, x: number, y: number, wide: number, n: number, ms: number, high = 110) {
  for (let i = 0; i < n; i++) {
    const side = Math.random() < 0.25 ? 3 : 2;
    const bit = scene.add.rectangle(x + some(-wide, wide), y + some(-8, 6), side, side, Phaser.Math.RND.pick(EMBERS)).setDepth(i % 4 ? FRONT : BACK).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    const delay = Math.random() * ms * 0.8;
    const long = some(650, 1300);
    scene.tweens.add({ targets: bit, y: bit.y - some(0.4, 1) * high, delay, duration: long, ease: 'Sine.easeOut' });
    scene.tweens.add({ targets: bit, x: bit.x + some(-14, 14), delay, duration: long / 3, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: bit, alpha: { from: 1, to: 0 }, delay, duration: long, ease: 'Quad.easeIn', onComplete: () => bit.destroy() });
  }
}

/** Sparks thrown out by a blow, that fall again. */
export function sparks(scene: Phaser.Scene, x: number, y: number, n: number, reach: number, tints: readonly number[] = EMBERS.slice(1)) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * Math.random();
    const far = reach * some(0.4, 1);
    const bit = scene.add.rectangle(x, y, between(4, 8), 2, Phaser.Math.RND.pick(tints as number[])).setRotation(a).setDepth(FRONT).setBlendMode(Phaser.BlendModes.ADD);
    const ms = some(320, 620);
    scene.tweens.add({ targets: bit, x: x + Math.cos(a) * far, duration: ms, ease: 'Quad.easeOut' });
    scene.tweens.add({ targets: bit, y: y + Math.sin(a) * far * 0.8 + 26, scaleX: 0.3, alpha: { from: 1, to: 0.2 }, duration: ms, ease: 'Back.easeIn', onComplete: () => bit.destroy() });
  }
}

/** A puff that swells, drifts up and thins out. With a `tint` it is pale smoke in that colour: frost, venom, darkness. */
export function smoke(scene: Phaser.Scene, x: number, y: number, how: { size: number; ms: number; delay?: number; rise?: number; drift?: number; alpha?: number; depth?: number; tint?: number }) {
  const puff = still(scene, how.tint === undefined ? 'smoke' : 'mist', x, y).setScale(how.size * 0.4).setAlpha(0).setDepth(how.depth ?? BACK).setFlipX(Math.random() < 0.5);
  if (how.tint !== undefined) puff.setTint(how.tint);
  const delay = how.delay ?? 0;
  scene.tweens.add({ targets: puff, y: y - (how.rise ?? 60), x: x + (how.drift ?? some(-12, 12)), scale: how.size, delay, duration: how.ms, ease: 'Sine.easeOut' });
  scene.tweens.chain({ targets: puff, onComplete: () => puff.destroy(), tweens: [{ alpha: how.alpha ?? 0.55, delay, duration: how.ms * 0.2 }, { alpha: 0, duration: how.ms * 0.8, ease: 'Sine.easeIn' }] });
}

/** Leaves fading copies of something flying behind it. */
export function ghosts(scene: Phaser.Scene, of: Phaser.GameObjects.Sprite, tint: number, every = 70) {
  let last = 0;
  const follow = (time: number) => {
    if (time - last < every || !of.visible) return;
    last = time;
    const ghost = scene.add.image(of.x, of.y, of.texture.key, of.frame.name).setOrigin(of.originX, of.originY).setFlipX(of.flipX).setRotation(of.rotation).setScale(of.scaleX, of.scaleY).setTint(tint).setAlpha(0.3 * of.alpha).setBlendMode(Phaser.BlendModes.ADD).setDepth(BACK);
    scene.tweens.add({ targets: ghost, alpha: 0, duration: 300, onComplete: () => ghost.destroy() });
  };
  scene.events.on('update', follow);
  of.once('destroy', () => scene.events.off('update', follow));
}

/** The ground is burnt black, with an edge that glows until it has cooled. */
export function scorch(scene: Phaser.Scene, x: number, y: number, wide: number, ms: number) {
  const bumps = Array.from({ length: 26 }, () => some(0.82, 1.12));
  const shape = (k: number) => bumps.map((b, i) => { const a = (i / bumps.length) * Math.PI * 2; return new Phaser.Math.Vector2(x + Math.cos(a) * wide * b * k, y + Math.sin(a) * wide * 0.17 * b * k); });
  const cracks = Array.from({ length: 12 }, () => ({ x: x + some(-0.75, 0.75) * wide, y: y + some(-0.09, 0.09) * wide, w: between(3, 8) }));
  film(scene, ms, (g, t) => {
    const k = Math.min(1, t * 14);
    const out = 1 - since(t, 0.72, 0.28);
    const hot = 1 - since(t, 0.12, 0.6);
    g.fillStyle(0xff6a1e, 0.3 * hot * out).fillPoints(shape(k * 1.06), true);
    g.fillStyle(0x1a0d0a, 0.5 * out).fillPoints(shape(k), true).fillStyle(0x0d0706, 0.4 * out).fillPoints(shape(k * 0.7), true);
    g.fillStyle(0xffa040, hot * out * 0.9);
    if (k >= 1) for (const c of cracks) g.fillRect(Math.round(c.x), Math.round(c.y), c.w, 1);
  }, BACK - 0.2);
}

/** The fire that is thrown. `dir` is the way it flies. */
export function flyingFire(scene: Phaser.Scene, dir: number, size: number) {
  const halo = glow(scene, 95, ORANGE, 0.5);
  const fire = moving(scene, 'ball', 0, 0).setOrigin(dir > 0 ? 0.8 : 0.2, 0.5).setFlipX(dir < 0);
  const heart = glow(scene, 34, 0xffe0a0, 0.55);
  const all = scene.add.container(0, 0, [halo, fire, heart]).setDepth(FRONT);
  // It is made and thrown at a scale of its own, so its size sits one step further in.
  for (const part of [halo, fire, heart]) part.setScale(part.scaleX * size, part.scaleY * size);
  return all;
}

/** What it leaves behind on its way. */
export function shed(scene: Phaser.Scene, at: Spot, dir: number) {
  if (Math.random() < 0.7) embers(scene, at.x - dir * 14, at.y + 4, 7, 1, 1, 26);
  if (Math.random() < 0.28) smoke(scene, at.x - dir * 34, at.y, { size: some(0.25, 0.42), ms: 620, rise: 20, alpha: 0.4 });
}

export const boom = (scene: Phaser.Scene, x: number, y: number, size: number) => {
  // Only its light is added, so it is all glow and never a dark shape over whoever is hit.
  const b = moving(scene, 'boom', x, y).setDepth(FRONT).setScale(size * 0.7).setRotation(between(0, 3) * Math.PI / 2).setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.chain({ targets: b, onComplete: () => b.destroy(), tweens: [{ scale: size, duration: 110, ease: 'Quad.easeOut', onComplete: () => b.setTint(0xff6a20) }, { scale: size * 1.25, alpha: 0, duration: 120 }] });
  const hot = glow(scene, 62 * size, 0xffd890, 0.9).setPosition(x, y).setDepth(FRONT);
  scene.tweens.add({ targets: hot, alpha: 0, scale: hot.scale * 1.5, duration: 330, ease: 'Quad.easeOut', onComplete: () => hot.destroy() });
};

/** A twisting column of fire from the ground up out of sight. Whoever it takes stands in front of it, with a thin veil of fire over them. */
function column(scene: Phaser.Scene, x: number, ground: number, ms: number) {
  const { h } = sizeOf('column');
  for (const veil of [false, true]) {
    const wide = veil ? 0.8 : 1.15;
    const parts = [0, 1].map((i) => moving(scene, 'column', 0, -i * h).setOrigin(0.5, 1).setAlpha(veil ? 0.14 : 1).setBlendMode(veil ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL));
    for (const p of parts) p.anims.setCurrentFrame(p.anims.currentAnim!.frames[veil ? 8 : 0]);
    const all = scene.add.container(x, ground, parts).setDepth(veil ? FRONT : BACK).setScale(0.15, 0);
    scene.tweens.chain({ targets: all, onComplete: () => all.destroy(), tweens: [
      { scaleX: wide * 1.2, scaleY: 1.1, duration: 190, ease: 'Quad.easeOut' },
      { scaleX: wide, duration: 140, ease: 'Sine.easeInOut' },
      { scaleX: wide * 1.07, duration: 110, yoyo: true, repeat: Math.max(0, Math.floor((ms - 700) / 220)), ease: 'Sine.easeInOut' },
      // It grows thin and is gone.
      { scaleX: 0, duration: 300, ease: 'Quad.easeIn' },
    ] });
  }
  const heart = glow(scene, 100, ORANGE, 0).setPosition(x, ground - 80).setDepth(BACK).setDisplaySize(230, 420);
  scene.tweens.chain({ targets: heart, onComplete: () => heart.destroy(), tweens: [{ alpha: 0.4, duration: 190 }, { alpha: 0.28, duration: Math.max(1, ms - 560) }, { alpha: 0, duration: 360 }] });
}

/** The phoenix stoops on them, spreads its wings behind them, and climbs away. `struck` is when it hits. */
function phoenix(scene: Phaser.Scene, at: Hit, ms: number, dir: number, struck: number) {
  const bird = moving(scene, 'phoenix', at.x - dir * 330, -10).setFlipX(dir > 0).setDepth(FRONT);
  const halo = glow(scene, 130, ORANGE, 0.5).setDepth(BACK);
  let last = 0;
  const follow = (time: number) => {
    halo.setPosition(bird.x, bird.y).setAlpha(0.5 * bird.alpha);
    if (time - last < 70) return;
    last = time;
    embers(scene, bird.x - dir * 40, bird.y + 30, 34, 1, 1, -36);
  };
  scene.events.on('update', follow);
  bird.once('destroy', () => { scene.events.off('update', follow); halo.destroy(); });
  ghosts(scene, bird, 0xff6a24);
  bird.setRotation(dir * 0.5);
  scene.tweens.chain({ targets: bird, onComplete: () => bird.destroy(), tweens: [
    { x: at.x - dir * 14, y: at.y - 14, rotation: dir * 0.24, duration: struck, ease: 'Quad.easeIn', onComplete: () => bird.setDepth(BACK) },
    { x: at.x - dir * 30, y: at.y - 14, rotation: 0, scale: 1.12, duration: 320, ease: 'Back.easeOut' },
    { y: at.y - 22, duration: Math.max(1, ms - struck - 320 - 520), ease: 'Sine.easeInOut' },
    { x: at.x + dir * 90, y: -150, rotation: -dir * 0.5, duration: 520, ease: 'Quad.easeIn' },
  ] });
}

const REDS = [0xff1a24, 0xff2e2e, 0xff5040, 0xff8070];
/** Red stars that twinkle, moving from one place to another. `path` gives both ends for each. */
function twinkles(scene: Phaser.Scene, n: number, ms: number, path: (i: number) => { from: Spot; to: Spot; delay: number; long: number; ease: string }) {
  for (let i = 0; i < n; i++) {
    const { from, to, delay, long, ease } = path(i);
    const size = Phaser.Math.RND.pick([3, 4, 5, 6, 9]);
    const thick = size > 4 ? 2 : 1;
    const tint = REDS[i % REDS.length];
    const parts = [glow(scene, size * 3.2, REDS[0], 0.9), scene.add.rectangle(0, 0, size * 2, thick, tint), scene.add.rectangle(0, 0, thick, size * 2, tint), scene.add.rectangle(0, 0, thick + 2, thick + 2, 0xffd8d0)];
    const star = scene.add.container(from.x, from.y, parts).setDepth(i % 3 ? FRONT : BACK).setAlpha(0);
    const life = Math.max(200, Math.min(long, ms - delay));
    scene.tweens.add({ targets: star, ...to, delay, duration: life, ease, onComplete: () => star.destroy() });
    scene.tweens.chain({ targets: star, tweens: [{ alpha: 1, delay, duration: life * 0.15 }, { alpha: 0.45, scale: 0.6, duration: life * 0.14, yoyo: true, repeat: 1 }, { alpha: 0, scale: 0.3, duration: life * 0.27 }] });
  }
}

/** Blaze III begins: red sparkles come off the whole body, more and more of them. */
export function redSparkles(scene: Phaser.Scene, at: Hit, ms: number) {
  const k = at.scale;
  twinkles(scene, 120, ms, (i) => {
    const from = { x: at.x + some(-30, 30) * k, y: at.y + some(-46, 52) * k };
    // The later ones follow closer on each other.
    return { from, to: { x: from.x + (from.x - at.x) * some(0.6, 1.9), y: from.y - some(20, 70) }, delay: Math.sqrt(i / 120) * ms * 0.72, long: some(550, 900), ease: 'Sine.easeOut' };
  });
}
/** They burst away from the body: this is what sets the explosion off. */
export function redBurst(scene: Phaser.Scene, at: Hit, ms: number) {
  twinkles(scene, 48, ms, (i) => {
    const a = (i / 48) * Math.PI * 2;
    const far = some(70, 130);
    return { from: { x: at.x + Math.cos(a) * 18, y: at.y + Math.sin(a) * 26 }, to: { x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far * 0.8 }, delay: 0, long: ms, ease: 'Cubic.easeOut' };
  });
  const flash = glow(scene, 90, RED, 0.8).setPosition(at.x, at.y).setDepth(BACK);
  scene.tweens.add({ targets: flash, alpha: 0, scale: flash.scale * 1.7, duration: ms * 0.7, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
}
/** The same sparkles close in on whoever is about to be hit. */
export function redGather(scene: Phaser.Scene, at: Hit, ms: number) {
  twinkles(scene, 44, ms, (i) => {
    const a = i * 2.4;
    const far = some(60, 105);
    return { from: { x: at.x + Math.cos(a) * far, y: at.y + 10 + Math.sin(a) * far * 0.7 }, to: { x: at.x, y: at.y + 16 }, delay: Math.random() * ms * 0.35, long: ms, ease: 'Quad.easeIn' };
  });
}

/** Blaze IV begins, first half: flames circle the body, faster and faster, climbing as they go. They last `ms` and are drawn up at `lift` (0 to 1). */
export function fireSwirl(scene: Phaser.Scene, at: Hit, ms: number, lift: number) {
  const k = at.scale;
  const ground = at.y + 58 * k;
  const count = 18;
  const flames = Array.from({ length: count }, (_, i) => moving(scene, i % 2 ? 'tongue' : 'flames', at.x, ground).setOrigin(0.5, 0.8).setScale(0));
  const clock = { t: 0 };
  let last = 0;
  scene.tweens.add({ targets: clock, t: 1, duration: ms, onUpdate: () => {
    const { t } = clock;
    const up = since(t, lift, 1 - lift);
    const turned = t * 5 + t * t * 13;
    flames.forEach((f, i) => {
      // Two ribbons of fire wind around each other from the feet to the head.
      const h = Math.floor(i / 2) / (count / 2 - 1);
      const born = since(t, h * 0.3, 0.12);
      const a = turned + h * 4.2 + (i % 2) * Math.PI;
      const wide = (66 - h * 20) * k * (1 - up * 0.55);
      const front = Math.sin(a) > 0;
      const size = (0.5 - h * 0.14) * k * born * (front ? 1 : 0.85) * (1 - since(up, 0.55, 0.45));
      f.setPosition(at.x + Math.cos(a) * wide, ground - h * 108 * k + Math.sin(a) * 13 - up * up * 150).setScale(size * 0.8, size).setDepth(front ? FRONT : BACK).setRotation(Math.sin(a) * 0.55);
    });
    if (t - last > 0.02) { last = t; embers(scene, at.x, ground - some(0, 90) * k, 60, 2, 1, 80); }
  }, onComplete: () => flames.forEach((f) => f.destroy()) });
}

/** Blaze IV begins, second half: the phoenix is born out of the fire behind the caster, opens its wings over them, and climbs out of sight. */
export function phoenixRises(scene: Phaser.Scene, at: Hit, ms: number, dir: number) {
  const bird = moving(scene, 'phoenix', at.x, at.y + 10).setFlipX(dir > 0).setDepth(BACK).setScale(0.15).setAlpha(0).setTintFill(0xffe0a0);
  const halo = glow(scene, 150, ORANGE, 0).setDepth(BACK - 0.1);
  let last = 0;
  const follow = (time: number) => {
    halo.setPosition(bird.x, bird.y).setAlpha(0.6 * bird.alpha);
    if (time - last < 45) return;
    last = time;
    embers(scene, bird.x, bird.y + 40, 60 * bird.scale, 2, 1, -50);
  };
  scene.events.on('update', follow);
  bird.once('destroy', () => { scene.events.off('update', follow); halo.destroy(); });
  // At first it is only a shape of light; then its feathers are seen.
  scene.time.delayedCall(ms * 0.2, () => { if (bird.scene) { bird.clearTint(); ghosts(scene, bird, 0xff6a24); } });
  scene.tweens.add({ targets: bird, alpha: 1, duration: ms * 0.12 });
  scene.tweens.chain({ targets: bird, onComplete: () => bird.destroy(), tweens: [
    { y: at.y - 52, scale: 1.15, duration: ms * 0.36, ease: 'Back.easeOut' },
    { y: at.y - 62, duration: ms * 0.26, ease: 'Sine.easeInOut' },
    { x: at.x + dir * 46, y: -150, rotation: -dir * 0.3, duration: ms * 0.38, ease: 'Quad.easeIn' },
  ] });
}

/** Blaze as it lands. I burns whoever is hit, II runs along the ground, III is a column of fire, IV is a phoenix. */
export function blaze(scene: Phaser.Scene, who: { x: number; y: number; scale: number; body: Phaser.GameObjects.Container }, might: number, ms: number, dir: number) {
  const at: Hit = who;
  const [k, ground] = [at.scale, at.y + 58 * at.scale];
  const top = might >= 4;
  const struck = top ? STOOP_MS : 0;
  dim(scene, 0x1c0a1e, 0.16 + might * 0.13, ms * 1.25);
  lamp(scene, [at.body], {
    x: at.x - dir * 6, y: ground - (might >= 3 ? 40 : 20), ground, color: ORANGE, ms: ms * 1.15, reach: 80 + might * 24, shade: 0.1 + might * 0.07, flicker: 0.35,
    power: (t) => Math.min(1, since(t, (struck / ms) * 0.6, 0.06)) * (1 - since(t, 0.72, 0.28)),
  });
  scene.time.delayedCall(struck, () => {
    boom(scene, at.x - dir * 6, at.y - (might === 3 ? -28 : 4), [0.72, 0.8, 0.9, 1.15][might - 1] ?? 0.72);
    sparks(scene, at.x, at.y, 12 + might * 5, 70 + might * 16);
    hitStop(scene, 60 + might * 15);
    if (might >= 3) scene.cameras.main.shake(might * 90, 0.008 + might * 0.0015);
    scorch(scene, at.x, ground - 2, 38 + might * 16, ms + 1700);
    heat(scene, { x: at.x, y: ground - 70 }, [60 + might * 26, 90 + might * 14], ms + 200, 0.7 + might * 0.12);
    embers(scene, at.x, ground - 10, 24 + might * 14, 14 + might * 9, ms, 90 + might * 22);
    for (let i = 0; i < 2 + might; i++) smoke(scene, at.x + some(-1, 1) * (18 + might * 12), ground - some(14, 34), { size: some(0.5, 0.85), ms: 1500, delay: ms * 0.5 + i * 130, rise: some(50, 90) });
  });
  const long = ms - struck;
  // Flames behind them and only low ones in front, so whoever is hit is always seen.
  const lick = (x: number, y: number, size: number, delay: number, front: boolean, kind: 'flames' | 'tongue') => flame(scene, at.x + x * k, ground + y * k, { size: size * k, ms: Math.max(620, long - delay), delay: struck + delay, depth: front ? FRONT : BACK, kind });
  if (might <= 2) {
    lick(0, -6, 1.28, 30, false, 'flames');
    lick(-30, -4, 0.85, 90, false, 'tongue');
    lick(31, -4, 0.8, 130, false, 'tongue');
  }
  lick(-22, 5, 0.42, 60, true, 'flames');
  lick(24, 6, 0.38, 110, true, 'tongue');
  if (might !== 1) lick(1, 9, 0.34, 150, true, 'flames');
  if (might === 2) {
    // It runs away along the ground on both sides, smaller the further it gets.
    for (let i = 0; i < 5; i++) for (const way of [-1, 1]) {
      const size = (0.82 - i * 0.1) * k;
      flame(scene, at.x + way * (56 + i * 27), ground + (i % 2 ? 5 : -5), { size, ms: Math.max(480, ms * 0.72), delay: 120 + i * 85, depth: i % 2 ? FRONT : BACK, kind: (i + (way > 0 ? 1 : 0)) % 2 ? 'tongue' : 'flames' });
    }
  }
  if (might === 3) {
    // One great explosion that sets off two more beside it.
    boom(scene, at.x, at.y + 10, 1.5);
    for (const [x, y, wait] of [[-46, 26, 110], [44, 8, 210]]) scene.time.delayedCall(wait, () => boom(scene, at.x + x, at.y + y, 0.95));
    column(scene, at.x, ground - 2, ms);
    for (const [x, size, delay] of [[-62, 0.72, 80], [60, 0.7, 120], [-88, 0.46, 190], [88, 0.44, 230]]) lick(x, 2, size, delay, false, 'flames');
  }
  if (top) {
    phoenix(scene, at, ms * 1.1, dir, struck);
    // Its fire is left in a ring around them.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      flame(scene, at.x + Math.cos(a) * 96, ground - 2 + Math.sin(a) * 15, { size: (0.5 + 0.12 * Math.sin(a)) * k, ms: Math.max(480, long * 0.8), delay: struck + 60 + i * 28, depth: Math.sin(a) > 0 ? FRONT : BACK, kind: i % 2 ? 'tongue' : 'flames' });
    }
  }
}
