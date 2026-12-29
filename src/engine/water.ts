import type { MovementClass, TileDef } from '../schemas/gameSchemas';
import { tileKey, type GridCoord } from './pathfinding';
import { getTileMovementCost } from './tiles';

/** How many squares someone who fell in can manage in one turn, climbing out included. */
export const PADDLE = 2;

export const holds = (tile: TileDef | undefined, mv: MovementClass) => Boolean(tile && getTileMovementCost(tile, mv) !== null);
/** Water they cannot walk on or swim in. */
export const isDeep = (tile: TileDef | undefined, mv: MovementClass) => tile?.revertHazard === 'swept' && !holds(tile, mv);

/**
 * Where someone in the water can get to this turn, each with the way there.
 * Climbing onto land ends it, so nobody runs on from the shore.
 */
export function paddleFrom(from: GridCoord, mv: MovementClass, tileAt: (col: number, row: number) => TileDef | undefined, taken: (col: number, row: number) => boolean): Map<string, GridCoord[]> {
  const ways = new Map<string, GridCoord[]>([[tileKey(from.col, from.row), [from]]]);
  const todo = [[from]];
  for (const way of todo) {
    const at = way[way.length - 1];
    if (way.length > PADDLE || (way.length > 1 && !isDeep(tileAt(at.col, at.row), mv))) continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { col: at.col + dc, row: at.row + dr };
      const key = tileKey(next.col, next.row);
      const tile = tileAt(next.col, next.row);
      if (ways.has(key) || taken(next.col, next.row) || !(holds(tile, mv) || isDeep(tile, mv))) continue;
      ways.set(key, [...way, next]);
      todo.push([...way, next]);
    }
  }
  return ways;
}
