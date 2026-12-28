import type { HandMark, Signature } from '../schemas/gameSchemas';
import { hidden, type Joint } from './grip';
import type { Look } from './looks';

/** Each picture of a signature move is a little bigger than other battle pictures, so a spin or a leap fits. */
export const MOVE_SIZE = 160;
export const MOVE_PICTURES = 12;
/** Shorter than this and the eye cannot follow. */
export const MOVE_BEAT = 75;

/** Whether this blow or spell is done as their signature move. */
export function movesFor(look: Pick<Look, 'signature'>, now: { crit?: boolean; skillId?: string; spell?: boolean }): Signature | null {
  const { signature: s } = look;
  if (!s) return null;
  if (s.when === 'crit') return now.crit && !now.spell ? s : null;
  if (s.when === 'always') return now.spell ? null : s;
  return s.when === now.skillId ? s : null;
}

/** The pictures up to the blow, and the ones after it, without those left out. */
export function beats(s: Pick<Signature, 'pictures' | 'skip' | 'hit'>): { before: number[]; after: number[] } {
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
