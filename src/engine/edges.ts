import type { TileDef } from '../schemas/gameSchemas';

/**
 * Edges that draw themselves. Where two grounds meet, the higher one (grass) grows a little
 * over the lower one (a path, then water), so painted squares get soft, rounded banks.
 */

/** Which sides of a square the higher ground is on. */
const SIDES: Array<[bit: number, dc: number, dr: number]> = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]];
const CORNERS: Array<[bit: number, dc: number, dr: number, beside: number]> = [[16, 1, -1, 1 | 2], [32, 1, 1, 2 | 4], [64, -1, 1, 4 | 8], [128, -1, -1, 8 | 1]];

export interface Edge { code: string; bits: number }

type Rank = ReadonlyMap<string, number>;
export const edgeRanks = (tiles: readonly TileDef[]): Rank => new Map(tiles.flatMap((t) => (t.edge ? [[t.code, t.edge] as const] : [])));

/** The grounds that grow over one square, lowest first. */
export function edgesAt(rows: readonly string[], ranks: Rank, col: number, row: number): Edge[] {
  const own = ranks.get(rows[row]?.[col] ?? '');
  if (!own || own === 3) return [];
  const higher = (dc: number, dr: number) => {
    const code = rows[row + dr]?.[col + dc];
    return code && (ranks.get(code) ?? 0) > own ? code : undefined;
  };
  const found = new Map<string, number>();
  const add = (code: string, bit: number) => found.set(code, (found.get(code) ?? 0) | bit);
  let sides = 0;
  for (const [bit, dc, dr] of SIDES) {
    const code = higher(dc, dr);
    if (code) { add(code, bit); sides |= bit; }
  }
  for (const [bit, dc, dr, beside] of CORNERS) {
    const code = higher(dc, dr);
    if (code && !(sides & beside)) add(code, bit);
  }
  return [...found].map(([code, bits]) => ({ code, bits })).sort((a, b) => ranks.get(a.code)! - ranks.get(b.code)!);
}

/** What a tile's name says about its edges. Floors and walls stay straight. */
export function guessEdge(name: string): TileDef['edge'] {
  if (/\b(floor|wall|roof|bridge|door|stairs|carpet)\b/i.test(name)) return undefined;
  if (/\b(water|river|lake|sea|ocean|pond|lava|swamp|ice|pit|hole)\b/i.test(name)) return 1;
  if (/\b(path|road|sand|dirt|mud|gravel|cobble\w*|trail|beach)\b/i.test(name)) return 2;
  if (/\b(grass|snow|moss|meadow|wildflowers|leaves|clover)\b/i.test(name)) return 3;
  return undefined;
}

export const [CLEAR, GROUND, LINE, SHADE] = [0, 1, 2, 3];

/** What each pixel of a square becomes. The wavy line matches up from one square to the next. */
export function edgeMask(bits: number, size: number): Uint8Array {
  const unit = size / 32;
  const band = 4 * unit;
  const round = 9 * unit;
  const wave = (t: number) => unit * (Math.sin((t / size) * Math.PI * 2) * 0.8 + Math.sin((t / size) * Math.PI * 6) * 0.6);
  const has = (bit: number) => (bits & bit) !== 0;
  const covered = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return true;
    // How far inside the lower ground this pixel is, from each side that has higher ground.
    const n = has(1) ? y - band - wave(x) : Infinity;
    const s = has(4) ? size - 1 - y - band - wave(x) : Infinity;
    const w = has(8) ? x - band - wave(y) : Infinity;
    const e = has(2) ? size - 1 - x - band - wave(y) : Infinity;
    if (Math.min(n, s, w, e) < 0) return true;
    for (const [a, b] of [[n, e], [e, s], [s, w], [w, n]]) if (a < round && b < round && Math.hypot(round - a, round - b) > round) return true;
    const near = (bit: number, cx: number, cy: number) => has(bit) && Math.hypot(x - cx, y - cy) < band + unit;
    return near(16, size - 1, 0) || near(32, size - 1, size - 1) || near(64, 0, size - 1) || near(128, 0, 0);
  };
  const out = new Uint8Array(size * size);
  const step = Math.max(1, Math.round(unit));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = Math.floor(x / step) * step;
    const py = Math.floor(y / step) * step;
    if (covered(px, py)) out[y * size + x] = GROUND;
  }
  // A dark line along the bank, and a thin shade on the lower ground beside it.
  const ground = out.slice();
  const at = (x: number, y: number, by: number) => {
    const inside = (a: number, b: number) => a >= 0 && b >= 0 && a < size && b < size;
    return [[by, 0], [-by, 0], [0, by], [0, -by]].map(([dx, dy]) => (inside(x + dx, y + dy) ? ground[(y + dy) * size + x + dx] : null));
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    if (ground[i] === GROUND && at(x, y, step).includes(CLEAR)) out[i] = LINE;
    else if (ground[i] === CLEAR && at(x, y, step * 2).includes(GROUND)) out[i] = SHADE;
  }
  return out;
}

/** Turns a mask and the higher ground's picture into the see-through picture that goes on top. */
export function paintEdge(mask: Uint8Array, over: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(mask.length * 4);
  mask.forEach((m, i) => {
    const p = i * 4;
    if (m === GROUND) out.set(over.subarray(p, p + 4), p);
    else if (m === LINE) { for (let k = 0; k < 3; k++) out[p + k] = over[p + k] * 0.55; out[p + 3] = 255; }
    else if (m === SHADE) out[p + 3] = 70;
  });
  return out;
}
