import type Phaser from 'phaser';
import { MOTION_FRAMES, motionFrame } from '../engine/artStyle';
import { EMPTY } from '../engine/layers';
import { paintGround, SQUARE, standingOn } from '../engine/terrain';
import type { TileDef } from '../schemas/gameSchemas';

const MOTION_KEY = 'shining_tactics_moving_tiles';

export function movingTilesOn(): boolean {
  try {
    const saved = localStorage.getItem(MOTION_KEY);
    if (saved) return saved === 'on';
  } catch {
    // Storage can be blocked; fall through to the system setting.
  }
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function setMovingTiles(on: boolean) {
  try {
    localStorage.setItem(MOTION_KEY, on ? 'on' : 'off');
  } catch {
    // Not saved, but still applies until the page closes.
  }
  window.dispatchEvent(new CustomEvent('moving-tiles', { detail: on }));
}

/** Simple stand-in drawing for a tile that has no picture yet. */
export function paintPlaceholderTile(g: CanvasRenderingContext2D, def: TileDef) {
  const { base, accent, highlight } = def.palette;
  const box = (c: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  if (!def.stands) box(base, 0, 0, 32, 32);
  switch (def.id) {
    case 'grass':
      box(accent, 5, 6, 3, 2); box(accent, 20, 18, 3, 2); box(highlight, 12, 24, 2, 2);
      break;
    case 'road':
      box(accent, 3, 6, 7, 4); box(accent, 18, 14, 8, 4); box(highlight, 3, 6, 5, 1);
      break;
    case 'bridge':
      box('#1b5ca8', 0, 0, 32, 32); box(base, 0, 4, 32, 24);
      for (let i = 0; i < 4; i++) box(accent, i * 8, 6, 6, 20);
      box(highlight, 0, 1, 32, 4); box(highlight, 0, 27, 32, 4);
      break;
    case 'water':
      box(highlight, 4, 8, 7, 2); box(highlight, 19, 21, 6, 2); box(accent, 14, 14, 9, 2); box(accent, 1, 27, 8, 2);
      break;
    case 'frozen_ice':
      box(accent, 2, 2, 28, 28); box(highlight, 4, 5, 10, 2); box(highlight, 18, 16, 8, 2);
      break;
    case 'mountain':
      box('#347d43', 0, 0, 32, 32); box(base, 3, 18, 26, 12); box(accent, 7, 10, 18, 14); box(highlight, 11, 4, 10, 8);
      break;
    case 'cobble':
      box(accent, 2, 2, 13, 12); box(accent, 17, 17, 13, 12); box(highlight, 0, 30, 32, 2);
      break;
    case 'wood_floor':
      for (let y = 0; y < 32; y += 8) box(accent, 0, y, 32, 1);
      box(highlight, 8, 2, 1, 5); box(highlight, 22, 18, 1, 5);
      break;
    case 'hall_floor':
      box(accent, 0, 0, 32, 1); box(accent, 0, 0, 1, 32); box(highlight, 3, 3, 26, 1);
      break;
    case 'doorway':
      box('#6e645c', 0, 0, 32, 32); box(accent, 4, 2, 24, 30); box(base, 7, 5, 18, 27); box(highlight, 21, 18, 2, 3);
      break;
    case 'stone_wall':
      for (let y = 0; y < 32; y += 8) {
        box(accent, 0, y + 7, 32, 1);
        for (let x = (y / 8) % 2 ? 4 : 12; x < 32; x += 16) box(accent, x, y, 1, 7);
      }
      box(highlight, 0, 0, 32, 1);
      break;
    case 'blue_roof':
    case 'red_roof':
      for (let y = 0; y < 32; y += 8) {
        box(accent, 0, y + 6, 32, 2);
        for (let x = (y / 8) % 2 ? 0 : 8; x < 32; x += 16) box(highlight, x, y + 1, 6, 1);
      }
      break;
    case 'tree':
      box('#5e3d24', 13, 19, 6, 9); box(accent, 4, 11, 24, 11); box(highlight, 8, 3, 16, 11);
      break;
    case 'fountain':
      if (!def.stands) box('#b39a76', 0, 0, 32, 32);
      box(base, 2, 4, 28, 24); box(accent, 5, 7, 22, 18); box(highlight, 11, 11, 10, 8);
      break;
    case 'pillar':
      box(accent, 9, 2, 14, 28); box(highlight, 11, 2, 3, 28); box(accent, 6, 26, 20, 5); box(accent, 6, 1, 20, 4);
      break;
    default:
      if (def.stands) box(base, 5, 6, 22, 22);
      box(accent, 6, 8, 5, 3); box(accent, 20, 20, 5, 3); box(highlight, 14, 14, 2, 2);
  }
}

/** How far down a SQUARE by SQUARE picture its lowest dot is, from 0 to 1. */
export function feetIn(px: ArrayLike<number>): number {
  for (let i = SQUARE * SQUARE - 1; i >= 0; i--) if (px[i * 4 + 3] > 40) return (Math.floor(i / SQUARE) + 1) / SQUARE;
  return 1;
}

const stillKey = (id: string) => `tile_${id}`;

/**
 * Draws tiles for battles and towns alike: the approved picture if there is one,
 * the stand-in otherwise, with movement worked out here instead of extra art.
 */
export class TileArt {
  private images: Array<{ img: Phaser.GameObjects.Image; id: string }> = [];
  private moving = new Set<string>();
  private frame = 0;
  private on = movingTilesOn();
  private readonly scene: Phaser.Scene;
  private readonly tiles: readonly TileDef[];
  private extras: Phaser.GameObjects.Image[] = [];
  private readonly feet = new Map<string, number>();

  constructor(scene: Phaser.Scene, tiles: readonly TileDef[]) {
    this.scene = scene;
    this.tiles = tiles;
    const onToggle = (e: Event) => {
      this.on = Boolean((e as CustomEvent).detail);
      this.frame = 0;
      this.show();
    };
    window.addEventListener('moving-tiles', onToggle);
    const off = () => window.removeEventListener('moving-tiles', onToggle);
    scene.events.once('shutdown', off);
    scene.events.once('destroy', off);
    scene.time.addEvent({
      delay: 180,
      loop: true,
      callback: () => {
        if (!this.on || !this.moving.size) return;
        this.frame = (this.frame + 1) % MOTION_FRAMES;
        this.show();
      },
    });
  }

  private prepare(def: TileDef) {
    const key = stillKey(def.id);
    if (this.scene.textures.exists(key)) return;
    const artKey = `asset_${def.assetId}`;
    const art = def.assetId && this.scene.textures.exists(artKey)
      ? (this.scene.textures.get(artKey).getSourceImage() as HTMLImageElement)
      : null;
    const w = art?.width ?? 32;
    const h = art?.height ?? 32;
    const make = (k: string) => this.scene.textures.createCanvas(k, w, h)!;
    const still = make(key);
    if (art) still.context.drawImage(art, 0, 0);
    else paintPlaceholderTile(still.context, def);
    still.refresh();
    if (!def.motion || def.motion === 'none') return;
    const src = still.context.getImageData(0, 0, w, h).data;
    for (let f = 1; f < MOTION_FRAMES; f++) {
      const tex = make(`${key}_${f}`);
      tex.context.putImageData(new ImageData(new Uint8ClampedArray(motionFrame(src, w, h, def.motion, f)), w, h), 0, 0);
      tex.refresh();
    }
    this.moving.add(def.id);
  }

  private show() {
    for (const { img, id } of this.images) {
      if (this.moving.has(id)) img.setTexture(this.frame ? `${stillKey(id)}_${this.frame}` : stillKey(id)).setDisplaySize(32, 32);
    }
  }

  clear() {
    for (const { img } of this.images) img.destroy();
    for (const img of this.extras) img.destroy();
    this.images = [];
    this.extras = [];
  }

  /** The ground of a whole map and everything standing on it, as rows of tile codes. */
  drawMap(ground: readonly string[], tops: readonly string[]) {
    this.clear();
    const byCode = new Map(this.tiles.map((t) => [t.code, t]));
    const pictures = new Map<string, Uint8ClampedArray>();
    const pixels = (code: string) => {
      const def = byCode.get(code);
      if (!def) return undefined;
      let px = pictures.get(code);
      if (!px) pictures.set(code, (px = this.pixelsOf(def)));
      return px;
    };
    const soft = paintGround(ground, tops, this.tiles, pixels);
    (soft?.base ?? ground).forEach((line, r) => [...line].forEach((code, c) => this.draw(byCode.get(code), c, r)));
    if (soft) {
      const key = 'soft_ground';
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
      const tex = this.scene.textures.createCanvas(key, soft.w, soft.h)!;
      tex.context.putImageData(new ImageData(soft.data, soft.w, soft.h), 0, 0);
      tex.refresh();
      this.extras.push(this.scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(soft.w / 2, soft.h / 2).setDepth(0));
    }
    for (const s of standingOn(tops, this.tiles)) {
      const def = byCode.get(s.code)!;
      if (!def.forest) { this.draw(def, s.x - 0.5, s.y - 1); continue; }
      this.prepare(def);
      const img = this.scene.add.image(s.x * 32, s.y * 32, stillKey(def.id)).setOrigin(0.5, this.feetOf(def)).setDisplaySize(32 * s.size, 32 * s.size).setFlipX(s.flip).setDepth(0);
      const light = Math.round(255 * s.light);
      this.extras.push(img.setTint((light << 16) | (light << 8) | light));
    }
    this.show();
  }

  private draw(def: TileDef | undefined, col: number, row: number) {
    if (!def) return;
    this.prepare(def);
    const img = this.scene.add.image(col * 32 + 16, row * 32 + 16, stillKey(def.id)).setDisplaySize(32, 32).setDepth(0);
    this.images.push({ img, id: def.id });
  }

  private pixelsOf(def: TileDef): Uint8ClampedArray {
    this.prepare(def);
    const c = document.createElement('canvas');
    c.width = c.height = SQUARE;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.scene.textures.get(stillKey(def.id)).getSourceImage() as HTMLCanvasElement, 0, 0, SQUARE, SQUARE);
    return g.getImageData(0, 0, SQUARE, SQUARE).data;
  }

  /** How far down the picture its lowest dot is. */
  private feetOf(def: TileDef): number {
    let at = this.feet.get(def.id);
    if (at === undefined) this.feet.set(def.id, (at = feetIn(this.pixelsOf(def))));
    return at;
  }

  /** Each square's ground as one letter, the way maps are written. */
  codes(ids: ReadonlyArray<ReadonlyArray<string | null | undefined>>): string[] {
    const byId = new Map(this.tiles.map((t) => [t.id, t.code]));
    return ids.map((line) => line.map((id) => byId.get(id ?? '') ?? EMPTY).join(''));
  }
}
