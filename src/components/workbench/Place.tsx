import { useEffect, useRef, useState } from 'react';
import { battleProblems } from '../../engine/force';
import { getTileMovementCost } from '../../engine/tiles';
import { makeUniqueId } from '../../engine/idRegistry';
import { codeAt, EMPTY, roofsOf, rowsOf, setOf, tileSets, topAt, topsOf } from '../../engine/layers';
import { MAP_LIMITS, resizeMap, type Edges } from '../../engine/resize';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { MapPortal, TownThing } from '../../schemas/gameSchemas';
import { oneUndo } from './autosave';
import { BattleBackdrops, LandmarkPanel } from './Backdrops';
import { CharacterPage } from './CastPage';
import { MapGrid, ThingIcon, useTilePictures, type MapMark } from './MapGrid';
import { MapTree } from './MapTree';
import { HowHardPanel } from './HowHardPanel';
import { cutStamp, Stamps } from './Stamps';
import { boxOf, press as putStamp, type Box } from '../../engine/stamps';
import { copyTalk, firstStock, MICE, READY, type ReadyVillager } from '../../engine/villagers';
import { DoorPanel, FoePanel, ThingPanel, VillagerPictures } from './placePanels';
import { GroundNotice, NewTile, Over, PersonPicker, TileColours, TileShelves, useMainGround, VillagerPicker } from './placeTools';
import { go } from './routes';
import { Items, Tiles } from './RulesEditor';
import { EventCard } from './SceneSteps';
import { MapSong } from './SongPicker';
import { Gone, InTheStory } from './StoryStops';
import { usesOf } from '../../engine/uses';
import { everyStep } from '../../engine/storyEngine';
import { goingTo, WinPanel, winLink } from './WinPanel';
import { StartPanel } from './StartPanel';
import { TalkPage } from './TalkPage';
import { DeleteButton, NumberField, TextField } from './ui';

/** The world map can only draw these. */
const WORLD_CODES = ['G', 'R', 'B', 'M', 'W'];
type Layer = 'tiles' | 'people' | 'starting' | 'winning' | 'settings';
type Tool = 'pencil' | 'box' | 'fill' | 'erase';
export type Selection =
  | { kind: 'square'; col: number; row: number }
  | { kind: 'foe' | 'start'; at: number }
  | { kind: 'thing' | 'door' | 'landmark'; id: string }
  | { kind: 'exit' | 'player' }
  | null;
type OnTop = { kind: 'newTile' } | { kind: 'tile' | 'cast' | 'item' | 'villager'; id: string } | { kind: 'talk'; id: string; link?: string } | null;

/** What you were doing on each map, so coming back finds it the same. */
interface Doing { layer: Layer; brush: string; tool: Tool; sel: Selection; zoom: number; stamps?: boolean; stamp?: string; lifted?: boolean }
const before = new Map<string, Doing>();
const FRESH: Doing = { layer: 'tiles', brush: 'G', tool: 'pencil', sel: null, zoom: 1 };
/** Opens a map with someone on it already chosen. */
const openAt = (mapId: string, sel: Selection) => { before.set(mapId, { ...(before.get(mapId) ?? FRESH), layer: 'people', sel }); go(`place/${mapId}`); };
export const openThing = (mapId: string, id: string) => openAt(mapId, { kind: 'thing', id });
/** Opens a battle with one of its monsters chosen. */
export const openFoe = (mapId: string, at: number) => openAt(mapId, { kind: 'foe', at });
const openDoor = (mapId: string, id: string) => openAt(mapId, { kind: 'door', id });

const THINGS: Array<{ kind: TownThing['kind']; label: string; start: Partial<TownThing> }> = [
  { kind: 'chest', label: 'A chest', start: { name: 'Chest', gold: 50 } },
  { kind: 'sign', label: 'A sign', start: { name: 'Sign', text: 'Write here.' } },
  { kind: 'object', label: 'A bookshelf, barrel or stone', start: { name: 'Stone', look: 'stone' } },
  { kind: 'crate', label: 'A crate to push', start: { name: 'Crate' } },
  { kind: 'switch', label: 'A switch for crates', start: { name: 'Switch' } },
];

export function PlacePage({ id }: { id: string }) {
  const there = useWorkbenchStore((s) => s.worldMap.id === id || s.battleMaps.some((m) => m.id === id) || s.townMaps.some((m) => m.id === id));
  return there ? <Place key={id} id={id} /> : <Gone />;
}

function Place({ id }: { id: string }) {
  const s = useWorkbenchStore();
  const battle = s.battleMaps.find((m) => m.id === id);
  const town = s.townMaps.find((m) => m.id === id);
  const map = battle ?? town ?? s.worldMap;
  const rows = rowsOf(map);
  const tops = topsOf(map);
  const roofs = roofsOf(map);
  const world = !battle && !town;
  const portals = town?.portals ?? (world ? s.worldMap.portals : []);

  const [doing, setDoing] = useState<Doing>(() => before.get(id) ?? FRESH);
  const { layer, brush, tool, sel, zoom } = doing;
  const lifted = Boolean(doing.lifted) || layer === 'people';
  const set = (p: Partial<Doing>) => setDoing((d) => ({ ...d, ...p }));
  useEffect(() => { before.set(id, doing); }, [id, doing]);
  const [onTop, setOnTop] = useState<OnTop>(null);
  const [preview, setPreview] = useState<{ code: string; url: string } | null>(null);
  const [openEvent, setOpenEvent] = useState<string | null>(null);
  /** A tile fresh from the maker, so its colours are ready to adjust. */
  const [justMade, setJustMade] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [hover, setHover] = useState<{ col: number; row: number } | null>(null);
  /** Dragging a box around what becomes a stamp. */
  const [lifting, setLifting] = useState<Box | 'ready' | null>(null);
  const stamping = layer === 'tiles' && !world && Boolean(doing.stamps);
  const stamp = stamping && !lifting ? s.stamps.find((x) => x.id === doing.stamp) : undefined;
  const own = useTilePictures();
  const pictures = preview ? new Map([...own, [preview.code, preview.url]]) : undefined;
  const ground = useMainGround(rows);
  const press = useRef<{ from: { col: number; row: number }; was: readonly string[]; whole: { ground: string[]; tops: string[]; roofs?: string[] }; drag: Selection; recorded: boolean } | null>(null);

  // ---------- Changing the map ----------
  /** Everything between pressing and letting go counts as one undo. */
  const change = (run: () => void) => {
    run();
    if (!press.current || press.current.recorded) return;
    press.current.recorded = true;
    useWorkbenchStore.temporal.getState().pause();
  };
  const letGo = () => {
    press.current = null;
    useWorkbenchStore.temporal.getState().resume();
  };
  useEffect(() => letGo, []);
  const fresh = () => useWorkbenchStore.getState();
  const setRows = (next: string[]) => (battle ? s.updateBattleMap(id, { rowsData: next }) : town ? s.updateTownMap(id, { groundRows: next }) : s.updateWorldMap({ rowsData: next }));
  const setTops = (topRows: string[]) => (battle ? s.updateBattleMap(id, { topRows }) : s.updateTownMap(id, { topRows }));
  const setRoofs = (roofRows: string[]) => s.updateTownMap(id, { roofRows });
  const setPortals = (next: MapPortal[]) => (town ? s.updateTownMap(id, { portals: next }) : s.updateWorldMap({ portals: next }));
  const nowThings = () => fresh().townMaps.find((t) => t.id === id)?.things ?? [];
  const nowPortals = () => (town ? fresh().townMaps.find((t) => t.id === id)?.portals : fresh().worldMap.portals) ?? [];
  const nowBattle = () => fresh().battleMaps.find((b) => b.id === id)!;
  const changeThing = (thing: string, p: Partial<TownThing>) => s.updateTownMap(id, { things: nowThings().map((t) => (t.id === thing ? { ...t, ...p } : t)) });

  /** Trees and the like go on the top layer, and the ground beneath them stays. */
  const roofing = Boolean(roofs) && Boolean(s.tiles.find((t) => t.code === brush)?.roof) && (tool !== 'erase' || !doing.lifted);
  const upper = !world && (tool === 'erase' || Boolean(s.tiles.find((t) => t.code === brush)?.stands));
  const ink = tool === 'erase' ? EMPTY : brush;
  const setLayer = (next: string[]) => (roofing ? setRoofs(next) : upper ? setTops(next) : setRows(next));
  const paint = (col: number, row: number) => {
    const { from, was } = press.current!;
    // Rubbing out takes the roof first, while it is there to see.
    if (tool === 'erase' && !doing.lifted && roofs && (roofsOf(fresh().townMaps.find((m) => m.id === id)!)?.[row]?.[col] ?? EMPTY) !== EMPTY) return change(() => s.paintRoof(id, col, row, EMPTY));
    if (roofing && tool === 'pencil') return change(() => s.paintRoof(id, col, row, brush));
    // Something put inside a house should be there to see.
    if (!roofing && tool !== 'erase' && !doing.lifted && roofs?.[row]?.[col] && roofs[row][col] !== EMPTY) set({ lifted: true });
    if (tool === 'box') {
      const [c1, c2, r1, r2] = [Math.min(from.col, col), Math.max(from.col, col), Math.min(from.row, row), Math.max(from.row, row)];
      return change(() => setLayer(was.map((line, r) => (r < r1 || r > r2 ? line : line.slice(0, c1) + brush.repeat(c2 - c1 + 1) + line.slice(c2 + 1)))));
    }
    const now = [...fresh().battleMaps, ...fresh().townMaps, fresh().worldMap].find((m) => m.id === id)!;
    if ((upper ? topsOf(now) : rowsOf(now))[row]?.[col] !== ink) change(() => s.paintTile(id, col, row, ink));
  };
  const fill = (col: number, row: number) => {
    // Fills everything that looks the same and touches: for trees, that means the same ground too.
    const mine = roofing ? roofs! : upper ? tops : rows;
    const like = (c: number, r: number) => (roofing ? roofs![r]?.[c] : upper ? `${rows[r]?.[c]}${tops[r]?.[c]}` : rows[r]?.[c]);
    const old = like(col, row);
    if (mine[row][col] === brush) return;
    const next = mine.map((line) => [...line]);
    const todo = [[col, row]];
    while (todo.length) {
      const [c, r] = todo.pop()!;
      if (!next[r]?.[c] || next[r][c] === brush || like(c, r) !== old) continue;
      next[r][c] = brush;
      todo.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
    }
    change(() => setLayer(next.map((line) => line.join(''))));
  };

  /** Draws the box for a new stamp, or puts the chosen one down. It follows the pointer until you let go. */
  const stampAt = (col: number, row: number) => {
    if (lifting) return setLifting(boxOf(press.current!.from, { col, row }));
    if (!stamp) return;
    const { ground: rowsData, tops: topRows, roofs: roofRows } = putStamp(press.current!.whole, stamp, col, row);
    change(() => (battle ? s.updateBattleMap(id, { rowsData, topRows }) : s.updateTownMap(id, { groundRows: rowsData, topRows, roofRows })));
  };

  const whatIsAt = (col: number, row: number): Selection => {
    const at = (p: { col: number; row: number }) => p.col === col && p.row === row;
    const thing = [...(town?.things ?? [])].reverse().find(at);
    if (thing) return { kind: 'thing', id: thing.id };
    const foe = battle?.placements.findIndex(at) ?? -1;
    if (foe >= 0) return { kind: 'foe', at: foe };
    const start = battle?.startSquares.findIndex(at) ?? -1;
    if (start >= 0) return { kind: 'start', at: start };
    if (battle?.exitSquare && at(battle.exitSquare)) return { kind: 'exit' };
    const landmark = battle?.landmarks?.find(at);
    if (landmark) return { kind: 'landmark', id: landmark.id };
    const door = portals.find(at);
    if (door) return { kind: 'door', id: door.id };
    if (town && at(town.start)) return { kind: 'player' };
    return { kind: 'square', col, row };
  };
  /** Monsters and heroes can't be dropped where they could never stand, or on top of each other. */
  const canStand = (what: Selection, col: number, row: number) => {
    const way = what?.kind === 'foe' ? s.characters.find((c) => c.id === nowBattle().placements[what.at]?.characterId)?.movementClass
      : what?.kind === 'start' || what?.kind === 'exit' || what?.kind === 'player' ? 'foot' : undefined;
    if (!way) return true;
    const tile = s.tiles.find((t) => t.code === codeAt(map, col, row));
    if (tile && getTileMovementCost(tile, way) === null) return false;
    const there = whatIsAt(col, row);
    return !(battle && (there?.kind === 'foe' || there?.kind === 'start'));
  };
  const moveTo = (what: Selection, col: number, row: number) => {
    const to = { col, row };
    if (!what || !canStand(what, col, row)) return;
    if (what.kind === 'thing') changeThing(what.id, to);
    else if (what.kind === 'door') setPortals(nowPortals().map((p) => (p.id === what.id ? { ...p, ...to } : p)));
    else if (what.kind === 'player') s.updateTownMap(id, { start: to });
    else if (what.kind === 'exit') s.updateBattleMap(id, { exitSquare: to });
    else if (what.kind === 'landmark') s.updateBattleMap(id, { landmarks: nowBattle().landmarks?.map((l) => (l.id === what.id ? { ...l, ...to } : l)) });
    else if (what.kind === 'foe') s.updateBattleMap(id, { placements: nowBattle().placements.map((p, i) => (i === what.at ? { ...p, ...to } : p)) });
    else if (what.kind === 'start') s.updateBattleMap(id, { startSquares: nowBattle().startSquares.map((p, i) => (i === what.at ? to : p)) });
  };

  const onDown = (col: number, row: number) => {
    letGo();
    press.current = { from: { col, row }, was: roofing ? roofs! : upper ? tops : rows, whole: { ground: rows, tops, roofs }, drag: null, recorded: false };
    if (stamping) return stampAt(col, row);
    if (layer === 'tiles') return tool === 'fill' ? fill(col, row) : paint(col, row);
    const hit = whatIsAt(col, row);
    press.current.drag = hit;
    set({ layer: 'people', sel: hit });
    setOpenEvent(null);
  };
  const onDrag = (col: number, row: number) => {
    if (!press.current) return;
    if (stamping) return stampAt(col, row);
    if (layer === 'tiles') { if (tool !== 'fill') paint(col, row); return; }
    const { drag } = press.current;
    if (drag && drag.kind !== 'square') change(() => moveTo(drag, col, row));
    else set({ sel: { kind: 'square', col, row } });
  };

  // ---------- Putting things on it ----------
  const addThing = (kind: TownThing['kind'], start: Partial<TownThing>, at: { col: number; row: number }) => {
    const thingId = makeUniqueId(`${id}_${kind}`, [...s.townMaps.flatMap((t) => t.things), ...s.characters].map((t) => t.id));
    const thing: TownThing = { id: thingId, kind, name: 'Someone', ...start, ...at };
    s.updateTownMap(id, { things: [...town!.things, thing] });
    set({ sel: { kind: 'thing', id: thingId } });
    return thingId;
  };
  const addReady = (v: ReadyVillager, at: { col: number; row: number }) => {
    let who = '';
    oneUndo(
      () => { who = addThing('person', { name: v.name, color: v.color, accent: v.accent, artWords: v.artWords, assetId: v.assetId, sleepAssetId: v.sleepAssetId, portraitAssetId: v.portraitAssetId, wander: v.wander, sells: v.shop ? firstStock(s.items) : undefined, priest: v.priest }, at); },
      () => s.addLink({ mapId: id, when: 'talk', target: who, steps: [{ do: 'say', who, text: v.says }] }, `${who}_talk`),
    );
  };
  const readyPeople = (who: readonly ReadyVillager[], at: { col: number; row: number }) => (
    <div className="people">
      {who.map((v) => <button key={v.name} onClick={() => addReady(v, at)}><span className="face" style={{ width: 48, height: 48 }}><ThingIcon thing={{ kind: 'person', color: v.color, accent: v.accent, assetId: v.assetId }} /></span><span>{v.name}</span></button>)}
    </div>
  );
  const copyVillager = (from: string, x: TownThing, at: { col: number; row: number }) => {
    const { id: _own, col: _c, row: _r, kind, ...rest } = structuredClone(x);
    let who = '';
    oneUndo(
      () => { who = addThing(kind, rest, at); },
      () => copyTalk(s.storyLinks.filter((l) => l.mapId === from), x, { id: who, mapId: id }).forEach((l) => s.addLink(l, `${who}_talk`)),
    );
  };
  const addFromCast = (characterId: string, at: { col: number; row: number }) => {
    const c = s.characters.find((x) => x.id === characterId)!;
    addThing('person', { name: c.name, characterId, leavesOnJoin: c.faction === 'player' && !c.isLeader && c.joins !== 'start' ? true : undefined }, at);
  };
  const addDoor = (at: { col: number; row: number }) => {
    const doorId = makeUniqueId(`${id}_door`, portals.map((p) => p.id));
    const to = s.townMaps.find((t) => t.id !== id);
    setPortals([...portals, { id: doorId, label: to?.name ?? s.worldMap.name, ...at, targetMapId: to?.id ?? s.worldMap.id, targetCol: 0, targetRow: 0, fastTravelEnabled: true }]);
    set({ sel: { kind: 'door', id: doorId } });
  };
  const addFoe = (characterId: string, at: { col: number; row: number }) => {
    s.updateBattleMap(id, { placements: [...nowBattle().placements, { characterId, ...at }] });
    set({ sel: { kind: 'foe', at: battle!.placements.length } });
  };
  const addLandmark = (at: { col: number; row: number }) => {
    const own = makeUniqueId(`${id}_landmark`, s.battleMaps.flatMap((b) => b.landmarks?.map((l) => l.id) ?? []));
    s.updateBattleMap(id, { landmarks: [...(nowBattle().landmarks ?? []), { id: own, name: 'New landmark', ...at, reach: 2 }] });
    set({ sel: { kind: 'landmark', id: own } });
  };
  const newMonster = (at: { col: number; row: number }) => {
    let who = '';
    oneUndo(() => { who = s.addCharacter('New monster', 'enemy'); }, () => addFoe(who, at));
    setOnTop({ kind: 'cast', id: who });
  };

  // ---------- What is on it ----------
  const quiet = layer === 'tiles';
  const is = (k: Selection) => layer === 'people' && JSON.stringify(k) === JSON.stringify(sel);
  const pick = (what: Selection) => () => set({ layer: 'people', sel: what });
  const mark = (what: NonNullable<Selection>, at: { col: number; row: number }, m: Partial<MapMark> & { name: string }): MapMark => ({ key: JSON.stringify(what), col: at.col, row: at.row, faded: quiet, selected: is(what), onPick: pick(what), ...m, label: m.label && !quiet ? m.label : undefined });
  const links = s.storyLinks.filter((l) => l.mapId === id);
  const nameOf = (c: string) => s.characters.find((x) => x.id === c)?.name ?? 'Someone deleted';
  const marks: MapMark[] = [
    ...links.filter((l) => l.when === 'step' && l.col !== undefined && !quiet).map((l) => { const to = everyStep(l.steps).find((x) => x.do === 'fight')?.mapId; return { key: l.id, col: l.col!, row: l.row!, ring: '#b48cff', label: to && `Starts ${s.battleMaps.find((b) => b.id === to)?.name ?? 'a battle'}` }; }),
    ...(town && !quiet ? [mark({ kind: 'player' }, town.start, { ring: '#46d978', label: 'Start', name: 'Where the player starts' })] : []),
    // Where the player appears after winning a battle.
    ...(town && !quiet ? s.battleMaps.flatMap((b) => {
      const to = goingTo(winLink(s.storyLinks, b.id));
      return to?.do === 'map' && to.mapId === id && to.col !== undefined && to.row !== undefined ? [{ key: `won_${b.id}`, col: to.col, row: to.row, ring: '#46d978', label: `After ${b.name}` }] : [];
    }) : []),
    ...portals.map((p) => mark({ kind: 'door', id: p.id }, p, { ring: '#7af0ff', label: p.label, name: `Door: ${p.label}` })),
    ...(battle?.startSquares.map((p, i) => mark({ kind: 'start', at: i }, p, { ring: '#4e8dff', name: `Hero ${i + 1} starts here`, node: <b className="start-no">{i + 1}</b> })) ?? []),
    ...(battle && !quiet ? (battle.landmarks ?? []).flatMap((l) => {
      const what = { kind: 'landmark', id: l.id } as const;
      // The squares that count as near it, cut off where the map ends.
      const [left, top] = [Math.max(0, l.col - l.reach), Math.max(0, l.row - l.reach)];
      const near = { key: `near_${l.id}`, col: left, row: top, cols: Math.min(map.cols - 1, l.col + l.reach) - left + 1, rows: Math.min(map.rows - 1, l.row + l.reach) - top + 1, ring: '#ff9d5c' };
      return [...(is(what) ? [near] : []), mark(what, l, { ring: '#ff9d5c', label: l.name, name: `Landmark: ${l.name}` })];
    }) : []),
    ...(battle?.exitSquare ? [mark({ kind: 'exit' }, battle.exitSquare, { ring: '#f5cc58', label: 'Way out', name: 'Way out' })] : []),
    ...(town?.things.flatMap((t) => {
      if (!t.wander || !is({ kind: 'thing', id: t.id })) return [];
      const [left, top] = [Math.max(0, t.col - t.wander), Math.max(0, t.row - t.wander)];
      return [{ key: `wander_${t.id}`, col: left, row: top, cols: Math.min(map.cols - 1, t.col + t.wander) - left + 1, rows: Math.min(map.rows - 1, t.row + t.wander) - top + 1, ring: '#9effba' }];
    }) ?? []),
    ...(town?.things.map((t) => { const what = { kind: 'thing', id: t.id } as const; return mark(what, t, { faded: quiet || t.startsHidden, label: is(what) ? t.name : undefined, name: t.name, node: <ThingIcon thing={t} /> }); }) ?? []),
    ...(battle?.placements.map((p, i) => { const what = { kind: 'foe', at: i } as const; return mark(what, p, { label: is(what) ? nameOf(p.characterId) : undefined, name: nameOf(p.characterId), node: <ThingIcon thing={{ kind: 'person', characterId: p.characterId }} /> }); }) ?? []),
    ...(lifting && lifting !== 'ready' ? [{ key: 'box', ...lifting, selected: true }] : []),
    ...(stamp && hover ? [{ key: 'stamp', ...hover, cols: Math.min(stamp.ground[0].length, map.cols - hover.col), rows: Math.min(stamp.ground.length, map.rows - hover.row), selected: true, node: <div className="ghost"><MapGrid {...cutStamp(stamp, map.cols - hover.col, map.rows - hover.row)} /></div> }] : []),
    ...(sel?.kind === 'square' && layer === 'people' ? [{ key: 'square', col: sel.col, row: sel.row, selected: true }] : []),
  ];

  const brushTile = s.tiles.find((t) => t.code === brush) ?? s.tiles[0];
  const tiles = world ? s.tiles.filter((t) => WORLD_CODES.includes(t.code)) : s.tiles.filter((t) => roofs || !t.roof);
  const allSets = tileSets(s.tiles, [...s.battleMaps, ...s.townMaps]);
  /** The set this map was left on, or else the one its ground comes from. */
  const tileSet = (battle ?? town)?.tileSet ?? (ground ? setOf(ground) : allSets[0]);
  const openSet = (name: string) => (battle ? s.updateBattleMap(id, { tileSet: name }) : s.updateTownMap(id, { tileSet: name }));
  const thing = sel?.kind === 'thing' ? town?.things.find((t) => t.id === sel.id) : undefined;
  const door = sel?.kind === 'door' ? portals.find((p) => p.id === sel.id) : undefined;
  const landmark = sel?.kind === 'landmark' ? battle?.landmarks?.find((l) => l.id === sel.id) : undefined;
  const foe = sel?.kind === 'foe' ? battle?.placements[sel.at] : undefined;
  const clear = () => set({ sel: null });
  const big = map.cols > 15 || map.rows > 11;

  const rename = (name: string) => oneUndo(
    () => (battle ? s.updateBattleMap(id, { name }) : town ? s.updateTownMap(id, { name }) : s.updateWorldMap({ name })),
    // A stop in the story that still has the old name follows along.
    () => { if (!world && s.campaign.acts.some((a) => a.nodes.some((n) => n.refId === id && n.label === map.name))) s.setCampaign((c) => ({ ...c, acts: c.acts.map((a) => ({ ...a, nodes: a.nodes.map((n) => (n.refId === id && n.label === map.name ? { ...n, label: name } : n)) })) })); },
  );

  const thingButton = (at: { col: number; row: number }) => (t: (typeof THINGS)[number]) => <button key={t.kind} className="wb-btn" onClick={() => addThing(t.kind, t.start, at)}>{t.label}</button>;
  const squarePanel = (at: { col: number; row: number }) => (
    <div className="stack">
      <h2>What goes here?</h2>
      {battle && (
        <>
          <button className="wb-btn wb-btn-primary" onClick={() => newMonster(at)}>+ Make a new monster</button>
          <PersonPicker people={s.characters.filter((c) => c.faction === 'enemy')} first={battle.placements.map((p) => p.characterId)} onPick={(c) => addFoe(c, at)} />
          <div className="row">
            {battle.startSquares.length < 12 && <button className="wb-btn" onClick={() => { s.updateBattleMap(id, { startSquares: [...battle.startSquares, at] }); set({ sel: { kind: 'start', at: battle.startSquares.length } }); }}>A hero starts here</button>}
            {!battle.exitSquare && <button className="wb-btn" onClick={() => { s.updateBattleMap(id, { exitSquare: at }); set({ sel: { kind: 'exit' } }); }}>The way out</button>}
            <button className="wb-btn" title="A tower, a gate, a statue: fights close to it get their own background" onClick={() => addLandmark(at)}>A landmark</button>
          </div>
        </>
      )}
      {town && (
        <>
          <h3>Mouse village</h3>
          {readyPeople(MICE, at)}
          <details><summary>Someone new, not drawn yet</summary><div className="stack">
            {readyPeople(READY, at)}
            <button className="wb-btn" onClick={() => addThing('person', { name: 'Villager', color: '#2759c4', accent: '#f0c44d' }, at)}>+ Someone else</button>
          </div></details>
          <div className="choice-list">
            <button className="wb-btn" onClick={() => addDoor(at)}>A door to another map</button>
            {THINGS.slice(0, 2).map(thingButton(at))}
          </div>
          <details><summary>Copy someone you already made</summary><VillagerPicker onPick={(from, x) => copyVillager(from, x, at)} /></details>
          <details><summary>A hero or monster from the cast</summary><PersonPicker people={s.characters} onPick={(c) => addFromCast(c, at)} /></details>
          <details><summary>Furniture, crates and the starting square</summary><div className="choice-list">
            {THINGS.slice(2).map(thingButton(at))}
            <button className="wb-btn" onClick={() => { s.updateTownMap(id, { start: at }); set({ sel: { kind: 'player' } }); }}>The player starts here</button>
          </div></details>
        </>
      )}
      {world && <div><button className="wb-btn wb-btn-primary" onClick={() => addDoor(at)}>+ A place to visit</button></div>}
    </div>
  );

  const events = links.filter((l) => !(town && ['talk', 'look', 'chest', 'crate'].includes(l.when) && l.target));
  const nothingChosen = (
    <div className="stack">
      <p className="muted">{world ? 'Click an empty square to put a place there.' : battle ? 'Click an empty square to put a monster or a hero there.' : 'Click an empty square to put someone or something there.'} Click what is there to change it, or drag it to move it.</p>
      {battle && battleProblems(battle, s.characters, s.tiles).map((p) => <span key={p} className="warn-text">{p}</span>)}
      {battle && <HowHardPanel key={battle.id} battle={battle} />}
      {!world && (
        <>
          <h2>What happens here</h2>
          <div className="steps">{events.map((l) => <EventCard key={l.id} link={l} open={openEvent === l.id} onToggle={() => setOpenEvent(openEvent === l.id ? null : l.id)} />)}</div>
          <div><button className="wb-btn" onClick={() => setOpenEvent(s.addLink(battle ? { mapId: id, when: 'turn', turn: 1, steps: [] } : { mapId: id, when: 'enter', steps: [] }, `${id}_scene`))}>+ Something happens</button></div>
        </>
      )}
    </div>
  );

  return (
    <main className="place">
      <MapTree id={id} />
      <section className="canvas" aria-label={map.name}>
        <TextField title label="Name of this map" value={map.name} onCommit={rename} />
        <div className="tools">
          <div className="switch" role="group" aria-label="What to work on">
            {([['tiles', 'Tiles'], ['people', world ? 'Places' : battle ? 'Monsters and heroes' : 'People and things'], ['starting', 'How it starts'], ['winning', 'Winning'], ['settings', 'Map settings']] as const).filter(([k]) => battle || (k !== 'winning' && k !== 'starting')).map(([k, label]) => <button key={k} aria-pressed={layer === k} onClick={() => set({ layer: k })}>{label}</button>)}
          </div>
          {quiet && !stamping && (
            <div className="switch" role="group" aria-label="How to paint">
              {([['pencil', 'Pencil'], ['box', 'Box'], ['fill', 'Fill'], ['erase', 'Erase']] as const).filter(([k]) => !world || k !== 'erase').map(([k, label]) => <button key={k} aria-pressed={tool === k} title={k === 'erase' ? 'Takes away trees and other things. The ground stays.' : undefined} onClick={() => set({ tool: k })}>{label}</button>)}
            </div>
          )}
          {roofs?.some((line) => [...line].some((x) => x !== EMPTY)) && <button className="wb-btn" aria-pressed={lifted} title="Lifts every roof, so you can see and furnish the rooms" onClick={() => set({ lifted: !lifted })}>Roofs off</button>}
          {big && (
            <div className="row">
              <button className="wb-btn" aria-label="Smaller view" disabled={zoom <= 1} onClick={() => set({ zoom: Math.max(1, zoom - 0.5) })}>−</button>
              <button className="wb-btn" aria-label="Bigger view" disabled={zoom >= 4} onClick={() => set({ zoom: Math.min(4, zoom + 0.5) })}>+</button>
            </div>
          )}
          {big && <button className="wb-btn touch-only" aria-pressed={panning} onClick={() => setPanning(!panning)}>Scroll the map</button>}
        </div>
        <div className="map-window">
          <div style={{ width: `${zoom * 100}%`, minWidth: map.cols * 22 }}>
            <MapGrid rows={rows} flat={world} tops={world ? undefined : tops} roofs={roofs} lifted={lifted} marks={marks} pictures={pictures} still={panning} onDown={onDown} onDrag={onDrag} onUp={letGo} onHover={stamp ? setHover : undefined} onCopy={quiet && !stamping ? (c, r) => { const cover = lifted ? EMPTY : roofs?.[r]?.[c] ?? EMPTY; const code = cover !== EMPTY ? cover : topAt(map, c, r) ?? rows[r][c]; if (tiles.some((t) => t.code === code)) set({ brush: code, tool: tool === 'erase' ? 'pencil' : tool }); } : undefined} />
          </div>
        </div>
        {quiet && !world && <GroundNotice rows={[...rows, ...tops, ...(roofs ?? [])]} />}
      </section>

      <aside className="side" aria-label={quiet ? 'Tiles' : 'Details'}>
        {quiet && !world && (
          <div className="switch" role="group" aria-label="What to place">
            <button aria-pressed={!stamping} onClick={() => { set({ stamps: undefined }); setLifting(null); }}>Tiles</button>
            <button aria-pressed={stamping} title="Whole houses and other pieces you use again and again" onClick={() => set({ stamps: true })}>Stamps</button>
          </div>
        )}
        {stamping && <Stamps chosen={doing.stamp} onChoose={(x) => { set({ stamp: x }); setLifting(null); }} lifting={lifting} onLift={setLifting} from={{ ground: rows, tops, roofs }} />}
        {quiet && !stamping && (
          <>
            {!world && <button className="wb-btn wb-btn-primary" onClick={() => setOnTop({ kind: 'newTile' })}>+ New tile</button>}
            <TileShelves
              rows={[...rows, ...tops, ...(roofs ?? [])]} tiles={tiles} brush={tool === 'erase' ? '' : brush} ground={ground}
              onBrush={(code) => set({ brush: code, tool: tool === 'erase' ? 'pencil' : tool })}
              sets={world ? undefined : { names: allSets, now: tileSet, onPick: openSet, onRename: (to) => s.renameTileSet(tileSet, to) }}
            />
            <section className="brush stack" aria-label={brushTile.name}>
              <div className="between"><h2>{brushTile.name}</h2><button className="wb-btn" onClick={() => setOnTop({ kind: 'tile', id: brushTile.id })}>Edit</button></div>
              {!world && <details key={brushTile.id} open={justMade === brushTile.code || undefined}><summary>Colors</summary><TileColours key={brushTile.id} tile={brushTile} ground={brushTile.stands ? undefined : ground} onPreview={setPreview} /></details>}
            </section>
          </>
        )}
        {layer === 'people' && (
          thing && town ? <ThingPanel key={thing.id} thing={thing} mapId={id} onChange={(p) => changeThing(thing.id, p)} onGone={clear} onCast={(c) => setOnTop({ kind: 'cast', id: c })} onItem={(i) => setOnTop({ kind: 'item', id: i })} onPictures={() => setOnTop({ kind: 'villager', id: thing.id })} onTalk={(link) => setOnTop({ kind: 'talk', id: thing.id, link })} />
            : door ? <DoorPanel key={door.id} door={door} town={town} onChange={(p) => setPortals(portals.map((x) => (x.id === door.id ? { ...x, ...p } : x)))} onRemove={() => { setPortals(portals.filter((x) => x.id !== door.id)); clear(); }} />
              : landmark && battle ? <LandmarkPanel key={landmark.id} battle={battle} landmark={landmark} onRemove={() => { s.updateBattleMap(id, { landmarks: battle.landmarks?.filter((l) => l.id !== landmark.id) }); clear(); }} />
              : foe && battle && sel?.kind === 'foe' ? <FoePanel key={`${sel.at}${foe.characterId}`} foe={foe} mapName={map.name} strategies={battle.strategies?.[foe.characterId] ?? []} onStrategies={(ids) => { const { [foe.characterId]: _old, ...rest } = battle.strategies ?? {}; const strategies = ids.length ? { ...rest, [foe.characterId]: ids } : rest; s.updateBattleMap(id, { strategies: Object.keys(strategies).length ? strategies : undefined }); }} onEdit={() => setOnTop({ kind: 'cast', id: foe.characterId })} onChange={(p) => s.updateBattleMap(id, { placements: battle.placements.map((x, i) => (i === sel.at ? { ...x, ...p } : x)) })} onRemove={() => { s.updateBattleMap(id, { placements: battle.placements.filter((_, i) => i !== sel.at) }); clear(); }} />
                : sel?.kind === 'start' && battle?.startSquares[sel.at] ? (
                  <div className="stack">
                    <h2>{sel.at === 0 ? 'The leader starts here' : `Hero ${sel.at + 1} starts here`}</h2>
                    <p className="muted">The player picks who comes along at HQ. Drag the square to move it.</p>
                    <div><button className="wb-btn wb-btn-danger" disabled={battle.startSquares.length < 2} onClick={() => { s.updateBattleMap(id, { startSquares: battle.startSquares.filter((_, i) => i !== sel.at) }); clear(); }}>Take it away</button></div>
                  </div>
                ) : sel?.kind === 'exit' && battle?.exitSquare ? (
                  <div className="stack"><h2>The way out</h2><p className="muted">Stepping here leaves the battle and goes back to town.</p><div><button className="wb-btn wb-btn-danger" onClick={() => { s.updateBattleMap(id, { exitSquare: undefined }); clear(); }}>Take it away</button></div></div>
                ) : sel?.kind === 'player' && town ? (
                  <div className="stack"><h2>The player starts here</h2><p className="muted">Used when no door says where they arrive. Drag it to move it.</p></div>
                ) : sel?.kind === 'square' ? squarePanel({ col: sel.col, row: sel.row }) : nothingChosen
        )}
        {layer === 'people' && sel && <div><button className="wb-btn plain" onClick={clear}>{world ? 'Done' : 'Done, show what happens here'}</button></div>}
        {layer === 'starting' && battle && <StartPanel battle={battle} openThing={openThing} openDoor={openDoor} />}
        {layer === 'winning' && battle && <WinPanel battle={battle} />}
        {layer === 'settings' && <MapSettings id={id} fill={ground?.code ?? 'G'} />}
      </aside>

      {onTop && (
        <Over title="Make something for this map" back={map.name} onClose={() => setOnTop(null)}>
          {onTop.kind === 'newTile' && ground && <NewTile ground={ground} set={tileSet} onDone={(code) => { setJustMade(code); set({ layer: 'tiles', brush: code, tool: tool === 'box' ? tool : 'pencil' }); setOnTop(null); }} />}
          {onTop.kind === 'tile' && <div className="narrow"><Tiles id={onTop.id} alone /></div>}
          {onTop.kind === 'cast' && <div className="narrow"><CharacterPage id={onTop.id} onGone={() => setOnTop(null)} /></div>}
          {onTop.kind === 'item' && <div className="narrow"><Items id={onTop.id} alone done={{ label: !thing ? 'Done' : thing.kind === 'chest' ? 'Put it in the chest' : `Sell it at ${thing.name}'s shop`, run: () => setOnTop(null) }} /></div>}
          {onTop.kind === 'talk' && town?.things.some((t) => t.id === onTop.id) && <TalkPage thing={town.things.find((t) => t.id === onTop.id)!} mapId={id} start={onTop.link} />}
          {onTop.kind === 'villager' && town?.things.some((t) => t.id === onTop.id) && <div className="narrow"><VillagerPictures mapId={id} thing={town.things.find((t) => t.id === onTop.id)!} onChange={(p) => changeThing(onTop.id, p)} /></div>}
        </Over>
      )}
    </main>
  );
}

const SIDES: Array<[keyof Edges, string]> = [['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']];

function MapSettings({ id, fill }: { id: string; fill: string }) {
  const s = useWorkbenchStore();
  const battle = s.battleMaps.find((m) => m.id === id);
  const town = s.townMaps.find((m) => m.id === id);
  const map = battle ?? town ?? s.worldMap;
  const [problem, setProblem] = useState<string | null>(null);
  const kind = battle ? 'battleMaps' as const : 'townMaps' as const;
  const list = battle ? s.battleMaps : s.townMaps;
  const resize = (by: Partial<Edges>) => {
    const next = resizeMap(s, id, { left: 0, right: 0, top: 0, bottom: 0, ...by }, fill);
    if ('problem' in next) return setProblem(next.problem ?? null);
    setProblem(null);
    useWorkbenchStore.setState(next);
  };
  const setMusic = (bgmTrackId: string | undefined) => {
    if (battle) s.updateBattleMap(id, { bgmTrackId });
    else if (town) s.updateTownMap(id, { bgmTrackId });
    else s.updateWorldMap({ bgmTrackId });
  };
  return (
    <div className="stack">
      {town?.kind === 'hq' ? <p className="muted">HQ always stays the same size.</p> : (
        <section className="stack" aria-label="Size">
          <h2>Size</h2>
          <div className="fields">
            <NumberField key={`w${map.cols}`} label="Squares across" min={MAP_LIMITS.least} max={MAP_LIMITS.most} value={map.cols} onCommit={(v) => resize({ right: v - map.cols })} />
            <NumberField key={`h${map.rows}`} label="Squares down" min={MAP_LIMITS.least} max={MAP_LIMITS.most} value={map.rows} onCommit={(v) => resize({ bottom: v - map.rows })} />
          </div>
          {problem && <span className="warn-text" role="alert">{problem}</span>}
          <details>
            <summary>Choose which side</summary>
            <div className="sides">{SIDES.map(([side, label]) => <div key={side} className="between"><span>{label}</span><span className="row"><button className="wb-btn" aria-label={`Take one away: ${label}`} onClick={() => resize({ [side]: -1 })}>−</button><button className="wb-btn" aria-label={`Add one: ${label}`} onClick={() => resize({ [side]: 1 })}>+</button></span></div>)}</div>
          </details>
        </section>
      )}
      <MapSong name={map.name} battle={battle} role={!town ? 'world_map' : town.kind === 'hq' ? 'hq' : 'town'} value={map.bgmTrackId} onChange={setMusic} />
      {battle && <BattleBackdrops battle={battle} />}
      {(battle || town) && (
        <>
          <details><summary>Where it comes in the story</summary><InTheStory refId={id} map={{ kind: battle ? 'battle' : 'town', name: map.name }} /></details>
          <div className="row">
            <button className="wb-btn" onClick={() => go(`place/${s.copyEntity(kind, id)}`)}>Make a copy</button>
            {list.length > 1 && <DeleteButton what="map" uses={usesOf(s, kind, id)} onDelete={() => { s.removeEntity(kind, id); go(`place/${list.find((m) => m.id !== id)!.id}`); }} />}
          </div>
        </>
      )}
    </div>
  );
}
