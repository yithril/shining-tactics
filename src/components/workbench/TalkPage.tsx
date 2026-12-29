import { useEffect, useReducer, useState } from 'react';
import { GameSession } from '../../engine/gameSession';
import { hiddenBy, startsFight } from '../../engine/storyEngine';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { StoryLink, TownThing } from '../../schemas/gameSchemas';
import { SceneOverlay } from '../play/SceneOverlay';
import { Over } from './placeTools';
import { firstWords, needsWords, SceneSteps, STEP_NAMES, stepLine, Waits } from './SceneSteps';
import { MapThumb } from './StoryStops';
import { Tip } from './ui';

export const talksOf = (links: readonly StoryLink[], mapId: string, who: string) => links.filter((l) => l.mapId === mapId && l.when === 'talk' && l.target === who);

/** Parts of a talk that must not get lost when someone says something new: their shop, and saving. */
export const keepsWorking = (link?: StoryLink): StoryLink['steps'] => link?.steps.filter((x) => x.do === 'shop' || x.do === 'save') ?? [];

/** Everything one person can say: which talk comes when on the left, the chosen one on the right. */
export function TalkPage({ thing, mapId, start }: { thing: TownThing; mapId: string; start?: string }) {
  const s = useWorkbenchStore();
  const [at, setAt] = useState(start);
  const [trying, setTrying] = useState(false);
  const talks = talksOf(s.storyLinks, mapId, thing.id);
  const link = talks.find((l) => l.id === at) ?? talks[0];
  const usual = talks.find((l) => !l.onlyIf?.length && !startsFight(l));
  const add = () => setAt(s.addLink({ mapId, when: 'talk', target: thing.id, onlyIf: talks.length ? [{ flag: '' }] : undefined, steps: [{ do: 'say', who: thing.id, text: '' }, ...keepsWorking(usual)] }, `${thing.id}_talk`));
  const save = (p: Partial<StoryLink>) => s.saveLink({ ...link, ...p });
  const above = link && hiddenBy(s.storyLinks, link);
  const n = talks.indexOf(link);
  return (
    <div className="talks">
      <nav className="stack" aria-label={`All talks with ${thing.name}`}>
        <div className="with-tip"><h1>{thing.name}</h1>{talks.length > 1 && <Tip>The game goes from the bottom up and uses the first talk that fits.</Tip>}</div>
        {talks.map((l, i) => (
          <button key={l.id} className="talk-tab" aria-current={l === link || undefined} onClick={() => setAt(l.id)}>
            <i>{i + 1}</i>
            <span><b>{needsWords(s, l)}</b><small>{firstWords(s, l.steps)}</small>{hiddenBy(s.storyLinks, l) && <small className="warn-text">Never used</small>}</span>
          </button>
        ))}
        <div><button className="wb-btn" onClick={add}>{talks.length ? '+ They say something else later' : '+ What they say'}</button></div>
        {talks.length > 1 && <small>If more than one fits, the lowest is used.</small>}
      </nav>
      {link && (
        <section className="stack" key={link.id} aria-label={`Talk ${n + 1}`}>
          <div className="between">
            <h2>When do they say this?</h2>
            <button className="wb-btn wb-btn-primary" onClick={() => setTrying(true)}>▶ Try this talk</button>
          </div>
          <Waits link={link} />
          {above && <span className="warn-text">Talk {talks.indexOf(above) + 1} is lower and always fits too, so this one is never used. Move this one down, or choose what talk {talks.indexOf(above) + 1} waits for.</span>}
          <h2>What happens</h2>
          <SceneSteps steps={link.steps} mapId={mapId} speaker={thing.id} roomy onChange={(steps) => save({ steps })} />
          <div className="row talk-foot">
            <button className="wb-btn" disabled={n === 0} onClick={() => s.moveLink(link.id, -1)}>Move up</button>
            <button className="wb-btn" disabled={n === talks.length - 1} onClick={() => s.moveLink(link.id, 1)}>Move down</button>
            <button className="wb-btn wb-btn-danger" onClick={() => { s.removeLink(link.id); setAt(talks[n - 1]?.id); }}>Delete this talk</button>
          </div>
        </section>
      )}
      {trying && link && <Over title="Try this talk" back={`${thing.name}'s talks`} onClose={() => setTrying(false)}><TryTalk link={link} /></Over>}
    </div>
  );
}

/** Plays one talk by itself, as if everything it waits for had happened. */
function TryTalk({ link }: { link: StoryLink }) {
  const s = useWorkbenchStore();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [session] = useState(() => new GameSession(s, { testing: true, onChange: redraw }));
  useEffect(() => session.tryLink(link), [session, link]);
  const did = (session.tried ?? []).filter((x) => !['say', 'ask', 'emote', 'title', 'music'].includes(x.do));
  return (
    <div className="narrow">
      <div className="play-frame">
        <div className="try-map"><MapThumb id={link.mapId} /></div>
        <SceneOverlay session={session} assets={s.approvedAssets} onSave={() => Promise.resolve(true)} />
      </div>
      <div className="between">
        <div className="stack" role="status">
          {!session.playing && <b>That is the end of this talk.</b>}
          {did.map((x, i) => <span key={i}>{STEP_NAMES[x.do]}: {stepLine(s, x) || 'yes'}</span>)}
          {!session.playing && !did.length && <span className="muted">Nothing else in the game changes.</span>}
        </div>
        <button className="wb-btn" onClick={() => session.tryLink(link)}>Start again</button>
      </div>
    </div>
  );
}
