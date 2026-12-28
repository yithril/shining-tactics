import Phaser from 'phaser';
import { fightPlace } from '../engine/backdrop';
import { audioManager } from '../engine/audio';
import type { BattleCutscenePayload, BattleEngine, BattleUnitState } from '../engine/battleEngine';
import { resolveCutsceneTiming } from '../engine/cutscenePreview';
import { drawMenuIcon, spellIcon, type MenuIconKind } from './menuIcons';
import type { GameEventBus } from '../engine/events';
import { tileKey, type GridCoord } from '../engine/pathfinding';
import { getSkillAffectedTiles, getSkillAimTiles, getWeaponTargetTiles } from '../engine/targeting';
import { followOnMap, useFullDetail, viewCentre } from './artStyleConfig';
import { spinAndBurst } from './defeatFx';
import { TileArt } from './tileArt';
import { loadPictures, type MapFigure } from './figures';
import { createPerson } from './thingArt';
import type { AssetManifestEntry, AudioTrack, CutsceneConfig, GameSettings } from '../schemas/gameSchemas';

type TurnPhase = 'move' | 'menu' | 'attack' | 'skill' | 'busy';

export interface BattleSceneConfig {
  engine: BattleEngine;
  bus: GameEventBus;
  cutsceneConfig: CutsceneConfig;
  approvedAssets?: readonly AssetManifestEntry[];
  settings: GameSettings;
  cutsceneTrack?: AudioTrack | null;
  /** Something the story may want to react to. Call `resume` when the battle should carry on. */
  onBeat?: (beat: BattleBeat, resume: () => void) => void;
}

export interface BattleBeat {
  /** Set when a new turn has just begun (1 at the start of the battle). */
  turn?: number;
  /** Characters who have just fallen. */
  fallen: string[];
}

interface ActiveBattleMove {
  container: Phaser.GameObjects.Container | null;
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
  progress: number;
  queuedSteps: GridCoord[];
}

type Direction = 'left' | 'right' | 'up' | 'down';

interface MenuChoice { label: string; kind: MenuIconKind; action: () => void; tooDear?: boolean }

export class BattleScene extends Phaser.Scene {
  private static readonly DIR_INITIAL_DELAY_SEC = 0.24;
  private static readonly DIR_REPEAT_SEC = 0.13;

  private readonly cfg: BattleSceneConfig;
  private tileArt!: TileArt;
  private overlayGfx!: Phaser.GameObjects.Graphics;
  private cursorContainer!: Phaser.GameObjects.Container;
  private tileTexts: Phaser.GameObjects.Text[] = [];
  private unitContainers = new Map<string, Phaser.GameObjects.Container>();
  private figures = new Map<string, MapFigure>();
  private menuContainer!: Phaser.GameObjects.Container;

  private phase: TurnPhase = 'move';
  private activeSkillId: string | null = null;
  private walkable = new Map<string, number>();
  private targetTiles: GridCoord[] = [];
  private lockTargets: GridCoord[] = [];
  private lockIdx = 0;
  private menuIcons: Array<{ gfx: Phaser.GameObjects.Graphics; kind: MenuIconKind; idx: number }> = [];
  private menuFrame = 0;
  /** Which square is picked while the spells are showing, or null when the main menu is. */
  private spellIdx: number | null = null;
  /** The small menu shows things to use instead of spells. */
  private showsItems = false;
  /** Only used by someone who knows more spells than there are squares. */
  private spellPage = 0;
  private hoverCoord: GridCoord = { col: 4, row: 3 };
  private menuIdx = 0; // 0=Attack(top), 1=Skill(left), 2=Herb(right), 3=Stay(bottom)
  private activeMove: ActiveBattleMove | null = null;
  private pendingConfirm = false;
  /** True while the square travels to the next person, so it does not blink out on the way. */
  private seeking = false;
  private isDestroyed = false;
  private lastHeldDir: Direction | null = null;
  private dirRepeatTimer = 0;
  private gamepadActionLock = 0;
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private wasd: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key> | null = null;

  constructor(cfg: BattleSceneConfig) {
    super({ key: 'BattleScene' });
    this.cfg = cfg;
  }

  preload() {
    // Everything, because a scene can bring in anyone halfway through.
    // Faces and story pictures are shown outside the battle picture, and they are the biggest files.
    const { engine } = this.cfg;
    // Backgrounds of this battle are ready before the first blow, with those of any ground a spell can make.
    const all = [...engine.tileRegistry.values()];
    const here = all.filter((t) => [...engine.map.rowsData, ...(engine.map.topRows ?? [])].some((r) => r.includes(t.code)));
    const made = here.flatMap((t) => Object.values(t.transforms).map((x) => engine.tileRegistry.get(x.into)));
    const fights = new Set([...[...here, ...made].map((t) => t?.fightAssetId), ...(engine.map.landmarks ?? []).map((l) => l.assetId)]);
    const assets = (this.cfg.approvedAssets ?? []).filter((a) => fights.has(a.id) || (a.category !== 'portraits' && a.category !== 'scenes'));
    loadPictures(this, assets, assets.map((a) => a.id));
  }

  create() {
    const { engine, bus } = this.cfg;
    this.isDestroyed = false;
    this.activeMove = null;
    this.pendingConfirm = false;
    this.seeking = false;
    this.lastHeldDir = null;
    this.dirRepeatTimer = 0;
    this.gamepadActionLock = 0;

    useFullDetail(this);
    this.tileArt = new TileArt(this, [...engine.tileRegistry.values()]);
    this.overlayGfx = this.add.graphics().setDepth(5);

    // Moving cursor container (brackets anchored around 32x32 tile origin)
    const cursorGfx = this.add.graphics();
    cursorGfx.fillStyle(0xffe875, 1);
    cursorGfx.fillRect(0, 0, 8, 2); cursorGfx.fillRect(0, 0, 2, 8);
    cursorGfx.fillRect(24, 0, 8, 2); cursorGfx.fillRect(30, 0, 2, 8);
    cursorGfx.fillRect(0, 30, 8, 2); cursorGfx.fillRect(0, 24, 2, 8);
    cursorGfx.fillRect(24, 30, 8, 2); cursorGfx.fillRect(30, 24, 2, 8);
    this.cursorContainer = this.add.container(0, 0, [cursorGfx]).setDepth(15);

    this.menuContainer = this.add.container(0, 0).setDepth(20).setVisible(false);
    // The view goes where the action is: the square, or whoever is choosing from the menu.
    followOnMap(this, engine.map.cols, engine.map.rows, () => {
      if (this.phase !== 'menu') return { x: this.cursorContainer.x + 16, y: this.cursorContainer.y + 16 };
      const active = engine.getActiveUnit();
      return { x: active.col * 32 + 16, y: active.row * 32 + 16 };
    }, 0.18);

    this.redrawTiles();
    this.syncUnitSprites();

    // Classic blinking turn cursor
    this.time.addEvent({
      delay: 320,
      loop: true,
      callback: () => {
        if (!this.isDestroyed && !this.seeking) this.cursorContainer.setVisible(!this.cursorContainer.visible);
      },
    });

    // Animate only the highlighted menu icon.
    this.time.addEvent({
      delay: 140,
      loop: true,
      callback: () => {
        if (this.isDestroyed || !this.menuContainer.visible) return;
        this.menuFrame += 1;
        for (const icon of this.menuIcons) {
          drawMenuIcon(icon.gfx, icon.kind, icon.idx === (this.spellIdx ?? this.menuIdx) ? this.menuFrame : 0);
        }
      },
    });

    // Pointer hover only moves targeting cursor when in attack/skill mode
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (this.isDestroyed || (this.phase !== 'attack' && this.phase !== 'skill') || this.scene.isActive('BattleCutsceneScene')) return;
      const col = Math.floor(ptr.worldX / 32);
      const row = Math.floor(ptr.worldY / 32);
      if (this.targetTiles.some((t) => t.col === col && t.row === row)) {
        if (col !== this.hoverCoord.col || row !== this.hoverCoord.row) {
          this.hoverCoord = { col, row };
          this.redrawOverlay();
        }
      }
    });

    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.isDestroyed || this.phase === 'busy' || this.phase === 'menu' || this.scene.isActive('BattleCutsceneScene')) return;
      const col = Math.floor(ptr.worldX / 32);
      const row = Math.floor(ptr.worldY / 32);
      if (col < 0 || row < 0 || col >= engine.map.cols || row >= engine.map.rows) return;
      this.handlePointerClick(col, row);
    });

    // Keyboard input: instant tap + continuous frame-loop polling in update() for smooth glide
    this.cursors = this.input.keyboard?.createCursorKeys() ?? null;
    this.wasd = this.input.keyboard
      ? (this.input.keyboard.addKeys('W,A,S,D') as Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>)
      : null;

    const onKeyDown = (ev: KeyboardEvent) => {
      if (this.isDestroyed || this.phase === 'busy' || this.scene.isActive('BattleCutsceneScene')) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(ev.key)) {
        ev.preventDefault();
      }
      const dir = this.eventToDir(ev.key);
      if (dir) {
        this.lastHeldDir = dir;
        if (!ev.repeat) {
          const { dx, dy } = this.dirToDelta(dir);
          if (this.phase === 'move') {
            if (!this.activeMove) this.startBattleMoveStep(dx, dy, []);
          } else {
            this.handleDirection(dx, dy);
            this.dirRepeatTimer = BattleScene.DIR_INITIAL_DELAY_SEC;
          }
        }
        return;
      }

      if (!ev.repeat && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'z' || ev.key === 'Z')) {
        if (this.phase === 'move' && this.activeMove) {
          this.pendingConfirm = true;
        } else {
          this.handleConfirm();
        }
      } else if (!ev.repeat && (ev.key === 'Escape' || ev.key === 'x' || ev.key === 'X')) {
        this.handleCancel();
      }
    };
    this.input.keyboard?.on('keydown', onKeyDown);

    // React UI command bridge
    const onUiCmd = (cmd: { type: string; skillId?: string; itemId?: string; permadeath?: boolean }) => {
      if (this.isDestroyed) return;
      if (cmd.type === 'reset') {
        this.scene.restart();
        return;
      }
      if (cmd.type === 'toggle_permadeath') {
        engine.permadeath = Boolean(cmd.permadeath);
        bus.emit('state:changed', undefined);
        return;
      }
      if (this.phase === 'busy' || engine.outcome !== 'ongoing') return;
      const active = engine.getActiveUnit();
      if (active.faction !== 'player') return;

      if (cmd.type === 'mode_attack') this.enterAttackMode();
      else if (cmd.type === 'mode_skill' && cmd.skillId) this.enterSkillMode(cmd.skillId);
      else if (cmd.type === 'use_herb') this.useSomething(() => engine.performHerb());
      else if (cmd.type === 'use_item' && cmd.itemId) this.useSomething(() => engine.performItem(cmd.itemId!));
      else if (cmd.type === 'stay') this.finishUnitTurn();
      else if (cmd.type === 'undo_move') this.handleCancel();
    };
    bus.on('ui:command', onUiCmd);

    // CRITICAL: Clean up on BOTH shutdown and destroy so StrictMode teardown never leaks ghost listeners!
    const cleanup = () => {
      this.isDestroyed = true;
      this.activeMove = null;
      this.pendingConfirm = false;
      this.cursors = null;
      this.wasd = null;
      audioManager.stopOverlayBgm();
      bus.off('ui:command', onUiCmd);
      this.input.keyboard?.off('keydown', onKeyDown);
    };
    this.events.once('shutdown', cleanup);
    this.events.once('destroy', cleanup);

    const active = engine.getActiveUnit();
    this.cursorContainer.setPosition(active.col * 32, active.row * 32);
    this.phase = 'busy';
    this.beat({ turn: 1, fallen: [] });
  }

  update(_time: number, delta: number) {
    if (this.isDestroyed) return;
    let dt = Math.min(delta, 50) / 1000;
    if (this.gamepadActionLock > 0) this.gamepadActionLock -= dt;
    if (this.phase === 'busy' || this.scene.isActive('BattleCutsceneScene')) return;

    const pad = this.input.gamepad?.getPad(0);

    if (this.phase === 'move') {
      if (pad && this.gamepadActionLock <= 0) {
        if (pad.A) {
          this.gamepadActionLock = 0.24;
          if (this.activeMove) this.pendingConfirm = true;
          else this.handleConfirm();
          return;
        }
        if (pad.B) {
          this.gamepadActionLock = 0.24;
          this.handleCancel();
          return;
        }
      }

      // Smooth continuous tile-to-tile glide with zero pause between tiles
      while (this.activeMove) {
        this.activeMove.progress += dt * this.cfg.settings.walkSpeed;
        if (this.activeMove.progress < 1) {
          this.applyActiveBattleMove(this.activeMove);
          return;
        }

        const overflow = this.activeMove.progress - 1;
        const finished = this.activeMove;
        this.activeMove = null;

        if (finished.container) {
          finished.container.setPosition(finished.toCol * 32 + 16, finished.toRow * 32 + 16);
        }
        this.cursorContainer.setPosition(finished.toCol * 32, finished.toRow * 32);
        this.hoverCoord = { col: finished.toCol, row: finished.toRow };
        this.syncUnitSprites();
        this.showTurnCard();
        this.cfg.bus.emit('state:changed', undefined);

        if (this.pendingConfirm) {
          this.pendingConfirm = false;
          this.handleConfirm();
          return;
        }

        // Priority 1: continue along click-to-walk queued path
        if (finished.queuedSteps.length > 0) {
          const [next, ...rest] = finished.queuedSteps;
          if (this.startBattleMoveToCoord(next.col, next.row, rest)) {
            dt = overflow / this.cfg.settings.walkSpeed;
            continue;
          }
          return;
        }

        // Priority 2: zero-gap chain if a directional key or pad is still held
        const held = this.getHeldDirection(pad);
        if (!held) return;
        const { dx, dy } = this.dirToDelta(held);
        if (!this.startBattleMoveStep(dx, dy, [])) return;
        dt = overflow / this.cfg.settings.walkSpeed;
      }

      const held = this.getHeldDirection(pad);
      if (held) {
        const { dx, dy } = this.dirToDelta(held);
        this.startBattleMoveStep(dx, dy, []);
      }
      return;
    }

    // Menu / Attack / Skill held-direction repeat timer
    const held = this.getHeldDirection(pad);
    if (held) {
      this.dirRepeatTimer -= dt;
      if (this.dirRepeatTimer <= 0) {
        const { dx, dy } = this.dirToDelta(held);
        this.handleDirection(dx, dy);
        this.dirRepeatTimer = BattleScene.DIR_REPEAT_SEC;
      }
    } else {
      this.dirRepeatTimer = 0;
    }

    if (pad && this.gamepadActionLock <= 0) {
      if (pad.A) {
        this.gamepadActionLock = 0.24;
        this.handleConfirm();
      } else if (pad.B) {
        this.gamepadActionLock = 0.24;
        this.handleCancel();
      }
    }
  }

  private handleDirection(dx: number, dy: number) {
    if (this.phase === 'menu') {
      this.selectMenu(dy < 0 ? 0 : dx < 0 ? 1 : dx > 0 ? 2 : 3);
      return;
    }

    // Targeting: the arrows step between things you can actually hit.
    if (this.lockTargets.length === 0) return;
    const step = dx > 0 || dy > 0 ? 1 : -1;
    this.lockIdx = (this.lockIdx + step + this.lockTargets.length) % this.lockTargets.length;
    this.hoverCoord = { ...this.lockTargets[this.lockIdx] };
    if (this.lockTargets.length > 1) audioManager.playSfx('ui_move');
    this.redrawOverlay();
  }

  private selectMenu(idx: number) {
    if (idx === (this.spellIdx ?? this.menuIdx)) return;
    if (this.spellIdx === null) this.menuIdx = idx;
    else if (this.spellSquares()[idx]) this.spellIdx = idx;
    else return; // An empty square.
    audioManager.playSfx('ui_move');
    this.drawCrossMenu();
  }

  private showRefusal(text: string) {
    const active = this.cfg.engine.getActiveUnit();
    audioManager.playSfx('ui_error');
    // Keep the message clear of the cross menu around the unit.
    const y = active.row * 32 + 16;
    this.spawnFloatText(Math.max(70, Math.min(410, active.col * 32 + 16)), y > 110 ? y - 58 : y + 82, text, '#ff99a2');
  }

  private nothingInRange() {
    this.phase = 'menu';
    this.activeSkillId = null;
    this.targetTiles = [];
    const active = this.cfg.engine.getActiveUnit();
    this.hoverCoord = { col: active.col, row: active.row };
    this.drawCrossMenu();
    this.redrawOverlay();
    this.showRefusal('NOTHING IN RANGE');
  }

  private startBattleMoveStep(dx: number, dy: number, queuedSteps: GridCoord[]): boolean {
    const active = this.cfg.engine.getActiveUnit();
    // Turn first, so they face that way even when someone or something is in the way.
    if (!this.activeMove) this.figures.get(active.id)?.face(dx, dy);
    return this.startBattleMoveToCoord(active.col + dx, active.row + dy, queuedSteps);
  }

  private startBattleMoveToCoord(col: number, row: number, queuedSteps: GridCoord[]): boolean {
    const { engine } = this.cfg;
    if (this.activeMove) return false;
    if (col < 0 || row < 0 || col >= engine.map.cols || row >= engine.map.rows) return false;
    if (!this.walkable.has(tileKey(col, row))) return false;

    const active = engine.getActiveUnit();
    const fromCol = active.col;
    const fromRow = active.row;
    if (!engine.stepActiveUnitTo(col, row)) return false;

    this.hoverCoord = { col, row };
    audioManager.playSfx('step');
    this.activeMove = {
      container: this.unitContainers.get(active.id) ?? null,
      fromCol,
      fromRow,
      toCol: col,
      toRow: row,
      progress: 0,
      queuedSteps,
    };
    return true;
  }

  private applyActiveBattleMove(move: ActiveBattleMove) {
    const t = Math.max(0, Math.min(1, move.progress));
    const col = move.fromCol + (move.toCol - move.fromCol) * t;
    const row = move.fromRow + (move.toRow - move.fromRow) * t;
    if (move.container) {
      move.container.setPosition(col * 32 + 16, row * 32 + 16);
    }
    this.cursorContainer.setPosition(col * 32, row * 32);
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

  private handleConfirm() {
    const { engine, bus } = this.cfg;
    const active = engine.getActiveUnit();

    // Pressing Confirm in MOVE state stops movement and opens the 4-icon cross menu!
    if (this.phase === 'move') {
      if (this.activeMove) {
        this.pendingConfirm = true;
        return;
      }

      // The leader can leave from the exit square
      const exit = engine.map.exitSquare;
      if (exit && active.isLeader && active.col === exit.col && active.row === exit.row) {
        engine.outcome = 'egressed';
        engine.pushLog(`${active.name} retreated off the battlefield! Encounter resets on return.`);
        this.phase = 'busy';
        bus.emit('turn:card', null);
        bus.emit('battle:ended', { outcome: 'egressed' });
        bus.emit('state:changed', undefined);
        return;
      }

      if (!engine.canStopActiveUnitHere()) {
        this.showRefusal('OCCUPIED');
        return;
      }

      audioManager.playSfx('ui_confirm');
      this.phase = 'menu';
      this.spellIdx = null;
      this.menuIdx = 0;
      this.drawCrossMenu();
      this.redrawOverlay();
      bus.emit('state:changed', undefined);
      return;
    }

    if (this.phase === 'menu') {
      if (this.spellIdx !== null) this.chooseSpell(this.spellIdx);
      else if (this.menuIdx === 0) this.enterAttackMode();
      else if (this.menuIdx === 1) this.openMagic();
      else if (this.menuIdx === 2) this.openItems();
      else this.finishUnitTurn();
      return;
    }

    this.executeTargetAt(this.hoverCoord.col, this.hoverCoord.row);
  }

  private handlePointerClick(col: number, row: number) {
    const { engine, bus } = this.cfg;
    const active = engine.getActiveUnit();

    if (this.phase === 'move') {
      if (this.activeMove) return;
      // Clicking the active hero confirms stop & opens the 4-icon cross menu!
      if (col === active.col && row === active.row) {
        this.handleConfirm();
        return;
      }
      const key = tileKey(col, row);
      if (this.walkable.has(key)) {
        const path = engine.getPathForActive(col, row);
        if (path.length <= 1) return;
        const [first, ...rest] = path.slice(1);
        this.startBattleMoveToCoord(first.col, first.row, rest);
      } else {
        const clicked = engine.getUnitAt(col, row);
        if (clicked) bus.emit('unit:selected', { characterId: clicked.id });
      }
      return;
    }

    this.executeTargetAt(col, row);
  }

  private handleCancel() {
    const { engine, bus } = this.cfg;
    if (this.phase !== 'move' || engine.hasMovedThisTurn) audioManager.playSfx('ui_cancel');
    if (this.phase === 'attack' || this.phase === 'skill') {
      this.phase = 'menu';
      this.activeSkillId = null;
      this.targetTiles = [];
      const active = engine.getActiveUnit();
      this.hoverCoord = { col: active.col, row: active.row };
      this.drawCrossMenu();
      this.redrawOverlay();
      return;
    }
    if (this.phase === 'menu' && this.spellIdx !== null) {
      this.spellIdx = null;
      this.drawCrossMenu();
      return;
    }
    if (this.phase === 'menu') {
      // Back to MOVE state so you can keep adjusting with arrow keys!
      this.menuContainer.setVisible(false);
      this.phase = 'move';
      this.walkable = engine.getWalkableFromTurnOrigin();
      const active = engine.getActiveUnit();
      this.hoverCoord = { col: active.col, row: active.row };
      this.redrawOverlay();
      bus.emit('state:changed', undefined);
      return;
    }
    if (this.phase === 'move' && engine.hasMovedThisTurn && !this.activeMove) {
      engine.undoActiveMove();
      const active = engine.getActiveUnit();
      this.syncUnitSprites();
      this.hoverCoord = { col: active.col, row: active.row };
      this.cursorContainer.setPosition(active.col * 32, active.row * 32);
      this.redrawOverlay();
      bus.emit('state:changed', undefined);
    }
  }

  /** Shows whose turn it is in the upper right, or the upper left when the square or menu is up there. */
  private showTurnCard() {
    const { col, row } = this.hoverCoord;
    const { map } = this.cfg.engine;
    this.cfg.bus.emit('turn:card', {
      unitId: this.cfg.engine.getActiveUnit().id,
      side: col * 32 + 16 > viewCentre(col * 32 + 16, map.cols * 32, 480) && row * 32 + 16 < viewCentre(row * 32 + 16, map.rows * 32, 270) - 48 ? 'left' : 'right',
    });
  }

  private launchCutscene(payload: BattleCutscenePayload) {
    this.cfg.bus.emit('turn:card', null);
    if (this.cfg.cutsceneTrack) {
      audioManager.playTrack(this.cfg.cutsceneTrack, true);
    }
    const { engine } = this.cfg;
    const [from, to] = payload.kind === 'attack' ? [payload.attacker, payload.defender] : [payload.caster, payload.targets[0] ?? payload.caster];
    const at = (id: string) => engine.units.find((u) => u.id === id) ?? engine.getActiveUnit();
    this.scene.launch('BattleCutsceneScene', {
      payload,
      place: fightPlace(engine.map, [...engine.tileRegistry.values()], at(from.id), at(to.id), (sq) => engine.getTileDefAt(sq.col, sq.row)),
      textSpeed: this.cfg.settings.textSpeed,
      timing: resolveCutsceneTiming(payload, this.cfg.cutsceneConfig, this.cfg.engine.skillRegistry),
      onComplete: () => {
        audioManager.stopOverlayBgm();
        if (this.isDestroyed) return;
        this.syncUnitSprites();
        this.redrawTiles();
        this.cfg.bus.emit('state:changed', undefined);
        this.finishUnitTurn();
      },
    });
    this.scene.bringToTop('BattleCutsceneScene');
  }

  private executeTargetAt(col: number, row: number) {
    const { engine, bus } = this.cfg;
    const active = engine.getActiveUnit();

    if (this.phase === 'attack') {
      const target = engine.getUnitAt(col, row);
      const valid = this.targetTiles.some((t) => t.col === col && t.row === row);
      if (valid && target && target.faction !== active.faction) {
        const payload = engine.performBasicAttack(target.id);
        this.phase = 'busy';
        this.menuContainer.setVisible(false);
        this.targetTiles = [];
        this.redrawOverlay();
        if (payload) {
          this.launchCutscene(payload);
        } else {
          this.finishUnitTurn();
        }
      }
      return;
    }

    if (this.phase === 'skill' && this.activeSkillId) {
      const valid = this.targetTiles.some((t) => t.col === col && t.row === row);
      if (!valid) return;
      const skillId = this.activeSkillId;
      const res = engine.performSkill(skillId, col, row);
      if (!res.ok) {
        this.showRefusal(res.message);
        return;
      }
      this.phase = 'busy';
      this.menuContainer.setVisible(false);
      this.targetTiles = [];
      this.activeSkillId = null;
      this.redrawOverlay();
      this.redrawTiles();
      this.syncUnitSprites();
      bus.emit('state:changed', undefined);

      if (res.cutscene) this.launchCutscene(res.cutscene);
      else this.finishUnitTurn();
    }
  }

  private beginCurrentUnitTurn() {
    if (this.isDestroyed) return;
    const { engine, bus } = this.cfg;
    this.menuContainer.setVisible(false);
    this.activeSkillId = null;
    this.targetTiles = [];
    this.activeMove = null;
    this.pendingConfirm = false;

    if (engine.outcome !== 'ongoing') {
      this.phase = 'busy';
      if (engine.outcome !== 'egressed') audioManager.playSfx(engine.outcome);
      bus.emit('battle:ended', { outcome: engine.outcome });
      bus.emit('state:changed', undefined);
      return;
    }

    const active = engine.getActiveUnit();
    this.hoverCoord = { col: active.col, row: active.row };
    bus.emit('unit:selected', { characterId: active.id });
    bus.emit('state:changed', undefined);

    // The square seeks out whoever is next, then snaps onto them with a sound.
    this.phase = 'busy';
    this.seeking = true;
    this.cursorContainer.setVisible(true);
    const squares = Phaser.Math.Distance.Between(this.cursorContainer.x, this.cursorContainer.y, active.col * 32, active.row * 32) / 32;
    this.tweens.add({
      targets: this.cursorContainer,
      x: active.col * 32,
      y: active.row * 32,
      duration: Math.min(620, 220 + squares * 45),
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (this.isDestroyed) return;
        this.seeking = false;
        audioManager.playSfx('cursor_lock');
        this.showTurnCard();
        if (active.faction === 'enemy') {
          this.walkable = new Map();
          this.redrawOverlay();
          this.time.delayedCall(320, () => {
            if (!this.isDestroyed) this.runEnemyTurn();
          });
        } else {
          this.phase = 'move';
          this.walkable = engine.getWalkableFromTurnOrigin();
          this.redrawOverlay();
        }
      },
    });
  }

  private enterAttackMode() {
    this.spellIdx = null;
    const { engine } = this.cfg;
    const active = engine.getActiveUnit();
    if (!engine.canStopActiveUnitHere()) {
      this.showRefusal('OCCUPIED');
      return;
    }
    const lock = engine.getLockOnTargets(null);
    if (lock.length === 0) {
      this.nothingInRange();
      return;
    }
    audioManager.playSfx('ui_confirm');
    this.menuContainer.setVisible(false);
    this.activeSkillId = null;
    this.targetTiles = getWeaponTargetTiles(
      { col: active.col, row: active.row },
      active.weaponRange,
      engine.map.cols,
      engine.map.rows,
    );
    this.phase = 'attack';
    this.lockOn(lock);
  }

  private lockOn(targets: GridCoord[]) {
    this.lockTargets = targets;
    this.lockIdx = 0;
    this.hoverCoord = { ...targets[0] };
    this.redrawOverlay();
  }

  private enterSkillMode(skillId: string) {
    const { engine, bus } = this.cfg;
    const active = engine.getActiveUnit();
    if (!engine.canStopActiveUnitHere()) {
      this.showRefusal('OCCUPIED');
      return;
    }
    const skill = engine.skillRegistry.get(skillId);
    if (!skill) return;

    if (active.mp < skill.mpCost) {
      this.showRefusal('LOW MP');
      return;
    }

    if (skill.effects.includes('egress')) {
      engine.performSkill(skillId, active.col, active.row);
      bus.emit('turn:card', null);
      this.menuContainer.setVisible(false);
      this.phase = 'busy';
      audioManager.playSfx('portal');
      bus.emit('battle:ended', { outcome: 'egressed' });
      bus.emit('state:changed', undefined);
      return;
    }

    const lock = engine.getLockOnTargets(skillId);
    if (lock.length === 0) {
      this.nothingInRange();
      return;
    }
    audioManager.playSfx('ui_confirm');
    this.menuContainer.setVisible(false);
    this.activeSkillId = skillId;
    this.targetTiles = getSkillAimTiles(
      { col: active.col, row: active.row },
      skill,
      engine.map.cols,
      engine.map.rows,
    );
    this.phase = 'skill';
    this.lockOn(lock);
  }

  /** Uses a herb or something from the bag, if it would help. */
  private useSomething(use: () => BattleCutscenePayload | null) {
    const { engine, bus } = this.cfg;
    if (!engine.canStopActiveUnitHere()) {
      this.showRefusal('OCCUPIED');
      return;
    }
    const cutscene = use();
    if (!cutscene) {
      this.showRefusal('NO NEED');
      return;
    }
    this.phase = 'busy';
    this.menuContainer.setVisible(false);
    this.targetTiles = [];
    this.redrawOverlay();
    this.syncUnitSprites();
    bus.emit('state:changed', undefined);
    this.launchCutscene(cutscene);
  }

  private finishUnitTurn() {
    if (this.isDestroyed) return;
    const { engine, bus } = this.cfg;
    bus.emit('turn:card', null);
    const res = engine.endActiveTurn();
    this.redrawTiles();
    this.syncUnitSprites();
    bus.emit('state:changed', undefined);
    this.phase = 'busy';
    this.placeCursor();
    this.playDefeats(() => this.beat({ turn: res.newTurn ? engine.turnNumber : undefined, fallen: engine.takeFallen() }));
  }

  /** Lets the story play a scene, then carries on with the battle. */
  private beat(beat: BattleBeat) {
    const resume = () => {
      if (this.isDestroyed) return;
      this.syncUnitSprites();
      this.beginCurrentUnitTurn();
    };
    if (this.cfg.onBeat && (beat.turn !== undefined || beat.fallen.length)) this.cfg.onBeat(beat, resume);
    else resume();
  }

  private runEnemyTurn() {
    if (this.isDestroyed) return;
    const { engine, bus } = this.cfg;
    const enemy = engine.getActiveUnit();
    const result = engine.stepEnemyAI();
    this.animatePath(enemy.id, result.movePath, () => {
      if (this.isDestroyed) return;
      this.syncUnitSprites();
      bus.emit('state:changed', undefined);
      if (result.cutscene) {
        this.launchCutscene(result.cutscene);
      } else {
        this.spawnFloatText(enemy.col * 32 + 16, enemy.row * 32, result.message.slice(0, 14), '#ffbc6b');
        this.time.delayedCall(480, () => {
          if (!this.isDestroyed) this.finishUnitTurn();
        });
      }
    });
  }

  private animatePath(unitId: string, path: GridCoord[], done: () => void) {
    const container = this.unitContainers.get(unitId);
    if (!container || path.length <= 1) {
      done();
      return;
    }

    const steps = path.slice(1);
    const stepNext = (i: number) => {
      if (this.isDestroyed) return;
      if (i >= steps.length) {
        done();
        return;
      }
      const pt = steps[i];
      this.tweens.add({
        targets: container,
        x: pt.col * 32 + 16,
        y: pt.row * 32 + 16,
        duration: 1000 / this.cfg.settings.walkSpeed,
        onStart: () => audioManager.playSfx('step'),
        // The square stays on whoever is walking.
        onUpdate: () => this.cursorContainer.setPosition(container.x - 16, container.y - 16),
        onComplete: () => {
          this.hoverCoord = { col: pt.col, row: pt.row };
          this.showTurnCard();
          stepNext(i + 1);
        },
      });
    };
    stepNext(0);
  }

  /** The spells the active unit can choose to cast. */
  private spellChoices() {
    const { engine } = this.cfg;
    return engine.getActiveUnit().skills.flatMap((id) => {
      const s = engine.skillRegistry.get(id);
      return s && s.timing === 'action' ? [s] : [];
    });
  }

  /** What the small menu shows: spells, or what can be used up. */
  private choices(): MenuChoice[] {
    const { engine } = this.cfg;
    const active = engine.getActiveUnit();
    if (!this.showsItems) return this.spellChoices().map((s) => ({ label: `${s.name.toUpperCase()}  ${s.mpCost} MP`, kind: spellIcon(s), tooDear: active.mp < s.mpCost, action: () => this.enterSkillMode(s.id) }));
    return [
      ...(active.herbsLeft > 0 ? [{ label: `HERB  ${active.herbsLeft}`, kind: 'heal' as const, action: () => this.useSomething(() => engine.performHerb()) }] : []),
      ...engine.bagChoices().map(({ item, count }) => ({ label: `${item.name.toUpperCase()}  ${count}`, kind: 'item' as const, action: () => this.useSomething(() => engine.performItem(item.id)) })),
    ];
  }

  private openMagic() { this.openChoices(false); }
  private openItems() { this.openChoices(true); }

  private openChoices(items: boolean) {
    this.showsItems = items;
    if (this.choices().length === 0) this.showRefusal(items ? 'NO ITEMS' : 'NO SPELLS');
    else {
      audioManager.playSfx('ui_confirm');
      this.spellIdx = 0;
      this.spellPage = 0;
      this.drawCrossMenu();
    }
  }

  /** What is in each of the four squares: top, left, right, bottom. */
  private spellSquares() {
    const all = this.choices();
    if (all.length <= 4) return [0, 1, 2, 3].map((i) => all[i] ?? null);
    const from = this.spellPage * 3;
    return [all[from] ?? null, all[from + 1] ?? null, all[from + 2] ?? null, 'more' as const];
  }

  private chooseSpell(idx: number) {
    const picked = this.spellSquares()[idx];
    if (!picked) return;
    if (picked !== 'more') {
      picked.action();
      return;
    }
    audioManager.playSfx('ui_confirm');
    this.spellPage = (this.spellPage + 1) % Math.ceil(this.choices().length / 3);
    this.spellIdx = 0;
    this.drawCrossMenu();
  }

  /** The four squares around whoever is acting: the main choices, or their spells. */
  private drawCrossMenu() {
    const active = this.cfg.engine.getActiveUnit();
    this.menuContainer.removeAll(true);
    this.menuContainer.setVisible(true);
    this.menuIcons = [];

    const cx = Math.max(52, Math.min(Math.max(480, this.cfg.engine.map.cols * 32) - 52, active.col * 32 + 16));
    const cy = Math.max(50, Math.min(Math.max(270, this.cfg.engine.map.rows > 9 ? this.cfg.engine.map.rows * 32 : 0) - 66, active.row * 32 + 16));
    this.menuContainer.setPosition(cx, cy);

    type Square = { label: string; kind: MenuIconKind; action: () => void; tooDear?: boolean } | null;
    const squares: Square[] =
      this.spellIdx === null
        ? [
            { label: 'ATTACK', kind: 'attack', action: () => this.enterAttackMode() },
            { label: 'MAGIC', kind: 'magic', action: () => this.openMagic() },
            { label: 'ITEM', kind: 'item', action: () => this.openItems() },
            { label: 'STAY', kind: 'stay', action: () => this.finishUnitTurn() },
          ]
        : this.spellSquares().map((s, i) => {
            if (!s) return null;
            const action = () => this.chooseSpell(i);
            if (s === 'more') return { label: 'MORE', kind: 'more', action };
            return { ...s, action };
          });
    const places = [[0, -31], [-31, 0], [31, 0], [0, 31]];

    squares.forEach((s, idx) => {
      const [dx, dy] = places[idx];
      const sel = idx === (this.spellIdx ?? this.menuIdx);
      const box = this.add.graphics();
      box.fillStyle(0x070e26, 1);
      box.fillRect(dx - 15, dy - 15, 30, 30);
      box.fillStyle(sel ? 0xffe875 : s ? 0xc8daf7 : 0x55648c, 1);
      box.fillRect(dx - 14, dy - 14, 28, 28);
      box.fillStyle(sel ? 0x264b9e : 0x15295e, 1);
      box.fillRect(dx - 12, dy - 12, 24, 24);

      const zone = this.add.zone(dx, dy, 30, 30).setInteractive({ useHandCursor: Boolean(s) });
      zone.on('pointerover', () => this.selectMenu(idx));
      zone.on('pointerdown', (_p: unknown, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
        // Keep this click from also landing on the map tile underneath the menu.
        ev.stopPropagation();
        s?.action();
      });
      this.menuContainer.add([box, zone]);
      if (!s) return;

      const icon = this.add.graphics().setPosition(dx, dy).setAlpha(s.tooDear ? 0.4 : 1);
      drawMenuIcon(icon, s.kind, sel ? this.menuFrame : 0);
      this.menuIcons.push({ gfx: icon, kind: s.kind, idx });
      this.menuContainer.add(icon);
      if (sel) {
        const txt = this.add
          .text(0, 54, s.label, {
            fontFamily: 'monospace',
            fontSize: '9px',
            fontStyle: 'bold',
            color: s.tooDear ? '#ff99a2' : '#ffe875',
            backgroundColor: '#070e26',
            padding: { x: 4, y: 1 },
          })
          .setOrigin(0.5);
        // Long names stay on the screen at the edges of the map.
        const half = txt.width / 2 + 2;
        txt.x = Math.max(half - cx, Math.min(Math.max(480, this.cfg.engine.map.cols * 32) - half - cx, 0));
        this.menuContainer.add(txt);
      }
    });
    this.placeCursor();
  }

  private redrawTiles() {
    const { engine } = this.cfg;
    this.tileArt.clear();
    for (const t of this.tileTexts) t.destroy();
    this.tileTexts = [];

    const groundOf = (c: number, r: number) => {
      const rt = engine.getTileAt(c, r);
      return rt && engine.tileRegistry.get(rt.currentTileId)?.stands ? (rt.underTileId ?? rt.currentTileId) : rt?.currentTileId;
    };
    const ground = this.tileArt.codes(Array.from({ length: engine.map.rows }, (_, r) => Array.from({ length: engine.map.cols }, (_, c) => groundOf(c, r))));
    for (let r = 0; r < engine.map.rows; r++) {
      for (let c = 0; c < engine.map.cols; c++) {
        const rt = engine.getTileAt(c, r);
        const def = rt ? engine.tileRegistry.get(rt.currentTileId) : undefined;
        if (!def) continue;
        if (def.stands && rt?.underTileId) this.tileArt.draw(rt.underTileId, c, r);
        else this.tileArt.draw(def.id, c, r);
        this.tileArt.drawEdges(ground, c, r);
        if (def.stands && rt?.underTileId) this.tileArt.draw(def.id, c, r);
        if (rt && rt.remainingTurns !== null && rt.currentTileId !== rt.baseTileId) {
          const lbl = this.add
            .text(c * 32 + 4, r * 32 + 20, `${rt.remainingTurns}T`, {
              fontFamily: 'monospace',
              fontSize: '8px',
              color: '#e6faff',
              backgroundColor: '#0c2345',
            })
            .setDepth(6);
          this.tileTexts.push(lbl);
        }
      }
    }

    this.tileArt.sync();

    const exit = engine.map.exitSquare;
    if (!exit) return;
    const exitLbl = this.add
      .text(exit.col * 32 + 2, exit.row * 32 + 2, 'EXIT', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: '#ffe875',
        backgroundColor: '#122140',
      })
      .setDepth(6);
    this.tileTexts.push(exitLbl);
  }

  /** The square sits on whatever is being chosen: a menu picture while the menu is open, otherwise a square on the map. */
  private placeCursor() {
    if (this.phase === 'menu') {
      const icon = this.menuIcons.find((i) => i.idx === (this.spellIdx ?? this.menuIdx));
      if (icon) this.cursorContainer.setPosition(this.menuContainer.x + icon.gfx.x - 16, this.menuContainer.y + icon.gfx.y - 16).setDepth(25);
      return;
    }
    this.cursorContainer.setPosition(this.hoverCoord.col * 32, this.hoverCoord.row * 32).setDepth(15);
  }

  private redrawOverlay() {
    const { engine } = this.cfg;
    this.overlayGfx.clear();

    if (this.phase === 'move') {
      this.overlayGfx.fillStyle(0x40a6ff, 0.25);
      this.overlayGfx.lineStyle(1, 0xb8e0ff, 0.72);
      for (const key of this.walkable.keys()) {
        const [c, r] = key.split(',').map(Number);
        this.overlayGfx.fillRect(c * 32 + 1, r * 32 + 1, 30, 30);
        this.overlayGfx.strokeRect(c * 32 + 1.5, r * 32 + 1.5, 29, 29);
      }
    }

    if (this.phase === 'attack' || this.phase === 'skill') {
      const col = this.phase === 'attack' ? 0xffa838 : 0x62e6ff;
      this.overlayGfx.fillStyle(col, 0.24);
      this.overlayGfx.lineStyle(1, col, 0.85);
      for (const t of this.targetTiles) {
        this.overlayGfx.fillRect(t.col * 32 + 2, t.row * 32 + 2, 28, 28);
        this.overlayGfx.strokeRect(t.col * 32 + 2.5, t.row * 32 + 2.5, 27, 27);
      }

      if (this.phase === 'skill' && this.activeSkillId) {
        const skill = engine.skillRegistry.get(this.activeSkillId);
        const active = engine.getActiveUnit();
        const isAimValid = this.targetTiles.some((t) => t.col === this.hoverCoord.col && t.row === this.hoverCoord.row);
        if (skill && isAimValid) {
          const affected = getSkillAffectedTiles(
            { col: active.col, row: active.row },
            this.hoverCoord,
            skill,
            engine.map.cols,
            engine.map.rows,
          );
          this.overlayGfx.fillStyle(0xffe875, 0.36);
          for (const a of affected) {
            this.overlayGfx.fillRect(a.col * 32 + 3, a.row * 32 + 3, 26, 26);
          }
        }
      }
    }

    if (!this.activeMove) this.placeCursor();
    if (this.phase !== 'busy') this.showTurnCard();
  }

  private syncUnitSprites() {
    const { engine } = this.cfg;
    for (const u of engine.units) {
      let c = this.unitContainers.get(u.id);
      // The defeated stay where they are until playDefeats sends them off.
      if (!u.alive) continue;
      if (!c) {
        c = this.createUnitSprite(u);
        this.unitContainers.set(u.id, c);
      } else {
        c.setPosition(u.col * 32 + 16, u.row * 32 + 16);
        this.redrawUnitBar(c, u);
      }
    }
  }

  /** Everyone who has just been defeated spins and bursts together before the battle goes on. */
  private playDefeats(done: () => void) {
    const gone = this.cfg.engine.units.flatMap((u) => {
      const container = this.unitContainers.get(u.id);
      return !u.alive && container ? [{ id: u.id, container, figure: this.figures.get(u.id) }] : [];
    });
    if (gone.length === 0) {
      done();
      return;
    }
    for (const { id } of gone) {
      this.unitContainers.delete(id);
      this.figures.delete(id);
    }
    // Keeps the yellow square out of the way.
    this.seeking = true;
    this.cursorContainer.setVisible(false);
    spinAndBurst(this, gone, () => {
      if (!this.isDestroyed) done();
    });
  }

  private createUnitSprite(u: BattleUnitState): Phaser.GameObjects.Container {
    const hpGfx = this.add.graphics().setName('hpBar');
    const { container, figure } = createPerson(this, u.look, [hpGfx]);
    this.figures.set(u.id, figure);
    container.setPosition(u.col * 32 + 16, u.row * 32 + 16).setDepth(10);
    this.redrawUnitBar(container, u);
    return container;
  }

  private redrawUnitBar(c: Phaser.GameObjects.Container, u: BattleUnitState) {
    const bar = c.getByName('hpBar') as Phaser.GameObjects.Graphics | null;
    if (!bar) return;
    bar.clear();
    bar.fillStyle(0x060c1a, 1);
    bar.fillRect(-12, 12, 24, 4);
    const fill = Math.max(0, Math.round((u.hp / u.stats.hp) * 22));
    bar.fillStyle(u.faction === 'player' ? 0x4ee075 : 0xe84855, 1);
    bar.fillRect(-11, 13, fill, 2);
  }

  private spawnFloatText(x: number, y: number, text: string, color: string) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color,
        stroke: '#060c1a',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(30);
    this.tweens.add({ targets: t, y: y - 18, alpha: 0, duration: 900, onComplete: () => t.destroy() });
  }
}
