import { describe, expect, it } from 'vitest';
import type { HandMark, ItemDef } from '../schemas/gameSchemas';
import { fitHands, type Joint } from './grip';
import { weaponOf } from './looks';

const guide = [{ lead: { x: 0.2, y: 0.55 }, trail: { x: 0.7, y: 0.62 } }];
const mark: HandMark = { x: 0.2, y: 0.55, angle: -35 };
const waiting: HandMark = { x: 0.7, y: 0.62, angle: 145, behind: true };
const person = (left: [number, number], right: [number, number]): Joint[] => [
  { label: 'LEFT SHOULDER', x: 0.4, y: 0.5 }, { label: 'RIGHT SHOULDER', x: 0.6, y: 0.5 }, { label: 'LEFT HIP', x: 0.44, y: 0.7 }, { label: 'RIGHT HIP', x: 0.56, y: 0.7 },
  { label: 'LEFT ARM', x: left[0], y: left[1] }, { label: 'LEFT ELBOW', x: left[0] + 0.1, y: left[1] },
  { label: 'RIGHT ARM', x: right[0], y: right[1] }, { label: 'RIGHT ELBOW', x: right[0], y: right[1] - 0.1 },
];

describe('fitting hands', () => {
  it('puts the weapon in the fist, just past the wrist, and keeps the way it points', () => {
    const [m] = fitHands([mark], guide, [person([0.25, 0.6], [0.7, 0.65])], true);
    expect(m).toMatchObject({ y: 0.6, angle: -35 });
    expect(m.x).toBeCloseTo(0.211, 2);
    expect(m.shield!.x).toBeCloseTo(0.7);
    expect(m.shield!.y).toBeCloseTo(0.59);
  });
  it('does not trust left and right', () => {
    const [m] = fitHands([mark], guide, [person([0.7, 0.65], [0.25, 0.6])], true);
    expect(m.x).toBeCloseTo(0.25);
  });
  it('hides a waiting weapon only when the hand is in front of a body seen from behind', () => {
    const crossed = person([0.25, 0.6], [0.55, 0.61]);
    expect(fitHands([waiting], guide, [crossed], true)[0].behind).toBe(true);
    expect(fitHands([waiting], guide, [crossed], false)[0].behind).toBeUndefined();
    expect(fitHands([waiting], guide, [person([0.25, 0.6], [0.63, 0.61])], true)[0].behind).toBe(true);
    expect(fitHands([waiting], guide, [person([0.25, 0.6], [0.7, 0.7])], true)[0].behind).toBeUndefined();
  });
  it('keeps the old mark when a hand was not found or makes no sense', () => {
    expect(fitHands([mark], guide, [[]], true)).toEqual([mark]);
    expect(fitHands([mark], guide, [], true)).toEqual([mark]);
    expect(fitHands([mark], guide, [person([0.2, 0.05], [0.7, 0.65])], true)[0]).toMatchObject({ x: 0.2, y: 0.55 });
  });
});

describe('shields', () => {
  const item = (p: Partial<ItemDef>) => p as ItemDef;
  const shield = item({ kind: 'shield' });
  it('show with anything but a bow, which needs both hands', () => {
    expect(weaponOf(item({ kind: 'weapon', weaponKind: 'sword' }), shield).shield).toBeDefined();
    expect(weaponOf(undefined, shield)).toMatchObject({ kind: 'none', shield: {} });
    expect(weaponOf(item({ kind: 'weapon', weaponKind: 'bow' }), shield).shield).toBeUndefined();
    expect(weaponOf(item({ kind: 'weapon' })).shield).toBeUndefined();
  });
});
