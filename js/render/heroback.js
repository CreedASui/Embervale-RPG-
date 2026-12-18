'use strict';
// The hero seen from behind, climbing a rope: hand over hand, knees stepping,
// the cape hanging down the back with the class emblem on it, the weapon and
// shield slung over it. Same parts, colours and gear tiers as the side view in
// hero.js (which hands the climb to this), drawn around the feet at (0,0).
// P.climb is the phase of the climb.

// A painted weapon with its grip at (x,y), pointing along `ang`.
function drawWeaponSlung(ctx, w, x, y, ang, H, k) {
  const key = w.art || w.sub;
  const img = typeof Icons !== 'undefined' && Icons.art ? Icons.art[key] || Icons.art[w.sub] : null;
  const grip = WEAPON_GRIP[key] || WEAPON_GRIP[w.sub];
  if (!img || !grip || !img.naturalWidth) { // no art yet: a plain haft or blade
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const l = H * (WEAPON_LEN[w.sub] || 0.45) * (k || 1);
    ctx.beginPath(); ctx.rect(-l * 0.15, -1.3, l * 1.15, 2.6); ctx.fillStyle = w.color || '#b0b0b8'; ctx.fill(); ink(ctx, 0.9);
    ctx.restore();
    return;
  }
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const gx = grip[0] * iw, gy = grip[1] * ih, tx = grip[2] * iw, ty = grip[3] * ih;
  const s = (H * (WEAPON_LEN[w.sub] || 0.45) * (k || 1)) / Math.hypot(tx - gx, ty - gy);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang - Math.atan2(ty - gy, tx - gx));
  if (w.q >= 3) { ctx.shadowColor = QUALITY[w.q].color; ctx.shadowBlur = 6; }
  ctx.drawImage(img, -gx * s, -gy * s, iw * s, ih * s);
  ctx.restore();
}

// The cape from behind. o: { sw, shY, hipY, hem, sx (hem sway), q, trim, cls, u }
function drawCapeBack(ctx, L, o) {
  const { sw, shY, hem, sx, q, trim, cls, u } = o;
  const col = L.cape, top = shY - 1.5 * u, cw = sw * 0.26, hw = sw * (o.short ? 0.47 : 0.54), sh = sw * 0.43;
  const n = 4; // scallops along the hem
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(-cw, top);
    ctx.quadraticCurveTo(-sh * 1.02, top + 0.5 * u, -sh, shY + 7 * u);
    ctx.bezierCurveTo(-sh * 0.96, shY + (hem - shY) * 0.4, -hw + sx * 0.4, shY + (hem - shY) * 0.7, -hw + sx, hem);
    for (let i = 0; i < n; i++) {
      const x0 = -hw + (2 * hw * i) / n + sx, x1 = -hw + (2 * hw * (i + 1)) / n + sx;
      ctx.quadraticCurveTo((x0 + x1) / 2, hem + (q >= 4 ? 4.2 : 2.6) * u, x1, hem - (i === n - 1 ? 0 : (i % 2 ? 0.2 : 0.9) * u));
    }
    ctx.bezierCurveTo(hw + sx * 0.4, shY + (hem - shY) * 0.7, sh * 0.96, shY + (hem - shY) * 0.4, sh, shY + 7 * u);
    ctx.quadraticCurveTo(sh * 1.02, top + 0.5 * u, cw, top);
    ctx.quadraticCurveTo(0, top + 3 * u, -cw, top);
    ctx.closePath();
  };
  outline();
  ctx.fillStyle = band(ctx, sw * 0.5, top, -sw * 0.55, hem, col, 0.2, -0.36); ctx.fill();
  ctx.save(); ctx.clip();
  // it darkens toward the hem and under the collar
  const vg = ctx.createLinearGradient(0, top, 0, hem);
  vg.addColorStop(0, 'rgba(12,6,20,0.22)'); vg.addColorStop(0.16, 'rgba(12,6,20,0)'); vg.addColorStop(0.7, 'rgba(12,6,20,0)'); vg.addColorStop(1, 'rgba(12,6,20,0.3)');
  ctx.fillStyle = vg; ctx.fillRect(-sw, top - 2, sw * 2, hem - top + 8);
  // folds: a dark valley with a lit crest beside each, fanning out to the hem
  for (const k of [-0.62, -0.24, 0.2, 0.6]) {
    const fold = () => { ctx.beginPath(); ctx.moveTo(sw * k * 0.5, shY + 6 * u); ctx.bezierCurveTo(sw * k * 0.7, shY + (hem - shY) * 0.4, hw * k * 0.95 + sx * 0.5, shY + (hem - shY) * 0.7, hw * k * 1.02 + sx, hem + 2 * u); };
    fold(); ctx.strokeStyle = tintA(tint(col, -0.55), 0.5); ctx.lineWidth = 2.2 * u; ctx.stroke();
    ctx.save(); ctx.translate(1.9 * u, 0); fold(); ctx.strokeStyle = tintA(tint(col, 0.45), 0.34); ctx.lineWidth = 1.3 * u; ctx.stroke(); ctx.restore();
  }
  // border: a band of trim inside the edge, then a fine dark line inside that
  if (q >= 2) {
    outline(); ctx.strokeStyle = trim; ctx.lineWidth = (q >= 4 ? 5.4 : 4) * u; ctx.stroke();
    outline(); ctx.strokeStyle = tintA(tint(trim, -0.55), 0.7); ctx.lineWidth = 0.9 * u; ctx.stroke();
    if (q >= 3) { // a second, fine line of embroidery
      ctx.save(); ctx.scale(0.84, 1); ctx.translate(sx * 0.19, -3.6 * u); outline(); ctx.restore();
      ctx.strokeStyle = tintA(tint(trim, 0.2), 0.75); ctx.lineWidth = 0.7 * u; ctx.setLineDash([2.2 * u, 1.6 * u]); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // the class emblem, embroidered on the back: tone on tone, gold on fine cloth, glowing on legendary
  const ex = sx * 0.45, ey = shY + (hem - shY) * (o.short ? 0.56 : 0.5), es = sw * (o.short ? 0.13 : 0.17);
  const ec = q >= 4 ? '#ffd86a' : q >= 2 ? tint(trim, 0.1) : tint(col, col === '#e6dcc0' ? -0.3 : 0.4);
  if (q >= 5) { const gl = ctx.createRadialGradient(ex, ey, 0, ex, ey, es * 2.4); gl.addColorStop(0, 'rgba(255,214,110,0.55)'); gl.addColorStop(1, 'rgba(255,214,110,0)'); ctx.fillStyle = gl; ctx.fillRect(ex - es * 3, ey - es * 3, es * 6, es * 6); }
  if (q >= 3) { ctx.beginPath(); ctx.arc(ex, ey, es * 1.45, 0, TAU); ctx.strokeStyle = tintA(ec, 0.85); ctx.lineWidth = 0.9 * u; ctx.stroke(); }
  emblem(ctx, CLASS_EMBLEM[cls] || 'sun', ex, ey, es, ec);
  ctx.restore();
  outline(); ink(ctx, 1.3);
}

function drawHumanoidBack(ctx, L, P) {
  const H = 62 * (L.h || 1), W = L.w || 1, u = H / 62;
  const g = L.gear || {};
  const skin = L.skin || '#e0b090', hair = L.hair || '#3a2a1a', race = L.race || 'human';
  const c = P.climb || 0, cs = Math.sin(c), cc = Math.cos(c);
  const cls = L.cls || null;
  const robe = !!L.robe;
  const chestType = L.chestType || (L.helm ? 'plate' : null);
  const legsType = L.legsType || (L.helm ? 'plate' : null);
  const plate = chestType === 'plate', mail = chestType === 'mail', leather = chestType === 'leather';
  const chestCol = g.chest || tint(skin, -0.05);
  const legCol = g.legs || tint(chestCol, -0.15);
  const bootCol = g.feet || tint(legCol, -0.35);
  const pq = heroPieceQ(L), q = pq.chest, kt = L.kt || null, trim = (kt && kt.chest) || TRIM[q]; // a painted set brings its own trim
  const accent = L.accent || (cls && CLASS_ACCENT[cls]) || tint(chestCol, -0.3);
  const hipY = -H * 0.47, shY = -H * 0.795, th = hipY - shY;
  const fem = !!L.fem; // a woman's build: narrower shoulders, a waist, slighter limbs
  const sw = H * (L.kit?.chest ? .397 : .44) * trunkBuild(W, plate || mail, !!(L.kit && L.kit.chest)) * (fem ? 0.85 : 0.93), ww = H * 0.31 * W * (fem ? 0.91 : 0.95), hw = H * 0.08 * W;
  const legW = H * 0.118 * W * (fem ? 0.9 : 1), armW = H * 0.088 * W * (fem ? 0.8 : 1), half = H * 0.235;
  const sway = cs * 1.3 * u, bob = -Math.abs(cc) * 0.9 * u;
  const hp = heroHeadPos(L), hr = hp.r;
  const headX = sway * 1.2, headY = hp.y + bob;

  ctx.save();
  ctx.translate(0, bob);

  // ---- arms: up the rope, one hand above the other (they reach forward, so the head and back cover them)
  const handTop = hp.y - hr * 1.85;
  const arm = (s) => {
    const k = (1 - cs * s) / 2; // this hand's height: the opposite of this side's knee
    const sx = s * sw * 0.47 + sway * 0.5, sy = shY + 2 * u;
    const hx = s * H * 0.022 + sway * 0.2, hy = handTop - H * 0.11 * k;
    // two bones, elbow out to the side
    const a = H * 0.215, dx = hx - sx, dy = hy - sy, d = Math.min(Math.hypot(dx, dy), a * 2 - 0.01);
    const mx = sx + dx / 2, my = sy + dy / 2, off = Math.sqrt(Math.max(0, a * a - (d * d) / 4));
    const nx = -dy / (Math.hypot(dx, dy) || 1), ny = dx / (Math.hypot(dx, dy) || 1), sg = nx * s >= 0 ? 1 : -1;
    const ex = mx + nx * off * sg, ey = my + ny * off * sg;
    const dim = s < 0 ? -0.12 : 0, sleeve = tint(chestCol, dim), metalArm = plate || mail;
    muscle(ctx, sx, sy, ex, ey, armW * 1.08, armW * 1.14, armW * 0.86, sleeve, metalArm);
    const bare = leather || (!chestType && !robe);
    if (robe) {
      // the bell sleeve slides back toward the elbow, its dark mouth up
      const wx = ex + (hx - ex) * 0.62, wy = ey + (hy - ey) * 0.62;
      muscle(ctx, ex, ey, hx, hy, armW * 0.7, armW * 0.74, armW * 0.6, tint(skin, dim));
      muscle(ctx, ex, ey, wx, wy, armW * 0.9, armW * 1.05, armW * 1.4, sleeve);
      const ang = Math.atan2(wy - ey, wx - ex) + Math.PI / 2;
      ctx.beginPath(); ctx.ellipse(wx, wy, armW * 0.7, armW * 0.26, ang, 0, TAU); ctx.fillStyle = tint(chestCol, dim - 0.5); ctx.fill();
      ctx.strokeStyle = tint(trim, dim); ctx.lineWidth = 1.6; ctx.stroke(); ink(ctx, 0.6);
    } else muscle(ctx, ex, ey, hx, hy, armW * 0.9, armW * 0.98, armW * 0.72, bare ? tint(skin, dim) : sleeve, metalArm);
    const at = (t) => ({ x: ex + (hx - ex) * t, y: ey + (hy - ey) * t });
    if (plate) {
      const v0 = at(0.4), v1 = at(0.9);
      seg(ctx, v0.x, v0.y, v1.x, v1.y, armW * 1.0, armW * 0.86, tint(chestCol, dim + 0.04), true);
      if (pq.hands >= 2) { const r0 = at(0.42), r1 = at(0.5); ctx.beginPath(); ctx.moveTo(r0.x - armW * 0.45, r0.y); ctx.lineTo(r0.x + armW * 0.45, r1.y); ctx.strokeStyle = tint(((kt && kt.hands) || TRIM[pq.hands]), dim); ctx.lineWidth = 1.5; ctx.stroke(); }
      blob(ctx, ex, ey, armW * 0.62, armW * 0.54, tint(chestCol, dim + 0.08));
    } else if (leather || mail) {
      const b0 = at(0.45), b1 = at(0.88), bc = mail ? tint('#5a3a22', dim) : tint(chestCol, dim - 0.15);
      seg(ctx, b0.x, b0.y, b1.x, b1.y, armW * 0.92, armW * 0.84, bc);
      ctx.strokeStyle = tintA(tint(bc, 0.5), 0.8); ctx.lineWidth = 0.6;
      for (const t of [0.55, 0.66, 0.77]) { const p = at(t); ctx.beginPath(); ctx.moveTo(p.x - armW * 0.3, p.y); ctx.lineTo(p.x + armW * 0.3, p.y); ctx.stroke(); }
    }
    // the fist on the rope, knuckles toward us
    const hc = tint(g.hands || skin, dim), r = armW * 0.5;
    if (g.hands) { const cf = at(0.9); blob(ctx, cf.x, cf.y, armW * 0.56, armW * 0.3, tint(hc, 0.14), Math.atan2(hy - ey, hx - ex) + Math.PI / 2); }
    blob(ctx, hx, hy, r * 0.95, r, hc);
    ctx.strokeStyle = tintA(tint(hc, -0.55), 0.7); ctx.lineWidth = 0.6;
    for (const t of [-0.3, 0.05, 0.4]) { ctx.beginPath(); ctx.moveTo(hx - r * 0.7, hy + r * t); ctx.lineTo(hx + r * 0.7, hy + r * t); ctx.stroke(); }
  };
  arm(cs > 0 ? 1 : -1); arm(cs > 0 ? -1 : 1); // the higher hand first

  // ---- legs: the knee on one side comes up and out as the other leg straightens
  const isPlateLeg = legsType === 'plate';
  const leg = (s) => {
    const k = (1 + cs * s) / 2;
    const hx = s * hw + sway * 0.4, hy = hipY + 2 * u;
    const kx = hx + s * lerp(0.012, robe ? 0.05 : 0.1, k) * H * W, ky = hy + half * lerp(0.98, robe ? 0.75 : 0.52, k);
    const fx = s * lerp(0.05, 0.036, k) * H, fy = ky + half * lerp(0.97, 0.78, k);
    const dim = s < 0 ? -0.14 : 0, pants = tint(legCol, dim), boots = tint(bootCol, dim);
    muscle(ctx, hx, hy, kx, ky, legW * 1.06, legW * 1.1, legW * 0.84, pants, isPlateLeg);
    const ax = kx + (fx - kx) * 0.8, ay = ky + (fy - ky) * 0.8;
    muscle(ctx, kx, ky, ax, ay, legW * 0.82, legW * 0.94, legW * 0.66, pants, isPlateLeg);
    if (L.horns && !g.feet) { // hoof
      ctx.beginPath(); ctx.moveTo(fx - legW * 0.42, fy - legW * 0.5); ctx.lineTo(fx + legW * 0.42, fy - legW * 0.5); ctx.lineTo(fx + legW * 0.5, fy); ctx.lineTo(fx - legW * 0.5, fy); ctx.closePath();
      ctx.fillStyle = tint('#2a2420', dim); ctx.fill(); ink(ctx);
      return;
    }
    const mx = kx + (fx - kx) * 0.42, my = ky + (fy - ky) * 0.42;
    seg(ctx, mx, my, ax, ay, legW * 0.8, legW * 0.72, boots, isPlateLeg);
    const cx2 = kx + (fx - kx) * 0.52, cy2 = ky + (fy - ky) * 0.52;
    seg(ctx, mx, my, cx2, cy2, legW * 0.9, legW * 0.88, tint(boots, 0.1), isPlateLeg); // the cuff
    if (pq.feet >= 2) { ctx.beginPath(); ctx.moveTo(mx - legW * 0.42, my); ctx.lineTo(mx + legW * 0.42, my); ctx.strokeStyle = tint(((kt && kt.feet) || TRIM[pq.feet]), dim); ctx.lineWidth = 1.4; ctx.stroke(); }
    // the heel, seen from behind, and the dark sole under it
    const bw = legW * 0.56, by = fy - legW * 0.36;
    const heel = () => { ctx.beginPath(); ctx.moveTo(fx - bw, by - legW * 0.3); ctx.quadraticCurveTo(fx - bw * 1.15, fy, fx - bw * 0.7, fy); ctx.lineTo(fx + bw * 0.7, fy); ctx.quadraticCurveTo(fx + bw * 1.15, fy, fx + bw, by - legW * 0.3); ctx.quadraticCurveTo(fx, by - legW * 0.5, fx - bw, by - legW * 0.3); ctx.closePath(); };
    heel(); ctx.fillStyle = (isPlateLeg ? metal : band)(ctx, fx + bw, by - legW * 0.3, fx - bw, fy, boots); ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = tint(boots, -0.42); ctx.fillRect(fx - bw * 1.3, fy - legW * 0.14, bw * 2.6, legW * 0.3); ctx.restore();
    heel(); ink(ctx);
    if (isPlateLeg) { // the knee cop's wing shows at the side
      blob(ctx, kx + s * legW * 0.3, ky, legW * 0.3, legW * 0.42, tint(legCol, dim + 0.1));
      if (pq.legs >= 4) { ctx.beginPath(); ctx.moveTo(kx + s * legW * 0.42, ky - legW * 0.2); ctx.lineTo(kx + s * legW * 0.95, ky - legW * 0.55); ctx.lineTo(kx + s * legW * 0.5, ky + legW * 0.2); ctx.closePath(); ctx.fillStyle = metal(ctx, kx, ky - legW, kx + s * legW, ky, tint(((kt && kt.legs) || TRIM[pq.legs]), dim)); ctx.fill(); ink(ctx, 0.8); }
    }
  };
  leg(cs > 0 ? 1 : -1); leg(cs > 0 ? -1 : 1); // the raised knee is the further one

  // ---- body frame: it sways toward the reaching hand
  ctx.save();
  ctx.translate(sway, 0); ctx.rotate(cs * 0.03);

  // a robe's skirt from behind, the raised knee pushing it out a little
  if (robe) {
    const hm = -H * 0.07, top = hipY - 1 - 1.2 * u, kl = (1 - cs) / 2, kr = (1 + cs) / 2;
    const skirt = () => {
      ctx.beginPath();
      ctx.moveTo(-ww * 0.5, top); ctx.lineTo(ww * 0.5, top);
      ctx.quadraticCurveTo(ww * 0.62 + kr * 3 * u, hipY + H * 0.2, ww * 0.82 + kr * 2 * u, hm - kr * 2 * u);
      ctx.quadraticCurveTo(0, hm + 4 * u, -ww * 0.82 - kl * 2 * u, hm - kl * 2 * u);
      ctx.quadraticCurveTo(-ww * 0.62 - kl * 3 * u, hipY + H * 0.2, -ww * 0.5, top);
      ctx.closePath();
    };
    skirt(); ctx.fillStyle = band(ctx, ww * 0.7, hipY, -ww * 0.8, hm, chestCol, 0.16, -0.35); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = tintA(tint(chestCol, -0.45), 0.55); ctx.lineWidth = 1;
    for (const k of [-0.5, -0.17, 0.17, 0.5]) { ctx.beginPath(); ctx.moveTo(ww * k * 0.7, hipY + 5 * u); ctx.quadraticCurveTo(ww * k * 0.9, hipY + H * 0.2, ww * k * 1.4, hm); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-ww * 0.86 - kl * 2 * u, hm - 2.8 * u - kl * 2 * u); ctx.quadraticCurveTo(0, hm + 1.2 * u, ww * 0.86 + kr * 2 * u, hm - 2.8 * u - kr * 2 * u);
    ctx.strokeStyle = trim; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.setLineDash([1.2, 2.4]); ctx.strokeStyle = tint(trim, -0.45); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    if (cls === 'mage') for (const k of [-0.42, 0, 0.42]) emblem(ctx, 'star', ww * k * 1.3, hm - H * 0.075, 1.6 * u, tint(trim, 0.25));
    if (cls === 'warlock') { ctx.save(); ctx.shadowColor = '#7aff5a'; ctx.shadowBlur = 4; ctx.strokeStyle = '#9aff7a'; ctx.lineWidth = 0.9; for (const k of [-0.4, 0, 0.4]) { const x = ww * k * 1.3, y = hm - H * 0.075; ctx.beginPath(); ctx.moveTo(x - 1.5, y - 2); ctx.lineTo(x, y + 2); ctx.lineTo(x + 1.5, y - 2); ctx.moveTo(x - 1.2, y); ctx.lineTo(x + 1.2, y); ctx.stroke(); } ctx.restore(); }
    ctx.restore();
    skirt(); ink(ctx, 1.3);
  }

  // the back: shoulders tapering to the waist
  const bot = robe ? hipY - 1 + 0.8 * u : hipY + 6 * u;
  const torso = () => {
    ctx.beginPath();
    ctx.moveTo(-sw * 0.5, shY + 5 * u);
    ctx.quadraticCurveTo(-sw * 0.5, shY - 2.2 * u, -sw * 0.2, shY - 3 * u);
    ctx.lineTo(sw * 0.2, shY - 3 * u);
    ctx.quadraticCurveTo(sw * 0.5, shY - 2.2 * u, sw * 0.5, shY + 5 * u);
    if (fem) { // in to the waist, out again over the hips
      ctx.quadraticCurveTo(sw * 0.46, shY + th * 0.45, ww * 0.39, shY + th * 0.72);
      ctx.quadraticCurveTo(ww * 0.4, shY + th * 0.9, ww * 0.53, bot); ctx.lineTo(-ww * 0.53, bot);
      ctx.quadraticCurveTo(-ww * 0.4, shY + th * 0.9, -ww * 0.39, shY + th * 0.72);
      ctx.quadraticCurveTo(-sw * 0.46, shY + th * 0.45, -sw * 0.5, shY + 5 * u);
      ctx.closePath();
      return;
    }
    ctx.quadraticCurveTo(sw * 0.46, shY + th * 0.55, ww * 0.5, shY + th * 0.86);
    ctx.lineTo(ww * 0.52, bot); ctx.lineTo(-ww * 0.52, bot); ctx.lineTo(-ww * 0.5, shY + th * 0.86);
    ctx.quadraticCurveTo(-sw * 0.46, shY + th * 0.55, -sw * 0.5, shY + 5 * u);
    ctx.closePath();
  };
  torso();
  ctx.fillStyle = (plate ? metal : band)(ctx, sw * 0.5, shY, -sw * 0.5, hipY, chestCol); ctx.fill();
  ctx.save(); ctx.clip();
  if (mail) {
    ctx.strokeStyle = tintA(tint(chestCol, -0.5), 0.55); ctx.lineWidth = 0.8;
    for (let y = shY + 2, row = 0; y < hipY + 6 * u; y += 2.6, row++) for (let x = -sw * 0.55 + (row % 2) * 1.6; x < sw * 0.55; x += 3.2) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0.1, Math.PI - 0.1); ctx.stroke(); }
  } else if (plate) {
    // backplate: a spine ridge, the shoulder blades, lames over the small of the back
    ctx.beginPath(); ctx.moveTo(0.6 * u, shY); ctx.lineTo(0.6 * u, shY + th * 0.62); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.6 * u, shY); ctx.lineTo(-0.6 * u, shY + th * 0.62); ctx.strokeStyle = tintA(tint(chestCol, -0.6), 0.6); ctx.lineWidth = 0.9; ctx.stroke();
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * sw * 0.12, shY + th * 0.12); ctx.quadraticCurveTo(s * sw * 0.4, shY + th * 0.2, s * sw * 0.3, shY + th * 0.5); ctx.stroke(); }
    for (let k = 0; k < 2; k++) {
      const y = shY + th * (0.66 + k * 0.14);
      ctx.beginPath(); ctx.moveTo(-sw * 0.6, y); ctx.quadraticCurveTo(0, y + th * 0.08, sw * 0.6, y); ctx.lineTo(sw * 0.6, y + th * 0.12); ctx.quadraticCurveTo(0, y + th * 0.2, -sw * 0.6, y + th * 0.12); ctx.closePath();
      ctx.fillStyle = tintA(tint(chestCol, -0.15 - k * 0.12), 0.6); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-sw * 0.6, y + 0.8); ctx.quadraticCurveTo(0, y + th * 0.08 + 0.8, sw * 0.6, y + 0.8); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 0.8; ctx.stroke();
    }
    if (q >= 3) { // engraved scrolls either side of the spine
      ctx.strokeStyle = tintA(trim, 0.9); ctx.lineWidth = 0.9 * u;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * sw * 0.06, shY + th * 0.2); ctx.bezierCurveTo(s * sw * 0.3, shY + th * 0.16, s * sw * 0.32, shY + th * 0.46, s * sw * 0.14, shY + th * 0.44); ctx.stroke(); }
    }
  } else if (leather) {
    ctx.strokeStyle = tintA(tint(chestCol, -0.5), 0.6); ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(0, shY); ctx.lineTo(0, hipY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-sw * 0.5, shY + th * 0.42); ctx.quadraticCurveTo(0, shY + th * 0.52, sw * 0.5, shY + th * 0.42); ctx.stroke();
    ctx.setLineDash([1.3, 1.5]); ctx.strokeStyle = tintA(tint(chestCol, 0.45), 0.75); ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(1.6, shY); ctx.lineTo(1.6, hipY); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineCap = 'butt';
    const strap = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke(); ctx.strokeStyle = tint(chestCol, -0.4); ctx.lineWidth = 2.4; ctx.stroke(); };
    strap(sw * 0.4, shY + 1, -ww * 0.5, hipY - 3);
    if (cls === 'rogue') strap(-sw * 0.4, shY + 1, ww * 0.5, hipY - 3);
    ctx.lineCap = 'round';
    if (q >= 3) for (const k of [0.25, 0.5, 0.75]) circle(ctx, lerp(sw * 0.4, -ww * 0.5, k), lerp(shY + 1, hipY - 3, k), 0.8 * u, tint(trim, 0.2)); // studs
  } else if (robe) {
    // the yoke: an embroidered band across the shoulders
    ctx.beginPath(); ctx.moveTo(-sw * 0.5, shY + th * 0.3); ctx.quadraticCurveTo(0, shY + th * 0.48, sw * 0.5, shY + th * 0.3);
    ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = tintA(tint(chestCol, -0.45), 0.55); ctx.lineWidth = 1;
    for (const k of [-0.2, 0.2]) { ctx.beginPath(); ctx.moveTo(sw * k, shY + th * 0.45); ctx.quadraticCurveTo(sw * k * 0.9, shY + th * 0.7, sw * k * 0.8, hipY); ctx.stroke(); }
    if (q >= 3) emblem(ctx, CLASS_EMBLEM[cls] || 'star', 0, shY + th * 0.66, sw * 0.1, tint(trim, 0.15));
  } else {
    ctx.strokeStyle = tintA(tint(chestCol, -0.45), 0.6); ctx.lineWidth = 1;
    for (const k of [-0.18, 0.2]) { ctx.beginPath(); ctx.moveTo(sw * k, shY + th * 0.4); ctx.quadraticCurveTo(sw * k * 0.8, shY + th * 0.7, sw * k * 0.9, hipY); ctx.stroke(); }
  }
  // the shade between the shoulder blades and down the left
  const sh = ctx.createLinearGradient(-sw * 0.5, 0, sw * 0.1, 0);
  sh.addColorStop(0, 'rgba(10,6,20,0.24)'); sh.addColorStop(1, 'rgba(10,6,20,0)');
  ctx.fillStyle = sh; ctx.fillRect(-sw, shY - 6, sw * 1.2, th + 14);
  ctx.restore();
  torso(); rim(ctx, torso, sw * 0.55, shY - 4, -sw * 0.5, hipY + 6, 1.4); ink(ctx, 1.4);

  // ---- below the belt
  if (plate) {
    for (let k = 1; k >= 0; k--) {
      const y = hipY + 2 + k * H * 0.032;
      const lame = () => { ctx.beginPath(); ctx.moveTo(-ww * 0.54, y); ctx.lineTo(ww * 0.54, y); ctx.quadraticCurveTo(ww * 0.6, y + H * 0.04, ww * 0.46, y + H * 0.046); ctx.lineTo(-ww * 0.46, y + H * 0.046); ctx.quadraticCurveTo(-ww * 0.6, y + H * 0.04, -ww * 0.54, y); ctx.closePath(); };
      lame(); ctx.fillStyle = metal(ctx, ww * 0.5, y, -ww * 0.5, y + H * 0.045, tint(chestCol, -0.08 * k)); ctx.fill(); ink(ctx, 1);
      if (q >= 2 && k === 1) { ctx.beginPath(); ctx.moveTo(-ww * 0.46, y + H * 0.04); ctx.lineTo(ww * 0.46, y + H * 0.04); ctx.strokeStyle = trim; ctx.lineWidth = 1.4; ctx.stroke(); }
    }
  } else if (mail) {
    const skirt = () => { ctx.beginPath(); ctx.moveTo(-ww * 0.52, hipY + 2); ctx.lineTo(ww * 0.52, hipY + 2); ctx.lineTo(ww * 0.58, hipY + H * 0.075); ctx.lineTo(-ww * 0.58, hipY + H * 0.075); ctx.closePath(); };
    skirt(); ctx.fillStyle = metal(ctx, ww * 0.5, hipY, -ww * 0.5, hipY + H * 0.08, tint(chestCol, -0.05)); ctx.fill();
    ctx.save(); ctx.clip(); ctx.strokeStyle = tintA(tint(chestCol, -0.5), 0.5); ctx.lineWidth = 0.8;
    for (let y = hipY + 3, row = 0; y < hipY + H * 0.08; y += 2.6, row++) for (let x = -ww * 0.6 + (row % 2) * 1.6; x < ww * 0.6; x += 3.2) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0.1, Math.PI - 0.1); ctx.stroke(); }
    ctx.restore(); skirt(); ink(ctx, 0.9);
  } else if (leather) {
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -ww * 0.52 : 0.5, x1 = s < 0 ? -0.5 : ww * 0.52;
      const flap = () => { ctx.beginPath(); ctx.moveTo(x0, hipY + 2); ctx.lineTo(x1, hipY + 2); ctx.lineTo(x1 - 1, hipY + H * 0.085); ctx.quadraticCurveTo((x0 + x1) / 2, hipY + H * 0.1, x0 + 1, hipY + H * 0.085); ctx.closePath(); };
      flap(); ctx.fillStyle = band(ctx, x1, hipY, x0, hipY + H * 0.09, tint(chestCol, s < 0 ? -0.18 : -0.06)); ctx.fill(); ink(ctx, 0.9);
    }
  } else if (!robe) {
    const hemT = () => { ctx.beginPath(); ctx.moveTo(-ww * 0.52, hipY + 2); ctx.lineTo(ww * 0.52, hipY + 2); ctx.lineTo(ww * 0.58, hipY + H * 0.06); ctx.quadraticCurveTo(0, hipY + H * 0.075, -ww * 0.58, hipY + H * 0.06); ctx.closePath(); };
    hemT(); ctx.fillStyle = band(ctx, ww * 0.5, hipY, -ww * 0.5, hipY + H * 0.07, tint(chestCol, -0.06)); ctx.fill(); ink(ctx, 0.9);
  }

  // ---- belt or sash
  const beltY = hipY - 1, bw = (robe ? 2.6 : 2.2) * u, bc = robe ? accent : plate ? tint(chestCol, -0.35) : '#4a3220';
  const belt = () => { ctx.beginPath(); ctx.moveTo(-ww * 0.53, beltY - bw); ctx.quadraticCurveTo(0, beltY - bw + 1.2 * u, ww * 0.53, beltY - bw); ctx.lineTo(ww * 0.54, beltY + bw); ctx.quadraticCurveTo(0, beltY + bw + 1.2 * u, -ww * 0.54, beltY + bw); ctx.closePath(); };
  belt(); ctx.fillStyle = band(ctx, 0, beltY - bw, 0, beltY + bw, bc); ctx.fill(); ink(ctx, 0.9);
  if (!robe) { // a pouch on the hip
    const pc = '#6a4424', px = -ww * 0.36;
    ctx.beginPath(); ctx.moveTo(px - ww * 0.13, beltY - 1); ctx.lineTo(px + ww * 0.13, beltY - 1); ctx.lineTo(px + ww * 0.12, beltY + H * 0.05); ctx.quadraticCurveTo(px, beltY + H * 0.065, px - ww * 0.12, beltY + H * 0.05); ctx.closePath();
    ctx.fillStyle = band(ctx, px + ww * 0.13, beltY, px - ww * 0.13, beltY + H * 0.06, pc); ctx.fill(); ink(ctx, 0.8);
    circle(ctx, px, beltY + H * 0.022, 0.7 * u, '#c8a860');
  }

  // ---- the cape, or what else hangs down the back
  const hemSway = -cs * 2.4 * u;
  if (L.cape) {
    const short = L.capeLen === 'short';
    const rank = L.outfitTier || q;
    if (L.crest) drawMantle(ctx,L,H,-sw*.08,shY+H*.11,-.12);
    drawCapeBack(ctx, L, { sw, shY, hipY, hem: short ? hipY + H * 0.1 : -H * 0.23, sx: hemSway, q:rank, trim:TRIM[rank], cls, u, short });
  } else if (robe && !L.hood) {
    // the robe's hood, down on the back
    const hood = () => { ctx.beginPath(); ctx.moveTo(-sw * 0.3, shY - 1 * u); ctx.quadraticCurveTo(-sw * 0.42, shY + th * 0.34, 0, shY + th * 0.5); ctx.quadraticCurveTo(sw * 0.42, shY + th * 0.34, sw * 0.3, shY - 1 * u); ctx.quadraticCurveTo(0, shY + 3 * u, -sw * 0.3, shY - 1 * u); ctx.closePath(); };
    hood(); ctx.fillStyle = band(ctx, sw * 0.3, shY, -sw * 0.3, shY + th * 0.5, tint(chestCol, -0.1)); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-sw * 0.2, shY + th * 0.12); ctx.quadraticCurveTo(0, shY + th * 0.3, sw * 0.2, shY + th * 0.12); ctx.strokeStyle = tintA(tint(chestCol, -0.5), 0.6); ctx.lineWidth = 1; ctx.stroke();
    hood(); ink(ctx, 1);
  } else if (cls === 'rogue') {
    drawScarfTailsBack(ctx, '#5a1e26', shY, H, hemSway);
  }
  if (mail && !L.cape) { // the tabard's back panel
    const tb = L.tabard || accent;
    const tab = () => { ctx.beginPath(); ctx.moveTo(-sw * 0.2, shY - 1); ctx.lineTo(sw * 0.2, shY - 1); ctx.lineTo(ww * 0.26, hipY + H * 0.13); ctx.lineTo(0, hipY + H * 0.11); ctx.lineTo(-ww * 0.26, hipY + H * 0.13); ctx.closePath(); };
    tab(); ctx.fillStyle = band(ctx, sw * 0.2, shY, -sw * 0.2, hipY, tb); ctx.fill();
    ctx.save(); ctx.clip(); tab(); ctx.strokeStyle = trim; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore(); tab(); ink(ctx, 0.8);
    emblem(ctx, CLASS_EMBLEM[cls] || 'sun', 0, shY + th * 0.45, sw * 0.1, q >= 3 ? '#ffd86a' : tint(trim, 0.15));
  }

  // ---- slung on the back: quiver, weapon, shield
  const w = g.weapon, off = g.offhand;
  if (cls === 'hunter') { ctx.save(); ctx.translate(sw * 0.2, H * 0.03); ctx.scale(-1, 1); drawQuiver(ctx, H, 0, shY, 0, false, 0); ctx.restore(); }
  if (w) {
    const sub = w.sub, wob = cs * 0.03;
    if (sub === 'staff') drawWeaponSlung(ctx, w, -sw * 0.06, shY + th * 0.62, -1.02 + wob, H, 1);
    else if (sub === 'bow') drawWeaponSlung(ctx, w, -sw * 0.12, shY + th * 0.5, -1.2 + wob, H, 1.1);
    else if (sub === 'dagger') { drawWeaponSlung(ctx, w, ww * 0.3, beltY, 2.0 + wob, H, 1); if (L.dual) drawWeaponSlung(ctx, w, -ww * 0.3, beltY, 1.14 - wob, H, 1); }
    else if (sub === 'sword' || sub === 'greatsword') { // hilt over the shoulder, point at the far hip
      drawWeaponSlung(ctx, w, sw * 0.36, shY - H * 0.035, 2.02 + wob, H, 0.95);
      if (L.dual) drawWeaponSlung(ctx, w, -sw * 0.36, shY - H * 0.035, 1.12 - wob, H, 0.95);
    } else { // hafted: head up over the shoulder
      drawWeaponSlung(ctx, w, -ww * 0.4, hipY + H * 0.03, -1.0 + wob, H, 0.95);
      if (L.dual) drawWeaponSlung(ctx, w, ww * 0.4, hipY + H * 0.03, -2.14 - wob, H, 0.95);
    }
  }
  if (off && off.sub === 'shield') { ctx.save(); ctx.translate(0, shY + th * 0.56); ctx.scale(0.74, 0.74); drawShield(ctx, off, 0, 0, H, false); ctx.restore(); }

  // ---- shoulders
  const shoulder = (s) => {
    const px = s * sw * 0.46, py = shY + 4.8 * u, dim = s < 0 ? -0.14 : 0, k = (1 - cs * s) / 2, tilt = s * (0.3 + 0.25 * k);
    if (plate || L.pauldrons) {
      const f = .94 + .04 * Math.max(0, q - 2);
      ctx.save(); ctx.translate(px, py - k * 2 * u); ctx.rotate(tilt);
      const dome = () => { ctx.beginPath(); ctx.ellipse(0, 0, sw * 0.27 * f, H * 0.082 * f, 0, Math.PI * 0.96, Math.PI * 2.04); ctx.quadraticCurveTo(0, H * 0.03, -sw * 0.27 * f, H * 0.012); ctx.closePath(); };
      dome(); ctx.fillStyle = metal(ctx, sw * 0.27, -H * 0.08, -sw * 0.27, H * 0.03, tint(chestCol, dim + 0.06)); ctx.fill();
      rim(ctx, dome, sw * 0.2, -H * 0.08, -sw * 0.27, H * 0.02, 1); ink(ctx, 1);
      if (q >= 2) { ctx.beginPath(); ctx.ellipse(0, 0, sw * 0.27 * f, H * 0.082 * f, 0, Math.PI * 0.98, Math.PI * 2.02); ctx.strokeStyle = tint(trim, dim); ctx.lineWidth = 1.5; ctx.stroke(); }
      if (q >= 3) { ctx.beginPath(); ctx.ellipse(0, -H * 0.012, sw * 0.17 * f, H * 0.05 * f, 0, Math.PI * 1.02, Math.PI * 1.98); ctx.strokeStyle = tintA(tint(chestCol, -0.55), 0.6); ctx.lineWidth = 0.9; ctx.stroke(); }
      if (q >= 4) { // a fin (paladin) or spikes (the rest)
        if (cls === 'paladin') { ctx.beginPath(); ctx.moveTo(s * sw * 0.02, -H * 0.07); ctx.quadraticCurveTo(s * sw * 0.26, -H * 0.2, s * sw * 0.36, -H * 0.12); ctx.quadraticCurveTo(s * sw * 0.24, -H * 0.09, s * sw * 0.2, -H * 0.04); ctx.closePath(); ctx.fillStyle = metal(ctx, 0, -H * 0.2, s * sw * 0.3, -H * 0.04, tint(trim, dim)); ctx.fill(); ink(ctx, 0.9); }
        else for (const t of [-0.12, 0.1]) { ctx.beginPath(); ctx.moveTo(s * sw * (t - 0.05), -H * 0.07); ctx.lineTo(s * sw * (t + 0.03), -H * (q >= 5 ? 0.17 : 0.14)); ctx.lineTo(s * sw * (t + 0.07), -H * 0.065); ctx.closePath(); ctx.fillStyle = metal(ctx, 0, -H * 0.16, sw * 0.1, -H * 0.06, tint(trim, dim)); ctx.fill(); ink(ctx, 0.8); }
      }
      for (const t of [-0.14, 0.14]) circle(ctx, sw * t * f, -H * 0.03, 0.85, tint(chestCol, 0.5));
      ctx.restore();
      return;
    }
    if (cls === 'druid') {
      ctx.save(); ctx.translate(px, py - k * 1.5 * u); ctx.rotate(s * 0.25 * k); ctx.translate(-px, -py);
      for (const [row, n] of [[0, 4], [1, 3]]) for (let i = 0; i < n; i++) {
        const t = (i + row * 0.5) / 3.5, lx = px - sw * 0.2 + t * sw * 0.4, ly = py - 2 * u + row * 2.6 * u - Math.sin(t * Math.PI) * 2 * u;
        ctx.save(); ctx.translate(lx, ly); ctx.rotate(s * (0.5 - t * 0.2));
        ctx.beginPath(); ctx.moveTo(0, -0.5 * u); ctx.quadraticCurveTo(2.2 * u, 2 * u, 0, 4.8 * u); ctx.quadraticCurveTo(-2.2 * u, 2 * u, 0, -0.5 * u);
        ctx.fillStyle = band(ctx, 1, 0, -1, 4 * u, tint((i + row) % 2 ? '#4e6e2c' : '#66863a', dim - row * 0.08)); ctx.fill(); ink(ctx, 0.55);
        ctx.restore();
      }
      ctx.restore();
      return;
    }
    const cap = (rx, ry, col, m, fur) => { ctx.save(); ctx.translate(px, py - k * 1.5 * u); ctx.rotate(tilt);
      if (fur) for (let i = 0; i < 5; i++) { // tufts of fur under the rim
        const t = i / 4, fx = -rx * 0.84 + t * rx * 1.68, fy = ry * (0.1 + Math.sin(t * Math.PI) * 0.22) - 0.4 * u, len = (2.6 + Math.sin(t * Math.PI) * 1.1) * u;
        ctx.beginPath(); ctx.moveTo(fx - 1.7 * u, fy); ctx.quadraticCurveTo(fx - 0.9 * u, fy + len * 0.9, fx, fy + len); ctx.quadraticCurveTo(fx + 1.1 * u, fy + len * 0.6, fx + 1.7 * u, fy); ctx.closePath();
        ctx.fillStyle = band(ctx, fx, fy, fx, fy + len, tint(fur, dim + (i % 2 ? -0.1 : 0.06)), 0.2, -0.35); ctx.fill(); ink(ctx, 0.6);
      }
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 0.98, Math.PI * 2.02); ctx.quadraticCurveTo(0, ry * 0.4, -rx, ry * 0.12); ctx.closePath(); ctx.fillStyle = (m ? metal : band)(ctx, rx, -ry, -rx, ry * 0.4, col); ctx.fill(); ink(ctx, 0.9); if (q >= 2) { ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 1.0, Math.PI * 2.0); ctx.strokeStyle = tint(trim, dim); ctx.lineWidth = 1.3; ctx.stroke(); } ctx.restore(); };
    const fur = cls === 'shaman' ? '#cbb894' : null; // a stormcaller's guards are fur-trimmed
    if (mail) cap(sw * 0.25, H * 0.06, tint(chestCol, dim), true, fur);
    else if (leather || fur) cap(sw * 0.23, H * 0.055, tint(fur ? '#6a4a2e' : chestCol, dim - 0.08), false, fur);
    else if (robe && (cls === 'warlock' || q >= 2)) cap(sw * 0.24, H * 0.052, cls === 'warlock' ? tint('#2a1a36', dim) : tint(chestCol, dim + 0.06), false);
  };
  shoulder(-1); shoulder(1);
  if (cls === 'mage') { // the tall collar, standing round the neck
    const col = () => { ctx.beginPath(); ctx.moveTo(-sw * 0.3, shY + 2 * u); ctx.quadraticCurveTo(-sw * 0.4, shY - H * 0.1, -sw * 0.2, shY - H * 0.13); ctx.quadraticCurveTo(0, shY - H * 0.08, sw * 0.2, shY - H * 0.13); ctx.quadraticCurveTo(sw * 0.4, shY - H * 0.1, sw * 0.3, shY + 2 * u); ctx.quadraticCurveTo(0, shY + 5 * u, -sw * 0.3, shY + 2 * u); ctx.closePath(); };
    col(); ctx.fillStyle = band(ctx, sw * 0.3, shY - H * 0.13, -sw * 0.3, shY, accent); ctx.fill(); ctx.strokeStyle = trim; ctx.lineWidth = 1.4; ctx.stroke(); ink(ctx, 1);
  }
  ctx.restore(); // body frame

  // ---- neck and the back of the head
  if (!(cls === 'mage')) seg(ctx, sway, shY + 2 * u, headX, headY + hr * 0.6, H * 0.085, H * 0.08, tint(skin, -0.14));
  if (plate || mail) { // the gorget
    ctx.beginPath(); ctx.ellipse(sway, shY + 0.5 * u, sw * 0.2, H * 0.03, 0, 0, TAU); ctx.fillStyle = metal(ctx, sw * 0.2, shY - 3, -sw * 0.2, shY + 4, chestCol); ctx.fill(); ink(ctx, 1);
    if (q >= 2) { ctx.beginPath(); ctx.ellipse(sway, shY + 0.5 * u, sw * 0.2, H * 0.03, 0, 0.1, Math.PI - 0.1); ctx.strokeStyle = trim; ctx.lineWidth = 1.2; ctx.stroke(); }
  }
  drawHeroHeadBack(ctx, L, headX, headY, hr, { cs, q: pq.head, u, H, shY });
  ctx.restore();
}

// A scarf's two ends hanging down the back from the nape.
function drawScarfTailsBack(ctx, col, shY, H, sx) {
  for (const k of [0, 1]) {
    const x = (k ? 1 : -1) * H * 0.02, l = H * (0.2 + k * 0.05), ex = x + sx * (0.8 + k * 0.3) + (k ? 2 : -2);
    ctx.beginPath(); ctx.moveTo(x - 1.6, shY); ctx.quadraticCurveTo(x - 1.6 + sx * 0.3, shY + l * 0.5, ex - 2, shY + l); ctx.lineTo(ex + 2, shY + l + 1.5); ctx.quadraticCurveTo(x + 1.6 + sx * 0.3, shY + l * 0.5, x + 1.6, shY); ctx.closePath();
    ctx.fillStyle = band(ctx, x + 2, shY, x - 2, shY + l, tint(col, k ? -0.2 : 0)); ctx.fill(); ink(ctx, 0.9);
  }
}

// How far below the head's centre a beard's sides show from behind (head radii), by style.
const FH_BACK = { short: 1.05, chops: 1.0, full: 1.35, braided: 1.3, forked: 1.45, long: 1.7 };

// The back of a head: skull, ears, hair by style, or the back of a helm, cap or hood.
function drawHeroHeadBack(ctx, L, x, y, r, o) {
  const skin = L.skin || '#e0b090', race = L.race || 'human', hair = L.hair || '#3a2a1a';
  const q = o.q, trim = (L.kt && L.kt.head) || TRIM[q], sx = -o.cs * r * 0.14;
  const hb = (x1, y1, x2, y2) => band(ctx, x1, y1, x2, y2, hair, 0.28, -0.35);
  ctx.save(); ctx.translate(x, y);
  const mino = race === 'minotaur';
  const wide = race === 'orc' || race === 'troll' ? 1.08 : mino ? 1.12 : 1;

  if (mino && L.horns) for (const s of [-1, 1]) { // horns sweep out and up, each style its own reach
    const hs = L.hornStyle || 'default', hc = s > 0 ? '#efe4c8' : '#d8ccb0';
    if (hs === 'ram') { // a curl at each side of the head
      ctx.beginPath(); ctx.moveTo(s * r * 0.45, -r * 0.85); ctx.bezierCurveTo(s * r * 1.9, -r * 1.5, s * r * 2.2, r * 0.3, s * r * 1.35, r * 0.35); ctx.quadraticCurveTo(s * r * 1.0, r * 0.3, s * r * 1.1, -r * 0.05); ctx.quadraticCurveTo(s * r * 1.6, -r * 0.1, s * r * 1.45, -r * 0.5); ctx.quadraticCurveTo(s * r * 1.2, -r * 0.8, s * r * 0.6, -r * 0.35); ctx.closePath();
      ctx.fillStyle = band(ctx, s * r * 1.8, -r, s * r * 0.5, r * 0.3, hc); ctx.fill(); ink(ctx);
      continue;
    }
    const [cx, cy, tx, ty] = { long: [2.15, -1.0, 1.95, -2.55], up: [1.2, -1.2, 0.85, -2.35], back: [1.5, -0.95, 1.15, -1.55], stub: [1.3, -0.9, 1.15, -1.4] }[hs] || [1.75, -0.95, 1.5, -2.0];
    const ax = 0.55, ay = -0.75, bx = 0.6, by = -0.3, c2x = cx * 0.7, c2y = cy * 1.15;
    const q = (a, c, b, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
    const k = hs === 'broken' && s > 0 ? 0.5 : 1;
    ctx.beginPath(); ctx.moveTo(s * r * ax, r * ay);
    ctx.quadraticCurveTo(s * r * (ax + (cx - ax) * k), r * (ay + (cy - ay) * k), s * r * q(ax, cx, tx, k), r * q(ay, cy, ty, k));
    if (k < 1) ctx.lineTo(s * r * (q(ax, cx, tx, k) - 0.12), r * (q(ay, cy, ty, k) + 0.2));
    ctx.lineTo(s * r * q(bx, c2x, tx, k), r * q(by, c2y, ty, k));
    ctx.quadraticCurveTo(s * r * (bx + (c2x - bx) * k), r * (by + (c2y - by) * k), s * r * bx, r * by); ctx.closePath();
    ctx.fillStyle = band(ctx, s * r * tx, r * ty, s * r * 0.5, -r * 0.4, hc); ctx.fill(); ink(ctx);
    if (hs === 'banded') for (const t of [0.35, 0.6]) {
      ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(s * r * q(ax, cx, tx, t), r * q(ay, cy, ty, t)); ctx.lineTo(s * r * q(bx, c2x, tx, t), r * q(by, c2y, ty, t));
      ctx.strokeStyle = INK; ctx.lineWidth = r * 0.2 + 1.4; ctx.stroke(); ctx.strokeStyle = '#e8c050'; ctx.lineWidth = r * 0.2; ctx.stroke(); ctx.lineCap = 'round';
    }
  }
  // ears first, so the skull and hair overlap their roots
  const covered = L.helm || L.hood;
  if (!covered) for (const s of [-1, 1]) {
    const ec = tint(skin, s < 0 ? -0.16 : -0.06);
    if (mino) blob(ctx, s * r * 1.2, -r * 0.2, r * 0.42, r * 0.2, ec, s * 0.4);
    else if (L.ears === 'long' || race === 'troll') {
      const tx = race === 'troll' ? 2.05 : 1.7, ty = race === 'troll' ? -0.25 : -0.95;
      ctx.beginPath(); ctx.moveTo(s * r * 0.8, -r * 0.1); ctx.quadraticCurveTo(s * r * 1.3, -r * 0.5, s * r * tx, r * ty); ctx.quadraticCurveTo(s * r * 1.25, r * 0.3, s * r * 0.8, r * 0.42); ctx.closePath();
      ctx.fillStyle = ec; ctx.fill(); ink(ctx, 0.95);
    } else if (L.ears === 'big') blob(ctx, s * r * 1.18, r * 0.02, r * 0.4, r * 0.5, ec, s * 0.25);
    else blob(ctx, s * r * 0.98 * wide, r * 0.16, r * 0.16, r * 0.26, ec);
  }
  // a beard broad enough to show from behind: its sides, past the jaw, either side of the neck
  const fh = L.fhair !== undefined ? L.fhair : L.beard ? 'full' : null, fl = FH_BACK[fh];
  if (fl) for (let s = -1; s <= 1; s += 2) {
    const lo = mino ? 0.35 : 0; // a bull's beard grows lower, under the muzzle
    ctx.beginPath(); ctx.moveTo(s * r * 0.62 * wide, r * (0.4 + lo)); ctx.quadraticCurveTo(s * r * 1.06 * wide, r * (0.75 + lo), s * r * (0.74 + fl * 0.06) + sx * fl * 0.4, r * (fl + lo));
    ctx.quadraticCurveTo(s * r * 0.5, r * (fl * 0.85 + lo), s * r * 0.38, r * (0.75 + lo)); ctx.closePath();
    ctx.fillStyle = hb(s * r, r * 0.3, 0, r * fl); ctx.fill(); ink(ctx, 0.9);
  }
  // skull
  const skull = () => { ctx.beginPath(); ctx.ellipse(0, 0, r * wide, r, 0, 0, TAU); };
  skull();
  const sg = ctx.createRadialGradient(r * 0.4, -r * 0.4, r * 0.1, 0, 0, r * 1.5);
  sg.addColorStop(0, tint(skin, 0.14)); sg.addColorStop(0.6, tint(skin, -0.04)); sg.addColorStop(1, tint(skin, -0.34));
  ctx.fillStyle = sg; ctx.fill(); ink(ctx, 1.05);
  if (race === 'undead' && !covered) { ctx.strokeStyle = tintA(tint(skin, -0.5), 0.5); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 0.5); ctx.quadraticCurveTo(0, r * 0.7, r * 0.3, r * 0.5); ctx.stroke(); }

  // ---- hair
  const style = L.hairStyle || null;
  const strands = (pts) => { ctx.strokeStyle = tintA(tint(hair, 0.35), 0.5); ctx.lineWidth = 0.8; for (const p of pts) { ctx.beginPath(); ctx.moveTo(p[0] * r, p[1] * r); ctx.quadraticCurveTo(p[2] * r, p[3] * r, p[4] * r, p[5] * r); ctx.stroke(); } };
  const shine = () => { ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.82, Math.PI * 1.5, Math.PI * 1.86); ctx.strokeStyle = tintA(tint(hair, 0.65), 0.4); ctx.lineWidth = r * 0.15; ctx.lineCap = 'round'; ctx.stroke(); };
  // the cap of hair over the whole back of the head, down to `len` (in head radii) at the nape
  const cap = (len, wave) => {
    const R = r * 1.14 * wide;
    ctx.beginPath(); ctx.arc(0, -r * 0.08, R, Math.PI, 0);
    if (len > 1.2) { // falling over the shoulders, the ends swaying
      ctx.bezierCurveTo(R * 1.05, r * 0.5, R * 1.0 + sx * 0.5, r * len * 0.6, R * 0.86 + sx, r * len);
      const n = 4; for (let i = 0; i < n; i++) { const x0 = R * 0.86 - (2 * R * 0.86 * i) / n + sx, x1 = R * 0.86 - (2 * R * 0.86 * (i + 1)) / n + sx; ctx.quadraticCurveTo((x0 + x1) / 2, r * (len + (wave || 0.16)), x1, r * (len - (i % 2 ? 0 : 0.08))); }
      ctx.bezierCurveTo(-R * 1.0 + sx * 0.5, r * len * 0.6, -R * 1.05, r * 0.5, -R, -r * 0.08);
    } else { ctx.quadraticCurveTo(R * 1.02, r * len * 0.8, R * 0.62, r * len); ctx.quadraticCurveTo(0, r * (len + 0.22), -R * 0.62, r * len); ctx.quadraticCurveTo(-R * 1.02, r * len * 0.8, -R, -r * 0.08); }
    ctx.closePath();
    ctx.fillStyle = hb(R * 0.6, -r * 1.1, -R, r * len); ctx.fill(); ink(ctx);
  };
  if (!covered && style !== 'bald') {
    if (L.mohawk) { // a crest down the middle of a shaved head
      ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.55);
      ctx.lineTo(-r * 0.26, -r * 0.7); ctx.lineTo(-r * 0.42, -r * 1.25); ctx.lineTo(-r * 0.14, -r * 1.15); ctx.lineTo(0, -r * 1.85); ctx.lineTo(r * 0.14, -r * 1.15); ctx.lineTo(r * 0.42, -r * 1.25); ctx.lineTo(r * 0.26, -r * 0.7);
      ctx.lineTo(r * 0.2, r * 0.55); ctx.closePath();
      ctx.fillStyle = hb(r * 0.3, -r * 1.8, -r * 0.3, r * 0.5); ctx.fill(); ink(ctx);
    } else if (mino && !style) {
      ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.8); ctx.quadraticCurveTo(0, -r * 1.5, r * 0.5, -r * 0.8); ctx.quadraticCurveTo(0, -r * 0.5, -r * 0.5, -r * 0.8); ctx.fillStyle = hb(0, -r * 1.4, 0, -r * 0.6); ctx.fill(); ink(ctx);
    } else if (style === 'spiky' || (race === 'gnome' && !style)) {
      ctx.beginPath();
      const n = 13; for (let i = 0; i <= n; i++) { const a = Math.PI * (0.92 + (1.16 * i) / n), R = r * (i % 2 ? 1.02 : 1.5 + (i % 3) * 0.1); ctx.lineTo(Math.cos(a) * R, -r * 0.05 + Math.sin(a) * R); }
      ctx.quadraticCurveTo(r * 0.9, r * 0.8, 0, r * 0.75); ctx.quadraticCurveTo(-r * 0.9, r * 0.8, -r * 1.0, r * 0.2); ctx.closePath();
      ctx.fillStyle = hb(r, -r * 1.4, -r, r * 0.6); ctx.fill(); ink(ctx);
    } else if (style === 'topknot' || (race === 'orc' && !L.longHair && !style)) {
      ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.82); ctx.quadraticCurveTo(0, -r * 1.2, r * 0.55, -r * 0.82); ctx.quadraticCurveTo(r * 0.35, r * 0.1, 0, r * 0.2); ctx.quadraticCurveTo(-r * 0.35, r * 0.1, -r * 0.55, -r * 0.82); ctx.closePath();
      ctx.fillStyle = hb(r * 0.5, -r, -r * 0.5, r * 0.2); ctx.fill(); ink(ctx);
      ctx.beginPath(); ctx.moveTo(0, -r * 1.0); ctx.quadraticCurveTo(sx * 0.6, -r * 0.2, sx, r * 0.95);
      ctx.strokeStyle = INK; ctx.lineWidth = r * 0.3 + 2; ctx.lineCap = 'round'; ctx.stroke(); ctx.strokeStyle = tint(hair, 0.05); ctx.lineWidth = r * 0.3; ctx.stroke();
      blob(ctx, 0, -r * 1.08, r * 0.32, r * 0.27, hair);
    } else if (race === 'undead' && !style) {
      ctx.beginPath(); ctx.arc(0, -r * 0.08, r * 1.08, Math.PI, 0);
      for (const [px, py] of [[0.95, 1.3], [0.7, 0.5], [0.5, 1.5], [0.2, 0.6], [-0.1, 1.2], [-0.4, 0.5], [-0.7, 1.4], [-0.9, 0.4]]) ctx.lineTo(r * px + sx * py * 0.5, r * py);
      ctx.closePath(); ctx.fillStyle = hb(r, -r, -r, r); ctx.fill(); ink(ctx);
    } else if (style === 'curly') { // a round mass of curls
      const cs = [[-0.95, 0.45, 0.4], [-1.08, -0.15, 0.44], [-0.8, -0.8, 0.46], [-0.3, -1.18, 0.46], [0.3, -1.18, 0.46], [0.8, -0.8, 0.46], [1.08, -0.15, 0.44], [0.95, 0.45, 0.4], [-0.45, 0.7, 0.42], [0.45, 0.7, 0.42], [0, 0.85, 0.4], [0, -0.2, 0.9]];
      ctx.beginPath(); for (const [cx, cy, cr] of cs) { ctx.moveTo((cx + cr) * r, cy * r); ctx.arc(cx * r, cy * r, cr * r, 0, TAU); }
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke(); ctx.fillStyle = hb(r, -r * 1.5, -r, r); ctx.fill();
      ctx.strokeStyle = tintA(tint(hair, 0.4), 0.55); ctx.lineWidth = 0.8;
      for (const [cx, cy, cr] of cs) { ctx.beginPath(); ctx.arc(cx * r, cy * r, Math.min(cr, 0.46) * r * 0.55, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke(); }
    } else if (style === 'buzz') { // cropped close to the skull
      ctx.beginPath(); ctx.arc(0, -r * 0.03, r * 1.03 * wide, Math.PI, 0); ctx.quadraticCurveTo(r * 0.95 * wide, r * 0.55, 0, r * 0.62); ctx.quadraticCurveTo(-r * 0.95 * wide, r * 0.55, -r * 1.03 * wide, -r * 0.03); ctx.closePath();
      ctx.fillStyle = tintA(tint(hair, -0.05), 0.82); ctx.fill(); ink(ctx, 0.8);
    } else {
      const long = style ? style === 'long' || style === 'wavy' : race === 'elf' || L.longHair;
      const rope = (x0, y0, cx, cy, x1, y1, w) => { // a thick lock or tail, inked round
        ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0 * r, y0 * r); ctx.quadraticCurveTo(cx * r, cy * r, x1 * r + sx, y1 * r);
        ctx.strokeStyle = INK; ctx.lineWidth = r * w + 1.8; ctx.stroke(); ctx.strokeStyle = tint(hair, 0.03); ctx.lineWidth = r * w; ctx.stroke();
      };
      if (style === 'highpony') {
        cap(0.72);
        ctx.beginPath(); ctx.moveTo(-r * 0.28, -r * 0.75); ctx.bezierCurveTo(-r * 0.6, r * 0.2, -r * 0.4 + sx, r * 1.1, sx * 1.6, r * 1.75); ctx.bezierCurveTo(r * 0.4 + sx, r * 1.1, r * 0.6, r * 0.2, r * 0.28, -r * 0.75); ctx.closePath();
        ctx.fillStyle = hb(r * 0.4, -r * 0.7, -r * 0.4, r * 1.7); ctx.fill(); ink(ctx);
        strands([[-0.1, -0.4, -0.2, 0.6, 0, 1.5], [0.15, -0.4, 0.2, 0.5, 0.05, 1.3]]);
        blob(ctx, 0, -r * 0.72, r * 0.3, r * 0.17, tint(hair, -0.4));
      } else if (style === 'pigtails') {
        for (const s of [-1, 1]) rope(s * 0.9, 0.1, s * 1.25, 0.9, s * 0.95, 1.7, 0.38);
        cap(0.72);
        for (const s of [-1, 1]) blob(ctx, s * r * 0.95, r * 0.22, r * 0.17, r * 0.2, tint(hair, -0.4));
        ctx.beginPath(); ctx.moveTo(0, -r * 1.1); ctx.lineTo(0, r * 0.7); ctx.strokeStyle = tintA(tint(hair, -0.5), 0.5); ctx.lineWidth = 0.8; ctx.stroke(); // the parting
      } else if (style === 'sidebraid') { // the braid goes forward over one shoulder
        cap(0.72);
        for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(r * (0.5 + i * 0.28), r * (0.5 + i * 0.3)); ctx.rotate(-0.9 + (i % 2 ? 0.4 : -0.4)); ctx.beginPath(); ctx.ellipse(0, 0, r * 0.2, r * 0.28, 0, 0, TAU); ctx.fillStyle = hb(r * 0.2, -r * 0.3, -r * 0.2, r * 0.3); ctx.fill(); ink(ctx, 0.9); ctx.restore(); }
      } else if (style === 'locs') {
        cap(0.6);
        for (const [x0, y1] of [[-0.9, 1.35], [-0.55, 1.65], [-0.2, 1.5], [0.2, 1.7], [0.55, 1.45], [0.9, 1.6]]) rope(x0 * 0.7, -0.5, x0 * 1.1, 0.5, x0, y1, 0.27);
        for (const [x0, y1] of [[-0.55, 1.3], [0.2, 1.35]]) circle(ctx, r * x0 + sx * 0.8, r * y1, r * 0.1, '#d8b860');
      } else if (style === 'slick') {
        cap(0.9);
        strands([[-0.6, -0.9, -0.5, 0, -0.3, 0.9], [-0.2, -1.1, -0.2, 0, -0.1, 1.0], [0.2, -1.1, 0.2, 0, 0.1, 1.0], [0.6, -0.9, 0.5, 0, 0.3, 0.9]]);
      } else if (style === 'ponytail') {
        cap(0.72);
        ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.1); ctx.bezierCurveTo(-r * 0.55, r * 0.9, -r * 0.35 + sx, r * 1.7, sx * 1.6, r * 2.3); ctx.bezierCurveTo(r * 0.35 + sx, r * 1.7, r * 0.55, r * 0.9, r * 0.3, -r * 0.1); ctx.closePath();
        ctx.fillStyle = hb(r * 0.4, 0, -r * 0.4, r * 2.2); ctx.fill(); ink(ctx);
        strands([[-0.1, 0.3, -0.15, 1.2, 0, 2.0], [0.15, 0.3, 0.2, 1.1, 0.05, 1.8]]);
        blob(ctx, 0, -r * 0.05, r * 0.3, r * 0.17, tint(hair, -0.4));
      } else if (style === 'braid') {
        cap(0.72);
        for (let i = 0; i < 6; i++) { const k = i / 5; ctx.save(); ctx.translate(sx * k * 1.5, r * (0.1 + k * 2.1)); ctx.rotate(i % 2 ? 0.5 : -0.5); ctx.beginPath(); ctx.ellipse(0, 0, r * 0.2, r * 0.3, 0, 0, TAU); ctx.fillStyle = hb(r * 0.2, -r * 0.3, -r * 0.2, r * 0.3); ctx.fill(); ink(ctx, 0.9); ctx.restore(); }
        blob(ctx, sx * 1.5, r * 2.4, r * 0.12, r * 0.1, tint(hair, -0.35));
      } else cap(style === 'wavy' ? 2.9 : long ? 2.2 : style === 'bob' || style === 'fringe' ? 1.1 : 0.72, style === 'wavy' ? 0.34 : 0);
      strands(long ? [[-0.5, -0.6, -0.7, 0.6, -0.55, 1.9], [0, -0.9, 0.1, 0.5, 0.0, 2.0], [0.5, -0.6, 0.7, 0.6, 0.55, 1.9]] : [[-0.5, -0.7, -0.6, 0, -0.4, 0.55], [0, -1.0, 0.1, -0.2, 0, 0.7], [0.5, -0.7, 0.6, 0, 0.4, 0.55]]);
      shine();
      if (style === 'bun') { blob(ctx, 0, -r * 0.55, r * 0.46, r * 0.4, hair); ctx.beginPath(); ctx.arc(0, -r * 0.55, r * 0.26, Math.PI * 1.1, Math.PI * 1.9); ctx.strokeStyle = tintA(tint(hair, 0.35), 0.55); ctx.lineWidth = 0.8; ctx.stroke(); }
    }
  }

  // ---- headgear from behind
  if (L.helm) {
    const c = L.helm, R = r * 1.14 * wide;
    const dome = () => { ctx.beginPath(); ctx.arc(0, -r * 0.04, R, Math.PI, 0); ctx.lineTo(R, r * 0.3); ctx.quadraticCurveTo(R * 1.12, r * 0.95, R * 0.78, r * 1.06); ctx.quadraticCurveTo(0, r * 1.3, -R * 0.78, r * 1.06); ctx.quadraticCurveTo(-R * 1.12, r * 0.95, -R, r * 0.3); ctx.closePath(); };
    dome(); ctx.fillStyle = metal(ctx, R, -r, -R, r, c); ctx.fill();
    ctx.save(); ctx.clip();
    // the neck guard's lames, the brow band carried round, a ridge over the crown
    ctx.strokeStyle = tintA(tint(c, -0.6), 0.6); ctx.lineWidth = 0.8;
    for (const k of [0.55, 0.82]) { ctx.beginPath(); ctx.moveTo(-R * 1.2, r * k); ctx.quadraticCurveTo(0, r * (k + 0.26), R * 1.2, r * k); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-R * 1.2, r * 0.18); ctx.quadraticCurveTo(0, r * 0.42, R * 1.2, r * 0.18); ctx.lineTo(R * 1.2, r * 0.4); ctx.quadraticCurveTo(0, r * 0.64, -R * 1.2, r * 0.4); ctx.closePath();
    ctx.fillStyle = q >= 2 ? trim : tint(c, -0.22); ctx.fill(); ctx.strokeStyle = tintA(tint(c, -0.65), 0.7); ctx.lineWidth = 0.7; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r * 0.07, -R); ctx.lineTo(r * 0.07, r * 0.22); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r * 0.07, -R); ctx.lineTo(-r * 0.07, r * 0.22); ctx.strokeStyle = tintA(tint(c, -0.6), 0.6); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.restore();
    dome(); rim(ctx, dome, R, -r, -R, r, 1); ink(ctx);
    for (const k of [-0.6, 0, 0.6]) circle(ctx, R * k, r * (0.4 - Math.abs(k) * 0.12), r * 0.05, tint(c, 0.6));
    drawHelmCrest(ctx, L, r, R, q, true, sx);
  } else if (L.cap) {
    const c = L.cap, R = r * 1.1 * wide;
    const dome = () => { ctx.beginPath(); ctx.arc(0, -r * 0.05, R, Math.PI, 0); ctx.quadraticCurveTo(R * 1.02, r * 0.5, R * 0.6, r * 0.62); ctx.quadraticCurveTo(0, r * 0.82, -R * 0.6, r * 0.62); ctx.quadraticCurveTo(-R * 1.02, r * 0.5, -R, -r * 0.05); ctx.closePath(); };
    dome(); ctx.fillStyle = band(ctx, R, -r, -R, r * 0.6, c); ctx.fill(); ink(ctx);
    ctx.beginPath(); ctx.moveTo(0, -R - r * 0.05); ctx.lineTo(0, r * 0.7); ctx.strokeStyle = tintA(tint(c, -0.5), 0.6); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.setLineDash([1.6, 1.6]); ctx.strokeStyle = tintA(tint(c, 0.4), 0.8); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(0, -r * 0.05, R * 0.8, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); ctx.setLineDash([]);
    if (q >= 2) { ctx.beginPath(); ctx.moveTo(-R * 0.98, r * 0.12); ctx.quadraticCurveTo(0, r * 0.4, R * 0.98, r * 0.12); ctx.strokeStyle = trim; ctx.lineWidth = 1.5; ctx.stroke(); }
    if (q >= 3) drawCapFeather(ctx, L, r, true);
  } else if (L.hood) {
    const c = L.hood;
    const hood = () => { ctx.beginPath(); ctx.moveTo(-r * 1.34, r * 1.2); ctx.quadraticCurveTo(-r * 1.6, -r * 0.85, -r * 0.1, -r * 1.42); ctx.quadraticCurveTo(r * 1.6, -r * 0.85, r * 1.34, r * 1.2); ctx.quadraticCurveTo(0, r * 1.62, -r * 1.34, r * 1.2); ctx.closePath(); };
    hood(); ctx.fillStyle = band(ctx, r * 1.2, -r * 1.2, -r * 1.3, r * 1.2, c, 0.2, -0.4); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = tintA(tint(c, -0.5), 0.5); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 1.4); ctx.quadraticCurveTo(r * 0.1, 0, -r * 0.05, r * 1.5); ctx.stroke(); // the seam
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.8, -r * 0.6); ctx.quadraticCurveTo(s * r * 1.0, r * 0.3, s * r * 0.7, r * 1.3); ctx.stroke(); }
    if (q >= 2) { hood(); ctx.strokeStyle = trim; ctx.lineWidth = 2.2; ctx.stroke(); }
    ctx.restore();
    hood(); ink(ctx);
    if (q >= 3) emblem(ctx, CLASS_EMBLEM[L.cls] || 'star', r * 0.02, -r * 0.1, r * 0.34, tint(trim, 0.15));
    if (q >= 4) drawHoodOrnament(ctx, L, r, q, true);
  }
  ctx.restore();
}
