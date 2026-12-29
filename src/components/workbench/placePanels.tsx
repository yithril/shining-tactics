import { useState } from 'react';
import { everyStep, startsFight } from '../../engine/storyEngine';
import { usesOf } from '../../engine/uses';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { BattleMap, ItemDef, MapPortal, StoryLink, TownMapDef, TownThing } from '../../schemas/gameSchemas';
import { oneUndo } from './autosave';
import { FoeBelongings } from './Belongings';
import { Face } from './CastPage';
import { makeFaces, makeVillager, useJobs, usePixelLab, villagerAsCast } from './heroMaker';
import { SquarePick } from './MapGrid';
import { PictureMaker } from './PictureMaker';
import { EventCard, firstWords, mapGroups, needsWords } from './SceneSteps';
import { Heading, AssetThumb, DeleteButton, MomentPick, NumberField, Pick, PicturePick, TextField, Tip, toOptions } from './ui';

const LOOKS = { stone: 'Stone', bookshelf: 'Bookshelf', fireplace: 'Fireplace', barrel: 'Barrel', gate: 'Gate' } as const;
const WHEN: Partial<Record<TownThing['kind'], StoryLink['when']>> = { person: 'talk', object: 'look', sign: 'look', chest: 'chest', switch: 'crate' };
const HAPPENS: Partial<Record<TownThing['kind'], string>> = { object: 'What happens when the player looks at it', sign: 'What else happens', chest: 'What happens when it is opened', switch: 'What happens when a crate is on it' };

/** A villager, chest, sign or anything else standing in a town. */
export function ThingPanel({ thing, mapId, onChange, onGone, onCast, onItem, onPictures, onTalk }: {
  thing: TownThing;
  mapId: string;
  onChange: (p: Partial<TownThing>) => void;
  onGone: () => void;
  onCast: (id: string) => void;
  onItem: (id: string) => void;
  onPictures: () => void;
  /** Opens everything they can say, at one of their talks. */
  onTalk: (link?: string) => void;
}) {
  const s = useWorkbenchStore();
  const [open, setOpen] = useState<string | null>(null);
  const person = thing.kind === 'person';
  const cast = s.characters.find((c) => c.id === thing.characterId);
  const when = WHEN[thing.kind];
  const links = s.storyLinks.filter((l) => l.mapId === mapId && l.target === thing.id && l.when === when);
  const first = links.find((l) => !l.onlyIf?.length && !startsFight(l));
  // Their own scenes go with them; scenes elsewhere that need them do not.
  const mine = s.storyLinks.filter((l) => l.target === thing.id);
  const uses = usesOf({ ...s, storyLinks: s.storyLinks.filter((l) => !mine.includes(l)) }, 'things', thing.id);
  const remove = () => {
    const things = s.townMaps.find((t) => t.id === mapId)!.things.filter((t) => t.id !== thing.id);
    oneUndo(() => s.updateTownMap(mapId, { things }), () => mine.forEach((l) => s.removeLink(l.id)));
    onGone();
  };
  return (
    <div className="stack">
      {cast ? (
        <>
          <div className="who small"><Face c={cast} size={72} /><div><h2>{cast.name}</h2><span className="muted">From your cast</span></div></div>
          <div><button className="wb-btn" onClick={() => onCast(cast.id)}>Open {cast.name}</button></div>
          {cast.faction === 'player' && <label className="check"><input type="checkbox" checked={Boolean(thing.leavesOnJoin)} onChange={(e) => onChange({ leavesOnJoin: e.target.checked || undefined })} /> Gone from here once they join the Force</label>}
        </>
      ) : <TextField label="Name" needed value={thing.name} onCommit={(name) => onChange({ name })} />}
      {person && !cast && <VillagerLook thing={thing} onPictures={onPictures} />}
      {thing.kind === 'object' && <Pick label="What is it?" value={thing.look ?? 'stone'} groups={Object.entries(LOOKS).map(([value, label]) => ({ value, label }))} onChange={(v) => { const look = v as keyof typeof LOOKS; onChange({ look, ...(Object.values(LOOKS).some((n) => n === thing.name) ? { name: LOOKS[look] } : {}) }); }} />}
      {thing.kind === 'sign' && <TextField label="Words on it" multiline value={thing.text ?? ''} onCommit={(text) => onChange({ text })} />}
      {thing.kind === 'chest' && (
        <>
          <NumberField label="Gold inside" value={thing.gold ?? 0} onCommit={(gold) => onChange({ gold })} />
          <Pick label="Item inside" value={thing.itemId ?? ''} groups={[{ options: [{ value: '', label: 'None' }] }, ...itemGroups(s.items), NEW_ITEM]} onChange={(v) => { if (v !== '+new') return onChange({ itemId: v || undefined }); let made = ''; oneUndo(() => { made = s.addItem('New item'); }, () => onChange({ itemId: made })); onItem(made); }} />
        </>
      )}
      {person && (
        <label className="wb-label" title="Villagers who wander stop to talk, and never block a door that leads somewhere. The green box on the map shows how far they go.">Walking
          <select className="wb-input" value={thing.wander ?? 0} onChange={(e) => onChange({ wander: Number(e.target.value) || undefined })}>
            {[...new Set([0, 1, 2, 4, 8, thing.wander ?? 0])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n ? `Wanders up to ${n} ${n === 1 ? 'square' : 'squares'} away` : 'Stands in place'}</option>)}
          </select>
        </label>
      )}
      {person && <Talk thing={thing} mapId={mapId} first={first} />}
      {/* Above the parts that appear once they speak, so it never moves under the pointer. */}
      {person && <Shop thing={thing} everything={links.some((l) => everyStep(l.steps).some((x) => x.do === 'shop'))} onChange={onChange} onItem={onItem} />}
      {person && <label className="check" title="After they have spoken, the player can pay them to bring back heroes who fell in battle. Set the price in the Library, under Pace."><input type="checkbox" checked={Boolean(thing.priest)} onChange={(e) => onChange({ priest: e.target.checked || undefined })} /> Brings back fallen heroes</label>}
      {person && links.length > 1 && <div className="steps">{links.filter((l) => l !== first).map((l) => <div key={l.id} className="event"><button className="event-row" onClick={() => onTalk(l.id)}><small>{needsWords(s, l)}</small><span>{firstWords(s, l.steps)}</span></button></div>)}</div>}
      {person && <div><button className="wb-btn" onClick={() => onTalk(first?.id)}>{links.length > 1 ? `Open all ${links.length} talks` : '+ Questions, answers and later talks'}</button></div>}
      {!person && when && (
        <>
          {links.map((l) => <EventCard key={l.id} link={l} open={open === l.id} onToggle={() => setOpen(open === l.id ? null : l.id)} />)}
          <div><button className="wb-btn" onClick={() => setOpen(s.addLink({ mapId, when, target: thing.id, steps: [] }, `${thing.id}_scene`))}>+ {HAPPENS[thing.kind]}</button></div>
        </>
      )}
      <details>
        <summary>More</summary>
        <div className="stack">
          {!cast && !person && <PicturePick label="Picture" kinds={['props']} value={thing.assetId} onChange={(assetId) => onChange({ assetId })} />}
          {person && !cast && !thing.assetId && (
            <div className="row">
              <label className="wb-label">Clothes<input type="color" value={thing.color ?? '#5a6378'} onChange={(e) => onChange({ color: e.target.value })} /></label>
              <label className="wb-label">Trim<input type="color" value={thing.accent ?? '#f0c44d'} onChange={(e) => onChange({ accent: e.target.value })} /></label>
            </div>
          )}
          {person && <label className="check" title="Their soul is gone. They lie asleep until a scene wakes them."><input type="checkbox" checked={Boolean(thing.asleep)} onChange={(e) => onChange({ asleep: e.target.checked || undefined })} /> Asleep from the start</label>}
          <label className="check"><input type="checkbox" checked={Boolean(thing.startsHidden)} onChange={(e) => onChange({ startsHidden: e.target.checked || undefined })} /> Hidden until a scene shows {person ? 'them' : 'it'}</label>
          {!thing.startsHidden && <MomentPick label="Shows up when" value={thing.showsWhen} none="From the start" onChange={(showsWhen) => onChange({ showsWhen })} />}
          <MomentPick label="Goes away when" value={thing.goesWhen} none="Never" onChange={(goesWhen) => onChange({ goesWhen })} />
          {thing.kind === 'object' && <label className="check"><input type="checkbox" checked={Boolean(thing.flat)} onChange={(e) => onChange({ flat: e.target.checked || undefined })} /> People can walk over it</label>}
          <DeleteButton what={cast ? 'from this map' : person ? 'villager' : 'it'} uses={uses} onDelete={remove} />
        </div>
      </details>
    </div>
  );
}

function VillagerLook({ thing, onPictures }: { thing: TownThing; onPictures: () => void }) {
  const s = useWorkbenchStore();
  const doing = useJobs((x) => x.jobs[thing.id]?.doing);
  const show = (id?: string) => { const a = s.approvedAssets.find((x) => x.id === id); return a ? <span className="face" style={{ width: 72, height: 72 }}><AssetThumb asset={a} /></span> : null; };
  return <div className="row">{show(thing.portraitAssetId)}{show(thing.assetId)}<button className="wb-btn" onClick={onPictures}>{doing ? 'Being drawn…' : thing.assetId || thing.portraitAssetId ? 'Change how they look' : 'Draw them'}</button></div>;
}

/** What someone says the first time. */
function Talk({ thing, mapId, first }: { thing: TownThing; mapId: string; first?: StoryLink }) {
  const s = useWorkbenchStore();
  return <Line thing={thing} label="What do they say?" steps={first?.steps ?? []} onChange={(steps) => (first ? s.saveLink({ ...first, steps }) : s.addLink({ mapId, when: 'talk', target: thing.id, steps }, `${thing.id}_talk`))} />;
}
export function Line({ thing, label, steps, placeholder = 'Welcome, traveler!', onChange }: { thing: TownThing; label: string; steps: StoryLink['steps']; placeholder?: string; onChange: (steps: StoryLink['steps']) => void }) {
  const [head, ...rest] = steps;
  const own = head?.do === 'say' && head.who === thing.id;
  if (head?.do === 'say' && !own) return null;
  return <TextField label={label} multiline value={own ? head.text : ''} placeholder={placeholder} onCommit={(text) => onChange(text.trim() ? [{ do: 'say', who: thing.id, text }, ...(own ? rest : steps)] : own ? rest : steps)} />;
}
const ITEM_KINDS: Array<[ItemDef['kind'], string]> = [['weapon', 'Weapons'], ['shield', 'Shields'], ['ring', 'Rings'], ['consumable', 'Things to use']];
const itemGroups = (items: readonly ItemDef[]) => {
  const named = ITEM_KINDS.map(([kind, name]) => ({ name, options: toOptions(items.filter((i) => i.kind === kind)) }));
  return [...named, { name: 'Other', options: toOptions(items.filter((i) => !ITEM_KINDS.some(([k]) => k === i.kind))) }];
};
const NEW_ITEM = { options: [{ value: '+new', label: 'Make a new item…' }] };

/** What a shopkeeper has for sale. */
function Shop({ thing, everything, onChange, onItem }: { thing: TownThing; everything: boolean; onChange: (p: Partial<TownThing>) => void; onItem: (id: string) => void }) {
  const s = useWorkbenchStore();
  const { sells } = thing;
  if (!sells) return <div className="stack">{everything && <div><button className="wb-btn wb-btn-primary" onClick={() => onItem(s.addItem('New item'))}>+ Make a new item</button></div>}{everything && <span className="muted">Their shop sells every item in the game.</span>}<div><button className="wb-btn" onClick={() => onChange({ sells: everything ? s.items.filter((i) => i.kind !== 'story').map((i) => i.id) : [] })}>{everything ? 'Choose what they sell' : '+ They keep a shop'}</button></div></div>;
  const rest = s.items.filter((i) => i.kind !== 'story' && !sells.includes(i.id));
  const make = () => {
    let id = '';
    oneUndo(() => { id = s.addItem('New item'); }, () => onChange({ sells: [...sells, id] }));
    onItem(id);
  };
  return (
    <section className="card stack" aria-label="Their shop">
      <div className="with-tip"><h3>What they sell</h3><Tip>The shop opens after they have spoken.</Tip></div>
      {sells.map((id) => {
        const item = s.items.find((i) => i.id === id);
        return (
          <div key={id} className="sold">
            <button disabled={!item} onClick={() => onItem(id)}><span>{item?.name ?? 'Deleted item'}</span>{item && <small>{item.buyPrice} gold</small>}</button>
            <button className="wb-btn plain" aria-label={`Stop selling ${item?.name ?? 'it'}`} onClick={() => onChange({ sells: sells.filter((x) => x !== id) })}>Remove</button>
          </div>
        );
      })}
      <button className="wb-btn wb-btn-primary" onClick={make}>+ Make a new item</button>
      {rest.length > 0 && <Pick label="Or sell something you already made" value="" groups={[{ options: [{ value: '', label: 'Choose an item' }] }, ...itemGroups(rest)]} onChange={(v) => v && onChange({ sells: [...sells, v] })} />}
      <div><button className="wb-btn plain" onClick={() => onChange({ sells: undefined })}>Close their shop</button></div>
    </section>
  );
}

/** Describe a villager, choose a face, and they are drawn walking. */
export function VillagerPictures({ mapId, thing, onChange }: { mapId: string; thing: TownThing; onChange: (p: Partial<TownThing>) => void }) {
  const s = useWorkbenchStore();
  const job = useJobs((x) => x.jobs[thing.id]);
  const lab = usePixelLab(job?.doing === null);
  const [draft, setDraft] = useState<string | null>(null);
  const [again, setAgain] = useState(false);
  const [wrong, setWrong] = useState('');
  const said = draft ?? thing.artWords ?? '';
  const face = s.approvedAssets.find((a) => a.id === thing.portraitAssetId);
  const body = s.approvedAssets.find((a) => a.id === thing.assetId);
  const busy = Boolean(job?.doing);
  return (
    <section className="stack page" aria-label={thing.name}>
      <TextField title label="Name" value={thing.name} onCommit={(name) => onChange({ name })} />
      {face && !again ? (
        <>
          <div className="row"><span className="face big"><AssetThumb asset={face} /></span>{body && <span className="face big"><AssetThumb asset={body} /></span>}</div>
          {!body && <button className="wb-btn wb-btn-primary huge" disabled={!lab.ready || busy} onClick={() => void makeVillager(mapId, thing)}>{busy ? `Drawing ${job.doing}…` : 'Make them walk'}</button>}
          {body && <><TextField label="Something looks wrong?" value={wrong} placeholder="They lost their apron from behind" onDraft={setWrong} onCommit={setWrong} /><div><button className="wb-btn" disabled={!lab.ready || busy || !wrong.trim()} onClick={() => { void makeVillager(mapId, thing, { what: 'all', wrong }); setWrong(''); }}>{busy ? `Drawing ${job.doing}…` : 'Redo it'}</button></div></>}
          {busy ? <span role="status">You can go back and keep building.</span> : lab.money && <small>Uses about 40 pictures' worth of PixelLab credits. You have {lab.money.left} left.</small>}
          <div><button className="wb-btn plain" disabled={busy} onClick={() => setAgain(true)}>Use another face</button></div>
        </>
      ) : (
        <PictureMaker title="Who are they?" tip="Choose a face you like. How they walk is drawn from it." owner={thing.id} slot="face" category="portraits" prompt={said} plain kept={null} ownLabel="Use my own picture"
          actions={[{ label: 'Draw 3 to choose from', main: true, off: !lab.ready || !said.trim(), run: (say) => makeFaces(villagerAsCast(thing), undefined, said, 3, say) }]}
          onKeep={(portraitAssetId) => { onChange({ portraitAssetId, assetId: undefined, frontAssetId: undefined, backAssetId: undefined }); setAgain(false); }}>
          <TextField label="" aria="Who are they?" multiline value={thing.artWords ?? ''} placeholder="A cheerful shopkeeper with a gray beard and a leather apron" onDraft={setDraft} onCommit={(artWords) => { setDraft(null); onChange({ artWords }); }} />
        </PictureMaker>
      )}
      {lab.why && <span className="warn-text">{lab.why}</span>}
      {!busy && job?.trouble.length ? <div className="notice" role="alert">{job.trouble.map((t) => <span key={t}>{t}</span>)}</div> : null}
      <details><summary>Use a picture you already have</summary><div className="row"><PicturePick label="On the map" kinds={['characters']} value={thing.assetId} onChange={(assetId) => onChange({ assetId })} /><PicturePick label="Face when talking" kinds={['portraits']} value={thing.portraitAssetId} onChange={(portraitAssetId) => onChange({ portraitAssetId })} /></div></details>
    </section>
  );
}

export function DoorPanel({ door, town, onChange, onRemove }: { door: MapPortal; town?: TownMapDef; onChange: (p: Partial<MapPortal>) => void; onRemove: () => void }) {
  const s = useWorkbenchStore();
  const set = Boolean(door.targetCol || door.targetRow);
  const names = new Map([...s.townMaps, ...s.battleMaps, s.worldMap].map((m) => [m.id, m.name]));
  return (
    <div className="stack">
      <h2>{town ? 'Door' : 'Place to visit'}</h2>
      <Pick label="Leads to" value={door.targetMapId} groups={[{ options: town?.kind === 'hq' ? [{ value: '@last', label: 'Last town visited' }] : [] }, ...mapGroups(s), { name: 'Battles', options: toOptions(s.battleMaps) }]} onChange={(targetMapId) => onChange({ targetMapId, targetCol: 0, targetRow: 0, ...(door.label === names.get(door.targetMapId) ? { label: names.get(targetMapId) ?? door.label } : {}) })} />
      <TextField label="Name shown above it" value={door.label} onCommit={(label) => onChange({ label })} />
      {s.townMaps.some((t) => t.id === door.targetMapId) && <SquarePick label="Arrives at" mapId={door.targetMapId} col={set ? door.targetCol : undefined} row={set ? door.targetRow : undefined} none="The usual start" onChange={(sq) => onChange({ targetCol: sq?.col ?? 0, targetRow: sq?.row ?? 0 })} />}
      <MomentPick label="Open" none="Always" value={door.unlockFlag} onChange={(unlockFlag) => onChange({ unlockFlag })} />
      <div><button className="wb-btn wb-btn-danger" onClick={onRemove}>Take it away</button></div>
    </div>
  );
}

export function FoePanel({ foe, mapName, strategies, onStrategies, onEdit, onChange, onRemove }: { foe: BattleMap['placements'][number]; mapName: string; strategies: string[]; onStrategies: (ids: string[]) => void; onEdit: () => void; onChange: (p: Partial<BattleMap['placements'][number]>) => void; onRemove: () => void }) {
  const s = useWorkbenchStore();
  const c = s.characters.find((x) => x.id === foe.characterId);
  const doing = useJobs((x) => x.jobs[foe.characterId]?.doing);
  const usual = s.aiProfiles.find((p) => p.id === c?.aiProfile)?.name;
  return (
    <div className="stack">
      {c && <div className="who small"><Face c={c} size={72} /><div><h2>{c.name}</h2><span className="muted">{doing ? 'Being drawn…' : `Level ${c.level}`}</span></div></div>}
      <div><button className="wb-btn" disabled={!c} onClick={onEdit}>{c && !c.assetId ? `Draw ${c.name}` : `Change ${c?.name ?? 'them'}`}</button></div>
      {c && <FoeBelongings foe={foe} c={c} back={mapName} onChange={onChange} />}
      <details><summary>How they fight{strategies.length > 1 ? `: one of ${strategies.length}` : ''}</summary><div className="stack">
      <Heading tip="Tick several and each one gets one of them at random when the battle begins, shared out so they differ. Tick one and they all do that. Tick none and they act as usual.">Every {c?.name ?? 'one'} in this battle</Heading>
      <div className="ticks">{s.aiProfiles.map((p) => <label key={p.id} className="check"><input type="checkbox" checked={strategies.includes(p.id)} onChange={(e) => onStrategies(e.target.checked ? [...strategies, p.id] : strategies.filter((x) => x !== p.id))} /> {p.name}</label>)}</div>
      <Pick label="This one only" value={foe.aiProfile ?? ''} groups={[{ options: [{ value: '', label: strategies.length ? 'Like the others here' : usual ? `As usual (${usual})` : 'As usual' }, ...toOptions(s.aiProfiles)] }]} onChange={(v) => onChange({ aiProfile: v || undefined })} />
      <div><button className="wb-btn wb-btn-danger" onClick={onRemove}>Take out of this battle</button></div>
      </div></details>
    </div>
  );
}
