import Phaser from 'phaser';
import { drawWisp, WISP_SIZE } from '../engine/wisp';

let made = 0;

/** A fallen hero at HQ: a little flame of light, painted again a few times a second. */
export function createWisp(scene: Phaser.Scene, colour: string): Phaser.GameObjects.Container {
  const key = `wisp_${made++}`;
  const texture = scene.textures.createCanvas(key, WISP_SIZE, WISP_SIZE)!;
  const paint = () => {
    drawWisp(texture.getContext(), colour, scene.time.now + made * 700);
    texture.refresh();
  };
  paint();
  const image = scene.add.image(0, -2, key);
  const timer = scene.time.addEvent({ delay: 90, loop: true, callback: paint });
  image.once('destroy', () => {
    timer.remove();
    scene.textures?.remove(key);
  });
  return scene.add.container(0, 0, [image]);
}
