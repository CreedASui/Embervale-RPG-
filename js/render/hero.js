'use strict';
// Player characters and townsfolk, drawn in code in the style of the painted
// art: every part is a shaded shape with a dark ink outline, lit from the upper
// front. Armor reads by type (robes, stitched leather, chainmail, plate with
// pauldrons), weapons and shields use the painted item icons, and each race has
// its own head, face and hair. Creature-like humanoids (rat, lizard, fish and
// skull heads, wings, bird legs) keep the older drawing in units.js.
// Everything is drawn around the feet at (0,0), facing +x.

const INK = '#1d1511';
const INK_W = 1.25;

// Painted weapon icons: grip and tip/head as fractions of the image, measured
// from assets/icons (blades are painted point-down, hafted weapons head-up).
// Bows add a flag: mirror so the wood faces forward.
const WEAPON_GRIP = {
  sword: [0.839, 0.157, 0.019, 0.978], sword2: [0.85, 0.146, 0.023, 0.983],
  dagger: [0.763, 0.227, 0.021, 0.979], dagger2: [0.787, 0.223, 0.126, 1.043],
  axe: [0.145, 0.806, 0.65, -0.028], axe2: [0.131, 0.822, 0.789, 0.08],
  mace: [0.176, 0.817, 0.906, 0.077], mace2: [0.157, 0.822, 0.899, 0.021],
  staff: [0.369, 0.639, 0.933, 0.03], staff2: [0.33, 0.63, 0.845, 0.014],
  bow: [0.374, 0.422, 0.845, -0.052, 1], bow2: [0.365, 0.452, 0.824, -0.028, 1],
  // epic (3) and legendary (4)
  sword3: [0.835, 0.137, 0.112, 1.046], sword4: [0.844, 0.148, 0.061, 1.009],
  dagger3: [0.787, 0.223, 0.122, 1.043], dagger4: [0.785, 0.221, 0.071, 1.01],
  axe3: [0.127, 0.823, 0.769, 0.089], axe4: [0.072, 0.763, 0.846, 0.096],
  mace3: [0.205, 0.843, 0.882, 0.01], mace4: [0.155, 0.826, 0.824, 0.047],
  staff3: [0.324, 0.633, 0.778, 0.011], staff4: [0.354, 0.634, 0.809, -0.004],
  bow3: [0.359, 0.436, 0.745, -0.062, 1], bow4: [0.393, 0.445, 0.826, -0.028, 1],
};
// Grip-to-tip length per weapon type, in body heights.
const WEAPON_LEN = { sword: 0.5, dagger: 0.28, axe: 0.44, mace: 0.42, staff: 0.6, bow: 0.34 };

const RACE_EYES = { human: '#4a6aa0', dwarf: '#5a4428', elf: '#2f9a78', gnome: '#7a40c0', orc: '#b83020', undead: null, minotaur: '#2a1a10', troll: '#d8a020' };
const CAPE_COLOR = { warrior: '#7e2620', paladin: '#e6dcc0', hunter: '#3e5a2e', shaman: '#2a4a7a' };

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

// Where the head sits, for the portrait.
function heroHeadPos(L) {
  const H = 62 * (L.h || 1);
  const hr = H * 0.096 * (L.head || 1);
  return { y: -H * 0.795 - hr * 0.95, r: hr };
}

function drawHumanoid(ctx, L, P) {
  if (L.headType || L.birdLegs || L.wings) { drawHumanoidClassic(ctx, L, P); return; }
  const H = 62 * (L.h || 1), W = L.w || 1;
  const g = L.gear || {};
  const skin = L.skin || '#e0b090';
  const t = P.t || 0, ph = P.walk || 0;
  const moving = !!P.moving && !P.dead, air = !!P.air;
  const swing = moving ? Math.sin(ph) * 0.62 : 0;
  const bob = moving ? -Math.abs(Math.cos(ph)) * H * 0.024 : Math.sin(t * 2.1) * H * 0.005;
  const hunch = L.hunch ? H * 0.05 : 0;
  const hipY = -H * 0.47 + bob, shY = -H * 0.795 + bob;
  const legLen = H * 0.47;
  const legW = H * 0.118 * W, armW = H * 0.088 * W;
  const tw = H * 0.3 * W;
  const robe = !!L.robe;
  const chestType = L.chestType || (L.helm ? 'plate' : null);
  const legsType = L.legsType || (L.helm ? 'plate' : null);
  const chestCol = g.chest || tint(skin, -0.05);
  const legCol = g.legs || tint(chestCol, -0.15);
  const bootCol = g.feet || tint(legCol, -0.35);
  const sleeveMetal = chestType === 'plate' || chestType === 'mail';
  const lean = moving ? 0.05 : 0;

  ctx.save();
  // ---- cape: hangs from the shoulders, close along the back, down to the calves
  const capeFlow = moving ? 4.5 + Math.sin(t * 9) * 1.6 : air ? 7 : Math.sin(t * 1.6) * 0.8;
  if (L.cape && !P.dead) {
    const cx = hunch * 0.6, flow = capeFlow;
    const top = shY + 1, back = cx - tw * 0.47;
    const hem = -H * 0.17 + bob * 0.4 - (air ? H * 0.05 : 0);
    ctx.beginPath();
    ctx.moveTo(cx + tw * 0.08, top);
    ctx.quadraticCurveTo(cx - tw * 0.25, top - 4, back, top + 3);
    // back edge: falls along the back, then lifts away with the motion
    ctx.bezierCurveTo(back - tw * 0.12, shY + H * 0.14, back - tw * 0.06 - flow * 0.5, hipY, back - tw * 0.16 - flow, hem);
    // hem with a soft wave
    ctx.quadraticCurveTo(back + tw * 0.1 - flow * 0.6, hem + 3, cx - tw * 0.05 - flow * 0.35, hem - 0.5);
    // inner edge, hidden behind the body and legs
    ctx.quadraticCurveTo(cx + tw * 0.08, hipY, cx + tw * 0.08, top);
    ctx.closePath();
    ctx.fillStyle = band(ctx, cx, top, back - tw * 0.2 - flow, hem, tint(L.cape, -0.05), 0.16, -0.38);
    ctx.fill();
    // a few folds
    ctx.strokeStyle = tintA(tint(L.cape, -0.5), 0.5); ctx.lineWidth = 1;
    for (const k of [0.35, 0.7]) {
      ctx.beginPath();
      ctx.moveTo(back + tw * 0.05, shY + H * 0.06 + k * 4);
      ctx.quadraticCurveTo(back - tw * 0.04 - flow * 0.3 * k, hipY, back - tw * 0.1 * k - flow * k, hem - 1.5);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx + tw * 0.08, top);
    ctx.quadraticCurveTo(cx - tw * 0.25, top - 4, back, top + 3);
    ctx.bezierCurveTo(back - tw * 0.12, shY + H * 0.14, back - tw * 0.06 - flow * 0.5, hipY, back - tw * 0.16 - flow, hem);
    ctx.quadraticCurveTo(back + tw * 0.1 - flow * 0.6, hem + 3, cx - tw * 0.05 - flow * 0.35, hem - 0.5);
    ink(ctx);
  }
  // long hair hangs behind the body
  if (L.longHair && !L.helm && !L.hood && !L.hat) {
    const hp = heroHeadPos(L), r = hp.r;
    const hy = hp.y + bob, hx = hunch + H * 0.015 - r * 0.25;
    const sway = moving ? Math.sin(ph) * 2 : Math.sin(t * 1.3) * 0.8;
    ctx.beginPath();
    ctx.moveTo(hx - r * 0.2, hy - r * 0.9);
    ctx.quadraticCurveTo(hx - r * 1.35, hy - r * 0.4, hx - r * 1.1 - sway, shY + H * 0.12);
    ctx.lineTo(hx - r * 0.15 - sway * 0.5, shY + H * 0.09);
    ctx.quadraticCurveTo(hx + r * 0.2, hy + r * 0.4, hx - r * 0.2, hy - r * 0.9);
    ctx.fillStyle = band(ctx, hx, hy - r, hx - r * 1.2, shY + H * 0.1, L.hair || '#3a2a1a');
    ctx.fill(); ink(ctx);
  }

  // ---- limbs
  const leg = (side) => {
    const a = air ? (side > 0 ? 0.6 : -0.28) : swing * side;
    const bend = air ? 0.75 : moving ? Math.max(0, -Math.sin(ph) * side) * 0.65 : 0.02;
    const th = legLen * 0.5;
    const hx = side * H * 0.012;
    const kx = hx + Math.sin(a) * th, ky = hipY + Math.cos(a) * th;
    const fx = kx + Math.sin(a - bend) * th, fy = ky + Math.cos(a - bend) * th;
    const dim = side < 0 ? -0.24 : 0;
    const pants = tint(legCol, dim), boots = tint(bootCol, dim);
    const isPlate = legsType === 'plate';
    seg(ctx, hx, hipY, kx, ky, legW, legW * 0.8, pants, isPlate);
    // shin: boot shaft over the lower half
    const ax = kx + (fx - kx) * 0.82, ay = ky + (fy - ky) * 0.82;
    seg(ctx, kx, ky, ax, ay, legW * 0.8, legW * 0.66, pants, isPlate);
    if (L.horns && !g.feet) {
      // hoof
      ctx.beginPath(); ctx.moveTo(fx - legW * 0.4, fy - legW * 0.5); ctx.lineTo(fx + legW * 0.45, fy - legW * 0.5); ctx.lineTo(fx + legW * 0.55, fy); ctx.lineTo(fx - legW * 0.45, fy); ctx.closePath();
      ctx.fillStyle = tint('#2a2420', dim); ctx.fill(); ink(ctx);
    } else {
      const mx = kx + (fx - kx) * 0.45, my = ky + (fy - ky) * 0.45;
      seg(ctx, mx, my, ax, ay, legW * 0.76, legW * 0.7, boots, isPlate);
      // folded cuff at the top of the shaft
      const cx2 = kx + (fx - kx) * 0.55, cy2 = ky + (fy - ky) * 0.55;
      seg(ctx, mx, my, cx2, cy2, legW * 0.86, legW * 0.84, tint(boots, isPlate ? 0.12 : 0.1), isPlate);
      const fw = legW * (isPlate ? 1.12 : 1.04);
      // the foot turns with the shin around the ankle: toe down as it lifts
      // off behind, toe up as it swings forward to land; the foot carrying
      // the weight stays nearly flat
      const shin = a - bend;
      const rot = clamp(-shin * (bend > 0.05 || air ? 0.95 : 0.3), -0.7, 0.9);
      const py = fy - fw * 0.45;
      ctx.save();
      ctx.translate(fx, py);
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
      if (isPlate || legsType === 'mail') { ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.ellipse(fw * 0.7, fw * 0.12, fw * 0.2, fw * 0.08, -0.3, 0, TAU); ctx.fill(); }
      ctx.restore();
      bootPath(); ink(ctx);
      ctx.restore();
      // blend the shaft into the foot: cover the seam the foot's outline leaves across the ankle
      const jx = kx + (fx - kx) * 0.7, jy = ky + (fy - ky) * 0.7, jw = legW * 0.54;
      const dxj = fx - jx, dyj = py - jy, lj = Math.hypot(dxj, dyj) || 1, nxj = -dyj / lj * jw / 2, nyj = dxj / lj * jw / 2;
      ctx.beginPath(); ctx.moveTo(jx + nxj, jy + nyj); ctx.lineTo(fx + nxj, py + nyj); ctx.lineTo(fx - nxj, py - nyj); ctx.lineTo(jx - nxj, jy - nyj); ctx.closePath();
      ctx.fillStyle = tint(boots, -0.04); ctx.fill();
    }
    if (isPlate) blob(ctx, kx + legW * 0.1, ky, legW * 0.5, legW * 0.42, tint(legCol, dim + 0.1));
  };
  // A shield and a weapon trade hands with the facing: facing right the
  // weapon is in the near hand and the shield on the far arm, behind the body;
  // facing left the near arm carries the shield, face out over the arm, and
  // the far hand the weapon. `wpn` is the arm that holds the weapon.
  const shield = g.offhand && g.offhand.sub === 'shield' ? g.offhand : null;
  const swap = !!(shield && P.back && g.weapon);
  const wpnArm = (front) => (swap ? !front : front);
  // arm angle: 0 = hanging down, PI/2 = forward, PI = straight up
  const armAngle = (front) => {
    const wpn = wpnArm(front);
    if (P.dead) return 0.3;
    if (P.cast) return wpn ? 1.95 + Math.sin(t * 10) * 0.08 : 1.6;
    if (P.atk >= 0 && P.ranged) return front ? 1.57 : 1.3;
    if (P.atk >= 0 && wpn) {
      if (P.atk < 0.4) { const k = P.atk / 0.4; return lerp(3.64, 0.8, k * k * (3 - 2 * k)); }
      return lerp(0.8, 0.17, (P.atk - 0.4) / 0.6);
    }
    return (moving ? -swing * (front ? 1 : -1) * 0.8 : Math.sin(t * 2.1 + (front ? 0 : 1)) * 0.03) + 0.14 + (front ? 0.05 : -0.08);
  };
  const armLen = H * 0.36;
  const arm = (front) => {
    const a = armAngle(front);
    const sx = hunch + (front ? tw * 0.05 : -tw * 0.08), sy = shY + 3;
    const ex = sx + Math.sin(a) * armLen * 0.5, ey = sy + Math.cos(a) * armLen * 0.5;
    const elbow = P.cast || (P.atk >= 0 && P.ranged) ? 0 : P.atk >= 0 && wpnArm(front) ? -0.25 : 0.3;
    const hx = ex + Math.sin(a + elbow) * armLen * 0.5, hy = ey + Math.cos(a + elbow) * armLen * 0.5;
    const dim = front ? 0 : -0.24;
    const sleeve = tint(chestCol, dim);
    seg(ctx, sx, sy, ex, ey, armW * 1.05, armW * 0.86, sleeve, sleeveMetal);
    const fore = chestType === 'leather' || (!chestType && !robe) ? tint(skin, dim) : sleeve;
    seg(ctx, ex, ey, hx, hy, armW * 0.86, armW * 0.72, fore, sleeveMetal);
    if (chestType === 'leather') { // bracer
      const bx = ex + (hx - ex) * 0.55, by = ey + (hy - ey) * 0.55;
      seg(ctx, bx, by, hx - (hx - ex) * 0.08, hy - (hy - ey) * 0.08, armW * 0.85, armW * 0.8, tint(chestCol, dim - 0.15));
    }
    if (robe) { // wide sleeve cuff
      ctx.beginPath(); ctx.ellipse(hx - (hx - ex) * 0.2, hy - (hy - ey) * 0.2, armW * 0.62, armW * 0.42, a + elbow + Math.PI / 2, 0, TAU);
      ctx.fillStyle = tint(chestCol, dim + 0.12); ctx.fill(); ink(ctx);
    }
    return { x: hx, y: hy, a: a + elbow, ex, ey, front, dim };
  };
  const fist = (h) => {
    const hc = g.hands || skin;
    blob(ctx, h.x, h.y, armW * 0.5, armW * 0.46, tint(hc, h.dim), h.a);
  };

  // the shield sits on the forearm, between elbow and hand
  const shieldOn = (h, back) => drawShield(ctx, shield, lerp(h.ex, h.x, 0.6) + tw * 0.12, lerp(h.ey, h.y, 0.6) - H * 0.02, H, back);

  // ---- back layer
  leg(-1);
  const bh = arm(false);
  if (g.weapon && (L.dual || swap)) drawWeapon(ctx, g.weapon, bh, H, P, true);
  fist(bh);
  if (shield && !swap) shieldOn(bh, true); // far arm: we see the inside, mostly hidden by the body
  if (g.offhand && g.offhand.sub === 'orb') drawOrb(ctx, bh.x + 5, bh.y - 12, H, g.offhand.color, t, g.offhand.art);

  // ---- robe skirt behind the front leg
  const hem = -H * 0.05;
  const robeSkirt = (front) => {
    const sw = moving ? swing * 5 : 0;
    ctx.beginPath();
    ctx.moveTo(-tw * 0.46, hipY - 4);
    ctx.lineTo(tw * 0.42, hipY - 4);
    ctx.quadraticCurveTo(tw * 0.62 + sw, hipY + H * 0.2, tw * 0.7 + sw * 1.2, hem);
    ctx.quadraticCurveTo(0, hem + 3, -tw * 0.74 + sw * 0.5, hem);
    ctx.quadraticCurveTo(-tw * 0.6, hipY + H * 0.2, -tw * 0.46, hipY - 4);
    ctx.closePath();
    const c = front ? chestCol : tint(chestCol, -0.2);
    ctx.fillStyle = band(ctx, tw * 0.6, hipY, -tw * 0.7, hem, c, 0.16, -0.35); ctx.fill(); ink(ctx);
    if (front) {
      // folds and a trim along the hem
      ctx.strokeStyle = tintA(tint(c, -0.45), 0.55); ctx.lineWidth = 1;
      for (const k of [-0.25, 0.1, 0.4]) { ctx.beginPath(); ctx.moveTo(tw * k, hipY + 6); ctx.quadraticCurveTo(tw * (k + 0.05) + sw * 0.3, hipY + H * 0.2, tw * (k * 1.5) + sw * 0.8, hem - 2); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-tw * 0.72 + sw * 0.5, hem - 2.5); ctx.quadraticCurveTo(0, hem + 0.5, tw * 0.68 + sw * 1.2, hem - 2.5);
      ctx.strokeStyle = tint(c, 0.45); ctx.lineWidth = 2; ctx.stroke();
    }
  };
  if (robe && !air) robeSkirt(false);
  leg(1);
  if (robe && !air) robeSkirt(true);

  // ---- torso
  ctx.save();
  ctx.translate(hunch * 0.6, 0);
  ctx.rotate(lean);
  const th = hipY - shY;
  const torso = () => {
    ctx.beginPath();
    ctx.moveTo(-tw * 0.44, shY + 3);
    ctx.quadraticCurveTo(-tw * 0.2, shY - 3, tw * 0.1, shY - 2);
    ctx.quadraticCurveTo(tw * 0.52, shY, tw * 0.5, shY + th * 0.32);
    ctx.quadraticCurveTo(tw * 0.48, shY + th * 0.62, tw * 0.36, hipY - 2);
    ctx.lineTo(tw * 0.44, hipY + 6);
    ctx.lineTo(-tw * 0.44, hipY + 6);
    ctx.lineTo(-tw * 0.38, hipY - 2);
    ctx.quadraticCurveTo(-tw * 0.5, shY + th * 0.4, -tw * 0.44, shY + 3);
    ctx.closePath();
  };
  torso();
  const plate = chestType === 'plate';
  ctx.fillStyle = (plate ? metal : band)(ctx, tw * 0.5, shY, -tw * 0.5, hipY, chestCol);
  ctx.fill();
  // armor detail, clipped to the torso
  ctx.save(); torso(); ctx.clip();
  if (chestType === 'mail') {
    ctx.strokeStyle = tintA(tint(chestCol, -0.5), 0.55); ctx.lineWidth = 0.8;
    for (let y = shY + 2, row = 0; y < hipY + 6; y += 2.6, row++) {
      for (let x = -tw * 0.5 + (row % 2) * 1.6; x < tw * 0.55; x += 3.2) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0.1, Math.PI - 0.1); ctx.stroke(); }
    }
    // tabard down the front
    ctx.fillStyle = band(ctx, tw * 0.4, shY, tw * 0.05, hipY, L.tabard || tint(chestCol, -0.1));
    ctx.fillRect(tw * 0.02, shY + th * 0.18, tw * 0.36, th);
  } else if (chestType === 'leather') {
    ctx.setLineDash([2, 2]); ctx.strokeStyle = tintA(tint(chestCol, 0.35), 0.7); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(tw * 0.32, shY + 2); ctx.quadraticCurveTo(tw * 0.42, shY + th * 0.5, tw * 0.28, hipY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-tw * 0.1, shY + th * 0.15); ctx.lineTo(-tw * 0.12, hipY); ctx.stroke();
    ctx.setLineDash([]);
    // shoulder strap
    ctx.strokeStyle = tint(chestCol, -0.35); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-tw * 0.35, shY + 1); ctx.lineTo(tw * 0.45, hipY - 4); ctx.stroke();
  } else if (plate) {
    // breastplate ridge and faulds
    ctx.strokeStyle = tintA(tint(chestCol, -0.55), 0.7); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tw * 0.2, shY + 2); ctx.quadraticCurveTo(tw * 0.32, shY + th * 0.4, tw * 0.15, hipY - th * 0.25); ctx.stroke();
    for (let k = 0; k < 2; k++) { const y = hipY - th * 0.2 + k * th * 0.13; ctx.beginPath(); ctx.moveTo(-tw * 0.5, y); ctx.lineTo(tw * 0.5, y + 1); ctx.stroke(); }
  } else if (!robe) {
    // tunic: neckline and a couple of folds
    ctx.strokeStyle = tintA(tint(chestCol, -0.45), 0.6); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tw * 0.05, shY - 1); ctx.lineTo(tw * 0.22, shY + th * 0.28); ctx.lineTo(tw * 0.36, shY + 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-tw * 0.15, shY + th * 0.45); ctx.quadraticCurveTo(-tw * 0.05, shY + th * 0.7, -tw * 0.2, hipY); ctx.stroke();
  } else {
    // robe: embroidered collar and front panel
    ctx.fillStyle = tint(chestCol, 0.3);
    ctx.fillRect(tw * 0.18, shY, tw * 0.12, th + 6);
  }
  ctx.restore();
  torso(); ink(ctx);
  // belt
  const beltY = hipY - 1;
  ctx.beginPath(); ctx.rect(-tw * 0.44, beltY - 2.2, tw * 0.86, 4.4);
  ctx.fillStyle = band(ctx, 0, beltY - 2, 0, beltY + 2, robe ? tint(chestCol, 0.35) : '#4a3220'); ctx.fill(); ink(ctx, 0.9);
  ctx.beginPath(); ctx.rect(tw * 0.2, beltY - 2.6, 4.4, 5.2); ctx.fillStyle = robe ? tint(chestCol, 0.6) : '#d8b860'; ctx.fill(); ink(ctx, 0.8);
  if (L.glint >= 3) circle(ctx, tw * 0.2 + 2.2, beltY, 1.3, QUALITY[L.glint].color);
  if (L.fur) { ctx.fillStyle = tint(skin, -0.08); for (let i = 0; i < 6; i++) ctx.fillRect(-tw / 2 + i * tw / 6, hipY + 2, 3, 6); }
  ctx.restore();

  // ---- head and neck
  const hp = heroHeadPos(L);
  const hr = hp.r;
  const hx = hunch + H * 0.02 + lean * H * 0.3, hy = hp.y + bob + (L.hunch ? H * 0.03 : 0);
  seg(ctx, hunch * 0.6 + tw * 0.04, shY + 2, hx - hr * 0.1, hy + hr * 0.6, H * 0.075, H * 0.07, tint(skin, -0.12));
  drawHeroHead(ctx, L, hx, hy, hr, P);
  // collar / mantle over the neck joint
  if (plate || chestType === 'mail') {
    ctx.beginPath(); ctx.ellipse(hunch * 0.6 + tw * 0.05, shY + 1, tw * 0.3, H * 0.03, 0, 0, TAU);
    ctx.fillStyle = metal(ctx, 0, shY - 3, 0, shY + 4, chestCol); ctx.fill(); ink(ctx, 1);
  }

  // the cape folds over the back of the shoulders and ties at the collar
  if (L.cape && !P.dead) {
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
  }

  // ---- shield, front arm, weapon, pauldron
  const fh = arm(true);
  if (g.weapon && !swap) drawWeapon(ctx, g.weapon, fh, H, P, false);
  fist(fh);
  if (swap) shieldOn(fh, false); // near arm: the shield's face, over the arm
  if (plate || L.pauldrons) {
    for (const k of [0, 1]) {
      const px = hunch + tw * 0.06, py = shY + 3;
      ctx.beginPath();
      ctx.ellipse(px, py + k * 3, tw * 0.34 - k * 2, H * 0.062 - k * 1.2, -0.25, Math.PI * 0.98, Math.PI * 2.08);
      ctx.closePath();
      ctx.fillStyle = metal(ctx, px - tw * 0.3, py - 6, px + tw * 0.3, py + 6, tint(chestCol, k ? -0.1 : 0.05));
      ctx.fill(); ink(ctx, 1);
    }
  }
  if (P.cast) {
    const c = P.castColor || '#ffffff';
    const gr = ctx.createRadialGradient(fh.x, fh.y, 0, fh.x, fh.y, H * 0.24);
    gr.addColorStop(0, tintA(c, 0.95)); gr.addColorStop(0.4, tintA(c, 0.45)); gr.addColorStop(1, tintA(c, 0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(fh.x, fh.y, H * 0.24, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ heads
function drawHeroHead(ctx, L, x, y, r, P) {
  const skin = L.skin || '#e0b090';
  const race = L.race || 'human';
  const hair = L.hair || '#3a2a1a';
  const covered = L.helm || L.hood || L.hat;
  const t = P.t || 0;
  ctx.save(); ctx.translate(x, y);

  // ---- behind the head: long ears, horns
  if (L.ears === 'long' && !L.helm && !L.hood) {
    const tip = race === 'troll' ? [-r * 1.25, -r * 0.55] : [-r * 1.45, -r * 0.95];
    ctx.beginPath(); ctx.moveTo(-r * 0.05, -r * 0.05); ctx.quadraticCurveTo(-r * 0.7, -r * 0.55, tip[0], tip[1]); ctx.quadraticCurveTo(-r * 0.7, -r * 0.05, -r * 0.05, r * 0.42); ctx.closePath();
    ctx.fillStyle = band(ctx, 0, -r, -r, r * 0.4, tint(skin, -0.06)); ctx.fill(); ink(ctx);
  }
  if (L.ears === 'big' && !L.helm && !L.hood) blob(ctx, -r * 0.45, -r * 0.05, r * 0.58, r * 0.72, tint(skin, -0.06), -0.45);
  const hornBack = () => {
    ctx.beginPath(); ctx.moveTo(-r * 0.35, -r * 0.65); ctx.quadraticCurveTo(-r * 1.5, -r * 1.05, -r * 1.05, -r * 2.05); ctx.quadraticCurveTo(-r * 1.0, -r * 1.2, r * 0.05, -r * 0.8); ctx.closePath();
    ctx.fillStyle = band(ctx, -r, -r * 2, 0, -r * 0.6, '#d8ccb0'); ctx.fill(); ink(ctx);
  };
  if (L.horns && race === 'minotaur') hornBack();

  // ---- head shape
  if (race === 'minotaur') {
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
    const jaw = race === 'orc' || race === 'troll' ? 1.15 : race === 'dwarf' ? 1.05 : race === 'gnome' ? 0.85 : 1;
    ctx.beginPath();
    ctx.arc(0, 0, r, -0.12, 2.45, true);
    ctx.quadraticCurveTo(-r * 0.25, r * 0.9 * jaw, r * 0.35, r * 1.0 * jaw);
    ctx.quadraticCurveTo(r * 0.75, r * 1.02 * jaw, r * 0.88, r * 0.7);
    ctx.lineTo(r * 0.93, r * 0.42);
    ctx.quadraticCurveTo(r * (L.ears === 'big' || race === 'gnome' ? 1.42 : 1.24), r * 0.36, r * 1.06, r * 0.02);
    ctx.lineTo(r * 0.99, -r * 0.14);
    ctx.closePath();
    const sg = ctx.createRadialGradient(r * 0.62, -r * 0.2, r * 0.1, r * 0.3, r * 0.05, r * 1.6);
    sg.addColorStop(0, tint(skin, 0.2)); sg.addColorStop(0.6, skin); sg.addColorStop(1, tint(skin, -0.3));
    ctx.fillStyle = sg; ctx.fill(); ink(ctx, 1.05);
    // ear on the side of the head
    if (!L.ears && !L.helm && !L.hood) {
      ctx.beginPath(); ctx.ellipse(-r * 0.14, r * 0.14, r * 0.19, r * 0.26, 0.15, 0, TAU);
      ctx.fillStyle = tint(skin, -0.08); ctx.fill(); ink(ctx, 0.6);
      ctx.beginPath(); ctx.arc(-r * 0.12, r * 0.14, r * 0.1, -1.2, 1.6); ctx.strokeStyle = tintA(tint(skin, -0.45), 0.8); ctx.lineWidth = 0.6; ctx.stroke();
    }
    // cheek and jaw shadow
    if (race !== 'undead') { ctx.beginPath(); ctx.ellipse(r * 0.55, r * 0.45, r * 0.22, r * 0.14, 0, 0, TAU); ctx.fillStyle = 'tintA(220,90,70,0.16)'; ctx.fill(); }
    else { ctx.strokeStyle = tintA(tint(skin, -0.5), 0.7); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(r * 0.2, r * 0.35); ctx.quadraticCurveTo(r * 0.45, r * 0.6, r * 0.75, r * 0.55); ctx.stroke(); }
    // mouth
    ctx.strokeStyle = tintA(tint(skin, -0.55), 0.85); ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(r * 0.6, r * 0.66); ctx.quadraticCurveTo(r * 0.74, r * 0.7, r * 0.86, r * 0.63); ctx.stroke();
    if (L.tusks) {
      const tl = L.tusks === 'long' ? r * 0.62 : r * 0.38;
      ctx.beginPath(); ctx.moveTo(r * 0.62, r * 0.78); ctx.quadraticCurveTo(r * 0.68, r * 0.7 - tl * 0.5, r * 0.82, r * 0.75 - tl); ctx.quadraticCurveTo(r * 0.82, r * 0.6, r * 0.78, r * 0.8); ctx.closePath();
      ctx.fillStyle = '#f2ecd6'; ctx.fill(); ink(ctx, 0.9);
    }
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
        ctx.beginPath(); ctx.ellipse(ex, ey + r * 0.01, r * 0.19, r * 0.155, 0.05, Math.PI * 1.12, Math.PI * 1.88); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
      }
    }
    const browCol = race === 'undead' ? tint(skin, -0.45) : tint(hair, -0.15);
    const browW = L.brow ? r * 0.16 : r * 0.09;
    ctx.beginPath(); ctx.moveTo(r * 0.32, -r * 0.28); ctx.quadraticCurveTo(r * 0.58, -r * (L.brow ? 0.4 : 0.36), r * 0.84, -r * 0.26);
    ctx.strokeStyle = browCol; ctx.lineWidth = browW; ctx.lineCap = 'round'; ctx.stroke();
  }

  // ---- hair (front layer) and beard
  if (!covered) drawHeroHair(ctx, L, r, race, hair, t);
  if (L.beard) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.05, r * 0.25);
    ctx.quadraticCurveTo(r * 0.45, r * 0.95, r * 1.0, r * 0.55);
    ctx.quadraticCurveTo(r * 1.15, r * 1.3, r * 0.75, r * 1.9);
    ctx.quadraticCurveTo(r * 0.45, r * 2.1, r * 0.3, r * 1.75);
    ctx.quadraticCurveTo(-r * 0.15, r * 1.4, -r * 0.05, r * 0.25);
    ctx.closePath();
    ctx.fillStyle = band(ctx, r, r * 0.4, 0, r * 2, hair); ctx.fill(); ink(ctx);
    ctx.strokeStyle = tintA(tint(hair, -0.4), 0.6); ctx.lineWidth = 0.8;
    for (const k of [0.25, 0.5, 0.75]) { ctx.beginPath(); ctx.moveTo(r * k, r * 0.8); ctx.quadraticCurveTo(r * (k + 0.1), r * 1.3, r * (k + 0.05), r * 1.75); ctx.stroke(); }
    // moustache over the mouth
    ctx.beginPath(); ctx.ellipse(r * 0.78, r * 0.62, r * 0.28, r * 0.12, -0.2, 0, TAU); ctx.fillStyle = tint(hair, 0.05); ctx.fill(); ink(ctx, 0.9);
  }
  if (L.mask) {
    ctx.beginPath(); ctx.moveTo(r * 0.15, r * 0.2); ctx.lineTo(r * 1.15, r * 0.15); ctx.lineTo(r * 1.0, r * 0.85); ctx.lineTo(r * 0.3, r * 0.95); ctx.closePath();
    ctx.fillStyle = band(ctx, r, 0, 0, r, L.mask); ctx.fill(); ink(ctx);
  }
  if (L.horns && race === 'minotaur') {
    // front horn
    ctx.beginPath(); ctx.moveTo(r * 0.1, -r * 0.75); ctx.quadraticCurveTo(r * 0.2, -r * 1.75, r * 1.05, -r * 1.85); ctx.quadraticCurveTo(r * 0.5, -r * 1.35, r * 0.55, -r * 0.6); ctx.closePath();
    ctx.fillStyle = band(ctx, r, -r * 1.8, 0, -r * 0.6, '#efe4c8'); ctx.fill(); ink(ctx);
  }

  // ---- headgear
  if (L.helm) {
    const c = L.helm;
    ctx.beginPath(); ctx.arc(0, -r * 0.02, r * 1.12, Math.PI * 0.92, Math.PI * 2.04); ctx.lineTo(r * 1.02, r * 0.05);
    ctx.lineTo(r * 0.55, r * 0.02); ctx.lineTo(r * 0.5, r * 0.5); ctx.lineTo(r * 0.05, r * 0.75); ctx.lineTo(-r * 0.9, r * 0.6); ctx.closePath();
    ctx.fillStyle = metal(ctx, r, -r, -r, r * 0.6, c); ctx.fill(); ink(ctx);
    // brow band, nose guard, rivets
    ctx.beginPath(); ctx.rect(-r * 1.0, -r * 0.24, r * 2.08, r * 0.2); ctx.fillStyle = tint(c, -0.2); ctx.fill(); ink(ctx, 0.9);
    ctx.beginPath(); ctx.rect(r * 0.82, -r * 0.2, r * 0.18, r * 0.62); ctx.fillStyle = tint(c, 0.1); ctx.fill(); ink(ctx, 0.9);
    for (const k of [-0.6, -0.1, 0.4]) circle(ctx, r * k, -r * 0.14, r * 0.05, tint(c, 0.6));
    if (L.visor) { ctx.fillStyle = '#0a0a0a'; ctx.fillRect(r * 0.25, -r * 0.05, r * 0.8, r * 0.18); ctx.fillStyle = L.visor; ctx.fillRect(r * 0.4, -r * 0.01, r * 0.55, r * 0.08); }
    if (L.glint >= 3 || L.plume) {
      const pc = L.plume || QUALITY[L.glint].color;
      ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 1.05); ctx.quadraticCurveTo(-r * 0.9, -r * 1.7, -r * 1.6, -r * 0.9); ctx.quadraticCurveTo(-r * 0.9, -r * 1.15, -r * 0.2, -r * 0.85); ctx.closePath();
      ctx.fillStyle = band(ctx, 0, -r * 1.6, -r, -r * 0.8, pc); ctx.fill(); ink(ctx);
    }
  }
  if (L.cap) {
    const c = L.cap;
    ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 1.08, Math.PI * 0.95, Math.PI * 2.02); ctx.lineTo(r * 1.25, -r * 0.05); ctx.lineTo(r * 0.6, r * 0.02); ctx.lineTo(-r * 0.55, r * 0.05); ctx.lineTo(-r * 1.05, r * 0.55); ctx.lineTo(-r * 1.08, -r * 0.05); ctx.closePath();
    ctx.fillStyle = band(ctx, r, -r, -r, r * 0.4, c); ctx.fill(); ink(ctx);
    ctx.setLineDash([1.6, 1.6]); ctx.strokeStyle = tintA(tint(c, 0.4), 0.8); ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.85, Math.PI * 1.05, Math.PI * 1.9); ctx.stroke(); ctx.setLineDash([]);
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
    ctx.fillStyle = 'tintA(0,0,0,0.28)'; ctx.fill();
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

function drawHeroHair(ctx, L, r, race, hair, t) {
  const hb = (x1, y1, x2, y2) => band(ctx, x1, y1, x2, y2, hair, 0.28, -0.35);
  const strands = (pts) => {
    ctx.strokeStyle = tintA(tint(hair, 0.35), 0.55); ctx.lineWidth = 0.8;
    for (const p of pts) { ctx.beginPath(); ctx.moveTo(p[0] * r, p[1] * r); ctx.quadraticCurveTo(p[2] * r, p[3] * r, p[4] * r, p[5] * r); ctx.stroke(); }
  };
  const style = L.hairStyle || null; // null: the race's own hair
  if (style === 'bald') return;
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
  // human, elf, dwarf, troll (non-mohawk), others: swept cap of hair with a fringe
  const long = style ? style === 'long' : race === 'elf' || L.longHair;
  if (style === 'ponytail' || style === 'braid') drawHairTail(ctx, r, hair, hb, t, style);
  ctx.beginPath();
  ctx.arc(-r * 0.05, -r * 0.08, r * 1.16, Math.PI * 0.9, Math.PI * 1.9);
  ctx.quadraticCurveTo(r * 1.08, -r * 0.2, r * 0.82, -r * 0.3);   // fringe tip
  ctx.quadraticCurveTo(r * 0.55, -r * 0.55, r * 0.2, -r * 0.45);
  ctx.quadraticCurveTo(-r * 0.3, -r * 0.45, -r * 0.42, r * (long ? 0.2 : -0.05));
  ctx.lineTo(-r * (long ? 0.55 : 0.75), r * (long ? 0.95 : 0.35));
  ctx.lineTo(-r * 1.05, r * (long ? 0.85 : 0.1));
  ctx.closePath();
  ctx.fillStyle = hb(r * 0.4, -r * 1.1, -r, r * 0.5); ctx.fill(); ink(ctx);
  strands([[-0.7, -0.6, -0.2, -1.0, 0.45, -0.75], [-0.85, -0.1, -0.5, -0.65, 0.0, -0.85]]);
  if (style === 'bun') {
    blob(ctx, -r * 0.5, -r * 1.12, r * 0.4, r * 0.34, hair);
    ctx.strokeStyle = tintA(tint(hair, 0.35), 0.55); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(-r * 0.5, -r * 1.12, r * 0.22, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  }
}

// A ponytail or a braid falling from the back of the head (drawn before the cap so it tucks under it).
function drawHairTail(ctx, r, hair, hb, t, style) {
  const sway = Math.sin(t * 2.2) * r * 0.08;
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
  const len = H * (WEAPON_LEN[w.sub] || 0.45);
  const s = len / vlen;
  ctx.save();
  ctx.translate(hand.x, hand.y);
  if (w.sub === 'bow') {
    ctx.rotate(P.atk >= 0 && P.ranged ? 0 : 0.22);
    // bow stands upright in the hand (grip-to-tip pointing up), the wood
    // facing forward: mirror first, then turn, so the axis stays upright
    if (grip[4]) ctx.scale(-1, 1);
    ctx.rotate(-Math.PI / 2 - Math.atan2(ty - gy, tx - gx));
    ctx.drawImage(img, -gx * s, -gy * s, iw * s, ih * s);
    ctx.restore();
    if (P.atk >= 0 && P.ranged) {
      // arrow on the string
      const k = Math.sin(Math.min(1, P.atk * 2) * Math.PI);
      ctx.save(); ctx.translate(hand.x, hand.y);
      ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-H * 0.2 * k - 4, 0); ctx.lineTo(H * 0.16, 0); ctx.stroke();
      ctx.fillStyle = '#d0d0d8'; ctx.beginPath(); ctx.moveTo(H * 0.16, -2.2); ctx.lineTo(H * 0.2, 0); ctx.lineTo(H * 0.16, 2.2); ctx.fill();
      ctx.restore();
    }
    return;
  }
  if (w.sub === 'staff') {
    const melee = P.atk >= 0 && !P.ranged;
    ctx.rotate(melee ? Math.PI - (hand.a + 1.4) : P.cast ? 0.32 : 0.12);
  } else {
    // blades and hafts are gripped across the forearm
    ctx.rotate(Math.PI - (hand.a + 1.4));
  }
  // in this frame the weapon points along -y
  ctx.rotate(-Math.PI / 2 - Math.atan2(ty - gy, tx - gx));
  if (w.q >= 3) { ctx.shadowColor = QUALITY[w.q].color; ctx.shadowBlur = 6; }
  if (back) ctx.filter = 'brightness(0.78)';
  ctx.drawImage(img, -gx * s, -gy * s, iw * s, ih * s);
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
  const h = H * 0.4, w = (h * img.naturalWidth) / img.naturalHeight;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.08);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawOrb(ctx, x, y, H, c, t, art) {
  const yy = y + Math.sin(t * 3) * 2;
  const glow = ctx.createRadialGradient(x, yy, 0, x, yy, H * 0.17);
  glow.addColorStop(0, tintA(c || '#a080ff', 0.6)); glow.addColorStop(1, tintA(c || '#a080ff', 0));
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, yy, H * 0.17, 0, TAU); ctx.fill();
  const img = typeof Icons !== 'undefined' && Icons.art ? Icons.art[art || 'orb'] : null;
  if (img) { const s = H * 0.17; ctx.drawImage(img, x - s / 2, yy - s / 2, s, (s * img.naturalHeight) / img.naturalWidth); return; }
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
  const bx = -H * 0.95, by = -H * 1.32, bw = H * 1.9, bh = H * 1.44;
  const ck = key + '|' + Math.round(k * 16);
  let cv = _heroCache.get(ck);
  if (!cv) {
    if (_heroCache.size > 160) _heroCache.clear();
    cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(bw * k)); cv.height = Math.max(1, Math.ceil(bh * k));
    const c = cv.getContext('2d');
    c.scale(k, k); c.translate(-bx, -by);
    drawHumanoid(c, L, P);
    _heroCache.set(ck, cv);
  }
  ctx.drawImage(cv, bx, by, bw, bh);
}
// The breathing frame for a time, and the time that frame is drawn at.
function idleFrame(t) { const f = Math.floor(t * 2.67) % 8; return { f, t: f * 0.374 }; }
