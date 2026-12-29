import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { walkSheet } from '../../engine/looks';
import type { AssetManifestEntry } from '../../schemas/gameSchemas';
import { isWorkingPicture } from './artTools';
import { oneUndo } from './autosave';

const SLOT_NAMES: Record<string, string> = { face: 'portrait', front: 'body, front', back: 'body, back', map: 'map pictures', battle: 'battle poses', thrust: 'thrusting', throw: 'throwing', shoot: 'shooting', bare: 'bare hands', held: 'in the hand', fight: 'fight background' };
/** A readable name for a picture. */
export const artName = (id: string) => {
  const set = /^set__(.+)__([a-z]+)_/.exec(id);
  return set ? `${set[1].replace(/_+/g, ' ')}: ${SLOT_NAMES[set[2]] ?? set[2]}` : id.replace(/_/g, ' ');
};

/** A small version of a picture. A sheet shows just its first standing picture. */
export function AssetThumb({ asset }: { asset: AssetManifestEntry }) {
  const src = `${asset.file}?t=${encodeURIComponent(asset.createdAt)}`;
  const [cols, rows, at] = asset.width * 2 === asset.height * 7 ? [7, 2, 0] : asset.width === asset.height * 4 ? [4, 1, 0] : [walkSheet(asset.width, asset.height) ? 3 : 1, walkSheet(asset.width, asset.height)?.rows ?? 1, 1];
  if (cols === 1) return <img className="wb-pixel" src={src} alt="" />;
  return <i className="wb-pixel sheet-thumb" style={{ backgroundImage: `url("${src}")`, backgroundSize: `${cols * 100}% ${rows * 100}%`, backgroundPosition: `${(at / (cols - 1)) * 100}% 0` }} />;
}

/** A "?" that explains something on hover, focus or tap. */
export function Tip({ children }: { children: ReactNode }) {
  const [at, setAt] = useState<{ x: number; y: number; up: boolean } | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const id = useId();
  const show = () => {
    const box = button.current?.getBoundingClientRect();
    if (!box) return;
    const up = box.bottom + 140 > window.innerHeight;
    setAt({ x: Math.max(172, Math.min(window.innerWidth - 172, box.left + box.width / 2)), y: up ? box.top - 8 : box.bottom + 8, up });
  };
  useEffect(() => {
    if (!at) return;
    const hide = () => setAt(null);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [at]);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="tip"
        aria-label="Help"
        aria-describedby={at ? id : undefined}
        onPointerEnter={show}
        onPointerLeave={() => setAt(null)}
        onFocus={show}
        onBlur={() => setAt(null)}
        onClick={(e) => { e.preventDefault(); show(); }}
      >
        ?
      </button>
      {at && createPortal(
        <div id={id} role="tooltip" className="tip-box" style={{ left: at.x, top: at.y, transform: `translate(-50%, ${at.up ? '-100%' : '0'})` }}>{children}</div>,
        document.body,
      )}
    </>
  );
}

export function Heading({ children, tip }: { children: ReactNode; tip?: ReactNode }) {
  return <h3 className="heading">{children}{tip && <Tip>{tip}</Tip>}</h3>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: {
  tabs: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="row" role="group">
      {tabs.map((t) => (
        <button key={t.id} className={`wb-btn ${t.id === value ? 'wb-btn-gold' : ''}`} aria-pressed={t.id === value} onClick={() => onChange(t.id)}>{t.label}</button>
      ))}
    </div>
  );
}

/** Typing is kept here until you leave the box, so one edit is one undo. */
export function TextField({ label, value, onCommit, onDraft, multiline, placeholder, title, needed, aria }: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  onDraft?: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
  /** Shows it as the heading of the page. */
  title?: boolean;
  /** Its name for screen readers, when no label is shown. */
  aria?: string;
  /** May not be left empty. */
  needed?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value && (draft.trim() || !(needed || title))) onCommit(draft);
    setDraft(null);
  };
  const props = {
    className: 'wb-input',
    value: draft ?? value,
    placeholder,
    'aria-label': aria,
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      onDraft?.(e.target.value);
    },
    onBlur: commit,
  };
  if (title) return <h1 className="title-field"><input {...props} aria-label={label} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></h1>;
  return (
    <label className="wb-label">
      {label}
      {multiline
        ? <textarea rows={label ? 3 : 2} {...props} />
        : <input {...props} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} />}
    </label>
  );
}

export function NumberField({ label, value, onCommit, min = 0, max = 9999, step = 1 }: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const n = Math.max(min, Math.min(max, Math.round((Number(draft) || 0) / step) * step));
    if (draft !== null && n !== value) onCommit(n);
    setDraft(null);
  };
  return (
    <label className="wb-label">
      {label}
      <input
        className="wb-input"
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
      />
    </label>
  );
}

export interface OptionGroup {
  name?: string;
  options: Array<{ value: string; label: string }>;
}

export const toOptions = (list: ReadonlyArray<{ id: string; name: string }>) => list.map((x) => ({ value: x.id, label: x.name }));

export function Pick({ label, aria, value, groups, onChange }: {
  /** Its name when no label is shown. */
  aria?: string;
  label: string;
  value: string;
  groups: OptionGroup[] | OptionGroup['options'];
  onChange: (v: string) => void;
}) {
  const all: OptionGroup[] = groups.length && 'options' in groups[0] ? (groups as OptionGroup[]) : [{ options: groups as OptionGroup['options'] }];
  const known = all.some((g) => g.options.some((o) => o.value === value));
  return (
    <label className="wb-label">
      {label}
      <select className="wb-select" aria-label={aria} value={value} onChange={(e) => onChange(e.target.value)}>
        {!known && <option value={value}>{value ? 'Missing: choose again' : 'Choose'}</option>}
        {all.filter((g) => g.options.length).map((g, i) => {
          const options = g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>);
          return g.name ? <optgroup key={g.name} label={g.name}>{options}</optgroup> : <FragmentGroup key={i}>{options}</FragmentGroup>;
        })}
      </select>
    </label>
  );
}
const FragmentGroup = ({ children }: { children: ReactNode }) => <>{children}</>;

/** Chooses a story moment, or makes a new one on the spot. */
export function MomentPick({ label, aria, value, none = 'Always', onChange }: {
  aria?: string;
  label: string;
  value: string | undefined;
  /** Words for "no moment needed". Pass null when one must be chosen. */
  none?: string | null;
  onChange: (flag: string | undefined) => void;
}) {
  const flags = useWorkbenchStore((s) => s.storyFlags);
  const addStoryFlag = useWorkbenchStore((s) => s.addStoryFlag);
  const battles = useWorkbenchStore((s) => s.battleMaps);
  const updateBattleMap = useWorkbenchStore((s) => s.updateBattleMap);
  const [naming, setNaming] = useState<string | null>(null);
  const wins = new Set(battles.map((b) => b.winFlag));
  /** Winning a battle is only remembered once something asks about it. */
  const won = (id: string) => {
    let flag = '';
    oneUndo(() => { flag = addStoryFlag(`${battles.find((b) => b.id === id)!.name} won`); }, () => updateBattleMap(id, { winFlag: flag }), () => onChange(flag));
  };
  if (naming !== null) {
    const make = () => {
      if (naming.trim()) onChange(addStoryFlag(naming.trim()));
      setNaming(null);
    };
    return (
      <label className="wb-label">
        New story moment
        <span className="row">
          <input className="wb-input" style={{ flex: 1 }} autoFocus placeholder="Met the mermaid" value={naming} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') make(); if (e.key === 'Escape') setNaming(null); }} />
          <button className="wb-btn wb-btn-primary" onClick={make}>Add</button>
        </span>
      </label>
    );
  }
  return (
    <Pick
      label={label}
      aria={aria}
      value={value ?? ''}
      groups={[
        { options: none === null ? [] : [{ value: '', label: none }] },
        { name: none === null ? 'Story moments' : 'After this has happened', options: flags.filter((f) => !wins.has(f.id)).map((f) => ({ value: f.id, label: f.label })) },
        { name: 'Battles', options: [...flags.filter((f) => wins.has(f.id)).map((f) => ({ value: f.id, label: f.label })), ...battles.filter((b) => !b.winFlag).map((b) => ({ value: `+win:${b.id}`, label: `${b.name} won` }))] },
        { options: [{ value: '+new', label: 'New story moment…' }] },
      ]}
      onChange={(v) => (v === '+new' ? setNaming('') : v.startsWith('+win:') ? won(v.slice(5)) : onChange(v || undefined))}
    />
  );
}

export interface ListGroup {
  name: string;
  items: Array<{ id: string; name: string; note?: string; warn?: boolean; picture?: ReactNode }>;
}

/** The one list used everywhere: search, folding groups, add and copy. */
export function EntityList({ what, groups, selectedId, onSelect, adds, onCopy }: {
  what: string;
  groups: ListGroup[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  adds?: Array<{ label: string; run: () => void }>;
  onCopy?: () => void;
}) {
  const [q, setQ] = useState('');
  const found = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase())) }))
    .filter((g) => g.items.length);
  return (
    <aside className="wb-panel entity-list">
      <input className="wb-input" type="search" placeholder={`Find ${what}`} aria-label={`Find ${what}`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="entity-scroll">
        {found.map((g) => (
          <details key={g.name} open>
            <summary>{g.name} ({g.items.length})</summary>
            {g.items.map((i) => (
              <button key={i.id} className="entity" aria-current={i.id === selectedId} onClick={() => onSelect(i.id)}>
                {i.picture}<span>{i.name}</span>{i.warn ? <span className="wb-badge wb-badge-draft">Check</span> : i.note && <small>{i.note}</small>}
              </button>
            ))}
          </details>
        ))}
        {!found.length && <small>Nothing matches.</small>}
      </div>
      <div className="row">
        {adds?.map((a) => <button key={a.label} className="wb-btn wb-btn-primary" onClick={() => { setQ(''); a.run(); }}>{a.label}</button>)}
        {onCopy && <button className="wb-btn" onClick={onCopy}>Copy this</button>}
      </div>
    </aside>
  );
}

/** Deletes only when nothing needs it, and says what does. */
export function DeleteButton({ uses, onDelete, what }: { uses: string[]; onDelete: () => void; what: string }) {
  return (
    <span className="row">
      <button className="wb-btn wb-btn-danger" disabled={uses.length > 0} onClick={onDelete}>Delete {what}</button>
      {uses.length > 0 && <Tip>Still used here: {uses.slice(0, 6).join('; ')}{uses.length > 6 ? ' and more' : ''}.</Tip>}
    </span>
  );
}

export function PicturePick({ label, kinds, value, onChange }: {
  label: string;
  kinds: Array<AssetManifestEntry['category']>;
  value: string | undefined;
  onChange: (id: string | undefined) => void;
}) {
  const assets = useWorkbenchStore((s) => s.approvedAssets).filter((a) => kinds.includes(a.category) && (!isWorkingPicture(a.id) || a.id === value));
  const chosen = assets.find((a) => a.id === value);
  const box = useRef<HTMLDetailsElement | null>(null);
  const choose = (id: string | undefined) => {
    onChange(id);
    if (box.current) box.current.open = false;
  };
  return (
    <div className="wb-label">
      {label}
      <details className="picture-pick" ref={box}>
        <summary className="wb-btn">{chosen ? <AssetThumb asset={chosen} /> : null}{chosen ? 'Change' : value ? 'Missing: choose again' : 'Choose'}</summary>
        <div className="picture-grid">
          <button className="wb-btn" aria-pressed={!value} onClick={() => choose(undefined)}>None</button>
          {assets.map((a) => (
            <button key={a.id} className="wb-btn" aria-pressed={a.id === value} title={artName(a.id)} aria-label={artName(a.id)} onClick={() => choose(a.id)}>
              <AssetThumb asset={a} />
            </button>
          ))}
          {!assets.length && <small>Pictures you keep in the Library show up here.</small>}
        </div>
      </details>
    </div>
  );
}
