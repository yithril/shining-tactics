import type { Discipline, StatBlock, StatGrowthRange } from '../schemas/gameSchemas';
import { rollLevelUpStats, type RngFn } from './combat';

export const EXP_PER_LEVEL = 100;
export const MAX_LEVEL = 99;
/** The most one action can earn, however many it hits. */
const MOST_EXP = 49;

export type Gains = Omit<StatBlock, 'mov'>;
export const NO_GAINS: Gains = { hp: 0, mp: 0, att: 0, def: 0, agi: 0 };
const KEYS = Object.keys(NO_GAINS) as Array<keyof Gains>;

/** What a hero has earned since they joined. Kept between battles and in saves. */
export interface HeroProgress {
  level: number;
  exp: number;
  gains: Gains;
}

export const addGains = (a: Gains, b: Gains) => Object.fromEntries(KEYS.map((k) => [k, a[k] + b[k]])) as unknown as Gains;

/** Someone with several disciplines grows at the average of them. */
export function growthOf(ids: readonly string[], disciplines: readonly Discipline[]): StatGrowthRange {
  const own = ids.map((id) => disciplines.find((d) => d.id === id)?.growthRanges).filter((g): g is StatGrowthRange => Boolean(g));
  const mean = (k: keyof StatGrowthRange, end: 0 | 1) => (own.length ? Math.round(own.reduce((sum, g) => sum + g[k][end], 0) / own.length) : 0);
  return Object.fromEntries(KEYS.map((k) => [k, [mean(k, 0), mean(k, 1)]])) as unknown as StatGrowthRange;
}

/** Stronger foes teach more, weaker ones less. */
export function expForFoe(level: number, foe: { level: number; maxHp: number; dealt: number; ko: boolean }): number {
  if (foe.dealt <= 0) return 0;
  const worth = foe.ko ? 24 : 20 * Math.min(1, foe.dealt / foe.maxHp);
  const gap = Math.max(0.1, Math.min(2, 1 + (foe.level - level) * 0.2));
  return Math.max(1, Math.round(worth * gap));
}

export interface ExpResult {
  exp: number;
  level: number;
  earned: number;
  gains: Gains;
  levelsUp: number;
}

/** What one level gives, knowing how many levels and points this same fight already gave. */
export type LevelRoll = (levelsUp: number, gains: Gains, rng: RngFn) => Gains;

export function earnExp(now: { level: number; exp: number }, amount: number, growth: StatGrowthRange | LevelRoll, rng: RngFn = Math.random): ExpResult {
  const earned = now.level >= MAX_LEVEL ? 0 : Math.min(MOST_EXP, Math.max(0, Math.round(amount)));
  let { level } = now;
  let exp = now.exp + earned;
  let gains = NO_GAINS;
  while (exp >= EXP_PER_LEVEL && level < MAX_LEVEL) {
    exp -= EXP_PER_LEVEL;
    gains = addGains(gains, typeof growth === 'function' ? growth(level - now.level, gains, rng) : rollLevelUpStats(growth, rng));
    level += 1;
  }
  return { exp: level >= MAX_LEVEL ? 0 : exp, level, earned, gains, levelsUp: level - now.level };
}

const STAT_WORDS: Record<keyof Gains, string> = { hp: 'Health', mp: 'Magic', att: 'Attack', def: 'Defense', agi: 'Speed' };

/** What the text box says about it, one line at a time. */
export function growthLines(name: string, r: ExpResult, learned: readonly string[]): string[] {
  if (!r.earned) return [];
  const lines = [`${name} gains ${r.earned} experience.`];
  if (r.levelsUp) {
    lines.push(`${name} is now level ${r.level}!`);
    const up = KEYS.filter((k) => r.gains[k] > 0).map((k) => `${STAT_WORDS[k]} +${r.gains[k]}`);
    if (up.length) lines.push(`${up.join(', ')}.`);
    for (const spell of learned) lines.push(`${name} learns ${spell}!`);
  }
  return lines;
}
