'use strict';
// Painted, animated spell effects (SpriteCook): one frame strip per ability in
// assets/fx/<id>.webp, frames left to right, metadata in SPELL_FX_META
// (js/render/spellfxmeta.js: f frames, w/h frame size, mode, ay anchor height,
// s scale).
//   proj   - drawn on the ability's projectiles, looping, facing their flight
//   hit    - a burst on the target when the ability lands
//   self   - a burst on the caster
//   ground - loops over the ability's ground effect while it lasts
// Abilities without art keep the code-drawn effects.

const FX_IMG = {};
const FX_SIZE = 0.8; // every painted burst, bolt and ground effect is drawn at this share of its authored size
function loadSpellFx() {
  if (typeof Image === 'undefined' || typeof SPELL_FX_META === 'undefined') return;
  const load = (data) => {
    artFeed.batch = !!data; // the pack's strips are handed their data a few at a time (js/util.js artFeed)
    if (typeof loadWrapFx === 'function') loadWrapFx(data); // the wrap-around elements travel in the same pack
    if (typeof loadCastFx === 'function') loadCastFx(data); // and the casting circles and impact flashes (js/render/castfx.js)
    for (const id in SPELL_FX_META) {
      const img = new Image();
      img.onload = () => { FX_IMG[id] = img; tintFx(id, img); };
      artSrc(img, 'assets/fx/' + id + '.webp', data && data[id]);
    }
    artFeed.batch = false;
    artFeed();
  };
  // the single-page build ships every strip in one JSON file (FX_PACK), fetched once the loading screen
  // has handed over, ahead of the art packs still to come (ART_LATE in js/util.js)
  if (typeof FX_PACK !== 'undefined' && typeof fetch !== 'undefined') artJSON(FX_PACK, typeof FX_PACK_BYTES !== 'undefined' ? FX_PACK_BYTES : 0, false, 'fx').then(load, () => load(null));
  else load(null);
}
// The later auras are earlier ones in other colours (TINTED_AURAS, js/data/legend.js): each is drawn
// once through a canvas filter into a strip of its own, never per frame. Where a canvas cannot
// filter, the aura shows in its source's colours.
function tintFx(id, img) {
  if (typeof TINTED_AURAS === 'undefined' || typeof document === 'undefined') return;
  for (const tid in TINTED_AURAS) {
    const [src, f] = TINTED_AURAS[tid];
    if (src !== id) continue;
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const cx = cv.getContext('2d');
    if (!cx) continue;
    if ('filter' in cx) cx.filter = f;
    cx.drawImage(img, 0, 0);
    FX_IMG[tid] = cv; SPELL_FX_META[tid] = SPELL_FX_META[id];
  }
}
function spellFx(id) { return id && typeof SPELL_FX_META !== 'undefined' && SPELL_FX_META[id] && FX_IMG[id] ? SPELL_FX_META[id] : null; }

// Draw frame `fr` of an ability's strip with its anchor point at (x, y), `h` pixels tall.
function drawFxFrame(ctx, id, fr, x, y, h, flip, alpha) {
  const m = SPELL_FX_META[id], img = FX_IMG[id];
  const i = ((Math.floor(fr) % m.f) + m.f) % m.f;
  const w = h * (m.w / m.h);
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  const oy = -h * (m.ay != null ? m.ay : 0.5); // ay: the anchor's height in the frame, 0 top to 1 bottom
  ctx.drawImage(img, i * m.w, 0, m.w, m.h, -w / 2, oy, w, h);
  ctx.restore();
}

// After an ability resolves: its burst on the target or the caster.
function spellFxCast(c, ab, t) {
  if (c.act && c.act.ab.id === ab.id && c.act.m.whirl) return; // a whirl shows only its blades' ribbons (drawBladeSweep)
  if (typeof cfxCast === 'function') cfxCast(c, ab); // an area burst rolls a ring out along the ground
  if (typeof wrapCast === 'function' && wrapCast(c, ab)) return; // it circles the body instead (js/render/wrapfx.js)
  const m = spellFx(ab.id);
  if (!m || (m.mode !== 'hit' && m.mode !== 'self')) return;
  const u = m.mode === 'hit' && t && t !== c && t.alive !== undefined ? t : c;
  const h = Math.max(70, u.h) * (m.s || 1.3) * FX_SIZE;
  const y = m.ay > 0.65 ? footY(u) + 4 : u.y - u.h * 0.5; // ground-standing art sits on the feet
  Game.fx.push({ type: 'spell', ab: ab.id, x: u.x, y, h, flip: c.facing < 0, t: 0, life: m.life || 0.8, back: typeof cfxBehind === 'function' && cfxBehind(ab.id) });
}

// A burst that would cover a body (f.back) is drawn twice: whole behind the units (under, from
// cfxUnder), and only as a faint veil over them, so whoever stands in it can still be read.
function drawSpellFx(ctx, f, under) {
  const k = f.t / f.life;
  const a = (k < 0.08 ? k / 0.08 : k > 0.8 ? (1 - k) / 0.2 : 1) * (f.back && !under ? 0.3 : 1);
  const pop = 0.85 + 0.15 * Math.min(1, k / 0.12);
  const m = SPELL_FX_META[f.ab];
  drawFxFrame(ctx, f.ab, Math.min(m.f - 1, k * m.f), f.x, f.y, f.h * pop, f.flip, Math.max(0, a)); // a burst plays through once
}

// A projectile with painted art: true when it was drawn.
function drawProjectileFx(ctx, p) {
  const m = spellFx(p.ab);
  if (!m || m.mode !== 'proj') return false;
  const ang = p.ang != null ? p.ang : 0;
  const left = Math.cos(ang) < 0;
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.rotate(left ? ang - Math.PI : ang);
  drawFxFrame(ctx, p.ab, Game.t * 14, 0, 0, 46 * (m.s || 1) * FX_SIZE, left, 1);
  ctx.restore();
  return true;
}

// A ground effect with painted art: true when it was drawn.
function drawGroundSpellFx(ctx, g) {
  const m = spellFx(g.ab);
  if (!m || m.mode !== 'ground') return false;
  const a = Math.min(1, g.el / 0.25, (g.dur - g.el) / 0.4);
  const w = g.r * 2.3 * (m.s || 1) * (0.5 + FX_SIZE * 0.5), h = w * (m.h / m.w);
  drawFxFrame(ctx, g.ab, Game.t * 12, g.x, (g.y || GROUND) + 4, h, false, Math.max(0, a));
  return true;
}
