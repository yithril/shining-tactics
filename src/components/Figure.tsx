import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cutBehind } from '../engine/portraitCut';
import { ARROW_COLOUR, bowTips, FIST, PULLED, pullTo, splitAtHand, STRING_COLOUR, stringOf, turnedRound } from '../engine/grip';
import { MOVE_SIZE, QUIET_BEAT, restBeat, shownIn } from '../engine/signature';
import { BATTLE_COLS, BATTLE_SIZE, bounce, hover, IDLE_MS, MAP_SIZE, motionOf, POSES, recolor, stepShifts, walkFrame, walkSheet, type Facing, type Look, type Pose, type Weapon } from '../engine/looks';
import { resolveAssetUrl } from '../engine/publish';
import { drawBattleSheet, drawMapSheet, drawShield, drawWeapon, sheetSize, SHIELD_GRIP, STAND_IN_GRIP, standInMarks } from '../game/standIns';
import type { AssetManifestEntry, HandMark } from '../schemas/gameSchemas';

type Assets = readonly AssetManifestEntry[];
type Sheet = HTMLImageElement | HTMLCanvasElement;
const kept = new Map<string, Promise<Sheet>>();

const canvas = (width: number, height: number, paint: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  paint(c.getContext('2d')!);
  return c;
};

/** Loads a picture once, in the hero's promoted colours if they have some. */
function picture(assets: Assets, id: string | undefined, look?: Look): Promise<Sheet> | null {
  const file = assets.find((a) => a.id === id);
  if (!file) return null;
  const swap = look?.drawnIn && !look.fresh?.includes(file.id) ? look : null;
  const key = [file.file, file.createdAt, swap ? JSON.stringify([swap.drawnIn, swap.palette]) : ''].join('|');
  const old = kept.get(key);
  if (old) return old;
  const loading = (async () => {
    const img = new Image();
    img.src = resolveAssetUrl(file.file);
    await img.decode();
    if (!swap) return img;
    return canvas(img.width, img.height, (g) => {
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, img.width, img.height);
      recolor(px.data, swap.drawnIn!, swap.palette);
      g.putImageData(px, 0, 0);
    });
  })();
  if (kept.size > 200) kept.clear();
  kept.set(key, loading);
  return loading;
}

/** Runs `paint` a few times a second while it is on screen. */
function useCanvas(paint: ((g: CanvasRenderingContext2D, now: number) => void) | null, still: boolean, beat = IDLE_MS / 2) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g || !paint) return;
    g.imageSmoothingEnabled = false;
    const draw = () => {
      g.clearRect(0, 0, g.canvas.width, g.canvas.height);
      paint(g, still ? IDLE_MS : performance.now());
    };
    draw();
    if (still) return;
    const timer = window.setInterval(draw, beat);
    return () => window.clearInterval(timer);
  }, [paint, still, beat]);
  return ref;
}

/** The picture as pixels, for sending or cutting up. */
export async function pixelsOf(assets: Assets, id: string, look?: Look): Promise<HTMLCanvasElement | null> {
  const s = await picture(assets, id, look);
  return s && canvas(s.width, s.height, (g) => g.drawImage(s, 0, 0));
}

interface Cut { src: string; painted: boolean }
const cuts = new WeakMap<Sheet, Cut>();
/** Big enough for every place a portrait is shown. */
const PORTRAIT = 640;

/** A portrait without the flat colour it was painted on. The file itself stays as it is. */
function cutPortrait(s: Sheet): Cut {
  const old = cuts.get(s);
  if (old) return old;
  // Small ones are pixel art, which must keep its exact pixels.
  const painted = Math.max(s.width, s.height) > 128;
  const by = painted ? Math.min(1, PORTRAIT / Math.max(s.width, s.height)) : 1;
  const [w, h] = [Math.round(s.width * by), Math.round(s.height * by)];
  const c = canvas(w, h, (g) => {
    g.imageSmoothingQuality = 'high';
    g.drawImage(s, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h);
    const cut = cutBehind(px.data, w, h, painted);
    if (!cut) return;
    px.data.set(cut);
    g.putImageData(px, 0, 0);
  });
  const done = { src: c.toDataURL(), painted };
  cuts.set(s, done);
  return done;
}

/** Someone's face when they talk. */
export function FacePicture({ look, assets, alt = '', style }: { look: Pick<Look, 'portraitAssetId'> & Partial<Look>; assets: Assets; alt?: string; style?: CSSProperties }) {
  const [face, setFace] = useState<Cut | null>(null);
  const key = JSON.stringify(look);
  useEffect(() => {
    let gone = false;
    const own = JSON.parse(key) as Look;
    setFace(null);
    void picture(assets, own.portraitAssetId, own)?.then((s) => !gone && setFace(cutPortrait(s))).catch(() => undefined);
    return () => { gone = true; };
  }, [key, assets]);
  return face ? <img className={face.painted ? undefined : 'wb-pixel'} src={face.src} alt={alt} style={style} /> : null;
}

/** A character as they look on a map, stepping in place. */
export function MapPicture({ look, assets, facing = 'front', frame, size = 64, still = false }: {
  look: Look;
  assets: Assets;
  facing?: Facing;
  /** Show one picture of the nine instead of stepping. */
  frame?: number;
  size?: number;
  still?: boolean;
}) {
  const key = JSON.stringify(look);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  useEffect(() => {
    let gone = false;
    const own = JSON.parse(key) as Look;
    const drawn = () => canvas(MAP_SIZE * 3, MAP_SIZE * 3, (g) => drawMapSheet(g, own));
    void (picture(assets, own.assetId, own) ?? Promise.resolve(drawn())).catch(drawn).then((s) => !gone && setSheet(s));
    return () => { gone = true; };
  }, [key, assets]);
  const [paint, setPaint] = useState<((g: CanvasRenderingContext2D, now: number) => void) | null>(null);
  useEffect(() => {
    if (!sheet) return;
    const cut = walkSheet(sheet.width, sheet.height);
    const shifts = cut && stepShifts(canvas(sheet.width, sheet.height, (g) => g.drawImage(sheet, 0, 0)).getContext('2d')!.getImageData(0, 0, sheet.width, sheet.height).data, sheet.width, cut.size, cut.rows);
    setPaint(() => (g: CanvasRenderingContext2D, now: number) => {
      if (!cut) return g.drawImage(sheet, 0, 0, MAP_SIZE, MAP_SIZE);
      let n = frame ?? walkFrame(facing, now, null);
      if (cut.rows === 1) n %= 3;
      g.drawImage(sheet, (n % 3) * cut.size, Math.floor(n / 3) * cut.size, cut.size, cut.size, ((shifts?.[n] ?? 0) * MAP_SIZE) / cut.size, 0, MAP_SIZE, MAP_SIZE);
    });
  }, [sheet, facing, frame]);
  const ref = useCanvas(paint, still || frame !== undefined);
  return <canvas ref={ref} width={MAP_SIZE} height={MAP_SIZE} className="wb-pixel" style={{ width: size, height: size }} aria-hidden="true" />;
}

/** A character in one battle pose, holding their weapon. */
export function BattlePicture({ look, assets, weapon: holds, hero, pose = 'ready', frame, size = 128, marks: shownMarks, showMark }: {
  look: Look;
  assets: Assets;
  weapon: Weapon;
  hero: boolean;
  pose?: Pose;
  frame?: number;
  size?: number;
  /** Marks being changed right now, in place of the saved ones. */
  marks?: HandMark[];
  /** Shows a dot on what is being moved. */
  showMark?: 'weapon' | 'shield';
}) {
  const weapon: Weapon = look.creature ? { kind: 'none' } : holds;
  const key = JSON.stringify([look, weapon]);
  const [parts, setParts] = useState<{ base: Sheet; baseMarks: HandMark[]; attack: Sheet | null; attackMarks: HandMark[]; held: Sheet | null; shield: Sheet | null; rest: Sheet | null } | null>(null);
  /** Resting, casting and attacking can be drawn only for them. */
  const slot = pose === 'cast' || pose === 'attack' ? pose : 'rest';
  const ownMove = look.moves?.[slot];
  useEffect(() => {
    let gone = false;
    const [l, w] = JSON.parse(key) as [Look, Weapon];
    const motion = motionOf(w.kind);
    void (async () => {
      const art = await (picture(assets, l.battleArt?.assetId, l) ?? null)?.catch(() => null);
      const own = motion === 'swing' ? undefined : l.battleArt?.attacks?.[motion];
      const ownArt = own && (await (picture(assets, own.assetId, l) ?? null)?.catch(() => null));
      const drawn = (m: typeof motion | null) => { const s = sheetSize(m); return canvas(s.width, s.height, (g) => drawBattleSheet(g, l, hero, m)); };
      const held = (await (picture(assets, w.picture?.assetId) ?? null)?.catch(() => null)) ?? (w.kind === 'none' ? null : canvas(64, 64, (g) => drawWeapon(g, w.kind)));
      const shield = w.shield ? ((await (picture(assets, w.shield.picture?.assetId) ?? null)?.catch(() => null)) ?? canvas(64, 64, drawShield)) : null;
      const rest = (await (picture(assets, l.moves?.[slot]?.assetId, l) ?? null)?.catch(() => null)) ?? null;
      if (gone) return;
      const useDrawnAttack = !art && motion !== 'swing';
      setParts({
        base: art ?? drawn(null),
        baseMarks: art ? (l.battleArt?.marks ?? []) : standInMarks(l, hero),
        attack: ownArt ?? (useDrawnAttack ? drawn(motion) : null),
        attackMarks: ownArt ? own!.marks : useDrawnAttack ? standInMarks(l, hero, motion) : [],
        held,
        shield,
        rest,
      });
    })();
    return () => { gone = true; };
  }, [key, assets, hero, slot]);
  const [paint, setPaint] = useState<((g: CanvasRenderingContext2D, now: number) => void) | null>(null);
  useEffect(() => {
    if (!parts) return;
    const grip = weapon.picture ? { x: weapon.picture.gripX, y: weapon.picture.gripY, angle: weapon.picture.angle } : { ...STAND_IN_GRIP, angle: 0 };
    const own = weapon.shield?.picture;
    const strap = own ? { x: own.gripX, y: own.gripY, angle: own.angle } : { ...SHIELD_GRIP, angle: 0 };
    const bow = weapon.kind === 'bow' && weapon.picture ? parts.held : null;
    const tips = bow && bowTips(canvas(bow.width, bow.height, (g) => g.drawImage(bow, 0, 0)).getContext('2d')!.getImageData(0, 0, bow.width, bow.height).data, bow.width, bow.height);
    setPaint(() => (g: CanvasRenderingContext2D, now: number) => {
      g.save();
      if (look.flies && frame === undefined && pose !== 'fallen') {
        if (look.bouncy) {
          const b = bounce(now, 4, 30);
          g.translate(96, 152 + b.y);
          g.rotate(b.tilt);
          g.scale(b.wide, b.tall);
          g.translate(-96, -152);
        } else g.translate(0, hover(now, 14, 3));
      }
      const calm = (pose === 'ready' || pose === 'cast' || pose === 'attack') && frame === undefined && !shownMarks && parts.rest ? ownMove : undefined;
      const n = frame ?? Math.floor(now / 380) % POSES[pose].count;
      const own = pose === 'attack' && parts.attack;
      const sheet = own || parts.base;
      const calmly = calm ? shownIn(calm) : [];
      const at = calm ? calmly[Math.floor(now / (slot === 'rest' ? restBeat(look) : QUIET_BEAT)) % calmly.length] : own ? n : POSES[pose].from + n;
      const size = calm ? MOVE_SIZE : BATTLE_SIZE;
      const edge = 32 - (size - BATTLE_SIZE) / 2;
      const mark = calm ? calm.marks[at] ?? undefined : (shownMarks ?? (own ? parts.attackMarks : parts.baseMarks))[at];
      const cell = sheet.width / (own ? 4 : BATTLE_COLS);
      const body = () => calm ? g.drawImage(parts.rest!, (at * parts.rest!.width) / calm.pictures, 0, parts.rest!.height, parts.rest!.height, edge, edge, size, size) : g.drawImage(sheet, (at % BATTLE_COLS) * cell, Math.floor(at / BATTLE_COLS) * cell, cell, cell, 32, 32, BATTLE_SIZE, BATTLE_SIZE);
      const put = (thing: Sheet | null, spot: { x: number; y: number } | undefined, by: typeof grip, turn: number, part?: 'front' | 'heel') => {
        if (!spot || !thing) return;
        g.save();
        g.translate(edge + spot.x * size, edge + spot.y * size);
        g.rotate(((turn + by.angle) * Math.PI) / 180);
        if (thing === parts.held && turnedRound(weapon.kind, hero)) g.scale(-1, 1);
        // The hand sits at 0, 0, with the blade above it.
        if (part) { g.beginPath(); g.rect(-128, part === 'front' ? -128 : 0, 256, 128); g.clip(); }
        const [w, h] = thing === parts.shield ? [64, 64] : [thing.width, thing.height];
        g.drawImage(thing, -by.x * w, -by.y * h, w, h);
        g.restore();
      };
      const hand = (part?: 'front' | 'heel') => put(parts.held, mark, grip, mark?.angle ?? 0, part);
      /** The body once more, only around the hand, so the fingers close over the handle. */
      const fist = () => {
        if (!mark || !parts.held) return;
        g.save();
        g.beginPath();
        g.rect(edge + mark.x * size - FIST, edge + mark.y * size - FIST, FIST * 2, FIST * 2);
        g.clip();
        body();
        g.restore();
      };
      const pull = own && at === PULLED && mark ? pullTo(mark, size) : undefined;
      /** The string, and the arrow on it while it is pulled. */
      const string = () => {
        if (!tips || !bow || !mark) return;
        const lines = stringOf(tips, grip, { w: bow.width, h: bow.height }, mark.angle + grip.angle, turnedRound(weapon.kind, hero), pull);
        const draw = (points: ReadonlyArray<{ x: number; y: number }>, colour: number, width: number) => {
          g.strokeStyle = `#${colour.toString(16).padStart(6, '0')}`;
          g.lineWidth = width;
          g.beginPath();
          points.forEach((p) => g.lineTo(edge + mark.x * size + p.x, edge + mark.y * size + p.y));
          g.stroke();
        };
        draw(lines.string, STRING_COLOUR, 1);
        if (lines.arrow) draw(lines.arrow, ARROW_COLOUR, 2);
      };
      if (mark?.behind) { string(); hand(); body(); } else if (splitAtHand(weapon.kind)) { hand('heel'); body(); hand('front'); fist(); } else { if (pull) string(); body(); hand(); if (!pull) string(); fist(); }
      put(parts.shield, mark?.shield, strap, 0);
      g.restore();
      const dot = showMark === 'shield' ? mark?.shield : showMark && mark;
      if (dot) {
        g.fillStyle = '#ff3d8b';
        g.fillRect(32 + dot.x * BATTLE_SIZE - 4, 32 + dot.y * BATTLE_SIZE - 4, 8, 8);
      }
    });
  }, [parts, pose, frame, shownMarks, showMark, weapon.kind, weapon.picture, weapon.shield, hero, look.flies, ownMove, slot]);
  const ref = useCanvas(paint, frame !== undefined, look.flies || ownMove ? QUIET_BEAT / 2 : undefined);
  // The canvas has room around the body so a long weapon is not cut off.
  return <canvas ref={ref} width={BATTLE_SIZE + 64} height={BATTLE_SIZE + 64} className="wb-pixel" style={{ width: size, height: size }} aria-hidden="true" />;
}
