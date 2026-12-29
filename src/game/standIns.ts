import { BATTLE_COLS, BATTLE_FRAMES, BATTLE_SIZE, MAP_SIZE, type AttackMotion, type Look } from '../engine/looks';
import type { HandMark, WeaponKind } from '../schemas/gameSchemas';

/**
 * Simple drawings used until someone has real pictures. They fill the same sheets, in the same
 * order and size, so real pictures drop straight in.
 */
type Pen = (colour: string, x: number, y: number, w?: number, h?: number) => void;
type Ctx = CanvasRenderingContext2D;

const INK = '#1a1424';
const BOOT = '#3a2a24';
const SKIN = { hero: '#e8bd94', healer: '#f0cda8', mage: '#dcae88', boss: '#c79a7c', goblin: '#6aa84c' } as const;
const SHADE = { hero: '#b98a66', healer: '#c39b76', mage: '#a87f5f', boss: '#8f6750', goblin: '#467a33' } as const;
const HAIR = { hero: '#7a4a22', healer: '#d9b45c', mage: '#54407c', boss: '#2a2030', goblin: '#467a33' } as const;

function pen(g: Ctx, ox: number, oy: number, scale: number, flipWidth = 0): Pen {
  return (colour, x, y, w = 1, h = 1) => {
    const left = flipWidth ? flipWidth - x - w : x;
    const [x0, y0, x1, y1] = [left * scale, y * scale, (left + w) * scale, (y + h) * scale].map(Math.round);
    g.fillStyle = colour;
    g.fillRect(ox + x0, oy + y0, x1 - x0, y1 - y0);
  };
}

/** Frame order: front, side (facing right), back; each left foot, standing, right foot. */
function mapFrame(R: Pen, frame: number, look: Look) {
  const { palette: c, mood, mounted } = look;
  const [skin, shade, hair] = [SKIN[mood], SHADE[mood], HAIR[mood]];
  const step = frame % 3;
  const b = step === 1 ? 1 : 0;
  const side = Math.floor(frame / 3) === 1;
  const back = frame >= 6;
  const head = (x: number, w: number) => {
    R(back ? hair : skin, x, 3 + b, w, 7);
    if (mood === 'goblin') { R(skin, x - 2, 5 + b, 2, 2); if (!side) R(skin, x + w, 5 + b, 2, 2); }
    else R(hair, x, 2 + b, w, 3);
    R(c.accent, x, 4 + b, w, 1);
    if (mood === 'boss') { R(c.accent, x - 1, b, 2, 4); R(c.accent, x + w - 1, b, 2, 4); }
  };
  if (side) {
    if (mounted) {
      R(c.secondary, 3, 13 + b, 15, 6); R(c.secondary, 17, 8 + b, 4, 8); R(c.secondary, 19, 8 + b, 5, 3); R(INK, 21, 9 + b); R(hair, 1, 13 + b, 2, 6);
      for (const [x, lift] of [[4, step === 0], [8, step === 2], [13, step === 0], [16, step === 2]] as const) R(BOOT, x, 19, 2, lift ? 2 : 4);
      R(c.cape, 6, 7 + b, 4, 8); R(c.primary, 8, 8 + b, 6, 7); head(8, 6); R(INK, 13, 6 + b, 1, 2);
      return;
    }
    const foot = (x: number, up: number) => { R(BOOT, x, 18 - up, 4, 4); R(INK, x, 21 - up, 5, 1); };
    if (step === 1) { foot(10, 0); foot(9, 0); } else { foot(step === 0 ? 5 : 14, 0); foot(step === 0 ? 13 : 6, 1); }
    R(c.cape, 6, 10 + b, 5, 9); R(c.primary, 8, 10 + b, 8, 8); R(c.accent, 8, 15 + b, 8, 1);
    head(8, 8); R(skin, 16, 6 + b, 1, 2); R(INK, 14, 6 + b, 1, 2);
    R(shade, step === 0 ? 13 : step === 2 ? 8 : 11, 11 + b, 2, 5); R(skin, step === 0 ? 14 : step === 2 ? 7 : 11, 15 + b, 2, 2);
    return;
  }
  if (mounted) {
    R(c.secondary, 6, 12 + b, 12, 8);
    for (const [x, lift] of [[6, step === 0], [15, step === 2]] as const) R(BOOT, x, 19, 3, lift ? 2 : 4);
    R(c.primary, 7, 8 + b, 10, 6);
    if (back) R(c.cape, 6, 8 + b, 12, 9);
    else { R(c.secondary, 9, 12 + b, 6, 7); R(INK, 9, 14 + b); R(INK, 14, 14 + b); R(BOOT, 10, 17 + b, 4, 2); }
  } else {
    R(BOOT, 7, 18 - (step === 0 ? 2 : 0), 4, 4); R(BOOT, 13, 18 - (step === 2 ? 2 : 0), 4, 4);
    R(c.cape, 5, 10 + b, 14, back ? 10 : 8);
    if (!back) { R(c.primary, 7, 10 + b, 10, 8); R(c.accent, 7, 15 + b, 10, 1); }
    R(c.primary, step === 0 ? 3 : 4, 11 + b, 2, 4); R(c.primary, step === 2 ? 19 : 18, 11 + b, 2, 4);
    R(skin, step === 0 ? 3 : 4, 15 + b, 2, 2); R(skin, step === 2 ? 19 : 18, 15 + b, 2, 2);
  }
  head(7, 10);
  if (!back) { R(INK, 9, 6 + b, 1, 2); R(INK, 14, 6 + b, 1, 2); R(shade, 11, 8 + b, 2, 1); }
}

/** Battle poses on a 56 by 44 grid, drawn facing right. lean and rise move the body; hand is where the weapon goes; aim is which way it points. */
interface Pose { lean?: number; rise?: number; hand: [number, number]; aim: [number, number]; reach?: [number, number]; glow?: number; herb?: boolean; hurt?: boolean; down?: boolean }
const REST: [number, number] = [0.75, 0.55];
const BASE: Pose[] = [
  { hand: [33, 29], aim: [0.5, -0.87] },
  { hand: [33, 30], aim: [0.5, -0.87], rise: 1 },
  { lean: -4, hand: [19, 21], aim: [-0.7, -0.7] },
  { lean: 0, rise: -5, hand: [31, 17], aim: [0.1, -1] },
  { lean: 9, hand: [39, 28], aim: [1, 0.05] },
  { lean: 5, hand: [36, 33], aim: [0.75, 0.6] },
  { hand: [25, 31], aim: REST, reach: [29, 24], glow: 2 },
  { rise: -1, hand: [25, 31], aim: REST, reach: [31, 12], glow: 4 },
  { lean: 4, hand: [29, 31], aim: REST, reach: [40, 22], glow: 6 },
  { hand: [25, 31], aim: REST, reach: [32, 27], herb: true },
  { rise: -1, hand: [25, 31], aim: REST, reach: [31, 13], herb: true },
  { rise: -1, hand: [25, 31], aim: REST, reach: [31, 12], herb: true },
  { lean: -6, hand: [20, 33], aim: [-0.4, 0.8], hurt: true },
  { hand: [14, 41], aim: [-1, 0], down: true },
];
const FORWARD: Pose[] = [
  { lean: -4, hand: [22, 27], aim: [1, -0.1] },
  { rise: -4, hand: [25, 26], aim: [1, -0.05] },
  { lean: 9, hand: [40, 26], aim: [1, 0] },
  { lean: 5, hand: [36, 28], aim: [1, 0.05] },
];
const HURL: Pose[] = [
  { lean: -4, hand: [15, 13], aim: [1, -0.15] },
  { rise: -2, hand: [24, 11], aim: [1, -0.05] },
  { lean: 9, hand: [40, 22], aim: [1, 0] },
  { lean: 5, hand: [36, 32], aim: [1, 0.05] },
];
const DRAWN: Pose[] = [
  { hand: [36, 24], aim: [0.1, -1], reach: [32, 24] },
  { hand: [37, 24], aim: [0.1, -1], reach: [22, 24] },
  { hand: [37, 24], aim: [0.1, -1], reach: [28, 22] },
  { hand: [35, 27], aim: [0.3, -0.95] },
];
const posesFor = (motion: AttackMotion | null): Pose[] =>
  motion === null ? BASE : motion === 'swing' ? BASE.slice(2, 6) : motion === 'shoot' ? DRAWN : motion === 'throw' ? HURL : FORWARD;

const GRID = { w: 56, h: 44, scale: BATTLE_SIZE / 64, x: 4, y: 19 };

function battleFrame(R: Pen, p: Pose, look: Look, back: boolean) {
  const { palette: c, mood, mounted } = look;
  const [skin, shade, hair] = [SKIN[mood], SHADE[mood], HAIR[mood]];
  const l = p.lean ?? 0;
  const y = p.rise ?? 0;
  if (p.down) {
    if (mounted) R(c.secondary, 8, 32, 30, 9);
    R(c.cape, 14, 33, 22, 9); R(c.primary, 18, 35, 16, 7); R(c.accent, 24, 35, 2, 7);
    R(BOOT, 8, 38, 8, 4); R(back ? hair : skin, 35, 34, 10, 8); R(hair, 41, 33, 4, 9); R(skin, 28, 41, 6, 2);
    return;
  }
  const j = Math.min(y, 0);
  if (mounted) {
    R(hair, 3 + l, 27 + y, 3, 11); R(c.secondary, 5 + l, 26 + y, 34, 11); R(INK, 5 + l, 36 + y, 34, 1);
    R(c.secondary, 35 + l, 15 + y, 7, 15); R(c.secondary, 39 + l, 15 + y, 9, 6); R(hair, 33 + l, 14 + y, 3, 12); R(INK, 43 + l, 17 + y, 2, 1);
    for (const x of [7, 14, 29, 35]) R(BOOT, x + (l >> 1), 36 + j, 4, 7);
  } else {
    const leg = (x: number, dy: number) => { R(c.secondary, x + (l >> 1), 34 + dy + j, 6, 5); R(BOOT, x + (l >> 1), 38 + dy + j, 7, 4); };
    leg(back ? 26 : 16, -2); leg(back ? 16 : 26, 1);
  }
  const sat = mounted ? -5 : 0;
  const arm = (hx: number, hy: number) => {
    for (let i = 0; i <= 8; i++) R(c.primary, Math.round(26 + l + ((hx - 26 - l) * i) / 8), Math.round(24 + y + sat + ((hy - 24 - y - sat) * i) / 8), 3, 3);
    R(skin, Math.round(hx), Math.round(hy), 3, 3);
  };
  const arms = () => {
    arm(p.hand[0], p.hand[1] + y + sat);
    if (!p.reach) return;
    const [hx, hy] = [p.reach[0], p.reach[1] + y + sat];
    arm(hx, hy);
    for (let i = 0; i < (p.glow ?? 0) * 3; i++) R(i % 2 ? '#7af0ff' : '#ffffff', Math.round(hx + 4 + Math.cos(i * 2.4) * p.glow! * 1.3), Math.round(hy - 6 + Math.sin(i * 2.4) * p.glow! * 1.3), 2, 2);
    if (p.herb) { R('#2f7d3d', hx + 1, hy - 6, 1, 6); R('#6fdc7a', hx - 2, hy - 7, 3, 3); R('#6fdc7a', hx + 2, hy - 8, 3, 3); }
  };
  const t = y + sat;
  if (back) {
    R(c.primary, 18 + l, 21 + t, 15, 15); R(c.accent, 18 + l, 31 + t, 15, 2);
    arms();
    R(c.cape, 13 + l, 20 + t, 16, 18); R(c.cape, 11 + l, 28 + t, 4, 11); R(c.accent, 13 + l, 20 + t, 16, 1);
    R(hair, 21 + l, 8 + t, 12, 12); R(skin, 32 + l, 11 + t, 3, 6); R(c.accent, 21 + l, 11 + t, 13, 2);
  } else {
    R(c.cape, 11 + l, 20 + t, 9, 18); R(c.primary, 17 + l, 21 + t, 16, 15); R(c.accent, 17 + l, 31 + t, 16, 2);
    R(skin, 21 + l, 9 + t, 14, 11); R(shade, 24 + l, 18 + t, 9, 2); R(mood === 'goblin' ? skin : hair, 20 + l, 7 + t, 15, 4); R(c.accent, 20 + l, 10 + t, 15, 1);
    if (p.hurt) { R(INK, 26 + l, 14 + t, 3, 1); R(INK, 32 + l, 14 + t, 2, 1); } else { R(INK, 27 + l, 13 + t, 2, 3); R(INK, 32 + l, 13 + t, 2, 3); }
    arms();
  }
  if (mood === 'goblin') { R(skin, 17 + l, 11 + t, 5, 3); R(skin, 15 + l, 10 + t, 3, 2); }
  if (mood === 'boss') { R(c.accent, 19 + l, 2 + t, 3, 8); R(c.accent, 32 + l, 2 + t, 3, 8); }
}

export function drawMapSheet(g: Ctx, look: Look) {
  for (let f = 0; f < 9; f++) mapFrame(pen(g, (f % 3) * MAP_SIZE, Math.floor(f / 3) * MAP_SIZE, MAP_SIZE / 24), f, look);
}

/** Heroes are seen from behind and face left; enemies are seen from the front and face right. */
export function drawBattleSheet(g: Ctx, look: Look, hero: boolean, motion: AttackMotion | null = null) {
  posesFor(motion).forEach((p, f) => {
    const [ox, oy] = [(f % BATTLE_COLS) * BATTLE_SIZE + GRID.x * GRID.scale, Math.floor(f / BATTLE_COLS) * BATTLE_SIZE + GRID.y * GRID.scale];
    battleFrame(pen(g, ox, oy, GRID.scale, hero ? GRID.w : 0), p, look, hero);
  });
}

/** Where the weapon goes in each of those drawings. */
export function standInMarks(look: Look, hero: boolean, motion: AttackMotion | null = null): HandMark[] {
  return posesFor(motion).map((p) => {
    const x = p.hand[0] + 1.5;
    const y = p.hand[1] + 1.5 + (p.down ? 0 : (p.rise ?? 0) + (look.mounted ? -5 : 0));
    const angle = (Math.atan2(p.aim[0], -p.aim[1]) * 180) / Math.PI;
    const arm = GRID.w * 0.32;
    return {
      x: (GRID.x + (hero ? GRID.w - x : x)) / 64, y: (GRID.y + y) / 64, angle: Math.round(hero ? -angle : angle),
      ...(p.down ? {} : { shield: { x: (GRID.x + (hero ? GRID.w - arm : arm)) / 64, y: 0.6 + (p.rise ?? 0) / 64 } }),
    };
  });
}

export const sheetSize = (motion: AttackMotion | null) => ({
  width: (motion === null ? BATTLE_COLS : 4) * BATTLE_SIZE,
  height: (motion === null ? BATTLE_FRAMES / BATTLE_COLS : 1) * BATTLE_SIZE,
});

/** A weapon pointing up, 64 by 64, held at 0.5, 0.7. */
export const STAND_IN_GRIP = { x: 0.5, y: 0.7 };
export function drawWeapon(g: Ctx, kind: WeaponKind) {
  const at = (colour: string, along: number, size: number, out = 0) => {
    g.fillStyle = colour;
    g.fillRect(32 + out * 2 - size, Math.round(45 - along * 2) - size, size * 2, size * 2);
  };
  const wood = '#7d5533';
  const steel = '#e6edf8';
  // The fist covers three steps each way from the grip. The guard and the pommel have to show past it.
  const hilt = (wide: number) => { for (let d = -3; d < 4; d++) at(wood, d, 2); for (let o = -wide; o <= wide; o++) at('#f0c44d', 4, 2, o); at('#f0c44d', -4, 3); };
  if (kind === 'sword') { for (let d = 5; d < 19; d++) at(steel, d, 2); hilt(3); }
  if (kind === 'dagger') { for (let d = 5; d < 12; d++) at(steel, d, 2); hilt(2); }
  if (kind === 'gun') { for (let d = -3; d < 3; d++) at(wood, d, 3); for (let d = 3; d < 13; d++) at('#8a93a5', d, 2); at('#f0c44d', 13, 4); at('#f0c44d', 14, 5); }
  if (kind === 'axe') { for (let d = -6; d < 14; d++) at(wood, d, 2); for (let d = 8; d < 14; d++) for (let o = 2; o < 6; o++) at(o > 4 ? '#ffffff' : '#b9c6dc', d, 1, o); }
  if (kind === 'spear') { for (let d = -8; d < 15; d++) at(wood, d, 2); at(steel, 15, 4); at(steel, 18, 3); at(steel, 20, 2); }
  if (kind === 'staff') { for (let d = -8; d < 13; d++) at(wood, d, 2); at('#f0c44d', 12, 5); at('#7af0ff', 15, 5); at('#ffffff', 15, 2); }
  if (kind === 'bow') { for (let d = -11; d < 12; d++) { at(wood, d, 2, 4 - (d * d) / 22); at('#dfe6f2', d, 0.5, -2); } }
}

/** A shield, 64 by 64, held at its middle. */
export const SHIELD_GRIP = { x: 0.5, y: 0.5 };
export function drawShield(g: Ctx) {
  const shape = (colour: string, inset: number) => {
    g.fillStyle = colour;
    for (let y = inset; y < 40 - inset; y += 2) {
      const half = (y < 22 ? 16 : 16 * Math.sqrt(Math.max(0, 1 - ((y - 22) / 18) ** 2))) - inset;
      const w = Math.round(half / 2) * 2;
      if (w > 0) g.fillRect(32 - w, 12 + y, w * 2, 2);
    }
  };
  shape('#1c2233', 0);
  shape('#c9d4e6', 2);
  shape('#3d5a94', 6);
  g.fillStyle = '#f0c44d';
  g.fillRect(30, 20, 4, 22);
  g.fillRect(22, 28, 20, 4);
}
