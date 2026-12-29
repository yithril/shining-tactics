import type Phaser from 'phaser';
import { ARROW_COLOUR, bowTips, FIST, PULLED, pullTo, splitAtHand, STRING_COLOUR, stringOf, turnedRound } from '../engine/grip';
import { MOVE_SIZE, QUIET_BEAT, restBeat, shownIn } from '../engine/signature';
import { BATTLE_COLS, BATTLE_SIZE, bounce, hover, isThrown, LET_GO, MAP_SIZE, motionOf, POSES, recolor, stepShifts, walkFrame, walkSheet, type AttackMotion, type Facing, type Look, type Pose, type Weapon } from '../engine/looks';
import { resolveAssetUrl } from '../engine/publish';
import type { AssetManifestEntry, HandMark, HeldPicture, OwnMove } from '../schemas/gameSchemas';
import { drawBattleSheet, drawMapSheet, drawShield, drawWeapon, sheetSize, SHIELD_GRIP, STAND_IN_GRIP, standInMarks } from './standIns';

export const assetKey = (id: string) => `asset_${id}`;
const paletteKey = (l: Look) => [l.palette.primary, l.palette.secondary, l.palette.cape, l.palette.accent].join('');

/** Call from preload() with every picture the scene might show. */
export function loadPictures(scene: Phaser.Scene, assets: readonly AssetManifestEntry[], ids: Iterable<string | undefined>) {
  const wanted = new Set(ids);
  for (const a of assets) {
    if (wanted.has(a.id) && !scene.textures.exists(assetKey(a.id))) scene.load.image(assetKey(a.id), resolveAssetUrl(a.file));
  }
}

export const lookPictures = (l: Look) => [
  l.assetId,
  l.battleArt?.assetId,
  ...Object.values(l.battleArt?.attacks ?? {}).map((s) => s?.assetId),
  l.signature?.assetId,
  ...Object.values(l.moves ?? {}).map((m) => m?.assetId),
];

function canvasTexture(scene: Phaser.Scene, key: string, width: number, height: number, paint: (g: CanvasRenderingContext2D) => void) {
  const made = scene.textures.createCanvas(key, width, height)!;
  paint(made.context);
  made.refresh();
  return made;
}

/** A loaded picture, in the hero's promoted colours if they have some. */
function pictureKey(scene: Phaser.Scene, id: string, look: Look): string {
  const key = assetKey(id);
  if (!look.drawnIn || look.fresh?.includes(id)) return key;
  const own = `${key}_${paletteKey(look)}`;
  if (scene.textures.exists(own)) return own;
  const source = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  canvasTexture(scene, own, source.width, source.height, (g) => {
    g.drawImage(source, 0, 0);
    const image = g.getImageData(0, 0, source.width, source.height);
    recolor(image.data, look.drawnIn!, look.palette);
    g.putImageData(image, 0, 0);
  });
  return own;
}

function cut(scene: Phaser.Scene, key: string, cols: number, rows: number) {
  const texture = scene.textures.get(key);
  if (texture.has('0')) return;
  const { width, height } = texture.getSourceImage();
  const [w, h] = [width / cols, height / rows];
  for (let i = 0; i < cols * rows; i++) texture.add(String(i), 0, (i % cols) * w, Math.floor(i / cols) * h, w, h);
}

/** How far each walking picture moves sideways, in squares. Worked out once per picture. */
function shiftsOf(scene: Phaser.Scene, key: string, rows: 1 | 3): number[] {
  const texture = scene.textures.get(key);
  const known = texture.customData as { shifts?: number[] };
  if (known.shifts) return known.shifts;
  const source = texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const { width, height } = source;
  const g = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true })!;
  g.drawImage(source, 0, 0);
  const size = width / 3;
  known.shifts = stepShifts(g.getImageData(0, 0, width, height).data, width, size, rows).map((s) => s / size);
  return known.shifts;
}

/** Where the string of a bow is tied. Worked out once per picture. */
function tipsOf(scene: Phaser.Scene, key: string) {
  const texture = scene.textures.get(key);
  const known = texture.customData as { tips?: ReturnType<typeof bowTips> };
  if (known.tips !== undefined) return known.tips;
  const source = texture.getSourceImage() as HTMLImageElement;
  const { width, height } = source;
  const g = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!;
  g.drawImage(source, 0, 0);
  known.tips = bowTips(g.getImageData(0, 0, width, height).data, width, height);
  return known.tips;
}

/** Someone on a map: steps in place, walks, and turns. */
export class MapFigure {
  readonly image: Phaser.GameObjects.Image;
  private readonly scene: Phaser.Scene;
  private readonly rows: 0 | 1 | 3;
  private readonly flies: boolean;
  private readonly bouncy: boolean;
  private readonly size: { x: number; y: number };
  private facing: Facing = 'front';
  private shifts: number[] = [];
  /** Squares walked so far, so the feet carry on where they stopped. */
  private walked = 0;
  private last: { x: number; y: number } | null = null;
  /** Hops and wiggles that are not walking. */
  still = false;

  constructor(scene: Phaser.Scene, look: Look) {
    this.scene = scene;
    this.flies = Boolean(look.flies);
    this.bouncy = Boolean(look.flies && look.bouncy);
    let key: string;
    let rows: 0 | 1 | 3 = 3;
    if (look.assetId && scene.textures.exists(assetKey(look.assetId))) {
      key = pictureKey(scene, look.assetId, look);
      const { width, height } = scene.textures.get(key).getSourceImage();
      rows = walkSheet(width, height)?.rows ?? 0;
      if (rows) this.shifts = shiftsOf(scene, key, rows);
    } else {
      key = `standin_${look.mood}${look.mounted}${paletteKey(look)}`;
      if (!scene.textures.exists(key)) canvasTexture(scene, key, MAP_SIZE * 3, MAP_SIZE * 3, (g) => drawMapSheet(g, look));
    }
    if (rows) cut(scene, key, 3, rows);
    this.rows = rows;
    this.image = scene.add.image(0, -2, key, rows ? '1' : undefined).setDisplaySize(32, 32);
    this.size = { x: this.image.scaleX, y: this.image.scaleY };
    const tick = () => this.show();
    scene.events.on('update', tick);
    this.image.once('destroy', () => scene.events.off('update', tick));
  }

  face(dx: number, dy: number) {
    if (dx) {
      this.facing = 'side';
      this.image.setFlipX(dx < 0);
    } else if (dy) {
      this.facing = dy < 0 ? 'back' : 'front';
      this.image.setFlipX(false);
    }
  }

  /** Reads the steps from how far the figure has really moved, so every scene gets walking for free. */
  private moved(): boolean {
    const at = this.image.parentContainer;
    const was = this.last;
    this.last = at ? { x: at.x, y: at.y } : null;
    if (!at || !was || this.still) return false;
    const [dx, dy] = [at.x - was.x, at.y - was.y];
    const far = Math.hypot(dx, dy);
    // A jump of half a square or more is being put somewhere, not walking.
    if (far < 0.01 || far > 16) return false;
    this.walked += far / 32;
    if (Math.abs(dx) >= Math.abs(dy)) this.face(dx, 0);
    else this.face(0, dy);
    return true;
  }

  private show() {
    const now = this.scene.time.now;
    const walking = this.moved();
    if (!walking) this.walked = Math.round(this.walked) % 2;
    const pace = walking ? this.walked : null;
    if (this.bouncy) {
      const b = bounce(now, 2, 9);
      this.image.setScale(this.size.x * b.wide, this.size.y * b.tall);
      this.image.y = b.y + (1 - b.tall) * 14;
    } else if (this.flies) this.image.y = hover(now, 4, 1.5);
    if (!this.rows) {
      // One still picture: the best it can do is bounce.
      if (!this.flies) this.image.y = walkFrame('front', now, pace) === 1 ? -2 : -4;
      return;
    }
    const frame = walkFrame(this.facing, now, pace);
    const shown = this.rows === 1 ? frame % 3 : frame;
    this.image.setFrame(String(shown), false, false);
    if (this.rows === 1) this.image.setFlipX(false);
    this.image.x = (this.shifts[shown] ?? 0) * 32 * (this.image.flipX ? -1 : 1);
  }
}

interface Row { key: string; marks: ReadonlyArray<HandMark | null>; size?: number }

/** Someone in the battle close-up: poses, with whatever they are holding in their hand. */
export class BattleFigure {
  readonly body: Phaser.GameObjects.Container;
  /** Moves on its own inside the body, so floating never gets in the way of leaps and blows. */
  private readonly inner: Phaser.GameObjects.Container;
  private down = false;
  private away = false;
  private readonly kind: Weapon['kind'];
  private readonly image: Phaser.GameObjects.Image;
  private readonly weapon: Phaser.GameObjects.Image | null;
  /** The end of the handle behind the hand, drawn behind the body. */
  private readonly heel: Phaser.GameObjects.Image | null = null;
  /** The same picture as the body, showing only the hand, so fingers close over the handle. */
  private readonly fist: Phaser.GameObjects.Image;
  private readonly shield: Phaser.GameObjects.Image | null;
  /** The string of a bow, and the arrow on it. */
  private readonly string: Phaser.GameObjects.Graphics | null = null;
  private readonly tips: ReturnType<typeof bowTips> = null;
  private readonly round: boolean;
  private readonly shieldTurn: number;
  private readonly base: { key: string; marks: HandMark[] };
  private readonly attack: { key: string; marks: HandMark[] } | null;
  /** For throwing what they hold, if they can. */
  private readonly toss: { key: string; marks: HandMark[] } | null;
  /** Rows drawn only for them, by picture id. */
  private readonly rows = new Map<string, Row>();
  private readonly look: Look;
  private readonly scene: Phaser.Scene;
  /** Pictures that change by themselves: resting, getting hurt, falling. */
  private playing: { row: Row; list: number[]; beat: number; loops: boolean; since: number; shown: number } | null = null;
  private readonly held: { x: number; y: number; angle: number };

  constructor(scene: Phaser.Scene, look: Look, holds: Weapon, hero: boolean, x: number, y: number) {
    // Nothing is put in the hands of something that has none.
    const weapon: Weapon = look.creature ? { kind: 'none' } : holds;
    const motion = motionOf(weapon.kind);
    this.kind = weapon.kind;
    this.base = this.sheet(scene, look, hero, null)!;
    this.attack = motion === 'swing' ? null : this.sheet(scene, look, hero, motion);
    this.toss = isThrown(weapon.kind) ? this.sheet(scene, look, hero, 'throw') : null;
    this.scene = scene;
    this.look = look;
    for (const m of [look.signature, ...Object.values(look.moves ?? {})]) {
      if (!m || !scene.textures.exists(assetKey(m.assetId))) continue;
      const key = pictureKey(scene, m.assetId, look);
      cut(scene, key, m.pictures, 1);
      this.rows.set(m.assetId, { key, marks: m.marks, size: MOVE_SIZE });
    }
    this.image = scene.add.image(0, 0, this.base.key, '0').setDisplaySize(BATTLE_SIZE, BATTLE_SIZE);
    this.fist = scene.add.image(0, 0, this.base.key, '0').setDisplaySize(BATTLE_SIZE, BATTLE_SIZE);
    const ready = (p?: HeldPicture) => (p && scene.textures.exists(assetKey(p.assetId)) ? p : null);
    const art = ready(weapon.picture);
    this.held = art ? { x: art.gripX, y: art.gripY, angle: art.angle } : { ...STAND_IN_GRIP, angle: 0 };
    let key = art ? assetKey(art.assetId) : null;
    if (!key && weapon.kind !== 'none') {
      key = `weapon_${weapon.kind}`;
      if (!scene.textures.exists(key)) canvasTexture(scene, key, 64, 64, (g) => drawWeapon(g, weapon.kind));
    }
    // Drawn at its own size, so a long staff is a taller picture.
    const round = turnedRound(weapon.kind, hero);
    this.round = round;
    if (art && key && weapon.kind === 'bow') {
      this.tips = tipsOf(scene, key);
      this.string = scene.add.graphics();
    }
    this.weapon = key ? scene.add.image(0, 0, key).setFlipX(round).setOrigin(round ? 1 - this.held.x : this.held.x, this.held.y) : null;
    if (key && this.weapon && splitAtHand(weapon.kind)) {
      this.heel = scene.add.image(0, 0, key).setOrigin(this.held.x, this.held.y);
      const { width, height } = this.weapon.frame;
      const grip = height * this.held.y;
      this.weapon.setCrop(0, 0, width, grip);
      this.heel.setCrop(0, grip, width, height - grip);
    }
    const shieldArt = ready(weapon.shield?.picture);
    if (weapon.shield && !shieldArt && !scene.textures.exists('shield')) canvasTexture(scene, 'shield', 64, 64, drawShield);
    this.shield = weapon.shield
      ? scene.add.image(0, 0, shieldArt ? assetKey(shieldArt.assetId) : 'shield').setDisplaySize(64, 64).setOrigin(shieldArt?.gripX ?? SHIELD_GRIP.x, shieldArt?.gripY ?? SHIELD_GRIP.y)
      : null;
    this.shieldTurn = shieldArt?.angle ?? 0;
    this.inner = scene.add.container(0, 0, [this.heel, this.image, this.weapon, this.string, this.fist, this.shield].filter((i) => i !== null));
    this.body = scene.add.container(x, y, [this.inner]);
    const tick = () => this.tick();
    scene.events.on('update', tick);
    this.inner.once('destroy', () => scene.events.off('update', tick));
    this.pose('ready');
  }

  private sheet(scene: Phaser.Scene, look: Look, hero: boolean, motion: AttackMotion | null) {
    const art = look.battleArt && (motion === null ? look.battleArt : motion === 'swing' ? undefined : look.battleArt.attacks?.[motion]);
    if (art && scene.textures.exists(assetKey(art.assetId))) {
      const key = pictureKey(scene, art.assetId, look);
      cut(scene, key, motion === null ? BATTLE_COLS : 4, motion === null ? 2 : 1);
      return { key, marks: art.marks };
    }
    // Their own pictures only show swinging: use those rather than a stand-in.
    if (motion !== null && look.battleArt && scene.textures.exists(assetKey(look.battleArt.assetId))) return null;
    const key = `fight_${hero}${motion}${look.mood}${look.mounted}${paletteKey(look)}`;
    if (!scene.textures.exists(key)) {
      const { width, height } = sheetSize(motion);
      canvasTexture(scene, key, width, height, (g) => drawBattleSheet(g, look, hero, motion));
      cut(scene, key, motion === null ? BATTLE_COLS : 4, motion === null ? 2 : 1);
    }
    return { key, marks: standInMarks(look, hero, motion) };
  }

  /** `far` is an attack from two squares away or more. */
  pose(name: Pose, step = 0, far = false) {
    this.down = name === 'fallen';
    // Both hands are busy casting or holding something up. Only a staff belongs there.
    this.away = (name === 'cast' || name === 'item') && this.kind !== 'staff';
    this.playing = null;
    const quiet = name === 'ready' ? 'rest' : name === 'hurt' || name === 'fallen' ? name : null;
    const move = quiet && this.look.moves?.[quiet];
    const row = move && this.rows.get(move.assetId);
    if (row) return this.start(row, shownIn(move), name === 'ready' ? restBeat(this.look) : QUIET_BEAT, name === 'ready');
    if (name === 'ready') return this.start(this.base, [0, 1], 380, true);
    const n = Math.min(step, POSES[name].count - 1);
    const thrown = far && name === 'attack' && isThrown(this.kind);
    // It has left the hand.
    if (thrown && n >= LET_GO) this.away = true;
    const own = (thrown && this.toss) || (name === 'attack' && this.attack);
    const sheet = own || this.base;
    this.show(sheet, own ? n : POSES[name].from + n);
  }

  /** The weapon by itself, to fly through the air pointing right. Nothing if it stays in the hand. */
  thrown(): Phaser.GameObjects.Container | null {
    if (!isThrown(this.kind) || !this.weapon) return null;
    const flying = this.scene.add.image(0, 0, this.weapon.texture.key).setAngle(90 + this.held.angle);
    return this.scene.add.container(0, 0, [flying]);
  }

  /** Where a shot comes out: the far end of what is held. Nothing if nothing is held. */
  muzzle(): { x: number; y: number } | null {
    const w = this.weapon;
    if (!w?.visible) return null;
    const p = w.getWorldTransformMatrix().transformPoint((0.5 - w.originX) * w.width, -w.originY * w.height);
    return { x: p.x, y: p.y };
  }

  /** Faces the other way. */
  turn() {
    this.inner.setScale(-1, 1);
  }

  has(move: OwnMove) {
    return this.rows.has(move.assetId);
  }

  /** One picture of something drawn only for them. */
  own(move: OwnMove, n: number) {
    const row = this.rows.get(move.assetId);
    if (!row) return;
    this.away = false;
    this.playing = null;
    this.show(row, n);
  }

  private start(row: Row, list: number[], beat: number, loops: boolean) {
    this.playing = { row, list, beat, loops, since: this.scene.time.now, shown: 0 };
    this.show(row, list[0]);
  }

  private tick() {
    const { now } = this.scene.time;
    if (this.look.flies && this.look.bouncy) {
      const b = this.down ? { y: 0, wide: 1, tall: 1, tilt: 0 } : bounce(now, 4, 30);
      this.inner.setScale(this.inner.scaleX < 0 ? -b.wide : b.wide, b.tall).setRotation(b.tilt);
      // Squashed against the air below them, not around their middle.
      this.inner.y = b.y + (1 - b.tall) * 56;
    } else if (this.look.flies) this.inner.y = this.down ? 0 : hover(now, 14, 3);
    const p = this.playing;
    if (!p) return;
    const beats = Math.max(0, Math.floor((now - p.since) / p.beat));
    const at = p.loops ? beats % p.list.length : Math.min(beats, p.list.length - 1);
    if (at === p.shown) return;
    p.shown = at;
    this.show(p.row, p.list[at]);
  }

  /** Ties the string to the bow. Pulled, it runs behind the body to the other hand. */
  private tie(pull: { x: number; y: number } | undefined, behind: boolean) {
    const { string, tips, weapon } = this;
    if (!string || !tips || !weapon) return;
    const lines = stringOf(tips, this.held, { w: weapon.width, h: weapon.height }, weapon.angle, this.round, pull);
    string.clear().setPosition(weapon.x, weapon.y);
    string.lineStyle(1, STRING_COLOUR).strokePoints(lines.string as Phaser.Math.Vector2[]);
    if (lines.arrow) string.lineStyle(2, ARROW_COLOUR).strokePoints(lines.arrow as Phaser.Math.Vector2[]);
    if (pull || behind) this.inner.sendToBack(string);
    else this.inner.bringToTop(string).bringToTop(this.fist);
  }

  private show(sheet: Row, frame: number) {
    const size = sheet.size ?? BATTLE_SIZE;
    this.image.setTexture(sheet.key, String(frame)).setDisplaySize(size, size);
    const mark = sheet.marks[frame];
    this.shield?.setVisible(Boolean(mark?.shield)).setAngle(this.shieldTurn);
    if (mark?.shield) this.shield?.setPosition((mark.shield.x - 0.5) * size, (mark.shield.y - 0.5) * size);
    const holds = Boolean(mark) && !this.away;
    this.fist.setVisible(Boolean(this.weapon && holds && !mark?.behind));
    this.weapon?.setVisible(holds);
    this.heel?.setVisible(holds);
    this.string?.setVisible(holds);
    if (!this.weapon || !mark || !holds) return;
    this.weapon.setPosition((mark.x - 0.5) * size, (mark.y - 0.5) * size).setAngle(mark.angle + this.held.angle);
    this.heel?.setPosition(this.weapon.x, this.weapon.y).setAngle(this.weapon.angle);
    if (mark.behind) this.inner.sendToBack(this.weapon);
    else {
      this.fist.setTexture(sheet.key, String(frame)).setDisplaySize(size, size);
      const k = this.fist.frame.width / size;
      this.fist.setCrop((mark.x * size - FIST) * k, (mark.y * size - FIST) * k, FIST * 2 * k, FIST * 2 * k);
      this.inner.bringToTop(this.weapon).bringToTop(this.fist);
    }
    this.tie(sheet === this.attack && frame === PULLED ? pullTo(mark, size) : undefined, Boolean(mark.behind));
    if (this.shield) this.inner.bringToTop(this.shield);
  }
}
