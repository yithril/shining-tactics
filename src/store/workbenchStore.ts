import { standsOnOf } from '../engine/ground';
import { EMPTY, layDown, roofsOf, rowsOf, setOf, standUp, topsOf } from '../engine/layers';
import { create } from 'zustand';
import { temporal } from 'zundo';
import { loadValidatedGameData } from '../data';
import { restand } from '../engine/stamps';
import { itemAs } from '../engine/makers';
import { makeUniqueId } from '../engine/idRegistry';
import type {
  AIProfileDef,
  AssetManifestEntry,
  AudioTrack,
  BattleMap,
  BattleMusicMode,
  Campaign,
  CharacterDef,
  ComboTitle,
  CutsceneConfig,
  CutsceneTiming,
  Discipline,
  FlagDef,
  GameSettings,
  GameStyle,
  ItemDef,
  Skill,
  Stamp,
  StoryLink,
  TileDef,
  TownMapDef,
  VfxStep,
  WorldMap,
} from '../schemas/gameSchemas';

export interface EditableProjectData {
  disciplines: Discipline[];
  comboTitles: ComboTitle[];
  skills: Skill[];
  tiles: TileDef[];
  characters: CharacterDef[];
  items: ItemDef[];
  battleMaps: BattleMap[];
  townMaps: TownMapDef[];
  worldMap: WorldMap;
  cutsceneConfig: CutsceneConfig;
  campaign: Campaign;
  aiProfiles: AIProfileDef[];
  approvedAssets: AssetManifestEntry[];
  audioTracks: AudioTrack[];
  battleMusicMode: BattleMusicMode;
  storyFlags: FlagDef[];
  storyLinks: StoryLink[];
  gameStyle: GameStyle;
  settings: GameSettings;
  stamps: Stamp[];
}

type Undoable = Omit<EditableProjectData, 'approvedAssets' | 'audioTracks'>;

/** Lists whose entries can be copied and deleted. */
export type EntityKind = 'characters' | 'skills' | 'items' | 'tiles' | 'disciplines' | 'aiProfiles' | 'battleMaps' | 'townMaps' | 'storyFlags';

export interface WorkbenchActions {
  // Story
  setCampaign: (change: (c: Campaign) => Campaign) => void;
  addStoryFlag: (label: string) => string;
  renameStoryFlag: (id: string, label: string) => void;
  /** Adds a link, or replaces the one with the same id. */
  saveLink: (link: StoryLink) => void;
  addLink: (link: Omit<StoryLink, 'id'>, name: string) => string;
  removeLink: (id: string) => void;
  /** Swaps a link with the one before (-1) or after (1) it on the same map. */
  moveLink: (id: string, by: -1 | 1) => void;
  setGameStyle: (patch: Partial<GameStyle>) => void;
  setSettings: (patch: Partial<GameSettings>) => void;

  // Anything with an id
  copyEntity: (kind: EntityKind, id: string) => string;
  /** Check `usesOf` first: this does not look for places that still need it. */
  removeEntity: (kind: EntityKind, id: string) => void;

  // Maps
  addBattleMap: (name: string, chapter?: string) => string;
  deleteBattleMap: (mapId: string) => void;
  updateBattleMap: (mapId: string, patch: Partial<BattleMap>) => void;
  addTownMap: (name: string, kind: 'town' | 'hq') => string;
  updateTownMap: (mapId: string, patch: Partial<TownMapDef>) => void;
  updateWorldMap: (patch: Partial<WorldMap>) => void;
  /** Paints one square of any map's ground. */
  paintTile: (mapId: string, col: number, row: number, code: string) => void;
  paintRoof: (mapId: string, col: number, row: number, code: string) => void;

  // Characters
  addCharacter: (name: string, faction: 'player' | 'enemy') => string;
  updateCharacter: (id: string, patch: Partial<CharacterDef>) => void;
  toggleCharacterDiscipline: (charId: string, discId: string) => void;

  // Game Rules
  addDiscipline: (name: string) => string;
  updateDiscipline: (id: string, patch: Partial<Discipline>) => void;
  addDisciplineUnlock: (discId: string, level: number, skillId: string) => void;
  removeDisciplineUnlock: (discId: string, skillId: string) => void;
  upsertComboTitle: (disciplines: string[], title: string) => void;

  addSkill: (name: string) => string;
  updateSkill: (id: string, patch: Partial<Skill>) => void;
  setSkillTimeline: (id: string, timeline: VfxStep[]) => void;

  addItem: (name: string) => string;
  updateItem: (id: string, patch: Partial<ItemDef>) => void;

  addTileDef: (name: string) => string;
  updateTileDef: (id: string, patch: Partial<TileDef>) => void;
  /** Moves a tile between the ground and what stands on it, on every map. */
  setTileStands: (id: string, stands: boolean) => void;
  renameTileSet: (from: string, to: string) => void;
  addStamp: (stamp: Omit<Stamp, 'id'>) => string;
  updateStamp: (id: string, patch: Partial<Stamp>) => void;
  removeStamp: (id: string) => void;
  deleteTileDef: (id: string) => void;
  setCutsceneDefault: (kind: keyof CutsceneConfig, timing: CutsceneTiming) => void;

  addAiProfile: (name: string) => string;
  updateAiProfile: (id: string, patch: Partial<AIProfileDef>) => void;

  // Approved Assets & Audio Manifest
  setApprovedAssets: (assets: AssetManifestEntry[]) => void;
  updateApprovedAsset: (id: string, patch: Partial<AssetManifestEntry>) => void;
  bumpAssetUsage: (id: string) => void;
  setAudioTracks: (tracks: AudioTrack[]) => void;
  setBattleMusicMode: (mode: BattleMusicMode) => void;
  updateAudioTrack: (id: string, patch: Partial<AudioTrack>) => void;
}

export type WorkbenchStore = EditableProjectData & WorkbenchActions;

const allMapIds = (s: EditableProjectData) => [...s.battleMaps, ...s.townMaps, s.worldMap].map((m) => m.id);

/** Room for a few hundred more tiles once the plain letters run out. */
const MORE_CODES = Array.from({ length: 0x24f - 0xc0 + 1 }, (_, i) => String.fromCharCode(0xc0 + i)).join('');
/** Maps store one letter per square, so every tile needs its own. */
function freeTileCode(name: string, tiles: readonly TileDef[]): string {
  const used = new Set(tiles.map((t) => t.code));
  const wanted = `${name.toUpperCase().replace(/[^A-Z]/g, '')}ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz${MORE_CODES}`;
  return [...wanted].find((ch) => !used.has(ch)) ?? '?';
}

function setRowChar(rows: string[], col: number, row: number, code: string): string[] {
  return rows.map((r, rIdx) => {
    if (rIdx !== row) return r;
    const ch = (code || '.')[0];
    return r.slice(0, col) + ch + r.slice(col + 1);
  });
}

function buildInitialData(): EditableProjectData {
  const validated = loadValidatedGameData();
  return {
    disciplines: validated.disciplines,
    comboTitles: validated.comboTitles,
    skills: validated.skills,
    tiles: validated.tiles,
    characters: validated.characters,
    items: validated.items,
    battleMaps: validated.battleMaps,
    townMaps: validated.townMaps,
    worldMap: validated.worldMap,
    cutsceneConfig: validated.cutsceneConfig,
    campaign: validated.campaign,
    aiProfiles: validated.aiProfiles,
    approvedAssets: [],
    audioTracks: [],
    battleMusicMode: 'boss_override',
    storyFlags: validated.storyFlags,
    storyLinks: validated.storyLinks,
    gameStyle: validated.gameStyle,
    settings: validated.settings,
    stamps: validated.stamps,
  };
}

export const useWorkbenchStore = create<WorkbenchStore>()(
  temporal(
    (set, get) => ({
      ...buildInitialData(),

      setCampaign: (change) => set((s) => ({ campaign: change(s.campaign) })),

      addStoryFlag: (label) => {
        const s = get();
        const id = makeUniqueId(label || 'moment', s.storyFlags.map((f) => f.id));
        set({ storyFlags: [...s.storyFlags, { id, label: label || id, setBy: '' }] });
        return id;
      },
      renameStoryFlag: (id, label) =>
        set((s) => ({ storyFlags: s.storyFlags.map((f) => (f.id === id ? { ...f, label } : f)) })),

      saveLink: (link) =>
        set((s) => ({
          storyLinks: s.storyLinks.some((l) => l.id === link.id)
            ? s.storyLinks.map((l) => (l.id === link.id ? link : l))
            : [...s.storyLinks, link],
        })),
      addLink: (link, name) => {
        const s = get();
        const id = makeUniqueId(name, s.storyLinks.map((l) => l.id));
        set({ storyLinks: [...s.storyLinks, { ...link, id }] });
        return id;
      },
      removeLink: (id) => set((s) => ({ storyLinks: s.storyLinks.filter((l) => l.id !== id) })),
      moveLink: (id, by) =>
        set((s) => {
          const links = [...s.storyLinks];
          const at = links.findIndex((l) => l.id === id);
          let to = at + by;
          // What one person says is a list of its own.
          const mine = links[at];
          const same = (l: StoryLink) => l.mapId === mine?.mapId && (mine.when !== 'talk' || (l.when === 'talk' && l.target === mine.target));
          while (links[to] && !same(links[to])) to += by;
          if (!links[at] || !links[to]) return s;
          [links[at], links[to]] = [links[to], links[at]];
          return { storyLinks: links };
        }),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      setGameStyle: (patch) => set((s) => ({ gameStyle: { ...s.gameStyle, ...patch } })),

      copyEntity: (kind, id) => {
        const s = get();
        const list = s[kind] as Array<{ id: string; name?: string; label?: string }>;
        const found = list.find((x) => x.id === id);
        if (!found) return id;
        const taken = kind === 'battleMaps' || kind === 'townMaps' ? allMapIds(s) : list.map((x) => x.id);
        const copy = structuredClone(found);
        copy.id = makeUniqueId(id, taken);
        if (copy.name) copy.name = `${copy.name} copy`;
        if (copy.label) copy.label = `${copy.label} copy`;
        if (kind === 'tiles') (copy as TileDef).code = freeTileCode(copy.name ?? '', s.tiles);
        // People and chests need their own ids, or a scene on one map would move things on the other.
        if (kind === 'townMaps') {
          const used = s.townMaps.flatMap((t) => t.things.map((x) => x.id));
          for (const thing of (copy as unknown as TownMapDef).things) {
            thing.id = makeUniqueId(thing.id, used);
            used.push(thing.id);
          }
        }
        if (kind === 'battleMaps') delete (copy as unknown as BattleMap).winFlag;
        if (kind === 'characters') (copy as unknown as CharacterDef).isLeader = false;
        set({ [kind]: [...list, copy] } as Partial<EditableProjectData>);
        return copy.id;
      },
      removeEntity: (kind, id) =>
        set((s) => {
          const list = s[kind] as Array<{ id: string }>;
          if (list.length <= 1) return s;
          const patch: Partial<EditableProjectData> = { [kind]: list.filter((x) => x.id !== id) };
          if (kind === 'battleMaps' || kind === 'townMaps') patch.storyLinks = s.storyLinks.filter((l) => l.mapId !== id);
          return patch;
        }),

      addBattleMap: (name, chapter = '') => {
        const s = get();
        const id = makeUniqueId(name, allMapIds(s));
        const newMap: BattleMap = {
          id,
          name,
          chapter: chapter || name,
          cols: 15,
          rows: 9,
          tileSize: 32,
          rowsData: Array.from({ length: 9 }, () => 'GGGGGGGGGGGGGGG'),
          placements: [],
          startSquares: [[3, 4], [2, 3], [2, 5], [1, 4], [1, 2], [1, 6]].map(([col, row]) => ({ col, row })),
          win: { kind: 'all' },
        };
        set({ battleMaps: [...s.battleMaps, newMap] });
        return id;
      },
      deleteBattleMap: (mapId) => get().removeEntity('battleMaps', mapId),
      updateBattleMap: (mapId, patch) =>
        set((s) => ({ battleMaps: s.battleMaps.map((m) => (m.id === mapId ? { ...m, ...patch } : m)) })),

      addTownMap: (name, kind) => {
        const s = get();
        const id = makeUniqueId(name, allMapIds(s));
        const newTown: TownMapDef = {
          id,
          name,
          kind,
          cols: 15,
          rows: 9,
          groundRows: Array.from({ length: 9 }, (_, r) =>
            kind === 'hq'
              ? r === 0 ? 'SSSSSSSSSSSSSSS' : r === 8 ? 'SSSSSSSCSSSSSSS' : 'SHHHHHHCHHHHHHS'
              : r === 0 ? 'GGGGGGGGGGGGGGG' : 'GGGGGGGCGGGGGGG',
          ),
          ...(kind === 'town' ? { topRows: Array.from({ length: 9 }, (_, r) => (r === 0 ? 'TTTTTTTTTTTTTTT' : r === 8 ? 'TTTTTTT.TTTTTTT' : 'T.............T')) } : {}),
          things: [],
          start: { col: 7, row: 6 },
          portals: [
            {
              id: `${id}_exit`,
              label: kind === 'hq' ? 'Back to town' : 'World Map',
              col: 7,
              row: 8,
              targetMapId: kind === 'hq' ? '@last' : s.worldMap.id,
              targetCol: 0,
              targetRow: 0,
              fastTravelEnabled: true,
            },
          ],
        };
        set({ townMaps: [...s.townMaps, newTown] });
        return id;
      },
      updateTownMap: (mapId, patch) =>
        set((s) => ({ townMaps: s.townMaps.map((m) => (m.id === mapId ? { ...m, ...patch } : m)) })),
      updateWorldMap: (patch) => set((s) => ({ worldMap: { ...s.worldMap, ...patch } })),

      paintRoof: (mapId, col, row, code) =>
        set((s) => ({ townMaps: s.townMaps.map((m) => { const roofs = m.id === mapId ? roofsOf(m) : undefined; return roofs ? { ...m, roofRows: setRowChar(roofs, col, row, code) } : m; }) })),

      paintTile: (mapId, col, row, code) =>
        set((s) => {
          if (s.worldMap.id === mapId) return { worldMap: { ...s.worldMap, rowsData: setRowChar(s.worldMap.rowsData, col, row, code) } };
          // Trees and the like go on top and leave the ground alone.
          const top = code === EMPTY || Boolean(s.tiles.find((t) => t.code === code)?.stands);
          const onTop = (m: BattleMap | TownMapDef) => ({ topRows: setRowChar(topsOf(m), col, row, code) });
          if (s.battleMaps.some((m) => m.id === mapId)) {
            return { battleMaps: s.battleMaps.map((m) => (m.id === mapId ? { ...m, ...(top ? onTop(m) : { rowsData: setRowChar(m.rowsData, col, row, code) }) } : m)) };
          }
          return { townMaps: s.townMaps.map((m) => (m.id === mapId ? { ...m, ...(top ? onTop(m) : { groundRows: setRowChar(m.groundRows, col, row, code) }) } : m)) };
        }),

      addCharacter: (name, faction) => {
        const s = get();
        const id = makeUniqueId(name, s.characters.map((c) => c.id));
        const newChar: CharacterDef = {
          id,
          name,
          faction,
          isLeader: false,
          isBoss: false,
          level: 1,
          disciplines: [(s.disciplines.find((d) => d.id === 'warrior') ?? s.disciplines[0])?.id ?? 'warrior'],
          movementClass: 'foot',
          weaponRange: [1, 1],
          stats: { hp: 18, mp: 6, att: 9, def: 6, agi: 7, mov: 5 },
          aiProfile: faction === 'enemy' ? 'aggressive' : undefined,
          spritePalette: {
            primary: faction === 'player' ? '#2d66d6' : '#8c2a42',
            secondary: '#4a352a',
            cape: faction === 'player' ? '#c92e3a' : '#3b2442',
            accent: '#f0c44d',
          },
          portraitMood: faction === 'player' ? 'hero' : 'goblin',
          ...(faction === 'player' ? { joins: 'ask' as const, minBond: 0, startBond: 0 } : {}),
        };
        set({ characters: [...s.characters, newChar] });
        return id;
      },

      updateCharacter: (id, patch) =>
        set((s) => ({
          characters: s.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)),
          // Where they stand in a town, their name goes with them.
          ...(patch.name && s.townMaps.some((t) => t.things.some((x) => x.characterId === id))
            ? { townMaps: s.townMaps.map((t) => ({ ...t, things: t.things.map((x) => (x.characterId === id ? { ...x, name: patch.name! } : x)) })) }
            : {}),
        })),

      toggleCharacterDiscipline: (charId, discId) =>
        set((s) => ({
          characters: s.characters.map((c) => {
            if (c.id !== charId) return c;
            const has = c.disciplines.includes(discId);
            if (has) {
              if (c.disciplines.length <= 1) return c;
              return { ...c, disciplines: c.disciplines.filter((d) => d !== discId) };
            }
            if (c.disciplines.length >= 3) return c;
            return { ...c, disciplines: [...c.disciplines, discId] };
          }),
        })),

      addDiscipline: (name) => {
        const s = get();
        const id = makeUniqueId(name, s.disciplines.map((d) => d.id));
        const disc: Discipline = {
          id,
          name,
          movementClass: 'foot',
          growthRanges: { hp: [1, 3], mp: [0, 2], att: [1, 2], def: [1, 2], agi: [1, 2] },
          unlocks: [],
        };
        set({ disciplines: [...s.disciplines, disc] });
        return id;
      },

      updateDiscipline: (id, patch) =>
        set((s) => ({
          disciplines: s.disciplines.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        })),

      addDisciplineUnlock: (discId, level, skillId) =>
        set((s) => ({
          disciplines: s.disciplines.map((d) => {
            if (d.id !== discId) return d;
            if (d.unlocks.some((u) => u.skillId === skillId)) return d;
            return {
              ...d,
              unlocks: [...d.unlocks, { level: Math.max(1, level), skillId }].sort((a, b) => a.level - b.level),
            };
          }),
        })),

      removeDisciplineUnlock: (discId, skillId) =>
        set((s) => ({
          disciplines: s.disciplines.map((d) =>
            d.id === discId ? { ...d, unlocks: d.unlocks.filter((u) => u.skillId !== skillId) } : d,
          ),
        })),

      upsertComboTitle: (disciplines, title) =>
        set((s) => {
          const sortedKey = [...disciplines].sort().join('+');
          const exists = s.comboTitles.some((c) => [...c.disciplines].sort().join('+') === sortedKey);
          return {
            comboTitles: exists
              ? s.comboTitles.map((c) =>
                  [...c.disciplines].sort().join('+') === sortedKey ? { disciplines, title } : c,
                )
              : [...s.comboTitles, { disciplines, title }],
          };
        }),

      addSkill: (name) => {
        const s = get();
        const id = makeUniqueId(name, s.skills.map((sk) => sk.id));
        const newSkill: Skill = {
          id,
          name,
          mpCost: 4,
          range: [1, 2],
          shape: 'single',
          element: 'none',
          power: 6,
          effects: ['damage'],
          description: 'Custom ability created in the Workbench.',
          timeline: [
            { cmd: 'windup', durationMs: 220, label: 'Ready' },
            { cmd: 'vfx', durationMs: 260, label: 'Cast' },
            { cmd: 'damage', durationMs: 140, label: 'Impact' },
          ],
        };
        set({ skills: [...s.skills, newSkill] });
        return id;
      },

      updateSkill: (id, patch) =>
        set((s) => ({
          skills: s.skills.map((sk) => (sk.id === id ? { ...sk, ...patch } : sk)),
        })),

      setSkillTimeline: (id, timeline) =>
        set((s) => ({
          skills: s.skills.map((sk) => (sk.id === id ? { ...sk, timeline } : sk)),
        })),

      addItem: (name) => {
        const s = get();
        const id = makeUniqueId(name, s.items.map((i) => i.id));
        const newItem: ItemDef = {
          id,
          name,
          ...itemAs('Sword', 'Starter'),
        };
        set({ items: [...s.items, newItem] });
        return id;
      },

      updateItem: (id, patch) =>
        set((s) => ({
          items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
        })),

      addTileDef: (name) => {
        const s = get();
        const id = makeUniqueId(name, s.tiles.map((t) => t.id));
        const code = freeTileCode(name, s.tiles);
        const tile: TileDef = {
          id,
          name,
          code,
          defBonusPct: 10,
          moveCosts: { foot: 1, mounted: 1, flyer: 1, aquatic: null },
          transforms: {},
          revertHazard: 'none',
          palette: { base: '#4a7a5c', accent: '#365e46', highlight: '#76b08a' },
        };
        set({ tiles: [...s.tiles, tile] });
        return id;
      },

      updateTileDef: (id, patch) =>
        set((s) => ({
          tiles: s.tiles.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),

      setTileStands: (id, stands) =>
        set((s) => {
          const tile = s.tiles.find((t) => t.id === id);
          if (!tile) return s;
          // A picture that was drawn on some ground says which, so that is what stays behind.
          const drawnOn = standsOnOf(s.approvedAssets.find((a) => a.id === tile.assetId));
          const under = s.tiles.find((t) => t.id === drawnOn && !t.stands && t.id !== id)?.code;
          const move = (m: BattleMap | TownMapDef) => {
            const now = { ground: rowsOf(m), tops: topsOf(m) };
            if (![...now.ground, ...now.tops].some((r) => r.includes(tile.code))) return null;
            return stands ? standUp(now, tile.code, s.tiles, under) : layDown(now, tile.code);
          };
          return {
            tiles: s.tiles.map((t) => (t.id === id ? { ...t, stands: stands || undefined } : t)),
            battleMaps: s.battleMaps.map((m) => { const x = move(m); return x ? { ...m, rowsData: x.ground, topRows: x.tops } : m; }),
            stamps: s.stamps.map((x) => restand(x, tile.code, stands, s.tiles, under)),
            townMaps: s.townMaps.map((m) => { const x = move(m); return x ? { ...m, groundRows: x.ground, topRows: x.tops } : m; }),
          };
        }),

      addStamp: (stamp) => {
        const s = get();
        const id = makeUniqueId(stamp.name, s.stamps.map((x) => x.id));
        set({ stamps: [...s.stamps, { ...stamp, id }] });
        return id;
      },
      updateStamp: (id, patch) => set((s) => ({ stamps: s.stamps.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      removeStamp: (id) => set((s) => ({ stamps: s.stamps.filter((x) => x.id !== id) })),

      renameTileSet: (from, to) =>
        set((s) => {
          const swap = <T extends { tileSet?: string }>(m: T): T => (m.tileSet === from ? { ...m, tileSet: to } : m);
          return { tiles: s.tiles.map((t) => (setOf(t) === from ? { ...t, set: to } : t)), battleMaps: s.battleMaps.map(swap), townMaps: s.townMaps.map(swap) };
        }),

      deleteTileDef: (id) =>
        set((s) => {
          const tile = s.tiles.find((t) => t.id === id);
          const onMap = (rows: string[], tops: string[] = []) => Boolean(tile) && [...rows, ...tops].some((r) => r.includes(tile!.code));
          if (!tile || s.battleMaps.some((m) => onMap(m.rowsData, m.topRows)) || s.townMaps.some((m) => onMap(m.groundRows, [...(m.topRows ?? []), ...(m.roofRows ?? [])])) || s.stamps.some((x) => onMap(x.ground, [...x.tops, ...(x.roofs ?? [])]))) return s;
          return { tiles: s.tiles.filter((t) => t.id !== id) };
        }),

      setCutsceneDefault: (kind, timing) =>
        set((s) => ({ cutsceneConfig: { ...s.cutsceneConfig, [kind]: timing } })),

      addAiProfile: (name) => {
        const s = get();
        const id = makeUniqueId(name, s.aiProfiles.map((a) => a.id));
        const profile: AIProfileDef = {
          id,
          name,
          aggression: 60,
          healThresholdPct: 30,
          guardRadius: 2,
          description: 'Custom enemy behavior profile.',
        };
        set({ aiProfiles: [...s.aiProfiles, profile] });
        return id;
      },

      updateAiProfile: (id, patch) =>
        set((s) => ({
          aiProfiles: s.aiProfiles.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        })),

      setApprovedAssets: (assets) => set({ approvedAssets: assets }),
      updateApprovedAsset: (id, patch) =>
        set((s) => ({
          approvedAssets: s.approvedAssets.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        })),
      bumpAssetUsage: (id) =>
        set((s) => ({
          approvedAssets: s.approvedAssets.map((a) =>
            a.id === id ? { ...a, usageCount: (a.usageCount ?? 0) + 1 } : a,
          ),
        })),
      setAudioTracks: (tracks) => set({ audioTracks: tracks }),
      setBattleMusicMode: (mode) => set({ battleMusicMode: mode }),
      updateAudioTrack: (id, patch) =>
        set((s) => ({
          audioTracks: s.audioTracks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),
    }),
    {
      limit: 40,
      // The lists of pictures and music only say what is on disk, so they are not something to undo.
      partialize: (state): Undoable => ({
        disciplines: state.disciplines,
        comboTitles: state.comboTitles,
        skills: state.skills,
        tiles: state.tiles,
        characters: state.characters,
        items: state.items,
        battleMaps: state.battleMaps,
        townMaps: state.townMaps,
        worldMap: state.worldMap,
        cutsceneConfig: state.cutsceneConfig,
        campaign: state.campaign,
        aiProfiles: state.aiProfiles,
        battleMusicMode: state.battleMusicMode,
        storyFlags: state.storyFlags,
        storyLinks: state.storyLinks,
        gameStyle: state.gameStyle,
        settings: state.settings,
        stamps: state.stamps,
      }),
      equality: (a, b) => (Object.keys(a) as Array<keyof Undoable>).every((k) => a[k] === b[k]),
    },
  ),
);
