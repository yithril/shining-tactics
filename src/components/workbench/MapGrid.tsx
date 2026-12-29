import { useMemo, useRef, type ReactNode } from 'react';
import { EMPTY, roofsOf, topsOf } from '../../engine/layers';
import { lookOf } from '../../engine/looks';
import { dressed } from '../../engine/townEngine';
import { paintPlaceholderTile } from '../../game/tileArt';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { MapPicture } from '../Figure';
import { useGroundPicture } from './groundPicture';
import { AssetThumb } from './ui';
import type { TileDef, TownThing } from '../../schemas/gameSchemas';

const drawn = new Map<string, string>();

/** The tile's approved picture, or the same stand-in drawing the game uses. */
export function tilePicture(tile: TileDef, file?: string): string {
  if (file) return file;
  const key = `${tile.id}|${tile.stands}|${Object.values(tile.palette).join()}`;
  let url = drawn.get(key);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    paintPlaceholderTile(canvas.getContext('2d')!, tile);
    url = canvas.toDataURL();
    drawn.set(key, url);
  }
  return url;
}

export function useTilePictures(): Map<string, string> {
  const tiles = useWorkbenchStore((s) => s.tiles);
  const assets = useWorkbenchStore((s) => s.approvedAssets);
  return useMemo(
    () => new Map(tiles.map((t) => [t.code, tilePicture(t, assets.find((a) => a.id === t.assetId)?.file)])),
    [tiles, assets],
  );
}

export interface MapMark {
  key: string;
  col: number;
  row: number;
  label?: string;
  selected?: boolean;
  faded?: boolean;
  node?: ReactNode;
  /** Colours the square's edge. */
  ring?: string;
  /** Lets the keyboard choose it too. */
  onPick?: () => void;
  name?: string;
  /** Covers more than one square. */
  cols?: number;
  rows?: number;
}

/** Any map, with things on top. Reports the square under the pointer. */
export function MapGrid({ rows, tops, roofs, lifted, marks = [], onDown, onDrag, onUp, onCopy, onHover, still, pictures, flat }: {
  rows: readonly string[];
  /** What stands on the ground. */
  tops?: readonly string[];
  /** Roofs, doors and windows, unless they are lifted to show the rooms. */
  roofs?: readonly string[];
  lifted?: boolean;
  marks?: readonly MapMark[];
  onDown?: (col: number, row: number) => void;
  onDrag?: (col: number, row: number) => void;
  onUp?: () => void;
  /** Where the pointer is while nothing is pressed, or null once it has left. */
  onHover?: (at: { col: number; row: number } | null) => void;
  /** Right click: copies the tile under the pointer. */
  onCopy?: (col: number, row: number) => void;
  /** Lets a finger scroll the map instead. */
  still?: boolean;
  /** The world map is drawn without soft edges. */
  flat?: boolean;
  /** Swap in other tile pictures, to try new art. */
  pictures?: Map<string, string>;
}) {
  const own = useTilePictures();
  const shown = pictures ?? own;
  const ground = useGroundPicture(rows, tops, shown, !flat, roofs, lifted);
  const box = useRef<HTMLDivElement | null>(null);
  const last = useRef('');
  const cols = rows[0]?.length ?? 15;
  const squareAt = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    const col = Math.max(0, Math.min(cols - 1, Math.floor(((e.clientX - r.left) / r.width) * cols)));
    const row = Math.max(0, Math.min(rows.length - 1, Math.floor(((e.clientY - r.top) / r.height) * rows.length)));
    return { col, row };
  };
  const squares = useMemo(() => rows.flatMap((line, r) => [...line].map((code, c) => <i key={`${c}_${r}`} className="wb-pixel" style={{ backgroundImage: `${tops && (tops[r]?.[c] ?? EMPTY) !== EMPTY ? `url("${shown.get(tops[r][c]) ?? ''}"), ` : ''}url("${shown.get(code) ?? ''}")` }} />)), [rows, tops, shown]);
  const place = (col: number, row: number, wide = 1, high = 1) => ({ left: `${(col / cols) * 100}%`, top: `${(row / rows.length) * 100}%`, width: `${(100 * wide) / cols}%`, height: `${(100 * high) / rows.length}%` });
  return (
    <div
      ref={box}
      className="map-grid"
      data-live={Boolean(onDown) && !still}
      style={{ aspectRatio: `${cols} / ${rows.length}`, gridTemplateColumns: `repeat(${cols}, 1fr)` }}
      onContextMenu={onCopy && ((e) => { e.preventDefault(); const at = squareAt(e); onCopy(at.col, at.row); })}
      onPointerDown={onDown && !still ? ((e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const s = squareAt(e);
        last.current = `${s.col},${s.row}`;
        onDown(s.col, s.row);
      }) : undefined}
      onPointerMove={(onDrag || onHover) && ((e) => {
        const s = squareAt(e);
        if (!last.current) { onHover?.(s); return; }
        const key = `${s.col},${s.row}`;
        if (key === last.current) return;
        last.current = key;
        onDrag?.(s.col, s.row);
      })}
      onPointerLeave={onHover && (() => onHover(null))}
      onPointerUp={() => { last.current = ''; onUp?.(); }}
      onPointerCancel={() => { last.current = ''; onUp?.(); }}
    >
      {squares}
      {!flat && <canvas ref={ground} className="wb-pixel map-ground" />}
      {marks.map((m) => (
        <div key={m.key} className="map-mark" data-selected={m.selected} data-faded={m.faded} style={{ ...place(m.col, m.row, m.cols, m.rows), outlineColor: m.ring }} data-ring={Boolean(m.ring)}>
          {m.node}
          {m.onPick && <button aria-label={m.name} onClick={(e) => { if (e.detail === 0) m.onPick!(); }} />}
          {m.label && <span data-edge={m.col === 0 ? 'left' : m.col === cols - 1 ? 'right' : undefined} data-top={m.row === 0 || undefined}>{m.label}</span>}
        </div>
      ))}
    </div>
  );
}

const R = ({ x, y, w, h, c }: { x: number; y: number; w: number; h: number; c: string }) => <rect x={x} y={y} width={w} height={h} fill={c} />;

/** The same simple drawings the game uses for things without a picture. */
export function ThingIcon({ thing: own }: { thing: Pick<TownThing, 'kind' | 'look' | 'color' | 'accent' | 'assetId' | 'characterId' | 'asleep' | 'sleepAssetId'> }) {
  const characters = useWorkbenchStore((s) => s.characters);
  const thing = dressed(own, characters);
  const asset = useWorkbenchStore((s) => s.approvedAssets.find((a) => a.id === ((thing.asleep && thing.sleepAssetId) || thing.assetId)));
  const assets = useWorkbenchStore((s) => s.approvedAssets);
  const cast = own.characterId ? characters.find((c) => c.id === own.characterId) : undefined;
  if (asset) return <AssetThumb asset={asset} />;
  if (cast) return <MapPicture look={lookOf(cast)} assets={assets} still />;
  let art: ReactNode;
  if (thing.kind === 'person') {
    art = <><R x={8} y={13} w={16} h={14} c={thing.color ?? '#5a6378'} /><R x={12} y={14} w={8} h={12} c={thing.accent ?? '#f0c44d'} /><R x={10} y={4} w={12} h={10} c="#f2c39e" /><R x={9} y={2} w={14} h={4} c="#4a352a" /></>;
  } else if (thing.kind === 'chest') {
    art = <><R x={5} y={10} w={22} h={16} c="#5c381c" /><R x={7} y={12} w={18} h={12} c="#a36430" /><R x={14} y={15} w={4} h={5} c="#f0c44d" /></>;
  } else if (thing.kind === 'crate') {
    art = <><R x={4} y={5} w={24} h={23} c="#5c3a1f" /><R x={6} y={7} w={20} h={19} c="#9e6a3b" /><R x={6} y={15} w={20} h={2} c="#6e4624" /><R x={15} y={7} w={2} h={19} c="#6e4624" /></>;
  } else if (thing.kind === 'switch') {
    art = <><R x={5} y={5} w={22} h={22} c="#5c6880" /><R x={8} y={8} w={16} h={16} c="#8d9cb8" /></>;
  } else if (thing.kind === 'sign') {
    art = <><R x={14} y={16} w={4} h={13} c="#5c3a1f" /><R x={4} y={6} w={24} h={13} c="#6e4624" /><R x={6} y={8} w={20} h={9} c="#c48b52" /></>;
  } else if (thing.look === 'bookshelf') {
    art = <><R x={2} y={2} w={28} h={28} c="#47301e" /><R x={4} y={4} w={5} h={7} c="#c92e3a" /><R x={11} y={4} w={5} h={7} c="#2759c4" /><R x={20} y={14} w={6} h={7} c="#1f9993" /><R x={6} y={14} w={9} h={7} c="#f0c44d" /></>;
  } else if (thing.look === 'fireplace') {
    art = <><R x={1} y={2} w={30} h={28} c="#6e645c" /><R x={7} y={12} w={18} h={18} c="#1a1410" /><R x={10} y={19} w={12} h={10} c="#ff7b1c" /><R x={13} y={23} w={6} h={6} c="#ffe875" /></>;
  } else if (thing.look === 'barrel') {
    art = <><R x={7} y={6} w={18} h={22} c="#9e6a3b" /><R x={7} y={10} w={18} h={2} c="#3a435c" /><R x={7} y={22} w={18} h={2} c="#3a435c" /></>;
  } else if (thing.look === 'gate') {
    art = <><R x={0} y={2} w={32} h={4} c="#3a435c" />{[2, 9, 16, 23, 28].map((x) => <R key={x} x={x} y={2} w={3} h={28} c="#6c758a" />)}</>;
  } else {
    art = <><R x={4} y={8} w={24} h={19} c="#6c758a" /><R x={7} y={5} w={17} h={5} c="#8d9cb8" /><R x={7} y={10} w={8} h={5} c="#a8b4cc" /></>;
  }
  return <svg viewBox="0 0 32 32" shapeRendering="crispEdges" aria-hidden="true">{art}</svg>;
}

/** Picks a square by clicking it on a small map. */
export function SquarePick({ label, mapId, col, row, none, onChange }: {
  label: string;
  mapId: string;
  col?: number;
  row?: number;
  /** Words for "no square chosen". */
  none?: string;
  onChange: (sq: { col: number; row: number } | undefined) => void;
}) {
  const town = useWorkbenchStore((s) => s.townMaps.find((t) => t.id === mapId));
  const battle = useWorkbenchStore((s) => s.battleMaps.find((t) => t.id === mapId));
  const rows = town?.groundRows ?? battle?.rowsData;
  const map = town ?? battle;
  if (!rows || !map) return null;
  const set = col !== undefined && row !== undefined;
  const marks: MapMark[] = [
    ...(town?.things.map((t) => ({ key: t.id, col: t.col, row: t.row, node: <ThingIcon thing={t} /> })) ?? []),
    ...(battle?.placements.map((p, i) => ({ key: `u${i}`, col: p.col, row: p.row, node: <ThingIcon thing={{ kind: 'person', characterId: p.characterId }} /> })) ?? []),
    ...(set ? [{ key: 'chosen', col, row, ring: '#7af0ff', selected: true }] : []),
  ];
  return (
    <div className="wb-label">
      {label}
      <details className="square-pick" open={(!set && !none) || undefined}>
        <summary className="wb-btn">{set ? `Column ${col + 1}, row ${row + 1}` : (none ?? 'Choose a square')}</summary>
        <MapGrid rows={rows} tops={topsOf(map)} roofs={roofsOf(map)} lifted marks={marks} onDown={(c, r) => onChange({ col: c, row: r })} />
        {none && set && <button className="wb-btn" onClick={() => onChange(undefined)}>{none}</button>}
      </details>
    </div>
  );
}
