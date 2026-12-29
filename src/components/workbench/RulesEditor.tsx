import { useState } from 'react';
import { rangeOf } from '../../engine/kit';
import { setOf, tileSets } from '../../engine/layers';
import { changesGround, isFixed, isSpell, SPELL_EFFECTS, type SpellEffect } from '../../engine/spells';
import { usesOf } from '../../engine/uses';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { ElementType, HazardType, ItemDef, Skill, TileDef, WeaponKind } from '../../schemas/gameSchemas';
import { buildArtRequest } from '../../engine/artStyle';
import { lookOf, weaponOf } from '../../engine/looks';
import { BattlePicture } from '../Figure';
import { makePictures, palettePng } from './artTools';
import { BackdropButton } from './Backdrops';
import { PictureMaker } from './PictureMaker';
import { SpotButton } from './SpellSpots';
import { holdersOf } from '../../engine/carry';
import { openFoe } from './Place';
import { canWear } from '../../engine/force';
import { gradeOf, gradesFor, growthFor, ifHeld, itemAs, ITEM_STARTS, startOf, statAt, STATS, tierOf, TIERS, type ItemStart, type Stat, type Tier } from '../../engine/makers';
import { Face, MOVEMENT, STAT_NAMES } from './CastPage';
import { useTilePictures } from './MapGrid';
import { go } from './routes';
import { DeleteButton, EntityList, Heading, NumberField, Pick, PicturePick, TextField, Tip, toOptions } from './ui';

/** Opened from a map to change one thing: no list, just that thing. */
interface FormProps {
  id?: string | null;
  alone?: boolean;
  /** Finishes, and goes back to where it was needed. */
  done?: { label: string; run: () => void };
}
const Done = ({ done }: { done?: FormProps['done'] }) => (done ? <div><button className="wb-btn wb-btn-primary huge" onClick={done.run}>{done.label}</button></div> : null);

/** A row of words where one is chosen. */
export function Words<T extends string>({ label, of, now, onPick }: { label: string; of: readonly T[]; now: T; onPick: (v: T) => void }) {
  return <div className="switch" role="group" aria-label={label}>{of.map((x) => <button key={x} aria-pressed={x === now} onClick={() => x !== now && onPick(x)}>{x}</button>)}</div>;
}

export function Pace() {
  const { settings, setSettings } = useWorkbenchStore();
  const speeds = (now: number, list: Array<[number, string]>, set: (v: number) => void) => (
    <div className="row">{list.map(([v, name]) => <button key={v} className={`wb-btn ${now === v ? 'wb-btn-gold' : ''}`} aria-pressed={now === v} onClick={() => set(v)}>{name}</button>)}</div>
  );
  return (
    <section className="stack">
      <Heading tip="Everywhere: towns, HQ, the world map and battles.">Walking</Heading>
      {speeds(settings.walkSpeed, [[2.5, 'Slow'], [3.5, 'Steady'], [5, 'Brisk'], [7.2, 'Fast']], (walkSpeed) => setSettings({ walkSpeed }))}
      <Heading tip="How fast words are typed out. The player can always press to see the whole line.">Words</Heading>
      {speeds(settings.textSpeed, [[13, 'Slow'], [22, 'Steady'], [45, 'Quick']], (textSpeed) => setSettings({ textSpeed }))}
      <Heading tip="Heroes gain a level every 100 experience. Stronger enemies give more.">Levels</Heading>
      <div className="fields three"><NumberField label="Promotion from level" min={1} max={99} value={settings.promoteLevel} onCommit={(promoteLevel) => setSettings({ promoteLevel })} /></div>
      <Heading tip="A hero who falls in battle is a wisp until a priest brings them back. This is the price for each of their levels, so 10 means 30 gold at level 3.">Bringing back the fallen</Heading>
      <div className="fields three"><NumberField label="Gold for each level" min={0} max={999} value={settings.raiseCost} onCommit={(raiseCost) => setSettings({ raiseCost })} /></div>
      <Heading tip="Every hero gets this many in each battle, on top of what you buy. Set it to 0 to make shops matter more.">Free herbs</Heading>
      <div className="fields three"><NumberField label="Each hero, each battle" min={0} max={9} value={settings.freeHerbs} onCommit={(freeHerbs) => setSettings({ freeHerbs })} /></div>
    </section>
  );
}

/** Keeps a selection that always points at something. */
function useSelected<T extends { id: string }>(list: readonly T[], initial?: string | null): [T, (id: string) => void] {
  const [id, setId] = useState(initial ?? list[0].id);
  return [list.find((x) => x.id === id) ?? list[0], setId];
}

const ELEMENT_NAMES: Record<ElementType, string> = { ice: 'Ice', fire: 'Fire', earth: 'Earth', lightning: 'Lightning', holy: 'Holy', shadow: 'Shadow', none: 'No element' };
const ELEMENTS = (Object.keys(ELEMENT_NAMES) as ElementType[]).filter((e) => e !== 'none');

export function Tiles({ id, alone }: FormProps) {
  const s = useWorkbenchStore();
  const pictures = useTilePictures();
  const [t, select] = useSelected(s.tiles, id);
  const set = (p: Partial<TileDef>) => s.updateTileDef(t.id, p);
  const sets = tileSets(s.tiles, [...s.battleMaps, ...s.townMaps]);
  const setTransform = (element: string, next: TileDef['transforms'][string] | null) => {
    const transforms = { ...t.transforms };
    if (next) transforms[element] = next;
    else delete transforms[element];
    set({ transforms });
  };
  const group = (name: string, test: (x: TileDef) => boolean) => ({ name, items: s.tiles.filter(test).map((x) => ({ id: x.id, name: x.name, picture: <img className="wb-pixel" src={pictures.get(x.code)} alt="" /> })) });
  return (
    <div className={alone ? undefined : 'list-side'}>
      {!alone && <EntityList
        what="a tile"
        groups={sets.map((n) => group(n, (x) => setOf(x) === n))}
        selectedId={t.id}
        onSelect={select}
        adds={[{ label: '+ New', run: () => select(s.addTileDef('New tile')) }]}
        onCopy={() => select(s.copyEntity('tiles', t.id))}
      />}
      <section className="stack" key={t.id}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="tile-repeat wb-pixel" title="How it looks side by side" style={{ backgroundImage: `url("${pictures.get(t.code)}")` }} />
          <div className="stack" style={{ flex: 1 }}>
            <TextField label="Name" needed value={t.name} onCommit={(name) => set({ name })} />
            <div className="row">
              <PicturePick label="Picture" kinds={['tiles']} value={t.assetId} onChange={(assetId) => set({ assetId })} />
              {!t.assetId && (['base', 'accent', 'highlight'] as const).map((k) => (
                <label key={k} className="wb-label">{{ base: 'Colour', accent: 'Dark', highlight: 'Light' }[k]}<input type="color" value={t.palette[k]} onChange={(e) => set({ palette: { ...t.palette, [k]: e.target.value } })} /></label>
              ))}
            </div>
          </div>
        </div>
        <Pick label="Tile set" value={setOf(t)} groups={sets.map((n) => ({ value: n, label: n }))} onChange={(v) => set({ set: v })} />
        {!t.stands && <><Heading tip="What is behind people who fight on this tile, in every battle.">In a fight</Heading><div className="backdrop-grid"><BackdropButton of={{ tileId: t.id }} back={t.name} label="Fight background" /></div></>}
        <label className="check"><input type="checkbox" checked={Boolean(t.stands)} onChange={(e) => s.setTileStands(t.id, e.target.checked)} /> Stands on the ground, like a tree</label>
        {t.stands && <label className="check" title="Each one gets its own size and spot, with smaller ones in between. Squares side by side grow into a forest."><input type="checkbox" checked={Boolean(t.forest)} onChange={(e) => set({ forest: e.target.checked || undefined })} /> Grows together into a forest</label>}
        {!t.stands && <Pick label="Its edges" value={String(t.edge ?? '')} groups={[{ value: '', label: 'Straight, like a floor or wall' }, { value: '3', label: 'Grows over others, like grass' }, { value: '2', label: 'In between, like a road' }, { value: '1', label: 'Lowest, like water' }]} onChange={(v) => set({ edge: v ? Number(v) : undefined })} />}
        <Pick
          label="Movement"
          value={t.motion ?? 'none'}
          groups={[{ value: 'none', label: 'Still' }, { value: 'water', label: 'Flows like water' }, { value: 'sway', label: 'Sways like grass' }, { value: 'flicker', label: 'Flickers like fire' }, { value: 'sparkle', label: 'Sparkles' }]}
          onChange={(v) => set({ motion: v as TileDef['motion'] })}
        />
        <Heading tip="How much of a unit's movement one square uses. 0 means they cannot cross it. In towns, only 'On foot' matters.">Cost to cross</Heading>
        <div className="fields three">
          {MOVEMENT.filter((m) => m.value !== 'swimmer').map((m) => (
            <NumberField key={m.value} label={m.label} max={9} step={0.5} value={t.moveCosts[m.value as keyof TileDef['moveCosts']] ?? 0} onCommit={(v) => set({ moveCosts: { ...t.moveCosts, [m.value]: v || null } })} />
          ))}
          <NumberField label="Extra defense (%)" min={-50} max={100} value={t.defBonusPct} onCommit={(defBonusPct) => set({ defBonusPct })} />
        </div>
        <details open={Object.keys(t.transforms).length > 0 || undefined}>
        <summary>When a spell hits it</summary>
        <div className="stack">
        <Heading tip="For example, ice turns water into frozen ice for 3 turns.">Spells that change it</Heading>
        <div className="steps">
          {Object.entries(t.transforms).map(([el, tr]) => (
            <div key={el} className="wb-subcard fields three">
              <Pick label={`${ELEMENT_NAMES[el as ElementType]} turns it into`} value={tr.into} groups={toOptions(s.tiles)} onChange={(into) => setTransform(el, { ...tr, into })} />
              <NumberField label="Turns (0 = forever)" max={99} value={tr.durationTurns ?? 0} onCommit={(v) => setTransform(el, { ...tr, durationTurns: v || null })} />
              <button className="wb-btn wb-btn-danger" onClick={() => setTransform(el, null)}>Remove</button>
            </div>
          ))}
          {ELEMENTS.some((e) => !t.transforms[e]) && (
            <select className="wb-select" aria-label="Add a spell that changes it" value="" onChange={(e) => setTransform(e.target.value, { into: s.tiles.find((x) => x.id !== t.id)!.id, durationTurns: 3 })}>
              <option value="">Add a spell…</option>
              {ELEMENTS.filter((e) => !t.transforms[e]).map((e) => <option key={e} value={e}>{ELEMENT_NAMES[e]}</option>)}
            </select>
          )}
        </div>
        <Pick
          label="If it changes back under someone, they"
          value={t.revertHazard}
          groups={[{ value: 'none', label: 'are fine' }, { value: 'swept', label: 'fall in, and spend a turn climbing out' }, { value: 'instant_death', label: 'fall and are defeated' }]}
          onChange={(v) => set({ revertHazard: v as HazardType })}
        />
        </div>
        </details>
        <DeleteButton what="tile" uses={usesOf(s, 'tiles', t.id)} onDelete={() => s.deleteTileDef(t.id)} />
      </section>
    </div>
  );
}

const EFFECT_NAMES: Record<SpellEffect, string> = { damage: 'Hurts enemies', apply_slow: 'Slows enemies', heal: 'Heals allies', apply_haste: 'Speeds up allies', transform_tile: 'Changes the ground' };
const MOVES = [
  { value: 'spell', label: 'A spell' },
  { value: 'dash_move,damage', label: 'A charge that strikes' },
  { value: 'steal', label: 'Stealing from an enemy' },
];

export function Spells({ id, alone }: FormProps) {
  const s = useWorkbenchStore();
  const [k, select] = useSelected(s.skills, id);
  const set = (p: Partial<Skill>) => s.updateSkill(k.id, p);
  const move = isFixed(k) ? 'fixed' : isSpell(k) ? 'spell' : k.effects.join(',');
  const toggle = (e: SpellEffect) => {
    const next = SPELL_EFFECTS.filter((x) => (x === e) !== k.effects.includes(x));
    // A spell always does something.
    if (next.length) set({ effects: next, ...(next.includes('transform_tile') ? {} : { groundTurns: undefined }) });
  };
  const uses = usesOf(s, 'skills', k.id);
  return (
    <div className={alone ? undefined : 'list-side'}>
      {!alone && <EntityList
        what="a spell"
        groups={(Object.keys(ELEMENT_NAMES) as ElementType[]).map((e) => ({ name: ELEMENT_NAMES[e], items: s.skills.filter((x) => x.element === e).map((x) => ({ id: x.id, name: x.name, note: `${x.mpCost} MP` })) }))}
        selectedId={k.id}
        onSelect={select}
        adds={[{ label: '+ New', run: () => select(s.addSkill('New spell')) }]}
        onCopy={() => select(s.copyEntity('skills', k.id))}
      />}
      <section className="stack" key={k.id}>
        <TextField label="Name" needed value={k.name} onCommit={(name) => set({ name })} />
        <div className="fields three">
          <NumberField label="Magic cost" value={k.mpCost} max={99} onCommit={(mpCost) => set({ mpCost })} />
          <NumberField label="Strength" value={k.power} max={999} onCommit={(power) => set({ power })} />
          <Pick label="Element" value={k.element} groups={(Object.keys(ELEMENT_NAMES) as ElementType[]).map((value) => ({ value, label: ELEMENT_NAMES[value] }))} onChange={(v) => set({ element: v as ElementType })} />
          <NumberField label="Nearest square" value={k.range[0]} max={15} onCommit={(v) => set({ range: [v, Math.max(v, k.range[1])] })} />
          <NumberField label="Farthest square" value={k.range[1]} max={15} onCommit={(v) => set({ range: [Math.min(v, k.range[0]), v] })} />
          <Pick
            label="Hits"
            value={k.shape}
            groups={[{ value: 'single', label: 'One target' }, { value: 'tile', label: 'One square' }, { value: 'line', label: 'A line' }, { value: 'cone', label: 'A cone' }, { value: 'diamond', label: 'A small area' }, { value: 'arc', label: 'Three squares in front' }, { value: 'adjacent', label: 'Everyone around them' }, { value: 'all', label: 'The whole battlefield' }]}
            onChange={(v) => set({ shape: v as Skill['shape'] })}
          />
        </div>
        {move === 'fixed' && <small title="Change it in the spreadsheet and load it again.">Its rules come from the design sheet.</small>}
        {move !== 'fixed' && <Pick
          label="What is it?"
          value={move}
          groups={[...(MOVES.some((x) => x.value === move) ? [] : [{ value: move, label: 'Built in' }]), ...MOVES]}
          onChange={(v) => set(v === 'spell' ? { effects: ['damage'] } : { effects: v.split(',') as Skill['effects'], groundTurns: undefined, ...(v === 'steal' ? { shape: 'single' as const } : {}) })}
        />}
        {move === 'spell' && (
          <>
            <Heading tip="Pick as many as you like. They all happen in one cast, and Strength is used for both hurting and healing.">What it does</Heading>
            <div className="row">{SPELL_EFFECTS.map((e) => <label key={e} className="check"><input type="checkbox" checked={k.effects.includes(e)} onChange={() => toggle(e)} /> {EFFECT_NAMES[e]}</label>)}</div>
            {changesGround(k) && <div className="fields three" title="Each tile says what an element turns it into. Open a tile and look under When a spell hits it."><NumberField label="Rounds the ground stays changed (0 = the tile decides)" max={99} value={k.groundTurns ?? 0} onCommit={(v) => set({ groundTurns: v || undefined })} /></div>}
          </>
        )}
        {!k.effects.includes('dash_move') && !k.effects.includes('steal') && <SpotButton skill={k} back={k.name} />}
        <TextField label="Description" value={k.description} onCommit={(description) => set({ description })} />
        <Heading tip="Change this in Classes.">Learned by</Heading>
        <div className="steps">{uses.map((u) => <div key={u} className="wb-subcard">{u}</div>)}{!uses.length && <small>Nobody yet.</small>}</div>
        <div className="row">
          <button className="wb-btn" onClick={() => go('library/timing')}>Watch it in battle</button>
          <DeleteButton what="spell" uses={uses} onDelete={() => s.removeEntity('skills', k.id)} />
        </div>
      </section>
    </div>
  );
}

export function Classes({ id, alone, done }: FormProps) {
  const s = useWorkbenchStore();
  const [d, select] = useSelected(s.disciplines, id);
  const [mix, setMix] = useState<string[]>([]);
  const [spell, setSpell] = useState<string | null>(null);
  const name = (id: string) => s.disciplines.find((x) => x.id === id)?.name ?? id;
  const titles = s.comboTitles.filter((c) => c.disciplines.includes(d.id));
  const missing = s.skills.filter((k) => !d.unlocks.some((u) => u.skillId === k.id));
  const heroes = s.characters.filter((c) => c.faction === 'player');
  const example = heroes.find((c) => c.disciplines[0] === d.id) ?? heroes.find((c) => c.isLeader) ?? s.characters[0];
  const grow = (k: Stat, range: [number, number]) => s.updateDiscipline(d.id, { growthRanges: { ...d.growthRanges, [k]: range } });
  const learned = d.unlocks.find((u) => u.skillId === spell);
  return (
    <div className={alone ? undefined : 'list-side'}>
      {!alone && <EntityList
        what="a class"
        groups={[{ name: 'Classes', items: s.disciplines }]}
        selectedId={d.id}
        onSelect={select}
        adds={[{ label: '+ New', run: () => select(s.addDiscipline('New class')) }]}
        onCopy={() => select(s.copyEntity('disciplines', d.id))}
      />}
      <section className="stack" key={d.id}>
        <TextField title label="Name of the class" value={d.name} onCommit={(v) => s.updateDiscipline(d.id, { name: v })} />
        <div className="grades">
          <Heading tip={`What each number has usually become by then, for someone who starts like ${example.name}.`}>As they level up</Heading><small>Level 10</small><small>Level 20</small>
          {STATS.map((k) => (
            <div key={k} className="grade">
              <strong>{STAT_NAMES[k]}</strong>
              <Words label={STAT_NAMES[k]} of={gradesFor(k)} now={gradeOf(k, d.growthRanges[k])} onPick={(g) => grow(k, growthFor(k, g))} />
              {[10, 20].map((lv) => <span key={lv}>{statAt(example.stats[k], example.level, lv, d.growthRanges[k])}</span>)}
            </div>
          ))}
        </div>
        <Heading tip="Press one to change its level or take it out.">Learns</Heading>
        <div className="row">
          {d.unlocks.map((u) => <button key={u.skillId} className="wb-btn" aria-pressed={spell === u.skillId} onClick={() => setSpell(spell === u.skillId ? null : u.skillId)}>{s.skills.find((k) => k.id === u.skillId)?.name} · level {u.level}</button>)}
          {missing.length > 0 && <button className="wb-btn" aria-pressed={spell === ''} onClick={() => setSpell(spell === '' ? null : '')}>+ Add</button>}
        </div>
        {spell === '' && missing.length > 0 && <Pick label="What do they learn?" value="" groups={[{ value: '', label: 'Choose a spell or move' }, ...toOptions(missing)]} onChange={(v) => { if (!v) return; s.addDisciplineUnlock(d.id, 1, v); setSpell(v); }} />}
        {learned && (
          <div className="card row">
            <NumberField label="At level" min={1} max={99} value={learned.level} onCommit={(level) => s.updateDiscipline(d.id, { unlocks: d.unlocks.map((x) => (x.skillId === learned.skillId ? { ...x, level } : x)).sort((a, b) => a.level - b.level) })} />
            <button className="wb-btn plain" onClick={() => { s.removeDisciplineUnlock(d.id, learned.skillId); setSpell(null); }}>Take it out</button>
          </div>
        )}
        <Done done={done} />
        <details>
          <summary>Exact numbers</summary>
          <div className="steps">
            <small>Each level adds a number somewhere between these two.</small>
            {STATS.map((k) => (
              <div key={k} className="fields three growth">
                <span>{STAT_NAMES[k]}</span>
                <NumberField label="From" max={20} value={d.growthRanges[k][0]} onCommit={(v) => grow(k, [v, Math.max(v, d.growthRanges[k][1])])} />
                <NumberField label="To" max={20} value={d.growthRanges[k][1]} onCommit={(v) => grow(k, [Math.min(v, d.growthRanges[k][0]), v])} />
              </div>
            ))}
          </div>
        </details>
        <details>
          <summary>Names for mixes</summary>
          <div className="steps">
            <small>A hero with several classes gets one name for the mix, such as Holy Paladin.</small>
            {titles.map((c) => {
              const key = [...c.disciplines].sort().join('+');
              return <TextField key={key} label={c.disciplines.map(name).join(' + ')} value={c.title} onCommit={(v) => v.trim() && s.upsertComboTitle(c.disciplines, v.trim())} />;
            })}
            <div className="row">
              {s.disciplines.filter((x) => x.id !== d.id).map((x) => (
                <button key={x.id} className={`wb-btn ${mix.includes(x.id) ? 'wb-btn-gold' : ''}`} aria-pressed={mix.includes(x.id)} onClick={() => setMix(mix.includes(x.id) ? mix.filter((m) => m !== x.id) : [...mix, x.id].slice(-2))}>{x.name}</button>
              ))}
              <button className="wb-btn" disabled={!mix.length} onClick={() => { const all = [d.id, ...mix]; if (!s.comboTitles.some((c) => [...c.disciplines].sort().join() === [...all].sort().join())) s.upsertComboTitle(all, all.map(name).join(' ')); setMix([]); }}>Add name</button>
              <Tip>Choose up to two classes to mix with {d.name}, then press Add name.</Tip>
            </div>
          </div>
        </details>
        {!done && <DeleteButton what="class" uses={usesOf(s, 'disciplines', d.id)} onDelete={() => s.removeEntity('disciplines', d.id)} />}
      </section>
    </div>
  );
}

export const ITEM_KINDS: Record<ItemDef['kind'], string> = { weapon: 'Weapons', shield: 'Shields', ring: 'Rings', consumable: 'Used up', story: 'Story items' };

export const does = (b: ItemDef['statBonus']) =>
  ([['att', 'Attack'], ['def', 'Defense'], ['agi', 'Speed'], ['mp', 'Magic']] as const).flatMap(([k, n]) => (b[k] ? [`${n} +${b[k]}`] : [])).concat(b.healHp ? [`Heals ${b.healHp}`] : []).join(' · ') || 'Does nothing by itself';

export function Items({ id, alone, done }: FormProps) {
  const s = useWorkbenchStore();
  const [i, select] = useSelected(s.items, id);
  const set = (p: Partial<ItemDef>) => s.updateItem(i.id, p);
  const worn = i.kind === 'weapon' || i.kind === 'shield';
  const uses = usesOf(s, 'items', i.id);
  const bonus = (k: keyof ItemDef['statBonus'], v: number) => set({ statBonus: { ...i.statBonus, [k]: v || undefined } });
  const up = i.upgradeTo;
  const [start, tier] = [startOf(i), tierOf(i)];
  const make = (what: ItemStart, how: Tier) => {
    const next = itemAs(what, how);
    const stillWorn = next.kind === 'weapon' || next.kind === 'shield';
    set({ ...next, ...(stillWorn ? {} : { usableBy: undefined, upgradeTo: undefined }), ...(next.kind === 'consumable' ? { oneOfAKind: undefined } : {}), ...(next.kind === i.kind ? {} : { heldPicture: undefined, upgradeTo: undefined }) });
  };
  const heroes = s.characters.filter((c) => c.faction === 'player').sort((a, b) => Number(b.isLeader) - Number(a.isLeader));
  const compare = (list: typeof heroes) => list.map((c) => {
    const r = ifHeld(c, i, s.items);
    return (
      <div key={c.id} className="held-by">
        <Face c={c} size={44} /><strong>{c.name}</strong>
        {canWear(i, c.disciplines, c.kit) ? <span>{STAT_NAMES[r.stat]} {r.now} → <b data-up={r.then > r.now} data-down={r.then < r.now}>{r.then}</b></span> : <span className="muted">Can't use it</span>}
      </div>
    );
  });
  return (
    <div className={alone ? undefined : 'list-side'}>
      {!alone && <EntityList
        what="an item"
        groups={(Object.keys(ITEM_KINDS) as Array<ItemDef['kind']>).map((k) => ({ name: ITEM_KINDS[k], items: s.items.filter((x) => x.kind === k) }))}
        selectedId={i.id}
        onSelect={select}
        adds={[{ label: '+ New', run: () => select(s.addItem('New item')) }]}
        onCopy={() => select(s.copyEntity('items', i.id))}
      />}
      <section className="stack" key={i.id}>
        <TextField title label="Name of the item" value={i.name} onCommit={(name) => set({ name })} />
        <div className="row" role="group" aria-label="What is it?">{ITEM_STARTS.map((x) => <button key={x} className="wb-btn" aria-pressed={x === start} onClick={() => x !== start && make(x, tier)}>{x}</button>)}</div>
        {start === 'Story item' ? <small>For the story, like a key or a letter. It can't be sold.</small> : (
          <>
            <Words label="How strong" of={TIERS} now={tier} onPick={(t) => make(start, t)} />
            <strong>{does(i.statBonus)} · {i.buyPrice} gold</strong>
          </>
        )}
        {i.kind === 'consumable' && <small>Used in battle, from Item in the battle menu. One use each.</small>}
        {worn && (
          <>
            <Heading>If they hold it</Heading>
            <div>{compare(heroes.slice(0, 4))}</div>
            {heroes.length > 4 && <details><summary>Everyone else</summary>{compare(heroes.slice(4))}</details>}
          </>
        )}
        {i.kind !== 'consumable' && <OneOfAKind item={i} alone={alone} uses={uses} onChange={(oneOfAKind) => set({ oneOfAKind })} />}
        <Done done={done} />
        <details><summary>More choices</summary><div className="stack">
        {i.kind !== 'story' && (
          <details>
            <summary>Exact numbers and prices</summary>
            <div className="fields three">
              {worn ? (
                <>
                  <NumberField label="Attack" max={99} value={i.statBonus.att ?? 0} onCommit={(v) => bonus('att', v)} />
                  <NumberField label="Defense" max={99} value={i.statBonus.def ?? 0} onCommit={(v) => bonus('def', v)} />
                </>
              ) : <NumberField label="Heals" max={999} value={i.statBonus.healHp ?? 0} onCommit={(v) => bonus('healHp', v)} />}
              <NumberField label={worn ? 'Magic' : 'Gives magic'} max={worn ? 99 : 999} value={i.statBonus.mp ?? 0} onCommit={(v) => bonus('mp', v)} />
              <NumberField label="Price to buy" value={i.buyPrice} onCommit={(buyPrice) => set({ buyPrice })} />
              <NumberField label="Price when sold" value={i.sellPrice} onCommit={(sellPrice) => set({ sellPrice })} />
            </div>
          </details>
        )}
        {worn && (
          <>
            <details>
              <summary>Who can use it: {i.usableBy?.length ? i.usableBy.map((u) => s.disciplines.find((d) => d.id === u)?.name ?? u).join(', ') : 'everyone'}</summary>
              <div className="row">
                {s.disciplines.map((d) => {
                  const on = i.usableBy?.includes(d.id);
                  return <button key={d.id} className={`wb-btn ${on ? 'wb-btn-gold' : ''}`} aria-pressed={Boolean(on)} onClick={() => { const next = on ? i.usableBy!.filter((x) => x !== d.id) : [...(i.usableBy ?? []), d.id]; set({ usableBy: next.length ? next : undefined }); }}>{d.name}</button>;
                })}
                <Tip>Pick none to let everyone use it.</Tip>
              </div>
            </details>
            <details><summary>How it looks in the hand</summary><InTheHand key={i.id} item={i} set={set} /></details>
            <details>
              <summary>The smith can make it better</summary>
              <div className="stack">
                <label className="check">
                  <input type="checkbox" checked={Boolean(up)} onChange={(e) => set({ upgradeTo: e.target.checked ? { name: `Fine ${i.name}`, cost: 120, bonusDelta: { att: i.kind === 'weapon' ? 3 : undefined, def: i.kind === 'shield' ? 3 : undefined }, specialistId: 'garrick' } : undefined })} />
                  The smith can work on this one
                </label>
                {up && (
                  <div className="fields three">
                    <TextField label="Becomes" value={up.name} onCommit={(name) => name.trim() && set({ upgradeTo: { ...up, name } })} />
                    <NumberField label="Costs" value={up.cost} onCommit={(cost) => set({ upgradeTo: { ...up, cost } })} />
                    <NumberField label="Extra attack" max={99} value={up.bonusDelta.att ?? 0} onCommit={(v) => set({ upgradeTo: { ...up, bonusDelta: { ...up.bonusDelta, att: v || undefined } } })} />
                    <NumberField label="Extra defense" max={99} value={up.bonusDelta.def ?? 0} onCommit={(v) => set({ upgradeTo: { ...up, bonusDelta: { ...up.bonusDelta, def: v || undefined } } })} />
                  </div>
                )}
              </div>
            </details>
          </>
        )}
        {!done && (
          <details>
            <summary>Where it is found{uses.length ? '' : ': nowhere yet'}</summary>
            <div className="steps">
              {uses.map((u) => <div key={u} className="wb-subcard">{u}</div>)}
              {!uses.length && <small>Give it to a shopkeeper, a chest or a hero.</small>}
            </div>
          </details>
        )}
        {!done && <DeleteButton what="item" uses={uses} onDelete={() => s.removeEntity('items', i.id)} />}
        </div></details>
      </section>
    </div>
  );
}

/** For the sword nobody else has, or the crown the story is about. */
function OneOfAKind({ item, alone, uses, onChange }: { item: ItemDef; alone?: boolean; uses: string[]; onChange: (on: boolean | undefined) => void }) {
  const s = useWorkbenchStore();
  const who = holdersOf(s, item.id);
  const onMaps = new Set(who.map((h) => `${h.name} has it in ${h.battle}`));
  const others = uses.filter((u) => !onMaps.has(u) && !who.some((h) => u === `${h.name} carries it` || u === `${h.name} holds it`));
  return (
    <div className="stack">
      <label className="check"><input type="checkbox" checked={Boolean(item.oneOfAKind)} onChange={(e) => onChange(e.target.checked || undefined)} /> <span><strong>One of a kind</strong><small>Can't be sold or thrown away, and there is only one in the whole game.</small></span></label>
      {item.oneOfAKind && (
        <>
          <Heading>Where the player gets it</Heading>
          <div className="steps">
            {who.map((h) => <div key={`${h.battleId}${h.at}`} className="wb-subcard between"><span>{h.name} {h.how} it, in {h.battle}</span>{!alone && <button className="wb-btn" onClick={() => openFoe(h.battleId, h.at)}>Go there</button>}</div>)}
            {others.map((u) => <div key={u} className="wb-subcard">{u}</div>)}
          </div>
          {!who.length && !others.length && <small>Nowhere yet. Click a monster on a battle map to let it carry this, or put it in a chest.</small>}
        </>
      )}
    </div>
  );
}

const WEAPON_KINDS: Array<{ value: WeaponKind; label: string }> = [
  { value: 'sword', label: 'Swung, like a sword' }, { value: 'axe', label: 'Swung, like an axe' }, { value: 'staff', label: 'Swung, like a staff' },
  { value: 'spear', label: 'Thrust, like a spear' }, { value: 'bow', label: 'Shot, like a bow' }, { value: 'dagger', label: 'Swung, like a dagger' }, { value: 'gun', label: 'Shot, like a gun' },
];

/** The weapon or shield as everyone who holds it will show it. */
function InTheHand({ item, set }: { item: ItemDef; set: (p: Partial<ItemDef>) => void }) {
  const s = useWorkbenchStore();
  const holder = s.characters.find((c) => c.isLeader) ?? s.characters[0];
  const held = item.heldPicture;
  const shield = item.kind === 'shield';
  const words = shield ? `${item.name}. One shield by itself, seen from the front, upright, centered` : `${item.name}. One weapon by itself, pointing straight up, handle at the bottom, centered`;
  return (
    <>
      <Heading tip="Drawn once. Everyone who holds it shows this same picture.">In the hand</Heading>
      <div className="pose-side">
        <div className="pose-stage" style={{ width: 200 }}><BattlePicture look={lookOf(holder)} assets={s.approvedAssets} weapon={shield ? weaponOf(s.items.find((i) => i.kind === 'weapon' && (i.weaponKind ?? 'sword') === 'sword'), item) : weaponOf(item)} hero size={200} pose="ready" frame={0} /></div>
        <div className="stack">
          {!shield && <Pick label="How it is used" value={item.weaponKind ?? 'sword'} groups={WEAPON_KINDS} onChange={(v) => set({ weaponKind: v as WeaponKind })} />}
          {!shield && <NumberField label="Reaches (squares)" min={rangeOf(item.weaponKind ?? 'sword')[0]} max={9} value={rangeOf(item.weaponKind ?? 'sword', item.reach)[1]} onCommit={(n) => set({ reach: n === rangeOf(item.weaponKind ?? 'sword')[1] ? undefined : n })} />}
          <PictureMaker
            title="Its picture" tip={`64 by 64, upright.${shield ? '' : ' A longer weapon can be up to 128 by 128.'} Until there is one, a simple drawing is used.`}
            owner={item.id} slot="held" category="items" prompt={words}
            fits={(w, h) => (w === h && w <= 128 ? null : `Use a square picture, 64 by 64${shield ? '' : ', or up to 128 by 128 for a long weapon'}.`)}
            actions={[{
              label: 'Make its picture', main: true, off: !s.gameStyle.locked, run: async (say) => {
                const { body } = buildArtRequest({ ...s.gameStyle, angle: 'tilted' }, 'props', words, { palette: palettePng(s.gameStyle.palette) }, Math.floor(Math.random() * 1e9));
                return makePictures('/v1/generate-image-pixflux', { ...body, view: 'side' }, (n) => say(`Making, ${n} seconds`));
              },
            }]}
            onKeep={(assetId) => set({ heldPicture: { gripX: 0.5, gripY: shield ? 0.5 : 0.8, angle: 0, ...held, assetId } })}
            kept={null}
          />
          {held && (
            <>
              <details><summary>Held in the wrong spot?</summary>
              <div className="fields three">
                {([['gripX', 'Hand, across (%)'], ['gripY', 'Hand, down (%)']] as const).map(([k, label]) => <NumberField key={k} label={label} max={100} value={Math.round(held[k] * 100)} onCommit={(v) => set({ heldPicture: { ...held, [k]: v / 100 } })} />)}
                <NumberField label="Turn (degrees)" min={-180} max={180} value={held.angle} onCommit={(angle) => set({ heldPicture: { ...held, angle } })} />
              </div>
              </details>
              <div className="row"><button className="wb-btn" onClick={() => set({ heldPicture: undefined })}>Go back to the simple drawing</button></div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function Behaviour({ id, alone }: FormProps) {
  const s = useWorkbenchStore();
  const [p, select] = useSelected(s.aiProfiles, id);
  const uses = usesOf(s, 'aiProfiles', p.id);
  return (
    <div className={alone ? undefined : 'list-side'}>
      {!alone && <EntityList
        what="a behaviour"
        groups={[{ name: 'Behaviours', items: s.aiProfiles }]}
        selectedId={p.id}
        onSelect={select}
        adds={[{ label: '+ New', run: () => select(s.addAiProfile('New behaviour')) }]}
        onCopy={() => select(s.copyEntity('aiProfiles', p.id))}
      />}
      <section className="stack" key={p.id}>
        <TextField label="Name" needed value={p.name} onCommit={(name) => s.updateAiProfile(p.id, { name })} />
        <div className="fields">
          <NumberField label="Boldness (0 to 100)" max={100} value={p.aggression} onCommit={(aggression) => s.updateAiProfile(p.id, { aggression })} />
          <NumberField label="Heals friends below (% health)" max={100} value={p.healThresholdPct} onCommit={(healThresholdPct) => s.updateAiProfile(p.id, { healThresholdPct })} />
          <NumberField label="Guards an area (squares)" max={10} value={p.guardRadius} onCommit={(guardRadius) => s.updateAiProfile(p.id, { guardRadius })} />
          <NumberField label="Drawn to the leader (0 to 100)" max={100} value={p.leaderPull ?? 0} onCommit={(n) => s.updateAiProfile(p.id, { leaderPull: n || undefined })} />
          {p.guardRadius > 0 && <NumberField label="Stops guarding after friends lost" max={20} value={p.joinsAfter ?? 0} onCommit={(n) => s.updateAiProfile(p.id, { joinsAfter: n || undefined })} />}
        </div>
        <Pick label="Goes for" value={p.goesFor ?? ''} groups={[{ options: [{ value: '', label: 'Walks to the closest, hits the weakest' }, { value: 'weakest', label: 'The weakest' }, { value: 'healer', label: 'The healer' }, { value: 'closest', label: 'The closest' }, { value: 'toughest', label: 'The toughest' }, { value: 'leader', label: 'The leader' }] }]} onChange={(v) => s.updateAiProfile(p.id, { goesFor: (v || undefined) as typeof p.goesFor })} />
        <label className="check"><input type="checkbox" checked={Boolean(p.stays)} onChange={(e) => s.updateAiProfile(p.id, { stays: e.target.checked || undefined })} /> Never leaves its square</label>
        <Heading tip="Boldness is how far it will go after heroes. It always hits one it can already reach. Guarding means it waits until one comes this close. If it stops guarding after friends are lost, being hurt also sets it off; 0 means it always guards. Healing needs a healing spell. Drawn to the leader is how often it goes for the leader instead when the leader is within three squares.">Used by</Heading>
        <div className="steps">{uses.map((u) => <div key={u} className="wb-subcard">{u}</div>)}{!uses.length && <small>Nobody yet.</small>}</div>
        <DeleteButton what="behaviour" uses={uses} onDelete={() => s.removeEntity('aiProfiles', p.id)} />
      </section>
    </div>
  );
}
