import { useState } from 'react';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { go } from './routes';
import { Pick } from './ui';

/** Every map, by act, the way they come in the story. */
export function MapTree({ id }: { id: string }) {
  const s = useWorkbenchStore();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const all = [...s.townMaps.map((m) => ({ id: m.id, name: m.name, kind: m.kind === 'hq' ? 'HQ' : 'Town' })), ...s.battleMaps.map((m) => ({ id: m.id, name: m.name, kind: 'Battle' }))];
  const left = new Set(all.map((m) => m.id));
  const groups = s.campaign.acts.map((a) => ({
    name: a.name,
    maps: a.nodes.flatMap((n) => { const m = all.find((x) => x.id === n.refId); return m && left.delete(m.id) ? [m] : []; }),
  }));
  groups.push({ name: 'Not in the story yet', maps: all.filter((m) => left.has(m.id)) });
  const fits = (name: string) => name.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <nav className="map-tree" aria-label="Maps">
      <div className="tree-list">
        {all.length > 12 && <input className="wb-input" type="search" placeholder="Find a map" aria-label="Find a map" value={q} onChange={(e) => setQ(e.target.value)} />}
        {groups.map((g) => {
          const maps = g.maps.filter((m) => fits(m.name));
          return maps.length ? (
            <details key={g.name} open>
              <summary>{g.name}</summary>
              {maps.map((m) => <button key={m.id} aria-current={m.id === id ? 'page' : undefined} onClick={() => go(`place/${m.id}`)}><span>{m.name}</span><small>{m.kind}</small></button>)}
            </details>
          ) : null;
        })}
        {fits(s.worldMap.name) && <button aria-current={s.worldMap.id === id ? 'page' : undefined} onClick={() => go(`place/${s.worldMap.id}`)}><span>{s.worldMap.name}</span><small>World</small></button>}
      </div>
      <div className="tree-pick">
        <Pick label="Map" value={id} groups={[...groups.map((g) => ({ name: g.name, options: g.maps.map((m) => ({ value: m.id, label: m.name })) })), { options: [{ value: s.worldMap.id, label: s.worldMap.name }] }]} onChange={(v) => go(`place/${v}`)} />
      </div>
      {adding ? (
        <div className="stack">
          <button className="wb-btn" onClick={() => go(`place/${s.addTownMap('New town', 'town')}`)}>A town</button>
          <button className="wb-btn" onClick={() => go(`place/${s.addBattleMap('New battle')}`)}>A battle</button>
          <button className="wb-btn plain" onClick={() => setAdding(false)}>Cancel</button>
        </div>
      ) : <button className="wb-btn" onClick={() => setAdding(true)}>+ New map</button>}
    </nav>
  );
}
