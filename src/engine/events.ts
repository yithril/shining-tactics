import mitt from 'mitt';
import type { BattleCutscenePayload } from './battleEngine';
import type { GridCoord } from './pathfinding';
import type { RevertedTileEvent } from './tiles';

export type GameEvents = {
  'unit:selected': { characterId: string | null };
  'turn:start': { unitId: string; turnNumber: number };
  /** Whose name, HP and MP to show over the battle, and on which side. Null hides it. */
  'turn:card': { unitId: string; side: 'left' | 'right' } | null;
  'tile:transformed': { col: number; row: number; intoTileId: string };
  'tile:reverted': RevertedTileEvent;
  'battle:ended': { outcome: 'victory' | 'defeat' | 'egressed' };
  'state:changed': undefined;
  'cutscene:play': BattleCutscenePayload;
  'cutscene:done': undefined;
  'vfx:tiles': { tiles: GridCoord[]; color: string; label?: string };
  'ui:command':
    | { type: 'mode_attack' }
    | { type: 'mode_skill'; skillId: string }
    | { type: 'use_herb' }
    | { type: 'use_item'; itemId: string }
    | { type: 'stay' }
    | { type: 'undo_move' }
    | { type: 'reset'; permadeath: boolean }
    | { type: 'toggle_permadeath'; permadeath: boolean };
};

export function createGameEventBus() {
  return mitt<GameEvents>();
}

export type GameEventBus = ReturnType<typeof createGameEventBus>;
