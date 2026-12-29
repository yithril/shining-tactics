import Phaser from 'phaser';
import { at2, BACK, film, FRONT, glow, jag, many, seen, shockwave, since, TURN, type Pen } from './spellFx';

/** The one big idea a spell is remembered by: a firebird, a falling sun, a serpent. */
type Target = { x: number; y: number; scale: number };
const [WIDE, HIGH] = [480, 270];
const WHITE = 0xffffff;
const some = Phaser.Math.FloatBetween;
const FIRE = [0x9c2413, 0xe85a1c, 0xffa03c, 0xffe07a, 0xfffbe0];
const low = (at: Target) => at.y + 56 * at.scale;

/** Fire standing side by side over the whole field. It spreads from whoever was hit. */
export function wallOfFire(scene: Phaser.Scene, at: Target, tall: number, ms: number) {
  const row = (high: number, base: number, tints: number[], depth: number, phase: number) => {
    const tips = many(82, () => some(0.65, 1.15));
    film(scene, ms, (g, t) => tints.forEach((tint, layer) => {
      const top = many(81, (i) => {
        const x = i * 6;
        const lit = Phaser.Math.Clamp((t * 1500 - Math.abs(x - at.x)) / 130, 0, 1) * Math.min(1, (1 - t) * 3.2);
        const wave = 0.68 + 0.2 * Math.sin(x * 0.045 + phase + t * 9) + 0.12 * Math.sin(x * 0.11 - t * 26);
        return at2(x + Math.sin(t * 40 + i) * 2, base - high * wave * lit * (1 - layer * 0.21) * (i % 2 ? tips[i] : 0.62 * tips[i]));
      });
      g.fillStyle(tint, layer ? 1 : 0.85).fillPoints([at2(0, base), ...top, at2(WIDE, base)], true);
    }), depth);
  };
  row(tall, 204, FIRE.slice(0, 4), BACK, 0);
  row(tall * 0.42, 216, FIRE.slice(1), FRONT, 2.4);
}

/** A bird of fire swoops in from whoever called it, spreads its wings over someone, and climbs away. */
export function phoenix(scene: Phaser.Scene, at: Target, ms: number, dir: number) {
  film(scene, ms, (g, t) => {
    const into = Phaser.Math.Easing.Cubic.Out(since(t, 0, 0.32));
    const away = Phaser.Math.Easing.Quadratic.In(since(t, 0.68, 0.32));
    const x = (dir > 0 ? -110 : WIDE + 110) * (1 - into) + at.x * into;
    const y = 40 * (1 - into) + (at.y - 26) * into - away * 230;
    const spread = 0.55 + 0.45 * into;
    const flap = Math.sin(t * 34) * 0.16;
    FIRE.slice(0, 4).forEach((tint, layer) => {
      const k = 1 - layer * 0.17;
      g.fillStyle(tint, 1);
      for (const way of [-1, 1]) for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + way * (0.42 + i * 0.2 * spread + flap);
        const far = (118 - i * 7) * k + Math.sin(t * 60 + i) * 4;
        const [rx, ry] = [x + way * 9, y - 2];
        const [nx, ny] = [Math.cos(a + 1.57) * 10 * k, Math.sin(a + 1.57) * 10 * k];
        const [mx, my] = [rx + Math.cos(a) * far * 0.62, ry + Math.sin(a) * far * 0.62];
        g.fillPoints([at2(rx, ry), at2(mx + nx, my + ny), at2(rx + Math.cos(a) * far, ry + Math.sin(a) * far), at2(mx - nx, my - ny)], true);
      }
      // Tail feathers stream behind.
      for (let i = -2; i <= 2; i++) g.fillTriangle(x - 7 * k + i * 4, y + 16, x + 7 * k + i * 4, y + 16, x + i * 19 + Math.sin(t * 24 + i) * 9, y + 88 * k);
      g.fillEllipse(x, y + 6, 30 * k, 48 * k).fillCircle(x + dir * 5, y - 24, 13 * k);
      for (let i = 0; i < 3; i++) g.fillTriangle(x + dir * 3, y - 28, x - dir * 3, y - 24, x - dir * (15 + i * 8) * k, y - 48 + i * 8);
    });
    g.fillStyle(0x7a1a08, 1).fillTriangle(x + dir * 14, y - 29, x + dir * 14, y - 19, x + dir * 29, y - 21).fillCircle(x + dir * 9, y - 27, 2.4);
  });
  scene.time.delayedCall(ms * 0.3, () => { shockwave(scene, at.x, low(at), FIRE[3], 420, 520); scene.cameras.main.shake(380, 0.014); });
}

/** A small sun comes down on someone. */
export function fallingSun(scene: Phaser.Scene, at: Target, ms: number) {
  film(scene, ms, (g, t) => {
    const k = t * t;
    const [x, y, r] = [240 + (at.x - 240) * t, -90 + (at.y + 88) * k, 34 + 58 * t];
    for (const [s, tint, a] of [[1.7, FIRE[1], 0.22], [1.35, FIRE[1], 0.4]]) g.fillStyle(tint, a).fillCircle(x, y, r * s);
    FIRE.forEach((tint, layer) => {
      const s = 1 - layer * 0.15;
      g.fillStyle(tint, 1).fillPoints(many(48, (i) => { const a = (i / 48) * TURN + t * 2; const far = r * s * (i % 2 ? 1.22 + 0.1 * Math.sin(t * 50 + i) : 0.98); return at2(x + Math.cos(a) * far, y + Math.sin(a) * far); }), true);
    });
  });
  scene.time.delayedCall(ms * 0.96, () => { scene.cameras.main.flash(360, 255, 240, 200); scene.cameras.main.shake(900, 0.02); for (let i = 0; i < 3; i++) scene.time.delayedCall(i * 120, () => shockwave(scene, at.x, low(at), FIRE[2 + i], 640, 620)); });
}

/** A blast: white fire, then smoke, and bits flying. */
export function blast(scene: Phaser.Scene, at: { x: number; y: number }, size: number, ms: number) {
  const puffs = many(20, (i) => ({ a: i * 2.4, far: some(0.3, 1), r: some(0.3, 0.5) }));
  const bits = many(18, () => ({ a: some(-3, -0.14), far: some(1.3, 2.7), side: some(3, 6) }));
  film(scene, ms, (g, t) => {
    const out = Phaser.Math.Easing.Cubic.Out(Math.min(1, t * 2.6));
    const rise = t * size * 0.7;
    // Every layer cools in its turn, so dark smoke is left.
    [[1.15, 0x2c2630, 1], [1, 0x5d5560, 0.85], [0.92, FIRE[1], 0.62], [0.74, FIRE[3], 0.4], [0.5, FIRE[4], 0.24]].forEach(([k, tint, lasts]) => {
      const a = Phaser.Math.Clamp((lasts - t) * 5, 0, 1);
      if (a) for (const p of puffs) g.fillStyle(tint, a).fillCircle(at.x + Math.cos(p.a) * p.far * size * out, at.y + Math.sin(p.a) * p.far * size * 0.72 * out - rise, p.r * size * k * (0.4 + out * 0.6));
    });
    for (const b of bits) { const k = Math.min(1, t * 1.6); if (k < 1) g.fillStyle(k < 0.4 ? FIRE[3] : 0x3a2c28, 1).fillRect(at.x + Math.cos(b.a) * b.far * size * k, at.y + Math.sin(b.a) * b.far * size * k + 120 * k * k, b.side, b.side); }
  });
  shockwave(scene, at.x, at.y + size * 0.7, FIRE[3], size * 4.4, 420);
  scene.cameras.main.shake(260, 0.012);
}

/** The cloud that stands over the place after the biggest bomb of all. */
export function mushroom(scene: Phaser.Scene, at: Target, ms: number) {
  scene.cameras.main.flash(700, 255, 250, 235);
  scene.cameras.main.shake(1500, 0.02);
  for (let i = 0; i < 4; i++) scene.time.delayedCall(i * 170, () => shockwave(scene, at.x + 40, 196, i % 2 ? WHITE : FIRE[2], 820, 760));
  const cap = many(26, (i) => ({ a: i * 2.4, far: Math.sqrt((i + 1) / 26), r: some(24, 36) }));
  film(scene, ms, (g, t) => {
    const up = Phaser.Math.Easing.Sine.Out(Math.min(1, t * 1.9));
    const [x, y, a] = [at.x + 40, 188 - up * 118, Math.min(1, (1 - t) * 3.4)];
    [0x35202a, 0x7d3a2c, 0xd8581e, 0xffa03c, 0xffe07a].forEach((tint, layer) => {
      const heat = layer < 2 ? 1 : Phaser.Math.Clamp((1.05 - layer * 0.1 - t) * 4, 0, 1);
      if (!heat) return;
      const k = 1 - layer * 0.15;
      g.fillStyle(tint, a * heat);
      for (let i = 0; i < 13; i++) g.fillCircle(x + Math.sin(i * 1.9 + t * 9) * 9, 206 - (i / 12) * (206 - y), (20 + Math.abs(i - 6) * 1.7) * k);
      for (let i = -5; i <= 5; i++) g.fillCircle(x + i * 27 * up, 206 - Math.abs(Math.sin(i * 2 + t * 5)) * 7, 19 * k);
      for (const c of cap) g.fillCircle(x + Math.cos(c.a + t) * c.far * 104 * up, y + Math.sin(c.a + t) * c.far * 36 * up - layer * 3, c.r * k * (0.5 + up * 0.5));
    });
  }, BACK);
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
  const lie = (x: number, t: number) => at.y - 16 + Math.sin(x * 0.03 + t * 7) * 34;
  film(scene, ms, (g, t) => {
    const head = (dir > 0 ? -60 : WIDE + 60) + dir * t * 1050;
    const body = many(44, (i) => { const x = head - dir * i * 11; return at2(x, lie(x, t) + (i % 2 ? 5 : -5) + some(-3, 3)); });
    for (const [fat, tint, a] of [[30, 0xffb52e, 0.3], [19, 0xe89a14, 1], [12, 0xffe45c, 1], [5, 0xfffdf0, 1]]) for (let i = 0; i < 43; i++) g.lineStyle(fat * (1 - i / 50), tint, a).lineBetween(body[i].x, body[i].y, body[i + 1].x, body[i + 1].y);
    for (let i = 3; i < 40; i += 4) jag(g, body[i], { x: body[i].x - dir * some(8, 30), y: body[i].y + (i % 8 < 4 ? -1 : 1) * some(26, 52) }, 8, 1.6);
    const [x, y] = [head, body[0].y];
    const p = (dx: number, dy: number) => at2(x + dir * dx, y + dy);
    // Its open mouth, horns and burning eye.
    for (const [s, tint] of [[1.18, 0xe89a14], [1, 0xffe45c], [0.7, 0xfffbd0]]) g.fillStyle(tint, 1).fillPoints([p(-18 * s, -13 * s), p(4 * s, -22 * s), p(48 * s, -13 * s), p(50 * s, -5 * s), p(14 * s, 0), p(42 * s, 16 * s), p(36 * s, 22 * s), p(0, 17 * s), p(-18 * s, 11 * s)], true).fillPoints([p(-2, -15 * s), p(-46 * s, -38 * s), p(-15 * s, -8 * s)], true).fillPoints([p(-4, 8 * s), p(-40 * s, 26 * s), p(-15 * s, 4 * s)], true);
    g.fillStyle(0x7a1a08, 1).fillTriangle(x + dir * 9, y - 16, x + dir * 22, y - 13, x + dir * 11, y - 9);
    for (let i = 0; i < 4; i++) g.fillStyle(WHITE, 1).fillTriangle(x + dir * (20 + i * 7), y - 4, x + dir * (25 + i * 7), y - 5, x + dir * (22 + i * 7), y + 4);
  });
  scene.time.delayedCall(ms * 0.36, () => { scene.cameras.main.flash(180, 255, 250, 210); scene.cameras.main.shake(520, 0.018); });
}

/** Rain lashing down over the whole place. */
export function rain(scene: Phaser.Scene, ms: number) {
  const drops = many(130, () => ({ x: some(0, WIDE + 60), start: Math.random(), long: some(12, 26) }));
  film(scene, ms, (g, t) => { for (const d of drops) { const y = ((d.start + t * 6) % 1) * 250 - 30; g.lineStyle(1.5, 0x9cc4ec, 0.65 * seen(t)).lineBetween(d.x - y * 0.22, y, d.x - (y + d.long) * 0.22, y + d.long); } });
}

/** A serpent of venom winds up around someone, rears, and bites. */
export function venomSnake(scene: Phaser.Scene, at: Target, ms: number) {
  const spine = (k: number, t: number) => { const a = k * TURN * 2.7 + t * 5; const r = 58 - k * 22; return { x: at.x + Math.cos(a) * r, y: low(at) + 2 - k * 96 * at.scale + Math.sin(a) * r * 0.3, front: Math.sin(a) > 0 }; };
  const draw = (front: boolean) => (g: Pen, t: number) => {
    const long = Math.min(1, t * 2.4);
    const a = Math.min(1, (1 - t) * 4);
    for (const [fat, tint] of [[17, 0x16300a], [13, 0x4f9a22], [6, 0xb4e04a]]) for (let i = 0; i < 90 * long; i++) {
      const p = spine(i / 90, t);
      if (p.front === front) g.fillStyle(fat === 13 && i % 9 < 3 ? 0x2c6a14 : tint, a).fillCircle(p.x, p.y - (fat === 6 ? 2 : 0), (fat / 2) * Math.min(1, 0.25 + i / 18));
    }
  };
  film(scene, ms, draw(false), BACK);
  film(scene, ms, (g, t) => {
    draw(true)(g, t);
    const a = Math.min(1, (1 - t) * 4);
    const from = spine(Math.min(1, t * 2.4), t);
    // It draws back, then strikes at the face.
    const rear = since(t, 0.36, 0.14);
    const bite = Phaser.Math.Easing.Cubic.In(since(t, 0.54, 0.07)) * (1 - since(t, 0.72, 0.14));
    const [x, y] = [from.x + (at.x + 58 - from.x) * rear - bite * 46, from.y + (at.y - 56 - from.y) * rear + bite * 34];
    for (const [fat, tint] of [[17, 0x16300a], [13, 0x4f9a22], [6, 0xb4e04a]]) g.lineStyle(fat, tint, a).lineBetween(from.x, from.y, x, y).fillStyle(tint, a).fillCircle(from.x, from.y, fat / 2);
    const gape = 4 + rear * 11 - bite * 6;
    for (const [s, tint] of [[1.2, 0x16300a], [1, 0x4f9a22]]) g.fillStyle(tint, a).fillEllipse(x + 4, y, 27 * s, 23 * s).fillTriangle(x + 6, y - 10 * s, x + 4, y + 3 * s, x - 25 * s, y - 3 - gape * 0.3).fillTriangle(x + 6, y - 1, x + 4, y + 11 * s, x - 21 * s, y + gape);
    g.fillStyle(WHITE, a).fillTriangle(x - 20, y - 3, x - 14, y - 4, x - 18, y + 8).fillTriangle(x - 11, y - 4, x - 6, y - 5, x - 9, y + 5).fillStyle(0xffe45c, a).fillCircle(x - 1, y - 6, 3.6).fillStyle(0x16300a, a).fillRect(x - 2, y - 9, 1.8, 6);
  });
  scene.time.delayedCall(ms * 0.61, () => { shockwave(scene, at.x, at.y - 14, 0xb4e04a, 260, 420); scene.cameras.main.shake(220, 0.01); });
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
    for (const s of shards) {
      const d = ((s.start + t * s.fast) % 1) * far;
      if (d > far * reach) continue;
      const long = s.long * (0.6 + d / 420);
      const [p, n, e] = [spot(s.a * open, d), spot(s.a * open, d - long), spot(s.a * open, d + long)];
      const w = long * 0.24;
      for (const [k, tint] of [[1.5, 0x1f5fa8], [1, 0x9be2ff]]) g.fillStyle(tint, a).fillPoints([at2(n.x, n.y), at2(p.x, p.y - w * k), at2(e.x, e.y), at2(p.x, p.y + w * k)], true);
      g.lineStyle(1.5, WHITE, a).lineBetween(n.x, n.y, e.x, e.y);
    }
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
