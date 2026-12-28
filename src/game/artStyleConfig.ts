import Phaser from 'phaser';

export const PHASER_RENDER_CONFIG = {
  pixelArt: true,
  antialias: false,
  roundPixels: true,
} as const;

/** Scenes are laid out on a 480x270 grid of 32-unit squares and drawn at double that, so 64x64 art shows every pixel. */
export const LAYOUT = { width: 480, height: 270, tile: 32 } as const;
const DETAIL = 2;

/** Call first in every scene's create(). */
export function useFullDetail(scene: Phaser.Scene) {
  scene.cameras.main.setZoom(DETAIL).centerOn(LAYOUT.width / 2, LAYOUT.height / 2);
}

/** How far the picture moves for the hero to stay in view, along one side. */
export function viewCentre(at: number, mapSize: number, view: number): number {
  // A map 9 squares tall is only a sliver taller than the screen, so it stays still.
  if (mapSize <= view + LAYOUT.tile * 0.6) return mapSize < view ? mapSize / 2 : view / 2;
  return Math.max(view / 2, Math.min(mapSize - view / 2, at));
}

/** Keeps something in view on maps bigger than the screen. Call after useFullDetail. */
export function followOnMap(scene: Phaser.Scene, cols: number, rows: number, at: () => { x: number; y: number }, ease = 1) {
  const [w, h] = [cols * LAYOUT.tile, rows * LAYOUT.tile];
  const camera = scene.cameras.main;
  const goal = () => { const p = at(); return { x: viewCentre(p.x, w, LAYOUT.width), y: viewCentre(p.y, h, LAYOUT.height) }; };
  const now = goal();
  camera.centerOn(now.x, now.y);
  const step = (_time: number, delta: number) => {
    const to = goal();
    const k = ease >= 1 ? 1 : 1 - Math.pow(1 - ease, Math.min(delta, 100) / 16.7);
    now.x += (to.x - now.x) * k;
    now.y += (to.y - now.y) * k;
    if (Math.abs(to.x - now.x) < 0.5) now.x = to.x;
    if (Math.abs(to.y - now.y) < 0.5) now.y = to.y;
    camera.centerOn(now.x, now.y);
  };
  scene.events.on('postupdate', step);
  scene.events.once('shutdown', () => scene.events.off('postupdate', step));
}

/** The part of the map on screen, in map units. */
export function shownPart(scene: Phaser.Scene): { left: number; top: number; right: number; bottom: number } {
  const { x, y } = scene.cameras.main.midPoint;
  return { left: x - LAYOUT.width / 2, top: y - LAYOUT.height / 2, right: x + LAYOUT.width / 2, bottom: y + LAYOUT.height / 2 };
}

export function startGame(parent: HTMLElement, scenes: Phaser.Scene[]): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: LAYOUT.width * DETAIL,
    height: LAYOUT.height * DETAIL,
    ...PHASER_RENDER_CONFIG,
    backgroundColor: '#0b1020',
    input: { gamepad: true },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: scenes,
  });
}
