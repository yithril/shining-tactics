import disciplinesRaw from './disciplines.json';
import comboTitlesRaw from './combo-titles.json';
import skillsRaw from './skills.json';
import tilesRaw from './tiles.json';
import charactersRaw from './characters.json';
import cutsceneRaw from './cutscene.json';
import aiProfilesRaw from './ai_profiles.json';
import townMapsRaw from './town_maps.json';
import storyFlagsRaw from './story_flags.json';
import campaignRaw from './campaign.json';
import itemsRaw from './items.json';
import storyLinksRaw from './story_links.json';
import gameStyleRaw from './game_style.json';
import settingsRaw from './game_settings.json';
import worldMapRaw from './world_map.json';
import {
  BattleMapSchema,
  CampaignSchema,
  CharacterDefSchema,
  ComboTitleSchema,
  CutsceneConfigSchema,
  DisciplineSchema,
  ItemDefSchema,
  SkillSchema,
  TileDefSchema,
  WorldMapSchema,
  AIProfileDefSchema,
  FlagDefSchema,
  TownMapDefSchema,
  StoryLinkSchema,
  GameStyleSchema,
  GameSettingsSchema,
} from '../schemas/gameSchemas';
import { z } from 'zod';

const mapFiles = import.meta.glob('./maps/*.json', { eager: true, import: 'default' });
// Chapter 1 stays first: the player build and default playtest start on battleMaps[0].
const FIRST_MAP = './maps/ch1_frozen_bridge.json';
const mapPaths = Object.keys(mapFiles).sort((a, b) =>
  a === FIRST_MAP ? -1 : b === FIRST_MAP ? 1 : a.localeCompare(b),
);

export function loadValidatedGameData() {
  return {
    disciplines: z.array(DisciplineSchema).parse(disciplinesRaw),
    comboTitles: z.array(ComboTitleSchema).parse(comboTitlesRaw),
    skills: z.array(SkillSchema).parse(skillsRaw),
    tiles: z.array(TileDefSchema).parse(tilesRaw),
    characters: z.array(CharacterDefSchema).parse(charactersRaw),
    battleMaps: mapPaths.map((p) => BattleMapSchema.parse(mapFiles[p])),
    cutsceneConfig: CutsceneConfigSchema.parse(cutsceneRaw),
    aiProfiles: z.array(AIProfileDefSchema).parse(aiProfilesRaw),
    townMaps: z.array(TownMapDefSchema).parse(townMapsRaw),
    storyFlags: z.array(FlagDefSchema).parse(storyFlagsRaw),
    campaign: CampaignSchema.parse(campaignRaw),
    items: z.array(ItemDefSchema).parse(itemsRaw),
    worldMap: WorldMapSchema.parse(worldMapRaw),
    storyLinks: z.array(StoryLinkSchema).parse(storyLinksRaw),
    gameStyle: GameStyleSchema.parse(gameStyleRaw),
    settings: GameSettingsSchema.parse(settingsRaw),
  };
}

export type GameData = ReturnType<typeof loadValidatedGameData>;
