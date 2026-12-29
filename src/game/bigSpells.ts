import Phaser from 'phaser';
import type { SfxKind } from '../engine/audio';
import type { ElementType } from '../schemas/gameSchemas';
import { alive, BACK, crystal, dim, fireball, FRONT, jag, SHADE, shardsFromEverywhere, shockwave } from './spellFx';
import { crescents, lightningSpear, sparkBalls } from './signs';
import { blast, cage, fallingSun, mushroom, phoenix, rain, shriekers, thunderDragon, venomSnake, wallOfFire, whiteout } from './topSpells';

/** What stronger spells add. Each level brings something new on top of the level below, and nothing here costs pictures. */
interface Spot { x: number; y: number }
type Target = Spot & { scale: number };
const [WIDE, HIGH] = [480, 270];
const between = Phaser.Math.Between;
const some = Phaser.Math.FloatBetween;

const run = (scene: Phaser.Scene, targets: object, duration: number, props: Record<string, unknown>) =>
  new Promise<void>((done) => scene.tweens.add({ targets, duration: Math.max(1, duration), ...props, onComplete: () => done() }));
const wait = (scene: Phaser.Scene, ms: number) => new Promise<void>((done) => scene.time.delayedCall(ms, done));

/** Spells whose first level is already far above a beginner's. */
const HEAD_START: Record<string, number> = { inferno: 4, storm: 2, cataclysm: 5, miasma: 1, life_drain: 1 };
/** Spells with only one level, by how mighty they look. */
const ALONE: Record<string, number> = { the_big_one: 6, resurrect: 4, soul_rend: 4, plague: 3, combustion: 3, deep_freeze: 3, lightning_form: 3, feast: 3, charm: 2, dispel: 2, elemental_shield: 2, haste: 2, sacrifice: 2, blood_pact: 2, shadow_step: 2, rally: 2 };
export const isCataclysm = (skillId = '') => skillId.startsWith('cataclysm');
/** How mighty a spell looks, 1 to 6. */
export function mightOf(skillId = ''): number {
  const alone = ALONE[skillId.split(':')[0]];
  if (alone) return alone;
  const [, family, level] = skillId.split(':')[0].match(/^(.*?)_(\d+)$/) ?? [];
  return family ? Math.min(6, Number(level) + (HEAD_START[family] ?? 0)) : 1;
}

const FLAMES = [0x8f2413, 0xe04a1c, 0xff8a3c, 0xffd75e, 0xfff6cf];
/** A roaring column of fire from the ground to the top of the picture. */
function pillar(scene: Phaser.Scene, x: number, low: number, wide: number, ms: number, tints: readonly number[] = FLAMES) {
  const g = alive(scene, 50, (p) => {
    tints.forEach((color, i) => {
      const w = wide * (1 - i * 0.19);
      const left: Phaser.Math.Vector2[] = [];
      const right: Phaser.Math.Vector2[] = [];
      for (let y = 0; y <= low + 20; y += 14) {
        const thin = 0.72 + 0.28 * (y / low);
        left.push(new Phaser.Math.Vector2(-w * thin + some(-6, 6), y - low));
        right.unshift(new Phaser.Math.Vector2(w * thin + some(-6, 6), y - low));
      }
      p.fillStyle(color, i ? 1 : 0.75).fillPoints([...left, ...right], true);
      p.fillEllipse(0, 0, w * 2.1, 26 - i * 4);
    });
  }).setPosition(x, low).setScale(0, 1);
  scene.tweens.chain({ targets: g, onComplete: () => g.destroy(), tweens: [{ scaleX: 1, duration: ms * 0.14, ease: 'Back.easeOut' }, { scaleX: 0, delay: ms * 0.42, duration: ms * 0.3, ease: 'Quad.easeIn' }] });
}

function moreFire(scene: Phaser.Scene, at: Target, might: number, ms: number, dir: number, family: string) {
  const low = at.y + 54 * at.scale;
  if (family === 'the_big_one') { dim(scene, 0x2a0a04, 0.7, ms); return mushroom(scene, at, ms * 1.25); }
  if (family === 'bomb') {
    blast(scene, at, 44, ms);
    if (might >= 2) [[-58, 14], [62, 4], [4, -34]].forEach(([x, y], i) => scene.time.delayedCall(230 + i * 210, () => blast(scene, { x: at.x + x, y: at.y + y }, 52, ms * 0.8)));
    return;
  }
  if (might === 6) {
    dim(scene, 0x3a0a04, 0.86, ms * 1.3);
    fallingSun(scene, at, ms * 0.42);
    scene.time.delayedCall(ms * 0.4, () => wallOfFire(scene, at, 215, ms * 0.95));
    return;
  }
  if (might === 5) {
    dim(scene, 0x3a0a04, 0.8, ms);
    wallOfFire(scene, at, 150, ms);
    return burningRocks(scene, at, 14, ms);
  }
  shockwave(scene, at.x, low, FLAMES[3], 130 + might * 60, ms * 0.5);
  // Fire runs away along the ground on both sides.
  for (let i = 0; i < might * 2; i++) {
    const way = i % 2 ? 1 : -1;
    const far = 40 + Math.floor(i / 2) * 32;
    const flame = fireball(scene, 9 + might).setPosition(at.x + way * far, low - 4).setScale(0);
    scene.tweens.chain({ targets: flame, onComplete: () => flame.destroy(), tweens: [
      { scaleX: 1, scaleY: 1.8, delay: i * 40, duration: ms * 0.18, ease: 'Back.easeOut' },
      { scale: 0, delay: ms * 0.25, duration: ms * 0.3 },
    ] });
  }
  if (might < 3) return;
  dim(scene, 0x3a0a04, 0.5 + might * 0.06, ms);
  if (might === 3) pillar(scene, at.x, low, 43, ms);
  else phoenix(scene, at, ms, dir);
}
/** Burning rocks rain down over the whole field. */
function burningRocks(scene: Phaser.Scene, at: Target, count: number, ms: number) {
  const low = at.y + 54 * at.scale;
  for (let i = 0; i < count; i++) {
    const to = { x: i % 2 ? between(20, 460) : at.x + between(-90, 90), y: low - between(0, 16) };
    const rock = fireball(scene, between(6, 11)).setPosition(to.x + 90, -30);
    scene.tweens.add({ targets: rock, ...to, delay: i * (ms * 0.045), duration: 260, ease: 'Quad.easeIn', onComplete: () => { shockwave(scene, to.x, to.y, FLAMES[2], 60, 220); rock.destroy(); } });
  }
}

/** Storm clouds roll in along the top. */
function clouds(scene: Phaser.Scene, ms: number) {
  for (let i = 0; i < 16; i++) {
    const cloud = scene.add.graphics().setPosition(i * 32 + between(-8, 8), -40);
    const r = between(24, 38);
    cloud.fillStyle(0x10131f, 1).fillCircle(0, 0, r).fillStyle(0x262c42, 1).fillCircle(-4, -7, r * 0.78);
    scene.tweens.chain({ targets: cloud, onComplete: () => cloud.destroy(), tweens: [{ y: between(-4, 14), duration: ms * 0.15 }, { alpha: 0, delay: ms * 0.55, duration: ms * 0.3 }] });
  }
}
function moreLightning(scene: Phaser.Scene, at: Target, might: number, ms: number, dir: number, family: string) {
  const low = at.y + 54 * at.scale;
  if (family === 'shock') return might >= 2 ? cage(scene, at, ms) : sparkBalls(scene, at, ms);
  if (family === 'storm') rain(scene, ms);
  if (family === 'lightning_bolt' && might >= 4) thunderDragon(scene, at, ms * 0.8, dir);
  else if (family === 'lightning_bolt') { if (might >= 3) dim(scene, 0x070a1c, 0.6, ms); lightningSpear(scene, at, might, ms, dir); }
  if (might < 2) return;
  shockwave(scene, at.x, low, 0xffe45c, 110 + might * 60, ms * 0.4);
  if (might < 3 || family === 'lightning_bolt') return;
  dim(scene, 0x070a1c, 0.5 + might * 0.07, ms);
  clouds(scene, ms);
  if (might < 4) return;
  // The sky strikes everywhere at once.
  for (let i = 0; i < might * 3; i++) {
    scene.time.delayedCall(ms * 0.1 + i * 70, () => {
      const g = scene.add.graphics().setDepth(i % 3 ? BACK : FRONT);
      const x = between(10, WIDE - 10);
      jag(g, { x: x + between(-40, 40), y: 0 }, { x, y: low + between(-14, 10) }, 14, 2.6);
      scene.tweens.add({ targets: g, alpha: 0, delay: 60, duration: 160, onComplete: () => g.destroy() });
    });
  }
}

function moreIce(scene: Phaser.Scene, at: Target, might: number, ms: number, dir: number, family: string) {
  const low = at.y + 58 * at.scale;
  shockwave(scene, at.x, low, 0xc9f4ff, 110 + might * 60, ms * 0.4);
  shardsFromEverywhere(scene, at, 6 + might * 9, { near: 20, far: 48 + might * 17, short: 20, long: 58 + might * 14 }, ms);
  if (might < 3) return;
  dim(scene, 0x0a2348, 0.4 + might * 0.07, ms);
  if (family === 'blizzard') whiteout(scene, ms * 1.15, dir);
  // Great crystals drop out of the sky.
  for (let i = 0; i < might - 1; i++) {
    const x = at.x + (i ? between(-80, 80) : 0);
    const lean = some(-0.6, 0.6);
    const big = crystal(scene, 70 + might * 12, 30 + might * 4).setPosition(x - lean * 230, -80).setRotation(Math.PI / 2 - lean);
    scene.tweens.add({ targets: big, x, y: low - 34, delay: i * 150, duration: 210, ease: 'Quad.easeIn', onComplete: () => {
      shockwave(scene, x, low, 0xffffff, 150, 260);
      for (let k = 0; k < 10; k++) {
        const bit = crystal(scene, between(9, 18), 6).setPosition(x, low - 24).setRotation(Math.random() * 6);
        scene.tweens.add({ targets: bit, x: x + between(-90, 90), y: low - between(0, 90), alpha: 0, duration: between(300, 520), ease: 'Quad.easeOut', onComplete: () => bit.destroy() });
      }
      big.destroy();
    } });
  }
}

const NIGHT = [0x07030c, 0x1c0830, 0x5b1f96];
/** A clawed hand of shadow that comes up out of the ground, wavers, and closes. */
export function claw(scene: Phaser.Scene, x: number, low: number, tall: number, delay: number, ms: number, rim = NIGHT[2]) {
  const lean = between(-10, 10);
  const phase = Math.random() * 6;
  let beat = 0;
  const g = alive(scene, 60, (p) => {
    beat += 0.25;
    const sway = Math.sin(beat + phase) * 4;
    const palm = { x: lean + sway, y: -tall };
    const draw = (color: number, fat: number) => {
      p.lineStyle(9 + fat, color, 1).strokePoints([new Phaser.Math.Vector2(0, 6), new Phaser.Math.Vector2(lean * 0.4 - sway * 0.5, -tall * 0.5), new Phaser.Math.Vector2(palm.x, palm.y)]);
      p.fillStyle(color, 1).fillCircle(palm.x, palm.y, 8 + fat * 0.5);
      for (let f = -2; f <= 2; f++) {
        const knuckle = { x: palm.x + f * 5.5, y: palm.y - 10 + Math.abs(f) * 2 };
        const curl = Math.sin(beat * 0.8 + phase + f) * 3;
        p.lineStyle(3.5 + fat, color, 1).lineBetween(palm.x + f * 3, palm.y - 3, knuckle.x, knuckle.y);
        p.fillTriangle(knuckle.x - 2 - fat * 0.5, knuckle.y, knuckle.x + 2 + fat * 0.5, knuckle.y, knuckle.x + f * 2 + curl, knuckle.y - 13 - fat);
      }
    };
    draw(rim, 3);
    draw(NIGHT[0], 0);
  }).setPosition(x, low).setScale(1, 0);
  scene.tweens.chain({ targets: g, onComplete: () => g.destroy(), tweens: [{ scaleY: 1, delay, duration: ms * 0.25, ease: 'Back.easeOut' }, { scaleY: 0, delay: ms * 0.35, duration: ms * 0.2, ease: 'Quad.easeIn' }] });
}
function moreShadow(scene: Phaser.Scene, at: Target, might: number, ms: number) {
  if (might < 3) return crescents(scene, at, 3, ms);
  dim(scene, NIGHT[0], 0.55 + might * 0.08, ms);
  shockwave(scene, at.x, at.y, 0xc98bff, 130 + might * 60, ms * 0.5);
  if (might === 3) jaws(scene, at, ms);
  else reaper(scene, at, ms);
}
/** Huge jaws of darkness that open round someone and snap shut. */
function jaws(scene: Phaser.Scene, at: Target, ms: number) {
  const clock = { t: 0 };
  const g = scene.add.graphics().setDepth(FRONT);
  scene.tweens.add({ targets: clock, t: 1, duration: ms, onUpdate: () => {
    const { t } = clock;
    const open = t < 0.36 ? Math.min(1, t * 6) : Math.max(0, 1 - (t - 0.36) * 13);
    const fade = Math.min(1, (1 - t) * 3.4);
    g.clear();
    for (const way of [-1, 1]) for (const [fat, tint] of [[6, NIGHT[2]], [0, NIGHT[0]]]) {
      const y = at.y + way * (14 + open * 52);
      const edge = Array.from({ length: 15 }, (_, i) => { const u = (i / 14) * 2 - 1; return new Phaser.Math.Vector2(at.x + u * (84 + fat), y + way * (u * u * -12) - way * (i % 2 ? 24 + fat : 0)); });
      g.fillStyle(tint, fade).fillPoints([...edge, new Phaser.Math.Vector2(at.x + 74, y + way * (34 + fat)), new Phaser.Math.Vector2(at.x, y + way * (54 + fat)), new Phaser.Math.Vector2(at.x - 74, y + way * (34 + fat))], true);
    }
    const y = at.y - (14 + open * 52) - 25;
    for (const s of [-1, 1]) g.fillStyle(0xff4a5a, fade).fillTriangle(at.x + s * 44, y - 9, at.x + s * 14, y + 3, at.x + s * 40, y + 5);
  }, onComplete: () => g.destroy() });
  scene.time.delayedCall(ms * 0.43, () => scene.cameras.main.shake(320, 0.016));
}
/** Death itself stands behind them, as tall as the picture, and swings. */
function reaper(scene: Phaser.Scene, at: Target, ms: number) {
  const point = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
  const clock = { t: 0 };
  const g = scene.add.graphics().setDepth(BACK);
  const blade = scene.add.graphics().setDepth(FRONT);
  scene.tweens.add({ targets: clock, t: 1, duration: ms, onUpdate: () => {
    const { t } = clock;
    const fade = Math.min(1, t * 5, (1 - t) * 3.4);
    const [x, y] = [at.x + 34, 70 + Math.sin(t * 12) * 3];
    g.clear();
    for (const [k, tint] of [[1.07, NIGHT[2]], [1, 0x0d0616]]) {
      g.fillStyle(tint, fade).fillPoints([point(x, y - 62 * k), point(x + 34 * k, y - 26), point(x + 74 * k, y + 32), ...Array.from({ length: 9 }, (_, i) => point(x + (86 - i * 21.5) * k, 205 + (i % 2 ? -16 : 0) + Math.sin(t * 18 + i) * 4)), point(x - 74 * k, y + 32), point(x - 34 * k, y - 26)], true);
    }
    // A skull in the hood.
    g.fillStyle(0xd9d2ea, fade).fillEllipse(x, y - 20, 33, 38).fillRect(x - 9, y - 6, 18, 13).fillStyle(0x0d0616, fade).fillEllipse(x - 8, y - 20, 10, 13).fillEllipse(x + 8, y - 20, 10, 13).fillTriangle(x, y - 13, x - 3, y - 6, x + 3, y - 6);
    for (let i = -1; i <= 1; i++) g.fillRect(x + i * 5 - 1, y, 2, 7);
    g.fillStyle(0xc98bff, fade).fillCircle(x - 8, y - 19, 2.4).fillCircle(x + 8, y - 19, 2.4);
    // The scythe is raised, held, and comes down.
    const swing = Phaser.Math.Clamp((t - 0.34) / 0.1, 0, 1);
    const a = -2.2 + swing * -1.15;
    const hand = point(x - 26, y + 52);
    const tip = point(hand.x + Math.cos(a) * 118, hand.y + Math.sin(a) * 118);
    const side = a - 1.35;
    const curve = (r: number, bend: number) => Array.from({ length: 9 }, (_, i) => { const u = i / 8; return point(tip.x + Math.cos(side + u * bend) * r * u, tip.y + Math.sin(side + u * bend) * r * u); });
    blade.clear().lineStyle(8, 0x0d0616, fade).lineBetween(hand.x - Math.cos(a) * 34, hand.y - Math.sin(a) * 34, tip.x, tip.y).lineStyle(4, 0x6a4a8a, fade).lineBetween(hand.x - Math.cos(a) * 34, hand.y - Math.sin(a) * 34, tip.x, tip.y);
    blade.fillStyle(NIGHT[2], fade).fillPoints([...curve(104, -0.9), ...curve(96, -0.28).reverse()], true).fillStyle(0xe6dcff, fade).fillPoints([...curve(98, -0.82), ...curve(92, -0.42).reverse()], true);
    const cut = Phaser.Math.Clamp((t - 0.4) / 0.22, 0, 1);
    if (cut > 0 && cut < 1) blade.fillStyle(0xe6dcff, 1 - cut).fillTriangle(at.x - 130, at.y - 34, at.x + 130, at.y + 30, at.x + 10, at.y - 14 + 16 * (1 - cut)).fillTriangle(at.x - 130, at.y - 34, at.x + 130, at.y + 30, at.x - 10, at.y + 14 - 16 * (1 - cut));
  }, onComplete: () => { g.destroy(); blade.destroy(); } });
  scene.time.delayedCall(ms * 0.42, () => { scene.cameras.main.shake(460, 0.018); });
}

/** Green fumes that gather into a skull, and fall apart again. */
export function fumes(scene: Phaser.Scene, at: Target, might: number, ms: number) {
  const g = alive(scene, 70, (p) => {
    const r = 20 + might * 7;
    const wob = () => some(-1.5, 1.5);
    p.fillStyle(0x7dbb2c, 0.55).fillCircle(wob(), wob(), r).fillRect(-r * 0.55, r * 0.55, r * 1.1, r * 0.7);
    p.fillStyle(0xc6ee5a, 0.35).fillCircle(-r * 0.2 + wob(), -r * 0.3, r * 0.66);
    p.fillStyle(0x0f2408, 0.95).fillEllipse(-r * 0.4, wob(), r * 0.48, r * 0.6).fillEllipse(r * 0.4, wob(), r * 0.48, r * 0.6).fillTriangle(0, r * 0.3, -r * 0.13, r * 0.56, r * 0.13, r * 0.56);
    for (let k = -2; k <= 2; k++) p.fillRect(k * r * 0.22 - 1, r * 0.8, 2, r * 0.42);
  }).setPosition(at.x, at.y).setScale(0.4).setAlpha(0).setDepth(FRONT + 0.5);
  scene.tweens.chain({ targets: g, onComplete: () => g.destroy(), tweens: [
    { alpha: 0.9, scale: 1, y: at.y - 26, delay: ms * 0.25, duration: ms * 0.22, ease: 'Sine.easeOut' },
    { alpha: 0, scale: 1.7, y: at.y - 60, delay: ms * 0.12, duration: ms * 0.28 },
  ] });
}

/** Everything a stronger spell adds as it lands on someone. Each family has its own way of growing. */
export function swell(scene: Phaser.Scene, at: Target, element: ElementType, might: number, ms: number, dir: number, how: { skillId?: string; venom?: boolean } = {}) {
  const family = (how.skillId ?? '').split(':')[0].replace(/_\d+$/, '');
  if (how.venom) {
    if (might >= 3) dim(scene, 0x16240c, 0.6, ms);
    if (family === 'poison' && might >= 3) venomSnake(scene, at, ms);
    else if (family === 'poison' && might >= 2) fumes(scene, at, might, ms);
    return;
  }
  if (element === 'lightning') return moreLightning(scene, at, might, ms, dir, family);
  if (might < 2 && family !== 'bomb') return;
  if (element === 'fire') moreFire(scene, at, might, ms, dir, family);
  if (element === 'ice') moreIce(scene, at, might, ms, dir, family);
  if (element === 'shadow' && family !== 'life_drain') moreShadow(scene, at, might, ms);
}

const [EMBER, BLOOD, WHITEHOT] = [0x9a4dff, 0x4a1690, 0xeadcff];
/** An eye as wide as the sky. It opens, looks about, and finds you. */
function eye(scene: Phaser.Scene, x: number, y: number, wide: number) {
  const look = { open: 0, x: 0, slit: 1, blaze: 0 };
  const g = alive(scene, 45, (p) => {
    const w = wide / 2;
    const h = wide * 0.24 * look.open;
    if (h < 1) return;
    const lid = (k: number) => {
      const pts: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 24; i++) { const t = (i / 12) - 1; pts.push(new Phaser.Math.Vector2(t * w * k, -Math.pow(1 - t * t, 0.8) * h * k + some(-0.7, 0.7))); }
      for (let i = 24; i >= 0; i--) { const t = (i / 12) - 1; pts.push(new Phaser.Math.Vector2(t * w * k, Math.pow(1 - t * t, 1.1) * h * 0.86 * k + some(-0.7, 0.7))); }
      return pts;
    };
    p.fillStyle(BLOOD, 0.22).fillPoints(lid(1.22), true).fillStyle(BLOOD, 0.4).fillPoints(lid(1.1), true);
    p.fillStyle(0x050106, 1).fillPoints(lid(1.03), true).fillStyle(0x1c0838, 1).fillPoints(lid(0.95), true).fillStyle(BLOOD, 1).fillPoints(lid(0.84), true);
    // Veins crawl in from the corners.
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      const from = { x: side * w * 0.86, y: (i - 5) * h * 0.03 };
      const to = { x: side * w * some(0.4, 0.5), y: (i - 4.5) * h * 0.13 };
      p.lineStyle(1.4, 0x12051f, 1).lineBetween(from.x, from.y, (from.x + to.x) / 2, to.y * 0.4 + some(-2, 2)).lineBetween((from.x + to.x) / 2, to.y * 0.4, to.x, to.y);
    }
    const r = Math.min(h * 0.84, wide * 0.19);
    const cx = look.x * w * 0.4;
    p.fillStyle(0x12051f, 1).fillCircle(cx, 0, r * 1.08).fillStyle(0xc4124a, 1).fillCircle(cx, 0, r).fillStyle(0xff5a86, 1).fillCircle(cx, 0, r * 0.7);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; p.lineStyle(1.5, 0x5a0a30, 1).lineBetween(cx + Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, cx + Math.cos(a) * r * some(0.85, 0.97), Math.sin(a) * r * 0.92); }
    p.fillStyle(0x050106, 1).fillEllipse(cx, 0, Math.max(3, r * 0.62 * look.slit), r * 1.72);
    if (look.blaze) p.fillStyle(WHITEHOT, look.blaze).fillPoints(lid(1.03), true);
  }).setPosition(x, y).setDepth(FRONT);
  return { g, look };
}

/** Glowing cracks tear the ground open from the middle outward. */
function cracks(scene: Phaser.Scene, ms: number) {
  const lines = Array.from({ length: 9 }, (_, i) => {
    const way = i % 2 ? 1 : -1;
    const points = [{ x: 240 + between(-20, 20), y: 188 }];
    for (let k = 1; k < 9; k++) points.push({ x: points[k - 1].x + way * between(16, 40), y: Phaser.Math.Clamp(points[k - 1].y + between(-10, 15), 158, 212) });
    return points;
  });
  const reach = { t: 0 };
  const g = alive(scene, 55, (p) => {
    for (const points of lines) for (let k = 1; k < points.length; k++) {
      const seen = Phaser.Math.Clamp(reach.t * 9 - k + 1, 0, 1);
      if (!seen) break;
      const [a, b] = [points[k - 1], points[k]];
      const to = { x: a.x + (b.x - a.x) * seen, y: a.y + (b.y - a.y) * seen };
      const thick = (10 - k) * 0.7;
      p.lineStyle(thick + 7, BLOOD, 0.35).lineBetween(a.x, a.y, to.x, to.y).lineStyle(thick + 2, EMBER, 1).lineBetween(a.x, a.y, to.x, to.y).lineStyle(Math.max(1, thick * 0.4), some(0, 1) < 0.8 ? 0xe0b8ff : 0xffffff, 1).lineBetween(a.x, a.y, to.x, to.y);
    }
  }).setDepth(BACK);
  void run(scene, reach, ms, { t: 1, ease: 'Quad.easeIn' });
  return g;
}

/**
 * The end of the world. The light goes out, the ground splits, something opens its eye in the sky and looks for you,
 * the dead reach up, everything falls silent, and then it comes down. The place stays dark until `over` is called.
 */
export async function cataclysm(scene: Phaser.Scene, might: number, sound: (kind: SfxKind) => void): Promise<{ over: () => void }> {
  const cam = scene.cameras.main;
  const night = scene.add.rectangle(WIDE / 2, HIGH / 2, WIDE, HIGH, 0x050106).setAlpha(0);
  night.setDepth(SHADE);
  sound('doom_dark');
  await run(scene, night, 1100, { alpha: 0.96 });
  await wait(scene, 450);

  sound('doom_crack');
  cam.shake(1500, 0.006);
  const torn = cracks(scene, 1100);
  // Ash climbs out of the cracks for as long as it lasts.
  const ash = scene.time.addEvent({ delay: 45, loop: true, callback: () => {
    const bit = scene.add.rectangle(between(0, WIDE), between(170, 215), between(2, 4), between(2, 4), Math.random() < 0.6 ? EMBER : 0x2a1050).setDepth(FRONT);
    scene.tweens.add({ targets: bit, y: bit.y - between(80, 190), x: bit.x + between(-30, 30), alpha: 0, duration: between(900, 1700), onComplete: () => bit.destroy() });
  } });
  await wait(scene, 1200);

  const main = eye(scene, 240, 98, 290);
  const others = might >= 6 ? [eye(scene, 62, 60, 96), eye(scene, 418, 60, 96), eye(scene, 104, 142, 66), eye(scene, 376, 142, 66)] : [];
  sound('doom_heart');
  await run(scene, main.look, 170, { open: 0.22 });
  await wait(scene, 420);
  sound('doom_eye');
  cam.shake(500, 0.008);
  await run(scene, main.look, 420, { open: 1, ease: 'Back.easeOut' });
  others.forEach((o, i) => void run(scene, o.look, 260, { open: 1, delay: 250 + i * 130, ease: 'Back.easeOut' }));
  // It searches the field, then stops.
  sound('doom_heart');
  await run(scene, main.look, 240, { x: -0.9, delay: 380, ease: 'Quad.easeInOut' });
  sound('doom_heart');
  await run(scene, main.look, 330, { x: 0.9, delay: 380, ease: 'Quad.easeInOut' });
  sound('doom_heart');
  await run(scene, main.look, 190, { x: 0, delay: 420, ease: 'Quad.easeOut' });
  sound('crit');
  for (const o of [main, ...others]) void run(scene, o.look, 130, { slit: 0.2 });
  const hands = might >= 6 ? 18 : 13;
  for (let i = 0; i < hands; i++) claw(scene, (i + 0.5) * (WIDE / hands) + between(-8, 8), between(196, 214), between(46, 96), i % 2 ? 60 + i * 22 : 340 - i * 14, 4500, BLOOD);
  sound('doom_hands');
  cam.shake(1500, 0.011);
  await wait(scene, 1250);

  // Bats burst out of the eye, and the spirits of the lost come shrieking through.
  sound('doom_shriek');
  shriekers(scene, { x: 240, y: 98 }, might >= 6 ? 64 : 44, might >= 6 ? 13 : 9, 2700);
  cam.shake(2000, 0.006);
  await wait(scene, 2150);

  // All light is drawn into the eye.
  sound('doom_draw');
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2;
    const ray = scene.add.rectangle(240 + Math.cos(a) * 330, 98 + Math.sin(a) * 220, between(18, 46), 2, i % 3 ? EMBER : WHITEHOT).setRotation(a).setDepth(FRONT);
    scene.tweens.add({ targets: ray, x: 240, y: 98, scaleX: 0.2, delay: i * 14, duration: 330, ease: 'Quad.easeIn', onComplete: () => ray.destroy() });
  }
  await run(scene, main.look, 1650, { blaze: 1, ease: 'Quad.easeIn' });

  // Nothing at all, for a breath.
  const black = scene.add.rectangle(WIDE / 2, HIGH / 2, WIDE, HIGH, 0x000000).setDepth(FRONT + 1);
  [main, ...others].forEach((o) => o.g.destroy());
  ash.remove();
  await wait(scene, 620);
  black.destroy();

  sound('doom_blast');
  cam.flash(700, 225, 200, 255);
  cam.shake(1700, 0.018);
  for (let i = 0; i < 4; i++) scene.time.delayedCall(i * 130, () => shockwave(scene, 240, 190, i % 2 ? WHITEHOT : EMBER, 760, 700));
  for (let i = 0; i < 9; i++) scene.time.delayedCall(i * 70, () => pillar(scene, 240 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 56, 206, 24, 1300, [EMBER, 0x5b1f96, 0x2a1050, 0x12051f, 0x050106]));
  shriekers(scene, { x: 240, y: 150 }, 26, 7, 1700);
  await wait(scene, 1500);
  return { over: () => {
    scene.tweens.add({ targets: [night, torn], alpha: 0, duration: 700, onComplete: () => { night.destroy(); torn.destroy(); } });
  } };
}
