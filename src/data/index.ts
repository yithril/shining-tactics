import disciplinesRaw from './disciplines.json';
import comboTitlesRaw from './combo-titles.json';
import skillsRaw from './skills.json';
import tilesRaw from './tiles.json';
import charactersRaw from './characters.json';
import cutsceneRaw from './cutscene.json';
import aiProfilesRaw from './ai_profiles.json';
import townMapsRaw from './town_maps.json';
import stampsRaw from './stamps.json';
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
  StampSchema,
} from '../schemas/gameSchemas';
import { z } from 'zod';

const mapFiles = import.meta.glob('./maps/*.json', { eager: true, import: 'default' });
// Chapter 1 stays first: the player build and default playtest start on battleMaps[0].
const FIRST_MAP = './maps/ch1_frozen_bridge.json';
const mapPaths = Object.keys(mapFiles).sort((a, b) =>
  a === FIRST_MAP ? -1 : b === FIRST_MAP ? 1 : a.localeCompare(b),
);

export const GameDataSchema = z.object({
  disciplines: z.array(DisciplineSchema),
  comboTitles: z.array(ComboTitleSchema),
  skills: z.array(SkillSchema),
  tiles: z.array(TileDefSchema),
  characters: z.array(CharacterDefSchema),
  battleMaps: z.array(BattleMapSchema),
  cutsceneConfig: CutsceneConfigSchema,
  aiProfiles: z.array(AIProfileDefSchema),
  townMaps: z.array(TownMapDefSchema),
  storyFlags: z.array(FlagDefSchema),
  campaign: CampaignSchema,
  items: z.array(ItemDefSchema),
  worldMap: WorldMapSchema,
  storyLinks: z.array(StoryLinkSchema),
  gameStyle: GameStyleSchema,
  settings: GameSettingsSchema,
  stamps: z.array(StampSchema),
});

export type GameData = z.infer<typeof GameDataSchema>;

export const loadValidatedGameData = (): GameData =>
  GameDataSchema.parse({
    disciplines: disciplinesRaw,
    comboTitles: comboTitlesRaw,
    skills: skillsRaw,
    tiles: tilesRaw,
    characters: charactersRaw,
    battleMaps: mapPaths.map((p) => mapFiles[p]),
    cutsceneConfig: cutsceneRaw,
    aiProfiles: aiProfilesRaw,
    townMaps: townMapsRaw,
    storyFlags: storyFlagsRaw,
    campaign: campaignRaw,
    items: itemsRaw,
    worldMap: worldMapRaw,
    storyLinks: storyLinksRaw,
    gameStyle: gameStyleRaw,
    settings: settingsRaw,
    stamps: stampsRaw,
  });
