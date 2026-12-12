'use strict';
// Casting circles, bolt trails, impacts and the living edge of ground effects.
//
//   a spell with a cast time    a painted circle of its school lies flat on the ground under the caster,
//                               turning slowly and brightening as the cast fills, with motes rising from
//                               its rim; the release is a flash that rolls outward (assets/fx/cx_<school>.webp)
//   a bolt in flight            a soft light, a short ribbon behind it and motes left in its wake
//   a bolt landing              a quick painted flash of its element, a shock ring and debris thrown
//                               the way the bolt was going (assets/fx/ix_<element>.webp)
//   a spell's blow              the code-drawn square sparks become painted debris of its element
//   a ground effect             its true reach is a breathing ring, with small things rising along it
//
// The paintings are SpriteCook's; the debris and motes are the wrap-around elements of
// js/render/wrapfx.js (which this file needs: wxBodied, wxLight, wxStamp, wxFew, WX_IMG, WX_BODY, WX_TAIL).
// Nothing allocates per frame: circles, bursts, rings and bits live in fixed pools, tinted rings are
// made once per colour. Fewer Effects and Reduce Motion drop the motes, the debris and the ribbons and
// keep the circle, the flash and the ring. Until the sprites have loaded every hook returns false and
// the code-drawn effects play as before.

const CFX_IMG = {}, CFX_BODY = {}, CFX_DARK = {};
const CFX_CIRCLES = ['holy', 'sun', 'fire', 'frost', 'arcane', 'shadow', 'necro', 'storm', 'nature'];
const CFX_BURSTS = ['fire', 'frost', 'holy', 'shadow', 'arcane', 'nature', 'storm', 'poison', 'steel', 'water', 'ring', 'shock'];
function loadCastFx(data) {
  if (typeof Image === 'undefined') return;
  const one = (key) => {
    const img = new Image();
    img.onload = () => { CFX_IMG[key] = img; CFX_BODY[key] = typeof wxBodied === 'function' ? wxBodied(img) : img; if (key[1] === 'x' && key[0] === 'c') CFX_DARK[key] = cfxDarkened(CFX_BODY[key]); };
    img.src = data && data[key] ? data[key] : 'assets/fx/' + key + '.webp';
  };
  for (const n of CFX_CIRCLES) one('cx_' + n);
  for (const n of CFX_BURSTS) one('ix_' + n);
}
// a circle's shape in deep shadow: laid just under it, it parts the circle from ground of its own hue
// (a green circle on grass, a sun circle on lava)
function cfxDarkened(img) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth || img.width; cv.height = img.naturalHeight || img.height;
  const cx = cv.getContext('2d');
  if (!cx) return null;
  cx.drawImage(img, 0, 0);
  cx.globalCompositeOperation = 'source-in'; cx.fillStyle = 'rgb(18,12,26)'; cx.fillRect(0, 0, cv.width, cv.height);
  return cv;
}
function cfxOn() { return !!(CFX_IMG.ix_ring && CFX_IMG.cx_holy && typeof WX_IMG !== 'undefined' && WX_IMG.st_gold); }

// ---- the elements ----------------------------------------------------------------------------
// circle: the casting circle; burst: the flash of an impact; rgb: its light; bits: what it throws off
// (wrap-around sprites); trail: the streak a bolt of it drags.
const CFX_EL = {
  holy: { circle: 'holy', burst: 'holy', rgb: '255,232,150', bits: ['spark_star', 'mote_gold'], trail: 'st_gold' },
  sun: { circle: 'sun', burst: 'holy', rgb: '255,196,110', bits: ['mote_gold', 'rune_sun3', 'ember1'], trail: 'st_dawn' },
  fire: { circle: 'fire', burst: 'fire', rgb: '255,150,70', bits: ['ember1', 'ember3'], trail: 'st_fire' },
  frost: { circle: 'frost', burst: 'frost', rgb: '160,220,255', bits: ['ice1', 'flake1', 'ice3'], trail: 'st_frost' },
  arcane: { circle: 'arcane', burst: 'arcane', rgb: '235,140,255', bits: ['rune_arc1', 'spark_star', 'rune_arc3'], trail: 'st_arcane' },
  moon: { circle: 'shadow', burst: 'arcane', rgb: '200,170,255', bits: ['spark_star', 'mote_gold'], trail: 'st_arcane' },
  shadow: { circle: 'shadow', burst: 'shadow', rgb: '176,122,255', bits: ['wisp1', 'wisp3'], trail: 'st_shadow' },
  necro: { circle: 'necro', burst: 'poison', rgb: '170,255,110', bits: ['bone2', 'fang', 'wisp2'], trail: 'st_necro' },
  storm: { circle: 'storm', burst: 'storm', rgb: '150,205,255', bits: ['zap1', 'zap2'], trail: 'st_bolt' },
  water: { circle: 'storm', burst: 'water', rgb: '120,200,255', bits: ['drop1', 'drop2'], trail: 'st_water' },
  nature: { circle: 'nature', burst: 'nature', rgb: '160,240,110', bits: ['leaf_oak', 'leaf_round', 'petal_white'], trail: 'st_life' },
  spirit: { circle: 'nature', burst: 'nature', rgb: '120,255,230', bits: ['leaf_willow', 'spark_star'], trail: 'st_spirit' },
  poison: { burst: 'poison', rgb: '150,235,90', bits: ['seed'], trail: 'st_life', plain: 1 },
  steel: { burst: 'steel', rgb: '255,236,190', bits: ['spark_star'], trail: 'st_wind', plain: 1 },
  blades: { burst: 'steel', rgb: '220,230,255', bits: ['steel1', 'spark_star'], plain: 1 },
  earth: { burst: 'steel', rgb: '230,200,150', bits: ['stone1'], plain: 1 },
};
// the names of each element's paintings, made once here so that no name is built while drawing
for (const id in CFX_EL) { const el = CFX_EL[id]; el.cxKey = el.circle ? 'cx_' + el.circle : ''; el.ixKey = 'ix_' + el.burst; el.ringImg = null; }
// its shock ring, tinted to its light once
function cfxRingOf(el) { return el.ringImg || (el.ringImg = cfxTinted('ix_ring', el.rgb)); }
const CFX_SCHOOL = { holy: 'holy', fire: 'fire', frost: 'frost', nature: 'nature', shadow: 'shadow', arcane: 'arcane', lightning: 'storm', physical: 'steel' };
const CFX_KIND = { arrow: 'steel', arrowg: 'poison', holy: 'holy', fire: 'fire', frost: 'frost', shadow: 'shadow', arcane: 'arcane', nature: 'nature', hammer: 'sun', meteor: 'fire', bolt: 'storm' };
// abilities whose look is not their school's
const CFX_AB = {
  s_heal: 'water', s_tide: 'water', h_wolf: 'spirit', h_pack: 'spirit', h_venom: 'poison', r_knee: 'poison', r_viper: 'poison', h_trap: 'fire',
  wl_bolt: 'necro', wl_imp: 'necro', wl_skull: 'necro', wl_curse: 'necro', d_moon: 'moon', d_moonfall: 'moon',
};
// The element of an ability (by id or object), or of a bare projectile kind or school.
function cfxElOf(ab, kind, school) {
  if (typeof ab === 'string') ab = typeof ABIL !== 'undefined' ? ABIL[ab] : null;
  let id = null;
  if (ab) id = CFX_AB[ab.id] || (ab.school === 'holy' && ab.cls === 'paladin' ? 'sun' : ab.school !== 'physical' && ab.cls === 'shaman' ? 'storm' : CFX_SCHOOL[ab.school]);
  if (!id || (id === 'steel' && kind && CFX_KIND[kind])) id = (kind && CFX_KIND[kind]) || id || CFX_SCHOOL[school];
  return id ? CFX_EL[id] : null;
}

// ---- pools -----------------------------------------------------------------------------------
const CFX_BITS = [];
const CFX_BURST = [];
const CFX_CIRC = [];
const CFX_RING = [];
for (let i = 0; i < 72; i++) CFX_BITS.push({ on: false, img: null, body: null, x: 0, y: 0, vx: 0, vy: 0, g: 0, rot: 0, vr: 0, t: 0, life: 1, sz: 10, add: false });
for (let i = 0; i < 10; i++) CFX_BURST.push({ on: false, el: null, x: 0, y: 0, t: 0, life: 0.3, sz: 40, rot: 0, ring: true });
for (let i = 0; i < 6; i++) CFX_CIRC.push({ on: false, u: null, el: null, x: 0, y: 0, rx: 60, k: 0, seen: 0, out: 0, done: false, dim: 1, mote: 0 });
for (let i = 0; i < 8; i++) CFX_RING.push({ on: false, img: null, x: 0, y: 0, r: 60, t: 0, life: 0.5 });
const cfxState = { frame: 0, lastT: 0, dt: 0, few: false };
function cfxFree(pool) {
  let old = pool[0];
  for (const e of pool) { if (!e.on) return e; if (e.t > old.t) old = e; }
  return old; // the oldest gives way
}
// one loose thing: a mote, an ember, a shard. sprite is a wrap-around sprite name.
function cfxBit(sprite, x, y, vx, vy, g, life, sz) {
  const img = WX_IMG[sprite];
  if (!img) return;
  const b = cfxFree(CFX_BITS);
  b.on = true; b.img = img; b.add = WX_LIGHT.test(sprite); b.body = b.add ? WX_BODY[sprite] || null : null;
  b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.g = g; b.t = 0; b.life = life; b.sz = sz;
  b.rot = Math.random() * 6.28; b.vr = (Math.random() - 0.5) * (b.add ? 4 : 9);
}
// debris thrown from (x, y): along `ang` when given (the way a bolt was going), else all round
function cfxSpray(el, x, y, n, ang, speed) {
  if (cfxState.few) return;
  for (let i = 0; i < n; i++) {
    const a = ang == null ? Math.random() * 6.28 : ang + (Math.random() - 0.5) * 1.9, v = speed * (0.45 + Math.random() * 0.75);
    cfxBit(el.bits[i % el.bits.length], x, y, Math.cos(a) * v, Math.sin(a) * v - 50, 420, 0.38 + Math.random() * 0.25, 9 + Math.random() * 6);
  }
}
function cfxBurstAt(el, x, y, sz, ang, ring) {
  const b = cfxFree(CFX_BURST);
  b.on = true; b.el = el; b.x = x; b.y = y; b.t = 0; b.life = 0.3; b.sz = sz; b.rot = Math.random() * 6.28; b.ring = ring !== false;
}

// A ring tinted once per colour ('r,g,b' or '#rrggbb'), kept.
const CFX_TINT = {}; // name -> colour -> canvas
let CFX_TINTS = 0;
function cfxTinted(name, color) {
  const by = CFX_TINT[name] || (CFX_TINT[name] = {});
  if (by[color] !== undefined) return by[color];
  const img = CFX_IMG[name];
  if (!img || typeof document === 'undefined' || CFX_TINTS >= 40) return img || null;
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const cx = cv.getContext('2d');
  if (!cx) return (by[color] = img);
  cx.drawImage(img, 0, 0);
  cx.globalCompositeOperation = 'source-atop'; cx.globalAlpha = 0.72;
  cx.fillStyle = color[0] === '#' ? color : `rgb(${color})`; cx.fillRect(0, 0, cv.width, cv.height);
  CFX_TINTS++;
  return (by[color] = cv);
}

// ---- hooks from the game ----------------------------------------------------------------------
// A projectile landed (spawnFx 'impact'). True when the painted impact plays.
function cfxImpact(x, y, o) {
  if (!cfxOn() || !o || !o.kind) return false;
  const el = cfxElOf(o.ab, o.kind);
  if (!el) return false;
  const big = o.kind === 'meteor';
  cfxBurstAt(el, x, y, el.plain ? 30 : big ? 84 : 50, o.ang, !el.plain);
  cfxSpray(el, x, y, el.plain ? 2 : big ? 8 : 5, o.ang == null ? null : o.ang + Math.PI, big ? 260 : 190); // thrown back the way it came, and wide
  return true;
}
// A shock ring on the ground (spawnFx 'ring'). True when the painted ring plays.
function cfxRingAt(x, y, o) {
  if (!cfxOn()) return false;
  const img = cfxTinted('ix_shock', (o && o.color) || '#ffffff');
  if (!img) return false;
  const r = cfxFree(CFX_RING);
  r.on = true; r.img = img; r.x = x; r.y = y; r.r = (o && o.r) || 60; r.t = 0; r.life = 0.5;
  return true;
}
// A spell's blow lands on tgt: painted debris of its element instead of square sparks. False for a
// physical blow (blood stays as it is).
function cfxHit(tgt, school, crit, dir) {
  if (!cfxOn() || school === 'physical') return false;
  const el = cfxElOf(typeof AB_CTX !== 'undefined' ? AB_CTX : null, null, school);
  if (!el || el.plain) return false;
  if (cfxState.few) return true;
  const n = crit ? 5 : 3, y = tgt.y - tgt.h * 0.5;
  for (let i = 0; i < n; i++) cfxBit(el.bits[i % el.bits.length], tgt.x, y, dir ? dir * (50 + Math.random() * 170) : (Math.random() - 0.5) * 240, -40 - Math.random() * 150, 520, 0.35 + Math.random() * 0.25, 8 + Math.random() * 6);
  return true;
}
// An ability resolved (spellFxCast): an area burst around the caster throws its element wide along the
// ground (its shock ring comes from the ability itself, spawnFx 'ring').
const CFX_AREA = { w_slam: 'earth', r_whirl: 'blades', m_burst: 'arcane', pr_nova: 'holy', pr_terrify: 'holy', d_tempest: 'storm' };
function cfxCast(c, ab) {
  if (!cfxOn() || !CFX_AREA[ab.id] || cfxState.few) return;
  const el = CFX_EL[CFX_AREA[ab.id]], y = typeof footY === 'function' ? footY(c) : c.y;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28 + Math.random() * 0.5; cfxBit(el.bits[i % el.bits.length], c.x + Math.cos(a) * 14, y - 6, Math.cos(a) * (120 + Math.random() * 90), -60 - Math.random() * 110, 380, 0.5 + Math.random() * 0.2, 9 + Math.random() * 6); }
}

// Bursts that would hide whoever stands in them: an area burst around the caster, and what rises out of
// the ground to engulf a target. They are drawn behind the units, with a faint veil in front (drawSpellFx).
const CFX_BACK = { w_slam: 1, r_whirl: 1, m_burst: 1, pr_nova: 1, pr_terrify: 1, d_tempest: 1,
  wl_dread: 1, s_jolt: 1, pr_tendrils: 1, pr_blight: 1, d_vines: 1, h_pack: 1, wl_hands: 1, wl_curse: 1, wl_swarm: 1, m_glacial: 1, r_viper: 1, r_fang: 1, w_charge: 1 };
function cfxBehind(id) { return !!CFX_BACK[id] && cfxOn(); }

// ---- frame -----------------------------------------------------------------------------------
function cfxBegin() {
  const S = cfxState, t = Game.t;
  S.frame++; S.few = typeof wxFew === 'function' && wxFew();
  S.dt = t >= S.lastT ? Math.min(0.05, t - S.lastT) : 0; S.lastT = t;
}
// who is casting what: the hero's spells, and a creature's bolt, mending or nova
function cfxCastEl(u) {
  const c = u.cast;
  if (!c || c.gather || !(c.total > 0)) return null;
  if (u.kind === 'player') { const el = c.ab ? cfxElOf(c.ab) : null; return el && el.circle ? el : null; }
  if (u.kind !== 'mob') return null;
  if (c.kind === 'heal') return CFX_EL.nature;
  if (c.kind !== 'bolt' && c.kind !== 'nova' && c.kind !== 'rain' && c.kind !== 'eye') return null;
  const school = (c.ab && c.ab.school) || (u.tpl && u.tpl.ranged && u.tpl.ranged.school);
  const el = school && school !== 'physical' ? CFX_EL[CFX_SCHOOL[school]] : null;
  return el && el.circle ? el : null;
}
function cfxTrack(u) {
  const el = cfxCastEl(u);
  if (!el) return;
  let e = null, free = null;
  for (const c of CFX_CIRC) { if (c.on && c.u === u && !c.out) e = c; else if (!c.on && !free) free = c; }
  if (!e) { if (!free) return; e = free; e.on = true; e.u = u; e.out = 0; e.mote = 0; }
  const B = wxBody(u);
  e.el = el; e.x = u.x; e.y = (typeof footY === 'function' ? footY(u) : u.y) + 2; e.rx = clamp(B.R * 2.3, 46, 104);
  e.k = clamp(u.cast.el / u.cast.total, 0, 1); e.seen = cfxState.frame; e.dim = u.kind === 'player' ? 1 : 0.8;
}
// a painting lying flat on the ground: seen from the side its round is an ellipse
function cfxFlat(ctx, img, x, y, rx, ry, rot) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); if (rot) ctx.rotate(rot);
  ctx.drawImage(img, -rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}
const CFX_LIE = 0.27; // how flat the ground lies to the eye
// what a circle is laid on: its shadow, a little wider and lower, then its dense body copy
function cfxCircleBed(ctx, e, rx, rot, a) {
  const dark = CFX_DARK[e.el.cxKey], body = CFX_BODY[e.el.cxKey];
  if (dark) { ctx.globalAlpha = a * 0.5; cfxFlat(ctx, dark, e.x, e.y + 1.5, rx * 1.05, rx * 1.05 * CFX_LIE, rot); }
  if (body) { ctx.globalAlpha = a * 0.85; cfxFlat(ctx, body, e.x, e.y, rx, rx * CFX_LIE, rot); }
}

// Under the units, over the ground: casting circles, shock rings, the far side of ground edges.
function cfxUnder(ctx) {
  if (!cfxOn()) return;
  cfxBegin();
  const S = cfxState, p = Game.player;
  if (p && p.alive) cfxTrack(p);
  for (const u of Game.units) if (u.alive && u.cast) cfxTrack(u);
  for (const g of Game.ground) cfxEdge(ctx, g, false);
  for (const f of Game.fx) if (f.type === 'spell' && f.back) drawSpellFx(ctx, f, true);
  for (const e of CFX_CIRC) {
    if (!e.on) continue;
    if (e.seen !== S.frame && !e.out) { e.out = 1e-4; e.done = e.k > 0.9 && e.u.alive !== false; if (e.done) cfxRelease(e); }
    let a, grow = 1;
    if (e.out) {
      e.out += S.dt;
      const life = e.done ? 0.32 : 0.16, q = e.out / life;
      if (q >= 1) { e.on = false; e.u = null; continue; }
      a = (1 - q) * (e.done ? 1 : 0.4 + 0.6 * e.k); grow = e.done ? 1 + 0.4 * (1 - (1 - q) * (1 - q)) : 1;
    } else a = 0.3 + 0.7 * e.k * e.k;
    a *= e.dim;
    const img = CFX_IMG[e.el.cxKey], rx = e.rx * (0.82 + 0.18 * Math.min(1, e.k * 4)) * grow, rot = Game.t * 0.55 + e.rx;
    if (!img) continue;
    const glow = wxLight(e.el.rgb, false);
    cfxCircleBed(ctx, e, rx, rot, a);
    ctx.globalCompositeOperation = 'lighter';
    if (glow && !S.few) { ctx.globalAlpha = a * (0.35 + 0.4 * e.k); ctx.drawImage(glow, e.x - rx * 1.15, e.y - rx * CFX_LIE * 1.5, rx * 2.3, rx * CFX_LIE * 3); }
    if (glow && e.out && e.done && e.out < 0.14) { ctx.globalAlpha = (1 - e.out / 0.14) * e.dim; ctx.drawImage(glow, e.x - rx * 1.5, e.y - rx * 0.75, rx * 3, rx); } // the flash of the release
    ctx.globalAlpha = a; cfxFlat(ctx, img, e.x, e.y, rx, rx * CFX_LIE, rot);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    // motes lift off the rim, faster as the cast fills
    if (!e.out && !S.few && (e.mote -= S.dt) <= 0) {
      e.mote = 0.2 - 0.12 * e.k;
      const th = Math.random() * 6.28, bits = e.el.bits;
      cfxBit(bits[(Math.random() * bits.length) | 0], e.x + Math.cos(th) * rx * 0.86, e.y + Math.sin(th) * rx * CFX_LIE * 0.86, 0, -34 - Math.random() * 40, -30, 0.75, 7 + Math.random() * 5);
    }
  }
  for (const r of CFX_RING) {
    if (!r.on) continue;
    r.t += S.dt;
    const k = r.t / r.life;
    if (k >= 1) { r.on = false; continue; }
    const e = 1 - (1 - k) * (1 - k), rx = r.r * (0.3 + 0.8 * e);
    ctx.globalAlpha = (1 - k) * 0.55; cfxFlat(ctx, r.img, r.x, r.y, rx, rx * 0.2 + 5, 0);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k; cfxFlat(ctx, r.img, r.x, r.y, rx, rx * 0.2 + 5, 0);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}
// the cast is loosed: its circle rolls outward and its motes leap
function cfxRelease(e) {
  if (cfxState.few) return;
  const bits = e.el.bits;
  for (let i = 0; i < 7; i++) { const th = (i / 7) * 6.28 + e.rx; cfxBit(bits[i % bits.length], e.x + Math.cos(th) * e.rx * 0.8, e.y + Math.sin(th) * e.rx * CFX_LIE * 0.8, Math.cos(th) * 60, -90 - Math.random() * 70, 160, 0.55, 8 + Math.random() * 5); }
}

// The living edge of a ground effect: a ring that breathes at its true reach and small things of its
// element rising along it. far: the half behind whoever stands in it.
const CFX_GROUND = { p_consec: 'sun', p_dawnwall: 'sun', wl_rain: 'shadow', h_trap: 'fire', s_thunderhead: 'storm', d_grove: 'nature' };
function cfxEdge(ctx, g, front) {
  const el = CFX_EL[CFX_GROUND[g.ab]] || (g.ab ? cfxElOf(g.ab) : null);
  if (!el || el.plain) return;
  const a = Math.min(1, g.el / 0.3, (g.dur - g.el) / 0.5);
  if (a <= 0) return;
  const gy = (g.y || GROUND) + 3, t = Game.t, few = cfxState.few;
  if (!front) {
    const img = cfxRingOf(el), br = few ? 1 : 0.97 + 0.03 * Math.sin(t * 2.6), rx = g.r * br;
    if (img) {
      ctx.globalAlpha = a * 0.3; cfxFlat(ctx, img, g.x, gy, rx, rx * 0.19, 0);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * (few ? 0.5 : 0.45 + 0.2 * Math.sin(t * 2.6)); cfxFlat(ctx, img, g.x, gy, rx, rx * 0.19, 0);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  if (few) { ctx.globalAlpha = 1; return; }
  const n = 9;
  for (let i = 0; i < n; i++) {
    const th = (i / n) * 6.28 + t * 0.22 + (g.x % 7), z = Math.sin(th);
    if ((z >= 0) !== front) continue;
    const sn = el.bits[i % el.bits.length], img = WX_IMG[sn];
    if (!img) continue;
    const u = (t * 0.55 + i * 0.37) % 1, s = (9 + (i % 3) * 2.5) / Math.max(img.naturalWidth, img.naturalHeight) * (front ? 1 : 0.85);
    const x = g.x + Math.cos(th) * g.r * 0.96, y = gy + z * g.r * 0.19 - u * 30;
    const al = a * Math.sin(u * Math.PI) * (front ? 0.9 : 0.6), dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    if (WX_LIGHT.test(sn)) {
      if (WX_BODY[sn]) { ctx.globalAlpha = al * 0.7; ctx.drawImage(WX_BODY[sn], x - dw / 2, y - dh / 2, dw, dh); }
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al; ctx.drawImage(img, x - dw / 2, y - dh / 2, dw, dh); ctx.globalCompositeOperation = 'source-over';
    } else { ctx.globalAlpha = al; wxStamp(ctx, img, x, y, u * 3 + i, dw, dh); }
  }
  ctx.globalAlpha = 1;
}

// A bolt in flight, drawn before the bolt itself: its light, a short ribbon behind it, motes in its wake.
function cfxTrail(ctx, p) {
  if (!cfxOn() || p.ang == null) return;
  const el = cfxElOf(p.ab, p.kind);
  if (!el) return;
  const few = cfxState.few, big = p.kind === 'meteor' ? 1.6 : 1, ca = Math.cos(p.ang), sa = Math.sin(p.ang);
  const fade = Math.min(1, p.t / 0.08);
  if (!el.plain && !few) {
    const glow = wxLight(el.rgb, false);
    if (glow) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 * fade; ctx.drawImage(glow, p.x - 34 * big, p.y - 34 * big, 68 * big, 68 * big); ctx.globalCompositeOperation = 'source-over'; }
  }
  const tail = WX_TAIL[el.trail], tailB = WX_TAILB[el.trail];
  if (tail && !few) {
    const n = el.plain ? 1 : 3, w = 44 * big, h = w * (tail.height / tail.width);
    for (let pass = 0; pass < 2; pass++) {
      if (pass) ctx.globalCompositeOperation = 'lighter';
      for (let j = 0; j < n; j++) {
        const d = 26 * big + j * 20 * big, s = 1 - j * 0.22;
        ctx.globalAlpha = fade * (el.plain ? 0.5 : 0.8) * (1 - j / (n + 0.5)) * (pass ? 1 : 0.6);
        wxStamp(ctx, pass ? tail : tailB || tail, p.x - ca * d, p.y - sa * d, p.ang, w * s, h * s);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
  if (!few && !el.plain && Math.floor(p.t / 0.045) !== Math.floor((p.t - cfxState.dt) / 0.045)) {
    const bits = el.bits;
    cfxBit(bits[(Math.random() * bits.length) | 0], p.x - ca * 14 + (Math.random() - 0.5) * 8, p.y - sa * 14 + (Math.random() - 0.5) * 8, -ca * 40 + (Math.random() - 0.5) * 30, -sa * 40 + (Math.random() - 0.5) * 30 - 12, 60, 0.4, (6 + Math.random() * 4) * big);
  }
}

// Over the units: the near side of ground edges, impact flashes, and every loose bit.
function cfxOver(ctx) {
  if (!cfxOn()) return;
  const S = cfxState, dt = S.dt;
  for (const g of Game.ground) cfxEdge(ctx, g, true);
  for (const b of CFX_BURST) {
    if (!b.on) continue;
    b.t += dt;
    const k = b.t / b.life;
    if (k >= 1) { b.on = false; continue; }
    const e = 1 - (1 - k) * (1 - k), img = CFX_IMG[b.el.ixKey], body = CFX_BODY[b.el.ixKey];
    if (!img) continue;
    const s = b.sz * (0.55 + 0.6 * e) / Math.max(img.naturalWidth, img.naturalHeight), dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    const a = k < 0.25 ? 1 : (1 - k) / 0.75;
    ctx.globalAlpha = a * 0.6; wxStamp(ctx, body, b.x, b.y, b.rot, dw, dh);
    ctx.globalCompositeOperation = 'lighter';
    const glow = k < 0.5 ? wxLight(b.el.rgb, false) : null;
    if (glow) { ctx.globalAlpha = (1 - k * 2) * 0.9; ctx.drawImage(glow, b.x - b.sz * 0.9, b.y - b.sz * 0.9, b.sz * 1.8, b.sz * 1.8); }
    ctx.globalAlpha = a; wxStamp(ctx, img, b.x, b.y, b.rot, dw, dh);
    if (b.ring) { // the shock ring, face on, racing out past the flash
      const ring = cfxRingOf(b.el), rr2 = b.sz * (0.35 + 0.95 * e);
      if (ring) { ctx.globalAlpha = (1 - k) * 0.85; ctx.drawImage(ring, b.x - rr2, b.y - rr2, rr2 * 2, rr2 * 2); }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  // bits: the solid ones, then the bodies of the lit ones, then all their light at once
  for (let pass = 0; pass < 3; pass++) {
    if (pass === 2) ctx.globalCompositeOperation = 'lighter';
    for (const b of CFX_BITS) {
      if (!b.on) continue;
      if (pass === 0) {
        b.t += dt;
        if (b.t >= b.life) { b.on = false; b.img = b.body = null; continue; }
        b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
      }
      if (b.add ? pass === 0 || (pass === 1 && !b.body) : pass > 0) continue;
      const k = b.t / b.life, img = pass === 1 ? b.body : b.img, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      const s = b.sz * (1 - 0.35 * k) / Math.max(w, h);
      ctx.globalAlpha = Math.min(1, k / 0.1, (1 - k) / 0.4) * (pass === 1 ? 0.7 : 1);
      wxStamp(ctx, img, b.x, b.y, b.rot, w * s, h * s);
    }
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}
