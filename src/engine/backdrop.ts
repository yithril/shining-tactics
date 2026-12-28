import { codeAt, rowsOf } from './layers';
import type { BattleMap, Landmark, TileDef } from '../schemas/gameSchemas';

/** The picture behind a fight. Fighters stand at the same spots in every one, so its ground always begins here. */
export const BACKDROP = { w: 480, h: 270, horizon: 104 } as const;

export type Around = 'open' | 'walls' | 'cave';
export interface FightPlace {
  /** What the one being attacked stands on. */
  tile?: TileDef;
  /** Something nearby worth seeing. */
  landmark?: Landmark;
  /** What is behind them when no picture has been made. */
  around: Around;
  /** The rock around a cave. */
  rock?: TileDef;
}
export const placePicture = (p?: FightPlace) => p?.landmark?.assetId ?? p?.tile?.fightAssetId;

type Square = { col: number; row: number };

/** The rock a map is closed in by, when it is more like a cave than a field. */
function rockAround(map: BattleMap, tiles: readonly TileDef[]): TileDef | undefined {
  const rows = rowsOf(map);
  const border = rows.flatMap((line, r) => [...line].filter((_, c) => r === 0 || c === 0 || r === rows.length - 1 || c === line.length - 1));
  // Water at the edge is still open sky.
  const rock = tiles.find((t) => t.moveCosts.foot === null && !t.stands && t.motion !== 'water' && border.filter((x) => x === t.code).length > border.length * 0.6);
  return rock;
}

export const isNear = (l: Landmark, p: Square) => Math.max(Math.abs(l.col - p.col), Math.abs(l.row - p.row)) <= l.reach;

/**
 * Where a fight is seen. A landmark wins when either fighter is close to it, and the closest one if there are several.
 * Otherwise it is the ground under the one being attacked. `tileAt` gives the ground as it is now, ice and all.
 */
export function fightPlace(map: BattleMap, tiles: readonly TileDef[], attacker: Square, target: Square, tileAt?: (sq: Square) => TileDef | undefined): FightPlace {
  const far = (l: Landmark) => Math.min(...[attacker, target].map((p) => Math.max(Math.abs(l.col - p.col), Math.abs(l.row - p.row))));
  // A landmark for one corner beats one that covers the whole battle.
  const landmark = (map.landmarks ?? []).filter((l) => isNear(l, attacker) || isNear(l, target)).sort((a, b) => a.reach - b.reach || far(a) - far(b))[0];
  const here = tileAt?.(target) ?? tiles.find((t) => t.code === codeAt(map, target.col, target.row));
  // Nobody fights on top of a tree: the ground beneath it counts, unless it was given a picture.
  const tile = here?.stands && !here.fightAssetId ? tiles.find((t) => t.code === rowsOf(map)[target.row]?.[target.col]) : here;
  return { tile, landmark, ...scenery(map, tiles, tile) };
}

export function scenery(map: BattleMap | undefined, tiles: readonly TileDef[], tile?: TileDef): Pick<FightPlace, 'around' | 'rock'> {
  if (tile?.set === 'Indoors') return { around: 'walls' };
  const rock = map && rockAround(map, tiles);
  return rock ? { around: 'cave', rock } : { around: 'open' };
}

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, k: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as RGB;
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Always the same for the same square, so a place looks the same every time. */
const noise = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
/** Slow, wandering heights for hills. */
const ridge = (x: number, seed: number) => {
  const at = (f: number) => {
    const i = Math.floor(x * f);
    const t = x * f - i;
    const k = t * t * (3 - 2 * t);
    return noise(i, seed + f) * (1 - k) + noise(i + 1, seed + f) * k;
  };
  return at(0.011) * 0.6 + at(0.034) * 0.28 + at(0.12) * 0.12;
};

export interface Ground { w: number; h: number; pixels: ArrayLike<number> }

/**
 * A simple scene for a tile that has no picture: its own ground, laid out into the distance,
 * under a sky, in front of a wall, or inside a cave.
 */
export function paintBackdrop(ground: Ground, around: Around, colours: TileDef['palette'], rock?: TileDef['palette']): Uint8ClampedArray {
  const { w: W, h: H, horizon } = BACKDROP;
  const out = new Uint8ClampedArray(W * H * 4);
  const put = (x: number, y: number, c: RGB) => out.set([c[0], c[1], c[2], 255], (y * W + x) * 4);
  const steps = (list: readonly RGB[], at: number, x: number, y: number): RGB => {
    const n = Math.max(0, Math.min(list.length - 1.001, at * (list.length - 1)));
    return list[Math.floor(n) + (n % 1 > (DITHER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? 1 : 0)];
  };
  const average: RGB = [0, 0, 0];
  for (let i = 0; i < ground.w * ground.h; i++) for (let c = 0; c < 3; c++) average[c] += ground.pixels[i * 4 + c] / (ground.w * ground.h);

  const sky = ['#2b4fae', '#3f6fce', '#5f93e2', '#8ab8f0', '#b9daf8', '#e6f3fb'].map(rgb);
  const stone = rock ?? { base: '#6e645c', accent: '#4a433d', highlight: '#8b8076' };
  const [wall, seam, lit] = [rgb(stone.base), rgb(stone.accent), rgb(stone.highlight)];
  const dark: RGB = around === 'cave' ? [14, 16, 34] : [22, 18, 26];
  const haze = around === 'open' ? rgb('#a9c8e6') : mix(dark, wall, 0.4);

  for (let x = 0; x < W; x++) {
    const far = horizon - 22 - Math.round(ridge(x, 7) * 62);
    const near = horizon - 3 - Math.round(ridge(x + 900, 31) * 26);
    const trees = near - Math.round(noise(x >> 2, 5) * 5 + noise(x >> 1, 9) * 3);
    const roof = Math.round(18 + ridge(x + 300, 53) * 50);
    for (let y = 0; y < horizon; y++) {
      if (around === 'open') {
        let c = steps(sky, y / horizon, x, y);
        const cloud = ridge(x * 1.6 + y * 0.8, 71) + ridge(x * 0.7, 83 + (y >> 4)) * 0.4 - Math.abs(y - 34) / 60;
        if (cloud > 0.52) c = mix(c, [255, 255, 255], cloud > 0.6 ? 0.85 : 0.5);
        if (y >= far) {
          // Light from the left; the shaded sides lean outward as they come down.
          const at = x + (y - far) * 0.8 + ridge(y * 4, 19) * 14;
          const slope = ridge(at + 7, 7) > ridge(at - 7, 7);
          c = mix(rgb(slope ? '#7f97c4' : '#5b73a6'), haze, Math.max(0, (y - far) / 90));
          if (y - far < 5 + noise(x >> 1, 3) * 7 && far < horizon - 52) c = slope ? [246, 250, 255] : [205, 220, 243];
        }
        if (y >= trees) c = mix(mix(rgb('#27523f'), average, 0.25), haze, y < near ? 0.12 : 0.28 + (noise(x >> 1, y >> 1) > 0.7 ? 0.08 : 0));
        put(x, y, c);
      } else if (around === 'cave') {
        // Light falls in from somewhere behind the middle.
        const glow = Math.max(0, 1 - Math.hypot((x - 250) / 210, (y - 78) / 70));
        const at = x + y * 0.7 + ridge(y * 5, 23) * 20;
        const face = ridge(at + 5, 17) - ridge(at - 5, 17);
        let c = mix(face > 0.012 ? lit : face > -0.012 ? wall : seam, dark, 0.74 - glow * 0.52);
        const hang = Math.max(...[0, 1].map((n) => {
          const wide = 34 - n * 13;
          const i = Math.floor((x + n * 9) / wide);
          const from = Math.abs(((x + n * 9) % wide) / wide - 0.5) * 2;
          return Math.pow(Math.max(0, 1 - from), 1.5) * (18 + noise(i, 61 + n) * 46);
        }));
        const rise = Math.pow(ridge(x + 500, 43), 3) * 58;
        const edge = Math.min(roof * 0.7 + hang - y, 99);
        if (edge > 0) c = mix(dark, edge < 2 ? wall : seam, edge < 2 ? 0.55 : 0.22);
        else if (y > horizon - rise) c = mix(dark, y - (horizon - rise) < 2 ? lit : wall, y - (horizon - rise) < 2 ? 0.6 : 0.36);
        put(x, y, c);
      } else {
        const course = Math.floor(y / 13);
        const along = (x + (course % 2) * 13) % 26;
        const brick = mix(wall, noise(Math.floor((x + (course % 2) * 13) / 26), course) > 0.5 ? lit : seam, 0.18);
        const c = y % 13 === 0 || along === 0 ? seam : y % 13 === 1 ? mix(wall, lit, 0.5) : brick;
        const pillar = Math.abs(((x + 60) % 120) - 60);
        const shade = pillar < 13 ? 0.02 + pillar * 0.02 : pillar < 17 ? 0.6 : 0.34;
        const torch = Math.max(0, 1 - Math.hypot((x % 120) - 60, (y - 52) * 1.1) / 62);
        put(x, y, mix(mix(pillar < 13 ? mix(wall, lit, 0.4) : c, dark, shade * (1 - torch * 0.7)), [255, 176, 88], torch * 0.35));
      }
    }
  }

  // The ground: every line is further away than the one below it.
  for (let y = horizon; y < H; y++) {
    const down = y - horizon + 7;
    const depth = 9000 / down;
    const size = 70 / down;
    // Far away the squares are smaller than a pixel, so they melt into one colour.
    const clear = Math.min(1, 0.34 / size);
    for (let x = 0; x < W; x++) {
      const across = (x - W / 2) * size * 0.72;
      // Turned a little, so it runs from the far left to the near right like the fighters do.
      const u = Math.floor(across * 0.94 + depth * 0.34 + 4096) % ground.w;
      const v = Math.floor(depth * 0.94 - across * 0.34 + 4096) % ground.h;
      const i = (v * ground.w + u) * 4;
      let c = mix(average, [ground.pixels[i], ground.pixels[i + 1], ground.pixels[i + 2]], clear);
      c = mix(c, haze, Math.max(0, 0.5 - (y - horizon) / 70));
      if (y < horizon + 2) c = mix(c, rgb(colours.accent), 0.35);
      // The near corners fall into shade, so the eye stays on the fighters.
      const edge = Math.max(0, Math.hypot((x - W / 2) / (W / 2), Math.max(0, y - 185) / 110) - 0.75);
      put(x, y, mix(c, around === 'open' ? [16, 28, 48] : dark, Math.min(0.5, edge * 0.7 + (around === 'open' ? 0 : 0.22))));
    }
  }
  return out;
}

/** Words for drawing one, so every background leaves room for the fighters. */
export const backdropWords = (subject: string) =>
  `${subject.trim().replace(/\.$/, '')}. A wide, empty background for a fantasy battle, seen from standing height. The far view fills the top 40 percent of the picture. Below it, open ground runs all the way to the bottom edge, clear and nearly flat, with nothing standing on it. `
  + 'Anything tall or special stands in the distance around the middle, whole and easy to see. The top corners and the bottom fifth stay simple. No people, no animals, no monsters, no words, no frame';
