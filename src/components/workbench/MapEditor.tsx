import { useRef, useState } from 'react';
import { battleProblems } from '../../engine/force';
import { makeUniqueId } from '../../engine/idRegistry';
import { usesOf } from '../../engine/uses';
import { useWorkbenchStore, type WorkbenchStore } from '../../store/workbenchStore';
import type { MapPortal, StoryLink, TownThing } from '../../schemas/gameSchemas';
import { LinkCard, LinksPanel, mapGroups } from './SceneSteps';
import { MapGrid, SquarePick, ThingIcon, useTilePictures, type MapMark } from './MapGrid';
import { DeleteButton, EntityList, Heading, MomentPick, NumberField, Pick, PicturePick, Tabs, TextField, Tip, toOptions, type ListGroup } from './ui';

type MapKind = 'battle' | 'town' | 'world';
type Tab = 'ground' | 'units' | 'things' | 'doors' | 'links' | 'win';

const TABS: Record<MapKind, Array<{ id: Tab; label: string }>> = {
  battle: [{ id: 'ground', label: '1 Terrain' }, { id: 'units', label: '2 Units' }, { id: 'links', label: '3 Events' }, { id: 'win', label: '4 Win and lose' }],
  town: [{ id: 'ground', label: '1 Ground' }, { id: 'things', label: '2 People and things' }, { id: 'doors', label: '3 Doors' }, { id: 'links', label: '4 Links' }],
  world: [{ id: 'ground', label: '1 Ground' }, { id: 'doors', label: '2 Places' }],
};

const WORLD_CODES = ['G', 'R', 'B', 'M', 'W'];
const THING_KINDS: Array<{ kind: TownThing['kind']; label: string }> = [
  { kind: 'person', label: 'Person' }, { kind: 'chest', label: 'Chest' }, { kind: 'crate', label: 'Crate' },
  { kind: 'switch', label: 'Switch' }, { kind: 'sign', label: 'Sign' }, { kind: 'object', label: 'Object' },
];
const LOOKS = { stone: 'Stone', bookshelf: 'Bookshelf', fireplace: 'Fireplace', barrel: 'Barrel', gate: 'Gate' } as const;

/** Maps grouped by the act they appear in. */
function groupByAct(s: WorkbenchStore, maps: ReadonlyArray<{ id: string; name: string }>): ListGroup[] {
  const left = new Set(maps.map((m) => m.id));
  const groups = s.campaign.acts.map((a) => {
    const items = maps.filter((m) => left.has(m.id) && a.nodes.some((n) => n.refId === m.id));
    for (const m of items) left.delete(m.id);
    return { name: a.name, items };
  });
  return [...groups, { name: 'Not in the story yet', items: maps.filter((m) => left.has(m.id)) }].filter((g) => g.items.length);
}

/** Towns, battles and the world map are all edited here. */
export function MapEditor({ kind, mapId, onMapId, onEditTile, onEditCharacter }: {
  kind: MapKind;
  mapId: string;
  onMapId: (id: string) => void;
  onEditTile: (tileId: string) => void;
  onEditCharacter: (id: string) => void;
}) {
  const s = useWorkbenchStore();
  const pictures = useTilePictures();
  const maps = kind === 'battle' ? s.battleMaps : s.townMaps;
  const battle = kind === 'battle' ? (s.battleMaps.find((m) => m.id === mapId) ?? s.battleMaps[0]) : undefined;
  const town = kind === 'town' ? (s.townMaps.find((m) => m.id === mapId) ?? s.townMaps[0]) : undefined;
  const map = battle ?? town ?? s.worldMap;
  const rows = battle?.rowsData ?? town?.groundRows ?? s.worldMap.rowsData;

  const [tab, setTab] = useState<Tab>('ground');
  const [menu, setMenu] = useState(false);
  const [brush, setBrush] = useState('G');
  const [find, setFind] = useState('');
  const [tool, setTool] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [openLink, setOpenLink] = useState<string | null>(null);
  const dragging = useRef<string | null>(null);
  const stroke = useRef(false);

  /** Everything between pressing and letting go counts as one undo. */
  const change = (run: () => void) => {
    run();
    if (!stroke.current) return;
    useWorkbenchStore.temporal.getState().pause();
  };
  const endStroke = () => {
    stroke.current = false;
    dragging.current = null;
    useWorkbenchStore.temporal.getState().resume();
  };

  const openMap = (id: string) => {
    onMapId(id);
    setMenu(false);
    setSelected(null);
    setTool(null);
    setOpenLink(null);
  };

  const paint = (col: number, row: number) => {
    if (rows[row]?.[col] !== brush) change(() => s.paintTile(map.id, col, row, brush));
  };

  // ---------- Things ----------
  const updateThing = (id: string, patch: Partial<TownThing>) =>
    town && useWorkbenchStore.getState().updateTownMap(town.id, { things: useWorkbenchStore.getState().townMaps.find((t) => t.id === town.id)!.things.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
  const addThing = (thingKind: TownThing['kind'], col: number, row: number) => {
    const label = THING_KINDS.find((k) => k.kind === thingKind)!.label;
    const id = makeUniqueId(`${map.id}_${thingKind}`, [...s.townMaps.flatMap((t) => t.things), ...s.characters].map((t) => t.id));
    const thing: TownThing = {
      id, kind: thingKind, name: thingKind === 'object' ? 'Stone' : label, col, row,
      ...(thingKind === 'person' ? { color: '#2759c4', accent: '#f0c44d' } : {}),
      ...(thingKind === 'object' ? { look: 'stone' as const } : {}),
      ...(thingKind === 'chest' ? { gold: 50 } : {}),
      ...(thingKind === 'sign' ? { text: 'Write here.' } : {}),
    };
    s.updateTownMap(town!.id, { things: [...town!.things, thing] });
    setSelected(id);
    setTool(null);
  };

  // ---------- Doors ----------
  const portals = town?.portals ?? (kind === 'world' ? s.worldMap.portals : []);
  const setPortals = (next: MapPortal[]) => (town ? s.updateTownMap(town.id, { portals: next }) : s.updateWorldMap({ portals: next }));
  const freshPortals = () => {
    const now = useWorkbenchStore.getState();
    return (town ? now.townMaps.find((t) => t.id === town.id)?.portals : now.worldMap.portals) ?? [];
  };

  const onDown = (col: number, row: number) => {
    stroke.current = true;
    if (tab === 'ground') return paint(col, row);
    if (tab === 'things' && town) {
      const hit = [...town.things].reverse().find((t) => t.col === col && t.row === row);
      if (hit) {
        setSelected(hit.id);
        setOpenLink(null);
        dragging.current = hit.id;
      } else if (tool) addThing(tool as TownThing['kind'], col, row);
      else setSelected(null);
    } else if (tab === 'doors') {
      const hit = portals.find((p) => p.col === col && p.row === row);
      if (hit) {
        setSelected(hit.id);
        dragging.current = hit.id;
      } else if (tool === 'door') {
        const id = makeUniqueId(`${map.id}_door`, portals.map((p) => p.id));
        const target = s.townMaps.find((t) => t.id !== map.id)?.id ?? s.worldMap.id;
        setPortals([...portals, { id, label: s.townMaps.find((t) => t.id === target)?.name ?? 'World Map', col, row, targetMapId: target, targetCol: 0, targetRow: 0, fastTravelEnabled: true }]);
        setSelected(id);
        setTool(null);
      } else if (tool === 'start' && town) {
        s.updateTownMap(town.id, { start: { col, row } });
        setTool(null);
      } else setSelected(null);
    } else if (tab === 'units' && battle) {
      const enemy = battle.placements.findIndex((p) => p.col === col && p.row === row);
      const start = battle.startSquares.findIndex((p) => p.col === col && p.row === row);
      if (tool === 'start') {
        s.updateBattleMap(battle.id, { startSquares: start >= 0 ? battle.startSquares.filter((_, i) => i !== start) : [...battle.startSquares, { col, row }].slice(0, 12) });
      } else if (tool === 'exit') {
        const same = battle.exitSquare?.col === col && battle.exitSquare.row === row;
        s.updateBattleMap(battle.id, { exitSquare: same ? undefined : { col, row } });
      } else if (enemy >= 0) {
        setSelected(`e${enemy}`);
        dragging.current = `e${enemy}`;
      } else if (start >= 0) {
        dragging.current = `s${start}`;
      } else if (tool) {
        s.updateBattleMap(battle.id, { placements: [...battle.placements, { characterId: tool, col, row }] });
        setSelected(`e${battle.placements.length}`);
      } else setSelected(null);
    }
  };

  const onDrag = (col: number, row: number) => {
    if (tab === 'ground') return paint(col, row);
    const id = dragging.current;
    if (!id) return;
    if (tab === 'things') change(() => updateThing(id, { col, row }));
    else if (tab === 'doors') change(() => setPortals(freshPortals().map((p) => (p.id === id ? { ...p, col, row } : p))));
    else if (battle) {
      const now = useWorkbenchStore.getState().battleMaps.find((b) => b.id === battle.id)!;
      const n = Number(id.slice(1));
      if (id[0] === 'e') change(() => s.updateBattleMap(battle.id, { placements: now.placements.map((p, i) => (i === n ? { ...p, col, row } : p)) }));
      else change(() => s.updateBattleMap(battle.id, { startSquares: now.startSquares.map((p, i) => (i === n ? { col, row } : p)) }));
    }
  };

  const marks: MapMark[] = [
    ...(town?.things.map((t) => ({ key: t.id, col: t.col, row: t.row, node: <ThingIcon thing={t} />, selected: tab === 'things' && selected === t.id, faded: t.startsHidden || tab === 'ground', label: tab === 'things' && selected === t.id ? t.name : undefined })) ?? []),
    ...portals.map((p) => ({ key: p.id, col: p.col, row: p.row, ring: '#7af0ff', selected: tab === 'doors' && selected === p.id, faded: tab === 'ground', label: tab === 'ground' ? undefined : p.label })),
    ...(town && tab === 'doors' ? [{ key: 'start', col: town.start.col, row: town.start.row, ring: '#46d978', label: 'Start' }] : []),
    ...(battle?.startSquares.map((p, i) => ({ key: `s${i}`, col: p.col, row: p.row, ring: '#4e8dff', faded: tab === 'ground', node: <b className="start-no">{i + 1}</b> })) ?? []),
    ...(battle?.exitSquare ? [{ key: 'exit', col: battle.exitSquare.col, row: battle.exitSquare.row, ring: '#f5cc58', label: 'Exit' }] : []),
    ...(battle?.placements.map((p, i) => {
      const c = s.characters.find((x) => x.id === p.characterId);
      return { key: `e${i}`, col: p.col, row: p.row, faded: tab === 'ground', selected: tab === 'units' && selected === `e${i}`, label: tab === 'units' ? c?.name : undefined, node: <ThingIcon thing={{ kind: 'person', color: c?.spritePalette.primary, accent: c?.spritePalette.accent, assetId: c?.assetId }} /> };
    }) ?? []),
    ...s.storyLinks.filter((l) => tab === 'links' && l.mapId === map.id && l.when === 'step' && l.col !== undefined).map((l) => ({ key: l.id, col: l.col!, row: l.row!, ring: '#f5cc58' })),
  ];

  const brushTiles = s.tiles
    .filter((t) => (kind === 'world' ? WORLD_CODES.includes(t.code) : true))
    .filter((t) => t.name.toLowerCase().includes(find.trim().toLowerCase()));
  const brushTile = s.tiles.find((t) => t.code === brush);
  const thing = town?.things.find((t) => t.id === selected);
  const portal = portals.find((p) => p.id === selected);
  const placedNo = selected?.[0] === 'e' ? Number(selected.slice(1)) : -1;
  const placed = tab === 'units' ? battle?.placements[placedNo] : undefined;
  const problems = battle ? battleProblems(battle, s.characters) : [];

  return (
    <main className="stack">
      <div className="row">
        {kind === 'world' ? <h2>{map.name}</h2> : (
          <button className="wb-btn map-name" aria-expanded={menu} onClick={() => setMenu(!menu)}>{map.name} ▾</button>
        )}
        <Tabs tabs={TABS[kind]} value={tab} onChange={(t) => { setTab(t); setSelected(null); setTool(null); }} />
        {problems.length > 0 && <span className="wb-badge wb-badge-draft">{problems[0]}</span>}
      </div>
      {menu && (
        <div style={{ maxWidth: 380 }}>
          <EntityList
            what={kind === 'battle' ? 'a battle' : 'a town'}
            groups={groupByAct(s, maps)}
            selectedId={map.id}
            onSelect={openMap}
            adds={kind === 'battle'
              ? [{ label: 'Add new', run: () => openMap(s.addBattleMap('New battle')) }]
              : [{ label: 'Add town', run: () => openMap(s.addTownMap('New town', 'town')) }, { label: 'Add HQ', run: () => openMap(s.addTownMap('New HQ', 'hq')) }]}
            onCopy={() => openMap(s.copyEntity(kind === 'battle' ? 'battleMaps' : 'townMaps', map.id))}
          />
        </div>
      )}

      <div className="map-side">
        <div className="stack">
          {tab === 'ground' && (
            <div className="row tile-brushes">
              {s.tiles.length > 12 && kind !== 'world' && <input className="wb-input" type="search" placeholder="Find a tile" aria-label="Find a tile" value={find} onChange={(e) => setFind(e.target.value)} />}
              {brushTiles.map((t) => (
                <button key={t.id} className="wb-btn" title={t.name} aria-label={t.name} aria-pressed={t.code === brush} onClick={() => setBrush(t.code)}>
                  <img className="wb-pixel" src={pictures.get(t.code)} alt="" />
                </button>
              ))}
            </div>
          )}
          {tab === 'things' && (
            <div className="row">
              {THING_KINDS.map((k) => <button key={k.kind} className={`wb-btn ${tool === k.kind ? 'wb-btn-gold' : ''}`} aria-pressed={tool === k.kind} onClick={() => setTool(tool === k.kind ? null : k.kind)}>{k.label}</button>)}
              <Tip>Pick one, then click an empty square to place it. Click something to edit it, or drag it to move it.</Tip>
            </div>
          )}
          {tab === 'doors' && (
            <div className="row">
              <button className={`wb-btn ${tool === 'door' ? 'wb-btn-gold' : ''}`} aria-pressed={tool === 'door'} onClick={() => setTool(tool === 'door' ? null : 'door')}>{kind === 'world' ? 'Add place' : 'Add door'}</button>
              {town && <button className={`wb-btn ${tool === 'start' ? 'wb-btn-gold' : ''}`} aria-pressed={tool === 'start'} onClick={() => setTool(tool === 'start' ? null : 'start')}>Set start</button>}
              <Tip>Click an empty square to place it. Click one to edit it, or drag it to move it. "Start" is where the player stands when nothing else says so.</Tip>
            </div>
          )}
          {tab === 'units' && battle && (
            <div className="row">
              <button className={`wb-btn ${tool === 'start' ? 'wb-btn-gold' : ''}`} aria-pressed={tool === 'start'} onClick={() => setTool(tool === 'start' ? null : 'start')}>Start squares ({battle.startSquares.length})</button>
              <button className={`wb-btn ${tool === 'exit' ? 'wb-btn-gold' : ''}`} aria-pressed={tool === 'exit'} onClick={() => setTool(tool === 'exit' ? null : 'exit')}>Exit</button>
              <select className="wb-select" aria-label="Enemy to place" value={tool && tool !== 'start' && tool !== 'exit' ? tool : ''} onChange={(e) => setTool(e.target.value || null)}>
                <option value="">Place an enemy…</option>
                {s.characters.filter((c) => c.faction === 'enemy').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <Tip>The team picked at HQ starts on the blue squares, the leader on 1. Click a blue square again to remove it. Leaving by the exit takes the player back to town.</Tip>
            </div>
          )}
          <MapGrid rows={rows} marks={marks} onDown={onDown} onDrag={onDrag} onUp={endStroke} />
          {tab === 'ground' && brushTile && (
            <div className="row">
              <small>{brushTile.name}{brushTile.moveCosts.foot === null ? ', cannot be walked on' : ''}</small>
              <button className="wb-btn" onClick={() => onEditTile(brushTile.id)}>Edit tile</button>
            </div>
          )}
        </div>

        <div className="stack">
          {tab === 'ground' && (
            <section className="wb-panel stack">
              <TextField key={map.id} label="Name" value={map.name} onCommit={(name) => (battle ? s.updateBattleMap(map.id, { name }) : town ? s.updateTownMap(map.id, { name }) : s.updateWorldMap({ name }))} />
              <Pick
                label="Music"
                value={map.bgmTrackId ?? ''}
                groups={[{ options: [{ value: '', label: 'The usual' }, ...toOptions(s.audioTracks)] }]}
                onChange={(v) => {
                  const bgmTrackId = v || undefined;
                  if (battle) s.updateBattleMap(map.id, { bgmTrackId });
                  else if (town) s.updateTownMap(map.id, { bgmTrackId });
                  else s.updateWorldMap({ bgmTrackId });
                }}
              />
              {kind !== 'world' && maps.length > 1 && (
                <DeleteButton what="map" uses={usesOf(s, kind === 'battle' ? 'battleMaps' : 'townMaps', map.id)} onDelete={() => { s.removeEntity(kind === 'battle' ? 'battleMaps' : 'townMaps', map.id); openMap(maps.find((m) => m.id !== map.id)!.id); }} />
              )}
            </section>
          )}

          {tab === 'things' && town && (thing
            ? <ThingPanel key={thing.id} thing={thing} mapId={town.id} openLink={openLink} setOpenLink={setOpenLink} onChange={(p) => updateThing(thing.id, p)} onRemove={() => { for (const l of s.storyLinks.filter((x) => x.target === thing.id)) s.removeLink(l.id); s.updateTownMap(town.id, { things: town.things.filter((t) => t.id !== thing.id) }); setSelected(null); }} />
            : <section className="wb-panel"><small>Click someone or something on the map.</small></section>)}

          {tab === 'doors' && (portal ? (
            <section className="wb-panel stack" key={portal.id}>
              <TextField label="Sign above it" value={portal.label} onCommit={(label) => setPortals(portals.map((p) => (p.id === portal.id ? { ...p, label } : p)))} />
              <Pick
                label="Leads to"
                value={portal.targetMapId}
                groups={[{ options: town?.kind === 'hq' ? [{ value: '@last', label: 'Last town visited' }] : [] }, ...mapGroups(s), { name: 'Battles', options: toOptions(s.battleMaps) }]}
                onChange={(targetMapId) => setPortals(portals.map((p) => (p.id === portal.id ? { ...p, targetMapId, targetCol: 0, targetRow: 0 } : p)))}
              />
              {s.townMaps.some((t) => t.id === portal.targetMapId) && (
                <SquarePick
                  label="Arrives at"
                  mapId={portal.targetMapId}
                  col={portal.targetCol || portal.targetRow ? portal.targetCol : undefined}
                  row={portal.targetCol || portal.targetRow ? portal.targetRow : undefined}
                  none="The usual start"
                  onChange={(sq) => setPortals(portals.map((p) => (p.id === portal.id ? { ...p, targetCol: sq?.col ?? 0, targetRow: sq?.row ?? 0 } : p)))}
                />
              )}
              <MomentPick label="Open" none="Always" value={portal.unlockFlag} onChange={(unlockFlag) => setPortals(portals.map((p) => (p.id === portal.id ? { ...p, unlockFlag } : p)))} />
              <div><button className="wb-btn wb-btn-danger" onClick={() => { setPortals(portals.filter((p) => p.id !== portal.id)); setSelected(null); }}>Remove</button></div>
            </section>
          ) : <section className="wb-panel"><small>Click a door on the map.</small></section>)}

          {tab === 'units' && battle && (placed ? (
            <section className="wb-panel stack">
              <h3>{s.characters.find((c) => c.id === placed.characterId)?.name}</h3>
              <Pick label="Enemy" value={placed.characterId} groups={toOptions(s.characters.filter((c) => c.faction === 'enemy'))} onChange={(characterId) => s.updateBattleMap(battle.id, { placements: battle.placements.map((p, i) => (i === placedNo ? { ...p, characterId } : p)) })} />
              <div className="row">
                <button className="wb-btn" onClick={() => onEditCharacter(placed.characterId)}>Edit this enemy</button>
                <button className="wb-btn wb-btn-danger" onClick={() => { s.updateBattleMap(battle.id, { placements: battle.placements.filter((_, i) => i !== placedNo) }); setSelected(null); }}>Remove</button>
              </div>
            </section>
          ) : <section className="wb-panel"><small>Click an enemy on the map.</small></section>)}

          {tab === 'links' && <LinksPanel key={map.id} mapId={map.id} />}

          {tab === 'win' && battle && (
            <section className="wb-panel stack">
              <Pick
                label="The player wins when"
                value={battle.win.kind}
                groups={[{ value: 'all', label: 'Every enemy has fallen' }, { value: 'target', label: 'One enemy has fallen' }, { value: 'survive', label: 'They last long enough' }]}
                onChange={(k) => s.updateBattleMap(battle.id, { win: k === 'target' ? { kind: 'target', characterId: battle.placements[0]?.characterId } : k === 'survive' ? { kind: 'survive', turns: 5 } : { kind: 'all' } })}
              />
              {battle.win.kind === 'target' && <Pick label="Which enemy" value={battle.win.characterId ?? ''} groups={toOptions(s.characters.filter((c) => battle.placements.some((p) => p.characterId === c.id)))} onChange={(characterId) => s.updateBattleMap(battle.id, { win: { kind: 'target', characterId } })} />}
              {battle.win.kind === 'survive' && <NumberField label="Turns" min={1} max={99} value={battle.win.turns ?? 5} onCommit={(turns) => s.updateBattleMap(battle.id, { win: { kind: 'survive', turns } })} />}
              <MomentPick label="Winning means this has happened" none="Nothing" value={battle.winFlag} onChange={(winFlag) => s.updateBattleMap(battle.id, { winFlag })} />
              <Heading tip="The player also loses when the leader falls. The storyteller's scene plays, then they are back in the last town. Add a scene here to do something else.">When it ends</Heading>
              {(['win', 'lose'] as const).map((when) => {
                const link = s.storyLinks.find((l) => l.mapId === battle.id && l.when === when);
                return link
                  ? <LinkCard key={when} link={link} fixedTarget title={when === 'win' ? 'Scene after winning' : 'Scene after losing'} open={openLink === link.id} onToggle={() => setOpenLink(openLink === link.id ? null : link.id)} />
                  : <button key={when} className="wb-btn" onClick={() => setOpenLink(s.addLink({ mapId: battle.id, when, steps: [] }, `${battle.id}_${when}`))}>{when === 'win' ? 'Add a scene after winning' : 'Add a scene after losing'}</button>;
              })}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

const THING_WHEN: Partial<Record<TownThing['kind'], StoryLink['when']>> = { person: 'talk', object: 'look', sign: 'look', chest: 'chest', switch: 'crate' };
const SCENE_TIPS: Partial<Record<TownThing['kind'], string>> = {
  person: 'What happens when the player talks to them. With several scenes, the lowest one whose story moment has happened plays.',
  object: 'What happens when the player looks at it.',
  sign: 'Plays instead of the words above.',
  chest: 'Plays right after the chest is opened.',
  switch: 'What happens when a crate is pushed onto it.',
};

function ThingPanel({ thing, mapId, openLink, setOpenLink, onChange, onRemove }: {
  thing: TownThing;
  mapId: string;
  openLink: string | null;
  setOpenLink: (id: string | null) => void;
  onChange: (p: Partial<TownThing>) => void;
  onRemove: () => void;
}) {
  const s = useWorkbenchStore();
  const when = THING_WHEN[thing.kind];
  const links = s.storyLinks.filter((l) => l.mapId === mapId && l.target === thing.id && l.when === when);
  // Its own scenes go with it; scenes elsewhere that need it do not.
  const own = new Set(s.storyLinks.filter((l) => l.target === thing.id).map((l) => l.id));
  const uses = usesOf({ ...s, storyLinks: s.storyLinks.filter((l) => !own.has(l.id)) }, 'things', thing.id);
  return (
    <section className="wb-panel stack">
      <TextField label="Name" value={thing.name} onCommit={(name) => onChange({ name })} />
      {thing.kind === 'sign' && <TextField label="Words on it" multiline value={thing.text ?? ''} onCommit={(text) => onChange({ text })} />}
      {thing.kind === 'chest' && (
        <div className="fields">
          <NumberField label="Gold inside" value={thing.gold ?? 0} onCommit={(gold) => onChange({ gold })} />
          <Pick label="Item inside" value={thing.itemId ?? ''} groups={[{ options: [{ value: '', label: 'None' }, ...toOptions(s.items)] }]} onChange={(v) => onChange({ itemId: v || undefined })} />
        </div>
      )}
      {when && (
        <>
          <Heading tip={SCENE_TIPS[thing.kind]}>Scenes</Heading>
          <div className="steps">
            {links.map((l) => (
              <LinkCard key={l.id} link={l} fixedTarget title={l.onlyIf ? `After "${s.storyFlags.find((f) => f.id === l.onlyIf)?.label ?? '?'}"` : 'At first'} open={openLink === l.id} onToggle={() => setOpenLink(openLink === l.id ? null : l.id)} />
            ))}
          </div>
          <button className="wb-btn" onClick={() => setOpenLink(s.addLink({ mapId, when, target: thing.id, steps: [] }, `${thing.id}_scene`))}>{links.length ? 'Add another scene for later' : 'Add a scene'}</button>
        </>
      )}
      <details>
        <summary>Looks</summary>
        <div className="stack">
          {thing.kind === 'object' && <Pick label="Kind of object" value={thing.look ?? 'stone'} groups={Object.entries(LOOKS).map(([value, label]) => ({ value, label }))} onChange={(look) => onChange({ look: look as TownThing['look'] })} />}
          <PicturePick label="Picture" kinds={thing.kind === 'person' ? ['characters'] : ['props']} value={thing.assetId} onChange={(assetId) => onChange({ assetId })} />
          {thing.kind === 'person' && <PicturePick label="Face when talking" kinds={['portraits']} value={thing.portraitAssetId} onChange={(portraitAssetId) => onChange({ portraitAssetId })} />}
          {thing.kind === 'person' && !thing.assetId && (
            <div className="row">
              <label className="wb-label">Clothes<input type="color" value={thing.color ?? '#5a6378'} onChange={(e) => onChange({ color: e.target.value })} /></label>
              <label className="wb-label">Trim<input type="color" value={thing.accent ?? '#f0c44d'} onChange={(e) => onChange({ accent: e.target.value })} /></label>
            </div>
          )}
          <label className="check"><input type="checkbox" checked={Boolean(thing.startsHidden)} onChange={(e) => onChange({ startsHidden: e.target.checked || undefined })} /> Hidden until a scene shows it</label>
        </div>
      </details>
      <DeleteButton what={thing.kind === 'person' ? 'person' : 'it'} uses={uses} onDelete={onRemove} />
    </section>
  );
}
