import type { ConditionId, Kit } from '../schemas/gameSchemas';

/** Everything a hero can do without choosing it. The names are those of the design sheet. */
export type PassiveName =
  | 'Evasion' | 'Flurry' | 'Deflect Arrows' | 'Deadly Precision' | 'Momentum' | 'Inspiring Leader' | 'Rage' | 'Blood Frenzy' | 'Immovable' | 'Poison Spines'
  | 'Living Armor' | 'Dark Heritage' | 'Home Cooking' | 'Unshakable' | 'Gadgeteer' | 'Lucky Streak' | 'Long Throw' | 'Flight' | 'Last Stand' | 'Feeding Frenzy'
  | 'Riposte' | 'Cheap Shot' | 'Paralyzing Crit' | 'Sand in the Eyes';

interface Holder { kit?: Kit; level: number; promoted?: boolean }

export function knows(u: Holder, name: PassiveName): boolean {
  const p = u.kit?.passives.find((x) => x.name === name);
  return Boolean(p && p.level <= u.level && (!p.promoted || u.promoted || u.kit?.startsPromoted));
}

/** Grows evenly from level 1 to 20 to 40. */
function grows(level: number, first: number, middle: number, last: number): number {
  const k = level <= 20 ? (level - 1) / 19 : (Math.min(level, 40) - 20) / 20;
  return level <= 20 ? first + (middle - first) * k : middle + (last - middle) * k;
}
const steady = (level: number, first: number, last: number) => first + ((last - first) * (Math.min(level, 40) - 1)) / 39;

/** Chances out of 100 for the duelists' tricks. */
export const riposteOdds = (u: Holder) => (knows(u, 'Riposte') ? steady(u.level, 30, 50) : 0);
export const cheapShotOdds = (u: Holder) => (knows(u, 'Cheap Shot') ? steady(u.level, 10, 25) : 0);
export const sandOdds = (u: Holder) => (knows(u, 'Sand in the Eyes') ? steady(u.level, 15, 35) : 0);
/** How close a duelist has to be to jump into a friend's fight. */
export const CHEAP_SHOT_REACH = 2;
export const CHEAP_SHOT_PCT = 50;

const LUCK = { dodge: [15, 25, 35], twice: [15, 25, 35], crit: [5, 10, 20] } as const;
const luck = (u: Holder, k: keyof typeof LUCK) => (knows(u, 'Lucky Streak') ? grows(u.level, LUCK[k][0], LUCK[k][1], LUCK[k][2]) / 100 : 0);

/** The sheet gives no number for these, only what they do. */
const EVASION = 0.15;
const FLURRY = 0.15;
const DEFLECT = 0.25;
const RAGE_AT_MOST = 50;
/** Thrown, an axe does 85 where a swing does 125. */
export const THROW_PCT = 68;
export const BOW_ON_FLYER_PCT = 150;

export const dodgeOf = (u: Holder, ranged: boolean) => (knows(u, 'Evasion') ? EVASION : 0) + (ranged && knows(u, 'Deflect Arrows') ? DEFLECT : 0) + luck(u, 'dodge');
export const twiceOf = (u: Holder) => (knows(u, 'Flurry') ? FLURRY : 0) + luck(u, 'twice');
export const critOf = (u: Holder) => (knows(u, 'Deadly Precision') ? 0.15 : 0) + luck(u, 'crit');
export const critTimes = (u: Holder) => (knows(u, 'Deadly Precision') ? 2 : undefined);
/** Attack rises as health drops, out of 100. */
export const rageOf = (u: Holder & { hp: number; stats: { hp: number } }) => (knows(u, 'Rage') ? RAGE_AT_MOST * (1 - u.hp / Math.max(1, u.stats.hp)) : 0);

export function shrugsOff(u: Holder, id: ConditionId): boolean {
  if (id === 'poisoned' || id === 'plagued') return knows(u, 'Living Armor');
  return (id === 'afraid' || id === 'confused' || id === 'charmed') && knows(u, 'Unshakable');
}
