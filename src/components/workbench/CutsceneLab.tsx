import { useEffect, useMemo, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  buildPreviewCutscene,
  resolveCutsceneTiming,
  type PreviewOutcome,
} from '../../engine/cutscenePreview';
import { weaponOf } from '../../engine/looks';
import { startGame } from '../../game/artStyleConfig';
import { BattleCutsceneScene } from '../../game/BattleCutsceneScene';
import type { CutsceneTiming } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';

const PHASES: Array<{ key: keyof CutsceneTiming; label: string; help: string }> = [
  { key: 'introMs', label: 'Entrance', help: 'Fighters slide in, then the words are typed' },
  { key: 'windupMs', label: 'Wind-up', help: 'Pull back / gather magic' },
  { key: 'strikeMs', label: 'Strike', help: 'Leap, projectile or release' },
  { key: 'impactMs', label: 'Impact', help: 'Hit, damage number, HP drain' },
  { key: 'recoverMs', label: 'Recover', help: 'Return to position' },
  { key: 'holdMs', label: 'Reading time', help: 'How long each finished line stays up' },
];

export function CutsceneLab() {
  const characters = useWorkbenchStore((s) => s.characters);
  const skills = useWorkbenchStore((s) => s.skills);
  const items = useWorkbenchStore((s) => s.items);
  const assets = useWorkbenchStore((s) => s.approvedAssets);
  const textSpeed = useWorkbenchStore((s) => s.settings.textSpeed);
  const config = useWorkbenchStore((s) => s.cutsceneConfig);
  const updateSkill = useWorkbenchStore((s) => s.updateSkill);
  const setCutsceneDefault = useWorkbenchStore((s) => s.setCutsceneDefault);

  const [actorId, setActorId] = useState(() => characters.find((c) => c.faction === 'player')?.id ?? characters[0].id);
  const [targetId, setTargetId] = useState(() => characters.find((c) => c.faction === 'enemy')?.id ?? characters[0].id);
  const [action, setAction] = useState('attack');
  /** Null means whatever they start with. */
  const [weaponId, setWeaponId] = useState<string | null>(null);
  const [shieldId, setShieldId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<PreviewOutcome>('hit');
  const [runId, setRunId] = useState(0);
  // Holds a slider's value while it is being dragged, so undo history gets one entry per change.
  const [draft, setDraft] = useState<CutsceneTiming | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const skillById = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);
  const actor = characters.find((c) => c.id === actorId) ?? characters[0];
  const target = characters.find((c) => c.id === targetId) ?? characters[0];
  const payload = useMemo(
    () => {
      const pick = (c: typeof actor, chosen: string | null, own?: string) => items.find((i) => i.id === (c.id === actor.id && chosen !== null ? chosen : own));
      const held = (c: typeof actor) => weaponOf(pick(c, weaponId, c.gear?.weaponId), pick(c, shieldId, c.gear?.shieldId));
      return buildPreviewCutscene(actor, target, action, outcome, skillById, held(actor), held(target));
    },
    [actor, target, action, outcome, skillById, items, weaponId, shieldId],
  );
  const saved = resolveCutsceneTiming(payload, config, skillById);
  const timing = draft ?? saved;
  const skill = payload.skillId ? skillById.get(payload.skillId) : undefined;
  const totalSec = Object.values(timing).reduce((a, b) => a + b, 0) / 1000;

  useEffect(() => {
    let cancelled = false;
    let game: Phaser.Game | null = null;
    // Short delay so quick successive changes start one preview, not several.
    const timer = window.setTimeout(() => {
      if (cancelled || !containerRef.current) return;
      game = startGame(containerRef.current, []);
      game.events.once(Phaser.Core.Events.READY, () => {
        if (cancelled) return;
        game?.scene.add('BattleCutsceneScene', new BattleCutsceneScene(), true, {
          payload,
          timing: saved,
          textSpeed,
          assets,
          onComplete: () => undefined,
        });
      });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      game?.destroy(true);
    };
  }, [payload, saved, runId, textSpeed, assets]);

  const commit = () => {
    if (!draft) return;
    if (skill) updateSkill(skill.id, { cutsceneTiming: draft });
    else setCutsceneDefault(payload.kind === 'item' ? 'item' : 'attack', draft);
    setDraft(null);
  };

  return (
    <main style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: 14, alignItems: 'start' }}>
      <section className="wb-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="wb-label">
            Who acts
            <select className="wb-select" value={actorId} onChange={(e) => { setActorId(e.target.value); setWeaponId(null); }}>
              {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="wb-label">
            What they do
            <select className="wb-select" value={action} onChange={(e) => { setDraft(null); setAction(e.target.value); }}>
              <option value="attack">Attack</option>
              {skills
                .filter((s) => s.timing === 'action' && !s.effects.includes('egress'))
                .map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              <option value="herb">Healing Herb</option>
            </select>
          </label>
          <label className="wb-label">
            Holding
            <select className="wb-select" value={weaponId ?? actor.gear?.weaponId ?? ''} onChange={(e) => setWeaponId(e.target.value)}>
              <option value="">Nothing</option>
              {items.filter((i) => i.kind === 'weapon').map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </label>
          <label className="wb-label">
            Shield
            <select className="wb-select" value={shieldId ?? actor.gear?.shieldId ?? ''} onChange={(e) => setShieldId(e.target.value)}>
              <option value="">Nothing</option>
              {items.filter((i) => i.kind === 'shield').map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </label>
          <label className="wb-label">
            Target
            <select className="wb-select" value={targetId} disabled={action === 'herb'} onChange={(e) => setTargetId(e.target.value)}>
              {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="wb-label">
            Result
            <select className="wb-select" value={outcome} disabled={action === 'herb'} onChange={(e) => setOutcome(e.target.value as PreviewOutcome)}>
              <option value="hit">Hit</option>
              <option value="crit">Critical</option>
              <option value="miss">Miss</option>
              <option value="double">Double strike</option>
              <option value="ko">Knock out</option>
            </select>
          </label>
          <button className="wb-btn wb-btn-primary" onClick={() => setRunId((n) => n + 1)}>▶ Replay</button>
        </div>
        <div ref={containerRef} style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }} />
        <span style={{ fontSize: 11, color: 'var(--muted)' }}>Damage numbers here are made up for the preview.</span>
      </section>

      <aside className="wb-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ color: 'var(--gold)' }}>
          {skill ? `Timing for ${skill.name}` : payload.kind === 'item' ? 'Timing for all items' : 'Timing for all basic attacks'}
        </strong>
        <span style={{ fontSize: 11, color: 'var(--muted)' }}>About {totalSec.toFixed(1)}s, plus the words. Press “Save changes” at the top to keep them.</span>
        {PHASES.map((p) => (
          <label key={p.key} className="wb-label" title={p.help}>
            {p.label}: {(timing[p.key] / 1000).toFixed(2)}s — {p.help}
            <input
              type="range"
              min={0}
              max={2500}
              step={50}
              value={timing[p.key]}
              onChange={(e) => setDraft({ ...timing, [p.key]: Number(e.target.value) })}
              onPointerUp={commit}
              onKeyUp={commit}
              onBlur={commit}
            />
          </label>
        ))}
        {skill?.cutsceneTiming && (
          <button className="wb-btn" onClick={() => updateSkill(skill.id, { cutsceneTiming: undefined })}>
            Use the default timing instead
          </button>
        )}
      </aside>
    </main>
  );
}
