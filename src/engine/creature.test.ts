import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { guideMarks } from '../game/poseGuides';
import { CharacterDefSchema } from '../schemas/gameSchemas';
import { CREATURE_POSES, furthest, reaches } from './creature';
import { backRequest, battleRequest, faceRequest, frontRequest, mapRequest, moveRequest } from './heroArt';
import { BATTLE_FRAMES, lookOf } from './looks';

const { gameStyle: style, characters } = loadValidatedGameData();
const pic = (base64: string, w = 128) => ({ base64, w, h: w });
const HUMAN = /\bfist|feet|\bfoot\b|shoulders evenly|empty hands|Arms relaxed|\bhair\b|clothes/i;

describe('a creature', () => {
  const [f, b] = [pic('FRONT'), pic('BACK')];
  const battle = (attackWords?: string) => battleRequest(style, true, { front: f, back: b, guide: pic('GUIDE', 512) }, CREATURE_POSES, 'Glows', 1, '', { attackWords });

  it('is never described with a body it does not have', () => {
    const all = [frontRequest(style, f, 1, '', true), backRequest(style, f, 1, '', true), mapRequest(style, f, b, pic('GUIDE', 192), 1, '', true)];
    for (const r of all) {
      expect(r.body.description).toContain('Never give it human arms');
      expect(r.body.description).not.toMatch(HUMAN);
      expect(String(r.body.description).length).toBeLessThanOrEqual(4000);
    }
    expect(battle().body.description).toContain('Never give it human arms');
    expect(faceRequest(style, 'A jellyfish', { palette: 'P', like: [f] }, 1, true).body.description).toContain('Close-up portrait of a creature');
    expect(faceRequest(style, 'A jellyfish', { palette: 'P' }, 1, true).body.description).toContain('Close-up portrait of a creature');
    const move = String(moveRequest('Spins and slaps', 'x', false, '', 1, true).body.action);
    expect(move).not.toContain('fist');
    expect(move.length).toBeLessThanOrEqual(1000);
  });

  it('attacks the way it was told to, in the same fourteen pictures as everyone', () => {
    expect(CREATURE_POSES).toHaveLength(BATTLE_FRAMES);
    expect(guideMarks(true)).toHaveLength(BATTLE_FRAMES);
    expect(battle('Slaps with its tentacles.').body.description).toContain('In pictures 3 to 6 it attacks, in its own way: Slaps with its tentacles.');
    expect(String(battle('x'.repeat(300)).body.description).length).toBeLessThanOrEqual(4000);
  });

  it('is saved, and floats when it flies', () => {
    const c = CharacterDefSchema.parse({ ...characters[0], creature: true, attackWords: 'Slaps', movementClass: 'flyer' });
    expect([c.creature, c.attackWords, lookOf(c).creature, lookOf(c).flies]).toEqual([true, 'Slaps', true, true]);
    expect(lookOf({ ...characters[0], movementClass: 'foot' }).flies).toBeUndefined();
  });

  it('lands its blow in the picture that reaches furthest', () => {
    const [cell, count] = [20, 5];
    const px = new Uint8ClampedArray(cell * count * cell * 4);
    // How far in from the left each one starts.
    [2, 12, 9, 4, 11].forEach((from, i) => { for (let y = 5; y < 10; y++) for (let x = from; x < 15; x++) px[(y * cell * count + i * cell + x) * 4 + 3] = 255; });
    const left = reaches(px, cell * count, cell, count, true);
    expect(left.map((v) => Math.round((1 - v) * cell))).toEqual([2, 12, 9, 4, 11]);
    // The first is only winding up.
    expect(furthest(left)).toBe(3);
  });
});
