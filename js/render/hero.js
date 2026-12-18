'use strict';
// Player characters and townsfolk, drawn in code in the style of the painted
// art: every part is a shaded shape with a dark ink outline, lit from the upper
// front. Armor reads by type (robes, stitched leather, chainmail, plate with
// pauldrons), weapons and shields use the painted item icons, and each race has
// its own head, face and hair. Creature-like humanoids (rat, lizard, fish and
// skull heads, wings, bird legs) keep the older drawing in units.js.
// Everything is drawn around the feet at (0,0), facing +x.

const INK = '#3a2a1f';
const INK_W = 0.95;

// Painted weapon icons: grip and tip/head as fractions of the image, measured
// from assets/icons (blades are painted point-down, hafted weapons head-up).
// Axes and maces: the grip sits a quarter of the way up the haft from the butt, on the wrapped
// handle, and the tip is the top of the haft, so the weapon points along its own handle.
// Bows add a flag: mirror so the wood faces forward.
const WEAPON_GRIP = {
  sword: [0.782, 0.214, 0.019, 0.978], sword2: [0.792, 0.205, 0.023, 0.983],
  dagger: [0.763, 0.227, 0.021, 0.979], dagger2: [0.787, 0.223, 0.126, 1.043],
  axe: [0.243, 0.730, 0.813, 0.028, 0.053, 0.964], axe2: [0.219, 0.752, 0.777, 0.072, 0.033, 0.978],
  mace: [0.244, 0.745, 0.852, 0.098], mace2: [0.237, 0.736, 0.903, 0.024],
  staff: [0.369, 0.639, 0.933, 0.03], staff2: [0.33, 0.63, 0.845, 0.014],
  bow: [0.374, 0.422, 0.845, -0.052, 1], bow2: [0.365, 0.452, 0.824, -0.028, 1],
  // epic (3) and legendary (4)
  sword3: [0.784, 0.201, 0.112, 1.046], sword4: [0.789, 0.208, 0.061, 1.009],
  dagger3: [0.787, 0.223, 0.122, 1.043], dagger4: [0.785, 0.221, 0.071, 1.01],
  axe3: [0.212, 0.754, 0.753, 0.086, 0.032, 0.977], axe4: [0.211, 0.751, 0.732, 0.059, 0.037, 0.982],
  mace3: [0.242, 0.734, 0.902, 0.021], mace4: [0.221, 0.750, 0.794, 0.071],
  staff3: [0.324, 0.633, 0.778, 0.011], staff4: [0.354, 0.634, 0.809, -0.004],
  bow3: [0.359, 0.436, 0.745, -0.062, 1], bow4: [0.393, 0.445, 0.826, -0.028, 1],
  // extra looks for common to rare gear
  staff5: [0.303, 0.680, 0.934, 0.023], staff6: [0.317, 0.688, 0.957, 0.086], staff7: [0.292, 0.689, 0.917, 0.055], staff8: [0.290, 0.688, 0.906, 0.031],
  staff9: [0.323, 0.679, 0.957, 0.039], staff10: [0.332, 0.691, 0.966, 0.078], staff11: [0.291, 0.707, 0.931, 0.078], staff12: [0.314, 0.684, 0.966, 0.055],
  sword5: [0.169, 0.824, 0.957, 0.023], sword6: [0.178, 0.817, 0.975, 0.023], sword7: [0.171, 0.830, 0.974, 0.023], sword8: [0.172, 0.822, 0.974, 0.016],
  // two-handers
  greatsword1: [0.179, 0.807, 0.976, 0.016], greatsword2: [0.192, 0.794, 0.976, 0.016], greatsword3: [0.184, 0.807, 0.968, 0.016], greatsword4: [0.178, 0.800, 0.969, 0.016],
  greatsword5: [0.179, 0.808, 0.976, 0.023], greatsword6: [0.186, 0.815, 0.976, 0.023], greatsword7: [0.179, 0.813, 0.976, 0.016], greatsword8: [0.178, 0.808, 0.968, 0.023],
  greatmace1: [0.281, 0.702, 0.883, 0.079], greatmace2: [0.302, 0.692, 0.953, 0.047], greatmace3: [0.267, 0.692, 0.836, 0.047], greatmace4: [0.274, 0.711, 0.859, 0.109],
  greatmace5: [0.300, 0.699, 0.945, 0.070], greatmace6: [0.294, 0.702, 0.886, 0.117], greatmace7: [0.283, 0.705, 0.887, 0.109], greatmace8: [0.266, 0.726, 0.807, 0.141],
  axe5: [0.225, 0.756, 0.847, 0.111], axe6: [0.217, 0.736, 0.790, 0.079], mace5: [0.263, 0.731, 0.937, 0.049], mace6: [0.258, 0.736, 0.947, 0.051],
  // the side-road set: handles bottom-left, heads top-right, except the two swords (point-down like the first ones)
  dagger5: [0.243, 0.776, 1.032, 0.101], dagger6: [0.233, 0.765, 0.979, 0.027], dagger7: [0.205, 0.777, 0.979, 0.028], dagger8: [0.208, 0.784, 0.971, 0.014],
  bow5: [0.443, 0.46, 0.892, -0.027, 1], bow6: [0.423, 0.45, 0.884, -0.042, 1], bow7: [0.437, 0.469, 0.892, -0.018, 1], bow8: [0.443, 0.475, 0.895, -0.005, 1],
  sword9: [0.853, 0.165, 0.094, 1.036], sword10: [0.843, 0.147, 0.022, 0.982],
  axe7: [0.229, 0.743, 0.847, 0.049], axe8: [0.227, 0.749, 0.846, 0.059], mace7: [0.242, 0.736, 0.892, 0.039], mace8: [0.234, 0.749, 0.882, 0.085],
  greatsword9: [0.178, 0.812, 0.979, 0.018], greatmace9: [0.263, 0.726, 0.901, 0.083],
  // one-handers for the off hand's sake: all lie handle bottom-left, head top-right
  sword11: [0.225, 0.774, 0.962, 0.018], sword12: [0.215, 0.782, 0.94, 0.022], sword13: [0.226, 0.781, 0.961, 0.019], sword14: [0.215, 0.774, 0.972, 0.019],
  axe9: [0.182, 0.743, 0.631, -0.033], axe10: [0.253, 0.749, 0.932, 0.084], axe11: [0.212, 0.742, 0.799, 0.006], axe12: [0.21, 0.721, 0.728, -0.079],
  mace9: [0.235, 0.75, 0.897, 0.006], mace10: [0.241, 0.757, 0.901, 0.039], mace11: [0.233, 0.756, 0.88, 0.048], dagger9: [0.254, 0.747, 0.953, 0.022],
  dagger10: [0.26, 0.756, 0.952, 0.05], dagger11: [0.26, 0.76, 0.951, 0.049], dagger12: [0.238, 0.755, 0.958, 0.02], dagger13: [0.258, 0.756, 0.959, 0.049],
  // Thunderfern Basin's arms
  staff13: [0.304, 0.68, 0.905, 0.016], staff14: [0.305, 0.677, 0.913, 0.031], staff15: [0.32, 0.676, 0.957, 0.024],
  bow9: [0.52, 0.499, 0.959, 0.042, 1], bow10: [0.486, 0.494, 0.922, 0.022, 1], bow11: [0.471, 0.487, 0.904, 0.012, 1],
  greatsword10: [0.198, 0.8, 0.963, 0.021], greatsword11: [0.226, 0.802, 0.97, 0.036], greatmace10: [0.268, 0.72, 0.87, 0.085], greatmace11: [0.245, 0.732, 0.802, 0.137],
  sword15: [0.184, 0.834, 0.997, 0.05], sword16: [0.186, 0.836, 1.039, 0.098], axe13: [0.148, 0.796, 0.796, 0.106], mace12: [0.183, 0.824, 0.897, 0.075],
  dagger14: [0.22, 0.712, 0.84, -0.036], dagger15: [0.226, 0.777, 0.938, 0.041],
  // the gathering tools, in the hand while mining or cutting herbs
  tool_pick: [0.74, 0.72, 0.44, 0.11], rod_cast: [0.2, 0.78, 0.93, 0.05], tool_sickle: [0.57, 0.76, 0.93, 0.44, 0.39, 0.92],
};
// Single-edged paintings whose edge would face back in the hand: these are mirrored across their own
// grip-to-tip line, so the curve of the blade leads the cut.
// The carried bow's turn from upright (radians, clockwise): on the ground and in a jump.
const BOW_CARRY = 1.3, BOW_CARRY_AIR = 0.8;
const RUN_STANCE = 0.24; // the share of a running stride that a foot spends on the ground
const LAND_DIP = 0.08; // how far a hard landing sinks the hips, as a share of the height (the knees take it)
// How far (in boot widths) the trailing foot drops from the shin's end in a jump.
const HANG_X = 0.25, HANG_Y = 0.53;
const WEAPON_FLIP = { sword9: 1, dagger2: 1, dagger3: 1 };
// the look ladder's paintings bring their own measurements (js/data/looks.js)
if (typeof LOOK_GRIPS !== 'undefined') Object.assign(WEAPON_GRIP, LOOK_GRIPS);
// Grip-to-tip length per weapon type, in body heights.
const WEAPON_LEN = { greatsword: 0.8, greatmace: 0.72, sword: 0.56, dagger: 0.28, axe: 0.38, mace: 0.36, staff: 0.6, bow: 0.34, pick: 0.4, sickle: 0.2, rod: 0.82 };
// The fishing rod's tip, where the hero last drew it: the line (js/render/angler.js) leaves from here.
// The hero's drawing (Render.drawPlayer) asks for it (want) and says how the body's own frame sits in
// the world (ox, oy: the feet; sx, sy: the scale, sx negative facing left); drawWeapon writes the
// world point and sets on. One object, rewritten each frame.
const RodTip = { want: false, on: false, x: 0, y: 0, ox: 0, oy: 0, sx: 1, sy: 1 };
// The blades of a whirl as drawn this frame: each one's hand and tip in the hero's own frame, and the
// weapon, for their ribbons (drawBladeSweep, js/render/render.js)
const BladeSweep = { want: false, n: 0, list: [{}, {}] };
const BLADE_TILT = 0.12; // how far a held-out arm dips towards the eye in a whirl (radians at the nearest)
function bladeSweepAt(w, hand, turn, len) {
  if (!BladeSweep.want || BladeSweep.n > 1) return;
  const b = BladeSweep.list[BladeSweep.n++];
  b.w = w; b.hx = hand.x; b.hy = hand.y; b.tx = hand.x + Math.sin(turn) * len; b.ty = hand.y - Math.cos(turn) * len;
}

const RACE_EYES = { human: '#4a6aa0', dwarf: '#5a4428', elf: '#2f9a78', gnome: '#7a40c0', orc: '#b83020', undead: null, minotaur: '#2a1a10', troll: '#d8a020' };
const CAPE_COLOR = { warrior: '#7e2620', paladin: '#e6dcc0', hunter: '#3e5a2e', shaman: '#2a4a7a', rogue: '#3a2030', druid: '#5a4a26', mage: '#2a3a8a', priest: '#e8dfc4', warlock: '#2a1638' };
// Left-facing ornament on the trailing shoulder of a right-facing character.
// Each cut includes its own transparent border. The joint is the lower right.
const MANTLE_CUTS = {
  warrior:[42,38,340,360], paladin:[449,27,327,372], hunter:[850,32,350,365],
  rogue:[40,425,340,365], priest:[449,424,320,370], shaman:[845,428,362,366],
  mage:[36,811,341,383], warlock:[424,812,350,384], druid:[830,806,370,385]
};
const mantleSheet = typeof Image === 'undefined' ? null : new Image();
if (mantleSheet) {
  mantleSheet.onload = () => {
    _heroCache.clear(); clearPoseCache();
    if (typeof kitRedrawBusts === 'function') kitRedrawBusts();
    if (typeof UI !== 'undefined' && UI.dirty) UI.dirty();
  };
  mantleSheet.src = typeof MANTLE_DATA !== 'undefined' ? MANTLE_DATA : 'assets/ui/mantles.webp';
}
function drawMantle(ctx,L,H,x,y,tilt) {
  const cut = MANTLE_CUTS[L.cls];
  if (!cut || !L.crest || !mantleSheet || !mantleSheet.complete || !mantleSheet.naturalWidth) return;
  const [sx,sy,w,h] = cut;
  const size = H * [0,.20,.27,.36][L.crest];
  ctx.save(); ctx.translate(x,y); ctx.rotate(tilt);
  ctx.drawImage(mantleSheet,sx,sy,w,h,-size*w/h,-size,size*w/h,size);
  ctx.restore();
}


// Colour math is cached: tint() and tintA() parse hex strings, and a character
// asks for the same few dozen tints every frame.
const _tint = new Map();
function tint(c, k) {
  const key = c + k;
  let v = _tint.get(key);
  if (v === undefined) { v = shade(c, k); if (_tint.size > 4000) _tint.clear(); _tint.set(key, v); }
  return v;
}
function tintA(c, a) {
  const key = c + '/' + a;
  let v = _tint.get(key);
  if (v === undefined) { v = rgba(c, a); _tint.set(key, v); }
  return v;
}

function ink(ctx, w) { ctx.lineWidth = w || INK_W; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }

// Fill style shaded across the shape: light at (x1,y1), dark at (x2,y2).
function band(ctx, x1, y1, x2, y2, col, hi = 0.22, lo = -0.32) {
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  g.addColorStop(0, tint(col, hi)); g.addColorStop(0.42, col); g.addColorStop(1, tint(col, lo));
  return g;
}
// Metal: a bright streak across a darker base.
function metal(ctx, x1, y1, x2, y2, col) {
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  g.addColorStop(0, tint(col, 0.05)); g.addColorStop(0.3, tint(col, 0.55)); g.addColorStop(0.42, tint(col, 0.15));
  g.addColorStop(0.75, tint(col, -0.25)); g.addColorStop(1, tint(col, -0.45));
  return g;
}

// Tapered limb from (x1,y1) to (x2,y2), widths w1 and w2, rounded ends,
// shaded across its width and outlined.
function seg(ctx, x1, y1, x2, y2, w1, w2, col, isMetal) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 0.001;
  const nx = -dy / len, ny = dx / len;
  const a = Math.atan2(dy, dx);
  ctx.beginPath();
  ctx.moveTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
  ctx.lineTo(x2 + nx * w2 / 2, y2 + ny * w2 / 2);
  ctx.arc(x2, y2, w2 / 2, a + Math.PI / 2, a - Math.PI / 2, true);
  ctx.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2);
  ctx.arc(x1, y1, w1 / 2, a - Math.PI / 2, a + Math.PI / 2, true);
  ctx.closePath();
  // the lit side faces up and forward
  const s = nx * 0.55 - ny * 0.85 >= 0 ? 1 : -1;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, w = Math.max(w1, w2) / 2;
  ctx.fillStyle = (isMetal ? metal : band)(ctx, mx + nx * s * w, my + ny * s * w, mx - nx * s * w, my - ny * s * w, col);
  ctx.fill();
  ink(ctx);
}

function blob(ctx, x, y, rx, ry, col, rot) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot || 0, 0, TAU);
  ctx.fillStyle = band(ctx, x + rx * 0.5, y - ry * 0.7, x - rx * 0.6, y + ry, col);
  ctx.fill(); ink(ctx);
}

// Light from the upper front: a soft bright edge on the lit side of a shape and
// a dusky one on its shaded side. The current path must be the shape; `path`
// re-traces it. (x0,y0) is the lit corner, (x1,y1) the shaded one.
function rim(ctx, path, x0, y0, x1, y1, w) {
  ctx.save(); ctx.clip();
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, 'rgba(255,246,226,0.42)'); g.addColorStop(0.42, 'rgba(255,246,226,0)');
  g.addColorStop(0.62, 'rgba(16,8,24,0)'); g.addColorStop(1, 'rgba(16,8,24,0.3)');
  path(); ctx.lineWidth = w * 2; ctx.strokeStyle = g; ctx.stroke();
  ctx.restore();
}

// A limb with a muscle in it: w1 at the start, swelling to wm a little before
// the middle, w2 at the end, in one smooth outline, shaded and rim-lit.
function muscle(ctx, x1, y1, x2, y2, w1, wm, w2, col, isMetal) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 0.001;
  const nx = -dy / len, ny = dx / len, a = Math.atan2(dy, dx);
  const mx = x1 + dx * 0.42, my = y1 + dy * 0.42, c = Math.max(wm - (w1 + w2) / 4, wm * 0.5);
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
    ctx.quadraticCurveTo(mx + nx * c, my + ny * c, x2 + nx * w2 / 2, y2 + ny * w2 / 2);
    ctx.arc(x2, y2, w2 / 2, a + Math.PI / 2, a - Math.PI / 2, true);
    ctx.quadraticCurveTo(mx - nx * c, my - ny * c, x1 - nx * w1 / 2, y1 - ny * w1 / 2);
    ctx.arc(x1, y1, w1 / 2, a - Math.PI / 2, a + Math.PI / 2, true);
    ctx.closePath();
  };
  path();
  const s = nx * 0.55 - ny * 0.85 >= 0 ? 1 : -1, w = Math.max(w1, wm, w2) / 2;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  ctx.fillStyle = (isMetal ? metal : band)(ctx, cx + nx * s * w, cy + ny * s * w, cx - nx * s * w, cy - ny * s * w, col);
  ctx.fill();
  rim(ctx, path, cx + nx * s * w, cy + ny * s * w - w, cx - nx * s * w, cy - ny * s * w + w, Math.max(0.9, w * 0.32));
  ink(ctx);
}

// Trim colours by gear quality (common, fine, rare, epic, legendary) and a
// colour per class for sashes, tabards and accents.
const TRIM = ['#8a7656', '#9a8460', '#b98a4a', '#d2d7e2', '#f0c050', '#ffd86a'];
// The quality (0 poor .. 5 legendary) of each piece that shows: L.pq from the
// player's equipment, or one tier for the whole outfit (townsfolk).
function heroPieceQ(L) {
  const base = clamp(L.trimQ != null ? L.trimQ : L.glint || 0, 0, 5), p = L.pq || {};
  const f = (v) => (v == null ? base : clamp(v, 0, 5));
  return { head: f(p.head), chest: f(p.chest), legs: f(p.legs), hands: f(p.hands), feet: f(p.feet) };
}
// A cut gem with a glow in its colour.
function gem(ctx, x, y, r, col, glow) {
  if (glow) { const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4); g.addColorStop(0, tintA(col, 0.6)); g.addColorStop(1, tintA(col, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.4, 0, TAU); ctx.fill(); }
  ctx.beginPath(); ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.15); ctx.lineTo(x - r, y); ctx.closePath();
  ctx.fillStyle = band(ctx, x + r, y - r, x - r, y + r, col, 0.5, -0.4); ctx.fill(); ink(ctx, 0.7);
  ctx.beginPath(); ctx.moveTo(x - r * 0.1, y - r * 0.7); ctx.lineTo(x + r * 0.5, y - r * 0.05); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(0.5, r * 0.3); ctx.stroke();
}
const CLASS_ACCENT = { warrior: '#7e2620', paladin: '#e8c860', hunter: '#3e5a2e', rogue: '#4a2430', priest: '#c9a24a', shaman: '#2a6ab0', mage: '#4a7ad0', warlock: '#5a2a8a', druid: '#c8782a' };
const CLASS_EMBLEM = { paladin: 'sun', warrior: 'swords', hunter: 'leaf', shaman: 'bolt', priest: 'sun', druid: 'leaf', mage: 'star', warlock: 'eye', rogue: 'swords' };

// A small heraldic sign on a tabard or breastplate.
function emblem(ctx, kind, x, y, s, col) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = col; ctx.strokeStyle = tint(col, -0.55); ctx.lineWidth = Math.min(0.7, s * 0.2); ctx.lineJoin = 'round';
  ctx.beginPath();
  if (kind === 'sun') {
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? s * 0.55 : s; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, s * 0.38, 0, TAU); ctx.fillStyle = tint(col, 0.35); ctx.fill(); ctx.stroke();
  } else if (kind === 'star') {
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? s * 0.42 : s; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (kind === 'leaf') {
    ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * 0.9, -s * 0.1, 0, s); ctx.quadraticCurveTo(-s * 0.9, -s * 0.1, 0, -s); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -s * 0.8); ctx.lineTo(0, s * 0.9); ctx.stroke();
  } else if (kind === 'bolt') {
    ctx.moveTo(s * 0.2, -s); ctx.lineTo(-s * 0.45, s * 0.1); ctx.lineTo(0, s * 0.1); ctx.lineTo(-s * 0.25, s); ctx.lineTo(s * 0.5, -s * 0.15); ctx.lineTo(0, -s * 0.15); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (kind === 'eye') {
    ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s * 0.8, s, 0); ctx.quadraticCurveTo(0, s * 0.8, -s, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, TAU); ctx.fillStyle = tint(col, -0.6); ctx.fill();
  } else { // crossed swords
    for (const d of [-1, 1]) {
      ctx.save(); ctx.rotate(d * 0.75);
      ctx.beginPath(); ctx.rect(-s * 0.09, -s, s * 0.18, s * 1.5); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.rect(-s * 0.35, s * 0.42, s * 0.7, s * 0.14); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

// A tiny four-pointed sparkle (legendary and epic gear).
function sparkle(ctx, x, y, s, col, a) {
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 2.2);
  g.addColorStop(0, tintA(col, 0.6)); g.addColorStop(1, tintA(col, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s * 2.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fffbe8'; ctx.beginPath();
  ctx.moveTo(0, -s * 1.6); ctx.quadraticCurveTo(s * 0.2, -s * 0.2, s * 1.6, 0); ctx.quadraticCurveTo(s * 0.2, s * 0.2, 0, s * 1.6);
  ctx.quadraticCurveTo(-s * 0.2, s * 0.2, -s * 1.6, 0); ctx.quadraticCurveTo(-s * 0.2, -s * 0.2, 0, -s * 1.6); ctx.fill();
  ctx.restore();
}

// Where the head sits, for the portrait.
function heroHeadPos(L) {
  const H = 62 * (L.h || 1);
  const hr = H * 0.101 * (L.head || 1);
  return { y: -H * 0.795 - hr * 0.95, r: hr };
}

// ---- pieces worn on the back
function drawCape(ctx, L, o) {
  const { H, tw, shY, hipY, hunch, bob, air, flow, trim, q } = o;
  const cx = hunch * 0.6, top = shY + 1, back = cx - tw * 0.47;
  const hem = (L.capeLen === 'short' ? hipY + H * 0.1 : -H * 0.17) + bob * 0.4 - (air ? H * 0.05 : 0);
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(cx + tw * 0.08, top);
    ctx.quadraticCurveTo(cx - tw * 0.25, top - 4, back, top + 3);
    ctx.bezierCurveTo(back - tw * 0.12, shY + H * 0.14, back - tw * 0.06 - flow * 0.5, hipY, back - tw * 0.16 - flow, hem);
    ctx.quadraticCurveTo(back + tw * 0.1 - flow * 0.6, hem + 3, cx - tw * 0.05 - flow * 0.35, hem - 0.5);
    ctx.quadraticCurveTo(cx + tw * 0.08, hipY, cx + tw * 0.08, top);
    ctx.closePath();
  };
  outline();
  ctx.fillStyle = band(ctx, cx, top, back - tw * 0.2 - flow, hem, tint(L.cape, -0.05), 0.16, -0.38); ctx.fill();
  ctx.save(); ctx.clip();
  // the darker lining shows where the cloth turns at the trailing edge
  ctx.beginPath();
  ctx.moveTo(back - tw * 0.02, shY + H * 0.1);
  ctx.bezierCurveTo(back - tw * 0.12 - flow * 0.4, hipY - H * 0.04, back - tw * 0.14 - flow * 0.9, hem - 6, back - tw * 0.16 - flow, hem + 1);
  ctx.lineTo(back - tw * 0.02 - flow * 0.85, hem + 1);
  ctx.bezierCurveTo(back + tw * 0.02 - flow * 0.5, hipY, back + tw * 0.06, shY + H * 0.16, back - tw * 0.02, shY + H * 0.1);
  ctx.fillStyle = tint(L.cape, -0.45); ctx.fill();
  // folds: dark valleys with a lit crest beside each
  for (const k of [0.3, 0.55, 0.8]) {
    ctx.beginPath();
    ctx.moveTo(back + tw * 0.08, shY + H * 0.06 + k * 4);
    ctx.quadraticCurveTo(back - tw * 0.02 - flow * 0.3 * k, hipY, back - tw * 0.08 * k - flow * k + tw * 0.08, hem - 1.5);
    ctx.strokeStyle = tintA(tint(L.cape, -0.5), 0.55); ctx.lineWidth = 1.1; ctx.stroke();
    ctx.translate(1.3, 0); ctx.strokeStyle = tintA(tint(L.cape, 0.4), 0.3); ctx.lineWidth = 0.8; ctx.stroke(); ctx.translate(-1.3, 0);
  }
  if (q >= 2) { // trimmed hem
    ctx.beginPath(); ctx.moveTo(back - tw * 0.16 - flow, hem - 1.8);
    ctx.quadraticCurveTo(back + tw * 0.1 - flow * 0.6, hem + 1.2, cx - tw * 0.05 - flow * 0.35, hem - 2.3);
    ctx.strokeStyle = trim; ctx.lineWidth = q >= 4 ? 3 : 2.2; ctx.stroke();
    if (q >= 3) { // a line of embroidery above the hem, and the trim carried up the trailing edge
      ctx.beginPath(); ctx.moveTo(back - tw * 0.16 - flow, hem - 5); ctx.quadraticCurveTo(back + tw * 0.1 - flow * 0.6, hem - 2, cx - tw * 0.05 - flow * 0.35, hem - 5.5);
      ctx.strokeStyle = tintA(tint(trim, 0.2), 0.8); ctx.lineWidth = 0.7; ctx.setLineDash([1.6, 1.4]); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(back - tw * 0.03, top + 5); ctx.bezierCurveTo(back - tw * 0.13, shY + H * 0.14, back - tw * 0.07 - flow * 0.5, hipY, back - tw * 0.17 - flow, hem);
      ctx.strokeStyle = trim; ctx.lineWidth = 1.6; ctx.stroke();
    }
  }
  ctx.restore();
  outline(); ink(ctx, 1.3);
}

function drawQuiver(ctx, H, tw, shY, hunch, moving, ph) {
  ctx.save();
  ctx.translate(hunch * 0.6 - tw * 0.36, shY - H * 0.035);
  ctx.rotate(-0.5 + (moving ? Math.sin(ph * 2) * 0.04 : 0));
  const w = H * 0.085, l = H * 0.3;
  for (let i = 0; i < 4; i++) { // arrows with their fletching above the mouth
    const ax = -w * 0.3 + i * w * 0.2, top = -H * 0.075 - (i % 2) * H * 0.012;
    ctx.strokeStyle = '#6a4a26'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(ax, 0); ctx.lineTo(ax, top); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax, top); ctx.lineTo(ax - w * 0.17, top + H * 0.032); ctx.lineTo(ax, top + H * 0.022); ctx.lineTo(ax + w * 0.17, top + H * 0.032); ctx.closePath();
    ctx.fillStyle = i % 2 ? '#e9e2d0' : '#b8402e'; ctx.fill(); ink(ctx, 0.5);
  }
  const body = () => { ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.lineTo(w * 0.42, l); ctx.quadraticCurveTo(0, l + w * 0.35, -w * 0.42, l); ctx.closePath(); };
  body(); ctx.fillStyle = band(ctx, w / 2, 0, -w / 2, l, '#7a4a24'); ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = '#4e2e14'; ctx.fillRect(-w, l * 0.16, w * 2, H * 0.02); ctx.fillRect(-w, l * 0.72, w * 2, H * 0.02); ctx.restore();
  body(); ink(ctx, 1.1);
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.56, w * 0.18, 0, 0, TAU); ctx.fillStyle = '#4e2e14'; ctx.fill(); ink(ctx, 0.8);
  ctx.restore();
}

// A scarf's loose ends streaming back from the neck.
function drawScarfTails(ctx, col, x, y, H, flow) {
  for (const k of [0, 1]) {
    const l = H * (0.16 + k * 0.05), dx = -H * 0.1 - flow * (0.9 + k * 0.4), dy = l;
    ctx.beginPath();
    ctx.moveTo(x, y - 1.5);
    ctx.quadraticCurveTo(x + dx * 0.4, y + dy * 0.2 - k * 2, x + dx, y + dy - k * 3);
    ctx.lineTo(x + dx + 2, y + dy + 2.5 - k * 3);
    ctx.quadraticCurveTo(x + dx * 0.4 + 2, y + dy * 0.25 + 2, x + 1.5, y + 2.5);
    ctx.closePath();
    ctx.fillStyle = band(ctx, x, y, x + dx, y + dy, tint(col, k ? -0.2 : 0)); ctx.fill(); ink(ctx, 0.9);
  }
}

// How far into its pose an attack or a cast is, 0..1, easing in and out so no limb jumps.
//  - a melee swing (P.atk 0..1): wind-up to 0.24, the blow to 0.5, then the follow-through
//  - a bow shot (P.atk 0..1, P.ranged): the bow comes up, is drawn (P.nock: an arrow on the string),
//    looses at 0.5 and is lowered again
//  - a cast: P.aim, the raise of the casting hand (absent: fully raised)
// The trunk's depth, a man's in cloth being 1. A broad race (dwarf, orc, minotaur) shows its build in its
// arms, legs and shoulders; in mail or plate, or in a painted chest piece of any kind, its trunk is drawn only
// half as much deeper than a man's, so the piece over it (fitted to the trunk, kitFit) makes a strong, lean
// chest and not a barrel. Bare or in a drawn shirt it keeps its whole build.
function trunkBuild(W, heavy, painted) { const lean = 1 + (W - 1) * 0.5; return heavy ? lean * 0.92 : painted && W > 1.05 ? lean * 0.96 : W; }

function easeStep(a, b, x) { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }
function swingPose(P) { return P.atk >= 0 && !P.ranged ? easeStep(0, 0.2, P.atk) * (1 - easeStep(0.7, 1, P.atk)) : 0; }
function bowAim(P) { return P.atk >= 0 && P.ranged ? easeStep(0, 0.22, P.atk) * (1 - easeStep(0.72, 1, P.atk)) : 0; }
function bowPull(P) { return P.atk >= 0 && P.ranged && P.nock && P.atk < 0.5 ? easeStep(0.14, 0.46, P.atk) : 0; }
function castRaise(P) { return P.cast ? (P.aim == null ? 1 : P.aim) : 0; }

// A two-handed blow (a greatsword or a greatmace; a staff is a caster's and keeps its own swing): both
// hands on the grip, the weapon hauled up over the back shoulder, a short held beat, then one committed
// arc over the head and down through the enemy, the trunk turning into it and the front foot planting,
// the blade carried on low past the body and a short recovery. Same timing as every swing (SWING_T in
// js/core/player.js): an auto-attack's damage lands at about 0.38, with the blade already coming down in
// front, and a landed blow jumps on to SWING_CONTACT (0.5), the frame a hit holds: arms driven down and
// forward, the blade a little below level, still cutting down into the enemy's body. The wrists stay
// cocked (the blade across the forearm, not along it), so the off hand shows on the grip below the
// weapon hand.
// Keys: [phase, near upper arm, elbow, blade, lean of the trunk, lunge]; angles as armAngle's (0 hanging
// down, PI/2 forward, PI straight up, beyond PI back over the shoulder). The first and the last keys are
// the hero's rest pose, filled in for each frame, so the blow leaves it and comes back to it smoothly.
const TWO_KEYS = [
  [0, 0, 0, 0, 0, 0],
  [0.1, 2.3, 0.85, 3.65, -0.06, 0],
  [0.2, 3.15, 0.55, 4.4, -0.12, 0],
  [0.26, 3.2, 0.5, 4.45, -0.13, 0],
  [0.38, 1.75, 0.2, 2.4, 0.05, 0.6],
  [0.5, 0.75, 0.05, 1.42, 0.16, 1],
  [0.62, 0.35, 0.1, 1.0, 0.22, 1],
  [0.76, 0.3, 0.15, 0.95, 0.18, 0.88],
  [1, 0, 0, 0, 0, 0],
];
// The second blow of a chain: a rising cut. The blade is let down behind the back foot, then swept up
// and forward through the enemy, the trunk lifting into it, and carried on high before it settles.
const TWO_KEYS_RISE = [
  [0, 0, 0, 0, 0, 0],
  [0.12, -0.35, 0.45, -0.4, -0.05, 0],
  [0.24, -0.6, 0.5, -0.75, -0.1, 0],
  [0.38, 0.6, 0.3, 1.0, 0.02, 0.6],
  [0.5, 1.55, 0.12, 2.15, 0.12, 1],
  [0.62, 2.3, 0.1, 3.05, 0.1, 1],
  [0.76, 1.9, 0.15, 2.6, 0.06, 0.85],
  [1, 0, 0, 0, 0, 0],
];
const TWO_POSE = { ua: 0, el: 0, wa: 0, lean: 0, lunge: 0 }; // reused every frame
const SH_AT = { x: 0, y: 0 };
const TWO_DIP = 0.03; // how far the hips sink (of the height) as the front foot plants
// The pose at phase k from the rest pose (restA: the near arm's resting angle; the elbow rests at 0.3),
// along a smooth curve through the keys (cubic Hermite, each key's slope from its neighbours).
function twoHandPose(k, restA, K = TWO_KEYS) {
  const n = K.length - 1, r = K[0], e = K[n];
  r[1] = e[1] = restA; r[2] = e[2] = 0.3; r[3] = e[3] = restA + 0.3 + 1.4;
  let i = 0;
  while (i < n - 1 && k > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], dt = b[0] - a[0], u = clamp((k - a[0]) / dt, 0, 1);
  const h00 = 2 * u * u * u - 3 * u * u + 1, h10 = u * u * u - 2 * u * u + u, h01 = 3 * u * u - 2 * u * u * u, h11 = u * u * u - u * u;
  const v = TWO_V;
  for (let c = 1; c <= 5; c++) v[c] = h00 * a[c] + h10 * dt * twoSlope(K, i, c) + h01 * b[c] + h11 * dt * twoSlope(K, i + 1, c);
  TWO_POSE.ua = v[1]; TWO_POSE.el = v[2]; TWO_POSE.wa = v[3]; TWO_POSE.lean = v[4]; TWO_POSE.lunge = clamp(v[5], 0, 1);
  return TWO_POSE;
}
const TWO_V = [0, 0, 0, 0, 0, 0];
function twoSlope(K, j, c) { return j <= 0 || j >= K.length - 1 ? 0 : (K[j + 1][c] - K[j - 1][c]) / (K[j + 1][0] - K[j - 1][0]); }

function drawHumanoid(ctx, L, P) {
  if (L.headType || L.birdLegs || L.wings) { drawHumanoidClassic(ctx, L, P); return; }
  if (P.climb != null && !P.dead && typeof drawHumanoidBack === 'function') { drawHumanoidBack(ctx, L, P); return; } // on a rope: seen from behind
  const H = 62 * (L.h || 1), W = L.w || 1;
  const fem = !!L.fem; // a woman's build: slighter limbs, a bust, a waist
  // climbing a rope (P.climb: the phase of the climb): hands over hand, knees stepping, weapon and off-hand put away
  const climb = P.climb != null && !P.dead ? P.climb : null, cs = climb == null ? 0 : Math.sin(climb);
  const g = climb == null ? L.gear || {} : Object.assign({}, L.gear, { weapon: null, offhand: null, offWeapon: null });
  const skin = L.skin || '#e0b090';
  const t = P.t || 0, ph = P.walk || 0;
  const moving = !!P.moving && !P.dead, air = !!P.air;
  const swing = moving ? Math.cos(ph) * 0.62 : 0; // how far forward the near leg is in its stride (the arms swing against it)
  const breath = moving || P.dead ? 0 : Math.sin(t * 2.1);
  // gathering (P.work): 'mine' swings the pick like a weapon; 'herb' and 'pick' crouch and reach for the ground
  const work = !P.dead && climb == null && P.work ? P.work : null, wk = P.workT || 0, crouch = work && work !== 'mine' && work !== 'fish';
  const ride = !!P.ride && !P.dead; // in the saddle: thighs forward, knees bent
  // landing from a fall (P.land, 0..1): the hips sink up to LAND_DIP of the height over feet that stay planted
  // (a skill move's dip, P.mvDip: a crouch or a kneel, up to twice as deep)
  const land = !P.dead && !air && climb == null && !ride && !crouch ? clamp(Math.max(P.land || 0, (P.mvDip || 0) * 2), 0, 2.5) : 0;
  // running (see the legs): the whole body sinks as each foot takes the weight and lifts as it
  // leaves the ground, and the trunk nods into each step, so the top half rides on the legs
  const run = moving && !air && climb == null && !crouch;
  const stride = run ? Math.cos(2 * ph - RUN_STANCE * TAU) : 0; // 1 with the weight on a foot, -1 in the air between steps
  // a two-handed blow (twoHandPose): both arms, the blade, the trunk turning into it and, standing, the
  // front foot planting with the hips sinking over it. In the saddle or on the run the legs keep to their
  // own work and the trunk turns half as far. (An attack takes the hero out of the saddle, so a mounted
  // swing shows at most for a frame.) P.stand (js/render/render.js) eases between the two over a few
  // frames, so stepping off or stopping mid-blow does not snap the legs, the hips or the lean.
  const two = climb == null && !P.dead && !work && P.atk >= 0 && !P.ranged && !P.off && g.weapon && typeof TWO_HAND !== 'undefined' && TWO_HAND[g.weapon.sub]
    ? twoHandPose(P.atk, (moving ? -Math.cos(ph - 0.35) * 0.62 * 0.55 : Math.sin(t * 2.1) * 0.03) + 0.19, P.combo === 1 ? TWO_KEYS_RISE : TWO_KEYS) : null;
  const stand = P.stand != null ? clamp(P.stand, 0, 1) : moving || ride || air ? 0 : 1;
  const plant = two && !air && !ride && !crouch && !land ? two.lunge * stand : 0;
  const twoLean = (two ? two.lean * (0.5 + 0.5 * stand) : 0) + (P.dead ? 0 : P.mvLean || 0); // and a skill move's lean (js/data/moves.js)
  // Keep the feet apart and flex the knees. Weight follows the upper body through
  // the strike, with a lower centre of gravity for close-range fighters.
  const ready = L.cls && !(g.weapon && typeof TWO_HAND !== "undefined" && TWO_HAND[g.weapon.sub]) && !moving && !air && !P.dead && !ride && !work && climb == null && !P.mv && !two;
  const guard = ready ? (L.cls === 'rogue' ? 1.3 : L.robe ? 0.55 : 1) : 0;
  // Two-handed grips keep their arm pose, but need a stance of their own
  // so the two boots do not coincide while carrying a staff or bow.
  const stance = guard || (L.cls && !moving && !air && !P.dead && !ride && !work && !P.mv
    ? (L.robe ? .54 : .86) * (1 - plant) : 0);
  const drive = ready && !P.ranged ? swingPose(P) : 0;
  const bob = H * (0.018 * stance + 0.018 * drive) + (run ? H * (0.010 + 0.021 * stride) * (L.robe ? 0.5 : 1) : moving ? 0 : breath * H * (stance ? 0.007 : 0.005)) + (crouch ? H * 0.078 : 0) + land * H * LAND_DIP + plant * H * TWO_DIP; // a crouch drops the hips by what the bent knees lose
  const hunch = L.hunch ? H * 0.05 : 0;
  const hipY = -H * 0.47 + bob, shY = -H * 0.795 + bob - breath * 0.3;
  const legLen = H * 0.47;
  const legW = H * 0.118 * W * (fem ? 0.9 : 1), armW = H * 0.088 * W * (fem ? 0.8 : 1);
  // the trunk, and with it every chest piece; mail and plate sit closer to the body, most of all on the broad races
  const heavyChest = (L.chestType || (L.helm ? 'plate' : null)) === 'plate' || L.chestType === 'mail';
  const build = trunkBuild(W, heavyChest, !!(L.kit && L.kit.chest)), tw = H * (L.kit?.chest ? 0.264 : 0.3) * build * (fem ? 0.87 : 0.91);
  const th = hipY - shY;
  const robe = !!L.robe;
  const chestType = L.chestType || (L.helm ? 'plate' : null);
  const legsType = L.legsType || (L.helm ? 'plate' : null);
  const plate = chestType === 'plate', mail = chestType === 'mail', leather = chestType === 'leather';
  const chestCol = g.chest || tint(skin, -0.05);
  const legCol = g.legs || tint(chestCol, -0.15);
  const bootCol = g.feet || tint(legCol, -0.35);
  const sleeveMetal = plate || mail;
  const lean = (moving ? 0.096 + 0.029 * stride * (L.robe ? 0.5 : 1) : 0) + twoLean;
  // the trunk turns about the ground under it: the shoulders (and the arms on them) go with it, and the
  // hips are carried back over the legs (as a runner's are, see the legs' step)
  const twoSin = Math.sin(twoLean), twoCos = Math.cos(twoLean), hipShift = -hipY * twoSin;
  // what hangs from the shoulders and the neck (cape, quiver, long hair, collar) turns with the trunk
  const twoRot = () => { if (twoLean) { ctx.save(); ctx.translate(hunch * 0.6, 0); ctx.rotate(twoLean); ctx.translate(-hunch * 0.6, 0); } };
  const twoEnd = () => { if (twoLean) ctx.restore(); };
  const pq = heroPieceQ(L), q = pq.chest;
  const trim = TRIM[q];
  const cls = L.cls || null;
  // painted armour (js/render/herokit.js): the sheets of the worn pieces that have loaded. Each piece
  // rides its bone over the drawn body; what a sheet covers is not drawn in detail underneath.
  const kit = L.kit && typeof heroKit === 'function' ? L.kit : null;
  const kc = kit ? heroKit(kit.chest) : null, kl = kit ? heroKit(kit.legs) : null, kh = kit ? heroKit(kit.hands) : null, kf = kit ? heroKit(kit.feet) : null;
  // a painted cuirass whose arm hole sits off the drawn shoulder moves the shoulder onto it (KIT_DATA arm)
  const kArmX = kc && kc.arm ? kc.arm[0] * H / 62 : 0, kArmY = kc && kc.arm ? kc.arm[1] * H / 62 : 0;
  const ks = kit ? H / 62 / KIT_Q : 0, kfo = kh || kc, ksh = kf || kl;
  const kw = kit ? kitWide(W) : 1, kwt = kc ? kitTrunkSize(build, heavyChest) : 1; // a broad race's size of limb and trunk pieces
  const kr = fem ? 0.9 : 1; // a woman's limbs are slighter: so are the limb pieces she wears (kitFit)
  const accent = L.accent || (cls && CLASS_ACCENT[cls]) || tint(chestCol, -0.3);
  const flow = moving ? 4.5 + Math.sin(t * 9) * 1.6 : air ? 7 : Math.sin(t * 1.6) * 0.8;
  const scarf = cls === 'rogue' ? '#5a1e26' : null;

  ctx.save();
  // ---- behind the body: cape, quiver, scarf ends, long hair
  twoRot();
  if (L.cape && !P.dead) {
    const rank = L.outfitTier || q;
    drawCape(ctx,L,{ H,tw,shY,hipY,hunch,bob,air,flow:flow + Math.max(0,rank-2)*H*.031,trim:TRIM[rank],q:rank });
    if (L.crest) drawMantle(ctx,L,H,hunch*.6 - tw*.23,shY+H*.142,-.11 - flow*.012);
  }
  if (scarf && !P.dead) drawScarfTails(ctx, scarf, hunch * 0.6 - tw * 0.18, shY - 1, H, flow);
  if (L.longHair && L.paintIndex == null && !L.helm && !L.hood && !L.hat) {
    const hp = heroHeadPos(L), r = hp.r;
    const hy = hp.y + bob, hx = hunch + H * 0.015 - r * 0.25;
    const sway = moving ? Math.sin(ph) * 2 : Math.sin(t * 1.3) * 0.8;
    const wavy = L.hairStyle === 'wavy';
    const hairPath = wavy ? () => { // down to the middle of the back, in waves
      ctx.beginPath();
      ctx.moveTo(hx - r * 0.2, hy - r * 0.9);
      ctx.quadraticCurveTo(hx - r * 1.55, hy - r * 0.4, hx - r * 1.3 - sway * 0.4, shY + H * 0.07);
      ctx.quadraticCurveTo(hx - r * 0.95 - sway * 0.7, shY + H * 0.14, hx - r * 1.4 - sway, shY + H * 0.21);
      ctx.quadraticCurveTo(hx - r * 1.5 - sway, shY + H * 0.3, hx - r * 0.75 - sway, shY + H * 0.29);
      ctx.quadraticCurveTo(hx - r * 0.2 - sway * 0.5, shY + H * 0.22, hx - r * 0.25, shY + H * 0.1);
      ctx.quadraticCurveTo(hx + r * 0.2, hy + r * 0.4, hx - r * 0.2, hy - r * 0.9);
      ctx.closePath();
    } : () => {
      ctx.beginPath();
      ctx.moveTo(hx - r * 0.2, hy - r * 0.9);
      ctx.quadraticCurveTo(hx - r * 1.4, hy - r * 0.4, hx - r * 1.15 - sway, shY + H * 0.13);
      ctx.quadraticCurveTo(hx - r * 0.7 - sway, shY + H * 0.15, hx - r * 0.15 - sway * 0.5, shY + H * 0.09);
      ctx.quadraticCurveTo(hx + r * 0.2, hy + r * 0.4, hx - r * 0.2, hy - r * 0.9);
      ctx.closePath();
    };
    hairPath();
    ctx.fillStyle = band(ctx, hx, hy - r, hx - r * 1.2, shY + H * 0.1, L.hair || '#3a2a1a'); ctx.fill();
    ctx.strokeStyle = tintA(tint(L.hair || '#3a2a1a', 0.4), 0.45); ctx.lineWidth = 0.8;
    for (const k of [0.35, 0.65]) { ctx.beginPath(); ctx.moveTo(hx - r * (0.3 + k * 0.5), hy - r * 0.3); ctx.quadraticCurveTo(hx - r * (0.6 + k * 0.6), hy + r * 0.6, hx - r * (0.4 + k * 0.6) - sway, shY + H * 0.12); ctx.stroke(); }
    hairPath(); ink(ctx);
  }
  if (cls === 'hunter' && !P.dead) drawQuiver(ctx, H, tw, shY, hunch, moving, ph);
  twoEnd();

  // ---- legs
  // A robe takes short, gliding steps with little lift, so neither foot swings
  // out past the skirt; in a jump the back leg stays tucked under it.
  const leg = (side) => {
    const ck = (1 + cs * side) / 2; // on a rope: this knee rises as the other leg straightens
    let a = ride ? (side > 0 ? 1.02 : 0.9) : climb != null ? lerp(0.05, robe ? 0.45 : 0.95, ck) : crouch ? (side > 0 ? 0.62 : 0.45) : air ? (side > 0 ? 0.6 : robe ? -0.1 : -0.28) : 0;
    let bend = ride ? 1.3 : climb != null ? lerp(0.15, robe ? 0.5 : 1.25, ck) : crouch ? (side > 0 ? 1.24 : 1.07) : air ? (side < 0 && robe ? 0.3 : 0.75) : 0.02;
    const half = legLen * 0.5;
    // walking, the hips ride forward with the body's lean, and a robe's short
    // steps land a little further forward still, under the middle of the skirt
    const step = moving && !air ? -hipY * Math.sin(lean) + (robe ? H * 0.028 : 0) : hipShift;
    const hx = side * H * 0.012 + step;
    // Running, the foot leads and the leg follows. Each foot is planted for RUN_STANCE of the cycle,
    // going back under the hip at the speed of the ground; then the heel peels up, the foot kicks up
    // behind, the knee drives through and the leg reaches out to land on its heel. The two legs are
    // half a cycle apart, so between steps both feet are off the ground.
    let gait = null;
    if (run) {
      const u = (((ph / TAU + (side > 0 ? 0 : 0.5)) % 1) + 1) % 1, k = robe ? 0.42 : 1, bw = legW * 1.04;
      const sf = 0.56 * half * k, sb = 1.1 * half * k, peel = 0.62 * (robe ? 0.4 : 1), span = sf + sb;
      let x, y, rot;
      if (u < RUN_STANCE) {
        const q = u / RUN_STANCE;
        rot = q < 0.15 ? -0.28 * (1 - easeStep(0, 0.15, q)) : peel * easeStep(0.55, 1, q); // lands toe up, rolls flat, leaves off the toe
        x = lerp(sf, -sb, q); y = bw * 0.9 * Math.sin(Math.max(0, rot));
      } else {
        const w = (u - RUN_STANCE) / (1 - RUN_STANCE);
        rot = w < 0.25 ? lerp(peel, peel * 1.15, easeStep(0, 0.25, w)) : lerp(peel * 1.15, -0.28, easeStep(0.25, 0.88, w));
        // one smooth sweep forward: the foot leaves the ground still drifting back and lands already
        // coming back, so it never snaps at either end
        const m = -span * 1.0, w2 = w * w, w3 = w2 * w;
        x = (2 * w3 - 3 * w2 + 1) * -sb + (w3 - 2 * w2 + w) * m + (3 * w2 - 2 * w3) * sf + (w3 - w2) * m;
        // it lifts and settles gently, highest as the knee comes through, and reaches down only to land
        const up = Math.sin(Math.PI * Math.pow(w, 1.2));
        y = bw * 0.9 * Math.sin(peel) * (1 - easeStep(0, 0.45, w)) + half * (robe ? 0.16 : 0.44) * up * up;
      }
      // two-bone reach from the hip to the foot: the knee always points forward
      const dx = x, dy = -y - hipY, d = Math.min(legLen * 0.998, Math.hypot(dx, dy)), al = Math.acos(d / legLen);
      a = Math.atan2(dx, dy) + al; bend = 2 * al;
      // off the ground the boot follows the shin, toe a little pointed, so it never looks twisted
      // at the ankle; it eases to and from the angles it leaves and meets the ground at
      const sw = u < RUN_STANCE ? 0 : (u - RUN_STANCE) / (1 - RUN_STANCE);
      gait = { rot: lerp(rot, bend - a + 0.15, easeStep(0, 0.2, sw) * (1 - easeStep(0.8, 1, sw))) };
    }
    const spread = side * H * (robe ? .052 : .073) * Math.sqrt(stance);
    if (plant > 0) {
      // a two-handed blow: the front foot steps out and plants, the back leg braces behind, both boots
      // flat on the ground under hips that sink (TWO_DIP); a robe's steps stay inside its skirt. From a
      // stride (stand easing in or out) the legs blend between the step and the plant.
      const reach = spread + (side > 0 ? 0.8 : -0.55) * half * (robe ? 0.5 : 1) * plant, dx = reach - hipShift, dy = -hipY, d = Math.min(legLen * 0.998, Math.hypot(dx, dy)), al = Math.acos(d / legLen);
      const k = Math.min(1, plant * 3); // from the standing leg into the reach without a jump
      a = lerp(a, Math.atan2(dx, dy) + al, k); bend = lerp(bend, 2 * al, k);
      gait = { rot: gait ? lerp(gait.rot, 0, k) : 0 };
    } else if (stance) {
      const dx = spread - hipShift;
      const al = Math.acos(Math.min(0.999, Math.hypot(dx, hipY) / legLen));
      a = Math.atan2(dx, -hipY) + al;
      bend = 2 * al;
      gait = { rot: 0 };
    } else if (!run && land > 0) {
      // standing, the foot stays where it stood (under the hip, as the straight leg had it) and the
      // knee bends forward to take the drop; the boot stays flat on the ground
      const dx = -0.02 * half, dy = legLen - land * H * LAND_DIP, d = Math.min(legLen * 0.998, Math.hypot(dx, dy)), al = Math.acos(d / legLen);
      a = Math.atan2(dx, dy) + al; bend = 2 * al;
      gait = { rot: 0 };
    }
    const kx = hx + Math.sin(a) * half, ky = hipY + Math.cos(a) * half;
    const fx = kx + Math.sin(a - bend) * half, fy = ky + Math.cos(a - bend) * half;
    const dim = side < 0 ? -0.24 : 0;
    const pants = tint(kl && kl.b && kl.b.thigh ? skin : legCol, dim), boots = tint(bootCol, dim);
    // A painted boot owns the whole ankle. Its pivot follows the sole contact
    // point, including the toe roll. Never put the fallback boot underneath.
    const foot = kf && kf.p.foot;
    let ankleX, ankleY;
    const isPlate = legsType === 'plate' && !ksh;
    // thigh, then the shin with a calf
    muscle(ctx, hx, hipY, kx, ky, legW * 1.04, legW * 1.08, legW * 0.8, pants, isPlate);
    const ax = kx + (fx - kx) * 0.82, ay = ky + (fy - ky) * 0.82;
    muscle(ctx, kx, ky, ax, ay, legW * 0.8, legW * 0.9, legW * 0.64, pants, isPlate);
    if (isPlate) { // the greave's ridge catches the light
      ctx.beginPath(); ctx.moveTo(kx + (ax - kx) * 0.15 + legW * 0.18, ky + (ay - ky) * 0.15); ctx.lineTo(kx + (ax - kx) * 0.75 + legW * 0.12, ky + (ay - ky) * 0.75);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1; ctx.stroke();
    } else if (!L.horns) { // a crease behind the knee
      ctx.beginPath(); ctx.moveTo(kx - legW * 0.3, ky - 1); ctx.quadraticCurveTo(kx - legW * 0.05, ky + 1.5, kx + legW * 0.1, ky - 0.5);
      ctx.strokeStyle = tintA(tint(pants, -0.5), 0.5); ctx.lineWidth = 0.7; ctx.stroke();
    }
    if (L.horns && !g.feet) {
      // hoof
      ctx.save(); ctx.translate(fx, fy); if (gait) ctx.rotate(gait.rot); // the hoof turns with the leg
      ctx.beginPath(); ctx.moveTo(-legW * 0.4, -legW * 0.5); ctx.lineTo(legW * 0.45, -legW * 0.5); ctx.lineTo(legW * 0.55, 0); ctx.lineTo(-legW * 0.45, 0); ctx.closePath();
      ctx.fillStyle = tint('#2a2420', dim); ctx.fill(); ink(ctx);
      ctx.restore();
    } else {
      if (!foot) {
        const mx = kx + (fx - kx) * 0.45, my = ky + (fy - ky) * 0.45;
        seg(ctx, mx, my, ax, ay, legW * 0.76, legW * 0.7, boots, isPlate);
        // folded cuff at the top of the shaft
        const cx2 = kx + (fx - kx) * 0.55, cy2 = ky + (fy - ky) * 0.55;
        seg(ctx, mx, my, cx2, cy2, legW * 0.86, legW * 0.84, tint(boots, isPlate ? 0.12 : 0.1), isPlate);
        if (pq.feet >= 2 && !ksh) { // a band of trim round the cuff
          const nx = -(fy - ky), ny = fx - kx, nl = Math.hypot(nx, ny) || 1, o = legW * 0.4;
          ctx.beginPath(); ctx.moveTo(mx - nx / nl * o, my - ny / nl * o); ctx.lineTo(mx + nx / nl * o, my + ny / nl * o); ctx.strokeStyle = tint(TRIM[pq.feet], dim); ctx.lineWidth = 1.5; ctx.stroke();
        }
        if (!isPlate) { // lacing on the shaft
          ctx.strokeStyle = tintA(tint(boots, 0.45), 0.7); ctx.lineWidth = 0.6;
          for (const k of [0.62, 0.71]) { const lx = kx + (fx - kx) * k, ly = ky + (fy - ky) * k; ctx.beginPath(); ctx.moveTo(lx + legW * 0.05, ly - 1); ctx.lineTo(lx + legW * 0.32, ly + 1); ctx.stroke(); }
        }
      }
      const fw = legW * (isPlate ? 1.12 : 1.04);
      // the foot turns with the shin around the ankle: toe down as it lifts
      // off behind, toe up as it swings forward to land; the foot carrying
      // the weight stays nearly flat
      const shin = a - bend;
      // a foot lifting off behind points its toe down and hangs clear below the shin
      const push = gait ? 0 : bend > 0.05 && shin < -0.2 && !air ? clamp((-shin - 0.2) / 1.0, 0, 1) : 0;
      const rot = gait ? gait.rot : clamp(-shin * (bend > 0.05 || air ? 0.95 : 0.3), -0.7, 0.9 + 0.12 * push);
      // (never through the ground: keep the boot's lowest point, toe or heel, above it)
      const low = fw * Math.max(0.45 * Math.cos(rot) + 1.0 * Math.sin(rot), 0.45 * Math.cos(rot) - 0.5 * Math.sin(rot));
      // in a jump the trailing foot hangs from the end of the shin: its heel flush with the back
      // of the shaft, the boot dropping below it with the toe pointing down
      const hang = air && side < 0 ? clamp((-shin - 0.3) / 0.6, 0, 1) : 0;
      // (running, the boot turns about the end of the shin, so it stays in line with the leg)
      const pfx = fx - fw * 0.08 * push + fw * HANG_X * hang + (gait ? fw * 0.45 * Math.sin(rot) : 0), py = (gait ? Math.min(fy - fw * 0.45 * Math.cos(rot), -low) : push > 0 ? Math.min(fy - fw * 0.45 + fw * 0.5 * push, -low) : fy - fw * 0.45) + fw * HANG_Y * hang;
      if (!foot) {
        ctx.save();
        ctx.translate(pfx, py);
        ctx.rotate(rot);
        // a rounded boot: curved heel, flat sole, round toe cap, instep rising into the shin
        const bootPath = () => {
          ctx.beginPath();
          ctx.moveTo(-fw * 0.34, -fw * 0.36);
          ctx.bezierCurveTo(-fw * 0.52, -fw * 0.12, -fw * 0.56, fw * 0.3, -fw * 0.4, fw * 0.45);
          ctx.lineTo(fw * 0.76, fw * 0.45);
          ctx.bezierCurveTo(fw * 1.08, fw * 0.45, fw * 1.12, fw * 0.1, fw * 0.84, fw * 0.02);
          ctx.bezierCurveTo(fw * 0.58, -fw * 0.05, fw * 0.36, -fw * 0.15, fw * 0.26, -fw * 0.38);
          ctx.closePath();
        };
        bootPath();
        ctx.fillStyle = band(ctx, 0, -fw * 0.4, 0, fw * 0.45, boots); ctx.fill();
        ctx.save(); ctx.clip();
        ctx.fillStyle = tint(boots, -0.38); ctx.fillRect(-fw, fw * 0.3, fw * 2.4, fw * 0.3); // sole welt
        if (isPlate) { // sabaton lames
          ctx.strokeStyle = tintA(tint(boots, -0.55), 0.7); ctx.lineWidth = 0.7;
          for (const k of [0.25, 0.5]) { ctx.beginPath(); ctx.moveTo(fw * k, -fw * 0.2); ctx.quadraticCurveTo(fw * (k + 0.08), fw * 0.1, fw * k, fw * 0.3); ctx.stroke(); }
        }
        if (isPlate || legsType === 'mail') { ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.ellipse(fw * 0.7, fw * 0.12, fw * 0.2, fw * 0.08, -0.3, 0, TAU); ctx.fill(); }
        ctx.restore();
        bootPath(); ink(ctx);
        ctx.restore();
        // blend the shaft into the foot: cover the seam the foot's outline leaves across the ankle
        const jx = kx + (fx - kx) * 0.7, jy = ky + (fy - ky) * 0.7, jw = legW * 0.54;
        // (a hanging foot is covered only just past its top edge, so the patch does not show on the boot)
        const ex = pfx + Math.sin(rot) * fw * 0.22 * hang, ey = py - Math.cos(rot) * fw * 0.22 * hang;
        const dxj = ex - jx, dyj = ey - jy, lj = Math.hypot(dxj, dyj) || 1, nxj = -dyj / lj * jw / 2, nyj = dxj / lj * jw / 2;
        ctx.beginPath(); ctx.moveTo(jx + nxj, jy + nyj); ctx.lineTo(ex + nxj, ey + nyj); ctx.lineTo(ex - nxj, ey - nyj); ctx.lineTo(jx - nxj, jy - nyj); ctx.closePath();
        ctx.fillStyle = tint(boots, -0.04); ctx.fill();
      } else {
        // The sheet includes a two-pixel transparent border. Use the actual
        // sole depth instead of the procedural boot's radius for this joint.
        const scale = ks * kw * (fem ? .9 : .96);
        const depth = (foot[3] - foot[5] - 2) * scale;
        const delta = fw * .45 - depth;
        ankleX = pfx - Math.sin(rot) * delta;
        ankleY = py + Math.cos(rot) * delta;
        // Some sheets include a tall cuff on the foot. Only the shin should
        // swivel above the ankle when a toe rolls off the ground.
        const top = Math.max(0, foot[5] - 4 * KIT_Q);
        ctx.save(); ctx.translate(ankleX, ankleY); ctx.rotate(rot); ctx.scale(scale, scale);
        ctx.drawImage(side < 0 ? kf.far : kf.img, foot[0], foot[1]+top, foot[2], foot[3]-top,
          -foot[4], top-foot[5], foot[2], foot[3]-top);
        ctx.restore();
      }
    }
    if (isPlate) { // knee cop with a rivet
      blob(ctx, kx + legW * 0.1, ky, legW * 0.52, legW * 0.44, tint(legCol, dim + 0.1));
      ctx.beginPath(); ctx.ellipse(kx + legW * 0.22, ky - legW * 0.12, legW * 0.2, legW * 0.1, -0.4, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fill();
      circle(ctx, kx + legW * 0.1, ky + legW * 0.1, legW * 0.07, tint(legCol, 0.5));
      if (pq.legs >= 3) { ctx.beginPath(); ctx.ellipse(kx + legW * 0.1, ky, legW * 0.52, legW * 0.44, 0, Math.PI * 1.15, Math.PI * 1.95); ctx.strokeStyle = tint(TRIM[pq.legs], dim); ctx.lineWidth = 1.2; ctx.stroke(); }
      if (pq.legs >= 4) { // a spike on the cop
        ctx.beginPath(); ctx.moveTo(kx + legW * 0.42, ky - legW * 0.22); ctx.lineTo(kx + legW * 1.05, ky - legW * 0.12); ctx.lineTo(kx + legW * 0.45, ky + legW * 0.2); ctx.closePath();
        ctx.fillStyle = metal(ctx, kx, ky - legW * 0.3, kx + legW, ky + legW * 0.2, tint(TRIM[pq.legs], dim)); ctx.fill(); ink(ctx, 0.8);
      }
    } else if (pq.legs >= 3 && !robe) { // a stripe of trim down the outside of the thigh
      ctx.beginPath(); ctx.moveTo(hx - legW * 0.05, hipY + legW * 0.5); ctx.lineTo(kx - legW * 0.02, ky - legW * 0.2);
      ctx.strokeStyle = tintA(tint(TRIM[pq.legs], dim), 0.9); ctx.lineWidth = 1.2; ctx.stroke();
    }
    // painted: the cuisse on the thigh, then the greave (or the boot's shaft) from the knee down, over the boot's top
    if (kl) kitDraw(ctx, kl, 'thigh', hx, hipY, -a, ks * kitFit(kl, 'thigh', KIT_ROOM.thigh * kr), side < 0, kw);
    if (ksh && ksh.p.shin) {
      const width = ks * kitFit(ksh, 'shin', KIT_ROOM.shin * kr) * kw;
      if (ankleX != null) {
        const cut = ksh.p.shin, dx = ankleX - kx, dy = ankleY - ky;
        const length = Math.hypot(dx, dy) + H * .014;
        ctx.save(); ctx.translate(kx, ky); ctx.rotate(-Math.atan2(dx, dy));
        ctx.scale(width, length / (cut[3] - cut[5] - 2));
        kitDraw(ctx, ksh, 'shin', 0, 0, 0, 1, side < 0);
        ctx.restore();
      } else kitDraw(ctx, ksh, 'shin', kx, ky, bend - a, width / kw, side < 0, kw, 1);
    }
  };

  // A shield and a weapon trade hands with the facing: facing right the
  // weapon is in the near hand and the shield on the far arm, behind the body;
  // facing left the near arm carries the shield, face out over the arm, and
  // the far hand the weapon. `wpn` is the arm that holds the weapon.
  const shield = g.offhand && g.offhand.sub === 'shield' ? g.offhand : null;
  const orb = g.offhand && g.offhand.sub === 'orb' ? g.offhand : null;
  const swap = !!((shield || orb) && P.back && g.weapon); // the off-hand moves to the near hand when facing left
  const wpnArm = (front) => (swap ? !front : front);
  // arm angle: 0 = hanging down, PI/2 = forward, PI = straight up
  const offStab = !!(P.off && g.offWeapon && !P.ranged); // every second basic attack of a dual wielder
  const armAngle = (front) => {
    const wpn = wpnArm(front);
    if (P.dead) return 0.3;
    if (climb != null) return 2.72 + 0.3 * cs * (front ? 1 : -1); // reaching up the rope, one hand above the other
    if (crouch) return wpn ? 0.95 + Math.sin(wk * 9) * 0.32 : 0.7 + Math.sin(wk * 9 + 1.4) * 0.1; // one hand cuts or plucks, the other steadies the plant
    const carry = wpn ? !!g.weapon : !!g.offhand; // a hand with something in it swings less
    const rest = (moving ? -Math.cos(ph - 0.35) * 0.62 * (front ? 1 : -1) * (carry ? 0.55 : 0.95) : Math.sin(t * 2.1 + (front ? 0 : 1)) * 0.03) + 0.14 + (front ? 0.05 : -0.08);
    if (P.mv && P.mv.m.arms) { // a skill move's arms (js/data/moves.js); held while casting, the hands shimmer
      const v = moveKey(P.mv.m.arms, P.mv.u, wpn ? 1 : 3, rest);
      // in a whirl, an arm held out dips as it comes round towards the eye and rises going away, so the
      // blade runs along the tilted circle of its ribbon (drawBladeSweep)
      const tilt = P.mv.m.whirl && P.mv.spin ? -BLADE_TILT * Math.sin(P.mv.spin * TAU) : 0;
      return v + tilt + (P.mv.hold ? Math.sin(t * 10 + (wpn ? 0 : 1.3)) * 0.06 : 0);
    }
    if (P.cast) return lerp(rest, wpn ? 1.95 + Math.sin(t * 10) * 0.08 : shield ? 0.5 : 1.6, castRaise(P)); // a shield stays low while the other hand casts
    if (P.atk >= 0 && P.ranged) return lerp(rest, (front ? 1.57 : 1.3) - Math.min(0, P.mvLean || 0) * 1.5, bowAim(P)); // a move leaning back aims the bow high
    if (P.atk >= 0 && offStab) {
      // the off hand's turn: the main hand rests while the far arm draws back to the hip and thrusts straight ahead
      if (wpn) return rest;
      if (P.atk < 0.24) return lerp(rest, -0.55, easeStep(0, 0.24, P.atk));
      if (P.atk < 0.5) { const k = (P.atk - 0.24) / 0.26; return lerp(-0.55, 1.5, k * k); }
      const k = (P.atk - 0.5) / 0.5; return lerp(1.5, rest, k * k);
    }
    if (P.atk >= 0 && wpn && P.combo === 1 && !two) {
      // the rising cut: the arm drops back past the hip, then sweeps the blade up through the enemy to high in front
      // (level with the enemy's body at the contact, SWING_CONTACT, where a hit holds it)
      if (P.atk < 0.24) return lerp(rest, -0.75, easeStep(0, 0.24, P.atk));
      if (P.atk < 0.5) { const k = (P.atk - 0.24) / 0.26; return lerp(-0.75, 1.45, k * k); }
      if (P.atk < 0.66) { const k = (P.atk - 0.5) / 0.16; return lerp(1.45, 2.5, 1 - (1 - k) * (1 - k)); }
      return lerp(2.5, rest, easeStep(0.66, 1, P.atk));
    }
    if (P.atk >= 0 && wpn && P.combo === 2 && !two) {
      // the thrust: drawn back to the hip, then driven straight at the enemy, the blade level
      if (P.atk < 0.24) return lerp(rest, -0.45, easeStep(0, 0.24, P.atk));
      if (P.atk < 0.5) { const k = (P.atk - 0.24) / 0.26; return lerp(-0.45, 1.52, k * k); }
      const k = (P.atk - 0.5) / 0.5; return lerp(1.52, rest, k * k);
    }
    if (P.atk >= 0 && wpn) {
      // back and up behind the shoulder, down through the blow gathering speed, then easing to rest
      if (P.atk < 0.24) return lerp(rest, 3.3, easeStep(0, 0.24, P.atk));
      if (P.atk < 0.5) { const k = (P.atk - 0.24) / 0.26; return lerp(3.3, 0.7, k * k); }
      const k = (P.atk - 0.5) / 0.5; return lerp(0.7, rest, 1 - (1 - k) * (1 - k));
    }
    return rest + guard * (front ? -0.14 : 0.14) + guard * breath * 0.025;
  };
  const armLen = H * 0.36;
  // a shoulder, turned with the trunk in a two-handed blow (twoLean, about the ground under the hips)
  const shoulderAt = (front) => {
    const x = (front ? tw * 0.05 : -tw * 0.08) + hunch * 0.4 + kArmX, y = shY + 3 + kArmY;
    SH_AT.x = hunch * 0.6 + x * twoCos - y * twoSin; SH_AT.y = x * twoSin + y * twoCos;
    return SH_AT;
  };
  const arm = (front) => {
    let a = armAngle(front), grip = 0;
    const sh = shoulderAt(front), sx = sh.x, sy = sh.y;
    let elbow = P.atk >= 0 && offStab ? (wpnArm(front) ? 0.3 : P.atk < 0.24 ? lerp(0.3, 1.7, easeStep(0, 0.24, P.atk)) : P.atk < 0.5 ? lerp(1.7, 0.04, (P.atk - 0.24) / 0.26) : lerp(0.04, 0.3, (P.atk - 0.5) / 0.5)) : P.cast ? lerp(0.3, 0, castRaise(P)) : P.atk >= 0 && P.ranged ? lerp(0.3, wpnArm(front) ? 0 : bowPull(P) * 1.1, bowAim(P)) : P.atk >= 0 && wpnArm(front) && P.combo === 2 && !two ? (P.atk < 0.24 ? lerp(0.3, 1.6, easeStep(0, 0.24, P.atk)) : P.atk < 0.5 ? lerp(1.6, 0.04, (P.atk - 0.24) / 0.26) : lerp(0.04, 0.3, (P.atk - 0.5) / 0.5)) : P.atk >= 0 && wpnArm(front) ? lerp(0.3, -0.25, swingPose(P)) : 0.3;
    if (P.mv && P.mv.m.arms && !P.dead && climb == null && !crouch) elbow = moveKey(P.mv.m.arms, P.mv.u, wpnArm(front) ? 2 : 4, 0.3);
    else if (moving && !(P.atk >= 0) && !P.cast) elbow += 0.3 + Math.max(0, Math.sin(a)) * 0.6; // a runner's arms stay bent, more so as they swing forward
    if (guard && !(P.atk >= 0) && !P.cast) elbow += guard * (front ? 0.34 : 0.12);
    if (climb != null) elbow = 3.08 - a; // forearm straight up the rope
    if (two && front) { a = two.ua; elbow = two.el; } // the weapon hand leads the blow (twoHandPose)
    else if (two) {
      // the off hand takes the grip a fist below the weapon hand, the arm bending at the elbow to reach
      // it; it lets go again as the hero comes back to rest
      const ns = shoulderAt(true), nx = ns.x + Math.sin(two.ua) * armLen * 0.5 + Math.sin(two.ua + two.el) * armLen * 0.5, ny = ns.y + Math.cos(two.ua) * armLen * 0.5 + Math.cos(two.ua + two.el) * armLen * 0.5;
      const gap = armW * 1.05, tx = nx - Math.sin(two.wa) * gap, ty = ny - Math.cos(two.wa) * gap;
      const l = armLen * 0.5, d = Math.min(2 * l * 0.999, Math.hypot(tx - sx, ty - sy)), bend = Math.acos(d / (2 * l)), to = Math.atan2(tx - sx, ty - sy);
      const k = easeStep(0, 0.1, P.atk) * (1 - easeStep(0.84, 1, P.atk));
      a = lerp(a, to - bend, k); elbow = lerp(elbow, 2 * bend, k); grip = easeStep(0.5, 1, k);
    }
    const ex = sx + Math.sin(a) * armLen * 0.5, ey = sy + Math.cos(a) * armLen * 0.5;
    const hx = ex + Math.sin(a + elbow) * armLen * 0.5, hy = ey + Math.cos(a + elbow) * armLen * 0.5;
    const dim = front ? 0 : -0.24;
    const sleeve = tint(kc && kc.b && kc.b.uarm ? skin : chestCol, dim);
    if (front && !P.dead) { // the near arm's shadow on the body
      ctx.save(); ctx.globalAlpha = 0.16; ctx.strokeStyle = '#100818'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = armW * 0.9;
      ctx.beginPath(); ctx.moveTo(sx - 1.5, sy + 2.5); ctx.lineTo(ex - 1.5, ey + 2.5); ctx.lineTo(hx - 1.5, hy + 2.5); ctx.stroke();
      ctx.restore();
    }
    // upper arm with a bicep
    muscle(ctx, sx, sy, ex, ey, armW * 1.06, armW * 1.14, armW * 0.84, sleeve, sleeveMetal);
    const bare = kfo ? !!(kfo.b && kfo.b.fore) : leather || (!chestType && !robe);
    const fore = bare ? tint(skin, dim) : kh ? tint(g.hands || chestCol, dim) : tint(chestCol, dim);
    if (robe && !kfo) {
      // bell sleeve: widens toward the wrist, dark inside, trimmed at the cuff
      const wx = hx - (hx - ex) * 0.1, wy = hy - (hy - ey) * 0.1;
      muscle(ctx, ex, ey, wx, wy, armW * 0.86, armW * 1.0, armW * 1.36, sleeve);
      const ang = Math.atan2(wy - ey, wx - ex) + Math.PI / 2;
      ctx.beginPath(); ctx.ellipse(wx, wy, armW * 0.68, armW * 0.24, ang, 0, TAU); ctx.fillStyle = tint(chestCol, dim - 0.5); ctx.fill();
      ctx.strokeStyle = tint(trim, dim); ctx.lineWidth = 1.6; ctx.stroke(); ink(ctx, 0.6);
    } else muscle(ctx, ex, ey, hx, hy, armW * 0.88, armW * 0.98, armW * 0.7, fore, sleeveMetal);
    const at = (k) => ({ x: ex + (hx - ex) * k, y: ey + (hy - ey) * k });
    if (kfo) { // painted: the sleeve on the upper arm, the vambrace or cuff over the elbow and forearm
      if (kc) kitDraw(ctx, kc, 'uarm', sx, sy, -a, ks * kitFit(kc, 'uarm', KIT_ROOM.uarm * kr), !front, kw);
      kitDraw(ctx, kfo, 'fore', ex, ey, -(a + elbow), ks * kitFit(kfo, 'fore', KIT_ROOM.fore * kr), !front, kw, 1);
    } else if (plate) {
      // vambrace with a ridge, and the elbow cop
      const v0 = at(0.42), v1 = at(0.9);
      seg(ctx, v0.x, v0.y, v1.x, v1.y, armW * 0.98, armW * 0.84, tint(chestCol, dim + 0.04), true);
      ctx.beginPath(); ctx.moveTo(v0.x + 1, v0.y); ctx.lineTo(v1.x + 1, v1.y); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.8; ctx.stroke();
      blob(ctx, ex, ey, armW * 0.6, armW * 0.52, tint(chestCol, dim + 0.08));
      circle(ctx, ex + armW * 0.12, ey - armW * 0.08, armW * 0.1, tint(chestCol, 0.55));
    } else if (leather || mail) {
      // laced leather bracer
      const b0 = at(0.5), b1 = at(0.9);
      const bc = mail ? tint('#5a3a22', dim) : tint(chestCol, dim - 0.15);
      seg(ctx, b0.x, b0.y, b1.x, b1.y, armW * 0.9, armW * 0.82, bc);
      ctx.strokeStyle = tintA(tint(bc, 0.5), 0.8); ctx.lineWidth = 0.6;
      for (const k of [0.58, 0.7, 0.82]) { const p = at(k), n = at(k + 0.06); ctx.beginPath(); ctx.moveTo(p.x - 1.2, p.y + 1); ctx.lineTo(n.x + 1.2, n.y - 1); ctx.moveTo(p.x + 1.2, p.y + 1); ctx.lineTo(n.x - 1.2, n.y - 1); ctx.stroke(); }
    }
    return { x: hx, y: hy, a: a + elbow, ua: a, ex, ey, sx, sy, front, dim, wa: two && front ? two.wa : null, grip };
  };
  // A hand along the forearm: palm, knuckles, thumb; open with spread fingers
  // while casting, a fist otherwise. Gloves add a flared cuff.
  const hand = (h, open) => {
    const gloved = !!g.hands, col = tint(g.hands || skin, h.dim), u = armW;
    if (kh && !open && kitDraw(ctx, kh, 'hand', h.ex, h.ey, -h.a, ks, !h.front, kw, 2)) return; // the painted gauntlet, a fist round the grip
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(-h.a);
    if (gloved) {
      ctx.beginPath(); ctx.ellipse(0, -u * 0.3, u * 0.52, u * 0.22, 0, 0, TAU); ctx.fillStyle = tint(col, 0.14); ctx.fill(); ink(ctx, 0.8);
      if (pq.hands >= 2) { ctx.beginPath(); ctx.ellipse(0, -u * 0.3, u * 0.52, u * 0.22, 0, 0.15, Math.PI - 0.15); ctx.strokeStyle = tint(TRIM[pq.hands], h.dim); ctx.lineWidth = 1.1; ctx.stroke(); }
    }
    if (open) {
      for (const k of [-0.3, 0, 0.3]) {
        ctx.beginPath(); ctx.moveTo(u * k, u * 0.3); ctx.lineTo(u * k * 1.6, u * 0.95);
        ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = u * 0.26 + 1.4; ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = u * 0.26; ctx.stroke();
      }
    }
    ctx.beginPath(); ctx.ellipse(0, u * 0.12, u * 0.44, u * 0.5, 0, 0, TAU);
    ctx.fillStyle = band(ctx, u * 0.4, -u * 0.3, -u * 0.4, u * 0.6, col); ctx.fill(); ink(ctx, 0.9);
    if (!open) { ctx.beginPath(); ctx.moveTo(-u * 0.28, u * 0.36); ctx.quadraticCurveTo(0, u * 0.52, u * 0.28, u * 0.36); ctx.strokeStyle = tintA(tint(col, -0.55), 0.7); ctx.lineWidth = 0.6; ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(u * 0.36, u * 0.02, u * 0.15, u * 0.27, -0.5, 0, TAU); ctx.fillStyle = tint(col, 0.08); ctx.fill(); ink(ctx, 0.8);
    if (gloved && pq.hands >= 4) gem(ctx, -u * 0.02, u * 0.02, u * 0.17, QUALITY[pq.hands].color, false); // a stone on the back of the gauntlet
    ctx.restore();
  };

  // Shoulder pieces: riveted plate pauldrons, mail caps, leather guards, robe
  // mantles; a warlock's spikes, a shaman's fur, a druid's leaves.
  // Each piece is strapped to the upper arm: it pivots about the shoulder joint as the arm swings,
  // reaches or strikes (about half the arm's angle, so a raised arm tips it back without flipping it).
  let shRot = 0;
  const shoulder = (front, h) => {
    // Use the actual arm socket after attack lean. Offset along the upper
    // arm, leaving the elbow, hand and weapon grip where the pose put them.
    const px = hunch + (front ? tw * .06 : -tw * .1) + kArmX, py = shY + 3 + kArmY;
    const angle = P.dead || !h ? 0 : h.ua;
    shRot = P.dead || !h ? 0 : clamp(-(angle - .14) * .5, -.95, .4) + twoLean * .5;
    const drop = L.cls ? H * .034 : 0;
    ctx.save();
    ctx.translate((h ? h.sx : px) + Math.sin(angle)*drop, (h ? h.sy : py) + Math.cos(angle)*drop);
    ctx.rotate(shRot); ctx.translate(-px, -py);
    const rankScale = [1,.80,.85,.90,.95,1][L.outfitTier || 0];
    const plateCut = kc && kc.p.pauldron;
    if (plateCut) {
      // Bound unusually tall spikes relative to the socket, not the helmet.
      const size = Math.min(ks * kwt * kitFit(kc, 'pauldron', KIT_ROOM.pauldron * kr), H * .124 / plateCut[5]);
      kitDraw(ctx, kc, 'pauldron', px, py, 0, size * rankScale, !front);
    } else shoulderArt(front, h);
    ctx.restore();
  };
  const shoulderArt = (front, h) => {
    const px = hunch + (front ? tw * 0.06 : -tw * 0.1) + kArmX, py = shY + 3 + kArmY, dim = front ? 0 : -0.24, u = H / 62;
    if (cls === 'shaman' && !plate) { // a hide-and-mail guard on each shoulder: fur under the rim, a fang on finer sets
      const rx = tw * 0.27, ry = H * 0.052, rot = -0.25, cy = py + 1, fur = '#cbb894';
      const on = (th) => ({ x: px + rx * Math.cos(th) * Math.cos(rot) - ry * Math.sin(th) * Math.sin(rot), y: cy + rx * Math.cos(th) * Math.sin(rot) + ry * Math.sin(th) * Math.cos(rot) });
      const A = on(Math.PI * 0.98), B = on(Math.PI * 2.08);
      for (let i = 0; i < 5; i++) { // short tufts of fur hanging from under the rim
        const k = i / 4, fx = lerp(A.x, B.x, 0.08 + k * 0.84), fy = lerp(A.y, B.y, 0.08 + k * 0.84) - 0.4 * u, len = (2.6 + Math.sin(k * Math.PI) * 1.1) * u;
        ctx.beginPath(); ctx.moveTo(fx - 1.7 * u, fy); ctx.quadraticCurveTo(fx - 0.9 * u, fy + len * 0.9, fx + 0.2 * u, fy + len); ctx.quadraticCurveTo(fx + 1.3 * u, fy + len * 0.6, fx + 1.7 * u, fy); ctx.closePath();
        ctx.fillStyle = band(ctx, fx, fy, fx, fy + len, tint(fur, dim + (i % 2 ? -0.1 : 0.06)), 0.2, -0.35); ctx.fill(); ink(ctx, 0.6);
      }
      if (q >= 3) for (const k of q >= 4 ? [-0.12, 0.1] : [0]) { // fangs curving up from the cap
        const bx = px + tw * k, by = py - ry * 0.55 + Math.abs(k) * 5 * u, tall = (q >= 5 ? 5.4 : 4.4) * u;
        ctx.beginPath(); ctx.moveTo(bx - 1.2 * u, by); ctx.quadraticCurveTo(bx - 1.6 * u, by - tall * 0.7, bx - 2.2 * u, by - tall); ctx.quadraticCurveTo(bx + 0.6 * u, by - tall * 0.55, bx + 1.2 * u, by); ctx.closePath();
        ctx.fillStyle = band(ctx, bx + 1, by - tall, bx - 1, by, tint('#efe6cf', dim)); ctx.fill(); ink(ctx, 0.7);
      }
      const cap = (a0, a1) => { ctx.beginPath(); ctx.ellipse(px, cy, rx, ry, rot, Math.PI * a0, Math.PI * a1); };
      cap(0.98, 2.08); ctx.closePath();
      ctx.fillStyle = (mail ? metal : band)(ctx, px - rx, py - 6, px + rx, py + 6, tint(mail ? chestCol : '#6a4a2e', dim)); ctx.fill(); ink(ctx, 0.9);
      cap(1.0, 2.06); ctx.strokeStyle = tint(q >= 2 ? trim : '#6a4424', dim); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(px, cy - 0.3 * u, rx * 0.62, ry * 0.6, rot, Math.PI * 1.06, Math.PI * 1.98); ctx.strokeStyle = tint(accent, dim + 0.15); ctx.lineWidth = 1.3; ctx.stroke(); // the storm-blue band
      if (q >= 4 && front) gem(ctx, px + tw * 0.02, py - ry * 0.4, 1.3 * u, '#6ac8ff', q >= 5);
      return;
    }
    if (cls === 'druid' && !plate) { // a mantle of leaves
      const u = H / 62;
      for (const [row, n] of [[0, 5], [1, 4]]) {
        for (let i = 0; i < n; i++) {
          const k = (i + row * 0.5) / 4.5, lx = px - tw * 0.28 + k * tw * 0.56, ly = py - 1.5 * u + row * 2.6 * u - Math.sin(k * Math.PI) * 2 * u;
          ctx.save(); ctx.translate(lx, ly); ctx.rotate(0.55 - k * 0.9);
          ctx.beginPath(); ctx.moveTo(0, -0.5 * u); ctx.quadraticCurveTo(2.2 * u, 2 * u, 0, 4.8 * u); ctx.quadraticCurveTo(-2.2 * u, 2 * u, 0, -0.5 * u);
          ctx.fillStyle = band(ctx, 1, 0, -1, 4 * u, tint((i + row) % 2 ? '#4e6e2c' : '#66863a', dim - row * 0.08)); ctx.fill(); ink(ctx, 0.55);
          ctx.beginPath(); ctx.moveTo(0, 0.4 * u); ctx.lineTo(0, 3.8 * u); ctx.strokeStyle = tintA('#c8d890', 0.45); ctx.lineWidth = 0.4; ctx.stroke();
          ctx.restore();
        }
      }
      if (front) { blob(ctx, px + tw * 0.22, py + 2.5 * u, 1.5 * u, 1.1 * u, '#8a5a2a', 0.4); }
      if (q >= 3 && front) for (const [k, y] of [[-0.12, 0.5], [0.12, 2.2]]) { // blossoms among the leaves, glowing on the finest
        const bx = px + tw * k, by = py + y * u, bc = q >= 4 ? QUALITY[q].color : '#f0e0a0';
        if (q >= 4) { const gl = ctx.createRadialGradient(bx, by, 0, bx, by, 4 * u); gl.addColorStop(0, tintA(bc, 0.5)); gl.addColorStop(1, tintA(bc, 0)); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(bx, by, 4 * u, 0, TAU); ctx.fill(); }
        for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; circle(ctx, bx + Math.cos(a) * 1.1 * u, by + Math.sin(a) * 1.1 * u, 0.75 * u, tint(bc, 0.3)); }
        circle(ctx, bx, by, 0.7 * u, '#f8d040');
      }
      return;
    }
    if (plate || L.pauldrons) {
      const u = H / 62;
      const ua = (h ? h.ua : 0.1) + shRot, dx = Math.sin(ua), dy = Math.cos(ua); // shRot: back out the pivot, so the lames lie along the arm
      for (let k = 2; k >= 1; k--) { // two lames down the upper arm, under the dome
        const lx = px + dx * k * 3 * u, ly = py + 1.5 * u + dy * k * 3 * u;
        ctx.beginPath(); ctx.ellipse(lx, ly, tw * (0.25 - k * 0.025), H * (0.05 - k * 0.005), -ua, 0, TAU);
        ctx.fillStyle = metal(ctx, lx - tw * 0.25, ly - 3 * u, lx + tw * 0.25, ly + 3 * u, tint(chestCol, dim - 0.1 * k)); ctx.fill(); ink(ctx, 0.9);
      }
      const f = 1 + 0.07 * Math.max(0, q - 2), rx = tw * 0.3 * f, ry = H * 0.075 * f; // finer armour has bigger pauldrons
      if (q >= 4) { // a fin sweeping back (dawnknight) or spikes (the rest), behind the dome
        if (cls === 'paladin') {
          ctx.beginPath(); ctx.moveTo(px + tw * 0.05, py - ry * 0.7); ctx.quadraticCurveTo(px - tw * 0.2, py - ry * 2.5, px - tw * 0.62, py - ry * (q >= 5 ? 2.5 : 2.1)); ctx.quadraticCurveTo(px - tw * 0.36, py - ry * 1.3, px - tw * 0.3, py - ry * 0.3); ctx.closePath();
          ctx.fillStyle = metal(ctx, px, py - ry * 2.4, px - tw * 0.5, py - ry * 0.4, tint(trim, dim)); ctx.fill(); ink(ctx, 0.9);
        } else for (const k of [-0.16, 0.06]) {
          ctx.beginPath(); ctx.moveTo(px + tw * (k - 0.07), py - ry * 0.7); ctx.lineTo(px + tw * (k - 0.02), py - ry * (q >= 5 ? 2.1 : 1.75)); ctx.lineTo(px + tw * (k + 0.08), py - ry * 0.75); ctx.closePath();
          ctx.fillStyle = metal(ctx, px + tw * k - 2, py - ry * 2, px + tw * k + 3, py - ry * 0.7, tint(trim, dim)); ctx.fill(); ink(ctx, 0.8);
        }
      }
      const dome = () => { ctx.beginPath(); ctx.ellipse(px, py + 1.5 * u, rx, ry, -0.2, Math.PI * 0.96, Math.PI * 2.06); ctx.closePath(); };
      dome(); ctx.fillStyle = metal(ctx, px - tw * 0.3, py - 5 * u, px + tw * 0.3, py + 3 * u, tint(chestCol, dim + 0.06)); ctx.fill();
      rim(ctx, dome, px + tw * 0.25, py - 5 * u, px - tw * 0.3, py + 2 * u, 1); ink(ctx, 1);
      if (q >= 2) { ctx.beginPath(); ctx.ellipse(px, py + 1.5 * u, rx, ry, -0.2, Math.PI * 0.98, Math.PI * 2.04); ctx.strokeStyle = tint(trim, dim); ctx.lineWidth = q >= 4 ? 1.9 : 1.4; ctx.stroke(); ink(ctx, 0.5); }
      if (q >= 3) { // a raised ridge inside the rim
        ctx.beginPath(); ctx.ellipse(px, py + 1.2 * u, rx * 0.66, ry * 0.62, -0.2, Math.PI * 1.02, Math.PI * 2.0); ctx.strokeStyle = tintA(tint(chestCol, -0.6), 0.6); ctx.lineWidth = 0.9; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(px, py + 0.6 * u, rx * 0.66, ry * 0.62, -0.2, Math.PI * 1.1, Math.PI * 1.9); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.7; ctx.stroke();
      }
      if (q >= 5 && front) gem(ctx, px + tw * 0.04, py - ry * 0.28, 1.5 * u, QUALITY[q].color, true);
      for (const k of [-0.15, 0.15]) circle(ctx, px + tw * k, py + 0.5 * u - Math.abs(k) * 2 * u, 0.85, tint(chestCol, 0.5));
      ctx.beginPath(); ctx.ellipse(px + tw * 0.07, py - H * 0.035, tw * 0.1, H * 0.011, -0.25, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
      return;
    }
    if (cls === 'warlock') { // a dark mantle over the shoulder, spined on fine robes
      if (q >= 4) for (const k of [-0.14, 0.08]) { ctx.beginPath(); ctx.moveTo(px + tw * (k - 0.06), py - H * 0.03); ctx.quadraticCurveTo(px + tw * (k - 0.12), py - H * 0.1, px + tw * (k - 0.2), py - H * (q >= 5 ? 0.15 : 0.125)); ctx.quadraticCurveTo(px + tw * k, py - H * 0.08, px + tw * (k + 0.07), py - H * 0.03); ctx.closePath(); ctx.fillStyle = band(ctx, px, py - H * 0.14, px, py, tint('#3a2a46', dim)); ctx.fill(); ink(ctx, 0.8); }
      ctx.beginPath(); ctx.ellipse(px, py, tw * 0.3, H * 0.05, -0.25, Math.PI * 0.98, Math.PI * 2.08); ctx.closePath();
      ctx.fillStyle = band(ctx, px, py - 6, px, py + 5, tint('#2a1a36', dim)); ctx.fill(); ink(ctx, 1);
      if (q >= 2) { ctx.beginPath(); ctx.ellipse(px, py, tw * 0.3, H * 0.05, -0.25, Math.PI * 1.0, Math.PI * 2.06); ctx.strokeStyle = tint(trim, dim); ctx.lineWidth = 1.2; ctx.stroke(); }
      if (q >= 4 && front) gem(ctx, px + tw * 0.03, py - H * 0.022, 1.3 * u, '#8aff6a', true);
      return;
    }
    if (robe) { // a cloth mantle on better robes, with a stone on the finest
      if (q < 2) return;
      ctx.beginPath(); ctx.ellipse(px, py + 0.5 * u, tw * 0.3, H * 0.05, -0.25, Math.PI * 0.98, Math.PI * 2.08); ctx.closePath();
      ctx.fillStyle = band(ctx, px + tw * 0.2, py - 6, px - tw * 0.2, py + 5, tint(accent, dim)); ctx.fill(); ink(ctx, 0.9);
      ctx.beginPath(); ctx.ellipse(px, py + 0.5 * u, tw * 0.3, H * 0.05, -0.25, Math.PI * 1.0, Math.PI * 2.06); ctx.strokeStyle = tint(trim, dim); ctx.lineWidth = q >= 4 ? 1.8 : 1.3; ctx.stroke();
      if (q >= 4 && front) gem(ctx, px + tw * 0.03, py - H * 0.02, 1.3 * u, QUALITY[q].color, q >= 5);
      return;
    }
    if (mail) {
      ctx.beginPath(); ctx.ellipse(px, py + 1, tw * 0.3, H * 0.055, -0.25, Math.PI * 0.98, Math.PI * 2.08); ctx.closePath();
      ctx.fillStyle = metal(ctx, px - tw * 0.3, py - 6, px + tw * 0.3, py + 6, tint(chestCol, dim)); ctx.fill(); ink(ctx, 0.9);
      ctx.beginPath(); ctx.ellipse(px, py + 1, tw * 0.3, H * 0.055, -0.25, Math.PI * 1.0, Math.PI * 2.06); ctx.strokeStyle = tint(q >= 2 ? trim : '#6a4424', dim); ctx.lineWidth = 1.6; ctx.stroke();
      if (q >= 3) { // a second, smaller cap on top
        ctx.beginPath(); ctx.ellipse(px, py - 0.5 * u, tw * 0.2, H * 0.036, -0.25, Math.PI * 0.98, Math.PI * 2.08); ctx.closePath();
        ctx.fillStyle = metal(ctx, px - tw * 0.2, py - 5, px + tw * 0.2, py + 3, tint(chestCol, dim + 0.1)); ctx.fill(); ink(ctx, 0.8);
      }
      if (q >= 4) for (const k of [-0.2, -0.06, 0.08]) { // feathers swept back from under it
        ctx.save(); ctx.translate(px + tw * k, py + 1.5 * u); ctx.rotate(-0.9 - k * 1.2);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-1.6 * u, -3 * u, 0, -7.5 * u); ctx.quadraticCurveTo(1.6 * u, -3 * u, 0, 0);
        ctx.fillStyle = band(ctx, 1, -7 * u, -1, 0, tint(k === -0.06 ? '#e9e2d0' : accent, dim + 0.15)); ctx.fill(); ink(ctx, 0.6); ctx.restore();
      }
      return;
    }
    if (leather) {
      ctx.beginPath(); ctx.ellipse(px, py + 1, tw * 0.28, H * 0.05, -0.25, Math.PI * 0.98, Math.PI * 2.08); ctx.closePath();
      ctx.fillStyle = band(ctx, px, py - 5, px, py + 5, tint(chestCol, dim - 0.08)); ctx.fill(); ink(ctx, 0.9);
      ctx.setLineDash([1.2, 1.2]); ctx.beginPath(); ctx.ellipse(px, py + 1, tw * 0.22, H * 0.035, -0.25, Math.PI * 1.05, Math.PI * 1.98); ctx.strokeStyle = tintA(tint(chestCol, 0.4), 0.8); ctx.lineWidth = 0.6; ctx.stroke(); ctx.setLineDash([]);
      if (q >= 2) { ctx.beginPath(); ctx.ellipse(px, py + 1, tw * 0.28, H * 0.05, -0.25, Math.PI * 1.0, Math.PI * 2.06); ctx.strokeStyle = tint(trim, dim); ctx.lineWidth = 1.2; ctx.stroke(); }
      if (q >= 3) for (const k of [-0.16, 0, 0.16]) circle(ctx, px + tw * k, py - H * 0.03 + Math.abs(k) * 4 * u, 0.8 * u, tint(trim, 0.25)); // studs
      if (q >= 4) for (const k of [-0.12, 0.08]) { ctx.beginPath(); ctx.moveTo(px + tw * (k - 0.05), py - H * 0.035); ctx.lineTo(px + tw * (k - 0.04), py - H * 0.1); ctx.lineTo(px + tw * (k + 0.06), py - H * 0.04); ctx.closePath(); ctx.fillStyle = metal(ctx, px, py - H * 0.1, px + 3, py - H * 0.03, tint(trim, dim)); ctx.fill(); ink(ctx, 0.7); }
    }
  };

  // the shield sits on the forearm, between elbow and hand
  const shieldOn = (h, back) => drawShield(ctx, shield, lerp(h.ex, h.x, 0.6) + tw * 0.12, lerp(h.ey, h.y, 0.6) - H * 0.02, H, back);

  // ---- back layer: far leg, far shoulder and arm
  leg(-1);
  const bh = arm(false);
  shoulder(false, bh);
  if (g.offWeapon) drawWeapon(ctx, g.offWeapon, bh, H, P, true);
  else if (g.weapon && swap) drawWeapon(ctx, g.weapon, bh, H, P, true);
  hand(bh, P.cast && !wpnArm(false));
  if (shield && !swap) shieldOn(bh, true); // far arm: we see the inside, mostly hidden by the body
  if (orb && !swap) drawOrb(ctx, bh.x + 5, bh.y - 12, H, orb.color, t, orb.art, orb.q);

  // ---- robe skirt: an A-line that sways, open at the front over an under-robe
  const hem = -H * 0.05;
  const inner = cls === 'warlock' ? '#1e1426' : tint(chestCol, 0.3);
  // The skirt's top edge and the bodice's bottom edge both sit under the
  // sash, so the robe reads as one garment with no seam showing.
  const robeSkirt = (front) => {
    // in the air the skirt lifts and trails back a little over the tucked legs
    const sw = air ? -3.5 : moving ? swing * 5 : 0, top = hipY - 1 - 1.2 * (H / 62), hm = hem - (air ? H * 0.08 : 0);
    // each step flares the hem at both edges, front and back, so the trailing foot stays under it
    const fr = air ? -4.2 : Math.abs(sw) * 0.7, bk = air ? -1.75 : -Math.abs(sw) * 0.6;
    ctx.save(); ctx.translate(hunch * 0.6, 0); ctx.rotate(lean); // the bodice's own frame
    const outline = () => {
      ctx.beginPath();
      ctx.moveTo(-tw * 0.41, top);
      ctx.lineTo(tw * 0.4, top);
      ctx.quadraticCurveTo(tw * 0.62 + fr * 0.8, hipY + H * 0.2, tw * 0.74 + fr, hm);
      ctx.quadraticCurveTo(0, hm + 3.5, -tw * 0.78 + bk, hm);
      ctx.quadraticCurveTo(-tw * 0.6 + bk * 0.5, hipY + H * 0.2, -tw * 0.41, top);
      ctx.closePath();
    };
    const c = front ? chestCol : tint(chestCol, -0.2);
    outline();
    ctx.fillStyle = band(ctx, tw * 0.6, hipY, -tw * 0.7, hm, c, 0.16, -0.35); ctx.fill();
    if (front) {
      ctx.save(); ctx.clip();
      if (cls !== 'priest') { // the opening at the front shows the under-robe, trimmed on both edges (a priest's stole covers the front instead)
        ctx.beginPath(); ctx.moveTo(tw * 0.2, hipY - 2); ctx.lineTo(tw * 0.3, hipY - 2); ctx.lineTo(tw * 0.58 + sw * 1.1, hm + 2); ctx.lineTo(tw * 0.16 + sw * 0.8, hm + 2); ctx.closePath();
        ctx.fillStyle = band(ctx, tw * 0.5, hipY, tw * 0.2, hm, inner); ctx.fill();
        ctx.strokeStyle = trim; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(tw * 0.2, hipY); ctx.lineTo(tw * 0.16 + sw * 0.8, hm + 2); ctx.moveTo(tw * 0.3, hipY); ctx.lineTo(tw * 0.58 + sw * 1.1, hm + 2); ctx.stroke();
      }
      // folds
      ctx.strokeStyle = tintA(tint(c, -0.45), 0.55); ctx.lineWidth = 1;
      for (const k of [-0.5, -0.2, 0.05]) { ctx.beginPath(); ctx.moveTo(tw * k, hipY + 6); ctx.quadraticCurveTo(tw * (k + 0.05) + sw * 0.3, hipY + H * 0.2, tw * (k * 1.5) + sw * 0.8, hm - 2); ctx.stroke(); }
      // embroidered hm
      ctx.beginPath(); ctx.moveTo(-tw * 0.8 + bk, hm - 2.6); ctx.quadraticCurveTo(0, hm + 0.8, tw * 0.76 + fr, hm - 2.6);
      ctx.strokeStyle = trim; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.setLineDash([1.2, 2.4]); ctx.strokeStyle = tint(trim, -0.45); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
      if (cls === 'mage') for (const k of [-0.45, -0.1, 0.45]) emblem(ctx, 'star', tw * k + sw * 0.6, hm - H * 0.07, 1.6, tint(trim, 0.25));
      ctx.restore();
    }
    outline(); ink(ctx, front ? 1.3 : 1);
    ctx.restore();
  };
  const kSkirt = robe && kc && kc.p.skirt; // a painted robe hangs from the waist in one piece and swings with the stride
  if (robe && !kSkirt) robeSkirt(false);
  leg(1);
  if (kSkirt) { const r = (0.76 * tw / (H / 62) + KIT_THICK) / kwt, f = kitFit(kc, 'skirt', r, r); ctx.save(); ctx.translate(hunch * 0.6, 0); ctx.rotate(lean); kitDraw(ctx, kc, 'skirt', 0, Math.min(hipY - 1 - 1.2 * (H / 62), hem - 28.2 * kwt * f * (H / 62)), air ? 0.16 : moving ? -swing * 0.05 : 0, ks * f, false, kwt); ctx.restore(); } // (crouching, the hem stays on the ground and the waist sinks into the bodice)
  else if (robe) robeSkirt(true);

  // ---- torso: chest, waist and hips in one outline
  ctx.save();
  ctx.translate(hunch * 0.6, 0);
  ctx.rotate(lean);
  const torsoPath = () => {
    const f = 1, fx = tw * 0.465 * f, bx = -tw * 0.47 * f;
    ctx.beginPath();
    if (fem) { // narrower shoulders, the bust on the front, a waist drawn in above the hips
      const by = hipY - 1 + 0.8 * (H / 62), b = -tw * 0.45 * f;
      ctx.moveTo(b + tw * 0.03, shY + 4);
      ctx.quadraticCurveTo(-tw * 0.2, shY - 3.2, tw * 0.1, shY - 2.4);
      ctx.quadraticCurveTo(tw * 0.42 * f, shY - 1, tw * 0.46 * f, shY + th * 0.13);
      ctx.bezierCurveTo(tw * 0.48 * f, shY + th * 0.21, tw * 0.545 * f, shY + th * 0.31, tw * 0.52 * f, shY + th * 0.43);
      ctx.bezierCurveTo(tw * 0.5 * f, shY + th * 0.53, tw * 0.4, shY + th * 0.55, tw * 0.37, shY + th * 0.65);
      ctx.quadraticCurveTo(tw * 0.3, shY + th * 0.78, tw * 0.35, shY + th * 0.88);
      if (robe) { ctx.quadraticCurveTo(tw * 0.4, hipY - 3, tw * 0.4, by); ctx.lineTo(-tw * 0.41, by); }
      else { ctx.quadraticCurveTo(tw * 0.44, hipY - 1, tw * 0.45, hipY + 6); ctx.lineTo(-tw * 0.45, hipY + 6); }
      ctx.quadraticCurveTo(-tw * 0.44, shY + th * 0.9, -tw * 0.34, shY + th * 0.7);
      ctx.quadraticCurveTo(b - tw * 0.04, shY + th * 0.32, b + tw * 0.03, shY + 4);
      ctx.closePath();
      return;
    }
    ctx.moveTo(bx + tw * 0.03, shY + 4);
    ctx.quadraticCurveTo(-tw * 0.22, shY - 3.5, tw * 0.1, shY - 2.5);
    ctx.quadraticCurveTo(fx + tw * 0.03, shY - 0.5, fx, shY + th * 0.3);
    ctx.quadraticCurveTo(fx - tw * 0.03, shY + th * 0.64, tw * 0.37, shY + th * 0.84);
    if (robe) { // the bodice ends under the sash
      const by = hipY - 1 + 0.8 * (H / 62);
      ctx.quadraticCurveTo(tw * 0.4, hipY - 3, tw * 0.4, by);
      ctx.lineTo(-tw * 0.41, by);
    } else {
      ctx.quadraticCurveTo(tw * 0.43, hipY - 1, tw * 0.45, hipY + 6);
      ctx.lineTo(-tw * 0.45, hipY + 6);
    }
    ctx.quadraticCurveTo(-tw * 0.41, shY + th * 0.84, -tw * 0.39, shY + th * 0.66);
    ctx.quadraticCurveTo(bx - tw * 0.02, shY + th * 0.3, bx + tw * 0.03, shY + 4);
    ctx.closePath();
  };
  torsoPath();
  ctx.fillStyle = (plate ? metal : band)(ctx, tw * 0.5, shY, -tw * 0.5, hipY, chestCol);
  ctx.fill();
  ctx.save(); torsoPath(); ctx.clip();
  // shade down the back, light on the chest
  const sh = ctx.createLinearGradient(-tw * 0.5, 0, tw * 0.12, 0);
  sh.addColorStop(0, 'rgba(10,6,20,0.26)'); sh.addColorStop(1, 'rgba(10,6,20,0)');
  ctx.fillStyle = sh; ctx.fillRect(-tw, shY - 6, tw * 1.2, th + 14);
  const hl = ctx.createRadialGradient(tw * 0.3, shY + th * 0.25, 0, tw * 0.3, shY + th * 0.25, tw * 0.42);
  hl.addColorStop(0, 'rgba(255,248,230,0.2)'); hl.addColorStop(1, 'rgba(255,248,230,0)');
  ctx.fillStyle = hl; ctx.fillRect(-tw, shY - 6, tw * 2, th + 14);
  // a woman's chest piece is shaped over the bust: the swell catches the light, and the edge
  // under it is a seam on leather, a rolled edge on plate, a fold in cloth
  const bust = (kind) => {
    const x0 = tw * 0.57, y0 = shY + th * 0.49, cx = tw * 0.4, cy = shY + th * 0.62, x1 = tw * 0.12, y1 = shY + th * 0.47;
    const under = (dy) => { ctx.beginPath(); ctx.moveTo(x0, y0 + dy); ctx.quadraticCurveTo(cx, cy + dy, x1, y1 + dy); };
    // the shadow the bust casts on the ribs
    ctx.beginPath(); ctx.moveTo(x0 + 2, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.quadraticCurveTo(cx, cy + th * 0.16, x0 + 2, y0 + th * 0.13); ctx.closePath();
    ctx.fillStyle = 'rgba(14,8,24,0.17)'; ctx.fill();
    const hl = ctx.createRadialGradient(tw * 0.46, shY + th * 0.3, 0, tw * 0.44, shY + th * 0.34, tw * 0.3);
    hl.addColorStop(0, kind === 'plate' ? 'rgba(255,255,255,0.22)' : 'rgba(255,248,230,0.1)'); hl.addColorStop(1, 'rgba(255,248,230,0)');
    ctx.fillStyle = hl; ctx.beginPath(); ctx.ellipse(tw * 0.4, shY + th * 0.36, tw * 0.26, th * 0.18, 0.3, 0, TAU); ctx.fill();
    under(0); ctx.strokeStyle = tintA(tint(chestCol, -0.6), kind === 'plate' ? 0.8 : 0.6); ctx.lineWidth = kind === 'plate' ? 1.1 : 0.9; ctx.stroke();
    if (kind === 'plate') { under(1.3); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.8; ctx.stroke(); }
    if (kind === 'leather') { ctx.setLineDash([1.3, 1.5]); under(1.6); ctx.strokeStyle = tintA(tint(chestCol, 0.45), 0.75); ctx.lineWidth = 0.6; ctx.stroke(); ctx.setLineDash([]); }
  };
  // armor detail
  if (kc) { /* a painted cuirass or bodice goes over the trunk */ } else if (mail) {
    ctx.strokeStyle = tintA(tint(chestCol, -0.5), 0.55); ctx.lineWidth = 0.8;
    for (let y = shY + 2, row = 0; y < hipY + 6; y += 2.6, row++) {
      for (let x = -tw * 0.5 + (row % 2) * 1.6; x < tw * 0.55; x += 3.2) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0.1, Math.PI - 0.1); ctx.stroke(); }
    }
    // tabard down the front, bordered, with the class emblem
    const tb = L.tabard || accent;
    const tab = fem
      ? () => { ctx.beginPath(); ctx.moveTo(tw * 0.02, shY + th * 0.12); ctx.lineTo(tw * 0.5, shY + th * 0.1); ctx.bezierCurveTo(tw * 0.74, shY + th * 0.3, tw * 0.68, shY + th * 0.54, tw * 0.31, shY + th * 0.68); ctx.lineTo(tw * 0.36, hipY + 8); ctx.lineTo(tw * 0.02, hipY + 8); ctx.quadraticCurveTo(-tw * 0.04, shY + th * 0.6, tw * 0.02, shY + th * 0.12); ctx.closePath(); }
      : () => { ctx.beginPath(); ctx.moveTo(tw * 0.0, shY + th * 0.12); ctx.lineTo(tw * 0.42, shY + th * 0.1); ctx.lineTo(tw * 0.38, hipY + 8); ctx.lineTo(tw * 0.02, hipY + 8); ctx.closePath(); };
    tab(); ctx.fillStyle = band(ctx, tw * 0.42, shY, 0, hipY, tb); ctx.fill();
    ctx.save(); ctx.clip(); tab(); ctx.strokeStyle = trim; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
    tab(); ink(ctx, 0.8);
    if (fem) bust('mail');
    emblem(ctx, CLASS_EMBLEM[cls] || 'sun', tw * (fem ? 0.2 : 0.21), shY + th * (fem ? 0.8 : 0.42), tw * (fem ? 0.09 : 0.11), q >= 3 ? '#ffd86a' : tint(trim, 0.15));
  } else if (leather) {
    // a chest seam and a side seam, both stitched; a laced V collar
    ctx.strokeStyle = tintA(tint(chestCol, -0.5), 0.6); ctx.lineWidth = 0.9;
    if (fem) { // a fitted jerkin: the seam runs under the bust, and a boned seam down each side of the waist
      bust('leather');
      ctx.strokeStyle = tintA(tint(chestCol, -0.5), 0.6); ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-tw * 0.5, shY + th * 0.5); ctx.quadraticCurveTo(-tw * 0.2, shY + th * 0.54, tw * 0.1, shY + th * 0.47); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tw * 0.14, shY + th * 0.56); ctx.quadraticCurveTo(tw * 0.08, shY + th * 0.78, tw * 0.12, hipY); ctx.stroke();
      ctx.setLineDash([1.3, 1.5]); ctx.strokeStyle = tintA(tint(chestCol, 0.45), 0.75); ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(tw * 0.14 + 1.6, shY + th * 0.58); ctx.quadraticCurveTo(tw * 0.08 + 1.6, shY + th * 0.78, tw * 0.12 + 1.6, hipY); ctx.stroke();
      ctx.setLineDash([]);
    } else {
    ctx.beginPath(); ctx.moveTo(-tw * 0.5, shY + th * 0.48); ctx.quadraticCurveTo(tw * 0.05, shY + th * 0.56, tw * 0.55, shY + th * 0.42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tw * 0.05, shY + th * 0.52); ctx.quadraticCurveTo(tw * 0.1, shY + th * 0.75, tw * 0.02, hipY); ctx.stroke();
    ctx.setLineDash([1.3, 1.5]); ctx.strokeStyle = tintA(tint(chestCol, 0.45), 0.75); ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(-tw * 0.5, shY + th * 0.48 + 1.6); ctx.quadraticCurveTo(tw * 0.05, shY + th * 0.56 + 1.6, tw * 0.55, shY + th * 0.42 + 1.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tw * 0.05 + 1.6, shY + th * 0.52); ctx.quadraticCurveTo(tw * 0.1 + 1.6, shY + th * 0.75, tw * 0.02 + 1.6, hipY); ctx.stroke();
    ctx.setLineDash([]);
    }
    ctx.beginPath(); ctx.moveTo(tw * 0.02, shY - 1.5); ctx.lineTo(tw * 0.22, shY + th * 0.34); ctx.lineTo(tw * 0.42, shY - 0.5); ctx.closePath();
    ctx.fillStyle = tint(chestCol, -0.35); ctx.fill();
    ctx.strokeStyle = tint(chestCol, 0.25); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(tw * 0.02, shY - 1.5); ctx.lineTo(tw * 0.22, shY + th * 0.34); ctx.lineTo(tw * 0.42, shY - 0.5); ctx.stroke();
    ctx.strokeStyle = '#d8c8a0'; ctx.lineWidth = 0.6;
    for (const k of [0.1, 0.2]) { const y = shY + th * k, w = tw * (0.17 - k * 0.3); ctx.beginPath(); ctx.moveTo(tw * 0.22 - w, y - 1); ctx.lineTo(tw * 0.22 + w, y + 1); ctx.moveTo(tw * 0.22 + w, y - 1); ctx.lineTo(tw * 0.22 - w, y + 1); ctx.stroke(); }
    // straps across the chest: one for most, crossed for rogues
    ctx.lineCap = 'butt';
    const strap = (x0, y0, x1, y1) => {
      ctx.beginPath(); ctx.moveTo(x0, y0);
      if (fem) ctx.quadraticCurveTo((x0 + x1) / 2 + (x1 > x0 ? tw * 0.12 : -tw * 0.02), (y0 + y1) / 2 - th * 0.06, x1 > x0 ? tw * 0.34 : x1, y1); // over the bust and in to the waist
      else ctx.lineTo(x1, y1);
      ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke();
      ctx.strokeStyle = tint(chestCol, -0.4); ctx.lineWidth = 2.4; ctx.stroke();
    };
    strap(-tw * 0.35, shY + 1, tw * 0.48, hipY - 4);
    if (cls === 'rogue') { strap(tw * 0.4, shY + 1, -tw * 0.42, hipY - 4); circle(ctx, tw * 0.03, shY + th * 0.5, 1.6, '#c8b070'); }
    ctx.lineCap = 'round';
    if (q >= 3) for (const k of [0.2, 0.42, 0.64, 0.86]) { // studs along the strap
      const x0 = -tw * 0.35, y0 = shY + 1, y1 = hipY - 4, x1 = fem ? tw * 0.34 : tw * 0.48, mx = fem ? (x0 + tw * 0.48) / 2 + tw * 0.12 : (x0 + x1) / 2, my = (y0 + y1) / 2 - (fem ? th * 0.06 : 0), i = 1 - k;
      circle(ctx, i * i * x0 + 2 * i * k * mx + k * k * x1, i * i * y0 + 2 * i * k * my + k * k * y1, 0.75, tint(trim, 0.25));
    }
    if (q >= 4) gem(ctx, tw * 0.22, shY + th * 0.36, tw * 0.06, QUALITY[q].color, q >= 5); // a clasp at the collar
  } else if (plate) {
    // breastplate: a ridge down the middle catching the light, its lower edge, and lames over the belly
    if (fem) { // hammered to shape: a domed plate over the bust, its rolled edge meeting the backplate's
      bust('plate');
      ctx.strokeStyle = tintA(tint(chestCol, -0.6), 0.6); ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-tw * 0.55, shY + th * 0.6); ctx.quadraticCurveTo(-tw * 0.2, shY + th * 0.64, tw * 0.1, shY + th * 0.47); ctx.stroke();
    } else {
    ctx.beginPath(); ctx.moveTo(tw * 0.24, shY + 1); ctx.quadraticCurveTo(tw * 0.36, shY + th * 0.36, tw * 0.22, shY + th * 0.6);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tw * 0.27, shY + 1.5); ctx.quadraticCurveTo(tw * 0.39, shY + th * 0.36, tw * 0.25, shY + th * 0.6);
    ctx.strokeStyle = tintA(tint(chestCol, -0.6), 0.6); ctx.lineWidth = 0.9; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-tw * 0.55, shY + th * 0.62); ctx.quadraticCurveTo(tw * 0.1, shY + th * 0.74, tw * 0.6, shY + th * 0.6); ctx.stroke();
    }
    for (let k = 0; k < 2; k++) {
      const y = shY + th * ((fem ? 0.72 : 0.7) + k * 0.13);
      ctx.beginPath(); ctx.moveTo(-tw * 0.55, y); ctx.quadraticCurveTo(tw * 0.1, y + th * 0.08, tw * 0.6, y - 1); ctx.lineTo(tw * 0.6, y + th * 0.1); ctx.quadraticCurveTo(tw * 0.1, y + th * 0.18, -tw * 0.55, y + th * 0.1); ctx.closePath();
      ctx.fillStyle = tintA(tint(chestCol, -0.15 - k * 0.12), 0.6); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-tw * 0.55, y + 0.8); ctx.quadraticCurveTo(tw * 0.1, y + th * 0.08 + 0.8, tw * 0.6, y - 0.2);
      ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 0.8; ctx.stroke();
    }
    if (q >= 2) { ctx.beginPath(); ctx.moveTo(-tw * 0.32, shY - 1); ctx.quadraticCurveTo(tw * 0.05, shY + 1.8, tw * 0.44, shY + 0.4); ctx.strokeStyle = trim; ctx.lineWidth = 2.2; ctx.stroke(); }
    if (q >= 3) { // engraved scrolls on the breastplate and a gilded edge to the first lame
      ctx.strokeStyle = tintA(trim, 0.95); ctx.lineWidth = 0.9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-tw * 0.3, shY + th * 0.16); ctx.bezierCurveTo(-tw * 0.02, shY + th * 0.12, -tw * 0.02, shY + th * 0.44, -tw * 0.22, shY + th * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-tw * 0.34, shY + th * 0.5); ctx.quadraticCurveTo(-tw * 0.1, shY + th * 0.56, tw * 0.04, shY + th * 0.48); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-tw * 0.55, shY + th * 0.71); ctx.quadraticCurveTo(tw * 0.1, shY + th * 0.79, tw * 0.6, shY + th * 0.69); ctx.lineWidth = 1.3; ctx.stroke();
    }
    if (cls === 'paladin') emblem(ctx, 'sun', tw * 0.2, shY + th * 0.34, tw * (q >= 4 ? 0.15 : 0.13), q >= 3 ? '#ffd86a' : '#e8c860');
    else if (q >= 4) gem(ctx, tw * 0.2, shY + th * 0.32, tw * 0.075, QUALITY[q].color, true);
    else if (q >= 3) circle(ctx, tw * 0.2, shY + th * 0.3, tw * 0.06, tint(trim, 0.2));
  } else if (!robe) {
    // tunic: a V neck over a shirt, folds
    ctx.beginPath(); ctx.moveTo(tw * 0.05, shY - 1); ctx.lineTo(tw * 0.22, shY + th * 0.3); ctx.lineTo(tw * 0.38, shY + 0.5); ctx.closePath();
    ctx.fillStyle = tint(chestCol, 0.35); ctx.fill();
    ctx.strokeStyle = tintA(tint(chestCol, -0.45), 0.6); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tw * 0.05, shY - 1); ctx.lineTo(tw * 0.22, shY + th * 0.3); ctx.lineTo(tw * 0.38, shY + 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-tw * 0.15, shY + th * 0.45); ctx.quadraticCurveTo(-tw * 0.05, shY + th * 0.7, -tw * 0.2, hipY); ctx.stroke();
    if (fem) { // gathered under the bust
      bust('cloth');
      ctx.strokeStyle = tintA(tint(chestCol, -0.45), 0.5); ctx.lineWidth = 0.8;
      for (const k of [0.24, 0.36]) { ctx.beginPath(); ctx.moveTo(tw * k, shY + th * 0.62); ctx.quadraticCurveTo(tw * (k - 0.03), shY + th * 0.74, tw * (k - 0.02), shY + th * 0.86); ctx.stroke(); }
    }
  } else {
    // robe bodice: the V of the collar shows the under-robe, trimmed and embroidered
    ctx.beginPath(); ctx.moveTo(tw * 0.0, shY - 1.5); ctx.lineTo(tw * 0.24, shY + th * 0.62); ctx.lineTo(tw * 0.44, shY - 0.5); ctx.closePath();
    ctx.fillStyle = band(ctx, tw * 0.4, shY, tw * 0.1, shY + th * 0.6, inner); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tw * 0.0, shY - 1.5); ctx.lineTo(tw * 0.24, shY + th * 0.62); ctx.lineTo(tw * 0.44, shY - 0.5); ctx.stroke();
    ctx.fillStyle = tint(trim, 0.4);
    for (const k of [0.2, 0.4]) { circle(ctx, tw * (0.05 + k * 0.3), shY + th * k * 1.1, 0.7, tint(trim, 0.45)); circle(ctx, tw * (0.42 - k * 0.3), shY + th * k * 1.1, 0.7, tint(trim, 0.45)); }
    if (q >= 3) { // embroidery down the back panel and a brooch where the collar closes
      ctx.strokeStyle = tintA(trim, 0.85); ctx.lineWidth = 0.8;
      for (const k of [0.3, 0.5, 0.7]) { const y = shY + th * k; ctx.beginPath(); ctx.moveTo(-tw * 0.3, y - 1.4); ctx.lineTo(-tw * 0.22, y); ctx.lineTo(-tw * 0.3, y + 1.4); ctx.lineTo(-tw * 0.38, y); ctx.closePath(); ctx.stroke(); }
    }
    if (fem) bust('cloth');
    if (q >= 4) gem(ctx, tw * 0.24, shY + th * 0.64, tw * 0.07, cls === 'warlock' ? '#8aff6a' : QUALITY[q].color, true);
  }
  ctx.restore();
  torsoPath();
  rim(ctx, torsoPath, tw * 0.55, shY - 4, -tw * 0.5, hipY + 6, 1.4);
  ink(ctx, 1.4);

  // ---- below the belt: plate faulds, a mail skirt with the tabard's tail,
  // leather flaps, or a tunic's hem
  const sway = moving ? swing * 3 : 0;
  if (kc) { /* the painting has its own faulds, flaps and hem */ } else if (plate) {
    for (let k = 1; k >= 0; k--) {
      const y = hipY + 2 + k * H * 0.032;
      const lame = () => { ctx.beginPath(); ctx.moveTo(-tw * 0.47, y); ctx.lineTo(tw * 0.47, y - 1); ctx.quadraticCurveTo(tw * 0.5 + sway * 0.4, y + H * 0.04, tw * 0.3 + sway * 0.4, y + H * 0.045); ctx.lineTo(-tw * 0.4, y + H * 0.045); ctx.quadraticCurveTo(-tw * 0.5, y + H * 0.03, -tw * 0.47, y); ctx.closePath(); };
      lame(); ctx.fillStyle = metal(ctx, tw * 0.4, y, -tw * 0.4, y + H * 0.045, tint(chestCol, -0.08 * k)); ctx.fill(); ink(ctx, 1);
      if (q >= 2 && k === 1) { ctx.beginPath(); ctx.moveTo(-tw * 0.4, y + H * 0.04); ctx.lineTo(tw * 0.3 + sway * 0.4, y + H * 0.04); ctx.strokeStyle = trim; ctx.lineWidth = 1.4; ctx.stroke(); }
    }
  } else if (mail) {
    const skirt = () => { ctx.beginPath(); ctx.moveTo(-tw * 0.46, hipY + 2); ctx.lineTo(tw * 0.46, hipY + 1); ctx.lineTo(tw * 0.5 + sway, hipY + H * 0.075); ctx.lineTo(-tw * 0.5 + sway * 0.5, hipY + H * 0.075); ctx.closePath(); };
    skirt(); ctx.fillStyle = metal(ctx, tw * 0.4, hipY, -tw * 0.4, hipY + H * 0.08, tint(chestCol, -0.05)); ctx.fill();
    ctx.save(); ctx.clip(); ctx.strokeStyle = tintA(tint(chestCol, -0.5), 0.5); ctx.lineWidth = 0.8;
    for (let y = hipY + 3, row = 0; y < hipY + H * 0.08; y += 2.6, row++) for (let x = -tw * 0.5 + (row % 2) * 1.6; x < tw * 0.55; x += 3.2) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0.1, Math.PI - 0.1); ctx.stroke(); }
    ctx.restore(); skirt(); ink(ctx, 0.9);
    const tb = L.tabard || accent;
    ctx.beginPath(); ctx.moveTo(tw * 0.02, hipY + 2); ctx.lineTo(tw * 0.38, hipY + 2); ctx.lineTo(tw * 0.36 + sway * 1.4, hipY + H * 0.15); ctx.lineTo(tw * 0.2 + sway * 1.4, hipY + H * 0.13); ctx.lineTo(tw * 0.04 + sway * 1.4, hipY + H * 0.15); ctx.closePath();
    ctx.fillStyle = band(ctx, tw * 0.38, hipY, 0, hipY + H * 0.15, tint(tb, -0.08)); ctx.fill(); ink(ctx, 0.9);
  } else if (leather) {
    for (const k of [-1, 1]) {
      const x0 = k < 0 ? -tw * 0.44 : -tw * 0.02, x1 = k < 0 ? -tw * 0.04 : tw * 0.44, s = k > 0 ? sway : sway * 0.4;
      const flap = () => { ctx.beginPath(); ctx.moveTo(x0, hipY + 2); ctx.lineTo(x1, hipY + 2); ctx.lineTo(x1 + s - 1, hipY + H * 0.085); ctx.quadraticCurveTo((x0 + x1) / 2 + s, hipY + H * 0.1, x0 + s + 1, hipY + H * 0.085); ctx.closePath(); };
      flap(); ctx.fillStyle = band(ctx, x1, hipY, x0, hipY + H * 0.09, tint(chestCol, k < 0 ? -0.22 : -0.06)); ctx.fill(); ink(ctx, 0.9);
      ctx.save(); flap(); ctx.clip(); ctx.setLineDash([1.2, 1.4]); ctx.strokeStyle = tintA(tint(chestCol, 0.45), 0.7); ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(x0 + s + 1.5, hipY + H * 0.075); ctx.quadraticCurveTo((x0 + x1) / 2 + s, hipY + H * 0.088, x1 + s - 1.5, hipY + H * 0.075); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
    }
  } else if (!robe) {
    const hemT = () => { ctx.beginPath(); ctx.moveTo(-tw * 0.45, hipY + 2); ctx.lineTo(tw * 0.45, hipY + 2); ctx.lineTo(tw * 0.5 + sway, hipY + H * 0.06); ctx.quadraticCurveTo(0, hipY + H * 0.075, -tw * 0.5 + sway * 0.5, hipY + H * 0.06); ctx.closePath(); };
    hemT(); ctx.fillStyle = band(ctx, tw * 0.4, hipY, -tw * 0.4, hipY + H * 0.07, tint(chestCol, -0.06)); ctx.fill(); ink(ctx, 0.9);
  }

  // ---- belt with a buckle and a pouch, or a robe's sash with hanging ends
  const beltY = hipY - 1, u = H / 62;
  if (kc) { /* and its own belt or sash */ } else if (robe) {
    // a cloth sash, bowed a little with the waist, knotted at the front with two hanging ends
    const sc = accent, bw = 2.6 * u;
    const sash = () => { ctx.beginPath(); ctx.moveTo(-tw * 0.43, beltY - bw); ctx.quadraticCurveTo(0, beltY - bw + 1.2 * u, tw * 0.43, beltY - bw - 0.4 * u); ctx.lineTo(tw * 0.44, beltY + bw - 0.4 * u); ctx.quadraticCurveTo(0, beltY + bw + 1.2 * u, -tw * 0.44, beltY + bw); ctx.closePath(); };
    sash(); ctx.fillStyle = band(ctx, 0, beltY - bw, 0, beltY + bw, sc); ctx.fill();
    ctx.save(); ctx.clip(); ctx.strokeStyle = tintA(tint(sc, -0.5), 0.5); ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(-tw * 0.45, beltY + 0.3 * u); ctx.quadraticCurveTo(0, beltY + 1.4 * u, tw * 0.45, beltY - 0.2 * u); ctx.stroke(); ctx.restore();
    sash(); ink(ctx, 0.9);
    const kx = tw * 0.3;
    if (cls !== 'priest') for (const k of [0, 1]) { // the knot's two ends (a priest's stole hangs there instead)
      const x = kx, l = H * (0.12 + k * 0.035), s = sway * (1 + k * 0.5), w = 2.6 * u, o = k * 1.8 * u;
      ctx.beginPath(); ctx.moveTo(x - w * 0.5 + o, beltY + 1); ctx.quadraticCurveTo(x + s * 0.4 + o, beltY + l * 0.5, x + s + o * 1.4, beltY + l); ctx.lineTo(x + s + o * 1.4 + w, beltY + l - 0.5 * u); ctx.quadraticCurveTo(x + s * 0.4 + o + w, beltY + l * 0.5, x + w * 0.5 + o, beltY + 1); ctx.closePath();
      ctx.fillStyle = band(ctx, x, beltY, x + w, beltY + l, tint(sc, k ? -0.18 : 0)); ctx.fill(); ink(ctx, 0.8);
      ctx.beginPath(); ctx.moveTo(x + s + o * 1.4 + 0.3, beltY + l - 1.6 * u); ctx.lineTo(x + s + o * 1.4 + w - 0.2, beltY + l - 2 * u); ctx.strokeStyle = trim; ctx.lineWidth = 1.2 * u; ctx.stroke();
    }
    if (cls !== 'priest') blob(ctx, kx + 1.2 * u, beltY, 2.2 * u, 2 * u, tint(sc, 0.1));
    if (cls === 'priest') {
      // a white stole from the neck, down over the sash onto the skirt: gold
      // edging, a gold band and a fringe at its end, a sun embroidered above it
      const end = hipY + H * 0.17, sx = sway * 1.2, white = '#f2ead2', gold = q >= 3 ? tint(trim, 0.1) : '#d8b450';
      const stole = () => {
        ctx.beginPath();
        ctx.moveTo(tw * 0.1, shY - 1.5);
        ctx.quadraticCurveTo(tw * 0.28, shY + th * 0.45, tw * 0.19, hipY + 1);
        ctx.quadraticCurveTo(tw * 0.17 + sx * 0.3, hipY + H * 0.09, tw * 0.15 + sx, end);
        ctx.lineTo(tw * 0.4 + sx, end - 0.6 * u);
        ctx.quadraticCurveTo(tw * 0.39 + sx * 0.3, hipY + H * 0.09, tw * 0.37, hipY + 1);
        ctx.quadraticCurveTo(tw * 0.47, shY + th * 0.4, tw * 0.32, shY - 1);
        ctx.closePath();
      };
      stole(); ctx.fillStyle = band(ctx, tw * 0.45, shY, tw * 0.15, end, white, 0.12, -0.3); ctx.fill();
      ctx.save(); ctx.clip();
      stole(); ctx.strokeStyle = gold; ctx.lineWidth = 2 * u; ctx.stroke();
      ctx.fillStyle = 'rgba(40,20,10,0.16)'; ctx.fillRect(tw * 0.1, beltY + 2.4 * u, tw * 0.4, 1.4 * u); // it lifts over the sash
      ctx.beginPath(); ctx.moveTo(tw * 0.1 + sx, end - 3.4 * u); ctx.lineTo(tw * 0.5 + sx, end - 4 * u); ctx.lineTo(tw * 0.5 + sx, end - 2.4 * u); ctx.lineTo(tw * 0.1 + sx, end - 1.8 * u); ctx.closePath();
      ctx.fillStyle = gold; ctx.fill();
      ctx.restore();
      stole(); ink(ctx, 0.9);
      emblem(ctx, 'sun', tw * 0.275 + sx * 0.8, end - H * 0.075, 2.4 * u, '#f0cc58');
      ctx.strokeStyle = gold; ctx.lineWidth = 0.6;
      for (let i = 0; i <= 4; i++) { const k = i / 4, x = tw * (0.17 + k * 0.21) + sx, y = end - k * 0.6 * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sx * 0.15, y + 1.8 * u); ctx.stroke(); }
    }
  } else {
    const bc = plate ? tint(chestCol, -0.35) : '#4a3220', bw = 2.2 * u;
    const belt = () => { ctx.beginPath(); ctx.moveTo(-tw * 0.44, beltY - bw); ctx.quadraticCurveTo(0, beltY - bw + 1 * u, tw * 0.44, beltY - bw - 0.4 * u); ctx.lineTo(tw * 0.45, beltY + bw - 0.4 * u); ctx.quadraticCurveTo(0, beltY + bw + 1 * u, -tw * 0.45, beltY + bw); ctx.closePath(); };
    belt(); ctx.fillStyle = band(ctx, 0, beltY - bw, 0, beltY + bw, bc); ctx.fill();
    ctx.save(); ctx.clip(); ctx.setLineDash([1, 1.4]); ctx.strokeStyle = tintA(tint(bc, 0.5), 0.6); ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(-tw * 0.45, beltY - bw + 0.9 * u); ctx.quadraticCurveTo(0, beltY - bw + 1.9 * u, tw * 0.45, beltY - bw + 0.5 * u); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
    belt(); ink(ctx, 0.9);
    // pouch on the back hip
    const pc = '#6a4424';
    ctx.beginPath(); ctx.moveTo(-tw * 0.36, beltY - 1); ctx.lineTo(-tw * 0.12, beltY - 1); ctx.lineTo(-tw * 0.13, beltY + H * 0.05); ctx.quadraticCurveTo(-tw * 0.24, beltY + H * 0.065, -tw * 0.35, beltY + H * 0.05); ctx.closePath();
    ctx.fillStyle = band(ctx, -tw * 0.12, beltY, -tw * 0.36, beltY + H * 0.06, pc); ctx.fill(); ink(ctx, 0.8);
    ctx.beginPath(); ctx.moveTo(-tw * 0.37, beltY - 1.5); ctx.lineTo(-tw * 0.11, beltY - 1.5); ctx.lineTo(-tw * 0.15, beltY + H * 0.025); ctx.lineTo(-tw * 0.33, beltY + H * 0.025); ctx.closePath();
    ctx.fillStyle = tint(pc, 0.12); ctx.fill(); ink(ctx, 0.7);
    circle(ctx, -tw * 0.24, beltY + H * 0.022, 0.7 * u, '#c8a860');
    // buckle
    const buck = q >= 2 ? trim : '#d8b860', bx = tw * 0.2, bs = 4.4 * u;
    ctx.beginPath(); ctx.rect(bx, beltY - bs * 0.6, bs, bs * 1.2); ctx.fillStyle = metal(ctx, bx, beltY - bs * 0.6, bx + bs, beltY + bs * 0.6, buck); ctx.fill(); ink(ctx, 0.8);
    ctx.beginPath(); ctx.rect(bx + bs * 0.28, beltY - bs * 0.28, bs * 0.44, bs * 0.56); ctx.fillStyle = bc; ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx + bs * 0.5, beltY - bs * 0.28); ctx.lineTo(bx + bs * 0.5, beltY + bs * 0.28); ctx.strokeStyle = tint(buck, 0.3); ctx.lineWidth = 0.6; ctx.stroke();
  }
  if (L.glint >= 3 && !kc) circle(ctx, robe ? (cls === 'priest' ? -tw * 0.12 : tw * 0.3 + 1.2 * u) : tw * 0.2 + 2.2 * u, beltY, 1.2 * u, QUALITY[L.glint].color);
  if (L.fur) { ctx.fillStyle = tint(skin, -0.08); for (let i = 0; i < 6; i++) ctx.fillRect(-tw / 2 + i * tw / 6, hipY + 2, 3, 6); }
  ctx.restore();

  // ---- head and neck, with the shadow the head casts at the collar
  const hp = heroHeadPos(L);
  const hr = hp.r;
  const hx0 = hunch + H * 0.02 + (lean - twoLean) * H * 0.3, hy0 = hp.y + bob + (L.hunch ? H * 0.03 : 0);
  const hx = hunch * 0.6 + (hx0 - hunch * 0.6) * twoCos - hy0 * twoSin, hy = (hx0 - hunch * 0.6) * twoSin + hy0 * twoCos; // carried round with the trunk, held upright
  twoRot(); { const hx = hx0, hy = hy0; // the neck and what lies about it, in the turned trunk's frame
  if (cls === 'mage' && !P.dead && !kc) { // a tall collar standing behind the head
    ctx.beginPath(); ctx.moveTo(hunch * 0.6 - tw * 0.32, shY + 2); ctx.quadraticCurveTo(hunch * 0.6 - tw * 0.5, shY - H * 0.12, hunch * 0.6 - tw * 0.18, shY - H * 0.15); ctx.quadraticCurveTo(hunch * 0.6 - tw * 0.1, shY - H * 0.06, hunch * 0.6 + tw * 0.05, shY + 1); ctx.closePath();
    ctx.fillStyle = band(ctx, 0, shY - H * 0.15, 0, shY, accent); ctx.fill(); ctx.strokeStyle = trim; ctx.lineWidth = 1.4; ctx.stroke(); ink(ctx, 1);
  }
  seg(ctx, hunch * 0.6 + tw * 0.04, shY + 2, hx - hr * 0.1, hy + hr * 0.6, H * (fem ? 0.062 : 0.075), H * (fem ? 0.058 : 0.07), tint(skin, -0.12));
  const ao = ctx.createRadialGradient(hx - hr * 0.1, shY + 1, 0, hx - hr * 0.1, shY + 1, tw * 0.45);
  ao.addColorStop(0, 'rgba(10,6,20,0.28)'); ao.addColorStop(1, 'rgba(10,6,20,0)');
  ctx.fillStyle = ao; ctx.beginPath(); ctx.ellipse(hx - hr * 0.1, shY + 2, tw * 0.45, H * 0.04, 0, 0, TAU); ctx.fill();
  if (scarf && !P.dead) { // the scarf wound at the neck
    ctx.beginPath(); ctx.ellipse(hunch * 0.6 + tw * 0.04, shY - 0.5, tw * 0.3, H * 0.035, -0.05, 0, TAU);
    ctx.fillStyle = band(ctx, 0, shY - 3, 0, shY + 3, scarf); ctx.fill(); ink(ctx, 0.9);
  }
  } twoEnd();
  if (kc) { // the painted cuirass, its collar over the neck; the shoulder itself shows in a sleeveless one's arm hole
    ctx.save(); ctx.translate(hunch * 0.6, 0); ctx.rotate(lean);
    ctx.beginPath(); ctx.arc(tw * 0.05 + kArmX, shY + 3 + kArmY, H * 0.06, 0, TAU); ctx.fillStyle = kc.b && kc.b.uarm ? skin : chestCol; ctx.fill();
    const kroom = (0.47 * tw / (H / 62) + KIT_THICK) / kwt; // the drawn trunk reaches 0.47 tw before and behind the shoulder line
    // Narrow the rib cage without pulling the belt up away from the hips.
    const fit = kitFit(kc, 'torso', kroom, kroom);
    ctx.translate(0, shY); ctx.scale(Math.min(.91, fit), Math.min(1, fit / .88));
    kitDraw(ctx, kc, 'torso', 0, 0, 0, ks, false, kwt); ctx.restore();
  }
  drawHeroHead(ctx, L, hx, hy, hr, P);
  // collar / mantle over the neck joint
  twoRot();
  if ((plate || mail) && !kc) {
    ctx.beginPath(); ctx.ellipse(hunch * 0.6 + tw * 0.05, shY + 1, tw * 0.3, H * 0.03, 0, 0, TAU);
    ctx.fillStyle = metal(ctx, 0, shY - 3, 0, shY + 4, chestCol); ctx.fill(); ink(ctx, 1);
    if (q >= 2) { ctx.beginPath(); ctx.ellipse(hunch * 0.6 + tw * 0.05, shY + 1, tw * 0.3, H * 0.03, 0, 0.1, Math.PI - 0.1); ctx.strokeStyle = trim; ctx.lineWidth = 1.2; ctx.stroke(); }
  }
  if (cls === 'hunter' && !P.dead) { // the quiver's strap
    ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(hunch * 0.6 + tw * 0.32, shY + 1); ctx.lineTo(hunch * 0.6 - tw * 0.3, hipY - 3);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.stroke(); ctx.strokeStyle = '#6a4220'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.lineCap = 'round';
  }
  twoEnd();
  // a long beard hangs over the drawn collar and the quiver's strap
  if (FH_LONG[L.fhair] && !P.dead && (((plate || mail) && !kc) || cls === 'hunter')) {
    ctx.save(); ctx.beginPath(); ctx.rect(hx - H, shY + 1 - H * 0.03, 2 * H, H); ctx.clip();
    ctx.translate(hx, hy); drawFacialHair(ctx, L, hr, P, L.fhair, true); ctx.restore();
  }

  // the cape folds over the back of the shoulders and ties at the collar
  if (L.cape && !P.dead) {
    twoRot();
    const cx = hunch * 0.6;
    ctx.beginPath();
    ctx.moveTo(cx - tw * 0.52, shY + 7);
    ctx.quadraticCurveTo(cx - tw * 0.52, shY - 3.5, cx - tw * 0.12, shY - 3);
    ctx.quadraticCurveTo(cx + tw * 0.02, shY - 1, cx - tw * 0.06, shY + 2.5);
    ctx.quadraticCurveTo(cx - tw * 0.3, shY + 1.5, cx - tw * 0.52, shY + 7);
    ctx.closePath();
    ctx.fillStyle = band(ctx, cx, shY - 3, cx - tw * 0.5, shY + 7, tint(L.cape, 0.08), 0.2, -0.3);
    ctx.fill(); ink(ctx, 0.9);
    ctx.strokeStyle = tint(L.cape, -0.35); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx - tw * 0.08, shY + 1); ctx.quadraticCurveTo(cx + tw * 0.08, shY + 3.5, cx + tw * 0.2, shY + 4.5); ctx.stroke();
    twoEnd();
  }

  // ---- shield, front arm, weapon, shoulder piece
  const fh = arm(true);
  if (g.weapon && !swap) drawWeapon(ctx, g.weapon, fh, H, P, false);
  // a two-handed grip: the off hand's fist closes round the haft below the weapon hand, drawn over the
  // haft as the weapon hand is (its arm stays behind the body); it fades in as the hand reaches the grip
  if (bh.grip > 0) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * bh.grip; hand(bh, false); ctx.globalAlpha = ga; }
  hand(fh, P.cast && wpnArm(true) && !g.weapon);
  shoulder(true, fh);
  // the beard hangs in front of the near pauldron, which rises to the chin in the side view: drawn again
  // over it from the mouth down (under a helmet, from below the jaw, so a cheek guard keeps its place)
  if (FH_JAW[L.fhair] && !P.dead) {
    const capped = !!(L.helm || L.hood || L.hat || (kit && kit.head));
    ctx.save(); ctx.beginPath(); ctx.rect(hx - H, hy + hr * (capped ? 0.85 : 0.4), 2 * H, H); ctx.clip();
    ctx.translate(hx, hy); drawFacialHair(ctx, L, hr, P, L.fhair, capped); if (L.tusks) drawTusks(ctx, L, hr, !!L.fem); ctx.restore(); // the tusks come up through it
  }
  if (swap && shield) shieldOn(fh, false); // near arm: the shield's face, over the whole arm and its pauldron
  if (swap && orb) drawOrb(ctx, fh.x + 5, fh.y - 12, H, orb.color, t, orb.art, orb.q);
  if (P.cast && !P.fade) {
    const c = P.castColor || '#ffffff';
    const gr = ctx.createRadialGradient(fh.x, fh.y, 0, fh.x, fh.y, H * 0.24);
    gr.addColorStop(0, tintA(c, 0.95)); gr.addColorStop(0.4, tintA(c, 0.45)); gr.addColorStop(1, tintA(c, 0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(fh.x, fh.y, H * 0.24, 0, TAU); ctx.fill();
  }
  if (q >= 5 && !P.dead) { // legendary armour glints
    for (let i = 0; i < 2; i++) { const k = (t * 0.33 + i * 0.5) % 1; sparkle(ctx, hunch + tw * (i ? -0.3 : 0.42), shY + th * (i ? 0.75 : 0.1) - k * 3, 1.1, QUALITY[5].color, Math.sin(k * Math.PI) * 0.9); }
  }
  ctx.restore();
}

// What better headgear adds, in the side view and from behind (back: both
// sides show). A helm gets a plume from rare up, and horns, wings or long
// feathers on epic and legendary pieces, with a stone on the brow.
const HELM_PLUME = { warrior: '#c8322a', paladin: '#f2e8cc', hunter: '#4e8a3a', shaman: '#3a7ad0' };
function drawHelmCrest(ctx, L, r, R, q, back, sx) {
  const cls = L.cls, trim = TRIM[q], big = q >= 5 ? 1.18 : 1;
  const pc = L.plume || (q >= 3 ? HELM_PLUME[cls] || QUALITY[q].color : null);
  if (q >= 4) {
    const kind = cls === 'paladin' ? 'wing' : cls === 'hunter' ? 'feather' : 'horn';
    const one = (s) => {
      ctx.save();
      if (back) { ctx.translate(s * R * 0.8, -r * 0.34); ctx.scale(s, 1); } else { ctx.translate(-r * 0.12, -r * 0.42); ctx.scale(-1, 1); ctx.rotate(-0.3); }
      if (kind === 'horn') {
        ctx.beginPath(); ctx.moveTo(-r * 0.14, r * 0.24); ctx.quadraticCurveTo(r * 0.95 * big, r * 0.22, r * 0.78 * big, -r * 1.3 * big); ctx.quadraticCurveTo(r * 0.32, -r * 0.45, -r * 0.14, -r * 0.26); ctx.closePath();
        ctx.fillStyle = band(ctx, r * 0.8, -r * 1.2, 0, r * 0.2, '#e8dcc0', 0.2, -0.4); ctx.fill(); ink(ctx, 0.95);
        ctx.strokeStyle = tintA('#6a5a40', 0.6); ctx.lineWidth = 0.6;
        for (const k of [0.35, 0.6]) { ctx.beginPath(); ctx.moveTo(r * (0.2 + k * 0.5), -r * (0.3 + k * 0.5)); ctx.lineTo(r * (0.5 + k * 0.42), -r * (0.02 + k * 0.6)); ctx.stroke(); }
        blob(ctx, -r * 0.02, 0, r * 0.2, r * 0.3, trim);
      } else {
        const n = kind === 'wing' ? 3 : 2, len = r * (kind === 'wing' ? 1.45 : 1.75) * big, w = r * (kind === 'wing' ? 0.25 : 0.19);
        for (let i = n - 1; i >= 0; i--) {
          ctx.save(); ctx.rotate(-0.2 - i * (kind === 'wing' ? 0.42 : 0.5));
          const l = len * (1 - i * 0.18);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(l * 0.5, -w * 1.2, l, 0); ctx.quadraticCurveTo(l * 0.5, w * 1.2, 0, 0);
          const col = kind === 'wing' ? (q >= 5 ? '#ffe9a8' : '#f4efe0') : i ? '#e9e2d0' : HELM_PLUME.hunter;
          ctx.fillStyle = band(ctx, l * 0.5, -w, l * 0.5, w, col, 0.15, -0.3); ctx.fill(); ink(ctx, 0.8);
          ctx.beginPath(); ctx.moveTo(l * 0.08, 0); ctx.lineTo(l * 0.9, 0); ctx.strokeStyle = tintA(tint(col, -0.5), 0.6); ctx.lineWidth = 0.5; ctx.stroke();
          ctx.restore();
        }
        blob(ctx, 0, 0, r * 0.2, r * 0.2, trim);
      }
      ctx.restore();
    };
    if (back) { one(-1); one(1); } else one(0);
  }
  if (pc) {
    const k = q >= 5 ? 1.3 : q >= 4 ? 1.15 : 1;
    if (back) { // the plume falls down the back of the helm
      const fall = () => { ctx.beginPath(); ctx.moveTo(0, -R * 1.36 * k); ctx.bezierCurveTo(r * 0.62, -R * 1.2, r * 0.55, -r * 0.05, sx * 2.2, r * 0.82 * k); ctx.bezierCurveTo(-r * 0.55, -r * 0.05, -r * 0.62, -R * 1.2, 0, -R * 1.36 * k); ctx.closePath(); };
      fall(); ctx.fillStyle = band(ctx, r * 0.4, -R * 1.3, -r * 0.4, r * 0.8, pc); ctx.fill();
      ctx.strokeStyle = tintA(tint(pc, -0.5), 0.5); ctx.lineWidth = 0.7;
      for (const d of [-0.18, 0.18]) { ctx.beginPath(); ctx.moveTo(r * d * 0.5, -R * 1.15); ctx.quadraticCurveTo(r * d * 1.4, -r * 0.2, sx * 1.6 + r * d * 0.4, r * 0.5 * k); ctx.stroke(); }
      fall(); ink(ctx);
      blob(ctx, 0, -R * 1.02, r * 0.2, r * 0.14, trim);
    } else {
      ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 1.05); ctx.quadraticCurveTo(-r * 0.9 * k, -r * 1.7 * k, -r * 1.6 * k, -r * 0.9); ctx.quadraticCurveTo(-r * 0.9 * k, -r * 1.15, -r * 0.2, -r * 0.85); ctx.closePath();
      ctx.fillStyle = band(ctx, 0, -r * 1.6, -r, -r * 0.8, pc); ctx.fill(); ink(ctx);
      ctx.strokeStyle = tintA(tint(pc, -0.5), 0.5); ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(-r * 0.25, -r * 1.02); ctx.quadraticCurveTo(-r * 0.9 * k, -r * 1.45 * k, -r * 1.45 * k, -r * 0.95); ctx.stroke();
      if (q >= 3) blob(ctx, -r * 0.14, -r * 1.02, r * 0.17, r * 0.12, trim);
    }
  }
  if (q >= 4 && !back) gem(ctx, r * 0.6, -r * 0.14, r * 0.14, QUALITY[q].color, q >= 5);
}

// A feather tucked into a leather cap.
function drawCapFeather(ctx, L, r, back) {
  const col = (L.cls && CLASS_ACCENT[L.cls]) || '#b8402e';
  ctx.save();
  if (back) { ctx.translate(r * 0.7, -r * 0.4); ctx.rotate(-0.95); } else { ctx.translate(-r * 0.25, -r * 0.2); ctx.scale(-1, 1); ctx.rotate(-0.75); }
  const l = r * 1.7, w = r * 0.2;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(l * 0.5, -w * 1.3, l, -w * 0.2); ctx.quadraticCurveTo(l * 0.5, w * 1.1, 0, 0);
  ctx.fillStyle = band(ctx, l * 0.5, -w, l * 0.5, w, tint(col, 0.25), 0.2, -0.3); ctx.fill(); ink(ctx, 0.8);
  ctx.beginPath(); ctx.moveTo(l * 0.06, 0); ctx.quadraticCurveTo(l * 0.5, -w * 0.2, l * 0.92, -w * 0.15); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.5; ctx.stroke();
  ctx.restore();
}

// What the finest hoods add: a priest's halo, a necromancer's horns, a circlet with a stone for the rest.
function drawHoodOrnament(ctx, L, r, q, back) {
  const cls = L.cls, trim = TRIM[q];
  if (cls === 'priest') {
    ctx.save(); ctx.shadowColor = '#ffe9a0'; ctx.shadowBlur = q >= 5 ? 9 : 5;
    ctx.beginPath(); ctx.ellipse(0, -r * 1.62, r * 0.95, r * 0.24, 0, 0, TAU); ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = r * 0.14; ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(0, -r * 1.62, r * 0.95, r * 0.24, 0, 0, TAU); ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = r * 0.06; ctx.stroke();
    return;
  }
  if (cls === 'warlock') {
    const horn = (s) => {
      ctx.save(); if (back) { ctx.translate(s * r * 0.95, -r * 0.75); ctx.scale(s, 1); } else { ctx.translate(r * 0.15, -r * 1.05); ctx.rotate(-0.5); }
      ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.2); ctx.quadraticCurveTo(r * 0.75, r * 0.1, r * 0.62, -r * 1.05); ctx.quadraticCurveTo(r * 0.22, -r * 0.35, -r * 0.2, -r * 0.18); ctx.closePath();
      ctx.fillStyle = band(ctx, r * 0.6, -r, 0, r * 0.2, '#4a3a52', 0.3, -0.4); ctx.fill(); ink(ctx, 0.9);
      ctx.restore();
    };
    if (back) { horn(-1); horn(1); } else horn(0);
    return;
  }
  if (back) return;
  // a circlet over the brow of the hood with a stone at the front
  ctx.beginPath(); ctx.moveTo(-r * 1.1, -r * 0.5); ctx.quadraticCurveTo(-r * 0.1, -r * 0.92, r * 0.92, -r * 0.55); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke(); ctx.strokeStyle = trim; ctx.lineWidth = 1.5; ctx.stroke();
  gem(ctx, r * 0.84, -r * 0.6, r * 0.17, QUALITY[q].color, true);
}

// A long or big ear on the side of the head, in front of the hair: an elf's
// sweeps up and back to a fine point, a troll's reaches straight back, a
// gnome's is broad and round. The base sits where a human ear would.
function drawHeroEar(ctx, L, r, race, skin) {
  const sh = race === 'troll' ? { tx: -1.22, ty: -0.4, up: -0.14, lo: 0.14, w: 1 }
    : L.ears === 'big' ? { tx: -0.86, ty: -0.5, up: -0.5, lo: 0.32, w: 1.6 }
    : { tx: -0.98, ty: -0.88, up: -0.36, lo: -0.04, w: 1 };
  const bx = -0.06 * r; // the ear's root, a little behind the cheek
  const path = (k) => { // k < 1 traces the inner fold, nearer the root
    const tx = bx + (sh.tx * r - bx) * k, ty = sh.ty * r * k, top = -0.02 * r + (1 - k) * 0.12 * r, bot = (0.4 - 0.1 * (1 - k)) * r;
    ctx.beginPath();
    ctx.moveTo(bx + 0.06 * r, top);
    ctx.quadraticCurveTo(bx + sh.tx * r * 0.3 * k, (sh.up - 0.05 * sh.w) * r * k + (1 - k) * 0.1 * r, tx, ty);
    ctx.quadraticCurveTo(bx + sh.tx * r * 0.55 * k, (sh.lo + 0.12 * sh.w) * r, bx - 0.12 * r, bot);
    ctx.quadraticCurveTo(bx + 0.12 * r, bot - 0.04 * r, bx + 0.06 * r, top);
    ctx.closePath();
  };
  path(1);
  const col = tint(skin, -0.03);
  ctx.fillStyle = band(ctx, bx, sh.ty * r, bx + sh.tx * r * 0.6, r * 0.4, col, 0.2, -0.28); ctx.fill();
  rim(ctx, () => path(1), bx, sh.ty * r, bx + sh.tx * r, r * 0.4, 0.8);
  ink(ctx, 0.95);
  path(0.55); ctx.fillStyle = tintA(tint(skin, -0.3), 0.4); ctx.fill(); // the inner fold
  if (race !== 'undead') { ctx.beginPath(); ctx.ellipse(bx - 0.02 * r, 0.33 * r, 0.06 * r, 0.045 * r, 0, 0, TAU); ctx.fillStyle = 'rgba(220,90,70,0.16)'; ctx.fill(); }
}

// ------------------------------------------------------------------ heads
// Paintings use their own jaw and hair. Helmets and individual custom choices
// still use the modular head, so ear, beard and helmet cutouts continue to fit.
const faceSheet = typeof Image === 'undefined' ? null : new Image();
if (faceSheet) {
  faceSheet.onload = () => { lookLayers.clear(); _heroCache.clear(); clearPoseCache(); if (typeof kitRedrawBusts === 'function') kitRedrawBusts(); };
  faceSheet.src = typeof FACE_DATA !== 'undefined' ? FACE_DATA : 'assets/ui/faces.webp';
}
const locksSheet = typeof Image === 'undefined' ? null : new Image();
if (locksSheet) {
  locksSheet.onload = faceSheet.onload;
  locksSheet.src = typeof LOCKS_DATA !== 'undefined' ? LOCKS_DATA : 'assets/ui/locks.webp';
}
// Crop in atlas pixels. Crown anchors are independent of ponytail length.
const faceRects = [
  [28,30,267,278],[327,38,289,272],[630,39,293,272],[958,51,283,259],
  [14,324,286,299],[324,328,274,292],[611,329,326,295],[935,332,317,294],
  [29,643,267,277],[325,647,292,274],[631,646,291,274],[960,658,282,262],
  [17,943,285,291],[323,949,282,284],[611,952,325,282],[936,947,315,288],
];
const beardSheet = typeof Image === 'undefined' ? null : new Image();
if (beardSheet) {
  beardSheet.onload = faceSheet.onload;
  beardSheet.src = typeof BEARD_DATA !== 'undefined' ? BEARD_DATA : 'assets/ui/beards.webp';
}
// Last value is the mouth line, measured down from the top of the sprite.
const beardCuts = {
  short:[66,25,293,284,176], goatee:[485,26,287,317,176], chops:[885,18,319,300,179],
  full:[56,355,303,357,175], long:[483,350,291,462,140], braided:[906,356,295,456,139],
  forked:[66,812,297,429,136], moustache:[490,913,292,175,83],
  handlebar:[899,913,315,204,90], droop:[490,913,292,175,83]
};
const crownCuts = {
  short:[53,50,236,201, 0,0,236], long:[357,35,228,274, 29,0,199],
  ponytail:[650,45,264,240, 52,0,212], braid:[1001,29,204,298, 0,0,204],
  bun:[43,362,239,206, 38,0,201], spiky:[341,346,261,221, 0,0,261],
  topknot:[680,335,229,246, 16,48,213], bob:[976,360,243,215, 0,0,243],
  wavy:[24,640,262,282, 64,0,198], fringe:[352,658,239,200, 0,0,239],
  highpony:[640,635,272,267, 86,35,186], pigtails:[976,654,244,254, 22,0,222],
  sidebraid:[59,961,217,293, 0,0,217], curly:[350,968,251,209, 0,0,251],
  locs:[652,961,265,269, 15,0,250], slick:[986,973,222,195, 0,0,222]
};
const lookLayers = new Map();
// Blend in a private canvas once per dye. No pixel reads on local file URLs.
function dyedLayer(sheet, rect, dye, hair) {
  const key = (hair ? 'h' : 's') + rect[0] + '/' + rect[1] + dye;
  if (lookLayers.has(key)) return lookLayers.get(key);
  const [x,y,w,h] = rect, tile = document.createElement('canvas');
  tile.width = w; tile.height = h;
  const g = tile.getContext('2d'), paint = () => g.drawImage(sheet,x,y,w,h,0,0,w,h);
  paint();
  g.globalCompositeOperation = hair ? 'hard-light' : 'multiply';
  g.globalAlpha = hair ? .78 : .64;
  g.fillStyle = dye; g.fillRect(0,0,w,h);
  g.globalCompositeOperation = 'color'; g.globalAlpha = .68; g.fillRect(0,0,w,h);
  g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; paint();
  if (lookLayers.size >= 40) lookLayers.delete(lookLayers.keys().next().value);
  lookLayers.set(key,tile);
  return tile;
}
function drawHeroHead(ctx, L, x, y, r, P) {
  const painted = L.paintIndex != null && faceSheet && faceSheet.complete && faceSheet.naturalWidth;
  const skin = L.skin || '#e0b090';
  const race = L.race || 'human';
  const hair = L.hair || '#3a2a1a';
  const covered = L.helm || L.hood || L.hat;
  const fem = !!L.fem;
  const t = P.t || 0;
  const fh = L.fhair !== undefined ? L.fhair : L.beard ? 'full' : null; // facial hair (an NPC's look has only L.beard)
  ctx.save(); ctx.translate(x, y);

  // ---- behind the head: horns
  // the far horn: the near one's twin, a little behind it and in shade
  if (L.horns && race === 'minotaur') { ctx.save(); ctx.translate(-r * 0.36, r * 0.02); drawHorn(ctx, r, L.hornStyle, true); ctx.restore(); }

  // ---- head shape
  if (painted) {
    const i = L.paintIndex, mino = race === 'minotaur', troll = race === 'troll';
    const w = mino ? 2.69 : troll ? 2.52 : race === 'gnome' ? 2.25 : 2.1;
    const left = troll ? -1.17 : race === 'elf' ? -1.24 : -1.02;
    const tile = dyedLayer(faceSheet,faceRects[i],skin,false);
    ctx.drawImage(tile,left*r,-r,w*r,r*(mino ? 2.21 : 2.12));
    if (fh === 'stubble') drawStubble(ctx,r,hair);
  } else if (race === 'minotaur') {
    // bull: skull, long muzzle, ear
    ctx.beginPath(); ctx.arc(0, 0, r * 1.02, -0.2, 2.5, true);
    ctx.quadraticCurveTo(r * 0.1, r * 1.15, r * 0.9, r * 1.0);
    ctx.quadraticCurveTo(r * 1.65, r * 0.95, r * 1.6, r * 0.35);
    ctx.quadraticCurveTo(r * 1.45, -r * 0.05, r * 0.95, -r * 0.2);
    ctx.closePath();
    const sg = ctx.createRadialGradient(r * 0.4, -r * 0.4, r * 0.1, 0, 0, r * 1.8);
    sg.addColorStop(0, tint(skin, 0.2)); sg.addColorStop(0.6, skin); sg.addColorStop(1, tint(skin, -0.35));
    ctx.fillStyle = sg; ctx.fill(); ink(ctx);
    blob(ctx, r * 1.25, r * 0.58, r * 0.5, r * 0.42, tint(skin, 0.18));
    circle(ctx, r * 1.48, r * 0.45, r * 0.08, '#140c08');
    ctx.beginPath(); ctx.arc(r * 1.3, r * 0.7, r * 0.3, 0.4, 2.2); ctx.strokeStyle = '#d0b050'; ctx.lineWidth = r * 0.09; ctx.stroke(); // nose ring
    blob(ctx, -r * 0.55, -r * 0.35, r * 0.5, r * 0.22, tint(skin, -0.1), -0.5); // ear
  } else {
    // skull and jaw in one outline: forehead, crown, nape, jaw, chin, mouth, nose
    const jaw = (race === 'orc' || race === 'troll' ? 1.15 : race === 'dwarf' ? 1.05 : race === 'gnome' ? 0.85 : 1) * (fem ? 0.94 : 1); // a woman's jaw is finer
    const noseX = r * (L.ears === 'big' || race === 'gnome' ? 1.42 : 1.24);
    const headPath = () => {
      ctx.beginPath();
      ctx.arc(0, 0, r, -0.12, 2.45, true);
      ctx.quadraticCurveTo(-r * 0.25, r * 0.9 * jaw, r * 0.35, r * 1.0 * jaw);
      ctx.quadraticCurveTo(r * 0.75, r * 1.02 * jaw, r * 0.88, r * 0.7);
      ctx.lineTo(r * 0.93, r * 0.42);
      ctx.quadraticCurveTo(noseX, r * 0.36, r * 1.06, r * 0.02);
      ctx.lineTo(r * 0.99, -r * 0.14);
      ctx.closePath();
    };
    headPath();
    const sg = ctx.createRadialGradient(r * 0.62, -r * 0.2, r * 0.1, r * 0.3, r * 0.05, r * 1.6);
    sg.addColorStop(0, tint(skin, 0.2)); sg.addColorStop(0.6, skin); sg.addColorStop(1, tint(skin, -0.3));
    ctx.fillStyle = sg; ctx.fill();
    ctx.save(); ctx.clip();
    // the jaw and the back of the skull turn away from the light
    const js = ctx.createRadialGradient(r * 0.5, -r * 0.3, r * 0.5, r * 0.2, r * 0.1, r * 1.45);
    js.addColorStop(0, 'rgba(40,16,24,0)'); js.addColorStop(1, 'rgba(40,16,24,0.32)');
    ctx.fillStyle = js; ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);
    // the bridge of the nose and the cheekbone catch it
    ctx.fillStyle = 'rgba(255,244,228,0.3)';
    ctx.beginPath(); ctx.ellipse(r * 0.98, r * 0.12, r * 0.07, r * 0.16, -0.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(r * 0.62, r * 0.22, r * 0.18, r * 0.07, -0.2, 0, TAU); ctx.fill();
    // under the nose
    ctx.beginPath(); ctx.moveTo(r * 0.88, r * 0.44); ctx.quadraticCurveTo(r * 1.0, r * 0.5, noseX * 0.86, r * 0.38);
    ctx.strokeStyle = tintA(tint(skin, -0.5), 0.55); ctx.lineWidth = 0.8; ctx.stroke();
    if (fh === 'stubble') drawStubble(ctx, r, hair);
    ctx.restore();
    rim(ctx, headPath, r * 0.9, -r * 0.9, -r * 0.6, r * 0.9, 1);
    ink(ctx, 1.05);
    // ear on the side of the head
    if (!L.ears && !L.helm && !L.hood) {
      ctx.beginPath(); ctx.ellipse(-r * 0.14, r * 0.14, r * 0.19, r * 0.26, 0.15, 0, TAU);
      ctx.fillStyle = tint(skin, -0.08); ctx.fill(); ink(ctx, 0.6);
      ctx.beginPath(); ctx.arc(-r * 0.12, r * 0.14, r * 0.1, -1.2, 1.6); ctx.strokeStyle = tintA(tint(skin, -0.45), 0.8); ctx.lineWidth = 0.6; ctx.stroke();
    }
    // cheek and jaw shadow
    if (race !== 'undead') { ctx.beginPath(); ctx.ellipse(r * 0.55, r * 0.45, r * 0.22, r * 0.14, 0, 0, TAU); ctx.fillStyle = 'rgba(220,90,70,0.16)'; ctx.fill(); }
    else { ctx.strokeStyle = tintA(tint(skin, -0.5), 0.7); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(r * 0.2, r * 0.35); ctx.quadraticCurveTo(r * 0.45, r * 0.6, r * 0.75, r * 0.55); ctx.stroke(); }
    // mouth
    ctx.strokeStyle = tintA(tint(skin, -0.55), 0.85); ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(r * 0.6, r * 0.66); ctx.quadraticCurveTo(r * 0.74, r * 0.7, r * 0.86, r * 0.63); ctx.stroke();
    if (fem && race !== 'undead') { // fuller lips with some colour
      const lip = race === 'orc' || race === 'troll' ? tintA(tint(skin, -0.42), 0.85) : 'rgba(188,70,78,0.82)';
      ctx.beginPath(); ctx.moveTo(r * 0.62, r * 0.655); ctx.quadraticCurveTo(r * 0.76, r * 0.6, r * 0.88, r * 0.635); ctx.quadraticCurveTo(r * 0.78, r * 0.78, r * 0.62, r * 0.655); ctx.closePath();
      ctx.fillStyle = lip; ctx.fill();
    } else if (race !== 'undead' && !FH_CHIN[fh]) { ctx.beginPath(); ctx.ellipse(r * 0.75, r * 0.76, r * 0.09, r * 0.035, -0.1, 0, TAU); ctx.fillStyle = tintA(tint(skin, -0.2), 0.6); ctx.fill(); }
    if (L.tusks && !FH_JAW[fh]) drawTusks(ctx, L, r, fem); // through a beard they are drawn after it
    // eye, brow
    if (L.glowEyes) {
      const gg = ctx.createRadialGradient(r * 0.52, -r * 0.08, 0, r * 0.52, -r * 0.08, r * 0.32);
      gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.3, L.glowEyes); gg.addColorStop(1, tintA(L.glowEyes, 0));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(r * 0.52, -r * 0.08, r * 0.32, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r * 0.52, -r * 0.08, r * 0.14, r * 0.09, 0, 0, TAU); ctx.fillStyle = '#20180a'; ctx.fill();
      circle(ctx, r * 0.54, -r * 0.08, r * 0.06, L.glowEyes);
    } else {
      const blink = ((t * 0.31 + 0.5) % 1) < 0.025;
      const ex = r * 0.55, ey = -r * 0.06;
      if (blink) { ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(ex - r * 0.16, ey); ctx.lineTo(ex + r * 0.16, ey); ctx.stroke(); }
      else {
        ctx.beginPath(); ctx.ellipse(ex, ey + r * 0.01, r * 0.19, r * 0.155, 0.05, 0, TAU); ctx.fillStyle = '#f8f4ec'; ctx.fill();
        circle(ctx, ex + r * 0.07, ey + r * 0.025, r * 0.105, RACE_EYES[race] || '#4a3a2a');
        circle(ctx, ex + r * 0.085, ey + r * 0.025, r * 0.05, '#0c0806');
        circle(ctx, ex + r * 0.11, ey - r * 0.02, r * 0.03, '#ffffff');
        ctx.beginPath(); ctx.ellipse(ex, ey + r * 0.01, r * 0.19, r * 0.155, 0.05, Math.PI * 1.12, Math.PI * 1.88); ctx.strokeStyle = INK; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ex + r * 0.16, ey - r * 0.08); ctx.lineTo(ex + r * 0.27, ey - r * 0.14); ctx.lineWidth = 0.8; ctx.stroke(); // lashes
        if (fem) { // longer lashes, a wing at the outer corner
          ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.moveTo(ex + r * 0.1, ey - r * 0.13); ctx.lineTo(ex + r * 0.2, ey - r * 0.24); ctx.moveTo(ex - r * 0.17, ey - r * 0.05); ctx.quadraticCurveTo(ex - r * 0.28, ey - r * 0.08, ex - r * 0.34, ey - r * 0.17); ctx.stroke();
        }
        ctx.beginPath(); ctx.ellipse(ex, ey - r * 0.02, r * 0.21, r * 0.2, 0.05, Math.PI * 1.2, Math.PI * 1.8); ctx.strokeStyle = tintA(tint(skin, -0.4), 0.55); ctx.lineWidth = 0.6; ctx.stroke(); // lid crease
        ctx.beginPath(); ctx.ellipse(ex, ey + r * 0.03, r * 0.17, r * 0.15, 0.05, Math.PI * 0.2, Math.PI * 0.8); ctx.strokeStyle = tintA(tint(skin, -0.3), 0.45); ctx.lineWidth = 0.7; ctx.stroke();
      }
    }
    const browCol = race === 'undead' ? tint(skin, -0.45) : tint(hair, -0.15);
    const browW = (L.brow ? r * 0.16 : r * 0.09) * (fem ? 0.68 : 1);
    ctx.beginPath(); ctx.moveTo(r * 0.32, -r * (fem ? 0.3 : 0.28)); ctx.quadraticCurveTo(r * 0.58, -r * (fem ? 0.44 : L.brow ? 0.4 : 0.36), r * 0.84, -r * (fem ? 0.3 : 0.26));
    ctx.strokeStyle = browCol; ctx.lineWidth = browW; ctx.lineCap = 'round'; ctx.stroke();
  }

  // ---- hair (front layer), then long or big ears over it, then the beard
  // under a painted cap or open helmet the hair shows below its rim; what would stand up through the crown is cut at it
  const kcap = !covered && L.kit && L.kit.head && typeof heroKit === 'function' && typeof KIT_DATA !== 'undefined' && KIT_DATA[L.kit.head] && KIT_DATA[L.kit.head].hair === 2 ? heroKit(L.kit.head) : null;
  if (kcap) { ctx.save(); ctx.beginPath(); ctx.rect(-r * 3, -r * 0.92, r * 6, r * 6); ctx.clip(); drawHeroHair(ctx, L, r, race, hair, t); ctx.restore(); }
  else if (!covered) drawHeroHair(ctx, L, r, race, hair, t);
  if (!painted && (L.ears === 'long' || L.ears === 'big') && !L.helm && !L.hood && race !== 'minotaur') drawHeroEar(ctx, L, r, race, skin);
  if (fh && fh !== 'stubble') drawFacialHair(ctx, L, r, P, fh);
  if (L.tusks && FH_JAW[fh]) drawTusks(ctx, L, r, fem); // the tusks come up through the beard
  if (L.mask) {
    ctx.beginPath(); ctx.moveTo(r * 0.15, r * 0.2); ctx.lineTo(r * 1.15, r * 0.15); ctx.lineTo(r * 1.0, r * 0.85); ctx.lineTo(r * 0.3, r * 0.95); ctx.closePath();
    ctx.fillStyle = band(ctx, r, 0, 0, r, L.mask); ctx.fill(); ink(ctx);
  }
  if (L.horns && race === 'minotaur') {
    drawHorn(ctx, r, L.hornStyle, false); // the near horn
  }

  // ---- headgear
  // a painted helmet, hood or cap sits on the skull at the head's own size; the face shows where it is open
  const khd = L.kit && L.kit.head && typeof heroKit === 'function' ? heroKit(L.kit.head) : null;
  if (khd && kitDraw(ctx, khd, 'helm', 0, 0, 0, r / KIT_R / KIT_Q, false)) {
    // what a race keeps outside any helmet: a minotaur's near horn comes through the crown, long ears through the sides
    if (L.horns && race === 'minotaur') drawHorn(ctx, r, L.hornStyle, false);
    else if (!painted && L.ears === 'long' && (khd.hair || /^(cloth|leather)/.test(L.kit.head))) drawHeroEar(ctx, L, r, race, skin); // through a hood or beside a cap, not through steel
    ctx.restore(); return;
  }
  if (L.helm) {
    const c = L.helm, hq = heroPieceQ(L).head, ht = TRIM[hq];
    ctx.beginPath(); ctx.arc(0, -r * 0.02, r * 1.12, Math.PI * 0.92, Math.PI * 2.04); ctx.lineTo(r * 1.02, r * 0.05);
    ctx.lineTo(r * 0.55, r * 0.02); ctx.lineTo(r * 0.5, r * 0.5); ctx.lineTo(r * 0.05, r * 0.75); ctx.lineTo(-r * 0.9, r * 0.6); ctx.closePath();
    ctx.fillStyle = metal(ctx, r, -r, -r, r * 0.6, c); ctx.fill(); ink(ctx);
    if (hq >= 3) { // a ridge over the crown and lames at the neck
      ctx.beginPath(); ctx.arc(0, -r * 0.02, r * 0.92, Math.PI * 1.12, Math.PI * 1.9); ctx.strokeStyle = tintA(tint(c, -0.6), 0.5); ctx.lineWidth = 0.8; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 1.0, r * 0.2); ctx.quadraticCurveTo(-r * 0.5, r * 0.38, r * 0.0, r * 0.36); ctx.stroke();
    }
    // brow band (gilded on better helms), nose guard, rivets
    ctx.beginPath(); ctx.rect(-r * 1.0, -r * 0.24, r * 2.08, r * 0.2); ctx.fillStyle = hq >= 2 ? ht : tint(c, -0.2); ctx.fill(); ink(ctx, 0.9);
    ctx.beginPath(); ctx.rect(r * 0.82, -r * 0.2, r * 0.18, r * 0.62); ctx.fillStyle = tint(c, 0.1); ctx.fill(); ink(ctx, 0.9);
    for (const k of [-0.6, -0.1, 0.4]) circle(ctx, r * k, -r * 0.14, r * 0.05, tint(hq >= 2 ? ht : c, 0.6));
    if (hq >= 3) { // a cheek plate under the eye
      ctx.beginPath(); ctx.moveTo(r * 0.5, r * 0.2); ctx.lineTo(r * 0.8, r * 0.26); ctx.lineTo(r * 0.72, r * 0.68); ctx.quadraticCurveTo(r * 0.4, r * 0.86, r * 0.05, r * 0.75); ctx.lineTo(r * 0.5, r * 0.5); ctx.closePath();
      ctx.fillStyle = metal(ctx, r * 0.8, r * 0.2, r * 0.1, r * 0.8, tint(c, 0.06)); ctx.fill(); ink(ctx, 0.9);
      ctx.beginPath(); ctx.moveTo(r * 0.52, r * 0.24); ctx.lineTo(r * 0.78, r * 0.29); ctx.strokeStyle = ht; ctx.lineWidth = 1; ctx.stroke();
    }
    if (L.visor) { ctx.fillStyle = '#0a0a0a'; ctx.fillRect(r * 0.25, -r * 0.05, r * 0.8, r * 0.18); ctx.fillStyle = L.visor; ctx.fillRect(r * 0.4, -r * 0.01, r * 0.55, r * 0.08); }
    drawHelmCrest(ctx, L, r, r * 1.12, hq, false, 0);
  }
  if (L.cap) {
    const c = L.cap;
    ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 1.08, Math.PI * 0.95, Math.PI * 2.02); ctx.lineTo(r * 1.25, -r * 0.05); ctx.lineTo(r * 0.6, r * 0.02); ctx.lineTo(-r * 0.55, r * 0.05); ctx.lineTo(-r * 1.05, r * 0.55); ctx.lineTo(-r * 1.08, -r * 0.05); ctx.closePath();
    ctx.fillStyle = band(ctx, r, -r, -r, r * 0.4, c); ctx.fill(); ink(ctx);
    ctx.setLineDash([1.6, 1.6]); ctx.strokeStyle = tintA(tint(c, 0.4), 0.8); ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.85, Math.PI * 1.05, Math.PI * 1.9); ctx.stroke(); ctx.setLineDash([]);
    const cq = heroPieceQ(L).head;
    if (cq >= 2) { ctx.beginPath(); ctx.moveTo(r * 1.2, -r * 0.03); ctx.lineTo(r * 0.6, r * 0.04); ctx.lineTo(-r * 0.55, r * 0.07); ctx.strokeStyle = TRIM[cq]; ctx.lineWidth = 1.4; ctx.stroke(); }
    if (cq >= 3) drawCapFeather(ctx, L, r, false);
  }
  if (L.hood) {
    const c = L.hood;
    ctx.beginPath();
    ctx.moveTo(r * 0.95, r * 0.75);
    ctx.quadraticCurveTo(r * 1.45, -r * 0.9, -r * 0.1, -r * 1.38);
    ctx.quadraticCurveTo(-r * 1.65, -r * 0.9, -r * 1.35, r * 1.35);
    ctx.lineTo(-r * 0.25, r * 1.15);
    ctx.quadraticCurveTo(-r * 0.55, -r * 0.35, r * 0.1, -r * 0.62);
    ctx.quadraticCurveTo(r * 0.85, -r * 0.45, r * 0.72, r * 0.75);
    ctx.closePath();
    ctx.fillStyle = band(ctx, r, -r * 1.2, -r * 1.2, r, c, 0.2, -0.4); ctx.fill(); ink(ctx);
    // shadow cast over the face
    ctx.beginPath(); ctx.moveTo(r * 0.72, r * 0.3); ctx.quadraticCurveTo(r * 0.85, -r * 0.45, r * 0.1, -r * 0.62); ctx.quadraticCurveTo(r * 0.5, -r * 0.1, r * 0.72, r * 0.3);
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fill();
    const hq = heroPieceQ(L).head;
    if (hq >= 2) { // trim round the opening
      ctx.beginPath(); ctx.moveTo(r * 0.84, r * 0.75); ctx.quadraticCurveTo(r * 1.12, -r * 0.62, r * 0.05, -r * 0.98);
      ctx.strokeStyle = TRIM[hq]; ctx.lineWidth = hq >= 4 ? 2 : 1.5; ctx.stroke();
    }
    if (hq >= 3) emblem(ctx, CLASS_EMBLEM[L.cls] || 'star', -r * 0.55, -r * 0.15, r * 0.26, tint(TRIM[hq], 0.15));
    if (hq >= 4) drawHoodOrnament(ctx, L, r, hq, false);
  }
  if (L.hat) {
    const c = L.hat;
    ctx.beginPath(); ctx.ellipse(0, -r * 0.72, r * 1.6, r * 0.24, -0.05, 0, TAU);
    ctx.fillStyle = band(ctx, 0, -r, 0, -r * 0.5, c); ctx.fill(); ink(ctx);
    ctx.beginPath(); ctx.moveTo(-r * 0.75, -r * 0.8); ctx.quadraticCurveTo(-r * 0.8, -r * 1.75, r * 0.05, -r * 1.7); ctx.quadraticCurveTo(r * 0.85, -r * 1.7, r * 0.75, -r * 0.8); ctx.closePath();
    ctx.fillStyle = band(ctx, r * 0.7, -r * 1.7, -r * 0.7, -r * 0.8, c); ctx.fill(); ink(ctx);
    ctx.beginPath(); ctx.rect(-r * 0.76, -r * 1.0, r * 1.52, r * 0.18); ctx.fillStyle = tint(c, -0.4); ctx.fill(); ink(ctx, 0.8);
  }
  if (L.crown) {
    ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.72);
    for (let i = 0; i <= 4; i++) ctx.lineTo(-r * 0.8 + i * r * 0.4, -r * (i % 2 ? 0.95 : 1.55));
    ctx.lineTo(r * 0.8, -r * 0.72); ctx.closePath();
    ctx.fillStyle = metal(ctx, r, -r * 1.5, -r, -r * 0.7, L.crown); ctx.fill(); ink(ctx);
  }
  ctx.restore();
}

// An orc's or troll's tusks, rising from the lower jaw.
function drawTusks(ctx, L, r, fem) {
  const tl = (L.tusks === 'long' ? r * 0.62 : r * 0.38) * (fem ? 0.68 : 1);
  ctx.beginPath(); ctx.moveTo(r * 0.62, r * 0.78); ctx.quadraticCurveTo(r * 0.68, r * 0.7 - tl * 0.5, r * 0.82, r * 0.75 - tl); ctx.quadraticCurveTo(r * 0.82, r * 0.6, r * 0.78, r * 0.8); ctx.closePath();
  ctx.fillStyle = '#f2ecd6'; ctx.fill(); ink(ctx, 0.9);
}

// ------------------------------------------------------------------ facial hair
// Every style of FACIAL_HAIR (js/data/races.js) in the same inked, banded manner as the hair, in the
// hair's colour. Shapes are in head radii with the face to +x, in the frame of the dwarf's own beard
// (which is 'full' here, unchanged); fhFit moves them onto each race's face: below the mouth the
// jaw's length scales them, and a minotaur's beard hangs from under its muzzle. Long beards sway as
// the hero walks. The helpers write straight to the path: nothing is allocated per frame.
const FH_CHIN = { goatee: 1, short: 1, full: 1, long: 1, braided: 1, forked: 1 }; // hides the lower lip
const FH_JAW = { goatee: 1, short: 1, full: 1, long: 1, braided: 1, forked: 1, chops: 1 }; // tusks come through it
const FH_LONG = { long: 1, braided: 1, forked: 1 }; // hangs over the chest
let _fr = 1, _fox = 0, _foy = 0, _fjk = 1, _fk = 0;
function fhFit(L, r) {
  const race = L.race || 'human', fem = !!L.fem;
  _fr = r;
  // a bull's beard is a shade lighter than its fur, so the two read apart
  if (race === 'minotaur') { _fox = 0.36; _foy = 0.2; _fjk = 1.1; _fk = 0.14; return; }
  _fox = 0; _foy = 0; _fk = 0;
  _fjk = (race === 'orc' || race === 'troll' ? 1.15 : race === 'dwarf' ? 1.05 : race === 'gnome' ? 0.85 : 1) * (fem ? 0.94 : 1) / 1.05;
}
function fX(x) { return (x + _fox) * _fr; }
function fY(y) { return ((y > 0.62 ? 0.62 + (y - 0.62) * _fjk : y) + _foy) * _fr; }
function fM(ctx, x, y) { ctx.moveTo(fX(x), fY(y)); }
function fQ(ctx, cx, cy, x, y) { ctx.quadraticCurveTo(fX(cx), fY(cy), fX(x), fY(y)); }
function fStrand(ctx, x0, y0, cx, cy, x1, y1) { ctx.beginPath(); fM(ctx, x0, y0); fQ(ctx, cx, cy, x1, y1); ctx.stroke(); }
function fFill(ctx, hair, y1, k) { ctx.fillStyle = band(ctx, fX(1), fY(0.4), fX(0), fY(y1), tint(hair, (k || 0) + _fk)); ctx.fill(); ink(ctx); ctx.strokeStyle = tintA(tint(hair, -0.4), 0.6); ctx.lineWidth = 0.8; }

// Close-cropped shadow over the jaw and the upper lip, inside the face's clip.
const STUBBLE_DOTS = []; // [x, y] in head radii, spread once over the jaw and the lip
for (let i = 0; i < 46; i++) { const x = -0.06 + ((i * 0.618034) % 1) * 1.04, y = 0.5 + ((i * 0.381966 + 0.13) % 1) * 0.55; if (y > 0.5 + Math.max(0, 0.3 - x) * 0.4 && !(x > 0.55 && y < 0.72 && y > 0.6)) STUBBLE_DOTS.push([x, y]); }
function drawStubble(ctx, r, hair) {
  ctx.beginPath(); ctx.moveTo(r * 0.03, r * 0.1); ctx.quadraticCurveTo(r * 0.1, r * 0.42, r * 0.45, r * 0.47); ctx.quadraticCurveTo(r * 0.72, r * 0.5, r * 0.8, r * 0.44);
  ctx.quadraticCurveTo(r * 0.9, r * 0.4, r * 1.0, r * 0.43); ctx.lineTo(r * 1.4, r * 0.43); ctx.lineTo(r * 1.4, r * 1.6); ctx.lineTo(-r * 0.5, r * 1.6); ctx.lineTo(-r * 0.5, r * 0.9);
  ctx.quadraticCurveTo(-r * 0.15, r * 0.7, -r * 0.06, r * 0.4); ctx.closePath();
  ctx.fillStyle = tintA(tint(hair, -0.1), 0.26); ctx.fill();
  ctx.fillStyle = tintA(tint(hair, -0.3), 0.3);
  ctx.beginPath(); for (const d of STUBBLE_DOTS) { ctx.moveTo(r * d[0] + r * 0.014 + 0.1, r * d[1]); ctx.arc(r * d[0], r * d[1], r * 0.014 + 0.1, 0, TAU); } ctx.fill();
}

// A moustache over the mouth: 'plain' (bushy), with a curl at the front ('handlebar') or long
// ends hanging past the chin ('droop'); sw sways the hanging ends.
function fhMoustache(ctx, hair, kind, sw) {
  if (kind === 'droop') { // the far end in front of the chin, the near one at the corner of the mouth
    ctx.beginPath(); fM(ctx, 0.9, 0.6); fQ(ctx, 1.02, 0.95, 0.96 + sw, 1.42); fQ(ctx, 0.88 + sw, 1.34, 0.86, 1.0); fQ(ctx, 0.84, 0.78, 0.84, 0.64); ctx.closePath(); fFill(ctx, hair, 1.4, -0.22);
    ctx.beginPath(); fM(ctx, 0.5, 0.62); fQ(ctx, 0.44, 0.98, 0.5 + sw, 1.5); fQ(ctx, 0.6 + sw, 1.42, 0.61, 1.0); fQ(ctx, 0.63, 0.78, 0.62, 0.66); ctx.closePath(); fFill(ctx, hair, 1.5);
    fStrand(ctx, 0.54, 0.75, 0.53, 1.1, 0.53 + sw, 1.4);
  }
  if (kind === 'handlebar') { // waxed ends: one curls up in front of the lip, the near one, smaller, at the corner of the mouth
    ctx.beginPath(); fM(ctx, 0.94, 0.58); fQ(ctx, 1.2, 0.68, 1.24, 0.47); fQ(ctx, 1.25, 0.34, 1.13, 0.35); fQ(ctx, 1.2, 0.42, 1.14, 0.51); fQ(ctx, 1.06, 0.56, 0.95, 0.52); ctx.closePath(); fFill(ctx, hair, 0.7, -0.15);
    ctx.beginPath(); fM(ctx, 0.62, 0.61); fQ(ctx, 0.47, 0.69, 0.45, 0.56); fQ(ctx, 0.45, 0.46, 0.53, 0.46); fQ(ctx, 0.5, 0.5, 0.52, 0.55); fQ(ctx, 0.56, 0.6, 0.64, 0.55); ctx.closePath(); fFill(ctx, hair, 0.7);
  }
  ctx.beginPath(); fM(ctx, 0.5, 0.66); fQ(ctx, 0.56, 0.51, 0.78, 0.49); fQ(ctx, 0.98, 0.47, 1.01, 0.58); fQ(ctx, 1.01, 0.68, 0.9, 0.67);
  fQ(ctx, 0.8, 0.64, 0.72, 0.7); fQ(ctx, 0.6, 0.77, 0.5, 0.66); ctx.closePath();
  ctx.fillStyle = band(ctx, fX(0.8), fY(0.48), fX(0.7), fY(0.74), tint(hair, 0.05)); ctx.fill(); ink(ctx, 0.9);
  ctx.strokeStyle = tintA(tint(hair, -0.4), 0.6); ctx.lineWidth = 0.7;
  fStrand(ctx, 0.66, 0.56, 0.64, 0.62, 0.6, 0.68); fStrand(ctx, 0.84, 0.53, 0.84, 0.6, 0.8, 0.64);
}
// The dwarf's own moustache over a full beard.
function fhMoustacheBeard(ctx, hair) { ctx.beginPath(); ctx.ellipse(fX(0.78), fY(0.62), _fr * 0.28, _fr * 0.12, -0.2, 0, TAU); ctx.fillStyle = tint(hair, 0.05); ctx.fill(); ink(ctx, 0.9); }

// below: only the part that hangs over the chest (the overlay on a drawn collar), no moustache.
function drawFacialHair(ctx, L, r, P, fh, below) {
  const hair = L.hair || '#3a2a1a', mino = L.race === 'minotaur';
  if (L.paintIndex != null && beardSheet && beardSheet.complete && beardSheet.naturalWidth && beardCuts[fh]) {
    const cut = beardCuts[fh], moustache = ['moustache','handlebar','droop'].includes(fh);
    const w = r * (moustache ? (fh === 'handlebar' ? 1.34 : 1.03) : mino ? 1.56 : 1.55);
    const sy = w / cut[2] * (fh === 'droop' ? 1.72 : 1);
    const lip = mino ? .91 : L.race === 'gnome' ? .50 : .61;
    ctx.save();
    ctx.translate(r * (mino ? 1.39 : L.race === 'elf' ? .84 : 1.04),r*lip);
    if (mino) { ctx.beginPath(); ctx.rect(-2*r,0,3*r,4*r); ctx.clip(); }
    ctx.drawImage(dyedLayer(beardSheet,cut,hair,true),-w,-cut[4]*sy,w,cut[3]*sy);
    ctx.restore();
    return;
  }
  fhFit(L, r);
  // the long ends sway with the stride, and drift a little standing
  const sw = P.dead || P.ride ? 0 : P.moving ? Math.sin(P.walk || 0) * 0.1 : Math.sin((P.t || 0) * 1.3) * 0.025;
  if (fh === 'moustache' || fh === 'handlebar' || fh === 'droop') { fhMoustache(ctx, hair, fh === 'moustache' ? 'plain' : fh, sw); return; }
  ctx.beginPath();
  if (fh === 'goatee') { // a pointed tuft on the chin
    fM(ctx, 0.42, 0.86); fQ(ctx, 0.62, 0.82, 0.86, 0.74); fQ(ctx, 0.96, 0.98, 0.82, 1.24); fQ(ctx, 0.74, 1.42, 0.68 + sw * 0.5, 1.62); fQ(ctx, 0.6, 1.36, 0.5, 1.18); fQ(ctx, 0.4, 1.02, 0.42, 0.86);
    ctx.closePath(); fFill(ctx, hair, 1.6);
    fStrand(ctx, 0.6, 0.92, 0.66, 1.2, 0.67, 1.45); fStrand(ctx, 0.76, 0.86, 0.8, 1.05, 0.74, 1.3);
  } else if (fh === 'short' && mino) { // a bull's trimmed tuft, square under the muzzle
    fM(ctx, 0.5, 0.84); fQ(ctx, 0.8, 0.74, 1.14, 0.8); fQ(ctx, 1.2, 1.04, 1.04, 1.2); fQ(ctx, 0.86, 1.34, 0.66, 1.22); fQ(ctx, 0.46, 1.08, 0.5, 0.84);
    ctx.closePath(); fFill(ctx, hair, 1.3);
    fStrand(ctx, 0.66, 0.9, 0.7, 1.05, 0.72, 1.16); fStrand(ctx, 0.88, 0.86, 0.92, 1.02, 0.9, 1.18);
  } else if (fh === 'short') { // trimmed close along the jaw and round the chin
    fM(ctx, 0.03, 0.08); fQ(ctx, -0.07, 0.62, 0.15, 0.9); fQ(ctx, 0.4, 1.2, 0.72, 1.17); fQ(ctx, 1.02, 1.12, 0.99, 0.86); fQ(ctx, 0.98, 0.74, 0.92, 0.7);
    fQ(ctx, 0.78, 0.77, 0.62, 0.72); fQ(ctx, 0.46, 0.64, 0.4, 0.5); fQ(ctx, 0.24, 0.38, 0.15, 0.08);
    ctx.closePath(); fFill(ctx, hair, 1.2);
    fStrand(ctx, 0.1, 0.4, 0.12, 0.7, 0.28, 0.92); fStrand(ctx, 0.45, 0.85, 0.55, 0.98, 0.68, 1.04); fStrand(ctx, 0.85, 0.8, 0.92, 0.9, 0.88, 1.02);
  } else if (fh === 'chops') { // broad sideburns down to the jaw, joined to the moustache; the chin bare
    fM(ctx, 0.02, 0.0); fQ(ctx, 0.14, 0.04, 0.2, 0.22); fQ(ctx, 0.34, 0.46, 0.58, 0.6); fQ(ctx, 0.58, 0.82, 0.4, 0.92); fQ(ctx, 0.1, 1.02, -0.06, 0.78); fQ(ctx, -0.12, 0.42, 0.02, 0.0);
    ctx.closePath(); fFill(ctx, hair, 1.0);
    fStrand(ctx, 0.06, 0.2, 0.08, 0.5, 0.14, 0.78); fStrand(ctx, 0.18, 0.35, 0.26, 0.6, 0.32, 0.82);
  } else if (fh === 'long') { // past the collar to the chest
    fM(ctx, -0.05, 0.25); fQ(ctx, 0.45, 0.95, 1.0, 0.55); fQ(ctx, 1.22, 1.5, 1.0 + sw, 2.55); fQ(ctx, 0.86 + sw, 3.15, 0.6 + sw * 1.2, 3.25); fQ(ctx, 0.3 + sw, 2.6, 0.18, 1.9); fQ(ctx, -0.18, 1.3, -0.05, 0.25);
    ctx.closePath(); fFill(ctx, hair, 3.0);
    for (const k of FH_STRANDS) fStrand(ctx, k, 0.8, k + 0.12, 1.9, k + 0.1 + sw, 2.9);
  } else if (fh === 'braided') { // a full beard gathered into one braid, ringed and beaded
    fM(ctx, -0.05, 0.25); fQ(ctx, 0.45, 0.95, 1.0, 0.55); fQ(ctx, 1.12, 1.15, 0.82, 1.5); fQ(ctx, 0.64, 1.66, 0.46, 1.52); fQ(ctx, -0.12, 1.3, -0.05, 0.25);
    ctx.closePath(); fFill(ctx, hair, 1.6);
    for (const k of FH_STRANDS) fStrand(ctx, k, 0.8, k + 0.1, 1.2, 0.64, 1.5);
    // the braid's plaits: one gradient in the plait's own frame serves all four
    const pg = band(ctx, r * 0.17, -r * 0.24, -r * 0.17, r * 0.24, tint(hair, _fk));
    for (let i = 0; i < 4; i++) {
      const px = fX(0.64 + sw * (i + 1) / 4), py = fY(1.6 + i * 0.3), a = i % 2 ? 0.5 : -0.5;
      ctx.translate(px, py); ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.17, r * 0.24, 0, 0, TAU); ctx.fillStyle = pg; ctx.fill(); ink(ctx, 0.9);
      ctx.rotate(-a); ctx.translate(-px, -py);
    }
    const bx = fX(0.64 + sw * 0.55), by = fY(1.92); // a gold ring round the braid, a bead at its end
    ctx.beginPath(); ctx.rect(bx - r * 0.19, by - r * 0.07, r * 0.38, r * 0.14); ctx.fillStyle = metal(ctx, bx, by - r * 0.07, bx, by + r * 0.07, '#d8a840'); ctx.fill(); ink(ctx, 0.8);
    ctx.beginPath(); ctx.arc(fX(0.64 + sw), fY(2.62), r * 0.1, 0, TAU); ctx.fillStyle = '#d8a840'; ctx.fill(); ink(ctx, 0.8);
    ctx.beginPath(); ctx.arc(fX(0.61 + sw), fY(2.58), r * 0.035, 0, TAU); ctx.fillStyle = '#fff0b8'; ctx.fill();
  } else if (fh === 'forked') { // long, parted into two points
    fM(ctx, -0.05, 0.25); fQ(ctx, 0.45, 0.95, 1.0, 0.55); fQ(ctx, 1.26, 1.4, 1.08 + sw, 2.45); fQ(ctx, 0.9, 1.95, 0.74, 1.66); fQ(ctx, 0.62, 2.0, 0.36 + sw, 2.4); fQ(ctx, 0.0, 1.5, -0.05, 0.25);
    ctx.closePath(); fFill(ctx, hair, 2.3);
    fStrand(ctx, 0.72, 0.8, 0.9, 1.5, 1.0 + sw, 2.25); fStrand(ctx, 0.45, 0.8, 0.46, 1.5, 0.42 + sw, 2.2); fStrand(ctx, 0.2, 0.7, 0.26, 1.2, 0.36, 1.6);
  } else { // 'full': the dwarf's own beard
    fM(ctx, -0.05, 0.25); fQ(ctx, 0.45, 0.95, 1.0, 0.55); fQ(ctx, 1.15, 1.3, 0.75, 1.9); fQ(ctx, 0.45, 2.1, 0.3, 1.75); fQ(ctx, -0.15, 1.4, -0.05, 0.25);
    ctx.closePath(); fFill(ctx, hair, 2);
    for (const k of FH_STRANDS) fStrand(ctx, k, 0.8, k + 0.1, 1.3, k + 0.05, 1.75);
  }
  if (below) return;
  if (mino) { // the nose ring hangs over the beard
    ctx.beginPath(); ctx.arc(r * 1.3, r * 0.7, r * 0.3, 0.4, 2.2); ctx.strokeStyle = '#d0b050'; ctx.lineWidth = r * 0.09; ctx.stroke();
    return;
  }
  if (fh === 'goatee' || fh === 'short' || fh === 'chops') fhMoustache(ctx, hair, 'plain', sw);
  else fhMoustacheBeard(ctx, hair);
}
const FH_STRANDS = [0.25, 0.5, 0.75];

// A minotaur's horn, seen from the side with the face to +x. Shapes are [back of the root, outer
// control, tip, inner control, front of the root] in head radii. Both horns of a pair are the same
// shape; the far one is drawn first, behind the head.
const HORN_SHAPES = {
  default: [[0.1, -0.75], [0.2, -1.75], [1.05, -1.85], [0.5, -1.35], [0.55, -0.6]],
  long: [[0.05, -0.75], [-0.05, -2.2], [1.5, -2.35], [0.45, -1.65], [0.55, -0.6]],
  up: [[0.0, -0.8], [-0.3, -1.75], [0.3, -2.3], [0.3, -1.5], [0.5, -0.68]],
  back: [[0.5, -0.7], [0.3, -1.7], [-1.25, -1.8], [-0.2, -1.15], [0.0, -0.85]],
  stub: [[0.12, -0.8], [0.15, -1.35], [0.62, -1.45], [0.5, -1.1], [0.55, -0.65]],
};
function drawHorn(ctx, r, style, far) {
  const col = far ? '#cdbf9f' : '#efe4c8', dark = tintA(tint(col, -0.55), 0.55), gold = far ? '#b89438' : '#e8c050';
  if (style === 'ram') { // curls back round the ear
    ctx.beginPath(); ctx.moveTo(r * 0.45, -r * 0.72);
    ctx.bezierCurveTo(r * 0.25, -r * 1.65, -r * 1.35, -r * 1.55, -r * 1.2, -r * 0.5);
    ctx.quadraticCurveTo(-r * 1.1, r * 0.1, -r * 0.5, -r * 0.02);
    ctx.quadraticCurveTo(-r * 0.86, -r * 0.25, -r * 0.8, -r * 0.65);
    ctx.bezierCurveTo(-r * 0.75, -r * 1.12, -r * 0.1, -r * 1.2, -r * 0.02, -r * 0.62); ctx.closePath();
    ctx.fillStyle = band(ctx, r * 0.4, -r * 1.5, -r, 0, col); ctx.fill(); ink(ctx);
    ctx.strokeStyle = dark; ctx.lineWidth = 0.8;
    for (const [x0, y0, x1, y1] of [[0.02, -1.38, 0.0, -1.02], [-0.5, -1.5, -0.38, -1.12], [-0.98, -1.2, -0.68, -0.98], [-1.2, -0.6, -0.8, -0.62]]) { ctx.beginPath(); ctx.moveTo(x0 * r, y0 * r); ctx.lineTo(x1 * r, y1 * r); ctx.stroke(); }
    return;
  }
  const S = HORN_SHAPES[style] || HORN_SHAPES.default, [A, C1, T, C2, B] = S;
  const qp = (a, c, b, t) => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const out = (t) => qp(A, C1, T, t), inn = (t) => qp(B, C2, T, t); // both run from the root (0) to the tip (1)
  // the horn from the root up to `k` of its length; a broken horn stops short in a jagged end
  const upTo = (k, jag) => {
    const o = out(k), i = inn(k), co = mix(A, C1, k), ci = mix(B, C2, k);
    ctx.beginPath(); ctx.moveTo(A[0] * r, A[1] * r); ctx.quadraticCurveTo(co[0] * r, co[1] * r, o[0] * r, o[1] * r);
    if (jag) { const m = mix(o, i, 0.5), d = out(k + 0.12), e = out(k - 0.05), f = inn(k + 0.08); ctx.lineTo(mix(m, d, 0.5)[0] * r, mix(m, d, 0.5)[1] * r); ctx.lineTo(mix(m, e, 0.2)[0] * r, mix(m, e, 0.2)[1] * r); ctx.lineTo(mix(i, f, 0.8)[0] * r, mix(i, f, 0.8)[1] * r); }
    ctx.lineTo(i[0] * r, i[1] * r); ctx.quadraticCurveTo(ci[0] * r, ci[1] * r, B[0] * r, B[1] * r); ctx.closePath();
  };
  const broken = style === 'broken' && !far, len = broken ? 0.5 : 1;
  upTo(len, broken);
  ctx.fillStyle = band(ctx, T[0] * r, T[1] * r, (A[0] + B[0]) / 2 * r, A[1] * r, col); ctx.fill(); ink(ctx);
  const ring = (t, c, w) => { const o = out(t), i = inn(t); ctx.beginPath(); ctx.moveTo(o[0] * r, o[1] * r); ctx.lineTo(i[0] * r, i[1] * r); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'butt'; ctx.stroke(); ctx.lineCap = 'round'; };
  for (const t of [0.2, 0.36, 0.52]) if (t < len - 0.05) ring(t, dark, 0.8); // growth rings
  if (style === 'banded') { // gold bands and a capped tip
    for (const t of [0.28, 0.5]) { ring(t, INK, r * 0.2 + 1.4); ring(t, gold, r * 0.2); }
    const o = out(0.8), i = inn(0.8), co = mix(C1, T, 0.8), ci = mix(C2, T, 0.8);
    ctx.beginPath(); ctx.moveTo(o[0] * r, o[1] * r); ctx.quadraticCurveTo(co[0] * r, co[1] * r, T[0] * r, T[1] * r); ctx.quadraticCurveTo(ci[0] * r, ci[1] * r, i[0] * r, i[1] * r); ctx.closePath();
    ctx.fillStyle = gold; ctx.fill(); ink(ctx, 0.8);
  }
}

function drawHeroHair(ctx, L, r, race, hair, t) {
  const hb = (x1, y1, x2, y2) => band(ctx, x1, y1, x2, y2, hair, 0.28, -0.35);
  const strands = (pts) => {
    ctx.strokeStyle = tintA(tint(hair, 0.35), 0.55); ctx.lineWidth = 0.8;
    for (const p of pts) { ctx.beginPath(); ctx.moveTo(p[0] * r, p[1] * r); ctx.quadraticCurveTo(p[2] * r, p[3] * r, p[4] * r, p[5] * r); ctx.stroke(); }
  };
  const style = L.hairStyle || null; // null: the race's own hair
  if (style === 'bald') return;
  if (L.paintIndex != null && locksSheet && locksSheet.complete && locksSheet.naturalWidth && !L.mohawk && race !== 'minotaur' && style !== 'buzz') {
    const k = style || ({human:'slick',dwarf:'curly',elf:'long',gnome:'spiky',orc:'topknot',undead:'fringe'}[race] || 'short');
    const cut = crownCuts[k] || crownCuts.short;
    const [, ,w,h,x0,y0,span] = cut, scale = r * 2.28 / span;
    ctx.drawImage(dyedLayer(locksSheet,cut,hair,true), -1.21*r-x0*scale, -r*(k === 'spiky' ? 1.45 : 1.23)-y0*scale, w*scale,h*scale);
    return;
  }
  if (L.mohawk) {
    ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.55);
    const tips = [[-0.95, -1.35], [-0.45, -1.85], [0.05, -1.7], [0.5, -1.3]];
    let px = -0.8;
    for (const [tx, ty] of tips) { ctx.quadraticCurveTo(r * (px + 0.1), -r * 0.9, r * tx, r * ty); px = tx + 0.25; ctx.lineTo(r * px, -r * 0.92); }
    ctx.lineTo(r * 0.6, -r * 0.82); ctx.quadraticCurveTo(0, -r * 1.02, -r * 0.8, -r * 0.55); ctx.closePath();
    ctx.fillStyle = hb(0, -r * 1.8, 0, -r * 0.6); ctx.fill(); ink(ctx);
    return;
  }
  if (race === 'minotaur' && !style) {
    ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.85); ctx.quadraticCurveTo(-r * 0.1, -r * 1.4, r * 0.4, -r * 0.95); ctx.quadraticCurveTo(r * 0.1, -r * 0.75, -r * 0.5, -r * 0.85);
    ctx.fillStyle = hb(0, -r * 1.3, 0, -r * 0.8); ctx.fill(); ink(ctx);
    return;
  }
  if (style === 'spiky' || (race === 'gnome' && !style)) {
    // wild tufts
    ctx.beginPath(); ctx.moveTo(r * 0.85, -r * 0.45);
    const pts = [[0.75, -1.25], [0.25, -1.0], [0.0, -1.6], [-0.35, -1.1], [-0.95, -1.4], [-0.85, -0.75], [-1.45, -0.45], [-0.95, -0.1], [-1.15, 0.4], [-0.7, 0.25]];
    for (let i = 0; i < pts.length; i++) ctx.lineTo(r * pts[i][0], r * pts[i][1]);
    ctx.quadraticCurveTo(-r * 0.4, -r * 0.6, r * 0.2, -r * 0.75); ctx.quadraticCurveTo(r * 0.6, -r * 0.7, r * 0.85, -r * 0.45); ctx.closePath();
    ctx.fillStyle = hb(r, -r * 1.4, -r, r * 0.2); ctx.fill(); ink(ctx);
    return;
  }
  if (style === 'topknot' || (race === 'orc' && !L.longHair && !style)) {
    // topknot
    ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.05, r * 1.04, Math.PI * 1.02, Math.PI * 1.62); ctx.quadraticCurveTo(-r * 0.2, -r * 0.75, -r * 0.95, -r * 0.05); ctx.closePath();
    ctx.fillStyle = hb(0, -r, -r, 0); ctx.fill(); ink(ctx);
    blob(ctx, -r * 0.55, -r * 1.12, r * 0.28, r * 0.24, hair);
    ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 1.05); ctx.quadraticCurveTo(-r * 1.4, -r * 0.8, -r * 1.25, r * 0.1 + Math.sin(t * 2) * r * 0.05);
    ctx.strokeStyle = INK; ctx.lineWidth = r * 0.24 + 2; ctx.stroke(); ctx.strokeStyle = tint(hair, 0.05); ctx.lineWidth = r * 0.24; ctx.stroke();
    return;
  }
  if (race === 'undead' && !style) {
    // thin, stringy
    ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.05, r * 1.04, Math.PI * 0.95, Math.PI * 1.7); ctx.quadraticCurveTo(-r * 0.2, -r * 0.7, -r * 0.6, -r * 0.2); ctx.lineTo(-r * 1.15, r * 0.9); ctx.lineTo(-r * 1.0, -r * 0.1); ctx.closePath();
    ctx.fillStyle = hb(0, -r, -r, r); ctx.fill(); ink(ctx);
    strands([[-0.9, -0.3, -1.1, 0.3, -1.0, 0.9], [-0.5, -0.8, -0.8, -0.5, -0.9, -0.1]]);
    return;
  }
  const sway = Math.sin(t * 2.2) * r * 0.08;
  // a thick rope of hair: a lock or a tail, inked round
  const lock = (x0, y0, cx, cy, x1, y1, w) => {
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0 * r, y0 * r); ctx.quadraticCurveTo(cx * r, cy * r, x1 * r, y1 * r);
    ctx.strokeStyle = INK; ctx.lineWidth = r * w + 1.8; ctx.stroke(); ctx.strokeStyle = tint(hair, 0.03); ctx.lineWidth = r * w; ctx.stroke();
  };
  if (style === 'curly') { // a round mass of curls
    const cs = [[-0.95, 0.5, 0.36], [-1.12, 0.0, 0.42], [-1.05, -0.55, 0.44], [-0.7, -1.0, 0.46], [-0.2, -1.22, 0.46], [0.32, -1.12, 0.42], [0.72, -0.82, 0.36], [0.9, -0.48, 0.24], [-0.55, 0.35, 0.34], [-0.5, -0.45, 0.6], [0.05, -0.7, 0.5]];
    ctx.beginPath(); for (const [cx, cy, cr] of cs) { ctx.moveTo((cx + cr) * r, cy * r); ctx.arc(cx * r, cy * r, cr * r, 0, TAU); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = hb(r * 0.5, -r * 1.5, -r, r * 0.7); ctx.fill();
    ctx.strokeStyle = tintA(tint(hair, 0.4), 0.6); ctx.lineWidth = 0.8;
    for (const [cx, cy, cr] of cs) { ctx.beginPath(); ctx.arc(cx * r, cy * r, cr * r * 0.55, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke(); }
    ctx.strokeStyle = tintA(tint(hair, -0.45), 0.5);
    for (const [cx, cy, cr] of cs) { ctx.beginPath(); ctx.arc(cx * r, cy * r, cr * r * 0.6, Math.PI * 0.15, Math.PI * 0.8); ctx.stroke(); }
    return;
  }
  if (style === 'buzz') { // cropped close to the skull
    ctx.beginPath(); ctx.arc(-r * 0.02, -r * 0.03, r * 1.04, Math.PI * 0.98, Math.PI * 1.86);
    ctx.quadraticCurveTo(r * 0.6, -r * 0.5, r * 0.3, -r * 0.3); ctx.quadraticCurveTo(r * 0.0, -r * 0.35, -r * 0.2, r * 0.0); ctx.quadraticCurveTo(-r * 0.5, r * 0.45, -r * 0.98, r * 0.35); ctx.closePath();
    ctx.fillStyle = tintA(tint(hair, -0.05), 0.82); ctx.fill(); ink(ctx, 0.8);
    ctx.setLineDash([0.8, 1.6]); ctx.strokeStyle = tintA(tint(hair, 0.4), 0.5); ctx.lineWidth = 0.7;
    for (const k of [0.72, 0.9]) { ctx.beginPath(); ctx.arc(-r * 0.02, -r * 0.03, r * k, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke(); }
    ctx.setLineDash([]);
    return;
  }
  if (style === 'slick') { // combed straight back off the brow, flicking out at the nape
    ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.08, r * 1.12, Math.PI * 0.95, Math.PI * 1.88);
    ctx.quadraticCurveTo(r * 0.6, -r * 0.62, r * 0.25, -r * 0.5); ctx.quadraticCurveTo(-r * 0.25, -r * 0.45, -r * 0.4, r * 0.0);
    ctx.quadraticCurveTo(-r * 0.5, r * 0.5, -r * 0.85, r * 0.72); ctx.quadraticCurveTo(-r * 1.25, r * 0.95, -r * 1.5 - sway, r * 0.66); ctx.quadraticCurveTo(-r * 1.2, r * 0.6, -r * 1.156, r * 0.095); ctx.closePath();
    ctx.fillStyle = hb(r * 0.4, -r * 1.1, -r, r * 0.6); ctx.fill(); ink(ctx);
    strands([[0.8, -0.62, 0.0, -1.05, -0.9, -0.35], [0.5, -0.58, -0.2, -0.75, -0.95, 0.2], [0.1, -0.5, -0.4, -0.3, -0.9, 0.55]]);
    ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.08, r * 0.86, Math.PI * 1.3, Math.PI * 1.72);
    ctx.strokeStyle = tintA(tint(hair, 0.65), 0.42); ctx.lineWidth = r * 0.13; ctx.lineCap = 'round'; ctx.stroke();
    return;
  }
  // human, elf, dwarf, troll (non-mohawk), others: swept cap of hair with a fringe
  const long = style ? style === 'long' || style === 'wavy' : race === 'elf' || L.longHair;
  if (style === 'ponytail' || style === 'braid' || style === 'highpony') drawHairTail(ctx, r, hair, hb, t, style);
  if (style === 'pigtails') lock(-0.95, 0.0, -1.3, 0.7, -1.2 + sway / r, 1.45, 0.3); // the far tail
  if (style === 'locs') for (const [x0, x1, y1] of [[-0.95, -1.25, 1.35], [-0.7, -0.95, 1.6], [-0.45, -0.6, 1.45]]) lock(x0, -0.3, x1 - 0.05, 0.6, x1 + sway / r, y1, 0.27);
  ctx.beginPath();
  ctx.arc(-r * 0.05, -r * 0.08, r * 1.16, Math.PI * 0.9, Math.PI * 1.9);
  if (style === 'fringe') { // heavy bangs cut straight across the brow, the sides to the jaw
    for (const [px, py] of [[1.04, -0.2], [0.9, -0.3], [0.78, -0.17], [0.62, -0.3], [0.48, -0.16], [0.36, -0.3]]) ctx.lineTo(r * px, r * py);
    ctx.quadraticCurveTo(r * 0.16, r * 0.1, r * 0.2, r * 0.62);
    ctx.quadraticCurveTo(-r * 0.3, r * 1.0, -r * 1.02, r * 0.9); ctx.quadraticCurveTo(-r * 1.3, r * 0.6, -r * 1.153, r * 0.278);
  } else {
    ctx.quadraticCurveTo(r * 1.08, -r * 0.2, r * 0.82, -r * 0.3);   // fringe tip
    if (style === 'bob') { // cut level at the jaw, a lock curling forward on the cheek
      ctx.quadraticCurveTo(r * 0.55, -r * 0.55, r * 0.3, -r * 0.42);
      ctx.quadraticCurveTo(r * 0.1, r * 0.2, r * 0.3, r * 0.84);
      ctx.quadraticCurveTo(-r * 0.3, r * 1.06, -r * 1.0, r * 0.86); ctx.quadraticCurveTo(-r * 1.34, r * 0.6, -r * 1.153, r * 0.278);
    } else {
      ctx.quadraticCurveTo(r * 0.55, -r * 0.55, r * 0.2, -r * 0.45);
      ctx.quadraticCurveTo(-r * 0.3, -r * 0.45, -r * 0.42, r * (long ? 0.2 : -0.05));
      ctx.lineTo(-r * (long ? 0.55 : 0.75), r * (long ? 0.95 : 0.35));
      ctx.lineTo(-r * 1.05, r * (long ? 0.85 : 0.1));
    }
  }
  ctx.closePath();
  ctx.fillStyle = hb(r * 0.4, -r * 1.1, -r, r * 0.5); ctx.fill(); ink(ctx);
  if (style === 'bob' || style === 'fringe') strands([[-0.75, -0.1, -0.9, 0.4, -0.7, 0.8], [-0.2, -0.3, -0.35, 0.3, -0.15, 0.85]]);
  strands([[-0.7, -0.6, -0.2, -1.0, 0.45, -0.75], [-0.85, -0.1, -0.5, -0.65, 0.0, -0.85]]);
  // a band of shine across the crown
  ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.08, r * 0.86, Math.PI * 1.28, Math.PI * 1.68);
  ctx.strokeStyle = tintA(tint(hair, 0.65), 0.42); ctx.lineWidth = r * 0.15; ctx.lineCap = 'round'; ctx.stroke();
  if (style === 'bun') {
    blob(ctx, -r * 0.5, -r * 1.12, r * 0.4, r * 0.34, hair);
    ctx.strokeStyle = tintA(tint(hair, 0.35), 0.55); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(-r * 0.5, -r * 1.12, r * 0.22, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  }
  if (style === 'highpony') blob(ctx, -r * 0.62, -r * 1.02, r * 0.2, r * 0.16, tint(hair, -0.38), -0.5); // the tie
  if (style === 'pigtails') { // the near tail, tied behind the ear
    ctx.beginPath(); ctx.moveTo(-r * 0.66, r * 0.1);
    ctx.bezierCurveTo(-r * 1.02, r * 0.5, -r * 0.98 + sway, r * 1.2, -r * 0.6 + sway, r * 1.75);
    ctx.bezierCurveTo(-r * 0.42 + sway, r * 1.2, -r * 0.3, r * 0.6, -r * 0.38, r * 0.1); ctx.closePath();
    ctx.fillStyle = hb(-r * 0.3, 0, -r, r * 1.7); ctx.fill(); ink(ctx);
    strands([[-0.55, 0.3, -0.75, 0.9, -0.6 + sway / r, 1.5]]);
    blob(ctx, -r * 0.52, r * 0.16, r * 0.19, r * 0.13, tint(hair, -0.38));
  }
  if (style === 'sidebraid') { // a braid brought forward over the shoulder
    for (let i = 0; i < 6; i++) {
      const k = i / 5, x = r * (-0.3 + k * 1.0) + sway * k, y = r * (0.42 + k * 1.5);
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.55 + (i % 2 ? 0.4 : -0.4));
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.19, r * 0.25, 0, 0, TAU);
      ctx.fillStyle = hb(0, -r * 0.25, 0, r * 0.25); ctx.fill(); ink(ctx, 0.9);
      ctx.restore();
    }
    const ex = r * 0.78 + sway, ey = r * 2.12;
    blob(ctx, ex, ey - r * 0.1, r * 0.1, r * 0.08, tint(hair, -0.38));
    ctx.beginPath(); ctx.moveTo(ex - r * 0.12, ey - r * 0.03); ctx.lineTo(ex + r * 0.04, ey + r * 0.3); ctx.lineTo(ex + r * 0.14, ey - r * 0.03); ctx.closePath();
    ctx.fillStyle = hair; ctx.fill(); ink(ctx, 0.8);
  }
  if (style === 'locs') { // two locks falling in front of the ear, each with a bead
    lock(-0.25, -0.35, -0.42, 0.5, -0.3 + sway / r, 1.25, 0.25); lock(0.05, -0.4, -0.02, 0.2, 0.08, 0.8, 0.22);
    circle(ctx, r * (-0.31) + sway, r * 1.05, r * 0.1, '#d8b860'); circle(ctx, r * 0.07, r * 0.62, r * 0.09, '#d8b860');
  }
  if (style === 'wavy') { // a wave of it brought forward of the ear
    ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.3);
    ctx.bezierCurveTo(-r * 0.05, r * 0.2, -r * 0.5, r * 0.7, -r * 0.2 + sway, r * 1.35);
    ctx.bezierCurveTo(-r * 0.75, r * 0.9, -r * 0.4, r * 0.3, -r * 0.7, -r * 0.2); ctx.closePath();
    ctx.fillStyle = hb(-r * 0.2, -r * 0.3, -r * 0.7, r * 1.3); ctx.fill(); ink(ctx, 0.9);
  }
}

// A ponytail or a braid falling from the back of the head (drawn before the cap so it tucks under it).
function drawHairTail(ctx, r, hair, hb, t, style) {
  const sway = Math.sin(t * 2.2) * r * 0.08;
  if (style === 'highpony') { // gathered at the crown: up, back and down in an arc
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 1.02);
    ctx.bezierCurveTo(-r * 1.35, -r * 1.75, -r * 2.15 + sway, -r * 0.6, -r * 1.75 + sway, r * 0.8);
    ctx.bezierCurveTo(-r * 1.62 + sway, r * 0.05, -r * 1.25, -r * 0.7, -r * 0.78, -r * 0.72);
    ctx.closePath();
    ctx.fillStyle = hb(-r * 0.6, -r * 1.3, -r * 1.8, r * 0.8); ctx.fill(); ink(ctx);
    ctx.strokeStyle = tintA(tint(hair, 0.35), 0.55); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 1.0); ctx.bezierCurveTo(-r * 1.4, -r * 1.2, -r * 1.85 + sway, -r * 0.4, -r * 1.7 + sway, r * 0.5); ctx.stroke();
    return;
  }
  if (style === 'ponytail') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.86, -r * 0.5);
    ctx.bezierCurveTo(-r * 1.65, -r * 0.55, -r * 1.95 + sway, r * 0.3, -r * 1.55 + sway, r * 1.05);
    ctx.bezierCurveTo(-r * 1.4 + sway, r * 0.55, -r * 1.1, r * 0.1, -r * 0.8, -r * 0.08);
    ctx.closePath();
    ctx.fillStyle = hb(-r, -r * 0.5, -r * 1.3, r * 1.3); ctx.fill(); ink(ctx);
    blob(ctx, -r * 0.92, -r * 0.3, r * 0.17, r * 0.22, tint(hair, -0.35)); // the tie
    return;
  }
  // braid: a chain of plaits down the back, ending in a small tuft
  for (let i = 0; i < 5; i++) {
    const k = i / 4, x = -r * (0.95 + k * 0.18) + sway * k, y = r * (0.0 + k * 1.35);
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.25 + (i % 2 ? 0.35 : -0.35));
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.2, r * 0.27, 0, 0, TAU);
    ctx.fillStyle = hb(0, -r * 0.27, 0, r * 0.27); ctx.fill(); ink(ctx, 0.9);
    ctx.restore();
  }
  const ex = -r * 1.13 + sway, ey = r * 1.6;
  blob(ctx, ex, ey - r * 0.12, r * 0.1, r * 0.08, tint(hair, -0.35));
  ctx.beginPath(); ctx.moveTo(ex - r * 0.12, ey - r * 0.05); ctx.lineTo(ex, ey + r * 0.3); ctx.lineTo(ex + r * 0.12, ey - r * 0.05); ctx.closePath();
  ctx.fillStyle = hair; ctx.fill(); ink(ctx, 0.8);
}

// ------------------------------------------------------------------ gear
function drawWeapon(ctx, w, hand, H, P, back) {
  const key = w.art || w.sub;
  const img = typeof Icons !== 'undefined' && Icons.art ? Icons.art[key] || Icons.art[w.sub] : null;
  const grip = WEAPON_GRIP[key] || WEAPON_GRIP[w.sub];
  if (!img || !grip) { drawWeaponClassic(ctx, w, hand, H, P, back); return; }
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const gx = grip[0] * iw, gy = grip[1] * ih, tx = grip[2] * iw, ty = grip[3] * ih;
  const vlen = Math.hypot(tx - gx, ty - gy);
  // Preserve the grip spacing of bows, staves and two-handers.
  const tier = typeof lookTierOf === 'function' ? lookTierOf(key) : 0;
  const blade = ['sword','axe','dagger','mace'].includes(w.sub);
  const len = H * (WEAPON_LEN[w.sub] || 0.45) * (blade ? [1,.90,.95,1,1.04,1.09][tier] : 1);
  const s = len / vlen;
  ctx.save();
  ctx.translate(hand.x, hand.y);
  if (w.sub === 'bow') {
    // Carried, the bow hangs low at the side, lying almost level: front limb a little raised,
    // string on top. In a jump it swings up towards upright; drawn or mid-cast it stands upright.
    const carry = P.air ? BOW_CARRY_AIR : BOW_CARRY, bowRot = P.cast ? lerp(carry, 0.22, castRaise(P)) : lerp(carry, 0, bowAim(P));
    ctx.rotate(bowRot);
    // bow stands upright in the hand (grip-to-tip pointing up), the wood
    // facing forward: mirror first, then turn, so the axis stays upright
    if (grip[4]) ctx.scale(-1, 1);
    ctx.rotate(-Math.PI / 2 - Math.atan2(ty - gy, tx - gx));
    // a rare or better bow glows as other weapons do; a fifth-tier one in its own element
    // (only faintly while it rests across the hips, so the light does not wash over the body)
    const bel = lookLight(key), bt = (P && P.t) || 0, held = bowAim(P) > 0.5 || castRaise(P) > 0.5;
    if (bel) { ctx.shadowColor = held ? bel : tintA(bel, 0.5); ctx.shadowBlur = held ? 8 + 4 * Math.sin(bt * 4.2) : 3; }
    else if (w.q >= 3) { ctx.shadowColor = held ? QUALITY[w.q].color : tintA(QUALITY[w.q].color, 0.5); ctx.shadowBlur = held ? (w.q === 3 ? 3 : 6) + 1.5 * Math.sin(bt * 4) : 2; }
    ctx.drawImage(img, -gx * s, -gy * s, iw * s, ih * s);
    if (bel) { ctx.shadowBlur = 0; ctx.rotate(Math.PI / 2 + Math.atan2(ty - gy, tx - gx)); lookAura(ctx, lookElement(key), bel, 'bow', vlen * s, bt, held ? 1 : 0.5); }
    ctx.restore();
    if (bowAim(P) > 0.5 && P.nock && P.atk < 0.5) {
      // arrow on the string, drawn back until it is loosed
      const k = bowPull(P);
      ctx.save(); ctx.translate(hand.x, hand.y); ctx.rotate(bowRot);
      ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-H * 0.2 * k - 4, 0); ctx.lineTo(H * 0.16, 0); ctx.stroke();
      ctx.fillStyle = '#d0d0d8'; ctx.beginPath(); ctx.moveTo(H * 0.16, -2.2); ctx.lineTo(H * 0.2, 0); ctx.lineTo(H * 0.16, 2.2); ctx.fill();
      ctx.restore();
    }
    return;
  }
  if (w.sub === 'staff') {
    const melee = P.atk >= 0 && !P.ranged, sr = melee ? lerp(0.12, Math.PI - (hand.a + 1.4), swingPose(P)) : P.mv && P.mv.m.whirl ? lerp(lerp(0.12, 0.32, castRaise(P)), Math.PI - hand.a, whirlHold(P.mv.m.whirl, P.mv.u)) : lerp(0.12, 0.32, castRaise(P));
    ctx.rotate(sr);
    bladeSweepAt(w, hand, sr, len);
  } else {
    // blades and hafts are gripped across the forearm; an off-hand stab levels the blade at the enemy
    const thrust = P.atk >= 0 && !P.off && !P.ranged && P.combo === 2 && !hand.wa && w.sub !== 'rod' && w.sub !== 'pick' && w.sub !== 'sickle';
    const stab = (back && P.off) || thrust ? (P.atk >= 0 ? easeStep(0.08, 0.36, P.atk) * (1 - easeStep(0.72, 1, P.atk)) : 0) : 0;
    let turn = lerp(Math.PI - (hand.wa != null ? hand.wa : hand.a + 1.4), Math.PI / 2, stab); // wa: a two-handed blow sets the blade's angle itself
    if (P.mv && P.mv.m.whirl) turn = lerp(turn, Math.PI - hand.a, whirlHold(P.mv.m.whirl, P.mv.u)); // a whirl: the blade held out along the arm, flat
    ctx.rotate(turn);
    bladeSweepAt(w, hand, turn, len);
    // the rod's painted tip lies len along the turned -y axis from the hand
    if (w.sub === 'rod' && !back && RodTip.want) {
      RodTip.x = RodTip.ox + RodTip.sx * (hand.x + Math.sin(turn) * len); RodTip.y = RodTip.oy + RodTip.sy * (hand.y - Math.cos(turn) * len); RodTip.on = true;
    }
  }
  // in this frame the weapon points along -y
  ctx.rotate(-Math.PI / 2 - Math.atan2(ty - gy, tx - gx));
  // the first axe paintings have the blade on the wrong side of the haft: flip the image
  // across the haft line (butt to grip, listed after the tip) so the pose stays and the edge faces out
  if ((w.sub === 'axe' || w.sub === 'sickle') && grip.length > 5) {
    const phi = Math.atan2(gy - grip[5] * ih, gx - grip[4] * iw);
    ctx.rotate(phi); ctx.scale(1, -1); ctx.rotate(-phi);
  }
  if (WEAPON_FLIP[key]) { const phi = Math.atan2(ty - gy, tx - gx); ctx.rotate(phi); ctx.scale(1, -1); ctx.rotate(-phi); }
  // rare and better weapons glow in their quality's colour, pulsing; epic and legendary ones sparkle at the tip
  const pt = (P && P.t) || 0;
  if (w.q >= 3) { ctx.shadowColor = QUALITY[w.q].color; ctx.shadowBlur = (w.q === 3 ? 3 : 6) + 1.5 * Math.sin(pt * 4); }
  // a fifth-tier look glows in its own element instead, and carries a little of it in the air
  const el = lookLight(key);
  if (el) { ctx.shadowColor = el; ctx.shadowBlur = 8 + 4 * Math.sin(pt * 4.2); }
  // the far weapon in shade (a kept darker copy: js/render/sprites.js filteredImage)
  const shade = back && typeof filteredImage === 'function' && typeof document !== 'undefined' ? filteredImage(img, 0, 0, iw, ih, 'brightness(0.78)') : null;
  if (shade) ctx.drawImage(shade, -gx * s, -gy * s, iw * s, ih * s);
  else { if (back) ctx.filter = 'brightness(0.78)'; ctx.drawImage(img, -gx * s, -gy * s, iw * s, ih * s); }
  // (the sparks are drawn along the weapon: turn back from the painting's frame to the one that points along -y)
  if (el && !back) { ctx.shadowBlur = 0; ctx.rotate(Math.PI / 2 + Math.atan2(ty - gy, tx - gx)); lookAura(ctx, lookElement(key), el, w.sub, vlen * s, pt); }
  else if (w.q >= 4 && !back) {
    ctx.shadowBlur = 0; ctx.rotate(Math.PI / 2 + Math.atan2(ty - gy, tx - gx));
    const L = Math.hypot(tx - gx, ty - gy) * s, sk = 1.5 * moteScale(w.sub, L); // (smaller on a short blade, so they do not hide it)
    for (let i = 0; i < 2; i++) { const k = ((pt * 0.7 + i * 0.5) % 1); sparkle(ctx, 0, -L * (0.35 + 0.6 * k), sk, QUALITY[w.q].color, Math.sin(k * Math.PI)); }
  }
  ctx.restore();
}

// back: the character faces left, so we see the inside of the shield (its
// painted back: lining, arm straps and grip) instead of its face. The canvas
// is already mirrored then, which turns the outline the right way round.
function drawShield(ctx, sh, x, y, H, back) {
  const art = typeof Icons !== 'undefined' && Icons.art ? Icons.art : null;
  const key = sh.art || 'shield';
  const img = art ? (back && art[key + '_back']) || art[key] : null;
  if (!img) { drawShieldClassic(ctx, sh, x, y, H); return; }
  // a round shield stands 0.4 of the body high; a narrower one, kite or tower, stands taller, up to a
  // half, so that it covers about as much of its bearer (measured on its face, so the back matches)
  const face = art[key] || img, ratio = face.naturalWidth / face.naturalHeight;
  const h = H * clamp(0.4 * Math.sqrt(0.9 / ratio), 0.4, 0.5), w = (h * img.naturalWidth) / img.naturalHeight;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.08);
  const el = lookLight(key); // a fifth-tier shield stands in a faint light of its element
  if (el) { const r = h * 0.86; ctx.globalAlpha = 0.5; ctx.drawImage(glowSprite(el), -r, -r, r * 2, r * 2); ctx.globalAlpha = 1; }
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

// ---- the light of the look ladder's fifth tier (js/data/looks.js)
// The colour a look shines in, or null for the first four tiers, which stay plain.
function lookLight(key) {
  const el = typeof lookElement === 'function' && typeof document !== 'undefined' ? lookElement(key) : null;
  return el ? ELEMENT_LIGHT[el] : null;
}
// A soft round light in a colour, painted once and kept.
const _glowSprites = new Map();
function glowSprite(col) {
  let cv = _glowSprites.get(col);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, tintA(col, 0.55)); g.addColorStop(0.45, tintA(col, 0.22)); g.addColorStop(1, tintA(col, 0));
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    _glowSprites.set(col, cv);
  }
  return cv;
}
// Where along a weapon its head or the heart of its blade lies (grip 0, tip 1).
const AURA_AT = { sword: 0.6, greatsword: 0.6, dagger: 0.62, axe: 0.8, mace: 0.84, greatmace: 0.84, staff: 0.9, bow: 0 };
// The motes of a fifth-tier weapon, drawn in the weapon's own frame (grip at the origin, tip at -len):
// a soft light at its head and three small sparks that move as its element does. flame: embers that
// rise off the head; frost: glints that settle down the blade; storm: quick flickers anywhere along it;
// shadow and life: motes that circle the weapon; dawn: slow twinkles around the head.
const AURA_LOOP = TAU / 2.992; // the idle breathing loop's length, so the motes loop with it
// How large sparks and motes are on a weapon of this length: full on a sword or longer, smaller on a
// dagger, a mace or an axe, so that a short blade is not hidden under them (a bow's play along its limbs).
function moteScale(sub, len) { return sub === 'bow' ? 1 : clamp(len / 34, 0.55, 1); }
// dim: how strong the light is (a bow at rest carries half of it)
function lookAura(ctx, el, col, sub, len, t, dim) {
  if (typeof document === 'undefined') return;
  const at = AURA_AT[sub] == null ? 0.6 : AURA_AT[sub], hy = -len * at, bow = sub === 'bow', ms = moteScale(sub, len), da = dim == null ? 1 : dim;
  const r = clamp(len * 0.3, 7 * ms, 12) * (1 + 0.1 * Math.sin(t * AURA_LOOP * 2));
  ctx.globalAlpha = 0.55 * da; ctx.drawImage(glowSprite(col), -r, hy - r, r * 2, r * 2); ctx.globalAlpha = 1;
  const ph = t / 2.992;
  for (let i = 0; i < 3; i++) {
    const k = (ph * (el === 'storm' ? 3 : 2) + i / 3) % 1, a = Math.sin(k * Math.PI);
    let x, y, sz = 1.5;
    // a bow's motes play along both limbs, the others about the head
    const span = bow ? (i - 1) * len * 0.8 : 0;
    if (el === 'flame') { x = Math.sin(k * 5 + i * 2.1) * len * 0.07; y = hy + span - k * len * 0.3; sz = 1.7 - k * 0.6; }
    else if (el === 'frost') { x = (i - 1) * len * 0.05; y = hy + span + (k - 0.3) * len * 0.3; sz = 1.3; }
    else if (el === 'storm') { const j = Math.floor(ph * 3 + i / 3) * 7 + i * 3; x = (((j * 37) % 11) / 11 - 0.5) * len * 0.16; y = bow ? (((j * 53) % 13) / 13 - 0.5) * len * 1.7 : -len * (0.3 + (((j * 53) % 13) / 13) * 0.68); sz = 1.9; }
    else if (el === 'dawn') { const an = i * 2.1 + ph * TAU; x = Math.cos(an) * len * 0.13; y = hy + span * 0.6 + Math.sin(an) * len * 0.13; sz = 1.6; }
    else { const an = k * TAU + i * 2.1; x = Math.sin(an) * len * 0.11; y = hy + span * 0.7 + (0.5 - k) * len * 0.34; sz = 1.3 + 0.4 * Math.cos(an); }
    lookMote(ctx, x, y, sz * ms, col, a * da);
  }
}
// One mote: a small light in the element's colour with a pale four-pointed glint in it.
function lookMote(ctx, x, y, s, col, a) {
  if (a <= 0.02) return;
  const r = s * 2.6;
  ctx.globalAlpha = a; ctx.drawImage(glowSprite(col), x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = '#fffbe8'; ctx.beginPath();
  ctx.moveTo(x, y - s * 1.5); ctx.quadraticCurveTo(x + s * 0.2, y - s * 0.2, x + s * 1.5, y); ctx.quadraticCurveTo(x + s * 0.2, y + s * 0.2, x, y + s * 1.5);
  ctx.quadraticCurveTo(x - s * 0.2, y + s * 0.2, x - s * 1.5, y); ctx.quadraticCurveTo(x - s * 0.2, y - s * 0.2, x, y - s * 1.5); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawOrb(ctx, x, y, H, c, t, art, q) {
  const yy = y + Math.sin(t * 3) * 2, gr = H * 0.17 * (1 + (q >= 3 ? 0.2 : 0.08) * Math.sin(t * 4));
  // a hero's piece shines with its own light (a book or a stone with none; js/data/looks.js); a creature's orb in its colour
  const lit = art && typeof orbLight === 'function' && typeof document !== 'undefined' ? orbLight(art) : null, el = lit ? lookLight(art) : null;
  if (lit) { if (lit[1] > 0) { const r = gr * 1.25; ctx.globalAlpha = lit[1]; ctx.drawImage(glowSprite(lit[0]), x - r, yy - r, r * 2, r * 2); ctx.globalAlpha = 1; } }
  else {
  const glow = ctx.createRadialGradient(x, yy, 0, x, yy, gr);
  glow.addColorStop(0, tintA(c || '#a080ff', 0.6)); glow.addColorStop(1, tintA(c || '#a080ff', 0));
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, yy, gr, 0, TAU); ctx.fill();
  }
  const img = typeof Icons !== 'undefined' && Icons.art ? Icons.art[art || 'orb'] : null;
  if (img) {
    // every piece covers about the same area, wide book or tall lantern, centred over the hand
    const s = H * 0.19, iw = img.naturalWidth, ih = img.naturalHeight, ar = Math.sqrt(iw * ih), dw = (s * iw) / ar, dh = (s * ih) / ar;
    ctx.drawImage(img, x - dw / 2, yy - dh / 2, dw, dh);
    if (el) for (let i = 0; i < 2; i++) { const an = (t / 2.992) * TAU + i * Math.PI; lookMote(ctx, x + Math.cos(an) * s * 0.62, yy + Math.sin(an) * s * 0.3, 1.3, lit[0], 0.5 + 0.5 * Math.sin(an * 2 + i)); }
    return;
  }
  const r = H * 0.07;
  const g = ctx.createRadialGradient(x, yy, 0, x, yy, r * 2.2);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, c); g.addColorStop(1, tintA(c, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, yy, r * 2.2, 0, TAU); ctx.fill();
}

// Standing characters (townsfolk, an idle player) are drawn once per breathing
// frame into a small bitmap and reused, so a busy town costs a handful of
// image copies a frame. `key` names the look; the device scale is added here.
const _heroCache = new Map();
function drawHumanoidCached(ctx, L, P, key) {
  if (typeof document === 'undefined') { drawHumanoid(ctx, L, P); return; }
  const m = ctx.getTransform();
  const k = Math.hypot(m.a, m.b);
  const H = 62 * (L.h || 1);
  const bx = -H * 0.95, by = -H * 1.52, bw = H * 1.9, bh = H * 1.64; // room above for raised hands, plumes and horns
  const ck = key + '|' + Math.round(k * 16);
  let cv = _heroCache.get(ck);
  if (!cv) {
    if (_heroCache.size > 220) _heroCache.clear();
    cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(bw * k)); cv.height = Math.max(1, Math.ceil(bh * k));
    const c = cv.getContext('2d');
    c.scale(k, k); c.translate(-bx, -by);
    drawHumanoid(c, L, P);
    paintFinish(cv, c);
    _heroCache.set(ck, cv);
  }
  if (typeof drawImageF === 'function') drawImageF(ctx, cv, 0, 0, cv.width, cv.height, bx, by, bw, bh); else ctx.drawImage(cv, bx, by, bw, bh);
}

// A painted finish over a drawn character, to sit with the painted world: warm light from the
// upper left, cool shade to the lower right and under the feet, and a faint brush texture. It only touches pixels the character already covers (source-atop).
let _grain = null;
function paintGrain() {
  if (_grain || typeof document === 'undefined') return _grain;
  const g = document.createElement('canvas'); g.width = g.height = 96;
  const c = g.getContext('2d'), R = makeRng('grain');
  for (let i = 0; i < 900; i++) {
    const v = R.r(0, 1) < 0.5 ? 255 : 0;
    c.fillStyle = `rgba(${v},${v},${v},${R.r(0.06, 0.16).toFixed(3)})`;
    c.fillRect(R.r(0, 96), R.r(0, 96), R.r(1, 3.5), R.r(1, 2.2));
  }
  return (_grain = g);
}
function paintFinish(cv, c) {
  const w = cv.width, h = cv.height, f = finishLayer(w, h);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  if (f) c.drawImage(f, 0, 0); else finishFill(c, w, h);
  c.globalCompositeOperation = 'source-over';
  c.restore();
}
// The finish's three layers (the light, the shade under the feet, the grain), laid over each other
// once per size: laid atop a character in one copy they give the same pixels as one after another
// (source-atop keeps the character's own coverage either way), at a fraction of the cost.
function finishFill(c, w, h) {
  const lg = c.createLinearGradient(w * 0.2, h * 0.15, w * 0.8, h * 0.95);
  lg.addColorStop(0, 'rgba(255,232,190,0.28)'); lg.addColorStop(0.42, 'rgba(255,232,190,0)');
  lg.addColorStop(0.62, 'rgba(30,24,60,0)'); lg.addColorStop(1, 'rgba(30,24,60,0.42)');
  c.fillStyle = lg; c.fillRect(0, 0, w, h);
  const vg = c.createLinearGradient(0, h * 0.72, 0, h);
  vg.addColorStop(0, 'rgba(20,16,30,0)'); vg.addColorStop(1, 'rgba(20,16,30,0.3)');
  c.fillStyle = vg; c.fillRect(0, 0, w, h);
  const gr = paintGrain();
  if (gr) { c.fillStyle = c.createPattern(gr, 'repeat'); c.fillRect(0, 0, w, h); }
}
const _finish = new Map();
function finishLayer(w, h) {
  if (typeof document === 'undefined') return null;
  const key = w + 'x' + h;
  let f = _finish.get(key);
  if (f) { _finish.delete(key); _finish.set(key, f); return f; } // the most recent last
  if (_finish.size >= 12) _finish.delete(_finish.keys().next().value);
  f = document.createElement('canvas'); f.width = w; f.height = h;
  finishFill(f.getContext('2d'), w, h);
  _finish.set(key, f);
  return f;
}
// The live poses (attacks, casts, jumps) drawn through a scratch canvas with the same finish.
let _liveCv = null, _liveF = null;
function drawHumanoidLive(ctx, L, P) {
  if (typeof document === 'undefined') { drawHumanoid(ctx, L, P); return; }
  const m = ctx.getTransform(), k = Math.hypot(m.a, m.b);
  const H = 62 * (L.h || 1), bx = -H * 1.6, by = -H * 1.7, bw = H * 3.2, bh = H * 2.0;
  const cv = _liveCv || (_liveCv = document.createElement('canvas'));
  const W = Math.max(1, Math.ceil(bw * k)), Hh = Math.max(1, Math.ceil(bh * k));
  if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
  const c = cv.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, Hh);
  c.scale(k, k); c.translate(-bx, -by);
  drawHumanoid(c, L, P);
  paintFinish(cv, c);
  // a hurt flash: filtered here, on the hero's own small canvas, rather than on the whole screen's
  const f = ctx.filter;
  if (f && f !== 'none') {
    const fc = _liveF || (_liveF = document.createElement('canvas'));
    if (fc.width !== W || fc.height !== Hh) { fc.width = W; fc.height = Hh; }
    const x = fc.getContext('2d'); x.clearRect(0, 0, W, Hh); x.filter = f; x.drawImage(cv, 0, 0); x.filter = 'none';
    ctx.filter = 'none'; ctx.drawImage(fc, bx, by, bw, bh); ctx.filter = f;
    return;
  }
  ctx.drawImage(cv, bx, by, bw, bh);
}
// A blow, standing: its frames are kept too, so a fight costs an image copy a frame instead of the whole
// hero drawn again. The blow's progress is stepped finer than a 60 Hz screen shows it (POSE_STEPS a
// blow) and its breath held still for it (under half a pixel of the bob). Each frame is trimmed to what
// it covers, and the frames kept stay inside a memory budget set by the graphics setting (gfxPoseBudget).
const POSE_STEPS = 40;
const _poseCache = new Map();
let _poseBytes = 0, _poseCv = null;
function poseStep(atk) { return Math.min(POSE_STEPS - 1, Math.floor(clamp(atk, 0, 0.9999) * POSE_STEPS)); }
function drawHumanoidPose(ctx, L, P, key) {
  if (typeof document === 'undefined') { drawHumanoid(ctx, L, P); return; }
  const m = ctx.getTransform(), k = Math.hypot(m.a, m.b);
  const ck = key + '|' + Math.round(k * 16);
  let f = _poseCache.get(ck);
  if (f) { _poseCache.delete(ck); _poseCache.set(ck, f); } // the most recent last
  else {
    const H = 62 * (L.h || 1), bx = -H * 1.6, by = -H * 1.7, bw = H * 3.2, bh = H * 2.0;
    const W = Math.max(1, Math.ceil(bw * k)), Hh = Math.max(1, Math.ceil(bh * k));
    const cv = _poseCv || (_poseCv = document.createElement('canvas'));
    if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
    // drawn, then trimmed to the pixels it covers (and a pixel round them); a phone short of memory may
    // refuse the scratch canvas or the read, and then the blow is drawn as it is, not kept
    let d = null;
    try {
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, Hh);
      c.scale(k, k); c.translate(-bx, -by);
      drawHumanoid(c, L, P);
      paintFinish(cv, c);
      d = c.getImageData(0, 0, W, Hh).data;
    } catch (e) { d = null; }
    if (!d) { drawHumanoidLive(ctx, L, P); return; }
    let x0 = W, y0 = Hh, x1 = -1, y1 = -1;
    for (let y = 0; y < Hh; y++) {
      const row = y * W * 4;
      for (let x = 0; x < W; x++) if (d[row + x * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    }
    if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(Hh - 1, y1 + 1);
    const tw = x1 - x0 + 1, th = y1 - y0 + 1, out = document.createElement('canvas');
    out.width = tw; out.height = th;
    const oc = out.getContext('2d');
    if (!oc) { drawHumanoidLive(ctx, L, P); return; }
    oc.drawImage(cv, x0, y0, tw, th, 0, 0, tw, th);
    f = { cv: out, x: bx + x0 / k, y: by + y0 / k, w: tw / k, h: th / k, bytes: tw * th * 4 };
    _poseCache.set(ck, f); _poseBytes += f.bytes;
    const budget = typeof gfxPoseBudget === 'function' ? gfxPoseBudget() : 32e6;
    while (_poseBytes > budget && _poseCache.size > 1) { const [kk, old] = _poseCache.entries().next().value; _poseCache.delete(kk); _poseBytes -= old.bytes; }
  }
  if (typeof drawImageF === 'function') drawImageF(ctx, f.cv, 0, 0, f.cv.width, f.cv.height, f.x, f.y, f.w, f.h); else ctx.drawImage(f.cv, f.x, f.y, f.w, f.h);
}
function clearPoseCache() { _poseCache.clear(); _poseBytes = 0; }
// The breathing frame for a time, and the time that frame is drawn at.
function idleFrame(t, frames = 8) { const f = Math.floor(t * frames / 2.992) % frames; return { f, t: f * 2.992 / frames }; }
// The step of a walk cycle, its phase, and a time that loops with it (cape flutter).
const WALK_FRAMES = 24;
function walkFrame(walk) {
  const ph = ((walk % TAU) + TAU) % TAU, f = Math.floor(ph / TAU * WALK_FRAMES) % WALK_FRAMES, w = (f / WALK_FRAMES) * TAU;
  return { f, walk: w, t: w * 2 / 9 };
}
