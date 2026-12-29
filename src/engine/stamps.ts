import type { Stamp, TileDef } from '../schemas/gameSchemas';
import { EMPTY, layDown, standUp } from './layers';

interface Layers { ground: readonly string[]; tops: readonly string[]; roofs?: readonly string[] }
export interface Box { col: number; row: number; cols: number; rows: number }

/** The box between two squares, whichever way it was dragged. */
export const boxOf = (a: { col: number; row: number }, b: { col: number; row: number }): Box => ({
  col: Math.min(a.col, b.col), row: Math.min(a.row, b.row), cols: Math.abs(a.col - b.col) + 1, rows: Math.abs(a.row - b.row) + 1,
});

/** Copies part of a map: its ground and what stands on it. */
export const lift = (map: Layers, b: Box): Pick<Stamp, 'ground' | 'tops' | 'roofs'> => {
  const cut = (rows: readonly string[]) => rows.slice(b.row, b.row + b.rows).map((line) => line.slice(b.col, b.col + b.cols));
  const roofs = map.roofs && cut(map.roofs);
  return { ground: cut(map.ground), tops: cut(map.tops), ...(roofs?.some((line) => [...line].some((x) => x !== EMPTY)) ? { roofs } : {}) };
};

/** Puts a stamp on a map with its top left corner here. Whatever hangs over the edge is left out. */
export function press(map: Layers, stamp: Pick<Stamp, 'ground' | 'tops' | 'roofs'>, col: number, row: number): { ground: string[]; tops: string[]; roofs?: string[] } {
  const put = (rows: readonly string[], piece: readonly string[]) =>
    rows.map((line, r) => [...line].map((x, c) => piece[r - row]?.[c - col] ?? x).join(''));
  const bare = stamp.ground.map((line) => EMPTY.repeat(line.length));
  return { ground: put(map.ground, stamp.ground), tops: put(map.tops, stamp.tops), ...(map.roofs ? { roofs: put(map.roofs, stamp.roofs ?? bare) } : {}) };
}

/** Keeps stamps in step when a tile moves between the ground and what stands on it. */
export const restand = (s: Stamp, code: string, stands: boolean, tiles: readonly TileDef[], under?: string): Stamp =>
  [...s.ground, ...s.tops].some((r) => r.includes(code)) && code !== EMPTY ? { ...s, ...(stands ? standUp(s, code, tiles, under) : layDown(s, code)) } : s;
