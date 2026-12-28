/**
 * PixelLab does not always keep figures inside their squares. This finds each whole figure and puts it back in its
 * own square, with every row standing on the same line, so nothing is cut off and nobody bobs between pictures.
 */
interface Blob { pixels: number[]; x0: number; y0: number; x1: number; y1: number }

function blobsIn(px: Uint8ClampedArray, w: number, h: number): Blob[] {
  const seen = new Uint8Array(w * h);
  const found: Blob[] = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || px[start * 4 + 3] < 128) continue;
    const b: Blob = { pixels: [], x0: w, y0: h, x1: 0, y1: 0 };
    const todo = [start];
    seen[start] = 1;
    while (todo.length) {
      const at = todo.pop()!;
      const x = at % w;
      const y = (at - x) / w;
      b.pixels.push(at);
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const [nx, ny] = [x + dx, y + dy];
        const next = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[next] || px[next * 4 + 3] < 128) continue;
        seen[next] = 1;
        todo.push(next);
      }
    }
    found.push(b);
  }
  return found;
}

const isFigure = (b: Blob, cell: number) => b.pixels.length >= cell * cell * 0.04;
const isWhole = (b: Blob, cell: number) => b.x1 - b.x0 < cell * 1.25 && b.y1 - b.y0 < cell * 1.25;

/** How many separate, whole figures are on a sheet. */
export function countFigures(px: Uint8ClampedArray, w: number, h: number, cell: number): number {
  return blobsIn(px, w, h).filter((b) => isFigure(b, cell) && isWhole(b, cell)).length;
}

/** `floor` is the row of pixels, inside a square, that the lowest foot in each row should reach. */
export function tidySheet(px: Uint8ClampedArray, w: number, h: number, cell: number, floor: number): Uint8ClampedArray {
  const cols = w / cell;
  const rows = h / cell;
  const all = blobsIn(px, w, h);
  const big = all.filter((b) => isFigure(b, cell));
  const cellOf = (b: Blob) => [Math.min(cols - 1, Math.floor((b.x0 + b.x1) / 2 / cell)), Math.min(rows - 1, Math.floor((b.y0 + b.y1) / 2 / cell))] as const;
  // Two figures that touch, or two in one square, cannot be told apart safely: leave the sheet as it came.
  const taken = new Set(big.map((b) => cellOf(b).join()));
  if (!big.length || taken.size < big.length || big.some((b) => !isWhole(b, cell))) return px;

  const figures = big.map((b) => ({ ...b, pixels: [...b.pixels], cell: cellOf(b) }));
  for (const small of all) {
    if (big.includes(small)) continue;
    const gap = (f: Blob) => Math.max(0, f.x0 - small.x1, small.x0 - f.x1) + Math.max(0, f.y0 - small.y1, small.y0 - f.y1);
    const near = figures.reduce((a, f) => (gap(f) < gap(a) ? f : a));
    // Loose specks belong to nobody.
    if (gap(near) > 4) continue;
    near.pixels.push(...small.pixels);
    near.x0 = Math.min(near.x0, small.x0); near.x1 = Math.max(near.x1, small.x1); near.y0 = Math.min(near.y0, small.y0); near.y1 = Math.max(near.y1, small.y1);
  }

  const out = new Uint8ClampedArray(px.length);
  /** Moves [from, to] as little as possible so it fits in the square. */
  const fit = (from: number, to: number) => (from < 0 ? -from : to > cell - 1 ? Math.max(cell - 1 - to, -from) : 0);
  for (let row = 0; row < rows; row++) {
    const here = figures.filter((f) => f.cell[1] === row);
    // The middle one, so a single dangling foot or tail does not lift the whole row.
    const lowest = here.map((f) => f.y1 - row * cell).sort((a, b) => a - b)[Math.floor(here.length / 2)] ?? 0;
    for (const f of here) {
      const [left, top] = [f.cell[0] * cell, row * cell];
      const drop = floor - lowest;
      const dy = drop + fit(f.y0 - top + drop, f.y1 - top + drop);
      const dx = fit(f.x0 - left, f.x1 - left);
      for (const at of f.pixels) {
        const x = (at % w) - left + dx;
        const y = Math.floor(at / w) - top + dy;
        if (x < 0 || y < 0 || x >= cell || y >= cell) continue;
        const to = ((top + y) * w + left + x) * 4;
        out.set(px.subarray(at * 4, at * 4 + 4), to);
      }
    }
  }
  return out;
}
