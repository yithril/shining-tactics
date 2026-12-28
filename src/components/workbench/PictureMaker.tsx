import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AssetManifestEntry } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { call, fresh, keepPicture, loadAgain, readPixels, setKey, storePicture, toPng, type AssetsAnswer } from './artTools';
import { Heading } from './ui';

export interface MakeAction {
  label: string;
  /** Pictures as PNGs in base64. Each one is a choice. */
  run: (say: (words: string) => void) => Promise<string[]>;
  main?: boolean;
  off?: boolean;
}

/** Makes one picture or sheet, shows the choices, and keeps the one that is picked. */
export function PictureMaker({ title, tip, owner, slot, category = 'characters', prompt, needs, actions, ownLabel = 'Upload my own', locked, fits, kept, onKeep, plain, keepColours, fitOwn, children }: {
  title: string;
  tip: string;
  owner: string;
  slot: string;
  category?: AssetManifestEntry['category'];
  prompt: string;
  /** What has to be made first, if anything. */
  needs?: string | null;
  actions: MakeAction[];
  ownLabel?: string;
  /** Only shows what is kept. */
  locked?: boolean;
  /** Says what is wrong with a picture of this size, or nothing. */
  fits?: (w: number, h: number) => string | null;
  kept: ReactNode;
  onKeep: (assetId: string) => void | Promise<void>;
  /** Without a box around it. */
  plain?: boolean;
  /** Keeps every colour it was painted with, instead of only the game's own. */
  keepColours?: boolean;
  /** Gets someone's own picture ready, such as cutting it to shape. */
  fitOwn?: (src: string) => Promise<string>;
  children?: ReactNode;
}) {
  const style = useWorkbenchStore((s) => s.gameStyle);
  const setApprovedAssets = useWorkbenchStore((s) => s.setApprovedAssets);
  const [waiting, setWaiting] = useState<AssetManifestEntry[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = useRef<HTMLInputElement | null>(null);
  const start = setKey(owner, slot);

  const take = (json: AssetsAnswer | null) => {
    if (json?.staging) setWaiting(json.staging.filter((a) => a.id.startsWith(start)));
    if (json?.approved) setApprovedAssets(json.approved);
  };
  useEffect(() => {
    let live = true;
    setWaiting([]);
    void call<AssetsAnswer>('/api/workbench/assets').then(({ json }) => live && setWaiting((json?.staging ?? []).filter((a) => a.id.startsWith(start)))).catch(() => undefined);
    return () => { live = false; };
  }, [start]);

  const stage = async (base64: string, n: number, snap: boolean) => {
    const { w, h } = await readPixels(`data:image/png;base64,${base64}`);
    const wrong = fits?.(w, h);
    if (wrong) throw new Error(wrong);
    const id = `${start}${Date.now().toString(36)}${n}`;
    take(await storePicture({ category, id, base64, prompt, style, snap }));
    setPicked(id);
  };
  const attempt = async (words: string, job: () => Promise<void>) => {
    setError(null);
    setBusy(words);
    try {
      await job();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  };
  const run = (a: MakeAction) => attempt('Making…', async () => {
    const made = await a.run(setBusy);
    // Portraits keep every colour they were painted with.
    for (const [n, b] of made.entries()) await stage(b, n, category !== 'portraits' && !keepColours);
  });
  const useOwn = (file: File) => attempt('Opening…', async () => {
    const url = URL.createObjectURL(file);
    try {
      const { w, h, pixels } = await readPixels(url);
      await stage(fitOwn ? await fitOwn(url) : toPng(pixels, w, h), 0, false);
    } finally {
      URL.revokeObjectURL(url);
    }
  });
  const chosen = waiting.find((a) => a.id === picked) ?? waiting[waiting.length - 1];
  const keep = () => attempt('Keeping…', async () => {
    take(await keepPicture(category, chosen.id));
    await onKeep(chosen.id);
  });
  const drop = () => attempt('Throwing away…', async () => take((await call<AssetsAnswer>('/api/workbench/assets/discard', { category, id: chosen.id })).json));

  return (
    <section className={plain ? 'maker plain' : 'maker'} data-wait={Boolean(needs) && !locked} aria-label={title}>
      <Heading tip={tip}>{title}</Heading>
      {kept}
      {locked ? null : needs ? <small>{needs}</small> : (
        <>
          {children}
          <div className="row">
            {actions.map((a) => <button key={a.label} className={`wb-btn ${a.main ? 'wb-btn-primary' : ''}`} disabled={Boolean(busy) || a.off} onClick={() => void run(a)}>{a.label}</button>)}
            <button className="wb-btn" disabled={Boolean(busy)} onClick={() => upload.current?.click()}>{ownLabel}</button>
            <input ref={upload} type="file" accept="image/png,image/webp,image/gif,image/jpeg" hidden aria-label={`${title}: my own picture`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void useOwn(f); }} />
            {busy && <small role="status">{busy}</small>}
          </div>
          {error && <div className="wb-subcard warn" role="alert">{error}</div>}
          {chosen && (
            <>
              <div className="choices">{waiting.map((a, i) => <button key={a.id} className="wb-btn" aria-pressed={a.id === chosen.id} aria-label={`Choice ${i + 1}`} onClick={() => setPicked(a.id)}><img onError={loadAgain} className="wb-pixel" src={fresh(a)} alt="" /></button>)}</div>
              <div className="row">
                <button className="wb-btn wb-btn-primary" disabled={Boolean(busy)} onClick={() => void keep()}>Keep this one</button>
                <button className="wb-btn plain" disabled={Boolean(busy)} onClick={() => void drop()}>Throw away</button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
