/** Words for drawing someone who is not shaped like a person: a jellyfish, a wolf, a slime. */
export const OWN_BODY = 'It is a creature, not a person: keep its own kind of body, with exactly the limbs, tentacles, wings, fins or tail it really has. Never give it human arms, hands, legs or a human way of standing.';
export const NOTHING_ADDED = 'No weapon and nothing carried. No magic, no smoke, no effects.';
export const SAME_CREATURE = 'Keep its body shape, number of limbs, face, colours and markings exactly the same in every square.';
export const FACE_RULES = 'Close-up portrait of a creature. Its face, or the main part of its body if it has no face, is large and fills most of the picture, turned a little toward the left side of the picture. Keep its own kind of body: no human shoulders, arms or chest. No weapons. Behind it is one flat, plain green and nothing else, or one flat, plain blue if it is green itself';

/** The same fourteen moments as everyone else, told without arms, legs or feet. */
export const CREATURE_POSES = [
  'at rest, ready to fight', 'at rest, its body moved a little, as if breathing',
  'pulling back to attack', 'starting the attack, body and limbs in motion', 'the attack landing, stretched out as far as it goes toward the right side', 'pulling back after the attack',
  'gathering power, body drawn in', 'holding that power, body raised and spread', 'letting the power go toward the right side',
  'curling around something small', 'lifting itself up', 'settling again, content',
  'hurt, knocked backward', 'defeated, lying limp on the ground',
] as const;

/** How far each picture in a row reaches toward the other side, from 0 to 1. Stray pixels do not count. */
export function reaches(px: Uint8ClampedArray, w: number, h: number, count: number, hero: boolean): number[] {
  const cell = w / count;
  return Array.from({ length: count }, (_, i) => {
    for (let n = 0; n < cell; n++) {
      const x = i * cell + (hero ? n : cell - 1 - n);
      let solid = 0;
      for (let y = 0; y < h; y++) if (px[(y * w + x) * 4 + 3] > 127) solid += 1;
      if (solid >= 3) return 1 - n / cell;
    }
    return 0;
  });
}

/** With no hand to follow, the blow lands in the picture that reaches furthest. The first ones are only winding up. */
export function furthest(reach: readonly number[]): number {
  let best = Math.min(reach.length - 1, Math.floor(reach.length * 0.3));
  for (let i = best; i < reach.length; i++) if (reach[i] > reach[best]) best = i;
  return Math.max(0, best);
}
