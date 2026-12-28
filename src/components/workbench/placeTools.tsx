import { useEffect, useRef, useState, type ReactNode } from 'react';
import { mainTile } from '../../engine/resize';
import { findGround, matchTones, moveToGround, NO_TWEAK, soundsLikeAThing, standsOnOf, tweakColours, type Tweak } from '../../engine/ground';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { AssetManifestEntry, CharacterDef, TileDef } from '../../schemas/gameSchemas';
import { call, fresh, keepPicture, toPng, type AssetsAnswer } from './artTools';
import { oneUndo } from './autosave';
import { Face } from './CastPage';
import { usePixelLab } from './heroMaker';
import { MapGrid, useTilePictures } from './MapGrid';
import { keepChanged, makeTiles, ownTile, pixelsAt, TILE_SIZE } from './tileMaker';
import { Tip } from './ui';

/** Opens on top of the map, and goes back to exactly the same spot. */
export function Over({ title, back, onClose, children }: { title: string; back: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // Leaving a text box stores what was typed in it.
      (document.activeElement as HTMLElement | null)?.blur();
      close.current();
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);
  return (
    <div className="over" role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
      <div className="over-bar"><button className="wb-btn wb-btn-primary" onClick={onClose}>‹ Back to {back}</button></div>
      <div className="over-body">{children}</div>
    </div>
  );
}

// ---------- Choosing someone ----------
const SHOWN = 24;
/** Finds someone by name. Only shows a screenful, however big the cast is. */
export function PersonPicker({ people, onPick, first = [] }: { people: readonly CharacterDef[]; onPick: (id: string) => void; first?: readonly string[] }) {
  const [q, setQ] = useState('');
  const words = q.trim().toLowerCase();
  const rank = (c: CharacterDef) => (first.includes(c.id) ? 0 : c.portraitAssetId || c.assetId ? 1 : 2);
  const found = people.filter((c) => c.name.toLowerCase().includes(words)).sort((a, b) => rank(a) - rank(b));
  return (
    <div className="stack">
      {people.length > 6 && <input className="wb-input" type="search" placeholder="Find by name" aria-label="Find by name" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="people">
        {found.slice(0, SHOWN).map((c) => <button key={c.id} onClick={() => onPick(c.id)}><Face c={c} size={56} /><span>{c.name}</span></button>)}
      </div>
      {!found.length && <span className="muted">Nobody by that name.</span>}
      {found.length > SHOWN && <span className="muted">{found.length - SHOWN} more. Type a name to find them.</span>}
    </div>
  );
}

// ---------- Tiles ----------
/** The ground this map is mostly made of. */
export function useMainGround(rows: readonly string[]): TileDef | undefined {
  const tiles = useWorkbenchStore((s) => s.tiles);
  // A ground with a picture is better to match with than a simple drawing.
  const most = (drawn: boolean) => mainTile(rows, (c) => { const t = tiles.find((x) => x.code === c); return Boolean(t && t.moveCosts.foot !== null && (t.assetId || !drawn)); });
  const code = most(true) ?? most(false) ?? 'G';
  return tiles.find((t) => t.code === code);
}

/** All the tiles, in shelves. The ones already on this map come first. */
export function TileShelves({ rows, tiles, brush, onBrush }: { rows: readonly string[]; tiles: readonly TileDef[]; brush: string; onBrush: (code: string) => void }) {
  const pictures = useTilePictures();
  const [q, setQ] = useState('');
  const here = new Set(rows.join(''));
  const found = tiles.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()));
  const shelves = [
    { name: 'On this map', list: found.filter((t) => here.has(t.code)) },
    { name: 'More to walk on', list: found.filter((t) => !here.has(t.code) && t.moveCosts.foot !== null) },
    { name: 'More that block the way', list: found.filter((t) => !here.has(t.code) && t.moveCosts.foot === null) },
  ];
  return (
    <div className="shelves">
      {tiles.length > 24 && <input className="wb-input" type="search" placeholder="Find a tile" aria-label="Find a tile" value={q} onChange={(e) => setQ(e.target.value)} />}
      {shelves.filter((s) => s.list.length).map((s) => (
        <section key={s.name} aria-label={s.name}>
          <h3>{s.name}</h3>
          <div className="tiles">
            {s.list.map((t) => <button key={t.id} title={t.name} aria-label={t.name} aria-pressed={t.code === brush} onClick={() => onBrush(t.code)}><img className="wb-pixel" src={pictures.get(t.code)} alt="" /></button>)}
          </div>
        </section>
      ))}
      {!found.length && <span className="muted">No tile by that name.</span>}
    </div>
  );
}

/** Keeps a changed picture for some tiles, as one undo. */
async function saveTiles(changed: Array<{ tile: TileDef; asset: AssetManifestEntry; pixels: Uint8ClampedArray }>) {
  const done: Array<{ tile: string; asset: string }> = [];
  let approved: AssetManifestEntry[] = [];
  for (const [n, c] of changed.entries()) {
    const kept = await keepChanged(c.asset, c.pixels, n);
    approved = kept.approved;
    done.push({ tile: c.tile.id, asset: kept.id });
  }
  if (!done.length) return;
  const s = useWorkbenchStore.getState();
  s.setApprovedAssets(approved);
  oneUndo(() => s.updateTileDef(done[0].tile, { assetId: done[0].asset }), ...done.slice(1).map((d) => () => s.updateTileDef(d.tile, { assetId: d.asset })));
}

/** Every ground picture we have, to see what a tree or rock was drawn on. */
async function groundsOf(assets: readonly AssetManifestEntry[]) {
  const tiles = assets.filter((a) => a.category === 'tiles' && !standsOnOf(a));
  return Promise.all(tiles.map(async (a) => ({ id: a.id, pixels: await pixelsAt(a.file, TILE_SIZE) })));
}

const pngUrl = (px: Uint8ClampedArray) => `data:image/png;base64,${toPng(px, TILE_SIZE, TILE_SIZE)}`;

/** Changes the chosen tile's colours while you look at the map. */
export function TileColours({ tile, ground, onPreview }: { tile: TileDef; ground?: TileDef; onPreview: (p: { code: string; url: string } | null) => void }) {
  const assets = useWorkbenchStore((s) => s.approvedAssets);
  const pictures = useTilePictures();
  const asset = assets.find((a) => a.id === tile.assetId);
  const around = ground && pictures.get(ground.code);
  const [tweak, setTweak] = useState<Tweak>(NO_TWEAK);
  const [match, setMatch] = useState(false);
  const [parts, setParts] = useState<{ own: Uint8ClampedArray; ground: Uint8ClampedArray | null; under: Uint8ClampedArray | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const tell = useRef(onPreview);
  tell.current = onPreview;

  useEffect(() => {
    let live = true;
    setParts(null);
    setTweak(NO_TWEAK);
    setMatch(false);
    tell.current(null);
    if (!asset) return;
    void (async () => {
      const own = await pixelsAt(asset.file, TILE_SIZE);
      const under = findGround(own, (await groundsOf(assets)).filter((g) => g.id !== asset.id), TILE_SIZE, TILE_SIZE)?.pixels ?? null;
      const now = around && ground.id !== tile.id ? await pixelsAt(around, TILE_SIZE) : null;
      if (live) setParts({ own, under, ground: now });
    })().catch(() => live && setProblem('This picture could not be opened.'));
    return () => { live = false; tell.current(null); };
    // The other pictures only matter when a new tile is chosen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset?.id, around]);

  if (!asset) return <span className="muted">This tile is a simple drawing. Make a picture for it to change its colors here.</span>;
  const changed = match || Boolean(tweak.light || tweak.strength || tweak.hue);
  const result = (m: boolean, t: Tweak) => {
    if (!parts) return null;
    let [px, under] = [parts.own, parts.under];
    if (m && parts.ground) {
      px = under ? moveToGround(px, under, parts.ground) : matchTones(px, parts.ground);
      if (under) under = parts.ground;
    }
    return tweakColours(px, t, under ?? undefined);
  };
  const show = (m: boolean, t: Tweak) => {
    setMatch(m);
    setTweak(t);
    const px = result(m, t);
    onPreview(px && (m || t.light || t.strength || t.hue) ? { code: tile.code, url: pngUrl(px) } : null);
  };
  const keep = async () => {
    const pixels = result(match, tweak);
    if (!pixels) return;
    setBusy(true);
    setProblem(null);
    try {
      await saveTiles([{ tile, asset, pixels }]);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'That did not work.');
    } finally {
      setBusy(false);
    }
  };
  const slider = (key: keyof Tweak, low: string, high: string) => (
    <label className="slider"><span>{low}</span><input type="range" min={-100} max={100} step={5} aria-label={`${low} to ${high}`} value={tweak[key]} disabled={!parts || busy} onChange={(e) => show(match, { ...tweak, [key]: Number(e.target.value) })} /><span>{high}</span></label>
  );
  return (
    <div className="stack">
      {ground && ground.id !== tile.id && <button className="wb-btn" aria-pressed={match} disabled={!parts || busy} onClick={() => show(!match, tweak)}>{match ? `Matched to ${ground.name}` : `Match it to ${ground.name}`}</button>}
      {slider('light', 'Darker', 'Lighter')}
      {slider('strength', 'Paler', 'Stronger')}
      {slider('hue', 'Greener', 'Redder')}
      {changed && <div className="row"><button className="wb-btn wb-btn-primary" disabled={busy} onClick={() => void keep()}>{busy ? 'Keeping…' : 'Keep these colors'}</button><button className="wb-btn plain" onClick={() => show(false, NO_TWEAK)}>Put it back</button></div>}
      {changed && <small>Every map that uses this tile changes too.</small>}
      {problem && <span className="warn-text" role="alert">{problem}</span>}
    </div>
  );
}

/** Notices trees and rocks that were drawn on another ground, and moves them onto this one. */
export function GroundNotice({ rows, ground }: { rows: readonly string[]; ground?: TileDef }) {
  const tiles = useWorkbenchStore((s) => s.tiles);
  const assets = useWorkbenchStore((s) => s.approvedAssets);
  const [odd, setOdd] = useState<Array<{ tile: TileDef; asset: AssetManifestEntry; pixels: Uint8ClampedArray }>>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const here = [...new Set(rows.join(''))].sort().join('');
  const groundAsset = assets.find((a) => a.id === ground?.assetId);
  useEffect(() => {
    let live = true;
    setOdd([]);
    if (!groundAsset) return;
    void (async () => {
      const grounds = await groundsOf(assets);
      const to = await pixelsAt(groundAsset.file, TILE_SIZE);
      const out: typeof odd = [];
      for (const tile of tiles.filter((t) => here.includes(t.code) && t.assetId && t.id !== ground?.id)) {
        const asset = assets.find((a) => a.id === tile.assetId);
        if (!asset || asset.id === groundAsset.id) continue;
        const own = await pixelsAt(asset.file, TILE_SIZE);
        const from = findGround(own, grounds.filter((g) => g.id !== asset.id), TILE_SIZE, TILE_SIZE);
        if (from && from.id !== groundAsset.id && !from.pixels.every((v, i) => v === to[i])) out.push({ tile, asset, pixels: moveToGround(own, from.pixels, to) });
      }
      if (live) setOdd(out);
    })().catch(() => undefined);
    return () => { live = false; };
  }, [assets, tiles, here, groundAsset, ground?.id]);
  if (!odd.length || !ground) return null;
  const names = odd.map((o) => o.tile.name).join(' and ');
  const fix = async () => {
    setBusy(true);
    setProblem(false);
    try { await saveTiles(odd); } catch { setProblem(true); } finally { setBusy(false); }
  };
  return (
    <div className="notice">
      <span>{names} {odd.length > 1 ? 'were' : 'was'} drawn on a different ground than {ground.name}, so you can see square edges.</span>
      <div><button className="wb-btn wb-btn-primary" disabled={busy} onClick={() => void fix()}>{busy ? 'Matching…' : `Match ${odd.length > 1 ? 'them' : 'it'} to ${ground.name}`}</button></div>
      {problem && <span role="alert">That did not work. Is the Workbench still running?</span>}
    </div>
  );
}

const WALKS = [{ id: 'easy', label: 'Easy to walk on', cost: 1 }, { id: 'slow', label: 'Slow to walk on', cost: 2 }, { id: 'no', label: 'Blocks the way', cost: null }] as const;
const NEW = '\u0001';

/** Makes a tile that suits this map, and hands it back ready to paint with. */
export function NewTile({ ground, onDone }: { ground: TileDef; onDone: (code: string) => void }) {
  const s = useWorkbenchStore();
  const pictures = useTilePictures();
  const [what, setWhat] = useState('');
  const [kind, setKind] = useState<boolean | null>(null);
  const [walk, setWalk] = useState<(typeof WALKS)[number]['id'] | null>(null);
  const [made, setMade] = useState<AssetManifestEntry[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const upload = useRef<HTMLInputElement | null>(null);
  const lab = usePixelLab();
  const thing = kind ?? soundsLikeAThing(what);
  const walking = walk ?? (thing ? 'no' : 'easy');
  const chosen = made.find((a) => a.id === picked) ?? made[0];
  const order = { what: what.trim(), thing, ground, around: pictures.get(ground.code)!, style: s.gameStyle };
  const attempt = async (words: string, job: () => Promise<void>) => {
    setBusy(words);
    setProblem(null);
    try { await job(); } catch (err) { setProblem(err instanceof Error ? err.message : 'Something went wrong.'); } finally { setBusy(null); }
  };
  const make = () => attempt('Making 1 of 3…', async () => {
    setMade([]);
    await makeTiles(order, 3, s.approvedAssets.find((a) => a.id === s.gameStyle.masterAssetId)?.file, setBusy, (a) => setMade((m) => [...m, a]));
  });
  const keep = () => attempt('Keeping…', async () => {
    const { approved } = await keepPicture('tiles', chosen.id);
    for (const a of made) if (a.id !== chosen.id) void call<AssetsAnswer>('/api/workbench/assets/discard', { category: 'tiles', id: a.id });
    const now = useWorkbenchStore.getState();
    const name = what.trim() ? what.trim()[0].toUpperCase() + what.trim().slice(1) : 'New tile';
    const cost = WALKS.find((w) => w.id === walking)!.cost;
    let id = '';
    if (approved) now.setApprovedAssets(approved);
    oneUndo(() => { id = now.addTileDef(name); }, () => now.updateTileDef(id, { assetId: chosen.id, moveCosts: { foot: cost, mounted: cost, flyer: 1, aquatic: cost } }));
    onDone(useWorkbenchStore.getState().tiles.find((t) => t.id === id)!.code);
  });
  const g = ground.code;
  const sample = thing ? [g + g + g + NEW + g, g + NEW + g + g + g, g + g + g + g + NEW] : [g + g + NEW + NEW + NEW, g + g + NEW + NEW + NEW, g + g + g + NEW + NEW];
  return (
    <div className="narrow stack">
      <h1>New tile</h1>
      <label className="wb-label">What is it?<input className="wb-input" autoFocus value={what} placeholder="Mossy cobblestone path" onChange={(e) => setWhat(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && lab.ready && what.trim() && !busy) void make(); }} /></label>
      <div className="row" role="group" aria-label="What kind of tile">
        <button className="wb-btn" aria-pressed={!thing} onClick={() => setKind(false)}>Fills the square, like grass or a road</button>
        <button className="wb-btn" aria-pressed={thing} onClick={() => setKind(true)}>Stands on {ground.name}, like a tree</button>
      </div>
      <div className="row">
        <button className="wb-btn wb-btn-primary" disabled={!lab.ready || !what.trim() || Boolean(busy)} onClick={() => void make()}>{busy ?? (made.length ? 'Make 3 others' : 'Make 3 to choose from')}</button>
        <button className="wb-btn" disabled={Boolean(busy)} onClick={() => upload.current?.click()}>Use my own picture</button>
        <input ref={upload} type="file" accept="image/png,image/webp,image/gif" hidden aria-label="My own picture" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void attempt('Opening…', async () => { const a = await ownTile(order, f); setMade((m) => [a, ...m]); setPicked(a.id); }); }} />
      </div>
      {lab.why && <span className="warn-text">{lab.why}</span>}
      {problem && <span className="warn-text" role="alert">{problem}</span>}
      {chosen && (
        <>
          {made.length > 1 && <div className="tiles big">{made.map((a, i) => <button key={a.id} aria-label={`Choice ${i + 1}`} aria-pressed={a.id === chosen.id} onClick={() => setPicked(a.id)}><img className="wb-pixel" src={fresh(a)} alt="" /></button>)}</div>}
          <h2>How it looks on this map</h2>
          <div className="sample"><MapGrid rows={sample} pictures={new Map([...pictures, [NEW, fresh(chosen)]])} /></div>
          <div className="row" role="group" aria-label="Walking">
            {WALKS.map((w) => <button key={w.id} className="wb-btn" aria-pressed={w.id === walking} onClick={() => setWalk(w.id)}>{w.label}</button>)}
          </div>
          <div className="row"><button className="wb-btn wb-btn-primary huge" disabled={Boolean(busy)} onClick={() => void keep()}>Keep it and paint</button><Tip>You can still change its colors a little while you look at the map.</Tip></div>
        </>
      )}
    </div>
  );
}
