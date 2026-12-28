import { useState } from 'react';
import { makeUniqueId } from '../../engine/idRegistry';
import { opensWith, switchedOnBy, type StoryAct, type StoryStop } from '../../engine/storyCheck';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { StoryLink } from '../../schemas/gameSchemas';
import { StoryStage } from '../play/SceneOverlay';
import { SceneSteps } from './SceneSteps';
import { EntityList, Heading, MomentPick, PicturePick, Tabs, TextField, Tip } from './ui';

const KIND_NAMES: Record<StoryStop['kind'], string> = { title: 'Title', town: 'Town', battle: 'Battle', cutscene: 'Scene', ending: 'Act end' };

export function StoryEditor({ onOpenMap, momentId, onMoment }: {
  onOpenMap: (id: string) => void;
  /** Set when a story moment should be shown. */
  momentId: string | null;
  onMoment: (id: string | null) => void;
}) {
  return (
    <main className="stack">
      <Tabs tabs={[{ id: 'story', label: '1 The story' }, { id: 'moments', label: '2 Story moments' }]} value={momentId === null ? 'story' : 'moments'} onChange={(t) => onMoment(t === 'story' ? null : '')} />
      {momentId === null ? <Story onOpenMap={onOpenMap} onMoment={onMoment} /> : <Moments momentId={momentId} onMoment={onMoment} onOpenMap={onOpenMap} />}
    </main>
  );
}

/** A scene that belongs to the whole story, made the first time a step is added. */
function StoryScene({ when, target, name }: { when: StoryLink['when']; target?: string; name: string }) {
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

function Story({ onOpenMap, onMoment }: { onOpenMap: (id: string) => void; onMoment: (id: string) => void }) {
  const s = useWorkbenchStore();
  const [open, setOpen] = useState<string | null>(null);
  const { acts, storyteller } = s.campaign;

  const setNodes = (actId: string, change: (nodes: StoryStop[]) => StoryStop[]) =>
    s.setCampaign((c) => ({ ...c, acts: c.acts.map((a) => (a.id === actId ? { ...a, nodes: change(a.nodes) } : a)) }));
  const patchStop = (actId: string, id: string, patch: Partial<StoryStop>) => setNodes(actId, (n) => n.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const patchAct = (id: string, patch: Partial<StoryAct>) => s.setCampaign((c) => ({ ...c, acts: c.acts.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  const add = (act: StoryAct, kind: StoryStop['kind'], map?: { id: string; name: string }) => {
    const label = map?.name ?? (kind === 'ending' ? `End of ${act.name.split(':')[0]}` : 'New scene');
    const id = makeUniqueId(label, acts.flatMap((a) => a.nodes.map((n) => n.id)));
    setNodes(act.id, (n) => [...n, { id, kind, label, refId: map?.id ?? id }]);
    if (!map) setOpen(id);
  };
  const move = (act: StoryAct, i: number, by: number) => setNodes(act.id, (n) => {
    const next = [...n];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    return next;
  });
  const removeStop = (act: StoryAct, stop: StoryStop) => {
    for (const l of s.storyLinks.filter((x) => x.when === 'stop' && x.target === stop.id)) s.removeLink(l.id);
    setNodes(act.id, (n) => n.filter((x) => x.id !== stop.id));
  };

  const flat = acts.flatMap((a) => a.nodes.filter((n) => n.kind !== 'title'));
  /** What lets the player get from the stop before to this one. */
  const gate = (stop: StoryStop) => {
    const before = flat[flat.findIndex((n) => n.id === stop.id) - 1];
    if (!before) return null;
    if (before.kind === 'battle') return 'the battle is won';
    if (before.kind !== 'town') return 'the scene ends';
    return stop.kind === 'town' || stop.kind === 'battle' ? `the player gets to ${stop.label}` : null;
  };

  return (
    <>
      <section className="wb-panel storyteller">
        <div className="play-frame"><StoryStage picture={s.approvedAssets.find((a) => a.id === storyteller.assetId)?.file} /></div>
        <div className="stack">
          <Heading tip="She opens the story, talks between acts, when the player loses, and at the end. Each of those is a scene you write.">Storyteller</Heading>
          <TextField label="Name" value={storyteller.name} onCommit={(name) => name.trim() && s.setCampaign((c) => ({ ...c, storyteller: { ...c.storyteller, name } }))} />
          <div className="row">
            <PicturePick label="Story picture" kinds={['scenes', 'characters', 'portraits']} value={storyteller.assetId} onChange={(assetId) => s.setCampaign((c) => ({ ...c, storyteller: { ...c.storyteller, assetId } }))} />
            <PicturePick label="Face when talking" kinds={['portraits']} value={storyteller.portraitAssetId} onChange={(portraitAssetId) => s.setCampaign((c) => ({ ...c, storyteller: { ...c.storyteller, portraitAssetId } }))} />
          </div>
        </div>
      </section>

      {acts.map((act) => (
        <details key={act.id} className="wb-panel act" open>
          <summary>{act.name} <span className={`wb-badge ${act.releaseStatus === 'ready' ? 'wb-badge-ready' : 'wb-badge-draft'}`}>{act.releaseStatus === 'ready' ? 'Finished' : 'Not finished'}</span></summary>
          <div className="stack">
            <div className="row">
              <TextField label="Act name" value={act.name} onCommit={(name) => name.trim() && patchAct(act.id, { name })} />
              <label className="check"><input type="checkbox" checked={act.releaseStatus === 'ready'} onChange={(e) => patchAct(act.id, { releaseStatus: e.target.checked ? 'ready' : 'draft' })} /> Finished</label>
              <Tip>Only finished acts go into the published game.</Tip>
              {!act.nodes.length && acts.length > 1 && <button className="wb-btn wb-btn-danger" onClick={() => s.setCampaign((c) => ({ ...c, acts: c.acts.filter((a) => a.id !== act.id) }))}>Delete act</button>}
            </div>
            <div className="spine">
              {act.nodes.map((stop, i) => {
                const isMap = stop.kind === 'town' || stop.kind === 'battle';
                const map = isMap ? [...s.townMaps, ...s.battleMaps].find((m) => m.id === stop.refId) : undefined;
                const words = gate(stop);
                const first = flat[0]?.id === stop.id;
                return (
                  <div key={stop.id}>
                    {!first && stop.kind !== 'title' && (
                      <div className="gate">
                        <span>Moves on when {words ?? 'this has happened:'}{words && stop.unlockFlag ? ', and only after' : ''}</span>
                        <MomentPick label="" none={words ? 'nothing else needed' : 'Choose a story moment'} value={stop.unlockFlag} onChange={(unlockFlag) => patchStop(act.id, stop.id, { unlockFlag })} />
                        {!words && !stop.unlockFlag && <b>Nothing starts this yet</b>}
                        {stop.unlockFlag && !switchedOnBy(s, stop.unlockFlag).length && <button className="wb-btn" onClick={() => onMoment(stop.unlockFlag!)}>Nothing switches this on yet</button>}
                      </div>
                    )}
                    <div className="stop">
                      <span className="wb-badge">{KIND_NAMES[stop.kind]}</span>
                      <strong>{stop.label}</strong>
                      <span className="row">
                        <button className="wb-btn" disabled={i === 0} onClick={() => move(act, i, -1)}>Up</button>
                        <button className="wb-btn" disabled={i === act.nodes.length - 1} onClick={() => move(act, i, 1)}>Down</button>
                        {stop.kind !== 'title' && (
                          <button className="wb-btn wb-btn-primary" aria-expanded={isMap ? undefined : open === stop.id} disabled={isMap && !map} onClick={() => (isMap ? onOpenMap(stop.refId) : setOpen(open === stop.id ? null : stop.id))}>
                            {isMap && !map ? 'Not made yet' : 'Open'}
                          </button>
                        )}
                        <button className="wb-btn wb-btn-danger" onClick={() => removeStop(act, stop)}>Remove</button>
                      </span>
                    </div>
                    {open === stop.id && !isMap && (
                      <div className="step-open">
                        <TextField label="Name" value={stop.label} onCommit={(label) => label.trim() && patchStop(act.id, stop.id, { label })} />
                        <StoryScene when="stop" target={stop.id} name={`${stop.id}_scene`} />
                      </div>
                    )}
                  </div>
                );
              })}
              {!act.nodes.length && <small>Empty. Add the first stop below.</small>}
            </div>
            <div className="row">
              <button className="wb-btn" onClick={() => add(act, 'cutscene')}>Add scene</button>
              <select className="wb-select" aria-label="Add a town" value="" onChange={(e) => add(act, 'town', s.townMaps.find((m) => m.id === e.target.value))}>
                <option value="">Add town…</option>
                {s.townMaps.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <select className="wb-select" aria-label="Add a battle" value="" onChange={(e) => add(act, 'battle', s.battleMaps.find((m) => m.id === e.target.value))}>
                <option value="">Add battle…</option>
                {s.battleMaps.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <button className="wb-btn" onClick={() => add(act, 'ending')}>Add act end</button>
            </div>
          </div>
        </details>
      ))}
      <div>
        <button className="wb-btn wb-btn-primary" onClick={() => s.setCampaign((c) => ({ ...c, acts: [...c.acts, { id: makeUniqueId(`act_${c.acts.length + 1}`, c.acts.map((a) => a.id)), name: `Act ${c.acts.length + 1}`, releaseStatus: 'draft', nodes: [] }] }))}>Add act</button>
      </div>
      <details className="wb-panel act">
        <summary>When the player loses</summary>
        <StoryScene when="lost" name="lost_scene" />
      </details>
      <details className="wb-panel act">
        <summary>The end</summary>
        <StoryScene when="finished" name="the_end_scene" />
      </details>
    </>
  );
}

function Moments({ momentId, onMoment, onOpenMap }: { momentId: string; onMoment: (id: string | null) => void; onOpenMap: (id: string) => void }) {
  const s = useWorkbenchStore();
  const m = s.storyFlags.find((f) => f.id === momentId) ?? s.storyFlags[0];
  if (!m) return <button className="wb-btn wb-btn-primary" onClick={() => onMoment(s.addStoryFlag('New moment'))}>Add new</button>;
  const on = switchedOnBy(s, m.id);
  const opens = opensWith(s, m.id);
  return (
    <div className="list-side">
      <EntityList
        what="a moment"
        groups={[{ name: 'Story moments', items: s.storyFlags.map((f) => ({ id: f.id, name: f.label, warn: !switchedOnBy(s, f.id).length && opensWith(s, f.id).length > 0 })) }]}
        selectedId={m.id}
        onSelect={onMoment}
        adds={[{ label: 'Add new', run: () => onMoment(s.addStoryFlag('New moment')) }]}
      />
      <section className="wb-panel stack" key={m.id}>
        <TextField label="What has happened" value={m.label} onCommit={(label) => label.trim() && s.renameStoryFlag(m.id, label)} />
        <div className="moment">
          <div className="steps">
            <Heading tip="Filled in from your scenes and battles. Use the step 'Story moment' in a scene, or 'Win and lose' in a battle.">Switched on by</Heading>
            {on.map((x) => <div key={x} className="wb-subcard">{x}</div>)}
            {!on.length && <div className="wb-subcard warn">Nothing yet</div>}
          </div>
          <span aria-hidden="true">▶</span>
          <div className="steps">
            <Heading>Opens</Heading>
            {opens.map((o) => (o.mapId ? <button key={o.text} className="wb-btn" style={{ textAlign: 'left' }} onClick={() => onOpenMap(o.mapId!)}>{o.text}</button> : <div key={o.text} className="wb-subcard">{o.text}</div>))}
            {!opens.length && <div className="wb-subcard">Nothing uses it</div>}
          </div>
        </div>
        {!on.length && !opens.length && <div><button className="wb-btn wb-btn-danger" onClick={() => { s.removeEntity('storyFlags', m.id); onMoment(''); }}>Delete moment</button></div>}
      </section>
    </div>
  );
}
