import { useState } from 'react';
import { startsFight } from '../../engine/storyEngine';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { makeUniqueId } from '../../engine/idRegistry';
import type { BattleMap, StoryLink } from '../../schemas/gameSchemas';
import { SquarePick } from './MapGrid';
import { Line } from './placePanels';
import { go } from './routes';
import { sceneWords, SceneSteps, Waits, whenWords } from './SceneSteps';
import { gateWords } from './StoryStops';
import { inTheWay, needWinFlag } from './WinPanel';
import { Pick, toOptions } from './ui';

type Trigger = 'talk' | 'step' | 'enter' | 'look' | 'door';
const TRIGGERS: Array<{ value: Trigger; label: string }> = [
  { value: 'talk', label: 'They talk to someone' },
  { value: 'step', label: 'They step on a square' },
  { value: 'enter', label: 'They arrive somewhere' },
  { value: 'look', label: 'They look at something' },
  { value: 'door', label: 'They go through a door' },
];
const TARGETS = { talk: ['person'], look: ['object', 'sign'] } as const;
type Where = Partial<StoryLink> & { mapId: string };

/** Every way the player can end up in this battle, and adding another. */
export function StartPanel({ battle, openDoor, openThing }: { battle: BattleMap; openDoor: (mapId: string, id: string) => void; openThing: (mapId: string, id: string) => void }) {
  const s = useWorkbenchStore();
  const id = battle.id;
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<Trigger | null>(null);
  const stops = s.campaign.acts.flatMap((a) => a.nodes);
  const at = stops.findIndex((n) => n.kind === 'battle' && n.refId === id);
  const gate = at >= 0 ? gateWords(s, stops[at]) : null;
  const byItself = gate && gate !== FINDS ? gate : null;
  const doors = [...s.townMaps, s.worldMap].flatMap((m) => m.portals.filter((p) => p.targetMapId === id).map((p) => ({ map: m, door: p })));
  const links = s.storyLinks.filter((l) => startsFight(l, id));
  const label = (flag?: string) => s.storyFlags.find((f) => f.id === flag)?.label;
  const near = [...stops.slice(0, Math.max(at, 0))].reverse().find((n) => n.kind === 'town')?.refId;

  const add = (trigger: Trigger, w: Where) => {
    setAdding(null);
    const town = s.townMaps.find((t) => t.id === w.mapId)!;
    if (trigger === 'door') {
      const doorId = makeUniqueId(`${town.id}_door`, town.portals.map((p) => p.id));
      return s.updateTownMap(town.id, { portals: [...town.portals, { id: doorId, label: battle.name, col: w.col!, row: w.row!, targetMapId: id, targetCol: 0, targetRow: 0, fastTravelEnabled: true }] });
    }
    // Once the battle is won it must not start again, so winning has to be remembered.
    needWinFlag(battle, () => setOpen(s.addLink({ ...w, when: trigger, steps: [{ do: 'fight', mapId: id }] }, `${id}_start`)));
  };

  return (
    <div className="stack">
      <h2>This battle starts when</h2>
      <div className="steps">
        {byItself && <div className="event"><button className="event-row" onClick={() => go('story')}><small>In the story</small><span>By itself, when {byItself}{stops[at].unlockFlag ? `, after "${label(stops[at].unlockFlag)}"` : ''}</span></button></div>}
        {doors.map(({ map, door }) => (
          <div key={`${map.id}_${door.id}`} className="event"><button className="event-row" onClick={() => openDoor(map.id, door.id)}><small>{map.name}</small><span>They go to "{door.label}"{door.unlockFlag ? `, after "${label(door.unlockFlag)}"` : ''}</span></button></div>
        ))}
        {links.map((l) => <Way key={l.id} link={l} battleId={id} open={open === l.id} onToggle={() => setOpen(open === l.id ? null : l.id)} openThing={openThing} />)}
      </div>
      {!byItself && !doors.length && !links.length && !adding && <span className="warn-text">Nothing starts this battle yet.</span>}
      {adding ? (
        <section className="card stack" aria-label="Another way to start it">
          <WhereForm key={adding} trigger={adding} first={near} onDone={(w) => add(adding, w)} />
          <div><button className="wb-btn plain" onClick={() => setAdding(null)}>Cancel</button></div>
        </section>
      ) : (
        <Pick label="Add a way to start it" value="" groups={[{ options: [{ value: '', label: 'Choose what the player does' }, ...TRIGGERS] }]} onChange={(v) => { if (v) { setAdding(v as Trigger); setOpen(null); } }} />
      )}
    </div>
  );
}

/** What `gateWords` says when the story does not come here by itself. */
const FINDS = 'the player finds the way here';

/** Asks where, and who or which square. Nothing is made until that is known. */
function WhereForm({ trigger, first, onDone }: { trigger: Trigger; first?: string; onDone: (w: Where) => void }) {
  const s = useWorkbenchStore();
  const [mapId, setMapId] = useState(first ?? s.townMaps[0]?.id ?? '');
  const town = s.townMaps.find((t) => t.id === mapId);
  const words = TRIGGERS.find((t) => t.value === trigger)!.label;
  return (
    <>
      <h3>{words}</h3>
      <Pick label="Where" value={mapId} groups={toOptions(s.townMaps)} onChange={setMapId} />
      {trigger === 'enter' && <div><button className="wb-btn wb-btn-primary" disabled={!town} onClick={() => onDone({ mapId })}>Add it</button></div>}
      {(trigger === 'step' || trigger === 'door') && <SquarePick key={mapId} label="Which square" mapId={mapId} onChange={(sq) => sq && onDone({ mapId, ...sq })} />}
      {(trigger === 'talk' || trigger === 'look') && town && <Who trigger={trigger} mapId={mapId} value="" onChange={(target) => onDone({ mapId, target })} />}
    </>
  );
}

function Who({ trigger, mapId, value, onChange }: { trigger: 'talk' | 'look'; mapId: string; value: string; onChange: (id: string) => void }) {
  const town = useWorkbenchStore((s) => s.townMaps.find((t) => t.id === mapId));
  const things = town?.things.filter((t) => (TARGETS[trigger] as readonly string[]).includes(t.kind)) ?? [];
  return (
    <>
      {things.length > 0 && <Pick label={trigger === 'talk' ? 'Who' : 'What'} value={value} groups={toOptions(things)} onChange={onChange} />}
      {town && !value && <div><button className="wb-btn" onClick={() => go(`place/${mapId}`)}>{trigger === 'talk' ? 'Someone' : 'Something'} new? Put {trigger === 'talk' ? 'them' : 'it'} in {town.name}</button></div>}
    </>
  );
}

/** One scene that ends in this battle. The battle itself always stays last. */
function Way({ link, battleId, open, onToggle, openThing }: { link: StoryLink; battleId: string; open: boolean; onToggle: () => void; openThing: (mapId: string, id: string) => void }) {
  const s = useWorkbenchStore();
  const town = s.townMaps.find((t) => t.id === link.mapId);
  const place = town ?? s.battleMaps.find((b) => b.id === link.mapId);
  const thing = town?.things.find((t) => t.id === link.target);
  const cut = link.steps.findIndex((x) => x.do === 'fight' && x.mapId === battleId);
  // An answer to a question starts the battle, so the whole talk belongs together.
  const inAnswer = cut < 0;
  const lead = inAnswer ? link.steps : link.steps.slice(0, cut);
  const save = (p: Partial<StoryLink>) => s.saveLink({ ...link, ...p });
  const setLead = (steps: StoryLink['steps']) => save({ steps: inAnswer ? steps : [...steps, ...link.steps.slice(cut)] });
  const own = lead[0]?.do === 'say' ? lead[0].text : '';
  const square = town && link.when === 'step' && link.col !== undefined && link.row !== undefined ? { col: link.col, row: link.row } : null;
  return (
    <div className="event" data-open={open}>
      <button className="event-row" aria-expanded={open} onClick={onToggle}><small>{place?.name ?? 'The story'}</small><span>{whenWords(s, link)}</span>{!open && lead.length > 0 && <small>{own ? `"${own}"` : sceneWords(s, lead)}</small>}</button>
      {open && (
        <div className="stack">
          {link.when === 'talk' && thing && !inAnswer && <Line thing={thing} label="What do they say first?" placeholder="Ha! I brought my army with me." steps={lead} onChange={setLead} />}
          {(link.when === 'talk' || link.when === 'look') && town && <Who trigger={link.when} mapId={town.id} value={link.target ?? ''} onChange={(target) => save({ target, steps: link.steps.map((x) => ((x.do === 'say' || x.do === 'ask' || x.do === 'emote') && x.who === link.target ? { ...x, who: target } : x)) })} />}
          {link.when === 'step' && town && <SquarePick label="Which square" mapId={town.id} col={link.col} row={link.row} onChange={(sq) => sq && save({ ...sq })} />}
          {square && inTheWay(s, town!, square) && <span className="warn-text">Something is in the way there, so the player can't step on it.</span>}
          {link.when === 'enter' && <small>If they lose, it starts again as soon as they come back here.</small>}
          {inAnswer
            ? <><span className="muted">An answer in this talk starts the battle.</span><SceneSteps steps={lead} mapId={link.mapId} speaker={link.target} onChange={setLead} /></>
            : link.when === 'talk'
            ? <details><summary>More happens before the battle</summary><SceneSteps steps={lead} mapId={link.mapId} speaker={link.target} onChange={setLead} /></details>
            : <div className="stack"><h3>What happens before the battle</h3><SceneSteps steps={lead} mapId={link.mapId} onChange={setLead} /></div>}
          <Waits link={link} />
          <div className="row">
            {thing && <button className="wb-btn" onClick={() => openThing(link.mapId, thing.id)}>Open {thing.name}</button>}
            {!inAnswer && <button className="wb-btn wb-btn-danger" onClick={() => (link.steps.length > cut + 1 ? save({ steps: link.steps.filter((_, i) => i !== cut) }) : s.removeLink(link.id))}>Take it away</button>}
          </div>
        </div>
      )}
    </div>
  );
}
