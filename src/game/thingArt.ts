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

/** Someone who stands or walks on a map. */
export function createPerson(scene: Phaser.Scene, look: Look, extras: Phaser.GameObjects.GameObject[] = []) {
  const figure = new MapFigure(scene, look);
  return { figure, container: scene.add.container(0, 0, [figure.image, ...extras]) };
}

const SLEEP = 'sleep';

/** Lays someone down without their soul, breathing slowly in a pale light, or lets them stand up again. */
export function setAsleep(scene: Phaser.Scene, body: Phaser.GameObjects.Container, thing: LiveThing, asleep: boolean) {
  const figure = body.getData('figure') as MapFigure | undefined;
  if (!figure || Boolean(body.getData(SLEEP)) === asleep) return;
  figure.image.setVisible(!asleep);
  if (!asleep) {
    for (const part of body.getData(SLEEP) as Phaser.GameObjects.GameObject[]) {
      scene.tweens.killTweensOf(part);
      part.destroy();
    }
    body.setData(SLEEP, undefined);
    return;
  }
  const light = scene.add.graphics();
  light.fillStyle(0xa9c8ff, 0.16).fillEllipse(0, 9, 38, 15);
  light.fillStyle(0xcfe0ff, 0.2).fillEllipse(0, 9, 28, 10);
  const key = `asset_${thing.sleepAssetId}`;
  // Nobody drew them lying down: their standing picture lies on its back.
  const drawn = Boolean(thing.sleepAssetId) && scene.textures.exists(key);
  const { image } = figure;
  const lying = drawn
    ? scene.add.image(0, 15, key).setOrigin(0.5, 60 / 64)
    : scene.add.image(0, 6, image.texture.key, image.texture.has('1') ? '1' : undefined).setAngle(-90);
  lying.setDisplaySize(32, 32).setTint(0xcbd6f2);
  body.add([light, lying]);
  body.setData(SLEEP, [light, lying]);
  // Everyone breathes at their own pace.
  const slow = 2100 + (thing.id.length * 97 + thing.home.col * 131 + thing.home.row * 71) % 700;
  const rise = drawn ? { scaleY: lying.scaleY * 1.06 } : { scaleX: lying.scaleX * 1.06 };
  scene.tweens.add({ targets: lying, ...rise, duration: slow, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  scene.tweens.add({ targets: light, alpha: 0.45, duration: slow, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

/** A soul rises out of someone and is gone, or comes down and sinks into them. */
export function soulPasses(scene: Phaser.Scene, body: Phaser.GameObjects.Container, leaves: boolean, wait: number, changes: () => void) {
  const g = scene.add.graphics().setDepth(40);
  const [low, high] = [body.y - 2, body.y - 54];
  const at = { t: 0 };
  const draw = () => {
    const way = leaves ? at.t : 1 - at.t;
    const y = low + (high - low) * way;
    const x = (back: number) => body.x + Math.sin(at.t * 9 - back * 0.9) * 5 * way;
    const seen = Math.min(1, at.t * 5) * (leaves ? Math.min(1, (1 - at.t) * 3) : 1);
    g.clear();
    for (let i = 5; i > 0; i--) g.fillStyle(0x7fa8ff, (0.6 - i * 0.09) * seen).fillCircle(x(i), y + i * 4, 4.2 - i * 0.55);
    g.fillStyle(0x4e7dff, 0.22 * seen).fillCircle(x(0), y, 8.5);
    g.fillStyle(0x7fb0ff, 0.6 * seen).fillCircle(x(0), y, 5.4);
    g.fillStyle(0xc4e0ff, 0.85 * seen).fillCircle(x(0), y, 3.8);
    g.fillStyle(0xffffff, 0.95 * seen).fillCircle(x(0), y, 2.1);
  };
  scene.tweens.add({ targets: at, t: 1, delay: wait, duration: 1700, ease: leaves ? 'Sine.easeIn' : 'Sine.easeOut', onUpdate: draw, onComplete: () => { g.destroy(); if (!leaves) changes(); } });
  if (leaves) scene.time.delayedCall(wait + 420, changes);
}

/** A person, chest, crate, sign or object: its picture, or a simple drawing until it has one. */
export function createThingSprite(scene: Phaser.Scene, thing: LiveThing): Phaser.GameObjects.Container {
  if (thing.kind === 'person') {
    const { figure, container } = createPerson(scene, townLook(thing));
    container.setDepth(9).setData('figure', figure).setData('lies', thing.asleep);
    setAsleep(scene, container, thing, thing.asleep);
    return container;
  }
  const key = `asset_${thing.assetId}`;
  if (thing.assetId && scene.textures.exists(key)) {
    const img = scene.add.image(0, 0, key);
    // Bigger pictures keep their size and stand on the square by their feet.
    if (thing.kind === 'object' && (img.width > 64 || img.height > 64)) img.setOrigin(0.5, 1).setY(16).setDisplaySize(img.width / 2, img.height / 2);
    else img.setDisplaySize(32, 32);
    return scene.add.container(0, 0, [img]).setDepth(thing.flat ? 1.5 : 9);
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
