import { useEffect, useRef, useState, type RefObject } from 'react';
import { EMPTY } from '../../engine/layers';
import { paintGround, SQUARE, standingOn } from '../../engine/terrain';
import { feetIn } from '../../game/tileArt';
import { useWorkbenchStore } from '../../store/workbenchStore';

interface Picture { canvas: HTMLCanvasElement; px: Uint8ClampedArray }
const loaded = new Map<string, Promise<Picture>>();

/** A tile's picture as dots, kept after the first time. */
function load(url: string): Promise<Picture> {
  let done = loaded.get(url);
  if (!done) {
    done = (async () => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SQUARE;
      const g = canvas.getContext('2d', { willReadFrequently: true })!;
      g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0, SQUARE, SQUARE);
      return { canvas, px: g.getImageData(0, 0, SQUARE, SQUARE).data };
    })();
    done.catch(() => loaded.delete(url));
    loaded.set(url, done);
  }
  return done;
}

/** Draws a whole map the way the game does. Put the canvas over the plain squares. */
export function useGroundPicture(rows: readonly string[], tops: readonly string[] | undefined, pictures: ReadonlyMap<string, string>, on: boolean): RefObject<HTMLCanvasElement | null> {
  const tiles = useWorkbenchStore((s) => s.tiles);
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [art, setArt] = useState<ReadonlyMap<string, Picture>>(new Map());
  const used = [...new Set([...rows, ...(tops ?? [])].join(''))].filter((c) => c !== EMPTY && pictures.has(c)).sort().join('');
  useEffect(() => {
    let live = true;
    if (on) void Promise.all([...used].map((c) => load(pictures.get(c)!).then((p) => [c, p] as const, () => null))).then((all) => { if (live) setArt(new Map(all.flatMap((x) => (x ? [x] : [])))); });
    return () => { live = false; };
  }, [used, pictures, on]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !on || !art.size) return;
    canvas.width = (rows[0]?.length ?? 0) * SQUARE;
    canvas.height = rows.length * SQUARE;
    const g = canvas.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    const above = tops ?? rows.map((r) => EMPTY.repeat(r.length));
    const soft = paintGround(rows, above, tiles, (c) => art.get(c)?.px);
    (soft?.base ?? rows).forEach((line, r) => [...line].forEach((c, x) => { const p = art.get(c); if (p) g.drawImage(p.canvas, x * SQUARE, r * SQUARE); }));
    if (soft) {
      const over = document.createElement('canvas');
      over.width = soft.w;
      over.height = soft.h;
      over.getContext('2d')!.putImageData(new ImageData(soft.data, soft.w, soft.h), 0, 0);
      g.drawImage(over, 0, 0);
    }
    for (const s of standingOn(above, tiles)) {
      const p = art.get(s.code);
      if (!p) continue;
      const size = SQUARE * s.size;
      const feet = tiles.find((t) => t.code === s.code)?.forest ? feetIn(p.px) : 1;
      g.save();
      g.translate(s.x * SQUARE, s.y * SQUARE);
      g.scale(s.flip ? -1 : 1, 1);
      if (s.light < 1) g.filter = `brightness(${s.light})`;
      g.drawImage(p.canvas, -size / 2, -size * feet, size, size);
      g.restore();
    }
  }, [rows, tops, tiles, art, on]);
  return ref;
}
