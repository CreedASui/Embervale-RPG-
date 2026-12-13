'use strict';
// The loading screen's work (index.html #boot, shown by js/boot.js). A browser decodes a painting the
// first time it is drawn, on the thread that runs the game: a backdrop takes a fifth of a second on a
// slow phone, a creature's animation sheet a twentieth, and the drawn armour shows while a painted set
// loads. So before hero selection appears, the art of the first minutes is fetched first and decoded
// (preloadPlan: hero selection, the hero's screen and its neighbours, their zone, the two starting
// zones, the first armour tiers), and only then does the loading screen hand over. In the single-page
// build the art packs are fetched and parsed first (their bytes fill the first part of the bar).
//   A decoded painting takes w x h x 4 bytes, and a phone has little to spare: the decoding stops at a
// budget (PRELOAD_MB, by the device's memory where it says) and the rest is decoded when first drawn,
// as before. The loading screen never stays past PRELOAD_MAX_MS from the page opening, nor PRELOAD_STALL_MS
// without progress: whatever has not come by then keeps coming in the background. After the hand-over the rest of the
// world's art streams in behind (ART_Q in js/util.js), and the plan's small paintings that missed the
// loading screen, and the spell effects of the hero who steps into the world, are decoded in idle time.

const PRELOAD_MB = { low: 80, mid: 144, high: 224 }; // by navigator.deviceMemory: up to 2 GB, up to 4 GB, more
const PRELOAD_MAX_MS = 8000; // a slow phone hands over with the most needed part done; the rest comes after
const PRELOAD_STALL_MS = 5000;
const PRELOAD_TRICKLE = 4; // files loading at once after the hand-over (8, or 12 from the app's own files, before it)
const PRELOAD_IDLE_PX = 1.2e6; // after the hand-over only paintings this small are decoded, in idle time
// The interface paintings (assets/ui) the stylesheet and the windows use, decoded ahead where they are
// separate files (the single-page build carries them inside the page already).
const PRELOAD_UI = [
  'bar_hp', 'bar_mp', 'bar_track', 'bar_track2', 'big', 'big_gem', 'btn', 'btn_gold', 'btn_gold_hover', 'btn_off', 'card',
  'cast_fill', 'check_off', 'check_on', 'close', 'gm_banner', 'gm_close', 'gm_close_down', 'gm_divider', 'gm_fill', 'gm_gbtn',
  'gm_gbtn_hover', 'gm_gbtn_off', 'gm_knob', 'gm_mbtn', 'gm_mbtn_down', 'gm_mbtn_hover', 'gm_mbtn_off', 'gm_panel', 'gm_portrait',
  'gm_section', 'gm_switch_off', 'gm_switch_on', 'gm_track', 'ribbon', 'ribbon_long', 'ring', 'ring_round', 'row', 'row_sel',
  'scroll_thumb', 'scroll_track', 'slot', 'slot_bad', 'slot_gem', 'slot_q2', 'slot_q3', 'slot_q4', 'slot_q5', 'tab', 'tab_hover',
  'tab_on', 'tb', 'tb_attack', 'tb_attack_down', 'tb_down', 'tb_use', 'tb_use_down', 'win', 'win_gem', 'xp_fill', 'xp_track',
];
const PRELOAD_START = ['brightvale', 'scorchfield']; // the two starting zones
const PRELOAD_TIERS = 2; // the armour look tiers a starting hero finds (cloth1 to plate2)
// Painted on a canvas (decoded by drawing once) or shown in the page (decoded with img.decode()).
const PRELOAD_DOM = { ui: 1, icon: 1 };

// The kit sheets a hero wears (js/render/herokit.js), as their look shows them.
function heroKitIds(ch) {
  try {
    if (typeof lookForPlayer === 'function') { const L = lookForPlayer(ch); return L.kit ? Object.values(L.kit) : []; }
  } catch (e) { /* an odd save: by its gear below */ }
  const e = ch.equip || {}, lead = kitIdFor(e.chest) || kitIdFor(e.legs);
  return KIT_SLOTS.map((s) => kitIdFor(e[s], lead)).filter(Boolean);
}

// What the first minutes need, most needed first: [{ kind, path, ... }]. chars: the saved heroes,
// the one hero selection shows first leading (loadCharacters order). kind is what the loading screen's
// line names (BOOT_LINES in js/boot.js); id names a kit, key a sky, life a life sprite.
function preloadPlan(chars, opt) {
  opt = opt || {};
  const out = [], seen = new Set();
  const add = (kind, path, extra) => {
    if (!path || seen.has(path)) return;
    seen.add(path);
    out.push(Object.assign({ kind, path }, extra));
  };
  const bgPath = (sc) => {
    if (!sc) return null;
    if (sc.town) return PAINTED_TOWN[sc.town] ? 'assets/bg/town_' + sc.town + '.webp' : null;
    const k = sc.bg || sc.theme;
    return PAINTED_BG[k] ? 'assets/bg/' + k + '.webp' : null;
  };
  const anims = typeof MOB_ANIMS === 'undefined' ? {} : MOB_ANIMS;
  const creature = (id, kind) => {
    const s = (MOBS[id] && MOBS[id].sprite) || id;
    add(kind, 'assets/mobs/' + s + '.webp');
    for (const n of Object.keys(anims[s] || {})) add(kind, `assets/mobs/anim/${s}_${n}.webp`);
  };
  const kit = (id) => { if (id && KIT_DATA[id]) add('kit', 'assets/kits/' + id + '.webp', { id }); };
  // the paintings a screen's backdrop is built with (js/render/scenery.js): ledges, ropes, landmarks,
  // the scattered flowers and webs, painted doorways
  const bldPath = (id) => typeof BUILDING_ART === 'undefined' ? null : BUILDING_ART.includes(id) ? 'assets/buildings/' + id + '.webp' : PROP_ART.includes(id) ? 'assets/props/' + id + '.webp' : null;
  const scenery = (sc) => {
    if (typeof BUILDING_ART === 'undefined') return;
    const ids = [];
    if (typeof screenPlats === 'function') for (const p of screenPlats(sc)) ids.push(p.art);
    if (typeof screenRopes === 'function') for (const r of screenRopes(sc)) ids.push(r.art);
    for (const f of sc.feat || []) {
      for (const [id] of featureBuildings(f, sc) || []) ids.push(id);
      if (f === 'bridge') ids.push('bridge', 'bridge_rail');
      if (f === 'lava') ids.push('magma');
      if (f === 'canyon') ids.push('cliff');
    }
    if (typeof screenScatter === 'function') for (const [id] of screenScatter(sc)) ids.push(id);
    for (const o of sc.objects || []) {
      const d = o.art || { cave: 'cave', crypt: 'crypt', gate: 'gate', burrow: 'burrow', temple: 'ruins_temple' }[o.kind];
      if (o.t === 'door' && d) ids.push(d);
    }
    for (const id of ids) add('decor', bldPath(id));
  };
  // a screen: its backdrop and what it is built with, its creatures, townsfolk and decoration; deep, also the sky above it
  const screen = (sc, deep) => {
    if (!sc) return;
    add('bg', bgPath(sc));
    scenery(sc);
    const up = deep && typeof backdropUpKey === 'function' && backdropUpKey(sc);
    if (up) add('bg', 'assets/bg/' + up + '_up.webp', { key: up });
    for (const s of allSpawns(sc)) creature(s.mob, 'mob');
    for (const n of sc.npcs || []) creature('npc_' + n, 'npc');
    if (typeof screenDecor === 'function') {
      const d = screenDecor(sc);
      for (const it of d.back.concat(d.front)) add('decor', 'assets/props/dc_' + it.id + '.webp', { screen: sc.id });
      if (typeof DECOR_ANIM !== 'undefined') for (const it of d.back) for (const f of (DECOR_ANIM[it.id] || [[]])[0]) add('decor', 'assets/props/lf_' + f + '.webp', { life: f });
    }
    if (typeof lifeSprites === 'function' && typeof screenLife === 'function') for (const f of lifeSprites(screenLife(sc))) add('decor', 'assets/props/lf_' + f + '.webp', { life: f });
  };
  const near = (sc) => [sc.left, sc.right].concat((sc.objects || []).filter((o) => o.t === 'door').map((o) => o.to)).map((id) => SCREENS[id]).filter(Boolean);
  const heroes = (chars || []).slice(0, 6);
  // hero selection: the interface, the heroes' armour, the backdrop behind the first one and the dais
  if (opt.ui) for (const n of PRELOAD_UI) add('ui', 'assets/ui/' + n + '.webp');
  for (const ch of heroes) for (const id of heroKitIds(ch)) kit(id);
  const first = heroes[0], home = first && SCREENS[first.screen];
  if (home) add('bg', bgPath(home));
  else {
    add('bg', 'assets/bg/meadow.webp'); // hero creation stands on the meadow
    for (const cls of CLASS_ORDER) for (const id of heroKitIds({ race: 'human', cls, skin: '#e8b08c', hair: '#553322', body: 'm', equip: starterGear(cls) })) kit(id);
  }
  add('prop', 'assets/props/dais.webp');
  // where the first hero stands and the screens next door; with no hero, the two starting towns and the road out of them
  const deep = home ? [home].concat(near(home)) : PRELOAD_START.map((z) => SCREENS[ZONES[z].hub]).flatMap((h) => [h].concat(h.right ? [SCREENS[h.right]] : []));
  for (const sc of deep) screen(sc, true);
  // the spell effects of the classes on the roster (a new hero's class is not chosen yet: Preload.hero
  // decodes its effects in idle time once it steps into the world)
  if (typeof SPELL_FX_META !== 'undefined') {
    for (const cls of new Set(heroes.map((c) => c.cls))) for (const ab of (CLASSES[cls] && CLASSES[cls].abilities) || []) if (SPELL_FX_META[ab.id]) add('fx', 'assets/fx/' + ab.id + '.webp');
  }
  // the rest of the first hero's zone, then the starting zones
  const zones = (home ? [home.zone] : []).concat(PRELOAD_START);
  for (const z of zones) for (const id in SCREENS) if (SCREENS[id].zone === z) screen(SCREENS[id], false);
  // the armour a starting hero finds
  for (const k in KIT_POOL) { const m = /^[a-z]+(\d)$/.exec(k); if (m && +m[1] <= PRELOAD_TIERS) KIT_POOL[k].forEach(kit); }
  // the icons of what the heroes carry, and their classes' spells (the skill wheel)
  if (opt.icons) {
    for (const ch of heroes) for (const it of Object.values(ch.equip || {}).concat(ch.bags || [])) if (it && typeof itemIcon === 'function') { try { add('icon', itemIcon(it)); } catch (e) { /* an odd item */ } }
    for (const cls of new Set(heroes.map((c) => c.cls))) for (const ab of (CLASSES[cls] && CLASSES[cls].abilities) || []) if (typeof Icons !== 'undefined' && Icons.spell) add('icon', Icons.spell(ab.id));
  }
  return out;
}

const Preload = {
  items: [], stats: null, t0: 0, ctx: null, done: false, idle: [], warm: typeof WeakSet === 'function' ? new WeakSet() : null,

  // Before Render.init asks for the world's art: the plan, and the art only a screen or a hero would ask for.
  begin() {
    if (typeof document === 'undefined') return;
    this.t0 = performance.now();
    const packed = typeof ART_PACKS !== 'undefined';
    ART_Q.keep = true;
    ART_Q.max = location.protocol === 'file:' ? 12 : 8;
    let plan = [];
    try { plan = preloadPlan(loadCharacters(), { ui: !packed, icons: true }); } catch (e) { plan = []; }
    this.items = plan;
    const want = new Map(plan.map((it, i) => [it.path, i + 1]));
    // the buildings come right after the list: one that lands while a screen is up has the screen built
    // again (Render.init's onArt), which is no moment to spend once the world is running
    const bld = plan.length + 1;
    ART_Q.want = (p) => want.get(p) || (p.startsWith('assets/buildings/') ? bld : 0);
    artHurry(ART_Q.want);
    const asked = new Set();
    for (const it of plan) {
      if (it.kind === 'kit') HeroKit.get(it.id);
      else if (it.kind === 'ui' || it.kind === 'icon') { it.im = new Image(); it.im.src = it.path; }
      else if (it.key) { const im = new Image(); artSrc(im, it.path); BG_UP_PRE[it.key] = it.im = im; }
      else if (it.life) Life.ask(it.life);
      else if (it.screen && !asked.has(it.screen)) { asked.add(it.screen); Decor.load(SCREENS[it.screen]); }
    }
  },

  // The image an item is waiting on, once something has asked for it.
  img(it) { return it.im || (it.im = ART_IMG[it.path] || null); },

  // While the loading screen is up: decode what has come, most needed first, giving the page a breath
  // every few milliseconds so the bar moves; hand over when all of it is done or the time is up.
  run() {
    if (typeof document === 'undefined' || !this.t0) { if (typeof Boot !== 'undefined') Boot.done(); return; }
    const dm = typeof navigator !== 'undefined' && navigator.deviceMemory;
    const capMB = !dm ? PRELOAD_MB.mid : dm <= 2 ? PRELOAD_MB.low : dm <= 4 ? PRELOAD_MB.mid : PRELOAD_MB.high;
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    this.ctx = cv.getContext('2d');
    const S = this.stats = { items: this.items.length, warmed: 0, skipped: 0, failed: 0, mb: 0, capMB, ms: 0, timedOut: false, packsMB: 0 };
    const todo = this.items.slice();
    let lastF = -1, lastAt = performance.now(), spent = 0;
    const L = ART_LOAD;
    const frac = () => {
      let n = 0;
      for (const it of this.items) n += (it.done ? 0.5 : 0) + (it.ok || it.done ? 0.5 : 0);
      const f = this.items.length ? n / this.items.length : 1;
      return L.total ? 0.55 * Math.min(1, L.got / L.total) + 0.45 * f : f;
    };
    const step = () => {
      if (this.done) return;
      const t0 = performance.now();
      // what has finished loading is decoded, in the plan's order, until this slice's time is spent
      for (let i = 0; i < todo.length && performance.now() - t0 < 12; i++) {
        const it = todo[i], im = this.img(it);
        if (!im || !im.getAttribute('src') || !im.complete) continue;
        if (i > 0 && spent > capMB / 2) continue; // past half the budget, strictly in the plan's order
        it.ok = true; todo.splice(i--, 1);
        if (!im.naturalWidth) { it.done = true; S.failed++; continue; }
        const mb = (im.naturalWidth * im.naturalHeight * 4 * (it.kind === 'kit' ? 2 : 1)) / 1048576;
        if (spent + mb > capMB) { it.done = true; S.skipped++; continue; }
        spent += mb;
        this.decode(it, im);
        it.done = true; S.warmed++;
      }
      // items loaded and waiting count half; the line names the first kind still in hand
      const packsOn = L.files > L.done;
      const f = frac(), kind = packsOn ? 'packs' : todo.length ? todo[0].kind : 'done';
      if (typeof Boot !== 'undefined') Boot.set(f, kind === 'prop' ? 'decor' : kind === 'icon' ? 'icon' : kind);
      const now = performance.now();
      if (f > lastF + 1e-4) { lastF = f; lastAt = now; }
      const all = !todo.length && !packsOn;
      const late = now > PRELOAD_MAX_MS || now - lastAt > PRELOAD_STALL_MS; // counted from the page opening
      if (all || late) { S.timedOut = !all; S.mb = Math.round(spent); S.ms = Math.round(now - this.t0); S.packsMB = Math.round(L.got / 1048576); this.finish(todo, capMB - spent); return; }
      setTimeout(step, todo.length && todo.some((it) => { const im = this.img(it); return im && im.complete && im.getAttribute('src'); }) ? 0 : 24);
    };
    step();
  },

  // One painting decoded: drawn once onto a pixel (a canvas keeps it decoded for its next draw), or for
  // what the page shows (the interface, icons), decoded by the browser off the game's thread.
  decode(it, im) {
    if (PRELOAD_DOM[it.kind]) { if (im.decode) im.decode().catch(() => {}); return; }
    try { this.ctx.drawImage(im, 0, 0, 1, 1); if (this.warm) this.warm.add(im); } catch (e) { /* a broken image */ }
  },

  finish(todo, leftMB) {
    this.done = true;
    if (typeof Boot !== 'undefined') Boot.done();
    if (typeof window !== 'undefined') window.__bootDone = Math.round(performance.now());
    ART_Q.keep = false; ART_Q.want = null;
    ART_Q.max = PRELOAD_TRICKLE; // the rest of the world's art streams in a few files at a time
    for (const k in ART_IMG) delete ART_IMG[k];
    // what missed the loading screen is decoded in idle time, if it is small and the budget allows
    this.left = leftMB;
    for (const it of todo) if (it.im) this.idle.push(it);
    this.later();
  },

  // A hero steps into the world: their class's spell effects not decoded yet are, in idle time once the
  // first screen is up (the step in is no moment for it).
  hero(ch) {
    if (!this.done || typeof SPELL_FX_META === 'undefined' || !ch || !CLASSES[ch.cls]) return;
    for (const ab of CLASSES[ch.cls].abilities) {
      const im = SPELL_FX_META[ab.id] && FX_IMG[ab.id];
      if (im && !im._pre && !(this.warm && this.warm.has(im))) { im._pre = 1; this.idle.push({ kind: 'fx', path: ab.id, im }); }
    }
    setTimeout(() => this.later(), 1500);
  },

  later() {
    if (this.idleOn || !this.idle.length) return;
    this.idleOn = true;
    const ric = typeof requestIdleCallback === 'function' ? requestIdleCallback : (fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 200);
    // one painting a turn: a canvas decodes when it next draws, after this returns, so the time left
    // here does not show what a decode costs
    const work = (dl) => {
      let n = 0;
      while (this.idle.length && !n && dl.timeRemaining() > 6) {
        const it = this.idle[0], im = it.im;
        if (!im.complete || !im.getAttribute || !im.getAttribute('src')) { this.idle.push(this.idle.shift()); if (this.idle.every((x) => !x.im.complete)) break; continue; }
        this.idle.shift();
        const px = im.naturalWidth * im.naturalHeight, mb = (px * 4) / 1048576;
        if (!px || px > PRELOAD_IDLE_PX || mb > this.left) continue;
        this.left -= mb;
        this.decode(it, im);
        n++;
      }
      if (this.idle.length) ric(work, { timeout: 4000 }); else this.idleOn = false;
    };
    ric(work, { timeout: 4000 });
  },
};
