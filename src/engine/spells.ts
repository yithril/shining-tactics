import type { Skill } from '../schemas/gameSchemas';
import { CONDITIONS } from './conditions';

type Effect = Skill['effects'][number];
type Effects = Pick<Skill, 'effects' | 'gives'>;
/** What the Workbench can mix into a spell. They happen in the order the spell lists them. */
export const SPELL_EFFECTS = ['damage', 'apply_slow', 'heal', 'apply_haste', 'transform_tile'] as const satisfies readonly Effect[];
export type SpellEffect = (typeof SPELL_EFFECTS)[number];

/** Everything that is shown as one scene of casting, whether or not it is magic. */
export type CastEffect = Exclude<Effect, 'steal' | 'dash_move' | 'egress' | 'teleport' | 'pull' | 'execute'>;

/** Moves that are a thing of their own, and never mixed with anything. */
const OWN_MOVES: readonly Effect[] = ['steal', 'dash_move', 'egress'];
export const isSpell = (s: Pick<Skill, 'effects'>) => !s.effects.some((e) => OWN_MOVES.includes(e));
/** Made from the design sheet, with rules the Workbench has no boxes for. */
export const isFixed = (s: Pick<Skill, 'effects'>) => s.effects.some((e) => !OWN_MOVES.includes(e) && !(SPELL_EFFECTS as readonly Effect[]).includes(e));

const HARMFUL: readonly Effect[] = ['damage', 'apply_slow', 'dash_move', 'steal', 'strike', 'execute', 'kill_chance', 'pull', 'cloud', 'dispel'];
const HELPFUL: readonly Effect[] = ['heal', 'apply_haste', 'restore', 'cure_poison', 'revive', 'sacrifice', 'dispel'];
const gives = (s: Effects, bad: boolean) => s.effects.includes('condition') && (s.gives ?? []).some((g) => Boolean(CONDITIONS[g.id].bad) === bad);

/** Does something to enemies. */
export const harms = (s: Effects) => s.effects.some((e) => HARMFUL.includes(e)) || gives(s, true);
/** Does something for friends. */
export const helps = (s: Effects) => s.effects.some((e) => HELPFUL.includes(e)) || gives(s, false);
/** Only ever cast on a friend. */
export const isKind = (s: Effects) => helps(s) && !harms(s);
export const changesGround = (s: Pick<Skill, 'effects'>) => s.effects.includes('transform_tile');

/** A skill, followed by each kind of it that can be chosen when it is used. */
export const withChoices = (s: Skill): Skill[] => [s, ...(s.choices ?? []).map((element) => ({ ...s, id: `${s.id}:${element}`, name: `${s.name}: ${element[0].toUpperCase()}${element.slice(1)}`, element }))];
