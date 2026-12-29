import { useState } from 'react';
import { lookOf } from '../../engine/looks';
import { ATTACK_SLOTS, HIT_LINES, travelOf, usualTravel, type MoveSlot } from '../../engine/signature';
import type { CharacterDef } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { BattleStage, foeFor, usePreview } from './BattleStage';
import { useMoveJob } from './heroMaker';
import { MoveButton, moveOf, Resting } from './MovePage';
import { Over } from './placeTools';
import { HIT_LOOKS, TRAVELS } from './travels';

/** Opens the page with everything that makes someone fight in their own way. */
export function FightButton({ c }: { c: CharacterDef }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="wb-btn" onClick={() => setOpen(true)}>How they fight</button>
      {open && <Over title="How they fight" back={c.name} onClose={() => setOpen(false)}><div className="narrow"><FightPage id={c.id} /></div></Over>}
    </>
  );
}

const BACK = 'how they fight';

function FightPage({ id }: { id: string }) {
  const s = useWorkbenchStore();
  const c = s.characters.find((x) => x.id === id)!;
  const [attacking, setAttacking] = useState(false);
  const [run, setRun] = useState(0);
  const [picking, setPicking] = useState(false);
  const { payload, timing } = usePreview(c, foeFor(s.characters, c, false), 'attack');
  const attack = () => { setAttacking(true); setRun((n) => n + 1); };
  const travel = TRAVELS.find((t) => t.value === travelOf(lookOf(c)))!;
  const hit = HIT_LOOKS.find((h) => h.value === (c.hitLook ?? 'slash'))!;
  const far = payload.kind === 'attack' && payload.ranged;
  const change = <button className="wb-btn" onClick={() => setPicking(true)}>Change</button>;
  return (
    <section className="stack page" aria-label="How they fight">
      <h1>How {c.name} fights</h1>
      {attacking ? <div className="backdrop-stage"><BattleStage payload={payload} timing={timing} run={run} onDone={() => setAttacking(false)} /></div> : <Resting c={c} />}
      <div className="row"><button className="wb-btn wb-btn-primary" onClick={attack}>▶ Attack</button>{attacking && <button className="wb-btn" onClick={() => setAttacking(false)}>▶ Resting</button>}</div>
      <div className="fight-rows">
        <div><b>Gets to them by</b><span>{far ? 'Attacks from far away, so they stay where they are' : travel.label}</span>{far ? <i /> : change}</div>
        <div><b>The hit looks like</b><span>{hit.label}</span>{change}</div>
        <Moment c={c} slot="rest" name="Resting" />
        <Moment c={c} slot="attack" name="Attacking" />
        {c.kit?.passives?.some((p) => p.name === 'Cheap Shot') && <Moment c={c} slot="cheap" name="Bursting in" />}
        {c.kit?.skills?.some((k) => k.skillId === 'steal') && <Moment c={c} slot="steal" name="Stealing" />}
        {ATTACK_SLOTS.slice(1).filter((_, i) => moveOf(c, ATTACK_SLOTS[i])).map((k) => <Moment key={k} c={c} slot={k} name="Or attacking like this" />)}
      </div>
      <details>
        <summary>Casting, getting hurt and falling</summary>
        <div className="fight-rows"><Moment c={c} slot="cast" name="Casting" /><Moment c={c} slot="hurt" name="Getting hurt" /><Moment c={c} slot="fallen" name="Falling" /></div>
      </details>
      {picking && <Over title="How they get there and hit" back={BACK} onClose={() => { setPicking(false); attack(); }}><div className="narrow"><Styles c={c} far={far} /></div></Over>}
    </section>
  );
}

function Moment({ c, slot, name }: { c: CharacterDef; slot: MoveSlot; name: string }) {
  const own = moveOf(c, slot);
  const doing = useMoveJob(c.id, slot)?.doing;
  return <div><b>{name}</b><span className={own ? 'own' : ''}>{doing ? 'Being drawn…' : own ? own.words : 'Regular'}</span><MoveButton c={c} slot={slot} back={BACK} label={own || doing ? 'Change' : 'Give them their own'} /></div>;
}

function Styles({ c, far }: { c: CharacterDef; far: boolean }) {
  const update = useWorkbenchStore((s) => s.updateCharacter);
  const look = lookOf(c);
  const now = travelOf(look);
  return (
    <section className="stack page" aria-label="How they get there and hit">
      {!far && <>
        <h1>How do they get there?</h1>
        <div className="style-grid">
          {TRAVELS.map((t) => (
            // The usual way is not stored, so someone who learns to fly swoops by themselves.
            <button key={t.value} className="spot-card" aria-pressed={t.value === now} onClick={() => update(c.id, { travel: t.value === usualTravel(look) ? undefined : t.value })}>
              <svg viewBox="0 0 160 100" aria-hidden="true">
                <defs><marker id={`tip-${t.value}`} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#ffd95e" /></marker></defs>
                <circle cx="26" cy="68" r="11" fill="#c86ad8" stroke="#1a1430" strokeWidth="3" /><circle cx="134" cy="68" r="11" fill="#5b8cff" stroke="#1a1430" strokeWidth="3" />
                {t.value === 'stay' ? <path d={t.path} fill="none" stroke="#c86ad8" strokeWidth="6" strokeLinecap="round" /> : <path d={t.path} fill="none" stroke="#ffd95e" strokeWidth="4" strokeDasharray="7 5" markerEnd={`url(#tip-${t.value})`} />}
              </svg>
              <b>{t.label}</b><small>{t.says}</small>
            </button>
          ))}
        </div>
      </>}
      <h1>What does the hit look like?</h1>
      <div className="style-grid">
        {HIT_LOOKS.map((h) => (
          <button key={h.value} className="spot-card" aria-pressed={h.value === (c.hitLook ?? 'slash')} onClick={() => update(c.id, { hitLook: h.value === 'slash' ? undefined : h.value })}>
            <svg viewBox="-80 -50 160 100" aria-hidden="true">{HIT_LINES[h.value].map((line, i) => <polyline key={i} points={line.map((p) => p.join()).join(' ')} fill="none" stroke="#fff" strokeWidth="6" />)}</svg>
            <b>{h.label}</b>
          </button>
        ))}
      </div>
    </section>
  );
}
