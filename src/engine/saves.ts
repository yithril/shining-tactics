import { del, get, set } from 'idb-keyval';
import type { EconomyState } from './economy';
import type { RosterState } from './roster';
import { createStoryState, type StoryState } from './storyEngine';

const SAVE_KEY = 'shining_tactics_save_v1';

export interface GameSave {
  version: 2;
  savedAt: string;
  story: StoryState;
  roster: Omit<RosterState, 'candidates'>;
  economy: EconomyState;
}

/** Saves from before towns came from map data: keep the Force, gold, items and story moments. */
export function upgradeSave(raw: unknown): GameSave | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (s.version === 2) return s as unknown as GameSave;
  if (!Array.isArray(s.activeIds)) return null;
  const inventory = (s.inventory ?? []) as EconomyState['inventory'];
  const highest = Math.max(0, ...inventory.map((i) => Number(i.instanceId.split('_')[1]) || 0));
  return {
    version: 2,
    savedAt: String(s.savedAt ?? ''),
    story: { ...createStoryState(), flags: (s.unlockedFlags ?? []) as string[] },
    roster: {
      activeIds: s.activeIds as string[],
      bonds: (s.bonds ?? {}) as Record<string, number>,
      promotions: (s.promotions ?? {}) as Record<string, string[]>,
      progress: {},
      met: [],
      fallen: [],
    },
    economy: {
      gold: Number(s.gold ?? 0),
      inventory,
      hqSpecialists: ['garrick'],
      nextInstanceNum: highest + 1,
      worn: {},
    },
  };
}

export async function saveGame(data: GameSave): Promise<void> {
  await set(SAVE_KEY, data);
}

export async function loadGame(): Promise<GameSave | null> {
  return upgradeSave(await get(SAVE_KEY));
}

export async function clearGameSave(): Promise<void> {
  await del(SAVE_KEY);
}
