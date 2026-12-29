import { roofBetween } from './houses';
import { EMPTY, roofsOf, topAt } from './layers';
import type { CharacterDef, MapPortal, TileDef, TownMapDef, TownThing } from '../schemas/gameSchemas';
import { isOpen, type StoryState } from './storyEngine';

export type Facing = 'up' | 'down' | 'left' | 'right';

export interface LiveThing extends TownThing {
  hidden: boolean;
  opened: boolean;
  asleep: boolean;
  /** The middle of where they wander. */
  home: Square;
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
  /** Roofs, doors and windows, and the tiles they are made of. */
  roofRows?: string[];
  roofTiles?: readonly TileDef[];
  /** Counters: squares to talk across. */
  talkOver?: boolean[][];
  playerCol: number;
  playerRow: number;
  facing: Facing;
  things: LiveThing[];
  portals: LivePortal[];
  /** HQ: where the Force and everyone else stand. */
  lineup?: Square[];
  lounge?: RestingPlace[];
}

export type RestingPlace = NonNullable<TownMapDef['lounge']>[number] & { hidden?: boolean };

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
  return state.things.find((t) => !t.hidden && !t.flat && t.kind !== 'switch' && t.col === col && t.row === row);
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

/** Whether a wall of a house is between two squares. The way in is the door. */
export const walledOff = (s: TownState, from: Square, to: Square) => Boolean(s.roofRows && s.roofTiles && roofBetween(s.roofRows, s.roofTiles, from, to));

/** The open square in the front wall of a house. Nobody should stand still in it. */
const isDoorway = (s: TownState, c: number, r: number) => { const code = s.roofRows?.[r]?.[c]; return Boolean(code && code !== EMPTY && s.walkable[r]?.[c] && !s.roofTiles?.find((t) => t.code === code)?.joins); };

/** Who the player speaks to or looks at: whatever is in front, or whoever stands behind a counter. Never through a wall. */
export function getFacedThing(s: TownState, dx: number, dy: number): LiveThing | undefined {
  const me = { col: s.playerCol, row: s.playerRow };
  const front = { col: me.col + dx, row: me.row + dy };
  if (walledOff(s, me, front)) return undefined;
  const there = getSolidAt(s, front.col, front.row) ?? getSwitchAt(s, front.col, front.row);
  if (there || !s.talkOver?.[front.row]?.[front.col]) return there;
  const behind = getSolidAt(s, front.col + dx, front.row + dy);
  return behind?.kind === 'person' ? behind : undefined;
}

const isFree = (s: TownState, c: number, r: number) => isTownTileWalkable(s, c, r) && !getSolidAt(s, c, r);

/** Whether something is out of sight before any scene has moved it. */
const awayAtFirst = (t: TownThing, flags: readonly string[]) =>
  Boolean(t.goesWhen && flags.includes(t.goesWhen)) || (t.showsWhen ? !flags.includes(t.showsWhen) : Boolean(t.startsHidden));

/** Applies what the story has changed (moved stones, opened chests, unlocked doors) to a town. */
export function applyStoryToTown(state: TownState, map: TownMapDef, story: StoryState): TownState {
  const progress = story.things[map.id] ?? {};
  return {
    ...state,
    things: map.things.map((t) => {
      const p = progress[t.id] ?? {};
      const live = state.things.find((x) => x.id === t.id);
      const home = { col: p.col ?? t.col, row: p.row ?? t.row };
      // Someone out for a stroll stays where they are, unless a scene gave them a new place.
      const strolling = t.wander && live && live.home.col === home.col && live.home.row === home.row;
      const at = strolling ? live : t.kind === 'crate' && live ? { col: p.col ?? live.col, row: p.row ?? live.row } : home;
      return {
        ...t,
        home,
        col: at.col,
        row: at.row,
        hidden: p.hidden ?? awayAtFirst(t, story.flags),
        opened: p.opened ?? false,
        asleep: p.asleep ?? t.asleep ?? false,
      };
    }),
    portals: map.portals.map((p) => ({ ...p, locked: !isOpen(p.unlockFlag, story.flags) })),
    lounge: map.lounge?.map((s) => ({ ...s, hidden: Boolean(s.when && !story.flags.includes(s.when)) })),
  };
}

/** Nearest square a person could stand on, so nobody ever arrives inside a wall. */
/** Where everyone who is not in the Force spends their time. A corner made during the story beats their first place, and stays empty without them. */
export function restingPlaces(all: readonly RestingPlace[], heroIds: readonly string[]): Map<string, RestingPlace> {
  const lounge = all.filter((s) => !s.hidden);
  const own = new Map<string, RestingPlace>();
  for (const id of heroIds) {
    const spots = lounge.filter((s) => s.heroId === id);
    const spot = spots.find((s) => s.when) ?? spots[0];
    if (spot) own.set(id, spot);
  }
  const taken = new Set(own.values());
  const shared = lounge.filter((s) => !s.when && !taken.has(s));
  const rest = shared.length ? shared : lounge;
  let next = 0;
  return new Map(heroIds.flatMap((id) => {
    const spot = own.get(id) ?? rest[next++ % rest.length];
    return spot ? [[id, spot] as const] : [];
  }));
}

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
    talkOver: tops.map((row) => row.map((t) => Boolean(t?.talkOver))),
    ...(map.roofRows ? { roofRows: roofsOf(map), roofTiles: tiles } : {}),
    playerCol: 0,
    playerRow: 0,
    facing,
    things: [],
    portals: [],
    lineup: map.lineup,
    lounge: map.lounge,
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

  if (!isTownTileWalkable(state, nc, nr) || walledOff(state, { col: state.playerCol, row: state.playerRow }, { col: nc, row: nr })) return stay;
  const portal = getPortalAt(state, nc, nr);
  if (portal?.locked) return { ...stay, lockedPortal: portal };

  const solid = getSolidAt(state, nc, nr);
  const moved: TownState = { ...state, facing, playerCol: nc, playerRow: nr };
  if (!solid) return { state: moved, moved: true, enteredPortal: portal };
  if (solid.kind !== 'crate') return stay;

  const bc = nc + dx;
  const br = nr + dy;
  if (!isFree(state, bc, br) || getPortalAt(state, bc, br) || walledOff(state, { col: nc, row: nr }, { col: bc, row: br }) || isDoorway(state, bc, br)) return stay;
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
    if (isFree(state, c, r) && !getPortalAt(state, c, r) && !walledOff(state, t, { col: c, row: r }) && !isDoorway(state, c, r) && !(c === state.playerCol && r === state.playerRow)) {
      return { col: c, row: r };
    }
  }
  return null;
}

/** Where someone who wanders goes next: any clear square beside them, never far from their place, never in a doorway. */
export function wanderStep(state: TownState, thingId: string, rand: () => number = Math.random): Square | null {
  const t = state.things.find((x) => x.id === thingId);
  if (!t?.wander || t.hidden || t.asleep) return null;
  const reach = t.wander;
  const open = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ col: t.col + dx, row: t.row + dy }))
    .filter(({ col, row }) =>
      Math.abs(col - t.home.col) <= reach && Math.abs(row - t.home.row) <= reach
      && isFree(state, col, row) && !getPortalAt(state, col, row) && !getSwitchAt(state, col, row)
      && !walledOff(state, t, { col, row }) && !isDoorway(state, col, row)
      && !(col === state.playerCol && row === state.playerRow));
  return open[Math.floor(rand() * open.length)] ?? null;
}
