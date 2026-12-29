import type { AIProfileDef, BattleMap, Skill, TileDef } from '../schemas/gameSchemas';
import type { BattleUnitState } from './battleEngine';
import { canPay } from './kit';
import { conditionOf, has, sideOf, statsNow } from './conditions';
import { getReachableTiles, tileKey, type GridCoord } from './pathfinding';
import { manhattan } from './targeting';
import type { RuntimeTile } from './tiles';

export type EnemyAIDecision =
  | { kind: 'stay'; moveTo: GridCoord }
  | { kind: 'attack'; moveTo: GridCoord; targetId: string }
  | { kind: 'skill'; moveTo: GridCoord; skillId: string; aim: GridCoord };

/** Used when an enemy has no behaviour of its own. */
const CHARGE_IN: Pick<AIProfileDef, 'aggression' | 'healThresholdPct' | 'guardRadius' | 'stays' | 'goesFor' | 'leaderPull' | 'joinsAfter'> = {
  aggression: 100,
  healThresholdPct: 0,
  guardRadius: 0,
};

/** How far away a hero can be and still draw this enemy in. */
export function noticeDistance(aggression: number): number {
  return aggression >= 75 ? Infinity : 3 + Math.round(aggression / 10);
}

/** The leader counts as close by from this many squares. */
const LEADER_NEAR = 3;

/** How many steps a healer keeps behind the friend in front. */
const BEHIND = 2;

/** Whom each behaviour likes best. The lowest number wins. */
const LIKES: Record<NonNullable<AIProfileDef['goesFor']>, (p: BattleUnitState, away: number, skills: ReadonlyMap<string, Skill>) => number> = {
  weakest: (p) => p.hp,
  closest: (_p, away) => away,
  healer: (p, _away, skills) => (p.skills.some((id) => skills.get(id)?.effects.includes('heal')) ? 0 : 1000) + p.hp,
  toughest: (p) => { const n = statsNow(p); return -(n.att + n.def); },
  leader: (p) => (p.isLeader ? 0 : 1000) + p.hp,
};

/** Shares strategies out at random, so nobody gets the same one twice before all are used. */
export function dealOut(from: readonly string[], count: number, rng: () => number): string[] {
  const out: string[] = [];
  let left: string[] = [];
  while (from.length && out.length < count) {
    if (!left.length) left = [...from];
    out.push(...left.splice(Math.floor(rng() * left.length), 1));
  }
  return out;
}

/** Decides an enemy's turn from its behaviour. `luck`, 0 to 1, decides whether a leader close by draws it. */
export function decideEnemyAction(
  unit: BattleUnitState,
  units: readonly BattleUnitState[],
  map: BattleMap,
  runtimeTiles: readonly RuntimeTile[],
  tileRegistry: ReadonlyMap<string, TileDef>,
  skillMap: ReadonlyMap<string, Skill>,
  profiles: readonly AIProfileDef[] = [],
  luck = 1,
): EnemyAIDecision {
  const ai = profiles.find((p) => p.id === unit.aiProfile) ?? CHARGE_IN;
  const side = sideOf(unit);
  // Whoever has vanished cannot be picked out.
  const alivePlayers = units.filter((u) => u.alive && u !== unit && sideOf(u) !== side && !has(u, 'vanished'));
  const aliveAllies = units.filter((u) => u.alive && sideOf(u) === side);
  const mov = statsNow(unit).mov;

  if (alivePlayers.length === 0) {
    return { kind: 'stay', moveTo: { col: unit.col, row: unit.row } };
  }

  const occupants = units
    .filter((u) => u.alive)
    .map((u) => ({ col: u.col, row: u.row, faction: sideOf(u), id: u.id }));

  const canMove = !ai.stays;
  const reachable = canMove
    ? getReachableTiles(
        map.cols,
        map.rows,
        runtimeTiles,
        tileRegistry,
        { col: unit.col, row: unit.row },
        mov,
        unit.movementClass,
        occupants,
        unit.id,
        side,
      )
    : new Map([[tileKey(unit.col, unit.row), 0]]);

  // Ensure current tile is always an option
  reachable.set(tileKey(unit.col, unit.row), mov);

  const candidates: GridCoord[] = Array.from(reachable.keys()).map((k) => {
    const [c, r] = k.split(',').map(Number);
    return { col: c, row: r };
  });

  /** The square to walk to on the way to one of these. Counted along the way there, not across water. `gap` is how far behind to stay. */
  const toward = (goals: readonly BattleUnitState[], gap = 0): GridCoord => {
    let best: GridCoord = { col: unit.col, row: unit.row };
    let bestDist = Infinity;
    for (const goal of goals) {
      const steps = getReachableTiles(map.cols, map.rows, runtimeTiles, tileRegistry, { col: goal.col, row: goal.row }, 999, unit.movementClass, [], unit.id, side);
      for (const pos of candidates) {
        const dist = Math.abs((steps.get(tileKey(pos.col, pos.row)) ?? 1000 + manhattan(pos, goal)) - gap);
        if (dist < bestDist) [best, bestDist] = [pos, dist];
      }
    }
    return best;
  };

  // Heals friends who have dropped below the slider
  const heals = ai.healThresholdPct > 0 ? unit.skills.flatMap((id) => skillMap.get(id) ?? []).filter((k) => k.effects.includes('heal')) : [];
  const healSkill = heals.filter((k) => canPay(k, unit)).sort((a, b) => b.power - a.power)[0];
  if (healSkill) {
    // The worst off who can be reached this turn. When nobody can, sets off toward the worst off.
    const wounded = aliveAllies
      .filter((a) => a.hp < a.stats.hp * (ai.healThresholdPct / 100))
      .sort((a, b) => a.hp / a.stats.hp - b.hp / b.stats.hp);
    for (const { col, row } of wounded) {
      const moveTo = candidates.find((pos) => manhattan(pos, { col, row }) >= healSkill.range[0] && manhattan(pos, { col, row }) <= healSkill.range[1]);
      if (moveTo) return { kind: 'skill', moveTo, skillId: healSkill.id, aim: { col, row } };
    }
    if (wounded.length && canMove) return { kind: 'stay', moveTo: toward([wounded[0]]) };
  }

  const roused = Boolean(ai.joinsAfter) && (Boolean(unit.hurtOnce) || units.filter((u) => !u.alive && sideOf(u) === side).length >= ai.joinsAfter!);

  // A guard waits until a hero comes close, or until it has seen enough
  if (!ai.stays && ai.guardRadius > 0 && !roused) {
    if (Math.min(...alivePlayers.map((p) => manhattan(unit, p))) > ai.guardRadius + 1) {
      return { kind: 'stay', moveTo: { col: unit.col, row: unit.row } };
    }
  }

  // Someone who made them furious comes before everyone else.
  const rival = alivePlayers.find((p) => p.id === conditionOf(unit, 'taunted')?.by)
    // A leader who comes too close is hard to resist.
    ?? (luck * 100 < (ai.leaderPull ?? 0) ? alivePlayers.find((p) => p.isLeader && manhattan(unit, p) <= LEADER_NEAR) : undefined);
  // Someone who can still heal stays with their friends, and only hits a hero who is right there. Out of magic, they fight.
  const friends = aliveAllies.filter((a) => a !== unit);
  const keepsBack = Boolean(healSkill) && canMove && friends.length > 0 && !has(unit, 'taunted');
  const outOfMagic = heals.length > 0 && !healSkill;
  const likes = (p: BattleUnitState) => LIKES[ai.goesFor ?? 'weakest'](p, manhattan(unit, p), skillMap);

  // Magic that hurts is thrown from as far away as it reaches, at whoever they like best.
  const bolts = unit.skills.flatMap((id) => skillMap.get(id) ?? []).filter((k) => k.effects.includes('damage') && k.power > 0 && !k.blow && canPay(k, unit)).sort((a, b) => b.power - a.power);
  if (bolts.length && !keepsBack) {
    const prey = [...alivePlayers].sort((a, b) => Number(b === rival) - Number(a === rival) || likes(a) - likes(b));
    /** How far the closest hero is from a square. */
    const room = (pos: GridCoord) => Math.min(...alivePlayers.map((p) => manhattan(pos, p)));
    for (const target of prey) {
      for (const k of bolts) {
        const from = candidates.filter((pos) => manhattan(pos, target) >= k.range[0] && manhattan(pos, target) <= k.range[1]);
        if (from.length) return { kind: 'skill', moveTo: from.reduce((a, b) => (room(b) > room(a) ? b : a)), skillId: k.id, aim: { col: target.col, row: target.row } };
      }
    }
  }

  // Otherwise try to attack any player in weaponRange from any reachable tile
  const [minW, maxW] = unit.weaponRange;
  let bestAttack: { pos: GridCoord; target: BattleUnitState; distToTarget: number } | null = null;
  for (const pos of keepsBack ? [{ col: unit.col, row: unit.row }] : candidates) {
    for (const player of alivePlayers) {
      const dist = manhattan(pos, { col: player.col, row: player.row });
      if (dist >= minW && dist <= maxW) {
        if (
          !bestAttack ||
          (player === rival && bestAttack.target !== rival) ||
          (bestAttack.target !== rival || player === rival) && (
          likes(player) < likes(bestAttack.target) ||
          // Whoever can reach further than one square keeps their distance.
          (likes(player) === likes(bestAttack.target) && (maxW > 1 ? dist > bestAttack.distToTarget : dist < bestAttack.distToTarget)))
        ) {
          bestAttack = { pos, target: player, distToTarget: dist };
        }
      }
    }
  }

  if (bestAttack) {
    return {
      kind: 'attack',
      moveTo: bestAttack.pos,
      targetId: bestAttack.target.id,
    };
  }

  if (!canMove) {
    return { kind: 'stay', moveTo: { col: unit.col, row: unit.row } };
  }

  if (keepsBack) {
    // Just behind whichever friend is furthest forward.
    const away = (a: BattleUnitState) => Math.min(...alivePlayers.map((p) => manhattan(a, p)));
    return { kind: 'stay', moveTo: toward([friends.reduce((a, b) => (away(b) < away(a) ? b : a))], BEHIND) };
  }

  const nearest = Math.min(...alivePlayers.map((p) => manhattan(unit, p)));
  if (!roused && !outOfMagic && nearest > noticeDistance(ai.aggression)) {
    return { kind: 'stay', moveTo: { col: unit.col, row: unit.row } };
  }

  // Walk toward the one it wants, or else the closest.
  const wanted = rival ?? (ai.goesFor && ai.goesFor !== 'closest' ? [...alivePlayers].sort((a, b) => likes(a) - likes(b))[0] : undefined);
  return { kind: 'stay', moveTo: toward(wanted ? [wanted] : alivePlayers, bolts[0]?.range[1]) };
}
