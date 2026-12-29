import type { HitLook, WeaponKind } from '../schemas/gameSchemas';
import type { SfxKind } from './audio';

/** The sounds that come with the game, made by scripts/make_sounds.py. Until a file has arrived, or without one, a simple tone plays. */
export const STARTER_SOUNDS = [
  'windup', 'swing', 'arrow', 'gunshot', 'claw', 'bite', 'hit', 'crit', 'miss', 'ko', 'burst', 'steal',
  'cast', 'ice', 'fire', 'earth', 'lightning', 'holy', 'fairy', 'snap', 'item',
  'ui_move', 'ui_confirm', 'ui_cancel', 'ui_error', 'cursor_lock', 'victory', 'defeat',
  'charge_fire', 'charge_ice', 'charge_lightning', 'charge_shadow', 'spell_fly', 'fire_big', 'ice_big', 'lightning_big', 'shadow', 'shadow_big', 'poison', 'boon', 'boon_big', 'ward', 'hex', 'hex_big', 'lullaby', 'wings',
  'fire_sizzle', 'fire_swirl', 'fire_whoosh', 'fire_dive', 'fire_boom', 'burning', 'burning_long', 'phoenix',
  'doom_dark', 'doom_crack', 'doom_eye', 'doom_heart', 'doom_hands', 'doom_shriek', 'doom_eerie', 'doom_wail', 'doom_laugh', 'doom_imps', 'doom_draw', 'doom_blast',
  'feel_start', 'feel_wonder', 'feel_drop', 'feel_shiver', 'feel_glad', 'feel_angry', 'feel_sigh',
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
  if (weapon === 'gun') return 'gunshot';
  if (ranged) return weapon === 'none' || weapon === 'staff' ? 'swing' : 'arrow';
  return hit === 'claw' || hit === 'bite' ? hit : 'swing';
}

export interface SoundSpot { kind: SfxKind; name: string; ask: string; seconds?: number }
export const SOUND_GROUPS: Array<{ name: string; sounds: SoundSpot[] }> = [
  { name: 'Fighting', sounds: [
    { kind: 'windup', name: 'Getting ready to strike', ask: 'Cloth and leather rustling as someone raises a weapon' },
    { kind: 'swing', name: 'Weapon swing', ask: 'A sword swinging fast through the air' },
    { kind: 'arrow', name: 'Shooting', ask: 'A bow letting go of an arrow, and the arrow flying past' },
    { kind: 'gunshot', name: 'Firing a gun', ask: 'An old blunderbuss going off with a deep bang' },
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
  { name: 'Blaze', sounds: [
    { kind: 'fire_sizzle', name: 'Red sparkles', ask: 'Sizzling sparks that rise and rise, just before an explosion', seconds: 1.5 },
    { kind: 'fire_swirl', name: 'Flames circling', ask: 'Roaring flames circling faster and faster around someone, crackling', seconds: 2.7 },
    { kind: 'fire_whoosh', name: 'Fire rushing away', ask: 'A ball of fire whooshing past', seconds: 1 },
    { kind: 'phoenix', name: 'The phoenix calls', ask: 'The proud, echoing cry of a giant bird of fire', seconds: 2 },
    { kind: 'fire_dive', name: 'The phoenix dives', ask: 'A burning bird rushing down through the air', seconds: 0.9 },
    { kind: 'fire_boom', name: 'The explosion', ask: 'A deep fiery explosion with a rolling echo', seconds: 2.5 },
    { kind: 'burning', name: 'Burning after it', ask: 'A small fire crackling and dying away', seconds: 2.8 },
    { kind: 'burning_long', name: 'Burning for a long time', ask: 'A big fire roaring and crackling, slowly dying away', seconds: 4.4 },
  ] },
  { name: 'Cataclysm', sounds: [
    { kind: 'doom_dark', name: 'The light goes out', ask: 'A huge low gong as all light fades', seconds: 3 },
    { kind: 'doom_crack', name: 'The ground tears open', ask: 'The ground cracking and tearing apart', seconds: 2.5 },
    { kind: 'doom_eye', name: 'The eye opens', ask: 'A monstrous low growl over a dark uneasy hum', seconds: 2.5 },
    { kind: 'doom_heart', name: 'It looks for you', ask: 'One slow deep heartbeat', seconds: 0.7 },
    { kind: 'doom_hands', name: 'The dead reach up', ask: 'A wailing choir of the dead, rising out of the ground', seconds: 2.5 },
    { kind: 'doom_shriek', name: 'Bats and spirits', ask: 'Dark spirits shrieking past among a cloud of bats', seconds: 2.5 },
    { kind: 'doom_eerie', name: 'Something is wrong', ask: 'An eerie quiet bed: a low throb, glassy notes sliding out of tune, whispers, a broken music box', seconds: 11 },
    { kind: 'doom_wail', name: 'Wailing underneath', ask: 'Lost souls wailing quietly far away, low and long, with faint laughter behind them', seconds: 8.5 },
    { kind: 'doom_laugh', name: 'It laughs', ask: 'A slow, guttural, gravelly demon laugh, very deep, echoing', seconds: 3 },
    { kind: 'doom_imps', name: 'Little demons laughing', ask: 'Small demons cackling, some near and some far, coming and going', seconds: 4 },
    { kind: 'doom_draw', name: 'All light is drawn in', ask: 'A sound sucked backward, rising, then cut off', seconds: 1.7 },
    { kind: 'doom_blast', name: 'The end', ask: 'An enormous explosion, loud for a moment, then a fading rumble', seconds: 4 },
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
  { name: 'Feelings in scenes', sounds: [
    { kind: 'feel_start', name: 'Surprised, or an idea', ask: 'A short startled pluck of strings', seconds: 0.6 },
    { kind: 'feel_wonder', name: 'Puzzled, dizzy or speechless', ask: 'Two soft wondering plucked notes', seconds: 0.8 },
    { kind: 'feel_drop', name: 'Oh my god, or embarrassed', ask: 'One slow drop of water with a small sinking note', seconds: 0.8 },
    { kind: 'feel_shiver', name: 'Scared', ask: 'Low strings trembling with fear', seconds: 1.1 },
    { kind: 'feel_glad', name: 'Happy, cheerful or in love', ask: 'A small warm run of chimes', seconds: 0.9 },
    { kind: 'feel_angry', name: 'Angry', ask: 'Two short low brass stabs', seconds: 0.7 },
    { kind: 'feel_sigh', name: 'Sad, gloomy, sleepy or heartbroken', ask: 'Two low notes sinking slowly', seconds: 1.4 },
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
