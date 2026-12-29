import { useEffect, useState } from 'react';
import { audioManager } from '../../engine/audio';
import { faceFrame } from '../../engine/faceFrame';
import { lookOf } from '../../engine/looks';
import type { AssetManifestEntry, CharacterDef } from '../../schemas/gameSchemas';
import { resolveAssetUrl } from '../../engine/publish';
import { FacePicture } from '../Figure';

const COLS = 4;
/** How many heroes fit under the leader before the page is turned. */
const PER_PAGE = 12;

/** Shows the right part of a portrait in a space of this shape. */
const framed = (c: CharacterDef, shape: number, close: boolean) => {
  const f = faceFrame(c.head, shape, close);
  return { width: `${100 / f.w}%`, left: `${(-100 * f.x) / f.w}%`, top: `${(-100 * f.y) / f.h}%` };
};

/** The whole team: the leader set apart on top, then everyone who can join by name, with the class they start as. Opened from the title. */
export function MeetTheCast({ characters, assets, onBack }: { characters: readonly CharacterDef[]; assets: readonly AssetManifestEntry[]; onBack: () => void }) {
  // The leader is number 0, above the rows of the others.
  const heroes = characters.filter((c) => c.kit && c.portraitAssetId).sort((a, b) => Number(b.isLeader) - Number(a.isLeader) || a.name.localeCompare(b.name));
  const [at, setAt] = useState(0);
  const [page, setPage] = useState(0);
  const shown = heroes[at];
  const pick = (n: number) => {
    if (n === at || !heroes[n]) return;
    audioManager.playSfx('ui_move');
    setAt(n);
    if (n) setPage(Math.floor((n - 1) / PER_PAGE));
  };
  const pages = Math.ceil((heroes.length - 1) / PER_PAGE);
  const first = 1 + page * PER_PAGE;
  const turn = (n: number) => pick(1 + n * PER_PAGE);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[e.key];
      if (step) {
        e.preventDefault();
        pick(at === 0 ? Number(step > 0) : Math.min(heroes.length - 1, Math.max(0, at + step)));
      } else if (e.key === 'Escape' || e.key === 'x') {
        audioManager.playSfx('ui_cancel');
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!shown) return null;
  const book = assets.find((a) => a.id === 'heroes_book');
  const card = (c: CharacterDef, i: number) => (
    <button key={c.id} className={i ? undefined : 'meet-leader'} aria-pressed={i === at} onPointerEnter={(e) => e.pointerType === 'mouse' && pick(i)} onClick={() => pick(i)}>
      <span className="meet-face"><FacePicture look={lookOf(c)} assets={assets} style={framed(c, i ? 1.4 : 1, true)} /></span>
      <span className="meet-label">{!i && <em>Leader</em>}<strong>{c.name}</strong><small>{c.kit!.className}</small></span>
    </button>
  );
  return (
    <div className="meet">
      {book && <img className="meet-book wb-pixel" src={resolveAssetUrl(book.file)} alt="" />}
      <div className="meet-one">
        <div className="meet-picture" key={shown.id}><FacePicture look={lookOf(shown)} assets={assets} alt={shown.name} style={framed(shown, 0.8, false)} /></div>
        <div className="meet-name"><strong>{shown.name}</strong><span>{shown.kit!.className}</span></div>
        <button className="meet-back" onClick={() => { audioManager.playSfx('ui_cancel'); onBack(); }}>Back</button>
      </div>
      <div className="meet-team">
        {card(heroes[0], 0)}
        <div className="meet-all" key={page}>{heroes.slice(first, first + PER_PAGE).map((c, i) => card(c, first + i))}</div>
        <div className="meet-pages">
          <button aria-label="Page before" disabled={page === 0} onClick={() => turn(page - 1)}>◀</button>
          <span>{page + 1} of {pages}</span>
          <button aria-label="Next page" disabled={page === pages - 1} onClick={() => turn(page + 1)}>▶</button>
        </div>
      </div>
    </div>
  );
}
