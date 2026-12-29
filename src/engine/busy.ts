import type { Busy } from '../schemas/gameSchemas';

const chance = (n: number, seed: number) => {
  const x = Math.sin((n + 1) * 12.9898 + seed) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Which picture shows now, or null while they rest. They start at uneven moments, about `rest` apart.
 * It depends only on the clock and their pace, so friends with the same pace stay in step.
 */
export function busyPicture(now: number, busy: Pick<Busy, 'beat' | 'rest' | 'times' | 'alone'>, pictures: number, alone: boolean): number | null {
  const lasts = pictures * busy.beat * (busy.times ?? 1);
  const round = Math.floor(now / (lasts + busy.rest));
  const at = (now % (lasts + busy.rest)) - chance(round, busy.rest + busy.beat) * busy.rest * 0.85;
  if (at < 0 || at >= lasts) return null;
  const shown = Math.floor(at / busy.beat) % pictures;
  return alone && shown < (busy.alone ?? 0) ? null : shown;
}
