import Phaser from 'phaser';
import { boom, embers, flame, ghosts, scorch, smoke, sparks } from './fire';
import { hitStop } from './light';
import { moving, still } from './painted';
import { at2, BACK, crystal, film, FRONT, glow, jag, many, seen, shockwave, since, TURN , type Pen } from './spellFx';

/** The one big idea a spell is remembered by: a firebird, a falling sun, a serpent. */
type Target = { x: number; y: number; scale: number };
const [WIDE, HIGH] = [480, 270];
const WHITE = 0xffffff;
const some = Phaser.Math.FloatBetween;
const FIRE = [0x9c2413, 0xe85a1c, 0xffa03c, 0xffe07a, 0xfffbe0];
const low = (at: Target) => at.y + 56 * at.scale;

/** Fire standing side by side over the whole field. It spreads from whoever was hit. */
export function wallOfFire(scene: Phaser.Scene, at: Target, tall: number, ms: number) {
  for (const [row, base, size, step] of [[0, 190, tall / 88, 46], [1, 214, tall / 190, 38]]) {
    for (let x = row * 18; x < WIDE + 30; x += step) {
      const delay = Math.abs(x - at.x) * 1.5;
      flame(scene, x + some(-6, 6), base + some(-3, 3), { size: size * some(0.78, 1.12), ms: Math.max(500, ms - delay), delay, depth: row ? FRONT : BACK, kind: Math.random() < 0.4 ? 'tongue' : 'flames' });
    }
  }
  embers(scene, WIDE / 2, 200, WIDE / 2, 60, ms, 180);
  for (let i = 0; i < 9; i++) smoke(scene, some(0, WIDE), 120, { size: some(0.9, 1.4), ms: ms * 0.7, delay: ms * some(0.2, 0.45), rise: 80, alpha: 0.45 });
}

/** A small sun comes down on someone. */
export function fallingSun(scene: Phaser.Scene, at: Target, ms: number) {
  const halo = glow(scene, 150, 0xff8a2a, 0.7).setDepth(FRONT);
  const sun = still(scene, 'sun', 240, -90).setDepth(FRONT);
  const heart = glow(scene, 70, 0xfff0b0, 0.6).setDepth(FRONT);
  const fall = { t: 0 };
  scene.tweens.add({ targets: fall, t: 1, duration: Math.max(1, ms), onUpdate: () => {
    const { t } = fall;
    const [x, y, k] = [240 + (at.x - 240) * t, -90 + (at.y + 88) * t * t, 0.55 + t * 0.95];
    sun.setPosition(x, y).setScale(k).setRotation(t * 2.4);
    halo.setPosition(x, y).setScale(k * 2.6);
    heart.setPosition(x, y).setScale(k * 1.2);
    embers(scene, x, y - 30 * k, 50 * k, 1, 1, 90);
  }, onComplete: () => { for (const o of [halo, sun, heart]) o.destroy(); } });
  scene.time.delayedCall(ms * 0.96, () => {
    boom(scene, at.x, at.y, 1);
    // It bursts, and fire is thrown out all around.
    for (let i = 0; i < 14; i++) { const way = i % 2 ? 1 : -1; const far = 24 + Math.floor(i / 2) * 30; flame(scene, at.x + way * far, low(at) + some(-8, 12), { size: 1.35 - far / 260, ms: 1500 - far * 2, delay: far * 1.6, depth: i % 4 < 2 ? BACK : FRONT, kind: i % 3 ? 'flames' : 'tongue' }); }
    for (let i = 0; i < 9; i++) smoke(scene, at.x + some(-70, 70), at.y, { size: some(0.9, 1.5), ms: 1500, delay: 260 + i * 40, rise: some(50, 110), alpha: 0.6 });
    sparks(scene, at.x, at.y, 26, 170);
    hitStop(scene, 130);
    scorch(scene, at.x, low(at), 120, ms + 2600);
    scene.cameras.main.shake(900, 0.02);
    for (let i = 0; i < 3; i++) scene.time.delayedCall(i * 120, () => shockwave(scene, at.x, low(at), FIRE[2 + i], 640, 620));
  });
}

/** A blast: white fire, then smoke, and bits flying. */
export function blast(scene: Phaser.Scene, at: { x: number; y: number }, size: number, ms: number) {
  const k = size / 40;
  const fire = moving(scene, 'bang', at.x, at.y).setDepth(FRONT).setScale(k * 0.5).setFlipX(Math.random() < 0.5);
  scene.tweens.add({ targets: fire, scale: k * 1.35, y: at.y - size * 0.2, duration: 460, ease: 'Cubic.easeOut' });
  scene.tweens.add({ targets: fire, alpha: 0, delay: 330, duration: 170, onComplete: () => fire.destroy() });
  const light = glow(scene, size * 2.4, 0xffb050, 0.9).setPosition(at.x, at.y).setDepth(FRONT);
  scene.tweens.add({ targets: light, alpha: 0, duration: 380, onComplete: () => light.destroy() });
  for (let i = 0; i < 11; i++) { const a = i * 2.4; smoke(scene, at.x + Math.cos(a) * size * 0.6, at.y + Math.sin(a) * size * 0.45, { size: k * some(0.65, 1.05), ms: ms * 0.9, delay: 190 + i * 22, rise: some(30, 70), drift: Math.cos(a) * 26, alpha: 0.8, depth: i % 3 ? FRONT : BACK }); }
  const bits = many(18, () => ({ a: some(-3, -0.14), far: some(1.3, 2.7), side: some(3, 6) }));
  film(scene, ms * 0.65, (g, t) => { for (const b of bits) if (t < 1) g.fillStyle(t < 0.35 ? FIRE[3] : 0x3a2c28, 1).fillRect(at.x + Math.cos(b.a) * b.far * size * t, at.y + Math.sin(b.a) * b.far * size * t + 120 * t * t, b.side, b.side); });
  sparks(scene, at.x, at.y, 12, size * 2);
  shockwave(scene, at.x, at.y + size * 0.7, FIRE[3], size * 4.4, 420);
  hitStop(scene, 60);
  scene.cameras.main.shake(260, 0.012);
}

/** The cloud that stands over the place after the biggest bomb of all. */
export function mushroom(scene: Phaser.Scene, at: Target, ms: number) {
  scene.cameras.main.shake(1500, 0.02);
  for (let i = 0; i < 4; i++) scene.time.delayedCall(i * 170, () => shockwave(scene, at.x + 40, 196, i % 2 ? WHITE : FIRE[2], 820, 760));
  const x = at.x + 40;
  const cloud = still(scene, 'nuke', x, 210).setOrigin(0.5, 1).setDepth(BACK).setScale(0.12);
  const light = glow(scene, 170, 0xff8a2a, 0.8).setPosition(x, 100).setDepth(BACK);
  scene.tweens.add({ targets: light, alpha: 0.35, duration: 170, yoyo: true, repeat: Math.floor(ms / 500) });
  // It climbs fast, and goes on swelling slowly.
  scene.tweens.chain({ targets: cloud, tweens: [{ scaleX: 0.9, scaleY: 1, duration: ms * 0.34, ease: 'Cubic.easeOut' }, { scaleX: 1.16, scaleY: 1.07, duration: ms * 0.66, ease: 'Sine.easeOut' }] });
  scene.tweens.add({ targets: [cloud, light], alpha: 0, delay: ms * 0.78, duration: ms * 0.22, onComplete: () => { cloud.destroy(); light.destroy(); } });
  // Dust and fire race out along the ground.
  for (let i = 0; i < 26; i++) { const way = i % 2 ? 1 : -1; smoke(scene, x + way * 18, 206 - some(0, 12), { size: some(0.8, 1.5), ms: ms * 0.6, delay: i * 26, rise: some(4, 26), drift: way * some(60, 260), alpha: 0.85, depth: i % 3 ? BACK : FRONT }); }
  embers(scene, x, 160, 120, 60, ms, 150);
}

/** Snow driving sideways over everything until the place is almost gone. */
export function whiteout(scene: Phaser.Scene, ms: number, dir: number) {
  const flakes = many(230, () => ({ y: some(-20, 215), start: Math.random(), fast: some(3, 6), long: some(3, 26), side: some(2, 4) }));
  film(scene, ms, (g, t) => {
    g.fillStyle(0xdff2ff, 0.34 * seen(t)).fillRect(0, 0, WIDE, HIGH);
    for (const f of flakes) { const k = (f.start + t * f.fast) % 1; g.fillStyle(f.long > 12 ? 0xbfe6ff : WHITE, seen(t)).fillRect(dir > 0 ? k * 540 - 40 : 500 - k * 540, f.y + k * 34 + Math.sin(k * 9 + f.start * 6) * 5, f.long, f.side); }
  });
}

/** A crackling ball of lightning that locks someone in. */
export function cage(scene: Phaser.Scene, at: Target, ms: number) {
  const r = 60 * at.scale + 8;
  film(scene, ms, (g, t) => {
    const a = seen(t);
    const size = r * Math.min(1, t * 6) + some(-2, 2);
    g.fillStyle(0xffe45c, 0.16 * a).fillCircle(at.x, at.y, size).lineStyle(5, 0xffb52e, 0.5 * a).strokeCircle(at.x, at.y, size).lineStyle(2, 0xfffbe0, a).strokeCircle(at.x, at.y, size);
    for (let i = 0; i < 3; i++) g.lineStyle(2, 0xffe45c, 0.85 * a).strokeEllipse(at.x, at.y, size * 2 * Math.abs(Math.cos(t * 9 + i * 1.05)), size * 2);
    for (let i = 0; i < 5; i++) { const [p, q] = [Math.random() * TURN, Math.random() * TURN]; jag(g, { x: at.x + Math.cos(p) * size, y: at.y + Math.sin(p) * size }, { x: at.x + Math.cos(q) * size, y: at.y + Math.sin(q) * size }, 9, 1.8 * a); }
  });
}

/** A dragon made of lightning tears right through someone. */
export function thunderDragon(scene: Phaser.Scene, at: Target, ms: number, dir: number) {
  const beast = moving(scene, 'dragon', 0, 0).setFlipX(dir > 0).setDepth(FRONT).setScale(1.12);
  const halo = glow(scene, 170, 0xffc93c, 0.5).setDepth(BACK);
  ghosts(scene, beast, 0xffc040, 45);
  const [from, to] = dir > 0 ? [-170, WIDE + 190] : [WIDE + 170, -190];
  film(scene, ms, (g, t) => {
    // It slows as its jaws reach them, and is gone in a flash.
    const k = t < 0.4 ? 0.52 * Math.sin((t / 0.4) * Math.PI / 2) : t < 0.58 ? 0.52 + (t - 0.4) * 0.7 : 0.646 + 0.354 * ((t - 0.58) / 0.42) ** 2;
    const [x, y] = [from + (to - from) * k, at.y - 12 + Math.sin(t * 11) * 9];
    beast.setPosition(x, y).setRotation(Math.sin(t * 11 + 1) * 0.07);
    halo.setPosition(x, y).setAlpha(some(0.35, 0.6));
    for (let i = 0; i < 4; i++) { const u = some(-115, 115); const way = Phaser.Math.RND.sign(); jag(g, { x: x + u, y: y + way * 22 }, { x: x + u + some(-34, 34), y: y + way * some(52, 92) }, 11, 1.5); }
    if (t > 0.36 && t < 0.7) for (let i = 0; i < 3; i++) jag(g, { x: at.x + some(-10, 10), y: at.y - 20 }, { x: at.x + some(-70, 70), y: low(at) }, 14, 1.9);
  });
  scene.time.delayedCall(ms, () => { beast.destroy(); halo.destroy(); });
  scene.time.delayedCall(ms * 0.36, () => { sparks(scene, at.x, at.y, 20, 120, [0xffe45c, 0xfffbe0, 0xffb52e]); hitStop(scene, 90); scene.cameras.main.shake(520, 0.018); });
}

/** Rain lashing down over the whole place. */
export function rain(scene: Phaser.Scene, ms: number) {
  const drops = many(130, () => ({ x: some(0, WIDE + 60), start: Math.random(), long: some(12, 26) }));
  film(scene, ms, (g, t) => { for (const d of drops) { const y = ((d.start + t * 6) % 1) * 250 - 30; g.lineStyle(1.5, 0x9cc4ec, 0.65 * seen(t)).lineBetween(d.x - y * 0.22, y, d.x - (y + d.long) * 0.22, y + d.long); } });
}

/** A great serpent of venom rises beside someone, sways, and strikes. */
export function venomSnake(scene: Phaser.Scene, at: Target, ms: number, dir: number) {
  const [x, ground] = [at.x - dir * 66, low(at) + 6];
  const snake = moving(scene, 'snake', x, ground).setOrigin(0.5, 1).setFlipX(dir > 0).setDepth(FRONT).setScale(0.7, 0);
  const strike = ms * 0.54;
  for (let i = 0; i < 9; i++) smoke(scene, x + some(-40, 40), ground - 4, { size: some(0.5, 0.9), ms: ms * 0.6, delay: i * 40, rise: some(10, 60), alpha: 0.6, depth: i % 2 ? FRONT : BACK, tint: 0x5a9a24 });
  scene.tweens.chain({ targets: snake, onComplete: () => snake.destroy(), tweens: [
    { scaleX: 0.86, scaleY: 0.86, duration: ms * 0.24, ease: 'Back.easeOut' },
    // It draws back, then strikes.
    { x: x - dir * 16, rotation: -dir * 0.1, delay: ms * 0.08, duration: Math.max(1, strike - ms * 0.32 - 90), ease: 'Sine.easeInOut' },
    { x: x + dir * 38, rotation: dir * 0.3, scaleX: 0.94, duration: 90, ease: 'Quad.easeIn' },
    { x, rotation: 0, scaleX: 0.86, delay: 110, duration: 260, ease: 'Sine.easeOut' },
    { scaleY: 0, alpha: 0, delay: ms * 0.1, duration: ms * 0.14, ease: 'Quad.easeIn' },
  ] });
  scene.time.delayedCall(strike, () => {
    sparks(scene, at.x - dir * 8, at.y - 16, 16, 64, [0x9fe03c, 0xd6f46a, 0x4f9a22]);
    shockwave(scene, at.x, at.y - 14, 0xb4e04a, 220, 380);
    hitStop(scene, 70);
    scene.cameras.main.shake(220, 0.01);
  });
}

/** Flies, hundreds of them. */
export function swarm(scene: Phaser.Scene, at: Target, ms: number) {
  const flies = many(120, () => ({ a: some(0, TURN), fast: some(8, 20) * (Math.random() < 0.5 ? -1 : 1), r: some(18, 92), y: some(-46, 46), sway: some(0, 6) }));
  film(scene, ms, (g, t) => { for (const f of flies) {
    const far = f.r + (1 - Math.min(1, t * 3.5)) * 260 + since(t, 0.78, 0.22) * 280;
    const [x, y] = [at.x + Math.cos(f.a + t * f.fast) * far, at.y + f.y + Math.sin(f.a * 2 + t * f.fast * 1.3) * 17];
    g.fillStyle(0xcfe07a, 0.6).fillEllipse(x - 2, y - 2, 5, 2.4).fillEllipse(x + 2, y - 2, 5, 2.4).fillStyle(0x10180a, 1).fillRect(x - 1.5, y - 1.5, 3.5, 3.5);
  } });
}

/** Spines shoot in from the one who shed them, and stick. */
export function spines(scene: Phaser.Scene, at: Target, ms: number, dir: number) {
  const all = many(34, (i) => ({ x: some(-26, 26), y: some(-42, 44), start: (i / 34) * 0.4, a: (dir > 0 ? 0 : Math.PI) + some(-0.45, 0.45), long: some(26, 42) }));
  film(scene, ms, (g, t) => { for (const s of all) {
    const k = since(t, s.start, 0.1);
    if (!k) continue;
    const back = (1 - k) * 330;
    const [x, y] = [at.x + s.x - Math.cos(s.a) * back, at.y + s.y - Math.sin(s.a) * back];
    const [bx, by] = [x - Math.cos(s.a) * s.long, y - Math.sin(s.a) * s.long];
    const [nx, ny] = [-Math.sin(s.a), Math.cos(s.a)];
    const alpha = Math.min(1, (1 - t) * 4);
    for (const [w, tint] of [[5.5, 0x2a1a10], [3.2, 0xe8c27a]]) g.fillStyle(tint, alpha).fillTriangle(bx + nx * w, by + ny * w, bx - nx * w, by - ny * w, x + Math.cos(s.a) * w, y + Math.sin(s.a) * w);
    if (k === 1 && t < s.start + 0.17) g.fillStyle(WHITE, 0.9).fillCircle(x, y, 5);
  } });
}

/** A great cross of light comes down behind someone and burns. */
export function holyCross(scene: Phaser.Scene, at: Target, ms: number) {
  film(scene, ms, (g, t) => {
    const y = -170 + Phaser.Math.Easing.Bounce.Out(Math.min(1, t * 3.2)) * (low(at) + 170);
    const beat = 1 + Math.sin(t * 40) * 0.05;
    for (const [fat, tint, a] of [[16, 0xffc93c, 0.25], [8, 0xffc93c, 0.6], [0, 0xfffbe0, 1]]) g.fillStyle(tint, a * seen(t)).fillRect(at.x - 13 - fat * beat, y - 138 - fat, 26 + fat * 2 * beat, 138 + fat).fillRect(at.x - 56 - fat, y - 98 - fat * beat, 112 + fat * 2, 25 + fat * 2 * beat);
  }, BACK);
  scene.time.delayedCall(ms * 0.12, () => { scene.cameras.main.flash(200, 255, 248, 215); scene.cameras.main.shake(320, 0.012); });
}

/** A war banner unrolls and flies over someone. */
export function banner(scene: Phaser.Scene, at: Target, ms: number) {
  film(scene, ms, (g, t) => {
    const a = seen(t);
    const top = 66 + (1 - Phaser.Math.Easing.Back.Out(Math.min(1, t * 3))) * 130;
    const x = at.x + 40;
    g.fillStyle(0x3a1c08, a).fillRect(x - 3, top - 8, 7, low(at) - top + 8).fillStyle(0xd8a03c, a).fillRect(x - 1, top - 8, 3, low(at) - top + 8).fillTriangle(x - 7, top - 7, x + 8, top - 7, x, top - 24);
    const wide = 108 * Math.min(1, t * 4);
    const wave = (u: number, y: number) => at2(x - u * wide, y + Math.sin(u * 6 - t * 26) * 6 * u);
    const cloth = (y0: number, y1: number, end = 1) => [...many(13, (i) => wave((i / 12) * end, y0)), wave(end * 0.84, (y0 + y1) / 2), ...many(13, (i) => wave((1 - i / 12) * end, y1))];
    g.fillStyle(0x4a0a10, a).fillPoints(cloth(top - 3, top + 63, 1.02), true).fillStyle(0xc4202c, a).fillPoints(cloth(top, top + 60), true).fillStyle(0xffd23e, a).fillPoints(cloth(top + 3, top + 9, 0.97), true).fillPoints(cloth(top + 51, top + 57, 0.97), true);
    // The rising sun of the dawn.
    const c = wave(0.45, top + 36);
    g.fillStyle(0xffd23e, a).fillPoints(many(24, (i) => at2(c.x + Math.cos((i / 24) * TURN) * (i % 2 ? 11 : 19), c.y + Math.sin((i / 24) * TURN) * (i % 2 ? 11 : 19))), true).fillStyle(0xfff3b8, a).fillCircle(c.x, c.y, 8);
  }, BACK);
  const light = glow(scene, 130, 0xffd23e, 0.6).setPosition(at.x, at.y).setDepth(BACK);
  scene.tweens.add({ targets: light, alpha: 0, delay: ms * 0.6, duration: ms * 0.35, onComplete: () => light.destroy() });
}

/** How wide the cone opens. */
export const coneOpen = (level: number) => [0.11, 0.21, 0.34, 0.5][level - 1] ?? 0.5;

/** A cone of cold: it leaves a hand and widens the farther it goes. Each level opens it wider and fills it with more. */
export function coneOfCold(scene: Phaser.Scene, tip: { x: number; y: number }, dir: number, level: number, ms: number) {
  const open = coneOpen(level);
  const far = 640;
  const spot = (a: number, d: number) => at2(tip.x + dir * Math.cos(a) * d, tip.y + Math.sin(a) * d);
  const wind = many(50 + level * 35, () => ({ a: some(-0.95, 0.95), start: Math.random(), fast: some(3, 5.5), long: some(18, 70) }));
  const flakes = many(26 + level * 16, () => ({ a: some(-0.9, 0.9), start: Math.random(), fast: some(2, 3.4), r: some(3, 7), turn: some(-9, 9) }));
  const shards = many(level > 1 ? level * 7 : 0, () => ({ a: some(-0.85, 0.85), start: Math.random(), fast: some(2.6, 4), long: some(9, 15 + level * 4) }));
  const ice = shards.map((s) => crystal(scene, Math.max(26, s.long * 2.2), s.long * 0.6).setVisible(false));
  scene.time.delayedCall(ms, () => ice.forEach((c) => c.destroy()));
  // Frozen breath rolls along inside it.
  for (let i = 0; i < 6 + level * 5; i++) { const a = some(-0.75, 0.75) * open; const d = some(30, 420); const p = spot(a, d); smoke(scene, p.x, p.y, { size: 0.5 + (d / 420) * (0.6 + level * 0.2), ms: ms * 0.55, delay: ms * some(0.04, 0.5), rise: -Math.sin(a) * 110, drift: dir * 130, alpha: 0.38, depth: i % 2 ? FRONT : BACK, tint: 0xd8f4ff }); }
  film(scene, ms, (g, t) => {
    const reach = Math.min(1, t * 4.5);
    const a = Math.min(1, (1 - t) * 4);
    for (const [k, tint, alpha] of [[1, 0x2f7fd0, 0.26], [0.74, 0x74d4ff, 0.2], [0.44, 0xc9f4ff, 0.16], [0.18, WHITE, 0.14]]) {
      const edge = many(21, (i) => spot((i / 10 - 1) * open * k, far * reach * (i % 2 ? 1 : 0.94 + 0.05 * Math.sin(t * 50 + i))));
      g.fillStyle(tint, alpha * a).fillPoints([at2(tip.x, tip.y), ...edge], true);
    }
    // Its two sides are sharp.
    for (const side of [-1, 1]) { const end = spot(side * open, far * reach); g.lineStyle(3, 0xc9f4ff, 0.7 * a).lineBetween(tip.x, tip.y, end.x, end.y); }
    for (const w of wind) { const d = ((w.start + t * w.fast) % 1) * far; if (d + w.long > far * reach) continue; const [p, q] = [spot(w.a * open, d), spot(w.a * open, d + w.long)]; g.lineStyle(1 + d / 300, WHITE, 0.6 * a).lineBetween(p.x, p.y, q.x, q.y); }
    for (const f of flakes) { const d = ((f.start + t * f.fast) % 1) * far; if (d > far * reach) continue; const p = spot(f.a * open, d); const r = f.r * (0.5 + d / 450); g.lineStyle(1.6, 0xeaf9ff, a); for (let i = 0; i < 3; i++) { const c = f.turn * t + (i / 3) * Math.PI; g.lineBetween(p.x - Math.cos(c) * r, p.y - Math.sin(c) * r, p.x + Math.cos(c) * r, p.y + Math.sin(c) * r); } }
    shards.forEach((s, i) => {
      const d = ((s.start + t * s.fast) % 1) * far;
      const p = spot(s.a * open, d);
      ice[i].setVisible(d < far * reach).setPosition(p.x, p.y).setRotation((dir > 0 ? 0 : Math.PI) + s.a * open * dir).setScale(0.6 + d / 420).setAlpha(a);
    });
  });
}

const DARK = [0x07030c, 0x2a1050, 0x9a5cf0];
function bat(g: Pen, x: number, y: number, s: number, flap: number, eyes: number) {
  for (const [fat, tint] of [[s * 0.16, 0xb98cff], [0, 0x1d0b38]]) {
    g.fillStyle(tint, 1).fillEllipse(x, y, s * 0.5 + fat * 2, s * 0.8 + fat * 2).fillTriangle(x - s * 0.24 - fat, y - s * 0.2, x - s * 0.02, y - s * 0.32, x - s * 0.22, y - s * 0.72 - fat).fillTriangle(x + s * 0.24 + fat, y - s * 0.2, x + s * 0.02, y - s * 0.32, x + s * 0.22, y - s * 0.72 - fat);
    for (const way of [-1, 1]) {
      const p = (dx: number, dy: number) => at2(x + way * (dx * s + (dx ? fat : 0)), y + dy * s + (dy > 0 ? fat : -fat));
      g.fillPoints([p(0, -0.2), p(0.75, -0.35 - flap * 0.7), p(1.75, 0.05 - flap), p(1.35, 0.25 - flap * 0.5), p(1.12, 0.62 - flap * 0.6), p(0.82, 0.24 - flap * 0.3), p(0.5, 0.52 - flap * 0.2), p(0, 0.2)], true);
    }
  }
  g.fillStyle(eyes, 1).fillCircle(x - s * 0.11, y - s * 0.16, Math.max(1, s * 0.07)).fillCircle(x + s * 0.11, y - s * 0.16, Math.max(1, s * 0.07));
}

/** Bats pour out of one place toward you, and dark spirits tear across the picture, screaming. */
export function shriekers(scene: Phaser.Scene, from: { x: number; y: number }, bats: number, spirits: number, ms: number) {
  const flock = many(bats, (i) => ({ a: i * 2.4 + some(-0.3, 0.3), start: (i / bats) * 0.6, far: some(240, 380), size: some(13, 27), beat: some(0, 6), bend: some(-1, 1) }));
  film(scene, ms, (g, t) => { for (const b of flock) {
    const k = since(t, b.start, 0.38);
    if (!k || k === 1) continue;
    const a = b.a + b.bend * k;
    // They grow as they come closer.
    bat(g, from.x + Math.cos(a) * b.far * k, from.y + Math.sin(a) * b.far * k * 0.7 + Math.sin(k * 14 + b.beat) * 7, b.size * (0.2 + k), Math.sin(t * ms * 0.045 + b.beat), 0xff3a6a);
  } });
  const lost = many(spirits, (i) => ({ way: i % 2 ? 1 : -1, y: 62 + ((i * 53) % 118), start: (i / spirits) * 0.52, size: some(17, 31), wave: some(0, 6), rise: some(-40, 40) }));
  film(scene, ms, (g, t) => { for (const s of lost) {
    const k = since(t, s.start, 0.46);
    if (!k || k === 1) continue;
    const lie = (u: number) => at2(s.way > 0 ? -90 + u * 660 : WIDE + 90 - u * 660, s.y + s.rise * u + Math.sin(u * 9 + s.wave) * 19);
    const [head, r] = [lie(k), s.size];
    // A long torn tail follows wherever the head has been.
    for (const [fat, tint, alpha] of [[1.35, DARK[2], 0.3], [1, 0x5a35a0, 0.75], [0.62, 0xd9c8ff, 0.8]]) {
      const back = many(12, (i) => lie(k - i * 0.024));
      const half = (i: number) => r * fat * (1 - i / 12) * (i % 2 ? 0.74 : 1);
      g.fillStyle(tint, alpha).fillPoints([...back.map((p, i) => at2(p.x, p.y - half(i))), ...back.map((p, i) => at2(p.x, p.y + half(i))).reverse()], true).fillCircle(head.x, head.y, r * fat);
    }
    const x = head.x + s.way * r * 0.25;
    const wide = 0.75 + Math.sin(t * 110 + s.wave) * 0.12;
    g.fillStyle(DARK[0], 1).fillEllipse(x - r * 0.3, head.y - r * 0.32, r * 0.36, r * 0.46).fillEllipse(x + r * 0.3, head.y - r * 0.32, r * 0.36, r * 0.46).fillEllipse(x, head.y + r * 0.38, r * 0.5, r * wide);
    g.fillStyle(0xff3a6a, 1).fillCircle(x - r * 0.28, head.y - r * 0.3, r * 0.09).fillCircle(x + r * 0.32, head.y - r * 0.3, r * 0.09);
    // Thin arms reach ahead.
    for (const d of [-1, 1]) g.lineStyle(r * 0.16, 0xd9c8ff, 0.85).lineBetween(head.x, head.y + d * r * 0.7, head.x + s.way * r * 1.45, head.y + d * r * 0.95).lineBetween(head.x + s.way * r * 1.45, head.y + d * r * 0.95, head.x + s.way * r * 1.9, head.y + d * r * 0.7);
  } });
}
