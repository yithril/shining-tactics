import { useEffect, useRef, useState } from 'react';
import { Howl } from 'howler';
import { create } from 'zustand';
import { audioManager } from '../../engine/audio';
import { SOUND_GROUPS, starterFile, type SoundSpot } from '../../engine/sounds';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { call, whyFailed } from './artTools';
import { usePixelLab } from './heroMaker';
import { Over } from './placeTools';
import { readFile } from './SongPicker';
import { Words } from './RulesEditor';

interface Try { doing: boolean; files: string[]; trouble: string | null }
/** Kept outside the page, so sounds that were paid for are still there after looking elsewhere. */
const useTries = create<Record<string, Try>>(() => ({}));
const tell = (kind: string, p: Partial<Try>) => useTries.setState((s) => ({ [kind]: { ...(s[kind] ?? { doing: false, files: [], trouble: null }), ...p } }));

type SoundAnswer = { sound_effect?: { id: string; status?: string; audio_url?: string | null }; id?: string; status?: string; audio_url?: string | null };

/** Asks PixelLab for one sound and waits until its file is on this computer. */
async function makeSound(spot: SoundSpot, words: string, n: number): Promise<string> {
  const sent = await call<SoundAnswer>('/api/pixellab/v2/sound-effects', { prompt: words.slice(0, 1000), seconds: spot.seconds ?? 1.5 });
  if (sent.status < 200 || sent.status >= 300) throw new Error(whyFailed(sent.status, sent.json));
  let now = sent.json?.sound_effect ?? null;
  if (!now?.id) throw new Error('PixelLab sent no sound.');
  const { id } = now;
  for (let tries = 0; !now?.audio_url && tries < 60; tries++) {
    if (now?.status === 'failed') throw new Error('PixelLab could not make it. Try other words.');
    await new Promise((r) => window.setTimeout(r, 3000));
    const got = await call<SoundAnswer>(`/api/pixellab/v2/sound-effects/${id}`).catch(() => null);
    // A dropped connection is not the end: the sound is still being made.
    if (!got || got.status >= 500 || got.status === 423 || got.status === 429) continue;
    if (got.status !== 200) throw new Error(whyFailed(got.status, got.json));
    now = got.json?.sound_effect ?? (got.json as { id: string; status?: string; audio_url?: string | null });
  }
  if (!now?.audio_url) throw new Error('It is taking too long. Try again in a while.');
  return store(spot.kind, 'wav', { url: now.audio_url }, n);
}

async function store(kind: string, ext: string, what: { url: string } | { base64: string }, n = 0): Promise<string> {
  const { json } = await call<{ ok?: boolean; file?: string; error?: string }>('/api/workbench/sounds/try', { name: `${kind}_${Date.now().toString(36)}${n}.${ext}`, ...what });
  if (!json?.ok || !json.file) throw new Error(json?.error ?? 'The sound could not be saved.');
  return json.file;
}

async function keep(kind: string, file: string) {
  const { json } = await call<{ ok?: boolean; file?: string; error?: string }>('/api/workbench/sounds/keep', { file });
  if (!json?.ok || !json.file) throw new Error(json?.error ?? 'The sound could not be kept.');
  const { settings, setSettings } = useWorkbenchStore.getState();
  setSettings({ sounds: { ...settings.sounds, [kind]: json.file } });
}

async function makeTwo(spot: SoundSpot, words: string) {
  tell(spot.kind, { doing: true, files: [], trouble: null });
  const made = await Promise.allSettled([makeSound(spot, words, 1), makeSound(spot, words, 2)]);
  const failed = made.find((m) => m.status === 'rejected');
  tell(spot.kind, { doing: false, files: made.flatMap((m) => (m.status === 'fulfilled' ? [m.value] : [])), trouble: failed ? String((failed.reason as Error)?.message ?? failed.reason) : null });
}

/** Every sound in the game, one kind at a time. */
export function Sounds() {
  const own = useWorkbenchStore((s) => s.settings.sounds);
  const [group, setGroup] = useState(SOUND_GROUPS[0].name);
  const [open, setOpen] = useState<SoundSpot | null>(null);
  useEffect(() => audioManager.useSounds(own), [own]);
  return (
    <div className="stack page">
      <Words label="Kind of sound" of={SOUND_GROUPS.map((g) => g.name)} now={group} onPick={setGroup} />
      <div className="songs">
        {SOUND_GROUPS.find((g) => g.name === group)!.sounds.map((x) => (
          <div key={x.kind}>
            <button className="wb-btn" aria-label={`Play ${x.name}`} onClick={() => audioManager.playSfx(x.kind)}>▶</button>
            <span><strong>{x.name}</strong><small>{own?.[x.kind] ? 'Your own' : starterFile(x.kind) ? 'Starter sound' : 'Simple beep'}</small></span>
            <button className="wb-btn" aria-label={`Change ${x.name}`} onClick={() => setOpen(x)}>Change</button>
          </div>
        ))}
      </div>
      {open && <Over title={open.name} back="Sounds" onClose={() => setOpen(null)}><ChangeSound key={open.kind} spot={open} onDone={() => setOpen(null)} /></Over>}
    </div>
  );
}

function ChangeSound({ spot, onDone }: { spot: SoundSpot; onDone: () => void }) {
  const { settings, setSettings } = useWorkbenchStore();
  const tried = useTries((s) => s[spot.kind]);
  const { money } = usePixelLab(tried?.doing);
  const [words, setWords] = useState(spot.ask);
  const [heard, setHeard] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const howl = useRef<Howl | null>(null);
  useEffect(() => () => { howl.current?.unload(); }, []);
  const files = tried?.files ?? [];
  const chosen = files[Math.min(heard, files.length - 1)];
  const play = (src: string) => {
    howl.current?.unload();
    howl.current = new Howl({ src: [src], volume: 0.7, onloaderror: () => setProblem('That sound could not be played.') });
    howl.current.play();
  };
  const safely = (run: () => Promise<void>) => { setProblem(null); void run().catch((err) => setProblem(err instanceof Error ? err.message : 'That did not work.')); };
  const useOwn = (f: File) => safely(async () => {
    const ext = (f.name.split('.').pop() ?? '').toLowerCase();
    await keep(spot.kind, await store(spot.kind, ext, { base64: await readFile(f) }));
    onDone();
  });
  const each = (spot.seconds ?? 1.5) > 1.6 ? 2 : 1;
  return (
    <div className="narrow">
      <div className="between"><h1>{spot.name}</h1><button className="wb-btn" onClick={() => audioManager.playSfx(spot.kind)}>▶ How it is now</button></div>
      <label className="wb-label">What does it sound like?<textarea className="wb-input" rows={2} value={words} onChange={(e) => setWords(e.target.value)} /></label>
      <div className="row">
        <button className="wb-btn wb-btn-primary" title={`Uses about ${each * 2} of your PixelLab generations.`} disabled={!money || tried?.doing || !words.trim()} onClick={() => { setHeard(0); void makeTwo(spot, words.trim()); }}>{tried?.doing ? 'Making two…' : 'Make 2 to choose from'}</button>
        <button className="wb-btn" onClick={() => file.current?.click()}>Use my own file</button>
        {settings.sounds?.[spot.kind] && <button className="wb-btn plain" onClick={() => { const { [spot.kind]: _gone, ...rest } = settings.sounds!; setSettings({ sounds: rest }); }}>Back to the first one</button>}
      </div>
      {money === null && <small>PixelLab is not connected. Put your key in .env.local and start the Workbench again.</small>}
      {files.length > 0 && (
        <section className="stack">
          <h2>Which one?</h2>
          <div className="row">{files.map((f, i) => <button key={f} className="wb-btn" aria-pressed={f === chosen} onClick={() => { setHeard(i); play(f); }}>▶ {i ? 'Second' : 'First'}</button>)}</div>
          <div><button className="wb-btn wb-btn-primary" onClick={() => safely(async () => { await keep(spot.kind, chosen); tell(spot.kind, { files: [] }); onDone(); })}>Keep {files.length > 1 ? `the ${heard ? 'second' : 'first'} one` : 'this one'}</button></div>
        </section>
      )}
      {(problem ?? tried?.trouble) && <span className="warn-text" role="alert">{problem ?? tried?.trouble}</span>}
      <input ref={file} type="file" hidden accept=".mp3,.ogg,.wav,.m4a" aria-label="Sound file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) useOwn(f); }} />
    </div>
  );
}
