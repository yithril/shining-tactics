/** Keeps tiles that stand on the ground in step with the ground picture the map really uses. */

/** Tiles that show one thing remember what they stand on. */
export const standsOnNote = (tileId: string) => ` [stands on ${tileId}]`;
export const standsOnOf = (a?: { prompt: string }) => a?.prompt.match(/ \[stands on (.+)\]$/)?.[1];

type Pixels = Uint8ClampedArray;
const RING = 3;

/** How much of the outer edge of a tile is exactly this ground, 0 to 1. Both are the same size. */
export function groundShare(tile: Pixels, ground: Pixels, w: number, h: number): number {
  let [same, all] = [0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x >= RING && y >= RING && x < w - RING && y < h - RING) continue;
    const i = (y * w + x) * 4;
    all++;
    if (tile[i] === ground[i] && tile[i + 1] === ground[i + 1] && tile[i + 2] === ground[i + 2]) same++;
  }
  return all ? same / all : 0;
}

/** The ground a tile was drawn on, out of the ones we still have. */
export function findGround<T extends { pixels: Pixels }>(tile: Pixels, grounds: readonly T[], w: number, h: number): T | null {
  const best = grounds.map((g) => ({ g, share: groundShare(tile, g.pixels, w, h) })).sort((a, b) => b.share - a.share)[0];
  return best && best.share >= 0.7 ? best.g : null;
}

/** The same thing standing on another ground. */
export function moveToGround(tile: Pixels, from: Pixels, to: Pixels): Pixels {
  const out = tile.slice();
  for (let i = 0; i < tile.length; i += 4) {
    if (tile[i] === from[i] && tile[i + 1] === from[i + 1] && tile[i + 2] === from[i + 2]) out.set(to.subarray(i, i + 4), i);
  }
  return out;
}

/** Takes the ground away from around a thing, so it can stand on any other. */
export function cutOut(tile: Pixels, from: Pixels): Pixels {
  return moveToGround(tile, from, new Uint8ClampedArray(tile.length));
}

const hueOf = (r: number, g: number, b: number): number | null => {
  const top = Math.max(r, g, b);
  const spread = top - Math.min(r, g, b);
  if (!top || spread / top < 0.2) return null;
  return top === r ? (((g - b) / spread) * 60 + 360) % 360 : top === g ? ((b - r) / spread) * 60 + 120 : ((r - g) / spread) * 60 + 240;
};
const near = (a: number | null, b: number | null) => a !== null && b !== null && Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) <= 50;

/** The colour a picture uses most. */
function mainColour(px: Pixels): [number, number, number] {
  const count = new Map<number, number>();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const key = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  const best = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  return [best >> 16, (best >> 8) & 255, best & 255];
}

/** Shifts a new ground's greens to the map's own greens. Ground of another colour, such as snow, is left alone. */
export function matchTones(px: Pixels, ground: Pixels): Pixels {
  const [from, to] = [mainColour(px), mainColour(ground)];
  const hue = hueOf(...from);
  if (!near(hue, hueOf(...to))) return px;
  const out = px.slice();
  for (let i = 0; i < px.length; i += 4) {
    if (near(hue, hueOf(px[i], px[i + 1], px[i + 2]))) for (let k = 0; k < 3; k++) out[i + k] = px[i + k] + to[k] - from[k];
  }
  return out;
}

const THINGS = /\b(tree|trees|pine|oak|palm|bush|bushes|shrub|stump|log|logs|rock|rocks|boulder|boulders|statue|fence|barrel|barrels|crate|crates|well|tent|cart|wagon|sign|signpost|lamp|pillar|column|tower|cactus|mushroom|mushrooms|gravestone|tombstone|campfire|fountain|house|hut)\b/i;
/** A first guess at whether words mean one thing standing on the ground, or the ground itself. */
export const soundsLikeAThing = (words: string) => THINGS.test(words);

/** Small changes to a picture's colours, each from -100 to 100. */
export interface Tweak { light: number; strength: number; hue: number }
export const NO_TWEAK: Tweak = { light: 0, strength: 0, hue: 0 };

/** Makes a picture lighter, stronger or another shade. Squares of ground showing through a thing are left as they are. */
export function tweakColours(px: Pixels, t: Tweak, under?: Pixels): Pixels {
  const out = px.slice();
  const turn = (t.hue / 100) * (Math.PI / 3);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const full = 1 + t.strength / 100;
  for (let i = 0; i < px.length; i += 4) {
    if (under && px[i] === under[i] && px[i + 1] === under[i + 1] && px[i + 2] === under[i + 2]) continue;
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    // Brightness, plus two directions of colour that can be turned and stretched.
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const u = 0.596 * r - 0.274 * g - 0.322 * b;
    const v = 0.211 * r - 0.523 * g + 0.312 * b;
    const [u2, v2] = [(u * cos - v * sin) * full, (u * sin + v * cos) * full];
    const y2 = t.light >= 0 ? y + (255 - y) * (t.light / 250) : y * (1 + t.light / 160);
    out[i] = Math.round(y2 + 0.956 * u2 + 0.621 * v2);
    out[i + 1] = Math.round(y2 - 0.272 * u2 - 0.647 * v2);
    out[i + 2] = Math.round(y2 - 1.106 * u2 + 1.703 * v2);
  }
  return out;
}
