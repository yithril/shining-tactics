import type { BattleMap } from '../schemas/gameSchemas';

/** A small battle map just for tests, so the real maps can be repainted at any time. Never shown in the game. */
export const TEST_MAP: BattleMap = {
  id: 'test_map',
  name: 'Test map',
  chapter: 'Tests',
  cols: 15,
  rows: 9,
  tileSize: 32,
  rowsData: [
    'GGGGGGWWWGGGGGG',
    'GGGJGGWWGGGGGGG',
    'GGGJGGWWGGGGGGG',
    'RRRRRRBBRRRRRRR',
    'GGGGJGWWGGGGGGG',
    'GGGGGGWWGGGGGGG',
    'GGGGGWWWWGGGGGG',
    'GGGGGWWWWWWGGGG',
    'GGGGWWWWGGGGGGG',
  ],
  topRows: [
    'TT............T',
    'T.........E...T',
    '...............',
    '...............',
    '...............',
    '...E..........T',
    'T.............T',
    'TT...........TT',
    'TTT..........TT',
  ],
  tileSet: 'Outdoors',
  placements: [
    { characterId: 'boss_varn', col: 10, row: 3 },
    { characterId: 'goblin_raider', col: 9, row: 2 },
    { characterId: 'goblin_shaman', col: 11, row: 4 },
  ],
  startSquares: [{ col: 4, row: 3 }, { col: 3, row: 4 }, { col: 2, row: 2 }, { col: 3, row: 2 }, { col: 2, row: 4 }, { col: 2, row: 3 }],
  exitSquare: { col: 0, row: 3 },
  win: { kind: 'all' },
};
