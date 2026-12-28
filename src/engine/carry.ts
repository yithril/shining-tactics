import type { BattleMap, Carried, CharacterDef, ItemDef, StatBlock } from '../schemas/gameSchemas';

type Placement = Pick<BattleMap['placements'][number], 'gear' | 'carries'>;

/** What someone holds in this battle: their own for this square, or what they usually have. */
export const gearOf = (c: Pick<CharacterDef, 'gear'>, p?: Placement) => p?.gear ?? c.gear ?? {};
/** What someone has on them in this battle. */
export const carriesOf = (c: Pick<CharacterDef, 'carries'>, p?: Placement): Carried[] => p?.carries ?? c.carries ?? [];

/** Too important to sell. */
export const cantSell = (item: ItemDef | undefined) => item?.kind === 'story' || Boolean(item?.oneOfAKind);

/** Their numbers with what they hold added on. */
export function withGear(stats: StatBlock, gear: CharacterDef['gear'], items: readonly ItemDef[]): StatBlock {
  const held = [gear?.weaponId, gear?.shieldId].flatMap((id) => items.find((i) => i.id === id)?.statBonus ?? []);
  const sum = (k: 'att' | 'def' | 'mp') => held.reduce((n, b) => n + (b[k] ?? 0), 0);
  return { ...stats, att: stats.att + sum('att'), def: stats.def + sum('def'), mp: stats.mp + sum('mp') };
}

export const STEAL_ODDS: Record<Carried['steal'], number> = { easy: 90, normal: 60, hard: 35, never: 0 };

/** The chance out of 100. Quick hands help a little, and so does a slow victim. */
export function stealOdds(steal: Carried['steal'], thiefAgi: number, victimAgi: number): number {
  if (steal === 'never') return 0;
  return Math.max(10, Math.min(95, STEAL_ODDS[steal] + Math.max(-15, Math.min(15, (thiefAgi - victimAgi) * 2))));
}

export interface Holder { battleId: string; battle: string; characterId: string; name: string; at: number; how: 'holds' | 'carries' }

/** Every monster on a battle map that has an item on them. */
export function holdersOf(d: { battleMaps: readonly BattleMap[]; characters: readonly CharacterDef[] }, itemId: string): Holder[] {
  return d.battleMaps.flatMap((m) => m.placements.flatMap((p, at): Holder[] => {
    const c = d.characters.find((x) => x.id === p.characterId);
    if (!c) return [];
    const who = { battleId: m.id, battle: m.name, characterId: c.id, name: c.name, at };
    const gear = gearOf(c, p);
    return [
      ...(gear.weaponId === itemId || gear.shieldId === itemId ? [{ ...who, how: 'holds' as const }] : []),
      ...(carriesOf(c, p).some((x) => x.itemId === itemId) ? [{ ...who, how: 'carries' as const }] : []),
    ];
  }));
}
