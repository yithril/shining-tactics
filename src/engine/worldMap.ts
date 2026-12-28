import type { MapPortal, WorldMap } from '../schemas/gameSchemas';

export interface WorldMapState {
  map: WorldMap;
  playerCol: number;
  playerRow: number;
  unlockedFlags: string[];
}

export function createWorldMapState(
  worldMap: WorldMap,
  unlockedFlags: readonly string[] = [],
  startCol = 3,
  startRow = 5,
): WorldMapState {
  return {
    map: worldMap,
    playerCol: startCol,
    playerRow: startRow,
    unlockedFlags: [...unlockedFlags],
  };
}

export function isPortalUnlocked(portal: MapPortal, unlockedFlags: readonly string[]): boolean {
  if (!portal.unlockFlag) return true;
  return unlockedFlags.includes(portal.unlockFlag);
}

export function isWorldTileWalkable(state: WorldMapState, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= state.map.cols || row >= state.map.rows) return false;
  const ch = state.map.rowsData[row]?.[col] ?? 'W';
  return ch === 'G' || ch === 'R' || ch === 'B';
}

export function getWorldPortalAt(state: WorldMapState, col: number, row: number): MapPortal | undefined {
  return state.map.portals.find((p) => p.col === col && p.row === row);
}

export interface WorldMoveResult {
  state: WorldMapState;
  moved: boolean;
  enteredPortal?: MapPortal;
  blockedReason?: string;
}

export function tryMoveOnWorldMap(state: WorldMapState, dx: number, dy: number): WorldMoveResult {
  const nc = state.playerCol + dx;
  const nr = state.playerRow + dy;
  if (!isWorldTileWalkable(state, nc, nr)) {
    return { state, moved: false };
  }

  const portal = getWorldPortalAt(state, nc, nr);
  if (portal && !isPortalUnlocked(portal, state.unlockedFlags)) {
    return {
      state: { ...state, playerCol: nc, playerRow: nr },
      moved: true,
      blockedReason: `The way to ${portal.label} is closed.`,
    };
  }

  return {
    state: { ...state, playerCol: nc, playerRow: nr },
    moved: true,
    enteredPortal: portal,
  };
}

export function canFastTravelTo(state: WorldMapState, targetMapId: string): boolean {
  const portal = state.map.portals.find((p) => p.targetMapId === targetMapId);
  if (!portal || !portal.fastTravelEnabled) return false;
  return isPortalUnlocked(portal, state.unlockedFlags);
}

export function fastTravelTo(
  state: WorldMapState,
  targetMapId: string,
): { state: WorldMapState; ok: boolean; portal?: MapPortal; message: string } {
  const portal = state.map.portals.find((p) => p.targetMapId === targetMapId);
  if (!portal) {
    return { state, ok: false, message: `Unknown destination: ${targetMapId}.` };
  }
  if (!portal.fastTravelEnabled) {
    return { state, ok: false, message: `Fast travel disabled for ${portal.label}.` };
  }
  if (!isPortalUnlocked(portal, state.unlockedFlags)) {
    return {
      state,
      ok: false,
      message: `The way to ${portal.label} is closed.`,
    };
  }
  return {
    state: { ...state, playerCol: portal.col, playerRow: portal.row },
    ok: true,
    portal,
    message: `Fast-traveled to ${portal.label}!`,
  };
}
