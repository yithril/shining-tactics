import type Phaser from 'phaser';
import { busyPicture } from '../engine/busy';
import type { Busy } from '../schemas/gameSchemas';
import { assetKey } from './figures';

const SIZE = 64;

/** Rocks something that was hit and lets it come to rest: a dummy on its foot, a bag on its chain. */
function rock(scene: Phaser.Scene, body: Phaser.GameObjects.Container, hangs: boolean) {
  const at = (body.getData('at') as { x: number; y: number } | undefined) ?? { x: body.x, y: body.y };
  body.setData('at', at);
  (body.getData('rocking') as Phaser.Tweens.Tween | undefined)?.remove();
  const pivot = hangs ? -13 : 15;
  const swing = { t: 0 };
  const turn = () => {
    if (!body.active) return;
    const angle = (hangs ? -0.3 : 0.16) * Math.sin(swing.t * Math.PI * 3) * (1 - swing.t);
    body.setRotation(angle).setPosition(at.x + Math.sin(angle) * pivot, at.y + pivot - Math.cos(angle) * pivot);
  };
  body.setData('rocking', scene.tweens.add({ targets: swing, t: 1, duration: 750, onUpdate: turn, onComplete: turn }));
}

function sparkle(scene: Phaser.Scene, x: number, y: number) {
  const g = scene.add.graphics().setPosition(x, y).setDepth(11);
  g.lineStyle(1, 0xfff3b8, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    g.lineBetween(Math.cos(a) * 3, Math.sin(a) * 3, Math.cos(a) * 6, Math.sin(a) * 6);
  }
  scene.tweens.add({ targets: g, alpha: 0, scale: 1.5, duration: 320, onComplete: () => g.destroy() });
}

/** Someone doing what they love in their own corner of the headquarters. */
export function createBusyHero(scene: Phaser.Scene, busy: Busy, friendIsHere: () => boolean, thing: (id: string) => Phaser.GameObjects.Container | undefined) {
  const key = assetKey(busy.assetId);
  const texture = scene.textures.get(key);
  const pictures = Math.round(texture.getSourceImage().width / SIZE);
  if (!texture.has('0')) for (let i = 0; i < pictures; i++) texture.add(String(i), 0, i * SIZE, 0, SIZE, SIZE);
  const image = scene.add.image(busy.dx ?? 0, -2 + (busy.dy ?? 0), key, '0').setDisplaySize(32, 32).setFlipX(Boolean(busy.flip));
  const container = scene.add.container(0, 0, [image]);
  const idle = busy.idle ?? 0;
  const moving = idle === pictures - 1 ? idle : pictures;
  const [x, y] = [image.x, image.y];
  let shown = -1;
  const tick = () => {
    const alone = Boolean(busy.friend) && !friendIsHere();
    const doing = busyPicture(scene.time.now, busy, moving, alone);
    const next = doing ?? idle;
    const lean = doing !== null && !alone && doing < (busy.alone ?? 0) ? busy.lean ?? 0 : 0;
    image.x += (x + lean - image.x) * 0.2;
    // Breathing.
    image.y = y - (doing === null && Math.floor(scene.time.now / 750 + x) % 2 ? 0.5 : 0);
    if (next === shown) return;
    shown = next;
    image.setFrame(String(next), false, false);
    if (doing === null) return;
    if (busy.hits?.at.includes(next)) {
      const body = thing(busy.hits.thingId);
      if (body) rock(scene, body, Boolean(busy.hits.hangs));
    }
    if (busy.spark && next === busy.spark.at && !alone) sparkle(scene, container.x + busy.spark.x, container.y + busy.spark.y);
  };
  scene.events.on('update', tick);
  image.once('destroy', () => scene.events.off('update', tick));
  return container;
}
