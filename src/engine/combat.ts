import type { StatBlock, StatGrowthRange } from '../schemas/gameSchemas';

export type RngFn = () => number;

export interface StrikeResult {
  hit: boolean;
  crit: boolean;
  damage: number;
  /** Missed because of sand in their eyes. */
  sand?: boolean;
}

/** How this attack differs from a normal one. */
export interface AttackTwist { pct?: number; pierce?: number; times?: number; dodge?: number; crit?: number; critTimes?: number; /** Chance of a second blow. */ twice?: number }

export interface AttackResolution {
  strikes: StrikeResult[];
  totalDamage: number;
}

/**
 * Classic Shining Force-inspired basic attack math supporting Hit/Dodge,
 * Critical hits, terrain defense bonus, and Agility-based Double-Attack.
 */
export function resolveBasicAttack(
  attacker: StatBlock,
  defender: StatBlock,
  defenderTileDefPct: number,
  rng: RngFn = Math.random,
  { pct = 100, pierce = 0, times, dodge = 0, crit: moreCrit = 0, critTimes = 1.5, twice = 0 }: AttackTwist = {},
): AttackResolution {
  const dodgeChance = Math.min(0.35, Math.max(0.03, 0.05 + (defender.agi - attacker.agi) * 0.02)) + dodge;
  const critChance = Math.min(0.35, Math.max(0.05, 0.06 + (attacker.agi - defender.agi) * 0.015)) + moreCrit;
  const doubleAttack = attacker.agi - defender.agi >= 4;
  const effectiveDef = Math.round(defender.def * (1 + defenderTileDefPct / 100) * (1 - pierce / 100));

  const strikeCount = times ?? (doubleAttack || (twice > 0 && rng() < twice) ? 2 : 1);
  const strikes: StrikeResult[] = [];
  let totalDamage = 0;

  for (let i = 0; i < strikeCount; i++) {
    if (rng() < dodgeChance) {
      strikes.push({ hit: false, crit: false, damage: 0 });
      continue;
    }

    const crit = rng() < critChance;
    // From the design sheet: Attack (weapon included) minus Defense, at least 1.
    const raw = Math.max(1, ((attacker.att - effectiveDef) * pct) / 100);
    const variance = 0.9 + rng() * 0.2;
    const damage = Math.max(1, Math.round(raw * variance * (crit ? critTimes : 1)));
    strikes.push({ hit: true, crit, damage });
    totalDamage += damage;
  }

  return { strikes, totalDamage };
}

/**
 * Randomized Shining Force-style level-up stat roll within each stat's [min, max] range.
 */
export function rollLevelUpStats(
  ranges: StatGrowthRange,
  rng: RngFn = Math.random,
): Omit<StatBlock, 'mov'> {
  const roll = ([min, max]: readonly [number, number]): number =>
    min + Math.floor(rng() * (max - min + 1));

  return {
    hp: roll(ranges.hp),
    mp: roll(ranges.mp),
    att: roll(ranges.att),
    def: roll(ranges.def),
    agi: roll(ranges.agi),
  };
}
