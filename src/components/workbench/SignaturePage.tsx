import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { guessHit } from '../../engine/signature';
import type { AssetManifestEntry, CharacterDef, Signature } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { call, fresh, keepPicture, type AssetsAnswer } from './artTools';
import { BattleStage, foeFor, usePreview } from './BattleStage';
import { makeMove, readMove, moveKey, useMoveJob, usePixelLab, type MoveReading } from './heroMaker';
import { Over } from './placeTools';
import { Pick, TextField, toOptions } from './ui';

/** On someone's page: what their signature move is, or a way to give them one. */
export function SignatureButton({ c }: { c: CharacterDef }) {
  const [open, setOpen] = useState(false);
  const doing = useMoveJob(c.id)?.doing;
  return (
    <>
      <button className="wb-btn" onClick={() => setOpen(true)}>{doing ? 'Signature move: being drawn…' : c.signature ? 'Signature move' : 'Give them a signature move'}</button>
      {open && <Over title="Signature move" back={c.name} onClose={() => setOpen(false)}><div className="narrow"><SignaturePage id={c.id} /></div></Over>}
    </>
  );
}

function SignaturePage({ id }: { id: string }) {
  const c = useWorkbenchStore((s) => s.characters.find((x) => x.id === id))!;
  const setApprovedAssets = useWorkbenchStore((s) => s.setApprovedAssets);
  const assets = useWorkbenchStore((s) => s.approvedAssets);
  const job = useMoveJob(id);
  const lab = usePixelLab(job?.doing === null);
  const [tries, setTries] = useState<AssetManifestEntry[] | null>(null);
  const [view, setView] = useState<'words' | 'choose' | 'kept'>(c.signature ? 'kept' : 'words');
  const [words, setWords] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = Boolean(job?.doing);
  const drew = useRef(false);
  const said = words ?? c.signature?.words ?? tries?.[0]?.prompt ?? c.attackWords ?? '';

  const take = (json: AssetsAnswer | null) => {
    if (json?.approved) setApprovedAssets(json.approved);
    // The newest are on top.
    const mine = (json?.staging ?? []).filter((a) => a.id.startsWith(moveKey(id))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
      if (mine.length && (drew.current || !c.signature)) setView('choose');
      drew.current = false;
    }).catch(() => live && setTries([]));
    return () => { live = false; };
    // Looks again each time a drawing job ends.
  }, [busy, id]); // eslint-disable-line react-hooks/exhaustive-deps

  const attempt = (run: () => Promise<void>) => { setError(null); run().catch((e) => setError(e instanceof Error ? e.message : 'Something went wrong.')); };
  const draw = (fix = '') => void makeMove(c, said, fix);
  const keep = (asset: AssetManifestEntry, move: Signature) => attempt(async () => {
    take(await keepPicture('characters', asset.id));
    useWorkbenchStore.getState().updateCharacter(id, { signature: move });
    setView('kept');
  });
  const drop = (asset: AssetManifestEntry) => attempt(async () => {
    const left = take((await call<AssetsAnswer>('/api/workbench/assets/discard', { category: 'characters', id: asset.id })).json);
    if (!left.length) setView(c.signature ? 'kept' : 'words');
  });
  const own = c.signature && assets.find((a) => a.id === c.signature!.assetId);

  return (
    <section className="stack page" aria-label="Signature move">
      <h1>{c.name}'s signature move</h1>
      {busy ? (
        <div className="notice calm" role="status"><b>Drawing {job!.doing}…</b><span>This takes a few minutes. You can go back and keep building.</span></div>
      ) : view === 'kept' && c.signature && own ? (
        <Kept c={c} asset={own} onAgain={() => setView('words')} onRedo={draw} ready={lab.ready} others={tries?.length ?? 0} onOthers={() => setView('choose')} />
      ) : view === 'choose' && tries?.length ? (
        <Choose c={c} tries={tries} onKeep={keep} onDrop={drop} onRedo={draw} ready={lab.ready} onWords={() => setView('words')} />
      ) : (
        <>
          <TextField label="What do they do?" multiline value={said} placeholder={c.creature ? 'Spins around, then slaps them with its tentacles' : 'Spins around once, scarf flying, then stabs forward'} onDraft={setWords} onCommit={setWords} />
          <div className="row">
            <button className="wb-btn wb-btn-primary huge" disabled={!lab.ready || !said.trim()} onClick={() => draw()}>Draw 2 to choose from</button>
            {(c.signature || Boolean(tries?.length)) && <button className="wb-btn plain" onClick={() => setView(tries?.length ? 'choose' : 'kept')}>Back to what I have</button>}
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
function Watch({ c, move, asset, run }: { c: CharacterDef; move: Signature; asset: AssetManifestEntry; run: number }) {
  const characters = useWorkbenchStore((s) => s.characters);
  const actor = useMemo(() => ({ ...c, signature: { ...move, when: 'always' } }), [c, move]);
  const { payload, timing } = usePreview(actor, foeFor(characters, c, false), 'attack', 'crit');
  return <div className="backdrop-stage"><BattleStage payload={payload} timing={timing} run={run} extra={asset} /></div>;
}

function Choose({ c, tries, ready, onKeep, onDrop, onRedo, onWords }: { c: CharacterDef; tries: AssetManifestEntry[]; ready: boolean; onKeep: (a: AssetManifestEntry, m: Signature) => void; onDrop: (a: AssetManifestEntry) => void; onRedo: (fix: string) => void; onWords: () => void }) {
  const [picked, setPicked] = useState(tries[0].id);
  const [run, setRun] = useState(0);
  const [moves, setMoves] = useState<Record<string, Signature>>({});
  const asset = tries.find((a) => a.id === picked) ?? tries[0];
  const move = moves[asset.id];
  useEffect(() => {
    if (move) return;
    let live = true;
    const pictures = Math.max(1, Math.round((asset.width ?? 1) / (asset.height ?? 1)));
    const use = ({ marks, hit }: MoveReading) => live && setMoves((m) => ({ ...m, [asset.id]: { words: asset.prompt, assetId: asset.id, pictures, marks, hit, when: c.signature?.when ?? (c.creature ? 'always' : 'crit') } }));
    readMove(c, asset).then(use, () => use({ marks: Array(pictures).fill(null), hit: guessHit(Array(pictures).fill(null), true) }));
    return () => { live = false; };
  }, [asset, move, c]);
  return (
    <>
      {tries.length > 1 && <div className="switch" role="group" aria-label="Tries">{tries.map((a, i) => <button key={a.id} aria-pressed={a.id === asset.id} onClick={() => setPicked(a.id)}>Try {i + 1}</button>)}</div>}
      {move ? <Watch c={c} move={move} asset={asset} run={run} /> : <div className="backdrop-stage"><span role="status">Getting it ready…</span></div>}
      <div className="row">
        <button className="wb-btn wb-btn-primary huge" disabled={!move} onClick={() => onKeep(asset, move)}>Keep this one</button>
        <button className="wb-btn" disabled={!move} onClick={() => setRun(run + 1)}>▶ Play again</button>
      </div>
      {move && <Wrong key={asset.id} creature={c.creature} move={move} asset={asset} ready={ready} onChange={(m) => setMoves({ ...moves, [asset.id]: m })} onRedo={onRedo}>
        <button className="wb-btn plain" onClick={onWords}>Describe it differently</button>
        <button className="wb-btn plain" onClick={() => onDrop(asset)}>Throw this one away</button>
      </Wrong>}
    </>
  );
}

function Kept({ c, asset, ready, others, onAgain, onRedo, onOthers }: { c: CharacterDef; asset: AssetManifestEntry; ready: boolean; others: number; onAgain: () => void; onRedo: (fix: string) => void; onOthers: () => void }) {
  const s = useWorkbenchStore();
  const [run, setRun] = useState(0);
  const move = c.signature!;
  const set = (signature: Signature | undefined) => s.updateCharacter(c.id, { signature });
  const learned = new Set(s.disciplines.filter((d) => c.disciplines.includes(d.id)).flatMap((d) => d.unlocks.map((u) => u.skillId)));
  const spells = s.skills.filter((k) => k.timing === 'action' && !k.effects.includes('egress') && (learned.has(k.id) || k.id === move.when));
  return (
    <>
      <Watch c={c} move={move} asset={asset} run={run} />
      <div className="row"><button className="wb-btn" onClick={() => setRun(run + 1)}>▶ Play again</button><button className="wb-btn" onClick={onAgain}>Make a different one</button>{others > 0 && <button className="wb-btn plain" onClick={onOthers}>See the other tries ({others})</button>}</div>
      <Pick label="When do they use it?" value={move.when} groups={[{ options: [{ value: 'crit', label: 'On a critical hit' }, { value: 'always', label: 'Every time they attack' }] }, { name: 'For one spell', options: toOptions(spells) }]} onChange={(when) => set({ ...move, when })} />
      <Wrong creature={c.creature} move={move} asset={asset} ready={ready} onChange={set} onRedo={onRedo}>
        <button className="wb-btn wb-btn-danger" onClick={() => set(undefined)}>Take this move away</button>
      </Wrong>
    </>
  );
}

/** Tucked away: leave out bad pictures, move the blow, or have it drawn again. */
function Wrong({ creature, move, asset, ready, onChange, onRedo, children }: { creature?: boolean; move: Signature; asset: AssetManifestEntry; ready: boolean; onChange: (m: Signature) => void; onRedo: (fix: string) => void; children: ReactNode }) {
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
            <button key={i} aria-pressed={!skip.includes(i)} aria-label={`Picture ${i + 1}${skip.includes(i) ? ', left out' : ''}`} data-hit={i === move.hit} onClick={() => toggle(i)}>
              <i className="wb-pixel" style={{ backgroundImage: `url("${fresh(asset)}")`, backgroundSize: `${move.pictures * 100}% 100%`, backgroundPosition: `${move.pictures > 1 ? (i / (move.pictures - 1)) * 100 : 0}% 0` }} />
              <span>{skip.includes(i) ? 'Left out' : i === move.hit ? 'Hit' : i + 1}</span>
            </button>
          ))}
        </div>
        <small>Click a bad picture to leave it out. Click it again to put it back.</small>
        <Pick label="The blow lands in" value={String(move.hit)} groups={[{ options: Array.from({ length: move.pictures }, (_, i) => ({ value: String(i), label: `Picture ${i + 1}` })) }]} onChange={(v) => onChange({ ...move, hit: Number(v) })} />
        {!creature && !move.marks.some(Boolean) && <span className="warn-text">Their hands could not be found, so no weapon is shown.</span>}
        <TextField label="Or say what is wrong" value={fix} placeholder={creature ? 'It loses two of its tentacles' : 'The scarf turns blue halfway'} onDraft={setFix} onCommit={setFix} />
        <div className="row"><button className="wb-btn" disabled={!ready || !fix.trim()} onClick={() => onRedo(fix)}>Draw 2 more</button>{children}</div>
      </div>
    </details>
  );
}
