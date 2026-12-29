import EasyStar from 'easystarjs';
import type { MovementClass, TileDef } from '../schemas/gameSchemas';
import { getTileMovementCost, type RuntimeTile } from './tiles';

export interface GridCoord {
  col: number;
  row: number;
}

export interface UnitOccupancy {
  col: number;
  row: number;
  faction: 'player' | 'enemy';
  id: string;
}

export function tileKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function getRuntimeTileAt(
  runtimeTiles: readonly RuntimeTile[],
  cols: number,
  col: number,
  row: number,
): RuntimeTile | undefined {
  return runtimeTiles[row * cols + col];
}

const DIRS: readonly GridCoord[] = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
];

/**
 * Pure Dijkstra flood-fill returning all tiles reachable within `mov`.
 * Allies can be passed through (not landed on); enemies block passage.
 */
export function getReachableTiles(
  cols: number,
  rows: number,
  runtimeTiles: readonly RuntimeTile[],
  tileRegistry: ReadonlyMap<string, TileDef>,
  start: GridCoord,
  mov: number,
  movementClass: MovementClass,
  occupants: readonly UnitOccupancy[],
  moverId: string,
  moverFaction: 'player' | 'enemy',
  includeAllyTiles = false,
): Map<string, number> {
  const enemySet = new Set<string>();
  const allySet = new Set<string>();

  for (const occ of occupants) {
    if (occ.id === moverId) continue;
    const key = tileKey(occ.col, occ.row);
    if (occ.faction === moverFaction) allySet.add(key);
    else enemySet.add(key);
  }

  const bestCost = new Map<string, number>();
  const queue: Array<{ col: number; row: number; cost: number }> = [
    { col: start.col, row: start.row, cost: 0 },
  ];
  bestCost.set(tileKey(start.col, start.row), 0);

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const curr = queue.shift()!;

    for (const d of DIRS) {
      const nc = curr.col + d.col;
      const nr = curr.row + d.row;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const key = tileKey(nc, nr);
      if (enemySet.has(key)) continue;

      const rt = getRuntimeTileAt(runtimeTiles, cols, nc, nr);
      const def = rt ? tileRegistry.get(rt.currentTileId) : undefined;
      if (!def) continue;

      const stepCost = getTileMovementCost(def, movementClass);
      if (stepCost === null) continue;

      const nextCost = curr.cost + stepCost;
      if (nextCost > mov) continue;

      const prev = bestCost.get(key);
      if (prev === undefined || nextCost < prev) {
        bestCost.set(key, nextCost);
        queue.push({ col: nc, row: nr, cost: nextCost });
      }
    }
  }

  // Remove tiles occupied by living allies from valid *stopping* tiles unless walking through
  if (!includeAllyTiles) {
    for (const allyKey of allySet) {
      bestCost.delete(allyKey);
    }
  }

  return bestCost;
}

/**
 * Finds shortest weighted path using easystarjs synchronously.
 */
export function findGridPath(
  cols: number,
  rows: number,
  runtimeTiles: readonly RuntimeTile[],
  tileRegistry: ReadonlyMap<string, TileDef>,
  from: GridCoord,
  to: GridCoord,
  movementClass: MovementClass,
  blockedKeys: ReadonlySet<string>,
): GridCoord[] {
  if (from.col === to.col && from.row === to.row) return [from];

  // Build integer cost grid: 0 = impassable, 1..9 = tile movement cost
  const grid: number[][] = [];
  const acceptableSet = new Set<number>();

  for (let r = 0; r < rows; r++) {
    const rowArr: number[] = [];
    for (let c = 0; c < cols; c++) {
      const key = tileKey(c, r);
      if (blockedKeys.has(key) && key !== tileKey(from.col, from.row) && key !== tileKey(to.col, to.row)) {
        rowArr.push(0);
        continue;
      }
      const rt = getRuntimeTileAt(runtimeTiles, cols, c, r);
      const def = rt ? tileRegistry.get(rt.currentTileId) : undefined;
      const cost = def ? getTileMovementCost(def, movementClass) : null;
      if (cost === null) {
        rowArr.push(0);
      } else {
        const intCost = Math.max(1, Math.round(cost));
        rowArr.push(intCost);
        acceptableSet.add(intCost);
      }
    }
    grid.push(rowArr);
  }

  const easystar = new EasyStar.js();
  easystar.setGrid(grid);
  easystar.setAcceptableTiles(Array.from(acceptableSet));
  for (const cost of acceptableSet) {
    easystar.setTileCost(cost, cost);
  }
  easystar.enableSync();

  let result: GridCoord[] = [from, to];
  easystar.findPath(from.col, from.row, to.col, to.row, (path) => {
    if (path && path.length > 0) {
      result = path.map((pt) => ({ col: pt.x, row: pt.y }));
    }
  });
  easystar.calculate();
  return result;
}
