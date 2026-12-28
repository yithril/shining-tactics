import { BACKDROP, paintBackdrop, type FightPlace } from '../engine/backdrop';
import { paintPlaceholderTile } from './tileArt';

const FIELD = { base: '#347d43', accent: '#2a6637', highlight: '#4f9a5b' };

/** The simple scene for a place, made from its tile's picture or stand-in. */
export function drawBackdrop({ tile, around, rock }: FightPlace, picture?: CanvasImageSource & { width: number; height: number }): HTMLCanvasElement {
  const square = document.createElement('canvas');
  square.width = square.height = 64;
  const g = square.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false;
  if (picture) g.drawImage(picture, 0, 0, 64, 64);
  else if (tile) {
    g.scale(2, 2);
    paintPlaceholderTile(g, tile);
  } else {
    g.fillStyle = FIELD.base;
    g.fillRect(0, 0, 64, 64);
  }
  const canvas = document.createElement('canvas');
  canvas.width = BACKDROP.w;
  canvas.height = BACKDROP.h;
  const pixels = paintBackdrop({ w: 64, h: 64, pixels: g.getImageData(0, 0, 64, 64).data }, around, tile?.palette ?? FIELD, rock?.palette);
  canvas.getContext('2d')!.putImageData(new ImageData(pixels as Uint8ClampedArray<ArrayBuffer>, BACKDROP.w, BACKDROP.h), 0, 0);
  return canvas;
}
