'use strict';
// Frame rendering: backdrop, objects, creatures, player, effects, nameplates.

const SIGN_FACE = {
  meadow: { cx: 0.41, cy: 0.276, mw: 0.66, ink: '#2a1608', lip: 'rgba(255,225,170,0.35)' },
  forest: { cx: 0.41, cy: 0.262, mw: 0.64, ink: '#f0e2b4', lip: 'rgba(0,0,0,0.7)' },      // a dark mossy board: pale lettering
  volcanic: { cx: 0.455, cy: 0.288, mw: 0.56, ink: '#24100a', lip: 'rgba(255,170,90,0.4)' }, // between its iron bands
  jungle: { cx: 0.47, cy: 0.2, mw: 0.56, ink: '#f4e8c0', lip: 'rgba(0,0,0,0.7)' },          // a dark vine-hung board
  autumn: { cx: 0.475, cy: 0.238, mw: 0.66, ink: '#2a1608', lip: 'rgba(255,225,170,0.35)' }, // a pale maple board between two nails
};
SIGN_FACE.dunes = { cx: 0.487, cy: 0.545, mw: 0.38, ink: '#f6ead0', lip: 'rgba(30,12,0,0.75)' };   // Starscar Dunes: a plank board in a sandstone frame
// The view's rise on high ledges: room kept between the stage's top edge and the hero's head when
// standing (the top bars are about 70 high) and in a jump, the most it rises, and how many of a
// backdrop's last rows melt into one colour where no painting continues it upward.
const CAM_TOP_ROOM = 84, CAM_AIR_ROOM = 22, CAM_UP_MAX = 240, CAM_SKY_FADE = 44;
// The average colour of a backdrop's top rows, as "r,g,b"; null where the canvas cannot be read.
function backdropTopColor(bg) {
  try {
    const d = bg.getContext('2d').getImageData(0, 0, bg.width, 2).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 8) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    return `${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)}`;
  } catch (e) { return null; }
}
// A charge's lane on the ground as a path: 24 high, rounded at the creature's end and pointed at the
// far end, len long from x0 in direction dir (the fill-in draws the same shape shorter).
function chargeLane(ctx, x0, y, dir, len) {
  const h = 12, tip = Math.min(14, len), body = Math.max(0, len - tip), x1 = x0 + dir * body;
  ctx.beginPath();
  ctx.moveTo(x0, y - h); ctx.lineTo(x1, y - h); ctx.lineTo(x1 + dir * tip, y); ctx.lineTo(x1, y + h); ctx.lineTo(x0, y + h);
  ctx.arc(x0, y, h, Math.PI / 2, -Math.PI / 2, dir < 0); // the round end wraps behind the creature
  ctx.closePath();
}

// Through a hit-stop the struck body shudders a few pixels, from side to side (up and down in the
// air), less as the stop runs out.
function shudder(ctx, u) {
  if (typeof Settings !== 'undefined' && Settings.calm) return; // held still under Reduce Motion
  const j = (Math.floor(performance.now() / 16) % 2 ? 1 : -1) * 2.5 * Math.min(1, Game.freeze / 0.05);
  if (u.air || u.fly) ctx.translate(0, j); else ctx.translate(j, 0);
  return j;
}

// The pale chip of health just lost, on nameplates (the frames' chip is in style.css)
const CHIP_COLOR = '#ffe6a0';
// an aura the frames show (it has an icon)
const hasIcon = (a) => !!a.icon;
// The floating texts' font at each pixel size, made once
const TEXT_FONTS = [];
function textFont(px) { return TEXT_FONTS[px] || (TEXT_FONTS[px] = `bold ${px}px "Trebuchet MS", sans-serif`); }
// An n-pointed star around (x, y), its inner points at 45% of r, as the current path
function starPath(ctx, x, y, r, n) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU - Math.PI / 2, q = i % 2 ? r * 0.45 : r; if (i) ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else ctx.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  ctx.closePath();
}

// The beams over gear on the ground by quality (height, width, base alpha; a legendary's reaches
// the top of the view) and how many are drawn at once.
const DROP_BEAM = { 3: { h: 90, w: 6, a: 0.55 }, 4: { h: 160, w: 7, a: 0.35 }, 5: { h: 0, w: 10, a: 0.55 }, max: 6 };
// The painted icon of a piece on the ground, once loaded: one Image per icon, found once per item.
const dropIcons = new WeakMap(), dropImgs = new Map();
function dropIcon(it) {
  let im = dropIcons.get(it);
  if (!im) {
    const src = itemIcon(it);
    im = dropImgs.get(src);
    if (!im) { im = new Image(); im.src = src; dropImgs.set(src, im); }
    dropIcons.set(it, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}

// A blade's smear (an fx of type 'slash'): a crescent that sweeps on through the blow and thins away
// behind it, thick in its middle and fine at both ends, with a bright leading edge. f.move: 0 a chop
// (from above, down through the body), 1 a rising cut (from below, up), 2 a thrust (a straight streak).
const SMEAR_N = 14;
// A whirl's blades (MOVES.*.whirl): each blade leaves a ribbon along the circle it sweeps round the body,
// from halfway up the blade to its tip, bright at the blade and fading behind it, as long as
// the turn is fast. The circle is tilted (BLADE_TILT, seen from a little above), so its far half is drawn
// behind the hero and its near half over it. p.sweepBlades: the blades as last drawn (hero-local).
const SWEEP_N = 18, SWEEP_ARC = 2.6, SWEEP_SQ = 0.12;
function drawBladeSweep(ctx, p, mv, near) {
  const L = p.sweepBlades, sp = whirlAt(mv.m.whirl, mv.u, true);
  if (!L || !L.length || sp <= 0.02) return;
  const phi = mv.spin * TAU, arc = SWEEP_ARC * Math.min(1, sp * 1.4), f = p.facing * US, sn = Math.sin(phi);
  const pt = (b, r, psi, out) => { const x = b.hx + (b.tx - b.hx) * r, y = b.hy + (b.ty - b.hy) * r; out[0] = f * Math.cos(psi) * x; out[1] = US * (y + SWEEP_SQ * x * (Math.sin(psi) - sn)); return out; };
  const a0 = [0, 0], a1 = [0, 0], b0 = [0, 0], b1 = [0, 0];
  ctx.lineCap = 'round';
  for (const b of L) {
    const col = b.q >= 3 && QUALITY[b.q] ? QUALITY[b.q].color : '#d8e8ff';
    for (let i = 0; i < SWEEP_N; i++) {
      const k0 = i / SWEEP_N, k1 = (i + 1) / SWEEP_N, p0 = phi - arc * k0, p1 = phi - arc * k1;
      const xm = b.tx * Math.sin((p0 + p1) / 2); // the depth of the blade there: towards the eye is positive
      if ((xm > 0) !== near) continue;
      pt(b, 1, p0, a0); pt(b, 1, p1, a1); pt(b, 0.55, p0, b0); pt(b, 0.55, p1, b1);
      const fade = Math.pow(1 - k0, 1.6) * sp;
      ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.lineTo(b1[0], b1[1]); ctx.lineTo(b0[0], b0[1]); ctx.closePath();
      ctx.fillStyle = rgba(col, 0.34 * fade); ctx.fill();
      ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]);
      ctx.strokeStyle = rgba('#ffffff', 0.9 * fade); ctx.lineWidth = 2.2 * (1 - k0 * 0.6); ctx.stroke();
    }
  }
}
function drawSmear(ctx, f, k) {
  const head = Math.min(1, k / 0.35), tail = Math.max(0, (k - 0.3) / 0.7), fade = 1 - k * 0.55;
  if (head <= tail) return;
  const r = f.r || 22, W = (f.w || 1) * 6.5 * fade, col = f.color || '#ffffff';
  const pt = (u, d) => {
    if (f.move === 4) { const a = -2.35 + u * 3.45; return [f.x + Math.cos(a) * (r - d), f.y + Math.sin(a) * (r - d)]; } // a great overhead arc, from behind the head to the ground
    if (f.move === 2) return [f.x - r * 0.9 + u * r * 2.3, f.y + d * (u < 0.5 ? 1 : -1) * 0.5];
    const a = -1.25 + u * 2.05, y = (f.move === 1 ? -1 : 1);
    return [f.x + Math.cos(a) * (r - d), f.y + Math.sin(a) * (r - d) * y];
  };
  const out = [], inn = [];
  for (let i = 0; i <= SMEAR_N; i++) {
    const u = tail + (head - tail) * (i / SMEAR_N), th = W * Math.pow(Math.sin(Math.PI * clamp((u - tail) / Math.max(0.001, head - tail), 0, 1)), 0.7) * (0.45 + 0.55 * Math.sin(Math.PI * u));
    out.push(pt(u, 0)); inn.push(pt(u, f.move === 2 ? th * 2 : th));
  }
  ctx.beginPath(); ctx.moveTo(out[0][0], out[0][1]);
  for (let i = 1; i <= SMEAR_N; i++) ctx.lineTo(out[i][0], out[i][1]);
  for (let i = SMEAR_N; i >= 0; i--) ctx.lineTo(inn[i][0], inn[i][1]);
  ctx.closePath(); ctx.fillStyle = rgba(col, 0.55 * (1 - k)); ctx.fill();
  ctx.beginPath(); ctx.moveTo(out[0][0], out[0][1]);
  for (let i = 1; i <= SMEAR_N; i++) ctx.lineTo(out[i][0], out[i][1]);
  ctx.strokeStyle = rgba('#ffffff', 0.9 * (1 - k)); ctx.lineWidth = 1.6 * (f.w || 1); ctx.lineCap = 'round'; ctx.stroke();
}

const Render = {
  canvas: null, ctx: null, k: 1, bg: null, bgFor: null, clouds: [],
  // the HUD's insets from the stage's edges, in stage pixels (see safeArea)
  safe: { l: 0, r: 0, t: 0, b: 0 },

  init(canvas) {
    // the spell effects first: what the loading screen did not ask for streams in in this order, and
    // a new hero casts within seconds of stepping in
    loadSpellFx();
    MobSprites.load();
    Icons.loadArt(() => { if (typeof UI !== 'undefined' && UI.dirty) UI.dirty(); });
    this.canvas = canvas;
    // opaque: every frame covers the whole canvas, so the page need not blend it over what lies beneath
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    // a phone can drop the pictures of every canvas (low on memory, or the app sent to the background):
    // the kept frames and copies come back blank, so they are all made again
    canvas.addEventListener('contextrestored', () => this.dropCaches());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.dropCaches(); });
    // swap in painted backdrops as they finish loading
    const onArt = (theme) => {
      this.titleBgs = null; // the menu's backdrops are painted again with the new art
      if (Game.screen && (theme === '*' || Game.screen.theme === theme || Game.screen.town === theme)) this.prepareScreen(Game.screen, true);
    };
    loadPaintedBackdrops(onArt);
    loadBuildings(onArt);
  },

  // The stage is VW wide and scaled to the window. While playing on a screen
  // wider than 16:9 (most phones), it keeps the full width and trims the top
  // of the sky instead of leaving black bars at the sides, so everything is
  // drawn larger. Menus outside the game keep the full 16:9 stage.
  resize() {
    const stage = document.getElementById('stage');
    const vw = window.innerWidth, vh = window.innerHeight;
    const play = typeof Game !== 'undefined' && Game.mode === 'play';
    document.body.classList.toggle('playing', play);
    STAGE_H = play ? Math.round(clamp((VW * vh) / vw, 400, VH)) : VH;
    const s = Math.min(vw / VW, vh / STAGE_H);
    stage.style.height = STAGE_H + 'px';
    stage.style.setProperty('--sh', STAGE_H + 'px');
    stage.classList.toggle('short', STAGE_H < VH);
    stage.style.transform = `translate(${(vw - VW * s) / 2}px, ${(vh - STAGE_H * s) / 2}px) scale(${s})`;
    this.scale = s;
    this.safeArea(stage, vw, vh, s);
    // Large Controls (a touch screen only): the skill wheel (0.84 at rest) and the touch buttons grow by --tk
    const touch = (typeof Input !== 'undefined' && Input.touch) || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const tk = ctlScale(s, touch && typeof Settings !== 'undefined' && Settings.bigCtl);
    stage.style.setProperty('--tk', tk.toFixed(3)); stage.style.setProperty('--wk', (0.84 * tk).toFixed(3));
    // grown that far, the wheel's bottom row (potions, the way home, the mount: as far as 440 px from its
    // corner for a mana user, 384 otherwise, before the scale) reaches the log: the log then ends short of it
    const far = typeof Game !== 'undefined' && Game.player && Game.player.resType !== 'mana' ? 384 : 440;
    stage.classList.toggle('bigctl', tk > 1);
    stage.style.setProperty('--logw', Math.round(Math.min(440, VW - this.safe.r - far * 0.84 * tk - 8 - (VW / 2 - 220))) + 'px');
    const dpr = Math.min(window.devicePixelRatio || 1, typeof gfxDpr === 'function' ? gfxDpr() : 2); // the graphics setting (js/util.js)
    const k0 = this.k;
    this.k = clamp(s * dpr, 0.75, 2.5);
    if (k0 && k0 !== this.k) this.titleBgs = null; // the menu's backdrops are painted again at the new sharpness
    this.canvas.width = Math.round(VW * this.k);
    this.canvas.height = Math.round(STAGE_H * this.k);
    this.canvas.style.height = STAGE_H + 'px';
    if (Game.screen) this.prepareScreen(Game.screen, true);
    if (typeof UI !== 'undefined') UI.occV = (UI.occV || 0) + 1; // the HUD's buttons are measured again for the fades
  },

  // A camera cutout or a rounded corner: the world still fills the screen, but the HUD keeps clear of
  // it. The device's safe-area insets (env(safe-area-inset-*), read off a hidden probe) less the bars
  // beside the stage, in stage pixels, go to style.css as --sa-l/r/t/b; 0 where there are none.
  safeArea(stage, vw, vh, s) {
    let pr = document.getElementById('safe-probe');
    if (!pr) { pr = document.createElement('div'); pr.id = 'safe-probe'; document.body.appendChild(pr); }
    const cs = getComputedStyle(pr), bx = (vw - VW * s) / 2, by = (vh - STAGE_H * s) / 2;
    const ins = (v, bar) => Math.round(clamp(((parseFloat(v) || 0) - bar) / s, 0, 64));
    const S = this.safe = { l: ins(cs.paddingLeft, bx), r: ins(cs.paddingRight, bx), t: ins(cs.paddingTop, by), b: ins(cs.paddingBottom, by) };
    for (const k in S) stage.style.setProperty('--sa-' + k, S[k] + 'px');
  },

  // every kept picture, made again when next drawn
  dropCaches() {
    if (typeof _heroCache !== 'undefined') _heroCache.clear();
    if (typeof clearPoseCache === 'function') clearPoseCache();
    if (typeof clearFiltered === 'function') clearFiltered();
    if (typeof _labels !== 'undefined') _labels.clear();
    if (typeof _finish !== 'undefined') _finish.clear();
    this.titleBgs = null;
    if (Game.screen) this.prepareScreen(Game.screen, true);
  },

  prepareScreen(sc, force) {
    if (!force && this.bgFor === sc.id) return;
    // the painting above the backdrop, for the raised view: asked for per screen; once it is there the
    // backdrop is built again with it (the clouds and weather of the screen carry on)
    loadBackdropUp(sc, (key) => {
      const s = Game.screen;
      if (!s || this.bgFor !== s.id || backdropUpKey(s) !== key) return;
      this.bg = buildBackdrop(s, this.k); this.bgUp = buildBackdropUp(s, this.k);
      this.bgUpT = 0; // it arrived after the screen was shown: drawSkyAbove fades it in over the soft fill
    });
    this.bg = buildBackdrop(sc, this.k);
    this.bgUp = buildBackdropUp(sc, this.k); this.bgUpT = 1;
    if (this.bgFor !== sc.id) this.camY = 0;
    this.bgFor = sc.id; this.skyTop = undefined;
    const R = makeRng('clouds' + sc.id);
    this.clouds = [];
    const th = sceneTheme(sc);
    if (th.clouds && !isPainted(sc)) for (let i = 0; i < 6; i++) this.clouds.push({ x: R.r(0, VW), y: R.r(30, 200), s: R.r(0.6, 1.4), v: R.r(4, 12) });
    this.weather = [];
    Decor.prepare(sc, this.k); // the painted decoration standing on this screen (js/render/decor.js)
  },

  // Screen point (CSS pixels) -> game coordinates
  toGame(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((cx - r.left) / r.width) * VW + (this.camX || 0), y: ((cy - r.top) / r.height) * STAGE_H + (VH - STAGE_H) - (this.camY || 0) };
  },

  pick(gx, gy) {
    let best = null, bd = 1e9;
    for (const u of Game.units) {
      if (u.kind !== 'mob' || !u.alive) continue;
      const top = u.y - unitHeight(u) - (u.fly ? 30 : 0);
      if (gx > u.x - u.w * 0.6 - 10 && gx < u.x + u.w * 0.6 + 10 && gy > top - 16 && gy < u.y + 10) { const d = Math.abs(gx - u.x); if (d < bd) { bd = d; best = { kind: 'mob', u }; } }
    }
    if (best) return best;
    // the body and the quest marker above the head
    for (const n of Game.npcs) if (Math.abs(gx - n.x) < 30 && gy > n.y - n.h - 40 && gy < n.y + 8) { const d = Math.abs(gx - n.x); if (d < bd) { bd = d; best = { kind: 'npc', n }; } }
    return best;
  },

  // A frame; if drawing it fails part way, the canvas is set back to its plain state, so a filter or a
  // fade set for one thing (the hero's hurt flash) can never stay on and tint every frame after it.
  frame(dt) {
    const ctx = this.ctx;
    ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    try { this.drawFrame(dt); }
    catch (e) { if (typeof ctx.reset === 'function') ctx.reset(); else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = 'none'; ctx.globalAlpha = 1; } throw e; }
  },

  drawFrame(dt) {
    this.dt = dt;
    const ctx = this.ctx, k = this.k;
    ctx.setTransform(k, 0, 0, k, 0, (STAGE_H - VH) * k); // a short stage shows the world's lower part
    if (Game.mode !== 'play' || !Game.screen) { this.drawTitleBackdrop(ctx, dt); return; }
    const sc = Game.screen, th = sceneTheme(sc);
    ctx.save();
    // the shake: a smooth wobble of a few overlaid waves (not a new random spot each frame, which blurs
    // on a phone), still alive through a hit-stop; plus the kick of the hero's last blow, sideways
    const K = shakeScale(), sh = Game.shake * K, kick = (Game.kick || 0) * K;
    let shy = 0;
    if (sh > 0 || kick) {
      const T = performance.now() / 1000;
      shy = (Math.sin(T * 59.1 + 0.6) * 0.6 + Math.sin(T * 97.7 + 2.9) * 0.4) * sh * 0.6;
      ctx.translate((Math.sin(T * 47.3) * 0.6 + Math.sin(T * 83.9 + 1.7) * 0.4) * sh + kick, shy);
    }
    // wide screens (towns) scroll: the backdrop stretches across the whole width
    const hero = Game.player;
    // Ease the view toward the road ahead without delaying the actual controls.
    const lead = hero.alive && !hero.climb && !Settings.calm ? clamp(hero.vx * 0.32, -64, 64) : 0;
    if (this.panScreen !== Game.screen || Math.abs(hero.x - this.panX) > 110 || Settings.calm) this.lookAhead = 0;
    this.panScreen = Game.screen;
    this.panX = hero.x;
    this.lookAhead = lerp(this.lookAhead || 0, lead, 1 - Math.exp(-dt * (lead ? 5 : 3)));
    const cam = this.camX = clamp(hero.x + this.lookAhead - VW / 2, 0, WORLD_W - VW);
    // and the view climbs with the player, so a high ledge is not under the top bars
    const camY = this.camY = this.followY(dt);
    this.rowY = (STAGE_H - VH + camY + shy) * k; // the canvas row the world's y 0 lands on (bending grass meets whole rows, Life.bent)
    if (this.bgUpT < 1) this.bgUpT = Math.min(1, this.bgUpT + dt * 4);
    ctx.translate(0, camY);
    if (this.bg) { ctx.drawImage(this.bg, -cam, 0, WORLD_W, VH); this.drawSkyAbove(ctx, cam, camY); }
    else { ctx.fillStyle = '#000'; ctx.fillRect(0, -VH, VW, VH * 2); }
    this.drawAmbient(ctx, sc, th, dt);
    ctx.translate(-cam, 0);
    Decor.drawBack(ctx); // decoration at the back edge of the strip: behind everything that moves
    this.drawGroundFx(ctx);
    if (typeof cfxUnder === 'function') cfxUnder(ctx); // casting circles, shock rings, the far edge of ground effects
    this.drawObjects(ctx);
    Life.drawGround(ctx); // the squirrels: over the posts and veins, behind everyone
    drawHazards(ctx); drawRiftSeal(ctx); this.drawWaves(ctx);

    // units sorted so the player draws on top of creatures
    const p = Game.player;
    const list = Game.units.slice();
    list.sort((a, b) => (a.alive ? 1 : 0) - (b.alive ? 1 : 0) || (a.kind === 'pet' ? 1 : 0) - (b.kind === 'pet' ? 1 : 0));
    // Reserve room for names, service titles and markers in busy towns.
    const labels = [];
    for (const n of Game.npcs) this.drawNpc(ctx, n, labels);
    if (p.target && p.target.alive) this.drawSelection(ctx, p.target);
    for (const u of list) if (u.alive && u.tpl && (u.tpl.rare || u.tpl.world)) drawRareGlow(ctx, u);
    for (const u of list) if (u.alive && u.gleam) drawGleam(ctx, u, false);
    const wraps = typeof wxDraw === 'function'; // wrap-around effects: the far half behind a body, the near half over it
    if (wraps) { wxBegin(); wxDraw(ctx, false, false); }
    for (const u of list) this.drawUnit(ctx, u);
    if (wraps) wxDraw(ctx, true, false);
    for (const u of list) if (u.alive && u.gleam) drawGleam(ctx, u, true);
    for (const u of list) if (u.alive && u.cast && u.cast.kind === 'heal' && u.cast.tgt && u.cast.tgt !== u && u.cast.tgt.alive) this.drawHealLink(ctx, u, u.cast.tgt);
    drawHeroLegend(ctx, p);
    drawAnglerBack(ctx, p);
    if (wraps) wxDraw(ctx, false, true);
    this.drawPlayer(ctx, p);
    if (wraps) wxDraw(ctx, true, true);
    drawAnglerFront(ctx, p);
    this.drawDrops(ctx);
    // scenery in front of the walkers: the bridge's near rail
    if (Game.screen.feat && Game.screen.feat.includes('bridge') && !Game.screen.town) { ctx.save(); ctx.scale(WORLD_W / VW, 1); drawBridge(ctx, 'front'); ctx.restore(); }
    Decor.drawFront(ctx, cam); // the few low pieces on the near edge of the ground
    this.drawProjectiles(ctx);
    this.drawFx(ctx);
    if (typeof cfxOver === 'function') cfxOver(ctx); // impact flashes, debris, the near edge of ground effects
    this.drawParticles(ctx);
    // nameplates, nudged upward when neighbours would overlap (closer than their bars, or than half of
    // each one's name)
    const plates = list.filter((u) => u.kind === 'mob' && u.alive).sort((a, b) => a.x - b.x);
    let prev = null;
    for (const u of plates) {
      const near = prev && u.x - prev.x < Math.max(92, (this.plateW(ctx, u) + this.plateW(ctx, prev)) / 2 + 8);
      u.plateOff = near && Math.abs(u.h - prev.h) < 60 ? (prev.plateOff || 0) + 24 : 0; this.drawPlate(ctx, u); prev = u;
    }
    // your pet's health, in green, over its head
    for (const u of list) if (u.kind === 'pet' && u.alive && u.st) {
      const top = u.y - unitHeight(u) - 10, w = 44, k = Math.max(0, u.hp / u.st.maxHp), lag = hpChip(u, u.hp, u.st.maxHp, this.dt);
      rr(ctx, u.x - w / 2, top, w, 6, 2); ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fill();
      if (lag > k) { rr(ctx, u.x - w / 2 + 1, top + 1, (w - 2) * lag, 4, 2); ctx.fillStyle = CHIP_COLOR; ctx.fill(); }
      rr(ctx, u.x - w / 2 + 1, top + 1, (w - 2) * k, 4, 2); ctx.fillStyle = k < 0.3 ? '#e0a01a' : '#3ad04a'; ctx.fill();
    }
    this.drawTexts(ctx);
    ctx.translate(cam, -camY); // weather falls across the screen, wherever the view is
    this.drawWeather(ctx, sc, th, dt);
    ctx.restore();
    ctx.save(); ctx.translate(-cam, camY); this.drawInteractHint(ctx); ctx.restore();
    // vignette / low health
    if (p.alive && p.hp / p.st.maxHp < 0.25) { const a = 0.25 + Math.sin(Game.t * 6) * 0.1; const g = ctx.createRadialGradient(VW / 2, VH / 2, 200, VW / 2, VH / 2, 600); g.addColorStop(0, 'rgba(160,0,0,0)'); g.addColorStop(1, `rgba(160,0,0,${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); }
    if (!p.alive) { ctx.fillStyle = 'rgba(40,40,60,0.45)'; ctx.fillRect(0, 0, VW, VH); }
    const tr = Game.transition;
    if (tr) { const a = tr.phase === 'out' ? tr.t / tr.dur : 1 - tr.t / tr.dur; ctx.fillStyle = `rgba(0,0,0,${clamp(a, 0, 1)})`; ctx.fillRect(0, 0, VW, VH); }
  },

  // ------------------------------------------------------------ ambient
  // How far the view is raised (px). At rest the stage shows the world's lower part; standing on a
  // high ledge, or climbing to one, the hero's head would be under the health bar and the buttons,
  // so the view rises just enough to keep it below them. A jump lifts it less: the head only has
  // to stay on screen. It rises quickly and settles back gently.
  followY(dt) {
    const p = Game.player, top = VH - STAGE_H, tall = p.h + 12;
    const stand = p.air && !p.climb ? footY(p) : p.y;
    const want = clamp(Math.max(CAM_TOP_ROOM - (stand - tall - top), CAM_AIR_ROOM - (p.y - tall - top)), 0, Game.screen.camUp || CAM_UP_MAX);
    const cur = this.camY || 0, y = cur + (want - cur) * Math.min(1, dt * (want > cur ? 9 : 4));
    return Math.abs(want - y) < 0.4 ? want : y;
  },

  // The raised view looks over the top of the painted backdrop. The scene goes on there: its own
  // painting continued upward (bgUp; see BG_UP in scenery.js, which also cross-fades the two inside
  // the backdrop's first rows). A backdrop without one, or whose painting is still loading, melts
  // into the colour of its upper edge instead: the fade deepens over the backdrop's last rows as
  // the view climbs past them.
  drawSkyAbove(ctx, cam, camY) {
    const over = camY - (VH - STAGE_H), h = Math.ceil(over + 14); // rows above the backdrop in view, and a little for a screen shake
    if (h <= 0) return;
    const up = this.bgUp;
    if (up) {
      const top = up.h - up.pad;
      ctx.drawImage(up.cv, -cam, -top, WORLD_W, up.h);
      if (h > top) { ctx.fillStyle = up.top || this.skyColor(); ctx.fillRect(0, -h, VW, h - top + 1); }
      if (this.bgUpT < 1) this.drawSkyLate(ctx, h);
      return;
    }
    const col = this.skyColor();
    ctx.fillStyle = col; ctx.fillRect(0, -h, VW, h + 0.5);
    if (over <= 0) return;
    if (!this.skyFade) { // made once per screen
      const g = this.skyFade = ctx.createLinearGradient(0, 0, 0, CAM_SKY_FADE);
      g.addColorStop(0, col); g.addColorStop(1, col.replace('rgb(', 'rgba(').replace(')', ',0)'));
    }
    ctx.globalAlpha = Math.min(1, over / 24);
    ctx.fillStyle = this.skyFade; ctx.fillRect(0, 0, VW, CAM_SKY_FADE);
    ctx.globalAlpha = 1;
  },
  // A painting that arrived after the view had already risen (a slow connection) does not pop in: the
  // soft fill it replaces lies over it for a quarter of a second more and thins out (bgUpT runs 0..1).
  // One gradient, the plain colour above the backdrop's edge and the fade below it, made once.
  drawSkyLate(ctx, h) {
    const col = this.skyColor(), H = CAM_UP_MAX + 16, t = 1 - this.bgUpT;
    if (!this.skyLate) {
      const g = this.skyLate = ctx.createLinearGradient(0, -H, 0, CAM_SKY_FADE);
      g.addColorStop(0, col); g.addColorStop(H / (H + CAM_SKY_FADE), col); g.addColorStop(1, col.replace('rgb(', 'rgba(').replace(')', ',0)'));
    }
    ctx.globalAlpha = t * t * (3 - 2 * t);
    ctx.fillStyle = this.skyLate; ctx.fillRect(0, -h, VW, h + CAM_SKY_FADE);
    ctx.globalAlpha = 1;
  },
  // The colour of the backdrop's upper edge as rgb(r,g,b): read off the backdrop where the canvas can
  // be read, else the theme's own sky or wall colour.
  skyColor() {
    if (this.skyTop === undefined) {
      const c = backdropTopColor(this.bg), th = sceneTheme(Game.screen);
      this.skyTop = c ? `rgb(${c})` : `rgb(${hexToRgb(th.sky ? th.sky[0] : th.wall || '#000000').join(',')})`;
      this.skyFade = this.skyLate = null;
    }
    return this.skyTop;
  },

  drawAmbient(ctx, sc, th, dt) {
    for (const c of this.clouds) {
      c.x += c.v * dt; if (c.x > VW + 120) c.x = -120;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (const [dx, dy, r] of [[0, 0, 22], [20, -8, 26], [44, 0, 20], [24, 6, 18]]) { ctx.beginPath(); ctx.arc(c.x + dx * c.s, c.y + dy * c.s, r * c.s, 0, TAU); ctx.fill(); }
    }
    const painted = isPainted(sc);
    if (sc.theme === 'beach' && !painted) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 6; i++) { const x = ((Game.t * 30 + i * 170) % (VW + 100)) - 50; ctx.fillRect(x, 300 + i * 22 + Math.sin(Game.t + i) * 3, 50, 2); } const y = GROUND - 8 + Math.sin(Game.t * 1.2) * 4; ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(0, y - 2, VW, 3); }
    if (th.lava || sc.lava || (sc.feat && sc.feat.includes('lava'))) { ctx.fillStyle = `rgba(255,120,30,${0.06 + Math.sin(Game.t * 2) * 0.03})`; ctx.fillRect(0, -CAM_UP_MAX, VW, VH + CAM_UP_MAX); }
    if (th.inside && !painted) for (const x of interiorTorchXs()) this.drawFlame(ctx, x, 226, 1);
    if (th.fog) { ctx.fillStyle = th.fog; for (let i = 0; i < 3; i++) { const x = ((Game.t * (8 + i * 4) + i * 300) % (VW + 400)) - 200; ctx.beginPath(); ctx.ellipse(x, GROUND - 40 - i * 30, 260, 40, 0, 0, TAU); ctx.fill(); } }
  },

  drawFlame(ctx, x, y, s) {
    const f = Math.sin(Game.t * 14 + x) * 2;
    const g = ctx.createRadialGradient(x, y - 10 * s, 0, x, y - 10 * s, 30 * s);
    g.addColorStop(0, 'rgba(255,220,120,0.55)'); g.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 10 * s, 30 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff7a20'; ctx.beginPath(); ctx.moveTo(x - 7 * s, y); ctx.quadraticCurveTo(x - 6 * s, y - 14 * s, x + f, y - 24 * s); ctx.quadraticCurveTo(x + 7 * s, y - 12 * s, x + 7 * s, y); ctx.fill();
    ctx.fillStyle = '#ffe070'; ctx.beginPath(); ctx.moveTo(x - 3 * s, y); ctx.quadraticCurveTo(x - 2 * s, y - 8 * s, x + f * 0.5, y - 14 * s); ctx.quadraticCurveTo(x + 3 * s, y - 6 * s, x + 3 * s, y); ctx.fill();
  },

  drawWeather(ctx, sc, th, dt) {
    const w = this.weather;
    const want = Math.round((th.snow ? 70 : th.embers ? 45 : sc.theme === 'forest' || sc.theme === 'swamp' || sc.theme === 'jungle' ? 18 : sc.theme === 'graveyard' ? 14 : 0) * (typeof gfxWeather === 'function' ? gfxWeather() : 1));
    if (w.length > want) w.length = want;
    while (w.length < want) w.push({ x: rand(0, VW), y: rand(-VH, VH), v: rand(20, 60), s: rand(1, 3), ph: rand(0, 6) });
    for (const q of w) {
      if (th.snow) { q.y += q.v * dt; q.x += Math.sin(Game.t + q.ph) * 12 * dt; if (q.y > VH) { q.y = -10; q.x = rand(0, VW); } circle(ctx, q.x, q.y, q.s, 'rgba(255,255,255,0.9)'); }
      else if (th.embers) { q.y -= q.v * dt; q.x += Math.sin(Game.t * 2 + q.ph) * 20 * dt; if (q.y < -10) { q.y = VH; q.x = rand(0, VW); } circle(ctx, q.x, q.y, q.s * 0.8, q.ph > 3 ? '#ffb040' : '#ff5a20'); }
      else { q.x += Math.sin(Game.t * 0.7 + q.ph) * 14 * dt; q.y += Math.cos(Game.t * 0.9 + q.ph) * 10 * dt; if (q.y < 0 || q.y > GROUND) q.y = rand(150, GROUND - 20); const a = 0.4 + Math.sin(Game.t * 3 + q.ph) * 0.4; circle(ctx, q.x, (q.y % GROUND) + (this.camY || 0), 1.8, sc.theme === 'graveyard' ? `rgba(160,200,255,${a})` : `rgba(220,255,140,${a})`); }
    }
  },

  // ------------------------------------------------------------ objects
  drawObjects(ctx) {
    const p = Game.player, ss = Game.screenState[Game.screen.id];
    for (const o of Game.objects) {
      if (o.t === 'door') this.drawDoor(ctx, o);
      else if (o.t === 'sign') this.drawSign(ctx, o);
      else if (o.t === 'gather') {
        if (ss.gathered[o.key]) continue;
        const need = questNeedsGather(p, o.g);
        this.drawGatherNode(ctx, o, need);
      } else if (o.t === 'node') {
        if (!ss.gathered[o.key]) this.drawNode(ctx, o, !nodeBlock(p, o));
      } else if (o.t === 'bank') this.drawProp(ctx, 'chest', o.x, 74, () => this.drawChestFallback(ctx, o.x));
      else if (o.t === 'cache' || o.t === 'trophy') drawLegendObject(ctx, o);
      else if (o.t === 'deco' || o.t === 'cookfire' || o.t === 'fishspot') drawAnglerObject(ctx, o);
    }
  },

  // A painted prop `w` units wide standing on the ground at x (or a fallback).
  drawProp(ctx, id, x, w, fallback, y = GROUND) {
    const img = BLD[id];
    if (!img) { fallback(); return; }
    const h = (w * img.naturalHeight) / img.naturalWidth;
    ctx.drawImage(img, x - w / 2, y - h + 4, w, h);
  },
  drawChestFallback(ctx, x) {
    const y = GROUND;
    rr(ctx, x - 28, y - 34, 56, 34, 5); ctx.fillStyle = '#7a4a22'; ctx.fill(); ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#5a5a62'; ctx.fillRect(x - 28, y - 24, 56, 4); ctx.fillRect(x - 18, y - 34, 4, 34); ctx.fillRect(x + 14, y - 34, 4, 34);
    circle(ctx, x, y - 18, 4, '#e0c050');
  },
  // Ore veins and herbs. Ones you can gather sparkle.
  drawNode(ctx, o, can) {
    const x = o.x, y = o.y || GROUND, col = MAT_COLOR[o.kind][o.tier - 1];
    if (o.kind === 'ore') this.drawProp(ctx, 'node_ore' + o.tier, x, 74, () => {
      ctx.fillStyle = '#4a4440'; ctx.beginPath(); ctx.moveTo(x - 30, y); ctx.lineTo(x - 20, y - 26); ctx.lineTo(x + 2, y - 34); ctx.lineTo(x + 24, y - 20); ctx.lineTo(x + 30, y); ctx.fill();
      circle(ctx, x - 8, y - 16, 5, col); circle(ctx, x + 10, y - 12, 4, col); circle(ctx, x + 2, y - 26, 3.5, col);
    }, y);
    else this.drawProp(ctx, 'node_herb' + o.tier, x, 52, () => {
      for (let i = -1; i <= 1; i++) { limb(ctx, x + i * 7, y, x + i * 10, y - 22 + Math.abs(i) * 4, 2.2, '#3a6a2a'); circle(ctx, x + i * 10, y - 24 + Math.abs(i) * 4, 6, col); }
    }, y);
    if (can) {
      const a = 0.45 + Math.sin(Game.t * 3 + x) * 0.3;
      for (let i = 0; i < 3; i++) { const t = (Game.t * 0.6 + i / 3) % 1; circle(ctx, x + Math.sin(i * 2.3 + Game.t) * 16, y - 14 - t * 40, 2, `rgba(255,250,200,${(1 - t) * a})`); }
    }
  },

  drawDoor(ctx, o) {
    const x = o.x, y = GROUND;
    ctx.save();
    // painted entrances
    const art = o.art ? [o.art, o.artW || 240] : { cave: ['cave', 210], crypt: ['crypt', 180], gate: ['gate', 250], burrow: ['burrow', 150], temple: ['ruins_temple', 280] }[o.kind]; // (a door may name its own painting)
    let artH = 0;
    if (art && BLD[art[0]]) {
      artH = drawBuildingArt(ctx, art[0], x, art[1], 8, o.kind === 'cave' ? THEME_ROCK[Game.screen.theme] : null);
      if (o.kind === 'gate' && !Game.player.done.has(o.needs)) { ctx.fillStyle = 'rgba(10,10,20,0.45)'; rr(ctx, x - 34, y - artH * 0.62, 68, artH * 0.62, 30); ctx.fill(); }
    }
    if (o.kind === 'riftgate' || o.kind === 'trial') artH = drawLegendDoor(ctx, o);
    if (o.kind === 'fish') artH = drawFishDoor(ctx, o);
    if (o.kind === 'rift') {
      // a tear in the air: dim and still until the way is earned, then alive
      const open = !o.needs || Game.player.done.has(o.needs), img = BLD.rift, w = 104, hh = img ? (w * img.naturalHeight) / img.naturalWidth : 160;
      const pulse = open ? 1 + Math.sin(Game.t * 2.2) * 0.03 : 1;
      if (open) { const g = ctx.createRadialGradient(x, y - hh * 0.5, 0, x, y - hh * 0.5, 120); g.addColorStop(0, 'rgba(140,120,255,0.35)'); g.addColorStop(1, 'rgba(140,120,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 120, y - hh - 40, 240, hh + 60); }
      ctx.globalAlpha = open ? 1 : 0.4;
      if (img) ctx.drawImage(img, x - (w * pulse) / 2, y - hh * pulse + 4, w * pulse, hh * pulse);
      else { ctx.fillStyle = '#7060e0'; ellipse(ctx, x, y - 80, 30, 78, '#7060e0'); }
      ctx.globalAlpha = 1;
      artH = hh;
    } else if (artH) { /* drawn */ } else if (o.kind === 'exit') {
      const g = ctx.createRadialGradient(x, y - 50, 0, x, y - 50, 70);
      g.addColorStop(0, 'rgba(255,250,220,0.55)'); g.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 70, y - 120, 140, 130);
      ctx.fillStyle = '#f0e0b0'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('◀', x, y - 50 + Math.sin(Game.t * 3) * 3);
    } else if (o.kind === 'road' && BLD.signpost) {
      // a painted crossroads signpost, dressed for the zone it stands in (the meadow one serves where none is painted)
      const img = BLD['signpost_' + (Game.screen && Game.screen.theme)] || BLD.signpost, hh = 104, w = (hh * img.naturalWidth) / img.naturalHeight;
      ctx.drawImage(img, x - w / 2, y - hh + 7, w, hh);
      artH = hh;
    } else if (o.kind === 'road') {
      limb(ctx, x, y, x, y - 70, 5, '#5a4028');
      rr(ctx, x - 40, y - 84, 80, 24, 4); ctx.fillStyle = '#8a6a40'; ctx.fill();
      ctx.fillStyle = '#f0e0c0'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ROAD  ▼', x, y - 68);
    } else if (o.kind === 'gate') {
      ctx.fillStyle = '#121218'; rr(ctx, x - 50, y - 150, 100, 150, 46); ctx.fill();
      ctx.fillStyle = Game.player.done.has(o.needs) ? '#3a1010' : '#26262e'; rr(ctx, x - 38, y - 132, 76, 132, 36); ctx.fill();
      ctx.strokeStyle = '#ff3030'; ctx.lineWidth = 2; ctx.stroke();
    } else if (o.kind === 'crypt') {
      ctx.fillStyle = '#5a5a66'; ctx.fillRect(x - 50, y - 110, 100, 110); ctx.beginPath(); ctx.moveTo(x - 60, y - 108); ctx.lineTo(x, y - 150); ctx.lineTo(x + 60, y - 108); ctx.fill();
      ctx.fillStyle = '#101014'; rr(ctx, x - 26, y - 80, 52, 80, 22); ctx.fill();
    } else if (o.kind === 'hatch' && BLD.wreck) {
      // the crack is painted into the wreck itself: only the arrow marks the way in
      ctx.fillStyle = '#f0e0c0'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('▼', x, y - 70 + Math.sin(Game.t * 3) * 3);
    } else if (o.kind === 'hatch') {
      ctx.fillStyle = '#2a1a10'; ctx.fillRect(x - 34, y - 4, 68, 6); ctx.fillStyle = '#100a06'; ellipse(ctx, x, y - 2, 30, 6, '#100a06');
      ctx.fillStyle = '#f0e0c0'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('▼', x, y - 24 + Math.sin(Game.t * 3) * 3);
    } else if (o.kind === 'temple') {
      ctx.fillStyle = '#4a5a4a'; ctx.fillRect(x - 70, y - 130, 140, 130); ctx.fillStyle = '#5a6a5a'; ctx.fillRect(x - 80, y - 140, 160, 16);
      for (const dx of [-60, 46]) { ctx.fillStyle = '#6a7a6a'; ctx.fillRect(x + dx, y - 124, 14, 124); }
      ctx.fillStyle = '#0a1210'; rr(ctx, x - 30, y - 96, 60, 96, 26); ctx.fill();
    } else {
      // cave / burrow mouth
      const w = o.kind === 'burrow' ? 46 : 64;
      ctx.fillStyle = '#3a2e24'; ellipse(ctx, x, y - 4, w + 14, w * 0.95, '#4a3a2c');
      ctx.fillStyle = '#0a0806'; ellipse(ctx, x, y + 2, w, w * 0.8, '#0a0806');
      ctx.fillStyle = '#4a3a2c'; ctx.fillRect(x - w - 20, y, (w + 20) * 2, 12);
    }
    ctx.restore();
    // label
    const near = Math.abs(Game.player.x - x) < 120;
    const ly = y - (artH ? artH + 6 : o.kind === 'gate' ? 164 : o.kind === 'temple' ? 152 : 104);
    if (near) {
      ctx.font = 'bold 13px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      const half = ctx.measureText(o.label).width / 2 + 6, cam = this.camX || 0, lx = clamp(x, cam + half, cam + VW - half); // a door near the edge keeps its label on the stage
      ctx.strokeText(o.label, lx, ly); ctx.fillStyle = '#ffe9a8'; ctx.fillText(o.label, lx, ly);
    }
  },

  drawSign(ctx, o) {
    const x = o.x, y = GROUND;
    const theme = Game.screen && Game.screen.theme, img = BLD['sign_zone_' + theme] || BLD.sign_zone;
    if (img) {
      // where the blank face of each painted board lies (fractions of the image), and the ink that reads on it
      const face = img === BLD.sign_zone ? SIGN_FACE.meadow : SIGN_FACE[theme] || SIGN_FACE.meadow;
      // the painted road sign: the place name is lettered on its blank board, a word to a line
      const hh = 136, w = (hh * img.naturalWidth) / img.naturalHeight, top = y - hh + 8;
      const left = Math.min(x - w / 2, VW - w - 3); // the arrow's tip stays on the screen
      ctx.drawImage(img, left, top, w, hh);
      const words = String(o.text).split(' '), lines = words.length > 2 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : words;
      const cx = left + w * face.cx, cy = top + hh * face.cy, maxW = w * face.mw;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let px = lines.length > 1 ? 12 : 14;
      for (; px > 8; px--) { ctx.font = `bold ${px}px Georgia, 'Times New Roman', serif`; if (lines.every((l) => ctx.measureText(l).width <= maxW)) break; }
      lines.forEach((l, i) => {
        const ly = cy + (i - (lines.length - 1) / 2) * (px + 1);
        ctx.fillStyle = face.lip; ctx.fillText(l, cx, ly + 1); // a lip under each stroke: burnt or carved into the wood
        ctx.fillStyle = face.ink; ctx.fillText(l, cx, ly);
      });
      ctx.textBaseline = 'alphabetic';
      return;
    }
    limb(ctx, x, y, x, y - 64, 5, '#5a4028');
    ctx.fillStyle = '#9a7a48'; ctx.beginPath(); ctx.moveTo(x - 50, y - 78); ctx.lineTo(x + 40, y - 78); ctx.lineTo(x + 56, y - 66); ctx.lineTo(x + 40, y - 54); ctx.lineTo(x - 50, y - 54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a1a0a'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(o.text, x - 2, y - 62);
  },

  drawGatherNode(ctx, o, need) {
    const x = o.x, y = GROUND, G = GATHER[o.g];
    ctx.save();
    const gi = BLD['g_' + o.g];
    if (gi) { const h = G.h || { banner: 96, totem: 70, ore: 44, crate: 40, grain: 40, drum: 58, idol: 52, nest: 38 }[o.g] || 42, w = h * gi.naturalWidth / gi.naturalHeight; ctx.drawImage(gi, x - w / 2, y + 3 - h, w, h); }
    else if (o.g === 'grain') { ellipse(ctx, x, y - 12, 14, 14, '#d8b060'); ctx.fillStyle = '#a08040'; ctx.fillRect(x - 4, y - 28, 8, 6); }
    else if (o.g === 'crate') { ctx.fillStyle = '#9a6a3a'; ctx.fillRect(x - 15, y - 28, 30, 28); ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 3; ctx.strokeRect(x - 15, y - 28, 30, 28); ctx.beginPath(); ctx.moveTo(x - 15, y - 28); ctx.lineTo(x + 15, y); ctx.stroke(); }
    else if (o.g === 'nightshade' || o.g === 'glowcap') {
      for (let i = -1; i <= 1; i++) { limb(ctx, x + i * 6, y, x + i * 8, y - 18 - Math.abs(i) * -4, 2, '#3a6a2a'); circle(ctx, x + i * 8, y - 20 + Math.abs(i) * 4, o.g === 'glowcap' ? 7 : 5, G.color); }
    }
    else if (o.g === 'totem') { rr(ctx, x - 9, y - 54, 18, 54, 4); ctx.fillStyle = '#3a7a8a'; ctx.fill(); circle(ctx, x, y - 44, 5, '#a0f0ff'); ctx.fillStyle = '#e0f0f0'; ctx.fillRect(x - 12, y - 30, 24, 4); }
    else if (o.g === 'ore') { ctx.fillStyle = '#3a2a28'; ctx.beginPath(); ctx.moveTo(x - 20, y); ctx.lineTo(x - 12, y - 22); ctx.lineTo(x + 8, y - 26); ctx.lineTo(x + 20, y); ctx.fill(); circle(ctx, x - 4, y - 14, 4, '#ff8030'); circle(ctx, x + 8, y - 10, 3, '#ffb040'); }
    else if (o.g === 'banner') { limb(ctx, x, y, x, y - 90, 4, '#2a2a2a'); ctx.fillStyle = '#8a1010'; ctx.beginPath(); ctx.moveTo(x, y - 86); ctx.lineTo(x + 40, y - 80 + Math.sin(Game.t * 3) * 3); ctx.lineTo(x + 36, y - 50); ctx.lineTo(x, y - 54); ctx.fill(); circle(ctx, x + 18, y - 68, 6, '#101010'); }
    ctx.restore();
    if (need) {
      const a = 0.5 + Math.sin(Game.t * 4 + o.x) * 0.35;
      for (let i = 0; i < 3; i++) { const t = (Game.t * 0.8 + i / 3) % 1; circle(ctx, x + Math.sin(i * 2 + Game.t) * 12, y - 10 - t * 50, 2.2, `rgba(255,240,140,${(1 - t) * a})`); }
    }
  },

  // ------------------------------------------------------------ units
  poseFor(u) {
    const ranged = u.kind === 'player' ? autoAttackInfo(u).ranged : !!(u.tpl && u.tpl.ranged);
    const rush = u.kind === 'mob' && u.cast && (u.cast.kind === 'charge' || u.cast.kind === 'bash'); // a body wind-up, not a spell: no raised hand
    let cast = !!u.cast && !rush && (!u.cast.gather || !!u.cast.recall); // the town portal is channelled like a spell
    // gathering: mining swings a pick, herbs are cut with the sickle, quest finds are picked up
    const job = u.kind === 'player' && u.fish ? 'fish' : u.kind === 'player' && u.cast && u.cast.gather && u.cast.obj ? (u.cast.obj.t !== 'node' ? 'pick' : u.cast.obj.kind === 'ore' ? 'mine' : 'herb') : null;
    let castColor = '#ffffff';
    if (u.kind === 'player' && u.cast && u.cast.ab) castColor = SCHOOL_COLOR[u.cast.ab.school] || '#fff';
    if (u.kind === 'mob' && u.cast) castColor = SCHOOL_COLOR[(u.cast.ab && u.cast.ab.school) || (u.tpl.ranged && u.tpl.ranged.school)] || '#fff';
    if (u.anim.castDone > 0) { cast = true; castColor = u.kind === 'player' && u.lastSchool ? SCHOOL_COLOR[u.lastSchool] : castColor; }
    // back: facing left, so a shield shows its inside (straps and grip)
    const castK = u.kind !== 'player' && u.cast && u.cast.total ? clamp(u.cast.el / u.cast.total, 0, 1) : null;
    return { t: u.anim.t, walk: u.anim.walk, moving: u.alive && Math.abs(u.vx) > 5, atk: u.anim.atk, off: !!u.anim.off, combo: u.kind === 'player' && !(u.equip && u.equip.weapon && u.equip.weapon.sub === 'staff') ? u.anim.combo || 0 : 0, nock: !!u.anim.nock, wind: u.anim.wind, castK, cast, castColor, air: u.air != null ? u.air : u.y < GROUND - 2, ranged, dead: !u.alive, back: u.facing < 0, climb: u.climb ? u.anim.walk : null, work: job, workT: job === 'fish' ? u.fish.t : job ? u.cast.el : 0, ride: u.kind === 'player' && !!u.mounted };
  },

  // The pose of a skill move: a blow struck in it (its swing, from moveSwing), its arms, lean, dip and
  // lift, and the spell's light in the hands from the gathered pose to just past the release.
  movePose(p, P, mv) {
    const m = mv.m, sw = moveSwing(m, mv.el), o = { mv, mvLean: mv.lean, mvDip: mv.dip };
    if (m.swing) { o.atk = sw ? sw.k : -1; o.combo = sw ? sw.combo : 0; o.off = false; o.ranged = false; o.nock = false; }
    else if (!m.bow) { o.atk = -1; o.ranged = false; }
    if (mv.lift > 5) o.air = true;
    if (m.glow && mv.u >= (m.g || 0) * 0.7 && mv.u <= m.h + 0.25) { o.cast = true; o.castColor = SCHOOL_COLOR[mv.school] || '#ffffff'; o.aim = 1; }
    else o.cast = false;
    return Object.assign({}, P, o);
  },

  drawUnit(ctx, u) {
    ctx.save();
    ctx.translate(u.x, u.y);
    let alpha = 1;
    if (!u.alive) alpha = u.dissolve ? clamp(1 - u.deadT / 0.8, 0, 1) : clamp(1 - (u.deadT - 9) / 3, 0, 1); // a master's servants crumble at once
    ctx.globalAlpha = alpha;
    if (u.kind === 'totem') { shadowAt(ctx, 20 * US); ctx.scale(US, US); drawTotemUnit(ctx, u); ctx.restore(); return; }
    shadowAt(ctx, Math.min(u.w, u.tpl && MobSprites.has(u.tpl.id) ? spriteShadowW(u.tpl, u.dh) : Infinity) * (u.fly ? 0.6 : 1));
    if (Game.freeze > 0 && !Game.paused && u === Game.frozenUnit) shudder(ctx, u); // a paused hit-stop holds still
    if (u.fly && u.alive) ctx.translate(0, -26 + Math.sin(u.anim.t * 2.4) * 6);
    // struck: it recoils away from the blow and leans back from it, then rights itself (drawn only:
    // its reach, threat and footing stay where they are). A painting is never squashed, only moved.
    const hh = u.anim.hurt;
    if (hh > 0 && u.alive && u.anim.hurtK) {
      const r = hh / 0.18, e = r * r * u.anim.hurtK * (u.rank === 'boss' ? 0.4 : u.rank === 'elite' ? 0.7 : 1);
      ctx.translate(u.anim.kbDir * 6 * e, 0); ctx.rotate(u.anim.kbDir * 0.05 * e);
    }
    const sprite = u.tpl && MobSprites.has(u.tpl.id);
    ctx.scale(u.facing * (sprite ? 1 : US), sprite ? 1 : US);
    // creatures with a death animation fall down in it; the rest tip over
    const deathAnim = sprite && (MobSprites.anim[u.tpl.id] || {}).death;
    if (!u.alive && !deathAnim && !u.dissolve) { ctx.rotate(-Math.PI / 2 * Math.min(1, u.deadT * 3)); ctx.translate(-u.h * 0.1, 0); }
    if (u.kind === 'mob' && u.rank === 'boss' && u.alive) { const g = ctx.createRadialGradient(0, -u.h * 0.5, 0, 0, -u.h * 0.5, u.h); g.addColorStop(0, 'rgba(255,60,40,0.18)'); g.addColorStop(1, 'rgba(255,60,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -u.h * 0.5, u.h, 0, TAU); ctx.fill(); }
    if (hasFlag(u, 'root')) { ellipse(ctx, 0, -4, Math.min(u.w, u.tpl && MobSprites.has(u.tpl.id) ? spriteShadowW(u.tpl, u.dh) : Infinity) * 0.55, 8, 'rgba(160,220,255,0.6)'); }
    // the flash of a blow: a bright frame (a crit's first frames turn a creature white), fading back;
    // a tick of damage over time only brightens it a little
    if (hh > 0) ctx.filter = hh > 0.12 && u.anim.hurtK ? (u.anim.hurtK === 2 && u.rank !== 'boss' ? 'brightness(0) invert(1)' : 'brightness(2.4) saturate(0.3)') : 'brightness(1.5)';
    if (u.dissolve) ctx.filter = 'grayscale(0.8) brightness(1.5)'; // ashen as it crumbles
    if (sprite) drawMobSprite(ctx, u, this.poseFor(u)); else drawCreature(ctx, u, this.poseFor(u));
    ctx.filter = 'none';
    ctx.restore();
    // untouchable for now (a boss between phases, a Warded creature): a gold shell about its body (the
    // painting's own width, as its shadow), and while a ward gathers, a gold ring closing on it
    const shell = u.alive && u.kind === 'mob' && hasFlag(u, 'immune');
    if (shell || (u.alive && u.wardT > 0)) {
      const hh = unitHeight(u), bw = Math.min(u.w, sprite ? spriteShadowW(u.tpl, u.dh) : Infinity), cy = u.y - (u.fly ? 26 : 0) - hh * 0.5, rx = Math.max(bw * 0.62, hh * 0.42), ry = hh * 0.62;
      if (shell && typeof wxHolds === 'function' && wxHolds()) { /* the ward is drawn as a volume around it (wxDrawHolds) */ }
      else if (shell) {
        ellipse(ctx, u.x, cy, rx, ry, 'rgba(255,230,140,0.24)');
        ctx.strokeStyle = 'rgba(255,224,120,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(u.x, cy, rx, ry, 0, 0, TAU); ctx.stroke();
      } else {
        const k = 1 + 0.9 * clamp(u.wardT / 0.8, 0, 1);
        ctx.strokeStyle = `rgba(255,214,90,${0.9 - 0.45 * (k - 1)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(u.x, cy, rx * k, ry * k, 0, 0, TAU); ctx.stroke();
      }
    }
    // status effects
    if (u.alive) {
      if (hasFlag(u, 'stun')) for (let i = 0; i < 3; i++) { const a = Game.t * 5 + i * 2.1; circle(ctx, u.x + Math.cos(a) * 12, u.y - unitHeight(u) - 8 + Math.sin(a) * 3, 2.5, '#ffe040'); }

      // the danger marks pulse; under reduced motion they hold steady (the fill-in still counts down)
      const calm = typeof Settings !== 'undefined' && Settings.calm, ta = calm ? 0.9 : 0.6 + 0.4 * Math.sin(Game.t * 14);
      if (u.tele && u.tele.shape === 'rect') { // a sweep: the whole front of it, filling outward, too tall to jump
        const tl = u.tele, k = 1 - tl.t / tl.total, x0 = tl.x, x1 = tl.x + tl.dir * tl.len, lo = Math.min(x0, x1), w = Math.abs(x1 - x0);
        // the column above the floor mark says it hits at body height (no jump clears it): a red wash,
        // streaks running the way the blow will go, and a pulsing far edge where it ends
        const g = ctx.createLinearGradient(0, u.y - 130, 0, u.y); g.addColorStop(0, 'rgba(220,30,20,0.02)'); g.addColorStop(1, `rgba(220,30,20,${0.18 + 0.22 * k})`);
        ctx.fillStyle = g; ctx.fillRect(lo, u.y - 130, w, 130);
        ctx.fillStyle = `rgba(255,60,40,${0.16 + 0.2 * k})`;
        for (let i = 0; i < 3; i++) { // three streaks at body height, each sliding out from the creature
          const f = calm ? 0.2 + i * 0.3 : (Game.t * 1.6 + i * 0.37) % 1, sw = w * 0.34, sx = tl.dir > 0 ? x0 + (w - sw) * f : x0 - sw - (w - sw) * f;
          ctx.fillRect(sx, u.y - 108 + i * 30, sw, 3);
        }
        ctx.strokeStyle = `rgba(255,50,30,${ta})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x1, u.y - 126); ctx.lineTo(x1, u.y - 10); ctx.stroke();
        rr(ctx, lo, u.y - 14, w, 28, 12); ctx.fillStyle = 'rgba(220,30,20,0.18)'; ctx.fill();
        ctx.strokeStyle = `rgba(255,50,30,${ta})`; ctx.lineWidth = 3; ctx.stroke();
        const fw = w * k; rr(ctx, tl.dir > 0 ? x0 : x0 - fw, u.y - 14, fw, 28, 12); ctx.fillStyle = `rgba(255,40,20,${0.25 + k * 0.3})`; ctx.fill();
      } else if (u.tele && u.tele.shape === 'wave') { // a shockwave gathering: the floor both ways turns red, filling outward, and a ring tightens at its feet
        const tl = u.tele, k = 1 - tl.t / tl.total, reachW = tl.ab.range || 500;
        // a dark rim under the red, so it reads on a pale floor (sandstone) as well as a dark one
        ctx.fillStyle = 'rgba(220,30,20,0.2)'; ctx.fillRect(u.x - reachW, u.y - 6, reachW * 2, 12);
        ctx.strokeStyle = 'rgba(40,10,0,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(u.x - reachW, u.y - 7, reachW * 2, 14);
        ctx.fillStyle = `rgba(255,40,20,${0.2 + 0.25 * k})`; ctx.fillRect(u.x - reachW * k, u.y - 6, reachW * 2 * k, 12);
        ctx.strokeStyle = `rgba(255,50,30,${ta})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(u.x, u.y, 30 + 60 * (1 - k), 10 + 12 * (1 - k), 0, 0, TAU); ctx.stroke();
        ctx.lineJoin = 'round';
        for (let pass = 0; pass < 2; pass++) { // chevrons pointing the way the crests will run, dark-rimmed
          ctx.lineWidth = pass ? 4 : 7; ctx.strokeStyle = pass ? `rgba(255,50,30,${ta})` : 'rgba(40,10,0,0.55)';
          for (let dir = -1; dir <= 1; dir += 2) for (let n = 0; n < 2; n++) {
            const cx = u.x + dir * (56 + 30 * k + n * 16);
            ctx.beginPath(); ctx.moveTo(cx - dir * 9, u.y - 15); ctx.lineTo(cx + dir * 5, u.y); ctx.lineTo(cx - dir * 9, u.y + 15); ctx.stroke();
          }
        }
        ctx.lineJoin = 'miter';
      } else if (u.tele) { // the danger zone: a full red circle that fills in as the blow comes
        const k = 1 - u.tele.t / u.tele.total, x = u.tele.x != null ? u.tele.x : u.x, r = u.tele.ab.r;
        ctx.fillStyle = 'rgba(220,30,20,0.18)'; ctx.beginPath(); ctx.ellipse(x, u.y, r, 22, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(255,50,30,${ta})`; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = `rgba(255,40,20,${0.25 + k * 0.3})`; ctx.beginPath(); ctx.ellipse(x, u.y, r * k, 22 * k, 0, 0, TAU); ctx.fill();
      }
      if (u.cast && u.cast.kind === 'eye') { // the eye: safe in the pale circle at its feet, red everywhere beyond it
        const k = clamp(u.cast.el / u.cast.total, 0, 1), r = u.cast.ab.r || 100;
        ctx.fillStyle = `rgba(220,30,20,${0.16 + 0.24 * k})`; ctx.fillRect(0, u.y - 12, Math.max(0, u.x - r), 24); ctx.fillRect(u.x + r, u.y - 12, Math.max(0, WORLD_W - u.x - r), 24);
        ctx.fillStyle = `rgba(170,255,190,${0.12 + 0.12 * k})`; ctx.beginPath(); ctx.ellipse(u.x, u.y, r, 22, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(190,255,200,${ta})`; ctx.lineWidth = 3; ctx.stroke();
      }
      if (u.cast && u.cast.kind === 'charge') { // the charge: a red lane to where it will stop, filling from the creature
        const c = u.cast, k = clamp(c.el / c.total, 0, 1), dir = sign(c.x1 - c.x0) || u.facing, len = Math.abs(c.x1 - c.x0);
        chargeLane(ctx, c.x0, c.y, dir, len); ctx.fillStyle = 'rgba(220,30,20,0.18)'; ctx.fill();
        ctx.strokeStyle = `rgba(255,50,30,${ta})`; ctx.lineWidth = 3; ctx.stroke();
        chargeLane(ctx, c.x0, c.y, dir, len * k); ctx.fillStyle = `rgba(255,40,20,${0.25 + k * 0.3})`; ctx.fill();
      }
      if (u.cast && u.cast.kind === 'bash') { // the bash: its reach, filling as the blow comes
        const k = clamp(u.cast.el / u.cast.total, 0, 1), r = reach(u, Game.player), ry = Math.min(22, r * 0.4);
        ctx.fillStyle = 'rgba(220,30,20,0.18)'; ctx.beginPath(); ctx.ellipse(u.x, u.y, r, ry, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(255,50,30,${ta})`; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = `rgba(255,40,20,${0.25 + k * 0.3})`; ctx.beginPath(); ctx.ellipse(u.x, u.y, r * k, ry * k, 0, 0, TAU); ctx.fill();
      }
      if (u.cast && u.cast.kind === 'nova') { const k = u.cast.el / u.cast.total; ctx.strokeStyle = rgba(SCHOOL_COLOR[u.cast.ab.school] || '#ffffff', 0.7); ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.ellipse(u.x, u.y, u.cast.ab.r, 18, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = rgba(SCHOOL_COLOR[u.cast.ab.school] || '#ffffff', 0.1 + k * 0.2); ctx.fill(); }
    }
  },

  // A healer mending another: a green thread from its hand to its ally, over both, so the player sees
  // whom it saves (and whom to stop it saving).
  drawHealLink(ctx, u, tg) {
    const hx = u.x + u.facing * u.w * 0.35, hy = u.y - (u.fly ? 26 : 0) - unitHeight(u) * 0.62, tx = tg.x, ty = tg.y - (tg.fly ? 26 : 0) - unitHeight(tg) * 0.55;
    const k = clamp(u.cast.el / u.cast.total, 0, 1);
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(90,255,120,${0.3 + 0.2 * k})`; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.strokeStyle = 'rgba(225,255,225,0.95)'; ctx.lineWidth = 2.5; ctx.setLineDash([9, 7]); ctx.lineDashOffset = -Game.t * 70; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    ctx.lineCap = 'butt';
    const r = 9 + 5 * k + Math.sin(Game.t * 10) * 1.5;
    ctx.fillStyle = 'rgba(120,255,150,0.35)'; ctx.beginPath(); ctx.arc(tx, ty, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(200,255,210,0.9)'; ctx.lineWidth = 2; ctx.stroke();
    circle(ctx, hx, hy, 4, 'rgba(200,255,210,0.9)');
  },

  drawPlayer(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    // a skill move (js/data/moves.js): the body's lift, lean, dip, spin and roll; a leap carries the hero to
    // the target's side over its wind-up (the hero arrives there in the game on the impact)
    const act = p.alive && p.act && !p.form && !p.climb && !p.mounted ? p.act : null;
    let mv = null;
    if (act) {
      const u = Math.min(1, act.el / act.m.dur), B = moveBody(act.m, u);
      mv = { m: act.m, u, el: act.el, lean: B.lean, dip: B.dip, lift: B.lift, spin: B.spin, rot: B.rot, school: act.ab.school };
      if (act.m.travel && !act.fired && act.t && act.t !== p) {
        const side = p.x < act.t.x ? -1 : 1, tx = act.t.x + side * (reach(p, act.t) - 8);
        ctx.translate((tx - p.x) * easeStep(0.08, act.m.h, u), (footY(act.t) - p.y) * easeStep(0.08, act.m.h, u));
      }
    }
    if (!p.climb) shadowAt(ctx, p.w * 1.2);
    if (p.air || p.climb) { const fy = floorBelow(p.x, p.y); ctx.restore(); ctx.save(); ctx.translate(p.x, fy); shadowAt(ctx, p.w * 0.9); ctx.restore(); ctx.save(); ctx.translate(p.x, p.y); }
    const lift = p.mounted ? rideLift(p) : 0;
    if (lift) ctx.translate(0, -lift);
    if (mv && mv.lift) ctx.translate(0, -mv.lift);
    const jolt = Game.freeze > 0 && !Game.paused && p === Game.frozenUnit ? shudder(ctx, p) || 0 : 0; // a heavy blow taken
    let flinch = 0;
    if (p.anim.hurt > 0 && p.alive && p.anim.hurtK) { const r = p.anim.hurt / 0.18; flinch = (p.anim.kbDir || 0) * 3.5 * r * r; ctx.translate(flinch, 0); } // a small flinch from the blow
    // a melee blow steps into the enemy a little and back (a two-hander's plants its own foot: TWO_KEYS)
    if (!mv && p.alive && p.anim.atk >= 0 && !p.anim.shot && !p.air && !p.climb && !(p.equip && p.equip.weapon && TWO_HAND[p.equip.weapon.sub])) {
      const a = p.anim.atk, step = p.facing * 4 * easeStep(0.26, 0.5, a) * (1 - easeStep(0.6, 0.92, a));
      flinch += step; ctx.translate(step, 0);
    }
    // a whirl: the far half of its blades' ribbons behind the hero, the near half over it (below)
    const sweep = mv && mv.m.whirl ? ctx.getTransform() : null;
    if (sweep) { drawBladeSweep(ctx, p, mv, false); BladeSweep.want = true; BladeSweep.n = 0; }
    ctx.scale(p.facing * US, US);
    if (mv && mv.spin) { const c = Math.cos(mv.spin * TAU); ctx.scale(Math.abs(c) < 0.03 ? (c < 0 ? -0.03 : 0.03) : c, 1); } // a whirl, turning on the spot (edge-on for an instant)
    if (mv && mv.rot) { ctx.translate(0, -30); ctx.rotate(mv.rot); ctx.translate(0, 30); } // a roll, about the hips
    // fishing: the rod marks where its tip is drawn, in the world (RodTip, js/render/hero.js)
    RodTip.on = false; RodTip.want = !!p.fish;
    RodTip.ox = p.x + flinch + (p.air || p.fly ? 0 : jolt); RodTip.oy = p.y - lift + (p.air || p.fly ? jolt : 0); RodTip.sx = p.facing * US; RodTip.sy = US;
    if (!p.alive) { ctx.rotate(-Math.PI / 2); ctx.translate(-p.h * 0.08, 0); ctx.globalAlpha = 0.85; }
    if (hasFlag(p, 'stealth')) ctx.globalAlpha = 0.4;
    const holds = typeof wxHolds === 'function' && wxHolds(); // wards, shields and charges circle the body (wxDrawHolds)
    if (holds) { /* drawn around the hero, behind and in front */ }
    else if (hasFlag(p, 'immune')) { ellipse(ctx, 0, -p.h * 0.5 / US, p.h * 0.55 / US, p.h * 0.62 / US, 'rgba(255,240,150,0.25)'); }
    if (!holds && p.auras.some((a) => a.absorb > 0)) { ctx.strokeStyle = 'rgba(200,230,255,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -p.h * 0.5 / US, p.h * 0.5 / US, p.h * 0.6 / US, 0, 0, TAU); ctx.stroke(); }
    if (p.anim.hurt > 0) ctx.filter = 'brightness(1.7) saturate(0.6)';
    let P = this.poseFor(p);
    // a hard landing: the knees give and the body sinks over planted feet, then rises (drawn in the
    // pose, so the painted weapon and shield only move with the hands, never squashed)
    if (p.alive && p.anim.land > 0 && !p.climb && !p.mounted) { const r = clamp(p.anim.land / LAND_T, 0, 1); P = Object.assign({}, P, { land: r * r * (3 - 2 * r) * (p.anim.landK || 1) }); }
    if (mv) P = this.movePose(p, P, mv);
    else if (p.alive && p.cast && p.cast.ab && !p.form) { // a cast holds its move's gathered pose, the hands shimmering
      const m = moveOf(p, p.cast.ab);
      if (m && m.arms && m.g) P = Object.assign({}, P, { mv: { m, u: m.g, hold: true }, mvLean: moveBody(m, m.g).lean, mvDip: MV_BODY.dip });
    }
    if (p.form === 'bear') { // Elderbark Form: the painted elderbark treant (the ironbark sprite), or a drawn one until it loads
      const fake = this.ironbark || (this.ironbark = { tpl: MOBS.ironbark, size: 1.15, h: 78 * US, dh: spriteHeight(MOBS.ironbark), anim: {} });
      fake.anim.t = p.anim.t;
      // each swing plays the treant's slam over 0.6 s (the player's own swing pose is much shorter)
      const now = Game.t;
      // its slam lands (0.46 of the way in, like a creature's attack) on the frame the hero's blow does:
      // SWING_LEAD after an auto-attack's swing starts, at once for an ability's
      if (P.atk >= 0 && (fake.ws == null || now - fake.ws > 0.6)) fake.ws = now - 0.46 * 0.6 + Math.max(0, SWING_HIT - P.atk) * SWING_T;
      const wind = fake.ws != null && now - fake.ws < 0.6 ? (now - fake.ws) / 0.6 : null;
      const BP = Object.assign({}, P, { wind });
      if (MobSprites.has('ironbark')) { ctx.scale(1 / US, 1 / US); drawMobSprite(ctx, fake, BP); } else drawCreature(ctx, fake, BP);
    } else {
      const L = lookForPlayer(p);
      // the casting hand is raised and lowered over a few frames instead of snapping to its pose
      const ca = this.castAim || (this.castAim = { k: 0, color: null });
      ca.k = clamp(ca.k + (P.cast && p.alive ? 11 : -6.5) * Math.min(0.05, this.dt ?? 0.016), 0, 1);
      if (P.cast) ca.color = P.castColor;
      else if (ca.k > 0.02 && p.alive && P.atk < 0 && !P.work && P.climb == null) P = Object.assign({}, P, { cast: true, fade: true, castColor: ca.color });
      else ca.k = P.cast ? ca.k : 0;
      if (P.cast) P = Object.assign({}, P, { aim: ca.k * ca.k * (3 - 2 * ca.k) });
      // standing or on the move, eased over a few frames: a two-handed blow plants its front foot only
      // standing, and stepping off or stopping mid-blow blends the legs and the lean (drawHumanoid)
      const st = this.twoStand || (this.twoStand = { k: 1 });
      st.k = clamp(st.k + (P.moving || P.air || P.ride ? -9 : 9) * Math.min(0.05, this.dt ?? 0.016), 0, 1);
      P.stand = st.k;
      if (p.alive && P.climb != null) {
        // on a rope: 12 cached frames of the climb, seen from behind, the rope in the hands
        const f = Math.floor((((P.climb % TAU) + TAU) % TAU) / TAU * 12) % 12;
        drawHumanoidCached(ctx, L, Object.assign({}, P, { climb: f / 12 * TAU, t: 0, moving: false, air: false, atk: -1, cast: false }), 'pl:' + JSON.stringify(L) + (P.back ? ':b' : '') + ':c' + f);
      } else if (p.alive && P.ride) {
        drawHumanoidLive(ctx, L, Object.assign({}, P, { moving: false, air: false, t: P.t }));
      } else if (p.alive && P.atk < 0 && !P.cast && !P.air && !P.work && !P.land && !P.mv) {
        // standing and walking come from cached frames: 24 breaths, 24 steps a stride
        const key = 'pl:' + JSON.stringify(L) + (P.back ? ':b' : '');
        if (!P.moving) { const fr = idleFrame(P.t, 24); drawHumanoidCached(ctx, L, Object.assign({}, P, { t: fr.t }), key + ':i' + fr.f); }
        else { const fr = walkFrame(P.walk); drawHumanoidCached(ctx, L, Object.assign({}, P, { walk: fr.walk, t: fr.t }), key + ':w' + fr.f); }
      } else if (p.alive && P.work && !P.air) {
        // at work: the tool in hand instead of weapon and shield; a pick swing every 0.6 s, always with the
        // tool hand (a dual wielder's last blow may have been the off hand's)
        const tool = P.work === 'fish' ? { sub: 'rod', art: 'rod_cast', q: 0 } : P.work === 'mine' ? { sub: 'pick', art: 'tool_pick', q: 0 } : P.work === 'herb' ? { sub: 'sickle', art: 'tool_sickle', q: 0 } : null;
        const WL = Object.assign({}, L, { dual: false, gear: Object.assign({}, L.gear, { weapon: tool, offhand: null, offWeapon: null }) });
        drawHumanoidLive(ctx, WL, Object.assign({}, P, { moving: false, cast: false, ranged: false, off: false, nock: false, combo: 0, atk: P.work === 'mine' ? Math.min(1, ((P.workT % 0.6) / 0.6) * 1.25) : -1 }));
      } else if (p.alive && P.atk >= 0 && !P.cast && !P.moving && !P.air && !P.land && !P.mv && P.stand === 1 && typeof drawHumanoidPose === 'function') {
        // a blow struck standing: its frames are kept (drawHumanoidPose)
        const st = poseStep(P.atk), key = 'pa:' + JSON.stringify(L) + (P.back ? ':b' : '') + (P.off ? ':o' : '') + (P.nock ? ':n' : '') + (P.ranged ? ':r' : '') + (P.combo ? ':k' + P.combo : '') + ':' + st;
        drawHumanoidPose(ctx, L, Object.assign({}, P, { atk: (st + 0.5) / POSE_STEPS, t: 0 }), key);
      } else drawHumanoidLive(ctx, L, P);
    }
    RodTip.want = false;
    if (sweep) {
      BladeSweep.want = false;
      const s = p.sweepBlades || (p.sweepBlades = []);
      s.length = 0;
      for (let i = 0; i < BladeSweep.n; i++) { const b = BladeSweep.list[i]; s.push({ hx: b.hx, hy: b.hy, tx: b.tx, ty: b.ty, q: b.w && b.w.q }); }
      ctx.filter = 'none'; ctx.save(); ctx.setTransform(sweep); drawBladeSweep(ctx, p, mv, true); ctx.restore();
    }
    ctx.filter = 'none';
    ctx.restore();
    if (p.alive && hasFlag(p, 'stun')) for (let i = 0; i < 3; i++) { const a = Game.t * 5 + i * 2.1; circle(ctx, p.x + Math.cos(a) * 12, p.y - p.h - 8 + Math.sin(a) * 3, 2.5, '#ffe040'); }
    if (!holds && p.auras.some((a) => a.thorns)) { const n = p.auras.find((a) => a.thorns).charges; for (let i = 0; i < n; i++) { const a = Game.t * 3 + (i / 3) * TAU; circle(ctx, p.x + Math.cos(a) * 24, p.y - p.h * 0.5 + Math.sin(a) * 10, 3.5, '#a0e0ff'); } }
    // gather progress / cast bar above head (the HUD has the full bar)
    if (p.cast && p.cast.gather) { const k = p.cast.el / p.cast.total; rr(ctx, p.x - 24, p.y - p.h - 22, 48, 6, 3); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill(); rr(ctx, p.x - 24, p.y - p.h - 22, 48 * k, 6, 3); ctx.fillStyle = '#ffd040'; ctx.fill();
      // what the bar is for, written over it (this is the only bar a gather or a recall shows)
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.fillStyle = '#ffe9a8';
      const label = (p.cast.name || 'Gathering').replace(/\.+$/, ''); ctx.strokeText(label, p.x, p.y - p.h - 26); ctx.fillText(label, p.x, p.y - p.h - 26); }
  },

  drawNpc(ctx, n, labels = []) {
    n.anim.t += this.dt || 0; // real time, so idles play at one speed on every screen (and hold through a hit-stop)
    ctx.save(); ctx.translate(n.x, n.y);
    shadowAt(ctx, 34 * US);
    ctx.scale(n.facing * US, US);
    const tpl = npcTpl(n.npc.id);
    let h = n.h;
    if (MobSprites.has(tpl.id)) {
      // the painted NPC, breathing or playing its idle animation; a per-NPC phase keeps a crowd out of step
      const fake = n.spr || (n.spr = { tpl, dh: spriteHeight(tpl), anim: {} });
      ctx.scale(1 / US, 1 / US);
      drawMobSprite(ctx, fake, { t: n.anim.t + (n.npc.id.length % 5) * 0.37, walk: 0, moving: false, atk: -1, cast: false, dead: false });
      h = fake.dh;
    } else {
      const fr = idleFrame(n.anim.t + (n.npc.id.length % 5) * 0.37);
      drawHumanoidCached(ctx, lookForNpc(n.npc), { t: fr.t, walk: 0, moving: false, atk: -1, cast: false, ranged: false, back: n.facing < 0 }, 'npc:' + n.npc.id + ':' + fr.f + (n.facing < 0 ? ':b' : ''));
    }
    ctx.restore();
    // name and marker
    const sub = n.npc.title || (n.npc.vendor ? 'Merchant' : '');
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    const half = Math.max(ctx.measureText(n.npc.name).width, ctx.measureText(sub).width) / 2 + 7;
    const x = clamp(n.x, half, WORLD_W - half);
    let top = n.y - h - 16;
    while (labels.some(a => Math.abs(a.x - x) < a.half + half && Math.abs(a.y - top) < 56)) top -= 56;
    labels.push({ x, y:top, half });
    ctx.textAlign = 'center';
    rr(ctx,x-half,top-13,half*2,sub ? 31 : 18,5);
    ctx.fillStyle = 'rgba(6,16,27,.80)'; ctx.fill();
    labelText(ctx, n.npc.name, x, top, 'bold 12px "Trebuchet MS", sans-serif', '#a6efbe', '#08121e', 2);
    if (sub) labelText(ctx, sub, x, top + 13, '11px "Trebuchet MS", sans-serif', '#f2ddad', '#08121e', 2);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    const mk = npcMarker(Game.player, n.id);
    const my = top - 18 + Math.sin(Game.t * 3) * 3;
    if (mk) {
      ctx.font = 'bold 28px Georgia, serif';
      const ch = mk === 'available' || mk === 'daily' ? '!' : '?', blue = mk === 'daily' || mk === 'dturnin';
      ctx.lineWidth = 4; ctx.strokeStyle = blue ? '#0a1a40' : '#3a2400'; ctx.strokeText(ch, n.x, my);
      ctx.fillStyle = mk === 'active' ? '#b0b0b0' : blue ? '#4aa8ff' : '#ffd21a'; ctx.fillText(ch, n.x, my);
    } else if (n.npc.trainer) {
      // a trainer shows a gold star while there is something to learn
      const any = trainableCount(Game.player) > 0;
      ctx.font = any ? 'bold 26px Georgia, serif' : '16px sans-serif';
      if (any) { ctx.lineWidth = 4; ctx.strokeStyle = '#3a2400'; ctx.strokeText('✦', n.x, my); }
      ctx.fillStyle = any ? '#ffd21a' : '#ffe9a8'; ctx.fillText('✦', n.x, any ? my : my + 6);
    } else if (n.npc.vendor || n.npc.stable) {
      ctx.font = '16px sans-serif'; ctx.fillStyle = '#ffe9a8'; ctx.fillText(n.npc.vendor ? '¤' : '✈', n.x, my + 6);
    }
  },

  drawSelection(ctx, u) {
    const hostile = u.kind === 'mob';
    ctx.strokeStyle = hostile ? 'rgba(255,60,40,0.9)' : 'rgba(80,255,80,0.9)';
    ctx.lineWidth = 2.5;
    const rw = Math.min(u.w, u.tpl && MobSprites.has(u.tpl.id) ? spriteShadowW(u.tpl, u.dh) : Infinity); // the ring fits the painting, like the shadow
    ctx.beginPath(); ctx.ellipse(u.x, u.y + 1, rw * 0.65 + 6, 7 + rw * 0.06, 0, 0, TAU); ctx.stroke();
  },

  // How wide a creature's plate is drawn: its name (or its affix line, if longer), measured once.
  plateW(ctx, u) {
    if (u.plateW) return u.plateW;
    ctx.font = `bold ${u.rank !== 'normal' || u.gleam ? 13 : 11}px "Trebuchet MS", sans-serif`;
    let w = ctx.measureText(u.gleam ? `✦ ${u.name} ✦` : u.name).width;
    if (u.affixLine) { ctx.font = 'bold 10px "Trebuchet MS", sans-serif'; w = Math.max(w, ctx.measureText(u.affixLine).width); }
    return (u.plateW = Math.ceil(w));
  },

  drawPlate(ctx, u) {
    const p = Game.player;
    const top = u.y - unitHeight(u) - (u.fly ? 36 : 8) - (u.tpl.arch === 'drake' && !u.dh ? 20 : 0) - (u.plateOff || 0);
    // the target's plate gives way to its frame where it would reach up into the line of yells and
    // warnings that hangs below the frame (css #emotes: 128 px down the stage, 146 when the target wears
    // auras): a big boss's name, bars and cast are read there instead of written over
    if (p.target === u && top - (u.affixLine || u.gleam ? (u.affixLine && u.gleam ? 46 : 34) : 24) < (u.auras.some(hasIcon) ? 162 : 144) + VH - STAGE_H - (this.camY || 0)) return;
    const col = conColor(u.level, p.level);
    if (!plateShown(p, u)) return;
    ctx.textAlign = 'center';
    ctx.font = `bold ${u.rank !== 'normal' || u.gleam ? 13 : 11}px "Trebuchet MS", sans-serif`;
    const label = u.gleam ? `✦ ${u.name} ✦` : `${u.name}`;
    if (u.nameW == null) u.nameW = ctx.measureText(label).width; // once: the quest ◆ sits just after the name
    labelText(ctx, label, u.x, top - 12, ctx.font, u.gleam ? '#bff4ff' : mobNameColor(u), 'rgba(0,0,0,0.8)', 3);
    if (u.gleam) labelText(ctx, `Gleaming ${u.kindName}`, u.x, top - 26, '10px "Trebuchet MS", sans-serif', '#e8f8ff', 'rgba(0,0,0,0.8)', 3);
    if (u.affixLine) labelText(ctx, u.affixLine, u.x, top - (u.gleam ? 38 : 26), 'bold 10px "Trebuchet MS", sans-serif', '#ffd040', 'rgba(0,0,0,0.8)', 3); // its affixes, in gold over its name (over a gleam's kind line)
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    // level badge
    const lv = u.rank === 'boss' ? '☠' : String(u.level) + (u.rank === 'elite' ? '+' : '');
    ctx.font = 'bold 11px sans-serif';
    const w = 52;
    rr(ctx, u.x - w / 2, top - 6, w, 6, 2); ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fill();
    // the health just lost lingers as a pale chip a moment before it drains away (see hpChip)
    const k = Math.max(0, u.hp / u.st.maxHp), lag = hpChip(u, u.hp, u.st.maxHp, this.dt);
    if (lag > k) { rr(ctx, u.x - w / 2 + 1, top - 5, (w - 2) * lag, 4, 2); ctx.fillStyle = CHIP_COLOR; ctx.fill(); }
    rr(ctx, u.x - w / 2 + 1, top - 5, (w - 2) * k, 4, 2); ctx.fillStyle = '#e02a1a'; ctx.fill();
    const gd = u.guardMax ? 4 : 0; // a guarded foe's gold guard bar hangs under its health
    if (gd) {
      rr(ctx, u.x - w / 2, top + 0.5, w, 4.5, 1.5); ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fill();
      const gk = clamp(u.guard / u.guardMax, 0, 1);
      if (gk > 0) { rr(ctx, u.x - w / 2 + 1, top + 1, (w - 2) * gk, 3, 1); ctx.fillStyle = '#ffd040'; ctx.fill(); }
    }
    labelText(ctx, lv, u.x - w / 2 - 10, top + 1, 'bold 11px sans-serif', col, 'rgba(0,0,0,0.8)', 3); ctx.font = 'bold 11px sans-serif';
    if (u.rank !== 'normal') { ctx.fillStyle = '#ffd040'; ctx.font = 'bold 10px sans-serif'; ctx.fillText(u.rank === 'boss' ? 'BOSS' : 'ELITE', u.x + w / 2 + 16, top + 1); }
    // mob cast bar
    if (u.cast && u.cast.kind !== 'bolt' || (u.cast && u.tpl.ranged && u.tpl.ranged.school !== 'physical')) {
      // orange: it can be stopped; grey with a white rim (a guarded foe's): it cannot, so move
      const k = u.cast.el / u.cast.total;
      rr(ctx, u.x - 30, top + 4 + gd, 60, 7, 2); ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fill();
      if (gd) { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1; ctx.stroke(); }
      rr(ctx, u.x - 29, top + 5 + gd, 58 * k, 5, 2); ctx.fillStyle = gd ? '#9aa0a8' : '#ffb020'; ctx.fill();
      if (u.cast.name && u.cast.kind !== 'bolt') { ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = gd ? '#e8eaee' : '#ffe0a0'; ctx.fillText(u.cast.name, u.x, top + 22 + gd); }
    }
    if (questNeedsMob(p, u.tpl.id)) { // after the name, clear of its last letters (and of a BOSS or ELITE tag)
      const mx = u.x + Math.max(u.nameW / 2 + 10, u.rank !== 'normal' ? w / 2 + 34 : 0);
      ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 14px Georgia, serif'; ctx.strokeStyle = '#3a2400'; ctx.strokeText('◆', mx, top - 10); ctx.fillText('◆', mx, top - 10);
    }
  },

  // A boss's shockwave: a crest of earth (or storm) running along the floor, its wake behind it.
  drawWaves(ctx) {
    const ws = Game.waves;
    if (!ws || !ws.length) return;
    for (const w of ws) {
      const col = w.ab.color || '#ffc870', a = Math.min(1, w.left / 120);
      ctx.save();
      ctx.translate(w.x, w.y); ctx.scale(w.dir, 1); ctx.globalAlpha = a;
      ctx.fillStyle = rgba(col, 0.25); ctx.fillRect(-70, -4, 64, 6); // the wake
      ctx.beginPath(); // the crest: a crescent leaning the way it runs
      ctx.moveTo(-12, 2); ctx.quadraticCurveTo(8, -12, 0, -38); ctx.quadraticCurveTo(26, -18, 14, 2); ctx.closePath();
      ctx.fillStyle = rgba(col, 0.9); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    }
  },

  // ------------------------------------------------------------ fx
  drawDrops(ctx) {
    let beams = 0;
    for (const d of Game.drops) {
      if (d.t < 0) continue; // still to leave its boss or cache
      const bob = d.landed ? Math.sin(Game.t * 4 + d.x) * 2 : 0;
      const x = d.x, y = d.y - 4 + bob;
      if (d.money) { circle(ctx, x, y, 6, '#c89a20'); circle(ctx, x - 1, y - 1, 4.5, '#ffd84a'); }
      else if (d.quest) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 20); g.addColorStop(0, 'rgba(255,220,80,0.8)'); g.addColorStop(1, 'rgba(255,220,80,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 20, 0, TAU); ctx.fill();
        const qi = BLD['q_' + d.quest.key];
        if (qi) { const s = 28 / Math.max(qi.naturalWidth, qi.naturalHeight); ctx.drawImage(qi, x - qi.naturalWidth * s / 2, y + 6 - qi.naturalHeight * s, qi.naturalWidth * s, qi.naturalHeight * s); }
        else { rr(ctx, x - 6, y - 7, 12, 14, 3); ctx.fillStyle = '#f0e0a0'; ctx.fill(); }
      }
      else if (d.item) {
        const q = Math.min(5, d.item.q || 0), qc = QUALITY[q].color;
        if (q >= 2) { const g = ctx.createRadialGradient(x, y, 0, x, y, 20); g.addColorStop(0, rgba(qc, 0.7)); g.addColorStop(1, rgba(qc, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 20, 0, TAU); ctx.fill(); }
        // rare or finer gear lights up where it lies
        if (q >= 3 && d.landed && d.item.kind === 'equip' && beams < DROP_BEAM.max) { beams++; this.drawDropBeam(ctx, x, y, q, qc); }
        // a rare or finer find shows its painted icon, fitted whole into a 26px box; the rest a sack
        const im = q >= 3 ? dropIcon(d.item) : null;
        let top = y - 8;
        if (im) { const iw = im.naturalWidth, ih = im.naturalHeight, k = 26 / Math.max(iw, ih); ctx.drawImage(im, x - (iw * k) / 2, y + 6 - ih * k, iw * k, ih * k); top = y + 6 - ih * k; }
        else { ellipse(ctx, x, y + 1, 8, 7, '#8a6a3a'); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(x - 3, y - 8, 6, 3); }
        if (d.up) { // an upgrade for the hero: a green arrow over it
          const ty = top - 4;
          ctx.beginPath(); ctx.moveTo(x, ty - 8); ctx.lineTo(x + 6.5, ty); ctx.lineTo(x - 6.5, ty); ctx.closePath();
          ctx.lineJoin = 'round'; ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.stroke(); ctx.fillStyle = '#47e05a'; ctx.fill();
          top = ty - 9;
        }
        if (d.full) { // waiting for room in the bags
          ctx.textAlign = 'center'; ctx.font = 'bold 10px "Trebuchet MS", sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
          ctx.strokeText('Bags full', x, top - 6); ctx.fillStyle = '#ffb060'; ctx.fillText('Bags full', x, top - 6);
        }
      }
    }
  },

  // The beam over a rare (short), epic (tall, pulsing) or legendary (to the top of the view) piece:
  // a soft column in the quality's colour with a brighter core, edged in a faint shadow so a blue
  // beam still stands out on snow or a blue sky. Its gradients are made once per quality.
  drawDropBeam(ctx, x, y, q, qc) {
    const B = DROP_BEAM[q], top = VH - STAGE_H - (this.camY || 0) - 4;
    const h = B.h || Math.max(B.w, y - top);
    const G = this.beamG || (this.beamG = {});
    if (!G[q]) { // the column in the quality's colour, its core paled toward white, and the edges
      const grad = (c, a0, a1, a2) => {
        const gr = ctx.createLinearGradient(0, 0, 0, -(B.h || VH));
        gr.addColorStop(0, rgba(c, a0)); gr.addColorStop(0.55, rgba(c, a1)); gr.addColorStop(1, rgba(c, a2));
        return gr;
      };
      G[q] = [grad(qc, 1, B.h ? 0.6 : 0.6, B.h ? 0 : 0.2), grad(shade(qc, 2 / 3), 1, B.h ? 0.6 : 0.6, B.h ? 0 : 0.2), grad('#000000', 0.7, 0.35, 0)];
    }
    const a = q === 4 ? B.a + 0.25 * (0.5 + 0.5 * Math.sin(Game.t * 4 * Math.PI)) : B.a;
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = G[q][0];
    if (q >= 4) { ctx.globalAlpha = a * 0.3; ctx.fillRect(-B.w * 1.5, -h, B.w * 3, h); } // a soft halo
    ctx.globalAlpha = Math.min(1, a * 1.4); ctx.fillRect(-B.w / 2, -h, B.w, h);
    ctx.fillStyle = G[q][2]; ctx.fillRect(-B.w / 2 - 1, -h, 1, h); ctx.fillRect(B.w / 2, -h, 1, h);
    ctx.globalAlpha = Math.min(1, a * 1.9); ctx.fillStyle = G[q][1]; ctx.fillRect(-B.w / 6, -h, B.w / 3, h);
    ctx.restore();
  },

  drawProjectiles(ctx) {
    for (const p of Game.projectiles) {
      if (typeof cfxTrail === 'function') cfxTrail(ctx, p); // its light and the ribbon it drags
      if (drawProjectileFx(ctx, p)) continue;
      const c = projColor(p.kind);
      ctx.save(); ctx.translate(p.x, p.y);
      if (p.kind === 'arrow' || p.kind === 'arrowg') { ctx.rotate(p.ang || 0); limb(ctx, -14, 0, 8, 0, 2, '#d8c8a0'); ctx.fillStyle = p.kind === 'arrowg' ? '#60ff40' : '#c0c0c0'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(6, -3); ctx.lineTo(6, 3); ctx.fill(); ctx.fillStyle = '#e0e0e0'; ctx.fillRect(-15, -2, 4, 4); }
      else if (p.kind === 'hammer') { ctx.rotate(p.rot); ctx.fillStyle = '#ffe080'; ctx.fillRect(-3, -10, 6, 20); ctx.fillRect(-9, -12, 18, 8); }
      else if (p.kind === 'web') { ctx.strokeStyle = '#f0f0f0'; ctx.lineWidth = 1.5; for (let i = 0; i < 6; i++) { const a = i * 1.05 + p.rot * 0.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); ctx.stroke(); } }
      else {
        const r = p.kind === 'meteor' ? 16 : p.kind === 'fire' ? 8 : 6.5;
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, c); g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 2.2, 0, TAU); ctx.fill();
        if (p.kind === 'frost') { ctx.rotate(p.ang || 0); ctx.fillStyle = '#e0f8ff'; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -4); ctx.lineTo(-6, 4); ctx.fill(); }
      }
      ctx.restore();
    }
  },

  drawGroundFx(ctx) {
    for (const g of Game.ground) {
      if (drawGroundSpellFx(ctx, g)) continue;
      const a = 0.25 + Math.sin(Game.t * 5) * 0.08;
      const gy = g.y || GROUND;
      const gr = ctx.createRadialGradient(g.x, gy, 0, g.x, gy, g.r);
      gr.addColorStop(0, rgba(g.color, a + 0.15)); gr.addColorStop(1, rgba(g.color, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(g.x, gy, g.r, 20, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(g.color, 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(g.x, gy, g.r, 20, 0, 0, TAU); ctx.stroke();
    }
  },

  drawFx(ctx) {
    for (const f of Game.fx) {
      const k = f.t / f.life;
      ctx.save();
      switch (f.type) {
        case 'slash': { // the smear of the blade, the way it carries through the body, as wide as the weapon
          if (f.dir < 0) { ctx.translate(f.x * 2, 0); ctx.scale(-1, 1); }
          drawSmear(ctx, f, k); break;
        }
        case 'impact': case 'burst': { ctx.strokeStyle = rgba(f.color || '#ffffff', 1 - k); ctx.lineWidth = 2.5; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const r1 = 6 + k * 18, r2 = 12 + k * 28; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1); ctx.lineTo(f.x + Math.cos(a) * r2, f.y + Math.sin(a) * r2); ctx.stroke(); } break; }
        case 'ring': { ctx.strokeStyle = rgba(f.color || '#ffffff', 1 - k); ctx.lineWidth = 5 * (1 - k) + 1; ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * (0.3 + k * 0.7), 18 * (0.3 + k * 0.7) + 4, 0, 0, TAU); ctx.stroke(); break; }
        case 'glow': case 'heal': { const c = f.type === 'heal' ? '#80ff80' : f.color || '#ffffff'; const g = ctx.createLinearGradient(0, f.y - 90, 0, f.y); g.addColorStop(0, rgba(c, 0)); g.addColorStop(1, rgba(c, 0.45 * (1 - k))); ctx.fillStyle = g; ctx.fillRect(f.x - 26, f.y - 90, 52, 90); break; }
        case 'levelup': { const g = ctx.createLinearGradient(0, 0, 0, f.y); g.addColorStop(0, 'rgba(255,230,120,0)'); g.addColorStop(1, `rgba(255,230,120,${0.7 * (1 - k)})`); ctx.fillStyle = g; ctx.fillRect(f.x - 40, 0, 80, f.y); ctx.strokeStyle = `rgba(255,220,80,${1 - k})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(f.x, f.y, 30 + k * 80, 8 + k * 14, 0, 0, TAU); ctx.stroke(); break; }
        case 'lightning': { ctx.strokeStyle = `rgba(200,230,255,${1 - k})`; ctx.lineWidth = 3; ctx.shadowColor = '#80c0ff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.moveTo(f.x, f.y); const n = 7; for (let i = 1; i <= n; i++) { const t = i / n; ctx.lineTo(lerp(f.x, f.tx, t) + (i < n ? rand(-10, 10) : 0), lerp(f.y, f.ty, t) + (i < n ? rand(-12, 12) : 0)); } ctx.stroke(); break; }
        case 'beam': { const g = ctx.createLinearGradient(0, 0, 0, f.y); g.addColorStop(0, rgba(f.color, 0)); g.addColorStop(1, rgba(f.color, 0.7 * (1 - k))); ctx.fillStyle = g; ctx.fillRect(f.x - 14, 0, 28, f.y); break; }
        case 'drain': { for (let i = 0; i < 6; i++) { const t = (k + i / 6) % 1; circle(ctx, lerp(f.x, f.tx, t), lerp(f.y, f.ty, t) - Math.sin(t * Math.PI) * 30, 3, rgba(f.color, 1 - k * 0.5)); } break; }
        case 'dash': { ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - k)})`; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(f.x, f.y - 15 - i * 15); ctx.lineTo(f.tx, f.y - 15 - i * 15); ctx.stroke(); } break; }
        case 'blink': { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; circle(ctx, f.x + Math.cos(a) * k * 30, f.y + Math.sin(a) * k * 30, 3 * (1 - k), '#d0a0ff'); } break; }
        case 'summon': { ctx.strokeStyle = rgba(f.color || '#ffffff', 1 - k); ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(f.x, f.y, 40 * k + 10, 8 * k + 3, 0, 0, TAU); ctx.stroke(); break; }
        case 'spell': drawSpellFx(ctx, f); break;
        case 'quest': { // two gold rings rolling out across the ground, the second a beat behind
          ctx.lineWidth = 3;
          for (let j = 0; j < 2; j++) {
            const kj = clamp((k - j * 0.18) / (1 - j * 0.18), 0, 1), e = 1 - (1 - kj) * (1 - kj);
            if (kj <= 0) continue;
            ctx.strokeStyle = `rgba(255,214,90,${(1 - kj) * (j ? 0.7 : 1)})`;
            ctx.beginPath(); ctx.ellipse(f.x, f.y, 30 + e * 90, 8 + e * 16, 0, 0, TAU); ctx.stroke();
          }
          break;
        }
      }
      ctx.restore();
    }
  },

  drawParticles(ctx) {
    for (const q of Game.particles) {
      const a = 1 - q.t / q.life; ctx.globalAlpha = a; ctx.fillStyle = q.c;
      if (q.sp) { const s = q.s * (0.6 + 0.4 * Math.sin(q.t * 16)); ctx.fillRect(q.x - s, q.y - 1, s * 2, 2); ctx.fillRect(q.x - 1, q.y - s, 2, s * 2); ctx.fillRect(q.x - 2, q.y - 2, 4, 4); } // a twinkle
      else ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s);
    }
    ctx.globalAlpha = 1;
  },

  // Floating text: everything else first, then the hero's crits on top. A crit pops large out of a
  // brief orange starburst; a status word (Dodge, Stunned...) does not pop at all.
  drawTexts(ctx) {
    ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    for (let pass = 0; pass < 2; pass++) {
      for (const f of Game.texts) {
        const crit = f.kind === 'crit';
        if (crit !== (pass === 1)) continue;
        const k = f.t / f.life;
        const pop = crit ? (f.t < 0.15 ? 1 + 0.7 * (1 - f.t / 0.15) : 1) : f.kind === 'status' ? 1 : f.t < 0.12 ? 1 + (0.12 - f.t) * 4 : 1;
        const fade = (k > 0.7 ? (1 - k) / 0.3 : 1) * (f.cut != null ? Math.max(0, 1 - (f.t - f.cut) / FT_CUT) : 1); // (cut: pushed off the top of a tall stack)
        if (crit && f.t < 0.25) { ctx.globalAlpha = 0.55 * (1 - f.t / 0.25) * fade; ctx.fillStyle = '#ff9a20'; starPath(ctx, f.x, f.y - 5 * f.size, 18 * f.size * pop, 8); ctx.fill(); }
        ctx.globalAlpha = fade;
        ctx.font = textFont(Math.round(15 * f.size * pop));
        ctx.lineWidth = crit ? 4.5 : 3.5;
        ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
      }
    }
    ctx.globalAlpha = 1;
  },

  drawInteractHint(ctx) {
    const p = Game.player;
    if (!p.alive || Game.transition) return;
    const it = Game.nearestInteractable();
    if (!it) return;
    const label = it.kind === 'npc' ? 'Talk' : it.kind === 'door' ? 'Enter' : it.kind === 'gather' ? GATHER[it.o.g].verb.replace('...', '')
      : it.kind === 'node' ? `${it.o.kind === 'ore' ? 'Mine' : 'Gather'} ${MATS[it.o.kind + it.o.tier].name}` : it.kind === 'bank' ? 'Open bank' : it.kind === 'cache' ? 'Open the Rift Cache' : it.kind === 'empower' ? 'Empower your gear' : it.kind === 'fishspot' ? fishHint(p) : it.kind === 'cookfire' ? 'Cook' : 'Read';
    const key = Input.touch || !Keys.first('interact') ? '' : `[${Keys.first('interact')}] `;
    const x = it.kind === 'npc' ? it.o.x : it.o.x, y = GROUND + 26;
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(key + label).width + 16;
    rr(ctx, x - tw / 2, y - 13, tw, 20, 6); ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(key + label, x, y + 2);
  },

  // ------------------------------------------------------------ title backdrop
  // Behind the menus: the painting of wherever the chosen hero stands (the meadow when
  // there is none), fading from one to the next and darkened towards the edges.
  drawTitleBackdrop(ctx, dt) {
    this.titleT = (this.titleT || 0) + dt;
    const pv = UI.preview, sc = pv && pv.screen && SCREENS[pv.screen], key = sc ? sc.id : 'title';
    const bgs = this.titleBgs || (this.titleBgs = {});
    if (!bgs[key]) {
      if (Object.keys(bgs).length > 6) for (const k in bgs) if (k !== this.titleKey) delete bgs[k];
      bgs[key] = buildBackdrop(sc || { id: 'title', theme: 'meadow', feat: ['flowers'] }, this.k, true);
    }
    if (key !== this.titleKey) { this.titleFrom = bgs[this.titleKey] || null; this.titleKey = key; this.titleFade = this.titleFrom ? 0 : 1; }
    this.titleFade = Math.min(1, (this.titleFade == null ? 1 : this.titleFade) + dt / 0.5);
    if (this.titleFade < 1 && this.titleFrom) { ctx.drawImage(this.titleFrom, 0, 0, VW, VH); ctx.globalAlpha = this.titleFade; } else this.titleFrom = null;
    ctx.drawImage(bgs[key], 0, 0, VW, VH);
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(VW / 2, VH * 0.56, 120, VW / 2, VH * 0.56, 640);
    g.addColorStop(0, 'rgba(7,14,29,0.32)'); g.addColorStop(0.45, 'rgba(8,6,16,0.5)'); g.addColorStop(1, 'rgba(6,4,12,0.88)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    if (pv) UI.drawPreview(ctx, this.titleT);
  },
};
