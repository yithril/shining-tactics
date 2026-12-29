import type { TileDef } from '../schemas/gameSchemas';

/** Which ground grows over which: grass over a path, a path over water. Tiles without a rank keep straight edges. */
export const edgeRanks = (tiles: readonly TileDef[]): ReadonlyMap<string, number> => new Map(tiles.flatMap((t) => (t.edge ? [[t.code, t.edge] as const] : [])));

/** What a tile's name says about its edges. Floors and walls stay straight. */
export function guessEdge(name: string): TileDef['edge'] {
  if (/\b(floor|wall|roof|bridge|door|stairs|carpet)\b/i.test(name)) return undefined;
  if (/\b(water|river|lake|sea|ocean|pond|lava|swamp|ice|pit|hole)\b/i.test(name)) return 1;
  if (/\b(path|road|sand|dirt|mud|gravel|cobble\w*|trail|beach)\b/i.test(name)) return 2;
  if (/\b(grass|snow|moss|meadow|wildflowers|leaves|clover)\b/i.test(name)) return 3;
  return undefined;
}
