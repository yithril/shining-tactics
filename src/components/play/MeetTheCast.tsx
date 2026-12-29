import { useEffect, useRef, useState } from 'react';
import { audioManager } from '../../engine/audio';
import { lookOf } from '../../engine/looks';
import type { AssetManifestEntry, CharacterDef } from '../../schemas/gameSchemas';
import { FacePicture } from '../Figure';

const COLS = 6;

/** Everyone who can join, with the class they start as. Opened from the title. */
export function MeetTheCast({ characters, assets, onBack }: { characters: readonly CharacterDef[]; assets: readonly AssetManifestEntry[]; onBack: () => void }) {
  const heroes = characters.filter((c) => c.kit && c.portraitAssetId);
  const [at, setAt] = useState(0);
  const faces = useRef<Array<HTMLButtonElement | null>>([]);
  const shown = heroes[at];
  const pick = (n: number) => {
    if (n === at || !heroes[n]) return;
    audioManager.playSfx('ui_move');
    setAt(n);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[e.key];
      if (step) {
        e.preventDefault();
        faces.current[at + step]?.scrollIntoView({ block: 'nearest' });
        pick(at + step);
      } else if (e.key === 'Escape' || e.key === 'x') {
        audioManager.playSfx('ui_cancel');
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!shown) return null;
  return (
    <div className="meet">
      <div className="meet-one">
        <div className="meet-picture" key={shown.id}><FacePicture look={lookOf(shown)} assets={assets} alt={shown.name} /></div>
        <div className="meet-name"><strong>{shown.name}</strong><span>{shown.kit!.className}</span></div>
        <button className="meet-back" onClick={() => { audioManager.playSfx('ui_cancel'); onBack(); }}>Back</button>
      </div>
      <div className="meet-all">
        {heroes.map((c, i) => (
          <button key={c.id} ref={(el) => { faces.current[i] = el; }} aria-label={`${c.name}, ${c.kit!.className}`} aria-pressed={i === at} onPointerEnter={(e) => e.pointerType === 'mouse' && pick(i)} onClick={() => pick(i)}>
            <FacePicture look={lookOf(c)} assets={assets} />
          </button>
        ))}
      </div>
    </div>
  );
}
