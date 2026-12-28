import { useState } from 'react';
import { resolveClassTitle } from '../../engine/disciplines';
import { usesOf } from '../../engine/uses';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { CharacterDef, Palette, Promotion } from '../../schemas/gameSchemas';
import { respectLock, respectPromotionLock } from '../../engine/pictureLock';
import { lookOf, weaponOf } from '../../engine/looks';
import { BattlePicture, MapPicture } from '../Figure';
import { HeroPictures } from './HeroPictures';
import { DeleteButton, EntityList, Heading, NumberField, Pick, PicturePick, Tabs, TextField, Tip, toOptions } from './ui';

type Tab = 'basics' | 'pictures' | 'class' | 'promotions' | 'gear' | 'joining';

export const STAT_NAMES = { hp: 'Health', mp: 'Magic', att: 'Attack', def: 'Defense', agi: 'Speed', mov: 'Move' } as const;
export const MOVEMENT = [
  { value: 'foot', label: 'On foot' }, { value: 'mounted', label: 'Mounted' },
  { value: 'flyer', label: 'Flying' }, { value: 'aquatic', label: 'Swimming' },
];

export function CharacterEditor({ selectedId, onSelect }: { selectedId: string | null; onSelect: (id: string) => void }) {
  const s = useWorkbenchStore();
  const [tab, setTab] = useState<Tab>('basics');
  const c = s.characters.find((x) => x.id === selectedId) ?? s.characters[0];
  const foe = c.faction === 'enemy';
  const add = (name: string, faction: CharacterDef['faction']) => {
    onSelect(s.addCharacter(name, faction));
    setTab('basics');
  };
  const set = (patch: Partial<CharacterDef>) => {
    // Read it fresh: pictures can arrive long after the button was pressed.
    const now = useWorkbenchStore.getState().characters.find((x) => x.id === c.id);
    if (now) s.updateCharacter(c.id, respectLock(now, patch));
  };
  const shownTab: Tab = foe && (tab === 'joining' || tab === 'promotions') ? 'basics' : tab;
  const dot = (x: CharacterDef) => <MapPicture look={lookOf(x)} assets={s.approvedAssets} size={26} still />;
  const group = (name: string, test: (x: CharacterDef) => boolean) => ({ name, items: s.characters.filter(test).map((x) => ({ id: x.id, name: x.name, picture: dot(x) })) });
  const gear = (kind: 'weapon' | 'shield') => [{ options: [{ value: '', label: 'Nothing' }, ...toOptions(s.items.filter((i) => i.kind === kind))] }];
  const learned = c.disciplines
    .flatMap((d) => s.disciplines.find((x) => x.id === d)?.unlocks ?? [])
    .sort((a, b) => a.level - b.level);

  return (
    <main className="list-side">
      <EntityList
        what="a character"
        groups={[
          group('In the Force', (x) => x.faction === 'player' && (x.isLeader || x.joins === 'start')),
          group('Can join later', (x) => x.faction === 'player' && !x.isLeader && x.joins !== 'start'),
          group('Enemies', (x) => x.faction === 'enemy'),
        ]}
        selectedId={c.id}
        onSelect={onSelect}
        adds={[{ label: 'Add hero', run: () => add('New hero', 'player') }, { label: 'Add enemy', run: () => add('New enemy', 'enemy') }]}
        onCopy={() => {
          const id = s.copyEntity('characters', c.id);
          // A copy is for making someone new, so its pictures start open.
          s.updateCharacter(id, { picturesLocked: undefined });
          onSelect(id);
        }}
      />
      <section className="wb-panel stack" key={c.id}>
        <div className="row">
          <h2>{c.name}</h2>
          <span className="wb-badge">Level {c.level} {resolveClassTitle(c.disciplines, s.comboTitles)}</span>
        </div>
        <Tabs
          tabs={[
            { id: 'basics', label: 'Basics' }, { id: 'pictures', label: 'Pictures' }, { id: 'class', label: 'Classes' },
            ...(foe ? [] : [{ id: 'promotions' as const, label: 'Promotions' }]),
            { id: 'gear', label: foe ? 'Weapon and behaviour' : 'Gear' },
            ...(foe ? [] : [{ id: 'joining' as const, label: 'Joining' }]),
          ]}
          value={shownTab}
          onChange={setTab}
        />
        {shownTab === 'pictures' && <HeroPictures key={c.id} c={c} onChange={set} />}
        {shownTab === 'promotions' && <Promotions c={c} set={set} />}
        {shownTab === 'basics' && (
          <>
            <div className="fields">
              <TextField label="Name" value={c.name} onCommit={(name) => set({ name })} />
              <fieldset disabled={c.picturesLocked}><PicturePick label="On the map" kinds={['characters']} value={c.assetId} onChange={(assetId) => set({ assetId })} /></fieldset>
              <fieldset disabled={c.picturesLocked}><PicturePick label="Face when talking" kinds={['portraits']} value={c.portraitAssetId} onChange={(portraitAssetId) => set({ portraitAssetId })} /></fieldset>
            </div>
            <div className="fields three">
              <NumberField label="Level" min={1} max={99} value={c.level} onCommit={(level) => set({ level })} />
              {(Object.keys(STAT_NAMES) as Array<keyof typeof STAT_NAMES>).map((k) => (
                <NumberField key={k} label={STAT_NAMES[k]} min={k === 'hp' || k === 'mov' ? 1 : 0} max={999} value={c.stats[k]} onCommit={(v) => set({ stats: { ...c.stats, [k]: v } })} />
              ))}
              {foe && <NumberField label="Gold when beaten" max={9999} value={c.gold ?? c.level * 10} onCommit={(gold) => set({ gold })} />}
              <NumberField label="Hits from (squares)" min={1} max={9} value={c.weaponRange[0]} onCommit={(v) => set({ weaponRange: [v, Math.max(v, c.weaponRange[1])] })} />
              <NumberField label="Hits up to (squares)" min={1} max={9} value={c.weaponRange[1]} onCommit={(v) => set({ weaponRange: [Math.min(v, c.weaponRange[0]), v] })} />
            </div>
            <Pick label="Moves" value={c.movementClass} groups={MOVEMENT} onChange={(v) => set({ movementClass: v as CharacterDef['movementClass'] })} />
            <fieldset disabled={c.picturesLocked}><Colours value={c.spritePalette} onChange={(spritePalette) => set({ spritePalette })} tip="Read from the full body when you make one. Promotions swap these for new ones, so they should match what the pictures really use." /></fieldset>
            <DeleteButton what={foe ? 'enemy' : 'hero'} uses={[...(c.picturesLocked ? ['their pictures are locked'] : []), ...(c.isLeader && !foe ? ['the leader of the Force'] : []), ...usesOf(s, 'characters', c.id)]} onDelete={() => { s.removeEntity('characters', c.id); onSelect(s.characters.find((x) => x.id !== c.id)!.id); }} />
          </>
        )}
        {shownTab === 'class' && (
          <>
            <Heading tip={foe ? 'Pick one to three. Together they decide the class name and the spells.' : 'You choose two. The player adds a third when they are promoted.'}>Classes</Heading>
            <div className="row">
              {s.disciplines.map((d) => (
                <button key={d.id} className={`wb-btn ${c.disciplines.includes(d.id) ? 'wb-btn-gold' : ''}`} aria-pressed={c.disciplines.includes(d.id)} disabled={!c.disciplines.includes(d.id) && c.disciplines.length >= (foe ? 3 : 2)} onClick={() => s.toggleCharacterDiscipline(c.id, d.id)}>{d.name}</button>
              ))}
            </div>
            <Heading tip="These come from the classes. Change them in Set the rules, Classes.">Learns as they level up</Heading>
            <div className="steps">
              {learned.map((u, i) => <div key={i} className="wb-subcard between"><span>{s.skills.find((k) => k.id === u.skillId)?.name}</span><small>Level {u.level}</small></div>)}
              {!learned.length && <small>Nothing yet.</small>}
            </div>
          </>
        )}
        {shownTab === 'gear' && (foe ? (
          <>
            <Pick label="Holding" value={c.gear?.weaponId ?? ''} groups={gear('weapon')} onChange={(v) => set({ gear: { ...c.gear, weaponId: v || undefined } })} />
            <Pick label="How it acts" value={c.aiProfile ?? 'aggressive'} groups={toOptions(s.aiProfiles)} onChange={(aiProfile) => set({ aiProfile })} />
            <label className="check"><input type="checkbox" checked={c.isBoss} onChange={(e) => set({ isBoss: e.target.checked })} /> Boss (plays the boss music)</label>
          </>
        ) : (
          <>
            <Heading tip="What they bring when they join. After that the player manages it.">Starting gear</Heading>
            <div className="fields">
              <Pick label="Weapon" value={c.gear?.weaponId ?? ''} groups={gear('weapon')} onChange={(v) => set({ gear: { ...c.gear, weaponId: v || undefined } })} />
              <Pick label="Shield" value={c.gear?.shieldId ?? ''} groups={gear('shield')} onChange={(v) => set({ gear: { ...c.gear, shieldId: v || undefined } })} />
            </div>
          </>
        ))}
        {shownTab === 'joining' && !foe && (c.isLeader ? <small>The leader is always in the Force.</small> : (
          <>
            <Pick
              label="How they join"
              value={c.joins ?? 'ask'}
              groups={[{ value: 'start', label: 'In the Force from the start' }, { value: 'ask', label: 'The player asks them at HQ' }, { value: 'scene', label: 'A scene says so' }]}
              onChange={(v) => set({ joins: v as CharacterDef['joins'] })}
            />
            {c.joins === 'scene' && <small>Use the step "Joins Force" in any scene.</small>}
            {c.joins !== 'start' && c.joins !== 'scene' && (
              <div className="fields">
                <NumberField label="Friendship needed (0 to 5)" max={5} value={c.minBond ?? 0} onCommit={(minBond) => set({ minBond })} />
                <NumberField label="Friendship at first (0 to 5)" max={5} value={c.startBond ?? 0} onCommit={(startBond) => set({ startBond })} />
              </div>
            )}
            <Pick label="Will not join together with" value={c.rivalId ?? ''} groups={[{ options: [{ value: '', label: 'Nobody' }, ...toOptions(s.characters.filter((x) => x.faction === 'player' && x.id !== c.id))] }]} onChange={(v) => set({ rivalId: v || undefined })} />
            <TextField label="What they say at HQ" multiline value={c.quote ?? ''} onCommit={(quote) => set({ quote })} />
          </>
        ))}
      </section>
    </main>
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

/** The three things the player may choose from. */
function Promotions({ c, set }: { c: CharacterDef; set: (patch: Partial<CharacterDef>) => void }) {
  const s = useWorkbenchStore();
  const list = c.promotions ?? [];
  const free = s.disciplines.filter((d) => !c.disciplines.includes(d.id) && !list.some((p) => p.disciplineId === d.id));
  const change = (i: number, patch: Partial<Promotion>) => set({ promotions: list.map((p, n) => (n === i ? { ...p, ...respectPromotionLock(p, patch) } : p)) });
  const weapon = weaponOf(s.items.find((i) => i.id === c.gear?.weaponId), s.items.find((i) => i.id === c.gear?.shieldId));
  return (
    <>
      <Heading tip={`At level ${s.settings.promoteLevel} the player picks one of these, once. It adds a class and changes how they look. Change the level in Set the rules, Pace and levels.`}>Promotions ({list.length} of 3)</Heading>
      {list.map((p, i) => (
        <section key={p.disciplineId} className="maker" aria-label={`Promotion ${i + 1}`}>
          <div className="shown"><MapPicture look={lookOf(c, p)} assets={s.approvedAssets} size={80} /><BattlePicture look={lookOf(c, p)} assets={s.approvedAssets} weapon={weapon} hero size={144} /></div>
          <div className="fields three">
            <TextField label="Becomes" value={p.name} placeholder={resolveClassTitle([...c.disciplines, p.disciplineId], s.comboTitles)} onCommit={(name) => change(i, { name: name.trim() })} />
            <Pick label="Adds" value={p.disciplineId} groups={toOptions(s.disciplines.filter((d) => d.id === p.disciplineId || (!p.picturesLocked && free.includes(d))))} onChange={(disciplineId) => change(i, { disciplineId })} />
            <Pick label="Look" value={p.look} groups={p.picturesLocked ? [{ value: p.look, label: 'Locked' }] : [{ value: 'colors', label: 'New colors' }, { value: 'extra', label: 'New colors and one extra' }, { value: 'new', label: 'A whole new look' }]} onChange={(v) => change(i, { look: v as Promotion['look'] })} />
          </div>
          <fieldset disabled={p.picturesLocked}><Colours value={p.palette} onChange={(palette) => change(i, { palette })} tip="Swaps the hero's own colors for these, with no new pictures." /></fieldset>
          {p.look !== 'colors' && <details><summary>Pictures for this promotion</summary><HeroPictures key={`${c.id}_${p.disciplineId}`} c={c} promotion={p} onChange={({ spritePalette: _same, ...patch }) => change(i, patch)} /></details>}
          <div className="row"><button className="wb-btn wb-btn-danger" disabled={p.picturesLocked} onClick={() => set({ promotions: list.filter((_, n) => n !== i) })}>Remove</button></div>
        </section>
      ))}
      {!list.length && <small>Without any, this hero cannot be promoted.</small>}
      <div className="row">
        <button className="wb-btn wb-btn-primary" disabled={list.length >= 3 || !free.length} onClick={() => set({ promotions: [...list, { disciplineId: free[0].id, name: '', look: 'colors', palette: { ...c.spritePalette, ...NEW_COLOURS[list.length] } }] })}>Add a choice</button>
        {list.length < 3 && !free.length && <Tip>Make another class first, in Set the rules.</Tip>}
      </div>
    </>
  );
}
/** Something clearly different to start from. */
const NEW_COLOURS: Array<Partial<Palette>> = [{ primary: '#e8e2cf', accent: '#ffc93c' }, { primary: '#51307f', accent: '#c05bff' }, { primary: '#2f7a45', accent: '#d9c08a' }];
