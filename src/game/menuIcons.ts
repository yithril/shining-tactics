import type { ItemDef, Skill } from '../schemas/gameSchemas';

/** Skills with a picture of their own, by id without the level. */
const OWN = [
  'blaze', 'inferno', 'combustion', 'blizzard', 'freeze_spray', 'ice_shield', 'deep_freeze', 'shock', 'lightning_bolt', 'storm', 'lightning_form',
  'shadow_bolt', 'life_drain', 'weakness', 'shadow_step', 'sleep', 'confusion', 'charm', 'fear', 'poison', 'miasma', 'plague', 'corrode', 'antidote',
  'dispel', 'resurrect', 'shield', 'boost', 'elemental_shield', 'smite_undead', 'divine_protection', 'divine_favor', 'trample', 'meditation', 'taunt',
  'cleave', 'backstab', 'poison_weapon', 'vanish', 'execute', 'shadow_strike', 'soul_rend', 'blood_pact', 'sacrifice', 'cataclysm', 'pin_shot',
  'long_shot', 'volley', 'bomb', 'grappling_hook', 'smoke_screen', 'lunge', 'disarm', 'dive', 'thrash', 'devour', 'angry_charge', 'spine_burst',
  'feast', 'the_big_one', 'into_the_shell', 'blood_price', 'rally', 'breath_fire', 'breath_ice', 'breath_lightning',
] as const;

export type MenuIconKind =
  | (typeof OWN)[number]
  | 'attack' | 'magic' | 'item' | 'stay' | 'skills'
  // Spells and moves
  | 'charge' | 'ice' | 'fire' | 'lightning' | 'earth' | 'heal' | 'haste' | 'slow' | 'steal' | 'egress' | 'more'
  // Things
  | 'herb' | 'drink' | 'axe' | 'spear' | 'bow' | 'staff' | 'gem';

/** The picture for a spell's square: its own, or for a skill made later, what it does or its element. */
export function spellIcon(skill: Skill): MenuIconKind {
  const [base, element] = skill.id.split(':');
  const family = base.replace(/_\d+$/, '');
  const name = family === 'dragon_breath' ? `breath_${element ?? skill.element}` : family;
  const own = OWN.find((x) => x === name);
  // Choosing an element shows that element.
  if (own && !(family === 'elemental_shield' && element)) return own;
  if (skill.effects.includes('egress')) return 'egress';
  if (skill.effects.includes('steal')) return 'steal';
  if (skill.effects.includes('heal')) return 'heal';
  if (skill.effects.includes('apply_haste')) return 'haste';
  if (skill.effects.includes('apply_slow') && !skill.effects.includes('damage')) return 'slow';
  if (skill.effects.includes('strike') || skill.effects.includes('execute')) return 'attack';
  if (skill.gives?.some((g) => g.id === 'hasted')) return 'haste';
  if (skill.effects.includes('condition') && skill.element === 'none') return 'magic';
  if (skill.element === 'holy') return 'heal';
  if (skill.element === 'shadow') return 'shadow_bolt';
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
