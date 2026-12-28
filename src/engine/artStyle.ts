import type { AssetManifestEntry, GameStyle, TileMotion } from '../schemas/gameSchemas';

export type ArtKind = AssetManifestEntry['category'];

/** The locked rules for each kind of picture. */
export const ART_KINDS: Record<ArtKind, { label: string; w: number; h: number; cutOut: boolean; rules: string; example: string }> = {
  characters: { label: 'Hero or enemy', w: 64, h: 64, cutOut: true, rules: 'One full-body character facing slightly toward the viewer, feet near the bottom edge, both hands empty, no weapons, nothing behind them', example: 'young knight with a red cape' },
  tiles: { label: 'Ground tile', w: 64, h: 64, cutOut: false, rules: 'Flat ground seen from above that fills the whole square evenly and repeats without visible edges, no objects, no borders, no shadows', example: 'mossy stone bricks' },
  props: { label: 'Furniture or prop', w: 64, h: 64, cutOut: true, rules: 'One single object at the same angle and scale as the characters, nothing behind it', example: 'old wooden bookshelf with a candle' },
  items: { label: 'Item', w: 32, h: 32, cutOut: true, rules: 'One single object, centered and easy to read when small, nothing behind it', example: 'silver sword with a blue gem' },
  portraits: { label: 'Portrait', w: 168, h: 224, cutOut: false, rules: 'Close-up portrait from the shoulders up. The head is large and fills most of the picture, and the bottom edge cuts across the upper chest. The head and shoulders are turned a little toward the left side of the picture, looking left. No legs, no feet, no full body. No weapons anywhere, not even on the back. Behind them is one flat, plain green and nothing else, or one flat, plain blue if they are green themselves', example: 'cheerful fairy with short hair' },
  scenes: { label: 'Story picture', w: 320, h: 180, cutOut: false, rules: 'Wide picture that fills the whole frame, main subject in the center, bottom quarter kept simple', example: 'a tiny glowing fairy sitting on an old storybook at night' },
};

const OUTLINE_WORDS: Record<GameStyle['outline'], string> = {
  colored: 'Dark coloured outlines',
  black: 'Black outlines',
  none: 'No outlines',
};

/** Only for people, so faces and hair never turn up in the grass. */
const PEOPLE_WORDS = 'Drawn like a 1990s Japanese fantasy anime hero, remade today: expressive face, large sharp eyes, thick glossy hair or fur in big clumps with bright highlights, bold shadows, detailed fantasy clothes';

/**
 * Portraits are painted finer and brighter than anything on the map, so they get their own words.
 * Asking for deep shadows here is what made the first monsters nearly black.
 */
const FACE_WORDS = [
  'Bright, colourful character portrait for a fantasy game, finely painted with tiny crisp pixels and many smooth shades',
  'Expressive face with large, clear, lively eyes. Every hair, scale, scar and piece of clothing is carefully detailed',
  'The face is brightly and evenly lit from the front, with soft shadows and warm highlights along the edges',
  'Rich, clean colours. Only the thin outlines are nearly black: dark hair, dark skin and dark clothes still show plenty of colour and detail',
  'Villains and monsters are painted just as brightly and with just as much care as heroes. They look scary from their expression, not from darkness',
];

/** The part every picture shares. Built from the locked style, never typed. */
export function styleWords(style: GameStyle, kind?: ArtKind): string {
  if (kind === 'portraits') return `${FACE_WORDS.join('. ')}. Light from the ${style.light}.`;
  const parts = [style.look, OUTLINE_WORDS[style.outline], `Light from the ${style.light}`];
  // A story picture is not seen from above.
  if (kind !== 'scenes') {
    parts.push(style.angle === 'tilted' ? 'Seen from above at a tilt' : 'Seen from straight above');
  }
  if (kind === 'characters') parts.push(PEOPLE_WORDS);
  parts.push('Five or six shades per colour, stepped cleanly from deep shadow to bright highlight', 'Crisp pixels, no blur');
  return `${parts.join('. ')}.`;
}

export function buildPrompt(style: GameStyle, kind: ArtKind, subject: string): string {
  return `${subject.trim()}. ${ART_KINDS[kind].rules}. ${styleWords(style, kind)}`;
}

const CLASHES = [
  'realistic', 'photorealistic', 'photo', '3d', 'render', 'anime', 'manga', 'cartoon', 'chibi', 'blurry', 'watercolor',
  'watercolour', 'painting', 'painted', 'sketch', 'gradient', 'neon', 'vector', 'voxel', 'isometric', '8-bit', '32-bit',
  'monochrome', 'grayscale',
];

/** Words that would pull a picture away from the game style. */
export function findClashes(subject: string): string[] {
  const words = new Set(subject.toLowerCase().split(/[^a-z0-9-]+/));
  return CLASHES.filter((w) => words.has(w));
}

export interface ArtRequest {
  path: string;
  body: Record<string, unknown>;
  /** Tilesets are made in the background and fetched when ready. */
  tileset: boolean;
  /** Size PixelLab makes it at, before any doubling. */
  madeAt: { w: number; h: number };
}

const image = (base64: string) => ({ type: 'base64', base64, format: 'png' });

/** Everything sent to PixelLab for one picture. `master` and `palette` are PNGs in base64. */
export function buildArtRequest(
  style: GameStyle,
  kind: ArtKind,
  subject: string,
  pictures: { master?: string; palette: string },
  seed?: number,
): ArtRequest {
  const def = ART_KINDS[kind];
  const description = buildPrompt(style, kind, subject);
  if (kind === 'tiles') {
    const crisp = style.tileMaker === 'crisp';
    const size = crisp ? 64 : 32;
    return {
      path: '/v2/create-tileset',
      tileset: true,
      madeAt: { w: size, h: size },
      body: {
        lower_description: description,
        upper_description: `plain packed dirt path. ${ART_KINDS.tiles.rules}. ${styleWords(style, 'tiles')}`,
        tile_size: { width: size, height: size },
        view: 'high top-down',
        mode: style.tileMaker,
        ...(crisp
          ? {
              wall_height: 0,
              target_palette: { colors: style.palette },
              ...(pictures.master ? { style_image: image(pictures.master) } : {}),
            }
          : {}),
        ...(seed === undefined ? {} : { seed }),
      },
    };
  }
  // The maker that copies a master picture only goes up to 200x200.
  // It is a small map figure, so portraits don't copy it, and they keep all their own colours.
  const copiesMaster = kind !== 'portraits' && Boolean(pictures.master) && def.w * def.h <= 200 * 200;
  return {
    path: copiesMaster ? '/v1/generate-image-bitforge' : '/v1/generate-image-pixflux',
    tileset: false,
    madeAt: { w: def.w, h: def.h },
    body: {
      description,
      image_size: { width: def.w, height: def.h },
      no_background: def.cutOut,
      outline: { colored: 'selective outline', black: 'single color black outline', none: 'lineless' }[style.outline],
      shading: 'detailed shading',
      detail: 'highly detailed',
      ...(kind === 'portraits' || kind === 'scenes'
        ? {}
        : { view: style.angle === 'tilted' ? 'low top-down' : 'high top-down' }),
      ...(kind === 'portraits' ? {} : { color_image: image(pictures.palette) }),
      ...(copiesMaster ? { style_image: image(pictures.master!), style_strength: 50 } : {}),
      ...(seed === undefined ? {} : { seed }),
    },
  };
}

type RGB = [number, number, number];
const toRgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;

/** How different two colours look; green counts most because eyes are most sensitive to it. */
function colourDistance(a: RGB, r: number, g: number, b: number): number {
  const mean = (a[0] + r) / 2;
  const dr = a[0] - r;
  const dg = a[1] - g;
  const db = a[2] - b;
  return (2 + mean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - mean) / 256) * db * db;
}

/** Moves every pixel to the nearest palette colour and makes edges fully solid or fully clear. Free, done on this computer. */
export function snapToPalette(pixels: Uint8ClampedArray, palette: readonly string[]): Uint8ClampedArray {
  const colours = palette.map(toRgb);
  const known = new Map<number, RGB>();
  const out = new Uint8ClampedArray(pixels.length);
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const key = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
    let best = known.get(key);
    if (!best) {
      let min = Infinity;
      for (const c of colours) {
        const d = colourDistance(c, pixels[i], pixels[i + 1], pixels[i + 2]);
        if (d < min) { min = d; best = c; }
      }
      known.set(key, best!);
    }
    out.set([best![0], best![1], best![2], 255], i);
  }
  return out;
}

export interface ArtCheck {
  label: string;
  ok: boolean;
}

/** The checks shown beside a new picture. */
export function checkArt(kind: ArtKind, w: number, h: number, pixels: Uint8ClampedArray, palette: readonly string[]): ArtCheck[] {
  const def = ART_KINDS[kind];
  const allowed = new Set(palette.map((c) => parseInt(c.slice(1), 16)));
  let onlyPalette = true;
  let cleanEdges = true;
  let clear = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3];
    if (a === 0) { clear += 1; continue; }
    if (a !== 255) cleanEdges = false;
    if (!allowed.has((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2])) onlyPalette = false;
  }
  const checks = [
    { label: `Right size (${def.w} by ${def.h})`, ok: w === def.w && h === def.h },
    // Portraits are painted with far more colours than the map.
    ...(kind === 'portraits' ? [] : [{ label: 'Only your colours', ok: onlyPalette }]),
  ];
  if (def.cutOut) checks.push({ label: 'Nothing behind it', ok: cleanEdges && clear > (w * h) / 10 });
  else checks.push({ label: 'Fills the whole picture', ok: clear === 0 });
  return checks;
}

export const MOTION_FRAMES = 8;

/**
 * One frame of a moving tile, made by shifting the pixels of the still one.
 * Rows wrap around, so a tile that joins up still joins up while it moves.
 */
export function motionFrame(src: Uint8ClampedArray, w: number, h: number, motion: TileMotion, frame: number): Uint8ClampedArray {
  if (motion === 'none' || frame % MOTION_FRAMES === 0) return src.slice();
  const t = (frame % MOTION_FRAMES) / MOTION_FRAMES;
  const out = new Uint8ClampedArray(src.length);
  const unit = Math.max(1, Math.round(w / 32));
  if (motion === 'water' || motion === 'sway') {
    for (let y = 0; y < h; y++) {
      const wave = Math.sin(2 * Math.PI * (y / h + t)) - Math.sin((2 * Math.PI * y) / h);
      const shift = Math.round(wave * unit * (motion === 'water' ? 1.5 : 0.6));
      for (let x = 0; x < w; x++) {
        const from = (y * w + ((x + shift + w * 4) % w)) * 4;
        out.set(src.subarray(from, from + 4), (y * w + x) * 4);
      }
    }
    return out;
  }
  if (motion === 'flicker') {
    const glow = 1 + 0.16 * Math.sin(2 * Math.PI * t) + 0.08 * Math.sin(6 * Math.PI * t);
    for (let i = 0; i < src.length; i += 4) {
      out[i] = src[i] * glow;
      out[i + 1] = src[i + 1] * glow;
      out[i + 2] = src[i + 2] * glow;
      out[i + 3] = src[i + 3];
    }
    return out;
  }
  out.set(src);
  // Sparkle: a few small stars that appear one after another.
  for (let n = 0; n < 3; n++) {
    if (frame % MOTION_FRAMES !== n * 2 + 2) continue;
    const cx = Math.floor(w * [0.25, 0.7, 0.45][n]);
    const cy = Math.floor(h * [0.3, 0.55, 0.8][n]);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let u = 0; u < unit * unit; u++) {
        const x = cx + dx * unit + (u % unit);
        const y = cy + dy * unit + Math.floor(u / unit);
        const i = (y * w + x) * 4;
        if (x >= 0 && y >= 0 && x < w && y < h && src[i + 3] > 0) out.set([255, 255, 255, 255], i);
      }
    }
  }
  return out;
}
