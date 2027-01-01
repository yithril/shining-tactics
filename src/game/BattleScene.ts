import Phaser from 'phaser';
import { fightPlace } from '../engine/backdrop';
import { audioManager } from '../engine/audio';
import type { Emote, Felt } from '../engine/emotes';
import type { BattleCutscenePayload, BattleEngine, BattleUnitState, Loot } from '../engine/battleEngine';
import { resolveCutsceneTiming } from '../engine/cutscenePreview';
import { CONDITIONS, playsItself, wardsOf } from '../engine/conditions';
import { drawWards } from './wards';
import { canPay, costWords, groupSpells, levelOf, type SpellGroup } from '../engine/kit';
import { itemIcon, spellIcon, type MenuIconKind } from './menuIcons';
import type { GameEventBus, GameEvents } from '../engine/events';
import { tileKey, type GridCoord } from '../engine/pathfinding';
import { getSkillAffectedTiles, getSkillAimTiles, getWeaponTargetTiles } from '../engine/targeting';
import { HEALTH } from '../engine/looks';
import { followOnMap, useFullDetail, viewCentre, SHARP_TEXT } from './artStyleConfig';
import { fallDown, spinAndBurst, splash } from './defeatFx';
import { FADE_MS } from './BattleCutsceneScene';
import { TileArt } from './tileArt';
import { loadPictures, type MapFigure } from './figures';
import { loadEmotes, showEmote } from './feelings';
import { createPerson } from './thingArt';
import type { AssetManifestEntry, AudioTrack, CutsceneConfig, GameSettings, Skill } from '../schemas/gameSchemas';

type TurnPhase = GameEvents['battle:phase'];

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

/** Where someone can walk or aim: a pale gray, so the ground still shows. */
const RANGE = [0xb4b8c0, 0.26] as const;

interface MenuChoice { label: string; kind: MenuIconKind; action: () => void; tooDear?: boolean }

export class BattleScene extends Phaser.Scene {
  private static readonly DIR_INITIAL_DELAY_SEC = 0.24;
  private static readonly DIR_REPEAT_SEC = 0.13;

  private readonly cfg: BattleSceneConfig;
  private tileArt!: TileArt;
  /** The ground as it was last drawn. */
  private groundShown = '';
  private overlayGfx!: Phaser.GameObjects.Graphics;
  private cursorContainer!: Phaser.GameObjects.Container;
  private tileTexts: Phaser.GameObjects.Text[] = [];
  private unitContainers = new Map<string, Phaser.GameObjects.Container>();
  private figures = new Map<string, MapFigure>();

  private phase: TurnPhase = 'move';
  private activeSkillId: string | null = null;
  /** What is being handed to someone, while choosing who. */
  private activeItemId: string | null = null;
  /** The phase the screen was last told about. */
  private phaseTold: TurnPhase | null = null;
  private walkable = new Map<string, number>();
  private targetTiles: GridCoord[] = [];
  private lockTargets: GridCoord[] = [];
  /** Where the square may go while aiming: only where it would do something. */
  private aims: GridCoord[] = [];
  private lockIdx = 0;
  /** The menu around whoever is acting. It is drawn over the canvas, so it is sharp at any size. */
  private menu: { x: number; y: number; squares: Array<MenuChoice | null> } | null = null;
  private menuShown = '';
  /** What a monster has, while the player chooses which thing to go for. */
  private loot: { col: number; row: number; name: string; choices: Loot[]; at: number } | null = null;
  /** Which square is picked while the spells are showing, or null when the main menu is. */
  private spellIdx: number | null = null;
  /** The spell whose level is being chosen. Kept while aiming, to come back to. */
  private levels: { group: SpellGroup; at: number } | null = null;
  /** The small menu shows things to use instead of spells. */
  private showsItems = false;
  /** Only used by someone who knows more spells than there are squares. */
  private spellPage = 0;
  private hoverCoord: GridCoord = { col: 4, row: 3 };
  private menuIdx = 0; // 0=Attack(top), 1=Skill(left), 2=Herb(right), 3=Stay(bottom)
  private activeMove: ActiveBattleMove | null = null;
  private pendingConfirm = false;
  /** True while the square is out of the way of someone being defeated. */
  private squareHidden = false;
  private isDestroyed = false;
  /** Where the player has already been warned that the ground is about to give way. */
  private warned = '';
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
    loadEmotes(this);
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

  /** Someone on the field shows a feeling. */
  feel(who: string, emote: Emote): Felt {
    if (this.isDestroyed || !this.unitContainers.size) return 'wait';
    // With several of a kind, the first one still standing speaks for them.
    const unit = this.cfg.engine.units.find((u) => u.alive && (u.id === who || u.characterId === who));
    const sprite = unit && this.unitContainers.get(unit.id);
    if (!sprite) return 'gone';
    showEmote(this, sprite, emote);
    return 'shown';
  }

  create() {
    const { engine, bus } = this.cfg;
    this.isDestroyed = false;
    this.activeMove = null;
    this.pendingConfirm = false;
    this.squareHidden = false;
    this.lastHeldDir = null;
    this.dirRepeatTimer = 0;
    this.gamepadActionLock = 0;

    useFullDetail(this);
    this.groundShown = '';
    this.phaseTold = null;
    this.tileArt = new TileArt(this, [...engine.tileRegistry.values()]);
    this.overlayGfx = this.add.graphics().setDepth(5);

    // The square around whoever's turn it is, or what is aimed at. The dark edge keeps it visible on light ground.
    const cursorGfx = this.add.graphics();
    cursorGfx.lineStyle(4, 0x23262e, 0.55).strokeRoundedRect(1, 1, 30, 30, 6);
    cursorGfx.lineStyle(2, 0xe2e4e9, 1).strokeRoundedRect(1, 1, 30, 30, 6);
    this.cursorContainer = this.add.container(0, 0, [cursorGfx]).setDepth(15);

    // The view goes where the action is: the square, or whoever is choosing from the menu.
    followOnMap(this, engine.map.cols, engine.map.rows, () => {
      if (this.phase !== 'menu') return { x: this.cursorContainer.x + 16, y: this.cursorContainer.y + 16 };
      const active = engine.getActiveUnit();
      return { x: active.col * 32 + 16, y: active.row * 32 + 16 };
    }, 0.18);

    this.redrawTiles();
    this.syncUnitSprites();

    // Pointer hover only moves targeting cursor when in attack/skill mode
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (this.isDestroyed || (this.phase !== 'attack' && this.phase !== 'skill') || this.scene.isActive('BattleCutsceneScene')) return;
      const col = Math.floor(ptr.worldX / 32);
      const row = Math.floor(ptr.worldY / 32);
      if (this.aims.some((t) => t.col === col && t.row === row)) {
        if (col !== this.hoverCoord.col || row !== this.hoverCoord.row) {
          this.hoverCoord = { col, row };
          this.redrawOverlay();
        }
      }
    });

    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.isDestroyed || this.phase === 'busy' || this.phase === 'menu' || this.phase === 'level' || this.phase === 'loot' || this.scene.isActive('BattleCutsceneScene')) return;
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
    const onUiCmd = (cmd: { type: string; skillId?: string; itemId?: string; index?: number; permadeath?: boolean }) => {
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
      if (playsItself(active)) return;
      if (this.loot && !cmd.type.startsWith('loot_')) {
        this.closeLoot();
        this.phase = 'skill';
      }

      // Anything else pressed beside the picture ends the choice of a level.
      if (this.levels && !cmd.type.startsWith('level_') && cmd.type !== 'undo_move') {
        if (this.phase === 'level') this.handleCancel();
        this.dropLevels();
      }

      if (cmd.type === 'mode_attack') this.enterAttackMode();
      else if (cmd.type === 'mode_skill' && cmd.skillId) this.enterSkillMode(cmd.skillId);
      else if (cmd.type === 'use_herb') this.useSomething(() => engine.performHerb());
      else if (cmd.type === 'use_item' && cmd.itemId) this.chooseWho(cmd.itemId);
      else if (cmd.type === 'menu_hover') this.selectMenu(cmd.index ?? 0);
      else if (cmd.type === 'menu_pick') { this.selectMenu(cmd.index ?? 0); if ((this.spellIdx ?? this.menuIdx) === cmd.index) this.handleConfirm(); }
      else if (cmd.type === 'level_hover') this.selectLevel(cmd.index ?? 0);
      else if (cmd.type === 'level_pick') { this.selectLevel(cmd.index ?? 0); if (this.phase === 'level') this.handleConfirm(); }
      else if (cmd.type === 'loot_hover') this.selectLoot(cmd.index ?? 0);
      else if (cmd.type === 'loot_pick') { this.selectLoot(cmd.index ?? 0); this.handleConfirm(); }
      else if (cmd.type === 'loot_close') this.handleCancel();
      else if (cmd.type === 'stay') this.finishUnitTurn();
      else if (cmd.type === 'undo_move') this.handleCancel();
    };
    bus.on('ui:command', onUiCmd);

    // CRITICAL: Clean up on BOTH shutdown and destroy so StrictMode teardown never leaks ghost listeners!
    const cleanup = () => {
      this.isDestroyed = true;
      this.activeMove = null;
      this.pendingConfirm = false;
      this.closeMenu();
      if (this.loot) this.closeLoot();
      this.dropLevels();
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
    this.showWards(_time / 1000);
    if (this.phase !== this.phaseTold) this.cfg.bus.emit('battle:phase', (this.phaseTold = this.phase));
    // The menu already stands around whoever is choosing.
    this.cursorContainer.setVisible(!this.squareHidden && this.phase !== 'menu');
    this.showMenu();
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
    if (this.phase === 'level') {
      this.selectLevel((this.levels?.at ?? 0) + (dx > 0 || dy < 0 ? 1 : -1));
      return;
    }
    if (this.loot) {
      const { at, choices } = this.loot;
      this.selectLoot((at + (dx + dy > 0 ? 1 : -1) + choices.length) % choices.length);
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

  private selectLoot(at: number) {
    if (!this.loot || at === this.loot.at) return;
    this.loot = { ...this.loot, at };
    audioManager.playSfx('ui_move');
    this.showLoot();
  }

  private showLoot() {
    this.cfg.bus.emit('battle:loot', this.loot && {
      name: this.loot.name,
      at: this.loot.at,
      choices: this.loot.choices.map((l) => ({ name: l.item.name, kind: itemIcon(l.item), odds: l.odds })),
    });
  }

  private selectMenu(idx: number) {
    if (this.phase !== 'menu') return;
    if (idx === (this.spellIdx ?? this.menuIdx) || !this.menu?.squares[idx]) return;
    if (this.spellIdx === null) this.menuIdx = idx;
    else if (this.spellSquares()[idx]) this.spellIdx = idx;
    else return; // An empty square.
    audioManager.playSfx('ui_move');
    this.drawCrossMenu();
  }

  /** Says why not, in a line at the bottom of the picture. */
  private showRefusal(text: string) {
    audioManager.playSfx('ui_error');
    this.cfg.bus.emit('battle:note', text);
  }

  private nothingInRange(skill?: Skill) {
    this.backToChoice();
    this.showRefusal(skill?.effects.includes('steal') ? 'Nobody next to you has anything to steal.' : 'No target in reach.');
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

  /** From aiming back to the level, or to the menu when there was no level to choose. */
  private backToChoice() {
    this.activeSkillId = null;
    this.targetTiles = [];
    const active = this.cfg.engine.getActiveUnit();
    this.hoverCoord = { col: active.col, row: active.row };
    if (this.levels) {
      this.showLevels();
      return;
    }
    this.phase = 'menu';
    this.drawCrossMenu();
    this.redrawOverlay();
  }

  private selectLevel(at: number) {
    if (this.phase !== 'level' || !this.levels || at === this.levels.at || !this.levels.group.steps[at]) return;
    this.levels = { ...this.levels, at };
    audioManager.playSfx('ui_move');
    this.showLevels();
  }

  /** The window with the level, while the map shows how far that level reaches. */
  private showLevels() {
    if (!this.levels) return;
    const { engine, bus } = this.cfg;
    const active = engine.getActiveUnit();
    const { group, at } = this.levels;
    const skill = group.steps[at];
    this.closeMenu();
    this.phase = 'level';
    this.targetTiles = getSkillAimTiles({ col: active.col, row: active.row }, skill, engine.map.cols, engine.map.rows);
    this.redrawOverlay();
    const x = active.col * 32 + 16;
    bus.emit('battle:levels', {
      name: group.name, kind: spellIcon(skill), by: group.by, at, cost: costWords(skill, active),
      side: x > viewCentre(x, engine.map.cols * 32, 480) ? 'left' : 'right',
      steps: group.steps.map((s) => ({ label: group.by === 'level' ? String(levelOf(s)) : s.name.split(': ')[1], tooDear: !canPay(s, active) })),
    });
  }

  private dropLevels() {
    this.levels = null;
    this.cfg.bus.emit('battle:levels', null);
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
        this.showRefusal('Someone is already here. Stop on another square.');
        return;
      }

      // Everything in the menu ends the turn, so this is the moment to say it.
      const gives = engine.aboutToGive(active);
      const spot = `${engine.turnNumber}/${active.id}/${active.col},${active.row}`;
      if (gives && this.warned !== spot) {
        this.warned = spot;
        this.showRefusal(`This gives way after this round, and ${active.name} would fall ${gives === 'water' ? 'in the water' : 'and be defeated'}. Press again to stop here.`);
        return;
      }

      audioManager.playSfx('ui_confirm');
      this.phase = 'menu';
      this.spellIdx = null;
      // Stay comes first when there is nobody to attack.
      this.menuIdx = engine.isClimbingOut() || !engine.getLockOnTargets(null).length ? 3 : 0;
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

    if (this.phase === 'level' && this.levels) {
      this.enterSkillMode(this.levels.group.steps[this.levels.at].id);
      return;
    }

    if (this.loot && this.activeSkillId) {
      const { col, row, choices, at } = this.loot;
      this.closeLoot();
      this.useSkill(this.activeSkillId, col, row, choices[at].item.id);
      return;
    }

    this.executeTargetAt(this.hoverCoord.col, this.hoverCoord.row);
  }

  private closeLoot() {
    this.loot = null;
    this.showLoot();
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
    if (this.phase === 'loot') {
      this.closeLoot();
      this.phase = 'skill';
      this.redrawOverlay();
      return;
    }
    if (this.phase === 'level') this.dropLevels();
    if (this.phase === 'attack' || this.phase === 'skill' || this.phase === 'level') {
      this.backToChoice();
      return;
    }
    if (this.phase === 'menu' && this.spellIdx !== null) {
      this.spellIdx = null;
      this.drawCrossMenu();
      return;
    }
    if (this.phase === 'menu') {
      // Back to MOVE state so you can keep adjusting with arrow keys!
      this.closeMenu();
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
    const [from, to] = payload.kind === 'attack' ? [payload.attacker, payload.defender] : payload.kind === 'steal' ? [payload.thief, payload.victim] : [payload.caster, payload.targets[0] ?? payload.caster];
    const at = (id: string) => engine.units.find((u) => u.id === id) ?? engine.getActiveUnit();
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.launch('BattleCutsceneScene', {
        payload,
        place: fightPlace(engine.map, [...engine.tileRegistry.values()], at(from.id), at(to.id), (sq) => engine.getTileDefAt(sq.col, sq.row)),
        textSpeed: this.cfg.settings.textSpeed,
        timing: resolveCutsceneTiming(payload, this.cfg.cutsceneConfig, this.cfg.engine.skillRegistry),
        onComplete: () => {
          audioManager.stopOverlayBgm();
          if (this.isDestroyed) return;
          this.cameras.main.fadeIn(FADE_MS, 0, 0, 0);
          this.syncUnitSprites();
          this.redrawTiles();
          this.cfg.bus.emit('state:changed', undefined);
          this.finishUnitTurn();
        },
      });
      this.scene.bringToTop('BattleCutsceneScene');
    });
    this.cameras.main.fadeOut(FADE_MS, 0, 0, 0);
  }

  private executeTargetAt(col: number, row: number) {
    const { engine } = this.cfg;
    const active = engine.getActiveUnit();

    if (this.phase === 'attack') {
      const target = engine.getUnitAt(col, row);
      const valid = this.aims.some((t) => t.col === col && t.row === row);
      if (valid && target && target.faction !== active.faction) {
        const payload = engine.performBasicAttack(target.id);
        this.phase = 'busy';
        this.closeMenu();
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

    if (this.phase === 'skill' && this.activeItemId && !this.activeSkillId) {
      const [itemId, who] = [this.activeItemId, engine.getUnitAt(col, row)];
      if (who && engine.itemTargets(itemId).includes(who)) this.useSomething(() => engine.performItem(itemId, who.id));
      return;
    }
    if (this.phase === 'skill' && this.activeSkillId) {
      const valid = this.aims.some((t) => t.col === col && t.row === row);
      if (!valid) return;
      const victim = engine.getUnitAt(col, row);
      if (victim && engine.skillRegistry.get(this.activeSkillId)?.effects.includes('steal')) {
        const choices = victim.faction === active.faction ? [] : engine.lootOf(victim);
        if (!choices.length) return;
        audioManager.playSfx('ui_confirm');
        this.phase = 'loot';
        this.hoverCoord = { col, row };
        this.loot = { col, row, name: victim.name, choices, at: 0 };
        this.redrawOverlay();
        this.showLoot();
        return;
      }
      this.useSkill(this.activeSkillId, col, row);
    }
  }

  private useSkill(skillId: string, col: number, row: number, itemId?: string) {
    const { engine, bus } = this.cfg;
    const res = engine.performSkill(skillId, col, row, Math.random, itemId);
    if (!res.ok) {
      this.showRefusal(res.message);
      return;
    }
    this.phase = 'busy';
    this.closeMenu();
    this.dropLevels();
    this.targetTiles = [];
    this.activeSkillId = null;
    this.redrawOverlay();
    this.redrawTiles();
    this.syncUnitSprites();
    bus.emit('state:changed', undefined);

    if (res.cutscene) this.launchCutscene(res.cutscene);
    else this.finishUnitTurn();
  }

  private beginCurrentUnitTurn() {
    if (this.isDestroyed) return;
    const { engine, bus } = this.cfg;
    this.closeMenu();
    this.dropLevels();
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
    this.squareHidden = false;
    const squares = Phaser.Math.Distance.Between(this.cursorContainer.x, this.cursorContainer.y, active.col * 32, active.row * 32) / 32;
    this.tweens.add({
      targets: this.cursorContainer,
      x: active.col * 32,
      y: active.row * 32,
      duration: Math.min(850, 260 + squares * 60),
      ease: 'Quad.easeInOut',
      onComplete: () => {
        if (this.isDestroyed) return;
        audioManager.playSfx('cursor_lock');
        this.showTurnCard();
        if (playsItself(active)) {
          // Where they could go, shown for a moment before they set off.
          this.walkable = engine.getWalkableFromTurnOrigin();
          this.redrawOverlay();
          this.time.delayedCall(650, () => {
            if (!this.isDestroyed) this.runEnemyTurn();
          });
        } else {
          this.phase = 'move';
          this.walkable = engine.getWalkableFromTurnOrigin();
          this.redrawOverlay();
          if (engine.isClimbingOut()) bus.emit('battle:note', `${active.name} is in the water, and can only climb out this turn.`);
        }
      },
    });
  }

  /** Someone in the water can only climb out. */
  private refuseInWater(): boolean {
    if (!this.cfg.engine.isClimbingOut()) return false;
    this.showRefusal('Climbing out of the water takes the whole turn.');
    return true;
  }

  private enterAttackMode() {
    this.spellIdx = null;
    const { engine } = this.cfg;
    const active = engine.getActiveUnit();
    if (this.refuseInWater()) return;
    if (!engine.canStopActiveUnitHere()) {
      this.showRefusal('Someone is already here. Stop on another square.');
      return;
    }
    const lock = engine.getLockOnTargets(null);
    if (lock.length === 0) {
      this.nothingInRange();
      return;
    }
    audioManager.playSfx('ui_confirm');
    this.closeMenu();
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

  private lockOn(targets: GridCoord[], aims = targets) {
    this.lockTargets = targets;
    this.aims = aims;
    this.lockIdx = 0;
    this.hoverCoord = { ...targets[0] };
    this.redrawOverlay();
  }

  private enterSkillMode(skillId: string) {
    const { engine, bus } = this.cfg;
    const active = engine.getActiveUnit();
    if (this.refuseInWater()) return;
    if (!engine.canStopActiveUnitHere()) {
      this.showRefusal('Someone is already here. Stop on another square.');
      return;
    }
    const skill = engine.skillRegistry.get(skillId);
    if (!skill) return;

    if (!canPay(skill, active)) {
      this.showRefusal('Not enough magic for that.');
      return;
    }
    const no = engine.whyNot(skillId);
    if (no) {
      this.showRefusal(no);
      return;
    }

    if (skill.effects.includes('egress')) {
      engine.performSkill(skillId, active.col, active.row);
      bus.emit('turn:card', null);
      this.closeMenu();
      this.phase = 'busy';
      audioManager.playSfx('portal');
      bus.emit('battle:ended', { outcome: 'egressed' });
      bus.emit('state:changed', undefined);
      return;
    }

    const lock = engine.getLockOnTargets(skillId);
    if (lock.length === 0) {
      this.nothingInRange(skill);
      return;
    }
    audioManager.playSfx('ui_confirm');
    this.closeMenu();
    bus.emit('battle:levels', null);
    this.activeSkillId = skillId;
    this.targetTiles = getSkillAimTiles(
      { col: active.col, row: active.row },
      skill,
      engine.map.cols,
      engine.map.rows,
    );
    this.phase = 'skill';
    this.lockOn(lock, engine.usefulAims(skillId));
  }

  /** An item is for themselves or a friend next to them. Asks only when there is a choice. */
  private chooseWho(itemId: string) {
    const { engine } = this.cfg;
    const who = engine.canStopActiveUnitHere() ? engine.itemTargets(itemId) : [];
    if (who.length < 2) {
      this.useSomething(() => engine.performItem(itemId, who[0]?.id));
      return;
    }
    audioManager.playSfx('ui_confirm');
    this.closeMenu();
    this.activeSkillId = null;
    this.activeItemId = itemId;
    this.targetTiles = who.map((u) => ({ col: u.col, row: u.row }));
    this.phase = 'skill';
    this.lockOn(this.targetTiles);
  }

  /** Uses a herb or something from the bag, if it would help. */
  private useSomething(use: () => BattleCutscenePayload | null) {
    if (this.refuseInWater()) return;
    const { engine, bus } = this.cfg;
    if (!engine.canStopActiveUnitHere()) {
      this.showRefusal('Someone is already here. Stop on another square.');
      return;
    }
    const cutscene = use();
    if (!cutscene) {
      this.showRefusal('That would not help right now.');
      return;
    }
    this.phase = 'busy';
    this.closeMenu();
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
    // The square sets off from whoever just acted, not from what they aimed at.
    const last = engine.getActiveUnit();
    this.walkable = new Map();
    this.hoverCoord = { col: last.col, row: last.row };
    const res = engine.endActiveTurn();
    this.syncUnitSprites();
    bus.emit('state:changed', undefined);
    this.phase = 'busy';
    this.redrawOverlay();
    this.placeCursor();
    void this.showNews().then(() => {
      if (this.isDestroyed) return;
      this.redrawTiles();
      this.playDefeats(() => this.beat({ turn: res.newTurn ? engine.turnNumber : undefined, fallen: engine.takeFallen() }));
    });
  }

  /** What happened on the battlefield, one thing at a time. The battle waits until it has been read. */
  private async showNews() {
    for (const n of this.cfg.engine.takeNews()) {
      if (this.isDestroyed) return;
      const [x, y] = [n.col * 32, n.row * 32];
      this.squareHidden = false;
      this.cursorContainer.setPosition(x, y);
      if (n.squares) {
        this.redrawTiles();
        audioManager.playSfx('step');
        for (const s of n.squares) {
          const glow = this.add.rectangle(s.col * 32 + 16, s.row * 32 + 16, 32, 32, 0xffffff, 0.75).setDepth(9);
          this.tweens.add({ targets: glow, alpha: 0, duration: 700, onComplete: () => glow.destroy() });
        }
      }
      if (n.text.includes('into the water')) splash(this, x + 16, y + 20);
      const lost = /loses (\d+) health/.exec(n.text)?.[1];
      if (lost) {
        audioManager.playSfx('hit');
        this.spawnFloatText(x + 16, y, `-${lost}`, '#c6f58a');
      }
      await this.tellStory(n.text);
    }
    this.cfg.bus.emit('battle:event', null);
  }

  /** Types it out letter by letter, then waits a moment. A press finishes the line, and another moves on. */
  private tellStory(text: string): Promise<void> {
    return new Promise((resolve) => {
      const { bus, settings } = this.cfg;
      let shown = 0;
      let rest: Phaser.Time.TimerEvent | null = null;
      const say = () => bus.emit('battle:event', { text: text.slice(0, Math.floor(shown)), read: rest !== null });
      const over = () => {
        typing.remove();
        rest?.remove();
        this.input.off('pointerdown', press);
        this.input.keyboard?.off('keydown', press);
        resolve();
      };
      const finish = () => {
        typing.remove();
        shown = text.length;
        rest = this.time.delayedCall(1300, over);
        say();
      };
      const press = () => (rest ? over() : finish());
      const typing = this.time.addEvent({
        delay: 33,
        loop: true,
        callback: () => {
          shown += settings.textSpeed * 0.033;
          if (shown >= text.length) finish();
          else say();
        },
      });
      // The press that ended the turn is not a press to move on.
      this.time.delayedCall(250, () => {
        this.input.on('pointerdown', press);
        this.input.keyboard?.on('keydown', press);
        if (rest && rest.getRemaining() <= 0) { this.input.off('pointerdown', press); this.input.keyboard?.off('keydown', press); }
      });
    });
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
      this.walkable = new Map();
      this.redrawOverlay();
      this.syncUnitSprites();
      bus.emit('state:changed', undefined);
      if (result.cutscene) {
        this.launchCutscene(result.cutscene);
      } else {
        // Only what is happening to them ("Runs away!"), never their name.
        if (!result.message.startsWith(enemy.name)) this.spawnFloatText(enemy.col * 32 + 16, enemy.row * 32, result.message.slice(0, 14), '#ffbc6b');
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
    // What a staff casts for free is with the things.
    return engine.getActiveUnit().skills.filter((id) => !id.endsWith(':free')).flatMap((id) => {
      const s = engine.skillRegistry.get(id);
      return s ? [s] : [];
    });
  }

  /** What the small menu shows: spells, or what can be used up. */
  private choices(): MenuChoice[] {
    const { engine } = this.cfg;
    const active = engine.getActiveUnit();
    if (!this.showsItems) return groupSpells(this.spellChoices()).map((group) => {
      const [s, more] = group.steps;
      return {
        label: more ? group.name : `${s.name}  ${costWords(s, active)}`.trim(),
        kind: spellIcon(group.by === 'element' ? { ...s, id: s.id.split(':')[0] } : s),
        tooDear: !group.steps.some((x) => canPay(x, active)),
        action: () => {
          if (!more) return this.enterSkillMode(s.id);
          // No level of it reaches anyone, so there is nothing to choose.
          if (!group.steps.some((x) => x.effects.includes('egress') || engine.getLockOnTargets(x.id).length)) return this.nothingInRange(s);
          audioManager.playSfx('ui_confirm');
          this.levels = { group, at: 0 };
          this.showLevels();
        },
      };
    });
    return [
      ...(active.herbsLeft > 0 ? [{ label: `Herb × ${active.herbsLeft}`, kind: 'heal' as const, action: () => this.useSomething(() => engine.performHerb()) }] : []),
      ...engine.bagChoices().map(({ item, count }) => ({ label: `${item.name} × ${count}`, kind: itemIcon(item), action: () => this.chooseWho(item.id) })),
      ...active.skills.filter((id) => id.endsWith(':free')).flatMap((id) => {
        const s = engine.skillRegistry.get(id);
        return s ? [{ label: s.name, kind: spellIcon(s), tooDear: Boolean(engine.whyNot(id)), action: () => this.enterSkillMode(id) }] : [];
      }),
    ];
  }

  private openMagic() { this.openChoices(false); }
  private openItems() { this.openChoices(true); }

  private openChoices(items: boolean) {
    this.showsItems = items;
    if (this.choices().length === 0) this.showRefusal(items ? 'There is nothing to use.' : 'No spells or skills yet.');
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
    const { engine } = this.cfg;
    const active = engine.getActiveUnit();
    const [w, h] = [Math.max(480, engine.map.cols * 32), Math.max(270, engine.map.rows > 9 ? engine.map.rows * 32 : 0)];
    // Someone who only knows tricks, like stealing, has skills instead of magic.
    const known = this.spellChoices();
    const tricks = known.length > 0 && known.every((s) => !s.mpCost);
    const nothing = () => undefined;
    this.menu = {
      x: Math.max(62, Math.min(w - 62, active.col * 32 + 16)),
      y: Math.max(58, Math.min(h - 78, active.row * 32 + 16)),
      squares: this.spellIdx === null
        ? engine.isClimbingOut() ? [null, null, null, { label: 'Stay', kind: 'stay', action: nothing }] : [
            { label: 'Attack', kind: 'attack', action: nothing },
            tricks ? { label: 'Skills', kind: 'skills', action: nothing } : { label: 'Magic', kind: 'magic', action: nothing },
            { label: 'Item', kind: 'item', action: nothing },
            { label: 'Stay', kind: 'stay', action: nothing },
          ]
        : this.spellSquares().map((s) => (s === 'more' ? { label: 'More', kind: 'more', action: nothing } : s)),
    };
    this.showMenu();
    this.placeCursor();
  }

  /** Tells the screen where the menu is. Called again while the view moves. */
  private showMenu() {
    if (!this.menu) return;
    const view = this.cameras.main.worldView;
    const next = {
      x: Math.round((this.menu.x - view.x) * 4) / 4,
      y: Math.round((this.menu.y - view.y) * 4) / 4,
      selected: this.spellIdx ?? this.menuIdx,
      squares: this.menu.squares.map((s) => s && { label: s.label, kind: s.kind, tooDear: Boolean(s.tooDear) }),
    };
    const key = JSON.stringify(next);
    if (key === this.menuShown) return;
    this.menuShown = key;
    this.cfg.bus.emit('battle:menu', next);
  }

  private closeMenu() {
    if (!this.menu) return;
    this.menu = null;
    this.menuShown = '';
    this.cfg.bus.emit('battle:menu', null);
  }

  private redrawTiles() {
    const { engine } = this.cfg;
    for (const t of this.tileTexts) t.destroy();
    this.tileTexts = [];

    const squares = Array.from({ length: engine.map.rows }, (_, r) => Array.from({ length: engine.map.cols }, (_, c) => engine.getTileAt(c, r)));
    const stands = (rt: (typeof squares)[0][0]) => Boolean(rt?.underTileId && engine.tileRegistry.get(rt.currentTileId)?.stands);
    const ground = this.tileArt.codes(squares.map((line) => line.map((rt) => (stands(rt) ? rt!.underTileId : rt?.currentTileId))));
    const tops = this.tileArt.codes(squares.map((line) => line.map((rt) => (stands(rt) ? rt!.currentTileId : undefined))));
    // Most turns change nothing on the ground.
    const now = [...ground, ...tops].join();
    if (now !== this.groundShown) {
      this.groundShown = now;
      this.tileArt.drawMap(ground, tops);
    }
    for (let r = 0; r < engine.map.rows; r++) {
      for (let c = 0; c < engine.map.cols; c++) {
        const rt = squares[r][c];
        if (rt && rt.remainingTurns !== null && rt.currentTileId !== rt.baseTileId) {
          const lbl = this.add
            .text(c * 32 + 4, r * 32 + 20, `${rt.remainingTurns}T`, {
              ...SHARP_TEXT,
              fontSize: '8px',
              color: '#e6faff',
              backgroundColor: '#0c2345',
            })
            .setDepth(6);
          this.tileTexts.push(lbl);
        }
      }
    }

    const exit = engine.map.exitSquare;
    if (!exit) return;
    const exitLbl = this.add
      .text(exit.col * 32 + 2, exit.row * 32 + 2, 'EXIT', {
        ...SHARP_TEXT,
        fontSize: '8px',
        color: '#ffe875',
        backgroundColor: '#122140',
      })
      .setDepth(6);
    this.tileTexts.push(exitLbl);
  }

  private placeCursor() {
    this.cursorContainer.setPosition(this.hoverCoord.col * 32, this.hoverCoord.row * 32).setDepth(15);
  }

  private redrawOverlay() {
    const { engine } = this.cfg;
    this.overlayGfx.clear();

    for (const cloud of engine.clouds) {
      this.overlayGfx.fillStyle(0x7fbf3a, 0.34);
      for (let r = 0; r < engine.map.rows; r++) for (let c = 0; c < engine.map.cols; c++) if (engine.isUnder(cloud, { col: c, row: r })) this.overlayGfx.fillRect(c * 32, r * 32, 32, 32);
    }

    if (this.phase === 'move' || (this.phase === 'busy' && playsItself(engine.getActiveUnit()))) {
      this.overlayGfx.fillStyle(...RANGE);
      for (const key of this.walkable.keys()) {
        const [c, r] = key.split(',').map(Number);
        this.overlayGfx.fillRect(c * 32 + 0.5, r * 32 + 0.5, 31, 31);
      }
    }

    if (this.phase === 'attack' || this.phase === 'skill' || this.phase === 'level') {
      this.overlayGfx.fillStyle(...RANGE);
      for (const t of this.targetTiles) {
        this.overlayGfx.fillRect(t.col * 32 + 0.5, t.row * 32 + 0.5, 31, 31);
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

  /** Shields and wards turn round whoever has them, for as long as they last. */
  private showWards(clock: number) {
    for (const u of this.cfg.engine.units) {
      const c = this.unitContainers.get(u.id);
      const [back, front] = [c?.getByName('wardBack'), c?.getByName('wardFront')] as (Phaser.GameObjects.Graphics | null | undefined)[];
      if (back && front) drawWards(back, front, u.alive ? wardsOf(u.conditions) : [], 17, clock);
    }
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
      return !u.alive && container ? [{ id: u.id, container, figure: this.figures.get(u.id), fell: u.fell }] : [];
    });
    if (gone.length === 0) {
      done();
      return;
    }
    for (const { id } of gone) {
      this.unitContainers.delete(id);
      this.figures.delete(id);
    }
    this.squareHidden = true;
    const [down, beaten] = [gone.filter((x) => x.fell), gone.filter((x) => !x.fell)];
    let left = Number(down.length > 0) + Number(beaten.length > 0);
    const over = () => {
      left -= 1;
      if (left === 0 && !this.isDestroyed) done();
    };
    if (down.length) fallDown(this, down, over);
    if (beaten.length) spinAndBurst(this, beaten, over);
  }

  private createUnitSprite(u: BattleUnitState): Phaser.GameObjects.Container {
    const hpGfx = this.add.graphics().setName('hpBar');
    const { container, figure } = createPerson(this, u.look, [hpGfx]);
    this.figures.set(u.id, figure);
    container.setPosition(u.col * 32 + 16, u.row * 32 + 16).setDepth(10);
    // Only battles draw a shadow, behind the health bar.
    container.addAt(this.add.graphics().fillStyle(0x050912, 0.45).fillRect(-10, 11, 20, 4), 0);
    container.addAt(this.add.graphics().setName('water'), 2);
    // Shields go round them, but never over their health.
    container.addAt(this.add.graphics().setName('wardFront'), container.getIndex(hpGfx));
    container.addAt(this.add.graphics().setName('wardBack'), 0);
    this.redrawUnitBar(container, u);
    return container;
  }

  private redrawUnitBar(c: Phaser.GameObjects.Container, u: BattleUnitState) {
    const bar = c.getByName('hpBar') as Phaser.GameObjects.Graphics | null;
    if (!bar) return;
    // Up to the waist in it.
    const water = c.getByName('water') as Phaser.GameObjects.Graphics | null;
    water?.clear();
    if (water && this.cfg.engine.inWater(u)) {
      const colours = this.cfg.engine.getTileDefAt(u.col, u.row)!.palette;
      const paint = (colour: string) => Phaser.Display.Color.HexStringToColor(colour).color;
      water.fillStyle(paint(colours.base), 0.88).fillRect(-15, 3, 30, 13);
      water.fillStyle(paint(colours.highlight), 0.9).fillRect(-11, 2, 22, 1).fillRect(-14, 5, 5, 1).fillRect(9, 6, 5, 1);
    }
    bar.clear();
    bar.fillStyle(0x060c1a, 1);
    bar.fillRect(-12, 12, 24, 4);
    const fill = Math.max(0, Math.round((u.hp / u.stats.hp) * 22));
    bar.fillStyle(HEALTH.lost, 1).fillRect(-11, 13, 22, 2);
    bar.fillStyle(HEALTH.left, 1).fillRect(-11, 13, fill, 2);
    // A dot for everything that is on them.
    u.conditions.slice(0, 6).forEach((s, i) => {
      bar.fillStyle(0x060c1a, 1).fillRect(-12 + i * 5, 7, 5, 5);
      bar.fillStyle(Phaser.Display.Color.HexStringToColor(CONDITIONS[s.id].colour).color, 1).fillRect(-11 + i * 5, 8, 3, 3);
    });
    c.setAlpha(u.conditions.some((s) => s.id === 'vanished') ? 0.45 : 1);
  }

  private spawnFloatText(x: number, y: number, text: string, color: string) {
    const t = this.add
      .text(x, y, text, {
        ...SHARP_TEXT,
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
