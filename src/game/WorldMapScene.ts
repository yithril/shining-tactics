import Phaser from 'phaser';
import { followOnMap, useFullDetail, SHARP_TEXT } from './artStyleConfig';
import { audioManager } from '../engine/audio';
import type { Look } from '../engine/looks';
import type { AssetManifestEntry } from '../schemas/gameSchemas';
import { loadPictures } from './figures';
import { createPerson } from './thingArt';
import {
  isPortalUnlocked,
  tryMoveOnWorldMap,
  type WorldMapState,
} from '../engine/worldMap';

export interface WorldMapSceneConfig {
  initialState: WorldMapState;
  hero: Look;
  approvedAssets: readonly AssetManifestEntry[];
  /** Squares each second. */
  walkSpeed: number;
  onStateChange: (next: WorldMapState) => void;
  onEnterMap: (targetMapId: string) => void;
  onStatusMessage: (msg: string) => void;
}

type Direction = 'left' | 'right' | 'up' | 'down';

interface ActiveMove {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  enteredMapId?: string;
}

export class WorldMapScene extends Phaser.Scene {
  private readonly cfg: WorldMapSceneConfig;
  private state: WorldMapState;
  private playerContainer!: Phaser.GameObjects.Container;
  private activeMove: ActiveMove | null = null;
  private isDestroyed = false;
  private lastHeldDir: Direction | null = null;
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private wasd: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key> | null = null;

  constructor(cfg: WorldMapSceneConfig) {
    super({ key: 'WorldMapScene' });
    this.cfg = cfg;
    this.state = cfg.initialState;
  }

  preload() {
    loadPictures(this, this.cfg.approvedAssets, [this.cfg.hero.assetId]);
  }

  create() {
    useFullDetail(this);
    this.isDestroyed = false;
    this.activeMove = null;
    this.drawWorld();
    this.drawPortals();

    this.playerContainer = this.createMarker();
    followOnMap(this, this.state.map.cols, this.state.map.rows, () => this.playerContainer);

    this.cursors = this.input.keyboard?.createCursorKeys() ?? null;
    this.wasd = this.input.keyboard
      ? (this.input.keyboard.addKeys('W,A,S,D') as Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>)
      : null;

    const onKeyDown = (ev: KeyboardEvent) => {
      if (this.isDestroyed) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(ev.key)) {
        ev.preventDefault();
      }
      const dir = this.eventToDir(ev.key);
      if (dir) {
        this.lastHeldDir = dir;
        if (!ev.repeat && !this.activeMove) this.tryStartMove(dir);
      }
    };
    this.input.keyboard?.on('keydown', onKeyDown);

    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.isDestroyed || this.activeMove) return;
      const col = Math.floor(ptr.worldX / 32);
      const row = Math.floor(ptr.worldY / 32);
      const dx = col - this.state.playerCol;
      const dy = row - this.state.playerRow;
      if (dx === 0 && dy === 0) return;
      if (Math.abs(dx) >= Math.abs(dy)) this.tryStartMove(dx > 0 ? 'right' : 'left');
      else this.tryStartMove(dy > 0 ? 'down' : 'up');
    });

    const cleanup = () => {
      this.isDestroyed = true;
      this.activeMove = null;
      this.cursors = null;
      this.wasd = null;
      this.input.keyboard?.off('keydown', onKeyDown);
    };
    this.events.once('shutdown', cleanup);
    this.events.once('destroy', cleanup);
  }

  update(_time: number, delta: number) {
    if (this.isDestroyed) return;
    let dt = Math.min(delta, 50) / 1000;
    const pad = this.input.gamepad?.getPad(0);

    while (this.activeMove) {
      this.activeMove.progress += dt * this.cfg.walkSpeed;
      if (this.activeMove.progress < 1) {
        const t = Math.max(0, Math.min(1, this.activeMove.progress));
        this.playerContainer.setPosition(
          this.activeMove.fromX + (this.activeMove.toX - this.activeMove.fromX) * t,
          this.activeMove.fromY + (this.activeMove.toY - this.activeMove.fromY) * t,
        );
        return;
      }
      const overflow = this.activeMove.progress - 1;
      const done = this.activeMove;
      this.activeMove = null;
      this.playerContainer.setPosition(done.toX, done.toY);
      if (done.enteredMapId) {
        audioManager.playSfx('portal');
        this.cfg.onEnterMap(done.enteredMapId);
        return;
      }
      const held = this.getHeldDirection(pad);
      if (!held || !this.tryStartMove(held)) return;
      dt = overflow / this.cfg.walkSpeed;
    }

    const held = this.getHeldDirection(pad);
    if (held) this.tryStartMove(held);
  }

  private tryStartMove(dir: Direction): boolean {
    if (this.activeMove) return false;
    const { dx, dy } = this.dirToDelta(dir);
    const prevX = this.playerContainer.x;
    const prevY = this.playerContainer.y;
    const res = tryMoveOnWorldMap(this.state, dx, dy);
    if (!res.moved) return false;

    this.state = res.state;
    this.cfg.onStateChange(this.state);
    if (res.blockedReason) {
      this.cfg.onStatusMessage(res.blockedReason);
    }

    this.activeMove = {
      fromX: prevX,
      fromY: prevY,
      toX: this.state.playerCol * 32 + 16,
      toY: this.state.playerRow * 32 + 16,
      progress: 0,
      enteredMapId: res.enteredPortal?.targetMapId,
    };
    return true;
  }

  private drawWorld() {
    const g = this.add.graphics();
    const { map } = this.state;
    for (let r = 0; r < map.rows; r++) {
      for (let c = 0; c < map.cols; c++) {
        const ch = map.rowsData[r]?.[c] ?? 'W';
        const x = c * 32;
        const y = r * 32;
        if (ch === 'W') {
          g.fillStyle(0x1f5fa3, 1); g.fillRect(x, y, 32, 32);
          g.fillStyle(0x3a84cc, 1); g.fillRect(x + ((c * 9 + r * 5) % 20), y + 10, 8, 2);
        } else if (ch === 'G') {
          g.fillStyle(0x388547, 1); g.fillRect(x, y, 32, 32);
          g.fillStyle(0x4ea85e, 1); g.fillRect(x + 6, y + 8, 4, 2); g.fillRect(x + 20, y + 20, 4, 2);
        } else if (ch === 'R') {
          g.fillStyle(0xc4a472, 1); g.fillRect(x, y, 32, 32);
          g.fillStyle(0xd9bf91, 1); g.fillRect(x + 4, y + 4, 24, 24);
        } else if (ch === 'B') {
          g.fillStyle(0x1f5fa3, 1); g.fillRect(x, y, 32, 32);
          g.fillStyle(0x8f5d32, 1); g.fillRect(x, y + 6, 32, 20);
          g.fillStyle(0xba804c, 1); g.fillRect(x, y + 8, 32, 4);
        } else if (ch === 'M') {
          g.fillStyle(0x388547, 1); g.fillRect(x, y, 32, 32);
          g.fillStyle(0x6c758a, 1); g.fillTriangle(x + 2, y + 28, x + 16, y + 4, x + 30, y + 28);
          g.fillStyle(0xe8f0ff, 1); g.fillTriangle(x + 11, y + 12, x + 16, y + 4, x + 21, y + 12);
        }
      }
    }
  }

  private drawPortals() {
    for (const p of this.state.map.portals) {
      const unlocked = isPortalUnlocked(p, this.state.unlockedFlags);
      const px = p.col * 32 + 16;
      const py = p.row * 32 + 16;
      const pin = this.add.graphics().setDepth(6);
      pin.fillStyle(0x091226, 1); pin.fillCircle(px, py, 9);
      pin.fillStyle(unlocked ? 0xffe875 : 0x6f7b94, 1); pin.fillCircle(px, py, 7);
      pin.fillStyle(unlocked ? 0xc42b3a : 0x3b4252, 1); pin.fillCircle(px, py, 4);

      if (unlocked) {
        this.tweens.add({ targets: pin, alpha: 0.65, duration: 550, yoyo: true, repeat: -1 });
      }

      const tag = unlocked ? p.label.toUpperCase() : `LOCKED: ${p.label.toUpperCase()}`;
      this.add
        .text(px, py - 16, tag, {
          ...SHARP_TEXT,
          fontSize: '8px',
          color: unlocked ? '#ffe875' : '#9aa6bd',
          backgroundColor: '#0e1933',
          padding: { x: 2, y: 1 },
        })
        .setOrigin(0.5)
        .setDepth(8);
    }
  }

  private createMarker(): Phaser.GameObjects.Container {
    return createPerson(this, this.cfg.hero)
      .container.setPosition(this.state.playerCol * 32 + 16, this.state.playerRow * 32 + 16)
      .setDepth(12);
  }

  private getHeldDirection(pad?: Phaser.Input.Gamepad.Gamepad): Direction | null {
    const held: Direction[] = [];
    if (this.cursors?.left.isDown || this.wasd?.A.isDown || pad?.left || (pad?.leftStick?.x ?? 0) < -0.45) held.push('left');
    if (this.cursors?.right.isDown || this.wasd?.D.isDown || pad?.right || (pad?.leftStick?.x ?? 0) > 0.45) held.push('right');
    if (this.cursors?.up.isDown || this.wasd?.W.isDown || pad?.up || (pad?.leftStick?.y ?? 0) < -0.45) held.push('up');
    if (this.cursors?.down.isDown || this.wasd?.S.isDown || pad?.down || (pad?.leftStick?.y ?? 0) > 0.45) held.push('down');
    if (held.length === 0) return null;
    if (this.lastHeldDir && held.includes(this.lastHeldDir)) return this.lastHeldDir;
    return held[0];
  }

  private eventToDir(key: string): Direction | null {
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') return 'left';
    if (key === 'ArrowRight' || key === 'd' || key === 'D') return 'right';
    if (key === 'ArrowUp' || key === 'w' || key === 'W') return 'up';
    if (key === 'ArrowDown' || key === 's' || key === 'S') return 'down';
    return null;
  }

  private dirToDelta(dir: Direction): { dx: number; dy: number } {
    if (dir === 'left') return { dx: -1, dy: 0 };
    if (dir === 'right') return { dx: 1, dy: 0 };
    if (dir === 'up') return { dx: 0, dy: -1 };
    return { dx: 0, dy: 1 };
  }
}
