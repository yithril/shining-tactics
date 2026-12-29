import Phaser from 'phaser';
import { useFullDetail, SHARP_TEXT } from './artStyleConfig';
import { beats, HIT_LINES, MOVE_BEAT, movesFor, travelOf } from '../engine/signature';
import { audioManager, type SfxKind } from '../engine/audio';
import { swingSound } from '../engine/sounds';
import { HEALTH, motionOf, roomFor } from '../engine/looks';
import type { AttackCutscene, BattleCutscenePayload, CastCutscene, CutsceneUnit, StealCutscene, SuddenBlow } from '../engine/battleEngine';
import type { AssetManifestEntry, CutsceneTiming, ElementType, HitLook, OwnMove, Travel } from '../schemas/gameSchemas';
import { BACKDROP, placePicture, type FightPlace } from '../engine/backdrop';
import { drawBackdrop } from './backdropArt';
import { assetKey, BattleFigure, loadPictures, lookPictures } from './figures';
import { blazeUp, blizzard, BOXES, dim, FAR, FRONT, formBolt, gloom, hurlBolt, poisonCloud, thunder, landBolt, pour, shatter, spotAt, throwBolt, healingLight, missileOf, gunshot, pellets, raiseLight, sendLight, type Missile } from './spellFx';
import { cataclysm, isCataclysm, mightOf, swell } from './bigSpells';
import type { Ward } from '../engine/conditions';
import { coneOfCold, spines } from './topSpells';
import { swamp } from './signs';
import { drawWards } from './wards';
import { blaze, isBlaze } from './fire';
import { openingOf } from './openings';
import { loadPainted } from './painted';
import { lamp } from './light';
import { aid, aidSound, breath, coneHits, drainLife, isWard, greaterHealing, hasShow, runes, smite } from './helpSpells';

export interface CutsceneInitData {
  payload: BattleCutscenePayload;
  timing: CutsceneTiming;
  /** What is behind them. */
  place?: FightPlace;
  /** Letters each second. */
  textSpeed: number;
  /** Only needed when the pictures are not loaded yet. */
  assets?: readonly AssetManifestEntry[];
  onComplete: () => void;
}

interface Actor {
  figure: BattleFigure;
  body: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  /** How far off the ground they are. */
  lift: number;
  /** What guards them, drawn behind and in front, and how clearly it shows. */
  guard: { wards: readonly Ward[]; back: Phaser.GameObjects.Graphics; front: Phaser.GameObjects.Graphics; clear: number };
  x: number;
  y: number;
  scale: number;
}

interface StatusBox {
  show: (unit: CutsceneUnit | null, hp?: number, mp?: number) => void;
  setHp: (hp: number, ms: number) => void;
  setMp: (mp: number, ms: number) => void;
}

// Enemies on the far left, heroes on the near right, like Shining Force.
export const ENEMY_SPOT = { x: 126, y: 108, scale: 0.85 };
export const HERO_SPOT = { x: 346, y: 142, scale: 1.15 };
/** From the middle of a battle picture down to the feet. */
const FEET = 58;
/** What magic sounds like while it gathers, and when a strong spell lands. */
const CHARGES: Partial<Record<ElementType, SfxKind>> = { fire: 'charge_fire', ice: 'charge_ice', lightning: 'charge_lightning', shadow: 'charge_shadow' };
const STRONG: Partial<Record<ElementType, SfxKind>> = { fire: 'fire_big', ice: 'ice_big', lightning: 'lightning_big', shadow: 'shadow_big' };
/** How long each way of getting there takes, next to a leap. */
const PACE: Record<Travel, number> = { leap: 1, swoop: 1.3, glide: 2, charge: 1, stay: 1.2 };
const CLOSING_MS = 2600;
/** Going between the map and a fight: down to black, and up again. */
export const FADE_MS = 320;
/** The last one a spell touched stays in view at least this long before the picture goes back to the caster. */
const LAST_LOOK_MS = 1800;

const ELEMENT_FX: Record<ElementType, { color: number; sfx: SfxKind }> = {
  none: { color: 0xffffff, sfx: 'cast' },
  ice: { color: 0x9ef6ff, sfx: 'ice' },
  fire: { color: 0xff8a3c, sfx: 'fire' },
  earth: { color: 0xc99a5b, sfx: 'earth' },
  holy: { color: 0xffe875, sfx: 'holy' },
  lightning: { color: 0xd7b8ff, sfx: 'lightning' },
  shadow: { color: 0x8a3fd6, sfx: 'shadow' },
};

/**
 * Classic Shining Force zoomed diagonal Battle Cutscene scene (480x270).
 * Enemy stands smaller in upper-left midground; Hero stands larger in lower-right foreground.
 * Every beat's length comes from the CutsceneTiming passed in.
 */
/** How much longer each picture shows while someone picks a pocket. */
const SNEAKY = 1.7;
/** How much faster everything moves after a press. */
const RUSH = 5;

export class BattleCutsceneScene extends Phaser.Scene {
  private payload!: BattleCutscenePayload;
  private timing!: CutsceneTiming;
  private place?: FightPlace;
  private onCompleteCb!: () => void;
  private finished = false;
  private leaving = false;
  private failsafeTimer: number | null = null;
  private gamepadLock = 250;
  private leftBox!: StatusBox;
  private rightBox!: StatusBox;
  private message!: Phaser.GameObjects.Text;
  private more!: Phaser.GameObjects.Text;
  private textSpeed = 22;
  private assets: readonly AssetManifestEntry[] = [];
  private actors: Actor[] = [];
  private moving: Phaser.Time.TimerEvent[] = [];
  private clock = 0;
  private line: { text: string; shown: number; done: (() => void) | null } = { text: '', shown: 0, done: null };
  private nudge: (() => void) | null = null;

  constructor() {
    super({ key: 'BattleCutsceneScene' });
  }

  init(data: CutsceneInitData) {
    this.payload = data.payload;
    this.timing = data.timing;
    this.place = data.place;
    this.onCompleteCb = data.onComplete;
    this.finished = false;
    this.leaving = false;
    this.gamepadLock = 250;
    this.textSpeed = data.textSpeed;
    this.assets = data.assets ?? [];
    this.actors = [];
    this.moving = [];
    this.clock = 0;
    this.line = { text: '', shown: 0, done: null };
    this.nudge = null;
  }

  preload() {
    const p = this.payload;
    const units = p.kind === 'attack' ? [p.attacker, p.defender, ...(p.then ?? []).map((b) => b.by)] : p.kind === 'steal' ? [p.thief, p.victim] : [p.caster, ...p.targets];
    loadPictures(this, this.assets, [placePicture(this.place), this.place?.tile?.assetId, ...units.flatMap((u) => [...lookPictures(u.look), u.weapon.picture?.assetId, u.weapon.shield?.picture?.assetId])]);
    loadPainted(this);
  }

  create() {
    useFullDetail(this);
    this.cameras.main.fadeIn(FADE_MS, 0, 0, 0);
    this.drawBackground();
    for (const o of this.children.list) (o as Phaser.GameObjects.Image).setDepth(FAR);
    this.leftBox = this.createStatusBox(10, '#ff9ca3');
    this.rightBox = this.createStatusBox(296, '#9ec0ff');

    this.drawRetroBox(14, 214, 452, 46).setDepth(BOXES);
    this.message = this.add.text(26, 222, '', {
      ...SHARP_TEXT,
      fontSize: '13px',
      color: '#ffffff',
      wordWrap: { width: 428 },
    }).setDepth(6);
    this.more = this.add.text(454, 240, '▼', { ...SHARP_TEXT, fontSize: '12px', color: '#ffe875' }).setOrigin(1, 0).setDepth(6).setVisible(false);

    const onKey = (ev: KeyboardEvent) => {
      if (ev.repeat || !['Enter', ' ', 'z', 'Z', 'Escape'].includes(ev.key)) return;
      ev.preventDefault();
      // Escape skips the whole thing.
      if (ev.key === 'Escape') this.leave();
      else this.hurry();
    };
    const skipZone = this.add.zone(240, 135, 480, 270).setInteractive({ useHandCursor: true });
    skipZone.on('pointerdown', () => this.hurry());
    this.input.keyboard?.on('keydown', onKey);

    this.keepAlive();

    const cleanup = () => {
      this.input.keyboard?.off('keydown', onKey);
      if (this.failsafeTimer !== null) {
        window.clearTimeout(this.failsafeTimer);
        this.failsafeTimer = null;
      }
    };
    this.events.once('shutdown', cleanup);
    this.events.once('destroy', cleanup);

    // Finishing kills all tweens and timers, so a skipped sequence simply never resumes.
    const run = this.payload.kind === 'attack' ? this.playAttack(this.payload) : this.payload.kind === 'steal' ? this.playSteal(this.payload) : this.playCast(this.payload);
    // Stay on the result for a moment before going back to the map. A press skips it.
    void run.then(() => this.pause(CLOSING_MS)).then(() => this.leave());
  }

  update(_time: number, delta: number) {
    if (this.finished) return;
    this.type(delta);
    this.clock += delta;
    for (const a of this.actors) {
      a.shadow.setPosition(a.body.x, a.body.y + a.lift + FEET * a.scale);
      drawWards(a.guard.back, a.guard.front, a.guard.wards, 66, this.clock / 1000, a.guard.clear);
    }
    if (this.gamepadLock > 0) {
      this.gamepadLock -= delta;
      return;
    }
    const pad = this.input.gamepad?.getPad(0);
    if (pad && (pad.A || pad.B)) {
      this.gamepadLock = 250;
      if (pad.B) this.leave();
      else this.hurry();
    }
  }

  // ── Sequences ────────────────────────────────────────────────────────────

  private async playAttack(p: AttackCutscene) {
    const t = this.timing;
    const heroAttacks = p.attacker.faction === 'player';
    const mover = this.createActor(p.attacker, heroAttacks);
    const victim = this.createActor(p.defender, !heroAttacks);
    // In front of who they hit, or the weapon would vanish behind them.
    this.children.bringToTop(mover.body);
    (heroAttacks ? this.rightBox : this.leftBox).show(p.attacker);
    const victimBox = heroAttacks ? this.leftBox : this.rightBox;
    victimBox.show(p.defender);

    // +1 points from the attacker toward the defender along x.
    const dir = heroAttacks ? -1 : 1;
    const color = heroAttacks ? 0x9ec0ff : 0xff9ca3;
    const foe = p.defender.name;
    /** Whoever shoots stays where they are and aims, even with the enemy right next to them. */
    const far = p.ranged || (motionOf(p.attacker.weapon.kind) === 'shoot' && !p.isCharge);
    const gun = far && p.attacker.weapon.kind === 'gun';

    await Promise.all([this.slideIn(mover), this.slideIn(victim)]);
    // The blow waits for the words.
    await this.say(`${p.attacker.name} ${p.skillName === 'Attack' ? 'attacks' : `uses ${p.skillName}`}!`);
    await this.wait(300);

    let hp = p.defender.hp;
    for (let i = 0; i < p.strikes.length; i++) {
      const strike = p.strikes[i];
      if (i > 0) {
        await this.say(`${p.attacker.name} attacks again!`);
        await this.wait(200);
      }

      // Pull back before striking.
      this.sfx('windup');
      const move = this.ready(mover, movesFor(p.attacker.look, { crit: strike.crit, skillId: p.skillId }));
      const travel = travelOf(p.attacker.look, move);
      const { before, after } = move ? beats(move) : { before: [], after: [] };
      // A long move takes the time it needs.
      // A shot leaves as the strike begins, so all the aiming comes before it, without hurry.
      const slow = far && move ? 1 : Math.max(1, (before.length * MOVE_BEAT) / Math.max(1, t.windupMs + t.strikeMs));
      const [windupMs, strikeMs] = [far && move ? Math.max(t.windupMs, before.length * MOVE_BEAT * 1.4) : t.windupMs * slow, t.strikeMs * slow * (far ? 1 : PACE[travel])];
      const step = (n: number) => { if (!move) mover.figure.pose('attack', n, far); };
      if (move) this.playMove(mover, move, before, far ? windupMs : windupMs + strikeMs);
      step(0);
      if (p.attacker.look.flies) this.sfx('wings');
      if (travel === 'swoop' && !far) await this.fly(mover, { x: mover.x - dir * 24, y: mover.y, lift: Math.min(48, mover.y - 66) }, windupMs, 'Sine.easeOut');
      else if (gun) await this.tween(mover.body, windupMs, { x: mover.x + dir * 8, y: mover.y, ease: 'Sine.easeOut' });
      else await this.tween(mover.body, windupMs, { x: mover.x - dir * (p.isCharge ? 62 : travel === 'glide' || travel === 'stay' ? 12 : 30), y: mover.y - dir * 4, ease: 'Sine.easeOut' });

      this.sfx(swingSound(far, p.attacker.weapon.kind, p.attacker.look.hitLook));
      step(1);
      if (gun) {
        const muzzle = mover.figure.muzzle() ?? { x: mover.x + dir * 60, y: mover.y - 14 };
        gunshot(this, muzzle, dir);
        lamp(this, [mover.body], { x: muzzle.x, y: muzzle.y, ground: mover.y + FEET * mover.scale, color: 0xffb347, ms: 260, reach: 110, power: (k) => 1 - k });
        // Still aiming while it flashes, then the gun jumps.
        if (move) this.time.delayedCall(90, () => this.playMove(mover, move, after, Math.max(strikeMs + t.impactMs * 0.6, after.length * MOVE_BEAT)));
        else step(2);
        // The kick of it pushes them back.
        void this.tween(mover.body, 110, { x: mover.x - dir * 14, y: mover.y, delay: 60, ease: 'Quad.easeOut' });
        await pellets(this, muzzle, { x: victim.x, y: victim.y - 10 }, 170);
      } else if (far) {
        this.time.delayedCall(strikeMs * 0.3, () => step(2));
        await Promise.all([
          this.tween(mover.body, strikeMs * 0.4, { x: mover.x + dir * 10, y: mover.y }),
          this.projectile(mover, victim, p.attacker.weapon.kind, strikeMs),
        ]);
      } else await this.reach(mover, victim, dir, travel, strikeMs, p.isCharge ? 70 : 48, color, roomFor(p.attacker.weapon.kind) * mover.scale);
      if (!gun) step(2);
      if (move && !gun) {
        mover.figure.own(move, before[before.length - 1]);
        // Holds the blow for a moment, then follows through.
        this.time.delayedCall(t.impactMs * 0.35, () => this.playMove(mover, move, after, Math.max(t.impactMs * 0.6, after.length * MOVE_BEAT)));
      }
      // A swoop never stops: it goes on past them while the blow lands.
      const past = travel === 'swoop' && !far
        ? this.fly(mover, { x: dir > 0 ? 580 : -100, y: victim.y, lift: 96, tilt: -dir * 16 }, Math.max(320, t.impactMs), 'Sine.easeIn')
        : null;

      hp = Math.max(0, hp - strike.damage);
      let words: Promise<void>;
      if (!strike.hit) {
        this.sfx('miss');
        words = this.say(strike.sand ? `${foe} throws sand in ${p.attacker.name}'s eyes!` : `${foe} dodges!`);
        if (strike.sand) this.burst(mover, 0xe0c27a, t.impactMs, false);
        void this.tween(victim.body, t.impactMs * 0.35, { x: victim.x + dir * 40, y: victim.y - 10, yoyo: true });
        this.floatText(victim, 'MISS', '#cfe4ff', t.impactMs);
      } else {
        this.sfx(strike.crit ? 'crit' : 'hit');
        victim.figure.pose('hurt');
        words = this.say(`${strike.crit ? 'Critical hit! ' : ''}${foe} takes ${strike.damage} damage.`);
        this.cameras.main.shake(Math.min(400, t.impactMs), strike.crit ? 0.024 : 0.012);
        if (strike.crit) this.cameras.main.flash(120, 255, 255, 255);
        this.hitMark(victim, color, dir, p.attacker.look.hitLook ?? (gun ? 'slap' : 'slash'));
        this.floatText(victim, `${strike.damage}`, strike.crit ? '#ffe875' : '#ffffff', t.impactMs);
        victimBox.setHp(hp, t.impactMs * 0.6);
        void this.tween(victim.body, t.impactMs * 0.25, { x: victim.x + dir * 14, yoyo: true });
      }
      await this.wait(t.impactMs);

      victim.body.setPosition(victim.x, victim.y);
      if (hp > 0) victim.figure.pose('ready');
      // What is left of the follow-through plays on the way back.
      if (!move) step(3);
      await past;
      if (past) {
        // Circles around and comes back in on its own side.
        mover.body.setX(dir > 0 ? -100 : 580);
        await this.fly(mover, { x: mover.x, y: mover.y, lift: 0 }, Math.max(450, t.recoverMs), 'Sine.easeOut');
      } else if (far || travel === 'stay') await this.tween(mover.body, t.recoverMs, { x: mover.x, y: mover.y });
      else await this.leap(mover, mover.x, mover.y, { leap: 30, swoop: 0, glide: 10, charge: 0 }[travel], t.recoverMs * (travel === 'glide' ? 1.6 : 1));
      this.settle(mover);
      await words;
      await this.pause();
      if (hp <= 0) break;
    }

    if (p.defenderKo) await this.fall(victim, foe);
    for (const b of p.then ?? []) await this.suddenBlow(b, mover, victim, dir);
    for (const line of p.after) await this.sayAndPause(line);
  }

  /** They were hit, and take their time to answer: the light fades, power gathers in a raised hand, a snap of the fingers, and it flies. */
  private async answerWith(b: SuddenBlow, spell: NonNullable<SuddenBlow['spell']>, mover: Actor, victim: Actor, way: number) {
    const t = this.timing;
    const fx = ELEMENT_FX[spell.element];
    const missile = { spot: 'hand' as const, color: spell.element === 'ice' ? undefined : fx.color, fire: spell.element === 'fire', way };
    const theirs = way < 0 ? this.leftBox : this.rightBox;
    victim.figure.pose('ready');
    const dark = this.add.rectangle(240, 135, 480, 270, 0x05060f, 1).setAlpha(0);
    // Just in front of the background, behind everyone.
    this.children.moveTo(dark, 1);
    void this.tween(dark, 500, { alpha: 0.62 });
    this.children.bringToTop(mover.body);
    await this.say(`${b.by.name} will not let that go...`);
    await this.wait(380);
    mover.figure.pose('cast', 0);
    this.sfx('cast');
    const bolt = await formBolt(this, mover, way, 1150, missile);
    // Held for a breath, then the snap.
    await this.wait(320);
    this.sfx('snap');
    mover.figure.pose('cast', 1);
    this.cameras.main.flash(130, (fx.color >> 16) & 255, (fx.color >> 8) & 255, fx.color & 255);
    await this.tween(bolt, 260, { scale: 1.6, ease: 'Back.easeOut' });
    const shout = this.say(`${spell.name}!`);
    await this.wait(300);
    mover.figure.pose('cast', 2);
    this.sfx('swing');
    await hurlBolt(this, bolt, victim, 420, missile);
    await shout;
    const dealt = b.strikes[0].damage;
    this.sfx(fx.sfx);
    victim.figure.pose('hurt');
    this.cameras.main.shake(Math.min(500, t.impactMs), 0.018);
    if (missile.fire) blazeUp(this, victim, t.impactMs + 400);
    else this.burst(victim, fx.color, t.impactMs + 300, false);
    this.floatText(victim, `${dealt}`, '#ffffff', t.impactMs);
    theirs.setHp(b.hpBefore - dealt, t.impactMs * 0.6);
    void this.tween(dark, 700, { alpha: 0 }).then(() => dark.destroy());
    const words = this.say(dealt ? `${b.onName} takes ${dealt} damage.` : `${b.onName} is not hurt.`);
    await this.wait(t.impactMs);
    if (!b.ko) victim.figure.pose('ready');
    this.settle(mover);
    await words;
    await this.pause();
    if (b.ko) await this.fall(victim, b.onName);
  }

  /** Someone hits back, or bursts in from the side of the picture to help a friend. */
  private async suddenBlow(b: SuddenBlow, attacker: Actor, defender: Actor, dir: number) {
    if (b.kind === 'answer' && b.spell) return this.answerWith(b, b.spell, defender, attacker, -dir);
    const t = this.timing;
    const back = b.kind === 'riposte';
    const hero = back ? dir > 0 : dir < 0;
    const mover = back ? defender : this.createActor(b.by, hero);
    const victim = back ? attacker : defender;
    const way = back ? -dir : dir;
    const [mine, theirs] = way < 0 ? [this.rightBox, this.leftBox] : [this.leftBox, this.rightBox];
    victim.figure.pose('ready');
    if (back) await this.say(`${b.by.name} hits back!`);
    else {
      // Nobody saw this coming.
      mover.body.setPosition(way < 0 ? 580 : -100, mover.y);
      this.children.bringToTop(mover.body);
      this.sfx('windup');
      this.cameras.main.flash(90, 255, 255, 255);
      mine.show(b.by);
      await this.say(`${b.by.name} bursts in!`);
    }
    this.children.bringToTop(mover.body);
    const at = { x: victim.x - way * Math.max(60, roomFor(b.by.weapon.kind) * mover.scale), y: victim.y + (way < 0 ? 18 : -12) };
    const own = back ? null : this.ready(mover, b.by.look.moves?.cheap ?? null);
    const { before, after } = own ? beats(own) : { before: [], after: [] };
    if (own) {
      // Slides in behind them first, so the whole flourish is seen where it counts.
      mover.figure.own(own, before[0]);
      await this.tween(mover.body, 300, { x: at.x - way * 34, y: at.y, ease: 'Cubic.easeOut' });
      const ms = before.length * MOVE_BEAT;
      this.playMove(mover, own, before, ms);
      await this.wait(ms * 0.7);
      this.sfx(swingSound(false, b.by.weapon.kind, b.by.look.hitLook));
      await this.tween(mover.body, ms * 0.3, { x: at.x, ease: 'Quad.easeIn' });
    } else {
      mover.figure.pose('attack', 0);
      await this.wait(back ? 220 : 60);
      mover.figure.pose('attack', 1);
      this.sfx(swingSound(false, b.by.weapon.kind, b.by.look.hitLook));
      await this.leap(mover, at.x, at.y, 46, back ? 260 : 420);
      mover.figure.pose('attack', 2);
    }
    const s = b.strikes[0];
    const left = Math.max(0, b.hpBefore - s.damage);
    let words: Promise<void>;
    if (s.hit) {
      this.sfx(s.crit ? 'crit' : 'hit');
      victim.figure.pose('hurt');
      this.cameras.main.shake(Math.min(400, t.impactMs), s.crit ? 0.024 : 0.012);
      this.hitMark(victim, way < 0 ? 0x9ec0ff : 0xff9ca3, way, b.by.look.hitLook ?? 'slash');
      this.floatText(victim, `${s.damage}`, s.crit ? '#ffe875' : '#ffffff', t.impactMs);
      theirs.setHp(left, t.impactMs * 0.6);
      words = this.say(`${s.crit ? 'Critical hit! ' : ''}${b.onName} takes ${s.damage} damage.`);
    } else {
      this.sfx('miss');
      this.floatText(victim, 'MISS', '#cfe4ff', t.impactMs);
      words = this.say(`${b.onName} dodges!`);
    }
    await this.wait(t.impactMs);
    if (!b.ko) victim.figure.pose('ready');
    if (own) this.playMove(mover, own, after, Math.max(t.recoverMs, after.length * MOVE_BEAT));
    else mover.figure.pose('attack', 3);
    await this.leap(mover, back ? mover.x : way < 0 ? 580 : -100, mover.y, 30, t.recoverMs);
    if (back) this.settle(mover);
    else {
      this.hide(mover);
      if (this.payload.kind === 'attack') mine.show(this.payload.attacker);
    }
    await words;
    await this.pause();
    if (b.ko) await this.fall(victim, b.onName);
  }

  /** Slips over to them, reaches in, and is gone again. */
  private async playSteal(p: StealCutscene) {
    const t = this.timing;
    const hero = p.thief.faction === 'player';
    const thief = this.createActor(p.thief, hero);
    const victim = this.createActor(p.victim, !hero);
    this.children.bringToTop(thief.body);
    (hero ? this.rightBox : this.leftBox).show(p.thief);
    (hero ? this.leftBox : this.rightBox).show(p.victim);
    const dir = hero ? -1 : 1;
    await Promise.all([this.slideIn(thief), this.slideIn(victim)]);
    await this.say(`${p.thief.name} reaches for ${p.itemName}...`);
    this.sfx('step');
    // Low and quiet, with small quick steps.
    await this.fly(thief, { x: victim.x - dir * 60, y: victim.y + (dir < 0 ? 18 : -12), lift: 0 }, 620, 'Sine.easeInOut', (k) => Math.abs(Math.sin(k * Math.PI * 5)) * 3);
    const own = this.ready(thief, p.thief.look.moves?.steal ?? null);
    const { before, after } = own ? beats(own) : { before: [], after: [] };
    if (own) {
      // Slow enough to see the fingers at work.
      this.playMove(thief, own, before, before.length * MOVE_BEAT * SNEAKY);
      await this.wait(before.length * MOVE_BEAT * SNEAKY);
    } else {
      thief.figure.pose('cast', 2);
      await this.wait(260);
    }
    this.sfx(p.got ? 'steal' : 'miss');
    const pouch = p.got ? this.pinch(thief, victim, dir) : null;
    // They only notice when it goes wrong.
    if (!p.got) void this.tween(victim.body, 90, { x: victim.x + dir * 8, yoyo: true, repeat: 1 });
    this.floatText(victim, p.got ? p.itemName : 'NO LUCK', p.got ? '#ffe875' : '#cfe4ff', Math.max(900, t.impactMs));
    const words = this.say(p.got ? `Stole ${p.itemName} from ${p.victim.name}!` : `${p.victim.name} was too quick!`);
    if (own) this.playMove(thief, own, after, after.length * MOVE_BEAT * SNEAKY);
    await this.wait(own ? after.length * MOVE_BEAT * SNEAKY : 200);
    await this.leap(thief, thief.x, thief.y, 34, Math.max(320, t.recoverMs));
    // Tucked away the moment they are back.
    if (pouch) { this.tweens.killTweensOf(pouch); pouch.destroy(); }
    this.settle(thief);
    await words;
    await this.pause();
    for (const line of p.after) await this.sayAndPause(line);
  }

  /** A little pouch comes out of their pocket and ends up hugged to the thief's chest. */
  private pinch(thief: Actor, victim: Actor, dir: number) {
    const pouch = this.add.graphics();
    pouch.fillStyle(0x20140c, 1).fillCircle(0, 3, 9).fillTriangle(-7, -9, 7, -9, 0, 1);
    pouch.fillStyle(0xa8703a, 1).fillCircle(0, 3, 7).fillTriangle(-5, -8, 5, -8, 0, 0);
    pouch.fillStyle(0xd69a58, 1).fillCircle(-2, 1, 2.5);
    pouch.fillStyle(0xf8cf2c, 1).fillRect(-4, -4, 8, 2);
    // It belongs to the thief from now on, so it leaves when they do.
    const size = thief.body.scaleY;
    thief.body.add(pouch);
    pouch.setScale(1 / size).setPosition((victim.body.x - dir * 18 - thief.body.x) / size, (victim.body.y + 14 - thief.body.y) / size);
    const chest = { x: dir * 3, y: 2 };
    this.tweens.chain({ targets: pouch, tweens: [
      { x: chest.x + dir * 12, y: chest.y - 16, angle: -dir * 14, duration: 260, ease: 'Sine.easeOut' },
      { ...chest, angle: 0, duration: 200, ease: 'Sine.easeIn' },
    ] });
    return pouch;
  }

  private async playCast(p: CastCutscene) {
    const t = this.timing;
    const fx = ELEMENT_FX[p.element];
    const pose = p.kind === 'item' ? 'item' : p.physical ? 'attack' : 'cast';
    const caster = this.createActor(p.caster, p.caster.faction === 'player');
    const dir = p.caster.faction === 'player' ? -1 : 1;
    const icy = p.kind === 'spell' && p.element === 'ice';
    const might = p.kind === 'spell' ? mightOf(p.skillId) : 1;
    const doom = isCataclysm(p.skillId);
    const spot = doom ? 'sky' : p.spot ?? 'hand';
    const burns = p.kind === 'spell' && isBlaze(p.skillId);
    /** From the third level on a spell begins in a way of its own. */
    const opening = p.kind === 'spell' && !p.physical ? openingOf(p.skillId) : undefined;
    const sound = (kind: SfxKind) => this.sfx(kind);
    /** A spell that hurts is thrown; one that only slows or helps just gathers. Ice is a crystal, anything else a ball of light. */
    const missile: Missile = { spot, color: icy ? undefined : fx.color, fire: p.element === 'fire', of: p.element === 'lightning' || p.element === 'shadow' ? p.element : undefined, size: 1 + (might - 1) * 0.2, way: dir };
    /** A cone of cold leaves the hand and widens until it swallows whoever stands in it. */
    const cone = p.kind === 'spell' && Boolean(p.skillId?.startsWith('freeze_spray'));
    const venom = p.kind === 'spell' && /^(poison_\d|miasma|plague)/.test(p.skillId ?? '');
    /** What they do to themselves is not thrown, and slipping away throws nothing either. */
    const inward = p.targets.length ? p.targets.every((x) => x.id === p.caster.id) : hasShow(p.skillId);
    const helps = p.kind === 'spell' && !p.physical && hasShow(p.skillId);
    const bolt = p.kind === 'spell' && !p.physical && !inward && (p.targets.some((x) => x.hp < x.hpBefore) || !p.targets.length);
    /** Healing is a golden ball that goes up from the healer and comes down on whoever needs it. */
    const heals = !p.physical && p.targets.some((x) => x.hp > x.hpBefore) && p.targets.every((x) => x.hp >= x.hpBefore);
    const power = p.kind === 'spell' ? Number(p.skillId?.split(':')[0].match(/_(\d+)$/)?.[1] ?? 1) : 1;
    const own = p.caster.faction === 'player' ? this.rightBox : this.leftBox;
    own.show(p.caster, undefined, p.caster.mpBefore);

    await this.slideIn(caster);
    await this.say(p.kind === 'item' ? `${p.caster.name} uses ${/^[aeiou]/i.test(p.actionName) ? 'an' : 'a'} ${p.actionName}!` : `${p.caster.name} ${p.physical || !p.caster.maxMp ? 'uses' : 'casts'} ${p.actionName}!`);

    // The magic it costs is seen going down.
    if (p.caster.mpBefore !== undefined) own.setMp(p.caster.mp ?? 0, 500);
    // Everyone casts in their own pictures: gather, hold, then let go.
    const charge = CHARGES[p.element];
    this.sfx(p.kind === 'item' ? 'item' : p.physical ? 'windup' : opening?.gather ?? ((bolt || opening) && charge ? charge : 'cast'));
    let flying: Awaited<ReturnType<typeof formBolt>> | null = null;
    let light: Phaser.GameObjects.Container | null = null;
    const move = p.kind === 'spell' ? this.ready(caster, movesFor(p.caster.look, { spell: !p.physical, skillId: p.skillId })) : null;
    const { before, after } = move ? beats(move) : { before: [], after: [] };
    const windupMs = Math.max(t.windupMs, before.length * MOVE_BEAT) * (opening?.slow ?? 1);
    /** From letting go until the picture goes to whoever is hit. */
    const goMs = opening ? opening.goMs : t.strikeMs + t.recoverMs;
    if (move) this.playMove(caster, move, before, windupMs);
    else {
      caster.figure.pose(pose, 0);
      this.time.delayedCall(windupMs * 0.4, () => caster.figure.pose(pose, 1));
    }
    /** The magic in the hand lights whoever holds it, and leaves with what is thrown. */
    const handlight = (ms: number, power: (k: number) => number, bolt?: typeof flying) => lamp(this, [caster.body], { ...(opening ? { x: caster.x + dir * 24, y: caster.y } : spotAt(caster, dir, spot)), with: bolt ?? undefined, ground: caster.y + FEET * caster.scale, color: opening?.color ?? (burns ? 0xff7a24 : fx.color), ms, reach: opening ? 120 : 95, flicker: missile.fire || missile.of === 'lightning' ? 0.3 : 0.06, power });
    // Stronger magic writes itself on the ground first.
    if (p.kind === 'spell' && !p.physical && might >= 2) runes(this, caster, opening?.color ?? fx.color, might, windupMs + (opening ? goMs : t.strikeMs + 300));
    if (p.kind !== 'item' && !p.physical) handlight(windupMs, (k) => k * (burns ? 1 : 0.75));
    if (opening) {
      const [shade, deep, long] = opening.dark;
      dim(this, shade, deep, (windupMs + goMs) * long);
      opening.begin(this, caster, windupMs, dir, sound);
      await this.wait(windupMs);
    } else if (p.kind === 'item') await this.raiseItem(caster, windupMs);
    else if (heals && !helps) light = await raiseLight(this, caster, dir, Math.max(700, windupMs), power);
    else if (cone) await this.gather(caster, spotAt(caster, dir, spot), fx.color, windupMs);
    else if (bolt) flying = await formBolt(this, caster, dir, windupMs, missile);
    else if (p.physical) await this.wait(windupMs);
    else await this.gather(caster, spotAt(caster, dir, spot), fx.color, windupMs);
    if (move) this.playMove(caster, move, after, goMs);
    else caster.figure.pose(pose, 2);
    if (p.physical) this.sfx(swingSound(false, p.caster.weapon.kind, p.caster.look.hitLook));
    if (p.kind !== 'item' && !p.physical) handlight(goMs, (k) => 1 - k, flying);
    if (opening) {
      opening.loose(this, caster, goMs, dir, sound);
      await this.wait(goMs);
    } else if (cone) {
      this.sfx('spell_fly');
      coneOfCold(this, spotAt(caster, dir, spot), dir, power, t.strikeMs + t.recoverMs + 750);
      await this.wait(t.strikeMs + t.recoverMs + 620);
    } else if (light) {
      await sendLight(this, light, Math.max(420, t.strikeMs));
      await this.wait(t.recoverMs);
    } else if (flying) {
      this.sfx(burns ? 'fire_whoosh' : 'spell_fly');
      await throwBolt(this, flying, dir, t.strikeMs, missile);
      await this.wait(t.recoverMs);
    } else await this.wait(t.strikeMs + t.recoverMs);
    this.settle(caster);

    let shown: Actor = caster;
    let dawn: (() => void) | undefined;
    if (doom) {
      this.hide(caster);
      this.leftBox.show(null);
      this.rightBox.show(null);
      dawn = (await cataclysm(this, might, (kind) => this.sfx(kind))).over;
    }
    for (const target of p.targets) {
      const isPlayer = target.faction === 'player';
      this.hide(shown);
      this.leftBox.show(null);
      this.rightBox.show(null);
      shown = target.id === p.caster.id ? caster : this.createActor(target, isPlayer);
      shown.body.setVisible(true).setPosition(shown.x, shown.y);
      shown.shadow.setVisible(true);
      shown.guard.wards = target.wards ?? [];
      const guards = helps && isWard(p.skillId);
      if (guards) shown.guard.clear = 0;
      const box = isPlayer ? this.rightBox : this.leftBox;
      box.show(target, target.hpBefore, target.mpBefore);

      const damaging = target.hp < target.hpBefore;
      const breathes = damaging && Boolean(p.skillId?.startsWith('dragon_breath'));
      let gone: Promise<void> | undefined;
      const blazeMs = t.impactMs + 900 + might * 120;
      if (opening?.land) {
        // Nobody is hurt before it has reached them.
        opening.land.play(this, shown, blazeMs, dir, sound);
        await this.wait(opening.land.ms);
      } else if (cone && damaging) {
        coneHits(this, shown, power, t.impactMs + 1000 + power * 200, dir);
        await this.wait(260);
      } else if (bolt && damaging && !doom) await landBolt(this, shown, dir, Math.max(160, t.strikeMs * 0.6), missile);
      else if (heals && !helps) {
        this.sfx('fairy');
        // The first level is a ball of light. Each level after that heals in a way of its own.
        if (power < 2) gone = (await healingLight(this, shown, 860, power)).gone;
        else {
          await this.wait(260);
          greaterHealing(this, shown, power, t.impactMs + 900 + power * 350);
        }
      }
      else if (!helps && !breathes && (spot === 'sky' || spot === 'ground')) pour(this, shown, fx.color, t.impactMs, spot === 'sky');
      this.sfx(breathes && p.element === 'none' ? (power >= 3 ? 'fire_big' : 'fire') : p.kind === 'item' ? 'holy' : p.physical ? 'hit' : venom ? 'poison' : helps && aidSound(p.skillId, might) ? aidSound(p.skillId, might)! : heals && power >= 3 ? 'boon_big' : burns && damaging ? (might >= 3 ? 'fire_boom' : 'fire') : damaging && !doom && might >= 3 ? STRONG[p.element] ?? fx.sfx : fx.sfx);
      // It goes on burning after the bang.
      if (burns && damaging) this.time.delayedCall(260, () => this.sfx(might >= 3 ? 'burning_long' : 'burning'));
      const words = this.say(target.line);
      // Whatever magic it is, it lights them and the ground they stand on.
      const shine = venom ? 0x8ad83c : p.kind === 'spell' && !p.physical && (damaging || (heals && !helps)) ? { none: 0xff8a3c, fire: 0xff7a24, ice: 0x8fdcff, lightning: 0xffe06a, shadow: 0x9a4dff, holy: 0xffdf80, earth: 0xe0b070 }[p.element] : undefined;
      if (shine && !burns) lamp(this, [shown.body], { x: shown.x - dir * 14, y: shown.y - 16, ground: shown.y + FEET * shown.scale, color: shine, ms: t.impactMs + 900 + might * 150, reach: 84 + might * 16, shade: p.element === 'shadow' ? 0.3 : 0.06 + might * 0.03, flicker: p.element === 'lightning' ? 0.6 : p.element === 'fire' ? 0.35 : 0.08, power: (k) => Math.min(1, k * 9) * (1 - Math.max(0, (k - 0.7) / 0.3)) * 0.8 });
      if (cone) { /* Already shown. */ }
      else if (burns) { if (might < 4) blaze(this, shown, might, blazeMs, dir); }
      else if (breathes) breath(this, shown, p.element, power, t.impactMs + 900 + power * 150, dir);
      else if (p.kind === 'spell' && !p.physical && !helps && (damaging || venom)) swell(this, shown, p.element, might, t.impactMs + 900 + might * 120, dir, { venom, skillId: p.skillId });
      if (helps) {
        const ms = t.impactMs + 1000 + might * 200;
        aid(this, shown, p.skillId, might, ms, dir, p.element);
        // Whoever vanishes really does.
        if (p.skillId === 'vanish') this.tweens.add({ targets: shown.figure.body, alpha: 0.22, delay: ms * 0.45, duration: ms * 0.25 });
        // What the spell leaves on them comes into view as the spell itself fades.
        if (guards) this.tweens.add({ targets: shown.guard, clear: 1, delay: ms * 0.6, duration: ms * 0.3 });
      }
      if (damaging && p.skillId?.startsWith('life_drain')) drainLife(this, shown, might, t.impactMs + 900, dir);
      if (cone && damaging) { /* Already shown. */ }
      else if (icy && (damaging || !helps)) {
        if (damaging) shatter(this, shown, FEET * shown.scale, t.impactMs + 500);
        // Keeps blowing while the words are read.
        blizzard(this, shown, t.impactMs + 900);
      } else if (breathes) { /* Already shown. */ }
      else if (p.skillId?.startsWith('spine_burst') && damaging) spines(this, shown, t.impactMs + 1100, dir);
      else if (burns) { /* Already shown. */ }
      else if (missile.fire && damaging && !/^(bomb|the_big_one)/.test(p.skillId ?? '')) blazeUp(this, shown, t.impactMs + 400);
      else if (helps) { /* Already shown. */ }
      else if (venom) poisonCloud(this, shown, t.impactMs + 1300);
      else if (missile.of === 'lightning' && damaging && /^(shock|lightning_bolt)/.test(p.skillId ?? '')) { /* Already shown. */ }
      else if (missile.of === 'lightning' && damaging) thunder(this, shown, t.impactMs + 500, power);
      else if (missile.of === 'shadow' && damaging && !p.skillId?.startsWith('life_drain')) gloom(this, shown, t.impactMs + 900, doom ? 3 : power);
      else if (p.element === 'holy' && damaging && p.kind === 'spell') smite(this, shown, might, t.impactMs + 700 + might * 200);
      else if (!heals) this.burst(shown, fx.color, t.impactMs, damaging);
      if (damaging) {
        shown.figure.pose('hurt');
        this.cameras.main.shake(Math.min(400, t.impactMs) + (might - 1) * 120, 0.012);
        void this.tween(shown.body, Math.max(40, t.impactMs * 0.1), { x: shown.x + (isPlayer ? 8 : -8), yoyo: true, repeat: 2 });
      }
      this.floatText(shown, target.note, target.hp > target.hpBefore ? '#9effba' : '#ffffff', t.impactMs);
      box.setHp(target.hp, t.impactMs * 0.6);
      if (target.mpBefore !== undefined) box.setMp(target.mp ?? 0, t.impactMs * 0.6);
      await this.wait(t.impactMs);
      if (!target.ko) shown.figure.pose('ready');
      await words;
      await gone;
      await this.pause(target === p.targets.at(-1) ? Math.max(LAST_LOOK_MS, t.holdMs) : t.holdMs);
      if (target.ko) await this.fall(shown, target.name);
    }

    dawn?.();
    if (p.targets.length === 0) {
      if (p.skillId?.startsWith('miasma')) {
        this.hide(caster);
        own.show(null);
        this.sfx('poison');
        swamp(this, might, 2600 + might * 300);
      } else if (helps) {
        // They melt away on the spot.
        this.sfx(aidSound(p.skillId, might) ?? fx.sfx);
        aid(this, caster, p.skillId, might, 1700, dir, p.element);
        if (p.skillId === 'shadow_step') void this.tween(caster.body, 700, { alpha: 0 }).then(() => this.hide(caster));
      }
      await this.sayAndPause(p.message);
    }
    // Back to whoever cast it, so what they earn is shown over them.
    else if (shown !== caster && (p.after.length || p.targets.some((x) => x.hp > x.hpBefore))) {
      this.hide(shown);
      this.leftBox.show(null);
      this.rightBox.show(null);
      caster.body.setVisible(true).setPosition(caster.x, caster.y);
      caster.shadow.setVisible(true);
      caster.figure.pose('ready');
      (p.caster.faction === 'player' ? this.rightBox : this.leftBox).show(p.caster);
    }
    for (const line of p.after) await this.sayAndPause(line);
  }

  private async fall(actor: Actor, name: string) {
    this.sfx('ko');
    actor.figure.pose('fallen');
    actor.guard.wards = [];
    await this.sayAndPause(`${name} was defeated!`);
    await this.tween(actor.body, 320, { alpha: 0 });
    this.hide(actor);
  }

  private hide(actor: Actor) {
    actor.body.setVisible(false);
    actor.shadow.setVisible(false);
  }

  // ── Words ────────────────────────────────────────────────────────────────

  /** Types a line out. Resolves when the last letter is there. */
  private say(text: string): Promise<void> {
    this.keepAlive();
    this.pace(1);
    this.more.setVisible(false);
    this.line.done?.();
    return new Promise((done) => {
      this.line = { text, shown: 0, done };
    });
  }

  /** Leaves a finished line up for a moment, or until a press. */
  private pause(ms = this.timing.holdMs): Promise<void> {
    this.pace(1);
    this.more.setVisible(true);
    return new Promise((resolve) => {
      const go = () => {
        timer.remove();
        this.nudge = null;
        this.more.setVisible(false);
        resolve();
      };
      const timer = this.time.delayedCall(ms, go);
      this.nudge = go;
    });
  }

  private async sayAndPause(text: string) {
    await this.say(text);
    await this.pause();
  }

  /** A press finishes the line being typed, moves on from a finished one, or rushes the movement in between. */
  private hurry() {
    if (this.line.done) this.line.shown = this.line.text.length;
    else if (this.nudge) this.nudge();
    else this.pace(RUSH);
  }

  private pace(speed: number) {
    this.tweens.timeScale = speed;
    this.time.timeScale = speed;
  }

  private type(delta: number) {
    const { line } = this;
    if (!line.done) return;
    line.shown = Math.min(line.text.length, line.shown + (delta / 1000) * this.textSpeed);
    this.message.setText(line.text.slice(0, Math.floor(line.shown)));
    if (line.shown < line.text.length) return;
    const { done } = line;
    line.done = null;
    done();
  }

  /** If the browser ever stops the scene's clock, the battle still goes on. */
  private keepAlive() {
    if (this.failsafeTimer !== null) window.clearTimeout(this.failsafeTimer);
    this.failsafeTimer = window.setTimeout(() => this.finish(), 45000);
  }

  // ── Motion & effects ─────────────────────────────────────────────────────

  private tween(target: object, duration: number, props: Record<string, unknown>): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.add({ targets: target, duration: Math.max(1, duration), ...props, onComplete: () => resolve() });
    });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(ms, resolve));
  }

  private sfx(kind: SfxKind) {
    audioManager.playSfx(kind);
  }

  /** A move whose pictures are here. Without them the regular one is shown. */
  private ready<T extends OwnMove>(actor: Actor, move: T | null): T | null {
    return move && actor.figure.has(move) ? move : null;
  }

  /** Shows pictures of a move of their own, spread evenly over the time. */
  private playMove(actor: Actor, move: OwnMove, pictures: readonly number[], ms: number) {
    this.moving.forEach((timer) => timer.remove());
    this.moving = pictures.map((n, i) => this.time.delayedCall((i / pictures.length) * ms, () => actor.figure.own(move, n)));
  }

  /** Back to standing ready, with nothing left to play. */
  private settle(actor: Actor) {
    this.moving.forEach((timer) => timer.remove());
    this.moving = [];
    actor.figure.pose('ready');
  }

  private slideIn(actor: Actor) {
    const fromRight = actor.x > 240;
    actor.body.setPosition(actor.x + (fromRight ? 190 : -190), actor.y);
    return this.tween(actor.body, this.timing.introMs, { x: actor.x, ease: 'Cubic.easeOut' });
  }

  /** Arcs through the air from wherever the actor is to (x, y). The shadow stays on the ground. */
  private leap(actor: Actor, x: number, y: number, height: number, ms: number) {
    const from = { x: actor.body.x, y: actor.body.y };
    const progress = { t: 0 };
    return this.tween(progress, ms, {
      t: 1,
      ease: 'Sine.easeIn',
      onUpdate: () => {
        const k = progress.t;
        actor.lift = Math.sin(Math.PI * k) * height;
        actor.body.setPosition(from.x + (x - from.x) * k, from.y + (y - from.y) * k - actor.lift);
      },
    });
  }

  /** Gets to the one they hit, each in their own way. */
  private async reach(mover: Actor, victim: Actor, dir: number, travel: Travel, ms: number, height: number, color: number, room: number) {
    const [x, y] = [victim.x - dir * Math.max(74, room), victim.y + (dir < 0 ? 20 : -14)];
    if (travel === 'leap') return this.leap(mover, x, y, height, ms);
    // Dives right at them, nose down.
    if (travel === 'swoop') return this.fly(mover, { x: victim.x - dir * Math.max(34, room), y, lift: 6, tilt: dir * 20 }, ms, 'Quad.easeIn');
    if (travel === 'stay') {
      await Promise.all([this.tween(mover.body, ms, { x: mover.x + dir * 18, y: mover.y, ease: 'Quad.easeIn' }), this.lash(mover, victim, dir, ms, color)]);
      return;
    }
    // Along the ground with quick steps, or drifting over in slow waves.
    const [steps, high] = travel === 'charge' ? [4, 5] : [2, 9];
    await this.fly(mover, { x, y, lift: 0 }, ms, travel === 'charge' ? 'Quad.easeIn' : 'Sine.easeInOut', (k) => Math.abs(Math.sin(k * Math.PI * steps)) * high);
  }

  /** Moves through the air from wherever they are. `lift` is how far above the ground, where the shadow stays. */
  private fly(actor: Actor, to: { x: number; y: number; lift: number; tilt?: number }, ms: number, ease: string, bounce: (k: number) => number = () => 0) {
    const from = { x: actor.body.x, y: actor.body.y + actor.lift, lift: actor.lift, tilt: actor.body.angle };
    const progress = { t: 0 };
    const mix = (a: number, b: number) => a + (b - a) * progress.t;
    return this.tween(progress, ms, {
      t: 1,
      ease,
      onUpdate: () => {
        actor.lift = mix(from.lift, to.lift) + bounce(progress.t);
        actor.body.setPosition(mix(from.x, to.x), mix(from.y, to.y) - actor.lift).setAngle(mix(from.tilt, to.tilt ?? 0));
      },
    });
  }

  /** Something long shoots out from where they stand, and snaps back. */
  private async lash(from: Actor, to: Actor, dir: number, ms: number, color: number) {
    const g = this.add.graphics();
    const [ax, ay, bx, by] = [from.x + dir * 40, from.y - 6, to.x - dir * 14, to.y - 8];
    const progress = { t: 0 };
    const draw = () => {
      g.clear();
      const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(ax, ay), new Phaser.Math.Vector2((ax + bx) / 2, Math.min(ay, by) - 34), new Phaser.Math.Vector2(bx, by));
      const points = Array.from({ length: 17 }, (_, i) => curve.getPoint((i / 16) * progress.t));
      g.lineStyle(7, color, 0.8).strokePoints(points);
      g.lineStyle(2, 0xffffff, 1).strokePoints(points);
    };
    await this.wait(ms * 0.45);
    await this.tween(progress, ms * 0.55, { t: 1, ease: 'Quad.easeIn', onUpdate: draw });
    void this.tween(progress, 200, { t: 0, onUpdate: draw }).then(() => g.destroy());
  }

  private async projectile(from: Actor, to: Actor, kind: string, ms: number) {
    const spear = from.figure.thrown();
    if (spear) {
      // It leaves the hand when the arm comes forward, and flies in a low curve, point first.
      spear.setVisible(false).setDepth(FRONT);
      await this.wait(ms * 0.3);
      const [ax, ay, bx, by] = [from.x + Math.sign(to.x - from.x) * 40, from.y - 24, to.x, to.y - 10];
      const path = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(ax, ay), new Phaser.Math.Vector2((ax + bx) / 2, Math.min(ay, by) - 30), new Phaser.Math.Vector2(bx, by));
      const at = { t: 0 };
      const move = () => {
        const [p, way] = [path.getPoint(at.t), path.getTangent(at.t)];
        spear.setPosition(p.x, p.y).setRotation(Math.atan2(way.y, way.x)).setScale(Phaser.Math.Linear(from.body.scaleY, to.body.scaleY, at.t));
      };
      move();
      spear.setVisible(true);
      await this.tween(at, ms * 0.8, { t: 1, ease: 'Linear', onUpdate: move });
      spear.destroy();
      return;
    }
    const bolt = missileOf(this, kind).setPosition(from.x, from.y - 10).setRotation(Math.atan2(to.y - from.y, to.x - from.x));
    await this.tween(bolt, ms, { x: to.x, y: to.y - 10, ease: 'Linear' });
    bolt.destroy();
  }

  private hitMark(at: Actor, color: number, dir: number, kind: HitLook) {
    const g = this.add.graphics().setPosition(at.x, at.y - 10);
    for (const [wide, tint, alpha] of [[9, color, 0.9], [3, 0xffffff, 1]] as const) {
      g.lineStyle(wide, tint, alpha);
      for (const line of HIT_LINES[kind]) g.strokePoints(line.map(([x, y]) => new Phaser.Math.Vector2(x * dir, y)));
    }
    void this.tween(g, 240, { alpha: 0, scale: 1.4 }).then(() => g.destroy());
  }

  private async gather(at: Actor, to: { x: number; y: number }, color: number, ms: number) {
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 4;
      const spark = this.add.rectangle(at.x + Math.cos(angle) * 72, at.y - 14 + Math.sin(angle) * 52, 5, 5, color);
      this.tweens.add({
        targets: spark,
        x: to.x,
        y: to.y,
        scale: 0.3,
        delay: (i / 18) * ms * 0.6,
        duration: Math.max(1, ms * 0.4),
        onComplete: () => spark.destroy(),
      });
    }
    await this.wait(ms);
  }

  private async raiseItem(at: Actor, ms: number) {
    const herb = this.add.graphics().setPosition(at.x, at.y - 30);
    herb.fillStyle(0x2f7d3d, 1);
    herb.fillRect(-2, -2, 4, 16);
    herb.fillStyle(0x6fdc7a, 1);
    herb.fillEllipse(-8, -2, 14, 8);
    herb.fillEllipse(8, -6, 14, 8);
    herb.fillEllipse(0, -12, 8, 14);
    await this.tween(herb, ms * 0.7, { y: at.y - 74, scale: 1.6, ease: 'Back.easeOut' });
    await this.wait(ms * 0.3);
    herb.destroy();
  }

  private burst(at: Actor, color: number, ms: number, sharp: boolean) {
    for (let i = 0; i < 24; i++) {
      const x = at.x + Phaser.Math.Between(-34, 34);
      const y = at.y + Phaser.Math.Between(-36, 30);
      // Damage rains shards down; support effects float up.
      const bit = this.add.rectangle(x, y - (sharp ? 46 : 0), sharp ? 3 : 5, sharp ? 12 : 5, color).setAlpha(0);
      this.tweens.add({
        targets: bit,
        y: sharp ? y : y - 44,
        alpha: { from: 1, to: 0.1 },
        delay: (i / 24) * ms * 0.5,
        duration: Math.max(1, ms * 0.45),
        onComplete: () => bit.destroy(),
      });
    }
  }

  private floatText(at: Actor, label: string, color: string, ms: number) {
    const text = this.add
      .text(at.x, Math.max(68, at.y - 52), label, {
        ...SHARP_TEXT,
        fontSize: '18px',
        fontStyle: 'bold',
        color,
        stroke: '#0b1020',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(5);
    void this.tween(text, ms, { y: text.y - 10, ease: 'Sine.easeOut' }).then(() => text.destroy());
  }

  /** Fades to black, then hands back to the map, which fades in again. */
  private leave() {
    if (this.leaving || this.finished) return;
    this.leaving = true;
    this.cameras.main.once('camerafadeoutcomplete', () => this.finish());
    this.cameras.main.fadeOut(FADE_MS, 0, 0, 0);
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;

    if (this.failsafeTimer !== null) {
      window.clearTimeout(this.failsafeTimer);
      this.failsafeTimer = null;
    }

    const cb = this.onCompleteCb;
    this.tweens.killAll();
    this.time.removeAllEvents();
    // Stop this overlay scene FIRST so it can never remain frozen on screen
    this.scene.stop('BattleCutsceneScene');

    window.setTimeout(() => {
      try {
        cb();
      } catch {
        // Ignore if parent scene was torn down by StrictMode/unmount
      }
    }, 16);
  }

  // ── Drawing ──────────────────────────────────────────────────────────────

  private drawBackground() {
    const own = placePicture(this.place);
    if (own && this.textures.exists(assetKey(own))) {
      const img = this.add.image(240, 135, assetKey(own));
      // Fills the screen whatever its shape is.
      img.setScale(Math.max(480 / img.width, 270 / img.height));
      return;
    }
    const { tile, around, rock } = this.place ?? { tile: undefined, around: 'open' as const, rock: undefined };
    const key = `fight_${tile?.id}_${tile?.assetId}_${around}_${rock?.id}_${Object.values(tile?.palette ?? {}).join()}`;
    if (!this.textures.exists(key)) {
      const ground = tile?.assetId ? this.textures.get(assetKey(tile.assetId)).getSourceImage() as HTMLImageElement : undefined;
      const { w, h } = BACKDROP;
      const made = this.textures.createCanvas(key, w, h)!;
      made.context.drawImage(drawBackdrop({ tile, around, rock }, tile?.assetId && this.textures.exists(assetKey(tile.assetId)) ? ground : undefined), 0, 0);
      made.refresh();
    }
    this.add.image(240, 135, key);
  }

  private createStatusBox(x: number, nameColor: string): StatusBox {
    // Whoever has magic gets a second bar for it, in a taller box.
    const [low, tall] = [this.drawRetroBox(x, 8, 174, 38), this.drawRetroBox(x, 8, 174, 50)];
    const words = (dx: number, y: number, color: string) => this.add.text(x + dx, y, '', { ...SHARP_TEXT, fontSize: '10px', color });
    const name = words(15, 12, nameColor);
    const bar = this.add.graphics();
    const rows = [25, 37].map((y, i) => ({ y, label: words(12, y, '#ffffff').setText(['HP', 'MP'][i]), count: words(162, y, '#ffffff').setOrigin(1, 0) }));
    const state = { hp: 0, maxHp: 1, mp: 0, maxMp: 0 };
    const line = (row: number, now: number, max: number, full: number, empty: number) => {
      const y = rows[row].y + 4;
      bar.fillStyle(0x08122b, 1).fillRoundedRect(x + 30, y - 1, 88, 7, 3);
      bar.fillStyle(empty, 1).fillRoundedRect(x + 31, y, 86, 5, 2);
      const left = Math.round(Phaser.Math.Clamp(now / max, 0, 1) * 86);
      if (left > 0) bar.fillStyle(full, 1).fillRoundedRect(x + 31, y, left, 5, Math.min(2, left / 2));
      rows[row].count.setText(`${Math.round(now)}/${max}`);
    };
    const paint = () => {
      bar.clear();
      line(0, state.hp, state.maxHp, HEALTH.left, HEALTH.lost);
      if (state.maxMp) line(1, state.mp, state.maxMp, 0x62b6ff, 0x24365f);
    };
    const parts = [low, tall, name, bar, ...rows.flatMap((r) => [r.label, r.count])];
    parts.forEach((o) => o.setVisible(false).setDepth(BOXES));
    const slide = (to: { hp?: number; mp?: number }, ms: number) => {
      this.tweens.add({ targets: state, ...to, duration: Math.max(1, ms), onUpdate: paint, onComplete: paint });
    };
    return {
      show: (unit, hp, mp) => {
        parts.forEach((o) => o.setVisible(Boolean(unit)));
        if (!unit) return;
        name.setText(`${unit.name}  LV.${unit.level}`);
        Object.assign(state, { hp: hp ?? unit.hp, maxHp: unit.maxHp, mp: mp ?? unit.mp ?? 0, maxMp: unit.maxMp ?? 0 });
        const magic = state.maxMp > 0;
        low.setVisible(!magic);
        tall.setVisible(magic);
        rows[1].label.setVisible(magic);
        rows[1].count.setVisible(magic);
        paint();
      },
      setHp: (hp, ms) => slide({ hp }, ms),
      setMp: (mp, ms) => slide({ mp }, ms),
    };
  }

  private drawRetroBox(x: number, y: number, w: number, h: number) {
    const g = this.add.graphics();
    // A raised golden edge: light from the upper left, dark at the lower right.
    g.fillStyle(0x05091a, 0.6).fillRoundedRect(x + 2, y + 2, w, h, 7);
    g.fillStyle(0x2b1a06, 1).fillRoundedRect(x, y, w, h, 7);
    g.fillStyle(0xfbe7a4, 1).fillRoundedRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, 6.5);
    g.fillStyle(0x94631c, 1).fillRoundedRect(x + 1.5, y + 1.5, w - 2.25, h - 2.25, 6);
    g.fillStyle(0xdba940, 1).fillRoundedRect(x + 1.5, y + 1.5, w - 3, h - 3, 5.5);
    g.fillStyle(0x4a2f0a, 1).fillRoundedRect(x + 3, y + 3, w - 6, h - 6, 4.5);
    g.fillStyle(0x162d6b, 1).fillRoundedRect(x + 3.75, y + 3.75, w - 7.5, h - 7.5, 4);
    // A small round hollow cut into the gold in each corner.
    for (const cx of [x + 6.75, x + w - 6.75]) for (const cy of [y + 6.75, y + h - 6.75]) {
      g.fillStyle(0x2b1a06, 1).fillCircle(cx, cy, 3);
      g.fillStyle(0xdba940, 1).fillCircle(cx, cy, 2.5);
      g.fillStyle(0xfff0b8, 1).fillCircle(cx + 0.25, cy + 0.25, 1.6);
      g.fillStyle(0x1a0f03, 1).fillCircle(cx, cy, 1.4);
    }
    return g;
  }

  private createActor(unit: CutsceneUnit, isPlayer: boolean): Actor {
    const spot = isPlayer ? HERO_SPOT : ENEMY_SPOT;
    const shadow = this.add.ellipse(0, 0, unit.look.mounted ? 104 : 72, 14, 0x05091a, 0.4);
    const figure = new BattleFigure(this, unit.look, unit.weapon, unit.turned ? !isPlayer : isPlayer, spot.x, spot.y);
    if (unit.turned) figure.turn();
    figure.body.setScale(spot.scale);
    const [back, front] = [this.add.graphics(), this.add.graphics()];
    figure.body.addAt(back, 0).add(front);
    const actor: Actor = { figure, body: figure.body, shadow, lift: 0, guard: { wards: unit.wards ?? [], back, front, clear: 1 }, ...spot };
    this.actors.push(actor);
    return actor;
  }
}
