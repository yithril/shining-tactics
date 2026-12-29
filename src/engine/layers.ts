import type { BattleMap, TileDef, TownMapDef, WorldMap } from '../schemas/gameSchemas';

/**
 * Maps have two layers. The ground fills every square; trees, rocks and pillars stand on top of it.
 * What stands on top decides whether a square can be crossed.
 */
type AnyMap = BattleMap | TownMapDef | WorldMap;
type Layers = { ground: readonly string[]; tops: readonly string[] };

/** A square with nothing standing on it. */
export const EMPTY = '.';
export const rowsOf = (m: AnyMap) => ('groundRows' in m ? m.groundRows : m.rowsData);
/** The top layer at full size, even for a map that has none yet. */
export const topsOf = (m: AnyMap): string[] => {
  const tops = 'topRows' in m ? m.topRows : undefined;
  return Array.from({ length: m.rows }, (_, r) => (tops?.[r] ?? '').slice(0, m.cols).padEnd(m.cols, EMPTY));
};
/** The roofs at full size, or nothing on maps that cannot have any. */
export const roofsOf = (m: AnyMap): string[] | undefined =>
  'groundRows' in m && m.kind === 'town' ? Array.from({ length: m.rows }, (_, r) => (m.roofRows?.[r] ?? '').slice(0, m.cols).padEnd(m.cols, EMPTY)) : undefined;
export function topAt(m: AnyMap, col: number, row: number): string | undefined {
  const code = 'topRows' in m ? m.topRows?.[row]?.[col] : undefined;
  return code && code !== EMPTY ? code : undefined;
}
/** The tile that counts on a square: what stands there, or else the ground. */
export const codeAt = (m: AnyMap, col: number, row: number): string | undefined => topAt(m, col, row) ?? rowsOf(m)[row]?.[col];

/** The ground closest to a square, out of those that pass. */
function groundNear(rows: readonly string[], col: number, row: number, ok: (code: string) => boolean): string | undefined {
  for (let d = 1; d < Math.max(rows.length, rows[0].length); d++) {
    const count = new Map<string, number>();
    for (let r = row - d; r <= row + d; r++) for (let c = col - d; c <= col + d; c++) {
      if (Math.max(Math.abs(r - row), Math.abs(c - col)) !== d) continue;
      const code = rows[r]?.[c];
      if (code && ok(code)) count.set(code, (count.get(code) ?? 0) + 1);
    }
    if (count.size) return [...count].sort((a, b) => b[1] - a[1])[0][0];
  }
  return undefined;
}

/** Lifts a tile off the ground layer onto the top one. `under` is the ground left behind, or the nearest when not given. */
export function standUp({ ground, tops }: Layers, code: string, tiles: readonly TileDef[], under?: string): { ground: string[]; tops: string[] } {
  const walk = new Set(tiles.filter((t) => !t.stands && t.code !== code && t.moveCosts.foot !== null).map((t) => t.code));
  const left = (c: number, r: number) => under ?? groundNear(ground, c, r, (x) => walk.has(x)) ?? [...walk][0] ?? 'G';
  return {
    ground: ground.map((line, r) => [...line].map((x, c) => (x === code ? left(c, r) : x)).join('')),
    tops: tops.map((line, r) => [...line].map((x, c) => (ground[r][c] === code && x === EMPTY ? code : x)).join('')),
  };
}

/** Puts a tile back into the ground layer. */
export function layDown({ ground, tops }: Layers, code: string): { ground: string[]; tops: string[] } {
  return {
    ground: ground.map((line, r) => [...line].map((x, c) => (tops[r][c] === code ? code : x)).join('')),
    tops: tops.map((line) => line.replaceAll(code, EMPTY)),
  };
}

// ---------- Tile sets ----------
export const OTHER_SET = 'Other';
export const setOf = (t: TileDef) => t.set || OTHER_SET;
/** Every tile set by name, with any that a map uses but that has no tiles yet. */
export const tileSets = (tiles: readonly TileDef[], maps: ReadonlyArray<{ tileSet?: string }> = []): string[] =>
  [...new Set([...tiles.map(setOf), ...maps.flatMap((m) => m.tileSet ?? [])])].sort((a, b) => Number(a === OTHER_SET) - Number(b === OTHER_SET) || a.localeCompare(b));
