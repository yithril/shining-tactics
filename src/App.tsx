import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { GamePlayer } from './components/play/GamePlayer';
import { saveNow, startAutosave, useSaveState } from './components/workbench/autosave';
import { CastPage } from './components/workbench/CastPage';
import { useJobs } from './components/workbench/heroMaker';
import { Gallery } from './components/workbench/Gallery';
import { Library } from './components/workbench/Library';
import { PlacePage } from './components/workbench/Place';
import { PublishView } from './components/workbench/PublishView';
import { go, swapTo, useRoute } from './components/workbench/routes';
import { ScenePage, StoryHome } from './components/workbench/StoryStops';
import { useWorkbenchStore } from './store/workbenchStore';
import type { AssetManifestEntry, AudioTrack } from './schemas/gameSchemas';
import './styles/workbench.css';

const LAST = 'workbench.lastPlace';
const lastPlace = () => { try { return window.localStorage.getItem(LAST); } catch { return null; } };

export function App() {
  const store = useWorkbenchStore();
  const { setApprovedAssets, setAudioTracks } = store;
  const [page, id, more] = useRoute();
  const [playing, setPlaying] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const undoCount = useStore(useWorkbenchStore.temporal, (s) => s.pastStates.length);
  const redoCount = useStore(useWorkbenchStore.temporal, (s) => s.futureStates.length);
  const save = useSaveState();
  const drawing = useJobs((s) => Object.values(s.jobs).filter((j) => j.doing).map((j) => j.name).join(', '));

  const maps = [...store.battleMaps, ...store.townMaps, store.worldMap];
  const [last, setLast] = useState(lastPlace);
  const place = maps.find((m) => m.id === last) ?? store.townMaps[0];

  useEffect(startAutosave, []);

  // Opens on the map you were last building.
  useEffect(() => { if (!page) swapTo(`place/${place.id}`); }, [page, place.id]);
  useEffect(() => {
    if (page !== 'place' || !id) return;
    setLast(id);
    try { window.localStorage.setItem(LAST, id); } catch { /* It just opens on another map next time. */ }
  }, [page, id]);

  useEffect(() => {
    const read = async <T,>(url: string): Promise<T | null> => fetch(url).then((r) => r.json() as Promise<T>).catch(() => null);
    void read<{ configured?: boolean }>('/api/pixellab/status').then((j) => setConfigured(Boolean(j?.configured)));
    void read<{ approved?: AssetManifestEntry[] }>('/api/workbench/assets').then((j) => j?.approved && setApprovedAssets(j.approved));
    void read<{ tracks?: AudioTrack[] }>('/api/workbench/audio').then((j) => j?.tracks && setAudioTracks(j.tracks));
  }, [setApprovedAssets, setAudioTracks]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || playing) return;
      const key = e.key.toLowerCase();
      if (key === 's') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); void saveNow(); return; }
      // Inside a text box, undo is about the words being typed.
      if ((e.target as HTMLElement).closest('input:not([type=range]):not([type=checkbox]), textarea')) return;
      if (key === 'z') { e.preventDefault(); useWorkbenchStore.temporal.getState()[e.shiftKey ? 'redo' : 'undo'](); }
      if (key === 'y') { e.preventDefault(); useWorkbenchStore.temporal.getState().redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playing]);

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

  const here = page === 'place' && maps.some((m) => m.id === id) ? id : null;
  const section = page === 'scene' || page === 'publish' ? 'story' : page;
  const tab = (to: string, label: string, is: string) => <button aria-current={section === is ? 'page' : undefined} onClick={() => go(to)}>{label}</button>;
  return (
    <div className="wb-app">
      <header>
        <nav aria-label="Workbench">
          {tab(`place/${place.id}`, page === 'place' ? 'Map' : `‹ ${place.name}`, 'place')}
          {tab('story', 'Story', 'story')}
          {tab('cast', 'Cast', 'cast')}
          {tab('library', 'Library', 'library')}
          {tab('gallery', 'Gallery', 'gallery')}
        </nav>
        <span className="status" role="status">{drawing ? `Drawing ${drawing}…` : ''} {save.problem ? <b className="warn-text">{save.problem}</b> : save.saved ? 'Saved' : 'Saving…'}</span>
        <button className="wb-btn" disabled={!undoCount} onClick={() => useWorkbenchStore.temporal.getState().undo()}>Undo</button>
        {redoCount > 0 && <button className="wb-btn" onClick={() => useWorkbenchStore.temporal.getState().redo()}>Redo</button>}
        <button className="wb-btn wb-btn-primary" onClick={() => setPlaying(here ?? 'story')}>{here ? 'Play from here' : 'Play'}</button>
      </header>
      {page === 'place' && <PlacePage id={id} />}
      {page === 'story' && <StoryHome />}
      {page === 'scene' && <ScenePage id={id} />}
      {page === 'publish' && <PublishView />}
      {page === 'cast' && <CastPage id={id} />}
      {page === 'gallery' && <Gallery shelf={id} />}
      {page === 'library' && <Library shelf={id} id={more} configured={configured} />}
    </div>
  );
}
