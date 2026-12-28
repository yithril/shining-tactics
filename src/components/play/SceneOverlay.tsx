import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GameSession } from '../../engine/gameSession';
import { lookOf } from '../../engine/looks';
import { getMemberPromotion } from '../../engine/roster';
import { FacePicture, MapPicture } from '../Figure';
import { audioManager } from '../../engine/audio';
import { dressed } from '../../engine/townEngine';
import { resolveAssetUrl } from '../../engine/publish';
import type { AssetManifestEntry } from '../../schemas/gameSchemas';

/** Shows a line letter by letter. `finish` shows the rest at once. */
function useTyped(text: string, speed: number) {
  const [at, setAt] = useState({ text, shown: 0 });
  const shown = at.text === text ? at.shown : 0;
  useEffect(() => {
    const began = performance.now();
    let frame = 0;
    const tick = () => {
      const n = Math.min(text.length, Math.floor(((performance.now() - began) / 1000) * speed));
      setAt((was) => (was.text === text && was.shown >= n ? was : { text, shown: n }));
      if (n < text.length) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, speed]);
  return { shown, typing: shown < text.length, finish: () => setAt({ text, shown: text.length }) };
}

export function TalkBox({ name, text, picture, shown = text.length, children }: { name: string; text: string; picture?: ReactNode; shown?: number; children?: ReactNode }) {
  return (
    <div className="wb-retro-box talk-box">
      {picture}
      <div>
        {name && <b>{name}</b>}
        {/* The hidden rest keeps words from jumping to the next line as they are typed. */}
        <p aria-label={text}>
          <span aria-hidden="true">{text.slice(0, shown)}<span style={{ visibility: 'hidden' }}>{text.slice(shown)}</span>{shown >= text.length && !children && <i className="talk-more">▼</i>}</span>
        </p>
        {children}
      </div>
    </div>
  );
}

/** Someone's portrait, or how they look on the map when they have no portrait. */
export function TalkPicture({ data, assets, who, roster }: { data: Pick<GameSession['data'], 'campaign' | 'characters' | 'townMaps'>; assets: readonly AssetManifestEntry[]; who: string; roster?: GameSession['roster'] }) {
  if (who === 'storyteller') {
    const { portraitAssetId } = data.campaign.storyteller;
    return portraitAssetId ? <FacePicture look={{ portraitAssetId }} assets={assets} /> : null;
  }
  const c = data.characters.find((x) => x.id === who);
  const look = c ? lookOf(c, roster && getMemberPromotion(roster, who)) : undefined;
  if (look?.portraitAssetId) return <FacePicture look={look} assets={assets} />;
  const thing = data.townMaps.flatMap((t) => t.things).map((t) => dressed(t, data.characters)).find((t) => t.id === who);
  if (thing && assets.some((a) => a.id === thing.portraitAssetId)) return <FacePicture look={{ portraitAssetId: thing.portraitAssetId }} assets={assets} />;
  const map = look ?? (thing?.assetId ? { palette: BLANK, mood: 'hero' as const, mounted: false, assetId: thing.assetId } : undefined);
  return map?.assetId ? <MapPicture look={map} assets={assets} size={96} /> : null;
}
const BLANK = { primary: '#5a6378', secondary: '#4a352a', cape: '#5a6378', accent: '#f0c44d' };

/** The night sky the storyteller speaks from. */
export function StoryStage({ picture }: { picture?: string }) {
  return <div className="story-stage">{picture && <img className="wb-pixel" src={resolveAssetUrl(picture)} alt="" onLoad={(e) => { e.currentTarget.dataset.wide = String(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight * 1.2); }} />}</div>;
}

/** Talking, title cards and the save question, on top of the game picture. */
export function SceneOverlay({ session, assets, onSave }: {
  session: GameSession;
  assets: readonly AssetManifestEntry[];
  onSave: () => Promise<boolean>;
}) {
  const overlay = session.overlay;
  const [saving, setSaving] = useState<'ask' | 'busy' | 'failed'>('ask');
  const [yes, setYes] = useState(true);
  const [at, setAt] = useState(0);
  const act = useRef<() => void>(() => undefined);
  const typed = useTyped(overlay?.kind === 'say' || overlay?.kind === 'ask' ? overlay.text : '', session.data.settings.textSpeed);

  const goOn = (answer = 0) => {
    setSaving('ask');
    setYes(true);
    setAt(0);
    if (overlay?.kind === 'ask') session.answer(answer);
    else session.advance();
  };
  const choose = (save: boolean) => {
    if (saving === 'busy') return;
    if (!save || saving === 'failed') return goOn();
    setSaving('busy');
    void onSave().then((ok) => (ok ? goOn() : setSaving('failed')));
  };
  act.current = () => {
    if (!overlay) return;
    // The first press shows the whole line, the next one moves on.
    if (typed.typing) return typed.finish();
    audioManager.playSfx('ui_confirm');
    if (overlay.kind === 'save') choose(yes);
    else if (overlay.kind === 'ask') goOn(at);
    else goOn();
  };

  useEffect(() => {
    if (!overlay) return;
    // Runs before the game sees the key, so the hero stays put while people talk.
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return;
      e.stopPropagation();
      e.preventDefault();
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'].includes(e.key)) {
        setYes((v) => !v);
        const { answers } = overlay.kind === 'ask' ? overlay : { answers: [] };
        const by = ['ArrowLeft', 'ArrowUp', 'a', 'w'].includes(e.key) ? -1 : 1;
        if (answers.length) setAt((n) => (n + by + answers.length) % answers.length);
      }
      else if (!e.repeat && ['Enter', ' ', 'z', 'Z'].includes(e.key)) act.current();
    };
    window.addEventListener('keydown', onKey, true);
    let held = true;
    let frame = 0;
    const pollPad = () => {
      const down = Boolean(navigator.getGamepads?.()[0]?.buttons[0]?.pressed);
      if (down && !held) act.current();
      held = down;
      frame = requestAnimationFrame(pollPad);
    };
    frame = requestAnimationFrame(pollPad);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      cancelAnimationFrame(frame);
    };
  }, [overlay]);

  if (!overlay) return null;
  if (overlay.kind === 'save') {
    return (
      <div className="scene-overlay" role="dialog" aria-label="Save">
        <div className="wb-retro-box talk-box">
          <div>
            <p>{saving === 'failed' ? 'The save did not work in this browser.' : 'Save your journey?'}</p>
            <span className="talk-choices">
              {saving === 'failed' ? (
                <button onClick={() => goOn()}>Go on</button>
              ) : (
                <>
                  <button data-on={yes} disabled={saving === 'busy'} onClick={() => choose(true)}>Yes</button>
                  <button data-on={!yes} disabled={saving === 'busy'} onClick={() => choose(false)}>No</button>
                </>
              )}
            </span>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="scene-overlay" data-kind={overlay.kind} onClick={() => { if (overlay.kind !== 'ask' || typed.typing) act.current(); }} aria-live="polite">
      {overlay.kind === 'title' ? (
        <h2>{overlay.text}</h2>
      ) : (
        <TalkBox name={overlay.name} text={overlay.text} shown={typed.shown} picture={<TalkPicture data={session.data} assets={assets} who={overlay.who} roster={session.roster} />}>
          {overlay.kind === 'ask' && (
            <span className="talk-choices" style={typed.typing ? { visibility: 'hidden' } : undefined}>
              {overlay.answers.map((a, n) => <button key={n} data-on={n === at} onPointerEnter={() => setAt(n)} onClick={(e) => { e.stopPropagation(); audioManager.playSfx('ui_confirm'); goOn(n); }}>{a || '…'}</button>)}
            </span>
          )}
        </TalkBox>
      )}
    </div>
  );
}
