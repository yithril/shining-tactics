import type { HitLook, WeaponKind } from '../schemas/gameSchemas';
import type { SfxKind } from './audio';

/** The sounds that come with the game, made by scripts/make_sounds.py. Until a file has arrived, or without one, a simple tone plays. */
export const STARTER_SOUNDS = [
  'windup', 'swing', 'arrow', 'claw', 'bite', 'hit', 'crit', 'miss', 'ko', 'burst', 'steal',
  'cast', 'ice', 'fire', 'earth', 'lightning', 'holy', 'fairy', 'snap', 'item',
  'ui_move', 'ui_confirm', 'ui_cancel', 'ui_error', 'cursor_lock', 'victory', 'defeat',
  'charge_fire', 'charge_ice', 'charge_lightning', 'charge_shadow', 'spell_fly', 'fire_big', 'ice_big', 'lightning_big', 'shadow', 'shadow_big', 'poison', 'boon', 'boon_big', 'ward', 'hex', 'hex_big', 'lullaby', 'wings',
  'doom_dark', 'doom_crack', 'doom_eye', 'doom_heart', 'doom_hands', 'doom_shriek', 'doom_draw', 'doom_blast',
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
    { kind: 'wings', name: 'Wings beating', ask: 'Two heavy beats of large feathered wings', seconds: 0.8 },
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
  { name: 'Strong magic', sounds: [
    { kind: 'charge_fire', name: 'Fire gathering', ask: 'Fire gathering and growing over a low brass chord', seconds: 1.5 },
    { kind: 'charge_ice', name: 'Ice gathering', ask: 'Ice crystals growing, with an eerie cold hum', seconds: 1.5 },
    { kind: 'charge_lightning', name: 'Lightning gathering', ask: 'Electric crackling that rises and rises', seconds: 1.5 },
    { kind: 'charge_shadow', name: 'Shadow gathering', ask: 'A dark dissonant hum drawing closer', seconds: 1.5 },
    { kind: 'spell_fly', name: 'A spell flying', ask: 'A heavy ball of magic rushing past', seconds: 0.8 },
    { kind: 'fire_big', name: 'Strong fire', ask: 'A tower of fire exploding, with drums and low brass', seconds: 2.5 },
    { kind: 'ice_big', name: 'Strong ice', ask: 'Giant ice crystals crashing down and shattering', seconds: 2.5 },
    { kind: 'lightning_big', name: 'Strong lightning', ask: 'Several lightning strikes with long rolling thunder', seconds: 3 },
    { kind: 'shadow', name: 'Shadow', ask: 'A dark heavy pulse that sinks away', seconds: 1.5 },
    { kind: 'shadow_big', name: 'Strong shadow', ask: 'A huge dark blow with dissonant low brass', seconds: 2.5 },
    { kind: 'poison', name: 'Poison', ask: 'Thick bubbling poison and hissing fumes', seconds: 1.6 },
    { kind: 'boon', name: 'A blessing', ask: 'A noble horn call with warm shimmering light', seconds: 1.8 },
    { kind: 'boon_big', name: 'A great blessing', ask: 'Heroic brass swelling with drums and a cymbal', seconds: 2.5 },
    { kind: 'ward', name: 'A shield closing', ask: 'Heavy magic plates locking together with a ringing hum', seconds: 1.8 },
    { kind: 'hex', name: 'A curse', ask: 'An eerie falling whisper with low dissonant strings', seconds: 1.8 },
    { kind: 'hex_big', name: 'A great curse', ask: 'Ghostly wailing over low brass and war drums', seconds: 2.5 },
    { kind: 'lullaby', name: 'Sleep', ask: 'A slow dreamy music box sinking into a deep hum', seconds: 2.2 },
  ] },
  { name: 'Cataclysm', sounds: [
    { kind: 'doom_dark', name: 'The light goes out', ask: 'A huge low gong as all light fades', seconds: 3 },
    { kind: 'doom_crack', name: 'The ground tears open', ask: 'The ground cracking and tearing apart', seconds: 2.5 },
    { kind: 'doom_eye', name: 'The eye opens', ask: 'A monstrous low growl with terrifying brass', seconds: 2.5 },
    { kind: 'doom_heart', name: 'It looks for you', ask: 'One slow deep heartbeat', seconds: 0.7 },
    { kind: 'doom_hands', name: 'The dead reach up', ask: 'A wailing choir of the dead over war drums', seconds: 2.5 },
    { kind: 'doom_shriek', name: 'Bats and spirits', ask: 'Dark spirits shrieking past among a cloud of bats', seconds: 2.5 },
    { kind: 'doom_draw', name: 'All light is drawn in', ask: 'A sound sucked backward, rising, then cut off', seconds: 1.7 },
    { kind: 'doom_blast', name: 'The end', ask: 'An enormous explosion with orchestra and long rumbling', seconds: 4 },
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
