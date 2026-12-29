import { useEffect, useMemo, useRef, useState } from 'react';
import Phaser from 'phaser';
import { audioManager } from '../../engine/audio';
import { EMOTE_NAMES, EMOTES, type Emote } from '../../engine/emotes';
import { startGame } from '../../game/artStyleConfig';
import { loadEmotes, showEmote } from '../../game/feelings';
import { loadPictures } from '../../game/figures';
import { createPerson } from '../../game/thingArt';
import { EmotePicture } from '../play/SceneOverlay';
import type { FightPlace } from '../../engine/backdrop';
import type { BattleCutscenePayload } from '../../engine/battleEngine';
import { attacksFor, lookOf, POSES, weaponOf, type Facing, type Look, type Pose } from '../../engine/looks';
import { ATTACK_SLOTS } from '../../engine/signature';
import { isKind, withChoices } from '../../engine/spells';
import type { AssetManifestEntry, CharacterDef, Skill } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { BattlePicture, FacePicture, MapPicture } from '../Figure';
import { BattleStage, foeFor, usePreview } from './BattleStage';
import { go } from './routes';

type Special = 'cheap' | 'steal';
type Doing = Pose | Special | 'walk' | 'all';
const DOING: Array<{ value: Doing; label: string }> = [
  { value: 'all', label: 'Everything' }, { value: 'ready', label: 'Standing ready' }, { value: 'attack', label: 'Fighting' },
  { value: 'cheap', label: 'Cheap Shot' }, { value: 'steal', label: 'Stealing' },
  { value: 'cast', label: 'Casting a spell' }, { value: 'item', label: 'Using an item' }, { value: 'hurt', label: 'Getting hurt' },
  { value: 'fallen', label: 'Defeated' }, { value: 'walk', label: 'Walking on the map' },
];
const FACINGS: Array<[Facing, string]> = [['front', 'Walking toward you'], ['side', 'Walking sideways'], ['back', 'Walking away']];
const POSE_KEYS = Object.keys(POSES) as Pose[];
const done = (c: CharacterDef) => Boolean(c.battleArt && c.assetId);
const newLook = (c: CharacterDef) => c.promotions?.find((p) => p.look === 'new' && p.battleArt);
/** Someone as they are after promotion, so everything here can show them like anyone else. */
const promoted = (c: CharacterDef): CharacterDef => {
  const p = newLook(c);
  return p ? { ...c, assetId: p.assetId ?? c.assetId, battleArt: p.battleArt, portraitAssetId: p.portraitAssetId ?? c.portraitAssetId, moves: p.moves, signature: undefined, kit: c.kit && { ...c.kit, className: p.name } } : c;
};

const isSpecial = (d: Doing): d is Special => d === 'cheap' || d === 'steal';
/** Moves that are not one of the usual poses. Each is shown as if it were their only attack. */
const extrasOf = (c: CharacterDef, doing: Doing): Array<{ label: string; c: CharacterDef }> => {
  const others = ATTACK_SLOTS.slice(1).map((k, i) => [k, `Fighting, way ${i + 2}`] as const);
  const wanted = [...(doing === 'all' || doing === 'attack' ? others : []), ...(doing === 'all' || doing === 'cheap' ? [['cheap', 'Cheap Shot'] as const] : []), ...(doing === 'all' || doing === 'steal' ? [['steal', 'Stealing'] as const] : [])];
  return wanted.flatMap(([k, label]) => { const m = c.moves?.[k]; return m ? [{ label, c: { ...c, moves: { ...c.moves, attack: m } } }] : []; });
};

/** One person doing one thing, moving. */
function Moving({ c, doing, size }: { c: CharacterDef; doing: Pose; size: number }) {
  const { items, approvedAssets } = useWorkbenchStore();
  const weapon = weaponOf(items.find((i) => i.id === c.gear?.weaponId), items.find((i) => i.id === c.gear?.shieldId));
  return <BattlePicture look={lookOf(c)} assets={approvedAssets} weapon={weapon} hero={c.faction === 'player'} pose={doing} size={size} />;
}

function WhichLook({ after, onChange }: { after: boolean; onChange: (after: boolean) => void }) {
  return (
    <label className="wb-label">Which look
      <select className="wb-select" value={after ? 'after' : 'before'} onChange={(e) => onChange(e.target.value === 'after')}><option value="before">Before promotion</option><option value="after">After promotion</option></select>
    </label>
  );
}

function People() {
  const { characters, items, approvedAssets } = useWorkbenchStore();
  const [who, setWho] = useState('all');
  const [doing, setDoing] = useState<Doing>('ready');
  const [fight, setFight] = useState(0);
  const [after, setAfter] = useState(false);
  const [sneak, setSneak] = useState(false);
  const everyone = [...characters.filter((c) => c.faction === 'player'), ...characters.filter((c) => c.faction !== 'player')];
  const wear = (c: CharacterDef) => (after ? promoted(c) : c);
  const chosen = characters.find((c) => c.id === who);
  const one = chosen && wear(chosen);
  const shown = one ? [one] : everyone.filter((c) => (after ? newLook(c) : done(c))).map(wear).filter((c) => !isSpecial(doing) || c.moves?.[doing]);
  const waiting = everyone.filter((c) => !done(c));
  const size = one ? 260 : 170;
  const poses = doing === 'all' ? POSE_KEYS : doing === 'walk' || isSpecial(doing) ? [] : [doing];
  return (
    <>
      <div className="fields three">
        <label className="wb-label">Who
          <select className="wb-select" value={who} onChange={(e) => { setWho(e.target.value); setFight(0); if (e.target.value !== 'all') setDoing('all'); }}>
            <option value="all">Everyone</option>
            {everyone.map((c) => <option key={c.id} value={c.id}>{c.name}{c.faction === 'player' ? '' : ' (enemy)'}{done(c) ? '' : ' (no pictures yet)'}</option>)}
          </select>
        </label>
        <label className="wb-label">Doing what
          <select className="wb-select" value={doing} onChange={(e) => setDoing(e.target.value as Doing)}>{DOING.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select>
        </label>
        <WhichLook after={after} onChange={setAfter} />
      </div>
      <div className={one || doing === 'all' || doing === 'walk' ? 'stack' : 'gallery-cards'}>
      {shown.map((c) => {
        const holds = items.find((i) => i.id === c.gear?.weaponId);
        const far = attacksFor(c.kit?.weapons ?? []);
        return (
          <section key={c.id} className="gallery-row" aria-label={c.name}>
            <button className="gallery-who" title="Open in the Cast" onClick={() => go(`cast/${c.id}`)}>
              <FacePicture look={lookOf(c)} assets={approvedAssets} style={{ width: 84, height: 112, objectFit: 'contain' }} />
              <b>{c.name}</b>
              <small>{[c.kit?.className, holds?.name].filter(Boolean).join(', ')}</small>
            </button>
            {poses.map((p) => <figure key={p}><Moving c={c} doing={p} size={size} /><figcaption>{POSES[p].label}</figcaption></figure>)}
            {extrasOf(c, doing).map((x) => <figure key={x.label}><Moving c={x.c} doing="attack" size={size} /><figcaption>{x.label}</figcaption></figure>)}
            {(doing === 'walk' || doing === 'all') && FACINGS.map(([facing, label]) => <figure key={facing}><MapPicture look={lookOf(c)} assets={approvedAssets} facing={facing} size={one ? 160 : 112} /><figcaption>{label}</figcaption></figure>)}
            {one && far.length > 0 && <small className="gallery-note">Also has pictures for: {far.join(', ')}</small>}
          </section>
        );
      })}
      </div>
      {one && (
        <div className="row">
          <button className="wb-btn wb-btn-primary" onClick={() => { setSneak(false); setFight((n) => n + 1); }}>Watch a fight</button>
          {one.kit?.passives?.some((p) => p.name === 'Cheap Shot') && <button className="wb-btn" onClick={() => { setSneak(true); setFight((n) => n + 1); }}>Watch a Cheap Shot</button>}
        </div>
      )}
      {one && fight > 0 && (sneak ? <Sneak one={one} run={fight} /> : <Show actor={one} action="attack" run={fight} />)}
      {after && one && !newLook(one) && <p className="muted">{one.name} has no promoted pictures.</p>}
      {!one && !after && waiting.length > 0 && <p className="muted">No pictures yet: {waiting.map((c) => c.name).join(', ')}.</p>}
    </>
  );
}

/** A friend attacks, and this one bursts in. */
function Sneak({ one, run }: { one: CharacterDef; run: number }) {
  const { characters, items } = useWorkbenchStore();
  const friend = characters.find((c) => c.isLeader && c.id !== one.id) ?? characters.find((c) => c.faction === one.faction && c.id !== one.id && c.battleArt)!;
  const foe = useMemo(() => foeFor(characters, friend, false), [characters, friend]);
  const { payload, timing } = usePreview(friend, foe, 'attack');
  const mine = usePreview(one, foe, 'attack').payload;
  const both = useMemo<BattleCutscenePayload>(() => {
    if (payload.kind !== 'attack' || mine.kind !== 'attack') return payload;
    const left = payload.defenderHpAfter;
    const weapon = weaponOf(items.find((i) => i.id === one.gear?.weaponId), items.find((i) => i.id === one.gear?.shieldId));
    return { ...payload, then: [{ kind: 'cheap_shot', by: { ...mine.attacker, weapon }, on: foe.id, onName: foe.name, strikes: [{ hit: true, crit: false, damage: Math.max(1, Math.min(left - 1, 4)) }], hpBefore: left, ko: false }] };
  }, [payload, mine, items, one, foe]);
  const { tiles } = useWorkbenchStore();
  const place = useMemo<FightPlace>(() => ({ tile: tiles.find((t) => t.id === 'grass'), around: 'open' }), [tiles]);
  return <BattleStage payload={both} timing={timing} place={place} run={run} />;
}

/** The real battle scene, playing one attack or spell. */
function Show({ actor, action, run, onDone }: { actor: CharacterDef; action: string; run: number; onDone?: () => void }) {
  const { characters, skills, tiles } = useWorkbenchStore();
  const skill = skills.find((s) => s.id === action.split(':')[0]);
  const target = useMemo(() => foeFor(characters, actor, Boolean(skill && isKind(skill))), [characters, actor, skill]);
  const { payload, timing } = usePreview(actor, target, action);
  const place = useMemo<FightPlace>(() => ({ tile: tiles.find((t) => t.id === 'grass'), around: 'open' }), [tiles]);
  return <BattleStage payload={payload} timing={timing} place={place} run={run} onDone={onDone} />;
}

const ELEMENTS: Array<[Skill['element'], string]> = [['fire', 'Fire'], ['ice', 'Ice'], ['lightning', 'Lightning'], ['shadow', 'Shadow'], ['earth', 'Poison and earth'], ['holy', 'Holy and helping'], ['none', 'Fighting skills']];
const familyOf = (id: string) => id.replace(/_\d+(?=$|:)/, '');

function Spells() {
  const { characters, skills } = useWorkbenchStore();
  const list = useMemo(() => ELEMENTS.flatMap(([e]) => skills.flatMap((s) => (s.choices ? withChoices(s).slice(1) : [s])).filter((s) => s.element === e && !s.soon && !s.effects.includes('egress'))), [skills]);
  const [id, setId] = useState('blaze_1');
  const [picked, setPicked] = useState('');
  const [run, setRun] = useState(0);
  const [inARow, setInARow] = useState(false);
  const [after, setAfter] = useState(false);
  const skill = list.find((s) => s.id === id) ?? list[0];
  const levels = list.filter((s) => familyOf(s.id) === familyOf(skill.id));
  const able = characters.filter((c) => c.battleArt).sort((a, b) => Number(a.faction !== 'player') - Number(b.faction !== 'player'));
  const knows = able.filter((c) => c.kit?.skills.some((k) => familyOf(k.skillId) === familyOf(skill.id).split(':')[0]));
  const person = able.find((c) => c.id === picked) ?? knows[0] ?? able.find((c) => c.id === (skill.element === 'none' ? 'amos' : 'tristran')) ?? able[0];
  const actor = useMemo(() => (after && person ? promoted(person) : person), [after, person]);
  const at = list.indexOf(skill);
  const show = (next: Skill | undefined) => { if (next) { setId(next.id); setRun((n) => n + 1); } };
  if (!person) return <p>Nobody has fighting pictures yet.</p>;
  return (
    <>
      <div className="fields three">
        <label className="wb-label">Spell or skill
          <select className="wb-select" value={skill.id} onChange={(e) => show(list.find((s) => s.id === e.target.value))}>
            {ELEMENTS.map(([e, label]) => <optgroup key={e} label={label}>{list.filter((s) => s.element === e).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}
          </select>
        </label>
        <label className="wb-label">Who does it
          <select className="wb-select" value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">Someone who knows it</option>
            {able.map((c) => <option key={c.id} value={c.id}>{c.name}{c.faction === 'player' ? '' : ' (enemy)'}</option>)}
          </select>
        </label>
        <WhichLook after={after} onChange={setAfter} />
      </div>
      <div className="row">
        {levels.length > 1 && levels.map((s) => <button key={s.id} className="wb-btn" aria-pressed={s.id === skill.id} onClick={() => show(s)}>{s.name}</button>)}
        {levels.length > 1 && <label className="row" title="When one level ends, the next one starts."><input type="checkbox" checked={inARow} onChange={(e) => setInARow(e.target.checked)} /> Play the levels in a row</label>}
      </div>
      <Show actor={actor} action={skill.id} run={run} onDone={() => { if (inARow) show(levels[levels.indexOf(skill) + 1]); }} />
      <div className="row">
        <button className="wb-btn" disabled={at <= 0} onClick={() => show(list[at - 1])}>‹ Before</button>
        <button className="wb-btn wb-btn-primary" onClick={() => setRun((n) => n + 1)}>Play it again</button>
        <button className="wb-btn" disabled={at >= list.length - 1} onClick={() => show(list[at + 1])}>Next ›</button>
      </div>
    </>
  );
}

/** Someone on a small patch of grass, showing what they feel. */
class FeelingScene extends Phaser.Scene {
  private who!: Phaser.GameObjects.Container;
  private up = false;
  constructor(private readonly look: Look, private readonly assets: readonly AssetManifestEntry[], private readonly first: () => Emote) { super('feeling'); }
  preload() { loadEmotes(this); loadPictures(this, this.assets, [this.look.assetId]); }
  create() {
    this.cameras.main.setZoom(6).centerOn(80, 45);
    this.add.rectangle(80, 45, 170, 100, 0x5f9f54);
    this.who = createPerson(this, this.look).container.setPosition(80, 58);
    this.up = true;
    this.feel(this.first());
  }
  feel(emote: Emote) { if (this.up) showEmote(this, this.who, emote); }
}

/** Every feeling, shown by anyone, the way it looks on a map. */
function Feelings() {
  const { characters, approvedAssets, settings } = useWorkbenchStore();
  const able = characters.filter((c) => c.assetId);
  const [who, setWho] = useState(() => (able.find((c) => c.isLeader) ?? able[0])?.id ?? '');
  const [emote, setEmote] = useState<Emote>('surprised');
  const box = useRef<HTMLDivElement | null>(null);
  const scene = useRef<FeelingScene | null>(null);
  const now = useRef(emote);
  now.current = emote;
  const one = able.find((c) => c.id === who);
  useEffect(() => audioManager.useSounds(settings.sounds), [settings.sounds]);
  useEffect(() => {
    if (!box.current || !one) return;
    const made = new FeelingScene(lookOf(one), approvedAssets, () => now.current);
    scene.current = made;
    const game = startGame(box.current, [made]);
    return () => { game.destroy(true); game.canvas?.remove(); };
  }, [one, approvedAssets]);
  if (!one) return <p>Nobody has a map picture yet.</p>;
  return (
    <>
      <label className="wb-label">Who
        <select className="wb-select" value={who} onChange={(e) => setWho(e.target.value)}>{able.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </label>
      <div className="row">
        {EMOTES.map((e) => <button key={e} className="wb-btn" aria-pressed={e === emote} onClick={() => { setEmote(e); scene.current?.feel(e); }}><EmotePicture emote={e} size={26} /> {EMOTE_NAMES[e]}</button>)}
      </div>
      <div ref={box} className="battle-stage" />
    </>
  );
}

/** Everything drawn so far in one place: the cast in motion, and every spell. */
export function Gallery({ shelf }: { shelf?: string }) {
  const spells = shelf === 'spells';
  const feelings = shelf === 'feelings';
  return (
    <main className="gallery">
      <div className="row" role="group" aria-label="What to look at">
        <button className="wb-btn" aria-pressed={!spells && !feelings} onClick={() => go('gallery')}>Characters</button>
        <button className="wb-btn" aria-pressed={spells} onClick={() => go('gallery/spells')}>Spells</button>
        <button className="wb-btn" aria-pressed={feelings} title="What people can show over their heads in a scene" onClick={() => go('gallery/feelings')}>Feelings</button>
      </div>
      {spells ? <Spells /> : feelings ? <Feelings /> : <People />}
    </main>
  );
}
