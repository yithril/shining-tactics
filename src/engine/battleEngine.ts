import { topAt } from './layers';
import { carriesOf, gearOf, stealOdds, withGear } from './carry';
import type {
  AIProfileDef,
  AIProfileId,
  BattleMap,
  Blow,
  Carried,
  CharacterDef,
  ComboTitle,
  ConditionId,
  Discipline,
  ElementType,
  ItemDef,
  MovementClass,
  Skill,
  SpellSpot,
  StatBlock,
  TileDef,
} from '../schemas/gameSchemas';
import { dealOut, decideEnemyAction } from './ai';
import { afterTurn, conditionOf, CONDITIONS, FAVOR, has, heldBy, isPoisoned, poisonHarm, sideOf, SMOKE_DODGE, soften, statsNow, wardsOf, withCondition, type Condition, type Ward } from './conditions';
import { resolveBasicAttack, type AttackTwist, type RngFn, type StrikeResult } from './combat';
import { resolveClassTitle } from './disciplines';
import { BOW_ON_FLYER_PCT, CHEAP_SHOT_PCT, CHEAP_SHOT_REACH, cheapShotOdds, critOf, critTimes, dodgeOf, knows, rageOf, riposteOdds, sandOdds, shrugsOff, THROW_PCT, twiceOf } from './passives';
import { canPay, costOf, pay, rollKitLevel, skillIdsOf, type Learner } from './kit';
import type { Fighter } from './force';
import { addGains, earnExp, expForFoe, growthLines, growthOf, NO_GAINS, type Gains } from './growth';
import { lookOf, spotFor, weaponOf, type Look, type Weapon } from './looks';
import { findGridPath, getReachableTiles, getRuntimeTileAt, tileKey, type GridCoord } from './pathfinding';
import { getSkillAffectedTiles, getSkillAimTiles, getWeaponTargetTiles, manhattan } from './targeting';
import { changesGround, harms, helps, isKind, type CastEffect } from './spells';
import { holds, isDeep, paddleFrom } from './water';
import {
  applyElementToTile,
  buildTileRegistry,
  buildTileRegistryByCode,
  tickDynamicTiles,
  type RuntimeTile,
  getTileMovementCost,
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
  kit?: CharacterDef['kit'];
  promoted?: boolean;
  /** Levels and points gained before this battle. */
  grown: { levels: number; gains: Gains };
  classTitle: string;
  movementClass: MovementClass;
  weaponRange: [number, number];
  stats: StatBlock;
  hp: number;
  mp: number;
  col: number;
  row: number;
  agiMod: number;
  /** What they rolled at the start of the battle, added to their speed to say who goes first. */
  initiative: number;
  herbsLeft: number;
  /** What is on them for a while. */
  conditions: Condition[];
  /** What guarded them when they fell, so the fight that beat them still shows it. */
  fellWith?: Ward[];
  undead: boolean;
  /** The spell they may throw back when hit. */
  answer?: CharacterDef['answer'];
  /** Skills that can only be used once, and were. */
  spent: string[];
  /** What they carry to use. Left out, they share the bag. */
  pack?: string[];
  charms?: Fighter['charms'];
  /** Already survived a blow that should have been the last. */
  stoodUp?: boolean;
  /** Just lost a turn to being stunned, so it cannot happen again right away. */
  spared?: boolean;
  alive: boolean;
  permadead: boolean;
  /** Went down a hole, instead of being beaten where they stood. */
  fell?: boolean;
  aiProfile?: AIProfileId | string;
  /** Has its own orders here, so it gets none at random. */
  toldHow?: boolean;
  /** Has lost health in this battle, even if it was healed since. */
  hurtOnce?: boolean;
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

/** Nobody chose this: someone hit back, or a friend burst in. */
export interface SuddenBlow {
  kind: 'riposte' | 'cheap_shot' | 'answer';
  /** The spell of an answer. Its element decides what is thrown. */
  spell?: { name: string; element: ElementType };
  by: CutsceneUnit;
  on: string;
  onName: string;
  strikes: StrikeResult[];
  hpBefore: number;
  ko: boolean;
}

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
  strikes: StrikeResult[];
  totalDamage: number;
  defenderKo: boolean;
  /** What broke out right after the attack, in order. */
  then?: SuddenBlow[];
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
  mp?: number;
  maxMp?: number;
  /** Magic before this began, when it changes on the way. */
  mpBefore?: number;
  /** What guards them, seen around them. */
  wards?: Ward[];
  /** Fighting their own side, so they stand on the other one and face the other way. */
  turned?: boolean;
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
  /** Done with a weapon rather than magic. */
  physical?: boolean;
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
  /** Hurt on the way. */
  damage?: number;
  ko?: boolean;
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
    mp: u.mp,
    maxMp: u.stats.mp,
    wards: u.alive ? wardsOf(u.conditions) : u.fellWith,
  };
}

export type BattleOutcome = 'ongoing' | 'victory' | 'defeat' | 'egressed';

/** How weapons differ in the sheet: more or less often dodged, and more often critical. */
const SWING: Partial<Record<Weapon['kind'], [number, number]>> = { axe: [0.08, 0], dagger: [-0.05, 0.1] };

/** Chance out of 100 that a spell which can kill outright does. */
const KILL_CHANCE = 35;
/** Below this part of their health someone can be executed. */
const EXECUTE_BELOW = 0.25;
/** One die for everyone: luck decides between two of the same speed, and three more speed goes first about nine times in ten. */
const INITIATIVE_DIE = 6;
const SEED_NAMES: Record<keyof Gains, string> = { hp: 'health', mp: 'magic', att: 'attack', def: 'defense', agi: 'speed' };
/** Part of full health given away. */
const SACRIFICE = 0.3;
const BROUGHT_BACK = 0.25;
/** Rolls only when there is a chance at all. */
const rngBelow = (rng: RngFn, odds: number) => odds > 0 && rng() * 100 < odds;
/** Heroes who have lost control do nothing clever. */
const playsItselfNow = (u: BattleUnitState) => has(u, 'charmed') || has(u, 'confused') || has(u, 'afraid');

const baseId = (skillId: string) => skillId.split(':')[0];

/** Something hanging over the ground that drifts around. */
export interface Cloud { col: number; row: number; size: number; left: number; side: 'player' | 'enemy'; by: string }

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
export interface GroundNews { col: number; row: number; text: string; /** The ground itself changed, on these squares. */ squares?: GridCoord[] }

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
  /** Whose hands each of those came from. */
  usedBy: string[] = [];
  /** Stolen from monsters or dropped by them. The Force takes it home. */
  found: string[] = [];
  /** Found by looking around once the battle was won. */
  leftBehind: ItemDef[] = [];
  /** What the Force already has, so there is never a second one of a one-of-a-kind item. */
  owned: string[] = [];
  clouds: Cloud[] = [];
  /** Squares run before this blow. */
  private runUp = 0;
  /** Where the last skill was aimed. */
  private cloudAt: GridCoord | null = null;
  /** Rolls for whoever arrives later, once everyone has rolled. */
  private dice: RngFn | null = null;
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
    // One with a choice of element is offered once for each.
    this.skillRegistry = new Map(skills.flatMap((s) => [s, ...(s.choices ?? []).map((element) => ({ ...s, id: `${s.id}:${element}`, name: `${s.name}: ${element[0].toUpperCase()}${element.slice(1)}`, element }))]).map((s) => [s.id, s]));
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
      if (def && !this.getUnitAt(p.col, p.row)) this.addUnit({ ...def, aiProfile: p.aiProfile ?? map.strategies?.[def.id]?.[0] ?? def.aiProfile, gear: gearOf(def, p), carries: carriesOf(def, p) }, p.col, p.row).toldHow = Boolean(p.aiProfile);
    }

    if (!this.units.length) throw new Error(`${map.name} has nobody on it.`);
    this.refillRoundQueue();
    this.activeUnitId = this.roundQueue.shift() ?? this.units[0].id;
    const first = this.getActiveUnit();
    this.turnOrigin = { unitId: first.id, col: first.col, row: first.row };
    this.pushLog(`Battle started: ${map.chapter} — ${map.name}.`);
  }

  /** Everyone rolls once and adds their speed. That order stays for the whole battle, unless someone is slowed or sped up. */
  rollInitiative(rng: RngFn = Math.random) {
    this.dice = rng;
    for (const u of this.units) u.initiative = rng() * INITIATIVE_DIE;
    for (const [id, from] of Object.entries(this.map.strategies ?? {})) {
      const them = this.units.filter((u) => u.characterId === id && !u.toldHow);
      dealOut(from, them.length, rng).forEach((way, i) => { them[i].aiProfile = way; });
    }
    this.refillRoundQueue();
    this.activeUnitId = this.roundQueue.shift() ?? this.units[0].id;
    const first = this.getActiveUnit();
    this.turnOrigin = { unitId: first.id, col: first.col, row: first.row };
  }

  /** What someone knows, without what the game cannot do yet. */
  private usable(who: Learner): string[] {
    return skillIdsOf(who, this.disciplines).flatMap((id) => {
      const skill = this.skillRegistry.get(id);
      return skill?.soon ? [] : skill?.choices ? skill.choices.map((e) => `${id}:${e}`) : [id];
    });
  }

  private addUnit(def: Fighter, col: number, row: number): BattleUnitState {
    const unlocked = this.usable(def);
    // Where there is a bell to go home with, nobody knows the spell.
    if (def.isLeader && !unlocked.includes('egress') && !this.items.some((i) => i.escapes)) unlocked.push('egress');
    for (const { skillId, by } of def.charms?.casts ?? []) {
      const skill = this.skillRegistry.get(skillId);
      if (!skill) continue;
      const id = `${skillId}:free`;
      this.skillRegistry.set(id, { ...skill, id, name: `${skill.name} (${by})`, mpCost: 0, hpPct: undefined, oncePerBattle: true });
      unlocked.push(id);
    }
    const same = this.units.filter((u) => u.characterId === def.id).length;
    const enemy = def.faction === 'enemy';
    // A hero's gear is already in their numbers.
    const stats = enemy ? withGear(def.stats, def.gear, this.items) : { ...def.stats };
    const unit: BattleUnitState = {
      id: same ? `${def.id}_${same + 1}` : def.id,
      characterId: def.id,
      // Several of the same enemy share one name. Only the id tells them apart.
      name: def.name,
      faction: def.faction,
      isLeader: def.isLeader,
      isBoss: def.isBoss,
      level: def.level,
      disciplines: [...def.disciplines],
      kit: def.kit,
      promoted: def.promoted,
      grown: def.grown ?? { levels: 0, gains: NO_GAINS },
      classTitle: def.title ?? def.kit?.className ?? resolveClassTitle(def.disciplines, this.comboTitles),
      movementClass: def.movementClass,
      weaponRange: [...def.weaponRange] as [number, number],
      stats,
      hp: stats.hp,
      mp: stats.mp,
      col,
      row,
      agiMod: 0,
      initiative: this.dice ? this.dice() * INITIATIVE_DIE : 0,
      conditions: [],
      undead: Boolean(def.undead),
      answer: def.answer,
      spent: [],
      charms: def.charms,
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
    this.reachOut(unit);
    this.units.push(unit);
    return unit;
  }

  /** An axe can be thrown a little way. */
  private reachOut(u: BattleUnitState) {
    if (knows(u, 'Long Throw')) u.weaponRange = [u.weaponRange[0], Math.max(2, u.weaponRange[1])];
  }

  /** Someone's numbers with everything on them and everyone around them. */
  numbersOf(u: BattleUnitState): StatBlock {
    const now = statsNow(u);
    const led = this.units.some((x) => x.alive && x !== u && sideOf(x) === sideOf(u) && knows(x, 'Inspiring Leader') && manhattan(x, u) <= 2);
    return { ...now, att: Math.round(now.att * (1 + ((led ? 10 : 0) + rageOf(u)) / 100)) };
  }

  /** Takes health from a blow or a spell. Returns how much was really lost. */
  private lose(u: BattleUnitState, amount: number): number {
    const before = u.hp;
    u.hp = Math.max(0, u.hp - amount);
    if (u.hp < before) u.hurtOnce = true;
    if (u.hp === 0 && before > 0 && !u.stoodUp && knows(u, 'Last Stand')) {
      u.hp = 1;
      u.stoodUp = true;
    }
    return before - u.hp;
  }

  /** A scene brings in another enemy, on or near the square asked for. */
  addFoe(characterId: string, col: number, row: number): BattleUnitState | null {
    const def = this.characters.find((c) => c.id === characterId);
    if (!def) return null;
    const tile = this.getTileDefAt(col, row);
    const cost = tile && getTileMovementCost(tile, def.movementClass);
    const spot =
      cost != null && !this.getUnitAt(col, row) ? { col, row } : this.findNearestDryTile(col, row, def.movementClass);
    if (!spot) return null;
    const unit = this.addUnit({ ...def, aiProfile: dealOut(this.map.strategies?.[def.id] ?? [], 1, this.dice ?? (() => 0))[0] ?? def.aiProfile }, spot.col, spot.row);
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
    if (this.itemOf(itemId)?.kind !== 'consumable') return;
    const { pack } = this.getActiveUnit();
    if (!pack) this.bag.push(itemId);
    // The rest is taken home.
    else if (pack.length < 3) pack.push(itemId);
  }

  /** What the acting hero could take from someone, and how likely each is to work. */
  lootOf(unit: BattleUnitState): Loot[] {
    const thief = this.getActiveUnit();
    const seen = new Set<string>();
    return unit.carries.flatMap((c) => {
      const item = this.itemOf(c.itemId);
      if (!item || c.steal === 'never' || seen.has(item.id) || !this.canFind(item)) return [];
      seen.add(item.id);
      return [{ item, odds: stealOdds(c.steal, statsNow(thief).agi, statsNow(unit).agi) }];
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
    const pace = (u: BattleUnitState) => statsNow(u).agi + u.initiative;
    this.roundQueue = this.units
      .filter((u) => u.alive)
      .sort((a, b) => pace(b) - pace(a) || a.name.localeCompare(b.name))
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

  /** Everyone in the way, as whoever is moving sees them. Lightning passes through anyone. */
  private occupants(mover: BattleUnitState) {
    const free = has(mover, 'charged');
    return this.units.filter((u) => u.alive).map((u) => ({ col: u.col, row: u.row, faction: free ? sideOf(mover) : sideOf(u), id: u.id }));
  }

  getReachableForActive(): Map<string, number> {
    if (this.isClimbingOut()) return this.paddleCosts();
    const active = this.getActiveUnit();
    const occupants = this.occupants(active);
    return getReachableTiles(
      this.map.cols,
      this.map.rows,
      this.runtimeTiles,
      this.tileRegistry,
      { col: active.col, row: active.row },
      statsNow(active).mov,
      active.movementClass,
      occupants,
      active.id,
      sideOf(active),
    );
  }

  getPathForActive(toCol: number, toRow: number): GridCoord[] {
    if (this.isClimbingOut()) return this.pathInWater(toCol, toRow);
    const active = this.getActiveUnit();
    const blocked = new Set<string>();
    for (const u of this.occupants(active)) {
      if (u.faction !== sideOf(active)) blocked.add(tileKey(u.col, u.row));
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
    const occupants = this.occupants(active);
    return getReachableTiles(
      this.map.cols,
      this.map.rows,
      this.runtimeTiles,
      this.tileRegistry,
      { col: origin.col, row: origin.row },
      statsNow(active).mov,
      active.movementClass,
      occupants,
      active.id,
      sideOf(active),
      true,
    );
  }

  getStoppableFromTurnOrigin(): Map<string, number> {
    if (this.isClimbingOut()) return this.paddleCosts();
    const active = this.getActiveUnit();
    const origin = this.ensureTurnOrigin();
    const occupants = this.occupants(active);
    return getReachableTiles(
      this.map.cols,
      this.map.rows,
      this.runtimeTiles,
      this.tileRegistry,
      { col: origin.col, row: origin.row },
      statsNow(active).mov,
      active.movementClass,
      occupants,
      active.id,
      sideOf(active),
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
      (u) => u.alive && u.faction !== active.faction && !has(u, 'vanished') && keySet.has(tileKey(u.col, u.row)),
    );
  }

  /** Pays a hero for what they just did. Returns the lines to show. */
  private reward(hero: BattleUnitState, foes: ReadonlyArray<{ unit: BattleUnitState; dealt: number }>, extra: number, rng: RngFn): string[] {
    if (hero.faction !== 'player' || !hero.alive) return [];
    const amount = foes.reduce(
      (sum, f) => sum + expForFoe(hero.level, { level: f.unit.level, maxHp: f.unit.stats.hp, dealt: f.dealt, ko: !f.unit.alive }),
      extra,
    );
    const { kit, grown, gains: here } = hero;
    const before0 = { levels: grown.levels, gains: addGains(grown.gains, here) };
    const res = earnExp(hero, amount, kit ? (up, got, roll) => rollKitLevel(kit, before0.levels + up, addGains(before0.gains, got), roll) : growthOf(hero.disciplines, this.disciplines), rng);
    hero.grown = { ...grown, levels: grown.levels + res.levelsUp };
    const before = hero.skills;
    hero.exp = res.exp;
    if (res.levelsUp) {
      hero.level = res.level;
      hero.gains = addGains(hero.gains, res.gains);
      hero.stats = { ...hero.stats, ...addGains(hero.stats, res.gains) };
      hero.hp += res.gains.hp;
      hero.mp += res.gains.mp;
      hero.skills = [...new Set([...before, ...this.usable(hero)])];
      this.reachOut(hero);
    }
    const learned = [...new Set(hero.skills.filter((id) => !before.includes(id)).map(baseId))].map((id) => this.skillRegistry.get(baseId(id))?.name ?? id);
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
    target.fellWith = wardsOf(target.conditions);
    target.conditions = [];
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

  /** Puts something on someone, unless they are immune or shake it off. */
  private afflict(u: BattleUnitState, given: { id: ConditionId; turns?: number }, by: BattleUnitState, rng: RngFn, extra: Partial<Condition> = {}): boolean {
    const about = CONDITIONS[given.id];
    if (!u.alive || (about.bossesImmune && u.isBoss) || shrugsOff(u, given.id)) return false;
    if (about.bad && has(u, 'favored') && rng() * 100 < FAVOR) return false;
    u.conditions = withCondition(u.conditions, { id: given.id, left: given.turns ?? null, by: by.id, fresh: u.id === this.activeUnitId, ...extra });
    return true;
  }

  /** Takes health. Whoever protects them takes it instead. */
  private hurt(target: BattleUnitState, amount: number, element: ElementType, spell = false): { who: BattleUnitState; before: number; dealt: number } {
    const guard = this.getUnit(conditionOf(target, 'protected')?.by ?? '');
    const who = guard?.alive ? guard : target;
    const before = who.hp;
    this.lose(who, soften(target, spell && knows(target, 'Living Armor') ? amount / 2 : amount, element));
    if (who.hp < before) who.conditions = who.conditions.filter((c) => c.id !== 'asleep');
    this.applyKoIfNeeded(who);
    return { who, before, dealt: before - who.hp };
  }

  /** Weapon against armor, with everything that changes it. */
  private roll(attacker: BattleUnitState, defender: BattleUnitState, blow: Blow | undefined, rng: RngFn, bonusAtt = 0): StrikeResult[] {
    const sand = sandOdds(defender);
    if (sand && !heldBy(defender) && rng() * 100 < sand) return [{ hit: false, crit: false, damage: 0, sand: true }];
    const mine = this.numbersOf(attacker);
    const ranged = manhattan(attacker, defender) > 1 && !blow?.close && !blow?.arrives;
    const flying = knows(defender, 'Flight');
    // Everything that makes the whole blow bigger or smaller.
    const more = (1 + (knows(attacker, 'Momentum') ? this.runUp * 0.1 : 0))
      * (knows(attacker, 'Blood Frenzy') && defender.hp < defender.stats.hp / 2 ? 1.25 : 1)
      * (ranged && knows(attacker, 'Long Throw') ? THROW_PCT / 100 : 1)
      * (flying && attacker.weapon.kind === 'bow' ? BOW_ON_FLYER_PCT / 100 : 1);
    const twist: AttackTwist = {
      pct: ((blow?.flankPct && this.isFlanked(attacker, defender) ? blow.flankPct : blow?.pct) ?? 100) * more,
      pierce: blow?.pierce,
      times: blow?.times,
      // Nobody dodges in their sleep.
      // An axe misses more, a light blade less.
      dodge: (SWING[attacker.weapon.kind]?.[0] ?? 0) + (has(defender, 'smoked') ? SMOKE_DODGE : 0) + (heldBy(defender) ? 0 : dodgeOf(defender, ranged)) + (defender.charms?.dodge ?? 0) / 100,
      crit: critOf(attacker) + (SWING[attacker.weapon.kind]?.[1] ?? 0),
      critTimes: critTimes(attacker),
      twice: twiceOf(attacker),
    };
    const defTile = this.getTileDefAt(defender.col, defender.row);
    return resolveBasicAttack({ ...mine, att: mine.att + bonusAtt }, this.numbersOf(defender), flying ? 0 : defTile?.defBonusPct ?? 0, rng, twist).strikes
      .map((s) => (s.hit ? { ...s, damage: soften(defender, s.damage, 'none') } : s));
  }

  /** A friend of the attacker stands right on the other side of them. */
  private isFlanked(attacker: BattleUnitState, target: BattleUnitState): boolean {
    const there = this.getUnitAt(target.col * 2 - attacker.col, target.row * 2 - attacker.row);
    return Boolean(there && there !== attacker && sideOf(there) === sideOf(attacker));
  }

  /** What a weapon skill leaves behind once it has landed. Returns what to say. */
  private aftermath(attacker: BattleUnitState, target: BattleUnitState, dealt: number, skill: Skill | undefined, rng: RngFn, crit = false): string[] {
    const lines: string[] = [];
    const feast = skill?.blow?.drains && !target.alive && knows(attacker, 'Feeding Frenzy') ? attacker.stats.hp * 0.25 : 0;
    const heal = Math.min(attacker.stats.hp - attacker.hp, Math.round((dealt * (skill?.blow?.drains ?? 0)) / 100 + feast));
    if (heal > 0) {
      attacker.hp += heal;
      lines.push(`${attacker.name} recovers ${heal} health.`);
    }
    if (!target.alive) return lines;
    const spines = knows(attacker, 'Poison Spines') && (!skill || skill.id === 'angry_charge') && rng() * 100 < (skill ? 60 : 30);
    const left = [
      ...(crit && knows(attacker, 'Paralyzing Crit') && !target.spared && !has(target, 'stunned') ? [{ id: 'stunned' as const, turns: 1 }] : []),
      ...(spines ? [{ id: 'poisoned' as const }] : []),
      ...(skill?.gives ?? []), ...(has(attacker, 'venomous') ? [{ id: 'poisoned' as const }] : [])];
    for (const g of left) {
      if (g.id === 'poisoned' && isPoisoned(target)) continue;
      if (this.afflict(target, g, attacker, rng)) lines.push(`${target.name} ${CONDITIONS[g.id].says}`);
    }
    if (skill?.blow?.push && this.shove(target, Math.sign(target.col - attacker.col), Math.sign(target.row - attacker.row), skill.blow.push)) lines.push(`${target.name} is pushed back!`);
    return lines;
  }

  /** Moves someone against their will, as far as there is room. Water and holes are room too. */
  private shove(unit: BattleUnitState, dCol: number, dRow: number, squares: number): boolean {
    if (knows(unit, 'Immovable')) return false;
    let moved = false;
    for (let i = 0; i < squares; i++) {
      const [col, row] = [unit.col + dCol, unit.row + dRow];
      const ground = this.inside(col, row) ? this.getTileDefAt(col, row) : undefined;
      if (!ground || this.getUnitAt(col, row)) break;
      const safe = holds(ground, unit.movementClass);
      if (!safe && ground.revertHazard !== 'swept' && ground.revertHazard !== 'instant_death') break;
      [unit.col, unit.row] = [col, row];
      moved = true;
      if (!safe) {
        this.dropWhoever([{ col, row }]);
        break;
      }
    }
    return moved;
  }

  performBasicAttack(
    targetUnitId: string,
    rng: RngFn = Math.random,
    bonusAtt = 0,
    skillName = 'Attack',
    isCharge = false,
    skillId?: string,
    /** Kills them outright. */
    fatal = false,
  ): AttackCutscene | null {
    const attacker = this.getActiveUnit();
    const aimed = this.getUnit(targetUnitId);
    if (!aimed || !aimed.alive || this.isClimbingOut()) return null;
    const skill = this.skillRegistry.get(skillId ?? '');

    const dist = manhattan(attacker, aimed);
    let strikes: StrikeResult[] = fatal ? [{ hit: true, crit: true, damage: aimed.hp }] : this.roll(attacker, aimed, skill?.blow, rng, bonusAtt);
    const totalDamage = strikes.reduce((acc, s) => acc + s.damage, 0);
    attacker.conditions = attacker.conditions.filter((c) => c.id !== 'vanished');

    // Whoever protects them steps in front of the blow.
    const guard = this.getUnit(conditionOf(aimed, 'protected')?.by ?? '');
    const defender = guard?.alive && guard !== attacker ? guard : aimed;
    const hpBefore = defender.hp;
    const really = this.lose(defender, totalDamage);
    // Someone who should have fallen but did not: the scene shows what they really lost.
    if (defender.hp > 0 && really < totalDamage) {
      let room = really;
      strikes = strikes.map((s) => { const damage = Math.min(s.damage, room); room -= damage; return { ...s, damage }; });
    }
    if (totalDamage > 0) defender.conditions = defender.conditions.filter((c) => c.id !== 'asleep');

    const critTxt = strikes.some((s) => s.crit) ? ' CRIT!' : '';
    const dodgeTxt = strikes.every((s) => !s.hit) ? ' (Dodged)' : '';
    this.pushLog(`${attacker.name} uses ${skillName} on ${defender.name} for ${totalDamage} dmg.${critTxt}${dodgeTxt}`);

    this.applyKoIfNeeded(defender);
    const shown = toCutsceneUnit(attacker);
    const hpAfter = defender.hp;
    const struckDown = !defender.alive;
    const dealt = hpBefore - hpAfter;
    const lines = strikes.some((s) => s.hit) ? this.aftermath(attacker, defender, dealt, skill, rng, strikes.some((s) => s.crit)) : [];
    const { blows, after: later } = this.suddenly(attacker, defender, strikes, dist, rng);
    lines.forEach((l) => this.pushLog(l));
    const after = [
      ...(defender !== aimed ? [`${defender.name} took the blow for ${aimed.name}!`] : []),
      ...lines,
      ...(defender.faction === attacker.faction ? [] : this.reward(attacker, [{ unit: struckDown || defender.alive ? defender : { ...defender, alive: true }, dealt }], 0, rng)),
      ...later,
    ];

    return {
      after,
      ...(blows.length ? { then: blows } : {}),
      kind: 'attack',
      ranged: !isCharge && !skill?.blow?.close && dist > 1,
      skillId: skillId && baseId(skillId),
      // Someone turned on their own side stands across from them.
      attacker: defender.faction === attacker.faction ? { ...shown, faction: shown.faction === 'player' ? 'enemy' : 'player', turned: true } : shown,
      defender: { ...toCutsceneUnit(defender), hp: hpBefore },
      defenderHpAfter: hpAfter,
      skillName,
      isCharge,
      strikes,
      totalDamage,
      defenderKo: struckDown,
    };
  }

  /** After an attack: whoever was missed may hit back, whoever was hit may answer with a spell, and a duelist close by may join in. */
  private suddenly(attacker: BattleUnitState, defender: BattleUnitState, strikes: readonly StrikeResult[], dist: number, rng: RngFn): { blows: SuddenBlow[]; after: string[] } {
    const blows: SuddenBlow[] = [];
    const after: string[] = [];
    const blow = (kind: SuddenBlow['kind'], by: BattleUnitState, on: BattleUnitState, pct: number) => {
      const mine = this.roll(by, on, { pct, times: 1 }, rng);
      const shown = toCutsceneUnit(by);
      const hpBefore = on.hp;
      const dealt = this.lose(on, mine.reduce((n, s) => n + s.damage, 0));
      if (dealt) on.conditions = on.conditions.filter((c) => c.id !== 'asleep');
      this.pushLog(`${by.name} ${kind === 'riposte' ? 'hits back at' : 'bursts in and hits'} ${on.name} for ${dealt} dmg.`);
      this.applyKoIfNeeded(on);
      blows.push({ kind, by: shown, on: on.id, onName: on.name, strikes: mine.map((s) => ({ ...s, damage: Math.min(s.damage, dealt) })), hpBefore, ko: !on.alive });
      if (dealt) after.push(...this.aftermath(by, on, dealt, undefined, rng, mine.some((s) => s.crit)));
      after.push(...this.reward(by, [{ unit: on, dealt }], 0, rng));
    };
    const free = (u: BattleUnitState) => u.alive && !heldBy(u) && !playsItselfNow(u);
    if (dist === 1 && defender.faction !== attacker.faction && free(defender) && strikes.some((s) => !s.hit) && rngBelow(rng, riposteOdds(defender))) blow('riposte', defender, attacker, 100);
    const spell = this.skillRegistry.get(defender.answer?.skillId ?? '');
    if (spell && defender.faction !== attacker.faction && free(defender) && strikes.some((s) => s.hit) && dist <= spell.range[1] && rngBelow(rng, defender.answer!.chance)) {
      const by = toCutsceneUnit(defender);
      const { who, before, dealt } = this.hurt(attacker, spell.power, spell.element, true);
      const name = defender.answer!.name || spell.name;
      this.pushLog(`${defender.name} answers with ${name} for ${dealt} dmg.`);
      blows.push({ kind: 'answer', spell: { name, element: spell.element }, by, on: who.id, onName: who.name, strikes: [{ hit: true, crit: false, damage: dealt }], hpBefore: before, ko: !who.alive });
      after.push(...this.reward(defender, [{ unit: who, dealt }], 0, rng));
    }
    const helper = !attacker.alive || defender.faction === attacker.faction ? undefined : this.units.find((u) => u !== attacker && free(u) && u.faction === attacker.faction && manhattan(u, defender) <= CHEAP_SHOT_REACH && rngBelow(rng, cheapShotOdds(u)));
    if (helper && defender.alive) blow('cheap_shot', helper, defender, CHEAP_SHOT_PCT);
    return { blows, after };
  }

  /** Why a skill cannot be used right now, or null when it can. */
  whyNot(skillId: string): string | null {
    const [skill, u] = [this.skillRegistry.get(skillId), this.getActiveUnit()];
    if (!skill) return 'Unknown skill';
    if (this.isClimbingOut()) return CLIMBING;
    if (!canPay(skill, u)) return 'Not enough MP';
    if (skill.oncePerBattle && u.spent.includes(baseId(skill.id))) return `${skill.name} only works once in a battle.`;
    if (skill.still && this.hasMovedThisTurn) return `${skill.name} only works without moving first.`;
    return null;
  }

  /** Where a leap onto someone ends, or null when there is no room. */
  private landingBy(u: BattleUnitState, target: BattleUnitState, how: 'dive' | 'behind'): GridCoord | null {
    const free = (p: GridCoord) => this.inside(p.col, p.row) && holds(this.getTileDefAt(p.col, p.row), u.movementClass) && (!this.getUnitAt(p.col, p.row) || this.getUnitAt(p.col, p.row) === u);
    if (how === 'behind') {
      const [dc, dr] = [target.col - u.col, target.row - u.row];
      const spot = Math.abs(dc) >= Math.abs(dr) ? { col: target.col + Math.sign(dc), row: target.row } : { col: target.col, row: target.row + Math.sign(dr) };
      return free(spot) ? spot : null;
    }
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([c, r]) => ({ col: target.col + c, row: target.row + r })).filter(free).sort((a, b) => manhattan(u, a) - manhattan(u, b))[0] ?? null;
  }

  /** Whether this skill would do anything to someone. */
  private worksOn(skill: Skill, caster: BattleUnitState, u: BattleUnitState): boolean {
    if (u.faction === caster.faction ? !helps(skill) : !harms(skill)) return false;
    if (u.faction !== caster.faction && skill.shape === 'single' && has(u, 'vanished')) return false;
    if (skill.only === 'undead' && !u.undead) return false;
    if (skill.effects.includes('steal')) return this.lootOf(u).length > 0;
    if (skill.effects.includes('execute')) return !u.isBoss && u.hp < u.stats.hp * EXECUTE_BELOW;
    if (skill.effects.includes('sacrifice') || skill.gives?.some((g) => g.id === 'protected')) return u !== caster;
    if (skill.effects.includes('revive')) return false;
    return !skill.blow?.arrives || this.landingBy(caster, u, skill.blow.arrives) !== null;
  }

  /** Fallen friends on these squares who could get up again. */
  private fallenOn(caster: BattleUnitState, squares: readonly GridCoord[]): BattleUnitState[] {
    return this.units.filter((u) => !u.alive && !u.fell && !u.permadead && u.faction === caster.faction && squares.some((p) => p.col === u.col && p.row === u.row) && !this.getUnitAt(u.col, u.row));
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
    this.cloudAt = { col: aimCol, row: aimRow };
    if (!skill) return { ok: false, message: 'Unknown skill', affectedTiles: [] };
    const no = this.whyNot(skillId);
    if (no) return { ok: false, message: no, affectedTiles: [] };
    const refuse = (message: string) => ({ ok: false, message, affectedTiles: [] });

    if (skill.effects.includes('steal')) {
      const victim = this.getUnitAt(aimCol, aimRow);
      const loot = victim && victim.faction !== caster.faction ? this.lootOf(victim) : [];
      const goal = itemId ? loot.find((l) => l.item.id === itemId) : loot[0];
      if (!victim || !goal) return { ok: false, message: 'Nothing to steal', affectedTiles: [] };
      pay(skill, caster);
      const shown = [toCutsceneUnit(caster), toCutsceneUnit(victim)];
      const got = rng() * 100 < goal.odds;
      if (got) this.takeFrom(victim, goal.item.id);
      const damage = skill.blow ? this.roll(caster, victim, skill.blow, rng).reduce((n, s) => n + s.damage, 0) : 0;
      const harm = damage ? this.hurt(victim, damage, 'none') : null;
      const message = got ? `${caster.name} steals ${goal.item.name} from ${victim.name}!` : `${caster.name} tries to steal from ${victim.name}, but fails.`;
      this.pushLog(message);
      return {
        ok: true,
        message,
        affectedTiles: [{ col: aimCol, row: aimRow }],
        cutscene: { kind: 'steal', skillId, actionName: skill.name, thief: shown[0], victim: shown[1], itemName: goal.item.name, got, ...(harm?.who === victim ? { damage: harm.dealt, ko: !victim.alive } : {}), after: this.reward(caster, harm ? [{ unit: harm.who, dealt: harm.dealt }] : [], got ? 10 : 2, rng) },
      };
    }

    const at = this.getUnitAt(aimCol, aimRow);
    const hits = skill.shape === 'single' && at && this.worksOn(skill, caster, at) ? at : null;
    if (skill.effects.includes('teleport')) {
      if (at || !this.inside(aimCol, aimRow) || !holds(this.getTileDefAt(aimCol, aimRow), caster.movementClass)) return refuse('There is no room there.');
      pay(skill, caster);
      const before = toCutsceneUnit(caster);
      [caster.col, caster.row] = [aimCol, aimRow];
      const message = `${caster.name} slips through the shadows!`;
      this.pushLog(message);
      return { ok: true, message, affectedTiles: [{ col: aimCol, row: aimRow }], cutscene: this.castCutscene(skill, before, [], message, this.reward(caster, [], 3, rng)) };
    }
    if (skill.effects.includes('pull')) {
      if (!hits) return refuse('Nobody to pull.');
      pay(skill, caster);
      const before = toCutsceneUnit(caster);
      const [dc, dr] = [caster.col - hits.col, caster.row - hits.row];
      let moved = 0;
      for (let i = 0; i < 2 && manhattan(caster, hits) > 1 && !(hits as BattleUnitState).fell; i++) {
        const [c, r] = [caster.col - hits.col, caster.row - hits.row];
        // Along the longer way first, and around whatever is in between.
        const ways = Math.abs(c) >= Math.abs(r) ? [[Math.sign(c), 0], [0, Math.sign(r)]] : [[0, Math.sign(r)], [Math.sign(c), 0]];
        if (!ways.some(([x, y]) => (x || y) && this.shove(hits, x, y, 1))) break;
        moved += 1;
      }
      if (!moved && (dc || dr)) this.pushLog(`${hits.name} does not budge.`);
      const line = moved ? `${hits.name} is pulled closer!` : `${hits.name} does not budge.`;
      const target = this.castTarget(hits, hits.hp, moved ? 'PULLED' : 'NO USE', line);
      return { ok: true, message: line, affectedTiles: [{ col: aimCol, row: aimRow }], cutscene: this.castCutscene(skill, before, [{ ...target, ko: false }], line, this.reward(caster, hits.alive ? [] : [{ unit: hits, dealt: hits.stats.hp }], 5, rng)) };
    }
    if (skill.effects.includes('execute') || (skill.effects.includes('strike') && skill.shape === 'single')) {
      if (!hits) return refuse(skill.effects.includes('execute') ? 'Only works on someone who is almost beaten.' : 'Nobody to hit.');
      const land = skill.blow?.arrives ? this.landingBy(caster, hits, skill.blow.arrives) : null;
      pay(skill, caster);
      const dashPath = land ? [{ col: caster.col, row: caster.row }, land] : undefined;
      if (land) [caster.col, caster.row] = [land.col, land.row];
      const cutscene = this.performBasicAttack(hits.id, rng, 0, skill.name, Boolean(land), skill.id, skill.effects.includes('execute')) ?? undefined;
      return { ok: true, message: `${caster.name} uses ${skill.name}!`, affectedTiles: [{ col: aimCol, row: aimRow }], cutscene, dashPath };
    }
    const reaches = getSkillAffectedTiles(caster, { col: aimCol, row: aimRow }, skill, this.map.cols, this.map.rows);
    if (skill.effects.includes('revive') && !this.fallenOn(caster, reaches).length) return refuse('Nobody to bring back there.');
    if (skill.effects.includes('sacrifice') && !hits) return refuse('Nobody to give health to.');

    const giveBack = pay(skill, caster);
    if (skill.oncePerBattle) caster.spent.push(baseId(skill.id));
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
        giveBack();
        return { ok: false, message: 'No enemy in Charge line!', affectedTiles: affected };
      }

      const dCol = Math.sign(target.col - caster.col);
      const dRow = Math.sign(target.row - caster.row);
      const landCol = target.col - dCol;
      const landRow = target.row - dRow;
      if (!holds(this.getTileDefAt(landCol, landRow), caster.movementClass)) {
        giveBack();
        return { ok: false, message: 'There is no ground to charge onto.', affectedTiles: affected };
      }
      const dashPath: GridCoord[] = [{ col: caster.col, row: caster.row }];

      if (!this.getUnitAt(landCol, landRow) || (landCol === caster.col && landRow === caster.row)) {
        caster.col = landCol;
        caster.row = landRow;
        dashPath.push({ col: landCol, row: landRow });
      }

      this.runUp = manhattan(dashPath[0], caster);
      const cutscene = this.performBasicAttack(target.id, rng, skill.power, skill.name, true, skill.id) ?? undefined;
      this.runUp = 0;
      return {
        ok: true,
        message: `${caster.name} charges ${target.name}!`,
        affectedTiles: affected,
        cutscene,
        dashPath,
      };
    }

    if (skill.effects.length) return this.castSpell(skill, caster, shown, affected, rng);

    giveBack();
    return refuse('This skill has no effect yet.');
  }

  /** Runs everything a spell does, one effect after another, and shows it as one scene. */
  private castSpell(skill: Skill, caster: BattleUnitState, shown: CutsceneUnit, affected: GridCoord[], rng: RngFn): SkillExecutionResult {
    const there = affected.flatMap((p) => this.getUnitAt(p.col, p.row) ?? []);
    const foes = there.filter((u) => u.faction !== sideOf(caster) && u !== caster && (skill.only !== 'undead' || u.undead) && !(skill.shape === 'single' && has(u, 'vanished')));
    const near = there.filter((u) => u.faction === sideOf(caster) || u === caster);
    // A spell that only helps is never wasted on an empty square.
    const friends = near.length || !isKind(skill) || skill.effects.includes('revive') ? near : [caster];
    if (harms(skill)) caster.conditions = caster.conditions.filter((c) => c.id !== 'vanished');

    const told = new Map<BattleUnitState, { before: number; after: number; notes: string[]; lines: string[] }>();
    const tell = (u: BattleUnitState, before: number, note: string, line: string) => {
      const said = told.get(u) ?? { before, after: u.hp, notes: [], lines: [] };
      told.set(u, { before: said.before, after: u.hp, notes: [...said.notes, note], lines: [...said.lines, line] });
    };
    const beaten = new Map<BattleUnitState, number>();
    const changed: GridCoord[] = [];
    let extra = 0;
    let dealtAll = 0;
    /** Takes health and says so, over whoever really lost it. */
    const strike = (u: BattleUnitState, amount: number, element: ElementType, crit = false, spell = false) => {
      const { who, before, dealt } = this.hurt(u, amount, element, spell);
      dealtAll += dealt;
      if (who.faction !== caster.faction) beaten.set(who, (beaten.get(who) ?? 0) + dealt);
      const instead = who === u ? '' : ` for ${u.name}`;
      tell(who, before, dealt ? `${crit ? 'CRIT ' : ''}-${dealt}` : 'NO EFFECT', dealt ? `${who.name} takes ${dealt} damage${instead}.` : `${who.name} is not hurt.`);
      return who;
    };
    const give = (u: BattleUnitState) => {
      for (const g of skill.gives ?? []) {
        const { bad, name, says } = CONDITIONS[g.id];
        if (Boolean(bad) !== (u.faction !== caster.faction)) continue;
        if (g.id === 'protected' && u === caster) continue;
        if (g.id === 'poisoned' && isPoisoned(u)) { tell(u, u.hp, 'NO EFFECT', `${u.name} is already poisoned.`); continue; }
        const took = this.afflict(u, g, caster, rng, { element: g.id === 'warded' ? skill.element : undefined, power: g.id === 'burning' ? skill.power : undefined });
        tell(u, u.hp, took ? name.toUpperCase() : 'RESISTS', took ? `${u.name} ${says}` : `${u.name} shakes it off.`);
        extra = 6;
      }
    };

    const run: Record<CastEffect, () => void> = {
      damage: () => {
        if (skill.power <= 0) return;
        for (const u of foes) if (u.alive) strike(u, skill.power, skill.element, false, true);
      },
      strike: () => {
        for (const u of foes) {
          if (!u.alive) continue;
          const strikes = this.roll(caster, u, skill.blow, rng);
          const total = strikes.reduce((n, s) => n + s.damage, 0);
          if (!total) { tell(u, u.hp, 'MISS', `${u.name} dodges!`); continue; }
          const who = strike(u, total, 'none', strikes.some((s) => s.crit));
          for (const line of this.aftermath(caster, who, 0, skill, rng, strikes.some((s) => s.crit))) tell(who, who.hp, '', line);
        }
      },
      condition: () => {
        for (const u of [...foes, ...friends]) if (u.alive) give(u);
      },
      drain: () => {
        const got = Math.min(dealtAll, caster.stats.hp - caster.hp);
        if (got <= 0) return;
        const before = caster.hp;
        caster.hp += got;
        tell(caster, before, `+${got}`, `${caster.name} recovers ${got} health.`);
      },
      restore: () => {
        const { hp = 0, mp = 0 } = skill.restores ?? {};
        const before = { hp: caster.hp, mp: caster.mp };
        caster.hp = Math.max(1, Math.min(caster.stats.hp, caster.hp + Math.round((caster.stats.hp * hp) / 100)));
        caster.mp = Math.max(0, Math.min(caster.stats.mp, caster.mp + Math.round((caster.stats.mp * mp) / 100)));
        const parts = [[caster.hp - before.hp, 'health'], [caster.mp - before.mp, 'magic']].filter(([n]) => n);
        const note = parts.map(([n, what]) => `${Number(n) > 0 ? '+' : ''}${n}${what === 'magic' ? ' MP' : ''}`).join(' ');
        const line = parts.map(([n, what]) => `${Number(n) > 0 ? 'recovers' : 'gives up'} ${Math.abs(Number(n))} ${what}`).join(' and ');
        if (parts.length) { tell(caster, before.hp, note, `${caster.name} ${line}.`); extra += 5; }
      },
      cure_poison: () => {
        for (const u of friends.filter(isPoisoned)) {
          u.conditions = u.conditions.filter((c) => c.id !== 'poisoned' && c.id !== 'plagued');
          tell(u, u.hp, 'CURED', `${u.name} is cured!`);
          extra = 8;
        }
      },
      dispel: () => {
        // Poison is not magic: that takes an antidote.
        for (const u of [...foes, ...friends]) {
          const goes = (c: Condition) => Boolean(CONDITIONS[c.id].bad) === friends.includes(u) && c.id !== 'poisoned' && c.id !== 'plagued';
          if (!u.conditions.some(goes)) { tell(u, u.hp, 'NO EFFECT', `There is no magic on ${u.name}.`); continue; }
          u.conditions = u.conditions.filter((c) => !goes(c));
          tell(u, u.hp, 'DISPELLED', `The magic on ${u.name} is gone!`);
          extra = 8;
        }
      },
      revive: () => {
        for (const u of this.fallenOn(caster, affected)) {
          u.alive = true;
          u.hp = Math.max(1, Math.round(u.stats.hp * BROUGHT_BACK));
          this.newlyFallen = this.newlyFallen.filter((id) => id !== u.characterId);
          tell(u, 0, `+${u.hp}`, `${u.name} is back on their feet!`);
          extra = 20;
        }
      },
      sacrifice: () => {
        const u = friends.find((x) => x !== caster);
        const amount = u ? Math.min(Math.round(caster.stats.hp * SACRIFICE), caster.hp - 1, u.stats.hp - u.hp) : 0;
        if (!u || amount <= 0) return;
        const [mine, theirs] = [caster.hp, u.hp];
        caster.hp -= amount;
        u.hp += amount;
        tell(caster, mine, `-${amount}`, `${caster.name} gives up ${amount} health.`);
        tell(u, theirs, `+${amount}`, `${u.name} recovers ${amount} health.`);
        extra = 10;
      },
      kill_chance: () => {
        for (const u of foes) {
          if (!u.isBoss && rng() * 100 < KILL_CHANCE) strike(u, u.hp * 10, 'none');
          else tell(u, u.hp, 'RESISTS', `${u.name} holds on to life.`);
        }
      },
      cloud: () => {
        const mid = affected[Math.floor(affected.length / 2)];
        if (mid) this.clouds.push({ ...this.cloudAt ?? mid, size: skill.size ?? 1, left: skill.gives?.[0]?.turns ?? 3, side: sideOf(caster), by: caster.id });
        extra = 6;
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
    for (const e of new Set(skill.effects)) if (e in run) run[e as CastEffect]();

    const targets = [...told].map(([u, t]): CastTarget => ({
      ...this.castTarget(u, t.before, t.notes.join(' '), t.lines.join(' ')),
      hp: t.after,
      // Someone who fell down a hole is shown falling on the map instead.
      ko: !u.alive && !u.fell,
    }));
    const message = [`${caster.name} ${skill.effects.includes('strike') || skill.hpPct ? 'uses' : 'casts'} ${skill.name}!`, ...targets.map((t) => t.line), ...(changed.length ? ['The ground changes!'] : [])].join(' ');
    this.pushLog(message);
    const after = this.reward(caster, [...beaten].map(([unit, dealt]) => ({ unit, dealt })), extra, rng);
    return {
      ok: true,
      message,
      affectedTiles: harms(skill) || changesGround(skill) ? affected : friends.map((u) => ({ col: u.col, row: u.row })),
      frozeTiles: changesGround(skill) ? changed : undefined,
      cutscene: this.castCutscene(skill, shown, targets, changed.length ? 'The ground changes!' : skill.effects.includes('cloud') ? 'A foul cloud spreads!' : 'Nothing happens.', after),
    };
  }

  private castTarget(unit: BattleUnitState, hpBefore: number, note: string, line: string): CastTarget {
    return { ...toCutsceneUnit(unit), hpBefore, note, line, ko: !unit.alive };
  }

  private castCutscene(skill: Skill, caster: CutsceneUnit, targets: CastTarget[], message: string, after: string[]): CastCutscene {
    // They have already paid by now.
    const cost = costOf(skill, { stats: { hp: caster.maxHp, mp: caster.maxMp ?? 0 } }).mp;
    return {
      kind: 'spell',
      skillId: baseId(skill.id),
      actionName: skill.name,
      ...(skill.effects.includes('strike') ? { physical: true } : {}),
      element: skill.element,
      caster: cost ? { ...caster, mpBefore: (caster.mp ?? 0) + cost } : caster,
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
    // As they were before it helped, so the bar is seen filling up.
    const shown = toCutsceneUnit(u);
    const message = this.useHealingHerb();
    return {
      kind: 'item',
      actionName: 'Healing Herb',
      element: 'holy',
      caster: shown,
      targets: [this.castTarget(u, before, `+${u.hp - before}`, `${u.name} recovers ${u.hp - before} health.`)],
      message,
      after: [],
    };
  }

  private handsOf(u: BattleUnitState) {
    return u.pack ?? this.bag;
  }

  /** Different things they can use, with how many there are of each. */
  bagChoices(): Array<{ item: ItemDef; count: number }> {
    const hands = this.handsOf(this.getActiveUnit());
    return [...new Set(hands)].flatMap((id) => {
      const item = this.items.find((i) => i.id === id);
      return item?.kind === 'consumable' ? [{ item, count: hands.filter((x) => x === id).length }] : [];
    });
  }

  /** What an item would do for someone. */
  private wouldDo(item: ItemDef, u: BattleUnitState, giver: BattleUnitState) {
    const seed = item.seed && (!item.seed.mp || u.stats.mp > 0) ? item.seed : undefined;
    return {
      hp: Math.max(0, Math.min(u.stats.hp - u.hp, (item.statBonus.healHp ?? 0) * (knows(giver, 'Home Cooking') ? 2 : 1))),
      mp: Math.max(0, Math.min(u.stats.mp - u.mp, item.statBonus.mp ?? 0)),
      cures: Boolean(item.cures && isPoisoned(u)),
      seed,
    };
  }

  /** Who it can be used on: themselves or a friend next to them, if it would help. */
  itemTargets(itemId: string): BattleUnitState[] {
    const giver = this.getActiveUnit();
    const item = this.itemOf(itemId);
    if (!item || this.isClimbingOut()) return [];
    if (item.escapes) return [giver];
    const helped = this.units.filter((u) => {
      if (!u.alive || u.faction !== giver.faction || manhattan(u, giver) > (item.near ?? 1)) return false;
      const { hp, mp, cures, seed } = this.wouldDo(item, u, giver);
      return hp > 0 || mp > 0 || cures || Boolean(seed);
    });
    // Something shared needs no choice.
    return item.near && helped.length ? [giver] : helped.sort((x, y) => Number(y === giver) - Number(x === giver));
  }

  /** Uses something they carry. Returns nothing, and spends nothing, if it would not help. */
  performItem(itemId: string, targetId?: string): CastCutscene | null {
    const u = this.getActiveUnit();
    const hands = this.handsOf(u);
    const at = hands.indexOf(itemId);
    const item = this.itemOf(itemId);
    const target = this.getUnit(targetId ?? u.id);
    if (at < 0 || !item || !target || !this.itemTargets(itemId).includes(target)) return null;
    const shown = toCutsceneUnit(u);
    const message = `${u.name} uses ${item.name}.`;
    this.pushLog(message);
    hands.splice(at, 1);
    this.usedUp.push(itemId);
    this.usedBy.push(u.characterId);
    if (item.escapes) this.outcome = 'egressed';
    const helped = item.escapes ? [] : item.near ? this.units.filter((x) => x.alive && x.faction === u.faction && manhattan(x, u) <= item.near!) : [target];
    const targets = helped.flatMap((x) => {
      const { hp, mp, cures, seed } = this.wouldDo(item, x, u);
      const [before, mpBefore] = [x.hp, x.mp];
      x.hp += hp;
      x.mp += mp;
      if (cures) x.conditions = x.conditions.filter((c) => c.id !== 'poisoned' && c.id !== 'plagued');
      const grown = Object.entries(seed ?? {}) as Array<[keyof Gains, number]>;
      for (const [k, n] of grown) {
        x.stats = { ...x.stats, [k]: x.stats[k] + n };
        x.gains = { ...x.gains, [k]: x.gains[k] + n };
        if (k === 'hp' || k === 'mp') x[k] += n;
      }
      const got = [hp ? `${hp} health` : '', mp ? `${mp} magic` : ''].filter(Boolean).join(' and ');
      const lines = [got && `${x.name} recovers ${got}.`, cures && `${x.name} is cured!`, ...grown.map(([k, n]) => `${x.name}'s ${SEED_NAMES[k]} rises by ${n}!`)].filter(Boolean);
      const note = hp ? `+${hp}` : mp ? `+${mp} MP` : cures ? 'CURED' : grown.map(([, n]) => `+${n}`).join(' ');
      return lines.length ? [{ ...this.castTarget(x, before, note, lines.join(' ')), mpBefore }] : [];
    });
    return { kind: 'item', actionName: item.name, element: 'holy', caster: shown, targets, message: item.escapes ? 'The Force slips away to safety!' : message, after: [] };
  }

  /** Every square where using this skill would do something, for whoever points with the mouse. */
  usefulAims(skillId: string): GridCoord[] {
    const lock = this.getLockOnTargets(skillId);
    const skill = this.skillRegistry.get(skillId);
    const active = this.getActiveUnit();
    if (!skill || !lock.length || skill.effects.includes('teleport') || skill.effects.includes('revive')) return lock;
    return getSkillAimTiles(active, skill, this.map.cols, this.map.rows).filter((aim) =>
      getSkillAffectedTiles(active, aim, skill, this.map.cols, this.map.rows).some((p) => {
        const [who, ground] = [this.getUnitAt(p.col, p.row), this.getTileAt(p.col, p.row)];
        return (who && this.worksOn(skill, active, who))
          || (changesGround(skill) && ground && applyElementToTile(ground, skill.element, this.tileRegistry).currentTileId !== ground.currentTileId);
      }));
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
    const aims = getSkillAimTiles(origin, skill, this.map.cols, this.map.rows).sort(nearest);
    if (skill.effects.includes('teleport')) return aims.filter((p) => !this.getUnitAt(p.col, p.row) && holds(this.getTileDefAt(p.col, p.row), active.movementClass)).reverse();
    if (skill.effects.includes('revive')) return aims.filter((p) => this.fallenOn(active, [p]).length);
    const found = new Map<string, { aim: GridCoord; score: number }>();
    for (const aim of aims) {
      const affected = getSkillAffectedTiles(origin, aim, skill, this.map.cols, this.map.rows);
      let hits = affected
        .map((p) => this.getUnitAt(p.col, p.row))
        .filter((u): u is BattleUnitState => Boolean(u))
        .filter((u) => this.worksOn(skill, active, u));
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
    // A spell that hurts needs someone to hurt. Water alone is not a target for it.
    if (!changesGround(skill) || (harms(skill) && !onUnits.length)) return onUnits;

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

  /** The ground went back to what it was: said once for each kind. */
  private tellGround(was: readonly RuntimeTile[], back: readonly GridCoord[]) {
    const kinds = new Map<string, GridCoord[]>();
    for (const p of back) {
      const from = this.tileRegistry.get(getRuntimeTileAt(was, this.map.cols, p.col, p.row)?.currentTileId ?? '');
      const to = this.getTileDefAt(p.col, p.row);
      if (!from || !to) continue;
      const text = /\bice\b/i.test(from.name) && to.revertHazard === 'swept' ? 'The ice melts!' : `The ${from.name.toLowerCase()} turns back into ${to.name.toLowerCase()}!`;
      kinds.set(text, [...(kinds.get(text) ?? []), { col: p.col, row: p.row }]);
    }
    for (const [text, squares] of kinds) {
      this.news.push({ ...squares[0], text, squares });
      this.pushLog(text);
    }
  }

  /** Squares under a cloud. */
  isUnder(cloud: Cloud, at: GridCoord) {
    return manhattan(cloud, at) <= cloud.size;
  }

  /** Poison and fire hurt first, before they do anything. */
  private openTurn(unit: BattleUnitState, rng: RngFn) {
    unit.conditions = unit.conditions.filter((c) => c.id !== 'shelled');
    // A curse hurts, but it never kills.
    const curse = Math.min(unit.hp - 1, Math.round((unit.stats.hp * (unit.charms?.hurts ?? 0)) / 100));
    if (curse > 0) {
      unit.hp -= curse;
      this.tell(unit, `${unit.name} loses ${curse} health to a curse.`);
    }
    const poison = unit.conditions.find((c) => c.id === 'poisoned' || c.id === 'plagued');
    const fire = conditionOf(unit, 'burning');
    const harm = (poison ? poisonHarm(unit.stats.hp, poison.stage ?? 0, unit.isBoss) : 0) + (fire ? soften(unit, fire.power ?? 1, 'fire') : 0);
    if (harm) {
      const before = unit.hp;
      unit.hp = Math.max(0, unit.hp - harm);
      this.tell(unit, `${unit.name} loses ${before - unit.hp} health to ${poison && fire ? 'poison and fire' : poison ? 'poison' : 'the flames'}.`);
      const maker = this.getUnit((poison ?? fire)?.by ?? '');
      this.applyKoIfNeeded(unit);
      if (!unit.alive) {
        if (unit.faction === 'enemy') this.payFor(unit, maker, before, rng);
        return;
      }
      unit.conditions = unit.conditions.filter((c) => c.id !== 'asleep').map((c) => (c.id === poison?.id ? { ...c, stage: (c.stage ?? 0) + 1 } : c));
    }
  }

  /** Their turn is over: sickness spreads, and what is on them wears off a little. */
  private closeTurn(unit: BattleUnitState, rng: RngFn) {
    if (!unit.alive) return;
    const cloud = this.clouds.find((c) => c.side !== unit.faction && this.isUnder(c, unit));
    const poison = unit.conditions.find((c) => c.id === 'plagued');
    if (poison) {
      for (const u of this.units) {
        if (!u.alive || u.faction !== unit.faction || manhattan(u, unit) !== 1 || has(u, 'plagued')) continue;
        if (this.afflict(u, { id: 'plagued' }, this.getUnit(poison.by ?? '') ?? unit, rng)) this.tell(u, `The plague spreads to ${u.name}!`);
      }
    }
    unit.conditions = afterTurn(unit.conditions);
    if (cloud && !isPoisoned(unit) && this.afflict(unit, { id: 'poisoned' }, this.getUnit(cloud.by) ?? unit, rng, { fresh: false })) this.tell(unit, `${unit.name} breathes in the poison!`);
  }

  /** Someone fell on their own turn. Whoever caused it earns it, and the gold is never lost. */
  private payFor(unit: BattleUnitState, maker: BattleUnitState | undefined, dealt: number, rng: RngFn) {
    if (maker?.alive && maker.faction === 'player') {
      for (const line of this.reward(maker, [{ unit, dealt }], 0, rng)) this.news.push({ col: maker.col, row: maker.row, text: line });
      return;
    }
    this.goldFound += unit.gold;
    const found = [...(unit.gold ? [`${unit.gold} gold`] : []), ...unit.dropped.map((i) => i.name)];
    if (found.length) this.tell(unit, `Found ${found.join(' and ')}.`);
  }

  endActiveTurn(rng: RngFn = Math.random): { revertedCount: number; newTurn: boolean } {
    let revertedCount = 0;
    const turnBefore = this.turnNumber;
    const done = () => ({ revertedCount, newTurn: this.turnNumber !== turnBefore });
    this.checkOutcome();
    if (this.outcome !== 'ongoing') { this.turnOrigin = null; this.hasMovedThisTurn = false; return done(); }
    this.closeTurn(this.getActiveUnit(), rng);

    // Whoever is asleep or frozen is passed over.
    for (let tries = 0; tries < 200; tries++) {
      this.turnOrigin = null;
      this.hasMovedThisTurn = false;
      this.checkOutcome();
      if (this.outcome !== 'ongoing') return done();

      if (this.roundQueue.filter((id) => this.getUnit(id)?.alive).length === 0) {
        // Full round completed -> tick temporary terrain & refresh hazard rules
        this.turnNumber += 1;
        const was = this.runtimeTiles;
        const tick = tickDynamicTiles(this.runtimeTiles, this.tileRegistry);
        this.runtimeTiles = tick.nextTiles;
        this.tellGround(was, tick.reverted);
        revertedCount += tick.reverted.length;

        // Nobody earns experience for ground that gave way by itself, but the gold is still there.
        for (const unit of this.dropWhoever(tick.reverted)) if (unit.faction === 'enemy') this.payFor(unit, undefined, 0, rng);
        this.clouds = this.clouds.flatMap((c) => {
          if (c.left <= 1) return [];
          const [dc, dr] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rng() * 4) % 4];
          const next = this.inside(c.col + dc, c.row + dr) ? { col: c.col + dc, row: c.row + dr } : {};
          return [{ ...c, ...next, left: c.left - 1 }];
        });

        this.checkOutcome();
        this.refillRoundQueue();
        if (this.outcome !== 'ongoing') return done();
      }

      const next = this.getUnit(this.roundQueue.shift() ?? '');
      if (!next?.alive) continue;
      this.activeUnitId = next.id;
      this.turnOrigin = { unitId: next.id, col: next.col, row: next.row };
      this.openTurn(next, rng);
      if (!next.alive) continue;
      const held = heldBy(next);
      if (!held) {
        next.spared = false;
        return done();
      }
      next.spared = held.id === 'stunned';
      this.tell(next, `${next.name} is ${CONDITIONS[held.id].name.toLowerCase()}.`);
      this.closeTurn(next, rng);
    }
    return done();
  }

  private findNearestDryTile(col: number, row: number, mv: MovementClass): GridCoord | null {
    for (let radius = 1; radius <= 4; radius++) {
      for (let r = row - radius; r <= row + radius; r++) {
        for (let c = col - radius; c <= col + radius; c++) {
          if (c < 0 || r < 0 || c >= this.map.cols || r >= this.map.rows) continue;
          const def = this.getTileDefAt(c, r);
          if (!def || getTileMovementCost(def, mv) === null) continue;
          if (!this.getUnitAt(c, r)) return { col: c, row: r };
        }
      }
    }
    return null;
  }

  /** Runs away in fear, or stumbles around and hits whoever is closest. */
  private loseControl(unit: BattleUnitState, rng: RngFn) {
    const here = { col: unit.col, row: unit.row };
    const spots = [here, ...[...this.getReachableForActive().keys()].map((k) => ({ col: Number(k.split(',')[0]), row: Number(k.split(',')[1]) })).filter((p) => !this.getUnitAt(p.col, p.row))];
    const terror = conditionOf(unit, 'afraid');
    const from = this.getUnit(terror?.by ?? '') ?? unit;
    const to = terror ? spots.reduce((best, p) => (manhattan(p, from) > manhattan(best, from) ? p : best)) : spots[Math.floor(rng() * spots.length) % spots.length];
    const movePath = this.getPathForActive(to.col, to.row);
    [unit.col, unit.row] = [to.col, to.row];
    const near = terror ? undefined : this.units
      .filter((u) => u.alive && u !== unit && manhattan(u, unit) >= unit.weaponRange[0] && manhattan(u, unit) <= unit.weaponRange[1])
      .sort((a, b) => manhattan(a, unit) - manhattan(b, unit))[0];
    const message = terror ? 'Runs away!' : 'Confused';
    if (!near) this.pushLog(`${unit.name} ${terror ? 'runs away in fear' : 'stumbles around'}.`);
    return { movePath, message, cutscene: near ? (this.performBasicAttack(near.id, rng) ?? undefined) : undefined };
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
    if (has(unit, 'afraid') || has(unit, 'confused')) return this.loseControl(unit, rng);
    const decision = decideEnemyAction(
      unit,
      this.units,
      this.map,
      this.runtimeTiles,
      this.tileRegistry,
      this.skillRegistry,
      this.aiProfiles,
      rng(),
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
