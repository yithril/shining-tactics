import type { Skill } from '../schemas/gameSchemas';

type Effects = Pick<Skill, 'effects'>;
/** What a spell can do, in any mix. They happen in the order the spell lists them. */
export const SPELL_EFFECTS = ['damage', 'apply_slow', 'heal', 'apply_haste', 'transform_tile'] as const satisfies ReadonlyArray<Skill['effects'][number]>;
export type SpellEffect = (typeof SPELL_EFFECTS)[number];

/** Moves that are a thing of their own, and never mixed with anything. */
const OWN_MOVES: ReadonlyArray<Skill['effects'][number]> = ['steal', 'dash_move', 'egress', 'apply_ward', 'parry'];
export const isSpell = (s: Effects) => !s.effects.some((e) => OWN_MOVES.includes(e));

/** Does something to enemies. */
export const harms = (s: Effects) => s.effects.some((e) => e === 'damage' || e === 'apply_slow' || e === 'dash_move' || e === 'steal');
/** Does something for friends. */
export const helps = (s: Effects) => s.effects.some((e) => e === 'heal' || e === 'apply_haste');
/** Only ever cast on a friend. */
export const isKind = (s: Effects) => helps(s) && !harms(s);
export const changesGround = (s: Effects) => s.effects.includes('transform_tile');
