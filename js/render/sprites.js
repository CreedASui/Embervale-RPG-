'use strict';
// Painted creature sprites (assets/mobs/<id>.webp, generated with SpriteCook).
// Every sprite faces right and stands on its bottom edge. Frame animations
// (assets/mobs/anim/<id>_<anim>.webp, frames left to right, metadata in
// js/render/anims.js) play where they exist: walk cycles, attack swings and
// spell casts, and deaths for every creature. Code motion (breathing, bob, lunge) covers the
// rest. A creature without a sprite falls back to the procedural drawing in
// units.js.

// Display height in game units (before US) per body type, times the template size.
const SPRITE_H = {
  humanoid: 64, wolf: 48, boar: 46, bear: 70, spider: 46, scorpion: 42, crab: 36, croc: 34, drake: 78,
  bat: 40, slime: 36, elemental: 82, treant: 66, beetle: 38, imp: 46, critter: 52, mount: 56,
};
// Body types whose loop plays while standing too (wings beat, ooze wobbles).
const LOOP_ARCH = { bat: 1, slime: 1, elemental: 1 };

// Town NPCs are painted too (assets/mobs/npc_<id>.webp), drawn like creatures: a template per
// NPC, sized by race, so the sprite, idle animation and breathing code all apply.
const NPC_RACE_SCALE = { gnome: 0.62, dwarf: 0.8, minotaur: 1.12, troll: 1.08, orc: 1.04 };
const NPC_TPL = {};
function npcTpl(id) {
  const key = 'npc_' + id;
  if (!NPC_TPL[key]) {
    const n = NPCS[id], race = (n && n.look && n.look.race) || 'human';
    NPC_TPL[key] = { id: key, arch: 'humanoid', size: NPC_RACE_SCALE[race] || 1 };
  }
  return NPC_TPL[key];
}

const MobSprites = {
  img: {}, anim: {},
  load() {
    if (typeof Image === 'undefined') return;
    // a creature may wear another's sprite and animations (tpl.sprite), like the necromancer's skeleton
    const src = (id) => (MOBS[id] && MOBS[id].sprite) || id;
    const ids = Object.keys(MOBS).concat(typeof NPCS === 'undefined' ? [] : Object.keys(NPCS).map((n) => npcTpl(n).id))
      .concat(typeof PETS === 'undefined' ? [] : [...Object.values(PETS), ...Object.values(MOUNTS)].map((c) => c.tpl.id)); // companions and mounts
    for (const id of ids) {
      const im = new Image();
      im.onload = () => { this.img[id] = im; };
      artSrc(im, 'assets/mobs/' + src(id) + '.webp');
    }
    const A = typeof MOB_ANIMS === 'undefined' ? {} : MOB_ANIMS;
    for (const id of ids) {
      const s = src(id);
      if (A[s]) for (const name in A[s]) {
        const im = new Image();
        im.onload = () => { (this.anim[id] = this.anim[id] || {})[name] = { im, m: A[s][name] }; };
        artSrc(im, `assets/mobs/anim/${s}_${name}.webp`);
      }
    }
  },
  has(id) { return !!this.img[id]; },
};

// Visual height of a unit: the sprite's when one is loaded, else the body box.
function unitHeight(u) { return u.tpl && u.dh && MobSprites.has(u.tpl.id) ? Math.max(u.h * 0.8, u.dh) : u.h; }

function spriteHeight(tpl) {
  const base = SPRITE_H[tpl.arch] || 56;
  const lh = tpl.look ? (tpl.look.h || 1) : 1;
  return base * (tpl.size || 1) * lh * US * (tpl.rank === 'boss' ? 1.08 : 1);
}

const IDLE_FPS = 1.8; // idle frames per second (8 frames a loop)
const IDLE_STEP_FPS = 5; // long idles: 16 frames, one gesture in 3.2 sec
const IDLE_REST = [8, 16]; // seconds a townsperson stands still between two gestures
// A steady 0..1 number per creature type, so each townsperson keeps a rhythm of their own.
const _idleSeed = {};
function idleSeed(id) {
  if (_idleSeed[id] == null) { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; _idleSeed[id] = h / 9973; }
  return _idleSeed[id];
}
// Pick the frame animation for a pose, or null for the still sprite.
function pickAnim(u, P, H) {
  const anims = MobSprites.anim[u.tpl.id];
  if (P.dead) {
    // the death animation plays once, then its last frame stays until the body fades
    const d = anims && anims.death;
    return d ? { a: d, f: Math.min(d.m.f - 1, Math.floor((u.deadT || 0) * 10)) } : null;
  }
  if (!anims) return null;
  if (anims.attack && P.wind != null) return { a: anims.attack, f: Math.min(anims.attack.m.f - 1, Math.floor(P.wind * anims.attack.m.f)) };
  // casting: the first half of the attack animation (the wind-up) plays across the cast, holding its last frame
  if (anims.attack && P.castK != null) return { a: anims.attack, f: Math.min(Math.floor(anims.attack.m.f / 2) - 1, Math.floor(P.castK * anims.attack.m.f * 0.6)) };
  const walk = anims.walk;
  if (walk && P.moving) {
    // one full cycle per ~1.3 body heights travelled, so feet roughly keep pace
    const cyc = P.walk / (H * 1.3 * 0.055);
    return { a: walk, f: Math.floor(cyc * walk.m.f) % walk.m.f };
  }
  if (anims.idle) {
    const n = anims.idle.m.f;
    // a long idle (the townsfolk: 16 frames of looking about and shifting weight) is drawn slow already,
    // so it is stepped frame by frame: blending two poses leaves a ghost of the old outline
    // The gesture plays once, then they rest on the first frame (the last one matches it) for a
    // while: looped back to back, everyone would be scratching their head every three seconds.
    if (n > 8) {
      const k = idleSeed(u.tpl.id), act = n / IDLE_STEP_FPS, cyc = act + lerp(IDLE_REST[0], IDLE_REST[1], (k * 7.3) % 1);
      const ph = (P.t + k * cyc) % cyc;
      return { a: anims.idle, f: ph < act ? Math.floor(ph * IDLE_STEP_FPS) : 0 };
    }
    // a short one is a slow breath: about one loop every 4.5 sec, each frame melting into the next
    const ph = (P.t * IDLE_FPS) % n, f = Math.floor(ph);
    return { a: anims.idle, f, f2: (f + 1) % n, mix: ph - f };
  }
  if (walk && ((LOOP_ARCH[u.tpl.arch] && !u.tpl.still) || u.tpl.fly)) return { a: walk, f: Math.floor(P.t * 9) % walk.m.f };
  return null;
}

// Draw a creature sprite with its feet at the current origin, facing +x.
// P: pose from Render.poseFor (walk phase, moving, atk 0..1, wind, cast, dead...).
// How wide a painted creature's shadow may be: it follows the painting, not the unit's hit box
// (a turtle painted compact stands on a small shadow though it fights like a long crocodile).
function spriteShadowW(tpl, H) {
  const im = MobSprites.img[tpl.id];
  return im && im.naturalHeight ? im.naturalWidth * ((H || spriteHeight(tpl)) / im.naturalHeight) * 0.68 : Infinity;
}
// A canvas filter (a creature's hurt flash, the ash of one crumbling, a weapon in shade, the hero's own
// flash) is dear: drawn through one, a picture costs tens of times more than a plain copy, on every
// frame of the flash. Each picture is filtered once instead and the copy kept. The filters used here
// only change colours, so filtering before the copy is scaled gives the same picture.
const _filtered = new Map();
let _filteredPx = 0, _filteredN = 0;
function filteredImage(img, sx, sy, sw, sh, filter) {
  const id = img.__fid || (img.__fid = ++_filteredN);
  const key = id + '|' + sx + '|' + sy + '|' + sw + '|' + sh + '|' + filter;
  let c = _filtered.get(key);
  if (c) { _filtered.delete(key); _filtered.set(key, c); return c; } // the most recent last
  // a picture still loading is drawn as it is and not kept (its copy would stay blank)
  if (img instanceof HTMLImageElement && !(img.complete && img.naturalWidth)) return null;
  c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw)); c.height = Math.max(1, Math.round(sh));
  const x = c.getContext('2d');
  if (!x) return null;
  x.filter = filter; x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  _filtered.set(key, c); _filteredPx += c.width * c.height;
  while (_filteredPx > 3e6 && _filtered.size > 1) { const [k0, c0] = _filtered.entries().next().value; _filtered.delete(k0); _filteredPx -= c0.width * c0.height; }
  return c;
}
function clearFiltered() { _filtered.clear(); _filteredPx = 0; }
// ctx.drawImage, through the context's filter by way of a kept filtered copy (for pictures that never
// change once made: paintings, kept frames)
function drawImageF(ctx, img, sx, sy, sw, sh, dx, dy, dw, dh) {
  const f = ctx.filter;
  if (!f || f === 'none' || typeof document === 'undefined') { ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh); return; }
  const c = filteredImage(img, sx, sy, sw, sh, f);
  if (!c) { ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh); return; }
  ctx.filter = 'none';
  try { ctx.drawImage(c, dx, dy, dw, dh); } finally { ctx.filter = f; }
}
function drawMobSprite(ctx, u, P) {
  const im = MobSprites.img[u.tpl.id];
  const H = u.dh || spriteHeight(u.tpl);
  const pick = pickAnim(u, P, H);
  ctx.save();
  // code motion for still poses
  const t = P.t;
  if (!pick && !P.dead) {
    if (P.moving) {
      const ph = (P.walk || 0) * 1.4;
      ctx.translate(0, -Math.abs(Math.sin(ph)) * H * 0.04);
      ctx.rotate(Math.sin(ph) * 0.035);
    } else {
      const br = Math.sin(t * 2.2) * 0.018;
      ctx.scale(1 - br * 0.5, 1 + br);
    }
  }
  // lunge on hits unless an attack animation is playing
  if (!P.dead && P.atk >= 0 && !(pick && pick.a === (MobSprites.anim[u.tpl.id] || {}).attack)) {
    const k = Math.sin(Math.min(1, P.atk) * Math.PI);
    ctx.translate(k * H * 0.14, 0);
    ctx.rotate(k * 0.1);
  }
  if (P.cast && !P.dead) ctx.translate(0, -2 - Math.sin(t * 8) * 1.5);
  if (P.cast) {
    const c = P.castColor || '#ffffff';
    const g = ctx.createRadialGradient(0, -H * 0.55, 0, 0, -H * 0.55, H * 0.7);
    g.addColorStop(0, rgba(c, 0.35)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -H * 0.55, H * 0.7, 0, TAU); ctx.fill();
  }
  if (pick) {
    const { a, f } = pick, m = a.m;
    const fw = a.im.naturalWidth / m.f, fh = a.im.naturalHeight;
    const k = H / m.bh;
    drawImageF(ctx, a.im, f * fw, 0, fw, fh, -m.cx * k, -m.by * k, fw * k, fh * k);
    if (pick.mix > 0.02) { // cross-fade toward the next frame so a slow idle stays smooth
      const ga = ctx.globalAlpha; ctx.globalAlpha = ga * pick.mix;
      drawImageF(ctx, a.im, pick.f2 * fw, 0, fw, fh, -m.cx * k, -m.by * k, fw * k, fh * k);
      ctx.globalAlpha = ga;
    }
  } else {
    const k = H / im.naturalHeight;
    const W = im.naturalWidth * k;
    drawImageF(ctx, im, 0, 0, im.naturalWidth, im.naturalHeight, -W / 2, -H, W, H);
  }
  ctx.restore();
}
