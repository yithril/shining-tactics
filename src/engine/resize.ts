import { everyStep, mapSteps } from './storyEngine';
import { EMPTY, roofsOf, rowsOf, topsOf } from './layers';
import type { BattleMap, StoryLink, TownMapDef, WorldMap } from '../schemas/gameSchemas';

/** Squares added (or taken away, below zero) on each side of a map. */
export interface Edges { left: number; right: number; top: number; bottom: number }
export interface Maps { battleMaps: BattleMap[]; townMaps: TownMapDef[]; worldMap: WorldMap; storyLinks: StoryLink[] }
type Square = { col: number; row: number };

export const MAP_LIMITS = { least: 6, most: 48 };

/** The tile a map uses most, out of those that pass. */
export function mainTile(rows: readonly string[], ok: (code: string) => boolean = () => true): string | undefined {
  const count = new Map<string, number>();
  for (const line of rows) for (const code of line) if (ok(code)) count.set(code, (count.get(code) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * Makes a map bigger or smaller on any side, and moves everyone, every door and every scene along with it.
 * Says why instead when something stands where the map would end.
 */
export function resizeMap(d: Maps, mapId: string, by: Edges, fill: string): Partial<Maps> | { problem: string } {
  const battle = d.battleMaps.find((m) => m.id === mapId);
  const town = d.townMaps.find((m) => m.id === mapId);
  const map = battle ?? town ?? d.worldMap;
  const cols = map.cols + by.left + by.right;
  const rows = map.rows + by.top + by.bottom;
  const { least, most } = MAP_LIMITS;
  if (cols < least || rows < least) return { problem: `A map has to be at least ${least} by ${least}.` };
  if (cols > most || rows > most) return { problem: `A map can be at most ${most} by ${most}.` };

  const shift = <T extends Square>(p: T): T => ({ ...p, col: p.col + by.left, row: p.row + by.top });
  const out = (p: Square) => { const s = shift(p); return s.col < 0 || s.row < 0 || s.col >= cols || s.row >= rows; };
  const maybe = <T extends { col?: number; row?: number }>(p: T): T => (p.col === undefined || p.row === undefined ? p : { ...p, col: p.col + by.left, row: p.row + by.top });
  const lost = (p: { col?: number; row?: number }) => p.col !== undefined && p.row !== undefined && out({ col: p.col, row: p.row });

  const homes = new Set(town?.things.map((t) => t.id));
  /** Whether a step in a scene points at a square on this map. */
  const here = (l: StoryLink, s: StoryLink['steps'][number]) =>
    (s.do === 'foe' && l.mapId === mapId) || (s.do === 'map' && s.mapId === mapId) || (s.do === 'move' && homes.has(s.thingId));

  const inTheWay =
    town?.things.find(out)?.name ??
    (town?.lineup?.some(out) || town?.lounge?.some(out) ? 'A place where a hero stands' : undefined) ??
    (town ?? (battle ? undefined : d.worldMap))?.portals.find(out)?.label ??
    (battle?.placements.some(out) ? 'An enemy' : undefined) ??
    (battle?.startSquares.some(out) || (town && out(town.start)) ? 'A starting place' : undefined) ??
    (battle?.exitSquare && out(battle.exitSquare) ? 'The way out' : undefined) ??
    battle?.landmarks?.find(out)?.name ??
    (d.storyLinks.some((l) => (l.mapId === mapId && l.when === 'step' && lost(l)) || everyStep(l.steps).some((s) => here(l, s) && 'col' in s && lost(s))) ? 'A square that a scene uses' : undefined);
  if (inTheWay) return { problem: `${inTheWay} is in the way. Move it first.` };

  const old = rowsOf(map);
  const grown = (from: readonly string[], blank: string) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => from[r - by.top]?.[c - by.left] ?? blank).join(''));
  const ground = grown(old, fill);
  const topRows = grown(topsOf(map), EMPTY);
  const roofs = town?.roofRows && roofsOf(town);
  // Zero, zero means "the usual start", so it stays what it is.
  const arrive = <T extends { targetMapId: string; targetCol: number; targetRow: number }>(p: T): T =>
    p.targetMapId === mapId && (p.targetCol || p.targetRow) ? { ...p, targetCol: Math.max(0, p.targetCol + by.left), targetRow: Math.max(0, p.targetRow + by.top) } : p;
  const size = { cols, rows };
  return {
    battleMaps: battle
      ? d.battleMaps.map((m) => (m.id === mapId ? { ...m, ...size, rowsData: ground, topRows, placements: m.placements.map(shift), startSquares: m.startSquares.map(shift), exitSquare: m.exitSquare && shift(m.exitSquare), landmarks: m.landmarks?.map(shift) } : m))
      : d.battleMaps,
    townMaps: d.townMaps.map((m) => {
      const mine = m.id === mapId;
      return {
        ...m,
        ...(mine ? { ...size, groundRows: ground, topRows, ...(roofs ? { roofRows: grown(roofs, EMPTY) } : {}), things: m.things.map(shift), ...(m.lineup ? { lineup: m.lineup.map(shift) } : {}), ...(m.lounge ? { lounge: m.lounge.map(shift) } : {}), start: shift(m.start) } : {}),
        portals: m.portals.map((p) => arrive(mine ? shift(p) : p)),
      };
    }),
    worldMap: {
      ...d.worldMap,
      ...(battle || town ? {} : { ...size, rowsData: ground }),
      portals: d.worldMap.portals.map((p) => arrive(battle || town ? p : shift(p))),
    },
    storyLinks: d.storyLinks.map((l) => ({
      ...(l.mapId === mapId && l.when === 'step' ? maybe(l) : l),
      steps: mapSteps(l.steps, (s) => (here(l, s) && 'col' in s ? maybe(s) : s)),
    })),
  };
}
