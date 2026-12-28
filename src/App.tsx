import { useEffect, useMemo, useState } from 'react';
import { useStore } from 'zustand';
import { GamePlayer } from './components/play/GamePlayer';
import { UiStyleKitView } from './components/UiStyleKitView';
import { AssetStudio } from './components/workbench/AssetStudio';
import { CharacterEditor } from './components/workbench/CharacterEditor';
import { CutsceneLab } from './components/workbench/CutsceneLab';
import { MapEditor } from './components/workbench/MapEditor';
import { PublishView } from './components/workbench/PublishView';
import { RulesEditor, type RulesTab } from './components/workbench/RulesEditor';
import { StoryEditor } from './components/workbench/StoryEditor';
import { audioManager } from './engine/audio';
import { useWorkbenchStore } from './store/workbenchStore';
import type { AssetManifestEntry, AudioTrack } from './schemas/gameSchemas';
import './styles/workbench.css';

import roadmapMd from '../docs/tasks/00-roadmap.md?raw';
import phase1Md from '../docs/tasks/01-scaffold-and-schemas.md?raw';
import phase2Md from '../docs/tasks/02-vertical-slice-battle.md?raw';
import phase3Md from '../docs/tasks/03-towns-hq-and-saves.md?raw';
import phase4Md from '../docs/tasks/04-minimalist-workbench.md?raw';
import phase5Md from '../docs/tasks/05-publish-pipeline.md?raw';
import phase6Md from '../docs/tasks/06-no-code-workbench.md?raw';

type View = 'art' | 'rules' | 'cast' | 'battle' | 'town' | 'story' | 'publish' | 'cutscene' | 'world' | 'uikit' | 'tasks';

const STEPS: Array<{ id: View; label: string }> = [
  { id: 'art', label: 'Make art' },
  { id: 'rules', label: 'Set the rules' },
  { id: 'cast', label: 'Create characters' },
  { id: 'battle', label: 'Build battles' },
  { id: 'town', label: 'Build towns' },
  { id: 'story', label: 'Put the story in order' },
  { id: 'publish', label: 'Publish' },
];
const TOOLS: Array<{ id: View; label: string }> = [
  { id: 'world', label: 'World map' },
  { id: 'cutscene', label: 'Cutscene Lab' },
  { id: 'uikit', label: 'UI style kit' },
  { id: 'tasks', label: 'Progress' },
];

const TASK_DOCS = [
  { id: '06', title: 'No-code Workbench', content: phase6Md },
  { id: '00', title: 'Roadmap', content: roadmapMd },
  { id: '01', title: 'Scaffold', content: phase1Md },
  { id: '02', title: 'First battle', content: phase2Md },
  { id: '03', title: 'Towns and saves', content: phase3Md },
  { id: '04', title: 'First Workbench', content: phase4Md },
  { id: '05', title: 'Publishing', content: phase5Md },
];

/** Everything "Save changes" writes to disk. */
const SAVED_KEYS = [
  'disciplines', 'comboTitles', 'skills', 'tiles', 'characters', 'items', 'campaign', 'worldMap', 'battleMaps',
  'cutsceneConfig', 'townMaps', 'aiProfiles', 'storyFlags', 'storyLinks', 'gameStyle', 'settings',
] as const;

const pickSaved = (s: ReturnType<typeof useWorkbenchStore.getState>) => Object.fromEntries(SAVED_KEYS.map((k) => [k, s[k]]));

export function App() {
  const store = useWorkbenchStore();
  const { setApprovedAssets, setAudioTracks } = store;
  const [view, setView] = useState<View>('art');
  const [playing, setPlaying] = useState<string | null>(null);
  const [saved, setSaved] = useState(() => pickSaved(useWorkbenchStore.getState()));
  const [message, setMessage] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [townId, setTownId] = useState(() => store.townMaps[0].id);
  const [battleId, setBattleId] = useState(() => store.battleMaps[0].id);
  const [characterId, setCharacterId] = useState<string | null>(null);
  const [tileId, setTileId] = useState<string | null>(null);
  const [rulesTab, setRulesTab] = useState<RulesTab>('tiles');
  const [momentId, setMomentId] = useState<string | null>(null);
  const [docId, setDocId] = useState('06');
  const undoCount = useStore(useWorkbenchStore.temporal, (s) => s.pastStates.length);
  const redoCount = useStore(useWorkbenchStore.temporal, (s) => s.futureStates.length);
  const unsaved = SAVED_KEYS.some((k) => store[k] !== saved[k]);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  useEffect(() => {
    const read = async <T,>(url: string): Promise<T | null> => fetch(url).then((r) => r.json() as Promise<T>).catch(() => null);
    void read<{ configured?: boolean }>('/api/pixellab/status').then((j) => setConfigured(Boolean(j?.configured)));
    void Promise.all([
      read<{ approved?: AssetManifestEntry[] }>('/api/workbench/assets'),
      read<{ tracks?: AudioTrack[] }>('/api/workbench/audio'),
    ]).then(([assets, audio]) => {
      if (assets?.approved) setApprovedAssets(assets.approved);
      if (audio?.tracks) setAudioTracks(audio.tracks);
      // Loading these is not something to undo.
      useWorkbenchStore.temporal.getState().clear();
    });
  }, [setApprovedAssets, setAudioTracks]);

  const save = async (): Promise<boolean> => {
    // Leaving a text box stores what was typed in it.
    (document.activeElement as HTMLElement | null)?.blur();
    const payload = pickSaved(useWorkbenchStore.getState());
    let ok = false;
    try {
      const res = await fetch('/api/workbench/save-data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      ok = Boolean(res.ok && json.ok);
      if (ok) {
        setSaved(payload);
        audioManager.playSfx('coin');
      }
      setMessage(ok ? 'Saved.' : `Not saved: ${json.error ?? 'something went wrong'}`);
    } catch {
      setMessage('Not saved: the Workbench server is not running.');
    }
    window.setTimeout(() => setMessage(null), ok ? 2500 : 8000);
    return ok;
  };

  const openMap = (id: string) => {
    if (store.battleMaps.some((m) => m.id === id)) {
      setBattleId(id);
      setView('battle');
    } else if (store.worldMap.id === id) setView('world');
    else {
      setTownId(id);
      setView('town');
    }
  };
  const showMoment = (id: string) => {
    setMomentId(id);
    setView('story');
  };
  const playFrom = view === 'town' ? townId : view === 'battle' ? battleId : view === 'world' ? store.worldMap.id : 'story';

  const progress = useMemo(() => TASK_DOCS.map((d) => ({ ...d, done: (d.content.match(/^- \[x\]/gm) ?? []).length, total: (d.content.match(/^- \[[ x]\]/gm) ?? []).length })), []);

  if (playing) {
    return (
      <div className="wb-shell">
        <div className="row" style={{ marginBottom: 10 }}>
          <button className="wb-btn wb-btn-primary" onClick={() => setPlaying(null)}>‹ Back to editing</button>
          {playing !== 'story' && <button className="wb-btn" onClick={() => setPlaying('story')}>Play from the beginning</button>}
        </div>
        <GamePlayer key={playing} testing data={store} approvedAssets={store.approvedAssets} audioTracks={store.audioTracks} musicMode={store.battleMusicMode} startAt={playing} />
      </div>
    );
  }

  const link = (x: { id: View; label: string }, n?: number) => (
    <button key={x.id} aria-current={view === x.id ? 'page' : undefined} onClick={() => { setView(x.id); if (x.id === 'story') setMomentId(null); }}>
      {n !== undefined && <i>{n}</i>}{x.label}
    </button>
  );
  const doc = progress.find((d) => d.id === docId)!;

  return (
    <div className="wb-app">
      <header>
        <strong>Workbench</strong>
        {message && <span role="status">{message}</span>}
        <button className="wb-btn" disabled={!undoCount} onClick={() => useWorkbenchStore.temporal.getState().undo()}>Undo</button>
        <button className="wb-btn" disabled={!redoCount} onClick={() => useWorkbenchStore.temporal.getState().redo()}>Redo</button>
        <button className={`wb-btn ${unsaved ? 'wb-btn-success' : ''}`} onClick={() => void save()}>{unsaved ? 'Save changes' : 'Saved'}</button>
        <button className="wb-btn wb-btn-gold" onClick={() => setPlaying(playFrom)}>{playFrom === 'story' ? 'Play' : 'Play from here'}</button>
      </header>
      <nav className="wb-rail" aria-label="Workbench steps">
        {STEPS.map((x, i) => link(x, i + 1))}
        <details open={TOOLS.some((t) => t.id === view) || undefined}>
          <summary>Tools</summary>
          {TOOLS.map((x) => link(x))}
        </details>
      </nav>
      <div className="wb-main">
        {view === 'art' && <AssetStudio configured={configured} />}
        {view === 'rules' && <RulesEditor tab={rulesTab} onTab={setRulesTab} tileId={tileId} onOpenCutsceneLab={() => setView('cutscene')} />}
        {view === 'cast' && <CharacterEditor selectedId={characterId} onSelect={setCharacterId} />}
        {(view === 'battle' || view === 'town' || view === 'world') && (
          <MapEditor
            key={view}
            kind={view}
            mapId={view === 'battle' ? battleId : view === 'town' ? townId : store.worldMap.id}
            onMapId={view === 'battle' ? setBattleId : setTownId}
            onEditTile={(id) => { setTileId(id); setRulesTab('tiles'); setView('rules'); }}
            onEditCharacter={(id) => { setCharacterId(id); setView('cast'); }}
          />
        )}
        {view === 'story' && <StoryEditor onOpenMap={openMap} momentId={momentId} onMoment={setMomentId} />}
        {view === 'publish' && <PublishView unsaved={unsaved} onSave={save} onMoment={showMoment} onStory={() => { setMomentId(null); setView('story'); }} />}
        {view === 'cutscene' && <CutsceneLab />}
        {view === 'uikit' && <UiStyleKitView />}
        {view === 'tasks' && (
          <main className="stack">
            <div className="row">
              {progress.map((d) => <button key={d.id} className={`wb-btn ${d.id === docId ? 'wb-btn-gold' : ''}`} onClick={() => setDocId(d.id)}>{d.title}{d.total > 0 && ` ${d.done}/${d.total}`}</button>)}
            </div>
            <section className="wb-panel"><pre className="doc">{doc.content}</pre></section>
          </main>
        )}
      </div>
    </div>
  );
}
