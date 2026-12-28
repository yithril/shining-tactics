import { useMemo, useSyncExternalStore } from 'react';
import { edgeMask, edgeRanks, edgesAt, paintEdge } from '../../engine/edges';
import { useWorkbenchStore } from '../../store/workbenchStore';

/** Edge pictures are made once for each tile picture and shape, then kept. */
const SIZE = 64;
const made = new Map<string, string>();
const pixels = new Map<string, Uint8ClampedArray | 'loading'>();
const listeners = new Set<() => void>();
let version = 0;
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

function load(url: string) {
  pixels.set(url, 'loading');
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0, SIZE, SIZE);
    pixels.set(url, g.getImageData(0, 0, SIZE, SIZE).data);
    version += 1;
    listeners.forEach((l) => l());
  };
  img.src = url;
}

function edgePicture(url: string, bits: number): string | undefined {
  const key = `${bits}|${url}`;
  const done = made.get(key);
  if (done) return done;
  const px = pixels.get(url);
  if (!px) load(url);
  if (!px || px === 'loading') return undefined;
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const picture = new ImageData(SIZE, SIZE);
  picture.data.set(paintEdge(edgeMask(bits, SIZE), px));
  c.getContext('2d')!.putImageData(picture, 0, 0);
  const out = c.toDataURL();
  made.set(key, out);
  return out;
}

/** The see-through edge pictures for every square of a map, topmost first. */
export function useEdges(rows: readonly string[], pictures: ReadonlyMap<string, string>, on: boolean): string[][][] {
  const tiles = useWorkbenchStore((s) => s.tiles);
  const now = useSyncExternalStore(subscribe, () => version);
  return useMemo(() => {
    const ranks = edgeRanks(on ? tiles : []);
    return rows.map((line, r) => [...line].map((_, c) => edgesAt(rows, ranks, c, r).reverse().flatMap((e) => edgePicture(pictures.get(e.code) ?? '', e.bits) ?? [])));
    // `now` changes when another picture has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, pictures, tiles, on, now]);
}
