import { buildArtRequest, snapToPalette, ART_KINDS } from '../../engine/artStyle';
import { matchTones, standsOnNote } from '../../engine/ground';
import { slugifyGameId } from '../../engine/idRegistry';
import type { AssetManifestEntry, GameStyle, TileDef } from '../../schemas/gameSchemas';
import { call, keepPicture, palettePng, readPixels, toPng, whyFailed, type AssetsAnswer } from './artTools';

interface TilesetAnswer {
  tileset?: { tiles?: Array<{ corners?: Record<string, string>; image?: { base64?: string } }> };
}

/** Waits for a tileset and takes the tile that is plain ground on every corner. */
export async function waitForTile(id: string, onWait: (seconds: number) => void): Promise<string> {
  for (let n = 1; n <= 60; n++) {
    await new Promise((r) => window.setTimeout(r, 3000));
    onWait(n * 3);
    const { status, json } = await call<TilesetAnswer>(`/api/pixellab/v2/tilesets/${id}`);
    if (status === 423) continue;
    if (status !== 200) throw new Error(whyFailed(status, json));
    const tiles = json?.tileset?.tiles ?? [];
    const plain = tiles.find((t) => t.corners && Object.values(t.corners).every((c) => c === 'lower')) ?? tiles[0];
    if (plain?.image?.base64) return plain.image.base64;
    throw new Error('PixelLab finished but sent no picture.');
  }
  throw new Error('PixelLab is taking too long. Try again later.');
}

/** Puts a picture with a clear background on top of a ground picture. */
export async function onGround(base64: string, ground: string, w: number, h: number): Promise<string> {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  for (const src of [ground, `data:image/png;base64,${base64}`]) {
    const img = new Image();
    img.src = src;
    await img.decode();
    g.drawImage(img, 0, 0, w, h);
  }
  return c.toDataURL('image/png').split(',')[1];
}

/** A picture file at any size, as pixels. */
export async function pixelsAt(src: string, size: number): Promise<Uint8ClampedArray> {
  const { w, h, pixels } = await readPixels(src);
  if (w === size && h === size) return pixels;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const img = new Image();
  img.src = `data:image/png;base64,${toPng(pixels, w, h)}`;
  await img.decode();
  g.drawImage(img, 0, 0, size, size);
  return g.getImageData(0, 0, size, size).data;
}

export const TILE_SIZE = ART_KINDS.tiles.w;

async function stageTile(base64: string, what: string, prompt: string, styleVersion: number, n: number): Promise<AssetManifestEntry> {
  const id = `${slugifyGameId(what).slice(0, 28) || 'tile'}_${Date.now().toString(36).slice(-5)}${n}`;
  const { json } = await call<AssetsAnswer>('/api/workbench/assets/stage', { category: 'tiles', id, width: TILE_SIZE, height: TILE_SIZE, prompt, base64, styleVersion });
  const made = json?.staging?.find((a) => a.id === id);
  if (!json?.ok || !made) throw new Error(json?.error ?? 'The picture could not be saved.');
  return made;
}

/** Fits a new picture to the map: on top of its ground, or in its greens. */
async function fitToMap(raw: string, thing: boolean, around: string, style: GameStyle, snap: boolean): Promise<string> {
  const { w, h, pixels } = await readPixels(raw);
  if (thing) return onGround(toPng(snap ? snapToPalette(pixels, style.palette) : pixels, w, h), around, TILE_SIZE, TILE_SIZE);
  const near = matchTones(pixels, await pixelsAt(around, TILE_SIZE));
  const done = `data:image/png;base64,${toPng(snap ? snapToPalette(near, style.palette) : near, w, h)}`;
  return toPng(await pixelsAt(done, TILE_SIZE), TILE_SIZE, TILE_SIZE);
}

export interface NewTile {
  what: string;
  /** One thing standing on the ground, instead of the ground itself. */
  thing: boolean;
  ground: TileDef;
  /** The picture of that ground. */
  around: string;
  style: GameStyle;
}
const noteFor = (t: NewTile) => (t.thing ? standsOnNote(t.ground.id) : '');

/** Makes choices for a new tile. Each is handed over as soon as it is ready. */
export async function makeTiles(t: NewTile, count: number, masterFile: string | undefined, say: (words: string) => void, onMade: (a: AssetManifestEntry) => void): Promise<void> {
  let master: string | undefined;
  if (masterFile) {
    const m = await readPixels(masterFile);
    master = toPng(m.pixels, m.w, m.h);
  }
  const palette = palettePng(t.style.palette);
  for (let n = 1; n <= count; n++) {
    say(`Making ${n} of ${count}…`);
    const req = buildArtRequest(t.style, t.thing ? 'props' : 'tiles', t.what, { master, palette }, Math.floor(Math.random() * 1e9));
    const { status, json } = await call<{ image?: { base64?: string }; tileset_id?: string }>(`/api/pixellab${req.path}`, req.body);
    if (status < 200 || status >= 300) throw new Error(whyFailed(status, json));
    const base64 = req.tileset ? await waitForTile(json?.tileset_id ?? '', (sec) => say(`Making ${n} of ${count}… ${sec} seconds`)) : json?.image?.base64;
    if (!base64) throw new Error('PixelLab finished but sent no picture.');
    const fitted = await fitToMap(`data:image/png;base64,${base64.replace(/^data:image\/\w+;base64,/, '')}`, t.thing, t.around, t.style, true);
    onMade(await stageTile(fitted, t.what, String(req.body.description ?? req.body.lower_description) + noteFor(t), t.style.version, n));
  }
}

/** The same, from a picture on this computer. */
export async function ownTile(t: NewTile, file: File): Promise<AssetManifestEntry> {
  const url = URL.createObjectURL(file);
  try {
    const fitted = await fitToMap(url, t.thing, t.around, t.style, false).catch(() => { throw new Error('That picture could not be opened.'); });
    return await stageTile(fitted, t.what || file.name, `Own picture: ${t.what || file.name}${noteFor(t)}`, t.style.version, 0);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Saves a changed version of a kept tile picture and keeps it too. The old one stays, so Undo works. */
export async function keepChanged(old: AssetManifestEntry, pixels: Uint8ClampedArray, n = 0): Promise<{ id: string; approved: AssetManifestEntry[] }> {
  const staged = await stageTile(toPng(pixels, TILE_SIZE, TILE_SIZE), old.id.replace(/_[a-z0-9]{4,6}$/, ''), old.prompt, old.styleVersion ?? 0, n);
  const { approved } = await keepPicture('tiles', staged.id);
  return { id: staged.id, approved: approved ?? [] };
}
