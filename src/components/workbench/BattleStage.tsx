import { useEffect, useMemo, useRef, useState } from 'react';
import Phaser from 'phaser';
import { buildPreviewCutscene, resolveCutsceneTiming, type PreviewOutcome } from '../../engine/cutscenePreview';
import type { FightPlace } from '../../engine/backdrop';
import { weaponOf } from '../../engine/looks';
import { withChoices } from '../../engine/spells';
import type { BattleCutscenePayload } from '../../engine/battleEngine';
import { BattleCutsceneScene } from '../../game/BattleCutsceneScene';
import { audioManager } from '../../engine/audio';
import { startGame } from '../../game/artStyleConfig';
import type { AssetManifestEntry, CharacterDef, CutsceneTiming } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';

/** Plays one attack or spell the way the game does. */
export function BattleStage({ payload, timing, place, run = 0, extra, onDone }: { payload: BattleCutscenePayload; place?: FightPlace; timing: CutsceneTiming; run?: number; /** A picture that has not been kept yet. */ extra?: AssetManifestEntry; onDone?: () => void }) {
  const kept = useWorkbenchStore((s) => s.approvedAssets);
  const assets = useMemo(() => (extra ? [...kept, extra] : kept), [kept, extra]);
  const textSpeed = useWorkbenchStore((s) => s.settings.textSpeed);
  const sounds = useWorkbenchStore((s) => s.settings.sounds);
  // Without this only the simple tones would be heard here, not the sounds the game has.
  useEffect(() => audioManager.useSounds(sounds), [sounds]);
  const box = useRef<HTMLDivElement | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let cancelled = false;
    let game: Phaser.Game | null = null;
    // Short delay so quick successive changes start one preview, not several.
    const timer = window.setTimeout(() => {
      if (cancelled || !box.current) return;
      game = startGame(box.current, []);
      game.events.once(Phaser.Core.Events.READY, () => {
        if (cancelled) return;
        game?.scene.add('BattleCutsceneScene', new BattleCutsceneScene(), true, { payload, timing, place, textSpeed, assets, onComplete: () => { if (!cancelled) done.current?.(); } });
      });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      game?.destroy(true);
      // One that was still starting up would otherwise leave its empty picture behind, on top of the next.
      game?.canvas?.remove();
    };
  }, [payload, timing, place, run, textSpeed, assets]);
  return <div ref={box} className="battle-stage" />;
}

/** What a made-up attack or spell looks like for someone. */
export function usePreview(actor: CharacterDef, target: CharacterDef, action: string, outcome: PreviewOutcome = 'hit', holding: { weaponId?: string; shieldId?: string } = actor.gear ?? {}) {
  const { skills, items, cutsceneConfig } = useWorkbenchStore();
  const { weaponId, shieldId } = holding;
  return useMemo(() => {
    const byId = new Map(skills.flatMap(withChoices).map((s) => [s.id, s]));
    const held = (w?: string, sh?: string) => weaponOf(items.find((i) => i.id === w), items.find((i) => i.id === sh));
    const payload = buildPreviewCutscene(actor, target, action, outcome, byId, held(weaponId, shieldId), held(target.gear?.weaponId, target.gear?.shieldId));
    return { payload, timing: resolveCutsceneTiming(payload, cutsceneConfig, byId), skill: payload.skillId ? byId.get(payload.skillId) : undefined };
  }, [actor, target, action, outcome, skills, items, cutsceneConfig, weaponId, shieldId]);
}

const BEATS: Array<{ key: keyof CutsceneTiming; label: string }> = [
  { key: 'introMs', label: 'Coming in' }, { key: 'windupMs', label: 'Getting ready' }, { key: 'strikeMs', label: 'The strike' },
  { key: 'impactMs', label: 'The hit' }, { key: 'recoverMs', label: 'Stepping back' }, { key: 'holdMs', label: 'Time to read' },
];

/** How long each part of an attack or spell takes. */
export function TimingPage() {
  const s = useWorkbenchStore();
  const [actorId, setActorId] = useState(() => (s.characters.find((c) => c.battleArt && c.faction === 'player') ?? s.characters[0]).id);
  const [action, setAction] = useState('attack');
  const [outcome, setOutcome] = useState<PreviewOutcome>('hit');
  const [run, setRun] = useState(0);
  // Holds a slider's value while it is being dragged, so one drag is one undo.
  const [draft, setDraft] = useState<CutsceneTiming | null>(null);
  const actor = s.characters.find((c) => c.id === actorId) ?? s.characters[0];
  const target = foeFor(s.characters, actor, false);
  const { payload, timing: saved, skill } = usePreview(actor, target, action, outcome);
  const timing = draft ?? saved;
  const commit = () => {
    if (!draft) return;
    if (skill) s.updateSkill(skill.id, { cutsceneTiming: draft });
    else s.setCutsceneDefault(payload.kind === 'item' ? 'item' : 'attack', draft);
    setDraft(null);
  };
  return (
    <div className="stack">
      <div className="fields three">
        <label className="wb-label">Who<select className="wb-select" value={actorId} onChange={(e) => setActorId(e.target.value)}>{s.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="wb-label">Does what
          <select className="wb-select" value={action} onChange={(e) => { setDraft(null); setAction(e.target.value); }}>
            <option value="attack">Attack</option>
            {s.skills.filter((k) => !k.soon && !k.effects.includes('egress')).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            <option value="herb">Healing Herb</option>
          </select>
        </label>
        <label className="wb-label">Ends as
          <select className="wb-select" value={outcome} disabled={action === 'herb'} onChange={(e) => setOutcome(e.target.value as PreviewOutcome)}>
            <option value="hit">A hit</option><option value="crit">A critical hit</option><option value="miss">A miss</option><option value="double">Two strikes</option><option value="ko">A knock out</option>
          </select>
        </label>
      </div>
      <BattleStage payload={payload} timing={saved} run={run} />
      <div className="between"><h2>{skill ? `Timing for ${skill.name}` : payload.kind === 'item' ? 'Timing for all items' : 'Timing for every attack'}</h2><button className="wb-btn" onClick={() => setRun((n) => n + 1)}>Play it again</button></div>
      <div className="fields three">
        {BEATS.map((p) => (
          <label key={p.key} className="wb-label">{p.label}: {(timing[p.key] / 1000).toFixed(2)} seconds
            <input type="range" min={0} max={2500} step={50} value={timing[p.key]} onChange={(e) => setDraft({ ...timing, [p.key]: Number(e.target.value) })} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
          </label>
        ))}
      </div>
      {skill?.cutsceneTiming && <div><button className="wb-btn" onClick={() => s.updateSkill(skill.id, { cutsceneTiming: undefined })}>Use the usual timing</button></div>}
    </div>
  );
}

/** Someone to try an attack on, or a friend to try a kind spell on. */
export function foeFor(characters: readonly CharacterDef[], actor: CharacterDef, kind: boolean): CharacterDef {
  const fits = characters.filter((c) => c.id !== actor.id && (c.faction === actor.faction) === kind);
  return fits.find((c) => c.battleArt) ?? fits[0] ?? actor;
}
