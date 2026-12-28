import type { BattleArt, CharacterDef, Promotion } from '../schemas/gameSchemas';

type Pictured = Pick<CharacterDef, 'portraitAssetId' | 'frontAssetId' | 'backAssetId' | 'assetId' | 'battleArt' | 'spritePalette' | 'picturesLocked'>;
const sheets = (a: BattleArt | undefined) => JSON.stringify([a?.assetId, a?.attacks?.thrust?.assetId, a?.attacks?.shoot?.assetId, a?.attacks?.bare?.assetId]);

/** Drops anything that would replace a locked picture. Where the hands are can still be nudged. */
export function respectLock<T extends object>(now: Pictured, change: T): T {
  if (!now.picturesLocked) return change;
  const safe = { ...change } as T & Partial<Pictured>;
  for (const k of ['portraitAssetId', 'frontAssetId', 'backAssetId', 'assetId', 'spritePalette'] as const) delete safe[k];
  if ('battleArt' in safe && sheets(safe.battleArt) !== sheets(now.battleArt)) delete safe.battleArt;
  return safe;
}

/** The same for one promotion, which also may not change into something its pictures do not fit. */
export function respectPromotionLock(now: Promotion, change: Partial<Promotion>): Partial<Promotion> {
  if (!now.picturesLocked) return change;
  const { look: _look, palette: _palette, disciplineId: _discipline, ...rest } = change;
  return respectLock({ ...now, spritePalette: now.palette }, rest);
}
