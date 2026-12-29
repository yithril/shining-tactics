import { BATTLE_SIZE, type AttackMotion } from '../engine/looks';
import type { Hands } from '../engine/grip';
import type { HandMark } from '../schemas/gameSchemas';

/**
 * Grey figures that show PixelLab each battle pose, all facing right on a 128 square.
 * The hand marks come from the same numbers, so weapons land close to the hands.
 */
type Spot = [number, number];
interface GuidePose {
  says: string;
  lead: Spot;
  trail: Spot;
  neck?: Spot;
  hip?: Spot;
  feet?: [Spot, Spot];
  /** Which way the weapon points: 0 is up, 90 is ahead. */
  aim: number;
  /** The weapon waits in the other hand while this one casts or holds something up. */
  other?: true;
  down?: true;
  /** The rear knee is on the ground. */
  kneel?: true;
}
const STAND: [Spot, Spot] = [[72, 121], [42, 121]];
const LUNGE: [Spot, Spot] = [[92, 121], [28, 121]];

const MAIN: GuidePose[] = [
  { says: 'ready to fight, knees bent, one fist held forward', lead: [107, 71], trail: [40, 80], aim: 35 },
  { says: 'the same ready stance, crouched slightly lower', lead: [104, 80], trail: [40, 83], neck: [60, 55], hip: [58, 88], aim: 35 },
  // The front hand holds the weapon in every picture, so it never changes hands halfway.
  { says: 'winding up, leaning back, the front fist held low beside the knee, the other arm bent up behind', lead: [100, 90], trail: [36, 46], neck: [50, 52], feet: [[78, 121], [36, 121]], aim: 160 },
  { says: 'leaping in the air, one fist raised high overhead, knees bent', lead: [90, 17], trail: [34, 54], neck: [62, 42], hip: [56, 74], feet: [[74, 102], [38, 104]], aim: -15 },
  { says: 'landing a strike, lunging far forward, one fist thrust straight out to the right', lead: [116, 61], trail: [38, 72], neck: [72, 56], hip: [58, 86], feet: LUNGE, aim: 90 },
  { says: 'after the strike, crouched forward, the front fist swung down low near the ground', lead: [98, 106], trail: [40, 78], neck: [72, 60], hip: [58, 87], feet: LUNGE, aim: 130 },
  { says: 'one open hand held out in front of the chest, the other fist down at the side', lead: [96, 64], trail: [42, 86], aim: 215, other: true },
  { says: 'one open hand raised high to the sky, the other fist down at the side', lead: [92, 14], trail: [42, 86], aim: 215, other: true },
  { says: 'leaning forward, one open palm pushed out to the right, the other fist down behind', lead: [112, 56], trail: [34, 86], neck: [68, 54], feet: [[86, 121], [34, 121]], aim: 215, other: true },
  { says: 'one closed hand held up near the chest, the other fist down at the side', lead: [92, 66], trail: [42, 86], aim: 215, other: true },
  { says: 'one closed hand raised high overhead, the other fist down at the side', lead: [90, 14], trail: [40, 90], aim: 215, other: true },
  { says: 'one closed hand raised as high as it can reach, the other fist down at the side', lead: [88, 10], trail: [40, 90], aim: 215, other: true },
  { says: 'hurt, knocked backward to the left, head down, arms loose', lead: [96, 78], trail: [24, 90], neck: [44, 56], hip: [54, 86], feet: [[76, 121], [44, 121]], aim: 150 },
  { says: 'lying flat on the ground, defeated', lead: [98, 116], trail: [58, 117], aim: 90, down: true },
];
/** Praying, in place of the three casting pictures. Both hands meet, so a staff stands upright between them. */
const PRAYER: GuidePose[] = [
  { says: 'praying: standing still, head bowed, both hands clasped together in front of the chest', lead: [90, 66], trail: [86, 71], aim: 5, other: true },
  { says: 'praying: kneeling down on one knee, head bowed low, both hands clasped together in front of the face', lead: [92, 76], trail: [88, 81], neck: [62, 74], hip: [54, 104], aim: 5, other: true, kneel: true },
  { says: 'praying: still kneeling on one knee, face lifted toward the sky, both clasped hands raised in front of the head', lead: [92, 58], trail: [88, 63], neck: [56, 72], hip: [54, 104], aim: 5, other: true, kneel: true },
];
const CAST_FROM = 6;
export type CastPose = 'pray' | undefined;
const EXTRA: Record<Exclude<AttackMotion, 'swing'>, GuidePose[]> = {
  thrust: [
    { says: 'pulling back, both fists held low beside the waist', lead: [99, 72], trail: [36, 84], neck: [52, 53], feet: [[78, 121], [34, 121]], aim: 90 },
    { says: 'stepping forward fast, front fist at chest height', lead: [97, 58], trail: [46, 78], neck: [64, 53], feet: [[88, 117], [36, 121]], aim: 90 },
    { says: 'lunging far forward, front fist thrust straight out to the right', lead: [112, 56], trail: [44, 74], neck: [72, 56], hip: [58, 86], feet: LUNGE, aim: 90 },
    { says: 'pulling the front fist back a little after the lunge', lead: [100, 57], trail: [42, 76], neck: [66, 55], feet: LUNGE, aim: 90 },
  ],
  throw: [
    { says: 'about to throw a spear: leaning back, the throwing fist raised behind the head at ear height, the other arm stretched forward to aim', lead: [32, 36], trail: [100, 58], neck: [52, 53], hip: [56, 86], feet: [[82, 121], [34, 121]], aim: 82 },
    { says: 'striding forward, the throwing fist high beside the head, the other arm coming down', lead: [62, 22], trail: [92, 76], neck: [62, 53], feet: [[88, 119], [34, 121]], aim: 88 },
    { says: 'just let go of the throw: lunging far forward, the throwing arm flung straight out to the right with an open hand', lead: [114, 52], trail: [36, 78], neck: [72, 56], hip: [58, 86], feet: LUNGE, aim: 90 },
    { says: 'after the throw: bent forward, the empty throwing hand swung down low in front of the knee', lead: [100, 92], trail: [36, 74], neck: [72, 60], hip: [58, 87], feet: LUNGE, aim: 90 },
  ],
  shoot: [
    { says: 'front fist held straight out to the right, the other hand reaching to it', lead: [108, 60], trail: [88, 62], aim: 0 },
    { says: 'front fist held straight out to the right, the other hand pulled back to the cheek, elbow high', lead: [110, 58], trail: [50, 50], neck: [56, 52], aim: 0 },
    { says: 'front fist held straight out to the right, the other hand open and flung back behind', lead: [110, 58], trail: [28, 52], neck: [54, 52], aim: 0 },
    { says: 'relaxing, front fist lowered a little, the other hand down', lead: [100, 74], trail: [36, 84], aim: 15 },
  ],
  bare: [
    { says: 'winding up a punch, one fist pulled back beside the head', lead: [36, 58], trail: [80, 66], neck: [52, 52], aim: 0 },
    { says: 'leaping forward, one fist pulled back, knees bent', lead: [52, 58], trail: [84, 58], neck: [66, 44], hip: [58, 76], feet: [[78, 104], [38, 106]], aim: 0 },
    { says: 'landing a punch, lunging far forward, one fist straight out to the right', lead: [114, 58], trail: [44, 70], neck: [72, 56], hip: [58, 86], feet: LUNGE, aim: 0 },
    { says: 'pulling the fist back after the punch, still leaning forward', lead: [94, 66], trail: [44, 74], neck: [66, 54], feet: LUNGE, aim: 0 },
  ],
};
type Motion = Exclude<AttackMotion, 'swing'> | null;
const posesOf = (motion: Motion, cast?: CastPose) => (motion ? EXTRA[motion] : cast ? MAIN.map((p, i) => PRAYER[i - CAST_FROM] ?? p) : MAIN);

/** What each picture on the guide shows, in order. */
export const poseWords = (motion: Motion, staff = false, cast?: CastPose) => posesOf(motion, cast).map((p) => (staff && p.other ? p.says.replace(/open hand|open palm|closed hand/, 'closed fist') : p.says));
/** The guide is square: 4 by 4 for the main poses, 2 by 2 for one way of attacking. */
export const guideCols = (motion: Motion) => (motion ? 2 : 4);

export function drawPoseGuide(g: CanvasRenderingContext2D, motion: Motion, cast?: CastPose) {
  const cols = guideCols(motion);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  posesOf(motion, cast).forEach((p, i) => {
    g.save();
    g.translate((i % cols) * BATTLE_SIZE, Math.floor(i / cols) * BATTLE_SIZE);
    const line = (colour: string, width: number, ...pts: Spot[]) => {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      pts.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    };
    const dot = (colour: string, [x, y]: Spot, r: number) => {
      g.fillStyle = colour;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    };
    const bend = (a: Spot, b: Spot, k: number): Spot => [(a[0] + b[0]) / 2 + k, (a[1] + b[1]) / 2 + 3];
    if (p.down) {
      line('#8a8f9c', 9, [44, 112], [12, 118]);
      line('#9aa0ae', 22, [76, 110], [46, 112]);
      dot('#6d7280', [96, 106], 13);
      line('#b9bfcc', 7, [76, 112], p.lead);
      line('#777c8a', 7, [66, 114], p.trail);
    } else {
      const neck = p.neck ?? [60, 52];
      const hip = p.hip ?? [58, 86];
      const [front, rear] = p.feet ?? STAND;
      if (p.kneel) {
        line('#777c8a', 10, [hip[0] - 4, hip[1]], [hip[0], 119], [hip[0] - 32, 120]);
        line('#8a8f9c', 10, [hip[0] + 5, hip[1]], [hip[0] + 28, 97], [hip[0] + 28, 121]);
      } else {
        line('#777c8a', 10, [hip[0] - 5, hip[1]], bend(hip, rear, -3), rear);
        line('#8a8f9c', 10, [hip[0] + 5, hip[1]], bend(hip, front, 5), front);
      }
      line('#9aa0ae', 26, [neck[0], neck[1] + 10], [hip[0], hip[1] - 6]);
      const arm = (colour: string, side: number, hand: Spot) => { line(colour, 8, [neck[0] + side, neck[1] + 6], bend(neck, hand, side / 4), hand); dot('#e9ecf4', hand, 5); };
      arm('#777c8a', -10, p.trail);
      arm('#b9bfcc', 10, p.lead);
      dot('#6d7280', [neck[0] + 1, neck[1] - 15], 15);
      line('#cfd4de', 5, [neck[0] + 14, neck[1] - 16], [neck[0] + 14, neck[1] - 10]);
    }
    g.restore();
  });
}

/** Where the weapon goes in each picture. Heroes are flipped to face left. A staff is what they cast with, so it is in that hand. */
export const guideMarks = (hero: boolean, motion: Motion = null, staff = false, cast?: CastPose): HandMark[] =>
  posesOf(motion, cast).map((p) => {
    const waits = p.other && !staff;
    const [x, y] = waits ? p.trail : p.lead;
    const turn = (((p.other && staff ? 12 : p.aim) + 540) % 360) - 180;
    const { trail } = spots(p, hero);
    return { x: (hero ? BATTLE_SIZE - x : x) / BATTLE_SIZE, y: y / BATTLE_SIZE, angle: hero ? -turn : turn, ...(waits ? { behind: true } : {}), shield: { x: trail.x, y: Math.max(0, trail.y - 0.05) } };
  });

const spots = (p: GuidePose, hero: boolean): Hands => {
  const [lead, trail] = [p.lead, p.trail].map(([x, y]) => ({ x: (hero ? BATTLE_SIZE - x : x) / BATTLE_SIZE, y: y / BATTLE_SIZE }));
  return { lead, trail };
};
/** Where both hands were meant to be, for finding out which hand is which. */
export const guideHands = (hero: boolean, motion: Motion = null, cast?: CastPose): Hands[] => posesOf(motion, cast).map((p) => spots(p, hero));
