import type { HitLook, WeaponKind } from '../schemas/gameSchemas';
import type { SfxKind } from './audio';

/** The sounds that come with the game, made by scripts/make_sounds.py. Until a file has arrived, or without one, a simple tone plays. */
export const STARTER_SOUNDS = [
  'windup', 'swing', 'arrow', 'claw', 'bite', 'hit', 'crit', 'miss', 'ko', 'burst', 'steal',
  'cast', 'ice', 'fire', 'earth', 'lightning', 'holy', 'fairy', 'snap', 'item',
  'ui_move', 'ui_confirm', 'ui_cancel', 'ui_error', 'cursor_lock', 'victory', 'defeat',
  'step', 'portal', 'coin', 'crate_push', 'switch_click', 'forge_clang', 'recruit_fanfare', 'promote_fanfare',
] as const satisfies readonly SfxKind[];
export const starterFile = (kind: SfxKind) => ((STARTER_SOUNDS as readonly string[]).includes(kind) ? `/assets/approved/audio/sfx/${kind}.mp3` : undefined);

/** Every sound the game plays, by its own file or the starter one. */
export function soundFiles(own: Readonly<Record<string, string>> = {}): Array<{ kind: SfxKind; file: string }> {
  return SOUND_GROUPS.flatMap((g) => g.sounds.flatMap(({ kind }) => {
    const file = own[kind] ?? starterFile(kind);
    return file ? [{ kind, file }] : [];
  }));
}

/** What a blow sounds like on its way. */
export function swingSound(ranged: boolean, weapon: WeaponKind, hit: HitLook = 'slash'): SfxKind {
  if (ranged) return weapon === 'none' || weapon === 'staff' ? 'swing' : 'arrow';
  return hit === 'claw' || hit === 'bite' ? hit : 'swing';
}

export interface SoundSpot { kind: SfxKind; name: string; ask: string; seconds?: number }
export const SOUND_GROUPS: Array<{ name: string; sounds: SoundSpot[] }> = [
  { name: 'Fighting', sounds: [
    { kind: 'windup', name: 'Getting ready to strike', ask: 'Cloth and leather rustling as someone raises a weapon' },
    { kind: 'swing', name: 'Weapon swing', ask: 'A sword swinging fast through the air' },
    { kind: 'arrow', name: 'Shooting', ask: 'A bow letting go of an arrow, and the arrow flying past' },
    { kind: 'claw', name: 'Claws', ask: 'Sharp claws slashing through the air' },
    { kind: 'bite', name: 'Bite', ask: 'A monster snapping its jaws shut' },
    { kind: 'hit', name: 'Getting hit', ask: 'A blade striking armor, short and heavy' },
    { kind: 'crit', name: 'Critical hit', ask: 'A huge crushing blow with ringing metal' },
    { kind: 'miss', name: 'Miss', ask: 'A weapon whooshing past without hitting' },
    { kind: 'ko', name: 'Someone falls', ask: 'A short grunt and a body dropping to the ground' },
    { kind: 'burst', name: 'The defeated vanish', ask: 'A soft magical explosion that fades away' },
    { kind: 'steal', name: 'Stealing', ask: 'Quick fingers grabbing a small pouch' },
  ] },
  { name: 'Spells', sounds: [
    { kind: 'cast', name: 'Casting', ask: 'Magic energy gathering and rising' },
    { kind: 'ice', name: 'Ice', ask: 'Ice shattering with a cold wind' },
    { kind: 'fire', name: 'Fire', ask: 'A ball of fire roaring and bursting' },
    { kind: 'earth', name: 'Earth', ask: 'Rocks rumbling and crashing down' },
    { kind: 'lightning', name: 'Lightning', ask: 'A sharp crack of lightning with thunder' },
    { kind: 'holy', name: 'Healing', ask: 'Gentle warm chimes, healing light' },
    { kind: 'fairy', name: 'The healing light flies in', ask: 'A soft airy whoosh of a tiny fairy flying past, with sparkling bells', seconds: 1 },
    { kind: 'snap', name: 'Fingers snapping', ask: 'One sharp snap of the fingers, echoing in a large hall', seconds: 1 },
    { kind: 'item', name: 'Using an item', ask: 'A small glass bottle opening and a sip' },
  ] },
  { name: 'Menus', sounds: [
    { kind: 'ui_move', name: 'Moving between choices', ask: 'A tiny soft click', seconds: 0.5 },
    { kind: 'ui_confirm', name: 'Choosing', ask: 'A bright short menu blip', seconds: 0.5 },
    { kind: 'ui_cancel', name: 'Going back', ask: 'A short low menu blip', seconds: 0.5 },
    { kind: 'ui_error', name: 'Not allowed', ask: 'A short dull buzz', seconds: 0.5 },
    { kind: 'cursor_lock', name: 'The next turn begins', ask: 'A short snap, like a lock closing', seconds: 0.5 },
    { kind: 'victory', name: 'Battle won', ask: 'A short triumphant brass fanfare', seconds: 3.2 },
    { kind: 'defeat', name: 'Battle lost', ask: 'A short sad horn melody', seconds: 3.2 },
  ] },
  { name: 'Walking and things', sounds: [
    { kind: 'step', name: 'Footstep', ask: 'One soft footstep on grass', seconds: 0.5 },
    { kind: 'portal', name: 'Going through a door', ask: 'A wooden door opening' },
    { kind: 'coin', name: 'Gold or an item found', ask: 'A few gold coins clinking' },
    { kind: 'crate_push', name: 'Pushing a crate', ask: 'A wooden crate scraping over stone' },
    { kind: 'switch_click', name: 'A crate in its place', ask: 'A stone switch clicking down' },
    { kind: 'forge_clang', name: 'The smith at work', ask: 'A hammer striking an anvil' },
    { kind: 'recruit_fanfare', name: 'Someone joins', ask: 'A short cheerful trumpet fanfare', seconds: 3.2 },
    { kind: 'promote_fanfare', name: 'A promotion', ask: 'A short proud orchestral fanfare', seconds: 3.2 },
  ] },
];
