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
