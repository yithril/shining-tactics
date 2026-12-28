/** Simple checks on finished pictures, so obvious misses can be made again without anyone looking. */

/** How alike the left and right halves of the head and shoulders are, 0 to 1. Someone facing straight on scores high. */
export function evenness(px: Uint8ClampedArray, w: number, h: number): number {
  const solid = (x: number, y: number) => x >= 0 && x < w && px[(y * w + x) * 4 + 3] >= 128;
  let [top, bottom] = [h, -1];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { top = Math.min(top, y); bottom = y; }
  if (bottom < 0) return 0;
  const end = top + Math.round((bottom - top) * 0.5);
  let [left, right] = [w, 0];
  for (let y = top; y <= end; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { left = Math.min(left, x); right = Math.max(right, x); }
  let best = 0;
  for (let twice = left + right - 8; twice <= left + right + 8; twice++) {
    let [same, all] = [0, 0];
    for (let y = top; y <= end; y++) for (let x = left; x <= right; x++) {
      const other = twice - x;
      const [a, b] = [solid(x, y), solid(other, y)];
      if (!a && !b) continue;
      all++;
      if (!a || !b) continue;
      const [i, j] = [(y * w + x) * 4, (y * w + other) * 4];
      const apart = Math.abs(px[i] - px[j]) + Math.abs(px[i + 1] - px[j + 1]) + Math.abs(px[i + 2] - px[j + 2]);
      same += 1 - Math.min(1, apart / 300);
    }
    if (all) best = Math.max(best, same / all);
  }
  return best;
}

/** Whether the three side views on a walking sheet all face the same way. `slack` lets through round things that look the same both ways. */
export function sidesAgree(px: Uint8ClampedArray, cell: number, slack = 0): boolean {
  const w = cell * 3;
  const at = (n: number, x: number, y: number) => ((cell + y) * w + n * cell + x) * 4;
  const alike = (n: number, mirrored: boolean) => {
    let best = 0;
    for (let shift = -8; shift <= 8; shift++) {
      let score = 0;
      for (let y = 0; y < cell * 0.6; y++) for (let x = 0; x < cell; x++) {
        const other = (mirrored ? cell - 1 - x : x) + shift;
        if (other < 0 || other >= cell) continue;
        const [i, j] = [at(1, x, y), at(n, other, y)];
        if (px[i + 3] < 128 || px[j + 3] < 128) continue;
        score += 1 - Math.min(1, (Math.abs(px[i] - px[j]) + Math.abs(px[i + 1] - px[j + 1]) + Math.abs(px[i + 2] - px[j + 2])) / 300);
      }
      best = Math.max(best, score);
    }
    return best;
  };
  return [0, 2].every((n) => alike(n, false) >= alike(n, true) * (1 - slack));
}
