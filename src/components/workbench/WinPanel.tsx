import { useState } from 'react';
import { codeAt } from '../../engine/layers';
import { everyStep, startsFight, waitsOnlyFor } from '../../engine/storyEngine';
import { useWorkbenchStore, type WorkbenchStore } from '../../store/workbenchStore';
import type { BattleMap, SceneStep, StoryLink, TownMapDef, TownThing } from '../../schemas/gameSchemas';
import { oneUndo } from './autosave';
import { SquarePick, ThingIcon } from './MapGrid';
import { Line } from './placePanels';
import { keepsWorking } from './TalkPage';
import { go } from './routes';
import { mapGroups, SceneSteps } from './SceneSteps';
import { MomentPick, NumberField, Pick, Tip, toOptions } from './ui';

const SHOWN = 8;
type Going = Extract<SceneStep, { do: 'map' | 'fight' }>;
const isGoing = (x: SceneStep): x is Going => x.do === 'map' || x.do === 'fight';

/** The scene that always plays when this battle is won. */
export const winLink = (links: readonly StoryLink[], mapId: string) => [...links].reverse().find((l) => l.mapId === mapId && l.when === 'win' && !l.onlyIf?.length);
export const goingTo = (link?: StoryLink) => link?.steps.find(isGoing);

/** Everything about winning one battle: how, where the player goes, and what people say afterwards. */
export function WinPanel({ battle }: { battle: BattleMap }) {
  const s = useWorkbenchStore();
  const id = battle.id;
  const link = winLink(s.storyLinks, id);
  const steps = link?.steps ?? [];
  const going = goingTo(link);
  const town = s.townMaps.find((t) => t.id === going?.mapId);

  const setSteps = (next: SceneStep[]) => {
    if (link) return next.length ? s.saveLink({ ...link, steps: next }) : s.removeLink(link.id);
    if (next.length) s.addLink({ mapId: id, when: 'win', steps: next }, `${id}_won`);
  };
  const setGoing = (to?: Going) => setSteps(!to ? steps.filter((x) => x !== going) : going ? steps.map((x) => (x === going ? to : x)) : [...steps, to]);

  const stops = s.campaign.acts.flatMap((a) => a.nodes);
  const at = stops.findIndex((n) => n.kind === 'battle' && n.refId === id);
  const usual = at < 0 ? 'Back to the last town they were in' : stops[at + 1] ? `Next in the story: ${stops[at + 1].label}` : 'The end of the story';

  return (
    <div className="stack">
      <section className="stack" aria-label="How to win">
        <h2>How to win</h2>
        <Pick
          label="The player wins when"
          value={battle.win.kind}
          groups={[{ value: 'all', label: 'Every enemy has fallen' }, { value: 'target', label: 'One enemy has fallen' }, { value: 'survive', label: 'They last long enough' }]}
          onChange={(k) => s.updateBattleMap(id, { win: k === 'target' ? { kind: 'target', characterId: battle.placements[0]?.characterId } : k === 'survive' ? { kind: 'survive', turns: 5 } : { kind: 'all' } })}
        />
        {battle.win.kind === 'target' && <Pick label="Which enemy" value={battle.win.characterId ?? ''} groups={toOptions(s.characters.filter((c) => battle.placements.some((p) => p.characterId === c.id)))} onChange={(characterId) => s.updateBattleMap(id, { win: { kind: 'target', characterId } })} />}
        {battle.win.kind === 'survive' && <NumberField label="Turns" min={1} max={99} value={battle.win.turns ?? 5} onCommit={(turns) => s.updateBattleMap(id, { win: { kind: 'survive', turns } })} />}
      </section>

      <section className="stack" aria-label="Then they go to">
        <h2>Then they go to</h2>
        <Pick
          label="Map"
          value={going?.mapId ?? ''}
          groups={[{ options: [{ value: '', label: usual }, ...(at >= 0 || going?.mapId === '@last' ? [{ value: '@last', label: 'Back to the last town they were in' }] : [])] }, ...mapGroups(s), { name: 'Straight into a battle', options: toOptions(s.battleMaps.filter((b) => b.id !== id)) }]}
          onChange={(v) => setGoing(!v ? undefined : s.battleMaps.some((b) => b.id === v) ? { do: 'fight', mapId: v } : { do: 'map', mapId: v })}
        />
        {going && (stops[at + 1]?.kind === 'ending' || stops[at + 1]?.kind === 'cutscene') && at >= 0 && <small>The story shows "{stops[at + 1].label}" first.</small>}
        {town && going?.do === 'map' && (
          <>
            <SquarePick label="They appear here" mapId={town.id} col={going.col} row={going.row} none="The usual start" onChange={(sq) => setGoing({ do: 'map', mapId: town.id, ...sq })} />
            <Landing town={town} col={going.col} row={going.row} />
            <div><button className="wb-btn" onClick={() => go(`place/${town.id}`)}>Open {town.name}</button></div>
          </>
        )}
        <details><summary>{steps.length > (going ? 1 : 0) ? 'What happens first' : 'Something happens first'}</summary><SceneSteps steps={steps} mapId={id} onChange={setSteps} /></details>
      </section>

      <Afterwards key={town?.id} battle={battle} town={town} />
    </div>
  );
}

/** A wall, water, a person or a chest is on that square. */
export const inTheWay = (s: { tiles: WorkbenchStore['tiles'] }, town: TownMapDef, sq: { col: number; row: number }) =>
  s.tiles.find((t) => t.code === codeAt(town, sq.col, sq.row))?.moveCosts.foot === null || town.things.some((t) => !t.startsHidden && t.kind !== 'switch' && t.col === sq.col && t.row === sq.row);

/** Does something that needs winning to be remembered, and starts remembering it if it was not. One undo takes back both. */
export function needWinFlag(battle: BattleMap, then: (flag: string) => void) {
  const s = useWorkbenchStore.getState();
  if (battle.winFlag) return then(battle.winFlag);
  let made = '';
  oneUndo(() => { made = s.addStoryFlag(`${battle.name} won`); }, () => s.updateBattleMap(battle.id, { winFlag: made }), () => then(made));
}

/** Says when the chosen place does not make sense. */
function Landing({ town, col, row }: { town: TownMapDef; col?: number; row?: number }) {
  const s = useWorkbenchStore();
  const sq = col !== undefined && row !== undefined ? { col, row } : null;
  const blocked = sq && inTheWay(s, town, sq);
  const wayOut = town.portals.length > 0 || s.storyLinks.some((l) => l.mapId === town.id && everyStep(l.steps).some(isGoing));
  return (
    <>
      {blocked && <span className="warn-text">Something is in the way on that square, so they will appear right beside it.</span>}
      {!wayOut && <span className="warn-text">{town.name} has no door or scene that leads out yet, so the player would be stuck there.</span>}
    </>
  );
}

/** What each person says once the battle is won. The story moment behind it is made when it is first needed. */
function Afterwards({ battle, town }: { battle: BattleMap; town?: TownMapDef }) {
  const s = useWorkbenchStore();
  const towns = s.townMaps.filter((t) => t.things.some((x) => x.kind === 'person'));
  const [where, setWhere] = useState(town && towns.includes(town) ? town.id : towns[0]?.id ?? '');
  const [all, setAll] = useState(false);
  const place = towns.find((t) => t.id === where);
  const flag = battle.winFlag;
  const talks = (who: string) => s.storyLinks.filter((l) => l.mapId === where && l.when === 'talk' && l.target === who);
  const after = (who: string) => (flag ? [...talks(who)].reverse().find((l) => waitsOnlyFor(l, flag)) : undefined);
  const usual = (who: string) => [...talks(who)].reverse().find((l) => !l.onlyIf?.length && !startsFight(l));
  const change = (who: string, steps: SceneStep[]) => {
    const now = after(who);
    // With no words left, only their shop or saving would remain, so they go back to what they always say.
    if (now) return steps.length > keepsWorking(now).length ? s.saveLink({ ...now, steps }) : s.removeLink(now.id);
    if (steps.length) needWinFlag(battle, (won) => s.addLink({ mapId: where, when: 'talk', target: who, onlyIf: [{ flag: won }], steps: [...steps, ...keepsWorking(usual(who))] }, `${who}_talk`));
  };
  const people = place?.things.filter((t) => t.kind === 'person') ?? [];
  const shown = all ? people : [...people.filter((p) => after(p.id)), ...people.filter((p) => !after(p.id))].slice(0, SHOWN).sort((a, b) => people.indexOf(a) - people.indexOf(b));
  const changed = flag ? s.storyLinks.filter((l) => l.when === 'talk' && waitsOnlyFor(l, flag)).length : 0;
  const row = (p: TownThing) => {
    const own = after(p.id);
    const first = usual(p.id)?.steps.find((x) => x.do === 'say');
    return (
      <div key={p.id} className="after-row">
        <span className="face" style={{ width: 44, height: 44 }}><ThingIcon thing={p} /></span>
        <div>{own && own.steps[0]?.do === 'say' && own.steps[0].who !== p.id
          ? <span className="muted">{p.name} has a longer talk. Open it on the map.</span>
          : <Line thing={p} label={p.name} steps={own?.steps ?? []} placeholder={first?.do === 'say' ? `Still says: ${first.text}` : 'Says nothing yet'} onChange={(steps) => change(p.id, steps)} />}</div>
      </div>
    );
  };
  return (
    <section aria-label="What people say afterwards">
      <details><summary>What people say afterwards{changed ? ` (${changed} changed)` : ''}</summary><div className="stack">
      <small>Leave someone empty and they keep saying what they always say.</small>
      {towns.length > 1 && <Pick label="In" value={where} groups={toOptions(towns)} onChange={(v) => { setWhere(v); setAll(false); }} />}
      {place ? shown.map(row) : <span className="muted">No town has any people in it yet.</span>}
      {people.length > shown.length && <div><button className="wb-btn plain" onClick={() => setAll(true)}>Show all {people.length} people</button></div>}
      <details>
        <summary>Doors and scenes that wait for this</summary>
        <div className="with-tip"><MomentPick label="Winning means this has happened" none="Nothing" value={flag} onChange={(winFlag) => s.updateBattleMap(battle.id, { winFlag })} /><Tip>Choose the same words on a door, a scene or a person, and it waits until this battle is won.</Tip></div>
      </details>
      </div></details>
    </section>
  );
}
