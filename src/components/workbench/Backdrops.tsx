import { useEffect, useMemo, useState } from 'react';
import { BACKDROP, placePicture, scenery, type FightPlace } from '../../engine/backdrop';
import { backdropRequest } from '../../engine/heroArt';
import { drawBackdrop } from '../../game/backdropArt';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { BattleMap, Landmark } from '../../schemas/gameSchemas';
import { fresh, makePictures, readPixels, readySend, setKey } from './artTools';
import { BattleStage, foeFor, usePreview } from './BattleStage';
import { usePixelLab } from './heroMaker';
import { useTilePictures } from './MapGrid';
import { PictureMaker } from './PictureMaker';
import { Over } from './placeTools';
import { AssetThumb, Pick, TextField } from './ui';

/** A tile, or a landmark on one battle map. */
export type BackdropOf = { tileId: string; battleId?: string } | { landmarkId: string; battleId: string };

function usePlace(of: BackdropOf) {
  const s = useWorkbenchStore();
  const battle = s.battleMaps.find((b) => b.id === of.battleId);
  const landmark = 'landmarkId' in of ? battle?.landmarks?.find((l) => l.id === of.landmarkId) : undefined;
  const code = landmark && battle?.rowsData[landmark.row]?.[landmark.col];
  const tile = s.tiles.find((t) => ('tileId' in of ? t.id === of.tileId : t.code === code));
  const place = useMemo<FightPlace>(() => ({ tile, landmark, ...scenery(battle, s.tiles, tile) }), [tile, landmark, battle, s.tiles]);
  const set = (id: string | undefined) => {
    const now = useWorkbenchStore.getState();
    if ('tileId' in of) return now.updateTileDef(of.tileId, { fightAssetId: id });
    const b = now.battleMaps.find((x) => x.id === of.battleId)!;
    now.updateBattleMap(b.id, { landmarks: b.landmarks?.map((l) => (l.id === of.landmarkId ? { ...l, assetId: id } : l)) });
  };
  const own = 'landmarkId' in of ? landmark?.assetId : tile?.fightAssetId;
  return { place, set, own, name: landmark?.name ?? tile?.name ?? 'here' };
}

/** The simple scene for a place, as a picture that can be shown or sent. */
function useSimple({ tile, around, rock }: FightPlace): string {
  const pictures = useTilePictures();
  const src = tile && pictures.get(tile.code);
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true;
    const draw = (img?: HTMLImageElement) => live && setUrl(drawBackdrop({ tile, around, rock }, img).toDataURL());
    if (!src) draw();
    else {
      const img = new Image();
      img.src = src;
      img.decode().then(() => draw(img), () => draw());
    }
    return () => { live = false; };
  }, [tile, around, rock, src]);
  return url;
}

export function BackdropPicture({ place }: { place: FightPlace }) {
  const simple = useSimple(place);
  const id = placePicture(place);
  const own = useWorkbenchStore((s) => s.approvedAssets).find((a) => a.id === id);
  return <span className="backdrop">{(own || simple) && <img className="wb-pixel" src={own ? fresh(own) : simple} alt="" />}</span>;
}

/** A small picture of the background. Pressing it opens the page where it is changed. */
export function BackdropButton({ of, back, label }: { of: BackdropOf; back: string; label?: string }) {
  const { place, name, own } = usePlace(of);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="backdrop-button" onClick={() => setOpen(true)} aria-label={`Fight background: ${name}`}><BackdropPicture place={place} /><b>{label ?? name}</b>{!own && <small>Simple scene</small>}</button>
      {open && <Over title="Fight background" back={back} onClose={() => setOpen(false)}><div className="narrow"><BackdropPage of={of} /></div></Over>}
    </>
  );
}

/** Fills the whole screen with someone's own picture, whatever its shape, without losing its colours. */
async function fitted(src: string): Promise<string> {
  const { w, h } = await readPixels(src);
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = BACKDROP.w * 2;
  c.height = BACKDROP.h * 2;
  const k = Math.max(c.width / w, c.height / h);
  const g = c.getContext('2d')!;
  // Pixel pictures that are made bigger stay crisp; big paintings are made smaller smoothly.
  g.imageSmoothingEnabled = k < 1;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, (c.width - w * k) / 2, (c.height - h * k) / 2, w * k, h * k);
  return c.toDataURL('image/png').split(',')[1];
}

function BackdropPage({ of }: { of: BackdropOf }) {
  const s = useWorkbenchStore();
  const { place, set, own, name } = usePlace(of);
  const lab = usePixelLab();
  const simple = useSimple(place);
  const pictures = useTilePictures();
  const [draft, setDraft] = useState<string | null>(null);
  const [fighting, setFighting] = useState(false);
  const isLandmark = 'landmarkId' in of;
  const owner = 'landmarkId' in of ? of.landmarkId : of.tileId;
  const last = s.approvedAssets.find((a) => a.id === own && a.id.startsWith(setKey(owner, 'fight')));
  const words = draft ?? (last?.prompt || (isLandmark ? name : `${name}, under a wide sky with far mountains`));
  const hero = s.characters.find((c) => c.battleArt && c.faction === 'player') ?? s.characters[0];
  const { payload, timing } = usePreview(hero, foeFor(s.characters, hero, false), 'attack');
  const others = s.approvedAssets.filter((a) => a.category === 'scenes' && a.id !== own && a.id.includes('__fight_'));
  return (
    <section className="stack page" aria-label={`Fight background: ${name}`}>
      <div className="between"><h1>{isLandmark ? `Fights near ${name}` : `Fights on ${name}`}</h1><button className="wb-btn wb-btn-primary" onClick={() => setFighting(!fighting)}>{fighting ? 'Stop' : '▶ See a fight here'}</button></div>
      <div className="backdrop-stage">{fighting ? <BattleStage payload={payload} timing={timing} place={place} onDone={() => setFighting(false)} /> : <BackdropPicture place={place} />}</div>
      {!own && <span className="muted">This simple scene is made from {place.tile ? `the ${place.tile.name} tile` : 'the ground'}. Draw or upload one to replace it{isLandmark ? '' : ' in every battle'}.</span>}
      <PictureMaker title="What do they see?" tip="Say what is there and in the distance. Room for the fighters is asked for by itself." owner={owner} slot="fight" category="scenes" prompt={words} plain keepColours kept={null}
        ownLabel="Upload my own" fitOwn={fitted}
        actions={[{ label: 'Draw it', main: true, off: !lab.ready || !words.trim() || !simple, run: async (say) => {
          const layout = await readySend(simple);
          const src = place.tile && pictures.get(place.tile.code);
          const { path, body } = backdropRequest(s.gameStyle, words, { layout, ground: src ? await readySend(src) : undefined });
          return makePictures(path, body, (n) => say(`Drawing… ${n} seconds`));
        } }]}
        onKeep={set}>
        <TextField label="" aria="What do they see?" multiline value={words} placeholder="A ruined tower on a snowy hill at sunset" onDraft={setDraft} onCommit={setDraft} />
      </PictureMaker>
      {lab.why && <span className="warn-text">{lab.why}</span>}
      {others.length > 0 && (
        <details><summary>Use one you already have</summary><div className="backdrop-grid">{others.map((a) => <button key={a.id} className="backdrop-button" aria-label="Use this background" onClick={() => set(a.id)}><span className="backdrop"><AssetThumb asset={a} /></span></button>)}</div></details>
      )}
      {own && <div><button className="wb-btn plain" onClick={() => set(undefined)}>Go back to the simple scene</button></div>}
    </section>
  );
}

const REACH = [{ value: '1', label: 'Right beside it' }, { value: '2', label: 'Near it (2 squares)' }, { value: '4', label: 'Around it (4 squares)' }, { value: '99', label: 'Everywhere in this battle' }];
export function LandmarkPanel({ battle, landmark, onRemove }: { battle: BattleMap; landmark: Landmark; onRemove: () => void }) {
  const s = useWorkbenchStore();
  const set = (p: Partial<Landmark>) => s.updateBattleMap(battle.id, { landmarks: battle.landmarks?.map((l) => (l.id === landmark.id ? { ...l, ...p } : l)) });
  return (
    <div className="stack">
      <TextField label="Landmark" needed value={landmark.name} onCommit={(name) => set({ name })} />
      <Pick label="Fights that show it" value={String(landmark.reach)} groups={REACH} onChange={(v) => set({ reach: Number(v) })} />
      <BackdropButton of={{ landmarkId: landmark.id, battleId: battle.id }} back={battle.name} label="Its background" />
      {!landmark.assetId && <span className="warn-text">Draw or upload its background, or fights here look like any other.</span>}
      <div><button className="wb-btn wb-btn-danger" onClick={onRemove}>Take it away</button></div>
    </div>
  );
}

/** Every background this battle can show: its landmarks, then the ground people can stand on. */
export function BattleBackdrops({ battle }: { battle: BattleMap }) {
  const tiles = useWorkbenchStore((s) => s.tiles);
  const amount = (code: string) => battle.rowsData.join('').split(code).length - 1;
  const ground = tiles.filter((t) => amount(t.code) && Object.values(t.moveCosts).some((c) => c !== null)).sort((a, b) => amount(b.code) - amount(a.code));
  return (
    <section className="stack" aria-label="Fight backgrounds">
      <h2>Fight backgrounds</h2>
      <div className="backdrop-grid">
        {battle.landmarks?.map((l) => <BackdropButton key={l.id} of={{ landmarkId: l.id, battleId: battle.id }} back={battle.name} label={`Near ${l.name}`} />)}
        {ground.map((t) => <BackdropButton key={t.id} of={{ tileId: t.id, battleId: battle.id }} back={battle.name} />)}
      </div>
      <small>For a tower or a gate, click its square under "Monsters and heroes" and add a landmark.</small>
    </section>
  );
}
