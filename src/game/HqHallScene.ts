import Phaser from 'phaser';
import type { Look } from '../engine/looks';
import {
  getFacedThing,
  getPortalAt,
  getSolidAt,
  isTownTileWalkable,
  nearestFreeSquare,
  restingPlaces,
  type LivePortal, type LiveThing,
  type RestingPlace,
  type TownState,
} from '../engine/townEngine';
import type { AssetManifestEntry, TileDef } from '../schemas/gameSchemas';
import { followOnMap, useFullDetail, SHARP_TEXT } from './artStyleConfig';
import { createBusyHero } from './busyHero';
import { assetKey, loadPictures, type MapFigure } from './figures';
import { loadEmotes, showEmote } from './feelings';
import { createPerson, createThingSprite } from './thingArt';
import { TileArt } from './tileArt';
import { audioManager } from '../engine/audio';
import type { Emote, Felt } from '../engine/emotes';
import { createWisp } from './wispArt';
import { getMemberTitle, isFallen, visibleCandidates, type RecruitCandidate, type RosterState } from '../engine/roster';
import type { ComboTitle } from '../schemas/gameSchemas';

export interface HqHallSceneConfig {
  initialRoster: RosterState;
  comboTitles: readonly ComboTitle[];
  onSelectCharacter: (candidateId: string) => void;
  /** The painted hall, with its furniture and doors. */
  hall: TownState;
  tiles: readonly TileDef[];
  approvedAssets: readonly AssetManifestEntry[];
  lookFor: (heroId: string) => Look;
  /** Squares each second. */
  walkSpeed: number;
  onExit: (portal: LivePortal) => void;
  /** The player spoke to someone who lives here, such as a priest. */
  onTalk: (thing: LiveThing) => void;
}

type Direction = 'left' | 'right' | 'up' | 'down';

interface PlacedNpc {
  candidate: RecruitCandidate;
  col: number;
  row: number;
  isActive: boolean;
}

interface ActiveMove {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  exit?: LivePortal;
}

// Symmetric lineup positions flanking the Great Hall royal carpet runner (up to 11 allies)
const ACTIVE_LINEUP_SLOTS: Array<{ col: number; row: number }> = [
  { col: 5, row: 4 },
  { col: 9, row: 4 },
  { col: 5, row: 5 },
  { col: 9, row: 5 },
  { col: 5, row: 6 },
  { col: 9, row: 6 },
  { col: 4, row: 4 },
  { col: 10, row: 4 },
  { col: 4, row: 5 },
  { col: 10, row: 5 },
  { col: 4, row: 6 },
];

// Cozy back lounge hangout slots (behind the main archway)
const LOUNGE_SLOTS: Array<{ col: number; row: number }> = [
  { col: 2, row: 1 },
  { col: 4, row: 1 },
  { col: 5, row: 1 },
  { col: 9, row: 1 },
  { col: 11, row: 1 },
  { col: 12, row: 1 },
  { col: 1, row: 2 },
  { col: 3, row: 2 },
  { col: 4, row: 2 },
  { col: 10, row: 2 },
  { col: 11, row: 2 },
  { col: 13, row: 2 },
  { col: 2, row: 2 },
  { col: 12, row: 2 },
];

/**
 * Classic Shining Force walkable HQ interior (480x270).
 * Active Force members line up along the Great Hall; reserves hang out in the back lounge.
 */
export class HqHallScene extends Phaser.Scene {
  private readonly cfg: HqHallSceneConfig;
  private roster: RosterState;
  private hall: TownState;
  private placed = new Map<string, PlacedNpc>();
  /** Heroes who are doing something in their own corner. */
  private busy = new Set<string>();
  private npcSprites = new Map<string, Phaser.GameObjects.Container>();
  private thingSprites = new Map<string, Phaser.GameObjects.Container>();
  private playerContainer!: Phaser.GameObjects.Container;
  private figure!: MapFigure;
  private dialogueContainer!: Phaser.GameObjects.Container;

  private playerCol = 7;
  private playerRow = 7;
  private facing: Direction = 'up';
  private activeMove: ActiveMove | null = null;
  private dialogueOpen = false;
  /** Someone is talking over the picture. */
  private frozen = false;
  private isDestroyed = false;
  private bumpCooldown = 0;
  private gamepadConfirmLock = 0;
  private lastHeldDir: Direction | null = null;
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private wasd: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key> | null = null;

  constructor(cfg: HqHallSceneConfig) {
    super({ key: 'HqHallScene' });
    this.cfg = cfg;
    this.roster = cfg.initialRoster;
    this.hall = cfg.hall;
  }

  preload() {
    loadEmotes(this);
    loadPictures(this, this.cfg.approvedAssets, [
      ...this.cfg.tiles.map((d) => d.assetId),
      ...this.hall.things.map((x) => x.assetId),
      ...(this.hall.lounge ?? []).map((s) => s.busy?.assetId),
      ...this.roster.candidates.map((c) => this.cfg.lookFor(c.id).assetId),
    ]);
  }

  create() {
    useFullDetail(this);
    this.isDestroyed = false;
    this.activeMove = null;
    this.dialogueOpen = false;
    this.playerCol = this.hall.playerCol;
    this.playerRow = this.hall.playerRow;
    this.facing = 'up';

    this.drawInterior();
    this.rebuildRosterSprites();

    this.playerContainer = this.createPlayerSprite();
    this.turnToFace();
    followOnMap(this, this.hall.cols, this.hall.rows, () => this.playerContainer);
    this.dialogueContainer = this.add.container(0, 0).setDepth(30).setVisible(false);

    this.cursors = this.input.keyboard?.createCursorKeys() ?? null;
    this.wasd = this.input.keyboard
      ? (this.input.keyboard.addKeys('W,A,S,D') as Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>)
      : null;

    const onKeyDown = (ev: KeyboardEvent) => {
      if (this.isDestroyed || this.frozen) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(ev.key)) {
        ev.preventDefault();
      }
      if (this.dialogueOpen) {
        if (!ev.repeat && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Escape' || ev.key === 'z' || ev.key === 'Z')) {
          this.dialogueOpen = false;
          this.dialogueContainer.setVisible(false);
        }
        return;
      }
      const dir = this.eventToDir(ev.key);
      if (dir) {
        this.lastHeldDir = dir;
        if (!ev.repeat && !this.activeMove) {
          this.tryStartMove(dir);
        }
        return;
      }
      if (!ev.repeat && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'z' || ev.key === 'Z')) {
        this.interactFacing();
      }
    };
    this.input.keyboard?.on('keydown', onKeyDown);

    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (this.isDestroyed || this.frozen) return;
      if (this.dialogueOpen) {
        this.dialogueOpen = false;
        this.dialogueContainer.setVisible(false);
        return;
      }
      if (this.activeMove) return;
      const col = Math.floor(ptr.worldX / 32);
      const row = Math.floor(ptr.worldY / 32);
      const npc = this.getNpcAt(col, row);
      if (npc) {
        this.selectNpc(npc);
        return;
      }
      if (this.talkTo(col, row)) return;
      const dx = col - this.playerCol;
      const dy = row - this.playerRow;
      if (dx === 0 && dy === 0) {
        this.interactFacing();
      } else if (Math.abs(dx) >= Math.abs(dy)) {
        this.tryStartMove(dx > 0 ? 'right' : 'left');
      } else {
        this.tryStartMove(dy > 0 ? 'down' : 'up');
      }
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
    if (this.isDestroyed || this.frozen) return;
    let dt = Math.min(delta, 50) / 1000;
    if (this.bumpCooldown > 0) this.bumpCooldown -= dt;
    if (this.gamepadConfirmLock > 0) this.gamepadConfirmLock -= dt;
    const pad = this.input.gamepad?.getPad(0);

    if (this.dialogueOpen) {
      if (pad && this.gamepadConfirmLock <= 0 && (pad.A || pad.B)) {
        this.dialogueOpen = false;
        this.dialogueContainer.setVisible(false);
        this.gamepadConfirmLock = 0.24;
      }
      return;
    }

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
      if (done.exit) {
        audioManager.playSfx('portal');
        this.cfg.onExit(done.exit);
        return;
      }
      const nextDir = this.getHeldDirection(pad);
      if (!nextDir || !this.tryStartMove(nextDir)) return;
      dt = overflow / this.cfg.walkSpeed;
    }

    const held = this.getHeldDirection(pad);
    if (held) {
      this.tryStartMove(held);
      return;
    }

    if (pad && this.gamepadConfirmLock <= 0 && pad.A) {
      this.interactFacing();
      this.gamepadConfirmLock = 0.24;
    }
  }

  /** Someone here shows a feeling. */
  feel(who: string, emote: Emote): Felt {
    if (!this.playerContainer || this.isDestroyed) return 'wait';
    const leader = this.roster.candidates.find((c) => c.isLeader)?.id;
    const thing = this.hall.things.find((t) => !t.hidden && (t.id === who || t.characterId === who));
    const sprite = who === leader ? this.playerContainer : (this.npcSprites.get(who) ?? (thing && this.thingSprites.get(thing.id)));
    if (!sprite) return 'gone';
    showEmote(this, sprite, emote);
    return 'shown';
  }

  /** Shows what a scene just changed: furniture that came or went, people who moved. */
  applyHall(next: TownState) {
    if (next === this.hall) return;
    this.hall = { ...next, playerCol: this.playerCol, playerRow: this.playerRow };
    if (!this.playerContainer || this.isDestroyed || !this.sys?.isActive()) return;
    this.drawThings();
    this.rebuildRosterSprites();
  }

  setFrozen(frozen: boolean) {
    this.frozen = frozen;
    // The button that ended the talk must not start it again.
    this.gamepadConfirmLock = 0.24;
  }

  public updateRoster(nextRoster: RosterState, celebrateMemberId?: string) {
    this.roster = nextRoster;
    if (this.isDestroyed || !this.sys?.isActive()) return;
    this.rebuildRosterSprites();
    if (celebrateMemberId) {
      this.playRecruitCelebration(celebrateMemberId);
    }
  }

  private playRecruitCelebration(memberId: string) {
    const sprite = this.npcSprites.get(memberId);
    const info = this.placed.get(memberId);
    if (!sprite || !info) return;

    audioManager.playSfx('recruit_fanfare');

    // Energetic 3-hop celebration dance + wiggle
    const baseY = sprite.y;
    this.tweens.add({
      targets: sprite,
      y: baseY - 12,
      duration: 120,
      yoyo: true,
      repeat: 2,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!this.isDestroyed) sprite.setY(baseY);
      },
    });
    this.tweens.add({
      targets: sprite,
      angle: { from: -10, to: 10 },
      duration: 90,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        if (!this.isDestroyed) sprite.setAngle(0);
      },
    });

    // Golden burst sparkles
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const star = this.add.graphics().setDepth(24);
      star.fillStyle(i % 2 === 0 ? 0xffe875 : 0x7af0ff, 1);
      star.fillRect(-2, -2, 4, 4);
      star.setPosition(sprite.x, baseY - 6);
      this.tweens.add({
        targets: star,
        x: sprite.x + Math.cos(ang) * 26,
        y: baseY - 6 + Math.sin(ang) * 22,
        alpha: 0,
        duration: 650,
        ease: 'Cubic.easeOut',
        onComplete: () => star.destroy(),
      });
    }

    const banner = this.add
      .text(sprite.x, baseY - 22, `${info.candidate.name.toUpperCase()} JOINED!`, {
        ...SHARP_TEXT,
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#ffe875',
        backgroundColor: '#162d6b',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(26);
    this.tweens.add({
      targets: banner,
      y: baseY - 40,
      alpha: 0,
      duration: 1450,
      ease: 'Sine.easeOut',
      onComplete: () => banner.destroy(),
    });
  }

  private rebuildRosterSprites() {
    for (const c of this.npcSprites.values()) c.destroy();
    this.npcSprites.clear();
    this.placed.clear();
    this.busy.clear();

    const activeNonLeaders = this.roster.activeIds
      .map((id) => this.roster.candidates.find((c) => c.id === id))
      .filter((c): c is RecruitCandidate => Boolean(c && !c.isLeader));

    const reserves = visibleCandidates(this.roster).filter((c) => !this.roster.activeIds.includes(c.id));

    const lineup = this.hall.lineup?.length ? this.hall.lineup : ACTIVE_LINEUP_SLOTS;
    activeNonLeaders.forEach((cand, idx) => {
      const slot = lineup[idx % lineup.length];
      this.spawnMember(cand, slot.col, slot.row, true);
    });

    const places = restingPlaces(this.hall.lounge?.length ? this.hall.lounge : LOUNGE_SLOTS, reserves.map((c) => c.id));
    for (const cand of reserves) {
      const spot = places.get(cand.id)!;
      this.spawnMember(cand, spot.col, spot.row, false, spot);
    }
  }

  private spawnMember(candidate: RecruitCandidate, col: number, row: number, isActive: boolean, place?: RestingPlace) {
    // The slots suit the first hall; on a repainted one, stand on the nearest clear square.
    const taken = [...this.placed.values(), { col: this.playerCol, row: this.playerRow }].map((p) => ({ ...this.hall.things[0], hidden: false, kind: 'person' as const, col: p.col, row: p.row }));
    if (!place?.seat) ({ col, row } = nearestFreeSquare({ ...this.hall, things: [...this.hall.things, ...taken] }, col, row));
    this.placed.set(candidate.id, { candidate, col, row, isActive });

    const fallen = isFallen(this.roster, candidate.id);
    const look = this.cfg.lookFor(candidate.id);
    const busy = place?.busy;
    const make = () => {
      if (busy && look.assetId === busy.wearing && this.textures.exists(assetKey(busy.assetId))) {
        this.busy.add(candidate.id);
        return createBusyHero(this, busy, () => this.busy.has(busy.friend!), (id) => this.thingSprites.get(id));
      }
      const { figure, container } = createPerson(this, look);
      figure.still = true;
      if (place?.face) figure.face(place.face === 'left' ? -1 : 1, 0);
      return container;
    };
    const c = (fallen ? createWisp(this, candidate.wisp) : make()).setPosition(col * 32 + 16, row * 32 + 16).setDepth(9);
    this.npcSprites.set(candidate.id, c);
  }

  private tryStartMove(dir: Direction): boolean {
    if (this.activeMove || this.dialogueOpen) return false;
    this.facing = dir;
    this.turnToFace();
    const { dx, dy } = this.dirToDelta(dir);
    const nc = this.playerCol + dx;
    const nr = this.playerRow + dy;

    const portal = getPortalAt(this.hall, nc, nr);
    const blocked = !isTownTileWalkable(this.hall, nc, nr) || portal?.locked || getSolidAt(this.hall, nc, nr);
    if (blocked || this.getNpcAt(nc, nr)) {
      if (this.bumpCooldown <= 0) {
        this.bumpCooldown = 0.25;
        const bump = this.add.graphics();
        bump.fillStyle(0xffffff, 0.3);
        bump.fillRect(nc * 32 + 12, nr * 32 + 12, 8, 8);
        this.tweens.add({ targets: bump, alpha: 0, duration: 120, onComplete: () => bump.destroy() });
      }
      return false;
    }

    const fromX = this.playerContainer.x;
    const fromY = this.playerContainer.y;
    this.playerCol = nc;
    this.playerRow = nr;
    this.activeMove = {
      fromX,
      fromY,
      toX: nc * 32 + 16,
      toY: nr * 32 + 16,
      progress: 0,
      exit: portal,
    };
    return true;
  }

  private interactFacing() {
    const { dx, dy } = this.dirToDelta(this.facing);
    const npc = this.getNpcAt(this.playerCol + dx, this.playerRow + dy);
    if (npc) this.selectNpc(npc);
    else this.talkTo(this.playerCol + dx, this.playerRow + dy);
  }

  private talkTo(col: number, row: number): boolean {
    // Straight ahead they can also be behind a counter or an altar.
    const [dx, dy] = [col - this.playerCol, row - this.playerRow];
    const thing = Math.abs(dx) + Math.abs(dy) === 1 ? getFacedThing({ ...this.hall, playerCol: this.playerCol, playerRow: this.playerRow }, dx, dy) : getSolidAt(this.hall, col, row);
    if (thing?.kind !== 'person') return false;
    audioManager.playSfx('ui_confirm');
    this.cfg.onTalk(thing);
    return true;
  }

  private selectNpc(info: PlacedNpc) {
    audioManager.playSfx('ui_confirm');
    this.cfg.onSelectCharacter(info.candidate.id);
    this.openDialogue(info);
  }

  private openDialogue(info: PlacedNpc) {
    this.dialogueOpen = true;
    this.dialogueContainer.removeAll(true);
    this.dialogueContainer.setVisible(true);
    // On a big hall the picture has moved along with the player.
    const { x, y } = this.cameras.main.worldView;
    this.dialogueContainer.setPosition(x, y);

    const c = info.candidate;
    const titleStr = getMemberTitle(this.roster, c.id, this.cfg.comboTitles);
    const bond = this.roster.bonds[c.id] ?? 0;

    const fallen = isFallen(this.roster, c.id);
    const g = this.add.graphics();
    g.fillStyle(0x05091a, 0.8); g.fillRect(18, 178, 448, 82);
    g.fillStyle(0x070e26, 1); g.fillRect(16, 176, 448, 82);
    g.fillStyle(0xe8f1ff, 1); g.fillRect(17, 177, 446, 80);
    g.fillStyle(0x162d6b, 1); g.fillRect(19, 179, 442, 76);

    g.fillStyle(0xffe875, 1); g.fillRect(25, 185, 66, 66);
    g.fillStyle(0x101d42, 1); g.fillRect(27, 187, 62, 62);
    if (!fallen) {
      g.fillStyle(this.hex(c.palette.primary), 1); g.fillRect(35, 224, 46, 25);
      g.fillStyle(0xf2c39e, 1); g.fillRect(45, 198, 26, 24);
      g.fillStyle(this.hex(c.palette.accent), 1); g.fillRect(41, 191, 34, 9);
      g.fillStyle(0x1a2338, 1); g.fillRect(50, 208, 4, 3); g.fillRect(62, 208, 4, 3);
    }

    const status = fallen ? 'FALLEN' : info.isActive ? 'ACTIVE FORCE' : `BOND ${bond}/${c.minBond}`;
    const hdr = this.add.text(104, 184, `${c.name.toUpperCase()} · ${titleStr.toUpperCase()} · ${status}`, {
      ...SHARP_TEXT,
      fontSize: '9px',
      color: '#ffe875',
      fontStyle: 'bold',
    });

    const quote = this.add.text(104, 203, fallen ? '...find a priest...' : c.quote.slice(0, 96), {
      ...SHARP_TEXT,
      fontSize: '9px',
      color: '#ffffff',
      wordWrap: { width: 344 },
      lineSpacing: 4,
    });

    const hint = this.add
      .text(448, 244, 'USE BAR BELOW · ENTER ▼', {
        ...SHARP_TEXT,
        fontSize: '8px',
        color: '#9efaff',
      })
      .setOrigin(1, 0);

    this.dialogueContainer.add([g, hdr, quote, hint]);
    if (fallen) this.dialogueContainer.add(createWisp(this, c.wisp).setPosition(58, 220).setScale(1.8));
  }

  private drawInterior() {
    const tileArt = new TileArt(this, this.cfg.tiles);
    tileArt.drawMap(tileArt.codes(this.hall.tileIds), tileArt.codes(this.hall.topIds));
    this.drawThings();
  }

  private drawThings() {
    for (const s of this.thingSprites.values()) s.destroy();
    this.thingSprites.clear();
    for (const thing of this.hall.things) {
      if (thing.hidden || thing.kind === 'switch') continue;
      this.thingSprites.set(thing.id, createThingSprite(this, thing).setPosition(thing.col * 32 + 16, thing.row * 32 + 16));
    }
  }

  private getNpcAt(col: number, row: number): PlacedNpc | undefined {
    for (const p of this.placed.values()) {
      if (p.col === col && p.row === row) return p;
    }
    return undefined;
  }

  private createPlayerSprite(): Phaser.GameObjects.Container {
    const { figure, container } = createPerson(this, this.cfg.lookFor(this.roster.candidates.find((c) => c.isLeader)?.id ?? ''));
    this.figure = figure;
    return container.setPosition(this.playerCol * 32 + 16, this.playerRow * 32 + 16).setDepth(12);
  }

  private turnToFace() {
    const { dx, dy } = this.dirToDelta(this.facing);
    this.figure.face(dx, dy);
  }

  private hex(c: string): number {
    return parseInt(c.replace('#', ''), 16);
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
