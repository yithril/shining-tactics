import type { TileDef } from '../schemas/gameSchemas';
import { edgeRanks } from './edges';
import { EMPTY } from './layers';

/**
 * Draws the ground of a whole map, with banks and roads that curve instead of following the squares,
 * and works out where the trees of a forest stand. The game and the Workbench both use this.
 * Which square is what never changes: only the picture is rounded.
 */

/** Pixels along one side of a square, and how many of them share one step of the drawing. */
export const SQUARE = 64;
const DOT = 2;
const N = SQUARE / DOT;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const dice = (x: number, y: number, seed: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
/** Slow, wandering heights, about -1 to 1. The same place always gets the same one. */
function wander(x: number, y: number, size: number, seed: number) {
  const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [ease(x / size - i), ease(y / size - j)];
  const top = dice(i, j, seed) * (1 - u) + dice(i + 1, j, seed) * u;
  const low = dice(i, j + 1, seed) * (1 - u) + dice(i + 1, j + 1, seed) * u;
  return (top * (1 - v) + low * v) * 2 - 1;
}

/** A map of squares, smoothed. `soft` is how far each square reaches into the next. */
function smooth(on: (c: number, r: number) => number, cols: number, rows: number, soft: number): Float32Array {
  // How much each square counts for a point, from -2 to 2 squares away.
  const bell = (z: number) => 1 / (1 + Math.exp(-1.702 * z));
  const weights = Array.from({ length: N }, (_, i) => {
    const at = (i + 0.5) / N;
    const w = [-2, -1, 0, 1, 2].map((d) => bell((d + 1 - at) / soft) - bell((d - at) / soft));
    const sum = w.reduce((a, b) => a + b, 0);
    return w.map((x) => x / sum);
  });
  const [W, H] = [cols * N, rows * N];
  const wide = new Float32Array(W * rows);
  for (let r = 0; r < rows; r++) for (let x = 0; x < W; x++) {
    const c = Math.floor(x / N);
    for (let d = -2; d <= 2; d++) wide[r * W + x] += weights[x % N][d + 2] * on(clamp(c + d, 0, cols - 1), r);
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const r = Math.floor(y / N);
    for (let d = -2; d <= 2; d++) {
      const from = clamp(r + d, 0, rows - 1) * W;
      const k = weights[y % N][d + 2];
      for (let x = 0; x < W; x++) out[y * W + x] += k * wide[from + x];
    }
  }
  return out;
}

export interface Ground {
  /** The tile to lay under each square. Everything else is in the picture on top. */
  base: string[];
  w: number;
  h: number;
  /** See-through wherever the tile below should show, so it can still move. */
  data: Uint8ClampedArray<ArrayBuffer>;
}

/** `pixels` gives each tile's picture as SQUARE by SQUARE dots. Null when nothing on this map has soft edges. */
export function paintGround(rows: readonly string[], tops: readonly string[], tiles: readonly TileDef[], pixels: (code: string) => ArrayLike<number> | undefined): Ground | null {
  const byCode = new Map(tiles.map((t) => [t.code, t]));
  const ranks = edgeRanks(tiles);
  const [H, W] = [rows.length, rows[0]?.length ?? 0];
  const rankOf = (c: number, r: number) => ranks.get(rows[r]?.[c] ?? '') ?? 0;
  const topOf = (c: number, r: number) => { const t = tops[r]?.[c]; return t && t !== EMPTY ? byCode.get(t) : undefined; };
  const forest = (c: number, r: number) => Boolean(topOf(c, r)?.forest);
  const soft = [...new Set(rows.join(''))].filter((x) => ranks.has(x));
  const wooded = rows.some((_, r) => Array.from({ length: W }).some((_x, c) => forest(c, r)));
  if (!soft.length || (soft.length < 2 && !wooded)) return null;

  // Floors and walls keep straight edges. For the curves beside them they count as whatever is around them.
  const filled = rows.map((_, r) => Array.from({ length: W }, (_x, c) => {
    if (rankOf(c, r)) return rankOf(c, r);
    const near = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dc, dr]) => rankOf(c + dc, r + dr)).filter(Boolean);
    return near.sort((a, b) => near.filter((x) => x === b).length - near.filter((x) => x === a).length)[0] ?? 3;
  }));
  const water = smooth((c, r) => Number(filled[r][c] === 1), W, H, 0.4);
  const road = smooth((c, r) => Number(filled[r][c] === 2), W, H, 0.27);
  const grass = smooth((c, r) => Number(filled[r][c] === 3), W, H, 0.27);
  const shade = wooded ? smooth((c, r) => Number(forest(c, r)), W, H, 0.3) : null;

  // Where a bridge meets the land, both stay exactly in their squares, so nobody steps off it into a gap.
  const bridge = (c: number, r: number) => rankOf(c, r) === 1 && byCode.get(rows[r][c])?.moveCosts.foot === null && Boolean(topOf(c, r) && topOf(c, r)!.moveCosts.foot !== null);
  const exact = (c: number, r: number) => bridge(c, r) || (rankOf(c, r) > 1 && (bridge(c - 1, r) || bridge(c + 1, r)));

  const [w, h] = [W * N, H * N];
  const kind = new Uint8Array(w * h);
  const code: string[] = Array.from({ length: w * h });
  const base: string[] = [];
  for (let r = 0; r < H; r++) {
    let line = '';
    for (let c = 0; c < W; c++) {
      const own = rows[r][c];
      const rank = rankOf(c, r);
      let lowest = { rank: rank || 9, code: own };
      const pinned = exact(c, r);
      const near = new Map<string, string>();
      for (let y = r * N; y < (r + 1) * N; y++) for (let x = c * N; x < (c + 1) * N; x++) {
        const i = y * w + x;
        let is = rank;
        if (rank && !pinned) {
          const wob = wander(x, y, 15, 1) * 0.075 + wander(x, y, 5, 2) * 0.025;
          is = water[i] + wob > 0.5 ? 1 : road[i] - grass[i] + wander(x, y, 13, 3) * 0.11 + wander(x, y, 4, 4) * 0.05 > 0 ? 2 : 3;
        }
        let here = own;
        if (is !== rank) {
          // The closest square with that kind of ground lends its picture.
          const [fx, fy] = [x / N - c - 0.5, y / N - r - 0.5];
          const [sx, sy] = [fx < 0 ? -1 : 1, fy < 0 ? -1 : 1];
          const key = `${is}${sx}${sy}${Math.abs(fx) > Math.abs(fy)}`;
          let found = near.get(key);
          if (found === undefined) {
            const first = Math.abs(fx) > Math.abs(fy) ? [[sx, 0], [0, sy]] : [[0, sy], [sx, 0]];
            const spot = [...first, [sx, sy], [-sx, 0], [0, -sy], [sx, -sy], [-sx, sy], [-sx, -sy]].find(([dc, dr]) => rankOf(c + dc, r + dr) === is);
            found = spot ? rows[r + spot[1]][c + spot[0]] : '';
            near.set(key, found);
          }
          if (found) here = found;
          else is = rank;
        }
        kind[i] = is;
        code[i] = here;
        if (is && is < lowest.rank) lowest = { rank: is, code: here };
      }
      line += lowest.code;
    }
    base.push(line);
  }

  const data = new Uint8ClampedArray(w * h * DOT * DOT * 4);
  const wide = w * DOT;
  const at = (x: number, y: number) => kind[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  const beside = (x: number, y: number, by: number, ok: (k: number) => boolean) => ok(at(x - by, y)) || ok(at(x + by, y)) || ok(at(x, y - by)) || ok(at(x, y + by));
  const land = (k: number) => k > 1;
  const flowing = new Set(tiles.filter((t) => t.motion === 'water').map((t) => t.code));
  const paint = (x: number, y: number, rgb: readonly number[], a: number) => {
    for (let dy = 0; dy < DOT; dy++) for (let dx = 0; dx < DOT; dx++) {
      const p = ((y * DOT + dy) * wide + x * DOT + dx) * 4;
      const under = data[p + 3] / 255;
      const all = a + under * (1 - a);
      if (all) for (let k = 0; k < 3; k++) data[p + k] = (rgb[k] * a + data[p + k] * under * (1 - a)) / all;
      data[p + 3] = all * 255;
    }
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const [c, r] = [Math.floor(x / N), Math.floor(y / N)];
    const is = kind[i];
    if (!is) continue;
    if (code[i] !== base[r][c]) {
      const px = pixels(code[i]);
      if (px) for (let dy = 0; dy < DOT; dy++) for (let dx = 0; dx < DOT; dx++) {
        const from = (((y * DOT + dy) % SQUARE) * SQUARE + ((x * DOT + dx) % SQUARE)) * 4;
        const to = ((y * DOT + dy) * wide + x * DOT + dx) * 4;
        for (let k = 0; k < 4; k++) data[to + k] = px[from + k];
      }
    }
    if (is === 1) {
      // The upper bank is seen from the front, as earth. Then a dark line, and foam where the water touches it.
      let bank = 0;
      for (let k = 1; k <= 7 && !bank; k++) if (y - k >= 0 && land(at(x, y - k)) && !topOf(c, Math.floor((y - k) / N))?.moveCosts.foot) bank = k;
      const wet = flowing.has(code[i]);
      if (bank && bank < 7) paint(x, y, wander(x, y, 4, 5) > 0 ? [109, 76, 47] : [84, 58, 36], 1);
      else if (bank) paint(x, y, [14, 44, 110], wet ? 1 : 0.35);
      else if (beside(x, y, 1, land)) paint(x, y, wet ? [143, 205, 250] : [6, 11, 30], wet ? 1 : 0.3);
      else if (wet && !beside(x, y, 9, land) && !beside(x, y, 6, land)) paint(x, y, [6, 18, 70], 0.2);
      continue;
    }
    if (is === 3) {
      if (beside(x, y, 1, (k) => k === 1 || k === 2)) paint(x, y, [10, 30, 22], 0.42);
      // Lighter and darker meadows.
      const glow = Math.round(wander(x, y, 70, 6) * 2.4) / 2.4;
      if (glow > 0) paint(x, y, [214, 255, 150], glow * 0.1);
      else if (glow < 0) paint(x, y, [0, 24, 30], -glow * 0.14);
    } else if (beside(x, y, 1, (k) => k === 3)) paint(x, y, [40, 22, 8], 0.45);
    else if (beside(x, y, 2, (k) => k === 3) || beside(x, y, 1, (k) => k === 1)) paint(x, y, [40, 22, 8], 0.18);
    if (shade) {
      const dark = shade[i] + wander(x, y, 14, 7) * 0.14 + wander(x, y, 4, 8) * 0.08;
      if (dark > 0.38) paint(x, y, [9, 38, 26], dark > 0.62 ? 0.46 : 0.25);
    }
  }
  return { base, w: wide, h: h * DOT, data };
}

/** One thing standing on the map. x and y are where it touches the ground, in squares. */
export interface Standing { code: string; x: number; y: number; size: number; flip: boolean; light: number }

/** Everything that stands on the ground, from the back to the front. Trees of a forest get their own size and spot, and smaller ones between them. */
export function standingOn(tops: readonly string[], tiles: readonly TileDef[]): Standing[] {
  const byCode = new Map(tiles.map((t) => [t.code, t]));
  const [H, W] = [tops.length, tops[0]?.length ?? 0];
  // The forest goes on past the edge of the map.
  const tree = (c: number, r: number) => c < 0 || r < 0 || c >= W || r >= H || Boolean(byCode.get(tops[r][c])?.forest);
  const out: Standing[] = [];
  tops.forEach((line, r) => [...line].forEach((code, c) => {
    if (code === EMPTY || !byCode.has(code)) return;
    if (!byCode.get(code)!.forest) { out.push({ code, x: c + 0.5, y: r + 1, size: 1, flip: false, light: 1 }); return; }
    const luck = (n: number) => dice(c, r, 20 + n);
    const off = (n: number, by: number) => (luck(n) * 2 - 1) * by;
    const add = (n: number, x: number, y: number, size: number, light: number) => out.push({ code, x, y, size, flip: luck(n) < 0.5, light: Math.min(1, light) });
    let around = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && tree(c + dc, r + dr)) around++;
    add(0, c + 0.5 + off(1, 0.14), r + 0.87 + off(2, 0.1), 0.92 + 0.075 * around + off(3, 0.13), 1.04 - 0.022 * around + off(4, 0.05));
    if (c + 1 < W && tree(c + 1, r)) add(5, c + 1 + off(6, 0.15), r + 0.54 + off(7, 0.15), 0.85 + 0.055 * around + off(8, 0.15), 0.8 + off(9, 0.06));
    // Young ones at the edge.
    if (around < 7 && luck(10) < 0.6) add(11, c + 0.5 + (luck(12) < 0.5 ? -0.33 : 0.32), r + 0.95, 0.5 + off(13, 0.1), 1);
    if (r === H - 1) add(14, c + 0.5 + off(15, 0.2), r + 1.5, 1.3 + off(16, 0.2), 0.95);
  }));
  return out.sort((a, b) => a.y - b.y);
}
