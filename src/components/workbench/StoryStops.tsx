import { roofsOf, topsOf } from '../../engine/layers';
import { useState } from 'react';
import { makeUniqueId } from '../../engine/idRegistry';
import { sendsAway, checkStory, opensWith, switchedOnBy, type StoryAct, type StoryStop } from '../../engine/storyCheck';
import { useWorkbenchStore, type WorkbenchStore } from '../../store/workbenchStore';
import type { StoryLink } from '../../schemas/gameSchemas';
import { oneUndo } from './autosave';
import { MapGrid, ThingIcon, type MapMark } from './MapGrid';
import { go } from './routes';
import { SceneSteps } from './SceneSteps';
import { EntityList, Heading, MomentPick, TextField, Tip } from './ui';

const KIND_NAMES: Record<StoryStop['kind'], string> = { title: 'Title', town: 'Town', battle: 'Battle', cutscene: 'Scene', ending: 'Scene' };
const isMapStop = (stop: StoryStop) => stop.kind === 'town' || stop.kind === 'battle';

const setNodes = (actId: string, change: (nodes: StoryStop[]) => StoryStop[]) =>
  useWorkbenchStore.getState().setCampaign((c) => ({ ...c, acts: c.acts.map((a) => (a.id === actId ? { ...a, nodes: change(a.nodes) } : a)) }));
export const patchStop = (actId: string, id: string, patch: Partial<StoryStop>) => setNodes(actId, (n) => n.map((x) => (x.id === id ? { ...x, ...patch } : x)));

/** Puts something new in an act, before the scene that ends it. */
export function addStop(act: StoryAct, kind: StoryStop['kind'], map?: { id: string; name: string }): string {
  const { acts } = useWorkbenchStore.getState().campaign;
  const label = map?.name ?? (kind === 'ending' ? `End of ${act.name.split(':')[0]}` : 'New scene');
  const id = makeUniqueId(label, acts.flatMap((a) => a.nodes.map((n) => n.id)));
  setNodes(act.id, (n) => {
    const stop = { id, kind, label, refId: map?.id ?? id };
    return n[n.length - 1]?.kind === 'ending' ? [...n.slice(0, -1), stop, n[n.length - 1]] : [...n, stop];
  });
  return id;
}

/** A small picture of a whole map with everyone on it. */
export function MapThumb({ id }: { id: string }) {
  const town = useWorkbenchStore((s) => s.townMaps.find((t) => t.id === id));
  const battle = useWorkbenchStore((s) => s.battleMaps.find((t) => t.id === id));
  const world = useWorkbenchStore((s) => (s.worldMap.id === id ? s.worldMap : undefined));
  const characters = useWorkbenchStore((s) => s.characters);
  const rows = town?.groundRows ?? battle?.rowsData ?? world?.rowsData;
  if (!rows) return <span className="thumb-box" />;
  const marks: MapMark[] = [
    ...(town?.things.filter((t) => !t.startsHidden).map((t) => ({ key: t.id, col: t.col, row: t.row, node: <ThingIcon thing={t} /> })) ?? []),
    ...(battle?.placements.map((p, i) => {
      const c = characters.find((x) => x.id === p.characterId);
      return { key: `e${i}`, col: p.col, row: p.row, node: <ThingIcon thing={{ kind: 'person', color: c?.spritePalette.primary, accent: c?.spritePalette.accent, assetId: c?.assetId }} /> };
    }) ?? []),
  ];
  return <span className="thumb-box" aria-hidden="true"><MapGrid rows={rows} flat={!town && !battle} tops={town || battle ? topsOf((town ?? battle)!) : undefined} roofs={town && roofsOf(town)} marks={marks} /></span>;
}

function StopRow({ act, stop, problem }: { act: StoryAct; stop: StoryStop; problem?: string }) {
  const s = useWorkbenchStore();
  const map = [...s.townMaps, ...s.battleMaps].find((m) => m.id === stop.refId);
  const after = s.storyFlags.find((f) => f.id === stop.unlockFlag)?.label;
  const missing = isMapStop(stop) && !map;
  const teller = s.approvedAssets.find((a) => a.id === s.campaign.storyteller.assetId)?.file;
  const open = () => {
    if (!isMapStop(stop)) return go(`scene/${stop.id}`);
    if (map) return go(`place/${map.id}`);
    let id = '';
    oneUndo(
      () => { id = stop.kind === 'battle' ? s.addBattleMap(stop.label) : s.addTownMap(stop.label, 'town'); },
      () => patchStop(act.id, stop.id, { refId: id }),
    );
    go(`place/${id}`);
  };
  return (
    <button className="stop-row" onClick={open}>
      {isMapStop(stop) ? <MapThumb id={stop.refId} /> : <span className="thumb-box night">{teller && <img className="wb-pixel" src={teller} alt="" />}</span>}
      <span>
        <b>{map?.name ?? stop.label}</b>
        <span className={missing ? 'warn-text' : undefined}>{KIND_NAMES[stop.kind]}{missing ? ', not made yet' : after ? `, after "${after}"` : ''}</span>
        {problem && !missing && <span className="warn-text">{problem}</span>}
      </span>
    </button>
  );
}

/** The whole game in order. Every place opens from here. */
export function StoryHome() {
  const s = useWorkbenchStore();
  const { acts } = s.campaign;
  const problems = new Map(checkStory(s).map((r) => [r.stop.id, r.problem]));
  const patchAct = (id: string, patch: Partial<StoryAct>) => s.setCampaign((c) => ({ ...c, acts: c.acts.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  return (
    <main className="narrow">
      {acts.map((act, i) => (
        <section key={act.id} className="act" aria-label={act.name}>
          <div className="between">
            <h1>{act.name}</h1>
            {i === 0 && <button className="wb-btn" onClick={() => go('publish')}>Publish</button>}
          </div>
          <div className="stop-list">
            {act.nodes.map((stop) => <StopRow key={stop.id} act={act} stop={stop} problem={problems.get(stop.id)} />)}
          </div>
          <AddNext act={act} />
          <details>
            <summary>Act name and status</summary>
            <div className="stack">
              <TextField label="Name" needed value={act.name} onCommit={(name) => patchAct(act.id, { name })} />
              <label className="check"><input type="checkbox" checked={act.releaseStatus === 'ready'} onChange={(e) => patchAct(act.id, { releaseStatus: e.target.checked ? 'ready' : 'draft' })} /> Finished, so it goes into the published game</label>
              {!act.nodes.length && acts.length > 1 && <div><button className="wb-btn wb-btn-danger" onClick={() => s.setCampaign((c) => ({ ...c, acts: c.acts.filter((a) => a.id !== act.id) }))}>Delete act</button></div>}
            </div>
          </details>
        </section>
      ))}
      <div><button className="wb-btn" onClick={() => s.setCampaign((c) => ({ ...c, acts: [...c.acts, { id: makeUniqueId(`act_${c.acts.length + 1}`, c.acts.map((a) => a.id)), name: `Act ${c.acts.length + 1}`, releaseStatus: 'draft', nodes: [] }] }))}>+ Add an act</button></div>
    </main>
  );
}

function AddNext({ act }: { act: StoryAct }) {
  const s = useWorkbenchStore();
  const [what, setWhat] = useState<'' | 'any' | 'town' | 'battle'>('');
  if (!what) return <div><button className="wb-btn" onClick={() => setWhat('any')}>+ Add what happens next</button></div>;
  const put = (kind: 'town' | 'battle', make: () => string, name: string) => {
    let id = '';
    oneUndo(() => { id = make(); }, () => { addStop(act, kind, { id, name }); });
    go(`place/${id}`);
  };
  const inStory = new Set(s.campaign.acts.flatMap((a) => a.nodes.map((n) => n.refId)));
  const maps = (what === 'town' ? s.townMaps : what === 'battle' ? s.battleMaps : []).filter((m) => !inStory.has(m.id));
  return (
    <div className="row">
      {what === 'any' ? (
        <>
          <button className="wb-btn" onClick={() => setWhat('battle')}>A battle</button>
          <button className="wb-btn" onClick={() => setWhat('town')}>A town</button>
          <button className="wb-btn" onClick={() => go(`scene/${addStop(act, 'cutscene')}`)}>A scene</button>
          {!act.nodes.some((n) => n.kind === 'ending') && <button className="wb-btn" onClick={() => go(`scene/${addStop(act, 'ending')}`)}>The end of this act</button>}
        </>
      ) : (
        <>
          {what === 'battle'
            ? <button className="wb-btn wb-btn-primary" onClick={() => put('battle', () => s.addBattleMap('New battle'), 'New battle')}>+ New battle</button>
            : <button className="wb-btn wb-btn-primary" onClick={() => put('town', () => s.addTownMap('New town', 'town'), 'New town')}>+ New town</button>}
          {maps.map((m) => <button key={m.id} className="wb-btn" onClick={() => { addStop(act, what, m); go(`place/${m.id}`); }}>{m.name}</button>)}
        </>
      )}
      <button className="wb-btn plain" onClick={() => setWhat('')}>Cancel</button>
    </div>
  );
}

/** What lets the player get from the stop before to this one. */
export function gateWords(s: WorkbenchStore, stop: StoryStop): string | null {
  const flat = s.campaign.acts.flatMap((a) => a.nodes.filter((n) => n.kind !== 'title'));
  const at = flat.findIndex((n) => n.id === stop.id);
  const before = flat[at - 1];
  // A battle that sends the player somewhere: from there they walk to the next map themselves.
  const lastMap = flat.slice(0, Math.max(at, 0)).reverse().find(isMapStop);
  if (isMapStop(stop) && sendsAway(s.storyLinks, lastMap)) return 'the player finds the way here';
  if (!before) return 'the game starts';
  if (before.kind === 'battle') return `${before.label} is won`;
  if (before.kind !== 'town') return `"${before.label}" ends`;
  return isMapStop(stop) ? 'the player finds the way here' : null;
}

/** Where a map or scene sits in the story. */
export function InTheStory({ refId, map }: { refId: string; map?: { kind: 'town' | 'battle'; name: string } }) {
  const s = useWorkbenchStore();
  const spots = s.campaign.acts.flatMap((act) => act.nodes.map((stop, i) => ({ act, stop, i })).filter((x) => x.stop.refId === refId || x.stop.id === refId));
  const move = (act: StoryAct, i: number, by: number) => setNodes(act.id, (n) => {
    const next = [...n];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    return next;
  });
  const remove = (act: StoryAct, stop: StoryStop) => {
    const links = s.storyLinks.filter((x) => x.when === 'stop' && x.target === stop.id);
    oneUndo(() => setNodes(act.id, (n) => n.filter((x) => x.id !== stop.id)), () => links.forEach((l) => s.removeLink(l.id)));
    if (!map) go('story');
  };
  return (
    <div className="stack">
      {spots.map(({ act, stop, i }) => {
        const words = gateWords(s, stop);
        const waits = stop.unlockFlag && !switchedOnBy(s, stop.unlockFlag).length;
        return (
          <div className="stack" key={stop.id}>
            <span>{act.name}. {words ? `Comes when ${words}.` : 'Choose what starts it.'}</span>
            <MomentPick label={words ? 'And only after' : 'Starts after'} none={words ? 'Nothing else needed' : 'Choose a story moment'} value={stop.unlockFlag} onChange={(unlockFlag) => patchStop(act.id, stop.id, { unlockFlag })} />
            {waits && <span className="warn-text">Nothing makes that happen yet. Add it to a scene, or choose it as what winning a battle means.</span>}
            <div className="row">
              <button className="wb-btn" disabled={i === 0} onClick={() => move(act, i, -1)}>Earlier</button>
              <button className="wb-btn" disabled={i === act.nodes.length - 1} onClick={() => move(act, i, 1)}>Later</button>
              <button className="wb-btn wb-btn-danger" onClick={() => remove(act, stop)}>{map ? 'Take out of the story' : 'Delete scene'}</button>
            </div>
          </div>
        );
      })}
      {!spots.length && map && (
        <>
          <span>Not in the story yet.</span>
          <div className="row">{s.campaign.acts.map((a) => <button key={a.id} className="wb-btn" onClick={() => addStop(a, map.kind, { id: refId, name: map.name })}>Add to {a.name.split(':')[0]}</button>)}</div>
        </>
      )}
    </div>
  );
}

/** A scene that belongs to the whole story, made the first time a step is added. */
export function StoryScene({ when, target, name }: { when: StoryLink['when']; target?: string; name: string }) {
  const s = useWorkbenchStore();
  const link = s.storyLinks.find((l) => l.when === when && l.mapId === '' && l.target === target);
  return (
    <SceneSteps
      steps={link?.steps ?? []}
      mapId=""
      onChange={(steps) => (link ? s.saveLink({ ...link, steps }) : s.addLink({ mapId: '', when, target, steps }, name))}
    />
  );
}

export function ScenePage({ id }: { id: string }) {
  const s = useWorkbenchStore();
  const act = s.campaign.acts.find((a) => a.nodes.some((n) => n.id === id));
  const stop = act?.nodes.find((n) => n.id === id);
  if (!act || !stop) return <Gone />;
  return (
    <main className="narrow">
      <div className="row"><button className="wb-btn plain" onClick={() => go('story')}>‹ Story</button><TextField key={id} title label="Name of this scene" value={stop.label} onCommit={(label) => patchStop(act.id, id, { label })} /></div>
      {stop.kind !== 'title' && <StoryScene when="stop" target={id} name={`${id}_scene`} />}
      <details><summary>Where it comes in the story</summary><InTheStory refId={id} /></details>
    </main>
  );
}

export const Gone = () => <main className="narrow"><h1>This is not here any more</h1><div><button className="wb-btn wb-btn-primary" onClick={() => go('story')}>Go to the story</button></div></main>;

export function Moments({ momentId }: { momentId?: string }) {
  const s = useWorkbenchStore();
  const pick = (id: string) => go(`library/moments/${id}`);
  const m = s.storyFlags.find((f) => f.id === momentId) ?? s.storyFlags[0];
  if (!m) return <div><button className="wb-btn wb-btn-primary" onClick={() => pick(s.addStoryFlag('New moment'))}>+ New moment</button></div>;
  const on = switchedOnBy(s, m.id);
  const opens = opensWith(s, m.id);
  return (
    <div className="list-side">
      <EntityList
        what="a moment"
        groups={[{ name: 'Story moments', items: s.storyFlags.map((f) => ({ id: f.id, name: f.label, warn: !switchedOnBy(s, f.id).length && opensWith(s, f.id).length > 0 })) }]}
        selectedId={m.id}
        onSelect={pick}
        adds={[{ label: '+ New', run: () => pick(s.addStoryFlag('New moment')) }]}
      />
      <section className="stack" key={m.id}>
        <TextField label="What has happened" needed value={m.label} onCommit={(label) => s.renameStoryFlag(m.id, label)} />
        <div className="moment">
          <div className="steps">
            <Heading tip="Filled in from your scenes and battles. Add 'Story moment' to a scene, or choose what winning means under More in a battle.">Happens by</Heading>
            {on.map((x) => <div key={x} className="wb-subcard">{x}</div>)}
            {!on.length && <div className="wb-subcard warn">Nothing yet</div>}
          </div>
          <span aria-hidden="true">▶</span>
          <div className="steps">
            <Heading>Opens</Heading>
            {opens.map((o) => (o.mapId ? <button key={o.text} className="wb-btn" onClick={() => go(`place/${o.mapId}`)}>{o.text}</button> : <div key={o.text} className="wb-subcard">{o.text}</div>))}
            {!opens.length && <div className="wb-subcard">Nothing uses it</div>}
          </div>
        </div>
        {!on.length && !opens.length && <div className="row"><button className="wb-btn wb-btn-danger" onClick={() => { s.removeEntity('storyFlags', m.id); go('library/moments'); }}>Delete moment</button><Tip>Nothing needs it, so nothing will change in the game.</Tip></div>}
      </section>
    </div>
  );
}
