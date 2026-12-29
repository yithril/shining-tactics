import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { TEST_MAP } from './testMap';
import { BattleEngine } from './battleEngine';
import { NO_TWEAK, tweakColours, findGround, matchTones, moveToGround, soundsLikeAThing, standsOnNote, standsOnOf } from './ground';

const SIZE = 16;
type Colour = [number, number, number];
const fill = (colour: (x: number, y: number) => Colour) => {
  const px = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) px.set([...colour(x, y), 255], (y * SIZE + x) * 4);
  return px;
};
const at = (px: Uint8ClampedArray, x: number, y: number) => [...px.slice((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 3)];
const inside = (x: number, y: number) => x > 5 && x < 10 && y > 5 && y < 10;
const oldGrass = fill((x) => [0, 140 + (x % 3), 70]);
const newGrass = fill((_, y) => [47, 133, 72 + (y % 2)]);
const rock: Colour = [90, 90, 100];
const boulder = fill((x, y) => (inside(x, y) ? rock : [0, 140 + (x % 3), 70]));

describe('tiles that stand on the ground', () => {
  it('finds the ground a tile was drawn on, and moves only that', () => {
    const grounds = [{ id: 'new', pixels: newGrass }, { id: 'old', pixels: oldGrass }];
    expect(findGround(boulder, grounds, SIZE, SIZE)?.id).toBe('old');
    const moved = moveToGround(boulder, oldGrass, newGrass);
    expect(at(moved, 7, 7)).toEqual(rock);
    expect(at(moved, 0, 1)).toEqual([47, 133, 73]);
    expect(findGround(moved, grounds, SIZE, SIZE)?.id).toBe('new');
  });
  it('says nothing about ground it does not know', () => {
    expect(findGround(fill(() => [200, 10, 10]), [{ pixels: oldGrass }], SIZE, SIZE)).toBeNull();
  });
  it('brings new greens to the map\'s greens, but leaves other colours', () => {
    const tall = fill((x, y) => (inside(x, y) ? [250, 200, 40] : [10, 180, 60]));
    const matched = matchTones(tall, fill(() => [47, 133, 72]));
    expect(at(matched, 0, 0)).toEqual([47, 133, 72]);
    expect(at(matched, 7, 7)).toEqual([250, 200, 40]);
    const snow = fill(() => [240, 245, 250]);
    expect(matchTones(snow, newGrass)).toBe(snow);
  });
  it('remembers what a tile stands on and guesses from words', () => {
    expect(standsOnOf({ prompt: `a rock.${standsOnNote('grass')}` })).toBe('grass');
    expect(soundsLikeAThing('Tall pine tree')).toBe(true);
    expect(soundsLikeAThing('Tall grass')).toBe(false);
  });
});

describe('how an enemy acts in one battle', () => {
  it('uses the battle\'s own choice before the enemy\'s usual one', () => {
    const d = loadValidatedGameData();
    const [first, ...rest] = TEST_MAP.placements;
    const map = { ...TEST_MAP, placements: [{ ...first, aiProfile: 'support_caster' }, ...rest] };
    const engine = new BattleEngine(map, d.tiles, d.characters, d.disciplines, d.comboTitles, d.skills, false, undefined, d.aiProfiles);
    const usual = d.characters.find((c) => c.id === rest[0].characterId)?.aiProfile;
    expect(engine.units.find((u) => u.characterId === first.characterId)?.aiProfile).toBe('support_caster');
    expect(engine.units.find((u) => u.characterId === rest[0].characterId)?.aiProfile).toBe(usual);
  });
});

describe('changing a tile\'s colours by hand', () => {
  const grass = fill(() => [60, 130, 50]);
  const tree = fill((x, y) => (x > 4 && x < 11 && y > 4 && y < 11 ? [90, 60, 40] : [60, 130, 50]));
  const middle = (8 * SIZE + 8) * 4;
  it('gets lighter, and leaves the ground around a thing alone', () => {
    const out = tweakColours(tree, { ...NO_TWEAK, light: 50 }, grass);
    expect(out[middle]).toBeGreaterThan(tree[middle]);
    expect([...out.slice(0, 4)]).toEqual([...grass.slice(0, 4)]);
  });
  it('hardly changes anything when nothing is asked', () => {
    const out = tweakColours(tree, NO_TWEAK);
    expect(tree.every((v, i) => Math.abs(v - out[i]) <= 1)).toBe(true);
  });
  it('loses its colour when paler', () => {
    const out = tweakColours(grass, { ...NO_TWEAK, strength: -100 });
    expect(Math.abs(out[0] - out[1])).toBeLessThanOrEqual(1);
  });
});
