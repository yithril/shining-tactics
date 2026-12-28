import { useState } from 'react';
import { carriesOf, gearOf } from '../../engine/carry';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { BattleMap, Carried, CharacterDef, ItemDef } from '../../schemas/gameSchemas';
import { itemIcon } from '../../game/menuIcons';
import { MenuIcon } from '../play/MenuIcon';
import { oneUndo } from './autosave';
import { Over } from './placeTools';
import { does, ITEM_KINDS, Items, Words } from './RulesEditor';
import { Pick, toOptions } from './ui';

type Has = { gear?: CharacterDef['gear']; carries?: Carried[] };
const HOW_HARD: Array<[Carried['steal'], string]> = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['never', "Can't be stolen"]];
const IN_SHORT: Record<Carried['steal'], string> = { easy: 'Easy to steal', normal: 'Can be stolen', hard: 'Hard to steal', never: "Can't be stolen" };

/** What a monster has on them. Used for one monster on a battle map, and for what its whole kind usually has. */
export function Belongings({ name, back, gear, carries, weapon, onChange }: { name: string; back: string; gear: Has['gear']; carries: Carried[]; weapon?: boolean; onChange: (p: Has) => void }) {
  const s = useWorkbenchStore();
  const [open, setOpen] = useState<{ at: number } | 'choose' | { making: string; as: 'weapon' | 'carried' } | null>(null);
  const holds = s.items.find((i) => i.id === gear?.weaponId);
  const make = (as: 'weapon' | 'carried') => {
    let id = '';
    oneUndo(
      () => { id = s.addItem('New item'); },
      () => onChange(as === 'weapon' ? { gear: { ...gear, weaponId: id } } : { carries: [...carries, { itemId: id, steal: 'normal' }] }),
    );
    setOpen({ making: id, as });
  };
  const at = open && typeof open === 'object' && 'at' in open ? open.at : -1;
  const thing = carries[at];
  const set = (p: Partial<Carried>) => onChange({ carries: carries.map((x, i) => (i === at ? { ...x, ...p } : x)) });
  return (
    <>
      {weapon && (
        <div className="stack tight">
          <Pick label="Holds" value={gear?.weaponId ?? ''} groups={[{ options: [{ value: '', label: 'Nothing' }, ...toOptions(s.items.filter((i) => i.kind === 'weapon'))] }, { options: [{ value: '+new', label: 'Make a new weapon…' }] }]} onChange={(v) => (v === '+new' ? make('weapon') : onChange({ gear: { ...gear, weaponId: v || undefined } }))} />
          {holds && <small>{does(holds.statBonus)}</small>}
        </div>
      )}
      <div className="stack tight" role="group" aria-label="Carries">
        <span className="wb-label">Carries</span>
        {carries.map((x, i) => {
          const item = s.items.find((y) => y.id === x.itemId);
          return (
            <button key={i} className="has" onClick={() => setOpen({ at: i })}>
              {item && <MenuIcon kind={itemIcon(item)} />}
              <span><strong>{item?.name ?? 'Missing: choose again'}</strong><small>{IN_SHORT[x.steal]}{x.drops && !item?.oneOfAKind ? ' · dropped when beaten' : ''}{item?.oneOfAKind ? ' · one of a kind' : ''}</small></span>
              <span aria-hidden="true">›</span>
            </button>
          );
        })}
        <button className="wb-btn" onClick={() => setOpen('choose')}>+ Something to carry</button>
      </div>
      {open === 'choose' && (
        <Over title={`What does ${name} carry?`} back={back} onClose={() => setOpen(null)}>
          <ItemPicker name={name} onPick={(itemId) => { onChange({ carries: [...carries, { itemId, steal: 'normal' }] }); setOpen(null); }} onNew={() => make('carried')} />
        </Over>
      )}
      {thing && (
        <Over title="Something they carry" back={back} onClose={() => setOpen(null)}>
          <CarriedThing name={name} thing={thing} onChange={set} onRemove={() => { onChange({ carries: carries.filter((_, i) => i !== at) }); setOpen(null); }} />
        </Over>
      )}
      {open && typeof open === 'object' && 'making' in open && (
        <Over title="Make something for them" back={back} onClose={() => setOpen(null)}>
          <div className="narrow"><Items id={open.making} alone done={{ label: `Give it to ${name}`, run: () => setOpen(null) }} /></div>
        </Over>
      )}
    </>
  );
}

function ItemPicker({ name, onPick, onNew }: { name: string; onPick: (id: string) => void; onNew: () => void }) {
  const items = useWorkbenchStore((s) => s.items);
  const [q, setQ] = useState('');
  const found = items.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="narrow">
      <h1>What does {name} carry?</h1>
      <div className="row">
        {items.length > 8 && <input className="wb-input" type="search" placeholder="Find by name" aria-label="Find by name" value={q} onChange={(e) => setQ(e.target.value)} />}
        <button className="wb-btn" onClick={onNew}>+ Make a new item</button>
      </div>
      {(Object.keys(ITEM_KINDS) as Array<ItemDef['kind']>).map((k) => {
        const of = found.filter((i) => i.kind === k);
        return of.length > 0 && (
          <section key={k} className="stack">
            <h2>{ITEM_KINDS[k]}</h2>
            <div className="has-grid">{of.map((i) => <button key={i.id} className="has" onClick={() => onPick(i.id)}><MenuIcon kind={itemIcon(i)} /><span><strong>{i.name}</strong><small>{i.oneOfAKind ? 'One of a kind' : k === 'story' ? 'For the story' : does(i.statBonus)}</small></span></button>)}</div>
          </section>
        );
      })}
      {!found.length && <span className="muted">Nothing by that name.</span>}
    </div>
  );
}

function CarriedThing({ name, thing, onChange, onRemove }: { name: string; thing: Carried; onChange: (p: Partial<Carried>) => void; onRemove: () => void }) {
  const s = useWorkbenchStore();
  const [editing, setEditing] = useState(false);
  const item = s.items.find((i) => i.id === thing.itemId);
  const words = HOW_HARD.map(([, w]) => w);
  const [GONE, DROPS] = ["It's gone", 'They drop it when beaten'];
  return (
    <div className="narrow">
      <div className="has-head">{item && <MenuIcon kind={itemIcon(item)} />}<div><h1>{item?.name ?? 'This item was deleted'}</h1><span className="muted">{name} carries it</span></div>{item && <button className="wb-btn" onClick={() => setEditing(true)}>Change the item</button>}</div>
      <section className="stack">
        <h2>How hard is it to steal?</h2>
        <Words label="How hard is it to steal?" of={words} now={HOW_HARD.find(([k]) => k === thing.steal)![1]} onPick={(w) => onChange({ steal: HOW_HARD.find(([, x]) => x === w)![0] })} />
      </section>
      {item?.oneOfAKind ? (
        <p className="notice calm">{thing.steal === 'never' ? 'They drop it when beaten.' : 'If nobody steals it, they drop it when beaten.'} The player can't miss it for good.</p>
      ) : (
        <section className="stack">
          <h2>{thing.steal === 'never' ? 'When they are beaten' : 'If nobody steals it'}</h2>
          <Words label="If nobody steals it" of={[GONE, DROPS]} now={thing.drops ? DROPS : GONE} onPick={(w) => onChange({ drops: w === DROPS || undefined })} />
          {thing.steal === 'never' && !thing.drops && <small>Then the player never gets it.</small>}
        </section>
      )}
      <div><button className="wb-btn wb-btn-danger" onClick={onRemove}>Take it away</button></div>
      {editing && item && <Over title={item.name} back={`what ${name} carries`} onClose={() => setEditing(false)}><div className="narrow"><Items id={item.id} alone done={{ label: 'Done', run: () => setEditing(false) }} /></div></Over>}
    </div>
  );
}

/** What this one monster has in this battle, and a way to give the same to all of its kind. */
export function FoeBelongings({ foe, c, back, onChange }: { foe: BattleMap['placements'][number]; c: CharacterDef; back: string; onChange: (p: Partial<BattleMap['placements'][number]>) => void }) {
  const s = useWorkbenchStore();
  const [gear, carries] = [gearOf(c, foe), carriesOf(c, foe)];
  const own = Boolean(foe.gear || foe.carries);
  return (
    <>
      <Belongings name={c.name} back={back} gear={gear} carries={carries} weapon onChange={onChange} />
      {own && (
        <div className="notice calm">
          <span>Only this one. Others keep their usual things.</span>
          <div className="row">
            <button className="wb-btn" title="Any that you gave something else keep it." onClick={() => oneUndo(() => s.updateCharacter(c.id, { gear, carries: carries.length ? carries : undefined }), () => onChange({ gear: undefined, carries: undefined }))}>Give this to every {c.name}</button>
            <button className="wb-btn plain" onClick={() => onChange({ gear: undefined, carries: undefined })}>Back to the usual</button>
          </div>
        </div>
      )}
    </>
  );
}
