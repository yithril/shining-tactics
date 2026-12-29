import Phaser from 'phaser';
import { BACK, FAR, glow, many } from './spellFx';

/** Light that falls on people and places, and the shimmer of hot air. Needs WebGL; without it everything still works, only plainer. */
const [WIDE, HIGH] = [480, 270];

/** Lights whoever wears it from where the light is, with a bright edge on the side that faces it. */
const LIT = `
#define SHADER_NAME LIT
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uFrom;
uniform vec3 uColor;
uniform float uPower;
uniform float uShade;
varying vec2 outTexCoord;
void main() {
  vec4 here = texture2D(uMainSampler, outTexCoord);
  if (here.a < 0.02) { gl_FragColor = here; return; }
  vec2 size = vec2(${WIDE}.0, ${HIGH}.0);
  vec2 spot = vec2(outTexCoord.x, 1.0 - outTexCoord.y) * size;
  vec2 away = uFrom - spot;
  float far = length(away);
  float near = 1.0 / (1.0 + far * far / 3600.0);
  vec2 way = away / max(far, 1.0) * 1.5 / size;
  way.y = -way.y;
  // Nothing beside it on the side of the light: this is an edge.
  float edge = here.a - texture2D(uMainSampler, outTexCoord + way).a;
  vec3 rgb = here.rgb * mix(1.0, 1.0 - uShade, uPower);
  rgb += here.rgb * uColor * near * uPower * 1.15;
  rgb += uColor * clamp(edge, 0.0, 1.0) * near * uPower * 0.95;
  gl_FragColor = vec4(min(rgb, vec3(here.a)), here.a);
}`;
/** Hot air: what is behind it wavers, more the nearer it is to the fire. */
const HEAT = `
#define SHADER_NAME HEAT
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uFrom;
uniform vec2 uReach;
uniform float uPower;
uniform float uTime;
varying vec2 outTexCoord;
void main() {
  vec2 size = vec2(${WIDE}.0, ${HIGH}.0);
  vec2 spot = vec2(outTexCoord.x, 1.0 - outTexCoord.y) * size;
  vec2 off = (spot - uFrom) / uReach;
  float near = clamp(1.0 - dot(off, off), 0.0, 1.0) * uPower;
  float wave = sin(spot.y * 0.42 + uTime * 9.0) + 0.6 * sin(spot.y * 0.19 + spot.x * 0.11 + uTime * 6.0);
  gl_FragColor = texture2D(uMainSampler, outTexCoord + vec2(wave * 1.5 * near, cos(spot.x * 0.3 + uTime * 7.0) * 0.8 * near) / size);
}`;

interface Knobs { x: number; y: number; power: number }
class Lit extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  knobs: Knobs = { x: 0, y: 0, power: 0 };
  color = [1, 0.5, 0.15];
  shade = 0;
  constructor(game: Phaser.Game) { super({ game, name: 'Lit', fragShader: LIT }); }
  onPreRender() { this.set2f('uFrom', this.knobs.x, this.knobs.y).set3f('uColor', this.color[0], this.color[1], this.color[2]).set1f('uPower', this.knobs.power).set1f('uShade', this.shade); }
}
class Heat extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  knobs: Knobs = { x: 0, y: 0, power: 0 };
  reach = [90, 110];
  clock = 0;
  constructor(game: Phaser.Game) { super({ game, name: 'Heat', fragShader: HEAT }); }
  onPreRender() { this.set2f('uFrom', this.knobs.x, this.knobs.y).set2f('uReach', this.reach[0], this.reach[1]).set1f('uPower', this.knobs.power).set1f('uTime', this.clock); }
}

type Wearer = Phaser.GameObjects.Container | Phaser.GameObjects.Image;
function wear<T>(scene: Phaser.Scene, name: string, kind: new (game: Phaser.Game) => T, who: Wearer): T | null {
  const pipes = (scene.renderer as Phaser.Renderer.WebGL.WebGLRenderer).pipelines;
  if (!pipes) return null;
  if (!pipes.postPipelineClasses.has(name)) pipes.addPostPipeline(name, kind as never);
  who.setPostPipeline(name);
  const worn = who.getPostPipeline(name);
  return (Array.isArray(worn) ? worn.at(-1) : worn) as T | null;
}

export interface Lamp { x: number; y: number; /** 0 is out, 1 is bright. */ power: number }
/**
 * A light in the scene for `ms`: it falls on people and on the ground, and flickers if it burns.
 * `power` tells how bright it is from start (0) to end (1), and the lamp may be moved while it lasts.
 */
export function lamp(scene: Phaser.Scene, people: readonly Phaser.GameObjects.Container[], how: { x: number; y: number; ground: number; color: number; ms: number; reach: number; shade?: number; flicker?: number; power: (t: number) => number; /** Goes where this goes. */ with?: Phaser.GameObjects.GameObject & { x: number; y: number } }): Lamp {
  const it: Lamp = { x: how.x, y: how.y, power: 0 };
  const { r, g, b } = Phaser.Display.Color.IntegerToRGB(how.color);
  const lit = people.flatMap((p) => { const l = wear(scene, 'Lit', Lit, p); if (!l) return []; l.color = [r / 255, g / 255, b / 255]; l.shade = how.shade ?? 0; return [{ who: p, l }]; });
  const pool = glow(scene, 60, how.color, 0).setDepth(BACK);
  const air = glow(scene, how.reach, how.color, 0).setDepth(BACK);
  const clock = { t: 0 };
  const beat = many(3, () => Math.random() * 6);
  scene.tweens.add({ targets: clock, t: 1, duration: Math.max(1, how.ms), onUpdate: () => {
    const s = (clock.t * how.ms) / 1000;
    const wild = 1 - (how.flicker ?? 0) * (0.5 + 0.22 * Math.sin(s * 31 + beat[0]) + 0.18 * Math.sin(s * 47 + beat[1]) + 0.1 * Math.sin(s * 83 + beat[2]));
    it.power = Math.max(0, how.power(clock.t) * wild);
    if (how.with?.scene) { it.x = how.with.x; it.y = how.with.y; }
    for (const { l } of lit) l.knobs = { x: it.x, y: it.y, power: it.power };
    pool.setPosition(it.x, how.ground).setDisplaySize(how.reach * 2.6, how.reach * 0.62).setAlpha(it.power * 0.75);
    air.setPosition(it.x, it.y).setAlpha(it.power * 0.42);
  }, onComplete: () => { for (const { who, l } of lit) if (who.scene) who.removePostPipeline(l); pool.destroy(); air.destroy(); it.power = 0; } });
  return it;
}

/** Makes the place behind everyone waver above a fire. */
export function heat(scene: Phaser.Scene, at: { x: number; y: number }, reach: [number, number], ms: number, strength = 1) {
  const place = scene.children.list.find((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image && o.depth === FAR);
  const h = place && wear(scene, 'Heat', Heat, place);
  if (!place || !h) return;
  h.reach = reach;
  const clock = { t: 0 };
  scene.tweens.add({ targets: clock, t: 1, duration: Math.max(1, ms), onUpdate: () => { h.clock = (clock.t * ms) / 1000; h.knobs = { ...at, power: strength * Math.min(1, clock.t * 6, (1 - clock.t) * 4) }; }, onComplete: () => { if (place.scene) place.removePostPipeline(h); } });
}

/** Everything stops for a moment as a blow lands, so that it is felt. */
export function hitStop(scene: Phaser.Scene, ms: number) {
  const [was, wasTime] = [scene.tweens.timeScale, scene.time.timeScale];
  // Someone who is hurrying through is not held up.
  if (was > 1) return;
  scene.tweens.timeScale = scene.time.timeScale = 0.04;
  let left = ms;
  const step = (_t: number, delta: number) => {
    left -= delta;
    if (left > 0 && scene.tweens.timeScale < 1) return;
    scene.events.off('update', step);
    if (scene.tweens.timeScale < 1) { scene.tweens.timeScale = was; scene.time.timeScale = wasTime; }
  };
  scene.events.on('update', step);
}

