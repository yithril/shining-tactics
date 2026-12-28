import type Phaser from 'phaser';
import type { Look } from '../engine/looks';
import type { LiveThing } from '../engine/townEngine';
import { MapFigure } from './figures';

const townLook = (t: LiveThing): Look => ({
  palette: { primary: t.color ?? '#5a6378', cape: t.color ?? '#5a6378', accent: t.accent ?? '#f0c44d', secondary: '#4a352a' },
  mood: 'hero',
  mounted: false,
  assetId: t.assetId,
});

/** Someone who stands or walks on a map, with their shadow. */
export function createPerson(scene: Phaser.Scene, look: Look, extras: Phaser.GameObjects.GameObject[] = []) {
  const shadow = scene.add.graphics();
  shadow.fillStyle(0x050912, 0.45);
  shadow.fillRect(-10, 11, 20, 4);
  const figure = new MapFigure(scene, look);
  return { figure, container: scene.add.container(0, 0, [shadow, figure.image, ...extras]) };
}

/** A person, chest, crate, sign or object: its picture, or a simple drawing until it has one. */
export function createThingSprite(scene: Phaser.Scene, thing: LiveThing): Phaser.GameObjects.Container {
  if (thing.kind === 'person') return createPerson(scene, townLook(thing)).container.setDepth(9);
  const key = `asset_${thing.assetId}`;
  if (thing.assetId && scene.textures.exists(key)) {
    return scene.add.container(0, 0, [scene.add.image(0, 0, key).setDisplaySize(32, 32)]).setDepth(9);
  }
  const g = scene.add.graphics();
  const box = (colour: number, x: number, y: number, w: number, h: number, alpha = 1) => {
    g.fillStyle(colour, alpha);
    g.fillRect(x, y, w, h);
  };
  if (thing.kind === 'chest') {
    const draw = (opened: boolean) => {
      g.clear();
      box(0x050912, -11, 9, 22, 4, 0.45);
      box(0x5c381c, -11, -6, 22, 16);
      box(opened ? 0x1a1410 : 0xa36430, -9, -4, 18, 12);
      box(0xf0c44d, -2, -1, 4, 5);
    };
    g.on('chest', draw);
    draw(thing.opened);
  } else if (thing.kind === 'crate') {
    box(0x050912, -12, 10, 24, 5, 0.45);
    box(0x5c3a1f, -12, -11, 24, 23);
    box(0x9e6a3b, -10, -9, 20, 19);
    box(0xc48b52, -10, -9, 20, 4);
    box(0x6e4624, -10, -1, 20, 2);
    box(0x6e4624, -1, -9, 2, 19);
  } else if (thing.kind === 'sign') {
    box(0x050912, -8, 11, 16, 3, 0.45);
    box(0x5c3a1f, -2, 0, 4, 13);
    box(0x6e4624, -12, -10, 24, 13);
    box(0xc48b52, -10, -8, 20, 9);
    box(0x5c3a1f, -7, -6, 14, 1);
    box(0x5c3a1f, -7, -3, 10, 1);
  } else if (thing.look === 'bookshelf') {
    box(0x47301e, -14, -14, 28, 28);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) box([0xc92e3a, 0x2759c4, 0xf0c44d, 0x1f9993][(i + r) % 4], -12 + i * 4, -12 + r * 9, 3, 7);
  } else if (thing.look === 'fireplace') {
    box(0x6e645c, -15, -14, 30, 28);
    box(0x1a1410, -9, -4, 18, 18);
    box(0xff7b1c, -6, 3, 12, 10);
    box(0xffe875, -3, 7, 6, 6);
  } else if (thing.look === 'barrel') {
    box(0x050912, -9, 10, 18, 4, 0.45);
    box(0x9e6a3b, -9, -10, 18, 22);
    box(0x3a435c, -9, -6, 18, 2);
    box(0x3a435c, -9, 6, 18, 2);
  } else if (thing.look === 'gate') {
    box(0x3a435c, -16, -14, 32, 4);
    for (let i = 0; i < 5; i++) box(0x6c758a, -14 + i * 7, -14, 3, 29);
  } else {
    box(0x000000, -13, 9, 26, 5, 0.4);
    box(0x6c758a, -12, -8, 24, 19);
    box(0x8d9cb8, -9, -11, 17, 5);
    box(0xa8b4cc, -9, -6, 8, 5);
  }
  return scene.add.container(0, 0, [g]).setDepth(thing.kind === 'crate' ? 8 : 9);
}
