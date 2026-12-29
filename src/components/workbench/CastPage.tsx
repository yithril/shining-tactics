import { useState } from 'react';
import { resolveClassTitle, withPlainNames } from '../../engine/disciplines';
import { learnedBy } from '../../engine/kit';
import { lookOf, weaponOf } from '../../engine/looks';
import { respectLock, respectPromotionLock } from '../../engine/pictureLock';
import { isKind } from '../../engine/spells';
import { usesOf } from '../../engine/uses';
import type { CharacterDef, Palette, Promotion } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { BattlePicture, FacePicture, MapPicture } from '../Figure';
import { WispPicture } from '../WispPicture';
import { BattleStage, foeFor, usePreview } from './BattleStage';
import { makeFaces, makeHero, ownerOf, useJobs, usePixelLab, whatIsMissing, type Redo } from './heroMaker';
import { FightButton } from './HowTheyFight';
import { SignatureButton } from './MovePage';
import { SpotButton } from './SpellSpots';
import { Belongings } from './Belongings';
import { PictureMaker } from './PictureMaker';
import { ThingIcon } from './MapGrid';
import { itemAs } from '../../engine/makers';
import { oneUndo } from './autosave';
import { openThing } from './Place';
import { Over } from './placeTools';
import { Classes, Items } from './RulesEditor';
import { go } from './routes';
import { DeleteButton, Heading, NumberField, Pick, PicturePick, TextField, Tip, toOptions } from './ui';

export const STAT_NAMES = { hp: 'Health', mp: 'Magic', att: 'Attack', def: 'Defense', agi: 'Speed', mov: 'Move' } as const;
export const MOVEMENT = [
  { value: 'foot', label: 'On foot' }, { value: 'mounted', label: 'Mounted' },
  { value: 'flyer', label: 'Flying' }, { value: 'aquatic', label: 'Only in water' },
  { value: 'swimmer', label: 'On foot, and swims' },
];

const change = (id: string, patch: Partial<CharacterDef>) => {
  const now = useWorkbenchStore.getState();
  const c = now.characters.find((x) => x.id === id);
  if (c) now.updateCharacter(id, respectLock(c, patch));
};

/** A face, or how they look on the map until they have one. */
export function Face({ c, size = 48 }: { c: CharacterDef; size?: number }) {
  const assets = useWorkbenchStore((s) => s.approvedAssets);
  return <span className="face" style={{ width: size, height: size }}>{c.portraitAssetId ? <FacePicture look={lookOf(c)} assets={assets} /> : <MapPicture look={lookOf(c)} assets={assets} size={size} still />}</span>;
}

const LISTED = 40;
/** Heroes and monsters each have their own list. Villagers live in their towns. */
export function CastPage({ id }: { id?: string }) {
  const s = useWorkbenchStore();
  const c = s.characters.find((x) => x.id === id) ?? s.characters[0];
  const [tab, setTab] = useState<'player' | 'enemy' | 'town'>(c.faction);
  const [q, setQ] = useState('');
  const fits = (name: string) => name.toLowerCase().includes(q.trim().toLowerCase());
  const drawn = (x: CharacterDef) => Boolean(x.portraitAssetId || x.assetId);
  const mine = s.characters.filter((x) => x.faction === tab && fits(x.name));
  const row = (x: CharacterDef) => <button key={x.id} className="cast-row" aria-current={x.id === c.id} onClick={() => go(`cast/${x.id}`)}><Face c={x} size={40} /><span>{x.name}</span></button>;
  const list = (people: CharacterDef[]) => <>{people.slice(0, LISTED).map(row)}{people.length > LISTED && <span className="muted">{people.length - LISTED} more. Type a name to find them.</span>}</>;
  const bare = mine.filter((x) => !drawn(x));
  const show = (t: typeof tab) => {
    setTab(t);
    setQ('');
    const one = t === 'town' ? null : s.characters.find((x) => x.faction === t && drawn(x)) ?? s.characters.find((x) => x.faction === t);
    if (one && one.faction !== c.faction) go(`cast/${one.id}`);
  };
  const towns = s.townMaps.map((t) => ({ t, people: t.things.filter((x) => x.kind === 'person' && !x.characterId && fits(x.name)) })).filter((x) => x.people.length);
  return (
    <main className="cast">
      <nav aria-label="Cast">
        <div className="switch" role="group" aria-label="Who to show">{([['player', 'Heroes'], ['enemy', 'Monsters'], ['town', 'Villagers']] as const).map(([k, label]) => <button key={k} aria-pressed={tab === k} onClick={() => show(k)}>{label}</button>)}</div>
        <input className="wb-input" type="search" placeholder="Find by name" aria-label="Find by name" value={q} onChange={(e) => setQ(e.target.value)} />
        {tab !== 'town' && <button className="wb-btn wb-btn-primary" onClick={() => { setQ(''); go(`cast/${s.addCharacter(tab === 'player' ? 'New hero' : 'New monster', tab)}`); }}>{tab === 'player' ? '+ New hero' : '+ New monster'}</button>}
        <div className="cast-list">
          {tab === 'town' ? (
            <>
              <p className="muted">Villagers belong to the town they stand in. Click one to go there.</p>
              {towns.map(({ t, people }) => <details key={t.id} open={Boolean(q) || towns.reduce((n, x) => n + x.people.length, 0) <= LISTED || undefined}><summary>{t.name} ({people.length})</summary>{people.slice(0, LISTED).map((x) => <button key={x.id} className="cast-row" onClick={() => openThing(t.id, x.id)}><span className="face" style={{ width: 40, height: 40 }}><ThingIcon thing={x} /></span><span>{x.name}</span></button>)}{people.length > LISTED && <span className="muted">{people.length - LISTED} more. Type a name to find them.</span>}</details>)}
              {!towns.length && <p className="muted">Nobody by that name.</p>}
            </>
          ) : (
            <>
              {list(mine.filter(drawn))}
              {bare.length > 0 && <details open={Boolean(q) || !drawn(c) || undefined}><summary>Not drawn yet ({bare.length})</summary>{list(bare)}</details>}
              {!mine.length && <p className="muted">Nobody by that name.</p>}
            </>
          )}
        </div>
      </nav>
      {tab === 'town' ? <section className="page" /> : <CharacterPage key={c.id} id={c.id} onGone={() => go('cast')} />}
    </main>
  );
}

/** Everything about one hero or monster. Opens in the cast, or on top of a map. */
export function CharacterPage({ id, onGone }: { id: string; onGone: () => void }) {
  const c = useWorkbenchStore((s) => s.characters.find((x) => x.id === id));
  const doing = useJobs((s) => s.jobs[id]?.doing);
  if (!c) return null;
  const made = c.assetId && c.battleArt;
  return (
    <section className="stack page" aria-label={c.name}>
      {made && !doing ? <Finished c={c} /> : <Making c={c} />}
      {/* Someone new only needs a face. The rest already has an answer that works. */}
      {c.portraitAssetId || c.assetId ? <><Choices c={c} /><Details c={c} onGone={onGone} /></> : <details><summary>More choices</summary><div className="stack"><Choices c={c} /><Details c={c} onGone={onGone} /></div></details>}
    </section>
  );
}

/** Someone new: say who they are, choose a face, press one button. */
function Making({ c }: { c: CharacterDef }) {
  const assets = useWorkbenchStore((s) => s.approvedAssets);
  const job = useJobs((s) => s.jobs[c.id]);
  const lab = usePixelLab(job?.doing === null);
  const [again, setAgain] = useState(false);
  const [words, setWords] = useState<string | null>(null);
  const said = words ?? c.artWords ?? '';
  const face = c.portraitAssetId && !again;
  const foe = c.faction === 'enemy';
  return (
    <>
      <TextField title label="Name" value={c.name} onCommit={(name) => change(c.id, { name })} />
      <div className="making">
        {face && (
          <div className="stack">
            <span className="face big"><FacePicture look={lookOf(c)} assets={assets} alt={`Portrait of ${c.name}`} /></span>
            <button className="wb-btn" disabled={Boolean(job?.doing) || c.picturesLocked} onClick={() => setAgain(true)}>Use another portrait</button>
          </div>
        )}
        <div className="stack">
          {!face && (
            <PictureMaker
              title="Who are they?" tip="Choose a face you like. Their body, walking and fighting are all drawn from it."
              owner={c.id} slot="face" category="portraits" prompt={said} plain
              actions={[{ label: 'Draw 3 to choose from', main: true, off: !lab.ready || !said.trim(), run: (say) => makeFaces(c, undefined, said, 3, say) }]}
              ownLabel="Use my own picture" kept={null}
              onKeep={(portraitAssetId) => { change(c.id, { portraitAssetId }); setAgain(false); }}
            >
              <TextField label="" aria="Who are they?" multiline value={c.artWords ?? ''} placeholder={foe ? 'A hunched goblin archer in a ragged green hood' : 'A brave young armadillo knight'} onDraft={setWords} onCommit={(artWords) => { setWords(null); change(c.id, { artWords }); }} />
            </PictureMaker>
          )}
          {again && <div><button className="wb-btn plain" onClick={() => setAgain(false)}>Keep the portrait I have</button></div>}
          <Shape c={c} words={Boolean(face)} />
          {face && (
            <>
              <TextField label={`How ${c.creature ? 'does it' : 'do they'} cast? You can leave this empty.`} value={c.castWords ?? ''} placeholder={c.creature ? 'Glows and spreads its tentacles wide' : 'Raises an open hand, then pushes it forward'} onCommit={(castWords) => change(c.id, { castWords })} />
              {!c.creature && <CastPosePick c={c} set={(p) => change(c.id, p)} />}
              <button className="wb-btn wb-btn-primary huge" disabled={!lab.ready || Boolean(job?.doing)} onClick={() => void makeHero(c)}>{job?.doing ? `Drawing ${job.doing}…` : c.frontAssetId ? 'Make the rest' : foe ? 'Make the whole monster' : 'Make the whole hero'}</button>
              {job?.doing
                ? <span role="status">This takes a few minutes. You can go back and keep building.</span>
                : <Money lab={lab} cost="Uses about 65 pictures' worth of PixelLab credits." />}
            </>
          )}
          {lab.why && <span className="warn-text">{lab.why}</span>}
          <Trouble id={c.id} />
        </div>
      </div>
    </>
  );
}

/** Most people leave this alone. Creatures get their own kind of body, and their own way to attack. */
/** How their body moves with every spell. */
function CastPosePick({ c, set }: { c: CharacterDef; set: (p: Partial<CharacterDef>) => void }) {
  return <Pick label="Casting pose. Used the next time they are drawn." value={c.castPose ?? ''} groups={[{ value: '', label: 'Raises a hand' }, { value: 'pray', label: 'Prays' }]} onChange={(v) => set({ castPose: v === 'pray' ? v : undefined })} />;
}

function Shape({ c, words }: { c: CharacterDef; words: boolean }) {
  return (
    <>
      <label className="check" title="It is drawn with its own kind of body, and never shown holding anything"><input type="checkbox" checked={Boolean(c.creature)} onChange={(e) => change(c.id, { creature: e.target.checked || undefined })} /> Not shaped like a person (a jellyfish, a wolf, a slime)</label>
      {c.creature && <label className="check"><input type="checkbox" checked={c.movementClass === 'flyer'} onChange={(e) => change(c.id, { movementClass: e.target.checked ? 'flyer' : 'foot' })} /> It flies or floats</label>}
      {c.creature && c.movementClass === 'flyer' && <label className="check" title="Up and down like a balloon, squashing a little at the bottom"><input type="checkbox" checked={Boolean(c.bouncy)} onChange={(e) => change(c.id, { bouncy: e.target.checked || undefined })} /> It bounces as it floats</label>}
      {c.creature && words && <TextField label="How does it attack? You can leave this empty." value={c.attackWords ?? ''} placeholder="Spins around and slaps with its tentacles" onCommit={(attackWords) => change(c.id, { attackWords: attackWords.trim() || undefined })} />}
    </>
  );
}

const Money = ({ lab, cost }: { lab: ReturnType<typeof usePixelLab>; cost: string }) => (lab.money ? <small>{cost} You have {lab.money.left} left.</small> : null);

function Trouble({ id }: { id: string }) {
  const job = useJobs((s) => s.jobs[id]);
  if (!job?.trouble.length || job.doing) return null;
  return <div className="notice" role="alert">{job.trouble.map((t) => <span key={t}>{t}</span>)}</div>;
}

/** Someone finished: see them fight, and say so if something looks wrong. */
function Finished({ c }: { c: CharacterDef }) {
  const s = useWorkbenchStore();
  const [action, setAction] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const [wrong, setWrong] = useState(false);
  const spells = [...new Set(learnedBy(c, s.disciplines).map((u) => u.skillId))]
    .map((id) => s.skills.find((k) => k.id === id))
    .filter((k) => k && !k.soon && !k.effects.includes('egress'));
  const kind = spells.some((k) => k!.id === action && isKind(k!));
  const { payload, timing } = usePreview(c, foeFor(s.characters, c, kind), action ?? 'attack');
  const play = (id: string) => { setAction(id); setLast(id); setRun((n) => n + 1); };
  const spell = spells.find((k) => k!.id === last && !k!.effects.includes('dash_move') && !k!.effects.includes('steal'));
  const weapon = weaponOf(s.items.find((i) => i.id === c.gear?.weaponId), s.items.find((i) => i.id === c.gear?.shieldId));
  const foe = c.faction === 'enemy';
  return (
    <>
      <div className="who">
        <Face c={c} size={120} />
        <div><TextField title label="Name" value={c.name} onCommit={(name) => change(c.id, { name })} /><span className="muted">Level {c.level} {c.kit?.className ?? resolveClassTitle(c.disciplines, withPlainNames(s.comboTitles, s.disciplines))}</span></div>
        <MapPicture look={lookOf(c)} assets={s.approvedAssets} size={96} />
      </div>
      <div className="stage-box">
        {action ? <BattleStage payload={payload} timing={timing} run={run} onDone={() => setAction(null)} /> : <div className={`still-stage ${foe ? 'foe' : ''}`}><BattlePicture look={lookOf(c)} assets={s.approvedAssets} weapon={weapon} hero={!foe} size={256} /></div>}
      </div>
      <div className="row">
        <button className="wb-btn" onClick={() => play('attack')}>Attack</button>
        {spells.map((k) => <button key={k!.id} className="wb-btn" onClick={() => play(k!.id)}>{k!.name}</button>)}
        <span className="push" />
        <button className="wb-btn plain" aria-expanded={wrong} onClick={() => setWrong(!wrong)}>Something looks wrong</button>
      </div>
      <div className="row"><FightButton c={c} /><SignatureButton c={c} />{spell && <SpotButton skill={spell} who={c} back={c.name} />}</div>
      {wrong && <RedoBox c={c} onDone={() => setWrong(false)} />}
      <Trouble id={c.id} />
    </>
  );
}

function RedoBox({ c, promotion, onDone }: { c: CharacterDef; promotion?: Promotion; onDone: () => void }) {
  const [words, setWords] = useState('');
  const [what, setWhat] = useState<Redo | 'face'>('battle');
  const lab = usePixelLab();
  const where = <Pick label="Where do you see it?" value={what} onChange={(v) => setWhat(v as Redo | 'face')} groups={[{ value: 'battle', label: 'When they fight or cast' }, { value: 'map', label: 'When they walk on the map' }, ...(c.creature ? [] : [{ value: 'hands', label: 'In how they hold their weapon' }]), ...(promotion ? [] : [{ value: 'face', label: 'In their portrait' }]), { value: 'all', label: 'Everywhere' }]} />;
  if (what === 'face') return <div className="notice calm">{where}<NewFace c={c} onDone={onDone} /></div>;
  const costs: Record<Redo, string> = { battle: 'About 25', map: 'About 20', hands: 'About 2', all: 'About 65' };
  return (
    <div className="notice calm">
      <TextField label="What's wrong?" value={words} placeholder="The tail is missing when they attack" onDraft={setWords} onCommit={setWords} />
      {where}
      <div className="row"><button className="wb-btn wb-btn-primary" disabled={!lab.ready || (what !== 'hands' && !words.trim())} onClick={() => { void makeHero(c, promotion, { what, wrong: words }); onDone(); }}>Redo it</button>{lab.money && <small>{costs[what]} pictures' worth. You have {lab.money.left} left.</small>}</div>
      {lab.why && <span className="warn-text">{lab.why}</span>}
    </div>
  );
}

/** The same person painted again, bright and fine like the heroes. Their body stays as it is. */
function NewFace({ c, onDone }: { c: CharacterDef; onDone: () => void }) {
  const lab = usePixelLab();
  const [words, setWords] = useState<string | null>(null);
  const said = words ?? c.artWords ?? '';
  if (c.picturesLocked) return <small>Their pictures are locked. Unlock them under "Pictures, copy and delete".</small>;
  return (
    <>
      <PictureMaker title="A new portrait" tip="Paints the same person again, to match your heroes' portraits. Their walking and fighting pictures stay as they are."
        owner={c.id} slot="face" category="portraits" prompt={said} plain kept={null} ownLabel="Use my own picture"
        actions={[{ label: 'Paint 3 to choose from', main: true, off: !lab.ready || !said.trim(), run: (say) => makeFaces(c, undefined, said, 3, say, true) }]}
        onKeep={(portraitAssetId) => { change(c.id, { portraitAssetId }); onDone(); }}>
        <TextField label="Who are they?" multiline value={c.artWords ?? ''} onDraft={setWords} onCommit={(artWords) => { setWords(null); change(c.id, { artWords }); }} />
      </PictureMaker>
      {lab.why && <span className="warn-text">{lab.why}</span>}
    </>
  );
}

/** The few things most often changed. */
function Choices({ c }: { c: CharacterDef }) {
  const s = useWorkbenchStore();
  const foe = c.faction === 'enemy';
  const [making, setMaking] = useState<{ kind: 'class' | 'item'; id: string } | null>(null);
  const newClass = () => {
    let id = '';
    oneUndo(() => { id = s.addDiscipline('New class'); }, () => change(c.id, { disciplines: [id] }));
    setMaking({ kind: 'class', id });
  };
  const newItem = (slot: 'weaponId' | 'shieldId') => {
    let id = '';
    oneUndo(() => { id = s.addItem('New item'); }, () => { if (slot === 'shieldId') s.updateItem(id, itemAs('Shield', 'Starter')); }, () => change(c.id, { gear: { ...c.gear, [slot]: id } }));
    setMaking({ kind: 'item', id });
  };
  const combos = s.disciplines.flatMap((a, i) => [[a.id], ...s.disciplines.slice(i + 1).map((b) => [a.id, b.id])]);
  const key = (ids: readonly string[]) => [...ids].sort().join('+');
  if (!combos.some((x) => key(x) === key(c.disciplines))) combos.unshift(c.disciplines);
  const named = (ids: readonly string[]) => {
    const names = ids.map((d) => s.disciplines.find((x) => x.id === d)?.name ?? '?').join(' and ');
    const title = resolveClassTitle(ids, withPlainNames(s.comboTitles, s.disciplines));
    return ids.length > 1 && title !== names ? `${title} (${names})` : names;
  };
  return (
    <div className="fields three">
      {!c.kit && <Pick label="Class" value={key(c.disciplines)} groups={[{ options: combos.map((x) => ({ value: key(x), label: named(x) })) }, { options: [{ value: '+new', label: 'Make a new class…' }] }]} onChange={(v) => { if (v === '+new') return newClass(); const picked = combos.find((x) => key(x) === v); if (picked) change(c.id, { disciplines: picked }); }} />}
      <Pick label="Holds" value={c.gear?.weaponId ?? ''} groups={[{ options: [{ value: '', label: 'Nothing' }, ...toOptions(s.items.filter((i) => i.kind === 'weapon'))] }, { options: [{ value: '+new', label: 'Make a new weapon…' }] }]} onChange={(v) => v === '+new' ? newItem('weaponId') : change(c.id, { gear: { ...c.gear, weaponId: v || undefined } })} />
      {foe
        ? <Pick label="How it acts" value={c.aiProfile ?? 'aggressive'} groups={toOptions(s.aiProfiles)} onChange={(aiProfile) => change(c.id, { aiProfile })} />
        : <Pick label="Shield" value={c.gear?.shieldId ?? ''} groups={[{ options: [{ value: '', label: 'Nothing' }, ...toOptions(s.items.filter((i) => i.kind === 'shield'))] }, { options: [{ value: '+new', label: 'Make a new shield…' }] }]} onChange={(v) => v === '+new' ? newItem('shieldId') : change(c.id, { gear: { ...c.gear, shieldId: v || undefined } })} />}
      {foe && <div className="stack usual"><Belongings name={c.name} back={c.name} gear={c.gear} carries={c.carries ?? []} onChange={(p) => change(c.id, p.carries?.length === 0 ? { ...p, carries: undefined } : p)} /></div>}
      {making && <Over title="Make something for them" back={c.name} onClose={() => setMaking(null)}><div className="narrow">{making.kind === 'class' ? <Classes id={making.id} alone done={{ label: `Use it for ${c.name}`, run: () => setMaking(null) }} /> : <Items id={making.id} alone done={{ label: `Give it to ${c.name}`, run: () => setMaking(null) }} />}</div></Over>}
    </div>
  );
}

function Details({ c, onGone }: { c: CharacterDef; onGone: () => void }) {
  const s = useWorkbenchStore();
  const foe = c.faction === 'enemy';
  const set = (patch: Partial<CharacterDef>) => change(c.id, patch);
  return (
    <>
      <details>
        <summary>Numbers</summary>
        <div className="stack">
          <div className="fields three">
            <NumberField label="Level" min={1} max={99} value={c.level} onCommit={(level) => set({ level })} />
            {(Object.keys(STAT_NAMES) as Array<keyof typeof STAT_NAMES>).map((k) => (
              <NumberField key={k} label={STAT_NAMES[k]} min={k === 'hp' || k === 'mov' ? 1 : 0} max={999} value={c.stats[k]} onCommit={(v) => set({ stats: { ...c.stats, [k]: v } })} />
            ))}
            {foe && <NumberField label="Gold when beaten" value={c.gold ?? c.level * 10} onCommit={(gold) => set({ gold })} />}
            <NumberField label="Hits from (squares)" min={1} max={9} value={c.weaponRange[0]} onCommit={(v) => set({ weaponRange: [v, Math.max(v, c.weaponRange[1])] })} />
            <NumberField label="Hits up to (squares)" min={1} max={9} value={c.weaponRange[1]} onCommit={(v) => set({ weaponRange: [Math.min(v, c.weaponRange[0]), v] })} />
            <Pick label="Moves" value={c.movementClass} groups={MOVEMENT} onChange={(v) => set({ movementClass: v as CharacterDef['movementClass'] })} />
          </div>
          {foe && <label className="check"><input type="checkbox" checked={c.isBoss} onChange={(e) => set({ isBoss: e.target.checked })} /> Boss (plays the boss music)</label>}
          {foe && <label className="check" title="Hurt by Smite Undead."><input type="checkbox" checked={Boolean(c.undead)} onChange={(e) => set({ undead: e.target.checked || undefined })} /> Undead</label>}
          <div className="fields three">
            <Pick label="May answer a hit with" value={c.answer?.skillId ?? ''} groups={[{ options: [{ value: '', label: 'Nothing' }, ...toOptions(s.skills.filter((k) => k.effects.includes('damage') && k.element !== 'none'))] }]} onChange={(skillId) => set({ answer: skillId ? { chance: 50, ...c.answer, skillId } : undefined })} />
            {c.answer && <NumberField label="How often (out of 100)" min={1} max={100} value={c.answer.chance} onCommit={(chance) => set({ answer: { ...c.answer!, chance } })} />}
            {c.answer && <TextField label="Its name when they do it" value={c.answer.name ?? ''} placeholder={s.skills.find((k) => k.id === c.answer!.skillId)?.name} onCommit={(name) => set({ answer: { ...c.answer!, name: name || undefined } })} />}
          </div>
        </div>
      </details>
      {!foe && <details><summary>Promotions</summary><Promotions c={c} /></details>}
      {!foe && <details><summary>Joining the Force</summary><Joining c={c} /></details>}
      <details>
        <summary>Pictures, copy and delete</summary>
        <div className="stack">
          {!whatIsMissing(c) && <Shape c={c} words />}
          <TextField label="How they cast, for every spell. Used the next time they are drawn." value={c.castWords ?? ''} placeholder="Raises an open hand, then pushes it forward" onCommit={(castWords) => set({ castWords })} />
          {!c.creature && <CastPosePick c={c} set={set} />}
          <label className="check"><input type="checkbox" checked={Boolean(c.picturesLocked)} onChange={(e) => set({ picturesLocked: e.target.checked || undefined })} /> Lock their pictures, so nothing replaces them by accident</label>
          <fieldset disabled={c.picturesLocked} className="row">
            <PicturePick label="Portrait" kinds={['portraits']} value={c.portraitAssetId} onChange={(portraitAssetId) => set({ portraitAssetId })} />
            {c.faction === 'player' && c.portraitAssetId && ([['x', 'Face, across (%)'], ['top', 'Top of the head (%)'], ['bottom', 'Chin (%)']] as const).map(([k, label]) => {
              const head = c.head ?? { x: 0.5, top: 0.12, bottom: 0.58 };
              return <NumberField key={k} label={label} min={k === 'bottom' ? Math.round(head.top * 100) + 5 : 0} max={k === 'top' ? Math.round(head.bottom * 100) - 5 : 100} value={Math.round(head[k] * 100)} onCommit={(n) => set({ head: { ...head, [k]: n / 100 } })} />;
            })}
            <PicturePick label="On the map" kinds={['characters']} value={c.assetId} onChange={(assetId) => set({ assetId })} />
          </fieldset>
          <fieldset disabled={c.picturesLocked}><Colours value={c.spritePalette} onChange={(spritePalette) => set({ spritePalette })} tip="Read from their body when it is drawn. Promotions swap these for new ones." /></fieldset>
          {!foe && !c.isLeader && (
            <div className="colours">
              <WispPicture color={c.wispColor ?? c.spritePalette.accent} />
              <label className="wb-label">Wisp<input type="color" value={c.wispColor ?? c.spritePalette.accent} onChange={(e) => set({ wispColor: e.target.value })} /></label>
              {c.wispColor && <button className="wb-btn plain" onClick={() => set({ wispColor: undefined })}>Use their trim color</button>}
              <Tip>After they fall in battle, they float at HQ as a wisp of this color until a priest brings them back.</Tip>
            </div>
          )}
          <div className="row">
            <button className="wb-btn" onClick={() => { const id = s.copyEntity('characters', c.id); s.updateCharacter(id, { picturesLocked: undefined }); go(`cast/${id}`); }}>Make a copy</button>
            <DeleteButton what={foe ? 'monster' : 'hero'} uses={[...(c.isLeader && !foe ? ['the leader of the Force'] : []), ...usesOf(s, 'characters', c.id)]} onDelete={() => { s.removeEntity('characters', c.id); onGone(); }} />
          </div>
        </div>
      </details>
    </>
  );
}

function Joining({ c }: { c: CharacterDef }) {
  const s = useWorkbenchStore();
  const set = (patch: Partial<CharacterDef>) => change(c.id, patch);
  if (c.isLeader) return <span>The leader is always in the Force.</span>;
  return (
    <div className="stack">
      <Pick label="How they join" value={c.joins ?? 'ask'} groups={[{ value: 'start', label: 'In the Force from the start' }, { value: 'ask', label: 'The player asks them at HQ' }, { value: 'scene', label: 'A scene says so' }]} onChange={(v) => set({ joins: v as CharacterDef['joins'] })} />
      {c.joins === 'scene' && <small>Add "Joins Force" to any scene.</small>}
      {c.joins !== 'start' && c.joins !== 'scene' && (
        <div className="fields">
          <NumberField label="Friendship needed (0 to 5)" max={5} value={c.minBond ?? 0} onCommit={(minBond) => set({ minBond })} />
          <NumberField label="Friendship at first (0 to 5)" max={5} value={c.startBond ?? 0} onCommit={(startBond) => set({ startBond })} />
        </div>
      )}
      <Pick label="Will not join together with" value={c.rivalId ?? ''} groups={[{ options: [{ value: '', label: 'Nobody' }, ...toOptions(s.characters.filter((x) => x.faction === 'player' && x.id !== c.id))] }]} onChange={(v) => set({ rivalId: v || undefined })} />
      <TextField label="What they say at HQ" multiline value={c.quote ?? ''} onCommit={(quote) => set({ quote })} />
    </div>
  );
}

const COLOUR_NAMES = { primary: 'Clothes', cape: 'Cape', accent: 'Trim', secondary: 'Leather' } as const;
function Colours({ value, onChange, tip }: { value: Palette; onChange: (p: Palette) => void; tip: string }) {
  return (
    <div className="colours">
      {(Object.keys(COLOUR_NAMES) as Array<keyof Palette>).map((k) => (
        <label key={k} className="wb-label">{COLOUR_NAMES[k]}<input type="color" value={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} /></label>
      ))}
      <Tip>{tip}</Tip>
    </div>
  );
}

/** Something clearly different to start from. */
const NEW_COLOURS: Array<Partial<Palette>> = [{ primary: '#e8e2cf', accent: '#ffc93c' }, { primary: '#51307f', accent: '#c05bff' }, { primary: '#2f7a45', accent: '#d9c08a' }];

/** The three things the player may choose from. */
function Promotions({ c }: { c: CharacterDef }) {
  const s = useWorkbenchStore();
  const list = c.promotions ?? [];
  const free = s.disciplines.filter((d) => !c.disciplines.includes(d.id) && !list.some((p) => p.disciplineId === d.id));
  const put = (promotions: Promotion[]) => change(c.id, { promotions });
  return (
    <div className="stack">
      <Heading tip={`At level ${s.settings.promoteLevel} the player picks one of these, once. It adds a class and changes how they look. Change the level in the Library, under Game settings.`}>{list.length} of 3</Heading>
      {list.map((p) => (
        <PromotionCard key={p.disciplineId} c={c} p={p} free={free.map((d) => d.id)}
          onChange={(patch) => put(list.map((x) => (x.disciplineId === p.disciplineId ? { ...x, ...respectPromotionLock(x, patch) } : x)))}
          onRemove={() => put(list.filter((x) => x.disciplineId !== p.disciplineId))} />
      ))}
      <div className="row">
        <button className="wb-btn" disabled={list.length >= 3 || !free.length} onClick={() => put([...list, { disciplineId: free[0].id, name: '', look: 'colors', palette: { ...c.spritePalette, ...NEW_COLOURS[list.length] } }])}>+ Add a choice</button>
        {list.length < 3 && !free.length && <Tip>Make another class first, in the Library.</Tip>}
      </div>
    </div>
  );
}

function PromotionCard({ c, p, free, onChange, onRemove }: { c: CharacterDef; p: Promotion; free: string[]; onChange: (patch: Partial<Promotion>) => void; onRemove: () => void }) {
  const s = useWorkbenchStore();
  const owner = ownerOf(c, p);
  const job = useJobs((x) => x.jobs[owner]);
  const lab = usePixelLab(job?.doing === null);
  const [wrong, setWrong] = useState(false);
  const [words, setWords] = useState<string | null>(null);
  const said = words ?? p.artWords ?? '';
  const look = lookOf(c, p);
  const weapon = weaponOf(s.items.find((i) => i.id === c.gear?.weaponId), s.items.find((i) => i.id === c.gear?.shieldId));
  const missing = whatIsMissing(c, p);
  const box = <TextField label={p.look === 'extra' ? 'What is added?' : 'Who are they now?'} value={p.artWords ?? ''} placeholder={p.look === 'extra' ? 'Golden wings' : 'The same knight in silver armor'} onDraft={setWords} onCommit={(artWords) => { setWords(null); onChange({ artWords }); }} />;
  return (
    <section className="card stack" aria-label={p.name || 'Promotion'}>
      <div className="row">{p.portraitAssetId && <span className="face" style={{ width: 108, height: 144 }}><FacePicture look={look} assets={s.approvedAssets} alt={`${c.name} after promotion`} /></span>}<MapPicture look={look} assets={s.approvedAssets} size={80} /><BattlePicture look={look} assets={s.approvedAssets} weapon={weapon} hero size={144} /></div>
      <div className="fields three">
        <TextField label="Becomes" value={p.name} placeholder={resolveClassTitle([...c.disciplines, p.disciplineId], withPlainNames(s.comboTitles, s.disciplines))} onCommit={(name) => onChange({ name: name.trim() })} />
        {!c.kit && <Pick label="Adds" value={p.disciplineId} groups={toOptions(s.disciplines.filter((d) => d.id === p.disciplineId || (!p.picturesLocked && !job?.doing && free.includes(d.id))))} onChange={(disciplineId) => onChange({ disciplineId })} />}
        <Pick label="Look" value={p.look} groups={p.picturesLocked ? [{ value: p.look, label: 'Locked' }] : [{ value: 'colors', label: 'New colors' }, { value: 'extra', label: 'New colors and one extra' }, { value: 'new', label: 'A whole new look' }]} onChange={(v) => onChange({ look: v as Promotion['look'] })} />
      </div>
      <fieldset disabled={p.picturesLocked}><Colours value={p.palette} onChange={(palette) => onChange({ palette })} tip="Swaps the hero's own colors for these, with no new pictures." /></fieldset>
      {p.look === 'new' && !p.portraitAssetId && (
        <PictureMaker title="Their new face" tip="Starts from their first portrait, so it stays the same person." owner={owner} slot="face" category="portraits" prompt={said} plain kept={null} ownLabel="Use my own picture"
          actions={[{ label: 'Draw 3 to choose from', main: true, off: !lab.ready || !said.trim(), run: (say) => makeFaces(c, p, said, 3, say) }]}
          onKeep={(portraitAssetId) => onChange({ portraitAssetId })}>{box}</PictureMaker>
      )}
      {p.look === 'extra' && !p.picturesLocked && box}
      {p.look !== 'colors' && (p.look === 'extra' || p.portraitAssetId) && (
        <div className="row">
          {missing || job?.doing
            ? <button className="wb-btn wb-btn-primary" disabled={!lab.ready || Boolean(job?.doing) || (p.look === 'extra' && !said.trim())} onClick={() => void makeHero(c, p)}>{job?.doing ? `Drawing ${job.doing}…` : 'Make their new look'}</button>
            : <button className="wb-btn plain" onClick={() => setWrong(!wrong)}>Something looks wrong</button>}
        </div>
      )}
      {wrong && <RedoBox c={c} promotion={p} onDone={() => setWrong(false)} />}
      <Trouble id={owner} />
      <div className="row">
        {p.picturesLocked && <button className="wb-btn plain" onClick={() => onChange({ picturesLocked: undefined })}>Unlock to change</button>}
        <button className="wb-btn wb-btn-danger" disabled={p.picturesLocked || Boolean(job?.doing)} onClick={onRemove}>Remove</button>
      </div>
    </section>
  );
}
