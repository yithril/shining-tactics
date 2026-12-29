import type { HandMark, HitLook, OwnMove, Signature, Travel } from '../schemas/gameSchemas';
import { hidden, type Joint } from './grip';
import type { Look } from './looks';

/** Each picture of a signature move is a little bigger than other battle pictures, so a spin or a leap fits. */
export const MOVE_SIZE = 160;
/** The moments that can be drawn only for one character. */
export type MoveSlot = 'signature' | 'rest' | 'attack' | 'attack2' | 'attack3' | 'attack4' | 'attack5' | 'cheap' | 'steal' | 'cast' | 'hurt' | 'fallen';
export const MOVE_PICTURES: Record<MoveSlot, number> = { signature: 12, attack: 12, attack2: 12, attack3: 12, attack4: 12, attack5: 12, cheap: 12, steal: 12, cast: 12, rest: 8, hurt: 6, fallen: 8 };
/** How long each picture shows while they rest, get hurt or fall. */
export const QUIET_BEAT = 130;
/** Someone who flies beats their wings slowly while they wait. */
export const restBeat = (look: Pick<Look, 'flies'>) => (look.flies ? 210 : QUIET_BEAT);
/** Shorter than this and the eye cannot follow. */
export const MOVE_BEAT = 75;

/** What they do for this blow or spell, if it was drawn only for them: the signature move first, then their own usual one. */
export function movesFor(look: Pick<Look, 'signature' | 'moves'>, now: { crit?: boolean; skillId?: string; spell?: boolean }, roll = Math.random()): OwnMove | Signature | null {
  const special = signatureFor(look, now);
  if (special || now.spell) return special ?? look.moves?.cast ?? null;
  // Someone with several ways to attack mixes them up. It changes nothing but the looks.
  const ways = ATTACK_SLOTS.flatMap((k) => look.moves?.[k] ?? []);
  return ways[Math.floor(roll * ways.length)] ?? null;
}

export const ATTACK_SLOTS = ['attack', 'attack2', 'attack3', 'attack4', 'attack5'] as const;

function signatureFor({ signature: s }: Pick<Look, 'signature'>, now: { crit?: boolean; skillId?: string; spell?: boolean }): Signature | null {
  if (!s) return null;
  if (s.when === 'crit') return now.crit && !now.spell ? s : null;
  if (s.when === 'always') return now.spell ? null : s;
  return s.when === now.skillId ? s : null;
}

/** The pictures up to the blow, and the ones after it, without those left out. */
export function beats(s: Pick<OwnMove, 'pictures' | 'skip' | 'hit'>): { before: number[]; after: number[] } {
  const shown = Array.from({ length: s.pictures }, (_, i) => i).filter((i) => !s.skip?.includes(i));
  const before = shown.filter((i) => i <= s.hit);
  // The blow needs a picture, even when its own was left out.
  if (!before.length) return { before: shown.slice(0, 1), after: shown.slice(1) };
  return { before, after: shown.filter((i) => i > s.hit) };
}

type Spot = { x: number; y: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const round = (v: number) => Math.round(v * 1000) / 1000;
const turned = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
/** 0 is up, 90 is to the right. */
const aim = (from: Spot, to: Spot) => (Math.atan2(to.x - from.x, from.y - to.y) * 180) / Math.PI;

/**
 * Follows the weapon hand from picture to picture, starting where it is when they stand ready.
 * Left and right are not trusted, because they swap as someone turns: the closest hand is the same hand.
 * Where no hand is seen there is no mark, and the weapon is not shown.
 */
export function followHand(found: ReadonlyArray<readonly Joint[]>, start: HandMark, fromBehind: boolean): Array<HandMark | null> {
  let last: Spot = start;
  let tilt: number | null = null;
  let angle = start.angle;
  return found.map((joints) => {
    const at = (label: string) => joints.find((j) => j.label === label);
    const arms = ['LEFT', 'RIGHT'].flatMap((side) => {
      const wrist = at(`${side} ARM`);
      return wrist ? [{ wrist, elbow: at(`${side} ELBOW`), shoulder: at(`${side} SHOULDER`) }] : [];
    });
    const arm = arms.sort((a, b) => apart(a.wrist, last) - apart(b.wrist, last))[0];
    if (!arm) return null;
    const { wrist, elbow, shoulder } = arm;
    const long = elbow ? apart(wrist, elbow) : 0;
    let hand: Spot = wrist;
    if (elbow && long > 0.03) {
      const reach = 5 / MOVE_SIZE / long;
      hand = { x: wrist.x + (wrist.x - elbow.x) * reach, y: wrist.y + (wrist.y - elbow.y) * reach };
      const arrow = aim(elbow, wrist);
      tilt ??= turned(start.angle - arrow);
      // The wrist keeps its bend, until the arm is stretched out: then the weapon points where the arm does.
      const straight = shoulder ? apart(shoulder, wrist) / (apart(shoulder, elbow) + long || 1) : 0;
      const stretch = Math.max(0, Math.min(1, (straight - 0.75) / 0.2));
      angle = turned(arrow + tilt * (1 - stretch));
    }
    last = wrist;
    const inside = (v: number) => round(Math.max(0, Math.min(1, v)));
    return { x: inside(hand.x), y: inside(hand.y), angle: Math.round(angle), ...(fromBehind && hidden(wrist, joints) ? { behind: true } : {}) };
  });
}

/** The blow lands when the hand reaches furthest toward the other side. */
export function guessHit(marks: ReadonlyArray<HandMark | null>, hero: boolean): number {
  const from = Math.floor(marks.length * 0.3);
  let best = -1;
  marks.forEach((m, i) => {
    if (!m || i < from) return;
    const was = best < 0 ? null : marks[best]!;
    if (!was || (hero ? m.x < was.x : m.x > was.x)) best = i;
  });
  return best < 0 ? Math.max(0, Math.round(marks.length * 0.7) - 1) : best;
}

/** The pictures shown, in order, without those left out. */
export const shownIn = (m: Pick<OwnMove, 'pictures' | 'skip'>) => Array.from({ length: m.pictures }, (_, i) => i).filter((i) => !m.skip?.includes(i));

/** Anything that flies swoops, everyone else leaps, unless told otherwise. */
export const usualTravel = (look: Pick<Look, 'flies'>): Travel => (look.flies ? 'swoop' : 'leap');
export const travelOf = (look: Pick<Look, 'flies' | 'travel'>, move?: OwnMove | Signature | null): Travel =>
  (move && 'travel' in move && move.travel) || look.travel || usualTravel(look);

type Line = ReadonlyArray<readonly [number, number]>;
const claw = (x: number): Line => [0, 0.25, 0.5, 0.75, 1].map((k) => [x + 26 * k * (2 - k), -36 + 72 * k] as const);
const ray = (i: number): Line => [16, 32].map((r) => [Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r] as const);
const teeth = (up: 1 | -1): Line => [0, 1, 2, 3, 4, 5, 6].map((i) => [-36 + i * 12, up * (i % 2 ? 4 : 28)] as const);
/** The lines each mark is made of, around the middle of whoever is hit. The game and the Workbench draw the same ones. */
export const HIT_LINES: Record<HitLook, readonly Line[]> = {
  slash: [[[-34, -34], [34, 30]]],
  claw: [claw(-34), claw(-12), claw(10)],
  bite: [teeth(-1), teeth(1)],
  slap: [0, 1, 2, 3, 4, 5, 6, 7].map(ray),
  sting: [[[-40, 0], [4, 0]], [[12, -12], [28, 12]], [[28, -12], [12, 12]]],
};
