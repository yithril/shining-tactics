import { snapToPalette } from '../../engine/artStyle';
import type { Joint } from '../../engine/grip';
import type { AssetManifestEntry, GameStyle } from '../../schemas/gameSchemas';

// ---------- Pictures on this computer ----------
export async function readPixels(src: string): Promise<{ w: number; h: number; pixels: Uint8ClampedArray }> {
  const img = new Image();
  // A picture saved a moment ago may not be ready to open yet.
  for (let tries = 0; ; tries++) {
    img.src = tries ? `${src}${src.includes('?') ? '&' : '?'}again=${tries}` : src;
    try {
      await img.decode();
      break;
    } catch (err) {
      if (!src.startsWith('/') || tries >= 6) throw err;
      await new Promise((r) => window.setTimeout(r, 300));
    }
  }
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  return { w: c.width, h: c.height, pixels: g.getImageData(0, 0, c.width, c.height).data };
}

export function toPng(pixels: Uint8ClampedArray, w: number, h: number, scale = 1): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
  if (scale === 1) return c.toDataURL('image/png').split(',')[1];
  const big = document.createElement('canvas');
  big.width = w * scale;
  big.height = h * scale;
  const g = big.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(c, 0, 0, big.width, big.height);
  return big.toDataURL('image/png').split(',')[1];
}

/** A picture ready to send as an example. Very big ones are made smaller first. `step` is for makers that only take sides that divide by it. */
export async function readySend(src: string, most = 512, step = 1, behind?: string): Promise<{ base64: string; w: number; h: number }> {
  const { w, h, pixels } = await readPixels(src);
  const k = Math.min(1, most / Math.max(w, h));
  if (!behind && k === 1 && w % step === 0 && h % step === 0) return { base64: toPng(pixels, w, h), w, h };
  const img = new Image();
  img.src = `data:image/png;base64,${toPng(pixels, w, h)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = Math.max(step, Math.floor((w * k) / step) * step);
  c.height = Math.max(step, Math.floor((h * k) / step) * step);
  const g = c.getContext('2d')!;
  if (behind) {
    g.fillStyle = behind;
    g.fillRect(0, 0, c.width, c.height);
  }
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return { base64: c.toDataURL('image/png').split(',')[1], w: c.width, h: c.height };
}

/** The palette as a small picture, which is how PixelLab wants colours. */
export function palettePng(palette: readonly string[]): string {
  const pixels = new Uint8ClampedArray(palette.length * 4);
  palette.forEach((c, i) => pixels.set([1, 3, 5].map((n) => parseInt(c.slice(n, n + 2), 16)).concat(255), i * 4));
  return toPng(pixels, palette.length, 1, 8);
}

export async function call<T>(url: string, body?: unknown): Promise<{ status: number; json: T | null }> {
  const res = await fetch(url, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, json: (await res.json().catch(() => null)) as T | null };
}

export function whyFailed(status: number, json: unknown): string {
  const j = json as { detail?: unknown; error?: string } | null;
  const detail = Array.isArray(j?.detail) ? j.detail.map((d) => (d as { msg?: string }).msg).join('. ') : typeof j?.detail === 'string' ? j.detail : j?.error;
  if (status === 402) return 'PixelLab says there are no credits left.';
  return `PixelLab could not make it (${status}). ${detail ?? ''}`;
}

export type AssetsAnswer = { ok?: boolean; error?: string; staging?: AssetManifestEntry[]; approved?: AssetManifestEntry[] };
export const fresh = (a: AssetManifestEntry) => `${a.file}?t=${encodeURIComponent(a.createdAt)}`;
/** For a picture on screen that was saved a moment ago: tries again instead of staying broken. */
export const loadAgain = (e: { currentTarget: HTMLImageElement }) => {
  const img = e.currentTarget;
  const tries = Number(img.dataset.tries ?? 0) + 1;
  if (tries > 6) return;
  img.dataset.tries = String(tries);
  window.setTimeout(() => { img.src = `${img.src.replace(/&again=\d+$/, '')}&again=${tries}`; }, 300);
};

/** Pictures made for one character, such as set__kael__map_x1y2. They are kept apart from single pictures. */
export const setKey = (owner: string, slot: string) => `set__${owner}__${slot}_`;
export const isSet = (id: string) => id.startsWith('set__');
/** Sheets that only make sense in a battle, or as a guide for other pictures. */
export const isWorkingPicture = (id: string) => isSet(id) && !/__(map|face|held)_/.test(id);

/** Saves a picture as a choice that is waiting. It is on disk from here on, so nothing paid for is lost. */
export async function storePicture(p: { category: string; id: string; base64: string; prompt: string; style: GameStyle; snap: boolean }): Promise<AssetsAnswer> {
  const { w, h, pixels } = await readPixels(`data:image/png;base64,${p.base64}`);
  const { json } = await call<AssetsAnswer>('/api/workbench/assets/stage', {
    category: p.category, id: p.id, width: w, height: h, prompt: p.prompt, base64: toPng(p.snap ? snapToPalette(pixels, p.style.palette) : pixels, w, h), styleVersion: p.style.version,
  });
  if (!json?.ok) throw new Error(json?.error ?? 'The picture could not be saved.');
  return json;
}
export async function keepPicture(category: string, id: string): Promise<AssetsAnswer> {
  const { json } = await call<AssetsAnswer>('/api/workbench/assets/promote', { category, id, targetId: id });
  if (!json?.ok) throw new Error(json?.error ?? 'The picture could not be kept.');
  return json;
}

interface JobAnswer {
  background_job_id?: string;
  status?: string;
  images?: unknown[];
  image?: unknown;
  last_response?: { images?: unknown[]; image?: unknown; error?: string; detail?: string } | null;
}
const imagesIn = (j: JobAnswer['last_response'] | JobAnswer): string[] =>
  (j?.images ?? (j?.image ? [j.image] : []))
    .map((x) => (typeof x === 'string' ? x : ((x as { base64?: string; image?: { base64?: string } }).base64 ?? (x as { image?: { base64?: string } }).image?.base64 ?? '')))
    .filter(Boolean)
    .map((b) => b.replace(/^data:image\/\w+;base64,/, ''));

/** Sends one request and waits until its pictures are ready. */
export async function makePictures(path: string, body: unknown, onWait: (seconds: number) => void): Promise<string[]> {
  let { status, json } = await call<JobAnswer>(`/api/pixellab${path}`, body);
  // Too many at once: this one waits its turn. Nothing has been paid for it yet.
  for (let n = 0; status === 429 && n < 80; n++) {
    await new Promise((r) => window.setTimeout(r, 6000));
    ({ status, json } = await call<JobAnswer>(`/api/pixellab${path}`, body));
  }
  if (status < 200 || status >= 300) throw new Error(whyFailed(status, json));
  const now = imagesIn(json);
  if (now.length) return now;
  if (!json?.background_job_id) throw new Error('PixelLab sent no picture.');
  for (let n = 1; n <= 120; n++) {
    await new Promise((r) => window.setTimeout(r, 4000));
    onWait(n * 4);
    const job = await call<JobAnswer>(`/api/pixellab/v2/background-jobs/${json.background_job_id}`).catch(() => null);
    // A dropped connection is not the end: the picture is still being made.
    if (!job || job.status >= 500 || job.status === 423 || job.status === 429) continue;
    if (job.status !== 200) throw new Error(whyFailed(job.status, job.json));
    if (job.json?.status === 'failed') throw new Error(`PixelLab could not make it. ${job.json.last_response?.error ?? job.json.last_response?.detail ?? ''}`);
    if (job.json?.status !== 'completed') continue;
    const done = imagesIn(job.json.last_response);
    if (done.length) return done;
    throw new Error('PixelLab finished but sent no picture.');
  }
  throw new Error('PixelLab is taking too long. Try again later.');
}

/** Asks PixelLab where the arms are in each picture. A picture it cannot read comes back empty. */
export async function findJoints(frames: readonly string[]): Promise<Joint[][]> {
  const found: Joint[][] = frames.map(() => []);
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < frames.length; i = next++) {
      for (let tries = 0; tries < 5; tries++) {
        const { status, json } = await call<{ keypoints?: Joint[] }>('/api/pixellab/v2/estimate-skeleton', { image: { type: 'base64', base64: frames[i], format: 'png' } }).catch(() => ({ status: 503, json: null }));
        if (status === 200) { found[i] = json?.keypoints ?? []; break; }
        // Too many at once is worth waiting for. Anything else will not get better.
        if (status !== 429 && status < 500) break;
        await new Promise((r) => window.setTimeout(r, 1500 * (tries + 1)));
      }
    }
  };
  // PixelLab turns away more than a few at a time.
  await Promise.all(Array.from({ length: 4 }, worker));
  return found;
}

/** What is left on the PixelLab account. Asking is free. */
export async function balance(): Promise<{ plan: string; left: string } | null> {
  const { status, json } = await call<{ credits?: { usd?: number }; subscription?: { status?: string; plan?: string | null; generations?: number } }>('/api/pixellab/v2/balance').catch(() => ({ status: 0, json: null }));
  if (status !== 200 || !json) return null;
  const s = json.subscription;
  const dollars = json.credits?.usd ? `$${json.credits.usd.toFixed(2)}` : '';
  return { plan: s?.plan ?? (s?.status === 'trial' ? 'Free trial' : 'No plan'), left: [s?.generations ? `${Math.floor(s.generations)} pictures' worth` : '', dollars].filter(Boolean).join(' and ') || 'nothing' };
}
