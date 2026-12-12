'use strict';
// Painted decoration, drawn: the pieces js/data/decor.js stands on a screen are painted once into
// two strips (the back layer and the front layer) when the screen is entered, and each strip is
// one drawImage a frame. A screen's images load when it, or a neighbour of it, is entered.

const DECOR_IMG = {};      // piece id -> loaded image
const DECOR_ASKED = {};    // piece id -> requested
const DECOR_FRONT_DARK = 0.14;   // how much darker the near layer is painted
const DECOR_PARALLAX = 0.04;    // the near layer slides this much faster than the ground on a scrolling screen

const Decor = {
  sc: null, k: 1, back: null, front: null, pending: 0, dirty: false, built: 0,

  // Ask for the images of a screen's pieces (once each).
  load(sc) {
    if (typeof Image === 'undefined' || !sc) return;
    const d = screenDecor(sc);
    for (const it of d.back.concat(d.front)) {
      if (DECOR_ASKED[it.id]) continue;
      DECOR_ASKED[it.id] = 1; this.pending++;
      const img = new Image();
      img.onload = () => { DECOR_IMG[it.id] = img; this.pending--; this.dirty = true; };
      img.onerror = () => { this.pending--; };
      artSrc(img, 'assets/props/dc_' + it.id + '.webp');
    }
  },

  // Called when a screen is entered (and when the stage is resized): build its strips, and fetch
  // what the screens next door will need.
  prepare(sc, k) {
    this.sc = sc; this.k = k;
    this.load(sc);
    for (const id of [sc.left, sc.right].concat((sc.objects || []).filter((o) => o.t === 'door').map((o) => o.to))) if (id && SCREENS[id]) this.load(SCREENS[id]);
    this.build();
  },

  // The colour the backdrop was washed with after it was painted, to wash the pieces the same way.
  wash(sc) {
    const out = [], bg = DECOR_BG[decorKey(sc)] || {};
    if (bg.tint) out.push(bg.tint);
    if (sc.tint) out.push(rgba(sc.tint, 0.32));
    if (sc.lava) out.push('rgba(255,90,20,0.2)');
    if (sc.feat && sc.feat.includes('withered')) out.push('rgba(80,40,90,0.22)');
    return out;
  },

  strip(list, y0, y1, dark) {
    list = list.filter((it) => DECOR_IMG[it.id]);   // what has arrived so far (the rest joins on the next build)
    if (!list.length) return null;
    const sc = this.sc, k = this.k, W = sc.w || VW;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * k); cv.height = Math.round((y1 - y0) * k);
    const c = cv.getContext('2d');
    c.scale(k, k); c.translate(0, -y0);
    c.imageSmoothingQuality = 'high';
    for (const it of list) {
      const img = DECOR_IMG[it.id];
      if (DECOR_SWAY[it.id] || DECOR_ANIM[it.id]) continue;   // grass, flowers and banners move: js/render/life.js draws them one by one (their shadows stay here)
      if (it.flip) { c.save(); c.translate(it.x, 0); c.scale(-1, 1); c.drawImage(img, -it.w / 2, it.y - it.h, it.w, it.h); c.restore(); }
      else c.drawImage(img, it.x - it.w / 2, it.y - it.h, it.w, it.h);
    }
    // the backdrop's own colour wash, and the near layer's shade, on the painted pixels only
    c.globalCompositeOperation = 'source-atop';
    for (const col of this.wash(sc)) { c.fillStyle = col; c.fillRect(0, y0, W, y1 - y0); }
    if (dark) { c.fillStyle = `rgba(8,10,18,${dark})`; c.fillRect(0, y0, W, y1 - y0); }
    // a soft contact shadow under each piece, slipped in behind it
    c.globalCompositeOperation = 'destination-over';
    for (const it of list) {
      const rx = it.w * 0.46, ry = Math.max(2.5, Math.min(6, it.w * 0.07));
      const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, 'rgba(0,0,0,0.34)'); g.addColorStop(0.7, 'rgba(0,0,0,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.translate(it.x, it.y - 1.5); c.scale(1, ry / rx); c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore();
    }
    return { cv, y0, h: y1 - y0, W };
  },

  build() {
    this.dirty = false; this.built = performance.now();
    this.back = this.front = null;
    const sc = this.sc;
    if (!sc || typeof document === 'undefined') return;
    const d = screenDecor(sc);
    const top = d.back.reduce((m, it) => Math.max(m, it.h - (it.y - GROUND)), 0);
    this.back = this.strip(d.back, GROUND - Math.ceil(top) - 6, GROUND + 12, 0);
    const ftop = d.front.reduce((m, it) => Math.max(m, it.h - (it.y - GROUND)), 0), fbot = d.front.reduce((m, it) => Math.max(m, it.y - GROUND), 0);
    this.front = this.strip(d.front, GROUND - Math.ceil(ftop) - 6, GROUND + Math.ceil(fbot) + 8, DECOR_FRONT_DARK);
    Life.prepare(sc, this.k, d);   // what moves on this screen
  },

  // Images that arrived since the strips were built go in: at once when the last one is here, else a few times a second.
  refresh() {
    if (this.dirty && (!this.pending || performance.now() - this.built > 350)) this.build();
  },

  // Both are drawn in world coordinates (the caller has moved the view by the camera).
  drawBack(ctx) {
    this.refresh();
    const s = this.back;
    if (s && this.sc === Game.screen) this.blit(ctx, s, 0, Render.camX || 0);
    if (this.sc === Game.screen) Life.drawBack(ctx);
  },
  drawFront(ctx, cam) {
    const s = this.front;
    if (this.sc !== Game.screen) return;
    if (s) this.blit(ctx, s, -(cam - (s.W - VW) / 2) * DECOR_PARALLAX, cam);
    Life.drawFront(ctx, cam);
  },
  // Only the part of a strip that is in view (a wide town's strip runs well past both sides of the view).
  blit(ctx, s, x0, cam) {
    const k = s.cv.width / s.W, a = Math.max(0, cam - x0 - 8), b = Math.min(s.W, cam - x0 + VW + 8);
    if (b > a) ctx.drawImage(s.cv, a * k, 0, (b - a) * k, s.cv.height, x0 + a, s.y0, b - a, s.h);
  },
};
