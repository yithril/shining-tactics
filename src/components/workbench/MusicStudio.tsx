import { useEffect, useRef, useState } from 'react';
import { Howl } from 'howler';
import { slugifyGameId } from '../../engine/idRegistry';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { AudioRole, AudioTrack, BattleMusicMode } from '../../schemas/gameSchemas';

const AUDIO_ROLES: Array<{ value: AudioRole; label: string }> = [
  { value: 'battle_default', label: 'Battles' },
  { value: 'battle_variant', label: 'Battles (variety)' },
  { value: 'battle_boss', label: 'Boss battles' },
  { value: 'town', label: 'Towns' },
  { value: 'hq', label: 'HQ' },
  { value: 'world_map', label: 'World map' },
  { value: 'cutscene', label: 'Attack scenes and story' },
  { value: 'title', label: 'Title screen' },
  { value: 'chosen', label: 'Only where I choose it' },
];

const BATTLE_MUSIC_MODES: Array<{ value: BattleMusicMode; label: string }> = [
  { value: 'single', label: 'Always the same' },
  { value: 'rotate', label: 'Take turns' },
  { value: 'random', label: 'Random' },
  { value: 'boss_override', label: 'Boss song for bosses, random for the rest' },
];

export function MusicStudio() {
  const audioTracks = useWorkbenchStore((s) => s.audioTracks);
  const setAudioTracks = useWorkbenchStore((s) => s.setAudioTracks);
  const battleMusicMode = useWorkbenchStore((s) => s.battleMusicMode);
  const setBattleMusicMode = useWorkbenchStore((s) => s.setBattleMusicMode);
  const updateAudioTrack = useWorkbenchStore((s) => s.updateAudioTrack);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [trackName, setTrackName] = useState('');
  const [trackRole, setTrackRole] = useState<AudioRole>('battle_default');
  const [loopStartMs, setLoopStartMs] = useState(0);
  const [loopEndMs, setLoopEndMs] = useState(0);
  const [weight, setWeight] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const previewHowlRef = useRef<Howl | null>(null);

  useEffect(() => () => {
    previewHowlRef.current?.stop();
    previewHowlRef.current?.unload();
  }, []);

  const handleUploadAudio = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Could not read audio file'));
        reader.readAsDataURL(selectedFile);
      });
      const parts = selectedFile.name.split('.');
      const ext = (parts.length > 1 ? parts.pop()! : 'mp3').toLowerCase();
      const baseLabel = trackName.trim() || parts.join('.') || 'custom_track';
      const id = slugifyGameId(baseLabel);

      const res = await fetch('/api/workbench/audio/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          name: baseLabel,
          ext,
          role: trackRole,
          loopStartMs,
          loopEndMs,
          weight,
          base64: dataUrl,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; tracks?: AudioTrack[]; error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Audio upload failed.');
        return;
      }
      setAudioTracks(json.tracks ?? []);
      setSelectedFile(null);
      setTrackName('');
      setStatusMsg(`Uploaded "${baseLabel}" (${trackRole}) to public/assets/approved/audio/`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Audio upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleUpdateAudioTrack = async (track: AudioTrack, patch: Partial<AudioTrack>) => {
    updateAudioTrack(track.id, patch);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/workbench/audio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: track.id, ...patch }),
      });
      const json = (await res.json()) as { ok?: boolean; tracks?: AudioTrack[]; error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Could not save audio settings.');
        return;
      }
      if (Array.isArray(json.tracks)) setAudioTracks(json.tracks);
      setStatusMsg(`Saved "${track.name}" ✓`);
    } catch {
      setErrorMsg('Audio save endpoint unavailable (dev mode only).');
    }
  };

  const handleDeleteAudio = async (id: string) => {
    if (playingTrackId === id) {
      previewHowlRef.current?.stop();
      previewHowlRef.current?.unload();
      previewHowlRef.current = null;
      setPlayingTrackId(null);
    }
    const res = await fetch('/api/workbench/audio/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    const json = (await res.json()) as { ok?: boolean; tracks?: AudioTrack[] };
    if (json.ok) setAudioTracks(json.tracks ?? []);
  };

  const togglePreviewTrack = (track: AudioTrack) => {
    if (playingTrackId === track.id) {
      previewHowlRef.current?.stop();
      previewHowlRef.current?.unload();
      previewHowlRef.current = null;
      setPlayingTrackId(null);
      return;
    }
    previewHowlRef.current?.stop();
    previewHowlRef.current?.unload();
    const howl = new Howl({
      src: [track.file],
      loop: true,
      volume: 0.65,
    });
    previewHowlRef.current = howl;
    howl.play();
    setPlayingTrackId(track.id);
  };

  return (
    <div className="stack">
      {statusMsg && <div className="wb-subcard" role="status">{statusMsg}</div>}
      {errorMsg && <div className="wb-subcard warn" role="alert">{errorMsg}</div>}
      {/* Battle Music Rule Selector */}
      <section className="wb-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 15, color: 'var(--gold)' }}>Battle music</strong>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {BATTLE_MUSIC_MODES.map((m) => (
            <button
              key={m.value}
              className={`wb-btn ${battleMusicMode === m.value ? 'wb-btn-gold' : ''}`}
              onClick={() => setBattleMusicMode(m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </section>

      {/* Upload Track Form */}
      <section className="wb-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <strong style={{ fontSize: 15 }}>Add music</strong>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
          <label className="wb-label">
            Music file
            <input
              className="wb-input"
              type="file"
              accept=".mp3,.ogg,.wav,.m4a"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setSelectedFile(f);
                if (f && !trackName) setTrackName(f.name.replace(/\.[^.]+$/, ''));
              }}
            />
          </label>
          <label className="wb-label">
            Name
            <input className="wb-input" placeholder="e.g. Frozen Bridge Theme" value={trackName} onChange={(e) => setTrackName(e.target.value)} />
          </label>
          <label className="wb-label">
            Plays in
            <select className="wb-select" value={trackRole} onChange={(e) => setTrackRole(e.target.value as AudioRole)}>
              {AUDIO_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="wb-label">
            Loop starts at (ms)
            <input className="wb-input" type="number" min={0} value={loopStartMs} onChange={(e) => setLoopStartMs(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <label className="wb-label">
            Loop ends at (ms, 0 = the end)
            <input className="wb-input" type="number" min={0} value={loopEndMs} onChange={(e) => setLoopEndMs(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <label className="wb-label">
            How often (1 to 10)
            <input className="wb-input" type="number" min={1} max={10} value={weight} onChange={(e) => setWeight(Math.min(10, Math.max(1, Number(e.target.value) || 1)))} />
          </label>
        </div>
        <div>
          <button className="wb-btn wb-btn-primary" disabled={!selectedFile || uploading} onClick={handleUploadAudio}>
            {uploading ? 'Adding…' : 'Add'}
          </button>
        </div>
      </section>

      {/* Uploaded Track Library */}
      <section className="wb-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 14, color: 'var(--success)' }}>Your music ({audioTracks.length})</strong>
        </div>
        {audioTracks.length === 0 ? (
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
            No music yet.
          </span>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {audioTracks.map((t) => (
              <div key={t.id} className="wb-subcard" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button className="wb-btn wb-btn-primary" style={{ padding: '4px 10px' }} onClick={() => togglePreviewTrack(t)}>
                    {playingTrackId === t.id ? '■ Stop' : '▶ Play'}
                  </button>
                  <strong>{t.name}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <select
                    className="wb-select"
                    value={t.role}
                    onChange={(e) => void handleUpdateAudioTrack(t, { role: e.target.value as AudioRole })}
                  >
                    {AUDIO_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  <input
                    className="wb-input"
                    type="number"
                    min={1}
                    max={10}
                    title="Weight"
                    style={{ width: 54 }}
                    value={t.weight}
                    onChange={(e) =>
                      void handleUpdateAudioTrack(t, { weight: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })
                    }
                  />
                  <button className="wb-btn wb-btn-danger" onClick={() => handleDeleteAudio(t.id)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
