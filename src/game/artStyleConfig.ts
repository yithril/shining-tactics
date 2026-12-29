import Phaser from 'phaser';

export const PHASER_RENDER_CONFIG = {
  pixelArt: true,
  antialias: false,
  roundPixels: true,
} as const;

/** Scenes are laid out on a 480x270 grid of 32-unit squares and drawn at double that, so 64x64 art shows every pixel. */
export const LAYOUT = { width: 480, height: 270, tile: 32 } as const;
const DETAIL = 2;
/** Words drawn at the size they are shown, so their edges are not doubled up into blocks. */
export const SHARP_TEXT = { fontFamily: '"Inter", "Segoe UI", system-ui, sans-serif', resolution: DETAIL } as const;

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

/** Who the picture goes to for a moment, in place of whoever it usually follows. */
const glances = new WeakMap<Phaser.Scene, { x: number; y: number; until: number }>();
export const glance = (scene: Phaser.Scene, at: { x: number; y: number }, ms: number) => glances.set(scene, { x: at.x, y: at.y, until: scene.time.now + ms });

/** Keeps something in view on maps bigger than the screen. Call after useFullDetail. */
export function followOnMap(scene: Phaser.Scene, cols: number, rows: number, at: () => { x: number; y: number }, ease = 1) {
  const [w, h] = [cols * LAYOUT.tile, rows * LAYOUT.tile];
  const camera = scene.cameras.main;
  const looking = () => { const g = glances.get(scene); return g && scene.time.now < g.until ? g : undefined; };
  /** It drifts to them and back again, also where it usually sticks to the hero. */
  let away = false;
  const goal = () => { const p = looking() ?? at(); return { x: viewCentre(p.x, w, LAYOUT.width), y: viewCentre(p.y, h, LAYOUT.height) }; };
  const now = goal();
  camera.centerOn(now.x, now.y);
  const step = (_time: number, delta: number) => {
    const to = goal();
    if (looking()) away = true;
    else if (away && Math.abs(to.x - now.x) < 1 && Math.abs(to.y - now.y) < 1) away = false;
    const soft = away ? 0.14 : ease;
    const k = soft >= 1 ? 1 : 1 - Math.pow(1 - soft, Math.min(delta, 100) / 16.7);
    now.x += (to.x - now.x) * k;
    now.y += (to.y - now.y) * k;
    if (Math.abs(to.x - now.x) < 0.5) now.x = to.x;
    if (Math.abs(to.y - now.y) < 0.5) now.y = to.y;
    camera.centerOn(now.x, now.y);
  };
  scene.events.on('postupdate', step);
  scene.events.once('shutdown', () => scene.events.off('postupdate', step));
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
