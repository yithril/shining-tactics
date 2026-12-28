import { useSyncExternalStore } from 'react';
import { GameDataSchema } from '../../data';
import { useWorkbenchStore } from '../../store/workbenchStore';

const SAVED_KEYS = [
  'disciplines', 'comboTitles', 'skills', 'tiles', 'characters', 'items', 'campaign', 'worldMap', 'battleMaps',
  'cutsceneConfig', 'townMaps', 'aiProfiles', 'storyFlags', 'storyLinks', 'gameStyle', 'settings', 'stamps',
] as const;
type Key = (typeof SAVED_KEYS)[number];
const WORDS: Record<Key, string> = {
  disciplines: 'a class', comboTitles: 'a class name', skills: 'a spell', tiles: 'a tile', characters: 'someone in the cast', items: 'an item',
  campaign: 'the story', worldMap: 'the world map', battleMaps: 'a battle', cutsceneConfig: 'the battle timing', townMaps: 'a town',
  aiProfiles: 'an enemy behaviour', storyFlags: 'a story moment', storyLinks: 'a scene', gameStyle: 'the art style', settings: 'the pace settings', stamps: 'a stamp',
};
const WAIT_MS = 700;

export interface SaveState { saved: boolean; problem: string | null }
let state: SaveState = { saved: true, problem: null };
const listeners = new Set<() => void>();
const tell = (next: SaveState) => {
  if (next.saved === state.saved && next.problem === state.problem) return;
  state = next;
  listeners.forEach((l) => l());
};

/** What is on disk now. */
const onDisk: Partial<Record<Key, unknown>> = Object.fromEntries(SAVED_KEYS.map((k) => [k, useWorkbenchStore.getState()[k]]));
const changed = () => { const s = useWorkbenchStore.getState(); return SAVED_KEYS.filter((k) => s[k] !== onDisk[k]); };

let timer = 0;
let running: Promise<boolean> | null = null;

async function write(): Promise<boolean> {
  for (let keys = changed(); keys.length; keys = changed()) {
    const s = useWorkbenchStore.getState();
    const wrong = keys.find((k) => !GameDataSchema.shape[k].safeParse(s[k]).success);
    if (wrong) {
      tell({ saved: false, problem: `Not saved. Something in ${WORDS[wrong]} is empty or not right. Fix it, or press Undo.` });
      return false;
    }
    const payload = Object.fromEntries(keys.map((k) => [k, s[k]]));
    try {
      const res = await fetch('/api/workbench/save-data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error);
      Object.assign(onDisk, payload);
    } catch {
      tell({ saved: false, problem: 'Not saved. The Workbench is not answering, so check that it is still running.' });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void saveNow(), 5000);
      return false;
    }
  }
  tell({ saved: true, problem: null });
  return true;
}

/** Saves whatever changed. Only one save runs at a time. */
export function saveNow(): Promise<boolean> {
  window.clearTimeout(timer);

  running ??= write().finally(() => { running = null; });
  return running;
}

/** Starts saving by itself a moment after every change. */
export function startAutosave(): () => void {
  const stop = useWorkbenchStore.subscribe(() => {
    if (!changed().length) {
      if (!running) tell({ saved: true, problem: null });
      return;
    }
    tell({ saved: false, problem: state.problem });
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void saveNow(), WAIT_MS);
  });
  const warn = (e: BeforeUnloadEvent) => {
    (document.activeElement as HTMLElement | null)?.blur();
    if (!changed().length) return;
    void saveNow();
    e.preventDefault();
  };
  window.addEventListener('beforeunload', warn);
  return () => { stop(); window.clearTimeout(timer); window.removeEventListener('beforeunload', warn); };
}

export const useSaveState = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);

/** Several changes that count as one undo. The first may only change the project once. */
export function oneUndo(first: () => void, ...rest: Array<() => void>) {
  first();
  const history = useWorkbenchStore.temporal.getState();
  history.pause();
  try { rest.forEach((r) => r()); } finally { history.resume(); }
}
