import type { TileDef } from '../schemas/gameSchemas';
import { EMPTY } from './layers';

/**
 * Houses are part of the map: the room lies under its own roof, and the roof lifts when the player walks in.
 * Roofs, doors, windows and chimneys sit on a third layer above everything else.
 * The game and the Workbench both draw from what is worked out here.
 */
type Rows = readonly string[];
export interface Drawn { code: string; piece: Piece }
/** Which part of a joining tile's picture: across and down, 0 to 2. */
export interface Piece { x: number; y: number }
export interface Cover { col: number; row: number; draw: Drawn[] }
export interface Houses {
  /** Every roof with everything that lifts with it. */
  roofs: Cover[][];
  /** Windows and signs on outside walls. They stay. */
  fixed: Cover[];
  /** Where a room ends at the left or right, so its side wall shows once the roof is gone. */
  sides: Array<{ col: number; row: number; right: boolean }>;
}

const at = (rows: Rows | undefined, c: number, r: number): string | undefined => {
  const code = rows?.[r]?.[c];
  return code && code !== EMPTY ? code : undefined;
};

/** Which piece of itself a joining tile shows: a corner, an edge or the middle. */
export function pieceAt(joins: NonNullable<TileDef['joins']>, same: (dc: number, dr: number) => boolean): Piece {
  const along = (before: boolean, after: boolean) => (before === after ? 1 : before ? 2 : 0);
  return { x: along(same(-1, 0), same(1, 0)), y: joins === 'block' ? along(same(0, -1), same(0, 1)) : 0 };
}

export function readHouses(tops: Rows, roofs: Rows | undefined, tiles: readonly TileDef[]): Houses {
  const out: Houses = { roofs: [], fixed: [], sides: [] };
  if (!roofs?.some((line) => [...line].some((x) => x !== EMPTY))) return out;
  const byCode = new Map(tiles.map((t) => [t.code, t]));
  const joined = (code?: string) => Boolean(code && byCode.get(code)?.joins);
  /** What a square is roofed with. A chimney sits on the roof beside it. */
  const roofed = (c: number, r: number) => {
    const own = at(roofs, c, r);
    if (!own || joined(own)) return own;
    return [at(roofs, c - 1, r), at(roofs, c + 1, r)].find(joined);
  };
  const wall = (c: number, r: number) => { const top = at(tops, c, r); return joined(top) && byCode.get(top!)!.moveCosts.foot === null ? top : undefined; };
  const done = new Set<string>();
  const draw = (c: number, r: number): Cover => {
    const own = at(roofs, c, r)!;
    const under = roofed(c, r);
    const layers: Drawn[] = [];
    if (under) layers.push({ code: under, piece: pieceAt(byCode.get(under)!.joins!, (dc, dr) => roofed(c + dc, r + dr) === under) });
    else if (!wall(c, r)) {
      // A door is set into the wall beside it.
      const beside = wall(c - 1, r) ?? wall(c + 1, r);
      if (beside) layers.push({ code: beside, piece: { x: 1, y: 0 } });
    }
    if (own !== under) layers.push({ code: own, piece: { x: 0, y: 0 } });
    return { col: c, row: r, draw: layers };
  };
  roofs.forEach((line, r) => [...line].forEach((code, c) => {
    if (code === EMPTY || !byCode.has(code) || done.has(`${c},${r}`)) return;
    if (!roofed(c, r) && wall(c, r)) { out.fixed.push(draw(c, r)); return; }
    const group: Cover[] = [];
    const todo = [[c, r]];
    while (todo.length) {
      const [x, y] = todo.pop()!;
      if (done.has(`${x},${y}`) || !at(roofs, x, y) || (!roofed(x, y) && wall(x, y))) continue;
      done.add(`${x},${y}`);
      group.push(draw(x, y));
      if (roofed(x, y)) for (const right of [false, true]) if (!roofed(x + (right ? 1 : -1), y)) out.sides.push({ col: x, row: y, right });
      todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    out.roofs.push(group.sort((a, b) => a.row - b.row || a.col - b.col));
  }));
  return out;
}

/** The piece a joining tile shows on the ground or on top of it. Walls carry on behind a door. */
export function joinedPiece(rows: Rows, c: number, r: number, def: TileDef, roofs?: Rows): Piece {
  const door = (x: number, y: number) => def.moveCosts.foot === null && Boolean(at(roofs, x, y)) && !at(rows, x, y);
  return pieceAt(def.joins!, (dc, dr) => at(rows, c + dc, r + dr) === def.code || (dr === 0 && door(c + dc, r)));
}

/** A few looks for the same piece, so a big roof does not repeat itself. The same square always gets the same one. */
export const lookFor = (c: number, r: number, looks: number) => Math.abs(c * 7 + r * 13 + ((c * r) % 5)) % Math.max(1, looks);

/** Roofs keep people in and out: a house is only entered through its door. */
export function roofBetween(roofs: Rows | undefined, tiles: readonly TileDef[], from: { col: number; row: number }, to: { col: number; row: number }): boolean {
  const closed = (p: { col: number; row: number }) => { const code = at(roofs, p.col, p.row); return Boolean(code && tiles.find((t) => t.code === code)?.joins); };
  const open = (p: { col: number; row: number }) => !at(roofs, p.col, p.row);
  return (closed(from) && open(to)) || (open(from) && closed(to));
}
