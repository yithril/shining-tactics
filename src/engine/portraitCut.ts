/**
 * Portraits are painted on one flat colour so they can be cut out and put anywhere.
 * This finds that colour from the edges and makes it see-through. The picture on disk is never changed.
 */
const far = (px: ArrayLike<number>, i: number, c: readonly number[]) => Math.hypot(px[i] - c[0], px[i + 1] - c[1], px[i + 2] - c[2]);

/** The flat colour behind someone, or null when there is a real scene (or nothing) behind them. */
export function flatBehind(px: ArrayLike<number>, w: number, h: number): [number, number, number] | null {
  // The bottom edge is usually their shoulders, so only the top and the upper sides count.
  const at: number[] = [];
  for (let x = 0; x < w; x++) at.push(x * 4);
  for (let y = 0; y < h * 0.6; y++) at.push(y * w * 4, (y * w + w - 1) * 4);
  if (at.some((i) => px[i + 3] < 200)) return null;
  const mid = (k: number) => at.map((i) => px[i + k]).sort((a, b) => a - b)[at.length >> 1];
  const c: [number, number, number] = [mid(0), mid(1), mid(2)];
  return at.filter((i) => far(px, i, c) < 24).length >= at.length * 0.6 ? c : null;
}

/** Clears the flat colour. `painted` is for smooth pictures: it also clears gaps inside, and softens the edge. */
export function cutBehind(px: ArrayLike<number>, w: number, h: number, painted: boolean): Uint8ClampedArray | null {
  const c = flatBehind(px, w, h);
  if (!c) return null;
  const out = Uint8ClampedArray.from(px);
  const near = painted ? 34 : 12;
  const gone = new Uint8Array(w * h);
  const todo: number[] = [];
  const clear = (p: number) => { if (!gone[p] && far(px, p * 4, c) < near) { gone[p] = 1; todo.push(p); } };
  for (let x = 0; x < w; x++) { clear(x); clear((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { clear(y * w); clear(y * w + w - 1); }
  // Gaps the edge can't reach, such as between an arm and the body.
  if (painted) for (let p = 0; p < w * h; p++) if (far(px, p * 4, c) < 9) clear(p);
  while (todo.length) {
    const p = todo.pop()!;
    const x = p % w;
    if (x > 0) clear(p - 1);
    if (x < w - 1) clear(p + 1);
    if (p >= w) clear(p - w);
    if (p < w * (h - 1)) clear(p + w);
  }
  const main = c.indexOf(Math.max(...c));
  const others = [0, 1, 2].filter((k) => k !== main);
  const whole = c[main] - Math.max(c[others[0]], c[others[1]]);
  /** How much of the background is mixed into a pixel, from 0 to 1. */
  const shareAt = (i: number) => (whole > 0 ? Math.max(0, (px[i + main] - Math.max(px[i + others[0]], px[i + others[1]])) / whole) : 0);
  if (painted) {
    // A soft glow around someone is mostly background too. Only a thin band, so green clothes stay.
    let ring: number[] = [];
    for (let p = 0; p < w * h; p++) if (gone[p]) ring.push(p);
    for (let step = 0; step < Math.round(w / 35) && ring.length; step++) {
      const next: number[] = [];
      for (const p of ring) for (const q of [p % w ? p - 1 : -1, p % w < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q < 0 || q >= w * h || gone[q]) continue;
        const share = shareAt(q * 4);
        if (share > 0.3 && share < 1.3) { gone[q] = 1; next.push(q); }
      }
      ring = next;
    }
  }
  for (let p = 0; p < w * h; p++) if (gone[p]) out[p * 4 + 3] = 0;
  if (!painted) return out;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x;
    if (gone[p]) continue;
    // The last pixels before the edge are a mix of both, so take the background's share back out.
    let edge = false;
    for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2; dx++) {
      const [nx, ny] = [x + dx, y + dy];
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && gone[ny * w + nx]) { edge = true; break; }
    }
    if (!edge) continue;
    const i = p * 4;
    const share = Math.min(1, shareAt(i));
    if (!share) continue;
    const keep = Math.max(0.05, 1 - share);
    for (let k = 0; k < 3; k++) out[i + k] = (px[i + k] - c[k] * share) / keep;
    out[i + 3] = 255 * (1 - share);
  }
  return out;
}
