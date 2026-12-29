import Phaser from 'phaser';
import { flame, smoke, sparks } from './fire';
import { moving, still } from './painted';
import { alive, at2, BACK, darkBall, dim, frost, film, FRONT, glow, jag, many, type Pen, seen, shockwave, since, TURN } from './spellFx';

/** The one thing each spell is known by. Nothing in here may be used by two spells, so that nobody ever takes one for another. */
type Target = { x: number; y: number; scale: number };
const WIDE = 480;
const WHITE = 0xffffff;
const some = Phaser.Math.FloatBetween;
const low = (at: Target) => at.y + 56 * at.scale;
const { Easing } = Phaser.Math;

/** Shadow Bolt: black crescents cut through someone, one after another. */
export function crescents(scene: Phaser.Scene, at: Target, count: number, ms: number) {
  const cuts = many(count, (i) => ({ a: i * 1.15 - 0.6, start: 0.06 + i * 0.13 }));
  film(scene, ms, (g, t) => { for (const c of cuts) {
    const k = since(t, c.start, 0.3);
    if (!k || k === 1) continue;
    const go = Easing.Cubic.Out(Math.min(1, k * 2)) * 190 - 95;
    const [dx, dy] = [Math.cos(c.a), Math.sin(c.a)];
    const arc = (r: number, bend: number, fat: number) => many(15, (i) => { const u = (i / 14) * 2 - 1; const deep = (1 - u * u) * bend + fat; return at2(at.x + dx * (go + deep) - dy * u * r, at.y + dy * (go + deep) + dx * u * r); });
    for (const [r, out, back, tint, alpha] of [[78, 44, 2, 0x9a5cf0, 0.45], [70, 38, 6, 0x07030c, 1], [58, 33, 25, 0xc98bff, 1]]) g.fillStyle(tint, alpha * Math.min(1, (1 - k) * 3)).fillPoints([...arc(r, out, 0), ...arc(r, back, 0).reverse()], true);
  } });
}

/** Life Drain II: a vampire's bite. */
export function fangs(scene: Phaser.Scene, at: Target, ms: number) {
  dim(scene, 0x2a0208, 0.8, ms);
  // The mouth itself stays in the dark: only teeth stand out of it.
  for (let i = 0; i < 26; i++) { const way = i % 2 ? 1 : -1; const x = at.x + (Math.floor(i / 2) - 6) * 12; smoke(scene, x, at.y + way * 88, { size: some(0.55, 0.85), ms: ms * some(0.75, 0.95), rise: way * 34, drift: some(-6, 6), alpha: 0.95, depth: FRONT, tint: [0x5a0a18, 0x34060e, 0x7a1222][i % 3] }); }
  film(scene, ms, (g, t) => {
    const shut = Easing.Back.In(since(t, 0.12, 0.16));
    const a = Math.min(1, t * 9, (1 - t) * 4);
    for (const way of [-1, 1]) {
      const y = at.y + way * (92 - shut * 54);
      for (const [w, h, tint, k] of [[170, 54, 0x12020a, 0.4], [146, 38, 0x24040c, 0.7]]) g.fillStyle(tint, a * k).fillEllipse(at.x, y + way * 13, w, h);
      for (let i = -4; i <= 4; i++) {
        const fang = Math.abs(i) === 2;
        const [x, h, w] = [at.x + i * 13.5, fang ? 46 : 15 - Math.abs(i), fang ? 7.5 : 6];
        // Each tooth has a dark edge, a shaded side and a lit one, and bends inward.
        const tip = x - Math.sign(i) * (fang ? 5 : 1);
        g.fillStyle(0x1c0208, a).fillTriangle(x - w - 1.6, y, x + w + 1.6, y, tip, y - way * (h + 3)).fillStyle(0xb89a84, a).fillTriangle(x - w, y, x + w, y, tip, y - way * h).fillStyle(0xf6ead6, a).fillTriangle(x - w, y, x + w * 0.35, y, tip, y - way * h).fillStyle(0xffffff, a * 0.8).fillTriangle(x - w * 0.6, y, x - w * 0.15, y, tip, y - way * h * 0.8);
        if (fang && shut === 1) g.fillStyle(0xc01424, a).fillTriangle(x - w * 0.5, y - way * h * 0.5, x + w * 0.5, y - way * h * 0.5, tip, y - way * h);
      }
    }
  });
  scene.time.delayedCall(ms * 0.28, () => scene.cameras.main.shake(240, 0.013));
}

/** Weakness II: iron balls drop at the ends of the chains and hold them down. */
export function ironBalls(scene: Phaser.Scene, at: Target, ms: number) {
  for (const [i, x] of [-74, 74, -108, 108].entries()) scene.time.delayedCall(ms * (0.2 + i * 0.08) + 200, () => { shockwave(scene, at.x + x, low(at) + 4, 0xc79ae0, 90, 260); scene.cameras.main.shake(120, 0.008); });
  film(scene, ms, (g, t) => { for (const [i, x] of [-74, 74, -108, 108].entries()) {
    const k = since(t, 0.2 + i * 0.08, 200 / ms);
    if (!k) continue;
    const [bx, by, r, a] = [at.x + x, low(at) - 14 - (1 - k * k) * 260, i < 2 ? 21 : 16, seen(t)];
    for (let n = 1; n < 7; n++) { const u = n / 7; const [lx, ly] = [bx + (at.x + Math.sign(x) * 30 - bx) * u, by + (at.y - by) * u + Math.sin(u * Math.PI) * 13]; g.lineStyle(4.5, 0x140a1e, a).strokeEllipse(lx, ly, n % 2 ? 11 : 6, n % 2 ? 6 : 9).lineStyle(2.2, 0xc79ae0, a).strokeEllipse(lx, ly, n % 2 ? 11 : 6, n % 2 ? 6 : 9); }
    g.fillStyle(0x140a1e, a).fillCircle(bx, by, r + 2.5).fillStyle(0x4a3a5c, a).fillCircle(bx, by, r).fillStyle(0x7f6a98, a).fillCircle(bx - r * 0.25, by - r * 0.3, r * 0.55).fillStyle(0xe4d8f4, a).fillCircle(bx - r * 0.38, by - r * 0.45, r * 0.17);
  } });
}

/** Miasma: a foul swamp mist creeps along the ground and toadstools shoot up out of it. */
export function swamp(scene: Phaser.Scene, might: number, ms: number) {
  dim(scene, 0x1c1226, 0.72, ms);
  const caps = many(5 + might * 5, (i) => ({ x: 14 + ((i * 97) % 452), y: 150 + ((i * 37) % 56), tall: some(20, 38 + might * 9), start: 0.08 + Math.random() * 0.4, lean: some(-6, 6) })).sort((p, q) => p.y - q.y);
  for (const c of caps) {
    const size = (c.tall * 1.9) / 62;
    const cap = still(scene, 'toadstool', c.x, c.y + 4).setOrigin(0.5, 1).setScale(size * 0.4, 0).setFlipX(c.lean > 0).setDepth(BACK);
    scene.tweens.chain({ targets: cap, onComplete: () => cap.destroy(), tweens: [
      { scaleX: size, scaleY: size, delay: ms * c.start, duration: ms * 0.14, ease: 'Back.easeOut' },
      { scaleX: size * 1.06, scaleY: size * 0.95, duration: 260, yoyo: true, repeat: Math.max(0, Math.floor((ms * (0.72 - c.start)) / 520)), ease: 'Sine.easeInOut' },
      { alpha: 0, duration: ms * 0.12 },
    ] });
  }
  // They breathe out spores.
  film(scene, ms, (g, t) => { for (const c of caps) if (t > c.start + 0.14) for (let i = 0; i < 5; i++) { const k = (t * 3 + i / 5 + c.start) % 1; g.fillStyle(0xd6e46a, (1 - k) * seen(t)).fillRect(c.x + Math.sin(i * 2.4 + k * 5) * 15, c.y - c.tall * 1.5 - k * 48, 3, 3); } }, BACK);
  for (let i = 0; i < 26 + might * 8; i++) smoke(scene, some(-20, WIDE + 20), some(150, 214), { size: some(1, 1.9), ms: ms * 0.75, delay: ms * some(0, 0.3), rise: some(4, 22), drift: some(-70, 70), alpha: 0.36, depth: i % 3 ? BACK : 4, tint: Phaser.Math.RND.pick([0x5b4a6e, 0x7d8a4a, 0x8f7aa0]) });
}

/** Poison Weapon: a blade that runs with venom. */
export function venomBlade(scene: Phaser.Scene, at: Target, ms: number) {
  dim(scene, 0x14240c, 0.6, ms);
  const drips = many(22, (i) => ({ u: some(0.08, 0.96), start: 0.3 + (i / 22) * 0.42 }));
  film(scene, ms, (g, t) => {
    const [a, x, top, tip] = [seen(t), at.x, at.y - 62, at.y + 48];
    const drop = (1 - Easing.Back.Out(Math.min(1, t * 5))) * -110;
    const blade = (w: number) => [at2(x - w, top + drop), at2(x + w, top + drop), at2(x + w * 0.8, tip - 16 + drop), at2(x, tip + drop), at2(x - w * 0.8, tip - 16 + drop)];
    g.fillStyle(0x18223c, a).fillPoints(blade(13), true).fillStyle(0xc8d4e8, a).fillPoints(blade(10), true).fillStyle(WHITE, a).fillRect(x - 6, top + drop, 3, 84);
    // The venom creeps down the edge.
    const wet = since(t, 0.2, 0.35);
    if (wet) { const end = top + (tip - top - 8) * wet; g.fillStyle(0x3f7a18, a).fillPoints([at2(x - 11, top), at2(x + 11, top), ...many(9, (i) => at2(x + 10 - i * 2.5, end + (i % 2 ? 9 : -5)))], true).fillStyle(0x9fe03c, a).fillRect(x - 5, top, 6, Math.max(0, end - top - 6)); }
    g.fillStyle(0x3a1c08, a).fillRect(x - 26, top - 7 + drop, 52, 11).fillRect(x - 5, top - 32 + drop, 10, 26).fillStyle(0xd8a03c, a).fillRect(x - 24, top - 5 + drop, 48, 6).fillCircle(x, top - 34 + drop, 7);
    for (const d of drips) { const k = since(t, d.start, 0.2); if (k > 0 && k < 1) { const y = top + d.u * (tip - top) + k * k * 90; g.fillStyle(0x24400f, 1).fillCircle(x + (d.u - 0.5) * 12, y, 5).fillStyle(0x9fe03c, 1).fillCircle(x + (d.u - 0.5) * 12, y, 3.4).fillTriangle(x + (d.u - 0.5) * 12 - 2.5, y, x + (d.u - 0.5) * 12 + 2.5, y, x + (d.u - 0.5) * 12, y - 10); } }
  });
}

/** Into the Shell: the shell of a tortoise closes over someone. */
export function tortoise(g: Pen, x: number, y: number, r: number, a: number, solid: number) {
  const rim = (k: number) => many(25, (i) => { const u = (i / 24) * Math.PI; return at2(x - Math.cos(u) * r * 1.12 * k, y + r * 0.75 - Math.sin(u) * r * 1.68 * k); });
  g.fillStyle(0x2c1c0a, a * Math.min(1, solid * 1.4)).fillPoints(rim(1.07), true).fillStyle(0x6f7a30, a * solid).fillPoints(rim(1), true);
  const plate = (px: number, py: number, s: number) => { const six = (k: number) => many(6, (i) => at2(px + Math.cos((i / 6) * TURN) * s * k, py + Math.sin((i / 6) * TURN) * s * 0.9 * k)); g.fillStyle(0x3a2a10, a * Math.min(1, solid * 1.4)).fillPoints(six(1), true).fillStyle(0xb08a3c, a * solid).fillPoints(six(0.84), true).fillStyle(0xe0c070, a * solid).fillPoints(six(0.5), true); };
  for (const [px, py, s] of [[0, -0.38, 0.33], [-0.52, -0.08, 0.27], [0.52, -0.08, 0.27], [0, 0.24, 0.31], [-0.6, 0.44, 0.22], [0.6, 0.44, 0.22]]) plate(x + px * r, y + py * r, s * r);
  g.fillStyle(0x2c1c0a, a * Math.min(1, solid * 1.4)).fillRoundedRect(x - r * 1.2, y + r * 0.68, r * 2.4, r * 0.2, r * 0.08).fillStyle(0xd8b866, a * solid).fillRoundedRect(x - r * 1.16, y + r * 0.71, r * 2.32, r * 0.1, r * 0.05);
}
export function shellUp(scene: Phaser.Scene, at: Target, ms: number) {
  film(scene, ms, (g, t) => { const k = Easing.Bounce.Out(Math.min(1, t * 3)); tortoise(g, at.x, at.y - (1 - k) * 150, 66 * at.scale, seen(t), 0.9); });
  scene.time.delayedCall(ms * 0.13, () => { scene.cameras.main.shake(180, 0.008); shockwave(scene, at.x, low(at), 0xd8b866, 230, 380); });
}

/** Ice Shield II: a keep of ice rises out of the ground around someone. */
export function iceKeep(scene: Phaser.Scene, at: Target, ms: number) {
  dim(scene, 0x0a2348, 0.6, ms);
  const ground = low(at);
  // The tall ones stand behind them and the low ones in front.
  for (const [i, [x, y, size, version]] of [[-66, -3, 0.95, 0], [66, -3, 0.95, 3], [-24, -7, 1.32, 2], [30, -7, 1.24, 0], [0, -9, 1.5, 3], [-62, 11, 0.5, 2], [60, 11, 0.5, 0], [-22, 14, 0.42, 3], [24, 14, 0.4, 2]].entries()) {
    const front = i > 4;
    const ice = still(scene, 'spires', at.x + x * at.scale, ground + y, version).setOrigin(0.5, 1).setScale(size * 0.6, 0).setDepth(front ? FRONT : BACK).setFlipX(x > 0);
    scene.tweens.chain({ targets: ice, onComplete: () => ice.destroy(), tweens: [{ scaleX: size, scaleY: size, delay: i * ms * 0.03, duration: ms * 0.16, ease: 'Back.easeOut' }, { alpha: 0, delay: ms * (0.6 - i * 0.03), duration: ms * 0.2 }] });
  }
  frost(scene, at.x, ground + 6, 90, 14, ms);
}

/** Divine Favor II: the stars themselves form a crown, and one of them shines on someone. */
export function starSign(scene: Phaser.Scene, at: Target, ms: number) {
  const top = Math.max(84, at.y - 66);
  const signs = [[-150, 12], [-104, -16], [-58, 6], [0, -22], [58, 6], [104, -16], [150, 12]].map(([x, y]) => at2(Phaser.Math.Clamp(at.x + x, 16, WIDE - 16), top + y));
  const shine = (g: Pen, x: number, y: number, r: number, turn = 0) => { for (const [k, tint, alpha] of [[1.5, 0xffd23e, 0.3], [1, 0xfff6c8, 1]]) g.fillStyle(tint, alpha).fillPoints(many(8, (i) => { const far = i % 2 ? r * 0.2 * k : r * k; return at2(x + Math.cos(turn + (i / 8) * TURN) * far, y + Math.sin(turn + (i / 8) * TURN) * far); }), true); };
  film(scene, ms, (g, t) => {
    if (t > 0.94) return;
    signs.forEach((s, i) => {
      const k = since(t, i * 0.05, 0.08);
      if (!k) return;
      const next = signs[i + 1];
      const line = since(t, i * 0.05 + 0.05, 0.06);
      if (next && line) g.lineStyle(1.6, 0xb8c8ff, 0.8 * seen(t)).lineBetween(s.x, s.y, s.x + (next.x - s.x) * line, s.y + (next.y - s.y) * line);
      shine(g, s.x, s.y, (i === 3 ? 26 : 10 + Math.sin(t * 24 + i) * 2.5) * k * seen(t));
    });
    // Light falls from the brightest one alone, narrow at the star.
    const fall = since(t, 0.4, 0.12) * seen(t);
    const star = signs[3];
    if (fall) for (const [w, alpha] of [[62, 0.16], [40, 0.2], [18, 0.26]]) g.fillStyle(0xfff0a0, alpha * fall).fillTriangle(star.x, star.y, at.x - w, low(at), at.x + w, low(at));
  }, BACK);
}

/** Resurrect: the sun comes up behind them, and the sign of life hangs before it. */
export function sunrise(scene: Phaser.Scene, at: Target, ms: number) {
  dim(scene, 0x2a1030, 0.8, ms);
  film(scene, ms, (g, t) => {
    const up = Easing.Cubic.Out(Math.min(1, t * 2));
    const [y, a] = [low(at) + 40 - up * 78, seen(t)];
    for (let i = 0; i < 20; i++) { const [q, far] = [-Math.PI + (i / 19) * Math.PI + Math.sin(t * 3) * 0.04, 420]; g.fillStyle(i % 2 ? 0xff9a5a : 0xffd27a, 0.4 * up * a).fillTriangle(at.x, y, at.x + Math.cos(q - 0.045) * far, y + Math.sin(q - 0.045) * far, at.x + Math.cos(q + 0.045) * far, y + Math.sin(q + 0.045) * far); }
    for (const [r, tint] of [[104, 0xff7a4a], [92, 0xffb04a], [78, 0xffe07a], [60, 0xfff6cf]]) g.fillStyle(tint, a).fillCircle(at.x, y, r * up);
  }, BACK);
  film(scene, ms, (g, t) => {
    const k = Easing.Back.Out(since(t, 0.2, 0.2));
    const a = Math.min(1, (0.72 - t) * 8);
    if (!k || a <= 0) return;
    // It sinks into them, and they breathe.
    const go = since(t, 0.5, 0.2);
    const [x, y, s] = [at.x, 92 + go * (at.y - 92), k * (1 - go * 0.6)];
    for (const [fat, tint, alpha] of [[17, 0xffd23e, 0.3], [11, 0x8a4a10, 1], [6.5, 0xffd23e, 1], [2.2, 0xfffbe0, 1]]) g.lineStyle(fat * s, tint, alpha * a).strokeEllipse(x, y - 19 * s, 24 * s, 34 * s).lineBetween(x, y - 2 * s, x, y + 42 * s).lineBetween(x - 21 * s, y + 8 * s, x + 21 * s, y + 8 * s);
  });
  scene.time.delayedCall(ms * 0.7, () => { for (const i of [0, 1, 2]) scene.time.delayedCall(i * 130, () => shockwave(scene, at.x, low(at), i % 2 ? WHITE : 0xffd27a, 460, 520)); });
}

/** Vanish: a whirl of leaves, and nobody is left in it. */
export function leaves(scene: Phaser.Scene, at: Target, ms: number) {
  const all = many(110, (i) => ({ a: i * 2.4, u: some(0, 1), size: some(5, 10), spin: some(-9, 9), tint: [0x4fae3a, 0x2f7a2c, 0xa8c83c, 0xd89a2c][i % 4], start: some(0, 0.22) }));
  const whirl = (front: boolean) => (g: Pen, t: number) => { for (const l of all) {
    const k = since(t, l.start, 0.76);
    if (!k || k === 1) continue;
    const a = l.a + k * 15;
    if (Math.sin(a) > 0 !== front) continue;
    const blow = since(k, 0.66, 0.34);
    const r = (28 + l.u * 34) * Math.min(1, k * 5) + blow * 190;
    const [x, y, turn] = [at.x + Math.cos(a) * r, low(at) - l.u * 122 * at.scale - blow * 34 + Math.sin(a) * r * 0.26, l.spin * k * 3];
    const [c, s] = [Math.cos(turn) * l.size, Math.sin(turn) * l.size];
    const leaf = (m: number) => [at2(x - c * m, y - s * m), at2(x - s * 0.5 * m, y + c * 0.5 * m), at2(x + c * m, y + s * m), at2(x + s * 0.5 * m, y - c * 0.5 * m)];
    g.fillStyle(0x16300f, 1 - blow).fillPoints(leaf(1.3), true).fillStyle(l.tint, 1 - blow).fillPoints(leaf(1), true);
  } };
  film(scene, ms, whirl(true));
  film(scene, ms, whirl(false), BACK);
}

/** Shadow Step: a door of darkness opens, and closes behind them. */
export function darkDoor(scene: Phaser.Scene, at: Target, ms: number) {
  dim(scene, 0x0a0514, 0.55, ms);
  // Inside it, darkness turns and turns.
  const hole = darkBall(scene, 25).setDepth(BACK + 0.1).setScale(0);
  scene.time.delayedCall(ms * 0.85, () => hole.destroy());
  film(scene, ms, (g, t) => {
    const open = Easing.Cubic.Out(since(t, 0, 0.2)) * (1 - Easing.Cubic.In(since(t, 0.66, 0.2)));
    const [w, h, y] = [58 * open, 150, at.y - 6];
    if (w < 1) return;
    for (const [k, tint, a] of [[1.35, 0x7a2fc4, 0.35], [1.12, 0xc98bff, 1], [1, 0x07030c, 1]]) g.fillStyle(tint, a).fillEllipse(at.x, y, w * 1.7 * k, h * (k * 0.35 + 0.65));
    hole.setPosition(at.x, y).setScale(w * 0.0232, h * 0.0125);
  }, BACK);
  // Darkness spills out of it, curls round them and draws them in.
  for (let i = 0; i < 16; i++) { const a = i * 2.4; smoke(scene, at.x + Math.cos(a) * 58, at.y - 6 + Math.sin(a) * 66, { size: some(0.35, 0.7), ms: ms * 0.5, delay: ms * some(0.1, 0.4), rise: Math.sin(a) * 60, drift: -Math.cos(a) * 54, alpha: 0.85, depth: FRONT, tint: i % 2 ? 0x4a2278 : 0x1c0a30 }); }
}

/** Combustion: they glow through cracks from the inside, and then jets of fire break out of them. */
export function burstOut(scene: Phaser.Scene, at: Target, ms: number) {
  dim(scene, 0x3a0a04, 0.75, ms);
  const cracks = many(9, (i) => { const a = (i / 9) * TURN + 0.3; return many(6, (k) => at2(at.x + Math.cos(a) * k * 5 + some(-4, 4), at.y + 4 + Math.sin(a) * k * 9 + some(-4, 4))); });
  const jets = many(9, (i) => ({ a: (i / 9) * TURN + 0.3, start: 0.3 + ((i * 4) % 9) * 0.03, long: some(100, 150) }));
  film(scene, ms, (g, t) => {
    const heat = since(t, 0, 0.28);
    const a = 1 - since(t, 0.72, 0.18);
    for (const [fat, tint] of [[5, 0xb02c10], [2.8, 0xff8a26], [1.2, 0xfff0a0]]) for (const c of cracks) { g.lineStyle(fat, tint, a); for (let k = 1; k < c.length; k++) { const s = Phaser.Math.Clamp(heat * 6 - k + 1, 0, 1); if (s) g.lineBetween(c[k - 1].x, c[k - 1].y, c[k - 1].x + (c[k].x - c[k - 1].x) * s, c[k - 1].y + (c[k].y - c[k - 1].y) * s); } }
  });
  for (const j of jets) {
    const jet = moving(scene, 'tongue', at.x + Math.cos(j.a) * 14, at.y + Math.sin(j.a) * 22).setOrigin(0.5, 1).setRotation(j.a + Math.PI / 2).setDepth(FRONT).setScale(0.2, 0);
    const size = j.long / 112;
    scene.tweens.chain({ targets: jet, onComplete: () => jet.destroy(), tweens: [
      { scaleX: size * 0.62, scaleY: size * 1.15, delay: ms * j.start, duration: 110, ease: 'Quad.easeOut', onStart: () => sparks(scene, jet.x, jet.y, 4, 60) },
      { scaleY: size, duration: ms * 0.13, ease: 'Sine.easeInOut' },
      { scaleX: 0, scaleY: size * 0.4, alpha: 0.6, duration: ms * 0.16, ease: 'Quad.easeIn' },
    ] });
  }
  scene.time.delayedCall(ms * 0.55, () => flame(scene, at.x, low(at) + 4, { size: 0.5, ms: ms * 0.4 }));
  scene.time.delayedCall(ms * 0.3, () => scene.cameras.main.shake(620, 0.013));
}

/** Shock: balls of lightning hang round someone and spit at them. */
export function sparkBalls(scene: Phaser.Scene, at: Target, ms: number) {
  const g = alive(scene, 45, (p) => { const now = scene.time.now / 260; for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TURN + now;
    const [x, y] = [at.x + Math.cos(a) * 56, at.y + Math.sin(a) * 38];
    jag(p, { x, y }, { x: at.x + some(-14, 14), y: at.y + some(-24, 24) }, 8, 1.8);
    p.fillStyle(0xffb52e, 0.5).fillCircle(x, y, 13).fillStyle(0xffe45c, 1).fillCircle(x, y, 8.5 + some(-1, 1)).fillStyle(WHITE, 1).fillCircle(x, y, 5);
  } });
  scene.tweens.add({ targets: g, alpha: 0, delay: ms * 0.7, duration: ms * 0.25, onComplete: () => g.destroy() });
}

/** Lightning Bolt: a spear of lightning that goes straight through, from one edge of the picture to the other. */
export function lightningSpear(scene: Phaser.Scene, at: Target, might: number, ms: number, dir: number) {
  const [from, to] = dir > 0 ? [-20, WIDE + 20] : [WIDE + 20, -20];
  const g = alive(scene, 40, (p) => {
    for (let i = 0; i < 1 + might; i++) jag(p, { x: from, y: at.y - 16 + some(-6, 6) }, { x: to, y: at.y + some(-10, 10) * might }, 7 + might * 2, 2.4 + might * 0.8);
    // Its point, driving on out of the far side of them.
    const tip = at.x + dir * (64 + might * 14);
    const s = 12 + might * 5;
    for (const [k, tint] of [[1.5, 0xffb52e], [1.15, 0xffe45c], [0.7, WHITE]]) p.fillStyle(tint, k > 1.2 ? 0.55 : 1).fillPoints([at2(tip + dir * s * 1.9 * k, at.y - 7), at2(tip - dir * s * 0.7, at.y - 7 - s * k), at2(tip, at.y - 7), at2(tip - dir * s * 0.7, at.y - 7 + s * k)], true);
  });
  const light = glow(scene, 90 + might * 24, 0xffe45c, 0.3).setPosition(at.x, at.y).setDepth(FRONT);
  scene.tweens.add({ targets: [g, light], alpha: 0, delay: ms * (0.3 + might * 0.07), duration: 260, onComplete: () => { g.destroy(); light.destroy(); } });
}
