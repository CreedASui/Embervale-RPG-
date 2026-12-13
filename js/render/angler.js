'use strict';
// Drawing for fishing spots, the line and the reel, companions and mounts.

// the eight fishing-spot paintings are cut so the bank sits exactly on GROUND
for (const s of FISH_SPOTS) PAINTED_BG['fish_' + s.zz] = GROUND / VH;
PROP_ART.push('fishsign', 'cookfire', 'fishrack', 'tackle');
ITEM_ART.push(...FISHES.map((f) => f.id), 'tool_rod', 'rod_cast', 'bobber', 'bait', 'lure', 'j_boot', 'j_weed', 'sunken_chest', 'bottle', 'food_grill', 'food_stew', 'food_feast',
  'pr_cooking', 'pr_fishing', 'whistle', 'saddle', 'relic', 'ac_fish');

function drawFishDoor(ctx, o) {
  const img = BLD.fishsign, w = 62;
  if (!img) { limb(ctx, o.x, GROUND, o.x, GROUND - 70, 5, '#5a4028'); return 70; }
  const h = (w * img.naturalHeight) / img.naturalWidth;
  ctx.drawImage(img, o.x - w / 2, GROUND - h + 5, w, h);
  return h;
}
function drawAnglerObject(ctx, o) {
  if (o.t === 'deco') { Render.drawProp(ctx, o.prop, o.x, o.w, () => {}); return; }
  if (o.t === 'cookfire') {
    const fl = 0.75 + Math.sin(Game.t * 9 + o.x) * 0.12 + Math.sin(Game.t * 23) * 0.06;
    const g = ctx.createRadialGradient(o.x, GROUND - 16, 0, o.x, GROUND - 16, 86);
    g.addColorStop(0, `rgba(255,170,70,${0.3 * fl})`); g.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = g; ctx.fillRect(o.x - 90, GROUND - 100, 180, 110);
    Render.drawProp(ctx, 'cookfire', o.x, 70, () => {});
    return;
  }
  // the fishing spot: rings on the water where the line would land, when the hero may fish here
  const p = Game.player;
  if (p.fish || fishBlock(p)) return;
  for (let i = 0; i < 2; i++) {
    const k = (Game.t * 0.45 + i * 0.5) % 1;
    ctx.strokeStyle = `rgba(235,248,255,${0.5 * (1 - k)})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(668, GROUND + 18, 6 + k * 22, 2 + k * 6, 0, 0, TAU); ctx.stroke();
  }
}
function fishHint(p) {
  const f = p.fish;
  return !f ? 'Cast line' : f.st === 'bite' ? 'Hook it!' : f.st === 'reel' ? 'Reel!' : f.st === 'done' ? 'Caught' : 'Reel in';
}

// ----------------------------------------------------------------- companions and mounts
function mountHeight(m) { return spriteHeight(m.tpl); }
// how far the saddle lifts the rider's feet off the ground
function rideLift(p) { const m = MOUNTS[p.mounted]; return m ? mountHeight(m) * m.seat[1] - p.h * 0.4 : 0; }
// Behind the hero: the companion, and the mount under the rider.
function drawAnglerBack(ctx, p) {
  const c = Game.critter;
  if (c && p.alive) {
    const fake = c.spr || (c.spr = { tpl: c.tpl, dh: spriteHeight(c.tpl), anim: {}, fly: c.tpl.fly });
    ctx.save();
    ctx.translate(c.x, c.y == null ? GROUND : c.y);
    shadowAt(ctx, fake.dh * 0.5);
    if (c.tpl.fly) ctx.translate(0, -14 + Math.sin(c.anim.t * 2.6) * 4);
    else if (!c.vx) ctx.scale(1, 1 + Math.sin(c.anim.t * 2.2) * 0.02);
    ctx.scale(c.facing, 1);
    if (MobSprites.has(c.tpl.id)) drawMobSprite(ctx, fake, { t: c.anim.t, walk: c.anim.walk, moving: !!c.vx, atk: -1, cast: false, dead: false });
    ctx.restore();
  }
  if (p.mounted && MOUNTS[p.mounted]) {
    const m = MOUNTS[p.mounted], fake = Render.mountSpr && Render.mountSpr.id === m.id ? Render.mountSpr : (Render.mountSpr = { id: m.id, tpl: m.tpl, dh: mountHeight(m), anim: {} });
    ctx.save();
    ctx.translate(p.x - p.facing * fake.dh * m.seat[0], p.y);
    shadowAt(ctx, fake.dh * 0.9);
    ctx.scale(p.facing, 1);
    if (MobSprites.has(m.tpl.id)) drawMobSprite(ctx, fake, { t: p.anim.t, walk: p.anim.walk * 1.5, moving: Math.abs(p.vx) > 5 && !p.air, atk: -1, cast: false, dead: false });
    ctx.restore();
  }
}

// ----------------------------------------------------------------- the line, the bobber, the reel
// Where the rod's tip was drawn this frame, on the canvas (written by drawWeapon in js/render/hero.js).
const ROD_TIP = { x: 0, y: 0, at: -1, cv: null };
function drawAnglerFront(ctx, p) {
  const f = p.fish;
  if (!f) return;
  // the line leaves the tip of the rod in the hero's hand, whatever the hero's size (a gnome's rod is short)
  let tipX = p.x + p.w * 1.8, tipY = p.y - p.h * 0.67;
  if (ROD_TIP.at === Game.t && ROD_TIP.cv === ctx) {
    const m = ctx.getTransform(), det = m.a * m.d - m.b * m.c, dx = ROD_TIP.x - m.e, dy = ROD_TIP.y - m.f;
    if (det) { tipX = (m.d * dx - m.c * dy) / det; tipY = (m.a * dy - m.b * dx) / det; }
  }
  const out = f.st === 'cast' ? clamp(f.t / FISHING.cast, 0, 1) : 1;
  const bite = f.st === 'bite', reel = f.st === 'reel';
  let bx = lerp(tipX, f.bx, out), by = lerp(tipY, f.by, out) - Math.sin(out * Math.PI) * 70;
  if (f.st === 'wait') by += Math.sin(Game.t * 2.4) * 1.5;
  if (bite) by += 5 + Math.sin(Game.t * 30) * 2;
  if (reel) { bx += Math.sin(Game.t * 11) * 5; by += 4 + Math.sin(Game.t * 17) * 2; }
  if (f.st !== 'done') {
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tipX, tipY);
    const sag = reel || bite ? 4 : 26 * out;
    ctx.quadraticCurveTo((tipX + bx) / 2, (tipY + by) / 2 + sag, bx, by - 6); ctx.stroke();
    const img = Icons.art && Icons.art.bobber;
    if (out >= 1) { ctx.strokeStyle = 'rgba(235,248,255,0.5)'; ctx.beginPath(); ctx.ellipse(bx, f.by + 2, 9 + Math.sin(Game.t * 3) * 2, 3, 0, 0, TAU); ctx.stroke(); }
    if (img) ctx.drawImage(img, bx - 9, by - 16, 18, 18 * img.naturalHeight / img.naturalWidth); else circle(ctx, bx, by - 6, 5, '#e04030');
    if (bite) {
      ctx.font = 'bold 30px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.fillStyle = '#ffe040';
      const yy = by - 26 - Math.abs(Math.sin(Game.t * 12)) * 6; ctx.strokeText('!', bx, yy); ctx.fillText('!', bx, yy);
    }
  }
  const cx = p.x, top = p.y - p.h - 64;
  const label = (txt, y, color) => { ctx.font = 'bold 12px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.fillStyle = color || '#ffe9a8'; ctx.strokeText(txt, cx, y); ctx.fillText(txt, cx, y); };
  if (f.st === 'wait') label('Waiting for a bite...', top + 30);
  else if (bite) label(Input.touch ? 'Tap to hook it!' : `Press ${Keys.first('interact') || 'E'} to hook it!`, top + 30, '#ffe040');
  else if (reel) {
    // the reel: a bar, a green band and a marker sweeping across it
    const W = 170, H = 16, x0 = cx - W / 2, m = MATS[f.c.f.id];
    rr(ctx, x0 - 4, top - 4, W + 8, H + 8, 7); ctx.fillStyle = 'rgba(8,10,18,0.82)'; ctx.fill();
    rr(ctx, x0, top, W, H, 4); ctx.fillStyle = '#26303e'; ctx.fill();
    rr(ctx, x0 + f.za * W, top, f.zw * W, H, 4); ctx.fillStyle = f.flash > 0 && f.good ? '#c8ffb0' : '#4cc060'; ctx.fill();
    const mx = x0 + f.cur * W;
    rr(ctx, mx - 3, top - 4, 6, H + 8, 3); ctx.fillStyle = f.flash > 0 && !f.good ? '#ff5040' : '#fff4d0'; ctx.fill();
    // hooks landed out of those needed, and the line's strength
    for (let i = 0; i < f.need; i++) circle(ctx, cx - (f.need - 1) * 7 + i * 14, top + H + 14, 4.5, i < f.hits ? '#ffd040' : 'rgba(255,255,255,0.25)');
    label(`${m.fish.grade === 't' ? 'A trophy' : FISH_GRADE[m.fish.grade].name + ' fish'} on the line`, top - 10, QUALITY[m.q].color);
    label('line ' + '●'.repeat(FISHING.misses - f.miss) + '○'.repeat(f.miss), top + H + 34, f.miss ? '#ff9080' : '#b8c8d8');
  } else if (f.st === 'done' && f.show) {
    const k = clamp(f.t / 0.35, 0, 1), s = f.show, img = Icons.art && Icons.art[s.art], y = top + 22 - k * 22, size = 54;
    ctx.globalAlpha = clamp((FISHING.show - f.t) / 0.3, 0, 1);
    if (img) { const ih = size * img.naturalHeight / img.naturalWidth; ctx.drawImage(img, cx - size / 2, y - ih, size, ih); }
    label(s.name, y + 14, QUALITY[s.q].color); label(s.sub, y + 28, '#d8d0c0');
    ctx.globalAlpha = 1;
  }
}
