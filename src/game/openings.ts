import Phaser from 'phaser';
import type { SfxKind } from '../engine/audio';
import { blaze, embers, fireSwirl, phoenixRises, RED, redBurst, redGather, redSparkles, smoke, STOOP_MS } from './fire';
import { feathers, motes, star, wings } from './helpSpells';
import { moving, still } from './painted';
import { alive, at2, BACK, dim, film, FRONT, frost, glow, jag, many, type Pen, seen, shockwave, since, spotAt, TURN } from './spellFx';
import { coneOfCold } from './topSpells';

/**
 * How the strongest spells begin. From the third level on a spell does not just gather in the hand:
 * each has an opening of its own, and the fourth level is the grandest.
 */
interface Caster { x: number; y: number; scale: number; lift: number; body: Phaser.GameObjects.Container }
type Sound = (kind: SfxKind) => void;
type Part = (scene: Phaser.Scene, at: Caster, ms: number, dir: number, sfx: Sound) => void;
export interface Opening {
  /** How much longer than usual they gather. */
  slow: number;
  /** From letting go until the picture goes to whoever it is for. */
  goMs: number;
  /** The light on the caster, and the writing on the ground. */
  color: number;
  /** What the place is darkened with, how much, and for how long next to the opening itself. */
  dark: readonly [color: number, alpha: number, long: number];
  begin: Part;
  loose: Part;
  /** What it sounds like while they gather, if not like the rest of its element. */
  gather?: SfxKind;
  /** How it arrives, if not in the usual way. `ms` is how long to wait before it is felt. */
  land?: { ms: number; play: Part };
}

const WIDE = 480;
const WHITE = 0xffffff;
const { Between: between, FloatBetween: some } = Phaser.Math;
const low = (at: Caster) => at.y + 56 * at.scale;
/** The far side, where whoever is meant stands. */
const beyond = (dir: number) => (dir > 0 ? WIDE + 50 : -50);

// ── Lightning ────────────────────────────────────────────────────────────

/** Sparks that crawl over someone, more and more of them. */
function crawling(scene: Phaser.Scene, at: Caster, ms: number, from: number, to: number) {
  const born = scene.time.now;
  const spot = () => { const a = Math.random() * TURN; return { x: at.x + Math.cos(a) * 30 * at.scale, y: at.y + 4 + Math.sin(a) * 52 * at.scale }; };
  const g = alive(scene, 55, (p) => {
    const k = Phaser.Math.Clamp((scene.time.now - born) / ms, 0, 1);
    for (let i = 0; i < Math.round(from + (to - from) * k); i++) {
      const [a, b] = [spot(), spot()];
      const long = Math.min(1, 46 / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)));
      jag(p, a, { x: a.x + (b.x - a.x) * long, y: a.y + (b.y - a.y) * long }, 9, 1 + k * 0.7);
    }
  });
  scene.time.delayedCall(ms, () => g.destroy());
}
/** Lightning from one place to another that flickers and dies down. */
function flashes(scene: Phaser.Scene, a: { x: number; y: number }, b: { x: number; y: number }, ms: number, thick: number) {
  const g = alive(scene, 45, (p) => { jag(p, a, b, 24, thick); jag(p, a, b, 38, thick * 0.4); });
  scene.tweens.add({ targets: g, alpha: 0, delay: ms * 0.6, duration: ms * 0.4, onComplete: () => g.destroy() });
}
const struckBy: NonNullable<Opening['land']> = { ms: 150, play: (scene, at, _ms, dir) => flashes(scene, { x: beyond(-dir), y: at.y - 40 }, { x: at.x, y: at.y }, 330, 3) };

/** Storm clouds roll together overhead and light up from inside. */
function stormClouds(scene: Phaser.Scene, ms: number, tint: number, lights: boolean) {
  for (let i = 0; i < 7; i++) {
    const to = 20 + i * 74;
    const c = still(scene, 'cloud', to + (i % 2 ? 260 : -260), 28 + (i % 2) * 14).setScale(1.25).setTint(tint).setAlpha(0).setDepth(BACK - 0.1);
    scene.tweens.add({ targets: c, x: to, alpha: 1, duration: ms * 0.3, ease: 'Sine.easeOut' });
    scene.tweens.add({ targets: c, x: to + (i % 2 ? -14 : 14), delay: ms * 0.3, duration: ms * 0.55 });
    scene.tweens.add({ targets: c, alpha: 0, delay: ms * 0.84, duration: ms * 0.16, onComplete: () => c.destroy() });
    if (lights) {
      const inside = glow(scene, 70, 0xfff0a0, 0).setPosition(to, 44).setDepth(BACK);
      scene.tweens.add({ targets: inside, alpha: 0.85, delay: ms * some(0.3, 0.5), duration: 60, yoyo: true, repeat: 2, repeatDelay: between(90, 260), onComplete: () => inside.destroy() });
    }
  }
}

// ── Shadow ───────────────────────────────────────────────────────────────

/** The caster's own shape, all in one colour, that moves as they move. Its feet are at the bottom of what it returns. */
function shapeOf(scene: Phaser.Scene, at: Caster, tint: number) {
  const inner = scene.add.container(0, -58);
  const copies = new Map<Phaser.GameObjects.Image, Phaser.GameObjects.Image>();
  // Their pictures are one step further in, where they float by themselves.
  const own = at.body.list.find((o): o is Phaser.GameObjects.Container => o instanceof Phaser.GameObjects.Container);
  const follow = () => {
    // It may be taken away in the middle of an update, and is still called once after that.
    if (!inner.scene) return;
    if (own) inner.setPosition(own.x, own.y - 58).setScale(own.scaleX, own.scaleY).setRotation(own.rotation);
    for (const from of own?.list ?? []) {
      if (!(from instanceof Phaser.GameObjects.Image)) continue;
      let copy = copies.get(from);
      if (!copy) { copy = scene.add.image(0, 0, from.texture.key, from.frame.name).setTintFill(tint); copies.set(from, copy); inner.add(copy); }
      copy.setTexture(from.texture.key, from.frame.name).setPosition(from.x, from.y).setOrigin(from.originX, from.originY).setRotation(from.rotation).setScale(from.scaleX, from.scaleY).setFlip(from.flipX, from.flipY).setVisible(from.visible);
    }
  };
  follow();
  scene.events.on('update', follow);
  const all = scene.add.container(at.x, low(at), [inner]).setScale(at.body.scaleX, at.body.scaleY);
  all.once('destroy', () => scene.events.off('update', follow));
  return all;
}
const NIGHT = [0x4a2278, 0x2a1048, 0x7a2fc4];
function gloomRises(scene: Phaser.Scene, at: Caster, n: number, ms: number, front: boolean) {
  for (let i = 0; i < n; i++) smoke(scene, at.x + some(-60, 60), low(at) - some(0, 20), { size: some(0.6, 1.1), ms: ms * 0.5, delay: (i / n) * ms * 0.6, rise: some(30, 120), alpha: 0.75, depth: front && i % 3 === 0 ? FRONT : BACK, tint: NIGHT[i % 3] });
}
/** Set in `begin`, sent off in `loose`. A scene shows one cast, so there is never more than one. */
const waiting = new WeakMap<Phaser.Scene, Phaser.GameObjects.Container | Phaser.GameObjects.Sprite>();

// ── Ice ──────────────────────────────────────────────────────────────────

/** White frost that creeps out over the ground, with cracks running through it. */
function creepingFrost(scene: Phaser.Scene, at: Caster, wide: number, ms: number) {
  const rough = many(40, () => some(0.86, 1.1));
  const cracks = many(11, (i) => { const a = (i / 11) * TURN + some(-0.2, 0.2); return many(5, (k) => ({ a: a + some(-0.14, 0.14), r: k / 4 })); });
  film(scene, ms, (g, t) => {
    const r = wide * Phaser.Math.Easing.Sine.Out(Math.min(1, t * 1.6));
    const a = seen(t);
    const spot = (angle: number, far: number) => at2(at.x + Math.cos(angle) * r * far, low(at) + 2 + Math.sin(angle) * r * far * 0.2);
    for (const [k, tint, alpha] of [[1.06, 0x5fb4e6, 0.55], [1, 0xbfeaff, 0.7], [0.7, 0xeefaff, 0.55]]) g.fillStyle(tint, alpha * a).fillPoints(rough.map((n, i) => spot((i / 40) * TURN, n * k)), true);
    g.lineStyle(1, 0x3f93cc, 0.8 * a);
    for (const c of cracks) g.strokePoints(c.map((p) => spot(p.a, p.r * 0.95)));
  }, BACK - 0.05);
}
/** Ice that shoots up out of the ground beside someone. */
function spires(scene: Phaser.Scene, at: Caster, places: ReadonlyArray<readonly [x: number, y: number, size: number]>, ms: number, first: number) {
  places.forEach(([x, y, size], i) => {
    const ice = still(scene, 'spires', at.x + x * at.scale, low(at) + y).setOrigin(0.5, 1).setScale(size * 0.6, 0).setDepth(y > 4 ? FRONT : BACK).setFlipX(x > 0);
    const delay = ms * (first + (i / places.length) * 0.3);
    scene.tweens.chain({ targets: ice, onComplete: () => ice.destroy(), tweens: [
      { scaleX: size, scaleY: size, delay, duration: 170, ease: 'Back.easeOut', onStart: () => frost(scene, ice.x, low(at), 16, 2, 700) },
      { alpha: 0, delay: Math.max(1, ms - delay - 420), duration: 250 },
    ] });
  });
}
/** Snow that whirls round someone. With `up` it is drawn into the sky at the end. */
function whirl(scene: Phaser.Scene, at: Caster, n: number, ms: number, up = false) {
  const bits = many(n, () => ({ a: Math.random() * TURN, h: Math.random(), far: some(0.75, 1.3), fast: some(9, 15), r: some(1.5, 4) }));
  for (const front of [false, true]) film(scene, ms, (g, t) => {
    const lift = up ? since(t, 0.68, 0.32) ** 2 : 0;
    for (const b of bits) {
      const a = b.a + t * b.fast * (0.6 + t * 0.7);
      if (Math.sin(a) > 0 !== front) continue;
      const wide = (58 + b.h * 26) * at.scale * b.far * (1 - lift * 0.6);
      const [x, y] = [at.x + Math.cos(a) * wide, low(at) - b.h * 128 * at.scale + Math.sin(a) * 15 - lift * 260];
      const tail = at2(-Math.sin(a) * 11, Math.cos(a) * 3);
      g.lineStyle(b.r * 0.6, 0x9fe0ff, 0.5 * seen(t)).lineBetween(x, y, x - tail.x, y - tail.y).fillStyle(WHITE, seen(t)).fillRect(x - b.r / 2, y - b.r / 2, b.r, b.r);
    }
  }, front ? FRONT : BACK);
}

// ── Holy ─────────────────────────────────────────────────────────────────

const GOLD = 0xffd23e;
/** Light that comes down from above and widens until someone stands in it. */
function fromAbove(scene: Phaser.Scene, at: Caster, wide: number, ms: number) {
  film(scene, ms, (g, t) => {
    const w = wide * Phaser.Math.Easing.Sine.Out(Math.min(1, t * 2.4)) * Math.min(1, (1 - t) * 5);
    for (const [k, tint, alpha] of [[1.35, GOLD, 0.14], [1, 0xffe48a, 0.2], [0.66, 0xfff4c8, 0.26], [0.34, WHITE, 0.3]]) {
      g.fillStyle(tint, alpha).fillPoints([at2(at.x - w * k * 0.45, 0), at2(at.x + w * k * 0.45, 0), at2(at.x + w * k, low(at)), at2(at.x - w * k, low(at))], true).fillEllipse(at.x, low(at), w * k * 2, w * k * 0.36);
    }
  }, BACK);
}
/** Hoops of light, each a little solid, that close in round someone from all heights. */
function hoops(g: Pen, at: Caster, front: boolean, r: number, y: number, tilt: number, a: number) {
  const line = (dy: number) => many(25, (i) => { const c = (front ? 0 : Math.PI) + (i / 24) * Math.PI; return at2(at.x + Math.cos(c) * r, y + Math.sin(c) * r * 0.27 + Math.cos(c) * r * tilt + dy); });
  const dimmer = front ? 1 : 0.55;
  g.fillStyle(0xb87a10, 0.75 * a * dimmer).fillPoints([...line(5), ...line(-5).reverse()], true);
  g.fillStyle(GOLD, 0.9 * a * dimmer).fillPoints([...line(3), ...line(-4).reverse()], true);
  g.lineStyle(1.5, 0xfffbe0, a * dimmer).strokePoints(line(-3));
}

// ── The list ─────────────────────────────────────────────────────────────

const VENOM = 0x8ad83c;
const mouth = (at: Caster, dir: number) => ({ x: at.x + dir * 27 * at.scale, y: at.y - 34 * at.scale });

const OPENINGS: Record<string, Opening> = {
  blaze_3: {
    slow: 1.6, goMs: 520, color: RED, gather: 'fire_sizzle', dark: [0x1c0a1e, 0.4, 1.9],
    begin: (scene, at, ms) => redSparkles(scene, at, ms),
    loose: (scene, at, ms, _dir, sfx) => { sfx('snap'); sfx('fire_whoosh'); redBurst(scene, at, ms); },
    land: { ms: 480, play: (scene, at, ms) => redGather(scene, at, Math.min(480, ms)) },
  },
  blaze_4: {
    slow: 2.2, goMs: 1700, color: 0xff7a24, gather: 'fire_swirl', dark: [0x1c0a1e, 0.62, 1.3],
    // The flames go on while the bird is already rising out of them.
    begin: (scene, at, ms) => fireSwirl(scene, at, ms + 850, ms / (ms + 850)),
    loose: (scene, at, ms, dir, sfx) => {
      sfx('fire_whoosh');
      scene.cameras.main.shake(260, 0.006);
      phoenixRises(scene, at, ms, dir);
      scene.time.delayedCall(ms * 0.25, () => sfx('phoenix'));
      scene.time.delayedCall(ms * 0.6, () => sfx('wings'));
    },
    land: { ms: STOOP_MS, play: (scene, at, ms, dir, sfx) => { sfx('fire_dive'); blaze(scene, at, 4, ms, dir); } },
  },
  lightning_bolt_3: {
    slow: 1.6, goMs: 620, color: 0xffe45c, dark: [0x070a1c, 0.5, 1.5],
    begin: (scene, at, ms) => crawling(scene, at, ms, 1, 8),
    loose: (scene, at, ms, dir, sfx) => {
      sfx('lightning');
      const hand = spotAt(at, dir, 'hand');
      flashes(scene, hand, { x: beyond(dir), y: hand.y - 14 }, ms * 0.8, 3);
      crawling(scene, at, ms * 0.5, 5, 1);
    },
    land: struckBy,
  },
  lightning_bolt_4: {
    slow: 2.1, goMs: 1500, color: 0xffe45c, dark: [0x04061a, 0.72, 1.25],
    begin: (scene, at, ms, _dir, sfx) => {
      stormClouds(scene, ms + 1500, 0x7078a0, true);
      scene.time.delayedCall(ms * 0.45, () => sfx('lightning'));
      crawling(scene, at, ms, 0, 3);
    },
    loose: (scene, at, ms, dir, sfx) => {
      // The sky strikes the caster, who holds it, and then sends it on.
      sfx('lightning_big');
      scene.cameras.main.flash(130, 255, 250, 220);
      scene.cameras.main.shake(320, 0.011);
      const hand = spotAt(at, dir, 'hand');
      flashes(scene, { x: at.x + 20, y: -10 }, { x: at.x, y: at.y - 30 }, ms * 0.45, 4.5);
      shockwave(scene, at.x, low(at), 0xffe45c, 260, 420);
      crawling(scene, at, ms * 0.85, 12, 5);
      const held = glow(scene, 110, 0xffe45c, 0.75).setPosition(at.x, at.y).setDepth(BACK);
      scene.tweens.add({ targets: held, alpha: 0, delay: ms * 0.55, duration: ms * 0.3, onComplete: () => held.destroy() });
      scene.time.delayedCall(ms * 0.55, () => {
        sfx('lightning');
        scene.cameras.main.shake(240, 0.008);
        for (const y of [-26, 0, 22]) flashes(scene, hand, { x: beyond(dir), y: hand.y + y }, ms * 0.4, y ? 2.2 : 4.5);
      });
    },
    // It stays dark over there too, so that the dragon shines.
    land: { ...struckBy, play: (scene, at, ms, dir, sfx) => { dim(scene, 0x04061a, 0.68, ms); struckBy.play(scene, at, ms, dir, sfx); } },
  },
  shadow_bolt_3: {
    slow: 1.9, goMs: 800, color: 0x9a4dff, dark: [0x0c0618, 0.55, 1.4],
    begin: (scene, at, ms, dir) => {
      // It lies on the ground behind them, grows, and stands up.
      const shade = shapeOf(scene, at, 0x10061c).setDepth(BACK).setAlpha(0).setRotation(-dir * 1.42);
      const [w, h] = [shade.scaleX, shade.scaleY];
      shade.setScale(w * 0.35, h * 0.5);
      const eyes = [-1, 1].map((side) => scene.add.ellipse(dir * 5 + side * 5, -85, 6, 3, 0xe9b8ff).setAlpha(0).setRotation(side * 0.3));
      const rim = glow(scene, 62, 0x9a4dff, 0).setPosition(0, -60);
      shade.addAt(rim, 0).add(eyes);
      scene.tweens.chain({ targets: shade, tweens: [
        { alpha: 0.9, scaleX: w * 0.5, scaleY: h * 1.05, duration: ms * 0.42, ease: 'Sine.easeInOut' },
        { rotation: 0, scaleX: w * 1.3, scaleY: h * 1.32, alpha: 1, duration: ms * 0.38, ease: 'Back.easeOut' },
      ] });
      scene.tweens.add({ targets: rim, alpha: 0.75, delay: ms * 0.5, duration: ms * 0.3 });
      scene.tweens.add({ targets: eyes, alpha: 1, delay: ms * 0.78, duration: ms * 0.1 });
      gloomRises(scene, at, 12, ms * 1.4, false);
      waiting.set(scene, shade);
    },
    loose: (scene, _at, ms, dir, sfx) => {
      sfx('shadow');
      const shade = waiting.get(scene);
      if (!shade?.scene) return;
      shade.setDepth(FRONT);
      scene.tweens.chain({ targets: shade, onComplete: () => shade.destroy(), tweens: [
        { x: shade.x - dir * 14, rotation: -dir * 0.14, duration: ms * 0.25, ease: 'Sine.easeOut' },
        { x: beyond(dir) + dir * 90, rotation: dir * 0.75, scaleX: shade.scaleX * 1.25, duration: ms * 0.6, ease: 'Quad.easeIn' },
      ] });
      const trail = scene.time.addEvent({ delay: 35, repeat: Math.floor((ms * 0.8) / 35), callback: () => { if (shade.scene) smoke(scene, shade.x, shade.y - some(20, 110), { size: some(0.4, 0.8), ms: 480, rise: 12, alpha: 0.7, tint: NIGHT[between(0, 2)] }); else trail.remove(); } });
    },
  },
  shadow_bolt_4: {
    slow: 2.3, goMs: 1500, color: 0x9a4dff, dark: [0x06020e, 0.82, 1.3],
    begin: (scene, at, ms) => {
      // Two whirls of darkness open behind them, and their own colours go out.
      const whirls = [0, 1].map((v) => still(scene, 'vortex', at.x, at.y - 4, v).setDepth(BACK).setScale(0).setAlpha(v ? 0.55 : 0.9));
      whirls.forEach((w, i) => {
        scene.tweens.add({ targets: w, scale: i ? 2 : 1.6, duration: ms * 0.6, ease: 'Sine.easeOut' });
        scene.tweens.add({ targets: w, angle: i ? 500 : -500, duration: ms + 900 });
        scene.tweens.add({ targets: w, alpha: 0, delay: ms * 0.95, duration: 500, onComplete: () => w.destroy() });
      });
      const dark = shapeOf(scene, at, 0x0b0414).setDepth(FRONT - 0.1).setAlpha(0);
      scene.tweens.add({ targets: dark, alpha: 0.96, delay: ms * 0.2, duration: ms * 0.6 });
      scene.tweens.add({ targets: dark, alpha: 0, delay: ms + 850, duration: 380, onComplete: () => dark.destroy() });
      gloomRises(scene, at, 26, ms * 1.7, true);
    },
    loose: (scene, at, ms, dir, sfx) => {
      sfx('shadow_big');
      scene.cameras.main.shake(420, 0.008);
      const it = moving(scene, 'terror', at.x, low(at) + 30).setDepth(BACK).setScale(0.5).setAlpha(0);
      const halo = glow(scene, 150, 0x7a2fc4, 0).setPosition(at.x, at.y - 30).setDepth(BACK - 0.05);
      scene.tweens.chain({ targets: halo, onComplete: () => halo.destroy(), tweens: [{ alpha: 0.7, duration: ms * 0.3 }, { alpha: 0, delay: ms * 0.3, duration: ms * 0.25 }] });
      scene.tweens.chain({ targets: it, onComplete: () => it.destroy(), tweens: [
        { y: at.y - 34, scale: 1.12, alpha: 1, duration: ms * 0.36, ease: 'Quad.easeOut' },
        { y: at.y - 40, scale: 1.18, duration: ms * 0.24, ease: 'Sine.easeInOut', onComplete: () => it.setDepth(FRONT) },
        { x: beyond(dir) + dir * 80, scale: 1.45, duration: ms * 0.36, ease: 'Quad.easeIn' },
      ] });
    },
  },
  freeze_spray_3: {
    slow: 1.6, goMs: 1390, color: 0x8fdcff, dark: [0x0a2348, 0.36, 1.2],
    begin: (scene, at, ms) => {
      creepingFrost(scene, at, 150, ms + 1200);
      frost(scene, at.x, low(at), 90, 16, ms * 1.3);
      spires(scene, at, [[-58, -3, 0.42], [62, -2, 0.46], [-88, -1, 0.3], [94, -2, 0.32]], ms + 1200, 0.2);
    },
    loose: (scene, at, ms, dir, sfx) => { sfx('spell_fly'); coneOfCold(scene, spotAt(at, dir, 'hand'), dir, 3, ms); },
  },
  freeze_spray_4: {
    slow: 2.2, goMs: 1390, color: 0x8fdcff, dark: [0x061a3c, 0.62, 1.2],
    begin: (scene, at, ms, _dir, sfx) => {
      creepingFrost(scene, at, 190, ms + 1200);
      whirl(scene, at, 130, ms + 700);
      frost(scene, at.x, low(at), 110, 22, ms * 1.4);
      spires(scene, at, [[-64, -3, 0.85], [66, -3, 0.9], [-30, -7, 1.15], [32, -7, 1.2], [-98, -2, 0.6], [100, -2, 0.62], [-74, 9, 0.34], [76, 9, 0.34]], ms + 1200, 0.22);
      scene.time.delayedCall(ms * 0.45, () => { sfx('ice'); scene.cameras.main.shake(420, 0.006); });
    },
    loose: (scene, at, ms, dir, sfx) => { sfx('ice_big'); scene.cameras.main.shake(300, 0.007); coneOfCold(scene, spotAt(at, dir, 'hand'), dir, 4, ms); },
  },
  blizzard_3: {
    slow: 1.9, goMs: 760, color: 0xbfe6ff, dark: [0x54647c, 0.62, 1.7],
    begin: (scene, at, ms) => { stormClouds(scene, ms + 760, 0xc4d0e0, false); whirl(scene, at, 120, ms + 700, true); frost(scene, at.x, low(at), 80, 10, ms); },
    loose: (scene, at, _ms, _dir, sfx) => { sfx('spell_fly'); shockwave(scene, at.x, low(at), 0xd8f4ff, 240, 460); },
  },
  poison_3: {
    slow: 1.7, goMs: 820, color: VENOM, dark: [0x16240c, 0.55, 1.4],
    begin: (scene, at, ms) => {
      for (let i = 0; i < 34; i++) smoke(scene, at.x + some(-1, 1) * 92, low(at) + some(-4, 8), { size: some(0.5, 1.05), ms: ms * 0.7, delay: (i / 34) * ms * 0.8, rise: some(20, 110), alpha: 0.6, depth: i % 4 ? BACK : FRONT, tint: [0x7fc030, 0x4f8420, 0xa8dc50][i % 3] });
      motes(scene, at, 0xc8f070, 26, ms * 1.3, 80);
    },
    loose: (scene, at, ms, dir, sfx) => {
      sfx('poison');
      // All of it draws together into a grinning face that drifts away toward them.
      const face = still(scene, 'fume', at.x + dir * 34, at.y - 40).setDepth(FRONT).setScale(0.2).setAlpha(0);
      scene.tweens.chain({ targets: face, onComplete: () => face.destroy(), tweens: [
        { scale: 0.95, alpha: 0.95, duration: ms * 0.4, ease: 'Back.easeOut' },
        { x: beyond(dir), scale: 1.25, duration: ms * 0.55, ease: 'Quad.easeIn' },
      ] });
    },
  },
  heal_3: {
    slow: 1.8, goMs: 640, color: 0xffdf80, dark: [0x2a2110, 0.34, 1.3],
    begin: (scene, at, ms) => { feathers(scene, 30, ms + 640, [0xc98a14, 0xffdc5c]); fromAbove(scene, at, 34, ms + 500); motes(scene, at, 0xffe06a, 20, ms * 1.3, 54); },
    loose: (scene, at, _ms, _dir, sfx) => { sfx('fairy'); shockwave(scene, at.x, low(at), 0xffe48a, 250, 560); },
  },
  heal_4: {
    slow: 2.4, goMs: 1150, color: 0xffdf80, dark: [0x14183a, 0.62, 1.25],
    begin: (scene, at, ms, _dir, sfx) => {
      fromAbove(scene, at, 62, ms + 1050);
      motes(scene, at, 0xffe06a, 44, ms + 900, 74);
      scene.tweens.add({ targets: at.body, y: at.y - 24, delay: ms * 0.25, duration: ms * 0.7, ease: 'Sine.easeInOut', onUpdate: () => { at.lift = at.y - at.body.y; } });
      scene.time.delayedCall(ms * 0.55, () => { sfx('fairy'); wings(scene, { ...at, y: at.y - 18 }, 104, ms * 0.45 + 1100); });
    },
    loose: (scene, at, ms, _dir, sfx) => {
      sfx('boon_big');
      feathers(scene, 22, ms * 1.5);
      shockwave(scene, at.x, low(at), 0xfff0a0, 420, 700);
      const flare = glow(scene, 130, 0xffe59a, 0.8).setPosition(at.x, at.y - 24).setDepth(BACK);
      scene.tweens.add({ targets: flare, alpha: 0, scale: flare.scale * 1.8, duration: ms * 0.7, onComplete: () => flare.destroy() });
      scene.tweens.add({ targets: at.body, y: at.y, delay: ms * 0.5, duration: ms * 0.42, ease: 'Sine.easeInOut', onUpdate: () => { at.lift = at.y - at.body.y; }, onComplete: () => { at.lift = 0; } });
    },
  },
  divine_protection_3: {
    slow: 1.9, goMs: 760, color: 0xffdf80, dark: [0x14183a, 0.5, 1.3],
    begin: (scene, at, ms) => {
      const long = ms + 700;
      const all = many(5, (i) => ({ y: low(at) - 8 - i * 27 * at.scale, tilt: i % 2 ? 0.09 : -0.09, start: i * 0.08 }));
      for (const front of [false, true]) film(scene, long, (g, t) => {
        const go = since(t, ms / long, 1 - ms / long);
        for (const o of all) {
          const k = Phaser.Math.Easing.Cubic.Out(since(t, o.start, 0.36));
          // They close in, hold, and fly outward again to whoever is to be protected.
          if (k) hoops(g, at, front, 50 * at.scale + (1 - k) * 210 + go * go * 330, o.y, o.tilt * Math.cos(t * 7), k * (1 - go));
        }
      }, front ? FRONT : BACK);
      motes(scene, at, 0xffe06a, 24, ms * 1.2, 56);
    },
    loose: (scene, at, _ms, _dir, sfx) => { sfx('ward'); shockwave(scene, at.x, low(at), 0xfff0a0, 420, 620); },
  },
};

/** What a breath is made of: dark outside, bright inside, and how it sounds. */
const BREATHS = {
  fire: { tints: [0xc93a1a, 0xff8a2a, 0xffe6a0], dark: 0x1c0a0e, sounds: ['fire', 'fire', 'fire_big'], charge: 'charge_fire' },
  ice: { tints: [0x1f5fa8, 0x74d4ff, 0xe8fbff], dark: 0x0a2348, sounds: ['ice', 'ice', 'ice_big'], charge: 'charge_ice' },
  lightning: { tints: [0x8a6a10, 0xffe45c, 0xfffbe0], dark: 0x0a0a24, sounds: ['lightning', 'lightning', 'lightning_big'], charge: 'charge_lightning' },
} as const satisfies Record<string, { tints: readonly number[]; dark: number; sounds: readonly SfxKind[]; charge: SfxKind }>;

/** A dragon breathes in until the chest glows, and everything then pours out between the open jaws. */
function dragonBreath(level: number, of: keyof typeof BREATHS): Opening {
  const { tints, dark, sounds, charge } = BREATHS[of];
  return {
    slow: 0.9 + level * 0.3, goMs: 560 + level * 130, color: tints[1], dark: [dark, 0.14 + level * 0.12, 1.3], gather: charge,
    begin: (scene, at, ms, dir) => {
      const to = mouth(at, dir);
      const air = many(14 + level * 11, () => ({ a: some(-0.75, 0.75), far: some(60, 90 + level * 27), start: Math.random() * 0.75 }));
      film(scene, ms, (g, t) => { for (const b of air) {
        const k = since(t, b.start, 0.25);
        if (!k || k === 1) continue;
        const spot = (d: number) => at2(to.x + dir * Math.cos(b.a) * d, to.y + Math.sin(b.a) * d);
        const d = b.far * (1 - k * k);
        const [p, q] = [spot(d), spot(d + 14)];
        g.lineStyle(2, k > 0.6 ? tints[1] : tints[2], k).lineBetween(p.x, p.y, q.x, q.y);
      } });
      const chest = glow(scene, 26 + level * 7, tints[1], 0).setPosition(at.x, at.y - 4).setDepth(FRONT);
      const heart = glow(scene, 11 + level * 3, tints[2], 0).setPosition(at.x, at.y - 4).setDepth(FRONT);
      // It rises from the chest up the throat, and is in the mouth when the jaws open.
      scene.tweens.add({ targets: [chest, heart], alpha: 0.85, scale: '*=1.4', delay: ms * 0.2, duration: ms * 0.5, ease: 'Sine.easeIn' });
      scene.tweens.add({ targets: [chest, heart], x: to.x, y: to.y, delay: ms * 0.74, duration: ms * 0.26, ease: 'Quad.easeIn' });
      scene.tweens.add({ targets: [chest, heart], alpha: 0, delay: ms + 60, duration: 200, onComplete: () => { chest.destroy(); heart.destroy(); } });
      scene.tweens.add({ targets: at.body, x: at.x - dir * (4 + level * 3), duration: ms * 0.95, ease: 'Sine.easeInOut' });
    },
    loose: (scene, at, ms, dir, sfx) => {
      sfx(sounds[level - 1]);
      if (level > 1) scene.cameras.main.shake(ms * 0.8, 0.002 + level * 0.0018);
      const from = mouth(at, dir);
      const open = 14 + level * 12;
      // The light of it in the open jaws, for as long as it pours out.
      const blaze = glow(scene, 24 + level * 5, tints[1], 0.95).setPosition(from.x, from.y).setDepth(FRONT);
      scene.tweens.add({ targets: blaze, scale: blaze.scale * 1.25, duration: 70, yoyo: true, repeat: Math.floor((ms * 0.7) / 140) });
      scene.tweens.add({ targets: blaze, alpha: 0, delay: ms * 0.72, duration: ms * 0.2, onComplete: () => blaze.destroy() });
      if (of === 'fire') {
        const n = 34 + level * 12;
        for (let i = 0; i < n; i++) scene.time.delayedCall((i / n) * Math.max(0, ms - 330), () => {
          const lick = moving(scene, 'ball', from.x + dir * 4, from.y).setOrigin(dir > 0 ? 0.7 : 0.3, 0.5).setFlipX(dir < 0).setScale(0.12).setDepth(FRONT);
          const y = from.y + 22 + some(-open, open);
          lick.setRotation(Math.atan2(y - from.y, 300) * dir);
          scene.tweens.add({ targets: lick, x: beyond(dir), y, scale: some(0.5, 0.75) + level * 0.17, duration: some(250, 320), ease: 'Sine.easeIn', onComplete: () => lick.destroy() });
          if (i % 3 === 0) embers(scene, from.x + dir * 40, from.y, 40, 3, 1, 50);
        });
        return;
      }
      const far = Math.abs(beyond(dir) - from.x);
      const bits = many((of === 'ice' ? 60 : 30) + level * 30, () => ({ start: Math.random() * 0.62, y: some(-1, 1), r: some(6, 11 + level * 2), turn: some(4, 9) }));
      film(scene, ms, (g, t) => { for (const [layer, tint] of tints.entries()) for (const b of bits) {
        const k = since(t, b.start, 0.3);
        if (!k || k === 1) continue;
        const [x, y] = [from.x + dir * k ** 1.4 * far, from.y + k * 22 + b.y * open * 1.3 * k];
        const r = b.r * (0.25 + k * 1.1) * (1 - layer * 0.28);
        g.fillStyle(tint, 0.8 * Math.min(1, (1 - k) * 5));
        if (of === 'ice') star(g, x, y, r, k * b.turn, 6, 0.35); else g.fillCircle(x, y, r * 0.45);
      } });
      if (of === 'lightning') film(scene, ms * 0.85, (g, t) => { for (let i = 0; i < 1 + level; i++) jag(g, from, { x: beyond(dir), y: from.y + 22 + some(-open, open) * 1.4 }, 15, 2.2 * seen(t)); });
    },
    // The stream is already on its way, so nothing else flies in ahead of it.
    land: { ms: 60, play: () => undefined },
  };
}

export const openingOf = (skillId = ''): Opening | undefined => {
  const [id, of] = skillId.split(':');
  const level = Number(id.match(/^dragon_breath_(\d)$/)?.[1]);
  return level ? dragonBreath(level, of === 'ice' || of === 'lightning' ? of : 'fire') : OPENINGS[id];
};
