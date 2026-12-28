import { assign, setup } from 'xstate';

export interface BattleMachineContext {
  turnNumber: number;
  activeUnitId: string | null;
  activeFaction: 'player' | 'enemy' | null;
  outcome: 'ongoing' | 'victory' | 'defeat';
}

export type BattleMachineEvent =
  | { type: 'UNIT_SELECTED'; unitId: string; faction: 'player' | 'enemy' }
  | { type: 'COMMIT_COMMAND' }
  | { type: 'NEEDS_REACTION' }
  | { type: 'REACTION_RESOLVED' }
  | { type: 'NO_REACTION' }
  | { type: 'VISUALS_DONE' }
  | { type: 'BATTLE_CONTINUE' }
  | { type: 'BATTLE_VICTORY' }
  | { type: 'BATTLE_DEFEAT' };

/**
 * Flat Battle Turn FSM using XState v5 so input locks cleanly during
 * animations, cutscenes, and reaction interrupts.
 */
export const battleTurnMachine = setup({
  types: {
    context: {} as BattleMachineContext,
    events: {} as BattleMachineEvent,
  },
}).createMachine({
  id: 'battleTurn',
  initial: 'selectNextUnit',
  context: {
    turnNumber: 1,
    activeUnitId: null,
    activeFaction: null,
    outcome: 'ongoing',
  },
  states: {
    selectNextUnit: {
      on: {
        UNIT_SELECTED: [
          {
            guard: ({ event }) => event.faction === 'player',
            target: 'playerInput',
            actions: assign({
              activeUnitId: ({ event }) => event.unitId,
              activeFaction: 'player',
            }),
          },
          {
            target: 'aiTurn',
            actions: assign({
              activeUnitId: ({ event }) => event.unitId,
              activeFaction: 'enemy',
            }),
          },
        ],
      },
    },
    playerInput: {
      on: { COMMIT_COMMAND: 'resolveQueue' },
    },
    aiTurn: {
      on: { COMMIT_COMMAND: 'resolveQueue' },
    },
    resolveQueue: {
      on: {
        NEEDS_REACTION: 'reactionCheck',
        NO_REACTION: 'playVisuals',
      },
    },
    reactionCheck: {
      on: { REACTION_RESOLVED: 'playVisuals' },
    },
    playVisuals: {
      on: { VISUALS_DONE: 'checkBattleEnd' },
    },
    checkBattleEnd: {
      on: {
        BATTLE_CONTINUE: {
          target: 'selectNextUnit',
          actions: assign({
            turnNumber: ({ context }) => context.turnNumber + 1,
          }),
        },
        BATTLE_VICTORY: {
          target: 'ended',
          actions: assign({ outcome: 'victory' }),
        },
        BATTLE_DEFEAT: {
          target: 'ended',
          actions: assign({ outcome: 'defeat' }),
        },
      },
    },
    ended: {
      type: 'final',
    },
  },
});
