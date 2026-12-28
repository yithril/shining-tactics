import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { respectLock, respectPromotionLock } from './pictureLock';

const mark = (x: number) => [{ x, y: 0.5, angle: 0 }];
const kael = loadValidatedGameData().characters.find((c) => c.id === 'kael')!;
const locked = { ...kael, picturesLocked: true, assetId: 'map', battleArt: { assetId: 'battle', marks: mark(0.1) } };

describe('locked pictures', () => {
  it('cannot be replaced or cleared, but everything else can change', () => {
    expect(respectLock(locked, { assetId: 'other', portraitAssetId: undefined, name: 'Kay' })).toEqual({ name: 'Kay' });
    expect(respectLock(locked, { battleArt: { assetId: 'other', marks: mark(0.1) } })).toEqual({});
    expect(respectLock(locked, { battleArt: undefined })).toEqual({});
  });
  it('still let the hands be nudged and the lock be opened', () => {
    const nudged = { battleArt: { assetId: 'battle', marks: mark(0.4) } };
    expect(respectLock(locked, nudged)).toEqual(nudged);
    expect(respectLock(locked, { picturesLocked: undefined })).toHaveProperty('picturesLocked', undefined);
  });
  it('change freely when open', () => {
    expect(respectLock({ ...locked, picturesLocked: undefined }, { assetId: 'other' })).toEqual({ assetId: 'other' });
  });
  it('hold for promotions too', () => {
    const p = { ...kael.promotions![0], picturesLocked: true, assetId: 'gold_map' };
    expect(respectPromotionLock(p, { name: 'Paladin', look: 'colors', assetId: 'x' })).toEqual({ name: 'Paladin' });
  });
});
