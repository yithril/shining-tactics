import type { BattleArt, CharacterDef, HeldPicture, ItemDef, Palette, Promotion, Skill, SpellSpot, WeaponKind } from '../schemas/gameSchemas';

/** Everything needed to draw someone, whether or not their pictures exist yet. */
export interface Look {
  palette: Palette;
  /** Set when promoted: the colours the hero's first pictures were drawn in. */
  drawnIn?: Palette;
  /** Pictures already made in the new colours. */
  fresh?: string[];
  mood: CharacterDef['portraitMood'];
  mounted: boolean;
  /** One picture, or a sheet of walking pictures (3 across; 1 or 3 down). */
  assetId?: string;
  portraitAssetId?: string;
  battleArt?: BattleArt;
  spellSpots?: CharacterDef['spellSpots'];
  signature?: CharacterDef['signature'];
  moves?: CharacterDef['moves'];
  travel?: CharacterDef['travel'];
  hitLook?: CharacterDef['hitLook'];
  creature?: boolean;
  flies?: boolean;
  bouncy?: boolean;
}

/** Where a spell takes shape: this caster's own way first, then the spell's usual one. */
export const spotFor = (look: Pick<Look, 'spellSpots'>, skill: Pick<Skill, 'id' | 'appears'>): SpellSpot => look.spellSpots?.[skill.id] ?? skill.appears ?? 'hand';

export interface Weapon {
  kind: WeaponKind;
  picture?: HeldPicture;
  shield?: { picture?: HeldPicture };
}

export function lookOf(c: CharacterDef, promotion?: Promotion): Look {
  const base: Look = {
    palette: c.spritePalette,
    mood: c.portraitMood,
    mounted: c.movementClass === 'mounted',
    assetId: c.assetId,
    portraitAssetId: c.portraitAssetId,
    battleArt: c.battleArt,
    spellSpots: c.spellSpots,
    signature: c.signature,
    moves: c.moves,
    travel: c.travel,
    hitLook: c.hitLook,
    creature: c.creature,
    flies: c.movementClass === 'flyer' || undefined,
    bouncy: c.bouncy,
  };
  if (!promotion) return base;
  const recoloured = { ...base, palette: promotion.palette, drawnIn: c.spritePalette };
  // A new face can come with nothing but new colours for the rest.
  const face = promotion.portraitAssetId;
  if (promotion.look === 'colors') return face ? { ...recoloured, portraitAssetId: face, fresh: [face] } : recoloured;
  // Any picture not made yet falls back to the old one in the new colours.
  return {
    ...recoloured,
    fresh: [promotion.assetId, promotion.portraitAssetId, promotion.battleArt?.assetId, ...Object.values(promotion.battleArt?.attacks ?? {}).map((s) => s?.assetId), ...Object.values(promotion.moves ?? {}).map((m) => m?.assetId)].filter((x): x is string => Boolean(x)),
    assetId: promotion.assetId ?? base.assetId,
    portraitAssetId: promotion.portraitAssetId ?? base.portraitAssetId,
    battleArt: promotion.battleArt ?? base.battleArt,
    // Drawn from how they looked before, so it would not match new fighting pictures.
    signature: promotion.battleArt ? undefined : base.signature,
    moves: promotion.battleArt ? promotion.moves : base.moves,
  };
}

/** What someone holds. A bow takes both hands, so no shield shows with it. */
export const weaponOf = (item: ItemDef | undefined, shield?: ItemDef): Weapon => ({
  ...(item ? { kind: item.weaponKind ?? 'sword', picture: item.heldPicture } : { kind: 'none' as const }),
  ...(shield && item?.weaponKind !== 'bow' && item?.weaponKind !== 'gun' ? { shield: { picture: shield.heldPicture } } : {}),
});

export type AttackMotion = 'swing' | 'thrust' | 'throw' | 'shoot' | 'bare';
/**
 * How each weapon attacks, next to someone and from further away. This is the only place that says so:
 * the battle scene asks for an attack, and the figure and the hero maker look here for which pictures it needs.
 */
const ATTACKS: Record<WeaponKind, { near: AttackMotion; far: AttackMotion }> = {
  none: { near: 'bare', far: 'bare' },
  sword: { near: 'swing', far: 'swing' },
  axe: { near: 'swing', far: 'swing' },
  staff: { near: 'swing', far: 'swing' },
  dagger: { near: 'swing', far: 'swing' },
  spear: { near: 'thrust', far: 'throw' },
  bow: { near: 'shoot', far: 'shoot' },
  gun: { near: 'shoot', far: 'shoot' },
};
export const motionOf = (kind: WeaponKind, far = false): AttackMotion => ATTACKS[kind][far ? 'far' : 'near'];
/** How much room a long weapon needs in the battle scene, or it comes out the other side of the enemy. */
export const roomFor = (kind: WeaponKind) => (motionOf(kind) === 'thrust' ? 110 : 0);
/** The pictures needed for these weapons, besides the main poses, which show a swing. */
export const attacksFor = (kinds: readonly WeaponKind[]) =>
  [...new Set(kinds.flatMap((k) => [motionOf(k), motionOf(k, true)]))].filter((m) => m !== 'swing');
/** Thrown weapons fly by themselves, and the hand is empty from this picture on. */
export const LET_GO = 2;
export const isThrown = (kind: WeaponKind) => motionOf(kind, true) === 'throw';

/** Health bars are yellow, and what is lost shows red. */
export const HEALTH = { left: 0xf8cf2c, lost: 0xc4202c } as const;

// ---------- Pictures inside a sheet ----------

export type Facing = 'front' | 'side' | 'back';
/** Left foot, standing, right foot, standing: the one in between is what makes it look like walking. */
const STEPS = [0, 1, 2, 1];
export const IDLE_MS = 300;

/** Which walking picture to show. Pass how far they have walked, or null while they step in place. */
export function walkFrame(facing: Facing, clockMs: number, walked: number | null): number {
  const beat = walked === null ? Math.floor(clockMs / IDLE_MS) : Math.floor(walked * 2);
  return { front: 0, side: 3, back: 6 }[facing] + STEPS[((beat % 4) + 4) % 4];
}

/** How many walking pictures a file holds. Pictures are square, so the shape tells. */
export function walkSheet(width: number, height: number): { rows: 1 | 3; size: number } | null {
  if (width === height * 3) return { rows: 1, size: height };
  if (width === height && width >= 144 && width % 3 === 0) return { rows: 3, size: width / 3 };
  return null;
}

/**
 * How far to move each walking picture sideways so the head stays put. Generated sheets often draw
 * the steps left and right of the middle, which looks like sliding instead of stepping in place.
 * Every row lines up with its own standing picture. Counted in the sheet's pixels.
 */
export function stepShifts(px: Uint8ClampedArray, width: number, size: number, rows: number): number[] {
  const headAt = (col: number, row: number): number | null => {
    const solid = (x: number, y: number) => px[((row * size + y) * width + col * size + x) * 4 + 3] > 127;
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (solid(x, y)) { if (top < 0) top = y; bottom = y; }
    if (top < 0) return null;
    // Only the top of the body: arms, legs and tails swing, the head should not.
    const end = top + (bottom - top + 1) * 0.4;
    let sum = 0;
    let count = 0;
    for (let y = top; y < end; y++) for (let x = 0; x < size; x++) if (solid(x, y)) { sum += x; count += 1; }
    return sum / count;
  };
  return Array.from({ length: rows * 3 }, (_, i) => {
    const row = Math.floor(i / 3);
    const [own, standing] = [headAt(i % 3, row), headAt(1, row)];
    return own === null || standing === null ? 0 : Math.round(standing - own) || 0;
  });
}

/** How far up something that flies is right now, drifting slowly. */
export const hover = (now: number, high: number, drift: number) => -high + Math.sin(now / 420) * drift;
const BOUNCE_MS = 1150;
/** The part of each bounce in which they are pressed flat and spring back. */
const SQUASH = 0.26;
/**
 * How someone who floats like a balloon is right now: off a cushion of air, up, a moment of hanging there, and down again.
 * `wide` and `tall` are how far they are squashed or stretched, measured from their underside.
 */
export function bounce(now: number, low: number, high: number): { y: number; wide: number; tall: number; tilt: number } {
  const t = (now / BOUNCE_MS) % 1;
  const tilt = Math.sin((now / BOUNCE_MS) * Math.PI) * 0.06;
  if (t < SQUASH) {
    const k = Math.sin((t / SQUASH) * Math.PI);
    return { y: -low, wide: 1 + 0.13 * k, tall: 1 - 0.15 * k, tilt };
  }
  const u = (t - SQUASH) / (1 - SQUASH);
  // Longest and thinnest while they move fastest, round again at the top, and nothing jumps where the two parts meet.
  const fast = Math.sin(u * Math.PI * 2) ** 2;
  return { y: -low - (high - low) * 4 * u * (1 - u), wide: 1 - 0.045 * fast, tall: 1 + 0.07 * fast, tilt };
}

export type Pose = 'ready' | 'attack' | 'cast' | 'item' | 'hurt' | 'fallen';
/** Where each pose starts on the battle sheet, and how many pictures it has. */
export const POSES: Record<Pose, { from: number; count: number; label: string }> = {
  ready: { from: 0, count: 2, label: 'Ready' },
  attack: { from: 2, count: 4, label: 'Attack' },
  cast: { from: 6, count: 3, label: 'Cast a spell' },
  item: { from: 9, count: 3, label: 'Use an item' },
  hurt: { from: 12, count: 1, label: 'Hurt' },
  fallen: { from: 13, count: 1, label: 'Fallen' },
};
export const BATTLE_COLS = 7;
export const BATTLE_FRAMES = 14;
export const BATTLE_SIZE = 128;
export const MAP_SIZE = 64;

/**
 * Turns a picture from one set of colours into another, in place. Outlines and anything
 * that is not close to one of the old colours are left alone.
 */
export function recolor(px: Uint8ClampedArray, from: Palette, to: Palette) {
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const swaps = (['primary', 'cape', 'accent', 'secondary'] as const)
    .filter((k) => from[k].toLowerCase() !== to[k].toLowerCase())
    .map((k) => {
      const a = rgb(from[k]);
      const top = Math.max(...a, 1);
      return { shape: a.map((v) => v / top), top, to: rgb(to[k]) };
    });
  if (!swaps.length) return;
  for (let i = 0; i < px.length; i += 4) {
    const top = Math.max(px[i], px[i + 1], px[i + 2]);
    if (px[i + 3] === 0 || top < 44) continue;
    let best: (typeof swaps)[number] | null = null;
    let near = 0.24;
    for (const s of swaps) {
      const d = Math.hypot(px[i] / top - s.shape[0], px[i + 1] / top - s.shape[1], px[i + 2] / top - s.shape[2]);
      if (d < near) [best, near] = [s, d];
    }
    if (best) for (let k = 0; k < 3; k++) px[i + k] = Math.min(255, Math.round((best.to[k] * top) / best.top));
  }
}

const PLAIN = -1;
const BROWN = -2;
/** The colours that stand out in a picture, so promotions know what to swap. Skin and outlines are skipped. */
export function mainColours(px: Uint8ClampedArray, fallback: Palette): Palette {
  const groups = new Map<number, Map<number, number>>();
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const top = Math.max(r, g, b);
    const spread = top - Math.min(r, g, b);
    if (px[i + 3] < 128 || top < 60) continue;
    const vivid = spread / top;
    const hue = !spread ? 0 : top === r ? (((g - b) / spread) * 60 + 360) % 360 : top === g ? ((b - r) / spread) * 60 + 120 : ((r - g) / spread) * 60 + 240;
    if (hue > 12 && hue < 42 && vivid > 0.15 && vivid < 0.6 && top > 130) continue;
    // Pink is ears, noses and tails.
    if ((hue > 330 || hue < 13) && vivid < 0.5 && top > 180) continue;
    // Steel, fur and white come last. Browns are hair and leather, so they never stand in for the clothes.
    const group = vivid < 0.38 ? PLAIN : hue > 12 && hue < 45 && top < 190 ? BROWN : Math.floor(((hue + 345) % 360) / 60);
    const colours = groups.get(group) ?? new Map<number, number>();
    const key = (r << 16) | (g << 8) | b;
    colours.set(key, (colours.get(key) ?? 0) + 1);
    groups.set(group, colours);
  }
  const light = (c: number) => Math.max(c >> 16, (c >> 8) & 255, c & 255);
  const main = (m: Map<number, number>) => `#${[...m].sort((a, b) => b[1] * light(b[0]) - a[1] * light(a[0]))[0][0].toString(16).padStart(6, '0')}`;
  const brown = groups.get(BROWN);
  const ranked = [...groups]
    .filter(([group]) => group !== BROWN)
    .map(([group, m]) => ({ plain: group === PLAIN, size: [...m.values()].reduce((a, n) => a + n, 0), top: main(m) }))
    .sort((a, b) => Number(a.plain) - Number(b.plain) || b.size - a.size)
    .map((x) => x.top);
  const [primary = fallback.primary, cape = fallback.cape, accent = fallback.accent] = ranked;
  return { primary, cape, accent, secondary: brown ? main(brown) : fallback.secondary };
}
