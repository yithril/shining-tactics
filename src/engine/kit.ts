import type { CharacterDef, Discipline, Kit, Skill, StatBlock, WeaponKind } from '../schemas/gameSchemas';
import type { RngFn } from './combat';
import { getUnlockedSkillIds } from './disciplines';

type Gains = Omit<StatBlock, 'mov'>;
const KEYS = ['hp', 'mp', 'att', 'def', 'agi'] as const;

/** The promotion of a hero with a kit is always this one. */
export const PROMOTED = 'promoted';

export interface Learner extends Pick<CharacterDef, 'disciplines' | 'kit' | 'level'> { promoted?: boolean }

/** Everything someone learns and when, whether it comes from their own kit or, for monsters, their class. */
export function learnedBy(who: Pick<CharacterDef, 'disciplines' | 'kit'>, disciplines: readonly Discipline[]): Kit['skills'] {
  if (who.kit) return who.kit.skills;
  return who.disciplines.flatMap((id) => disciplines.find((d) => d.id === id)?.unlocks ?? []).sort((a, b) => a.level - b.level);
}

/** The skills someone has now. */
export function skillIdsOf(who: Learner, disciplines: readonly Discipline[]): string[] {
  if (!who.kit) return getUnlockedSkillIds(who.disciplines, who.level, disciplines);
  const promoted = who.promoted || who.kit.startsPromoted;
  return who.kit.skills.filter((s) => s.level <= who.level && (promoted || !s.promoted)).map((s) => s.skillId);
}

const average = (odds: readonly number[]) => odds.reduce((sum, p, i) => sum + p * i, 0);
/** What someone has usually gained after this many levels. */
export const usualGains = (kit: Kit, levels: number) => Object.fromEntries(KEYS.map((k) => [k, Math.round(average(kit.growth[k]) * levels)])) as unknown as Gains;

/** This far behind what is usual, the next roll is the best one. */
const TOO_FAR_BEHIND: Gains = { hp: 5, mp: 5, att: 3, def: 3, agi: 3 };

/** One level-up. `levels` and `soFar` are what they gained since they joined, before this one. */
export function rollKitLevel(kit: Kit, levels: number, soFar: Gains, rng: RngFn): Gains {
  const roll = (k: keyof Gains) => {
    const odds = kit.growth[k];
    if (average(odds) * levels - soFar[k] >= TOO_FAR_BEHIND[k]) return odds.reduce((best, p, i) => (p > 0 ? i : best), 0);
    let left = rng();
    for (let i = 0; i < odds.length; i++) {
      left -= odds[i];
      if (left < 0) return i;
    }
    return 0;
  };
  const got = Object.fromEntries(KEYS.map((k) => [k, roll(k)])) as unknown as Gains;
  // No level is ever empty.
  return KEYS.some((k) => got[k] > 0) ? got : { ...got, [kit.favorite]: 1 };
}

const RANGES: Record<WeaponKind, [number, number]> = { none: [1, 1], sword: [1, 1], axe: [1, 1], staff: [1, 1], dagger: [1, 1], spear: [1, 2], bow: [2, 3], gun: [1, 2] };
/** The nearest and farthest square a weapon hits. One of its own `reach` changes the farthest. */
export const rangeOf = (kind: WeaponKind, reach?: number): [number, number] => [RANGES[kind][0], Math.max(RANGES[kind][0], reach ?? RANGES[kind][1])];

/** Bare fists get stronger with their owner, since there is nothing better to buy. */
export function fistsOf(kit: Kit, level: number): number {
  if (!kit.fists) return 0;
  const [early, mid, late] = kit.fists;
  const between = (a: number, b: number, k: number) => Math.round(a + (b - a) * Math.max(0, Math.min(1, k)));
  return level <= 20 ? between(early, mid, (level - 1) / 19) : between(mid, late, (level - 20) / 20);
}

const NUMERAL = / (?:I|II|III|IV|V)(?=:|$)/;
/** A spell as it is picked in battle: once by name, and then which level, or which element. */
export interface SpellGroup { name: string; by: 'level' | 'element'; steps: Skill[] }
export function groupSpells(skills: readonly Skill[]): SpellGroup[] {
  const groups = new Map<string, SpellGroup>();
  for (const s of skills) {
    const [base, element] = s.id.split(':');
    const family = base.replace(/_\d+$/, '');
    // With levels and elements both, each element is a spell of its own.
    const levels = family !== base;
    const key = levels && element ? `${family}:${element}` : family;
    const name = levels ? s.name.replace(NUMERAL, '') : s.name.split(':')[0];
    const group = groups.get(key) ?? { name, by: element && !levels ? 'element' as const : 'level' as const, steps: [] };
    group.steps.push(s);
    groups.set(key, group);
  }
  for (const g of groups.values()) if (g.by === 'level') g.steps.sort((a, b) => a.id.localeCompare(b.id));
  return [...groups.values()];
}
/** The number after a spell's name. */
export const levelOf = (skill: Pick<Skill, 'id'>) => Number(skill.id.split(':')[0].match(/_(\d+)$/)?.[1] ?? 1);

type Payer = { mp: number; hp: number; stats: Pick<StatBlock, 'hp' | 'mp'> };
/** Those with magic pay magic. Everyone else pays with a part of their health. */
export function costOf(skill: Pick<Skill, 'mpCost' | 'hpPct'>, who: Pick<Payer, 'stats'>): { mp: number; hp: number } {
  if (skill.hpPct && (!skill.mpCost || !who.stats.mp)) return { mp: 0, hp: Math.max(1, Math.round((who.stats.hp * skill.hpPct) / 100)) };
  return { mp: skill.mpCost, hp: 0 };
}
export const costWords = (skill: Pick<Skill, 'mpCost' | 'hpPct'>, who: Pick<Payer, 'stats'>) => {
  const { mp, hp } = costOf(skill, who);
  return mp ? `${mp} MP` : hp ? `${hp} HP` : '';
};
export const canPay = (skill: Pick<Skill, 'mpCost' | 'hpPct'>, who: Payer) => who.mp >= costOf(skill, who).mp;
/** Paying with health never takes the last point. Returns how to give it back. */
export function pay(skill: Pick<Skill, 'mpCost' | 'hpPct'>, who: Payer): () => void {
  const { mp, hp } = costOf(skill, who);
  const before = { mp: who.mp, hp: who.hp };
  who.mp -= mp;
  if (hp) who.hp = Math.max(1, who.hp - hp);
  return () => { who.mp = before.mp; who.hp = before.hp; };
}
