import type { Skill } from '../schemas/gameSchemas';
import type { GridCoord } from './pathfinding';

export function manhattan(a: GridCoord, b: GridCoord): number {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

export function getWeaponTargetTiles(
  origin: GridCoord,
  weaponRange: readonly [number, number],
  cols: number,
  rows: number,
): GridCoord[] {
  const [minR, maxR] = weaponRange;
  const out: GridCoord[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dist = manhattan(origin, { col: c, row: r });
      if (dist >= minR && dist <= maxR) {
        out.push({ col: c, row: r });
      }
    }
  }
  return out;
}

export function getSkillAimTiles(
  origin: GridCoord,
  skill: Skill,
  cols: number,
  rows: number,
): GridCoord[] {
  const [minR, maxR] = skill.range;
  const out: GridCoord[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (skill.shape === 'line' || skill.shape === 'cone' || skill.shape === 'arc') {
        // Cardinal rays for bolts/charges/cones
        const sameRow = r === origin.row;
        const sameCol = c === origin.col;
        const dist = manhattan(origin, { col: c, row: r });
        if ((sameRow || sameCol) && dist >= minR && dist <= maxR) {
          out.push({ col: c, row: r });
        }
      } else {
        const dist = manhattan(origin, { col: c, row: r });
        if (dist >= minR && dist <= maxR) {
          out.push({ col: c, row: r });
        }
      }
    }
  }
  return out;
}

export function getSkillAffectedTiles(
  origin: GridCoord,
  aim: GridCoord,
  skill: Skill,
  cols: number,
  rows: number,
): GridCoord[] {
  const inBounds = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows;

  if (skill.shape === 'single' || skill.shape === 'tile') {
    return inBounds(aim.col, aim.row) ? [{ col: aim.col, row: aim.row }] : [];
  }

  if (skill.shape === 'all') return Array.from({ length: cols * rows }, (_, i) => ({ col: i % cols, row: Math.floor(i / cols) }));
  if (skill.shape === 'adjacent') {
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([c, r]) => ({ col: origin.col + c, row: origin.row + r })).filter((p) => inBounds(p.col, p.row));
  }

  if (skill.shape === 'diamond') {
    const out: GridCoord[] = [];
    const wide = skill.size ?? 1;
    for (let dr = -wide; dr <= wide; dr++) {
      for (let dc = -wide; dc <= wide; dc++) {
        if (Math.abs(dr) + Math.abs(dc) <= wide && inBounds(aim.col + dc, aim.row + dr)) {
          out.push({ col: aim.col + dc, row: aim.row + dr });
        }
      }
    }
    return out;
  }

  // Cardinal unit vector for line & cone
  const dCol = aim.col - origin.col;
  const dRow = aim.row - origin.row;
  const stepC = Math.abs(dCol) >= Math.abs(dRow) ? Math.sign(dCol) : 0;
  const stepR = Math.abs(dRow) > Math.abs(dCol) ? Math.sign(dRow) : 0;
  if (stepC === 0 && stepR === 0) return [];

  if (skill.shape === 'line') {
    const out: GridCoord[] = [];
    for (let dist = 1; dist <= skill.range[1]; dist++) {
      const nc = origin.col + stepC * dist;
      const nr = origin.row + stepR * dist;
      if (!inBounds(nc, nr)) break;
      out.push({ col: nc, row: nr });
    }
    return out;
  }

  if (skill.shape === 'arc') {
    return [0, -1, 1].map((s) => ({ col: origin.col + stepC + stepR * s, row: origin.row + stepR + stepC * s })).filter((p) => inBounds(p.col, p.row));
  }

  // Expanding cone
  const perpC = stepR;
  const perpR = stepC;
  const out: GridCoord[] = [];
  for (let depth = 1; depth <= (skill.size ?? 3); depth++) {
    const spread = depth - 1;
    for (let s = -spread; s <= spread; s++) {
      const nc = origin.col + stepC * depth + perpC * s;
      const nr = origin.row + stepR * depth + perpR * s;
      if (inBounds(nc, nr)) out.push({ col: nc, row: nr });
    }
  }
  return out;
}
