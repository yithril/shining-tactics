import Phaser from 'phaser';
import { audioManager } from '../engine/audio';
import type { Look } from '../engine/looks';
import {
  deltaFromFacing,
  getSolidAt,
  getSwitchAt,
  isSwitchPressed,
  tryMoveOrPushInTown,
  type LivePortal,
  type LiveThing,
  type TownState,
} from '../engine/townEngine';
import type { AssetManifestEntry, TileDef } from '../schemas/gameSchemas';
import { followOnMap, useFullDetail } from './artStyleConfig';
import { loadPictures, type MapFigure } from './figures';
import { createPerson, createThingSprite } from './thingArt';
import { TileArt } from './tileArt';

export interface TownSceneConfig {
  initialState: TownState;
  tiles: readonly TileDef[];
  approvedAssets: readonly AssetManifestEntry[];
  hero: Look;
  /** Squares each second. */
  walkSpeed: number;
  onStateChange: (next: TownState) => void;
  /** The player finished a step. */
  onArrive: (square: { col: number; row: number }, portal?: LivePortal) => void;
  onLockedPortal: (portal: LivePortal) => void;
  onSwitchPressed: (switchId: string) => void;
  /** Confirm was pressed facing this square. */
  onInteract: (thing: LiveThing | null, square: { col: number; row: number }) => void;
}

interface ActiveTownMove {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  crateObj?: Phaser.GameObjects.Container;
  crateFromX?: number;
  crateFromY?: number;
  crateToX?: number;
  crateToY?: number;
  enteredPortal?: LivePortal;
  pressedSwitchId?: string;
}

type Direction = 'left' | 'right' | 'up' | 'down';

/** Walks around any town map. People, chests and doors all come from the map's own data. */
export class TownScene extends Phaser.Scene {
  private readonly cfg: TownSceneConfig;
  private state: TownState;
  private playerContainer!: Phaser.GameObjects.Container;
  private figure!: MapFigure;
  private sprites = new Map<string, Phaser.GameObjects.Container>();
  private switchGfx!: Phaser.GameObjects.Graphics;
  private portalLabels: Phaser.GameObjects.Text[] = [];

  private activeMove: ActiveTownMove | null = null;
  private isDestroyed = false;
  private ready = false;
  /** True while a scene is playing, so the player cannot walk off. */
  private frozen = false;
  private bumpCooldown = 0;
  private gamepadConfirmLock = 0;
  private lastHeldDir: Direction | null = null;
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private wasd: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key> | null = null;

  constructor(cfg: TownSceneConfig) {
    super({ key: 'TownScene' });
    this.cfg = cfg;
    this.state = cfg.initialState;
  }

  setFrozen(on: boolean) {
    this.frozen = on;
    // A short pause so the key that closed a scene does not start another.
    if (!on) this.gamepadConfirmLock = 0.24;
  }

  /** Shows what a scene just changed: moved stones, opened chests, unlocked doors. */
  applyState(next: TownState) {
    this.state = { ...next, playerCol: this.state.playerCol, playerRow: this.state.playerRow, facing: this.state.facing };
    if (this.ready && !this.isDestroyed) this.syncThings(true);
  }

  preload() {
    loadPictures(this, this.cfg.approvedAssets, [...this.cfg.tiles.map((d) => d.assetId), ...this.state.things.map((x) => x.assetId), this.cfg.hero.assetId]);
  }

  create() {
    useFullDetail(this);
    this.isDestroyed = false;
    this.activeMove = null;
    this.bumpCooldown = 0;
    this.gamepadConfirmLock = 0;
    this.lastHeldDir = null;

    const tileArt = new TileArt(this, this.cfg.tiles);
    const ground = tileArt.codes(this.state.tileIds);
    this.state.tileIds.forEach((ids, r) => ids.forEach((id, c) => {
      tileArt.draw(id, c, r);
      tileArt.drawEdges(ground, c, r);
      const top = this.state.topIds[r][c];
      if (top) tileArt.draw(top, c, r);
    }));
    tileArt.sync();

    this.switchGfx = this.add.graphics().setDepth(2);
    this.playerContainer = this.createPlayerSprite();
    this.turnToFace();
    followOnMap(this, this.state.cols, this.state.rows, () => this.playerContainer);
    this.syncThings(false);
    this.ready = true;

    this.cursors = this.input.keyboard?.createCursorKeys() ?? null;
    this.wasd = this.input.keyboard
      ? (this.input.keyboard.addKeys('W,A,S,D') as Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>)
      : null;

    const onKeyDown = (ev: KeyboardEvent) => {
      if (this.isDestroyed || this.frozen) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(ev.key)) ev.preventDefault();
      const dir = this.eventToDir(ev.key);
      if (dir) {
        this.lastHeldDir = dir;
        if (!ev.repeat && !this.activeMove) {
          const { dx, dy } = this.dirToDelta(dir);
          this.tryStartMove(dx, dy);
        }
        return;
      }
      if (!ev.repeat && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'z' || ev.key === 'Z')) this.interact();
    };
    this.input.keyboard?.on('keydown', onKeyDown);

    // Click next to the hero to talk, push or walk there.
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.isDestroyed || this.frozen || this.activeMove) return;
      const dx = Math.floor(ptr.worldX / 32) - this.state.playerCol;
      const dy = Math.floor(ptr.worldY / 32) - this.state.playerRow;
      const dist = Math.abs(dx) + Math.abs(dy);
      if (dist === 0) return this.interact();
      if (dist === 1) {
        const solid = getSolidAt(this.state, this.state.playerCol + dx, this.state.playerRow + dy);
        if (solid && solid.kind !== 'crate') {
          this.state = { ...this.state, facing: dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up' };
          this.turnToFace();
          this.interact();
          return;
        }
      }
      if (Math.abs(dx) >= Math.abs(dy)) this.tryStartMove(Math.sign(dx), 0);
      else this.tryStartMove(0, Math.sign(dy));
    });

    const cleanup = () => {
      this.isDestroyed = true;
      this.ready = false;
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
    if (this.bumpCooldown > 0) this.bumpCooldown -= dt;
    if (this.gamepadConfirmLock > 0) this.gamepadConfirmLock -= dt;
    if (this.frozen) return;

    const pad = this.input.gamepad?.getPad(0);

    // Continuous interpolation with no gap between squares
    while (this.activeMove) {
      this.activeMove.progress += dt * this.cfg.walkSpeed;
      if (this.activeMove.progress < 1) {
        this.applyActiveMoveVisuals(this.activeMove);
        return;
      }
      const overflow = this.activeMove.progress - 1;
      const finished = this.activeMove;
      this.activeMove = null;
      this.finishActiveMove(finished);
      if (this.isDestroyed || this.frozen || finished.enteredPortal) return;

      const nextDir = this.getHeldDirection(pad);
      if (!nextDir) return;
      const { dx, dy } = this.dirToDelta(nextDir);
      if (!this.tryStartMove(dx, dy)) return;
      dt = overflow / this.cfg.walkSpeed;
    }

    const heldDir = this.getHeldDirection(pad);
    if (heldDir) {
      const { dx, dy } = this.dirToDelta(heldDir);
      this.tryStartMove(dx, dy);
      return;
    }
    if (pad && this.gamepadConfirmLock <= 0 && pad.A) {
      this.gamepadConfirmLock = 0.24;
      this.interact();
    }
  }

  private tryStartMove(dx: number, dy: number): boolean {
    if (this.activeMove || this.frozen) return false;
    const res = tryMoveOrPushInTown(this.state, dx, dy);
    this.state = res.state;
    this.turnToFace();
    this.cfg.onStateChange(this.state);

    if (!res.moved) {
      if (this.bumpCooldown <= 0) {
        this.bumpCooldown = 0.6;
        if (res.lockedPortal) this.cfg.onLockedPortal(res.lockedPortal);
        const bump = this.add.graphics().setDepth(13);
        bump.fillStyle(0xffffff, 0.35);
        bump.fillRect((this.state.playerCol + dx) * 32 + 12, (this.state.playerRow + dy) * 32 + 12, 8, 8);
        this.tweens.add({ targets: bump, alpha: 0, duration: 140, onComplete: () => bump.destroy() });
      }
      return false;
    }

    const move: ActiveTownMove = {
      fromX: this.playerContainer.x,
      fromY: this.playerContainer.y,
      toX: this.state.playerCol * 32 + 16,
      toY: this.state.playerRow * 32 + 16,
      progress: 0,
      enteredPortal: res.enteredPortal,
      pressedSwitchId: res.pressedSwitchId,
    };
    const crate = res.pushedCrateId ? this.state.things.find((c) => c.id === res.pushedCrateId) : undefined;
    const crateObj = crate && this.sprites.get(crate.id);
    if (crate && crateObj) {
      audioManager.playSfx('crate_push');
      move.crateObj = crateObj;
      move.crateFromX = crateObj.x;
      move.crateFromY = crateObj.y;
      move.crateToX = crate.col * 32 + 16;
      move.crateToY = crate.row * 32 + 16;
    }
    this.activeMove = move;
    return true;
  }

  private applyActiveMoveVisuals(move: ActiveTownMove) {
    const t = Math.max(0, Math.min(1, move.progress));
    this.playerContainer.setPosition(
      move.fromX + (move.toX - move.fromX) * t,
      move.fromY + (move.toY - move.fromY) * t,
    );
    if (
      move.crateObj &&
      move.crateFromX !== undefined &&
      move.crateFromY !== undefined &&
      move.crateToX !== undefined &&
      move.crateToY !== undefined
    ) {
      move.crateObj.setPosition(
        move.crateFromX + (move.crateToX - move.crateFromX) * t,
        move.crateFromY + (move.crateToY - move.crateFromY) * t,
      );
    }
  }

  private finishActiveMove(move: ActiveTownMove) {
    this.playerContainer.setPosition(move.toX, move.toY);
    if (move.crateObj && move.crateToX !== undefined && move.crateToY !== undefined) {
      move.crateObj.setPosition(move.crateToX, move.crateToY);
      this.redrawSwitches();
      if (move.pressedSwitchId) {
        audioManager.playSfx('switch_click');
        this.spawnFloatText(move.crateToX, move.crateToY - 20, 'CLICK!', '#9effba');
        this.cfg.onSwitchPressed(move.pressedSwitchId);
      }
    }
    if (move.enteredPortal) audioManager.playSfx('portal');
    this.cfg.onArrive({ col: this.state.playerCol, row: this.state.playerRow }, move.enteredPortal);
  }

  private getHeldDirection(pad?: Phaser.Input.Gamepad.Gamepad): Direction | null {
    const held: Direction[] = [];
    if (this.cursors?.left.isDown || this.wasd?.A.isDown || pad?.left || (pad?.leftStick?.x ?? 0) < -0.45) {
      held.push('left');
    }
    if (this.cursors?.right.isDown || this.wasd?.D.isDown || pad?.right || (pad?.leftStick?.x ?? 0) > 0.45) {
      held.push('right');
    }
    if (this.cursors?.up.isDown || this.wasd?.W.isDown || pad?.up || (pad?.leftStick?.y ?? 0) < -0.45) {
      held.push('up');
    }
    if (this.cursors?.down.isDown || this.wasd?.S.isDown || pad?.down || (pad?.leftStick?.y ?? 0) > 0.45) {
      held.push('down');
    }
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

  private interact() {
    if (this.activeMove || this.frozen) return;
    const { dx, dy } = deltaFromFacing(this.state.facing);
    const col = this.state.playerCol + dx;
    const row = this.state.playerRow + dy;
    const thing = getSolidAt(this.state, col, row) ?? getSwitchAt(this.state, col, row) ?? null;
    if (thing?.kind === 'crate') {
      this.spawnFloatText(this.playerContainer.x, this.playerContainer.y - 20, 'WALK INTO IT TO PUSH', '#ffe875');
      return;
    }
    this.cfg.onInteract(thing, { col, row });
  }

  private syncThings(animate: boolean) {
    for (const thing of this.state.things) {
      if (thing.kind === 'switch') continue;
      const x = thing.col * 32 + 16;
      const y = thing.row * 32 + 16;
      let c = this.sprites.get(thing.id);
      const isNew = !c;
      if (!c) {
        c = createThingSprite(this, thing);
        this.sprites.set(thing.id, c);
      }
      if (thing.kind === 'chest') (c.getAt(0) as Phaser.GameObjects.GameObject).emit('chest', thing.opened);
      if (isNew || !animate) {
        c.setPosition(x, y).setVisible(!thing.hidden);
        continue;
      }
      if (c.x !== x || c.y !== y) {
        audioManager.playSfx('crate_push');
        this.tweens.add({ targets: c, x, y, duration: 420, ease: 'Sine.easeInOut' });
      }
      if (c.visible === thing.hidden) {
        c.setVisible(true).setAlpha(thing.hidden ? 1 : 0);
        this.tweens.add({
          targets: c,
          alpha: thing.hidden ? 0 : 1,
          duration: 320,
          onComplete: () => c!.setVisible(!thing.hidden).setAlpha(1),
        });
      }
    }
    this.redrawSwitches();
    this.redrawPortals();
  }

  private redrawSwitches() {
    this.switchGfx.clear();
    for (const sw of this.state.things) {
      if (sw.kind !== 'switch' || sw.hidden) continue;
      const on = isSwitchPressed(this.state, sw);
      this.switchGfx.fillStyle(on ? 0x46d978 : 0x5c6880, 1);
      this.switchGfx.fillRect(sw.col * 32 + 5, sw.row * 32 + 5, 22, 22);
      this.switchGfx.fillStyle(on ? 0xc2ffd6 : 0x8d9cb8, 1);
      this.switchGfx.fillRect(sw.col * 32 + 8, sw.row * 32 + 8, 16, 16);
    }
  }

  private redrawPortals() {
    for (const l of this.portalLabels) l.destroy();
    this.portalLabels = this.state.portals.map((p) => {
      const label = this.add
        .text(0, 0, `${p.locked ? 'LOCKED: ' : ''}${p.label}`.toUpperCase(), {
          fontFamily: 'monospace',
          fontSize: '8px',
          color: p.locked ? '#cfd8ee' : '#9efaff',
          backgroundColor: '#122140',
          padding: { x: 2, y: 1 },
        })
        .setOrigin(0.5)
        .setDepth(3);
      const half = label.width / 2 + 2;
      label.setPosition(Phaser.Math.Clamp(p.col * 32 + 16, half, this.state.cols * 32 - half), p.row > 0 ? p.row * 32 - 5 : 40);
      return label;
    });
  }

  private createPlayerSprite(): Phaser.GameObjects.Container {
    const { figure, container } = createPerson(this, this.cfg.hero);
    this.figure = figure;
    return container.setPosition(this.state.playerCol * 32 + 16, this.state.playerRow * 32 + 16).setDepth(12);
  }

  private turnToFace() {
    const { dx, dy } = deltaFromFacing(this.state.facing);
    this.figure.face(dx, dy);
  }

  private spawnFloatText(x: number, y: number, text: string, color: string) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color,
        stroke: '#060c1a',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(25);
    this.tweens.add({ targets: t, y: y - 16, alpha: 0, duration: 1000, onComplete: () => t.destroy() });
  }

}
