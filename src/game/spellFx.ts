import Phaser from 'phaser';
import type { SpellSpot } from '../schemas/gameSchemas';

/** Magic for the battle close-up, drawn by the game so it costs no pictures. */
interface Spot { x: number; y: number }
const DEEP = 0x1f5fa8;
const ICE = 0x74d4ff;
const PALE = 0xc9f4ff;
const WHITE = 0xffffff;
export const FRONT = 4;

const run = (scene: Phaser.Scene, targets: object, duration: number, props: Record<string, unknown>) =>
  new Promise<void>((done) => scene.tweens.add({ targets, duration: Math.max(1, duration), ...props, onComplete: () => done() }));

/** A long crystal pointing right, outlined, with a bright top edge. */
function crystal(scene: Phaser.Scene, length: number, thick: number) {
  const g = scene.add.graphics().setDepth(FRONT);
  const gem = (color: number, l: number, t: number, dy = 0) => {
    const at = (x: number, y: number) => new Phaser.Math.Vector2(x * l, y * t + dy);
    g.fillStyle(color, 1).fillPoints([at(0.5, 0), at(0.2, -0.5), at(-0.32, -0.36), at(-0.5, 0), at(-0.32, 0.36), at(0.2, 0.5)], true);
  };
  gem(DEEP, length + 5, thick + 5);
  gem(ICE, length, thick);
  gem(PALE, length * 0.8, thick * 0.45, -thick * 0.16);
  g.fillStyle(WHITE, 1).fillRect(-length * 0.22, -thick * 0.28, length * 0.46, 2);
  return g;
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
/** A ball of living fire: tongues lick upward and change all the time. */
function fireball(scene: Phaser.Scene, r: number) {
  const g = scene.add.graphics().setDepth(FRONT);
  let next = 0;
  const paint = (time: number) => {
    if (time < next) return;
    next = time + 55;
    g.clear().fillStyle(FLAMES[2], 0.14).fillCircle(0, 0, r * 2.4).fillStyle(FLAMES[2], 0.2).fillCircle(0, 0, r * 1.7);
    FLAMES.forEach((color, i) => {
      const size = r * (1.3 - i * 0.25);
      g.fillStyle(color, 1).fillCircle(0, size * 0.1 + i, size);
      for (let k = -2; k <= 2; k++) {
        const x = k * size * 0.4;
        const tall = size * (1.75 - Math.abs(k) * 0.3) * Phaser.Math.FloatBetween(0.75, 1.25);
        g.fillTriangle(x - size * 0.36, 0, x + size * 0.36, 0, x + Phaser.Math.FloatBetween(-0.25, 0.25) * size, -tall);
      }
    });
  };
  paint(0);
  scene.events.on('update', paint);
  g.once('destroy', () => scene.events.off('update', paint));
  return g;
}
/** What flies: a crystal when no colour is given, fire, or a ball of that colour. */
export interface Missile { spot: SpellSpot; color?: number; fire?: boolean }
const shape = (scene: Phaser.Scene, m: Missile, long: number, thick: number) => (m.fire ? fireball(scene, thick * 0.8) : m.color === undefined ? crystal(scene, long, thick) : ball(scene, m.color, thick * 0.8));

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
  const side = m.fire ? Phaser.Math.Between(4, 9) : 4;
  const bit = scene.add.rectangle(bolt.x + Phaser.Math.Between(-8, 8), bolt.y + Phaser.Math.Between(-7, 7), side, side, m.fire ? Phaser.Math.RND.pick(FLAMES) : (m.color ?? (Math.random() < 0.5 ? PALE : ICE))).setDepth(FRONT);
  // Embers rise, everything else falls.
  scene.tweens.add({ targets: bit, y: bit.y + (m.fire ? -18 : 12), alpha: 0, scale: m.fire ? 0.3 : 1, duration: 320, onComplete: () => bit.destroy() });
}

/** Leaves the caster: across the screen, up into the sky, or down into the ground. */
export async function throwBolt(scene: Phaser.Scene, bolt: Phaser.GameObjects.Graphics, dir: number, ms: number, m: Missile) {
  const to = m.spot === 'sky' ? { y: -70 } : m.spot === 'ground' ? { y: bolt.y + 44, scale: 0.2, alpha: 0 } : { x: dir > 0 ? 540 : -60, y: bolt.y - 16 };
  await run(scene, bolt, ms, { ...to, ease: 'Quad.easeIn', onUpdate: () => trail(scene, bolt, m) });
  bolt.destroy();
}

/** Straight from one to the other, when both can be seen. Resolves as it hits. */
export async function hurlBolt(scene: Phaser.Scene, bolt: Phaser.GameObjects.Graphics, at: Spot, ms: number, m: Missile) {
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
  const spots = [[-26, 34, 9], [22, 30, 10], [-8, 26, 13], [32, 44, 8], [-34, 48, 8], [8, 48, 12], [-18, 52, 10], [20, 54, 9]];
  spots.forEach(([x, y, r], i) => {
    const flame = fireball(scene, r).setPosition(at.x + x * at.scale, at.y + y * at.scale).setDepth(i < 3 ? 0 : FRONT).setScale(0);
    scene.tweens.chain({ targets: flame, onComplete: () => flame.destroy(), tweens: [
      { scaleX: 1, scaleY: 1.7, delay: i * 35, duration: ms * 0.25, ease: 'Back.easeOut' },
      { scale: 0, y: flame.y - 34 * at.scale, delay: ms * 0.25, duration: ms * 0.45, ease: 'Sine.easeIn' },
    ] });
  });
  for (let i = 0; i < 30; i++) {
    const side = Phaser.Math.Between(3, 6);
    const ember = scene.add.rectangle(at.x + Phaser.Math.Between(-36, 36), at.y + Phaser.Math.Between(-10, 46), side, side, Phaser.Math.RND.pick(FLAMES.slice(1))).setDepth(FRONT).setAlpha(0);
    scene.tweens.add({ targets: ember, alpha: { from: 1, to: 0 }, y: ember.y - Phaser.Math.Between(50, 120), x: ember.x + Phaser.Math.Between(-16, 16), delay: Math.random() * ms * 0.6, duration: ms * 0.6, onComplete: () => ember.destroy() });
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
  [-44, -25, -4, 20, 41].forEach((dx, i) => {
    const tall = [26, 40, 30, 44, 24][i];
    // Pointing up, planted at the bottom so it grows out of the ground.
    const spike = crystal(scene, tall * 1.6, 14).setPosition(at.x + dx, at.y + feet + 6 - tall * 0.72).setRotation(-Math.PI / 2 + dx * 0.007).setScale(0);
    scene.tweens.add({ targets: spike, scale: 1, delay: i * 25, duration: 170, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: spike, alpha: 0, delay: ms * 0.75 + i * 40, duration: Math.max(1, ms * 0.25), onComplete: () => spike.destroy() });
  });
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
function glow(scene: Phaser.Scene, r: number, color: number, alpha: number) {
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
      orb.setDepth(Math.sin(a) < 0 && t > 0.6 ? 0 : FRONT);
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
      bit.setPosition(at.x + Math.cos(a) * (46 - climb.t * 14), low - climb.t * 118 * at.scale + Math.sin(a) * 9).setAlpha(Math.min(1, (1 - climb.t) * 2)).setAngle(climb.t * 180).setDepth(Math.sin(a) > 0 ? FRONT : 0);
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
