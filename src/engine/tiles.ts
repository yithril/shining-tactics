import type {
  ElementType,
  HazardType,
  MovementClass,
  TileDef,
} from '../schemas/gameSchemas';

export interface RuntimeTile {
  col: number;
  row: number;
  baseTileId: string;
  currentTileId: string;
  remainingTurns: number | null;
  /** The ground beneath, when something stands on this square. Only for drawing. */
  underTileId?: string;
}

export interface RevertedTileEvent {
  col: number;
  row: number;
  fromTileId: string;
  toTileId: string;
  hazard: HazardType;
}

export function buildTileRegistry(defs: readonly TileDef[]): Map<string, TileDef> {
  return new Map(defs.map((def) => [def.id, def]));
}

export function buildTileRegistryByCode(defs: readonly TileDef[]): Map<string, TileDef> {
  return new Map(defs.map((def) => [def.code, def]));
}

export function getTileMovementCost(
  tileDef: TileDef,
  movementClass: MovementClass,
): number | null {
  // A swimmer walks on land and is at home in water.
  if (movementClass === 'swimmer') return tileDef.moveCosts.aquatic ?? tileDef.moveCosts.foot;
  return tileDef.moveCosts[movementClass];
}

/**
 * Pure terrain transform: returns a new RuntimeTile if the element reacts
 * with the current tile, otherwise returns the original tile reference.
 */
export function applyElementToTile(
  tile: RuntimeTile,
  element: ElementType,
  registry: ReadonlyMap<string, TileDef>,
  /** How long the spell makes it last, instead of what the tile says. */
  turns?: number,
): RuntimeTile {
  const currentDef = registry.get(tile.currentTileId);
  if (!currentDef) return tile;

  const change = currentDef.transforms[element];
  if (!change) return tile;

  return {
    ...tile,
    currentTileId: change.into,
    remainingTurns: turns ?? change.durationTurns,
  };
}

/**
 * Decrements temporary transformed tiles by 1 round and emits hazard info
 * for any tile that reverts back to its base terrain (e.g., water -> swept, pit -> instant_death).
 */
export function tickDynamicTiles(
  tiles: readonly RuntimeTile[],
  registry: ReadonlyMap<string, TileDef>,
): { nextTiles: RuntimeTile[]; reverted: RevertedTileEvent[] } {
  const nextTiles: RuntimeTile[] = [];
  const reverted: RevertedTileEvent[] = [];

  for (const tile of tiles) {
    if (tile.remainingTurns === null || tile.currentTileId === tile.baseTileId) {
      nextTiles.push(tile);
      continue;
    }

    const decremented = tile.remainingTurns - 1;
    if (decremented <= 0) {
      const baseDef = registry.get(tile.baseTileId);
      reverted.push({
        col: tile.col,
        row: tile.row,
        fromTileId: tile.currentTileId,
        toTileId: tile.baseTileId,
        hazard: baseDef?.revertHazard ?? 'none',
      });
      nextTiles.push({
        ...tile,
        currentTileId: tile.baseTileId,
        remainingTurns: null,
      });
    } else {
      nextTiles.push({ ...tile, remainingTurns: decremented });
    }
  }

  return { nextTiles, reverted };
}
