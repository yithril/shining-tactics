import type { ItemDef, Skill } from '../schemas/gameSchemas';

export type MenuIconKind =
  | 'attack' | 'magic' | 'item' | 'stay' | 'skills'
  // Spells and moves
  | 'charge' | 'ice' | 'fire' | 'lightning' | 'earth' | 'heal' | 'haste' | 'slow' | 'steal' | 'egress' | 'more'
  // Things
  | 'herb' | 'drink' | 'axe' | 'spear' | 'bow' | 'staff' | 'gem';

/** The picture for a spell's square: what it does if that is special, otherwise its element. */
export function spellIcon(skill: Skill): MenuIconKind {
  if (skill.effects.includes('egress')) return 'egress';
  if (skill.effects.includes('steal')) return 'steal';
  if (skill.effects.includes('heal')) return 'heal';
  if (skill.effects.includes('apply_haste')) return 'haste';
  if (skill.effects.includes('apply_slow') && !skill.effects.includes('damage')) return 'slow';
  if (skill.effects.includes('strike') || skill.effects.includes('execute')) return 'attack';
  if (skill.gives?.some((g) => g.id === 'hasted')) return 'haste';
  if (skill.effects.includes('condition') && skill.element === 'none') return 'magic';
  if (skill.element === 'holy') return 'heal';
  if (skill.element === 'shadow') return 'magic';
  return skill.element === 'none' ? 'charge' : skill.element;
}

export function itemIcon(item: ItemDef): MenuIconKind {
  if (item.kind === 'story') return 'gem';
  if (item.kind === 'shield') return 'stay';
  if (item.kind === 'ring') return 'gem';
  if (item.kind === 'consumable') return item.statBonus.healHp ? 'herb' : 'drink';
  const kind = item.weaponKind ?? 'sword';
  if (kind === 'gun') return 'bow';
  return kind === 'sword' || kind === 'none' || kind === 'dagger' ? 'attack' : kind;
}
