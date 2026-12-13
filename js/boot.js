'use strict';
// The loading screen (index.html #boot): the painting of the valley, the title as hero selection wears
// it, a bar for the work done, a line for what is being done and a tip that changes every few seconds.
// This file runs before any other script (the single-page build inlines it right after the markup, so it
// runs before the page's big script has even arrived): it fits the screen, picks a tip and starts the
// turn of the tips. js/preload.js does the work and calls Boot.set as it goes and Boot.done at the end.
// Reduce Motion (the comfort setting, or the device's own) stills the bar's glide, the gem's glow and the
// tips' fade, and the hand-over is a quicker fade.

// Short, true things about the game, one at a time under the bar.
const BOOT_TIPS = [
  'A quick jump clears a slam, a charge or a shockwave rolling along the floor.',
  'Hold Up at a rope, vine or chain to climb to the ledge above.',
  'Out of a fight, jump at the foot of a rope and your hero climbs on by itself.',
  'A red circle, lane or ring on the ground marks a big attack: step out of it.',
  'An orange cast bar can be interrupted. A grey one cannot, so move.',
  'Stuns, roots and critical blows wear down a boss\'s gold guard. A broken guard staggers it.',
  'A yellow name fights only if struck. A red name attacks on sight.',
  'Ore and herbs grow on the ledges too, and a node gives one to three materials.',
  'Step onto another ledge or climb away and a creature gives up the chase. Bosses never do.',
  'Strike a Glint Goblin and it runs. Catch it within half a minute for a fat purse.',
  'Stable masters fly you between the towns you have discovered.',
  'Bounty Wardens post daily hunts for double experience, new at midnight and at noon.',
  'At level 30 the Rift opens west of Skyhaven: three rooms, an echoed boss and a clock.',
  'At level 30 experience fills Legend ranks, shared by all your heroes.',
  'Facial hair comes in twelve styles at creation, from stubble to a forked beard.',
  'Every hero keeps two talent builds, each with its own skill wheel. Swap outside a fight.',
  'A tap a moment before a cooldown ends is kept, and fires as soon as it can.',
  'The bank in every town is shared: gear and gold pass between your heroes.',
  'An upgrade on the ground carries a green arrow.',
  'Alchemists brew elixirs that raise one main stat for an hour of play.',
  'Gathering and crafting give experience too.',
  'Signposted side roads lead to extra maps with their own creatures and quests.',
  'When you fall, the death window shows what hit you, with a hint for next time.',
];
// What the bar is working on, by the kind of art (js/preload.js names the kind).
const BOOT_LINES = {
  packs: 'Unpacking the world...', ui: 'Gilding the frames...', bg: 'Painting the skies...', mob: 'Waking the wildlife...',
  npc: 'Rousing the townsfolk...', kit: 'Polishing the armour...', fx: 'Brewing the spells...', decor: 'Planting the hedgerows...',
  icon: 'Sorting the satchels...', done: 'Lighting the way...',
};
const BOOT_TIP_MS = 6500;
// Never a loading screen for good: past this, or on a script error while it is up, it hands over to
// whatever is underneath (js/preload.js hands over itself well before, PRELOAD_MAX_MS).
const BOOT_MAX_MS = 30000;

const Boot = {
  el: null, fill: null, knob: null, line: null, tip: null, f: 0, tipAt: 0, timer: 0, calm: false, doneAt: null, onFit: null, onErr: null,
  init() {
    const el = this.el = document.getElementById('boot');
    if (!el) return;
    let s = {};
    try { s = JSON.parse(localStorage.getItem('embervale.settings') || '{}') || {}; } catch (e) { /* no storage */ }
    this.calm = !!s.calm || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    el.classList.toggle('calm', this.calm);
    this.fill = el.querySelector('.boot-fill'); this.knob = el.querySelector('.boot-knob');
    this.line = el.querySelector('.boot-line'); this.tip = el.querySelector('.boot-tip-t');
    const art = el.querySelector('.boot-art');
    if (art) { const on = () => art.classList.add('on'); if (art.complete && art.naturalWidth) on(); else art.addEventListener('load', on); }
    // until the first work is counted (in the single-page build, while the page's own script is still
    // arriving) a light runs along the empty bar
    el.classList.add('wait');
    this.fit();
    window.addEventListener('resize', this.onFit = () => this.fit());
    this.tipAt = Math.floor(Math.random() * BOOT_TIPS.length);
    this.tip.textContent = BOOT_TIPS[this.tipAt];
    this.timer = setInterval(() => this.nextTip(), BOOT_TIP_MS);
    setTimeout(() => this.done(), BOOT_MAX_MS);
    this.onErr = () => setTimeout(() => this.done(), 1000);
    window.addEventListener('error', this.onErr);
    window.addEventListener('unhandledrejection', this.onErr);
  },
  // The box the title sits in is the game's stage, scaled as Render.resize scales it for the menus,
  // so the title stays exactly where hero selection draws it when the screen hands over.
  fit() {
    if (!this.el) return;
    const s = Math.min(window.innerWidth / 960, window.innerHeight / 540);
    this.el.style.setProperty('--bs', String(s));
  },
  nextTip() {
    if (!this.el) return;
    this.tipAt = (this.tipAt + 1) % BOOT_TIPS.length;
    const t = this.tip, txt = BOOT_TIPS[this.tipAt];
    if (this.calm) { t.textContent = txt; return; }
    t.classList.add('swap');
    setTimeout(() => { t.textContent = txt; t.classList.remove('swap'); }, 260);
  },
  // f: the share of the work done (0..1, never back); kind: what is being worked on (BOOT_LINES)
  set(f, kind) {
    if (!this.el) return;
    if (f > this.f) {
      if (!this.f) this.el.classList.remove('wait');
      this.f = Math.min(1, f);
      const pc = (this.f * 100).toFixed(1) + '%';
      this.fill.style.width = `calc((100% - 6px) * ${this.f.toFixed(4)})`;
      this.knob.style.left = `calc(3px + (100% - 6px) * ${this.f.toFixed(4)})`;
      this.el.setAttribute('aria-valuenow', String(Math.round(this.f * 100)));
      this.el.dataset.pc = pc;
    }
    if (kind && BOOT_LINES[kind] && this.line.textContent !== BOOT_LINES[kind]) this.line.textContent = BOOT_LINES[kind];
  },
  // The hand-over: a short fade to what waits underneath (hero selection, or the world after a live update).
  done() {
    const el = this.el;
    if (!el || this.doneAt != null) return;
    this.set(1, 'done');
    this.doneAt = Math.round(performance.now());
    clearInterval(this.timer);
    window.removeEventListener('resize', this.onFit);
    window.removeEventListener('error', this.onErr);
    window.removeEventListener('unhandledrejection', this.onErr);
    el.classList.add('out');
    // the art packs the loading screen did not wait for (js/util.js), if it hands over without js/preload.js
    if (typeof artLateGo === 'function') artLateGo();
    setTimeout(() => { el.remove(); this.el = null; }, this.calm ? 260 : 560);
  },
};
if (typeof document !== 'undefined') Boot.init();
