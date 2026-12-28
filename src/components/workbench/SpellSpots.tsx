import { useState } from 'react';
import { lookOf, spotFor } from '../../engine/looks';
import { ENEMY_SPOT, HERO_SPOT } from '../../game/BattleCutsceneScene';
import { spotAt } from '../../game/spellFx';
import type { CharacterDef, ElementType, Skill, SpellSpot } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { BattlePicture } from '../Figure';
import { BackdropPicture } from './Backdrops';
import { BattleStage, foeFor, usePreview } from './BattleStage';
import { Over } from './placeTools';

const SPOTS: Array<[SpellSpot, string]> = [['hand', 'In their hand'], ['head', 'Above their head'], ['ground', 'Out of the ground'], ['sky', 'Down from the sky']];
const nameOf = (spot: SpellSpot, who?: CharacterDef) => (spot === 'hand' && who?.creature ? 'In front of them' : SPOTS.find(([v]) => v === spot)![1]);
const GLOW: Record<ElementType, string> = { none: '#ffffff', ice: '#74d4ff', fire: '#ff8a3c', earth: '#c99a5b', holy: '#ffe875', lightning: '#d7b8ff' };
const EMPTY = { kind: 'none' as const };

/** Says where a spell appears, and opens the page to change it: for everyone, or only for `who`. */
export function SpotButton({ skill, who, back }: { skill: Skill; who?: CharacterDef; back: string }) {
  const [open, setOpen] = useState(false);
  const spot = spotFor(who ?? {}, skill);
  return (
    <div>
      <button className="wb-btn" onClick={() => setOpen(true)}>{who ? `Where ${skill.name} appears` : 'Where it appears'}: {nameOf(spot, who).toLowerCase()}</button>
      {open && <Over title="Where it appears" back={back} onClose={() => setOpen(false)}><div className="narrow"><SpotPage skillId={skill.id} whoId={who?.id} /></div></Over>}
    </div>
  );
}

function SpotPage({ skillId, whoId }: { skillId: string; whoId?: string }) {
  const s = useWorkbenchStore();
  const [playing, setPlaying] = useState(false);
  const [run, setRun] = useState(0);
  const skill = s.skills.find((k) => k.id === skillId)!;
  const who = s.characters.find((c) => c.id === whoId);
  const learns = s.disciplines.filter((d) => d.unlocks.some((u) => u.skillId === skillId)).map((d) => d.id);
  const drawn = s.characters.filter((c) => c.battleArt && c.faction === 'player');
  const caster = who ?? drawn.find((c) => c.disciplines.some((d) => learns.includes(d))) ?? drawn[0] ?? s.characters[0];
  const kind = skill.effects.some((e) => e === 'heal' || e === 'apply_haste');
  const target = foeFor(s.characters, caster, kind);
  // Showing the spell's usual spot, whatever this caster does.
  const { payload, timing } = usePreview(who ?? caster, target, skillId);
  const shown = payload.kind === 'spell' && !who ? { ...payload, spot: spotFor({}, skill) } : payload;
  const now = spotFor(who ?? {}, skill);
  const pick = (spot: SpellSpot | undefined) => {
    if (who) {
      const { [skillId]: _old, ...rest } = who.spellSpots ?? {};
      const spellSpots = spot ? { ...rest, [skillId]: spot } : rest;
      s.updateCharacter(who.id, { spellSpots: Object.keys(spellSpots).length ? spellSpots : undefined });
    } else s.updateSkill(skillId, { appears: spot === 'hand' ? undefined : spot });
    setPlaying(false);
  };
  const grass = s.tiles.find((t) => t.id === 'grass');
  return (
    <section className="stack page" aria-label="Where it appears">
      <div className="between"><h1>{skill.name}{who ? `, cast by ${who.name}` : ''}</h1><button className="wb-btn wb-btn-primary" onClick={() => { setPlaying(true); setRun(run + 1); }}>▶ See it</button></div>
      {playing && <div className="backdrop-stage"><BattleStage payload={shown} timing={timing} run={run} onDone={() => setPlaying(false)} /></div>}
      <h2>Where does it appear?</h2>
      <div className="spot-grid">
        {SPOTS.map(([spot]) => {
          const falls = spot === 'sky';
          const one = falls ? target : caster;
          const hero = one.faction === 'player';
          const at = hero ? HERO_SPOT : ENEMY_SPOT;
          const p = falls ? { x: at.x + (hero ? -24 : 24), y: 34 } : spotAt(at, hero ? -1 : 1, spot);
          const wide = 192 * at.scale;
          return (
            <button key={spot} className="spot-card" aria-pressed={spot === now} onClick={() => pick(spot)}>
              <span className="spot-art">
                <BackdropPicture place={{ tile: grass, around: 'open' }} />
                <span className="spot-who" style={{ left: `${((at.x - wide / 2) / 480) * 100}%`, top: `${((at.y - wide / 2) / 270) * 100}%`, width: `${(wide / 480) * 100}%` }}>
                  <BattlePicture look={lookOf(one)} assets={s.approvedAssets} weapon={EMPTY} hero={hero} pose={falls ? 'ready' : 'cast'} frame={falls ? 0 : 1} />
                </span>
                <svg viewBox="0 0 480 270" aria-hidden="true"><g transform={`translate(${p.x} ${p.y}) rotate(${falls ? 100 : spot === 'ground' ? -90 : 0})`}>
                  {skill.element === 'ice'
                    ? <><polygon points="-32,0 -20,-9 12,-11 34,0 12,11 -20,9" fill="#1f5fa8" /><polygon points="-28,0 -18,-6 11,-8 29,0 11,8 -18,6" fill="#74d4ff" /><polygon points="-20,-2 -12,-5 8,-6 18,-2 8,1 -12,1" fill="#f0fcff" /></>
                    : <><circle r="24" fill={GLOW[skill.element]} opacity="0.35" /><circle r="14" fill={GLOW[skill.element]} /><circle r="7" cx="-3" cy="-3" fill="#fff" opacity="0.8" /></>}
                </g></svg>
              </span>
              <b>{nameOf(spot, who)}</b>
            </button>
          );
        })}
      </div>
      {who && (who.spellSpots?.[skillId]
        ? <div><button className="wb-btn plain" onClick={() => pick(undefined)}>Same as everyone else ({nameOf(spotFor({}, skill), who).toLowerCase()})</button></div>
        : <span className="muted">Same as everyone else. Pick another to make {who.name} different.</span>)}
    </section>
  );
}

