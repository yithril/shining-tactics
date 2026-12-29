import { useState } from 'react';
import { TalkBox, TalkPicture } from '../play/SceneOverlay';
import { describeLink, switchedOnBy } from '../../engine/storyCheck';
import { wrapDialogue } from '../../engine/storyEngine';
import { EMOTE_NAMES, EMOTES, type Emote } from '../../engine/emotes';
import { useWorkbenchStore, type WorkbenchStore } from '../../store/workbenchStore';
import { EVERYONE, MOST_ANSWERS, type AskStep, type Condition, type SceneStep, type StoryLink } from '../../schemas/gameSchemas';
import { MomentPick, NumberField, Pick, TextField, Tip, toOptions, type OptionGroup } from './ui';
import { oneUndo } from './autosave';
import { SquarePick } from './MapGrid';

export const STEP_NAMES: Record<SceneStep['do'], string> = {
  say: 'Say',
  ask: 'Ask',
  emote: 'Show a feeling',
  title: 'Title card',
  music: 'Music',
  item: 'Give item',
  gold: 'Give gold',
  join: 'Joins Force',
  moment: 'Remember',
  move: 'Move thing',
  sleep: 'Sleep or wake',
  foe: 'Enemy arrives',
  map: 'Go to map',
  fight: 'Start battle',
  save: 'Offer to save',
  shop: 'Open shop',
};

const MOVES = { aside: 'Moves aside', to: 'Goes to a square', hide: 'Disappears', show: 'Appears' } as const;

export const mapGroups = (s: WorkbenchStore): OptionGroup[] => [
  { name: 'Towns', options: toOptions(s.townMaps) },
  { name: 'World', options: toOptions([s.worldMap]) },
];

function whoGroups(s: WorkbenchStore, mapId: string): OptionGroup[] {
  const people = (here: boolean) =>
    s.townMaps.filter((t) => (t.id === mapId) === here).flatMap((t) => t.things.filter((x) => x.kind === 'person' || x.kind === 'object')).map((x) => ({ value: x.id, label: x.name }));
  return [
    { options: [{ value: 'storyteller', label: s.campaign.storyteller.name }] },
    { name: 'On this map', options: people(true) },
    { name: 'Heroes', options: toOptions(s.characters.filter((c) => c.faction === 'player')) },
    { name: 'Enemies', options: toOptions(s.characters.filter((c) => c.faction === 'enemy')) },
    { name: 'On other maps', options: people(false) },
  ];
}

const thingGroups = (s: WorkbenchStore, mapId: string): OptionGroup[] =>
  [...s.townMaps].sort((a, b) => Number(b.id === mapId) - Number(a.id === mapId)).map((t) => ({ name: t.name, options: toOptions(t.things.filter((x) => x.kind !== 'switch')) }));

const speakerName = (s: WorkbenchStore, who: string) =>
  who === 'storyteller' ? s.campaign.storyteller.name : ([...s.characters, ...s.townMaps.flatMap((t) => t.things)].find((x) => x.id === who)?.name ?? 'Choose');

const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? ''));

/** A whole scene in a few words, such as "General Varn and Kael talk". */
export function sceneWords(s: WorkbenchStore, steps: readonly SceneStep[]): string {
  const talkers = [...new Set(steps.flatMap((x) => (x.do === 'say' || x.do === 'ask' ? [speakerName(s, x.who)] : [])))];
  if (talkers.length) return `${listed(talkers)} ${talkers.length > 1 ? 'talk' : 'speaks'}`;
  return steps.map((x) => `${STEP_NAMES[x.do]} ${stepLine(s, x)}`.trim()).join(', ') || 'Nothing yet';
}

/** The first words of a talk, or what happens when there are none. */
export const firstWords = (s: WorkbenchStore, steps: readonly SceneStep[]) => {
  const said = steps.find((x) => (x.do === 'say' || x.do === 'ask') && x.text);
  return said && 'text' in said ? said.text : sceneWords(s, steps.filter((x) => x.do !== 'say' && x.do !== 'ask'));
};

/** What a scene waits for, such as "After Sea Cave won, before Kael joined". */
export function needsWords(s: WorkbenchStore, link: StoryLink): string {
  const name = (c: Condition) => s.storyFlags.find((f) => f.id === c.flag)?.label;
  const after = (link.onlyIf ?? []).filter((c) => !c.not).map((c) => `"${name(c) ?? 'choose what'}"`);
  const before = (link.onlyIf ?? []).filter((c) => c.not).map((c) => `"${name(c) ?? 'choose what'}"`);
  const words = [after.length && `after ${listed(after)}`, before.length && `before ${listed(before)}`].filter(Boolean).join(', ');
  return words ? words[0].toUpperCase() + words.slice(1) : 'At first';
}

/** When a scene happens, such as "On turn 3". */
export function whenWords(s: WorkbenchStore, link: StoryLink): string {
  const target = [...s.characters, ...s.townMaps.flatMap((t) => t.things)].find((x) => x.id === link.target)?.name ?? '?';
  const words: Partial<Record<StoryLink['when'], string>> = {
    turn: `On turn ${link.turn ?? 1}`, fall: `When ${target} falls`, win: 'After winning', lose: 'After losing', enter: 'On arriving',
    step: 'Stepping on a square', use: `Using ${s.items.find((i) => i.id === link.itemId)?.name ?? 'an item'} on ${target}`,
  };
  return `${words[link.when] ?? describeLink(s, link).replace(/ \([^)]*\)$/, '')}${link.onlyIf?.length ? `, ${needsWords(s, link).replace(/^./, (x) => x.toLowerCase())}` : ''}`;
}

/** One step in plain words. */
export function stepLine(s: WorkbenchStore, step: SceneStep): string {
  const name = (list: ReadonlyArray<{ id: string; name: string }>, id: string) => list.find((x) => x.id === id)?.name ?? 'Choose';
  const things = s.townMaps.flatMap((t) => t.things);
  switch (step.do) {
    case 'say': return `${step.who === 'storyteller' ? s.campaign.storyteller.name : name([...s.characters, ...things], step.who)}: ${step.text}`;
    case 'ask': return `${speakerName(s, step.who)}: ${step.text}`;
    case 'emote': return `${speakerName(s, step.who)}: ${EMOTE_NAMES[step.emote]}`;
    case 'title': return step.text;
    case 'music': return name(s.audioTracks, step.trackId);
    case 'item': return name(s.items, step.itemId);
    case 'gold': return `${step.amount} gold`;
    case 'join':
    case 'foe': return name(s.characters, step.characterId);
    case 'moment': return s.storyFlags.find((f) => f.id === step.flag)?.label ?? 'Choose';
    case 'move': return `${name(things, step.thingId)}: ${MOVES[step.how].toLowerCase()}`;
    case 'sleep': return `${step.who === EVERYONE ? `Everyone in ${name(s.townMaps, step.mapId)}` : name(things, step.who)}: ${step.wake ? 'wakes up' : 'loses their soul and sleeps'}`;
    case 'map':
    case 'fight': return step.mapId === '@last' ? 'Last town visited' : name([...s.townMaps, ...s.battleMaps, s.worldMap], step.mapId);
    default: return '';
  }
}

function newStep(s: WorkbenchStore, kind: SceneStep['do'], mapId: string, who: string): SceneStep {
  switch (kind) {
    case 'say': return { do: 'say', who, text: '' };
    case 'ask': return { do: 'ask', who, text: '', answers: [{ text: 'Yes', steps: [] }, { text: 'No', steps: [] }] };
    case 'emote': return { do: 'emote', who, emote: 'surprised' };
    case 'title': return { do: 'title', text: '' };
    case 'music': return { do: 'music', trackId: s.audioTracks[0]?.id ?? '' };
    case 'item': return { do: 'item', itemId: s.items[0]?.id ?? '' };
    case 'gold': return { do: 'gold', amount: 50 };
    case 'join': return { do: 'join', characterId: s.characters.find((c) => c.faction === 'player' && c.joins !== 'start')?.id ?? '' };
    case 'moment': return { do: 'moment', flag: '' };
    case 'move': {
      const things = s.townMaps.find((t) => t.id === mapId)?.things ?? [];
      return { do: 'move', thingId: (things.find((t) => t.kind === 'object') ?? things[0])?.id ?? '', how: 'aside' };
    }
    case 'sleep': return { do: 'sleep', who: EVERYONE, mapId: s.townMaps.find((t) => t.id === mapId)?.id ?? s.townMaps[0]?.id ?? '' };
    case 'foe': return { do: 'foe', characterId: s.characters.find((c) => c.faction === 'enemy')?.id ?? '', col: 12, row: 4 };
    case 'map': return { do: 'map', mapId: '@last' };
    case 'fight': return { do: 'fight', mapId: s.battleMaps[0]?.id ?? '' };
    case 'save': return { do: 'save' };
    case 'shop': return { do: 'shop' };
  }
}

function StepForm({ step, mapId, onChange }: { step: SceneStep; mapId: string; onChange: (s: SceneStep) => void }) {
  const s = useWorkbenchStore();
  const [draft, setDraft] = useState<string | null>(null);
  switch (step.do) {
    case 'say': {
      const boxes = wrapDialogue(draft ?? step.text);
      const things = s.townMaps.flatMap((t) => t.things);
      const who = [...s.characters, ...things].find((x) => x.id === step.who);
      return (
        <>
          <Pick label="Who speaks" value={step.who} groups={whoGroups(s, mapId)} onChange={(v) => onChange({ ...step, who: v })} />
          <TextField label="Words" multiline value={step.text} onDraft={setDraft} onCommit={(text) => { setDraft(null); onChange({ ...step, text }); }} />
          <div className="talk-preview">
            <TalkBox
              name={step.who === 'storyteller' ? s.campaign.storyteller.name : (who?.name ?? '')}
              text={boxes[boxes.length - 1]}
              picture={<TalkPicture data={s} assets={s.approvedAssets} who={step.who} />}
            />
          </div>
          {boxes.length > 1 && <small>Shown in {boxes.length} boxes, one after the other.</small>}
        </>
      );
    }
    case 'ask': return <Pick label="Who asks" value={step.who} groups={whoGroups(s, mapId)} onChange={(who) => onChange({ ...step, who })} />;
    case 'emote': return (
      <>
        <Pick label="Who" value={step.who} groups={whoGroups(s, mapId).map((g) => ({ ...g, options: g.options.filter((o) => o.value !== 'storyteller') })).filter((g) => g.options.length)} onChange={(who) => onChange({ ...step, who })} />
        <Pick label="Feeling" value={step.emote} groups={EMOTES.map((value) => ({ value, label: EMOTE_NAMES[value] }))} onChange={(emote) => onChange({ ...step, emote: emote as Emote })} />
        <Tip>It pops up over their head while they stand on the map. Someone who is not there is left out.</Tip>
      </>
    );
    case 'title': return <TextField label="Words on the card" value={step.text} onCommit={(text) => onChange({ ...step, text })} />;
    case 'music': return <Pick label="Song" value={step.trackId} groups={toOptions(s.audioTracks)} onChange={(trackId) => onChange({ ...step, trackId })} />;
    case 'item': return <Pick label="Item" value={step.itemId} groups={toOptions(s.items)} onChange={(itemId) => onChange({ ...step, itemId })} />;
    case 'gold': return <NumberField label="Gold" value={step.amount} onCommit={(amount) => onChange({ ...step, amount })} />;
    case 'join': return <Pick label="Who joins" value={step.characterId} groups={toOptions(s.characters.filter((c) => c.faction === 'player' && !c.isLeader))} onChange={(characterId) => onChange({ ...step, characterId })} />;
    case 'moment': {
      const flag = s.storyFlags.find((f) => f.id === step.flag);
      return (
        <>
          <MomentPick label="Remember that this has happened" value={step.flag} none={null} onChange={(id) => onChange({ ...step, flag: id ?? '' })} />
          {flag && <TextField key={flag.id} label="Call it something else" needed value={flag.label} onCommit={(label) => s.renameStoryFlag(flag.id, label)} />}
        </>
      );
    }
    case 'move': {
      const home = s.townMaps.find((t) => t.things.some((x) => x.id === step.thingId))?.id ?? mapId;
      return (
        <>
          <Pick label="What" value={step.thingId} groups={thingGroups(s, mapId)} onChange={(thingId) => onChange({ ...step, thingId })} />
          <Pick label="Does what" value={step.how} groups={Object.entries(MOVES).map(([value, label]) => ({ value, label }))} onChange={(how) => onChange({ ...step, how: how as keyof typeof MOVES })} />
          {step.how === 'to' && <SquarePick label="Where to" mapId={home} col={step.col} row={step.row} onChange={(sq) => onChange({ ...step, ...sq })} />}
        </>
      );
    }
    case 'sleep': return (
      <>
        <Pick
          label="Who" value={step.who === EVERYONE ? `${EVERYONE}${step.mapId}` : step.who}
          groups={[...s.townMaps].sort((a, b) => Number(b.id === mapId) - Number(a.id === mapId)).map((t) => ({ name: t.name, options: [{ value: `${EVERYONE}${t.id}`, label: `Everyone in ${t.name}` }, ...toOptions(t.things.filter((x) => x.kind === 'person'))] }))}
          onChange={(v) => onChange(v.startsWith(EVERYONE) ? { ...step, who: EVERYONE, mapId: v.slice(EVERYONE.length) } : { ...step, who: v, mapId: s.townMaps.find((t) => t.things.some((x) => x.id === v))?.id ?? step.mapId })}
        />
        <Pick label="What happens" value={step.wake ? 'wake' : 'sleep'} groups={[{ value: 'sleep', label: 'Loses their soul and sleeps' }, { value: 'wake', label: 'Gets their soul back and wakes' }]} onChange={(v) => onChange({ ...step, wake: v === 'wake' || undefined })} />
        <Tip>They stay like this until another scene changes it. Asleep, they do not walk, talk or sell anything.</Tip>
      </>
    );
    case 'foe': return (
      <>
        <Pick label="Which enemy" value={step.characterId} groups={toOptions(s.characters.filter((c) => c.faction === 'enemy'))} onChange={(characterId) => onChange({ ...step, characterId })} />
        <SquarePick label="Where" mapId={mapId} col={step.col} row={step.row} onChange={(sq) => sq && onChange({ ...step, ...sq })} />
      </>
    );
    case 'map': return (
      <>
        <Pick label="Where to" value={step.mapId} groups={[{ options: [{ value: '@last', label: 'Last town visited' }] }, ...mapGroups(s)]} onChange={(id) => onChange({ do: 'map', mapId: id })} />
        <SquarePick label="Arrives at" mapId={step.mapId} col={step.col} row={step.row} none="The usual start" onChange={(sq) => onChange({ do: 'map', mapId: step.mapId, ...sq })} />
      </>
    );
    case 'fight': return <Pick label="Which battle" value={step.mapId} groups={toOptions(s.battleMaps)} onChange={(id) => onChange({ ...step, mapId: id })} />;
    default: return null;
  }
}

/** The scene builder: things that happen, in order. */
export function SceneSteps({ steps, mapId, speaker, roomy, answer, onChange }: {
  steps: SceneStep[];
  /** The map the scene plays on; empty for whole-story scenes. */
  mapId: string;
  speaker?: string;
  /** On a page of its own: the common choices are buttons. */
  roomy?: boolean;
  /** These steps follow this answer. */
  answer?: string;
  onChange: (steps: SceneStep[]) => void;
}) {
  const s = useWorkbenchStore();
  const [open, setOpen] = useState<number | null>(null);
  const inBattle = s.battleMaps.some((b) => b.id === mapId);
  const swap = (i: number, by: number) => {
    const next = [...steps];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
    setOpen(i + by);
  };
  const groups: Array<{ name: string; kinds: Array<SceneStep['do']> }> = [
    { name: 'Talking', kinds: ['say', 'ask', 'emote', 'title', 'music'] },
    { name: 'Changes the game', kinds: ['item', 'gold', 'join', 'moment', 'move', 'sleep', ...(inBattle ? (['foe'] as const) : [])] },
    { name: 'Moves the player', kinds: ['map', 'fight', 'save', ...(mapId && !inBattle ? (['shop'] as const) : [])] },
  ];
  const add = (kind: SceneStep['do']) => {
    const last = [...steps].reverse().find((x) => x.do === 'say' || x.do === 'ask');
    const who = speaker ?? (last && 'who' in last ? last.who : undefined) ?? (mapId ? (s.characters.find((c) => c.isLeader)?.id ?? 'storyteller') : 'storyteller');
    // The shop opens when all is said, so new steps go before it.
    const end = steps[steps.length - 1]?.do === 'shop' && kind !== 'shop' ? steps.length - 1 : steps.length;
    onChange([...steps.slice(0, end), newStep(s, kind, mapId, who), ...steps.slice(end)]);
    // Words are typed straight into the line, so there is nothing to open.
    setOpen(speaker && (kind === 'say' || kind === 'ask') ? null : end);
  };
  const remember = () => {
    let flag = '';
    oneUndo(() => { flag = s.addStoryFlag(`${speaker ? `${speakerName(s, speaker)}: ` : ''}${(answer || 'an answer').replace(/[.!]+$/, '')}`); }, () => onChange([...steps, { do: 'moment', flag }]));
  };
  return (
    <div className="steps">
      {steps.map((step, i) => (
        <div key={i}>
          {step.do === 'ask' || (step.do === 'say' && open !== i) ? (
            <div className="say-row">
              <button aria-label={`Change this line by ${speakerName(s, step.who)}`} title={speakerName(s, step.who)} onClick={() => setOpen(open === i ? null : i)}><TalkPicture data={s} assets={s.approvedAssets} who={step.who} /><small>{speakerName(s, step.who)}</small></button>
              <TextField label="" aria={`${speakerName(s, step.who)} ${step.do === 'ask' ? 'asks' : 'says'}`} placeholder={step.do === 'ask' ? 'Will you help us?' : 'Write what they say.'} multiline value={step.text} onCommit={(text) => onChange(steps.map((x, n) => (n === i ? { ...step, text } : x)))} />
            </div>
          ) : (
            <button className="step-row" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              <b>{STEP_NAMES[step.do]}</b><span>{stepLine(s, step)}</span>
            </button>
          )}
          {step.do === 'ask' && <Answers step={step} mapId={mapId} speaker={speaker ?? step.who} roomy={roomy} onChange={(next) => onChange(steps.map((x, n) => (n === i ? next : x)))} />}
          {open === i && (
            <div className="step-open">
              <StepForm key={`${i}_${step.do}`} step={step} mapId={mapId} onChange={(next) => onChange(steps.map((x, n) => (n === i ? next : x)))} />
              <div className="row">
                <button className="wb-btn" disabled={i === 0} onClick={() => swap(i, -1)}>Up</button>
                <button className="wb-btn" disabled={i === steps.length - 1} onClick={() => swap(i, 1)}>Down</button>
                <button className="wb-btn wb-btn-danger" onClick={() => { onChange(steps.filter((_, n) => n !== i)); setOpen(null); }}>Remove</button>
              </div>
            </div>
          )}
        </div>
      ))}
      <div className="row add-step">
      {roomy && <button className="wb-btn" onClick={() => add('say')}>+ {answer === undefined ? 'Say something' : 'They say'}</button>}
      {roomy && answer === undefined && <button className="wb-btn" onClick={() => add('ask')}>+ Ask a question</button>}
      {answer !== undefined && !steps.some((x) => x.do === 'moment') && <button className="wb-btn" title="Anyone in the game can then say something different because of it" onClick={remember}>+ Remember this answer</button>}
      <select className="wb-select" aria-label="Add a step" value="" onChange={(e) => add(e.target.value as SceneStep['do'])}>
        <option value="">{roomy || answer !== undefined ? '+ Something else happens' : '+ Add to this scene'}</option>
        {groups.map((g) => <optgroup key={g.name} label={g.name}>{g.kinds.map((k) => <option key={k} value={k}>{k === 'ask' ? 'Ask a question' : STEP_NAMES[k]}</option>)}</optgroup>)}
      </select>
      </div>
    </div>
  );
}

/** What the player can answer, side by side, each with what happens then. */
function Answers({ step, mapId, speaker, roomy, onChange }: { step: AskStep; mapId: string; speaker?: string; roomy?: boolean; onChange: (s: AskStep) => void }) {
  const set = (n: number, p: Partial<AskStep['answers'][number]>) => onChange({ ...step, answers: step.answers.map((a, i) => (i === n ? { ...a, ...p } : a)) });
  return (
    <div className="answers">
      {step.answers.map((a, n) => (
        <section key={n} className="answer stack" aria-label={`Answer ${n + 1}`}>
          <div className="row">
            <TextField label="" aria={`Answer ${n + 1}`} placeholder="What the player says" value={a.text} onCommit={(text) => set(n, { text })} />
            {step.answers.length > 1 && <button className="wb-btn plain" aria-label={`Take away answer ${n + 1}`} title="Take this answer away" onClick={() => onChange({ ...step, answers: step.answers.filter((_, i) => i !== n) })}>×</button>}
          </div>
          <SceneSteps steps={a.steps} mapId={mapId} speaker={speaker} roomy={roomy} answer={a.text} onChange={(steps) => set(n, { steps })} />
        </section>
      ))}
      {step.answers.length < MOST_ANSWERS && <button className="wb-btn" onClick={() => onChange({ ...step, answers: [...step.answers, { text: '', steps: [] }] })}>+ Another answer</button>}
    </div>
  );
}

/** Everything a scene waits for. All of it has to be true. */
export function Waits({ link }: { link: StoryLink }) {
  const s = useWorkbenchStore();
  const needs = link.onlyIf ?? [];
  const set = (next: Condition[]) => s.saveLink({ ...link, onlyIf: next.length ? next : undefined });
  const change = (n: number, c: Condition) => set(needs.map((x, i) => (i === n ? c : x)));
  return (
    <div className="waits">
      {!needs.length && <span className="muted">Any time.</span>}
      {needs.map((c, n) => (
        <div key={n} className="wait">
          <b>{n ? 'and' : 'When'}</b>
          <MomentPick label="" aria={`Condition ${n + 1}`} none={null} value={c.flag} onChange={(flag) => change(n, { ...c, flag: flag ?? '' })} />
          <Pick label="" aria="Has it happened?" value={c.not ? 'not' : 'yes'} groups={[{ value: 'yes', label: 'has happened' }, { value: 'not', label: 'has not happened yet' }]} onChange={(v) => change(n, v === 'not' ? { flag: c.flag, not: true } : { flag: c.flag })} />
          <button className="wb-btn plain" aria-label={`Take away condition ${n + 1}`} title="Take this away" onClick={() => set(needs.filter((_, i) => i !== n))}>×</button>
          {c.flag && !c.not && !switchedOnBy(s, c.flag).length && <span className="warn-text">Nothing makes this happen yet.</span>}
        </div>
      ))}
      <div><button className="wb-btn" onClick={() => set([...needs, { flag: '' }])}>{needs.length ? '+ and also…' : '+ Only after something has happened'}</button></div>
    </div>
  );
}

const TOWN_WHENS: Array<[StoryLink['when'], string]> = [
  ['talk', 'Talk to'], ['look', 'Look at'], ['step', 'Step onto a square'], ['enter', 'Enter this map'],
  ['chest', 'Open a chest'], ['crate', 'Push a crate onto'], ['use', 'Use an item on'],
];
const BATTLE_WHENS: Array<[StoryLink['when'], string]> = [
  ['turn', 'A turn begins'], ['fall', 'Someone falls'], ['win', 'The battle is won'], ['lose', 'The battle is lost'],
];

/** Who or what a link can be about, for each kind of "when". */
function targetsFor(s: WorkbenchStore, link: StoryLink): Array<{ value: string; label: string }> {
  const things = s.townMaps.find((t) => t.id === link.mapId)?.things ?? [];
  const kinds: Partial<Record<StoryLink['when'], string[]>> = { talk: ['person'], look: ['object', 'sign'], chest: ['chest'], crate: ['switch'], use: ['person', 'object', 'sign'] };
  if (link.when === 'fall') {
    const placed = new Set(s.battleMaps.find((b) => b.id === link.mapId)?.placements.map((p) => p.characterId));
    return toOptions(s.characters.filter((c) => placed.has(c.id) || c.faction === 'player'));
  }
  return toOptions(things.filter((t) => kinds[link.when]?.includes(t.kind)));
}

/** One thing that happens: a line that opens into the words, with the "when" tucked away. */
export function EventCard({ link, open, onToggle }: { link: StoryLink; open: boolean; onToggle: () => void }) {
  const s = useWorkbenchStore();
  const inBattle = s.battleMaps.some((b) => b.id === link.mapId);
  const save = (patch: Partial<StoryLink>) => s.saveLink({ ...link, ...patch });
  const targets = targetsFor(s, link);
  // Something new, or something with a gap, shows when it happens straight away.
  const [asks] = useState(() => !link.steps.length || (link.when === 'step' && link.col === undefined));
  return (
    <div className="event" data-open={open}>
      <button className="event-row" aria-expanded={open} onClick={onToggle}><small>{whenWords(s, link)}</small><span>{sceneWords(s, link.steps)}</span></button>
      {open && (
        <div className="stack">
          <SceneSteps key={link.id} steps={link.steps} mapId={link.mapId} onChange={(steps) => save({ steps })} />
          <details open={asks || undefined}>
            <summary>When it happens</summary>
            <div className="stack">
              <Pick
                label="When"
                value={link.when}
                groups={(inBattle ? BATTLE_WHENS : TOWN_WHENS).map(([value, label]) => ({ value, label }))}
                onChange={(when) => {
                  const next: StoryLink = { id: link.id, mapId: link.mapId, when: when as StoryLink['when'], onlyIf: link.onlyIf, steps: link.steps };
                  if (when === 'turn') next.turn = 2;
                  else if (when === 'use') next.itemId = s.items[0]?.id;
                  next.target = targetsFor(s, next)[0]?.value;
                  s.saveLink(next);
                }}
              />
              {targets.length > 0 && <Pick label={link.when === 'fall' ? 'Who' : 'Who or what'} value={link.target ?? ''} groups={targets} onChange={(target) => save({ target })} />}
              {!targets.length && ['talk', 'look', 'chest', 'crate', 'fall', 'use'].includes(link.when) && <small>There is nothing like that on this map yet.</small>}
              {link.when === 'turn' && <NumberField label="Turn" min={1} value={link.turn ?? 1} onCommit={(turn) => save({ turn })} />}
              {link.when === 'use' && <Pick label="Item" value={link.itemId ?? ''} groups={toOptions(s.items)} onChange={(itemId) => save({ itemId })} />}
              {link.when === 'step' && <SquarePick label="Square" mapId={link.mapId} col={link.col} row={link.row} onChange={(sq) => save({ ...sq })} />}
              <OnlyAfter link={link} />
            </div>
          </details>
        </div>
      )}
    </div>
  );
}

/** Which part of the story a scene waits for, its place among the others, and taking it out. */
export function OnlyAfter({ link }: { link: StoryLink }) {
  const s = useWorkbenchStore();
  return (
    <>
      <Waits link={link} />
      <div className="row">
        <Tip>If several scenes fit, the lowest one plays. Move this one with Up and Down.</Tip>
        <button className="wb-btn" onClick={() => s.moveLink(link.id, -1)}>Up</button>
        <button className="wb-btn" onClick={() => s.moveLink(link.id, 1)}>Down</button>
        <button className="wb-btn wb-btn-danger" onClick={() => s.removeLink(link.id)}>Delete scene</button>
      </div>
    </>
  );
}
