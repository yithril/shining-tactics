import type Phaser from 'phaser';
import { audioManager } from '../engine/audio';
import { EMOTE_BODY, EMOTE_MS, EMOTE_SOUND, EMOTES, type Emote, type Shiver } from '../engine/emotes';
import { glance } from './artStyleConfig';
import sheet from './painted/emotes.png';

/** The picture of all feelings, side by side, for the game and the Workbench alike. */
export const EMOTE_SHEET = sheet;
export const EMOTE_CELL = 52;

export const loadEmotes = (scene: Phaser.Scene) => {
  if (!scene.textures.exists('emotes')) scene.load.spritesheet('emotes', sheet, { frameWidth: EMOTE_CELL, frameHeight: EMOTE_CELL });
};

/** Where the body is, `ms` after a feeling came over it. */
export function shiver(how: Shiver, ms: number): { x: number; y: number; angle: number } {
  const calm = Math.max(0, 1 - ms / EMOTE_MS);
  switch (how) {
    case 'hop': return { x: 0, y: ms < 420 ? -Math.abs(Math.sin((ms / 210) * Math.PI)) * (ms < 210 ? 7 : 3) : 0, angle: 0 };
    case 'tremble': return { x: Math.floor(ms / 45) % 2 ? 0.8 : -0.8, y: 0, angle: 0 };
    case 'stomp': return { x: 0, y: ms < 900 ? -Math.abs(Math.sin((ms / 150) * Math.PI)) * 2.5 : 0, angle: 0 };
    case 'sway': return { x: Math.sin(ms / 170) * 1.6 * calm, y: 0, angle: Math.sin(ms / 170) * 4 * calm };
    case 'shrink': return { x: ms < 260 ? Math.sin(ms / 40) * 0.8 : 0, y: Math.min(1, ms / 200), angle: 0 };
    case 'sink': return { x: 0, y: Math.min(1.5, ms / 300), angle: 0 };
    case 'still': return { x: 0, y: 0, angle: 0 };
  }
}

/** Shows what someone on a map feels: a sign over their head, and a body that goes with it. */
export function showEmote(scene: Phaser.Scene, who: Phaser.GameObjects.Container, emote: Emote) {
  // The picture goes to them, and it only starts once they are in sight.
  const view = scene.cameras.main.worldView;
  const near = who.x > view.x + 24 && who.x < view.right - 24 && who.y > view.y + 40 && who.y < view.bottom - 16;
  glance(scene, who, EMOTE_MS + (near ? 200 : 700));
  if (near) return feelNow(scene, who, emote);
  scene.time.delayedCall(400, () => { if (who.active) feelNow(scene, who, emote); });
}

function feelNow(scene: Phaser.Scene, who: Phaser.GameObjects.Container, emote: Emote) {
  audioManager.playSfx(EMOTE_SOUND[emote]);
  // A drop of sweat runs down beside the head, and a cross vein sits on it. Everything else floats above.
  const [atX, atY] = emote === 'sweat' ? [11, -13] : emote === 'angry' ? [9, -17] : [0, -27];
  const roomAbove = who.y + atY - 11 > scene.cameras.main.worldView.top;
  const x = who.x + (roomAbove ? atX : 20);
  const y = who.y + (roomAbove ? atY : -8);
  const icon = scene.add.image(x, y, 'emotes', EMOTES.indexOf(emote)).setDepth(60);
  // One dot of the picture is one dot of the people.
  const size = 0.5;
  icon.setScale(0);
  scene.tweens.add({ targets: icon, scale: size, duration: 170, ease: 'Back.easeOut' });
  if (emote === 'sweat') scene.tweens.add({ targets: icon, y: y + 7, duration: 900, delay: 260, ease: 'Quad.easeIn' });
  else if (emote === 'sad') scene.tweens.add({ targets: icon, y: y + 2, duration: 300, yoyo: true, repeat: 2, delay: 200 });
  else if (emote === 'love' || emote === 'angry') scene.tweens.add({ targets: icon, scale: size * 1.18, duration: 190, yoyo: true, repeat: 2, delay: 200 });
  else if (emote === 'dizzy' || emote === 'puzzled' || emote === 'cheerful') scene.tweens.add({ targets: icon, angle: { from: -10, to: 10 }, duration: 260, yoyo: true, repeat: 2, delay: 120 });
  else if (emote === 'sleepy') scene.tweens.add({ targets: icon, x: x + 4, y: y - 5, duration: 1200, delay: 150, ease: 'Sine.easeInOut' });
  else if (emote === 'scared') scene.tweens.add({ targets: icon, x: x + 1, duration: 45, yoyo: true, repeat: 14 });
  scene.tweens.add({ targets: icon, alpha: 0, duration: 160, delay: EMOTE_MS - 160, onComplete: () => icon.destroy() });

  // Moved only for the time it is drawn, so walking and hovering never notice.
  const body = who.list.filter((c) => c.type === 'Image' || (who.list.length === 1 && c.type === 'Graphics')) as Phaser.GameObjects.Image[];
  const began = scene.time.now;
  let last = { x: 0, y: 0, angle: 0 };
  const put = (at: typeof last, way: 1 | -1) => body.forEach((b) => { b.x += at.x * way; b.y += at.y * way; b.angle += at.angle * way; });
  const back = () => { put(last, -1); last = { x: 0, y: 0, angle: 0 }; };
  const move = () => { last = shiver(EMOTE_BODY[emote], scene.time.now - began); put(last, 1); };
  const over = () => {
    scene.events.off('preupdate', back);
    scene.events.off('postupdate', move);
    if (who.active) back();
  };
  scene.events.on('preupdate', back);
  scene.events.on('postupdate', move);
  scene.time.delayedCall(EMOTE_MS, over);
  who.once('destroy', over);
  scene.events.once('shutdown', over);
}
