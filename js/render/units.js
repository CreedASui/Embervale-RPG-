'use strict';
// Procedural drawing of characters and creatures, side view, facing +x.
// Every function draws around the unit's feet at (0,0); callers translate/flip.

const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// A label with a dark outline (names over heads, its corners rounded), drawn once into a bitmap at the screen's own scale
// and copied after that, on whole device pixels so it stays as crisp as text written each frame.
// Text is one of the dearest things to draw on a canvas; a town's names cost a few image copies.
const _labels = new Map();
function labelText(ctx, text, x, y, font, fill, stroke, lw) {
  if (typeof document === 'undefined' || !text) { ctx.font = font; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(text, x, y); ctx.fillStyle = fill; ctx.fillText(text, x, y); return; }
  const m = ctx.getTransform();
  if (m.b || m.c || m.a <= 0 || m.d <= 0) { ctx.font = font; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(text, x, y); ctx.fillStyle = fill; ctx.fillText(text, x, y); return; }
  const k = m.a, key = text + '|' + font + '|' + fill + '|' + stroke + '|' + lw + '|' + Math.round(k * 32);
  let L = _labels.get(key);
  if (!L) {
    if (_labels.size > 400) _labels.clear();
    const cv = document.createElement('canvas'), c = cv.getContext('2d');
    c.font = font;
    const mt = c.measureText(text), pad = Math.ceil(lw) + 2;
    const asc = Math.ceil((mt.actualBoundingBoxAscent || parseFloat(font.match(/(\d+)px/)?.[1] || 12)) + pad);
    const desc = Math.ceil((mt.actualBoundingBoxDescent || 4) + pad), half = Math.ceil(mt.width / 2 + pad);
    cv.width = Math.ceil(half * 2 * k); cv.height = Math.ceil((asc + desc) * k);
    c.scale(k, k); c.font = font; c.textAlign = 'center'; c.lineJoin = 'round'; // round corners: no spikes off an M or a w
    c.lineWidth = lw; c.strokeStyle = stroke; c.strokeText(text, half, asc); c.fillStyle = fill; c.fillText(text, half, asc);
    L = { cv, ox: half * k, oy: asc * k };
    _labels.set(key, L);
  }
  const dx = Math.round(m.a * x + m.e - L.ox), dy = Math.round(m.d * y + m.f - L.oy);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(L.cv, dx, dy); ctx.restore();
}
function circle(ctx, x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = fill; ctx.fill(); }
function ellipse(ctx, x, y, rx, ry, fill, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot || 0, 0, TAU); ctx.fillStyle = fill; ctx.fill(); }
function limb(ctx, x1, y1, x2, y2, w, col) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
function limb3(ctx, x1, y1, x2, y2, x3, y3, w, col) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.stroke(); }
function shadowAt(ctx, w) { ellipse(ctx, 0, 0, w * 0.6, Math.max(3, w * 0.12), 'rgba(0,0,0,0.28)'); }

// ------------------------------------------------------------------ looks
function lookForPlayer(p) {
  const race = RACES[p.race], e = typeof shownEquip === 'function' ? shownEquip(p) : p.equip, cls = CLASSES[p.cls];
  const g = {};
  g.chest = e.chest ? e.chest.color : '#b8a888';
  g.legs = e.legs ? e.legs.color : '#5a4a3a';
  g.hands = e.hands ? e.hands.color : null;
  g.feet = e.feet ? e.feet.color : '#3a2a20';
  const art = (it) => (typeof itemArtKey === 'function' ? itemArtKey(it) : null);
  g.weapon = e.weapon ? { sub: e.weapon.sub, color: e.weapon.color, color2: e.weapon.color2, q: e.weapon.q, art: art(e.weapon) } : null;
  const ow = e.offhand && e.offhand.slot === 'weapon' ? e.offhand : null; // a second weapon, not a shield or orb
  g.offhand = e.offhand && !ow ? { sub: e.offhand.sub, color: e.offhand.color, q: e.offhand.q, art: art(e.offhand) } : null;
  g.offWeapon = ow ? { sub: ow.sub, color: ow.color, color2: ow.color2, q: ow.q, art: art(ow) } : null;
  const L = Object.assign({}, race.look, { skin: p.skin, hair: p.hair, gear: g, race: p.race });
  L.legsType = e.legs ? e.legs.sub : null;
  L.longHair = p.race === 'elf' || p.race === 'undead';
  if (p.body === 'f') { L.fem = true; L.beard = false; }
  const mino = p.race === 'minotaur'; // a minotaur's style is its horns; its hair is always the race's tuft
  if (mino) L.hornStyle = HORN_STYLES.some(([k]) => k === p.hairStyle) ? p.hairStyle : 'default';
  const style = mino ? null : p.hairStyle && p.hairStyle !== 'default' ? p.hairStyle : (L.fem && FEM_HAIR[p.race]) || null;
  if (style) { // the player's chosen hairstyle replaces the race's
    L.hairStyle = style; L.longHair = style === 'long' || style === 'wavy'; L.mohawk = style === 'mohawk';
  }
  // facial hair: the chosen style, or the race's own (a dwarf man's full beard); null for a bare face
  L.fhair = typeof facialHairOf === 'function' ? facialHairOf(p.race, p.facialHair, L.fem) : L.beard && !L.fem ? 'full' : null;
  L.beard = !!L.fhair;
  // warriors, dawnknights, hunters and stormcallers wear a cape over plate or mail; any class gets one with a rare or better chest piece
  if (e.chest && CAPE_COLOR[p.cls] && (CAPE_CLASS[p.cls] ? e.chest.sub === 'plate' || e.chest.sub === 'mail' || e.chest.q >= 3 : e.chest.q >= 3)) {
    L.cape = CAPE_COLOR[p.cls];
    if (p.cls === 'rogue') L.capeLen = 'short';
  }
  const pieceQ = (it) => (it ? it.q || 0 : 0);
  L.pq = { head: pieceQ(e.head), chest: pieceQ(e.chest), legs: pieceQ(e.legs), hands: pieceQ(e.hands), feet: pieceQ(e.feet) };
  if (e.chest && e.chest.sub === 'mail') L.tabard = CAPE_COLOR[p.cls] || null;
  if (e.head) {
    const t = e.head.sub;
    if (t === 'cloth') L.hood = e.head.color; else if (t === 'leather') L.cap = e.head.color; else L.helm = e.head.color;
  }
  L.robe = e.chest && e.chest.sub === 'cloth' && (p.cls === 'mage' || p.cls === 'priest' || p.cls === 'warlock');
  L.chestType = e.chest ? e.chest.sub : null;
  L.dual = !!g.offWeapon;
  L.glint = Math.max(e.chest ? e.chest.q : 0, e.weapon ? e.weapon.q : 0);
  L.cls = p.cls;
  L.trimQ = Math.max(e.chest ? e.chest.q : 0, e.legs ? e.legs.q : 0, e.head ? e.head.q : 0);
  if (typeof heroKitLook === 'function') heroKitLook(L, e, g); // painted armour pieces for what is worn
  if (!e.head && (!p.hairStyle || p.hairStyle === 'default') && (!p.facialHair || p.facialHair === 'default')
      && p.skin === race.skins[0] && p.hair === race.hairs[0] && typeof faceSheet !== 'undefined' && faceSheet && faceSheet.naturalWidth) {
    L.paintIndex = RACE_ORDER.indexOf(p.race) + (L.fem ? 8 : 0);
    L.longHair = false;
    L.fhair = null; // the dwarf beard is already in the painting
  }
  return L;
}

function lookForNpc(npc) {
  const race = RACES[npc.look.race] || RACES.human;
  const L = Object.assign({}, race.look, npc.look);
  L.gear = Object.assign({ chest: '#8a7a5a', legs: '#4a3a2a', feet: '#2a2018' }, npc.look.gear || {});
  L.longHair = L.race === 'elf';
  if (L.helm) { L.cape = '#2a3a6a'; L.chestType = 'plate'; L.legsType = 'plate'; }
  return L;
}

// The small, flat head's facial hair (any style of FACIAL_HAIR, or L.beard alone: a full beard), in a few
// plain shapes: how far down it hangs, and whether it is only on the lip or only on the cheeks.
function fhLipSimple(ctx, r) { ctx.beginPath(); ctx.ellipse(r * 0.78, r * 0.5, r * 0.3, r * 0.12, -0.15, 0, TAU); ctx.fill(); }
function drawFacialHairSimple(ctx, L, r, hair) {
  const fh = L.fhair || 'full';
  if (fh === 'stubble') { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 0.3); ctx.quadraticCurveTo(r * 0.5, r * 0.45, r * 1.0, r * 0.4); ctx.quadraticCurveTo(r * 0.8, r * 1.0, r * 0.1, r * 0.95); ctx.closePath(); ctx.fill(); return; }
  ctx.fillStyle = hair;
  if (fh === 'moustache' || fh === 'handlebar' || fh === 'droop') {
    fhLipSimple(ctx, r);
    if (fh === 'handlebar') { ctx.beginPath(); ctx.moveTo(r * 0.95, r * 0.45); ctx.quadraticCurveTo(r * 1.25, r * 0.55, r * 1.2, r * 0.25); ctx.lineTo(r * 1.1, r * 0.45); ctx.closePath(); ctx.fill(); }
    if (fh === 'droop') { ctx.fillRect(r * 0.5, r * 0.5, r * 0.14, r * 0.85); ctx.fillRect(r * 0.92, r * 0.5, r * 0.14, r * 0.8); }
    return;
  }
  if (fh === 'chops') { ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.05); ctx.quadraticCurveTo(r * 0.5, r * 0.3, r * 0.6, r * 0.55); ctx.quadraticCurveTo(r * 0.3, r * 1.0, -r * 0.3, r * 0.7); ctx.closePath(); ctx.fill(); fhLipSimple(ctx, r); return; }
  const len = fh === 'goatee' ? 1.4 : fh === 'short' ? 1.1 : fh === 'long' || fh === 'braided' ? 2.4 : fh === 'forked' ? 1.9 : 1.5;
  ctx.beginPath();
  if (fh === 'goatee') { ctx.moveTo(r * 0.4, r * 0.7); ctx.quadraticCurveTo(r * 0.9, r * 0.7, r * 0.7, r * len); ctx.closePath(); }
  else { ctx.moveTo(r * 0.0, r * 0.35); ctx.quadraticCurveTo(r * 1.1, r * 0.4, r * 0.8, r * len); ctx.quadraticCurveTo(r * 0.2, r * (len + 0.4), -r * 0.3, r * 0.8); ctx.closePath(); }
  ctx.fill(); fhLipSimple(ctx, r);
}

// ------------------------------------------------------------------ humanoid
// P: { t, walk, moving, atk (0..1|-1), cast, castColor, air, dead, ranged }
function drawHumanoidClassic(ctx, L, P) {
  const H = 62 * (L.h || 1);
  const W = L.w || 1;
  const g = L.gear || {};
  const skin = L.skin || '#e0b090';
  const dark = shade(skin, -0.25);
  const hipY = -H * 0.46, shY = -H * 0.79;
  const hunch = L.hunch ? H * 0.05 : 0;
  const legW = Math.max(4, H * 0.1 * W), armW = Math.max(3.5, H * 0.085 * W);
  const legCol = L.bones && !g.legs ? skin : g.legs || shade(skin, -0.1);
  const chestCol = g.chest || (L.bones ? null : shade(skin, -0.05));
  const ph = P.walk || 0;
  const swing = P.moving ? Math.sin(ph) * 0.6 : 0;
  const air = P.air;
  const legLen = H * 0.46;

  // tail (behind everything)
  if (L.tail) {
    ctx.save();
    const tw = L.tail === 'lizard' ? H * 0.1 : H * 0.03;
    ctx.strokeStyle = L.tail === 'rat' ? '#d89a9a' : shade(skin, -0.15);
    ctx.lineWidth = tw; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-H * 0.08, hipY + 4);
    const wag = Math.sin(P.t * 3) * 6;
    ctx.quadraticCurveTo(-H * 0.4, hipY + 10 + wag, -H * 0.5, L.tail === 'rat' ? hipY - 6 + wag : -4);
    ctx.stroke();
    ctx.restore();
  }
  // wings
  if (L.wings) {
    const f = Math.sin(P.t * 9) * 0.5;
    ctx.save(); ctx.translate(-2, shY + 4);
    for (const side of [-1, 1]) {
      ctx.save(); ctx.rotate(-0.6 + f * side * 0.6 - (side > 0 ? 0.4 : 0));
      ctx.fillStyle = side > 0 ? shade(L.wings, -0.2) : L.wings;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-H * 0.5, -H * 0.3, -H * 0.75, H * 0.05);
      for (let k = 0; k < 4; k++) ctx.lineTo(-H * (0.6 - k * 0.15), H * (0.12 + (k % 2) * 0.05));
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // ---- back leg & back arm
  const legs = (side) => {
    const a = air ? (side > 0 ? 0.5 : -0.3) : swing * side;
    const kx = Math.sin(a) * legLen * 0.5, ky = hipY + Math.cos(a) * legLen * 0.5;
    const bend = air ? 0.6 : Math.max(0, -Math.sin(ph) * side) * 0.5 * (P.moving ? 1 : 0);
    const fx = kx + Math.sin(a - bend) * legLen * 0.5, fy = ky + Math.cos(a - bend) * legLen * 0.5;
    const col = side < 0 ? shade(legCol, -0.18) : legCol;
    if (L.birdLegs) {
      limb3(ctx, 0, hipY, kx, ky, fx, fy, legW * 0.45, '#c8a040');
      limb(ctx, fx, fy, fx + 6, fy, 2, '#c8a040'); limb(ctx, fx, fy, fx - 4, fy, 2, '#c8a040');
      return;
    }
    limb3(ctx, 0, hipY, kx, ky, fx, fy, L.bones && !g.legs ? legW * 0.55 : legW, col);
    // boot / hoof
    const fc = L.horns ? '#2a2a2a' : g.feet || shade(legCol, -0.3);
    rr(ctx, fx - legW * 0.5, fy - legW * 0.55, legW * 1.45, legW * 0.75, 2); ctx.fillStyle = side < 0 ? shade(fc, -0.2) : fc; ctx.fill();
  };
  // arm angle: 0 = hanging down, PI/2 = straight forward, PI = straight up
  const armAngle = (front) => {
    if (P.dead) return 0.3;
    if (P.cast) return front ? 1.95 + Math.sin(P.t * 10) * 0.08 : 1.65;
    if (P.atk >= 0 && P.ranged) return front ? 1.57 : 1.25;
    if (P.atk >= 0 && front) {
      if (P.atk < 0.4) { const k = P.atk / 0.4; return lerp(3.64, 0.8, k * k * (3 - 2 * k)); }
      return lerp(0.8, 0.17, (P.atk - 0.4) / 0.6);
    }
    return (P.moving ? -swing * (front ? 1 : -1) * 0.8 : 0) + 0.12 + (front ? 0.05 : -0.05);
  };
  const armLen = H * 0.36;
  const shX = hunch;
  const arm = (front) => {
    const a = armAngle(front);
    const ex = shX + Math.sin(a) * armLen * 0.5, ey = shY + 3 + Math.cos(a) * armLen * 0.5;
    const elbowBend = P.cast || (P.atk >= 0 && P.ranged) ? 0 : P.atk >= 0 && front ? -0.25 : 0.25;
    const hx = ex + Math.sin(a + elbowBend) * armLen * 0.52, hy = ey + Math.cos(a + elbowBend) * armLen * 0.52;
    const sleeve = chestCol && !L.bones ? (front ? chestCol : shade(chestCol, -0.2)) : (front ? skin : dark);
    limb3(ctx, shX, shY + 3, ex, ey, hx, hy, L.bones && !g.chest ? armW * 0.55 : armW, sleeve);
    const hc = g.hands || skin;
    circle(ctx, hx, hy, armW * 0.62, front ? hc : shade(hc, -0.2));
    return { x: hx, y: hy, a: a + elbowBend };
  };

  // back side
  legs(-1);
  const backHand = arm(false);
  if (g.weapon && L.dual) drawWeapon(ctx, g.weapon, backHand, H, P, true);
  if (g.offhand && g.offhand.sub === 'orb') drawOrb(ctx, backHand.x + 4, backHand.y - 10, H, g.offhand.color, P.t);

  // ---- torso
  const tw = H * 0.27 * W;
  if (L.robe && !air) {
    ctx.fillStyle = shade(chestCol || '#555', -0.08);
    ctx.beginPath();
    ctx.moveTo(-tw * 0.5 + hunch * 0.5, hipY - 6);
    ctx.lineTo(tw * 0.5 + hunch * 0.5, hipY - 6);
    ctx.lineTo(tw * 0.75 + swing * 5, -H * 0.06);
    ctx.lineTo(-tw * 0.75 + swing * 3, -H * 0.06);
    ctx.closePath(); ctx.fill();
  }
  legs(1);
  if (L.robe && !air) {
    ctx.fillStyle = chestCol || '#555';
    ctx.beginPath();
    ctx.moveTo(-tw * 0.48, hipY - 6); ctx.lineTo(tw * 0.48, hipY - 6);
    ctx.lineTo(tw * 0.62 + swing * 6, -H * 0.1); ctx.lineTo(-tw * 0.6 + swing * 2, -H * 0.1);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(chestCol || '#555', 0.25); ctx.fillRect(-tw * 0.6 + swing * 2, -H * 0.12, tw * 1.2 + swing * 4, 2);
  }
  ctx.save();
  ctx.translate(hunch * 0.5, 0);
  if (chestCol) {
    rr(ctx, -tw / 2, shY - 2, tw, hipY - shY + 8, tw * 0.35); ctx.fillStyle = chestCol; ctx.fill();
    // shading and trim
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; rr(ctx, -tw / 2, shY - 2, tw * 0.35, hipY - shY + 8, tw * 0.3); ctx.fill();
    if (L.chestType === 'plate' || L.chestType === 'mail') { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-tw * 0.1, shY + 2, tw * 0.22, (hipY - shY) * 0.7); }
    if (L.chestType === 'mail') { ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; for (let y = shY + 4; y < hipY; y += 4) { ctx.beginPath(); ctx.moveTo(-tw / 2 + 2, y); ctx.lineTo(tw / 2 - 2, y); ctx.stroke(); } }
    ctx.fillStyle = shade(chestCol, -0.35); ctx.fillRect(-tw / 2, hipY - 2, tw, 4); // belt
    if (L.glint >= 3) { ctx.fillStyle = QUALITY[L.glint].color; ctx.fillRect(-2, hipY - 2, 4, 4); }
  } else {
    // bare / skeletal torso
    if (L.bones) {
      limb(ctx, 0, shY, 0, hipY, 3, skin);
      for (let i = 0; i < 4; i++) { const y = shY + 4 + i * ((hipY - shY) / 5); ctx.strokeStyle = skin; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(1, y, tw * 0.42, 3, 0, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke(); }
    } else {
      rr(ctx, -tw / 2, shY - 2, tw, hipY - shY + 8, tw * 0.35); ctx.fillStyle = skin; ctx.fill();
    }
  }
  if (L.fur) { ctx.fillStyle = shade(skin, -0.08); for (let i = 0; i < 6; i++) ctx.fillRect(-tw / 2 + i * tw / 6, hipY + 2, 3, 6); }
  ctx.restore();

  // ---- head
  const hr = H * 0.105 * (L.head || 1) * (L.headType === 'ogre' ? 1.25 : 1);
  const hx = hunch + H * 0.02, hy = shY - hr * 0.85;
  drawHead(ctx, L, hx, hy, hr, H, P);

  // ---- front arm with weapon
  if (g.offhand && g.offhand.sub === 'shield') drawShield(ctx, g.offhand, tw * 0.45 + hunch, shY + (hipY - shY) * 0.45, H, P.back);
  const fh = arm(true);
  if (g.weapon) drawWeapon(ctx, g.weapon, fh, H, P, false);
  if (P.cast) {
    const c = P.castColor || '#ffffff';
    const gr = ctx.createRadialGradient(fh.x, fh.y, 0, fh.x, fh.y, H * 0.22);
    gr.addColorStop(0, rgba(c, 0.95)); gr.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(fh.x, fh.y, H * 0.22, 0, TAU); ctx.fill();
  }
}

function drawHead(ctx, L, x, y, r, H, P) {
  const skin = L.skin || '#e0b090';
  const t = L.headType;
  const eyeCol = L.glowEyes || '#1a1a1a';
  ctx.save(); ctx.translate(x, y);
  if (t === 'rat') {
    ellipse(ctx, 0, 0, r * 1.0, r * 0.9, skin);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.moveTo(r * 0.4, -r * 0.5); ctx.quadraticCurveTo(r * 2.0, r * 0.1, r * 1.5, r * 0.5); ctx.lineTo(0, r * 0.7); ctx.closePath(); ctx.fill();
    circle(ctx, r * 1.75, r * 0.25, r * 0.18, '#e08090');
    circle(ctx, -r * 0.2, -r * 0.85, r * 0.45, shade(skin, -0.1)); circle(ctx, -r * 0.2, -r * 0.85, r * 0.28, '#d89a9a');
    circle(ctx, r * 0.55, -r * 0.2, r * 0.15, '#200');
    ctx.strokeStyle = 'rgba(30,20,10,0.6)'; ctx.lineWidth = 1; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(r * 1.5, r * 0.3); ctx.lineTo(r * 2.2, r * 0.3 + k * r * 0.3); ctx.stroke(); }
  } else if (t === 'lizard') {
    ellipse(ctx, r * 0.3, 0, r * 1.25, r * 0.75, skin);
    ellipse(ctx, r * 0.9, r * 0.35, r * 0.85, r * 0.35, shade(skin, -0.08));
    circle(ctx, r * 0.35, -r * 0.3, r * 0.2, '#f0d020'); ctx.fillStyle = '#000'; ctx.fillRect(r * 0.32, -r * 0.45, 2, r * 0.3);
    ctx.fillStyle = shade(skin, -0.3); for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.6 + i * r * 0.4, -r * 0.6); ctx.lineTo(-r * 0.4 + i * r * 0.4, -r * 1.05); ctx.lineTo(-r * 0.2 + i * r * 0.4, -r * 0.6); ctx.fill(); }
  } else if (t === 'fish') {
    ellipse(ctx, r * 0.2, 0, r * 1.2, r * 1.05, skin);
    ctx.fillStyle = L.fins || shade(skin, -0.3); ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.6); ctx.quadraticCurveTo(-r * 0.2, -r * 1.8, r * 0.6, -r * 0.9); ctx.closePath(); ctx.fill();
    circle(ctx, r * 0.65, -r * 0.35, r * 0.32, '#f0f0d0'); circle(ctx, r * 0.72, -r * 0.35, r * 0.15, '#101010');
    ctx.strokeStyle = '#401020'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(r * 0.9, r * 0.35, r * 0.45, -0.2, 1.4); ctx.stroke();
    ellipse(ctx, -r * 0.9, r * 0.1, r * 0.35, r * 0.5, L.fins || shade(skin, -0.3));
  } else if (t === 'skull') {
    ellipse(ctx, 0, 0, r * 0.95, r, skin);
    ellipse(ctx, r * 0.35, r * 0.55, r * 0.55, r * 0.4, shade(skin, -0.05));
    circle(ctx, r * 0.4, -r * 0.1, r * 0.25, '#101010');
    if (L.glowEyes) { circle(ctx, r * 0.42, -r * 0.1, r * 0.13, L.glowEyes); ctx.shadowColor = L.glowEyes; }
    ctx.fillStyle = '#202020'; for (let i = 0; i < 3; i++) ctx.fillRect(r * 0.15 + i * r * 0.22, r * 0.7, 1.5, r * 0.25);
  } else if (t === 'ogre') {
    ellipse(ctx, 0, 0, r, r * 0.95, skin);
    ellipse(ctx, r * 0.45, r * 0.45, r * 0.6, r * 0.45, shade(skin, -0.08));
    circle(ctx, r * 0.45, -r * 0.2, r * 0.12, '#101010');
    ctx.fillStyle = '#f0f0e0'; ctx.beginPath(); ctx.moveTo(r * 0.7, r * 0.5); ctx.lineTo(r * 0.8, r * 0.05); ctx.lineTo(r * 0.92, r * 0.5); ctx.fill();
    ctx.fillStyle = shade(skin, -0.25); ctx.fillRect(r * 0.15, -r * 0.42, r * 0.6, r * 0.12);
  } else if (t === 'yeti') {
    circle(ctx, 0, 0, r * 1.05, skin);
    ellipse(ctx, r * 0.45, r * 0.15, r * 0.55, r * 0.6, '#6a7a8a');
    circle(ctx, r * 0.55, -r * 0.05, r * 0.1, '#e0f0ff');
    ctx.fillStyle = '#d0d8e0'; ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.8); ctx.lineTo(-r * 0.1, -r * 1.5); ctx.lineTo(r * 0.1, -r * 0.8); ctx.fill();
  } else if (t === 'ghoul') {
    ellipse(ctx, 0, 0, r * 0.95, r, skin);
    ellipse(ctx, r * 0.4, r * 0.55, r * 0.55, r * 0.35, shade(skin, -0.15));
    circle(ctx, r * 0.45, -r * 0.15, r * 0.2, '#202010'); circle(ctx, r * 0.47, -r * 0.15, r * 0.08, '#e0f060');
    ctx.fillStyle = '#e0e0c0'; for (let i = 0; i < 3; i++) ctx.fillRect(r * 0.3 + i * r * 0.18, r * 0.4, 1.5, r * 0.2);
    if (L.hair) { ctx.fillStyle = L.hair; ctx.beginPath(); ctx.arc(-r * 0.1, -r * 0.2, r * 0.95, Math.PI * 0.95, Math.PI * 1.75); ctx.lineTo(-r * 0.2, -r * 0.2); ctx.fill(); }
  } else {
    // ---- regular races
    const long = L.ears === 'long', big = L.ears === 'big';
    // ears behind head
    if (long) { ctx.fillStyle = shade(skin, -0.08); ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.1); ctx.lineTo(-r * 1.8, -r * 0.9); ctx.lineTo(-r * 0.1, r * 0.3); ctx.fill(); }
    if (big) ellipse(ctx, -r * 0.35, -r * 0.1, r * 0.55, r * 0.7, shade(skin, -0.08), -0.4);
    if (L.horns) {
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = r * 0.35; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.6); ctx.quadraticCurveTo(-r * 1.4, -r * 1.2, -r * 0.9, -r * 2.0); ctx.stroke();
    }
    circle(ctx, 0, 0, r, skin);
    if (L.snout) { ellipse(ctx, r * 0.85, r * 0.3, r * 0.6, r * 0.45, shade(skin, 0.1)); circle(ctx, r * 1.2, r * 0.2, r * 0.1, '#201010'); ctx.fillStyle = '#d0c060'; ctx.beginPath(); ctx.arc(r * 1.05, r * 0.65, r * 0.18, 0, Math.PI); ctx.fill(); }
    else { ctx.fillStyle = shade(skin, -0.12); ctx.beginPath(); ctx.moveTo(r * 0.92, -r * 0.1); ctx.lineTo(r * 1.22, r * 0.18); ctx.lineTo(r * 0.92, r * 0.3); ctx.fill(); }
    // eye
    if (L.glowEyes) { circle(ctx, r * 0.45, -r * 0.15, r * 0.16, L.glowEyes); }
    else { circle(ctx, r * 0.48, -r * 0.15, r * 0.14, '#ffffff'); circle(ctx, r * 0.53, -r * 0.15, r * 0.08, eyeCol); }
    if (L.brow) { ctx.fillStyle = shade(skin, -0.25); ctx.fillRect(r * 0.2, -r * 0.42, r * 0.7, r * 0.16); }
    if (L.tusks) { ctx.fillStyle = '#f0ecd8'; const tl = L.tusks === 'long' ? r * 0.75 : r * 0.42; ctx.beginPath(); ctx.moveTo(r * 0.55, r * 0.55); ctx.lineTo(r * 0.75, r * 0.55 - tl); ctx.lineTo(r * 0.9, r * 0.6); ctx.fill(); }
    if (!long && !big && !L.snout && !L.horns) ellipse(ctx, -r * 0.05, r * 0.05, r * 0.2, r * 0.3, shade(skin, -0.1));
    // hair
    const hair = L.hair || '#3a2a1a';
    if (!L.helm && !L.hood && !L.hat) {
      ctx.fillStyle = hair;
      if (L.mohawk) { for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.6 + i * r * 0.4, -r * 0.75); ctx.lineTo(-r * 0.75 + i * r * 0.4, -r * 1.6 - (i === 1 ? r * 0.3 : 0)); ctx.lineTo(-r * 0.25 + i * r * 0.4, -r * 0.85); ctx.fill(); } }
      else if (!L.horns || true) { ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.08, r * 1.04, Math.PI * 0.92, Math.PI * 1.85); ctx.quadraticCurveTo(r * 0.1, -r * 0.55, -r * 0.35, -r * 0.1); ctx.closePath(); ctx.fill(); if (L.race === 'elf' || L.race === 'human') { ctx.fillRect(-r * 1.0, -r * 0.2, r * 0.45, r * 1.1); } }
    }
    if (L.beard) drawFacialHairSimple(ctx, L, r, hair);
    if (L.mask) { ctx.fillStyle = L.mask; ctx.fillRect(r * 0.0, r * 0.15, r * 1.25, r * 0.55); ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.3); ctx.lineTo(-r * 0.9, r * 0.9); ctx.lineTo(-r * 0.6, r * 0.2); ctx.fill(); }
  }
  // headgear (any head type)
  if (L.helm) {
    ctx.fillStyle = L.helm;
    ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 1.1, Math.PI * 0.95, Math.PI * 2.05); ctx.closePath(); ctx.fill();
    ctx.fillRect(-r * 1.05, -r * 0.15, r * 0.5, r * 0.8);
    ctx.fillStyle = shade(L.helm, 0.3); ctx.fillRect(-r * 0.9, -r * 0.3, r * 2.0, r * 0.18);
    if (L.visor) { ctx.fillStyle = '#101010'; ctx.fillRect(r * 0.15, -r * 0.22, r * 0.95, r * 0.42); ctx.fillStyle = L.visor; ctx.fillRect(r * 0.3, -r * 0.1, r * 0.7, r * 0.14); }
    else { ctx.fillStyle = shade(L.helm, -0.2); ctx.fillRect(r * 0.75, -r * 0.2, r * 0.22, r * 0.75); }
    if (L.horns && L.headType) { ctx.strokeStyle = '#d0c8b0'; ctx.lineWidth = r * 0.3; ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.8); ctx.quadraticCurveTo(-r * 1.2, -r * 1.4, -r * 0.6, -r * 1.9); ctx.stroke(); }
  }
  if (L.cap) { ctx.fillStyle = L.cap; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 1.05, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.fillRect(r * 0.2, -r * 0.2, r * 1.0, r * 0.18); }
  if (L.hood) {
    ctx.fillStyle = L.hood;
    ctx.beginPath(); ctx.moveTo(r * 0.85, r * 0.6); ctx.quadraticCurveTo(r * 1.3, -r * 1.0, -r * 0.2, -r * 1.35); ctx.quadraticCurveTo(-r * 1.6, -r * 0.6, -r * 1.2, r * 1.2); ctx.lineTo(-r * 0.4, r * 1.0); ctx.quadraticCurveTo(-r * 0.6, -r * 0.4, r * 0.0, -r * 0.6); ctx.quadraticCurveTo(r * 0.8, -r * 0.4, r * 0.7, r * 0.6); ctx.closePath(); ctx.fill();
  }
  if (L.hat) { ctx.fillStyle = L.hat; ctx.fillRect(-r * 1.5, -r * 0.75, r * 3.0, r * 0.25); rr(ctx, -r * 0.8, -r * 1.6, r * 1.6, r * 0.95, r * 0.3); ctx.fill(); }
  if (L.crown) { ctx.fillStyle = L.crown; ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.75); for (let i = 0; i <= 4; i++) { ctx.lineTo(-r * 0.8 + i * r * 0.4, -r * (i % 2 ? 0.95 : 1.55)); } ctx.lineTo(r * 0.8, -r * 0.75); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}

function drawWeaponClassic(ctx, w, hand, H, P, back) {
  const col = w.color || '#b0b0b0';
  ctx.save();
  ctx.translate(hand.x, hand.y);
  const glow = w.q >= 3 ? QUALITY[w.q].color : null;
  if (w.sub === 'bow') {
    ctx.rotate(P.atk >= 0 && P.ranged ? 0 : 0.25);
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-H * 0.05, 0, H * 0.32, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#e0e0d0'; ctx.lineWidth = 1; ctx.beginPath();
    const pull = P.atk >= 0 && P.ranged ? H * 0.18 * Math.sin(Math.min(1, P.atk * 2) * Math.PI) : 0;
    ctx.moveTo(H * 0.06, -H * 0.3); ctx.lineTo(-H * 0.02 - pull, 0); ctx.lineTo(H * 0.06, H * 0.3); ctx.stroke();
    ctx.restore(); return;
  }
  if (w.sub === 'staff') {
    const melee = P.atk >= 0 && !P.ranged;
    ctx.rotate(melee ? Math.PI - (hand.a + 1.4) : P.cast ? 0.35 : 0.15);
    limb(ctx, 0, H * 0.32, 0, -H * 0.62, 3.2, col);
    const oc = w.color2 || '#80c0ff';
    const gr = ctx.createRadialGradient(0, -H * 0.66, 0, 0, -H * 0.66, H * 0.14);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, oc); gr.addColorStop(1, rgba(oc, 0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, -H * 0.66, H * 0.14, 0, TAU); ctx.fill();
    ctx.restore(); return;
  }
  // blades are gripped across the forearm: direction = forearm angle + 1.4 rad (held out flat in a whirl)
  const turn = P.mv && P.mv.m.whirl ? lerp(Math.PI - (hand.a + 1.4), Math.PI - hand.a, whirlHold(P.mv.m.whirl, P.mv.u)) : Math.PI - (hand.a + 1.4);
  ctx.rotate(turn);
  const len = w.sub === 'dagger' ? H * 0.26 : w.sub === 'mace' || w.sub === 'axe' ? H * 0.42 : H * 0.5;
  if (typeof bladeSweepAt === 'function') bladeSweepAt(w, hand, turn, len);
  if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 8; }
  if (w.sub === 'sword' || w.sub === 'dagger') {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-2.2, -4); ctx.lineTo(2.2, -4); ctx.lineTo(1.4, -len); ctx.lineTo(0, -len - 5); ctx.lineTo(-1.4, -len); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-0.5, -len + 2, 1, len - 8);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#6a5030'; ctx.fillRect(-1.5, -4, 3, 8);
    ctx.fillStyle = '#c0a040'; ctx.fillRect(-5, -5, 10, 2.5);
  } else if (w.sub === 'axe') {
    limb(ctx, 0, 6, 0, -len, 3, '#6a4a2a');
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, -len + 2); ctx.quadraticCurveTo(12, -len - 4, 13, -len + 14); ctx.quadraticCurveTo(8, -len + 10, 0, -len + 12); ctx.closePath(); ctx.fill();
  } else if (w.sub === 'mace') {
    limb(ctx, 0, 6, 0, -len, 3, '#6a4a2a');
    circle(ctx, 0, -len, 5.5, col);
    ctx.fillStyle = shade(col, -0.3); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ctx.fillRect(Math.cos(a) * 6 - 1, -len + Math.sin(a) * 6 - 1, 2.5, 2.5); }
  }
  ctx.restore();
}

function drawShieldClassic(ctx, s, x, y, H) {
  const c = s.color || '#6a5a3a';
  ctx.save(); ctx.translate(x, y);
  const sw = H * 0.2, sh = H * 0.32;
  ctx.fillStyle = shade(c, -0.3);
  ctx.beginPath(); ctx.moveTo(-sw * 0.5, -sh * 0.5); ctx.lineTo(sw * 0.5, -sh * 0.5); ctx.lineTo(sw * 0.5, sh * 0.1); ctx.quadraticCurveTo(sw * 0.4, sh * 0.45, 0, sh * 0.55); ctx.quadraticCurveTo(-sw * 0.4, sh * 0.45, -sw * 0.5, sh * 0.1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c; ctx.save(); ctx.scale(0.8, 0.82); ctx.fill(); ctx.restore();
  ctx.fillStyle = s.q >= 3 ? QUALITY[s.q].color : '#d0c080'; circle(ctx, 0, -sh * 0.05, sw * 0.16, ctx.fillStyle);
  ctx.restore();
}

function drawOrbClassic(ctx, x, y, H, c, t) {
  const r = H * 0.07, yy = y + Math.sin(t * 3) * 2;
  const g = ctx.createRadialGradient(x, yy, 0, x, yy, r * 2.2);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, c); g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, yy, r * 2.2, 0, TAU); ctx.fill();
}

// ------------------------------------------------------------------ creatures
function drawCreature(ctx, u, P) {
  const tpl = u.tpl, s = u.size || 1;
  const c1 = tpl.col || '#888888', c2 = tpl.col2 || shade(c1, -0.3);
  switch (tpl.arch) {
    case 'wolf': return drawQuad(ctx, s, c1, c2, P, { snout: 0.5, ears: 'pointy', tail: 'bushy', spots: tpl.spots, ember: tpl.ember, legs: 0.42 });
    case 'boar': return drawQuad(ctx, s, c1, c2, P, { snout: 0.3, ears: 'small', tail: 'curl', tusks: true, spikes: tpl.spikes, bodyH: 0.62, legs: 0.3 });
    case 'bear': return drawQuad(ctx, s * 1.35, c1, c2, P, { snout: 0.35, ears: 'round', tail: 'stub', moss: true, bodyH: 0.65, legs: 0.36 });
    case 'croc': return drawCroc(ctx, s, c1, c2, P);
    case 'spider': return drawSpider(ctx, s, c1, c2, P, false);
    case 'scorpion': return drawSpider(ctx, s, c1, c2, P, true);
    case 'crab': return drawCrab(ctx, s, c1, c2, P);
    case 'beetle': return drawBeetle(ctx, s, c1, c2, P);
    case 'drake': return drawDrake(ctx, s, c1, c2, P);
    case 'bat': return drawBat(ctx, s, c1, c2, P);
    case 'slime': return drawSlime(ctx, s, c1, c2, P);
    case 'elemental': return drawElemental(ctx, s, c1, c2, P, tpl.kind);
    case 'treant': return drawTreant(ctx, s, c1, c2, P, tpl.cap);
    case 'imp': return drawImp(ctx, s, c1, c2, P);
    case 'humanoid': {
      ctx.save(); ctx.scale(s, s);
      const L = Object.assign({}, tpl.look);
      if (!L.skin) L.skin = '#c0a080';
      drawHumanoid(ctx, L, P);
      ctx.restore(); return;
    }
    default: ellipse(ctx, 0, -20 * s, 20 * s, 20 * s, c1);
  }
}

function drawQuad(ctx, s, c1, c2, P, o) {
  const L = 60 * s, Hh = 40 * s * (o.bodyH ? o.bodyH / 0.55 : 1);
  const legH = L * o.legs;
  const bodyY = -legH - Hh * 0.28;
  const ph = P.walk || 0;
  const sw = P.moving ? Math.sin(ph * 1.2) * 0.5 : 0;
  const bob = P.moving ? Math.abs(Math.sin(ph * 1.2)) * 2 : 0;
  const lunge = P.atk >= 0 ? Math.sin(Math.min(1, P.atk) * Math.PI) * 8 * s : 0;
  ctx.save(); ctx.translate(lunge, -bob);
  // tail
  ctx.strokeStyle = c2; ctx.lineCap = 'round';
  if (o.tail === 'bushy') { ctx.lineWidth = 7 * s; ctx.beginPath(); ctx.moveTo(-L * 0.42, bodyY - 4); ctx.quadraticCurveTo(-L * 0.7, bodyY - 6 + Math.sin(P.t * 4) * 4, -L * 0.72, bodyY + 12); ctx.stroke(); }
  else if (o.tail === 'curl') { ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.arc(-L * 0.48, bodyY - 4, 4 * s, 0, Math.PI * 1.5); ctx.stroke(); }
  else { ellipse(ctx, -L * 0.45, bodyY - 2, 5 * s, 4 * s, c2); }
  // legs
  const leg = (x, a, col) => { const kx = x + Math.sin(a) * legH * 0.5, ky = bodyY + Hh * 0.25 + legH * 0.5; limb3(ctx, x, bodyY + Hh * 0.2, kx, ky, x + Math.sin(a) * legH * 0.7, -2, 7 * s, col); ellipse(ctx, x + Math.sin(a) * legH * 0.7 + 2, -2, 4.5 * s, 2.5 * s, shade(col, -0.3)); };
  leg(-L * 0.28, -sw, shade(c1, -0.22)); leg(L * 0.26, sw, shade(c1, -0.22));
  // body
  ellipse(ctx, 0, bodyY, L * 0.46, Hh * 0.38, c1);
  ellipse(ctx, 0, bodyY + Hh * 0.15, L * 0.38, Hh * 0.18, shade(c1, 0.12));
  if (o.spots) for (let i = 0; i < 6; i++) circle(ctx, -L * 0.3 + i * L * 0.11, bodyY - Hh * 0.12 + (i % 2) * 6, 3 * s, c2);
  if (o.moss) { ellipse(ctx, -L * 0.05, bodyY - Hh * 0.28, L * 0.35, Hh * 0.14, c2); }
  if (o.spikes) { ctx.fillStyle = shade(c2, 0.2); for (let i = 0; i < 6; i++) { const x = -L * 0.32 + i * L * 0.12; ctx.beginPath(); ctx.moveTo(x - 4, bodyY - Hh * 0.3); ctx.lineTo(x, bodyY - Hh * 0.62); ctx.lineTo(x + 4, bodyY - Hh * 0.3); ctx.fill(); } }
  if (o.ember) for (let i = 0; i < 4; i++) circle(ctx, -L * 0.25 + i * L * 0.14, bodyY - Hh * 0.32 + Math.sin(P.t * 5 + i) * 2, 3 * s, i % 2 ? '#ff8020' : '#ffd040');
  leg(-L * 0.18, sw, c1); leg(L * 0.36, -sw, c1);
  // head
  const hx = L * 0.46, hy = bodyY - Hh * 0.18 + (P.atk >= 0 ? 4 : 0);
  ellipse(ctx, hx, hy, Hh * 0.32, Hh * 0.28, c1);
  ellipse(ctx, hx + Hh * 0.38, hy + Hh * 0.08, Hh * o.snout * 0.9, Hh * 0.16, shade(c1, 0.08));
  circle(ctx, hx + Hh * (0.38 + o.snout * 0.85), hy + Hh * 0.02, 2.6 * s, '#1a1010');
  circle(ctx, hx + Hh * 0.12, hy - Hh * 0.08, 2.4 * s, o.ember ? '#ff6020' : '#1a1010');
  if (o.ears === 'pointy') { ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(hx - Hh * 0.15, hy - Hh * 0.18); ctx.lineTo(hx - Hh * 0.05, hy - Hh * 0.55); ctx.lineTo(hx + Hh * 0.08, hy - Hh * 0.2); ctx.fill(); }
  else if (o.ears === 'round') { circle(ctx, hx - Hh * 0.08, hy - Hh * 0.26, Hh * 0.1, c2); }
  else ellipse(ctx, hx - Hh * 0.12, hy - Hh * 0.22, Hh * 0.08, Hh * 0.12, c2);
  if (o.tusks) { ctx.fillStyle = '#f0e8d0'; ctx.beginPath(); ctx.moveTo(hx + Hh * 0.45, hy + Hh * 0.15); ctx.lineTo(hx + Hh * 0.55, hy - Hh * 0.15); ctx.lineTo(hx + Hh * 0.6, hy + Hh * 0.18); ctx.fill(); }
  if (P.atk >= 0) { ctx.fillStyle = '#801818'; ctx.fillRect(hx + Hh * 0.3, hy + Hh * 0.16, Hh * 0.45, 2.5); }
  ctx.restore();
}

function drawCroc(ctx, s, c1, c2, P) {
  const L = 92 * s, ph = P.walk || 0, sw = P.moving ? Math.sin(ph * 1.4) * 0.5 : 0;
  const jaw = P.atk >= 0 ? Math.sin(Math.min(1, P.atk) * Math.PI) * 0.35 : 0.05;
  ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(-L * 0.3, -14 * s); ctx.quadraticCurveTo(-L * 0.6, -10 * s + Math.sin(P.t * 3) * 3, -L * 0.62, -4 * s); ctx.lineTo(-L * 0.3, -6 * s); ctx.fill();
  for (const [x, a] of [[-L * 0.2, sw], [L * 0.2, -sw]]) limb(ctx, x, -10 * s, x + Math.sin(a) * 10, -1, 6 * s, shade(c1, -0.2));
  ellipse(ctx, 0, -14 * s, L * 0.36, 11 * s, c1);
  ctx.fillStyle = c2; for (let i = 0; i < 6; i++) ctx.fillRect(-L * 0.28 + i * L * 0.1, -25 * s, 5 * s, 4 * s);
  ctx.save(); ctx.translate(L * 0.32, -15 * s);
  ctx.save(); ctx.rotate(-jaw); ctx.fillStyle = c1; ctx.fillRect(0, -6 * s, L * 0.32, 6 * s); circle(ctx, L * 0.05, -7 * s, 3 * s, '#e0d040'); ctx.restore();
  ctx.save(); ctx.rotate(jaw * 0.6); ctx.fillStyle = shade(c1, 0.1); ctx.fillRect(0, 0, L * 0.3, 5 * s); ctx.restore();
  ctx.fillStyle = '#ffffff'; for (let i = 1; i < 5; i++) ctx.fillRect(i * L * 0.06, -1, 2, 3);
  ctx.restore();
  for (const [x, a] of [[-L * 0.12, -sw], [L * 0.27, sw]]) limb(ctx, x, -10 * s, x + Math.sin(a) * 10, -1, 6 * s, c1);
}

function drawSpider(ctx, s, c1, c2, P, scorpion) {
  const ph = (P.walk || 0) * 1.6;
  const by = -20 * s;
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const a = Math.sin(ph + i * 1.3 + (side > 0 ? 1.5 : 0)) * (P.moving ? 6 : 1);
      const x0 = -8 * s + i * 7 * s, x1 = x0 + (i - 1.5) * 10 * s + a, col = side < 0 ? shade(c1, -0.3) : shade(c1, -0.1);
      limb3(ctx, x0, by, x0 + (i - 1.5) * 6 * s, by - 12 * s, x1, -1, 2.6 * s, col);
    }
  }
  if (scorpion) {
    const strike = P.atk >= 0 ? Math.sin(Math.min(1, P.atk) * Math.PI) : 0;
    ctx.strokeStyle = c1; ctx.lineWidth = 6 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-14 * s, by); ctx.quadraticCurveTo(-34 * s, by - 34 * s, -6 * s + strike * 26 * s, by - 40 * s + strike * 12 * s); ctx.stroke();
    ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(-6 * s + strike * 26 * s, by - 40 * s + strike * 12 * s); ctx.lineTo(4 * s + strike * 26 * s, by - 34 * s + strike * 12 * s); ctx.lineTo(-4 * s + strike * 26 * s, by - 32 * s + strike * 12 * s); ctx.fill();
    for (const k of [0, 1]) { const px = 22 * s + k * 4, py = by + 2 - k * 6; limb(ctx, 12 * s, by, px, py, 4 * s, c1); ellipse(ctx, px + 5 * s, py, 6 * s, 3.5 * s, c2, k ? -0.3 : 0.3); }
    ellipse(ctx, 0, by, 20 * s, 9 * s, c1);
    ellipse(ctx, 14 * s, by - 2, 8 * s, 7 * s, shade(c1, 0.1));
    circle(ctx, 18 * s, by - 5 * s, 1.8 * s, '#000');
  } else {
    ellipse(ctx, -14 * s, by - 6 * s, 17 * s, 14 * s, c1);
    ctx.fillStyle = c2; for (let i = 0; i < 3; i++) ctx.fillRect(-22 * s + i * 7 * s, by - 14 * s, 4 * s, 10 * s);
    ellipse(ctx, 6 * s, by, 10 * s, 8 * s, shade(c1, 0.1));
    for (let i = 0; i < 3; i++) circle(ctx, 10 * s + i * 2.5 * s, by - 3 * s + (i % 2) * 2, 1.6 * s, '#ff3030');
    if (P.atk >= 0) { limb(ctx, 14 * s, by + 4, 18 * s, by + 10, 2, '#e0e0e0'); }
  }
}

function drawCrab(ctx, s, c1, c2, P) {
  const ph = (P.walk || 0) * 2;
  const by = -16 * s;
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) { const x0 = side * (6 + i * 5) * s; const a = Math.sin(ph + i) * (P.moving ? 4 : 0.5); limb3(ctx, x0, by, x0 + side * 12 * s, by - 6 * s, x0 + side * 16 * s + a, -1, 2.5 * s, shade(c1, -0.2)); }
  const snap = P.atk >= 0 ? Math.sin(Math.min(1, P.atk) * Math.PI) * 0.6 : 0;
  for (const side of [-1, 1]) {
    limb(ctx, side * 14 * s, by - 4, side * 24 * s, by - 18 * s, 4 * s, c1);
    ctx.save(); ctx.translate(side * 26 * s, by - 22 * s); ctx.rotate(side * snap);
    ellipse(ctx, 0, 0, 8 * s, 6 * s, c2); ctx.fillStyle = shade(c2, 0.2); ctx.beginPath(); ctx.moveTo(side * 4 * s, -4 * s); ctx.lineTo(side * 12 * s, -8 * s); ctx.lineTo(side * 6 * s, 0); ctx.fill();
    ctx.restore();
  }
  ellipse(ctx, 0, by, 22 * s, 11 * s, c1);
  ellipse(ctx, 0, by - 4 * s, 16 * s, 5 * s, shade(c1, 0.15));
  for (const side of [-0.4, 0.4]) { limb(ctx, side * 10 * s, by - 8 * s, side * 12 * s, by - 16 * s, 1.5, c1); circle(ctx, side * 12 * s, by - 17 * s, 2.6 * s, '#101010'); }
}

function drawBeetle(ctx, s, c1, c2, P) {
  const ph = (P.walk || 0) * 1.8, by = -16 * s;
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) { const x0 = -10 * s + i * 10 * s; const a = Math.sin(ph + i + side) * (P.moving ? 5 : 0.5); limb3(ctx, x0, by, x0 + 4 * s, by - 4 * s, x0 + 6 * s + a, -1, 2.6 * s, side < 0 ? shade(c1, -0.4) : shade(c1, -0.2)); }
  ellipse(ctx, -2 * s, by - 4 * s, 22 * s, 14 * s, c1);
  ctx.strokeStyle = shade(c1, -0.4); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-2 * s, by - 18 * s); ctx.lineTo(-6 * s, by + 8 * s); ctx.stroke();
  const glow = 0.6 + Math.sin(P.t * 4) * 0.3;
  ellipse(ctx, -8 * s, by - 8 * s, 8 * s, 5 * s, rgba(c2, glow));
  ellipse(ctx, 20 * s, by, 8 * s, 7 * s, shade(c1, -0.2));
  ctx.strokeStyle = c2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(26 * s, by - 3); ctx.quadraticCurveTo(34 * s, by - 10 * s, 30 * s, by - 16 * s); ctx.stroke();
}

function drawDrake(ctx, s, c1, c2, P) {
  const L = 96 * s, ph = P.walk || 0, sw = P.moving ? Math.sin(ph) * 0.5 : 0;
  const by = -34 * s;
  const flap = Math.sin(P.t * 3) * 0.25;
  // far wing
  ctx.save(); ctx.translate(-4 * s, by - 12 * s); ctx.rotate(-0.4 + flap);
  ctx.fillStyle = shade(c2, -0.2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.25, -L * 0.45); ctx.lineTo(-L * 0.55, -L * 0.15); ctx.lineTo(-L * 0.4, 0); ctx.closePath(); ctx.fill();
  ctx.restore();
  // tail
  ctx.strokeStyle = c1; ctx.lineWidth = 10 * s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-L * 0.25, by); ctx.quadraticCurveTo(-L * 0.55, by + 10 * s + Math.sin(P.t * 2) * 6, -L * 0.7, -8 * s); ctx.stroke();
  ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(-L * 0.72, -14 * s); ctx.lineTo(-L * 0.82, -4 * s); ctx.lineTo(-L * 0.66, -2 * s); ctx.fill();
  for (const [x, a] of [[-L * 0.18, sw], [L * 0.14, -sw]]) limb3(ctx, x, by + 6, x + Math.sin(a) * 10, by + 22 * s, x + Math.sin(a) * 14 + 4, -2, 8 * s, shade(c1, -0.25));
  ellipse(ctx, 0, by, L * 0.3, 18 * s, c1);
  ellipse(ctx, 0, by + 8 * s, L * 0.24, 8 * s, shade(c2, 0.25));
  for (const [x, a] of [[-L * 0.1, -sw], [L * 0.22, sw]]) limb3(ctx, x, by + 6, x + Math.sin(a) * 10, by + 22 * s, x + Math.sin(a) * 14 + 4, -2, 8 * s, c1);
  // neck + head
  const open = P.atk >= 0 ? Math.sin(Math.min(1, P.atk) * Math.PI) * 0.4 : 0.05;
  limb(ctx, L * 0.22, by - 6 * s, L * 0.36, by - 26 * s, 12 * s, c1);
  ctx.save(); ctx.translate(L * 0.38, by - 30 * s);
  ellipse(ctx, 6 * s, 0, 16 * s, 10 * s, c1);
  ctx.save(); ctx.rotate(open); ctx.fillStyle = shade(c1, 0.1); ctx.fillRect(8 * s, 2 * s, 16 * s, 5 * s); ctx.restore();
  circle(ctx, 8 * s, -4 * s, 2.6 * s, '#ffd020');
  ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(-4 * s, -6 * s); ctx.lineTo(-14 * s, -16 * s); ctx.lineTo(0, -9 * s); ctx.fill();
  ctx.restore();
  // near wing
  ctx.save(); ctx.translate(4 * s, by - 10 * s); ctx.rotate(-0.2 - flap);
  ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.2, -L * 0.5); ctx.lineTo(-L * 0.5, -L * 0.25); ctx.lineTo(-L * 0.42, -L * 0.08); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = shade(c2, -0.3); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.2, -L * 0.5); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.5, -L * 0.25); ctx.stroke();
  ctx.restore();
}

function drawBat(ctx, s, c1, c2, P) {
  const f = Math.sin(P.t * 14);
  const by = -44 * s + Math.sin(P.t * 3) * 6;
  ctx.fillStyle = c2;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(side * 26 * s, by - 12 * s * f); ctx.lineTo(side * 18 * s, by + 4 * s); ctx.lineTo(side * 10 * s, by + 2 * s); ctx.closePath(); ctx.fill();
  }
  ellipse(ctx, 0, by, 8 * s, 9 * s, c1);
  ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(-4 * s, by - 7 * s); ctx.lineTo(-2 * s, by - 14 * s); ctx.lineTo(0, by - 7 * s); ctx.lineTo(2 * s, by - 14 * s); ctx.lineTo(4 * s, by - 7 * s); ctx.fill();
  circle(ctx, 3 * s, by - 2 * s, 1.6 * s, '#ff3030');
  ellipse(ctx, 0, 0, 10 * s, 2.5, 'rgba(0,0,0,0.2)');
}

function drawSlime(ctx, s, c1, c2, P) {
  const sq = Math.sin(P.t * 4 + (P.walk || 0)) * 0.08;
  const w = 26 * s * (1 + sq), h = 22 * s * (1 - sq);
  const g = ctx.createLinearGradient(0, -h * 2, 0, 0);
  g.addColorStop(0, shade(c1, 0.25)); g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(-w * 1.05, -h * 1.6, 0, -h * 1.9); ctx.quadraticCurveTo(w * 1.05, -h * 1.6, w, 0); ctx.closePath(); ctx.fill();
  ellipse(ctx, -w * 0.3, -h * 1.3, w * 0.25, h * 0.2, 'rgba(255,255,255,0.35)');
  circle(ctx, w * 0.35, -h * 1.0, 3 * s, '#101010'); circle(ctx, w * 0.6, -h * 1.05, 2.4 * s, '#101010');
  for (let i = 0; i < 3; i++) circle(ctx, -w * 0.4 + i * w * 0.35, -h * (0.4 + (i % 2) * 0.3), 2 * s, rgba(c2, 0.6));
}

function drawElemental(ctx, s, c1, c2, P, kind) {
  const bob = Math.sin(P.t * 2.5) * 3;
  const by = -46 * s + bob;
  const t = P.t;
  if (kind === 'air') {
    for (let i = 0; i < 7; i++) {
      const y = -6 - i * 9 * s, w = (8 + i * 3.4) * s;
      ctx.strokeStyle = rgba(i % 2 ? c1 : c2, 0.75); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(Math.sin(t * 6 + i) * 4, y, w, 4 * s, 0, 0, TAU); ctx.stroke();
    }
    circle(ctx, 4 * s, -54 * s, 2.5 * s, '#ffffff'); circle(ctx, 10 * s, -54 * s, 2.5 * s, '#ffffff');
    return;
  }
  const glow = kind === 'magma' ? c2 : kind === 'ice' ? '#ffffff' : c2;
  // legs/trail
  if (kind === 'ice' || kind === 'magma') { limb(ctx, -8 * s, by + 20 * s, -10 * s, -2, 10 * s, shade(c1, -0.2)); limb(ctx, 8 * s, by + 20 * s, 10 * s, -2, 10 * s, c1); }
  // body chunks
  ctx.fillStyle = c1;
  ctx.beginPath(); ctx.moveTo(-18 * s, by + 24 * s); ctx.lineTo(-22 * s, by - 6 * s); ctx.lineTo(-8 * s, by - 22 * s); ctx.lineTo(14 * s, by - 18 * s); ctx.lineTo(22 * s, by + 2 * s); ctx.lineTo(16 * s, by + 26 * s); ctx.closePath(); ctx.fill();
  if (kind === 'magma') { ctx.strokeStyle = glow; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-12 * s, by - 10 * s); ctx.lineTo(-2 * s, by + 4 * s); ctx.lineTo(-8 * s, by + 18 * s); ctx.moveTo(6 * s, by - 14 * s); ctx.lineTo(10 * s, by + 8 * s); ctx.stroke(); }
  if (kind === 'ice') { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.moveTo(-10 * s, by - 18 * s); ctx.lineTo(-4 * s, by - 34 * s); ctx.lineTo(2 * s, by - 18 * s); ctx.fill(); ctx.beginPath(); ctx.moveTo(6 * s, by - 16 * s); ctx.lineTo(14 * s, by - 30 * s); ctx.lineTo(16 * s, by - 14 * s); ctx.fill(); }
  // floating arms
  const punch = P.atk >= 0 ? Math.sin(Math.min(1, P.atk) * Math.PI) * 14 * s : 0;
  ellipse(ctx, -24 * s, by + 4 * s + Math.sin(t * 3) * 3, 9 * s, 12 * s, shade(c1, -0.15));
  ellipse(ctx, 28 * s + punch, by + 2 * s + Math.cos(t * 3) * 3, 10 * s, 12 * s, shade(c1, 0.05));
  // head + eyes
  ellipse(ctx, 4 * s, by - 26 * s, 12 * s, 10 * s, shade(c1, 0.05));
  circle(ctx, 9 * s, by - 28 * s, 2.6 * s, glow); circle(ctx, 2 * s, by - 28 * s, 2.6 * s, glow);
  // aura
  const g = ctx.createRadialGradient(0, by, 0, 0, by, 50 * s);
  g.addColorStop(0, rgba(glow, 0.22)); g.addColorStop(1, rgba(glow, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, by, 50 * s, 0, TAU); ctx.fill();
}

function drawTreant(ctx, s, c1, c2, P, cap) {
  const ph = P.walk || 0, sw = P.moving ? Math.sin(ph) * 0.4 : 0;
  const H = 76 * s;
  limb3(ctx, -4 * s, -H * 0.42, -8 * s + sw * 10, -H * 0.2, -10 * s + sw * 14, 0, 7 * s, shade(c1, -0.25));
  limb3(ctx, 4 * s, -H * 0.42, 8 * s - sw * 10, -H * 0.2, 10 * s - sw * 14, 0, 7 * s, c1);
  rr(ctx, -10 * s, -H * 0.82, 20 * s, H * 0.44, 6 * s); ctx.fillStyle = c1; ctx.fill();
  ctx.strokeStyle = shade(c1, -0.3); ctx.lineWidth = 1.5; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-6 * s + i * 6 * s, -H * 0.8); ctx.lineTo(-5 * s + i * 6 * s, -H * 0.42); ctx.stroke(); }
  const whip = P.atk >= 0 ? Math.sin(Math.min(1, P.atk) * Math.PI) * 1.2 : 0;
  ctx.save(); ctx.translate(8 * s, -H * 0.72); ctx.rotate(0.6 - whip);
  limb3(ctx, 0, 0, 12 * s, 10 * s, 22 * s, 6 * s, 4 * s, c1); ctx.restore();
  limb3(ctx, -8 * s, -H * 0.72, -18 * s, -H * 0.6, -22 * s, -H * 0.5, 4 * s, shade(c1, -0.2));
  if (cap) {
    ellipse(ctx, 0, -H * 0.88, 26 * s, 13 * s, c2);
    for (let i = 0; i < 5; i++) circle(ctx, -16 * s + i * 8 * s, -H * 0.9 - (i % 2) * 4, 2.5 * s, '#f8f0e0');
    circle(ctx, 6 * s, -H * 0.72, 2 * s, '#ffe060');
  } else {
    for (let i = 0; i < 6; i++) circle(ctx, -14 * s + (i % 3) * 13 * s, -H * 0.9 - Math.floor(i / 3) * 12 * s + Math.sin(P.t * 2 + i) * 1.5, 10 * s, i % 2 ? c2 : shade(c2, -0.15));
    circle(ctx, 6 * s, -H * 0.74, 2.2 * s, '#ffe060');
  }
}

function drawImp(ctx, s, c1, c2, P) {
  const L = { h: 0.72 * s, w: 0.9, head: 1.35, skin: c1, horns: false, gear: { legs: c2 }, glowEyes: '#ffe040', headType: null, ears: 'long', tail: 'lizard' };
  drawHumanoid(ctx, L, P);
  const H = 62 * L.h, hr = H * 0.105 * L.head;
  ctx.fillStyle = '#2a1a10';
  ctx.beginPath(); ctx.moveTo(-hr * 0.2, -H * 0.79 - hr * 1.6); ctx.lineTo(hr * 0.1, -H * 0.79 - hr * 3.0); ctx.lineTo(hr * 0.4, -H * 0.79 - hr * 1.7); ctx.fill();
  const f = Math.sin(P.t * 20) * 3;
  for (let i = 0; i < 3; i++) circle(ctx, -6 + i * 4, -H * 0.79 - hr * 2.3 - i * 3 + f, 2.5, i % 2 ? '#ffd040' : '#ff6020');
}

// The Stormcaller's Storm Pylon: a carved standing stone with a storm crackling at its crown.
function drawTotemUnit(ctx, t) {
  const k = t.anim.t, img = typeof BLD !== 'undefined' && BLD.totem_storm;
  if (spellFx('s_totem')) { drawFxFrame(ctx, 's_totem', k * 10, 0, 0, 78, false, 1); return; } // animated pylon (SpriteCook)
  const H = img ? 66 : 50;
  if (img) {
    // painted pylon (SpriteCook), its runes pulsing with a soft glow
    const w = H * img.naturalWidth / img.naturalHeight;
    ctx.save(); ctx.shadowColor = '#60d0ff'; ctx.shadowBlur = 6 + 5 * Math.sin(k * 7);
    ctx.drawImage(img, -w / 2, -H, w, H); ctx.restore();
  } else drawTotemStone(ctx, H, k);
  const r = 5 + Math.sin(k * 11) * 1;
  drawTotemOrb(ctx, H, k, r);
}
function drawTotemStone(ctx, H, k) {
  // the stone: tapering, with glowing carved runes
  ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-7, -H); ctx.lineTo(7, -H); ctx.lineTo(10, 0); ctx.closePath();
  const g = ctx.createLinearGradient(-10, 0, 10, 0); g.addColorStop(0, '#8a94a0'); g.addColorStop(0.55, '#5c6470'); g.addColorStop(1, '#3a404a');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1d1511'; ctx.lineWidth = 1.4; ctx.stroke();
  const glow = 0.55 + 0.45 * Math.sin(k * 7);
  ctx.strokeStyle = `rgba(140,220,255,${glow})`; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -H * 0.25); ctx.lineTo(2, -H * 0.33); ctx.lineTo(-2, -H * 0.41); ctx.lineTo(2, -H * 0.49); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3, -H * 0.62); ctx.lineTo(3, -H * 0.62); ctx.moveTo(0, -H * 0.56); ctx.lineTo(0, -H * 0.7); ctx.stroke();
  // the cap stone and the storm orb above it
  ctx.beginPath(); ctx.ellipse(0, -H, 10, 3.5, 0, 0, TAU); ctx.fillStyle = '#4a515c'; ctx.fill(); ctx.strokeStyle = '#1d1511'; ctx.lineWidth = 1.2; ctx.stroke();
}
function drawTotemOrb(ctx, H, k, r) {
  const og = ctx.createRadialGradient(0, -H - 8, 0, 0, -H - 8, r * 2.6);
  og.addColorStop(0, '#ffffff'); og.addColorStop(0.35, '#a8e4ff'); og.addColorStop(1, 'rgba(80,160,255,0)');
  ctx.fillStyle = og; ctx.beginPath(); ctx.arc(0, -H - 8, r * 2.6, 0, TAU); ctx.fill();
  // little arcs of lightning around the orb
  ctx.strokeStyle = 'rgba(220,245,255,0.9)'; ctx.lineWidth = 1;
  for (let i = 0; i < 2; i++) {
    const a = k * 5 + i * Math.PI;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 4, -H - 8 + Math.sin(a) * 4);
    ctx.lineTo(Math.cos(a + 0.4) * 9, -H - 8 + Math.sin(a + 0.4) * 9 + 2); ctx.lineTo(Math.cos(a + 0.7) * 13, -H - 8 + Math.sin(a + 0.7) * 13); ctx.stroke();
  }
}
