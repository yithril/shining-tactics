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
const CHARGE_IN: Pick<AIProfileDef, 'aggression' | 'healThresholdPct' | 'guardRadius' | 'stays'> = {
  aggression: 100,
  healThresholdPct: 0,
  guardRadius: 0,
};

/** How far away a hero can be and still draw this enemy in. */
export function noticeDistance(aggression: number): number {
  return aggression >= 75 ? Infinity : 3 + Math.round(aggression / 10);
}

/** Decides an enemy's turn from the sliders on its behaviour. */
export function decideEnemyAction(
  unit: BattleUnitState,
  units: readonly BattleUnitState[],
  map: BattleMap,
  runtimeTiles: readonly RuntimeTile[],
  tileRegistry: ReadonlyMap<string, TileDef>,
  skillMap: ReadonlyMap<string, Skill>,
  profiles: readonly AIProfileDef[] = [],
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

  // Heals friends who have dropped below the slider
  const healSkill = unit.skills.flatMap((id) => skillMap.get(id) ?? []).filter((k) => k.effects.includes('heal') && canPay(k, unit)).sort((a, b) => b.power - a.power)[0];
  if (ai.healThresholdPct > 0 && healSkill) {
    const wounded = aliveAllies
      .filter((a) => a.hp < a.stats.hp * (ai.healThresholdPct / 100))
      .sort((a, b) => a.hp / a.stats.hp - b.hp / b.stats.hp)[0];

    if (wounded) {
      for (const pos of candidates) {
        const d = manhattan(pos, { col: wounded.col, row: wounded.row });
        if (d >= healSkill.range[0] && d <= healSkill.range[1]) {
          return {
            kind: 'skill',
            moveTo: pos,
            skillId: healSkill.id,
            aim: { col: wounded.col, row: wounded.row },
          };
        }
      }
    }
  }

  // A guard waits until a hero comes close
  if (!ai.stays && ai.guardRadius > 0) {
    if (Math.min(...alivePlayers.map((p) => manhattan(unit, p))) > ai.guardRadius + 1) {
      return { kind: 'stay', moveTo: { col: unit.col, row: unit.row } };
    }
  }

  // Someone who made them furious comes before everyone else.
  const rival = alivePlayers.find((p) => p.id === conditionOf(unit, 'taunted')?.by);

  // Otherwise try to attack any player in weaponRange from any reachable tile
  const [minW, maxW] = unit.weaponRange;
  let bestAttack: { pos: GridCoord; target: BattleUnitState; distToTarget: number } | null = null;
  for (const pos of candidates) {
    for (const player of alivePlayers) {
      const dist = manhattan(pos, { col: player.col, row: player.row });
      if (dist >= minW && dist <= maxW) {
        // Prefer attacking lowest HP target (classic Genesis feel)
        if (
          !bestAttack ||
          (player === rival && bestAttack.target !== rival) ||
          (bestAttack.target !== rival || player === rival) && (
          player.hp < bestAttack.target.hp ||
          (player.hp === bestAttack.target.hp && dist < bestAttack.distToTarget))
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

  const nearest = Math.min(...alivePlayers.map((p) => manhattan(unit, p)));
  if (nearest > noticeDistance(ai.aggression)) {
    return { kind: 'stay', moveTo: { col: unit.col, row: unit.row } };
  }

  // Move closer to nearest player
  let bestMove: GridCoord = { col: unit.col, row: unit.row };
  let bestDist = Infinity;
  for (const pos of candidates) {
    for (const player of rival ? [rival] : alivePlayers) {
      const dist = manhattan(pos, { col: player.col, row: player.row });
      if (dist < bestDist) {
        bestDist = dist;
        bestMove = pos;
      }
    }
  }

  return { kind: 'stay', moveTo: bestMove };
}
