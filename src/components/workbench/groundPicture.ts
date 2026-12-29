import { useEffect, useRef, useState, type RefObject } from 'react';
import { EMPTY } from '../../engine/layers';
import { joinedPiece, lookFor, readHouses, type Piece } from '../../engine/houses';
import { paintGround, SQUARE, standingOn } from '../../engine/terrain';
import { feetIn, paintSide } from '../../game/tileArt';
import { useWorkbenchStore } from '../../store/workbenchStore';

/** `sheet` is the whole picture; tiles that join up keep all their pieces in it. */
interface Picture { canvas: HTMLCanvasElement; px: Uint8ClampedArray; sheet: HTMLImageElement }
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
      return { canvas, px: g.getImageData(0, 0, SQUARE, SQUARE).data, sheet: img };
    })();
    done.catch(() => loaded.delete(url));
    loaded.set(url, done);
  }
  return done;
}

/** Draws a whole map the way the game does. Put the canvas over the plain squares. */
export function useGroundPicture(rows: readonly string[], tops: readonly string[] | undefined, pictures: ReadonlyMap<string, string>, on: boolean, roofs?: readonly string[], lifted = false): RefObject<HTMLCanvasElement | null> {
  const tiles = useWorkbenchStore((s) => s.tiles);
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [art, setArt] = useState<ReadonlyMap<string, Picture>>(new Map());
  const used = [...new Set([...rows, ...(tops ?? []), ...(roofs ?? [])].join(''))].filter((c) => c !== EMPTY && pictures.has(c)).sort().join('');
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
    const defs = new Map(tiles.map((t) => [t.code, t]));
    const put = (code: string, x: number, y: number, piece?: Piece) => {
      const p = art.get(code);
      if (!p) return;
      const def = defs.get(code);
      const size = p.sheet.naturalHeight / (def?.joins === 'block' ? 3 : 1);
      if (!piece || !def?.joins || p.sheet.naturalWidth < size * 3) { g.drawImage(p.canvas, x * SQUARE, y * SQUARE); return; }
      const look = lookFor(x, y, Math.floor(p.sheet.naturalWidth / (size * 3)));
      g.drawImage(p.sheet, (look * 3 + piece.x) * size, piece.y * size, size, size, x * SQUARE, y * SQUARE, SQUARE, SQUARE);
    };
    const pieceOf = (from: readonly string[], code: string, x: number, y: number, over?: readonly string[]) => { const def = defs.get(code); return def?.joins ? joinedPiece(from, x, y, def, over) : undefined; };
    const above = tops ?? rows.map((r) => EMPTY.repeat(r.length));
    const soft = paintGround(rows, above, tiles, (c) => art.get(c)?.px);
    (soft?.base ?? rows).forEach((line, r) => [...line].forEach((c, x) => put(c, x, r, pieceOf(rows, c, x, r))));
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
      if (defs.get(s.code)?.joins) { const [x, y] = [s.x - 0.5, s.y - 1]; put(s.code, x, y, pieceOf(above, s.code, x, y, roofs)); continue; }
      const { naturalWidth: w, naturalHeight: h } = p.sheet;
      if (!defs.get(s.code)?.forest && (w > SQUARE || h > SQUARE)) { g.drawImage(p.sheet, s.x * SQUARE - w / 2, s.y * SQUARE - h); continue; }
      const size = SQUARE * s.size;
      const feet = tiles.find((t) => t.code === s.code)?.forest ? feetIn(p.px) : 1;
      g.save();
      g.translate(s.x * SQUARE, s.y * SQUARE);
      g.scale(s.flip ? -1 : 1, 1);
      if (s.light < 1) g.filter = `brightness(${s.light})`;
      g.drawImage(p.canvas, -size / 2, -size * feet, size, size);
      g.restore();
    }
    const houses = readHouses(above, roofs, tiles);
    for (const { col, row, right } of houses.sides) paintSide((color, x, y, w, h, a) => { g.fillStyle = `rgba(${color >> 16},${(color >> 8) & 255},${color & 255},${a})`; g.fillRect(x, y, w, h); }, col, row, right);
    for (const c of [...houses.fixed, ...(lifted ? [] : houses.roofs.flat())]) for (const d of c.draw) put(d.code, c.col, c.row, d.piece);
  }, [rows, tops, tiles, art, on, roofs, lifted]);
  return ref;
}
