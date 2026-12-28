import { useEffect, useRef, useState } from 'react';
import { ART_KINDS, buildArtRequest, checkArt, findClashes, snapToPalette, styleWords, type ArtCheck, type ArtKind } from '../../engine/artStyle';
import { pictureUses } from '../../engine/uses';
import { slugifyGameId } from '../../engine/idRegistry';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { AssetManifestEntry, GameStyle } from '../../schemas/gameSchemas';
import { call, fresh, isSet, palettePng, readPixels, toPng, whyFailed, type AssetsAnswer } from './artTools';
import { MapGrid, ThingIcon, useTilePictures, type MapMark } from './MapGrid';
import { MusicStudio } from './MusicStudio';
import { artName, AssetThumb, EntityList, Heading, Pick, PicturePick, Tabs, TextField, Tip } from './ui';

type ArtTab = 'style' | 'make' | 'library' | 'music';
const KINDS = Object.keys(ART_KINDS) as ArtKind[];

export function AssetStudio({ configured }: { configured: boolean | null }) {
  const [tab, setTab] = useState<ArtTab>('style');
  return (
    <main className="stack">
      <Tabs tabs={[{ id: 'style', label: '1 Game style' }, { id: 'make', label: '2 Make art' }, { id: 'library', label: '3 Your art' }, { id: 'music', label: '4 Music' }]} value={tab} onChange={setTab} />
      {tab === 'style' && <StyleScreen />}
      {tab === 'make' && <MakeScreen configured={configured} />}
      {tab === 'library' && <Library />}
      {tab === 'music' && <MusicStudio />}
    </main>
  );
}

// ---------- 1 Game style ----------
function StyleScreen() {
  const s = useWorkbenchStore();
  const style = s.gameStyle;
  const master = s.approvedAssets.find((a) => a.id === style.masterAssetId);
  const before = useRef<GameStyle | null>(null);
  const set = (patch: Partial<GameStyle>) => s.setGameStyle(patch);
  const lock = () => {
    if (style.locked) {
      before.current = style;
      set({ locked: false });
      return;
    }
    // Older art is only marked when the style really changed.
    const plain = (g: GameStyle) => JSON.stringify([g.look, g.outline, g.light, g.angle, g.palette, g.masterAssetId]);
    const changed = !before.current || plain(before.current) !== plain(style);
    set({ locked: true, version: style.version + (changed ? 1 : 0) });
  };
  return (
    <div className="two">
      <section className="wb-panel stack">
        <div className="between">
          <Heading tip="Set once and used for every picture, so they all look drawn by the same artist. Changing it marks older art so you know what to remake.">Game style</Heading>
          <button className={`wb-btn ${style.locked ? '' : 'wb-btn-gold'}`} onClick={lock}>{style.locked ? 'Unlock to change' : 'Lock this style'}</button>
        </div>
        <fieldset disabled={style.locked} className="stack">
          <TextField label="The look" multiline value={style.look} onCommit={(look) => look.trim() && set({ look })} />
          <div className="fields three">
            <Pick label="Outline" value={style.outline} groups={[{ value: 'colored', label: 'Dark, coloured' }, { value: 'black', label: 'Black' }, { value: 'none', label: 'None' }]} onChange={(v) => set({ outline: v as GameStyle['outline'] })} />
            <Pick label="Light" value={style.light} groups={[{ value: 'top left', label: 'Top left' }, { value: 'top right', label: 'Top right' }, { value: 'straight above', label: 'Straight above' }]} onChange={(v) => set({ light: v as GameStyle['light'] })} />
            <Pick label="Angle" value={style.angle} groups={[{ value: 'tilted', label: 'From above, tilted' }, { value: 'straight down', label: 'Straight down' }]} onChange={(v) => set({ angle: v as GameStyle['angle'] })} />
          </div>
          <Heading tip="Every picture is limited to these colours.">Palette ({style.palette.length} colours)</Heading>
          <div className="palette">
            {style.palette.map((c, i) => (
              <input key={i} type="color" value={c} aria-label={`Colour ${i + 1}`} onChange={(e) => set({ palette: style.palette.map((x, n) => (n === i ? e.target.value : x)) })} />
            ))}
          </div>
          <div className="row">
            <button className="wb-btn" disabled={style.palette.length >= 64} onClick={() => set({ palette: [...style.palette, '#ffffff'] })}>Add colour</button>
            <button className="wb-btn" disabled={style.palette.length <= 2} onClick={() => set({ palette: style.palette.slice(0, -1) })}>Remove last</button>
          </div>
        </fieldset>
      </section>
      <div className="stack">
        <section className="wb-panel stack">
          <Heading tip="One approved picture that shows the look you want. It is sent with every request so new art copies it.">Master picture</Heading>
          {master ? <img className="wb-pixel master" src={master.file} alt="Master picture" /> : <small>None yet. Make a hero you love, keep it, then choose it here.</small>}
          <fieldset disabled={style.locked}><PicturePick label="" kinds={KINDS} value={style.masterAssetId} onChange={(masterAssetId) => set({ masterAssetId })} /></fieldset>
        </section>
        <section className="wb-panel stack">
          <Pick label="PixelLab plan" value={style.tileMaker} groups={[{ value: 'crisp', label: 'Paid' }, { value: 'standard', label: 'Free trial' }]} onChange={(v) => set({ tileMaker: v as GameStyle['tileMaker'] })} />
          <div className="row"><span className="wb-badge">{style.tileMaker === 'crisp' ? 'Tiles 64' : 'Tiles 32, doubled'}</span><span className="wb-badge">Heroes 64</span><span className="wb-badge">Faces 96</span><Tip>Full 64 by 64 tiles need a paid PixelLab plan. On the free trial they are made at 32 and doubled.</Tip></div>
        </section>
      </div>
    </div>
  );
}

interface TilesetAnswer {
  tileset?: { tiles?: Array<{ corners?: Record<string, string>; image?: { base64?: string } }> };
}

/** Waits for a tileset and takes the tile that is plain ground on every corner. */
async function waitForTile(id: string, onWait: (seconds: number) => void): Promise<string> {
  for (let n = 1; n <= 60; n++) {
    await new Promise((r) => window.setTimeout(r, 3000));
    onWait(n * 3);
    const { status, json } = await call<TilesetAnswer>(`/api/pixellab/v2/tilesets/${id}`);
    if (status === 423) continue;
    if (status !== 200) throw new Error(whyFailed(status, json));
    const tiles = json?.tileset?.tiles ?? [];
    const plain = tiles.find((t) => t.corners && Object.values(t.corners).every((c) => c === 'lower')) ?? tiles[0];
    if (plain?.image?.base64) return plain.image.base64;
    throw new Error('PixelLab finished but sent no picture.');
  }
  throw new Error('PixelLab is taking too long. Try again later.');
}


// ---------- 2 Make art ----------
/** Tiles that show one thing remember what they stand on, so the preview can put the same ground around them. */
const standsOnNote = (id: string) => ` [stands on ${id}]`;
const standsOnOf = (a?: AssetManifestEntry) => a?.prompt.match(/ \[stands on (.+)\]$/)?.[1];

/** Puts a picture with a clear background on top of a ground picture. */
async function onGround(base64: string, ground: string, w: number, h: number): Promise<string> {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  for (const src of [ground, `data:image/png;base64,${base64}`]) {
    const img = new Image();
    img.src = src;
    await img.decode();
    g.drawImage(img, 0, 0, w, h);
  }
  return c.toDataURL('image/png').split(',')[1];
}

function MakeScreen({ configured }: { configured: boolean | null }) {
  const s = useWorkbenchStore();
  const style = s.gameStyle;
  const [kind, setKind] = useState<ArtKind>('characters');
  const [subject, setSubject] = useState('');
  const [staging, setStaging] = useState<AssetManifestEntry[]>([]);
  const [shownId, setShownId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState(true);
  const upload = useRef<HTMLInputElement | null>(null);
  /** For tiles: the ground under a single thing, or '' when the tile is the ground itself. */
  const [standsOn, setStandsOn] = useState('');
  /** Which tile gets the picture when it is kept. Null follows what was typed. */
  const [useFor, setUseFor] = useState<string | null>(null);
  const tilePictures = useTilePictures();
  const ground = kind === 'tiles' ? s.tiles.find((t) => t.id === standsOn) : undefined;
  const def = ART_KINDS[kind];
  const clashes = findClashes(subject);

  const take = (json: AssetsAnswer | null) => {
    if (json?.staging) setStaging(json.staging);
    if (json?.approved) s.setApprovedAssets(json.approved);
  };
  useEffect(() => {
    void call<AssetsAnswer>('/api/workbench/assets').then(({ json }) => take(json)).catch(() => undefined);
    // Only when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Cleans a picture up and puts it in the waiting row. */
  const stage = async (base64: string, prompt: string, snap: boolean, n: number) => {
    const { w, h, pixels } = await readPixels(`data:image/png;base64,${base64}`);
    const clean = snap ? snapToPalette(pixels, style.palette) : pixels;
    const under = ground && tilePictures.get(ground.code);
    const scale = !under && def.w / w === def.h / h && Number.isInteger(def.w / w) ? def.w / w : 1;
    const picture = under ? await onGround(toPng(clean, w, h), under, def.w, def.h) : toPng(clean, w, h, scale);
    const id = `${slugifyGameId(subject).slice(0, 28) || kind}_${Date.now().toString(36).slice(-4)}${n}`;
    const { json } = await call<AssetsAnswer>('/api/workbench/assets/stage', {
      category: kind, id, width: under ? def.w : w * scale, height: under ? def.h : h * scale, prompt: ground ? prompt + standsOnNote(ground.id) : prompt, base64: picture, styleVersion: style.version,
    });
    if (!json?.ok) throw new Error(json?.error ?? 'The picture could not be saved.');
    take(json);
    setShownId(id);
  };

  const make = async (count: number) => {
    setError(null);
    try {
      const masterFile = s.approvedAssets.find((a) => a.id === style.masterAssetId)?.file;
      let master: string | undefined;
      if (masterFile) {
        const m = await readPixels(masterFile);
        master = toPng(m.pixels, m.w, m.h);
      }
      const palette = palettePng(style.palette);
      for (let n = 1; n <= count; n++) {
        setBusy(`Making ${n} of ${count}…`);
        const req = buildArtRequest(style, ground ? 'props' : kind, subject, { master, palette }, Math.floor(Math.random() * 1e9));
        const { status, json } = await call<{ image?: { base64?: string }; tileset_id?: string }>(`/api/pixellab${req.path}`, req.body);
        if (status < 200 || status >= 300) throw new Error(whyFailed(status, json));
        const base64 = req.tileset
          ? await waitForTile(json?.tileset_id ?? '', (sec) => setBusy(`Making ${n} of ${count}… ${sec} seconds`))
          : json?.image?.base64;
        if (!base64) throw new Error('PixelLab finished but sent no picture.');
        await stage(base64.replace(/^data:image\/\w+;base64,/, ''), String(req.body.description ?? req.body.lower_description), true, n);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  };

  const useOwn = async (file: File) => {
    setError(null);
    try {
      const url = URL.createObjectURL(file);
      const { w, h, pixels } = await readPixels(url);
      URL.revokeObjectURL(url);
      await stage(toPng(pixels, w, h), `Own picture: ${subject || file.name}`, match, 0);
    } catch {
      setError('That picture could not be opened.');
    }
  };

  const decide = async (a: AssetManifestEntry, keep: boolean) => {
    const { json } = await call<AssetsAnswer>(`/api/workbench/assets/${keep ? 'promote' : 'discard'}`, { category: a.category, id: a.id, targetId: a.id });
    take(json);
    if (keep && json?.ok && a.category === 'tiles' && target) s.updateTileDef(target.id, { assetId: a.id });
    setUseFor(null);
  };

  const waiting = staging.filter((a) => a.category === kind && !isSet(a.id));
  const shown = waiting.find((a) => a.id === shownId) ?? waiting[waiting.length - 1];
  // "a coniferous tree" is most likely meant for Tree.
  const words = `${subject} ${shown?.prompt.split('.')[0] ?? ''}`.toLowerCase();
  const target = s.tiles.find((t) => t.id === (useFor ?? s.tiles.find((x) => words.includes(x.name.toLowerCase()))?.id));

  return (
    <>
      <Tabs tabs={KINDS.map((k) => ({ id: k, label: k === 'tiles' ? 'Map tile' : ART_KINDS[k].label }))} value={kind} onChange={(k) => { setKind(k); setError(null); }} />
      <div className="two">
        <section className="wb-panel stack">
          {kind === 'tiles' && (
            <Pick
              label="What kind of tile?"
              value={standsOn}
              groups={[{ options: [{ value: '', label: 'Ground that fills the square (grass, sand, road)' }] }, { name: 'One thing, such as a tree or rock', options: s.tiles.filter((t) => t.moveCosts.foot !== null || t.assetId).map((t) => ({ value: t.id, label: `One thing on ${t.name}` })) }]}
              onChange={setStandsOn}
            />
          )}
          <label className="wb-label you">
            What is it?
            <input className="wb-input" value={subject} placeholder={ground ? 'tall pine tree' : def.example} onChange={(e) => setSubject(e.target.value)} />
          </label>
          {clashes.length > 0 && <span role="status" className="warn-text">"{clashes.join(', ')}" fights your game style. Take it out.</span>}
          {!style.locked && <span className="warn-text">Lock your game style first, so everything you make matches.</span>}
          {configured === false && <span className="warn-text">Your PixelLab key is missing. Put it in .env.local and start the Workbench again.</span>}
          <div className="row">
            <button className="wb-btn wb-btn-gold" disabled={Boolean(busy) || !configured || !style.locked || !subject.trim()} onClick={() => void make(1)}>{busy ?? 'Generate picture'}</button>
            <button className="wb-btn" disabled={Boolean(busy) || !configured || !style.locked || !subject.trim()} onClick={() => void make(4)}>Generate 4 samples</button>
            <Tip>Each picture uses PixelLab credits, so 4 samples cost four times as much.</Tip>
          </div>
          <div className="row">
            <button className="wb-btn" onClick={() => upload.current?.click()}>Upload my own picture</button>
            <label className="check"><input type="checkbox" checked={match} onChange={(e) => setMatch(e.target.checked)} /> Match my palette</label>
            <input ref={upload} type="file" accept="image/png,image/webp,image/gif" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void useOwn(f); }} />
          </div>
          {error && <div className="wb-subcard warn" role="alert">{error}</div>}
          <details className="locked"><summary>Added for you</summary><p>{styleWords(style, kind)}</p><p>{ART_KINDS[ground ? 'props' : kind].rules}. {def.w} by {def.h} pixels.</p><p>Your palette{style.masterAssetId ? ' and master picture' : ''} go with it.</p></details>
        </section>
        <section className="wb-panel stack">
          {kind === 'tiles' ? (
            <>
              <Heading>Your new tile</Heading>
              <TilePreview asset={shown} />
            </>
          ) : (
            <>
              <Heading tip="New art is shown among art you already have, so anything that does not belong stands out.">Side by side</Heading>
              <SideBySide kind={kind} asset={shown} />
            </>
          )}
          {shown && <Checks asset={shown} palette={style.palette} />}
          {shown && kind === 'tiles' && <Pick label="Use it for" value={target?.id ?? ''} groups={[{ value: '', label: 'Nothing yet' }, ...s.tiles.map((t) => ({ value: t.id, label: t.name }))]} onChange={setUseFor} />}
          {shown && (
            <div className="row">
              <button className="wb-btn wb-btn-success" onClick={() => void decide(shown, true)}>Keep it</button>
              <button className="wb-btn wb-btn-danger" onClick={() => void decide(shown, false)}>Throw away</button>
            </div>
          )}
          {waiting.length > 1 && (
            <div className="row">
              {waiting.map((a) => <button key={a.id} className="wb-btn thumb" aria-pressed={a.id === shown?.id} onClick={() => setShownId(a.id)}><img className="wb-pixel" src={fresh(a)} alt={a.id.replace(/_/g, ' ')} /></button>)}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function Checks({ asset, palette }: { asset: AssetManifestEntry; palette: readonly string[] }) {
  const [checks, setChecks] = useState<ArtCheck[]>([]);
  useEffect(() => {
    let live = true;
    readPixels(fresh(asset)).then(({ w, h, pixels }) => live && setChecks(checkArt(asset.category, w, h, pixels, palette))).catch(() => live && setChecks([]));
    return () => { live = false; };
  }, [asset, palette]);
  // Only what needs a look; a picture that passes says nothing. Ground under a thing may be uploaded art with its own colours.
  return <>{checks.filter((c) => !c.ok && !(standsOnOf(asset) && c.label === 'Only your colours')).map((c) => <span key={c.label} className="warn-text">Check this: "{c.label}" is not true for this picture.</span>)}</>;
}

/** The tile by itself, then how it looks on a map. */
function TilePreview({ asset }: { asset?: AssetManifestEntry }) {
  const tiles = useWorkbenchStore((s) => s.tiles);
  const pictures = useTilePictures();
  if (!asset) return <small>Your tile shows up here.</small>;
  const under = pictures.get(tiles.find((t) => t.id === standsOnOf(asset))?.code ?? '');
  const layers = (n: number) => ({ backgroundImage: `url("${!under || n === 4 ? fresh(asset) : under}")` });
  return (
    <div className="tile-preview">
      <figure><img className="wb-pixel" src={fresh(asset)} alt="The tile by itself" /><figcaption>The tile</figcaption></figure>
      <figure><div className="tile-nine">{Array.from({ length: 9 }, (_, n) => <i key={n} className="wb-pixel" style={layers(n)} />)}</div><figcaption>{under ? 'On the map' : 'Repeated on the map'}</figcaption></figure>
    </div>
  );
}

/** The first town, with the new picture standing in it. */
function SideBySide({ kind, asset }: { kind: ArtKind; asset?: AssetManifestEntry }) {
  const town = useWorkbenchStore((s) => s.townMaps.find((t) => t.kind === 'town') ?? s.townMaps[0]);
  const hero = useWorkbenchStore((s) => s.characters.find((c) => c.isLeader));
  const file = asset && fresh(asset);
  if (kind === 'portraits' || kind === 'scenes') return file ? <img className="wb-pixel" style={{ width: '100%' }} src={file} alt="New art" /> : <small>New art shows up here.</small>;
  const { col, row } = town.start;
  const marks: MapMark[] = [
    ...town.things.map((t) => ({ key: t.id, col: t.col, row: t.row, node: <ThingIcon thing={t} /> })),
    { key: 'hero', col: col - 1, row, node: <ThingIcon thing={{ kind: 'person', color: hero?.spritePalette.primary, accent: hero?.spritePalette.accent, assetId: hero?.assetId }} /> },
    { key: 'new', col: col + 1, row, ring: '#f5cc58', node: file ? <img className="wb-pixel" src={file} alt="New art" /> : null },
  ];
  return <MapGrid rows={town.groundRows} marks={marks} />;
}

// ---------- 3 Your art ----------
function Library() {
  const s = useWorkbenchStore();
  const [id, setId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const a = s.approvedAssets.find((x) => x.id === id) ?? s.approvedAssets[0];
  const older = (x: AssetManifestEntry) => (x.styleVersion ?? 0) < s.gameStyle.version;
  if (!a) return <section className="wb-panel"><small>Pictures you keep show up here.</small></section>;
  const users = pictureUses(s, a.id);
  const sendBack = async () => {
    const { json } = await call<AssetsAnswer>('/api/workbench/assets/demote', { id: a.id });
    if (json?.approved) s.setApprovedAssets(json.approved);
    setMessage(json?.ok ? 'Moved back to Make art.' : (json?.error ?? 'That did not work.'));
  };
  return (
    <div className="list-side">
      <EntityList
        what="a picture"
        groups={KINDS.map((k) => ({ name: ART_KINDS[k].label, items: s.approvedAssets.filter((x) => x.category === k).map((x) => ({ id: x.id, name: artName(x.id), note: older(x) ? 'Older style' : undefined, picture: <AssetThumb asset={x} /> })) }))}
        selectedId={a.id}
        onSelect={(x) => { setId(x); setMessage(null); }}
      />
      <section className="wb-panel stack">
        <div className="row"><h2>{artName(a.id)}</h2>{older(a) && <><span className="wb-badge wb-badge-draft">Older style</span><Tip>Made before the current game style was locked. It still works, but may not match.</Tip></>}</div>
        {a.category === 'tiles' ? <div className="tile-repeat wb-pixel" style={{ backgroundImage: `url("${fresh(a)}")` }} /> : <img className="wb-pixel master" src={fresh(a)} alt={a.id.replace(/_/g, ' ')} />}
        <small>{a.width} by {a.height}</small>
        <Heading>Used by</Heading>
        <div className="steps">{users.map((u) => <div key={u} className="wb-subcard">{u}</div>)}{!users.length && <small>Nothing yet.</small>}</div>
        <div className="row"><button className="wb-btn" disabled={users.length > 0} onClick={() => void sendBack()}>Take it out</button>{users.length > 0 && <Tip>Choose another picture in the places above first.</Tip>}{message && <small role="status">{message}</small>}</div>
      </section>
    </div>
  );
}
