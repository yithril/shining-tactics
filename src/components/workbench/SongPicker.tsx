import { useEffect, useRef, useState } from 'react';
import { Howl } from 'howler';
import { selectBattleTrack } from '../../engine/audio';
import { slugifyGameId } from '../../engine/idRegistry';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { AudioTrack, BattleMap } from '../../schemas/gameSchemas';
import { call } from './artTools';
import { Over } from './placeTools';

export const readFile = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result ?? ''));
  reader.onerror = () => reject(new Error('That file could not be read.'));
  reader.readAsDataURL(file);
});

/** What plays when nothing is chosen for this map. */
function theUsual(s: ReturnType<typeof useWorkbenchStore.getState>, battle: BattleMap | undefined, role: AudioTrack['role']): string {
  if (!battle) return s.audioTracks.find((t) => t.role === role)?.name ?? 'No music yet';
  const hasBoss = battle.placements.some((p) => s.characters.find((c) => c.id === p.characterId)?.isBoss);
  const pool = s.audioTracks.filter((t) => t.role === 'battle_default' || t.role === 'battle_variant');
  const boss = hasBoss && s.battleMusicMode === 'boss_override' && s.audioTracks.find((t) => t.role === 'battle_boss');
  if (boss) return `${boss.name}, the boss song`;
  if (s.battleMusicMode !== 'single' && pool.length > 1) return 'One of your battle songs, not always the same';
  return selectBattleTrack(s.audioTracks, { hasBoss: false, battleIndex: 0, mode: 'single' })?.name ?? 'No battle music yet';
}

/** The song for one map: shows what plays now, and opens the list to choose another. */
export function MapSong({ name, battle, role, value, onChange }: { name: string; battle?: BattleMap; role: AudioTrack['role']; value?: string; onChange: (id: string | undefined) => void }) {
  const s = useWorkbenchStore();
  const [open, setOpen] = useState(false);
  const now = s.audioTracks.find((t) => t.id === value);
  const usual = theUsual(s, battle, role);
  return (
    <section className="stack tight" aria-label="Music">
      <h2>Music</h2>
      <div className="between"><span>{now ? now.name : `The usual: ${usual}`}</span><button className="wb-btn" onClick={() => setOpen(true)}>Change</button></div>
      {open && <Over title={`Music for ${name}`} back={name} onClose={() => setOpen(false)}><Songs name={name} usual={usual} value={now?.id} onChange={onChange} /></Over>}
    </section>
  );
}

function Songs({ name, usual, value, onChange }: { name: string; usual: string; value?: string; onChange: (id: string | undefined) => void }) {
  const s = useWorkbenchStore();
  const [playing, setPlaying] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const howl = useRef<Howl | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const stop = () => { howl.current?.unload(); howl.current = null; setPlaying(null); };
  useEffect(() => () => { howl.current?.unload(); }, []);
  const play = (t: AudioTrack) => {
    const same = playing === t.id;
    stop();
    if (same) return;
    howl.current = new Howl({ src: [t.file], loop: true, volume: 0.65, onloaderror: () => { stop(); setProblem(`${t.name} could not be played.`); } });
    howl.current.play();
    setPlaying(t.id);
  };
  const add = async (f: File) => {
    setAdding(true);
    setProblem(null);
    try {
      const parts = f.name.split('.');
      const ext = (parts.length > 1 ? parts.pop()! : 'mp3').toLowerCase();
      const label = parts.join('.').replace(/[_-]+/g, ' ').trim() || 'New song';
      const taken = new Set(useWorkbenchStore.getState().audioTracks.map((t) => t.id));
      const base = slugifyGameId(label);
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
      const { json } = await call<{ ok?: boolean; tracks?: AudioTrack[]; error?: string }>('/api/workbench/audio/upload', { id, name: label, ext, role: 'chosen', base64: await readFile(f) });
      if (!json?.ok) throw new Error(json?.error ?? 'The song could not be added.');
      s.setAudioTracks(json.tracks ?? []);
      onChange(id);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'The song could not be added.');
    } finally {
      setAdding(false);
    }
  };
  return (
    <div className="narrow">
      <h1>Music for {name}</h1>
      <div className="songs">
        <div data-on={!value}><span /><span><strong>The usual</strong><small>{usual}</small></span><button className="wb-btn" disabled={!value} onClick={() => onChange(undefined)}>{value ? 'Use this' : '✓ Plays here'}</button></div>
        {s.audioTracks.map((t) => (
          <div key={t.id} data-on={t.id === value}>
            <button className="wb-btn" aria-label={`${playing === t.id ? 'Stop' : 'Play'} ${t.name}`} onClick={() => play(t)}>{playing === t.id ? '■' : '▶'}</button>
            <strong>{t.name}</strong>
            <button className="wb-btn" disabled={t.id === value} onClick={() => onChange(t.id)}>{t.id === value ? '✓ Plays here' : 'Use this'}</button>
          </div>
        ))}
      </div>
      {problem && <span className="warn-text" role="alert">{problem}</span>}
      <div><button className="wb-btn" disabled={adding} onClick={() => file.current?.click()}>{adding ? 'Adding…' : '+ Add a song from my computer'}</button></div>
      <input ref={file} type="file" hidden accept=".mp3,.ogg,.wav,.m4a" aria-label="Song file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f); }} />
    </div>
  );
}
