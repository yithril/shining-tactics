import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import type { Joint } from './grip';
import { moveRequest } from './heroArt';
import { lookOf } from './looks';
import { beats, followHand, guessHit, HIT_LINES, MOVE_PICTURES, movesFor, shownIn, travelOf, type MoveSlot } from './signature';
import { pictureUses } from './uses';

const data = loadValidatedGameData();
const kael = data.characters.find((c) => c.id === 'kael')!;
const move = { words: 'Spins', assetId: 'kael_spin', pictures: 6, marks: [], hit: 3, when: 'crit' };

it('is used only when it was asked for', () => {
  expect(movesFor({}, { crit: true })).toBeNull();
  expect(movesFor({ signature: move }, { crit: true })).toBe(move);
  expect(movesFor({ signature: move }, { crit: false })).toBeNull();
  const always = { ...move, when: 'always' };
  expect(movesFor({ signature: always }, {})).toBe(always);
  expect(movesFor({ signature: always }, { spell: true, skillId: 'heal' })).toBeNull();
  expect(movesFor({ signature: { ...move, when: 'heal' } }, { spell: true, skillId: 'heal' })).not.toBeNull();
});

it('splits the pictures at the blow and leaves out the bad ones', () => {
  expect(beats({ ...move, skip: [1, 5] })).toEqual({ before: [0, 2, 3], after: [4] });
  expect(beats({ ...move, hit: 0, skip: [0] })).toEqual({ before: [1], after: [2, 3, 4, 5] });
});

describe('the weapon hand', () => {
  const pose = (weapon: 'LEFT' | 'RIGHT', wx: number, wy: number): Joint[] => {
    const other = weapon === 'LEFT' ? 'RIGHT' : 'LEFT';
    return [
      { label: `${weapon} SHOULDER`, x: 0.45, y: 0.4 }, { label: `${weapon} ELBOW`, x: (0.45 + wx) / 2, y: (0.4 + wy) / 2 }, { label: `${weapon} ARM`, x: wx, y: wy },
      { label: `${other} SHOULDER`, x: 0.55, y: 0.4 }, { label: `${other} ELBOW`, x: 0.62, y: 0.5 }, { label: `${other} ARM`, x: 0.66, y: 0.6 },
    ];
  };
  const start = { x: 0.3, y: 0.5, angle: -35 };
  it('is followed even when left and right swap', () => {
    const marks = followHand([pose('LEFT', 0.3, 0.5), pose('RIGHT', 0.25, 0.45), [], pose('LEFT', 0.1, 0.4)], start, true);
    expect(marks.map((m) => m && m.x < 0.35)).toEqual([true, true, null, true]);
    expect(guessHit(marks, true)).toBe(3);
  });
  it('points the weapon along a stretched arm', () => {
    expect(followHand([pose('LEFT', 0.1, 0.4)], start, true)[0]!.angle).toBe(-90);
  });
  it('still knows when the blow lands if no hand is found', () => {
    expect(guessHit(Array(12).fill(null), true)).toBe(7);
  });
});

it('keeps its picture in the game, and drops it when a promotion looks different', () => {
  const c = { ...kael, signature: move };
  expect(pictureUses({ ...data, characters: [c] }, 'kael_spin')).toEqual(['Kael']);
  const promotion = { disciplineId: 'mage', name: '', palette: c.spritePalette };
  expect(lookOf(c, { ...promotion, look: 'colors' }).signature).toBeDefined();
  expect(lookOf(c, { ...promotion, look: 'new', battleArt: c.battleArt }).signature).toBeUndefined();
});

it('asks PixelLab within its limits', () => {
  const { body } = moveRequest('Spins around. '.repeat(90), 'x', true, 'The tail is gone. '.repeat(50), 1);
  expect((body.action as string).length).toBeLessThanOrEqual(1000);
  expect(body.action).toContain('No weapon');
  expect(Number(body.frame_count) * 160 * 160).toBeLessThanOrEqual(524288);
});

describe('moments drawn only for them', () => {
  const own = (assetId: string) => ({ words: assetId, assetId, pictures: 8, marks: [], hit: 4 });
  const c = { ...kael, signature: move, moves: { rest: own('wings'), attack: own('slap'), cast: own('glow') } };
  it('uses the signature move first, then their own usual one', () => {
    expect(movesFor(c, { crit: true })?.assetId).toBe('kael_spin');
    expect(movesFor(c, { crit: false })?.assetId).toBe('slap');
    expect(movesFor(c, { spell: true, skillId: 'heal' })?.assetId).toBe('glow');
    expect(movesFor({ moves: {} }, {})).toBeNull();
    expect(shownIn({ pictures: 4, skip: [1] })).toEqual([0, 2, 3]);
  });
  it('keeps their pictures in the game, and drops them for a new look', () => {
    expect(pictureUses({ ...data, characters: [c] }, 'wings')).toEqual(['Kael']);
    const promotion = { disciplineId: 'mage', name: '', palette: c.spritePalette };
    expect(lookOf(c, { ...promotion, look: 'colors' }).moves?.rest).toBeDefined();
    expect(lookOf(c, { ...promotion, look: 'new', battleArt: c.battleArt }).moves).toBeUndefined();
  });
  it('gets there the usual way unless told otherwise', () => {
    expect([travelOf({}), travelOf({ flies: true }), travelOf({ flies: true, travel: 'glide' })]).toEqual(['leap', 'swoop', 'glide']);
    expect(travelOf({ travel: 'glide' }, { ...move, travel: 'charge' })).toBe('charge');
    expect(travelOf({ travel: 'glide' }, own('slap'))).toBe('glide');
  });
  it('asks for each moment in its own words, and lets resting repeat', () => {
    for (const slot of Object.keys(MOVE_PICTURES) as MoveSlot[]) {
      const { body } = moveRequest('Wings flap. '.repeat(90), 'x', false, 'Too fast. '.repeat(50), 1, true, slot);
      expect(String(body.action).length).toBeLessThanOrEqual(1000);
      expect(MOVE_PICTURES[slot] % 2).toBe(0);
      expect(Boolean(body.last_frame)).toBe(slot === 'rest');
      expect(String(body.action).includes('The enemy is far')).toBe(slot === 'signature' || slot.startsWith('attack'));
    }
  });
  it('has a mark for every kind of hit', () => {
    for (const lines of Object.values(HIT_LINES)) for (const l of lines) expect(l.length).toBeGreaterThan(1);
  });
});
