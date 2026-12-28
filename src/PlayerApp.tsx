import { useEffect, useMemo, useState } from 'react';
import { GamePlayer } from './components/play/GamePlayer';
import { loadValidatedGameData } from './data';
import { demoData } from './demo';
import { resolveAssetUrl } from './engine/publish';
import type { AssetManifestEntry, AudioTrack } from './schemas/gameSchemas';

async function readList<T>(path: string): Promise<T[]> {
  try {
    const res = await fetch(resolveAssetUrl(path));
    const json: unknown = res.ok ? await res.json() : [];
    return Array.isArray(json) ? (json as T[]) : [];
  } catch {
    return [];
  }
}

/** The published game: just the player, no Workbench. */
export function PlayerApp() {
  const data = useMemo(() => demoData(loadValidatedGameData()), []);
  const [media, setMedia] = useState<{ assets: AssetManifestEntry[]; tracks: AudioTrack[] } | null>(null);
  useEffect(() => {
    void Promise.all([
      readList<AssetManifestEntry>('/assets/approved/manifest.json'),
      readList<AudioTrack>('/assets/approved/audio/manifest.json'),
    ]).then(([assets, tracks]) => setMedia({ assets, tracks }));
  }, []);
  if (!media) return null;
  return (
    <div className="demo">
      <GamePlayer demo data={data} approvedAssets={media.assets} audioTracks={media.tracks} />
    </div>
  );
}
