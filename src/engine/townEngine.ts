import { topAt } from './layers';
import type { CharacterDef, MapPortal, TileDef, TownMapDef, TownThing } from '../schemas/gameSchemas';
import { isOpen, type StoryState } from './storyEngine';

export type Facing = 'up' | 'down' | 'left' | 'right';

export interface LiveThing extends TownThing {
  hidden: boolean;
  opened: boolean;
}

export interface LivePortal extends MapPortal {
  locked: boolean;
}

export interface TownState {
  mapId: string;
  cols: number;
  rows: number;
  /** Tile id of each square, row by row. */
  /** The ground. */
  tileIds: string[][];
  /** What stands on it. */
  topIds: (string | undefined)[][];
  walkable: boolean[][];
  playerCol: number;
  playerRow: number;
  facing: Facing;
  things: LiveThing[];
  portals: LivePortal[];
}

export interface Square {
  col: number;
  row: number;
}

/** Someone from the cast looks the same on every map, so their pictures come from the cast. */
export function dressed<T extends Partial<TownThing>>(thing: T, characters: readonly CharacterDef[]): T {
  const c = thing.characterId ? characters.find((x) => x.id === thing.characterId) : undefined;
  return c ? { ...thing, name: c.name, assetId: c.assetId, portraitAssetId: c.portraitAssetId, color: c.spritePalette.primary, accent: c.spritePalette.accent } : thing;
}

const inside = (s: TownState, c: number, r: number) => c >= 0 && r >= 0 && c < s.cols && r < s.rows;

export function getPortalAt(state: TownState, col: number, row: number): LivePortal | undefined {
  return state.portals.find((p) => p.col === col && p.row === row);
}

/** A person, chest, crate, sign or object standing on a square (floor switches do not block). */
export function getSolidAt(state: TownState, col: number, row: number): LiveThing | undefined {
  return state.things.find((t) => !t.hidden && t.kind !== 'switch' && t.col === col && t.row === row);
}

export function getSwitchAt(state: TownState, col: number, row: number): LiveThing | undefined {
  return state.things.find((t) => !t.hidden && t.kind === 'switch' && t.col === col && t.row === row);
}

export function isSwitchPressed(state: TownState, sw: LiveThing): boolean {
  return getSolidAt(state, sw.col, sw.row)?.kind === 'crate';
}

export function isTownTileWalkable(state: TownState, col: number, row: number): boolean {
  if (!inside(state, col, row)) return false;
  return state.walkable[row][col] || Boolean(getPortalAt(state, col, row));
}

const isFree = (s: TownState, c: number, r: number) => isTownTileWalkable(s, c, r) && !getSolidAt(s, c, r);

/** Applies what the story has changed (moved stones, opened chests, unlocked doors) to a town. */
export function applyStoryToTown(state: TownState, map: TownMapDef, story: StoryState): TownState {
  const progress = story.things[map.id] ?? {};
  return {
    ...state,
    things: map.things.map((t) => {
      const p = progress[t.id] ?? {};
      const live = state.things.find((x) => x.id === t.id);
      return {
        ...t,
        col: p.col ?? (t.kind === 'crate' ? live?.col : undefined) ?? t.col,
        row: p.row ?? (t.kind === 'crate' ? live?.row : undefined) ?? t.row,
        hidden: p.hidden ?? t.startsHidden ?? false,
        opened: p.opened ?? false,
      };
    }),
    portals: map.portals.map((p) => ({ ...p, locked: !isOpen(p.unlockFlag, story.flags) })),
  };
}

/** Nearest square a person could stand on, so nobody ever arrives inside a wall. */
export function nearestFreeSquare(state: TownState, col: number, row: number): Square {
  for (let d = 0; d <= state.cols + state.rows; d++) {
    for (let r = row - d; r <= row + d; r++) {
      const rest = d - Math.abs(r - row);
      for (const c of rest ? [col - rest, col + rest] : [col]) {
        // Arriving on a door would send the player straight back out.
        if (inside(state, c, r) && isFree(state, c, r) && !getPortalAt(state, c, r)) return { col: c, row: r };
      }
    }
  }
  return { col, row };
}

export function createTownState(
  map: TownMapDef,
  tiles: readonly TileDef[],
  story: StoryState,
  arriveAt?: Square,
  facing: Facing = 'down',
): TownState {
  const byCode = new Map(tiles.map((t) => [t.code, t]));
  const grid = Array.from({ length: map.rows }, (_, r) =>
    Array.from({ length: map.cols }, (_, c) => byCode.get(map.groundRows[r]?.[c] ?? '') ?? tiles[0]),
  );
  const tops = grid.map((row, r) => row.map((_, c) => byCode.get(topAt(map, c, r) ?? '')));
  const base: TownState = {
    mapId: map.id,
    cols: map.cols,
    rows: map.rows,
    tileIds: grid.map((row) => row.map((t) => t.id)),
    topIds: tops.map((row) => row.map((t) => t?.id)),
    walkable: grid.map((row, r) => row.map((t, c) => (tops[r][c] ?? t).moveCosts.foot !== null)),
    playerCol: 0,
    playerRow: 0,
    facing,
    things: [],
    portals: [],
  };
  const state = applyStoryToTown(base, map, story);
  const at = arriveAt ?? map.start;
  const spot = nearestFreeSquare(state, at.col, at.row);
  return { ...state, playerCol: spot.col, playerRow: spot.row };
}

function facingFromDelta(dx: number, dy: number): Facing {
  if (dx > 0) return 'right';
  if (dx < 0) return 'left';
  if (dy > 0) return 'down';
  return 'up';
}

export function deltaFromFacing(facing: Facing): { dx: number; dy: number } {
  if (facing === 'right') return { dx: 1, dy: 0 };
  if (facing === 'left') return { dx: -1, dy: 0 };
  if (facing === 'down') return { dx: 0, dy: 1 };
  return { dx: 0, dy: -1 };
}

export interface TownMoveResult {
  state: TownState;
  moved: boolean;
  pushedCrateId?: string;
  /** Floor switch a crate was just pushed onto. */
  pressedSwitchId?: string;
  enteredPortal?: LivePortal;
  lockedPortal?: LivePortal;
}

/** One step of walking. Crates slide one square when the square behind them is clear. */
export function tryMoveOrPushInTown(state: TownState, dx: number, dy: number): TownMoveResult {
  const facing = facingFromDelta(dx, dy);
  const nc = state.playerCol + dx;
  const nr = state.playerRow + dy;
  const stay: TownMoveResult = { state: { ...state, facing }, moved: false };

  if (!isTownTileWalkable(state, nc, nr)) return stay;
  const portal = getPortalAt(state, nc, nr);
  if (portal?.locked) return { ...stay, lockedPortal: portal };

  const solid = getSolidAt(state, nc, nr);
  const moved: TownState = { ...state, facing, playerCol: nc, playerRow: nr };
  if (!solid) return { state: moved, moved: true, enteredPortal: portal };
  if (solid.kind !== 'crate') return stay;

  const bc = nc + dx;
  const br = nr + dy;
  if (!isFree(state, bc, br) || getPortalAt(state, bc, br)) return stay;
  moved.things = state.things.map((t) => (t.id === solid.id ? { ...t, col: bc, row: br } : t));
  return {
    state: moved,
    moved: true,
    pushedCrateId: solid.id,
    pressedSwitchId: getSwitchAt(state, bc, br)?.id,
  };
}

/** Where a thing goes when it moves aside: the first clear square next to it. */
export function findAsideSquare(state: TownState, thingId: string): Square | null {
  const t = state.things.find((x) => x.id === thingId);
  if (!t) return null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const c = t.col + dx;
    const r = t.row + dy;
    if (isFree(state, c, r) && !getPortalAt(state, c, r) && !(c === state.playerCol && r === state.playerRow)) {
      return { col: c, row: r };
    }
  }
  return null;
}
