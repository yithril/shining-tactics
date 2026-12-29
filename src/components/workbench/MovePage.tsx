import { learnedBy } from '../../engine/kit';
import { isKind } from '../../engine/spells';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { lookOf, weaponOf } from '../../engine/looks';
import { guessHit, type MoveSlot } from '../../engine/signature';
import { ENEMY_SPOT, HERO_SPOT } from '../../game/BattleCutsceneScene';
import type { AssetManifestEntry, CharacterDef, Discipline, OwnMove, Signature, Skill, Travel } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { BattlePicture } from '../Figure';
import { BackdropPicture } from './Backdrops';
import { TRAVELS } from './travels';
import { call, fresh, keepPicture, type AssetsAnswer } from './artTools';
import { BattleStage, foeFor, usePreview } from './BattleStage';
import { makeMove, readMove, moveKey, useMoveJob, usePixelLab, type MoveReading } from './heroMaker';
import { Over } from './placeTools';
import { Pick, TextField, toOptions } from './ui';

type Texts = { title: (name: string) => string; ask: string; person: string; creature: string };
const ANOTHER: Texts = { title: (n) => `${n}, attacking another way`, ask: 'How else do they attack?', person: 'Jumps up and kicks', creature: 'Rolls over them' };
const TEXTS: Record<MoveSlot, Texts> = {
  attack2: ANOTHER, attack3: ANOTHER, attack4: ANOTHER, attack5: ANOTHER,
  steal: { title: (n) => `${n}, stealing`, ask: 'How do they steal?', person: 'Tiptoes in, dips two fingers into a pocket and hops away', creature: 'Snatches it with one quick tentacle' },
  signature: { title: (n) => `${n}'s signature move`, ask: 'What do they do?', person: 'Spins around once, scarf flying, then stabs forward', creature: 'Spins around, then slaps them with its tentacles' },
  rest: { title: (n) => `${n}, resting`, ask: 'What do they do while they wait?', person: 'Breathes slowly while the scarf moves in the wind', creature: 'Its wings flap slowly up and down' },
  attack: { title: (n) => `${n}, attacking`, ask: 'How do they attack?', person: 'Swings low, then up', creature: 'Spins around and slaps with its tentacles' },
  cheap: { title: (n) => `${n}, bursting in`, ask: 'How do they join a friend\'s fight?', person: 'Slides in low, spins and slashes across their back', creature: 'Rolls in and bumps into them' },
  cast: { title: (n) => `${n}, casting`, ask: 'How do they cast?', person: 'Raises an open hand, then pushes it forward', creature: 'Glows and spreads its tentacles wide' },
  hurt: { title: (n) => `${n}, getting hurt`, ask: 'What happens when they are hit?', person: 'Staggers back, holding one arm', creature: 'Shakes and pulls its tentacles in' },
  fallen: { title: (n) => `${n}, falling`, ask: 'What happens when they are beaten?', person: 'Drops to their knees, then falls flat', creature: 'Goes flat like a puddle' },
};
const hits = (slot: MoveSlot) => slot !== 'rest' && slot !== 'hurt' && slot !== 'fallen';

export const moveOf = (c: CharacterDef, slot: MoveSlot): OwnMove | undefined => (slot === 'signature' ? c.signature : c.moves?.[slot]);
/** Someone with one of their moves changed, or back to the regular one. */
function withMove(c: CharacterDef, slot: MoveSlot, move: OwnMove | undefined): Pick<CharacterDef, 'signature' | 'moves'> {
  if (slot === 'signature') return { moves: c.moves, signature: move && { when: c.signature?.when ?? 'crit', travel: c.signature?.travel, ...move } };
  const { [slot]: _old, ...rest } = c.moves ?? {};
  const moves = move ? { ...rest, [slot]: move } : rest;
  return { signature: c.signature, moves: Object.keys(moves).length ? moves : undefined };
}

/** Opens the page for one moment of a fight: what is drawn only for them, or a way to give them one. */
export function MoveButton({ c, slot, back, label }: { c: CharacterDef; slot: MoveSlot; back: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="wb-btn" onClick={() => setOpen(true)}>{label}</button>
      {open && <Over title={TEXTS[slot].title(c.name)} back={back} onClose={() => setOpen(false)}><div className="narrow"><MovePage id={c.id} slot={slot} /></div></Over>}
    </>
  );
}

export function SignatureButton({ c }: { c: CharacterDef }) {
  const doing = useMoveJob(c.id, 'signature')?.doing;
  return <MoveButton c={c} slot="signature" back={c.name} label={doing ? 'Signature move: being drawn…' : c.signature ? 'Signature move' : 'Give them a signature move'} />;
}

function MovePage({ id, slot }: { id: string; slot: MoveSlot }) {
  const c = useWorkbenchStore((s) => s.characters.find((x) => x.id === id))!;
  const now = moveOf(c, slot);
  const text = TEXTS[slot];
  const setApprovedAssets = useWorkbenchStore((s) => s.setApprovedAssets);
  const assets = useWorkbenchStore((s) => s.approvedAssets);
  const job = useMoveJob(id, slot);
  const lab = usePixelLab(job?.doing === null);
  const [tries, setTries] = useState<AssetManifestEntry[] | null>(null);
  const [view, setView] = useState<'words' | 'choose' | 'kept'>(now ? 'kept' : 'words');
  const [words, setWords] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = Boolean(job?.doing);
  const drew = useRef(false);
  const said = words ?? now?.words ?? tries?.[0]?.prompt ?? (slot === 'attack' ? c.attackWords : slot === 'cast' ? c.castWords : undefined) ?? '';

  const take = (json: AssetsAnswer | null) => {
    if (json?.approved) setApprovedAssets(json.approved);
    // The newest are on top.
    const mine = (json?.staging ?? []).filter((a) => a.id.startsWith(moveKey(id, slot))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setTries(mine);
    return mine;
  };
  useEffect(() => {
    if (busy) { drew.current = true; return; }
    let live = true;
    void call<AssetsAnswer>('/api/workbench/assets').then(({ json }) => {
      if (!live) return;
      const mine = take(json);
      // New tries come first. So do old ones nobody has chosen from yet.
      if (mine.length && (drew.current || !now)) setView('choose');
      drew.current = false;
    }).catch(() => live && setTries([]));
    return () => { live = false; };
    // Looks again each time a drawing job ends.
  }, [busy, id, slot]); // eslint-disable-line react-hooks/exhaustive-deps

  const attempt = (run: () => Promise<void>) => { setError(null); run().catch((e) => setError(e instanceof Error ? e.message : 'Something went wrong.')); };
  const draw = (fix = '') => void makeMove(c, slot, said, fix);
  const keep = (asset: AssetManifestEntry, move: OwnMove) => attempt(async () => {
    take(await keepPicture('characters', asset.id));
    const s = useWorkbenchStore.getState();
    const fresher = s.characters.find((x) => x.id === id);
    if (fresher) s.updateCharacter(id, withMove(fresher, slot, move));
    setView('kept');
  });
  const drop = (asset: AssetManifestEntry) => attempt(async () => {
    const left = take((await call<AssetsAnswer>('/api/workbench/assets/discard', { category: 'characters', id: asset.id })).json);
    if (!left.length) setView(now ? 'kept' : 'words');
  });
  const own = now && assets.find((a) => a.id === now.assetId);

  return (
    <section className="stack page" aria-label={text.title(c.name)}>
      <h1>{text.title(c.name)}</h1>
      {busy ? (
        <div className="notice calm" role="status"><b>Drawing {job!.doing}…</b><span>This takes a few minutes. You can go back and keep building.</span></div>
      ) : view === 'kept' && now && own ? (
        <Kept c={c} slot={slot} move={now} asset={own} onAgain={() => setView('words')} onRedo={draw} ready={lab.ready} others={tries?.length ?? 0} onOthers={() => setView('choose')} />
      ) : view === 'choose' && tries?.length ? (
        <Choose c={c} slot={slot} tries={tries} onKeep={keep} onDrop={drop} onRedo={draw} ready={lab.ready} onWords={() => setView('words')} />
      ) : (
        <>
          <TextField label={text.ask} multiline value={said} placeholder={c.creature ? text.creature : text.person} onDraft={setWords} onCommit={setWords} />
          <div className="row">
            <button className="wb-btn wb-btn-primary huge" disabled={!lab.ready || !said.trim()} onClick={() => draw()}>Draw 2 to choose from</button>
            {(now || Boolean(tries?.length)) && <button className="wb-btn plain" onClick={() => setView(tries?.length ? 'choose' : 'kept')}>Back to what I have</button>}
          </div>
          {lab.money && <small>You have {lab.money.left} left.</small>}
        </>
      )}
      {lab.why && <span className="warn-text">{lab.why}</span>}
      {!busy && job?.trouble.length ? <div className="notice" role="alert">{job.trouble.map((t) => <span key={t}>{t}</span>)}</div> : null}
      {error && <div className="notice" role="alert">{error}</div>}
    </section>
  );
}

/** Plays a move in a fight, as it is right now. */
function Watch({ c, slot, move, asset, run }: { c: CharacterDef; slot: MoveSlot; move: OwnMove; asset: AssetManifestEntry; run: number }) {
  const s = useWorkbenchStore();
  const spell = slot === 'cast' ? spellsOf(c, s.disciplines, s.skills)[0] ?? s.skills.find((k) => k.effects.includes('damage')) : undefined;
  const actor = useMemo(() => {
    // Stealing, bursting in and other ways to attack are watched as the only attack, where they are easiest to see.
    const blow = slot.startsWith('attack') || slot === 'cheap' || slot === 'steal';
    const changed = blow ? { ...c, moves: { ...c.moves, attack: move, attack2: undefined, attack3: undefined, attack4: undefined, attack5: undefined } } : { ...c, ...withMove(c, slot, move) };
    // The other moves step aside, so this is the one that plays.
    return slot === 'signature' ? { ...changed, signature: { ...changed.signature!, when: 'always' } } : { ...changed, signature: undefined };
  }, [c, slot, move]);
  const kind = Boolean(spell && isKind(spell));
  const other = foeFor(s.characters, c, kind);
  const victim = slot === 'hurt' || slot === 'fallen';
  const { payload, timing } = usePreview(victim ? other : actor, victim ? actor : other, spell?.id ?? 'attack', slot === 'signature' ? 'crit' : slot === 'fallen' ? 'ko' : 'hit');
  if (slot === 'rest') return <Resting c={actor} extra={asset} />;
  return <div className="backdrop-stage"><BattleStage payload={payload} timing={timing} run={run} extra={asset} /></div>;
}

const spellsOf = (c: CharacterDef, disciplines: Discipline[], skills: Skill[]) => {
  const learned = new Set(learnedBy(c, disciplines).map((u) => u.skillId));
  return skills.filter((k) => !k.soon && !k.effects.includes('egress') && learned.has(k.id));
};

/** Someone waiting for their turn, where they stand in a fight. */
export function Resting({ c, extra }: { c: CharacterDef; extra?: AssetManifestEntry }) {
  const s = useWorkbenchStore();
  const assets = useMemo(() => (extra ? [...s.approvedAssets, extra] : s.approvedAssets), [s.approvedAssets, extra]);
  const weapon = weaponOf(s.items.find((i) => i.id === c.gear?.weaponId), s.items.find((i) => i.id === c.gear?.shieldId));
  const hero = c.faction === 'player';
  const at = hero ? HERO_SPOT : ENEMY_SPOT;
  const wide = 192 * at.scale;
  return (
    <div className="backdrop-stage spot-art">
      <BackdropPicture place={{ tile: s.tiles.find((x) => x.id === 'grass'), around: 'open' }} />
      <span className="spot-who" style={{ left: `${((at.x - wide / 2) / 480) * 100}%`, top: `${((at.y - wide / 2) / 270) * 100}%`, width: `${(wide / 480) * 100}%` }}><BattlePicture look={lookOf(c)} assets={assets} weapon={weapon} hero={hero} /></span>
    </div>
  );
}

function Choose({ c, slot, tries, ready, onKeep, onDrop, onRedo, onWords }: { c: CharacterDef; slot: MoveSlot; tries: AssetManifestEntry[]; ready: boolean; onKeep: (a: AssetManifestEntry, m: OwnMove) => void; onDrop: (a: AssetManifestEntry) => void; onRedo: (fix: string) => void; onWords: () => void }) {
  const [picked, setPicked] = useState(tries[0].id);
  const [run, setRun] = useState(0);
  const [moves, setMoves] = useState<Record<string, OwnMove>>({});
  const asset = tries.find((a) => a.id === picked) ?? tries[0];
  const move = moves[asset.id];
  useEffect(() => {
    if (move) return;
    let live = true;
    const pictures = Math.max(1, Math.round((asset.width ?? 1) / (asset.height ?? 1)));
    const use = ({ marks, hit }: MoveReading) => live && setMoves((m) => ({ ...m, [asset.id]: { words: asset.prompt, assetId: asset.id, pictures, marks, hit: hits(slot) ? hit : 0 } }));
    readMove(c, asset).then(use, () => use({ marks: Array(pictures).fill(null), hit: guessHit(Array(pictures).fill(null), true) }));
    return () => { live = false; };
  }, [asset, move, c, slot]);
  return (
    <>
      {tries.length > 1 && <div className="switch" role="group" aria-label="Tries">{tries.map((a, i) => <button key={a.id} aria-pressed={a.id === asset.id} onClick={() => setPicked(a.id)}>Try {i + 1}</button>)}</div>}
      {move ? <Watch c={c} slot={slot} move={move} asset={asset} run={run} /> : <div className="backdrop-stage"><span role="status">Getting it ready…</span></div>}
      <div className="row">
        <button className="wb-btn wb-btn-primary huge" disabled={!move} onClick={() => onKeep(asset, move)}>Keep this one</button>
        {slot !== 'rest' && <button className="wb-btn" disabled={!move} onClick={() => setRun(run + 1)}>▶ Play again</button>}
      </div>
      {move && <Wrong key={asset.id} slot={slot} creature={c.creature} move={move} asset={asset} ready={ready} onChange={(m) => setMoves({ ...moves, [asset.id]: m })} onRedo={onRedo}>
        <button className="wb-btn plain" onClick={onWords}>Describe it differently</button>
        <button className="wb-btn plain" onClick={() => onDrop(asset)}>Throw this one away</button>
      </Wrong>}
    </>
  );
}

function Kept({ c, slot, move, asset, ready, others, onAgain, onRedo, onOthers }: { c: CharacterDef; slot: MoveSlot; move: OwnMove; asset: AssetManifestEntry; ready: boolean; others: number; onAgain: () => void; onRedo: (fix: string) => void; onOthers: () => void }) {
  const s = useWorkbenchStore();
  const [run, setRun] = useState(0);
  const set = (next: OwnMove | undefined) => s.updateCharacter(c.id, withMove(c, slot, next));
  const own = slot === 'signature' ? c.signature : undefined;
  const setOwn = (patch: Partial<Signature>) => own && s.updateCharacter(c.id, { signature: { ...own, ...patch } });
  const spells = spellsOf(c, s.disciplines, s.skills);
  const kept = own && s.skills.find((k) => k.id === own.when && !spells.includes(k));
  return (
    <>
      <Watch c={c} slot={slot} move={move} asset={asset} run={run} />
      <div className="row">{slot !== 'rest' && <button className="wb-btn" onClick={() => setRun(run + 1)}>▶ Play again</button>}<button className="wb-btn" onClick={onAgain}>Make a different one</button>{others > 0 && <button className="wb-btn plain" onClick={onOthers}>See the other tries ({others})</button>}</div>
      {own && (
        <div className="fields">
          <Pick label="When do they use it?" value={own.when} groups={[{ options: [{ value: 'crit', label: 'On a critical hit' }, { value: 'always', label: 'Every time they attack' }] }, { name: 'For one spell', options: toOptions(kept ? [...spells, kept] : spells) }]} onChange={(when) => setOwn({ when })} />
          <Pick label="How do they get there?" value={own.travel ?? ''} groups={[{ options: [{ value: '', label: 'Their usual way' }, ...TRAVELS.map(({ value, label }) => ({ value, label }))] }]} onChange={(v) => setOwn({ travel: (v || undefined) as Travel | undefined })} />
        </div>
      )}
      <Wrong slot={slot} creature={c.creature} move={move} asset={asset} ready={ready} onChange={set} onRedo={onRedo}>
        <button className="wb-btn wb-btn-danger" onClick={() => set(undefined)}>{slot === 'signature' ? 'Take this move away' : 'Go back to the regular one'}</button>
      </Wrong>
    </>
  );
}

/** Tucked away: leave out bad pictures, move the blow, or have it drawn again. */
function Wrong({ slot, creature, move, asset, ready, onChange, onRedo, children }: { slot: MoveSlot; creature?: boolean; move: OwnMove; asset: AssetManifestEntry; ready: boolean; onChange: (m: OwnMove) => void; onRedo: (fix: string) => void; children: ReactNode }) {
  const [fix, setFix] = useState('');
  const skip = move.skip ?? [];
  const toggle = (i: number) => {
    const next = skip.includes(i) ? skip.filter((x) => x !== i) : [...skip, i];
    if (next.length < move.pictures) onChange({ ...move, skip: next.length ? next : undefined });
  };
  return (
    <details>
      <summary>Something looks wrong</summary>
      <div className="stack">
        <div className="move-strip">
          {Array.from({ length: move.pictures }, (_, i) => (
            <button key={i} aria-pressed={!skip.includes(i)} aria-label={`Picture ${i + 1}${skip.includes(i) ? ', left out' : ''}`} data-hit={hits(slot) && i === move.hit} onClick={() => toggle(i)}>
              <i className="wb-pixel" style={{ backgroundImage: `url("${fresh(asset)}")`, backgroundSize: `${move.pictures * 100}% 100%`, backgroundPosition: `${move.pictures > 1 ? (i / (move.pictures - 1)) * 100 : 0}% 0` }} />
              <span>{skip.includes(i) ? 'Left out' : hits(slot) && i === move.hit ? (slot === 'cast' ? 'Lets go' : 'Hit') : i + 1}</span>
            </button>
          ))}
        </div>
        <small>Click a bad picture to leave it out. Click it again to put it back.</small>
        {hits(slot) && <Pick label={slot === 'cast' ? 'The magic is let go in' : 'The blow lands in'} value={String(move.hit)} groups={[{ options: Array.from({ length: move.pictures }, (_, i) => ({ value: String(i), label: `Picture ${i + 1}` })) }]} onChange={(v) => onChange({ ...move, hit: Number(v) })} />}
        {!creature && !move.marks.some(Boolean) && <span className="warn-text">Their hands could not be found, so no weapon is shown.</span>}
        <TextField label="Or say what is wrong" value={fix} placeholder={creature ? 'It loses two of its tentacles' : 'The scarf turns blue halfway'} onDraft={setFix} onCommit={setFix} />
        <div className="row"><button className="wb-btn" disabled={!ready || !fix.trim()} onClick={() => onRedo(fix)}>Draw 2 more</button>{children}</div>
      </div>
    </details>
  );
}
