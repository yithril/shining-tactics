import type { HandMark } from '../schemas/gameSchemas';

/** One body part PixelLab found, 0 to 1 across the picture. */
export interface Joint { x: number; y: number; label: string }
type Spot = { x: number; y: number };
/** Where the pose guide expected both hands. The lead hand is the one that attacks. */
export interface Hands { lead: Spot; trail: Spot }

/** Half the width of the patch of hand drawn over a handle, in pixels of a 128 picture. */
export const FIST = 6;
/** What sticks out behind the hand goes behind the arm and body, or it shows through them. A bow is held in front, whole. */
export const splitAtHand = (kind: string) => kind !== 'bow';
/** Bows are drawn for someone facing right. Heroes face left, so theirs is turned round, with the string toward them. */
export const turnedRound = (kind: string, hero: boolean) => hero && kind === 'bow';

/** Both ends of a bow, 0 to 1 across its picture. The game ties the string between them, so the picture has none. */
export function bowTips(px: ArrayLike<number>, w: number, h: number): [Spot, Spot] | null {
  const row = (y: number) => Array.from({ length: w }, (_, x) => x).filter((x) => px[(y * w + x) * 4 + 3] >= 128);
  const rows = Array.from({ length: h }, (_, y) => y).filter((y) => row(y).length);
  if (rows.length < 2) return null;
  const at = (y: number): Spot => { const xs = row(y); return { x: (xs.reduce((a, b) => a + b, 0) / xs.length + 0.5) / w, y: (y + 0.5) / h }; };
  return [at(rows[0]), at(rows[rows.length - 1])];
}
/** The shooting picture where the string is pulled back. */
export const PULLED = 1;
export const STRING_COLOUR = 0xe8d8b4;
export const ARROW_COLOUR = 0x9e6a3b;

/**
 * The lines of the string, and of the arrow while it is pulled, in pixels from the hand that holds the bow.
 * `pull` is where the other hand is, from the same spot.
 */
export function stringOf(tips: readonly [Spot, Spot], grip: Spot, size: { w: number; h: number }, angle: number, round: boolean, pull?: Spot) {
  const turn = (angle * Math.PI) / 180;
  const [top, bottom] = tips.map((t) => {
    const x = (t.x - grip.x) * size.w * (round ? -1 : 1);
    const y = (t.y - grip.y) * size.h;
    return { x: x * Math.cos(turn) - y * Math.sin(turn), y: x * Math.sin(turn) + y * Math.cos(turn) };
  });
  if (!pull) return { string: [top, bottom], arrow: null };
  const far = Math.hypot(pull.x, pull.y) || 1;
  // The point sticks out a little past the bow.
  return { string: [top, pull, bottom], arrow: [pull, { x: (-pull.x / far) * 8, y: (-pull.y / far) * 8 }] };
}
/** From the bow hand to the other one. The shield mark sits just above that hand. */
export const pullTo = (mark: HandMark, size: number): Spot | undefined => mark.shield && { x: (mark.shield.x - mark.x) * size, y: (mark.shield.y + 0.05 - mark.y) * size };
/** From the wrist, which is what PixelLab finds, to the middle of the fist. */
const TO_FIST = 5 / 128;
/** Further than this from where the pose put it, a hand is more likely a mistake. */
const TOO_FAR = 0.36;

const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;

/**
 * Moves hand marks from where the pose guide wanted the hands to where they were really drawn.
 * Left and right are not trusted, because they swap when someone is seen from behind.
 * Any hand that was not found keeps its old mark.
 */
export function fitHands(marks: readonly HandMark[], guide: readonly Hands[], found: ReadonlyArray<readonly Joint[]>, fromBehind: boolean): HandMark[] {
  return marks.map((mark, i) => {
    const joints = found[i] ?? [];
    const at = (label: string) => joints.find((j) => j.label === label);
    const arms = ['LEFT', 'RIGHT'].map((side) => ({ wrist: at(`${side} ARM`), elbow: at(`${side} ELBOW`) }));
    const [a, b] = arms;
    const want = guide[i];
    if (!want || !a.wrist || !b.wrist) return mark;
    const swapped = apart(a.wrist, want.trail) + apart(b.wrist, want.lead) < apart(a.wrist, want.lead) + apart(b.wrist, want.trail);
    const lead = swapped ? b : a;
    const trail = swapped ? a : b;
    const usesTrail = Boolean(mark.behind);
    const arm = usesTrail ? trail : lead;
    const next: HandMark = { ...mark };
    if (apart(arm.wrist!, usesTrail ? want.trail : want.lead) <= TOO_FAR) {
      const { wrist, elbow } = arm;
      const long = elbow ? apart(wrist!, elbow) : 0;
      const reach = long > 0.02 ? TO_FIST / long : 0;
      next.x = inside(wrist!.x + (elbow ? (wrist!.x - elbow.x) * reach : 0));
      next.y = inside(wrist!.y + (elbow ? (wrist!.y - elbow.y) * reach : 0));
      // Seen from behind, a hand in front of the chest is hidden, and so is what it holds.
      if (usesTrail && !(fromBehind && hidden(wrist!, joints))) delete next.behind;
    }
    if (apart(trail.wrist!, want.trail) <= TOO_FAR) {
      const { wrist, elbow = wrist } = trail;
      next.shield = { x: inside(elbow!.x * 0.6 + wrist!.x * 0.4), y: inside(elbow!.y * 0.6 + wrist!.y * 0.4) };
    }
    return next;
  });
}

/** The clothes are a little wider than the bones. */
const ROOM = 0.05;
export function hidden(hand: Spot, joints: readonly Joint[]): boolean {
  const body = joints.filter((j) => /SHOULDER|HIP/.test(j.label));
  if (body.length < 3) return true;
  const xs = body.map((j) => j.x);
  const ys = body.map((j) => j.y);
  return hand.x > Math.min(...xs) - ROOM && hand.x < Math.max(...xs) + ROOM && hand.y > Math.min(...ys) && hand.y < Math.max(...ys) + 0.02;
}
