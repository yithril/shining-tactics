import mitt from 'mitt';
import type { BattleCutscenePayload } from './battleEngine';
import type { MenuIconKind } from '../game/menuIcons';
import type { GridCoord } from './pathfinding';
import type { RevertedTileEvent } from './tiles';

export type GameEvents = {
  'unit:selected': { characterId: string | null };
  'turn:start': { unitId: string; turnNumber: number };
  /** What the player can do right now. */
  'battle:phase': 'move' | 'menu' | 'level' | 'attack' | 'skill' | 'loot' | 'busy';
  /** Whose name, HP and MP to show over the battle, and on which side. Null hides it. */
  'turn:card': { unitId: string; side: 'left' | 'right' } | null;
  /** The four squares around whoever is acting. The place is in the 480 x 270 picture. Null closes them. */
  'battle:menu': { x: number; y: number; selected: number; squares: Array<{ label: string; kind: MenuIconKind; tooDear: boolean } | null> } | null;
  /** Which level of a spell to cast, or which element. Null closes it. */
  'battle:levels': { name: string; kind: MenuIconKind; by: 'level' | 'element'; at: number; cost: string; side: 'left' | 'right'; steps: Array<{ label: string; tooDear: boolean }> } | null;
  /** What a monster has that can be stolen, with the chance out of 100. */
  'battle:loot': { name: string; at: number; choices: Array<{ name: string; kind: MenuIconKind; odds: number }> } | null;
  /** Why something can't be done, shown for a moment. */
  'battle:note': string;
  /** Something happened on the battlefield, told while the game waits. Null once it has been read. */
  'battle:event': { text: string; read: boolean } | null;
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
    | { type: 'menu_hover' | 'menu_pick' | 'loot_hover' | 'loot_pick' | 'level_hover' | 'level_pick'; index: number }
    | { type: 'loot_close' }
    | { type: 'stay' }
    | { type: 'undo_move' }
    | { type: 'reset'; permadeath: boolean }
    | { type: 'toggle_permadeath'; permadeath: boolean };
};

export function createGameEventBus() {
  return mitt<GameEvents>();
}

export type GameEventBus = ReturnType<typeof createGameEventBus>;
