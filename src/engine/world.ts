import { createWorld, trait, type World } from 'koota';
import type { BattleMap, CharacterDef, ComboTitle, Discipline } from '../schemas/gameSchemas';
import { getUnlockedSkillIds, resolveClassTitle } from './disciplines';

export const Identity = trait({
  characterId: '',
  name: '',
  faction: 'player' as 'player' | 'enemy',
  isLeader: false,
  isBoss: false,
});

export const GridPosition = trait({
  col: 0,
  row: 0,
});

export const UnitStats = trait({
  level: 1,
  hp: 10,
  maxHp: 10,
  mp: 0,
  maxMp: 0,
  att: 5,
  def: 5,
  agi: 5,
  mov: 5,
});

export const ReactionState = trait({
  ready: true,
});

export const Loadout = trait(() => ({
  disciplines: [] as string[],
  classTitle: 'Adventurer',
  skills: [] as string[],
  weaponRange: [1, 1] as [number, number],
  aiProfile: null as string | null,
}));

export interface BattleWorldContext {
  world: World;
  unitCount: number;
  getTurnOrder: () => Array<{
    characterId: string;
    name: string;
    faction: 'player' | 'enemy';
    classTitle: string;
    agi: number;
    col: number;
    row: number;
  }>;
}

/**
 * Spawns validated battle map placements and starter characters into a fresh
 * Koota ECS world (zero Phaser imports).
 */
export function createBattleWorld(
  map: BattleMap,
  characters: readonly CharacterDef[],
  disciplines: readonly Discipline[],
  comboTitles: readonly ComboTitle[],
): BattleWorldContext {
  const world = createWorld();
  const charById = new Map(characters.map((c) => [c.id, c]));
  let unitCount = 0;

  for (const placement of map.placements) {
    const def = charById.get(placement.characterId);
    if (!def) continue;

    const classTitle = resolveClassTitle(def.disciplines, comboTitles);
    const skills = getUnlockedSkillIds(def.disciplines, def.level, disciplines);

    world.spawn(
      Identity({
        characterId: def.id,
        name: def.name,
        faction: def.faction,
        isLeader: def.isLeader,
        isBoss: def.isBoss,
      }),
      GridPosition({ col: placement.col, row: placement.row }),
      UnitStats({
        level: def.level,
        hp: def.stats.hp,
        maxHp: def.stats.hp,
        mp: def.stats.mp,
        maxMp: def.stats.mp,
        att: def.stats.att,
        def: def.stats.def,
        agi: def.stats.agi,
        mov: def.stats.mov,
      }),
      ReactionState({ ready: true }),
      Loadout({
        disciplines: [...def.disciplines],
        classTitle,
        skills,
        weaponRange: [...def.weaponRange] as [number, number],
        aiProfile: placement.aiProfile ?? def.aiProfile ?? null,
      }),
    );

    unitCount += 1;
  }

  return {
    world,
    unitCount,
    getTurnOrder() {
      const units: Array<{
        characterId: string;
        name: string;
        faction: 'player' | 'enemy';
        classTitle: string;
        agi: number;
        col: number;
        row: number;
      }> = [];

      for (const entity of world.query(Identity, GridPosition, UnitStats, Loadout)) {
        const id = entity.get(Identity);
        const pos = entity.get(GridPosition);
        const stats = entity.get(UnitStats);
        const loadout = entity.get(Loadout);
        if (!id || !pos || !stats || !loadout) continue;
        units.push({
          characterId: id.characterId,
          name: id.name,
          faction: id.faction,
          classTitle: loadout.classTitle,
          agi: stats.agi,
          col: pos.col,
          row: pos.row,
        });
      }

      return units.sort((a, b) => b.agi - a.agi || a.name.localeCompare(b.name));
    },
  };
}
