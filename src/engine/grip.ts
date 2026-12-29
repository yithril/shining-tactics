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
