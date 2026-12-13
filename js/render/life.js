'use strict';
// Scenery life, drawn: the animals, leaves, embers, smoke and light js/data/life.js puts on a screen.
// Nearly everything is a pure function of the game clock (no state, nothing allocated per frame);
// only the sitting birds and the bending grass remember anything. Decor (js/render/decor.js) calls
// prepare when a screen is entered, drawBack right after the back decoration and drawFront right
// after the front decoration. Reduce motion (the comfort setting) stills all of it: the birds sit,
// the grass stands, the lamps glow evenly, and nothing flies or falls.

const LIFE_IMG = {};       // sprite name -> loaded image (or a tinted canvas)
const LIFE_ASKED = {};
const LIFE_GLOW = { warm: '255,176,84', cool: '120,196,255', green: '176,232,96' };
const LIFE_FALL_TOP = GROUND - 340;   // falling bits enter here
const LIFE_TAU = Math.PI * 2;
const LIFE_BEND = 0.85;    // how far a plant's top gives for the lean of the old whole-piece swing
const LIFE_BANDS = 6;      // at most this many sheared bands in a bending plant
const LIZARD_RUN = ['lizard2', 'lizard3', 'lizard4'];   // a lizard's dash

// The sprites a screen's life (screenLife) draws: what Life.prepare asks for, and what the loading screen
// decodes ahead for the first screens (js/preload.js).
function lifeSprites(list) {
  const out = [];
  for (const a of list) {
    const K = LIFE_KIND[a.kind];
    if (a.t === 'fl') K.frames.forEach((f) => out.push(f));
    else if (a.t === 'pe') { [K.stand, K.peck, K.hop, K.rise].concat(K.fly).forEach((f) => out.push(f)); }
    else if (a.t === 'cr') K.fly.forEach((f) => out.push(f));
    else if (a.t === 'crab') ['crab1', 'crab2', 'crab3', 'crab4'].forEach((f) => out.push(f));
    else if (a.t === 'frog') out.push('frog1', 'frog2');
    else if (a.t === 'squirrel') ['squirrel1', 'squirrel2', 'squirrel3', 'squirrel4'].forEach((f) => out.push(f));
    else if (a.t === 'gust') out.push(a.sand ? 'sand_streak' : 'snow_streak', a.sand ? 'sand_curl' : 'snow_curl');
    else if (a.t === 'lizard') LIZARD_RUN.concat('lizard1').forEach((f) => out.push(f));
    else if (a.t === 'fa' || a.t === 'ri') out.push(a.s);
    else if (a.t === 'smoke') ['smoke1', 'smoke2', 'smoke3', 'smoke4'].forEach((f) => out.push(f));
    else if (a.t === 'fish') [a.spr, 'splash1', 'splash2', 'splash3', 'ripple'].forEach((f) => out.push(f));
  }
  return out;
}

const Life = {
  sc: null, list: [], birds: [], sway: [], anim: [], lights: [], glow: null, W: VW, K: 0, oy: 0,

  ask(name) {
    if (LIFE_ASKED[name] || typeof Image === 'undefined') return;
    LIFE_ASKED[name] = 1;
    const img = new Image();
    img.onload = () => { LIFE_IMG[name] = img; if (name.startsWith('smoke')) LIFE_IMG[name + 'd'] = this.tinted(img, 'rgba(26,18,16,0.8)'); };
    artSrc(img, 'assets/props/lf_' + name + '.webp');
  },
  tinted(img, col) {
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const c = cv.getContext('2d'); c.drawImage(img, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = col; c.fillRect(0, 0, cv.width, cv.height);
    return cv;
  },
  // the soft discs of light, painted once
  glows() {
    const out = {};
    for (const k in LIFE_GLOW) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, `rgba(${LIFE_GLOW[k]},0.85)`); g.addColorStop(0.35, `rgba(${LIFE_GLOW[k]},0.34)`); g.addColorStop(1, `rgba(${LIFE_GLOW[k]},0)`);
      c.fillStyle = g; c.fillRect(0, 0, 64, 64); out[k] = cv;
    }
    return out;
  },

  // Called by Decor.build: on entering a screen, and again as its images arrive.
  prepare(sc, k, dec) {
    if (typeof document === 'undefined') return;
    if (!this.glow) this.glow = this.glows();
    if (this.sc !== sc) {
      this.sc = sc; this.W = sc.w || VW;
      this.list = screenLife(sc); this.lights = screenLights(sc);
      this.birds = this.list.filter((a) => a.t === 'pe').map((a) => ({ a, st: 0, t: 0, x: a.x, y: a.y, dir: 1, x0: 0, y0: 0 }));
      for (const f of lifeSprites(this.list)) this.ask(f);
    }
    // banners: every painted frame of the cloth on a canvas of its own, washed like the strip
    this.anim = [];
    for (const it of dec.back) {
      const A = DECOR_ANIM[it.id];
      if (!A) continue;
      A[0].forEach((f) => this.ask(f));
      this.anim.push({ it, seq: A[0], fps: A[1], s: it.h / LIFE_SPR[A[0][0]][1], ph: it.x * 0.13 });
    }
    // the pieces that sway, each on a small canvas of its own, washed like the strip they were left out of
    const old = this.sway; this.sway = [];
    const wash = Decor.wash(sc);
    for (const layer of ['back', 'front']) for (const it of dec[layer]) {
      const img = DECOR_IMG[it.id];
      if (!DECOR_SWAY[it.id] || !img) continue;
      const cv = document.createElement('canvas'); cv.width = Math.max(2, Math.round(it.w * k)); cv.height = Math.max(2, Math.round(it.h * k));
      const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high';
      if (it.flip) { c.translate(cv.width, 0); c.scale(-1, 1); }
      c.drawImage(img, 0, 0, cv.width, cv.height);
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop';
      for (const col of wash) { c.fillStyle = col; c.fillRect(0, 0, cv.width, cv.height); }
      if (layer === 'front') { c.fillStyle = `rgba(8,10,18,${DECOR_FRONT_DARK})`; c.fillRect(0, 0, cv.width, cv.height); }
      const was = old.find((o) => o.it === it);
      const bend = DECOR_BEND[it.id] || DECOR_BEND_DEF;
      // rows of the small canvas: [0, rest) bend, [rest, height) is the foot and stays still
      this.sway.push({ it, cv, front: layer === 'front', ang: was ? was.ang : 0, vel: was ? was.vel : 0, stiff: Math.min(1, 42 / it.h),
        rest: Math.round(cv.height * (1 - bend[0])), give: bend[1] * (1 - bend[0]) * it.h * LIFE_BEND });
    }
  },

  // One sprite, its anchor at x, y. s: scale, flip: facing left, rot: radians.
  spr(ctx, name, x, y, s, flip, rot) {
    const img = LIFE_IMG[name], d = LIFE_SPR[name.endsWith('d') && !LIFE_SPR[name] ? name.slice(0, -1) : name];
    if (!img || !d) return;
    const w = d[0] * s, h = d[1] * s;
    if (!flip && !rot) { ctx.drawImage(img, x - d[2] * w, y - d[3] * h, w, h); return; }
    ctx.translate(x, y); if (flip) ctx.scale(-1, 1); if (rot) ctx.rotate(rot);
    ctx.drawImage(img, -d[2] * w, -d[3] * h, w, h);
    if (rot) ctx.rotate(-rot); if (flip) ctx.scale(-1, 1); ctx.translate(-x, -y);
  },
  light(ctx, kind, x, y, r, a) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
    ctx.drawImage(this.glow[kind], x - r, y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  },
  hash(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); },

  // ---------------------------------------------------------------- behind the walkers
  drawBack(ctx) {
    if (!this.glow || this.sc !== Game.screen) return;
    const T = Game.t, calm = Settings.calm, dt = Math.min(0.05, Render.dt || 0), cam = Render.camX || 0, lo = cam - 70, hi = cam + VW + 70, W = this.W;
    if (!calm) for (const a of this.list) {
      if (a.t === 'smoke') this.smoke(ctx, a, T);
      else if (a.t === 'cr') this.cross(ctx, a, T, W, lo, hi);
      else if (a.t === 'fish') this.fish(ctx, a, T);
    }
    // lamp and brazier light
    for (const L of this.lights) {
      if (L[0] < lo || L[0] > hi) continue;
      const f = calm ? 0.85 : 0.8 + 0.13 * Math.sin(T * 11 + L[0]) + 0.07 * Math.sin(T * 23.7 + L[0] * 1.3);
      this.light(ctx, L[2], L[0], L[1], L[3] * (0.94 + f * 0.08), 0.5 * f);
    }
    for (const n of this.anim) if (n.it.x > lo && n.it.x < hi) this.spr(ctx, n.seq[calm ? 0 : Math.floor(T * n.fps + n.ph) % n.seq.length], n.it.x, n.it.y, n.s, n.it.flip, 0);
    this.drawSway(ctx, false, 0, dt, calm, T);
    for (const b of this.birds) this.bird(ctx, b, T, dt, calm);
    if (calm) return;
    for (const a of this.list) {
      if (a.t === 'fl') this.flutter(ctx, a, T, lo, hi);
      else if (a.t === 'crab') this.crab(ctx, a, T);
      else if (a.t === 'lizard') this.lizard(ctx, a, T, lo, hi);
      else if (a.t === 'frog') this.frog(ctx, a, T);
    }
  },

  // Squirrels: over the things standing on the ground (signs, lamp posts, ore veins), so one that stops beside
  // a post is not hidden behind it; still behind the townsfolk, the creatures and the hero (js/render/render.js).
  drawGround(ctx) {
    if (!this.glow || this.sc !== Game.screen || Settings.calm) return;
    const T = Game.t;
    for (const a of this.list) if (a.t === 'squirrel') this.squirrel(ctx, a, T);
  },

  // ---------------------------------------------------------------- in front of them
  drawFront(ctx, cam) {
    if (!this.glow || this.sc !== Game.screen) return;
    const T = Game.t, calm = Settings.calm, W = this.W;
    this.drawSway(ctx, true, -(cam - (W - VW) / 2) * DECOR_PARALLAX, Math.min(0.05, Render.dt || 0), calm, T);
    if (calm) return;
    const lo = cam - 30, hi = cam + VW + 30;
    for (const a of this.list) {
      if (a.t === 'fa') {
        const H = a.y - LIFE_FALL_TOP, d = (T * a.v + a.ph * H) % H;
        let x = a.x + Math.sin(T * 1.1 + a.ph * 40) * 14 + d * (a.blown ? 1.7 : 0.25);
        x = ((x % W) + W) % W;
        if (x < lo || x > hi) continue;
        ctx.globalAlpha = Math.min(1, d / 30, (H - d) / 12) * 0.95;
        this.spr(ctx, a.s, x, LIFE_FALL_TOP + d, a.k, false, Math.sin(T * 1.7 + a.ph * 30) * 0.9 + (a.blown ? T * 2.2 : 0) + a.ph * 6);
      } else if (a.t === 'ri') {
        const H = a.box ? 64 : 150, d = (T * a.v + a.ph * H) % H, x = a.x + Math.sin(T * 1.4 + a.ph * 40) * 7 + d * 0.12;
        if (x < lo || x > hi) continue;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, d / 10, (H - d) / 40) * (0.72 + 0.28 * Math.sin(T * 9 + a.ph * 50));
        this.spr(ctx, a.s, x, a.y - d, a.k * (1 - d / H * 0.35), false, a.s === 'star' ? 0 : Math.sin(T + a.ph * 9) * 0.5);
        ctx.globalCompositeOperation = 'source-over';
      } else if (a.t === 'gust') {
        const u = ((T / 9 + a.ph) % 1) / 0.2;
        if (u >= 1) continue;
        ctx.globalAlpha = Math.sin(u * Math.PI) * 0.7;
        if (a.sand) this.spr(ctx, a.ph > 0.5 ? 'sand_streak' : 'sand_curl', cam - 90 + u * (VW + 180), a.y + Math.sin(u * 5 + a.ph * 9) * 4, a.ph > 0.5 ? 1.3 : 1.1, false, -0.04);
        else this.spr(ctx, a.ph > 0.5 ? 'snow_streak' : 'snow_curl', cam - 90 + u * (VW + 180), a.y + Math.sin(u * 6 + a.ph * 9) * 7, a.ph > 0.5 ? 1.25 : 1, false, -0.12);
      }
    }
    ctx.globalAlpha = 1;
  },

  // Grass and flowers: a slow lean in the wind, and a push from the hero's boots. The foot of the
  // painting stays planted; above it the plant bends, more the higher up (see bent).
  drawSway(ctx, front, dx, dt, calm, T) {
    const p = Game.player, cam = Render.camX || 0;
    this.K = Render.k; this.oy = Render.rowY || 0;   // where the screen's rows fall (bent)
    for (const s of this.sway) {
      if (s.front !== front) continue;
      const it = s.it, x = it.x + dx;
      if (x + it.w < cam || x - it.w > cam + VW) continue;   // out of view: nothing to draw, and it rests where it was
      if (calm) { ctx.drawImage(s.cv, x - it.w / 2, it.y - it.h, it.w, it.h); continue; }
      let want = (Math.sin(T * 1.3 + it.x * 0.05) * 0.03 + Math.sin(T * 2.9 + it.x * 0.11) * 0.012) * s.stiff;
      const reach = it.w / 2 + 12, d = Math.abs(p.x - x);
      if (d < reach && Math.abs(p.y - it.y) < 34 && Math.abs(p.vx) > 30) want += (p.vx > 0 ? 1 : -1) * 0.3 * (1 - d / reach) * s.stiff;
      s.vel += (want - s.ang) * 70 * dt; s.vel *= Math.max(0, 1 - 8 * dt); s.ang += s.vel * dt;
      this.bent(ctx, s, x, s.ang * s.give);
    }
  },

  // One swaying piece, its top pushed sideways by B (game units): the foot (rows rest and below, to
  // the nearest row of the screen) is drawn as it is, the rest in horizontal bands, each sheared so that a row at height u above the
  // foot (0 at the foot, 1 at the top) moves B * u * u. There are only as many bands as the curve
  // needs: one or two in a breeze, up to LIFE_BANDS when the hero runs through. Every edge where two
  // bands meet is put on a whole row of the screen's canvas (K pixels a unit, the world's y 0 on row
  // oy, set by drawSway), so the bands meet exactly: no seam opens and no row is painted twice.
  bent(ctx, s, x, B) {
    const it = s.it, cv = s.cv, cw = cv.width, ch = cv.height, k = ch / it.h, top = it.y - it.h, x0 = x - it.w / 2;
    const K = this.K || k, oy = this.oy || 0, foot = (Math.round((top + s.rest / k) * K + oy) - oy) / K, hb = foot - top;
    if (B < 0.15 && B > -0.15 || hb * K < 2) { ctx.drawImage(cv, x0, top, it.w, it.h); return; }
    ctx.drawImage(cv, 0, hb * k, cw, ch - hb * k, x0, foot, it.w, it.y - foot);
    const n = Math.min(LIFE_BANDS, Math.ceil(Math.sqrt(B < 0 ? -B : B) * 1.2));
    let yb = foot;
    for (let j = n - 1; j >= 0; j--) {
      const ya = j ? (Math.round((top + hb * j / n) * K + oy) - oy) / K : top;
      if (ya >= yb) continue;   // thinner than a row of the screen: the band above takes it
      const ua = (foot - ya) / hb, ub = (foot - yb) / hb, da = B * ua * ua, db = B * ub * ub;
      const c = (da - db) / (ya - yb), e = db - c * yb;
      ctx.transform(1, 0, c, 1, e, 0);
      ctx.drawImage(cv, 0, (ya - top) * k, cw, (yb - ya) * k, x0, ya, it.w, yb - ya);
      ctx.transform(1, 0, -c, 1, -e, 0);
      yb = ya;
    }
  },

  flutter(ctx, a, T, lo, hi) {
    const K = LIFE_KIND[a.kind];
    let ph = T * K.w + a.p1;
    if (K.dart) { const tt = T * 0.45 + a.p1, q = Math.floor(tt), f = Math.min(1, (tt - q) / 0.3); ph = (q + f * f * (3 - 2 * f)) * 2.1; }   // hover, dart, hover
    const x = a.x + K.rx * Math.sin(ph) + K.rx * 0.4 * Math.sin(ph * 2.3 + a.p2);
    if (x < lo || x > hi) return;
    let y = a.y + K.ry * Math.sin(ph * 1.7 + a.p2) + (K.dart || K.upright ? 0 : Math.sin(T * 9 + a.p1) * 1.6);
    if (y > GROUND - 5) y = GROUND - 5;
    const left = Math.cos(ph) + 0.92 * Math.cos(ph * 2.3 + a.p2) < 0;
    let al = 1;
    if (K.blink) { al = Math.sin(T * 1.6 + a.p2 * 3) * 1.6 + 0.3; if (al <= 0.04) return; if (al > 1) al = 1; }
    if (K.glow) this.light(ctx, K.glow, x, y, K.upright ? 15 + Math.sin(T * 5 + a.p1) * 2 : K.blink ? 9 : 10, (K.upright ? 0.5 : K.blink ? 0.6 : 0.22) * al);
    ctx.globalAlpha = K.upright ? 0.92 : al;
    this.spr(ctx, K.frames[Math.floor(T * K.fps + a.p1 * 3) % K.frames.length], x, y, 1, !K.upright && left, 0);
    ctx.globalAlpha = 1;
  },

  // A flyer crossing the view, then gone for a while.
  cross(ctx, a, T, W, lo, hi) {
    const K = LIFE_KIND[a.kind], v = K.v * (0.45 + a.s * 0.55), span = W + 200 + v * a.wait, d = (T * v + a.ph * span) % span;
    if (d > W + 200) return;
    const x = a.dir > 0 ? d - 100 : W + 100 - d;
    if (x < lo || x > hi) return;
    const bat = a.kind === 'bat', y = a.y + Math.sin(T * 0.8 + a.ph * 9) * 9 * a.s + (bat ? Math.sin(T * 5.3 + a.ph * 7) * 7 : 0);
    const glide = a.kind === 'gull' && Math.sin(T * 0.7 + a.ph * 20) > 0.1;
    if (a.s < 0.8) ctx.globalAlpha = 0.88;
    this.spr(ctx, glide ? K.fly[2] : K.fly[Math.floor(T * K.fps + a.ph * 6) % K.fly.length], x, y, a.s, a.dir < 0, 0);
    ctx.globalAlpha = 1;
  },

  // A sitting bird: pecks and hops, takes off when someone comes near, and comes back later.
  bird(ctx, b, T, dt, calm) {
    const a = b.a, K = LIFE_KIND[a.kind], ph = a.x * 0.37;
    if (calm) { this.spr(ctx, K.stand, a.x, a.y, 1, a.flip, 0); return; }
    if (b.st === 0) {
      const p = Game.player;
      let from = Math.abs(p.x - a.x) < LIFE_SPOOK && Math.abs(p.y - a.y) < 96 ? p.x : null;
      if (from === null) for (const u of Game.units) if (u.alive && u.kind === 'mob' && Math.abs(u.x - a.x) < 34 && Math.abs(u.y - a.y) < 70) { from = u.x; break; }
      if (from !== null) { b.st = 1; b.t = 0; b.dir = a.x >= from ? 1 : -1; b.x = a.x; b.y = a.y; }
      else {
        const tt = (T + ph) % 6, turn = Math.floor((T + ph) / 6) % 2 === 1, flip = a.flip !== turn;
        let f = K.stand, lift = 0;
        if (K.walk) { if (tt > 2 && tt < 2.7) f = K.peck; }
        else if ((tt > 1 && tt < 1.22) || (tt > 1.5 && tt < 1.72) || (tt > 4.4 && tt < 4.62)) f = K.peck;
        else if (!a.on && tt > 3.3 && tt < 3.56) { f = K.hop; lift = Math.sin((tt - 3.3) / 0.26 * Math.PI) * 3; }
        this.spr(ctx, f, a.x, a.y - lift, 1, flip, 0);
        return;
      }
    }
    b.t += dt;
    if (b.st === 1) {
      if (b.t < 0.14) { this.spr(ctx, K.rise, b.x, b.y - 8 - b.t * 30, 1, b.dir < 0, 0); return; }
      b.x += b.dir * K.v * dt; b.y -= K.v * 0.8 * dt;
      if (b.y < -60 || Math.abs(b.x - a.x) > 560) { b.st = 2; b.t = 0; return; }
      this.spr(ctx, K.fly[Math.floor(b.t * K.fps * 1.3) % K.fly.length], b.x, b.y - 10, 1, b.dir < 0, 0);
    } else if (b.st === 2) {
      if (b.t > 9 + (ph % 7) && Math.abs(Game.player.x - a.x) > 230) { b.st = 3; b.t = 0; b.dir = a.flip ? -1 : 1; b.x0 = a.x - b.dir * 250; b.y0 = a.y - 230; }
    } else {
      const u = b.t / 2.1;
      if (u >= 1) { b.st = 0; return; }
      const e = 1 - (1 - u) * (1 - u);
      this.spr(ctx, K.fly[Math.floor(b.t * K.fps) % K.fly.length], b.x0 + (a.x - b.x0) * u, b.y0 + (a.y - 10 - b.y0) * e, 1, b.dir < 0, 0);
    }
  },

  // A crab: along the sand, a pause, back again.
  crab(ctx, a, T) {
    const len = a.x1 - a.x0, per = len / 7 + 5, tt = (T / per + a.ph) % 1;
    const u = tt < 0.38 ? tt / 0.38 : tt < 0.5 ? 1 : tt < 0.88 ? 1 - (tt - 0.5) / 0.38 : 0, moving = (tt < 0.38) || (tt >= 0.5 && tt < 0.88);
    this.spr(ctx, moving ? 'crab' + (2 + Math.floor(T * 9) % 3) : 'crab1', a.x0 + len * u, a.y, 1, false, 0);
  },
  // A lizard: a quick dash out across the sand, a long still pause, a dash back the other way.
  lizard(ctx, a, T, lo, hi) {
    const len = a.x1 - a.x0, per = len / 45 + 7, tt = (T / per + a.ph) % 1;
    const out = tt < 0.1, back = tt >= 0.5 && tt < 0.6, u = out ? tt / 0.1 : tt < 0.5 ? 1 : back ? 1 - (tt - 0.5) / 0.1 : 0;
    const e = u * u * (3 - 2 * u), x = a.x0 + len * e;
    if (x < lo || x > hi) return;
    this.spr(ctx, out || back ? LIZARD_RUN[Math.floor(T * 16) % 3] : 'lizard1', x, a.y, 1, tt >= 0.5, 0);
  },
  // A frog: sits, and now and then leaps to its other spot.
  frog(ctx, a, T) {
    const tt = T / 7 + a.ph, cyc = Math.floor(tt), f = (tt - cyc) * 7, right = cyc % 2 === 0;
    if (f < 0.42) {
      const u = f / 0.42, x = right ? a.x + a.d * u : a.x + a.d * (1 - u);
      this.spr(ctx, 'frog2', x, a.y - 6 - Math.sin(u * Math.PI) * 11, 1, !right, 0);
    } else this.spr(ctx, 'frog1', right ? a.x + a.d : a.x, a.y, 1, !right, 0);
  },

  // A squirrel: a bounding dash, a sit with its tail up, a dash back. The stretched leap rides a little high.
  squirrel(ctx, a, T) {
    const len = a.x1 - a.x0, per = 7 + len / 40, tt = (T / per + a.ph) % 1, back = tt >= 0.5, f = back ? tt - 0.5 : tt, run = 0.16;
    const u = f < run ? f / run : 1, x = back ? a.x1 - len * u : a.x0 + len * u;
    if (f >= run) { this.spr(ctx, 'squirrel1', x, a.y, 1, back, 0); return; }
    const k = Math.floor(T * 11 + a.ph * 7) % 3;
    this.spr(ctx, 'squirrel' + (2 + k), x, a.y - (k === 1 ? 3 : 0), 1, back, 0);
  },

  // Four puffs climbing from a chimney, growing and thinning.
  smoke(ctx, a, T) {
    for (let j = 0; j < 6; j++) {
      const u = (T * 0.075 + a.ph + j / 6) % 1;
      ctx.globalAlpha = Math.min(1, u / 0.05, (1 - u) / 0.7) * (a.dark ? 0.66 : 0.6);
      this.spr(ctx, 'smoke' + (1 + ((j + (a.x & 3)) & 3)) + (a.dark ? 'd' : ''), a.x + u * u * 34 * a.s + Math.sin(u * 5 + j * 2) * 2.5, a.y - 2 - u * 58 * a.s, a.s * (0.36 + u * 0.7), false, 0);
    }
    ctx.globalAlpha = 1;
  },

  // A fish leaps now and then: a splash, an arc, a splash, a ring on the water.
  fish(ctx, a, T) {
    const tt = T / 8.5 + a.ph, cyc = Math.floor(tt), f = (tt - cyc) * 8.5, D = 0.9, s = a.s;
    if (f > D + 1) return;
    const dir = this.hash(cyc + a.ph * 50) > 0.5 ? 1 : -1, x0 = a.x1 + 24 + this.hash(cyc * 3.7 + a.ph * 91) * Math.max(1, a.x2 - a.x1 - 48), x1 = x0 + dir * 30 * s;
    if (f < D) {
      const u = f / D, vy = -Math.cos(u * Math.PI) * 2.9, y = a.y - Math.sin(u * Math.PI) * 28 * s;
      this.spr(ctx, a.spr, x0 + dir * 30 * s * u, y, s, dir < 0, Math.atan2(vy, 1) + 1.25);
      if (f < 0.3) this.spr(ctx, 'splash' + (1 + Math.floor(f / 0.1)), x0, a.y + 2 * s, s * 0.55, false, 0);
    } else {
      const g = f - D;
      if (g < 0.3) this.spr(ctx, 'splash' + (1 + Math.floor(g / 0.1)), x1, a.y + 2 * s, s * 0.6, false, 0);
      else { ctx.globalAlpha = Math.max(0, 1 - (g - 0.3) / 0.7) * 0.8; this.spr(ctx, 'ripple', x1, a.y + 1, s * (0.5 + (g - 0.3) * 0.5), false, 0); ctx.globalAlpha = 1; }
    }
  },
};
