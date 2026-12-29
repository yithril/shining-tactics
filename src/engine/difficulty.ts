import type { GameData } from '../data';
import { getTileMovementCost } from './tiles';
import type { BattleMap } from '../schemas/gameSchemas';
import { BattleEngine, type BattleUnitState } from './battleEngine';
import type { RngFn } from './combat';
import { createInitialEconomyState } from './economy';
import { buildForce, toCandidates, type Fighter } from './force';
import { addGains, growthOf, NO_GAINS } from './growth';
import { canPay, usualGains } from './kit';
import { tileKey } from './pathfinding';
import { createInitialRoster } from './roster';
import { getSkillAffectedTiles, manhattan } from './targeting';

export interface PlayedOnce { won: boolean; rounds: number; fell: string[]; harm: Record<string, number> }
export interface HowHard { played: number; won: number; fallsMost: { id: string; times: number } | null; harmsMost: string | null; tooLong: number }
type Data = Omit<GameData, 'gameStyle'>;

/** Longer than this and nobody is getting anywhere. */
const MOST_ROUNDS = 40;

/** The heroes as they would be at a level: what they usually gain, and the gear they start with. */
export function heroesAt(data: Data, ids: readonly string[], level: number): Fighter[] {
  const heroes = data.characters.filter((c) => c.faction === 'player' && ids.includes(c.id));
  const roster = createInitialRoster(toCandidates(data.characters));
  const progress = Object.fromEntries(heroes.map((c) => {
    const growth = growthOf(c.disciplines, data.disciplines);
    const up = Math.max(0, level - c.level);
    const gained = c.kit ? usualGains(c.kit, up) : Object.fromEntries(Object.entries(growth).map(([k, [a, b]]) => [k, Math.round((up * (a + b)) / 2)])) as unknown as typeof NO_GAINS;
    return [c.id, { level: Math.max(level, c.level), exp: 0, gains: addGains(NO_GAINS, gained) }];
  }));
  return buildForce(data.characters, { ...roster, activeIds: heroes.map((c) => c.id), progress }, createInitialEconomyState(data.items, heroes), data.items);
}

/** Walking distance to the closest foe from every square, over ground this hero can cross. */
function distances(e: BattleEngine, u: BattleUnitState, foes: readonly BattleUnitState[]): Map<string, number> {
  const far = new Map(foes.map((f) => [tileKey(f.col, f.row), 0]));
  const todo = foes.map((f) => ({ col: f.col, row: f.row }));
  for (let at = todo.shift(); at; at = todo.shift()) {
    const d = far.get(tileKey(at.col, at.row))!;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [col, row] = [at.col + dc, at.row + dr];
      if (col < 0 || row < 0 || col >= e.map.cols || row >= e.map.rows) continue;
      const tile = e.getTileDefAt(col, row);
      const cost = tile && getTileMovementCost(tile, u.movementClass);
      if (cost == null || far.has(tileKey(col, row))) continue;
      far.set(tileKey(col, row), d + 1);
      todo.push({ col, row });
    }
  }
  return far;
}

/** One hero's turn, played sensibly but not cleverly. */
function heroTurn(e: BattleEngine, rng: RngFn) {
  const u = e.getActiveUnit();
  const home = { col: u.col, row: u.row };
  const foes = e.units.filter((x) => x.alive && x.faction !== u.faction);
  if (!foes.length) return;
  if (e.isClimbingOut()) {
    const way = e.wayOut();
    [u.col, u.row] = [way[way.length - 1].col, way[way.length - 1].row];
    return;
  }
  if (u.hp < u.stats.hp * 0.35 && e.performHerb()) return;
  const spots = [...new Set([tileKey(home.col, home.row), ...e.getReachableForActive().keys()])].map((k) => k.split(',').map(Number));
  const skills = u.skills.flatMap((id) => e.skillRegistry.get(id) ?? [])
    .filter((k) => canPay(k, u) && (k.effects.includes('heal') || (k.power > 0 && !k.effects.includes('egress'))));
  const goal = e.map.win.kind === 'target' ? e.map.win.characterId : undefined;
  const worth = (f: BattleUnitState, harm: number) => Math.min(harm, f.hp) + (harm >= f.hp ? 12 : 0) + (f.characterId === goal ? 4 : 0);
  const blow = (f: BattleUnitState, extra = 0) => Math.max(1, u.stats.att + extra - Math.floor(f.stats.def * 0.6));
  let best: { score: number; col: number; row: number; run: () => void } | null = null;
  const offer = (score: number, col: number, row: number, run: () => void) => { if (!best || score > best.score) best = { score, col, row, run }; };
  for (const [col, row] of spots) {
    u.col = col;
    u.row = row;
    // Standing where fewer foes can strike back is a little better.
    const danger = foes.filter((f) => manhattan(f, u) <= f.weaponRange[1]).length * (u.isLeader ? 2 : 0.5);
    for (const f of foes) {
      const d = manhattan(f, u);
      if (d >= u.weaponRange[0] && d <= u.weaponRange[1]) offer(worth(f, blow(f)) - danger, col, row, () => e.performBasicAttack(f.id, rng));
    }
    for (const k of skills) {
      const reach = k.range[1] + (k.size ?? (k.shape === 'cone' ? 3 : 1));
      if (!k.effects.includes('heal') && !foes.some((f) => manhattan(f, u) <= reach)) continue;
      for (const aim of e.getLockOnTargets(k.id).slice(0, 6)) {
        const run = () => e.performSkill(k.id, aim.col, aim.row, rng);
        const hit = getSkillAffectedTiles(u, aim, k, e.map.cols, e.map.rows).flatMap((p) => e.getUnitAt(p.col, p.row) ?? []);
        if (k.effects.includes('heal')) {
          const friend = e.getUnitAt(aim.col, aim.row);
          if (friend && friend.hp < friend.stats.hp * 0.5) offer(Math.min(k.power, friend.stats.hp - friend.hp) + 6 - danger, col, row, run);
        } else {
          const struck = hit.filter((x) => x.faction !== u.faction).slice(0, k.effects.includes('dash_move') ? 1 : undefined);
          if (struck.length) offer(struck.reduce((n, f) => n + worth(f, k.effects.includes('dash_move') ? blow(f, k.power) : k.power), 0) - 1 - danger, col, row, run);
        }
      }
    }
  }
  [u.col, u.row] = [home.col, home.row];
  const chosen = best as { col: number; row: number; run: () => void } | null;
  if (chosen) {
    [u.col, u.row] = [chosen.col, chosen.row];
    chosen.run();
    return;
  }
  // Nobody in reach: walk closer, with the leader behind the others.
  const far = distances(e, u, foes);
  const at = (x: { col: number; row: number }) => far.get(tileKey(x.col, x.row)) ?? Infinity;
  const friends = e.units.filter((x) => x.alive && x.faction === u.faction && x !== u).map(at);
  const limit = u.isLeader && friends.length ? Math.min(...friends) + 1 : 0;
  const next = spots.map(([col, row]) => ({ col, row })).filter((x) => at(x) >= limit).sort((a, b) => at(a) - at(b))[0];
  if (next && at(next) < at(home)) [u.col, u.row] = [next.col, next.row];
}

/** Plays the whole battle once, without showing it. */
export function playOnce(data: Data, map: BattleMap, force: readonly Fighter[], rng: RngFn = Math.random): PlayedOnce {
  const e = new BattleEngine(map, data.tiles, data.characters, data.disciplines, data.comboTitles, data.skills, false, force, data.aiProfiles, data.items, data.settings.freeHerbs);
  e.rollInitiative(rng);
  const heroes = e.units.filter((u) => u.faction === 'player');
  const health = () => heroes.reduce((n, u) => n + u.hp, 0);
  const harm: Record<string, number> = {};
  // Foes that a scene brings in on a later round count too.
  const arrive = () => {
    for (const l of data.storyLinks) {
      if (l.mapId === map.id && l.when === 'turn' && l.turn === e.turnNumber) for (const s of l.steps) if (s.do === 'foe') e.addFoe(s.characterId, s.col, s.row);
    }
  };
  arrive();
  while (e.outcome === 'ongoing' && e.turnNumber <= MOST_ROUNDS) {
    const u = e.getActiveUnit();
    if (u.faction === 'player') heroTurn(e, rng);
    else {
      const was = health();
      e.stepEnemyAI(rng);
      harm[u.characterId] = (harm[u.characterId] ?? 0) + Math.max(0, was - health());
    }
    if (e.endActiveTurn().newTurn) arrive();
  }
  return { won: e.outcome === 'victory', rounds: e.turnNumber, fell: heroes.filter((u) => !u.alive).map((u) => u.characterId), harm };
}

export function sumUp(games: readonly PlayedOnce[]): HowHard {
  const count = (list: Array<[string, number]>) => {
    const by = new Map<string, number>();
    for (const [id, n] of list) by.set(id, (by.get(id) ?? 0) + n);
    return [...by].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0];
  };
  const falls = count(games.flatMap((g) => g.fell.map((id): [string, number] => [id, 1])));
  return {
    played: games.length,
    won: games.filter((g) => g.won).length,
    tooLong: games.filter((g) => g.rounds > MOST_ROUNDS).length,
    fallsMost: falls ? { id: falls[0], times: falls[1] } : null,
    harmsMost: count(games.flatMap((g) => Object.entries(g.harm)))?.[0] ?? null,
  };
}

export function verdict({ won, played }: Pick<HowHard, 'won' | 'played'>): string {
  const share = won / played;
  if (share >= 0.95) return 'Easy';
  if (share >= 0.55) return 'About right';
  if (share >= 0.25) return 'Hard';
  return won ? 'Very hard' : 'Too hard';
}
