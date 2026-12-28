import type Phaser from 'phaser';

export type MenuIconKind = 'attack' | 'magic' | 'item' | 'stay';

export const MENU_ICON_FRAMES = 4;

/**
 * Draws one frame of a 20×20 battle-menu icon centred on (0, 0). Only the selected
 * icon advances frames, as in Shining Force. These are hand-drawn placeholders;
 * a PixelLab sprite sheet can replace them later.
 */
export function drawMenuIcon(g: Phaser.GameObjects.Graphics, kind: MenuIconKind, frame: number) {
  const f = frame % MENU_ICON_FRAMES;
  const px = (color: number, x: number, y: number, w = 2, h = 2) => {
    g.fillStyle(color, 1);
    g.fillRect(x, y, w, h);
  };
  g.clear();

  if (kind === 'attack') {
    // Sword raises, then slashes down with a glint trail.
    const lift = [0, -2, 2, 0][f];
    for (let i = 0; i < 6; i++) px(0xe8f1ff, -4 + i * 2, 2 - i * 2 + lift, 3, 3);
    px(0xf5cc58, -8, 2 + lift, 8, 2);
    px(0x8c4926, -8, 4 + lift, 3, 4);
    if (f === 2) {
      px(0xffe875, 6, -2, 2, 6);
      px(0xffe875, 3, 4, 2, 4);
    }
  } else if (kind === 'magic') {
    // Flickering flame.
    const tip = [-9, -7, -10, -6][f];
    const sway = [0, 1, 0, -1][f];
    px(0xff5a2a, -5, -1, 10, 8);
    px(0xff5a2a, -3, -5, 6, 4);
    px(0xff5a2a, -1 + sway * 2, tip, 2, -tip - 5);
    px(0xffc23c, -3, 1, 6, 6);
    px(0xffc23c, -1 + sway, -3, 2, 4);
    px(0xffffff, -1, 3, 2, 3);
  } else if (kind === 'item') {
    // Bouncing herb pouch.
    const y = [0, -2, -3, -1][f];
    px(0xa9713f, -6, -1 + y, 12, 9);
    px(0xc98f55, -4, 1 + y, 4, 4);
    px(0x6b4526, -3, -3 + y, 6, 2);
    px(0x6fdc7a, -5, -7 + y, 4, 3);
    px(0x6fdc7a, 1, -8 + y, 4, 3);
  } else {
    // Waving flag.
    px(0xc8daf7, -6, -8, 2, 16);
    const wave = [0, 1, 0, -1][f];
    px(0x46d978, -4, -8 + wave, 5, 7);
    px(0x46d978, 1, -8 - wave, 5, 7);
    px(0x2b9c52, 1, -3 - wave, 5, 2);
  }
}
