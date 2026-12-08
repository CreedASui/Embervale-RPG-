'use strict';
// The opening story, shown once to a new hero before the welcome window: the game's own
// painted backdrops drift by while a few lines are written over them. Tap or press a key
// to move on; Skip (or Esc) ends it.
function storyScenes(p) {
  const F = FACTIONS[RACES[p.race].faction], pact = F.short === 'Pact', fac = F.name.replace(/^The /, 'the ');
  const home = pact ? ['town', 'tents'] : ['town', 'abbey'];
  return [
    [home, `Embervale was a quiet land once. In ${F.home}, ${fac} kept the roads safe and the hearths warm.`],
    [['bg', 'graveyard'], 'Then the wolves grew bold. In the Greywood the dead climbed out of their graves, and strangers began paying bandits in black coin.'],
    [['bg', 'swamp'], 'From the reefs of the Saltmarsh to the witch-lights of the Duskfen, every trail of that coin leads the same way: north.'],
    [['bg', 'citadel'], 'There, in a citadel of black glass beneath the Frostspire, Malgrath the Undying is waking.'],
    [['bg', 'sky'], 'And far above the clouds, something older still is watching the stars go out, one by one.'],
    [home, `You are ${p.name}, ${RACES[p.race].name} ${CLASSES[p.cls].name} of ${fac}. Nobody has heard of you yet. That changes today.`],
  ];
}

// The coach's tips (UI.coach): one line each, shown the first time its moment comes, one at a time, for
// COACH_LIFE ms of play, at most COACH_MAX kinds in all. `at` names the HUD piece that glows while it shows
// (UI.anchorEl); `now` marks one that cannot wait its turn; `win` the window that, once open, ends it.
// Keys follow the key bindings.
const COACH_LIFE = 5000, COACH_MAX = 8;
const keyOr = (a, d) => (typeof Keys !== 'undefined' && Keys.first(a)) || d;
// every key bound to an action: "W or ↑"
const keysOr = (a, d) => (typeof Keys !== 'undefined' && (Keys.binds[a] || []).filter(Boolean).map((k) => Keys.label(k)).join(' or ')) || d;
const COACH = {
  quest: { text: 'Your quest is tracked at the left: its line points the way', at: 'tracker' },
  mark: { text: 'Creatures marked ◆ are the ones your quests need' },
  gear: { touch: 'Better gear: open Bags, tap it, then Equip', desk: () => `Better gear: open Bags (${keyOr('bags', 'B')}) and right-click it to wear it`, at: 'bags', win: 'bags' },
  potion: { touch: 'Low health: tap the potion button', desk: () => `Low health: press ${keyOr('hp', '7')} for a potion`, at: 'pot:hp', now: true },
  rope: { touch: 'Hold the stick up at a rope to climb', desk: () => `Hold ${keysOr('up', 'W')} at a rope to climb`, at: 'stick' },
};
function coachText(id, touch) {
  const c = COACH[id];
  const t = touch ? c.touch || c.text : c.desk || c.text;
  return typeof t === 'function' ? t() : t;
}

Object.assign(UI, {
  // A coach tip, the first time its moment comes for this hero (coachDue): queued behind the one showing,
  // or (one that cannot wait) shown at once, the one it cuts short coming back after it if it had only
  // just begun. Each waits out the pause, the story and the welcome.
  coach(id) {
    const p = Game.player, tip = COACH[id];
    if (!p || !tip || !coachDue(p.ch, id)) return false;
    const q = this._coachQ || (this._coachQ = []), c = this._coach;
    if ((c && c.id === id) || q.some((x) => x.id === id && x.ch === p.ch)) return false;
    if (!tip.now) { q.push({ id, ch: p.ch }); return true; }
    q.unshift({ id, ch: p.ch });
    if (c) { if (COACH_LIFE - c.left < 2000) q.splice(1, 0, { id: c.id, ch: c.ch }); this.coachEnd(); }
    this.coachNext();
    return true;
  },
  // A tip waits, and one showing steps aside with its time held, while something else has the eye: the
  // pause, the story, the level-up moment, a map's ribbon, or any window (they stand over the pill).
  coachHeld() {
    if (Game.paused || this.storyOn) return true;
    const until = Math.max(this.bannerLockT || 0, this.bannerUntil || 0);
    if (until && performance.now() < until) return true;
    for (const k in this.wins) if (this.wins[k]) return true;
    return false;
  },
  // The next tip waiting for this hero, once nothing holds it (counted down in updateHUD: coachTick).
  coachNext() {
    const p = Game.player, q = this._coachQ, el = this.hud && $('#coach', this.hud);
    if (this._coach || !q || !q.length || !p || !el || this.coachHeld()) return;
    let n;
    while ((n = q.shift()) && n.ch !== p.ch); // tips left over from another hero are dropped
    if (!n) return;
    coachMark(p.ch, n.id);
    el.textContent = coachText(n.id, Input.touch);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    this._coach = { id: n.id, ch: n.ch, left: COACH_LIFE, at: COACH[n.id].at, el: null, held: false };
    this.coachGlow();
    this.fitToasts(); // the notices end above the pill
  },
  coachTick(dt) {
    const c = this._coach;
    if (!c) { if (this._coachQ && this._coachQ.length) this.coachNext(); return; }
    const held = this.coachHeld();
    if (held !== c.held) { // it steps aside (and its glow goes) while held, and comes back after
      c.held = held;
      const el = this.hud && $('#coach', this.hud);
      if (el) el.classList.toggle('held', held);
      if (held) { if (c.el) c.el.classList.remove('coached'); c.el = null; } else { this.coachGlow(); this.fitToasts(); }
    }
    if (!held && (c.left -= dt * 1000) <= 0) this.coachEnd();
  },
  // the HUD piece the tip is about glows while it shows (found again if it was drawn anew)
  coachGlow() {
    const c = this._coach;
    if (!c || !c.at || c.held) return;
    const a = this.anchorEl(c.at);
    if (a === c.el) return;
    if (c.el) c.el.classList.remove('coached');
    c.el = a;
    if (a) a.classList.add('coached');
  },
  coachEnd() {
    const c = this._coach, el = this.hud && $('#coach', this.hud);
    this._coach = null;
    if (c && c.el) c.el.classList.remove('coached');
    if (el) el.classList.remove('show', 'held');
  },

  story(p, done) {
    const scenes = storyScenes(p).filter(([[k, id]]) => (k === 'town' ? TOWN_IMAGES : BG_IMAGES)[id]);
    if (!scenes.length) return done();
    const el = h('<div class="story"><div class="st-img"></div><div class="st-img"></div><div class="st-shade"></div><div class="st-bar top"></div><div class="st-bar bot"></div><div class="st-text"></div><div class="st-hint"></div><button class="btn sm st-skip">Skip ▸▸</button></div>');
    const imgs = el.querySelectorAll('.st-img'), text = $('.st-text', el), hint = $('.st-hint', el);
    let i = -1, shown = 0, line = '', timer = null, hold = null, over = false;
    const end = () => {
      if (over) return; over = true;
      clearInterval(timer); clearTimeout(hold); Input.capture = null;
      el.classList.add('out'); setTimeout(() => el.remove(), 600);
      this.storyOn = false; this.syncPause(); // the welcome window that follows holds the world again
      done();
    };
    const keys = () => { Input.capture = (k) => { if (over) return; if (k === 'Escape') end(); else { step(); keys(); } }; };
    const typed = () => { clearInterval(timer); timer = null; shown = line.length; text.textContent = line; hint.textContent = Input.touch ? 'Tap to continue' : 'Click or press a key'; hold = setTimeout(next, 4200); };
    const next = () => {
      clearTimeout(hold);
      if (++i >= scenes.length) return end();
      const [[k, id], t] = scenes[i], im = (k === 'town' ? TOWN_IMAGES : BG_IMAGES)[id], layer = imgs[i % 2];
      layer.style.backgroundImage = `url(${im.src})`;
      layer.className = 'st-img on ' + (i % 2 ? 'pan-l' : 'pan-r');
      imgs[(i + 1) % 2].classList.remove('on');
      line = t; shown = 0; text.textContent = ''; hint.textContent = '';
      timer = setInterval(() => { shown++; text.textContent = line.slice(0, shown); if (shown >= line.length) typed(); }, 34);
    };
    // a tap first finishes the line being written, then turns the page
    const step = () => { if (over) return; if (timer) typed(); else next(); };
    el.onclick = (e) => { if (e.target.closest('.st-skip')) end(); else step(); };
    this.root.appendChild(el);
    this.storyOn = true; this.syncPause(); // the world waits while the story is told
    keys(); next();
  },
});
