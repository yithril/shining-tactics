import Phaser from 'phaser';
import angel from './painted/angel.png';
import ball from './painted/ball.png';
import bang from './painted/bang.png';
import block from './painted/block.png';
import boom from './painted/boom.png';
import cloud from './painted/cloud.png';
import column from './painted/column.png';
import dragon from './painted/dragon.png';
import flames from './painted/flames.png';
import fume from './painted/fume.png';
import jaws from './painted/jaws.png';
import mist from './painted/mist.png';
import nuke from './painted/nuke.png';
import phoenix from './painted/phoenix.png';
import reaper from './painted/reaper.png';
import shard from './painted/shard.png';
import smoke from './painted/smoke.png';
import snake from './painted/snake.png';
import spires from './painted/spires.png';
import sun from './painted/sun.png';
import terror from './painted/terror.png';
import toadstool from './painted/toadstool.png';
import tongue from './painted/tongue.png';
import vortex from './painted/vortex.png';
import wraith from './painted/wraith.png';

/**
 * The painted pictures spells are made of. Each is a row of pictures, `w` by `h` each.
 * With a `rate` they follow each other as a movement; without one they are different versions of the same thing.
 */
const PICTURES = {
  flames: { file: flames, w: 96, h: 102, count: 8, rate: 11 },
  tongue: { file: tongue, w: 94, h: 102, count: 8, rate: 12 },
  ball: { file: ball, w: 115, h: 114, count: 8, rate: 16 },
  boom: { file: boom, w: 128, h: 128, count: 3, rate: 17, once: true },
  column: { file: column, w: 128, h: 196, count: 16, rate: 20 },
  phoenix: { file: phoenix, w: 192, h: 192, count: 8, rate: 9 },
  bang: { file: bang, w: 109, h: 109, count: 6, rate: 13, once: true },
  sun: { file: sun, w: 130, h: 130, count: 1 },
  nuke: { file: nuke, w: 174, h: 190, count: 1 },
  smoke: { file: smoke, w: 64, h: 64, count: 8 },
  /** Pale smoke that takes any colour. */
  mist: { file: mist, w: 64, h: 64, count: 8 },
  shard: { file: shard, w: 126, h: 46, count: 4 },
  spires: { file: spires, w: 114, h: 112, count: 4 },
  block: { file: block, w: 100, h: 118, count: 4 },
  cloud: { file: cloud, w: 134, h: 96, count: 4 },
  dragon: { file: dragon, w: 244, h: 125, count: 5, rate: 14 },
  vortex: { file: vortex, w: 112, h: 112, count: 2 },
  reaper: { file: reaper, w: 192, h: 192, count: 9, rate: 14, once: true },
  jaws: { file: jaws, w: 192, h: 192, count: 9, rate: 26, once: true },
  terror: { file: terror, w: 192, h: 192, count: 8, rate: 8 },
  wraith: { file: wraith, w: 95, h: 116, count: 8, rate: 10 },
  snake: { file: snake, w: 135, h: 136, count: 8, rate: 9 },
  fume: { file: fume, w: 112, h: 112, count: 2 },
  toadstool: { file: toadstool, w: 62, h: 62, count: 16 },
  angel: { file: angel, w: 62, h: 62, count: 6 },
} as const;
export type Picture = keyof typeof PICTURES;
export const sizeOf = (name: Picture): { w: number; h: number } => PICTURES[name];
const keyOf = (name: Picture) => `spell_${name}`;

export function loadPainted(scene: Phaser.Scene) {
  for (const [name, p] of Object.entries(PICTURES)) if (!scene.textures.exists(keyOf(name as Picture))) scene.load.spritesheet(keyOf(name as Picture), p.file, { frameWidth: p.w, frameHeight: p.h });
}

/** One picture that stands still. Any version of it, unless told which. */
export function still(scene: Phaser.Scene, name: Picture, x: number, y: number, version = Phaser.Math.Between(0, PICTURES[name].count - 1)) {
  return scene.add.image(x, y, keyOf(name), version);
}

/** One that moves. What goes round and round starts anywhere, so two of them are never in step. */
export function moving(scene: Phaser.Scene, name: Picture, x: number, y: number, go = true) {
  const p: { count: number; rate?: number; once?: boolean } = PICTURES[name];
  const key = keyOf(name);
  if (!scene.anims.exists(key)) scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(key, { start: 0, end: p.count - 1 }), frameRate: p.rate ?? 10, repeat: p.once ? 0 : -1 });
  const s = scene.add.sprite(x, y, key, 0);
  return go ? s.play({ key, startFrame: p.once ? 0 : Phaser.Math.Between(0, p.count - 1) }) : s;
}
export const play = (s: Phaser.GameObjects.Sprite, name: Picture) => s.play(keyOf(name));
