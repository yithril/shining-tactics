import Phaser from 'phaser';

/** Ice magic for the battle close-up, drawn by the game so it costs no pictures. */
interface Spot { x: number; y: number }
const DEEP = 0x1f5fa8;
const ICE = 0x74d4ff;
const PALE = 0xc9f4ff;
const WHITE = 0xffffff;
const FRONT = 4;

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

/** Where the bolt hangs: just in front of the caster's raised hand. */
const handOf = (at: Spot, dir: number) => ({ x: at.x + dir * 62, y: at.y - 34 });

/** Frost is pulled in and grows into a bolt, which waits in front of the caster. */
export async function formBolt(scene: Phaser.Scene, at: Spot, dir: number, ms: number) {
  const hand = handOf(at, dir);
  const bolt = crystal(scene, 58, 18).setPosition(hand.x, hand.y).setScale(0).setRotation(dir > 0 ? 0 : Math.PI);
  for (let i = 0; i < 22; i++) {
    const angle = i * 2.4;
    const far = 46 + (i % 4) * 11;
    const flake = scene.add.rectangle(hand.x + Math.cos(angle) * far, hand.y + Math.sin(angle) * far * 0.8, i % 3 ? 3 : 5, i % 3 ? 3 : 5, i % 2 ? PALE : WHITE).setDepth(FRONT).setAlpha(0);
    scene.tweens.add({ targets: flake, x: hand.x, y: hand.y, alpha: { from: 1, to: 0.7 }, delay: (i / 22) * ms * 0.6, duration: Math.max(1, ms * 0.35), ease: 'Quad.easeIn', onComplete: () => flake.destroy() });
  }
  await run(scene, bolt, ms, { scale: 1, ease: 'Back.easeOut' });
  return bolt;
}

/** Leaves small shards hanging in the air behind a flying bolt. */
function trail(scene: Phaser.Scene, bolt: Spot) {
  const bit = scene.add.rectangle(bolt.x + Phaser.Math.Between(-8, 8), bolt.y + Phaser.Math.Between(-7, 7), 4, 4, Math.random() < 0.5 ? PALE : ICE).setDepth(FRONT);
  scene.tweens.add({ targets: bit, y: bit.y + 12, alpha: 0, duration: 320, onComplete: () => bit.destroy() });
}

/** Off the edge of the screen, toward the other side. */
export async function throwBolt(scene: Phaser.Scene, bolt: Phaser.GameObjects.Graphics, dir: number, ms: number) {
  await run(scene, bolt, ms, { x: dir > 0 ? 540 : -60, y: bolt.y - 16, ease: 'Quad.easeIn', onUpdate: () => trail(scene, bolt) });
  bolt.destroy();
}

/** In from the caster's side and into the target. Resolves as it hits. */
export async function landBolt(scene: Phaser.Scene, at: Spot, dir: number, ms: number) {
  const from = { x: dir > 0 ? -60 : 540, y: at.y - 58 };
  const to = { x: at.x - dir * 18, y: at.y - 6 };
  const bolt = crystal(scene, 66, 20).setPosition(from.x, from.y).setRotation(Math.atan2(to.y - from.y, to.x - from.x));
  await run(scene, bolt, ms, { ...to, onUpdate: () => trail(scene, bolt) });
  bolt.destroy();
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
