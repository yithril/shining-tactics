import type { ConditionId, ElementType, StatBlock } from '../schemas/gameSchemas';

/** Something that lasts on a fighter: asleep, poisoned, stronger. */
export interface Condition {
  id: ConditionId;
  /** Their own turns left. Null lasts until cured. */
  left: number | null;
  /** Given during their own turn, so that turn does not count. */
  fresh?: boolean;
  /** Who did it, for those they run from, attack or are protected by. */
  by?: string;
  /** Damage each turn. */
  power?: number;
  /** How many turns the poison has worked. */
  stage?: number;
  element?: ElementType;
}
interface Bearer { stats: StatBlock; agiMod: number; conditions: readonly Condition[]; faction: 'player' | 'enemy' }

interface About {
  name: string;
  bad?: boolean;
  /** Said when it takes hold, after their name. */
  says: string;
  colour: string;
  /** Loses their turns. */
  holds?: boolean;
  bossesImmune?: boolean;
  att?: number; def?: number; agi?: number; mov?: number;
}
export const CONDITIONS: Record<ConditionId, About> = {
  poisoned: { name: 'Poisoned', bad: true, says: 'is poisoned!', colour: '#8fd14f' },
  plagued: { name: 'Plagued', bad: true, says: 'catches the plague!', colour: '#5f9e2f' },
  burning: { name: 'Burning', bad: true, says: 'is burning!', colour: '#ff8a3c' },
  asleep: { name: 'Asleep', bad: true, says: 'falls asleep!', colour: '#9aa7ff', holds: true },
  frozen: { name: 'Frozen', bad: true, says: 'is frozen solid!', colour: '#74d4ff', holds: true, bossesImmune: true },
  stunned: { name: 'Stunned', bad: true, says: 'is stunned!', colour: '#ffd23f', holds: true, bossesImmune: true },
  confused: { name: 'Confused', bad: true, says: 'is confused!', colour: '#ff9be8' },
  charmed: { name: 'Charmed', bad: true, says: 'changes sides!', colour: '#ff6fa8', bossesImmune: true },
  afraid: { name: 'Afraid', bad: true, says: 'is terrified!', colour: '#b48cff' },
  taunted: { name: 'Taunted', bad: true, says: 'is furious!', colour: '#ff5a5a' },
  pinned: { name: 'Pinned', bad: true, says: 'cannot move!', colour: '#c99a5b' },
  weakened: { name: 'Weakened', bad: true, says: 'grows weaker!', colour: '#a07a9e', att: -30 },
  corroded: { name: 'Corroded', bad: true, says: 'has weaker armor!', colour: '#b7c23a', def: -30 },
  boosted: { name: 'Boosted', says: 'grows stronger!', colour: '#ffc93c', att: 30 },
  shielded: { name: 'Shielded', says: 'is shielded!', colour: '#7fb2ff', def: 30 },
  iced: { name: 'Ice Shield', says: 'is covered in ice!', colour: '#b8f0ff', def: 40, mov: -1 },
  hasted: { name: 'Hasted', says: 'speeds up!', colour: '#ffe875', agi: 4, mov: 2 },
  charged: { name: 'Lightning Form', says: 'turns into lightning!', colour: '#d7b8ff', mov: 3 },
  warded: { name: 'Warded', says: 'is warded!', colour: '#ffffff' },
  favored: { name: 'Favored', says: 'is favored!', colour: '#fff3b0' },
  protected: { name: 'Protected', says: 'is protected!', colour: '#ffe0a0' },
  smoked: { name: 'In smoke', says: 'is hidden by smoke!', colour: '#a9b0bd' },
  vanished: { name: 'Vanished', says: 'vanishes!', colour: '#6d6f86' },
  venomous: { name: 'Poisoned weapon', says: 'coats the blade with poison!', colour: '#6fbf3f' },
  shelled: { name: 'In the shell', says: 'pulls into the shell!', colour: '#9b8a5a' },
};

/** What guards someone and is seen around them for as long as it lasts. */
const GUARDS = ['shielded', 'iced', 'warded', 'protected', 'shelled'] as const satisfies readonly ConditionId[];
export interface Ward { id: (typeof GUARDS)[number]; element?: ElementType }
export const wardsOf = (conditions: readonly Pick<Condition, 'id' | 'element'>[]): Ward[] =>
  GUARDS.flatMap((id) => { const c = conditions.find((x) => x.id === id); return c ? [{ id, element: c.element }] : []; });

/** Chance out of 100 to shake off something bad while favored. */
export const FAVOR = 50;
/** Added to the chance to dodge in smoke. */
export const SMOKE_DODGE = 0.25;
const POISON = [5, 10, 15, 20];

export const has = (u: Pick<Bearer, 'conditions'>, id: ConditionId) => u.conditions.some((c) => c.id === id);
export const conditionOf = (u: Pick<Bearer, 'conditions'>, id: ConditionId) => u.conditions.find((c) => c.id === id);
export const isPoisoned = (u: Pick<Bearer, 'conditions'>) => has(u, 'poisoned') || has(u, 'plagued');

/** Someone's numbers with everything that is on them. */
export function statsNow(u: Bearer): StatBlock {
  const sum = (k: 'att' | 'def' | 'agi' | 'mov') => u.conditions.reduce((n, c) => n + (CONDITIONS[c.id][k] ?? 0), 0);
  return {
    ...u.stats,
    att: Math.max(1, Math.round(u.stats.att * (1 + sum('att') / 100))),
    def: Math.max(0, Math.round(u.stats.def * (1 + sum('def') / 100))),
    agi: u.stats.agi + u.agiMod + sum('agi'),
    mov: has(u, 'pinned') ? 0 : Math.max(1, u.stats.mov + sum('mov')),
  };
}

/** The side they fight for right now. */
export const sideOf = (u: Bearer): 'player' | 'enemy' => (has(u, 'charmed') ? (u.faction === 'player' ? 'enemy' : 'player') : u.faction);
/** Nobody tells them what to do: monsters, and heroes who have lost control. */
export const playsItself = (u: Bearer) => u.faction === 'enemy' || has(u, 'charmed') || has(u, 'confused') || has(u, 'afraid');
export const heldBy = (u: Pick<Bearer, 'conditions'>) => u.conditions.find((c) => CONDITIONS[c.id].holds);

/** What is left of a blow or a spell after everything that softens it. */
export function soften(u: Pick<Bearer, 'conditions'>, amount: number, element: ElementType): number {
  if (amount <= 0) return 0;
  if (element === 'lightning' && has(u, 'charged')) return 0;
  let left = amount;
  if (element !== 'none' && conditionOf(u, 'warded')?.element === element) left *= 0.5;
  if (has(u, 'shelled')) left *= 0.1;
  return Math.max(1, Math.round(left));
}

/** Poison gets worse every turn. Bosses take half. */
export const poisonHarm = (maxHp: number, stage: number, boss: boolean) =>
  Math.max(1, Math.round((maxHp * POISON[Math.min(stage, POISON.length - 1)]) / (boss ? 200 : 100)));

/** The same thing again only lasts longer. */
export function withCondition(list: readonly Condition[], next: Condition): Condition[] {
  const old = list.find((c) => c.id === next.id);
  if (!old) return [...list, next];
  const left = old.left === null || next.left === null ? null : Math.max(old.left, next.left);
  return list.map((c) => (c === old ? { ...next, left, stage: old.stage } : c));
}
/** One of their turns is over. */
export const afterTurn = (list: readonly Condition[]): Condition[] =>
  list.flatMap((c) => (c.fresh ? [{ ...c, fresh: false }] : c.left === null ? [c] : c.left > 1 ? [{ ...c, left: c.left - 1 }] : []));
