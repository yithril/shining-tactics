import { FACE_RULES, NOTHING_ADDED, OWN_BODY, SAME_CREATURE } from './creature';
import { MOVE_PICTURES, type MoveSlot } from './signature';
import { BACKDROP, backdropWords } from './backdrop';
import type { GameStyle } from '../schemas/gameSchemas';
import { ART_KINDS, buildArtRequest, buildPrompt, styleWords } from './artStyle';
import { BATTLE_SIZE, MAP_SIZE, type AttackMotion } from './looks';

/** The pictures one character needs, in the order they are made. */
export type HeroSlot = 'face' | 'front' | 'back' | 'map' | 'battle' | Exclude<AttackMotion, 'swing'>;
export const BODY_SIZE = 128;

export interface PictureRequest {
  path: string;
  body: Record<string, unknown>;
}

const png = (base64: string) => ({ type: 'base64', base64, format: 'png' });
const sized = (base64: string, size: number) => ({ image: png(base64), width: size, height: size });
const reference = (p: SizedPicture, usage_description: string) => ({ image: png(p.base64), size: { width: p.w, height: p.h }, usage_description });
/** Weapons are drawn by the game, so no picture may have one of its own. Always added, never typed. */
const UNARMED = 'Completely unarmed: empty hands, no sword, no weapon, no scabbard, no quiver, no shield, nothing carried on the back. No magic, no smoke, no effects.';
const SAME = 'Keep the species, head, ears, hair, face, clothes, colours and any tail or wings exactly the same in every square.';
const BACK_OF_HEAD = 'From behind, the head shows only the smooth, solid back of the hair, fur or helmet. No eyes, nose, mouth or other part of a face.';
const SAME_ARTIST = 'Use as the example of how to paint: the brightness, the colours, the fine detail, the lighting, the framing and the way they turn. This is a different person. Do not copy the species, face, hair, clothes or anything they wear.';
const SAME_PERSON = 'Who to draw: keep the same species, face, hair, horns, clothes and colours. Do not copy how it is painted. It is too dark and too rough: paint them again, brighter and finer, like the other pictures.';
const colours = (style: GameStyle) => ({ colors: [...style.palette] });

export interface SizedPicture { base64: string; w: number; h: number }

/**
 * The portrait comes from words. Everything after it comes from pictures.
 * `like` are portraits that already look right, so new ones seem painted by the same artist. At this size one picture comes back.
 * `who` is their old portrait, to paint the same person again.
 */
export function faceRequest(style: GameStyle, words: string, pictures: { palette: string; like?: readonly SizedPicture[]; who?: SizedPicture }, seed?: number, creature = false): PictureRequest {
  const described = (prompt: string) => (creature ? prompt.replace(ART_KINDS.portraits.rules, FACE_RULES) : prompt);
  if (pictures.like?.length) {
    const { w, h } = ART_KINDS.portraits;
    return {
      path: '/v2/generate-image-v2',
      body: {
        description: described(buildPrompt(style, 'portraits', words)),
        image_size: { width: w, height: h },
        no_background: false,
        reference_images: [...(pictures.who ? [reference(pictures.who, SAME_PERSON)] : []), ...pictures.like.map((p) => reference(p, SAME_ARTIST))],
        ...(seed === undefined ? {} : { seed }),
      },
    };
  }
  const { path, body } = buildArtRequest(style, 'portraits', words, { palette: pictures.palette }, seed);
  return { path, body: { ...body, ...(typeof body.description === 'string' ? { description: described(body.description) } : {}) } };
}

/** A new picture made from pictures. Up to 170 pixels wide, four come back to choose from. */
const fromPictures = (style: GameStyle, description: string, size: number, reference_images: unknown[], seed?: number): PictureRequest => ({
  path: '/v2/generate-image-v2',
  body: {
    // No words about faces or hair here: those come from the pictures, and words would pull away from them.
    description: `${description} ${styleWords(style, 'scenes')}`,
    image_size: { width: size, height: size },
    no_background: true,
    reference_images,
    target_palette: colours(style),
    ...(seed === undefined ? {} : { seed }),
  },
});

/** What went wrong last time, in the maker's own words. */
const fixing = (note: string) => (note.trim() ? ` Most important, get this right, it was wrong before: ${note.trim().replace(/\.$/, '')}.` : '');

export const frontRequest = (style: GameStyle, face: SizedPicture, seed?: number, fix = '', creature = false): PictureRequest =>
  fromPictures(
    style,
    creature ? `Full picture of this exact creature for a character sheet, at rest and facing directly at the viewer, not turned to either side. ${OWN_BODY} ${NOTHING_ADDED} All of it is in the picture, down to the tips.${fixing(fix)}` : `Full body picture of this exact character for a character sheet, standing straight and facing directly at the viewer. Perfectly front-on: face, chest, hips and feet all point at the viewer, both eyes, both ears and both shoulders evenly visible, not turned to either side. Arms relaxed a little away from the body. ${UNARMED} The whole body from head to feet is in the picture.${fixing(fix)}`,
    BODY_SIZE,
    [reference(face, creature ? 'What the creature is: copy its face, skin, markings and colours exactly. This picture may show only part of it, so finish the rest of its body.' : 'Who the character is: copy the face, hair, clothes and colours exactly. This picture is turned to the side, but draw them facing straight forward. Leave out any weapon.')],
    seed,
  );

export const backRequest = (style: GameStyle, front: SizedPicture, seed?: number, fix = '', creature = false): PictureRequest =>
  fromPictures(
    style,
    creature ? `Rear view of this exact creature, at rest, facing directly away from the viewer. Its eyes and mouth are on the other side and cannot be seen. ${OWN_BODY} ${NOTHING_ADDED} All of it is in the picture, the same size as in the reference.${fixing(fix)}` : `Rear view of this exact character, standing straight, facing directly away from the viewer, not turned to either side. ${BACK_OF_HEAD} ${UNARMED} The whole body from head to feet is in the picture, the same size as in the reference.${fixing(fix)}`,
    BODY_SIZE,
    [reference(front, 'The character seen from the front. Same person, clothes, colours, proportions and size, now facing away from the viewer. Leave out any weapon.')],
    seed,
  );

/** What has to happen in each moment, whatever was typed. */
const BLOW = (side: string) => `The enemy is far to the ${side}, and the blow goes that way. One clear, strong movement with the whole body, then back to the first pose. `;
const MOMENTS: Record<MoveSlot, (side: string) => string> = {
  signature: BLOW,
  attack: BLOW,
  attack2: BLOW,
  attack3: BLOW,
  attack4: BLOW,
  attack5: BLOW,
  steal: (side) => `The person they steal from stands to the ${side}. Sly, light and silent, never a punch, a lunge or a blow, then back to the first pose. `,
  cheap: (side) => `They have just burst in on someone looking the other way, far to the ${side}, and the blow goes that way. Quick and sneaky, then back to the first pose. `,
  cast: (side) => `Gathers power, holds it, then lets it go toward the ${side}, then back to the first pose. `,
  rest: () => 'A calm, slow movement while waiting on the same spot, that ends exactly where it began, so it can repeat without a jump. ',
  hurt: (side) => `Hit hard by something from the ${side}, knocked back, and still in pain at the end. `,
  fallen: () => 'Beaten: loses all strength, falls and stays lying on the ground, not moving at the end. ',
};

/** A move only they do, played from their own ready picture. */
export const moveRequest = (words: string, ready: string, hero: boolean, fix = '', seed?: number, creature = false, slot: MoveSlot = 'signature'): PictureRequest => {
  const clip = (t: string, most: number) => t.trim().replace(/\.$/, '').slice(0, most);
  return {
    path: '/v2/animate-with-text-v3',
    body: {
      first_frame: png(ready),
      action: `${clip(words, 420)}. ${fix.trim() ? `${clip(fix, 200)}. ` : ''}`
        + MOMENTS[slot](hero ? 'left' : 'right')
        + (creature ? 'It keeps its own kind of body and never grows human arms or legs. ' : slot === 'steal' ? 'Both hands are empty, with nimble open fingers. ' : 'The front fist stays closed. ')
        + 'No weapon, no magic and no effects are drawn. The same face, clothes and colours all the time, the whole body inside the picture.',
      frame_count: MOVE_PICTURES[slot],
      ...(slot === 'rest' ? { last_frame: png(ready) } : {}),
      no_background: true,
      write_out_short_action: false,
      ...(seed === undefined ? {} : { seed }),
    },
  };
};

/** A background for fights. The simple scene shows where the ground begins, and the tile what it is made of. */
export const backdropRequest = (style: GameStyle, words: string, pictures: { layout: SizedPicture; ground?: SizedPicture }, seed?: number): PictureRequest => ({
  path: '/v2/generate-image-v2',
  body: {
    description: `${backdropWords(words)}. ${styleWords(style, 'scenes')} Rich colours, soft light and depth, much finer than an old game.`,
    image_size: { width: BACKDROP.w, height: BACKDROP.h },
    no_background: false,
    reference_images: [
      reference(pictures.layout, 'Only the layout: how high the ground begins and how it runs toward the viewer. Do not copy how this simple scene looks.'),
      ...(pictures.ground ? [reference(pictures.ground, 'The ground there, seen from above. Use the same material and colours for the ground.')] : []),
    ],
    ...(seed === undefined ? {} : { seed }),
  },
});

/** One small change to a picture that is nearly right. */
export const changeRequest = (image: string, change: string): PictureRequest => ({
  path: '/v2/edit-image-pixen',
  body: { image: png(image), description: change.trim(), no_background: true },
});

/** How many finished pictures can be changed in one request: fewer when they are bigger. */
export const perRequest = (size: number) => (size <= 64 ? 16 : size <= 80 ? 9 : size <= 128 ? 4 : 1);

const split = <T,>(list: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

const PLACE_ONLY = 'Only where each one goes and how big it is. The plain ovals say nothing about its shape or its pose.';
const GUIDE_ONLY = 'Only the layout: the pose, place and size of each figure, hands and feet included. Do not copy how these simple figures look.';

/** All nine walking pictures as one sheet, so they are drawn together and match. */
export const mapRequest = (style: GameStyle, front: SizedPicture, back: SizedPicture, guide: SizedPicture, seed?: number, fix = '', creature = false, flies = false): PictureRequest =>
  fromPictures(
    style,
    creature ? `Sprite sheet of this exact creature, small and simple for a map, 3 columns and 3 rows, one in each ${MAP_SIZE} by ${MAP_SIZE} square. Top row: facing the viewer. Middle row: side view, all three facing the right edge. Bottom row: seen from behind, moving away, no eyes or mouth. In each row, three moments of how it moves along: ${flies ? 'wings, fins or limbs raised high, then level, then pressed down, always floating' : 'drawn in, at rest, stretched out'}. Same size and same height in every square. ${OWN_BODY} ${SAME_CREATURE} ${NOTHING_ADDED}${fixing(fix)}` : `Sprite sheet of this exact character as a small map character with a big head and short body, 3 columns and 3 rows, one figure in each ${MAP_SIZE} by ${MAP_SIZE} square. Top row: facing the viewer. Middle row: side view, all three facing the right edge. Bottom row: seen from behind, walking away. ${BACK_OF_HEAD.replace('From behind', 'In the bottom row')} In each row: ${flies ? 'floating with wings raised high, wings level, wings pressed down, feet always off the ground' : 'left foot raised, standing still, right foot raised'}. Same size and same height in every square. ${SAME} ${UNARMED}${fixing(fix)}`,
    guide.w,
    [reference(front, 'The character from the front. Copy exactly who this is.'), reference(back, 'The same character from behind.'), reference(guide, creature ? PLACE_ONLY : GUIDE_ONLY)],
    seed,
  );

/**
 * A square sheet of battle poses. Everyone is asked for facing right, because PixelLab is reliable that way round;
 * heroes are flipped afterwards. Heroes are seen from behind, enemies from the front.
 */
export function battleRequest(style: GameStyle, hero: boolean, pictures: { front: SizedPicture; back: SizedPicture; guide: SizedPicture; /** Seen from behind only: the front is not sent, so it cannot be drawn by mistake. `like` is a sheet of them that is already right. */ behind?: { like?: SizedPicture } }, says: readonly string[], castWords = '', seed?: number, fix = '', creature?: { attackWords?: string }): PictureRequest {
  const { front, back, guide, behind } = pictures;
  const cols = guide.w / BATTLE_SIZE;
  const spare = cols * cols - says.length;
  const poses = says.map((s, i) => `${i + 1}) ${s}`).join('; ');
  const attack = creature?.attackWords?.trim();
  const look = creature ? `${OWN_BODY} ${SAME_CREATURE} ${NOTHING_ADDED}` : `${SAME} ${UNARMED}`;
  return fromPictures(
    style,
    `Sprite sheet of this exact character, ${cols} columns and ${cols} rows, one figure in each ${BATTLE_SIZE} by ${BATTLE_SIZE} square, the same size in every square. Every figure stays inside its own square with a clear empty gap around it; no hand, foot or tail reaches another square. ${hero ? 'Always seen from behind at an angle, back toward the viewer, facing toward the right side.' : 'Always seen from the front at an angle, face visible, facing toward the right side.'} Poses from left to right, top to bottom: ${poses}.${spare ? ` The last ${spare} squares are empty.` : ''}${castWords.trim() ? ` In pictures 7 to 9 they are casting, in their own way: ${castWords.trim()}.` : ''}${attack ? ` In pictures 3 to 6 it attacks, in its own way: ${attack.replace(/\.$/, '')}.` : ''} ${look}${fixing(fix)}`,
    guide.w,
    [reference(hero ? back : front, 'The character. Copy exactly who this is.'), ...(hero && behind ? (behind.like ? [reference(behind.like, 'The same character, already drawn from the right side, with everything they wear and have on their back. Match this view, this size and these colours.')] : []) : [reference(hero ? front : back, 'The same character from the other side.')]), reference(guide, creature ? PLACE_ONLY : GUIDE_ONLY)],
    seed,
  );
}

/** The same change on finished pictures, keeping every pose. */
export const extraRequests = (frames: readonly string[], size: number, extra: string): PictureRequest[] =>
  split(frames, perRequest(size)).map((chunk) => ({
    path: '/v2/edit-images-v2',
    body: {
      method: 'edit_with_text',
      edit_images: chunk.map((g) => sized(g, size)),
      image_size: { width: size, height: size },
      description: `${extra.trim()}. Change nothing else.`,
      no_background: true,
    },
  }));
