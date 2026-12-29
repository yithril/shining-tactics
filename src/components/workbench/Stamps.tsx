import { useState } from 'react';
import { lift, type Box } from '../../engine/stamps';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { Stamp } from '../../schemas/gameSchemas';
import { MapGrid } from './MapGrid';
import { DeleteButton, TextField } from './ui';

/** The part of a stamp that still fits, ready to draw. */
export const cutStamp = (s: Pick<Stamp, 'ground' | 'tops' | 'roofs'>, cols: number, rows: number) => {
  const cut = (list: readonly string[]) => list.slice(0, rows).map((line) => line.slice(0, cols));
  return { rows: cut(s.ground), tops: cut(s.tops), roofs: s.roofs && cut(s.roofs) };
};
const SHOWN = 16;

/** Houses and other pieces of map to place whole, and saving a new one. */
export function Stamps({ chosen, onChoose, lifting, onLift, from }: {
  chosen?: string;
  onChoose: (id: string) => void;
  lifting: Box | 'ready' | null;
  onLift: (b: 'ready' | null) => void;
  from: { ground: string[]; tops: string[]; roofs?: string[] };
}) {
  const s = useWorkbenchStore();
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  if (lifting === 'ready') {
    return <div className="stack"><h2>New stamp</h2><p>Drag a box around it on the map.</p><div><button className="wb-btn plain" onClick={() => onLift(null)}>Cancel</button></div></div>;
  }
  if (lifting) {
    const piece = lift(from, lifting);
    const keep = () => { onChoose(s.addStamp({ name: name.trim() || 'New stamp', ...piece })); setName(''); };
    return (
      <form className="stack" onSubmit={(e) => { e.preventDefault(); keep(); }}>
        <h2>New stamp</h2>
        <div className="stamp-list"><Small stamp={piece} /></div>
        <label className="wb-label">What is it?<input className="wb-input" value={name} placeholder="Blue house" onChange={(e) => setName(e.target.value)} /></label>
        <div className="row"><button className="wb-btn wb-btn-primary">Save it</button><button type="button" className="wb-btn plain" onClick={() => onLift(null)}>Cancel</button></div>
        <small>Not quite right? Drag the box again.</small>
      </form>
    );
  }
  const found = s.stamps.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()));
  const now = s.stamps.find((x) => x.id === chosen);
  return (
    <div className="stack">
      <button className="wb-btn wb-btn-primary" onClick={() => onLift('ready')}>+ Save a new stamp</button>
      {s.stamps.length > 6 && <input className="wb-input" type="search" placeholder="Find a stamp" aria-label="Find a stamp" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="stamp-list">
        {found.slice(0, SHOWN).map((x) => <button key={x.id} aria-pressed={x.id === chosen} onClick={() => onChoose(x.id)}><Small stamp={x} /><span>{x.name}</span></button>)}
      </div>
      {found.length > SHOWN && <span className="muted">{found.length - SHOWN} more. Type a name to find them.</span>}
      {!found.length && <span className="muted">{s.stamps.length ? 'No stamp by that name.' : 'No stamps yet.'}</span>}
      {now && (
        <>
          <p className="muted">Click the map to place {now.name}.</p>
          {now.roofs && <Inside stamp={now} />}
          <details key={now.id}><summary>Rename or delete</summary><div className="stack"><TextField label="Name" needed value={now.name} onCommit={(to) => s.updateStamp(now.id, { name: to })} /><DeleteButton what="stamp" uses={[]} onDelete={() => s.removeStamp(now.id)} /></div></details>
        </>
      )}
    </div>
  );
}

/** A house with its roof off. */
function Inside({ stamp }: { stamp: Stamp }) {
  return <MapGrid rows={stamp.ground} tops={stamp.tops} roofs={stamp.roofs} lifted />;
}

function Small({ stamp }: { stamp: Pick<Stamp, 'ground' | 'tops' | 'roofs'> }) {
  const [w, h] = [stamp.ground[0].length, stamp.ground.length];
  const one = Math.min(96 / w, 72 / h);
  return <span className="thumb"><span style={{ width: one * w }}><MapGrid rows={stamp.ground} tops={stamp.tops} roofs={stamp.roofs} /></span></span>;
}
