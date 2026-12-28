import { expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { buildPreviewCutscene } from './cutscenePreview';
import { spotFor } from './looks';

const data = loadValidatedGameData();
const bolt = data.skills.find((k) => k.id === 'frost_bolt')!;

it("uses the caster's own spot first, then the spell's, then their hand", () => {
  expect(spotFor({}, { id: 'x' })).toBe('hand');
  expect(spotFor({}, { id: 'x', appears: 'sky' })).toBe('sky');
  expect(spotFor({ spellSpots: { x: 'ground', y: 'head' } }, { id: 'x', appears: 'sky' })).toBe('ground');
});

it('tells the fight where the spell appears', () => {
  const [toren, foe] = [data.characters.find((c) => c.id === 'toren')!, data.characters.find((c) => c.faction === 'enemy')!];
  const cast = (c: typeof toren) => buildPreviewCutscene(c, foe, bolt.id, 'hit', new Map([[bolt.id, { ...bolt, appears: 'sky' as const }]]));
  expect(cast({ ...toren, spellSpots: undefined })).toMatchObject({ kind: 'spell', spot: 'sky' });
  expect(cast({ ...toren, spellSpots: { [bolt.id]: 'head' } })).toMatchObject({ spot: 'head' });
});
