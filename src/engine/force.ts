import type { BattleMap, CharacterDef, ItemDef, Kit, TileDef } from '../schemas/gameSchemas';
import type { HeroProgress } from './growth';
import { gearBonus, type EconomyState, type GearSlot } from './economy';
import { codeAt } from './layers';
import { getTileMovementCost } from './tiles';
import { lookOf, weaponOf, type Look, type Weapon } from './looks';
import { fistsOf, rangeOf } from './kit';
import { isFallen, getMemberDisciplines, getMemberProgress, getMemberPromotion, type RecruitCandidate, type RosterState } from './roster';

/** A hero as they go into battle: levels, promotion and gear already added. */
export interface Fighter extends CharacterDef {
  exp?: number;
  title?: string;
  look?: Look;
  weapon?: Weapon;
  promoted?: boolean;
  /** What their gear does besides changing numbers. */
  charms?: { dodge: number; hurts: number; casts: Array<{ skillId: string; by: string }> };
  grown?: { levels: number; gains: HeroProgress['gains'] };
}

/** Heroes as the HQ sees them. */
export function toCandidates(characters: readonly CharacterDef[]): RecruitCandidate[] {
  return characters
    .filter((c) => c.faction === 'player')
    .map((c) => ({
      id: c.id,
      name: c.name,
      isLeader: c.isLeader,
      level: c.level,
      disciplines: c.disciplines,
      kit: c.kit,
      promotions: c.promotions,
      joins: c.joins ?? 'ask',
      minBond: c.minBond ?? 0,
      startBond: c.startBond ?? 0,
      rivalId: c.rivalId,
      quote: c.quote ?? '',
      palette: c.spritePalette,
      wisp: c.wispColor ?? c.spritePalette.accent,
    }));
}

/** The living heroes picked at HQ, with promotions and gear applied, leader first. */
export function buildForce(
  characters: readonly CharacterDef[],
  roster: RosterState,
  economy: EconomyState,
  items: readonly ItemDef[] = [],
): Fighter[] {
  return roster.activeIds
    .filter((id) => !isFallen(roster, id))
    .map((id) => characters.find((c) => c.id === id && c.faction === 'player'))
    .filter((c): c is CharacterDef => Boolean(c))
    .sort((a, b) => Number(b.isLeader) - Number(a.isLeader))
    .map((c) => {
      const gear = gearBonus(economy, c.id);
      const { level, exp, gains } = getMemberProgress(roster, c.id);
      const promotion = getMemberPromotion(roster, c.id);
      const worn = (slot: GearSlot) => {
        const own = economy.inventory.find((i) => i.instanceId === economy.worn[c.id]?.[slot]);
        return items.find((i) => i.id === own?.itemId);
      };
      const on = (['weapon', 'ring'] as const).flatMap((s) => worn(s) ?? []);
      const sum = (k: 'mov' | 'dodge' | 'hurts') => on.reduce((n, i) => n + (i[k] ?? 0), 0);
      const charms = { dodge: sum('dodge'), hurts: sum('hurts'), casts: on.flatMap((i) => (i.casts ? [{ skillId: i.casts, by: i.name }] : [])) };
      const weapon = weaponOf(worn('weapon'), worn('shield'));
      return {
        ...c,
        level,
        exp,
        title: promotion?.name || undefined,
        look: lookOf(c, promotion),
        weapon,
        ...(charms.dodge || charms.hurts || charms.casts.length ? { charms } : {}),
        ...(c.kit ? { weaponRange: rangeOf(weapon.kind, worn('weapon')?.reach), promoted: Boolean(promotion), grown: { levels: level - c.level, gains } } : { disciplines: getMemberDisciplines(roster, c.id) }),
        stats: {
          ...c.stats,
          mov: Math.max(1, c.stats.mov + sum('mov')),
          hp: c.stats.hp + gains.hp,
          agi: c.stats.agi + gains.agi + gear.agi,
          att: c.stats.att + gains.att + gear.att + (c.kit && weapon.kind === 'none' ? fistsOf(c.kit, level) : 0),
          def: c.stats.def + gains.def + gear.def,
          mp: c.stats.mp + gains.mp + gear.mp,
        },
      };
    });
}

/** Heroes use the kinds of weapon in their kit. Everyone else goes by class. */
export function canWear(item: ItemDef | undefined, disciplines: readonly string[], kit?: Kit): boolean {
  if (!item) return false;
  if (kit && item.casters && !kit.growth.mp.slice(1).some((p) => p > 0)) return false;
  if (kit) return item.kind !== 'weapon' || kit.weapons.includes(item.weaponKind ?? 'sword');
  return !item.usableBy?.length || item.usableBy.some((d) => disciplines.includes(d));
}

/** What stops a battle from being playable, in plain words. */
export function battleProblems(map: BattleMap, characters: readonly CharacterDef[], tiles: readonly TileDef[] = []): string[] {
  const out: string[] = [];
  if (map.startSquares.length === 0) out.push('Add at least one start square for the heroes.');
  const enemies = map.placements.filter((p) => characters.find((c) => c.id === p.characterId)?.faction === 'enemy');
  if (enemies.length === 0) out.push('Add at least one enemy.');
  if (map.win.kind === 'target' && !enemies.some((p) => p.characterId === map.win.characterId)) {
    out.push('Choose which enemy must fall, and place them on the map.');
  }
  const tileAt = (p: { col: number; row: number }) => tiles.find((t) => t.code === codeAt(map, p.col, p.row));
  for (const p of map.placements) {
    const c = characters.find((x) => x.id === p.characterId);
    const tile = tileAt(p);
    if (c && tile && getTileMovementCost(tile, c.movementClass) === null) out.push(`${c.name} can't stand on ${tile.name}. Move them to another square.`);
  }
  if (map.startSquares.some((p) => tileAt(p)?.moveCosts.foot === null)) out.push('A hero starts on a square that blocks the way. Move it.');
  return out;
}
