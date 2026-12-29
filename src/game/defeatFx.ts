import Phaser from 'phaser';
import { audioManager } from '../engine/audio';
import type { MapFigure } from './figures';

/** Front, right, back, left. */
const TURNS = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
/** How long each quarter turn is held, one entry per full spin: slow, then faster and faster. */
const SPINS = [120, 80, 52, 40];

export interface Defeated {
  container: Phaser.GameObjects.Container;
  figure?: MapFigure;
}

/** Everyone just defeated on the map, all together: they spin faster and faster, burst, and are gone. */
export function spinAndBurst(scene: Phaser.Scene, defeated: Defeated[], done: () => void) {
  for (const { container } of defeated) (container.getByName('hpBar') as Phaser.GameObjects.Graphics | null)?.clear();
  const total = SPINS.length * TURNS.length;
  const quarter = (i: number) => {
    if (i === total) {
      audioManager.playSfx('burst');
      for (const { container } of defeated) {
        burst(scene, container.x, container.y);
        container.destroy();
      }
      // A breath before the next turn starts.
      scene.time.delayedCall(850, done);
      return;
    }
    if (i % TURNS.length === 0) audioManager.playSfx('spin');
    const [dx, dy] = TURNS[i % TURNS.length];
    for (const { figure } of defeated) figure?.face(dx, dy);
    scene.time.delayedCall(SPINS[Math.floor(i / TURNS.length)], () => quarter(i + 1));
  };
  quarter(0);
}

/** White-hot in the middle of the blast, cooling to dark red at its edge. */
const HEAT = [0xffffff, 0xfff2a0, 0xffc23d, 0xff7a24, 0xc9361a];
const PIXEL = 2;
const REACH = 26;

/** A chunky fireball that swells, then breaks up from the middle outwards. */
function drawBlast(g: Phaser.GameObjects.Graphics, t: number, ragged: number[]) {
  g.clear();
  const edge = REACH * (1 - (1 - Math.min(1, t / 0.45)) ** 2);
  const hole = REACH * 1.25 * Math.max(0, (t - 0.35) / 0.65);
  let n = 0;
  for (let y = -REACH; y < REACH; y += PIXEL) {
    for (let x = -REACH; x < REACH; x += PIXEL) {
      const rough = ragged[n++];
      const far = Math.hypot(x + 1, y + 1);
      if (far > edge - rough * 7 || far < hole + (rough - 0.5) * 12) continue;
      const heat = Math.min(HEAT.length - 1, Math.floor((far / REACH) * 2.6 + t * 2.6 + rough * 0.8));
      g.fillStyle(HEAT[heat], 1).fillRect(x, y, PIXEL, PIXEL);
    }
  }
}

function burst(scene: Phaser.Scene, x: number, y: number) {
  const blast = scene.add.graphics({ x, y }).setDepth(26);
  const ragged = Array.from({ length: ((REACH * 2) / PIXEL) ** 2 }, () => Math.random());
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: 620,
    onUpdate: (tween) => drawBlast(blast, tween.getValue() ?? 1, ragged),
    onComplete: () => blast.destroy(),
  });
  // Sparks thrown clear of the fireball.
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2 + Phaser.Math.FloatBetween(-0.2, 0.2);
    const far = Phaser.Math.Between(30, 44);
    const spark = scene.add.rectangle(x, y, 4, 4, HEAT[1 + (i % 3)]).setDepth(27);
    scene.tweens.add({
      targets: spark,
      x: x + Math.cos(angle) * far,
      y: y + Math.sin(angle) * far,
      scale: 0.5,
      duration: Phaser.Math.Between(420, 620),
      ease: 'Quad.easeOut',
      onComplete: () => spark.destroy(),
    });
  }
}

/** The ground is gone: they drop, getting smaller, until they are out of sight. */
export function fallDown(scene: Phaser.Scene, fallen: Defeated[], done: () => void) {
  audioManager.playSfx('ko');
  const targets = fallen.map((f) => f.container);
  for (const c of targets) (c.getByName('hpBar') as Phaser.GameObjects.Graphics | null)?.clear();
  scene.tweens.add({
    targets,
    scale: 0,
    angle: 200,
    alpha: { from: 1, to: 0.2 },
    duration: 750,
    ease: 'Quad.easeIn',
    onComplete: () => {
      for (const c of targets) c.destroy();
      scene.time.delayedCall(500, done);
    },
  });
}

/** Drops and dust thrown up where someone went down. */
export function splash(scene: Phaser.Scene, x: number, y: number) {
  audioManager.playSfx('ice');
  for (let i = 0; i < 10; i++) {
    const drop = scene.add.rectangle(x, y, 2, 3, i % 3 ? 0x8dd0ff : 0xffffff).setDepth(27);
    scene.tweens.add({
      targets: drop,
      x: x + (i - 4.5) * 4,
      y: { from: y, to: y - 10 - (i % 4) * 5 },
      alpha: 0,
      duration: 420 + (i % 3) * 90,
      ease: 'Quad.easeOut',
      onComplete: () => drop.destroy(),
    });
  }
}
