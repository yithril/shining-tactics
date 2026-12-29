import type {
  AIProfileDef,
  AssetManifestEntry,
  BattleMap,
  Campaign,
  CharacterDef,
  ComboTitle,
  Discipline,
  ItemDef,
  Skill,
  TileDef,
  TownMapDef,
  WorldMap,
} from '../schemas/gameSchemas';

const GAME_ID_PATTERN = /^[a-z0-9][a-z0-9_]*$/;

export interface ValidatableProject {
  disciplines: readonly Discipline[];
  comboTitles: readonly ComboTitle[];
  skills: readonly Skill[];
  tiles: readonly TileDef[];
  characters: readonly CharacterDef[];
  items: readonly ItemDef[];
  battleMaps: readonly BattleMap[];
  townMaps: readonly TownMapDef[];
  worldMap: WorldMap;
  campaign: Campaign;
  aiProfiles: readonly AIProfileDef[];
  approvedAssets: readonly AssetManifestEntry[];
}

export interface IdValidationReport {
  ok: boolean;
  errors: string[];
  idCounts: Record<string, number>;
}

export function isValidGameId(id: string): boolean {
  return GAME_ID_PATTERN.test(id);
}

export function slugifyGameId(label: string): string {
  const cleaned = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'entry';
}

export function makeUniqueId(base: string, existingIds: readonly string[]): string {
  const stem = slugifyGameId(base);
  const taken = new Set(existingIds);
  if (!taken.has(stem)) return stem;
  let i = 2;
  while (taken.has(`${stem}_${i}`)) i++;
  return `${stem}_${i}`;
}

function checkUnique(
  kind: string,
  ids: readonly string[],
  errors: string[],
): Set<string> {
  const seen = new Set<string>();
  for (const id of ids) {
    if (!isValidGameId(id)) {
      errors.push(`Invalid ${kind} ID "${id}" (use lowercase letters, digits, underscores).`);
    }
    if (seen.has(id)) {
      errors.push(`Duplicate ${kind} ID "${id}".`);
    }
    seen.add(id);
  }
  return seen;
}

/**
 * Pure validator enforcing unique IDs and referential integrity across
 * every map, portal, character, discipline, skill, item, AI profile, and asset.
 */
export function validateProjectIds(project: ValidatableProject): IdValidationReport {
  const errors: string[] = [];

  const discIds = checkUnique('discipline', project.disciplines.map((d) => d.id), errors);
  const skillIds = checkUnique('skill', project.skills.map((s) => s.id), errors);
  const tileIds = checkUnique('tile', project.tiles.map((t) => t.id), errors);
  const charIds = checkUnique('character', project.characters.map((c) => c.id), errors);
  const itemIds = checkUnique('item', project.items.map((i) => i.id), errors);
  const aiIds = checkUnique('aiProfile', project.aiProfiles.map((a) => a.id), errors);
  for (const m of project.battleMaps) for (const way of new Set([...Object.values(m.strategies ?? {}).flat(), ...m.placements.flatMap((p) => p.aiProfile ?? [])])) {
    if (!aiIds.has(way)) errors.push(`${m.name}: the behaviour "${way}" does not exist.`);
  }
  const assetIds = checkUnique('asset', project.approvedAssets.map((a) => a.id), errors);

  const allMapIdList = [
    ...project.battleMaps.map((m) => m.id),
    ...project.townMaps.map((m) => m.id),
    project.worldMap.id,
  ];
  const mapIds = checkUnique('map', allMapIdList, errors);

  // Doors may lead to maps from unfinished acts, or back to the last town.
  const allowedStubMaps = new Set([
    '@last',
    'sunspire_citadel',
    ...project.campaign.acts.filter((a) => a.releaseStatus === 'draft').flatMap((a) => a.nodes.map((n) => n.refId)),
  ]);

  for (const d of project.disciplines) {
    for (const u of d.unlocks) {
      if (!skillIds.has(u.skillId)) {
        errors.push(`Discipline "${d.id}" unlocks missing skillId "${u.skillId}".`);
      }
    }
  }

  for (const c of project.characters) {
    for (const did of c.disciplines) {
      if (!discIds.has(did)) {
        errors.push(`Character "${c.id}" references missing disciplineId "${did}".`);
      }
    }
    if (!c.kit && !c.disciplines.length) errors.push(`Character "${c.id}" has no class.`);
    if (c.answer && !skillIds.has(c.answer.skillId)) errors.push(`Character "${c.id}" answers with missing skillId "${c.answer.skillId}"`);
    for (const k of c.kit?.skills ?? []) if (!skillIds.has(k.skillId)) errors.push(`Character "${c.id}" learns missing skillId "${k.skillId}".`);
    if (c.assetId && !assetIds.has(c.assetId)) {
      errors.push(`Character "${c.id}" references missing assetId "${c.assetId}".`);
    }
  }

  for (const portal of project.worldMap.portals) {
    if (!mapIds.has(portal.targetMapId) && !allowedStubMaps.has(portal.targetMapId)) {
      errors.push(`World portal "${portal.id}" points to missing mapId "${portal.targetMapId}".`);
    }
  }

  for (const tm of project.townMaps) {
    for (const portal of tm.portals) {
      if (!mapIds.has(portal.targetMapId) && !allowedStubMaps.has(portal.targetMapId)) {
        errors.push(`Town "${tm.id}" portal "${portal.id}" points to missing mapId "${portal.targetMapId}".`);
      }
    }
  }

  for (const act of project.campaign.acts) {
    if (act.releaseStatus !== 'ready') continue;
    for (const node of act.nodes) {
      if ((node.kind === 'town' || node.kind === 'battle') && !mapIds.has(node.refId)) {
        errors.push(`Campaign node "${node.id}" (${node.kind}) references missing mapId "${node.refId}".`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    idCounts: {
      maps: mapIds.size,
      characters: charIds.size,
      disciplines: discIds.size,
      skills: skillIds.size,
      items: itemIds.size,
      tiles: tileIds.size,
      aiProfiles: aiIds.size,
      assets: assetIds.size,
    },
  };
}
