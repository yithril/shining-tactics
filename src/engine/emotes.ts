import type { SfxKind } from './audio';

/** The feelings anyone can show over their head in a scene, in the order they stand in the picture. */
export const EMOTES = [
  'surprised', 'puzzled', 'sweat', 'scared', 'embarrassed', 'happy', 'love', 'angry',
  'sad', 'idea', 'sleepy', 'speechless', 'gloomy', 'cheerful', 'dizzy', 'heartbroken',
] as const;
export type Emote = (typeof EMOTES)[number];

export const EMOTE_NAMES: Record<Emote, string> = {
  surprised: 'Surprised', puzzled: 'Puzzled', sweat: 'Oh my god (sweat drop)', scared: 'Scared', embarrassed: 'Embarrassed', happy: 'Happy',
  love: 'In love', angry: 'Angry', sad: 'Sad', idea: 'Has an idea', sleepy: 'Sleepy', speechless: 'Speechless', gloomy: 'Gloomy',
  cheerful: 'Cheerful', dizzy: 'Dizzy', heartbroken: 'Heartbroken',
};

/** How the body moves with it. */
export type Shiver = 'hop' | 'tremble' | 'stomp' | 'sink' | 'sway' | 'shrink' | 'still';
export const EMOTE_BODY: Record<Emote, Shiver> = {
  surprised: 'hop', puzzled: 'sway', sweat: 'shrink', scared: 'tremble', embarrassed: 'sway', happy: 'hop', love: 'sway', angry: 'stomp',
  sad: 'sink', idea: 'hop', sleepy: 'sink', speechless: 'still', gloomy: 'sink', cheerful: 'hop', dizzy: 'sway', heartbroken: 'sink',
};

/** How long a feeling is shown before the scene goes on by itself. */
export const EMOTE_MS = 1500;

/** Whether someone could show it: there they are, they are not on this map, or the map is not up yet. */
export type Felt = 'shown' | 'gone' | 'wait';

export const EMOTE_SOUND: Record<Emote, SfxKind> = {
  surprised: 'feel_start', idea: 'feel_start', puzzled: 'feel_wonder', dizzy: 'feel_wonder', speechless: 'feel_wonder', sweat: 'feel_drop', embarrassed: 'feel_drop',
  scared: 'feel_shiver', happy: 'feel_glad', cheerful: 'feel_glad', love: 'feel_glad', angry: 'feel_angry', sad: 'feel_sigh', sleepy: 'feel_sigh', gloomy: 'feel_sigh', heartbroken: 'feel_sigh',
};
