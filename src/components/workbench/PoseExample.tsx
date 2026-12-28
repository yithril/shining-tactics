import { useEffect, useRef, useState } from 'react';
import type { AssetManifestEntry } from '../../schemas/gameSchemas';
import { call, fresh, loadAgain, readPixels, setKey, toPng, type AssetsAnswer } from './artTools';
import { Tip } from './ui';

const START = setKey('every_portrait', 'pose');
const examplesIn = (json: AssetsAnswer | null) => (json?.staging ?? []).filter((a) => a.id.startsWith(START)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** One picture that shows how every portrait is posed. It is never kept as art, so it cannot end up in the game. */
export function PoseExample({ value, onChange }: { value: AssetManifestEntry | null; onChange: (a: AssetManifestEntry | null) => void }) {
  const [error, setError] = useState<string | null>(null);
  const upload = useRef<HTMLInputElement | null>(null);
  const tell = useRef(onChange);
  tell.current = onChange;
  useEffect(() => {
    let live = true;
    void call<AssetsAnswer>('/api/workbench/assets').then(({ json }) => live && tell.current(examplesIn(json)[0] ?? null)).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const discard = async (list: AssetManifestEntry[]) => {
    for (const a of list) await call('/api/workbench/assets/discard', { category: a.category, id: a.id });
  };
  const add = async (file: File) => {
    setError(null);
    const url = URL.createObjectURL(file);
    try {
      const { w, h, pixels } = await readPixels(url);
      if (Math.max(w, h) > 1024) throw new Error('That picture is too big. Crop it to just the portrait.');
      const { json } = await call<AssetsAnswer>('/api/workbench/assets/stage', { category: 'portraits', id: `${START}${Date.now().toString(36)}`, width: w, height: h, prompt: 'Pose example', base64: toPng(pixels, w, h) });
      if (!json?.ok) throw new Error(json?.error ?? 'The picture could not be saved.');
      const [now, ...older] = examplesIn(json);
      onChange(now);
      await discard(older);
    } catch (err) {
      setError(err instanceof Error && err.name !== 'EncodingError' ? err.message : 'That file could not be opened as a picture.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  return (
    <>
      <div className="row">
        {value && <img key={value.id} onError={loadAgain} className="wb-pixel pose-example" src={fresh(value)} alt="Pose example" />}
        <button className="wb-btn" onClick={() => upload.current?.click()}>{value ? 'Change pose example' : 'Add a pose example'}</button>
        {value && <button className="wb-btn" onClick={() => { onChange(null); void discard([value]); }}>Remove</button>}
        <Tip>A portrait posed the way you want. PixelLab is told to copy how close it is and which way it faces, not the person. It is used for everyone's portrait and never goes in the game.</Tip>
        <input ref={upload} type="file" accept="image/*" hidden aria-label="Pose example" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f); }} />
      </div>
      {error && <div className="wb-subcard warn" role="alert">{error}</div>}
    </>
  );
}
