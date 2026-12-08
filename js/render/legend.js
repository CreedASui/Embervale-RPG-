'use strict';
// Drawing for the legend systems: the Rift gate, cache and seal, hazards on the floor, the trial
// arch and trophy, the glow under rare creatures, and the hero's aura and town standard.

// The two painted doorways. Returns the height drawn, for the label above.
function drawLegendDoor(ctx, o) {
  const x = o.x, y = GROUND, t = Game.t;
  const rift = o.kind === 'riftgate', img = rift ? BLD.riftgate : BLD.trialarch, w = rift ? 200 : 150;
  const h = img ? (w * img.naturalHeight) / img.naturalWidth : rift ? 250 : 160;
  const col = rift ? '150,110,255' : '255,220,130';
  const g = ctx.createRadialGradient(x, y - h * 0.5, 0, x, y - h * 0.5, w * 0.85);
  g.addColorStop(0, `rgba(${col},${0.28 + Math.sin(t * 1.8) * 0.08})`); g.addColorStop(1, `rgba(${col},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - w, y - h - 50, w * 2, h + 70);
  if (img) ctx.drawImage(img, x - w / 2, y - h + 8, w, h);
  else { ctx.strokeStyle = `rgb(${col})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(x, y - h * 0.5, w * 0.3, h * 0.48, 0, 0, TAU); ctx.stroke(); }
  for (let i = 0; i < 6; i++) { // motes drifting up through it
    const k = (t * 0.35 + i / 6) % 1;
    circle(ctx, x + Math.sin(i * 2.1 + t) * w * 0.2, y - 24 - k * (h - 60), 2.2, `rgba(${col},${(1 - k) * 0.8})`);
  }
  return h;
}

// The Rift Cache an echo leaves, and the trophy at the top of a trial.
function drawLegendObject(ctx, o) {
  const t = Game.t;
  if (o.t === 'cache') {
    const img = BLD.riftcache, w = 88, h = img ? (w * img.naturalHeight) / img.naturalWidth : 70, y = GROUND;
    const rise = Math.min(1, (t - (o.t0 || 0)) / 0.6); // it wells up out of the floor
    if (!o.open) {
      const g = ctx.createRadialGradient(o.x, y - h * 0.5, 0, o.x, y - h * 0.5, 110);
      g.addColorStop(0, `rgba(170,130,255,${0.4 + Math.sin(t * 3) * 0.12})`); g.addColorStop(1, 'rgba(170,130,255,0)');
      ctx.fillStyle = g; ctx.fillRect(o.x - 110, y - h - 70, 220, h + 90);
    }
    ctx.save();
    ctx.globalAlpha = (o.open ? 0.55 : 1) * rise;
    if (img) ctx.drawImage(img, o.x - w / 2, y - h * rise + 4, w, h);
    else { rr(ctx, o.x - 34, y - 44, 68, 44, 6); ctx.fillStyle = '#5a3a9a'; ctx.fill(); }
    ctx.restore();
    if (!o.open) for (let i = 0; i < 4; i++) { const k = (t * 0.7 + i / 4) % 1; circle(ctx, o.x + Math.sin(i * 1.9 + t * 1.3) * 30, y - 20 - k * 80, 2, `rgba(220,200,255,${1 - k})`); }
  } else if (o.t === 'trophy') {
    const done = Game.trial && Game.trial.done, img = Icons.art && Icons.art.trophy, y = o.y - 34 + Math.sin(t * 2.4) * 4, hh = 46;
    const g = ctx.createRadialGradient(o.x, y - hh / 2, 0, o.x, y - hh / 2, 70);
    g.addColorStop(0, `rgba(255,220,120,${done ? 0.12 : 0.4 + Math.sin(t * 3) * 0.1})`); g.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = g; ctx.fillRect(o.x - 70, y - hh - 50, 140, 140);
    ctx.save();
    ctx.globalAlpha = done ? 0.35 : 1;
    if (img && img.naturalWidth) { const w = (hh * img.naturalWidth) / img.naturalHeight; ctx.drawImage(img, o.x - w / 2, y - hh, w, hh); }
    else { ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(o.x, y - hh / 2, 14, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
}

// Rift fire on the floor, corpses about to burst, a boss's rain: a warning first, then the harm.
function drawHazards(ctx) {
  const hs = Game.hazards;
  if (!hs || !hs.length) return;
  const calm = typeof Settings !== 'undefined' && Settings.calm;
  for (const h of hs) {
    const k = clamp(h.t / h.arm, 0, 1);
    if (h.burst || h.t < h.arm) {
      // the warning: a ring that fills as the moment comes
      const col = h.color || (h.burst ? '#be78ff' : '#ff785a');
      ctx.save();
      ctx.translate(h.x, h.y); ctx.scale(1, 0.3);
      ctx.beginPath(); ctx.arc(0, 0, h.r, 0, TAU); ctx.fillStyle = rgba(col, 0.14); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, h.r * k, 0, TAU); ctx.fillStyle = rgba(col, 0.22 + 0.2 * k); ctx.fill();
      // a dark rim under the coloured one, so a pale ring (frost, storm) reads on snow or bright grass too
      ctx.beginPath(); ctx.arc(0, 0, h.r, 0, TAU); ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(12,10,24,0.4)'; ctx.stroke();
      ctx.lineWidth = 5; ctx.strokeStyle = rgba(col, calm ? 0.85 : 0.6 + Math.sin(Game.t * 14) * 0.3); ctx.stroke();
      ctx.restore();
      // a boss's rain: something drops out of the sky onto the ring in its last moments
      const f = h.fall ? (h.t - (h.arm - 0.45)) / 0.45 : -1;
      if (f > 0 && f < 1) {
        const y = h.y - 300 * (1 - f) * (1 - f) - 6;
        ctx.strokeStyle = rgba(col, 0.45); ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(h.x - 12, y - 54); ctx.lineTo(h.x, y); ctx.stroke(); ctx.lineCap = 'butt';
        circle(ctx, h.x, y, 12, rgba(col, 0.3)); circle(ctx, h.x, y, 8, col); circle(ctx, h.x - 2.5, y - 2.5, 3.5, 'rgba(255,255,255,0.8)');
      }
      continue;
    }
    const left = h.arm + h.dur - h.t, a = Math.min(1, left / 0.6, (h.t - h.arm) / 0.25);
    if (h.kind === 'smoldering') drawEmbers(ctx, h, a);
    else if (spellFx('rift_fire')) drawFxFrame(ctx, 'rift_fire', Game.t * 10 + h.x, h.x, h.y + 3, h.r * 2.5 * (94 / 170), false, a);
    else { ctx.save(); ctx.translate(h.x, h.y); ctx.scale(1, 0.3); ctx.beginPath(); ctx.arc(0, 0, h.r, 0, TAU); ctx.fillStyle = `rgba(150,90,255,${0.45 * a})`; ctx.fill(); ctx.restore(); }
  }
}

// A Cinderstep (smoldering) creature's burning trail: scorched ground with low orange flames and rising
// sparks, code-drawn (the Rift's own fire is violet and means something else).
function drawEmbers(ctx, h, a) {
  const t = Game.t, r = h.r;
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.save(); ctx.scale(1, 0.3);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = `rgba(48,14,6,${0.55 * a})`; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, TAU); ctx.fillStyle = `rgba(255,108,28,${(0.38 + 0.1 * Math.sin(t * 9 + h.x)) * a})`; ctx.fill();
  ctx.restore();
  for (let i = 0; i < 6; i++) {
    const x = (i / 5 - 0.5) * r * 1.4 + Math.sin(i * 2.3 + t * 3) * 3, w = 5 + (i % 2) * 2;
    const fh = (17 + (i % 3) * 7) * (0.65 + 0.35 * Math.sin(t * 11 + i * 1.7 + h.x));
    ctx.globalAlpha = 0.9 * a;
    ctx.fillStyle = '#ff6a1c';
    ctx.beginPath(); ctx.moveTo(x - w, 0); ctx.quadraticCurveTo(x - w, -fh * 0.5, x, -fh); ctx.quadraticCurveTo(x + w, -fh * 0.5, x + w, 0); ctx.fill();
    ctx.fillStyle = '#ffd060';
    ctx.beginPath(); ctx.moveTo(x - w * 0.5, 0); ctx.quadraticCurveTo(x - w * 0.5, -fh * 0.3, x, -fh * 0.55); ctx.quadraticCurveTo(x + w * 0.5, -fh * 0.3, x + w * 0.5, 0); ctx.fill();
    const k = (t * 0.9 + i / 6) % 1; // a spark rising off each tongue
    ctx.globalAlpha = (1 - k) * a;
    circle(ctx, x + Math.sin(i * 4.1 + t * 2) * 6, -fh - k * 26, 1.6, '#ffc050');
  }
  ctx.restore();
}

// The curtain across a Rift room's way on while creatures still stand.
function drawRiftSeal(ctx) {
  const sc = Game.screen;
  if (!sc.rift || !sc.right || !riftSealed()) return;
  const x = WORLD_W - 16, t = Game.t, top = -CAM_UP_MAX;
  const g = ctx.createLinearGradient(x - 46, 0, x + 16, 0);
  g.addColorStop(0, 'rgba(150,110,255,0)'); g.addColorStop(0.7, `rgba(150,110,255,${0.4 + Math.sin(t * 3) * 0.08})`); g.addColorStop(1, 'rgba(220,200,255,0.75)');
  ctx.fillStyle = g; ctx.fillRect(x - 46, top, 62, GROUND - top + 6);
  for (let i = 0; i < 9; i++) { const k = (t * 0.5 + i / 9) % 1; circle(ctx, x - 6 + Math.sin(i * 3.1 + t * 2) * 10, GROUND - k * 330, 2.2, `rgba(230,215,255,${1 - k})`); }
}

// Rare creatures and the world boss stand in a pool of light, so they are known at a glance.
function drawRareGlow(ctx, u) {
  const t = Game.t, col = u.tpl.world ? '180,120,255' : '255,214,110', r = u.w * 0.95;
  ctx.save();
  ctx.translate(u.x, u.y); ctx.scale(1, 0.28);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${col},${0.55 + Math.sin(t * 2.6) * 0.12})`); g.addColorStop(1, `rgba(${col},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.restore();
  for (let i = 0; i < 5; i++) { const k = (t * 0.45 + i / 5) % 1; circle(ctx, u.x + Math.sin(i * 2.4 + t) * r * 0.6, u.y - 6 - k * u.h * 0.9, 1.8, `rgba(${col},${(1 - k) * 0.9})`); }
}

// A gleaming creature: a pale shimmer on the ground under it (behind), and small four-pointed
// lights that wink on and off about its body (in front).
function drawGleam(ctx, u, front) {
  const t = Game.t, H = unitHeight(u), r = u.w * 0.9;
  if (!front) {
    ctx.save();
    ctx.translate(u.x, u.y); ctx.scale(1, 0.26);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(190,240,255,${0.5 + Math.sin(t * 3.1) * 0.14})`); g.addColorStop(1, 'rgba(190,240,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.restore();
    return;
  }
  ctx.save();
  for (let i = 0; i < 8; i++) {
    const ph = (t * 0.7 + i * 0.37) % 1, k = Math.sin(ph * Math.PI); // each light swells and fades in turn
    if (k < 0.08) continue;
    const seed = i * 12.9898 + Math.floor(t * 0.7 + i * 0.37) * 78.233, rx = Math.sin(seed) * 0.5, ry = (Math.sin(seed * 1.7) + 1) / 2;
    const x = u.x + rx * u.w * 1.05, y = u.y - 4 - ry * H * 0.95, s = (3 + (i % 3) * 1.7) * k;
    ctx.globalAlpha = 0.9 * k; ctx.fillStyle = i % 2 ? '#ffffff' : '#c8f4ff';
    ctx.beginPath(); ctx.moveTo(x, y - s * 2); ctx.quadraticCurveTo(x, y, x + s * 2, y); ctx.quadraticCurveTo(x, y, x, y + s * 2); ctx.quadraticCurveTo(x, y, x - s * 2, y); ctx.quadraticCurveTo(x, y, x, y - s * 2); ctx.fill();
  }
  ctx.restore();
}

// Behind the hero: the chosen aura at the feet and the town standard carried on the back.
function drawHeroLegend(ctx, p) {
  if (!p.alive) return;
  const aura = heroAura(p.ch), std = heroStandard(p.ch);
  if (std && BLD[std] && p.form !== 'bear' && !p.climb) {
    const img = BLD[std], h = p.h * 1.16, w = (h * img.naturalWidth) / img.naturalHeight;
    const moving = Math.abs(p.vx || 0) > 20;
    ctx.save();
    ctx.translate(p.x - p.facing * p.w * 0.2, p.y - p.h * 0.3);
    ctx.rotate(-p.facing * (0.05 + (moving ? 0.05 : 0)) + Math.sin(Game.t * (moving ? 9 : 2)) * 0.015);
    ctx.scale(p.facing, 1);
    ctx.drawImage(img, -w / 2, -h, w, h);
    ctx.restore();
  }
  if (aura && spellFx(aura) && !hasFlag(p, 'stealth')) drawFxFrame(ctx, aura, Game.t * 9, p.x, p.y + 3, p.h * 1.05, false, 0.75);
}
