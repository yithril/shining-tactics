import { topAt } from './layers';
import { carriesOf, gearOf, stealOdds, withGear } from './carry';
import type {
  AIProfileDef,
  AIProfileId,
  BattleMap,
  Carried,
  CharacterDef,
  ComboTitle,
  Discipline,
  ElementType,
  ItemDef,
  MovementClass,
  Skill,
  SpellSpot,
  StatBlock,
  TileDef,
} from '../schemas/gameSchemas';
import { decideEnemyAction } from './ai';
import { resolveBasicAttack, type RngFn, type StrikeResult } from './combat';
import { getUnlockedSkillIds, resolveClassTitle } from './disciplines';
import type { Fighter } from './force';
import { addGains, earnExp, expForFoe, growthLines, growthOf, NO_GAINS, type Gains } from './growth';
import { lookOf, spotFor, weaponOf, type Look, type Weapon } from './looks';
import { findGridPath, getReachableTiles, getRuntimeTileAt, tileKey, type GridCoord } from './pathfinding';
import { getSkillAffectedTiles, getSkillAimTiles, getWeaponTargetTiles, manhattan } from './targeting';
import { changesGround, harms, helps, isKind, SPELL_EFFECTS, type SpellEffect } from './spells';
import { holds, isDeep, paddleFrom } from './water';
import {
  applyElementToTile,
  buildTileRegistry,
  buildTileRegistryByCode,
  tickDynamicTiles,
  type RuntimeTile,
} from './tiles';

export interface BattleUnitState {
  id: string;
  /** Which character this is; several units can share one. */
  characterId: string;
  name: string;
  faction: 'player' | 'enemy';
  isLeader: boolean;
  isBoss: boolean;
  level: number;
  disciplines: string[];
  classTitle: string;
  movementClass: MovementClass;
  weaponRange: [number, number];
  stats: StatBlock;
  hp: number;
  mp: number;
  col: number;
  row: number;
  agiMod: number;
  reactionReady: boolean;
  herbsLeft: number;
  alive: boolean;
  permadead: boolean;
  /** Went down a hole, instead of being beaten where they stood. */
  fell?: boolean;
  aiProfile?: AIProfileId | string;
  look: Look;
  weapon: Weapon;
  skills: string[];
  exp: number;
  /** What they have gained by levelling up in this battle. */
  gains: Gains;
  /** Gold the player finds when this enemy falls. */
  gold: number;
  /** What is still on them. */
  carries: Carried[];
  /** What they dropped when they fell. */
  dropped: ItemDef[];
}

/** Something that can be taken from a monster, and the chance out of 100. */
export interface Loot { item: ItemDef; odds: number }

export interface AttackCutscene {
  kind: 'attack';
  /** True when the blow is delivered from 2+ tiles away (projectile instead of a leap). */
  ranged: boolean;
  skillId?: string;
  attacker: CutsceneUnit;
  /** Their health here is what they had before the blow. */
  defender: CutsceneUnit;
  defenderHpAfter: number;
  skillName: string;
  isCharge: boolean;
  reactionBanner: string | null;
  strikes: StrikeResult[];
  totalDamage: number;
  defenderKo: boolean;
  /** Experience, levels and gold, one line at a time. */
  after: string[];
}

export interface CutsceneUnit {
  id: string;
  name: string;
  faction: 'player' | 'enemy';
  level: number;
  look: Look;
  weapon: Weapon;
  hp: number;
  maxHp: number;
}

export interface CastTarget extends CutsceneUnit {
  hpBefore: number;
  /** The few letters that float up. */
  note: string;
  /** The sentence in the text box. */
  line: string;
  ko: boolean;
}

/** A spell or item: the caster winds up, then each target is shown in turn. */
export interface CastCutscene {
  kind: 'spell' | 'item';
  skillId?: string;
  actionName: string;
  element: ElementType;
  /** Where the magic takes shape. */
  spot?: SpellSpot;
  caster: CutsceneUnit;
  targets: CastTarget[];
  message: string;
  after: string[];
}

/** Someone reaches into a monster's pockets. */
export interface StealCutscene {
  kind: 'steal';
  skillId: string;
  actionName: string;
  thief: CutsceneUnit;
  victim: CutsceneUnit;
  itemName: string;
  got: boolean;
  after: string[];
}

export type BattleCutscenePayload = AttackCutscene | CastCutscene | StealCutscene;

export function toCutsceneUnit(u: BattleUnitState): CutsceneUnit {
  return {
    id: u.id,
    name: u.name,
    faction: u.faction,
    level: u.level,
    look: u.look,
    weapon: u.weapon,
    hp: u.hp,
    maxHp: u.stats.hp,
  };
}

export type BattleOutcome = 'ongoing' | 'victory' | 'defeat' | 'egressed';

const CLIMBING = 'Climbing out takes the whole turn.';

export interface SkillExecutionResult {
  ok: boolean;
  message: string;
  affectedTiles: GridCoord[];
  cutscene?: BattleCutscenePayload;
  frozeTiles?: GridCoord[];
  dashPath?: GridCoord[];
}

/** What happened to the ground, and to whoever stood on it. */
export interface GroundNews { col: number; row: number; text: string }

export class BattleEngine {
  readonly map: BattleMap;
  readonly tileRegistry: Map<string, TileDef>;
  readonly skillRegistry: Map<string, Skill>;
  readonly units: BattleUnitState[];
  runtimeTiles: RuntimeTile[];
  turnNumber = 1;
  roundQueue: string[] = [];
  activeUnitId: string;
  permadeath: boolean;
  outcome: BattleOutcome = 'ongoing';
  log: string[] = [];
  private turnOrigin: { unitId: string; col: number; row: number } | null = null;
  hasMovedThisTurn = false;
  private readonly characters: readonly CharacterDef[];
  private readonly disciplines: readonly Discipline[];
  private readonly comboTitles: readonly ComboTitle[];
  private readonly aiProfiles: readonly AIProfileDef[];
  /** Enemies and heroes who fell since the scene last asked. */
  private newlyFallen: string[] = [];
  /** Gold found on fallen enemies so far. */
  goldFound = 0;
  private readonly items: readonly ItemDef[];
  /** What the Force carries that can be used up, one entry each. */
  bag: string[] = [];
  /** What was used in this battle, so it can leave the bag for good. */
  usedUp: string[] = [];
  /** Stolen from monsters or dropped by them. The Force takes it home. */
  found: string[] = [];
  /** Found by looking around once the battle was won. */
  leftBehind: ItemDef[] = [];
  /** What the Force already has, so there is never a second one of a one-of-a-kind item. */
  owned: string[] = [];
  /** Splashes and falls the map has not shown yet. */
  private news: GroundNews[] = [];

  constructor(
    map: BattleMap,
    tiles: readonly TileDef[],
    characters: readonly CharacterDef[],
    disciplines: readonly Discipline[],
    comboTitles: readonly ComboTitle[],
    skills: readonly Skill[],
    permadeath = false,
    /** The heroes picked at HQ. Left out, the heroes who start in the Force. */
    force?: readonly Fighter[],
    aiProfiles: readonly AIProfileDef[] = [],
    items: readonly ItemDef[] = [],
    private readonly freeHerbs = 2,
  ) {
    this.items = items;
    this.characters = characters;
    this.disciplines = disciplines;
    this.comboTitles = comboTitles;
    this.aiProfiles = aiProfiles;
    this.map = map;
    this.tileRegistry = buildTileRegistry(tiles);
    this.skillRegistry = new Map(skills.map((s) => [s.id, s]));
    this.permadeath = permadeath;

    const byCode = buildTileRegistryByCode(tiles);
    this.runtimeTiles = [];
    for (let r = 0; r < map.rows; r++) {
      const rowStr = map.rowsData[r] ?? '';
      for (let c = 0; c < map.cols; c++) {
        const code = rowStr[c] ?? 'G';
        const ground = byCode.get(code) ?? tiles[0];
        const top = byCode.get(topAt(map, c, r) ?? '');
        const def = top ?? ground;
        this.runtimeTiles.push({
          col: c,
          row: r,
          baseTileId: def.id,
          currentTileId: def.id,
          remainingTurns: null,
          ...(top ? { underTileId: ground.id } : {}),
        });
      }
    }

    this.units = [];
    const heroes = [...(force ?? characters.filter((c) => c.faction === 'player' && c.joins === 'start'))].sort(
      (a, b) => Number(b.isLeader) - Number(a.isLeader),
    );
    map.startSquares.forEach((sq, i) => {
      if (heroes[i]) this.addUnit(heroes[i], sq.col, sq.row);
    });
    for (const p of map.placements) {
      const def = characters.find((c) => c.id === p.characterId);
      if (def && !this.getUnitAt(p.col, p.row)) this.addUnit({ ...def, aiProfile: p.aiProfile ?? def.aiProfile, gear: gearOf(def, p), carries: carriesOf(def, p) }, p.col, p.row);
    }

    if (!this.units.length) throw new Error(`${map.name} has nobody on it.`);
    this.refillRoundQueue();
    this.activeUnitId = this.roundQueue.shift() ?? this.units[0].id;
    const first = this.getActiveUnit();
    this.turnOrigin = { unitId: first.id, col: first.col, row: first.row };
    this.pushLog(`Battle started: ${map.chapter} — ${map.name}.`);
  }

  private addUnit(def: Fighter, col: number, row: number): BattleUnitState {
    const unlocked = getUnlockedSkillIds(def.disciplines, def.level, this.disciplines);
    if (def.isLeader && !unlocked.includes('egress')) unlocked.push('egress');
    const same = this.units.filter((u) => u.characterId === def.id).length;
    const enemy = def.faction === 'enemy';
    // A hero's gear is already in their numbers.
    const stats = enemy ? withGear(def.stats, def.gear, this.items) : { ...def.stats };
    const unit: BattleUnitState = {
      id: same ? `${def.id}_${same + 1}` : def.id,
      characterId: def.id,
      name: same ? `${def.name} ${same + 1}` : def.name,
      faction: def.faction,
      isLeader: def.isLeader,
      isBoss: def.isBoss,
      level: def.level,
      disciplines: [...def.disciplines],
      classTitle: def.title ?? resolveClassTitle(def.disciplines, this.comboTitles),
      movementClass: def.movementClass,
      weaponRange: [...def.weaponRange] as [number, number],
      stats,
      hp: stats.hp,
      mp: stats.mp,
      col,
      row,
      agiMod: 0,
      reactionReady: true,
      herbsLeft: def.faction === 'player' ? this.freeHerbs : 0,
      alive: true,
      permadead: false,
      aiProfile: def.aiProfile,
      look: def.look ?? lookOf(def),
      weapon: def.weapon ?? weaponOf(this.items.find((i) => i.id === def.gear?.weaponId), this.items.find((i) => i.id === def.gear?.shieldId)),
      skills: unlocked,
      exp: def.exp ?? 0,
      gains: NO_GAINS,
      gold: enemy ? (def.gold ?? def.level * 10) : 0,
      dropped: [],
      carries: enemy
        ? [
            ...(def.carries ?? []),
            // What they hold can't be taken off them, but a one-of-a-kind weapon is never lost.
            ...[def.gear?.weaponId, def.gear?.shieldId].flatMap((id): Carried[] => (this.itemOf(id)?.oneOfAKind ? [{ itemId: id!, steal: 'never' }] : [])),
          ]
        : [],
    };
    this.units.push(unit);
    return unit;
  }

  /** A scene brings in another enemy, on or near the square asked for. */
  addFoe(characterId: string, col: number, row: number): BattleUnitState | null {
    const def = this.characters.find((c) => c.id === characterId);
    if (!def) return null;
    const cost = this.getTileDefAt(col, row)?.moveCosts[def.movementClass];
    const spot =
      cost != null && !this.getUnitAt(col, row) ? { col, row } : this.findNearestDryTile(col, row, def.movementClass);
    if (!spot) return null;
    const unit = this.addUnit(def, spot.col, spot.row);
    this.roundQueue.push(unit.id);
    // The last enemy may have fallen in the same moment; the fight goes on.
    if (this.outcome === 'victory') this.outcome = 'ongoing';
    this.pushLog(`${unit.name} arrives!`);
    return unit;
  }

  private itemOf(id: string | undefined) {
    return this.items.find((i) => i.id === id);
  }

  /** False once the only one there is has been found. */
  private canFind(item: ItemDef) {
    return !item.oneOfAKind || !(this.owned.includes(item.id) || this.found.includes(item.id));
  }

  private takeFrom(unit: BattleUnitState, itemId: string) {
    const at = unit.carries.findIndex((c) => c.itemId === itemId);
    unit.carries = unit.carries.filter((_, i) => i !== at);
    this.found.push(itemId);
    // Something to use can be used right away.
    if (this.itemOf(itemId)?.kind === 'consumable') this.bag.push(itemId);
  }

  /** What the acting hero could take from someone, and how likely each is to work. */
  lootOf(unit: BattleUnitState): Loot[] {
    const thief = this.getActiveUnit();
    const seen = new Set<string>();
    return unit.carries.flatMap((c) => {
      const item = this.itemOf(c.itemId);
      if (!item || c.steal === 'never' || seen.has(item.id) || !this.canFind(item)) return [];
      seen.add(item.id);
      return [{ item, odds: stealOdds(c.steal, thief.stats.agi + thief.agiMod, unit.stats.agi + unit.agiMod) }];
    });
  }

  takeNews(): GroundNews[] {
    const out = this.news;
    this.news = [];
    return out;
  }

  private tell(unit: BattleUnitState, text: string) {
    this.news.push({ col: unit.col, row: unit.row, text });
    this.pushLog(text);
  }

  /** In water that they can neither walk on nor swim in. */
  inWater(unit: BattleUnitState): boolean {
    return isDeep(this.getTileDefAt(unit.col, unit.row), unit.movementClass);
  }

  /** Whoever began their turn in the water spends it getting out. */
  isClimbingOut(): boolean {
    const { unitId, col, row } = this.ensureTurnOrigin();
    return isDeep(this.getTileDefAt(col, row), this.getUnit(unitId)!.movementClass);
  }

  /** What gives way under them when this round ends, if they stop here. */
  aboutToGive(unit: BattleUnitState): 'water' | 'hole' | null {
    const tile = this.getTileAt(unit.col, unit.row);
    if (tile?.remainingTurns !== 1) return null;
    const below = this.tileRegistry.get(tile.baseTileId);
    if (holds(below, unit.movementClass)) return null;
    return below?.revertHazard === 'swept' ? 'water' : below?.revertHazard === 'instant_death' ? 'hole' : null;
  }

  /** The ground changed: whoever it no longer holds falls or splashes down. Returns those who fell. */
  private dropWhoever(squares: readonly GridCoord[]): BattleUnitState[] {
    return squares.flatMap(({ col, row }) => {
      const unit = this.getUnitAt(col, row);
      const tile = this.getTileDefAt(col, row);
      if (!unit || !tile || holds(tile, unit.movementClass)) return [];
      if (tile.revertHazard === 'swept') this.tell(unit, `${unit.name} falls into the water!`);
      else if (tile.revertHazard === 'instant_death') {
        this.tell(unit, `${unit.name} falls into the ${tile.name.toLowerCase()}!`);
        unit.hp = 0;
        unit.fell = true;
        this.applyKoIfNeeded(unit);
        return [unit];
      }
      return [];
    });
  }

  private paddleWays() {
    const active = this.getActiveUnit();
    return paddleFrom(this.ensureTurnOrigin(), active.movementClass, (c, r) => this.inside(c, r) ? this.getTileDefAt(c, r) : undefined, (c, r) => {
      const there = this.getUnitAt(c, r);
      return Boolean(there && there.id !== active.id);
    });
  }

  private inside(col: number, row: number) {
    return col >= 0 && row >= 0 && col < this.map.cols && row < this.map.rows;
  }

  private paddleCosts(): Map<string, number> {
    return new Map([...this.paddleWays()].map(([key, way]) => [key, way.length - 1]));
  }

  /** The best square to make for: land close to the foe, or the water closest to land. */
  wayOut(): GridCoord[] {
    const { movementClass: mv, faction } = this.getActiveUnit();
    const land = this.runtimeTiles.filter((t) => holds(this.tileRegistry.get(t.currentTileId), mv) && !this.getUnitAt(t.col, t.row));
    const foes = this.units.filter((u) => u.alive && u.faction !== faction);
    const nearest = (from: GridCoord, to: readonly GridCoord[]) => Math.min(999, ...to.map((x) => manhattan(from, x)));
    const score = (at: GridCoord) => (holds(this.getTileDefAt(at.col, at.row), mv) ? nearest(at, foes) : 1000 + nearest(at, land));
    const end = (way: GridCoord[]) => way[way.length - 1];
    return [...this.paddleWays().values()].sort((a, b) => score(end(a)) - score(end(b)))[0];
  }

  /** Who has fallen since this was last called. */
  takeFallen(): string[] {
    const out = this.newlyFallen;
    this.newlyFallen = [];
    return out;
  }

  private refillRoundQueue() {
    this.roundQueue = this.units
      .filter((u) => u.alive)
      .sort((a, b) => b.stats.agi + b.agiMod - (a.stats.agi + a.agiMod) || a.name.localeCompare(b.name))
      .map((u) => u.id);
  }

  getUnit(id: string): BattleUnitState | undefined {
    return this.units.find((u) => u.id === id);
  }

  getUnitAt(col: number, row: number): BattleUnitState | undefined {
    return this.units.find((u) => u.alive && u.col === col && u.row === row);
  }

  getActiveUnit(): BattleUnitState {
    return this.getUnit(this.activeUnitId) ?? this.units[0];
  }

  getUpcomingOrder(): BattleUnitState[] {
    const active = this.getActiveUnit();
    const ids = [active.id, ...this.roundQueue];
    return ids
      .map((id) => this.getUnit(id))
      .filter((u): u is BattleUnitState => Boolean(u && u.alive));
  }

  pushLog(msg: string) {
    this.log.unshift(msg);
    if (this.log.length > 20) this.log.length = 20;
  }

  getTileAt(col: number, row: number): RuntimeTile | undefined {
    return getRuntimeTileAt(this.runtimeTiles, this.map.cols, col, row);
  }

  getTileDefAt(col: number, row: number): TileDef | undefined {
    const rt = this.getTileAt(col, row);
    return rt ? this.tileRegistry.get(rt.currentTileId) : undefined;
  }

  getReachableForActive(): Map<string, number> {
    if (this.isClimbingOut()) return this.paddleCosts();
    const active = this.getActiveUnit();
    const occupants = this.units
      .filter((u) => u.alive)
      .map((u) => ({ col: u.col, row: u.row, faction: u.faction, id: u.id }));
    return getReachableTiles(
      this.map.cols,
      this.map.rows,
      this.runtimeTiles,
      this.tileRegistry,
      { col: active.col, row: active.row },
      active.stats.mov,
      active.movementClass,
      occupants,
      active.id,
      active.faction,
    );
  }

  getPathForActive(toCol: number, toRow: number): GridCoord[] {
    if (this.isClimbingOut()) return this.pathInWater(toCol, toRow);
    const active = this.getActiveUnit();
    const blocked = new Set<string>();
    for (const u of this.units) {
      if (u.alive && u.faction !== active.faction) blocked.add(tileKey(u.col, u.row));
    }
    return findGridPath(
      this.map.cols,
      this.map.rows,
      this.runtimeTiles,
      this.tileRegistry,
      { col: active.col, row: active.row },
      { col: toCol, row: toRow },
      active.movementClass,
      blocked,
    );
  }

  /** From where they are now, which may be partway already. */
  private pathInWater(col: number, row: number): GridCoord[] {
    const at = this.getActiveUnit();
    const here = { col: at.col, row: at.row };
    const way = this.paddleWays().get(tileKey(col, row));
    if (!way) return [here];
    const from = way.findIndex((p) => p.col === here.col && p.row === here.row);
    if (from >= 0) return way.slice(from);
    // They went another way first, so go back past the start.
    const back = (this.paddleWays().get(tileKey(here.col, here.row)) ?? [here]).slice().reverse();
    return [...back, ...way.slice(1)];
  }

  private ensureTurnOrigin() {
    const active = this.getActiveUnit();
    if (!this.turnOrigin || this.turnOrigin.unitId !== active.id) {
      this.turnOrigin = { unitId: active.id, col: active.col, row: active.row };
    }
    return this.turnOrigin;
  }

  getWalkableFromTurnOrigin(): Map<string, number> {
    if (this.isClimbingOut()) return this.paddleCosts();
    const active = this.getActiveUnit();
    const origin = this.ensureTurnOrigin();
    const occupants = this.units
      .filter((u) => u.alive)
      .map((u) => ({ col: u.col, row: u.row, faction: u.faction, id: u.id }));
    return getReachableTiles(
      this.map.cols,
      this.map.rows,
      this.runtimeTiles,
      this.tileRegistry,
      { col: origin.col, row: origin.row },
      active.stats.mov,
      active.movementClass,
      occupants,
      active.id,
      active.faction,
      true,
    );
  }

  getStoppableFromTurnOrigin(): Map<string, number> {
    if (this.isClimbingOut()) return this.paddleCosts();
    const active = this.getActiveUnit();
    const origin = this.ensureTurnOrigin();
    const occupants = this.units
      .filter((u) => u.alive)
      .map((u) => ({ col: u.col, row: u.row, faction: u.faction, id: u.id }));
    return getReachableTiles(
      this.map.cols,
      this.map.rows,
      this.runtimeTiles,
      this.tileRegistry,
      { col: origin.col, row: origin.row },
      active.stats.mov,
      active.movementClass,
      occupants,
      active.id,
      active.faction,
      false,
    );
  }

  stepActiveUnitTo(col: number, row: number): boolean {
    const active = this.getActiveUnit();
    const origin = this.ensureTurnOrigin();
    const walkable = this.getWalkableFromTurnOrigin();
    if (!walkable.has(tileKey(col, row))) return false;
    active.col = col;
    active.row = row;
    this.hasMovedThisTurn = col !== origin.col || row !== origin.row;
    return true;
  }

  canStopActiveUnitHere(): boolean {
    const active = this.getActiveUnit();
    return !this.units.some(
      (u) => u.alive && u.id !== active.id && u.col === active.col && u.row === active.row,
    );
  }

  moveActiveUnit(col: number, row: number): boolean {
    const active = this.getActiveUnit();
    const origin = this.ensureTurnOrigin();
    const reachable = this.getStoppableFromTurnOrigin();
    if (!reachable.has(tileKey(col, row))) return false;
    active.col = col;
    active.row = row;
    this.hasMovedThisTurn = col !== origin.col || row !== origin.row;
    return true;
  }

  undoActiveMove(): boolean {
    if (!this.turnOrigin) return false;
    const u = this.getUnit(this.turnOrigin.unitId);
    if (!u || u.id !== this.activeUnitId) return false;
    u.col = this.turnOrigin.col;
    u.row = this.turnOrigin.row;
    this.hasMovedThisTurn = false;
    return true;
  }

  getAttackableTargetsForActive(): BattleUnitState[] {
    const active = this.getActiveUnit();
    const tiles = getWeaponTargetTiles(
      { col: active.col, row: active.row },
      active.weaponRange,
      this.map.cols,
      this.map.rows,
    );
    const keySet = new Set(tiles.map((t) => tileKey(t.col, t.row)));
    return this.units.filter(
      (u) => u.alive && u.faction !== active.faction && keySet.has(tileKey(u.col, u.row)),
    );
  }

  private checkIncomingReaction(
    attacker: BattleUnitState,
    defender: BattleUnitState,
    dist: number,
  ): { banner: string | null; damageReduction: number } {
    // 1. Defender melee Parry (martial reaction, 0 MP)
    if (dist === 1 && defender.reactionReady && defender.skills.includes('parry_reaction')) {
      defender.reactionReady = false;
      return { banner: `REACTION: ${defender.name.toUpperCase()} PARRIES! (-3)`, damageReduction: 3 };
    }

    // 2. Nearby ally Ward (healer reaction within 3 tiles, 3 MP)
    const wardAlly = this.units.find(
      (u) =>
        u.alive &&
        u.faction === defender.faction &&
        u.id !== defender.id &&
        u.reactionReady &&
        u.skills.includes('ward_reaction') &&
        u.mp >= 3 &&
        manhattan({ col: u.col, row: u.row }, { col: defender.col, row: defender.row }) <= 3,
    );

    if (wardAlly) {
      wardAlly.reactionReady = false;
      wardAlly.mp -= 3;
      return { banner: `REACTION: ${wardAlly.name.toUpperCase()} CASTS WARD! (-4)`, damageReduction: 4 };
    }

    // Check self-ward if defender is healer
    if (
      defender.reactionReady &&
      defender.skills.includes('ward_reaction') &&
      defender.mp >= 3 &&
      attacker.id !== defender.id
    ) {
      defender.reactionReady = false;
      defender.mp -= 3;
      return { banner: `REACTION: ${defender.name.toUpperCase()} WARDS! (-4)`, damageReduction: 4 };
    }

    return { banner: null, damageReduction: 0 };
  }

  /** Pays a hero for what they just did. Returns the lines to show. */
  private reward(hero: BattleUnitState, foes: ReadonlyArray<{ unit: BattleUnitState; dealt: number }>, extra: number, rng: RngFn): string[] {
    if (hero.faction !== 'player' || !hero.alive) return [];
    const amount = foes.reduce(
      (sum, f) => sum + expForFoe(hero.level, { level: f.unit.level, maxHp: f.unit.stats.hp, dealt: f.dealt, ko: !f.unit.alive }),
      extra,
    );
    const res = earnExp(hero, amount, growthOf(hero.disciplines, this.disciplines), rng);
    const before = hero.skills;
    hero.exp = res.exp;
    if (res.levelsUp) {
      hero.level = res.level;
      hero.gains = addGains(hero.gains, res.gains);
      hero.stats = { ...hero.stats, ...addGains(hero.stats, res.gains) };
      hero.hp += res.gains.hp;
      hero.mp += res.gains.mp;
      hero.skills = [...new Set([...before, ...getUnlockedSkillIds(hero.disciplines, hero.level, this.disciplines)])];
    }
    const learned = hero.skills.filter((id) => !before.includes(id)).map((id) => this.skillRegistry.get(id)?.name ?? id);
    const lines = growthLines(hero.name, res, learned);
    const gold = foes.reduce((sum, f) => sum + (f.unit.alive ? 0 : f.unit.gold), 0);
    if (gold > 0) {
      this.goldFound += gold;
      lines.push(`Found ${gold} gold.`);
    }
    for (const { unit } of foes) for (const item of unit.dropped) lines.push(`${unit.name} dropped ${item.name}!`);
    lines.forEach((l) => this.pushLog(l));
    return lines;
  }

  private applyKoIfNeeded(target: BattleUnitState) {
    if (target.hp > 0) return;
    target.hp = 0;
    target.alive = false;
    this.newlyFallen.push(target.characterId);
    if (this.permadeath && target.faction === 'player') {
      target.permadead = true;
      this.pushLog(`${target.name} has fallen permanently (Permadeath ON)!`);
    } else {
      this.pushLog(`${target.name} was defeated!`);
    }
    for (const c of [...target.carries]) {
      const item = this.itemOf(c.itemId);
      if (!item || !(c.drops || item.oneOfAKind) || !this.canFind(item)) continue;
      this.takeFrom(target, item.id);
      target.dropped.push(item);
    }
    this.checkOutcome();
  }

  private checkOutcome() {
    if (this.outcome === 'egressed') return;
    const leaderAlive = this.units.some((u) => u.faction === 'player' && u.isLeader && u.alive);
    const anyEnemyAlive = this.units.some((u) => u.faction === 'enemy' && u.alive);
    if (!leaderAlive) {
      this.outcome = 'defeat';
      this.pushLog('Defeat! Your leader has fallen.');
    } else {
      const { kind, characterId, turns } = this.map.win ?? { kind: 'all' };
      const targetDown =
        kind === 'target' &&
        this.units.some((u) => u.characterId === characterId) &&
        !this.units.some((u) => u.characterId === characterId && u.alive);
      const survived = kind === 'survive' && this.turnNumber > (turns ?? 1);
      if (!anyEnemyAlive || targetDown || survived) {
        this.outcome = 'victory';
        this.pushLog('Victory!');
        // The battle can be won with monsters still standing. What only exists once is found anyway.
        for (const u of this.units) {
          for (const c of [...u.carries]) {
            const item = this.itemOf(c.itemId);
            if (!u.alive || !item?.oneOfAKind || !this.canFind(item)) continue;
            this.takeFrom(u, item.id);
            this.leftBehind.push(item);
          }
        }
      }
    }
  }

  performBasicAttack(
    targetUnitId: string,
    rng: RngFn = Math.random,
    bonusAtt = 0,
    skillName = 'Attack',
    isCharge = false,
    skillId?: string,
  ): AttackCutscene | null {
    const attacker = this.getActiveUnit();
    const defender = this.getUnit(targetUnitId);
    if (!defender || !defender.alive || this.isClimbingOut()) return null;

    const dist = manhattan({ col: attacker.col, row: attacker.row }, { col: defender.col, row: defender.row });
    const reaction = this.checkIncomingReaction(attacker, defender, dist);
    const defTile = this.getTileDefAt(defender.col, defender.row);
    const res = resolveBasicAttack(
      { ...attacker.stats, att: attacker.stats.att + bonusAtt, agi: attacker.stats.agi + attacker.agiMod },
      { ...defender.stats, agi: defender.stats.agi + defender.agiMod },
      defTile?.defBonusPct ?? 0,
      rng,
    );

    const adjustedStrikes = res.strikes.map((s) => {
      if (!s.hit) return s;
      return { ...s, damage: Math.max(1, s.damage - reaction.damageReduction) };
    });
    const totalDamage = adjustedStrikes.reduce((acc, s) => acc + s.damage, 0);
    const hpBefore = defender.hp;
    defender.hp = Math.max(0, defender.hp - totalDamage);

    const critTxt = adjustedStrikes.some((s) => s.crit) ? ' CRIT!' : '';
    const dodgeTxt = adjustedStrikes.every((s) => !s.hit) ? ' (Dodged)' : '';
    this.pushLog(`${attacker.name} uses ${skillName} on ${defender.name} for ${totalDamage} dmg.${critTxt}${dodgeTxt}`);
    if (reaction.banner) this.pushLog(reaction.banner);

    this.applyKoIfNeeded(defender);
    const shown = toCutsceneUnit(attacker);
    const after = this.reward(attacker, [{ unit: defender, dealt: hpBefore - defender.hp }], 0, rng);

    return {
      after,
      kind: 'attack',
      ranged: !isCharge && dist > 1,
      skillId,
      attacker: shown,
      defender: { ...toCutsceneUnit(defender), hp: hpBefore },
      defenderHpAfter: defender.hp,
      skillName,
      isCharge,
      reactionBanner: reaction.banner,
      strikes: adjustedStrikes,
      totalDamage,
      defenderKo: !defender.alive,
    };
  }

  performSkill(
    skillId: string,
    aimCol: number,
    aimRow: number,
    rng: RngFn = Math.random,
    /** For stealing: what to go for. */
    itemId?: string,
  ): SkillExecutionResult {
    const caster = this.getActiveUnit();
    const skill = this.skillRegistry.get(skillId);
    if (!skill) return { ok: false, message: 'Unknown skill', affectedTiles: [] };
    if (this.isClimbingOut()) return { ok: false, message: CLIMBING, affectedTiles: [] };
    if (caster.mp < skill.mpCost) return { ok: false, message: 'Not enough MP', affectedTiles: [] };

    if (skill.effects.includes('steal')) {
      const victim = this.getUnitAt(aimCol, aimRow);
      const loot = victim && victim.faction !== caster.faction ? this.lootOf(victim) : [];
      const goal = itemId ? loot.find((l) => l.item.id === itemId) : loot[0];
      if (!victim || !goal) return { ok: false, message: 'Nothing to steal', affectedTiles: [] };
      caster.mp -= skill.mpCost;
      const shown = [toCutsceneUnit(caster), toCutsceneUnit(victim)];
      const got = rng() * 100 < goal.odds;
      if (got) this.takeFrom(victim, goal.item.id);
      const message = got ? `${caster.name} steals ${goal.item.name} from ${victim.name}!` : `${caster.name} tries to steal from ${victim.name}, but fails.`;
      this.pushLog(message);
      return {
        ok: true,
        message,
        affectedTiles: [{ col: aimCol, row: aimRow }],
        cutscene: { kind: 'steal', skillId, actionName: skill.name, thief: shown[0], victim: shown[1], itemName: goal.item.name, got, after: this.reward(caster, [], got ? 10 : 2, rng) },
      };
    }

    caster.mp -= skill.mpCost;
    const shown = toCutsceneUnit(caster);

    if (skill.effects.includes('egress')) {
      this.outcome = 'egressed';
      this.pushLog(`${caster.name} casts Egress! Party retreats safely to Oakhaven HQ.`);
      return { ok: true, message: 'Retreated via Egress!', affectedTiles: [{ col: caster.col, row: caster.row }] };
    }

    const affected = getSkillAffectedTiles(
      { col: caster.col, row: caster.row },
      { col: aimCol, row: aimRow },
      skill,
      this.map.cols,
      this.map.rows,
    );

    if (skill.effects.includes('dash_move')) {
      // Find target enemy in affected line, dash right in front of them
      const target = affected
        .map((pos) => this.getUnitAt(pos.col, pos.row))
        .find((u) => u && u.faction !== caster.faction);
      if (!target) {
        caster.mp += skill.mpCost;
        return { ok: false, message: 'No enemy in Charge line!', affectedTiles: affected };
      }

      const dCol = Math.sign(target.col - caster.col);
      const dRow = Math.sign(target.row - caster.row);
      const landCol = target.col - dCol;
      const landRow = target.row - dRow;
      if (!holds(this.getTileDefAt(landCol, landRow), caster.movementClass)) {
        caster.mp += skill.mpCost;
        return { ok: false, message: 'There is no ground to charge onto.', affectedTiles: affected };
      }
      const dashPath: GridCoord[] = [{ col: caster.col, row: caster.row }];

      if (!this.getUnitAt(landCol, landRow) || (landCol === caster.col && landRow === caster.row)) {
        caster.col = landCol;
        caster.row = landRow;
        dashPath.push({ col: landCol, row: landRow });
      }

      const cutscene = this.performBasicAttack(target.id, rng, skill.power, skill.name, true, skill.id) ?? undefined;
      return {
        ok: true,
        message: `${caster.name} charges ${target.name}!`,
        affectedTiles: affected,
        cutscene,
        dashPath,
      };
    }

    if (SPELL_EFFECTS.some((e) => skill.effects.includes(e))) return this.castSpell(skill, caster, shown, affected, rng);

    caster.mp += skill.mpCost;
    return { ok: false, message: 'This skill has no effect yet.', affectedTiles: [] };
  }

  /** Runs everything a spell does, one effect after another, and shows it as one scene. */
  private castSpell(skill: Skill, caster: BattleUnitState, shown: CutsceneUnit, affected: GridCoord[], rng: RngFn): SkillExecutionResult {
    const there = affected.flatMap((p) => this.getUnitAt(p.col, p.row) ?? []);
    const foes = there.filter((u) => u.faction !== caster.faction);
    const near = there.filter((u) => u.faction === caster.faction);
    // A spell that only helps is never wasted on an empty square.
    const friends = near.length || !isKind(skill) ? near : [caster];

    const told = new Map<BattleUnitState, { before: number; after: number; notes: string[]; lines: string[] }>();
    const tell = (u: BattleUnitState, before: number, note: string, line: string) => {
      const said = told.get(u) ?? { before, after: u.hp, notes: [], lines: [] };
      told.set(u, { before: said.before, after: u.hp, notes: [...said.notes, note], lines: [...said.lines, line] });
    };
    const beaten = new Map<BattleUnitState, number>();
    const changed: GridCoord[] = [];
    let extra = 0;

    const run: Record<SpellEffect, () => void> = {
      damage: () => {
        if (skill.power <= 0) return;
        for (const u of foes.filter((x) => x.alive)) {
          const before = u.hp;
          u.hp = Math.max(0, u.hp - skill.power);
          this.applyKoIfNeeded(u);
          beaten.set(u, before - u.hp);
          tell(u, before, `-${before - u.hp}`, `${u.name} takes ${before - u.hp} damage.`);
        }
      },
      apply_slow: () => {
        const slowed = foes.filter((x) => x.alive);
        for (const u of slowed) {
          u.agiMod = Math.max(-5, u.agiMod - 3);
          tell(u, u.hp, 'SLOWER', `${u.name} slows down!`);
        }
        if (slowed.length) extra += 6;
      },
      heal: () => {
        let healed = 0;
        for (const u of friends.filter((x) => x.alive)) {
          const before = u.hp;
          u.hp = Math.min(u.stats.hp, u.hp + skill.power);
          healed += u.hp - before;
          tell(u, before, `+${u.hp - before}`, `${u.name} recovers ${u.hp - before} health.`);
        }
        if (healed) extra += 10;
      },
      apply_haste: () => {
        const sped = friends.filter((x) => x.alive);
        for (const u of sped) {
          u.agiMod = Math.min(6, u.agiMod + 4);
          tell(u, u.hp, 'FASTER', `${u.name} speeds up!`);
        }
        if (sped.length) extra += 6;
      },
      transform_tile: () => {
        for (const pos of affected) {
          const at = pos.row * this.map.cols + pos.col;
          const next = this.runtimeTiles[at] && applyElementToTile(this.runtimeTiles[at], skill.element, this.tileRegistry, skill.groundTurns);
          if (!next || next.currentTileId === this.runtimeTiles[at].currentTileId) continue;
          this.runtimeTiles[at] = next;
          changed.push(pos);
        }
        // Whoever took the ground away earns what falls with it.
        for (const u of this.dropWhoever(changed)) if (u.faction !== caster.faction) beaten.set(u, u.stats.hp);
      },
    };
    for (const e of new Set(skill.effects)) if (e in run) run[e as SpellEffect]();

    const targets = [...told].map(([u, t]): CastTarget => ({
      ...this.castTarget(u, t.before, t.notes.join(' '), t.lines.join(' ')),
      hp: t.after,
      // Someone who fell down a hole is shown falling on the map instead.
      ko: !u.alive && !u.fell,
    }));
    const message = [`${caster.name} casts ${skill.name}!`, ...targets.map((t) => t.line), ...(changed.length ? ['The ground changes!'] : [])].join(' ');
    this.pushLog(message);
    const after = this.reward(caster, [...beaten].map(([unit, dealt]) => ({ unit, dealt })), extra, rng);
    return {
      ok: true,
      message,
      affectedTiles: harms(skill) || changesGround(skill) ? affected : friends.map((u) => ({ col: u.col, row: u.row })),
      frozeTiles: changesGround(skill) ? changed : undefined,
      cutscene: this.castCutscene(skill, shown, targets, changed.length ? 'The ground changes!' : 'Nothing happens.', after),
    };
  }

  private castTarget(unit: BattleUnitState, hpBefore: number, note: string, line: string): CastTarget {
    return { ...toCutsceneUnit(unit), hpBefore, note, line, ko: !unit.alive };
  }

  private castCutscene(skill: Skill, caster: CutsceneUnit, targets: CastTarget[], message: string, after: string[]): CastCutscene {
    return {
      kind: 'spell',
      skillId: skill.id,
      actionName: skill.name,
      element: skill.element,
      caster,
      spot: spotFor(caster.look, skill),
      targets,
      message,
      after,
    };
  }

  /** Uses a herb and returns its cutscene; returns nothing (and spends nothing) if none are left or HP is full. */
  performHerb(): CastCutscene | null {
    const u = this.getActiveUnit();
    if (u.herbsLeft <= 0 || u.hp >= u.stats.hp || this.isClimbingOut()) return null;
    const before = u.hp;
    const message = this.useHealingHerb();
    return {
      kind: 'item',
      actionName: 'Healing Herb',
      element: 'holy',
      caster: toCutsceneUnit(u),
      targets: [this.castTarget(u, before, `+${u.hp - before}`, `${u.name} recovers ${u.hp - before} health.`)],
      message,
      after: [],
    };
  }

  /** Different things in the bag, with how many there are of each. */
  bagChoices(): Array<{ item: ItemDef; count: number }> {
    return [...new Set(this.bag)].flatMap((id) => {
      const item = this.items.find((i) => i.id === id);
      return item?.kind === 'consumable' ? [{ item, count: this.bag.filter((x) => x === id).length }] : [];
    });
  }

  /** Uses something from the bag on whoever is acting. Returns nothing, and spends nothing, if it would not help. */
  performItem(itemId: string): CastCutscene | null {
    const u = this.getActiveUnit();
    const at = this.bag.indexOf(itemId);
    const item = this.items.find((i) => i.id === itemId);
    if (at < 0 || !item || this.isClimbingOut()) return null;
    const before = u.hp;
    const hp = Math.min(u.stats.hp - u.hp, item.statBonus.healHp ?? 0);
    const mp = Math.min(u.stats.mp - u.mp, item.statBonus.mp ?? 0);
    if (hp <= 0 && mp <= 0) return null;
    this.bag.splice(at, 1);
    this.usedUp.push(itemId);
    u.hp += Math.max(0, hp);
    u.mp += Math.max(0, mp);
    const gains = [hp > 0 ? `${hp} health` : '', mp > 0 ? `${mp} magic` : ''].filter(Boolean).join(' and ');
    const message = `${u.name} uses ${item.name}.`;
    this.pushLog(`${u.name} uses ${item.name} (+${gains}).`);
    return {
      kind: 'item',
      actionName: item.name,
      element: 'holy',
      caster: toCutsceneUnit(u),
      targets: [this.castTarget(u, before, hp > 0 ? `+${hp}` : `+${mp} MP`, `${u.name} recovers ${gains}.`)],
      message,
      after: [],
    };
  }

  /**
   * The aim points worth locking onto for a skill (or the basic attack when skillId is null),
   * one per distinct result, nearest first. Empty means nothing is in range.
   */
  getLockOnTargets(skillId: string | null): GridCoord[] {
    const active = this.getActiveUnit();
    const origin = { col: active.col, row: active.row };
    const nearest = (a: GridCoord, b: GridCoord) => manhattan(origin, a) - manhattan(origin, b);
    if (!skillId) {
      return this.getAttackableTargetsForActive()
        .map((u) => ({ col: u.col, row: u.row }))
        .sort(nearest);
    }
    const skill = this.skillRegistry.get(skillId);
    if (!skill) return [];

    const [hurts, aids] = [harms(skill), helps(skill)];
    const aims = getSkillAimTiles(origin, skill, this.map.cols, this.map.rows).sort(nearest);
    const found = new Map<string, { aim: GridCoord; score: number }>();
    for (const aim of aims) {
      const affected = getSkillAffectedTiles(origin, aim, skill, this.map.cols, this.map.rows);
      let hits = affected
        .map((p) => this.getUnitAt(p.col, p.row))
        .filter((u): u is BattleUnitState => Boolean(u))
        .filter((u) => (u.faction === active.faction ? aids : hurts))
        .filter((u) => !skill.effects.includes('steal') || this.lootOf(u).length > 0);
      // A charge only ever strikes the first foe in its line.
      if (skill.effects.includes('dash_move')) hits = hits.slice(0, 1);
      if (hits.length === 0) continue;
      const key = hits.map((u) => u.id).sort().join('+');
      const onUnit = hits.some((u) => u.col === aim.col && u.row === aim.row);
      // Prefer aim points that sit on a unit; wounded allies come before healthy ones.
      const wounded = isKind(skill) && hits.some((u) => u.hp < u.stats.hp);
      const score = (wounded ? 0 : 1000) + (onUnit ? 0 : 100) + manhattan(origin, aim);
      const prev = found.get(key);
      if (!prev || score < prev.score) found.set(key, { aim, score });
    }
    const onUnits = [...found.values()].sort((a, b) => a.score - b.score).map((f) => f.aim);
    if (!changesGround(skill)) return onUnits;

    // Ground worth changing comes after anyone it would hit, one aim for each different result.
    const seen = new Set<string>();
    const onGround = aims.filter((aim) => {
      const squares = getSkillAffectedTiles(origin, aim, skill, this.map.cols, this.map.rows).filter((p) => {
        const rt = this.getTileAt(p.col, p.row);
        return rt && applyElementToTile(rt, skill.element, this.tileRegistry).currentTileId !== rt.currentTileId;
      });
      const key = squares.map((p) => tileKey(p.col, p.row)).join(' ');
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return [...onUnits, ...onGround.filter((g) => !onUnits.some((u) => u.col === g.col && u.row === g.row))];
  }

  useHealingHerb(): string {
    const u = this.getActiveUnit();
    if (u.herbsLeft <= 0) return 'No herbs left!';
    u.herbsLeft -= 1;
    const before = u.hp;
    u.hp = Math.min(u.stats.hp, u.hp + 10);
    const msg = `${u.name} uses Healing Herb (+${u.hp - before} HP).`;
    this.pushLog(msg);
    return msg;
  }

  endActiveTurn(): { revertedCount: number; newTurn: boolean } {
    this.turnOrigin = null;
    this.hasMovedThisTurn = false;
    this.checkOutcome();
    if (this.outcome !== 'ongoing') return { revertedCount: 0, newTurn: false };

    let revertedCount = 0;
    const turnBefore = this.turnNumber;
    if (this.roundQueue.filter((id) => this.getUnit(id)?.alive).length === 0) {
      // Full round completed -> tick temporary terrain & refresh hazard rules
      this.turnNumber += 1;
      const tick = tickDynamicTiles(this.runtimeTiles, this.tileRegistry);
      this.runtimeTiles = tick.nextTiles;
      revertedCount = tick.reverted.length;

      for (const unit of this.dropWhoever(tick.reverted)) {
        // Nobody earns experience for ground that gave way by itself, but the gold is still there.
        if (unit.faction !== 'enemy') continue;
        this.goldFound += unit.gold;
        const found = [...(unit.gold ? [`${unit.gold} gold`] : []), ...unit.dropped.map((i) => i.name)];
        if (found.length) this.tell(unit, `Found ${found.join(' and ')}.`);
      }

      this.checkOutcome();
      this.refillRoundQueue();
    }

    // Advance to next alive unit and refresh their reaction
    while (this.roundQueue.length > 0) {
      const nextId = this.roundQueue.shift()!;
      const nextUnit = this.getUnit(nextId);
      if (nextUnit && nextUnit.alive) {
        this.activeUnitId = nextId;
        this.turnOrigin = { unitId: nextUnit.id, col: nextUnit.col, row: nextUnit.row };
        nextUnit.reactionReady = true;
        break;
      }
    }

    return { revertedCount, newTurn: this.turnNumber !== turnBefore };
  }

  private findNearestDryTile(col: number, row: number, mv: MovementClass): GridCoord | null {
    for (let radius = 1; radius <= 4; radius++) {
      for (let r = row - radius; r <= row + radius; r++) {
        for (let c = col - radius; c <= col + radius; c++) {
          if (c < 0 || r < 0 || c >= this.map.cols || r >= this.map.rows) continue;
          const def = this.getTileDefAt(c, r);
          if (!def || def.moveCosts[mv] === null) continue;
          if (!this.getUnitAt(c, r)) return { col: c, row: r };
        }
      }
    }
    return null;
  }

  stepEnemyAI(rng: RngFn = Math.random): {
    movePath: GridCoord[];
    cutscene?: BattleCutscenePayload;
    message: string;
  } {
    const unit = this.getActiveUnit();
    if (this.isClimbingOut()) {
      const movePath = this.wayOut();
      const end = movePath[movePath.length - 1];
      [unit.col, unit.row] = [end.col, end.row];
      const message = this.inWater(unit) ? 'Swims for it' : 'Climbs out';
      this.pushLog(`${unit.name}: ${message.toLowerCase()}.`);
      return { movePath, message };
    }
    const decision = decideEnemyAction(
      unit,
      this.units,
      this.map,
      this.runtimeTiles,
      this.tileRegistry,
      this.skillRegistry,
      this.aiProfiles,
    );

    const movePath = this.getPathForActive(decision.moveTo.col, decision.moveTo.row);
    unit.col = decision.moveTo.col;
    unit.row = decision.moveTo.row;

    if (decision.kind === 'attack') {
      const cutscene = this.performBasicAttack(decision.targetId, rng) ?? undefined;
      return {
        movePath,
        cutscene,
        message: `${unit.name} attacks!`,
      };
    }

    if (decision.kind === 'skill') {
      const res = this.performSkill(decision.skillId, decision.aim.col, decision.aim.row, rng);
      return { movePath, cutscene: res.cutscene, message: res.message };
    }

    const msg = `${unit.name} holds position.`;
    this.pushLog(msg);
    return { movePath, message: msg };
  }
}
