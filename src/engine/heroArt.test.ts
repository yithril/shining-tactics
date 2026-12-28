import { describe, expect, it } from 'vitest';
import { backRequest, battleRequest, extraRequests, faceRequest, frontRequest, mapRequest, perRequest } from './heroArt';
import { lookOf, mainColours, recolor } from './looks';
import { guideMarks, poseWords } from '../game/poseGuides';
import { BATTLE_FRAMES } from './looks';
import { picturesNeeded, pictureUses } from './uses';
import { loadValidatedGameData } from '../data';
import type { CharacterDef } from '../schemas/gameSchemas';

const gameData = loadValidatedGameData();
const names = (n: number) => Array.from({ length: n }, (_, i) => `pose${i}`);
const sent = (r: { body: Record<string, unknown> }) => (r.body.edit_images as Array<{ image: { base64: string } }>).map((e) => e.image.base64);
const pic = (base64: string, w = 128) => ({ base64, w, h: w });
const refs = (r: { body: Record<string, unknown> }) => (r.body.reference_images as Array<{ image: { base64: string } }>).map((x) => x.image.base64);

describe('making a hero', () => {
  it('never puts more pictures in a request than PixelLab takes', () => {
    expect([perRequest(64), perRequest(128)]).toEqual([16, 4]);
  });

  it('asks for bright portraits, shoulders up, facing left, that match the ones already there', () => {
    const style = gameData.gameStyle;
    const plain = faceRequest(style, 'A mouse knight', { palette: 'P' });
    const posed = faceRequest(style, 'A mouse knight', { palette: 'P', like: [{ base64: 'SF', w: 48, h: 56 }] });
    for (const r of [plain, posed]) expect(r.body.description).toMatch(/^A mouse knight\. .*shoulders up.*looking left/);
    for (const r of [plain, posed]) {
      expect(r.body.description).toMatch(/brightly and evenly lit/);
      expect(r.body.description).not.toMatch(/deep shadow|bold shadow/i);
      // Limiting them to the map's colours is what made them dull.
      expect([r.body.color_image, r.body.target_palette, r.body.style_image]).toEqual([undefined, undefined, undefined]);
    }
    expect(plain.body.reference_images).toBeUndefined();
    const [shown] = posed.body.reference_images as Array<{ image: { base64: string }; size: unknown; usage_description: string }>;
    expect([shown.image.base64, shown.size]).toEqual(['SF', { width: 48, height: 56 }]);
    expect(shown.usage_description).toContain('Do not copy the species, face');
    expect(shown.usage_description.length).toBeLessThanOrEqual(500);
  });

  it('can paint the same person again, brighter', () => {
    const r = faceRequest(gameData.gameStyle, 'A goblin', { palette: 'P', who: pic('OLD'), like: [pic('KAEL'), pic('LYRA')] });
    expect(refs(r)).toEqual(['OLD', 'KAEL', 'LYRA']);
    expect((r.body.reference_images as Array<{ usage_description: string }>)[0].usage_description).toContain('keep the same species');
  });

  it('always asks for empty hands, whatever was typed', () => {
    const style = gameData.gameStyle;
    const [f, b, g] = [pic('FRONT'), pic('BACK'), pic('GUIDE', 512)];
    const all = [frontRequest(style, pic('FACE')), backRequest(style, f), mapRequest(style, f, b, pic('GUIDE', 192)), battleRequest(style, true, { front: f, back: b, guide: g }, poseWords(null))];
    for (const r of all) {
      expect(r.body.description).toContain('Completely unarmed');
      expect(String(r.body.description).length).toBeLessThanOrEqual(4000);
    }
    expect(all[0].body.description).toContain('facing directly at the viewer');
    expect(faceRequest(style, 'A mouse', { palette: 'P' }).body.description).toContain('No weapons');
  });

  it('draws heroes from behind and enemies from the front, each pose named once', () => {
    const style = gameData.gameStyle;
    const pictures = { front: pic('FRONT'), back: pic('BACK'), guide: pic('GUIDE', 512) };
    const hero = battleRequest(style, true, pictures, poseWords(null), 'Raises a hand');
    const foe = battleRequest(style, false, pictures, poseWords(null));
    expect([refs(hero), refs(foe)]).toEqual([['BACK', 'FRONT', 'GUIDE'], ['FRONT', 'BACK', 'GUIDE']]);
    expect(hero.body.image_size).toEqual({ width: 512, height: 512 });
    expect(hero.body.description).toContain('Raises a hand');
    expect(poseWords(null)).toHaveLength(BATTLE_FRAMES);
    expect(hero.body.description).toContain('The last 2 squares are empty');
  });

  it('puts the weapon on the side the figure faces', () => {
    const [hero, foe] = [guideMarks(true), guideMarks(false)];
    expect(hero).toHaveLength(BATTLE_FRAMES);
    // The strike: heroes reach left, enemies reach right.
    expect(hero[4].x).toBeLessThan(0.3);
    expect(foe[4].x).toBeGreaterThan(0.7);
    expect(hero[4].angle).toBe(-foe[4].angle);
    expect((['thrust', 'shoot', 'bare'] as const).map((m) => guideMarks(true, m).length)).toEqual([4, 4, 4]);
  });

  it('adds one extra to finished poses without redrawing the person', () => {
    const r = extraRequests(names(14), 128, 'Golden wings');
    expect(r.flatMap(sent)).toEqual(names(14));
    expect(r.every((x) => x.body.reference_image === undefined && String(x.body.description).endsWith('Change nothing else.'))).toBe(true);
  });
});

const BLUE = [0x27, 0x59, 0xc4, 255], RED = [0xc9, 0x2e, 0x3a, 255], OUTLINE = [20, 20, 30, 255];
const plain = { primary: '#111111', secondary: '#222222', cape: '#333333', accent: '#444444' };

describe('colors', () => {
  it('reads the main colors off a picture, ignoring the outline', () => {
    const c = mainColours(new Uint8ClampedArray([...BLUE, ...BLUE, ...BLUE, ...RED, ...RED, ...OUTLINE, ...OUTLINE, ...OUTLINE, ...OUTLINE]), plain);
    expect([c.primary, c.cape, c.accent]).toEqual(['#2759c4', '#c92e3a', '#444444']);
  });

  it('puts clothes before steel, and keeps brown hair apart', () => {
    const [HAIR, STEEL] = [[0x6e, 0x46, 0x24, 255], [0xa8, 0xb4, 0xcc, 255]];
    const c = mainColours(new Uint8ClampedArray([...HAIR, ...HAIR, ...HAIR, ...STEEL, ...STEEL, ...STEEL, ...BLUE, ...BLUE, ...RED]), plain);
    expect(c).toEqual({ primary: '#2759c4', cape: '#c92e3a', accent: '#a8b4cc', secondary: '#6e4624' });
  });

  it('those colors are the ones a promotion then swaps', () => {
    const px = new Uint8ClampedArray([...BLUE, ...BLUE, ...RED]);
    const from = mainColours(px, plain);
    recolor(px, from, { ...from, primary: '#2f7a45' });
    expect(px[1]).toBeGreaterThan(px[2]);
    expect([...px.slice(8)]).toEqual(RED);
  });
});

describe('promotion pictures', () => {
  const kael = gameData.characters.find((c) => c.id === 'kael')!;
  const made: CharacterDef = { ...kael, assetId: 'own_map', portraitAssetId: 'own_face' };
  it('keep the hero\'s own pictures in new colors, unless the promotion has its own', () => {
    const p = { ...kael.promotions![0], look: 'extra' as const };
    expect(lookOf(made, p).assetId).toBe('own_map');
    expect(lookOf(made, p).palette).toEqual(p.palette);
    expect(lookOf(made, { ...p, assetId: 'winged_map' })).toMatchObject({ assetId: 'winged_map', portraitAssetId: 'own_face' });
  });
  it('know who uses them, so they are not thrown out by mistake', () => {
    const d = { ...gameData, characters: [{ ...made, promotions: [{ ...kael.promotions![0], look: 'extra' as const, assetId: 'winged_map' }] }] };
    expect(picturesNeeded(d).map((x) => x.id)).toEqual(expect.arrayContaining(['own_map', 'own_face', 'winged_map']));
    expect(pictureUses(d, 'winged_map')).toHaveLength(1);
  });
});
