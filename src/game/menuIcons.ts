import type Phaser from 'phaser';
import type { Skill } from '../schemas/gameSchemas';

export type MenuIconKind =
  | 'attack' | 'magic' | 'item' | 'stay'
  // Spells
  | 'charge' | 'ice' | 'lightning' | 'earth' | 'heal' | 'haste' | 'slow' | 'egress' | 'more';

/** The picture for a spell's square: what it does if that is special, otherwise its element. */
export function spellIcon(skill: Skill): MenuIconKind {
  if (skill.effects.includes('egress')) return 'egress';
  if (skill.effects.includes('heal')) return 'heal';
  if (skill.effects.includes('apply_haste')) return 'haste';
  if (skill.effects.includes('apply_slow')) return 'slow';
  if (skill.element === 'fire') return 'magic';
  if (skill.element === 'holy') return 'heal';
  return skill.element === 'none' ? 'charge' : skill.element;
}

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
  } else if (kind === 'ice') {
    // Turning snowflake crystal with a glint.
    const far = [7, 8, 7, 6][f];
    px(0x7fd4ff, -1, -far - 1, 2, far * 2 + 2);
    px(0x7fd4ff, -far - 1, -1, far * 2 + 2, 2);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      px(0xbfeaff, x * 3 - 1, y * 3 - 1);
      px(0x7fd4ff, x * 5 - 1, y * 5 - 1);
    }
    px(0xffffff, -2, -2, 4, 4);
    if (f === 1) px(0xffffff, 5, -7);
  } else if (kind === 'heal') {
    // Beating green cross.
    const big = [0, 1, 1, 0][f];
    px(0x2b9c52, -4, -8 - big, 8, 16 + big * 2);
    px(0x2b9c52, -8 - big, -4, 16 + big * 2, 8);
    px(0x9effba, -2, -6 - big, 4, 12 + big * 2);
    px(0x9effba, -6 - big, -2, 12 + big * 2, 4);
  } else if (kind === 'haste') {
    // Arrows streaking to the right.
    const slide = [0, 1, 2, 1][f];
    for (const left of [-8, 0]) {
      for (let i = 0; i < 5; i++) {
        px(0xffe875, left + i + slide, -6 + i, 3, 2);
        px(0xffe875, left + i + slide, 4 - i, 3, 2);
      }
    }
  } else if (kind === 'slow') {
    // Hourglass with falling sand.
    px(0xc98f55, -7, -8, 14, 2);
    px(0xc98f55, -7, 6, 14, 2);
    for (let i = 0; i < 3; i++) {
      px(0xbfeaff, -5 + i * 2, -6 + i * 2, 10 - i * 4, 2);
      px(0xbfeaff, -5 + i * 2, 4 - i * 2, 10 - i * 4, 2);
    }
    px(0xffc23c, -3, -4, 6, 2);
    px(0xffc23c, -1, -2 + f * 2);
    px(0xffc23c, -3, 4, 6, 2);
  } else if (kind === 'lightning') {
    const color = f === 2 ? 0xffffff : 0xffe875;
    px(color, 0, -8, 5, 4);
    px(color, -3, -4, 5, 4);
    px(color, -4, -1, 9, 3);
    px(color, 0, 2, 3, 3);
    px(color, -2, 5, 3, 3);
  } else if (kind === 'earth') {
    const y = [0, -1, 0, 1][f];
    px(0x7a5a3c, -7, -2 + y, 14, 8);
    px(0x7a5a3c, -4, -6 + y, 9, 4);
    px(0xb48a5e, -3, -5 + y, 5, 3);
    px(0xb48a5e, -6, -1 + y, 4, 3);
  } else if (kind === 'charge') {
    // Lance thrusting forward.
    const push = [0, 1, 3, 1][f];
    for (let i = 0; i < 7; i++) px(i > 4 ? 0xffffff : 0xc8daf7, -7 + i * 2 + push, 5 - i * 2 - push, 3, 3);
    px(0xe84855, -5 + push, -1 - push, 3, 3);
    px(0xe84855, -1 + push, 3 - push, 3, 3);
  } else if (kind === 'egress') {
    // Glowing doorway.
    px(0xc8daf7, -6, -8, 12, 16);
    px([0x40a6ff, 0x62b8ff, 0x8accff, 0x62b8ff][f], -4, -6, 8, 14);
    px(0xffffff, -1, -2, 2, 10);
  } else if (kind === 'more') {
    for (let i = 0; i < 3; i++) px(0xffffff, -7 + i * 5, f === i + 1 ? -3 : -1, 3, 3);
  } else {
    // Waving flag.
    px(0xc8daf7, -6, -8, 2, 16);
    const wave = [0, 1, 0, -1][f];
    px(0x46d978, -4, -8 + wave, 5, 7);
    px(0x46d978, 1, -8 - wave, 5, 7);
    px(0x2b9c52, 1, -3 - wave, 5, 2);
  }
}
