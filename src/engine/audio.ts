import { Howl, Howler } from 'howler';
import { resolveAssetUrl } from './publish';
import { soundFiles } from './sounds';
import type { AudioTrack, BattleMusicMode } from '../schemas/gameSchemas';

/**
 * Pure battle music selector.
 * Priority: Per-map bgmTrackId override > Boss override > Battle pool rule.
 */
export function selectBattleTrack(
  tracks: readonly AudioTrack[],
  opts: {
    mapBgmTrackId?: string;
    hasBoss: boolean;
    battleIndex: number;
    mode: BattleMusicMode;
    rng?: () => number;
  },
): AudioTrack | null {
  if (opts.mapBgmTrackId) {
    const explicit = tracks.find((t) => t.id === opts.mapBgmTrackId);
    if (explicit) return explicit;
  }

  if (opts.mode === 'boss_override' && opts.hasBoss) {
    const boss = tracks.find((t) => t.role === 'battle_boss');
    if (boss) return boss;
  }

  const pool = tracks.filter((t) => t.role === 'battle_default' || t.role === 'battle_variant');
  if (pool.length === 0) return null;

  if (opts.mode === 'single') {
    return pool.find((t) => t.role === 'battle_default') ?? pool[0];
  }

  if (opts.mode === 'rotate') {
    return pool[Math.abs(opts.battleIndex) % pool.length];
  }

  // 'random' or non-boss 'boss_override': weighted random pick
  const totalWeight = pool.reduce((sum, t) => sum + Math.max(1, t.weight), 0);
  const roll = (opts.rng ?? Math.random)() * totalWeight;
  let acc = 0;
  for (const t of pool) {
    acc += Math.max(1, t.weight);
    if (roll < acc) return t;
  }
  return pool[pool.length - 1];
}

export type SfxKind =
  | 'ui_move'
  | 'feel_start'
  | 'feel_wonder'
  | 'feel_drop'
  | 'feel_shiver'
  | 'feel_glad'
  | 'feel_angry'
  | 'feel_sigh'
  | 'ui_confirm'
  | 'cursor_lock'
  | 'recruit_fanfare'
  | 'promote_fanfare'
  | 'coin'
  | 'forge_clang'
  | 'crate_push'
  | 'switch_click'
  | 'portal'
  | 'ui_cancel'
  | 'ui_error'
  | 'step'
  | 'windup'
  | 'swing'
  | 'arrow'
  | 'gunshot'
  | 'claw'
  | 'bite'
  | 'steal'
  | 'hit'
  | 'crit'
  | 'miss'
  | 'ko'
  | 'spin'
  | 'burst'
  | 'cast'
  | 'ice'
  | 'fire'
  | 'earth'
  | 'holy'
  | 'fairy'
  | 'snap'
  | 'lightning'
  | 'item'
  | 'victory'
  | 'defeat'
  | 'charge_fire'
  | 'charge_ice'
  | 'charge_lightning'
  | 'charge_shadow'
  | 'spell_fly'
  | 'fire_big'
  | 'fire_sizzle'
  | 'fire_swirl'
  | 'fire_whoosh'
  | 'fire_dive'
  | 'fire_boom'
  | 'burning'
  | 'burning_long'
  | 'phoenix'
  | 'ice_big'
  | 'lightning_big'
  | 'shadow'
  | 'shadow_big'
  | 'poison'
  | 'boon'
  | 'boon_big'
  | 'ward'
  | 'hex'
  | 'hex_big'
  | 'lullaby'
  | 'wings'
  | 'doom_dark'
  | 'doom_crack'
  | 'doom_eye'
  | 'doom_heart'
  | 'doom_hands'
  | 'doom_shriek'
  | 'doom_eerie'
  | 'doom_wail'
  | 'doom_laugh'
  | 'doom_imps'
  | 'doom_draw'
  | 'doom_blast';

/** Which simple tone stands in for a sound whose file has not arrived. */
const SOUNDS_LIKE: Partial<Record<SfxKind, SfxKind>> = {
  feel_start: 'ui_confirm', feel_wonder: 'ui_move', feel_drop: 'ui_cancel', feel_shiver: 'miss', feel_glad: 'fairy', feel_angry: 'ui_error', feel_sigh: 'ui_cancel',
  gunshot: 'burst', charge_fire: 'cast', charge_ice: 'cast', charge_lightning: 'cast', charge_shadow: 'cast', spell_fly: 'swing', wings: 'swing',
  fire_sizzle: 'cast', fire_swirl: 'cast', fire_whoosh: 'swing', fire_dive: 'swing', fire_boom: 'fire', burning: 'step', burning_long: 'step', phoenix: 'fairy',
  fire_big: 'fire', ice_big: 'ice', lightning_big: 'lightning', shadow: 'burst', shadow_big: 'burst', poison: 'cast', boon: 'holy', boon_big: 'holy', ward: 'holy', hex: 'cast', hex_big: 'burst', lullaby: 'fairy',
  doom_eerie: 'cast', doom_wail: 'cast', doom_laugh: 'ko', doom_imps: 'miss', doom_dark: 'ko', doom_crack: 'earth', doom_eye: 'crit', doom_heart: 'step', doom_hands: 'earth', doom_shriek: 'cast', doom_draw: 'cast', doom_blast: 'burst',
};

export interface BgmTrackConfig {
  src: string;
  loopStartMs: number;
  loopEndMs: number;
  volume?: number;
}

/**
 * Wraps Howler for seamless loopStart/loopEnd BGM playback and SFX hooks.
 * Falls back to lightweight WebAudio retro tones until final Suno/CC0 files drop in.
 */
export class GameAudioManager {
  private bgmRegistry = new Map<string, Howl>();
  private sfxRegistry = new Map<SfxKind, { file: string; howl: Howl }>();
  private activeBgmId: string | null = null;
  private activeBgmHowl: Howl | null = null;
  private activeTrackId: string | null = null;
  private activeTrackName: string | null = null;
  private overlayHowl: Howl | null = null;
  private muted = false;

  private limited = false;

  private createTrackHowl(track: AudioTrack, volume: number): Howl {
    const src = resolveAssetUrl(track.file);
    if (track.loopEndMs > track.loopStartMs) {
      const durationMs = Math.max(250, track.loopEndMs - track.loopStartMs);
      return new Howl({
        src: [src],
        volume,
        sprite: {
          loop: [track.loopStartMs, durationMs, true],
        },
      });
    }

    const startSec = track.loopStartMs > 0 ? track.loopStartMs / 1000 : 0;
    let needsStartSeek = startSec > 0;
    const howl = new Howl({
      src: [src],
      volume,
      loop: startSec === 0,
      onplay: () => {
        if (needsStartSeek) {
          needsStartSeek = false;
          howl.seek(startSec);
        }
      },
      onend: () => {
        if (startSec > 0) {
          howl.seek(startSec);
          howl.play();
        }
      },
    });
    return howl;
  }

  playTrack(track: AudioTrack | null, isOverlay = false): void {
    if (typeof window === 'undefined') return;
    if (!track) {
      if (isOverlay) this.stopOverlayBgm();
      else this.stopBgm();
      return;
    }

    const usesSprite = track.loopEndMs > track.loopStartMs;

    if (isOverlay) {
      if (this.activeBgmHowl?.playing()) {
        this.activeBgmHowl.pause();
      }
      if (this.overlayHowl) {
        this.overlayHowl.stop();
        this.overlayHowl.unload();
        this.overlayHowl = null;
      }
      const overlay = this.createTrackHowl(track, 0.56);
      this.overlayHowl = overlay;
      overlay.play(usesSprite ? 'loop' : undefined);
      return;
    }

    if (this.activeTrackId === track.id && this.activeBgmHowl) {
      if (this.overlayHowl) {
        this.overlayHowl.stop();
        this.overlayHowl.unload();
        this.overlayHowl = null;
      }
      if (!this.activeBgmHowl.playing()) {
        this.activeBgmHowl.play();
      }
      return;
    }

    this.stopBgm();
    const howl = this.createTrackHowl(track, 0.48);
    this.activeBgmHowl = howl;
    this.activeTrackId = track.id;
    this.activeTrackName = track.name;
    howl.play(usesSprite ? 'loop' : undefined);
  }

  stopOverlayBgm(): void {
    if (!this.overlayHowl) return;
    this.overlayHowl.stop();
    this.overlayHowl.unload();
    this.overlayHowl = null;
    if (this.activeBgmHowl && !this.activeBgmHowl.playing()) {
      this.activeBgmHowl.play();
    }
  }

  getActiveTrackName(): string | null {
    return this.activeTrackName;
  }

  registerBgm(id: string, cfg: BgmTrackConfig): void {
    const durationMs = Math.max(250, cfg.loopEndMs - cfg.loopStartMs);
    const howl = new Howl({
      src: [cfg.src],
      volume: cfg.volume ?? 0.5,
      sprite: {
        loop: [cfg.loopStartMs, durationMs, true],
      },
    });
    this.bgmRegistry.set(id, howl);
  }

  playBgm(id: string): void {
    if (this.activeBgmId === id) return;
    this.stopBgm();
    const track = this.bgmRegistry.get(id);
    if (!track) return;
    track.play('loop');
    this.activeBgmId = id;
  }

  stopBgm(): void {
    if (this.overlayHowl) {
      this.overlayHowl.stop();
      this.overlayHowl.unload();
      this.overlayHowl = null;
    }
    if (this.activeBgmHowl) {
      this.activeBgmHowl.stop();
      this.activeBgmHowl.unload();
      this.activeBgmHowl = null;
      this.activeTrackId = null;
      this.activeTrackName = null;
    }
    if (!this.activeBgmId) return;
    this.bgmRegistry.get(this.activeBgmId)?.stop();
    this.activeBgmId = null;
  }

  /** Many sounds at once add up. This holds the loudest moments down, so they never crackle or blare. */
  private keepFromBlaring(): void {
    Howler.volume();
    const ctx = Howler.ctx as AudioContext | null | undefined;
    if (this.limited || !ctx || !Howler.masterGain) return;
    this.limited = true;
    const limit = new DynamicsCompressorNode(ctx, { threshold: -5, knee: 3, ratio: 20, attack: 0.002, release: 0.15 });
    // The browser makes everything louder again after holding it down; this takes that back.
    const level = new GainNode(ctx, { gain: 0.72 });
    Howler.masterGain.disconnect();
    Howler.masterGain.connect(limit).connect(level).connect(ctx.destination);
  }

  /** Gets every sound ready: the ones chosen in the Workbench, or the starter ones. */
  useSounds(own?: Readonly<Record<string, string>>): void {
    if (typeof window === 'undefined') return;
    this.keepFromBlaring();
    const files = soundFiles(own);
    for (const [kind, { howl }] of this.sfxRegistry) {
      if (files.some((f) => f.kind === kind)) continue;
      howl.unload();
      this.sfxRegistry.delete(kind);
    }
    for (const { kind, file } of files) {
      const before = this.sfxRegistry.get(kind);
      if (before?.file === file) continue;
      before?.howl.unload();
      // A file that can't be played leaves the simple tone in its place.
      const howl = new Howl({ src: [resolveAssetUrl(file)], volume: 0.6, onloaderror: () => { if (this.sfxRegistry.get(kind)?.howl === howl) this.sfxRegistry.delete(kind); } });
      this.sfxRegistry.set(kind, { file, howl });
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    Howler.mute(muted);
  }

  isMuted(): boolean {
    return this.muted;
  }

  playSfx(kind: SfxKind): void {
    if (this.muted || typeof window === 'undefined') return;
    const registered = this.sfxRegistry.get(kind);
    // Until its file has arrived, the simple tone is better than a late sound.
    if (registered?.howl.state() === 'loaded') {
      registered.howl.play();
      return;
    }
    this.playRetroTone(SOUNDS_LIKE[kind] ?? kind);
  }

  private playRetroTone(kind: SfxKind): void {
    // Reading the volume makes Howler create its audio context if no track has been loaded yet.
    Howler.volume();
    const ctx = Howler.ctx as AudioContext | null | undefined;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const now = ctx.currentTime;
    const schedule = (
      freq: number,
      startOffset: number,
      dur: number,
      type: OscillatorType = 'square',
      gainVal = 0.055,
    ) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(gainVal, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur);
      } catch {
        // Ignore audio context edge errors in headless/restricted browsers
      }
    };

    /** A burst of filtered noise; the filter sweeps from `from` to `to` Hz. */
    const noise = (startOffset: number, dur: number, from: number, to: number, gainVal = 0.12) => {
      try {
        const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        src.buffer = buffer;
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(from, now + startOffset);
        filter.frequency.exponentialRampToValueAtTime(to, now + startOffset + dur);
        gain.gain.setValueAtTime(gainVal, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(now + startOffset);
      } catch {
        // Ignore audio context edge errors in headless/restricted browsers
      }
    };
    const notes = (freqs: number[], gap: number, dur: number, type: OscillatorType = 'square', gainVal = 0.05) =>
      freqs.forEach((f, i) => schedule(f, i * gap, dur, type, gainVal));

    switch (kind) {
      case 'ui_cancel':
        notes([440, 300], 0.05, 0.06, 'square', 0.035);
        break;
      case 'ui_error':
        notes([180, 150], 0.09, 0.09, 'sawtooth', 0.05);
        break;
      case 'step':
        noise(0, 0.05, 700, 250, 0.07);
        break;
      case 'windup':
        notes([196, 247, 294], 0.06, 0.09, 'triangle', 0.05);
        break;
      case 'swing':
      case 'arrow':
      case 'claw':
      case 'bite':
      case 'steal':
        noise(0, 0.18, 600, 3200, 0.14);
        break;
      case 'hit':
        noise(0, 0.12, 1800, 200, 0.22);
        schedule(110, 0, 0.14, 'triangle', 0.12);
        break;
      case 'crit':
        noise(0, 0.22, 3000, 150, 0.28);
        schedule(82, 0, 0.3, 'triangle', 0.14);
        notes([1568, 2093], 0.05, 0.12, 'square', 0.045);
        break;
      case 'miss':
        noise(0, 0.22, 2600, 900, 0.07);
        break;
      case 'ko':
        notes([392, 311, 247, 165], 0.09, 0.16, 'square', 0.05);
        break;
      case 'spin':
        // One whirl, played once per turn, so it quickens along with the spinning.
        notes([622, 784, 988, 784], 0.035, 0.05, 'square', 0.04);
        noise(0, 0.14, 900, 2600, 0.06);
        break;
      case 'burst':
        noise(0, 0.09, 4200, 1200, 0.24);
        noise(0.03, 0.5, 900, 70, 0.32);
        schedule(74, 0, 0.4, 'triangle', 0.16);
        break;
      case 'cast':
        notes([330, 440, 554, 659, 880], 0.08, 0.14, 'triangle', 0.05);
        break;
      case 'ice':
        notes([2093, 1568, 2637, 1760], 0.05, 0.18, 'triangle', 0.05);
        noise(0.05, 0.3, 5000, 2500, 0.05);
        break;
      case 'fire':
        noise(0, 0.5, 300, 1400, 0.2);
        break;
      case 'earth':
        noise(0, 0.45, 250, 60, 0.3);
        schedule(65, 0, 0.45, 'triangle', 0.14);
        break;
      case 'holy':
        notes([523, 659, 784, 1047], 0.07, 0.3, 'triangle', 0.055);
        break;
      case 'fairy':
        // Air rushing closer and past, with tiny bells falling behind it.
        noise(0, 0.42, 380, 2400, 0.1);
        noise(0.3, 0.5, 2400, 520, 0.13);
        [2637, 3136, 2093, 2794, 3520, 2349, 3136].forEach((f, i) => schedule(f, 0.12 + i * 0.085, 0.24, 'sine', 0.026));
        break;
      case 'snap':
        noise(0, 0.03, 2600, 1400, 0.3);
        break;
      case 'lightning':
        noise(0, 0.08, 4000, 4000, 0.25);
        noise(0.1, 0.25, 3000, 200, 0.2);
        break;
      case 'item':
        notes([659, 880, 1175], 0.07, 0.1, 'square', 0.04);
        break;
      case 'victory':
        notes([523, 523, 523, 698, 880, 1047], 0.13, 0.22, 'square', 0.055);
        break;
      case 'defeat':
        notes([392, 370, 349, 262], 0.22, 0.36, 'triangle', 0.07);
        break;
      case 'recruit_fanfare':
        // Classic bright Shining Force join arpeggio
        schedule(523.25, 0.0, 0.11, 'square', 0.06);
        schedule(659.25, 0.09, 0.11, 'square', 0.06);
        schedule(783.99, 0.18, 0.12, 'square', 0.065);
        schedule(1046.5, 0.28, 0.34, 'triangle', 0.08);
        break;
      case 'promote_fanfare':
        schedule(392.0, 0.0, 0.1, 'square', 0.06);
        schedule(493.88, 0.09, 0.1, 'square', 0.06);
        schedule(587.33, 0.18, 0.1, 'square', 0.06);
        schedule(783.99, 0.27, 0.12, 'square', 0.065);
        schedule(987.77, 0.38, 0.4, 'triangle', 0.08);
        break;
      case 'coin':
        schedule(987.77, 0.0, 0.07, 'square', 0.05);
        schedule(1318.5, 0.06, 0.14, 'square', 0.05);
        break;
      case 'forge_clang':
        schedule(880, 0.0, 0.09, 'sawtooth', 0.07);
        schedule(440, 0.03, 0.18, 'triangle', 0.07);
        schedule(1174.66, 0.08, 0.2, 'square', 0.045);
        break;
      case 'crate_push':
        schedule(130, 0.0, 0.09, 'triangle', 0.08);
        break;
      case 'switch_click':
        schedule(660, 0.0, 0.06, 'square', 0.05);
        schedule(880, 0.05, 0.09, 'square', 0.05);
        break;
      case 'portal':
        schedule(330, 0.0, 0.08, 'triangle', 0.055);
        schedule(494, 0.06, 0.12, 'triangle', 0.055);
        break;
      case 'ui_move':
        schedule(520, 0.0, 0.04, 'square', 0.03);
        break;
      case 'cursor_lock':
        // The square landing on whoever's turn it is.
        noise(0, 0.02, 5200, 2600, 0.3);
        noise(0.028, 0.035, 2600, 800, 0.26);
        schedule(210, 0.028, 0.05, 'triangle', 0.12);
        break;
      case 'ui_confirm':
        schedule(740, 0.0, 0.06, 'square', 0.04);
        break;
    }
  }
}

export const audioManager = new GameAudioManager();
