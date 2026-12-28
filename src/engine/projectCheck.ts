import { z } from 'zod';
import { loadValidatedGameData } from '../data';
import { AssetManifestEntrySchema, AudioTrackSchema } from '../schemas/gameSchemas';
import { battleProblems } from './force';
import { validateProjectIds } from './idRegistry';
import { filterCampaignForRelease } from './publish';
import { soundFiles } from './sounds';
import { checkStory } from './storyCheck';
import { brokenPointers, picturesNeeded, unmadeMaps } from './uses';

/** Everything that must be right before the game is built. Used by `npm run validate:data`. */
export function checkProject(assetsRaw: unknown, audioRaw: unknown) {
  // Throws with the exact field when a file has the wrong shape.
  const data = loadValidatedGameData();
  const assets = z.array(AssetManifestEntrySchema).parse(assetsRaw);
  const audio = z.array(AudioTrackSchema).parse(audioRaw);
  const errors = [...validateProjectIds({ ...data, approvedAssets: assets }).errors, ...brokenPointers(data)];

  const assetIds = new Set(assets.map((a) => a.id));
  for (const { who, id } of picturesNeeded(data)) if (!assetIds.has(id)) errors.push(`${who}: its picture "${id}" is missing.`);

  const shipped = filterCampaignForRelease(data.campaign, data.campaign.releaseScope).acts;
  const shippedMaps = new Set(shipped.flatMap((a) => a.nodes.map((n) => n.refId)));
  for (const m of data.battleMaps) {
    if (shippedMaps.has(m.id)) errors.push(...battleProblems(m, data.characters, data.tiles).map((p) => `${m.name}: ${p}`));
  }
  const story = checkStory(data, new Set(shipped.map((a) => a.id)));
  for (const s of story) if (s.problem) errors.push(`The player gets stuck before "${s.stop.label}": ${s.problem}`);

  return {
    errors,
    notes: unmadeMaps(data),
    files: [...[...assets, ...audio].map((a) => a.file), ...soundFiles(data.settings.sounds).map((s) => s.file)],
    summary: `${data.characters.length} characters, ${data.skills.length} skills, ${data.items.length} items, ${data.tiles.length} tiles, ${data.townMaps.length} towns, ${data.battleMaps.length} battles, ${data.storyLinks.length} scenes, ${story.length} story stops reached`,
  };
}
