'use strict';
// DOM interface: title and character creation, HUD, windows, NPC dialogs,
// vendor, travel, tooltips and touch controls.

const $ = (sel, root) => (root || document).querySelector(sel);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

// Loot flying into the bags: the kinds that fly (any quest reward but materials and junk does too),
// how many at once, the icon's size, the height of its arc, the flight's and the button's bump's ms.
const FLY = { kinds: ['equip', 'bag', 'gem', 'setting', 'recipe'], max: 4, size: 30, arc: 110, ms: 450, bump: 180 };
// Notices (UI.toast): the tier of each kind (others are 1), how long each tier stays (ms) before its
// 0.8 s fade, and how many show at once.
const TOAST = { tier: { level: 3, legendary: 3, epic: 3, gold: 2, rare: 2, gleam: 2, ach: 2, info: 1, quest: 1 }, life: { 1: 2000, 2: 3000, 3: 4200 }, fade: 800, max: 3 };
// A HUD button fades when the hero or the target covers more than this share of it (UI.updateOcclusion).
const OCCLUDE = 0.25;
// How much of rectangle `r` ({ x1, y1, x2, y2 }) the box x1..x2, y1..y2 covers, in square pixels.
function overlapArea(r, x1, y1, x2, y2) { return Math.max(0, Math.min(r.x2, x2) - Math.max(r.x1, x1)) * Math.max(0, Math.min(r.y2, y2) - Math.max(r.y1, y1)); }
// How tall a creature or the hero stands as drawn.
function unitTall(u) { return typeof unitHeight === 'function' ? unitHeight(u) : u.h; }
// How long the level-up moment shows (ms; style.css #moment.show runs as long).
const LEVEL_MOMENT = 3800;
// The parchment ribbons a name is written on (zone, map and level banners): each painting's size, how
// much of its width the flat paper leaves for words (room) and how far down the paper's middle is (cy),
// below the gem that hangs over its top edge. A name takes the short ribbon while it fits there, else the
// long one, scaled whole to the name's size (never stretched), the name a little smaller if it must be.
const RIBBONS = [
  { cls: 'rb-s', w: 342, h: 110, room: 0.70, cy: 0.6 },
  { cls: 'rb-l', w: 880, h: 226, room: 0.72, cy: 0.595 },
];
// el: the ribbon (its text in one span); font: the name's size in stage px; the ribbon stands 3.1 times as
// tall. A name too long for the long ribbon at that size gets a bigger long ribbon (up to RIBBON_GROW times
// as big, and never wider than RIBBON_MAXW of the stage) before the name is made smaller.
const RIBBON_GROW = 1.3, RIBBON_MAXW = 0.6;
function fitRibbon(el, font) {
  const sp = el && el.firstElementChild;
  if (!sp) return;
  el.classList.remove('rb-s', 'rb-l');
  el.style.fontSize = font + 'px';
  const tw = sp.offsetWidth;
  let H = Math.round(font * 3.1);
  const rb = RIBBONS.find((r) => tw <= r.room * H * r.w / r.h) || RIBBONS[RIBBONS.length - 1];
  let W = Math.round(H * rb.w / rb.h), room = rb.room * W;
  if (tw > room) {
    const stw = (el.offsetParent && el.offsetParent.clientWidth) || 915;
    const g = Math.max(1, Math.min(tw / room, RIBBON_GROW, RIBBON_MAXW * stw / W));
    H = Math.round(H * g); W = Math.round(H * rb.w / rb.h); room = rb.room * W;
  }
  el.classList.add(rb.cls);
  if (tw > room) el.style.fontSize = (font * room / tw).toFixed(1) + 'px';
  el.style.width = W + 'px'; el.style.height = H + 'px';
  el.style.paddingTop = Math.round((2 * rb.cy - 1) * H) + 'px'; // the paper's middle, not the box's
}
// A name on a plate of fixed width (el, its text in one span), a little smaller if it is too long to fit.
function fitLine(el, pad) {
  const sp = el && el.firstElementChild;
  if (!sp) return;
  el.style.fontSize = '';
  const room = el.clientWidth - (pad || 0), tw = sp.offsetWidth;
  if (tw > room && room > 0) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * room / tw).toFixed(1) + 'px';
}
// Refusals (UI.error): the same message again within `same` ms only ticks; the buzzer at most once per `buzz` ms.
const ERR = { same: 1500, buzz: 1500 };
// How a refusal sounds, from what came before (st: the last message, when, and the last buzzer):
// 'again' the same one mashed (its words stay, a tick), 'tick' a new one too soon after the buzzer, 'buzz'.
function errorCue(st, msg, now) {
  const again = msg === st.msg && now - st.at < ERR.same;
  st.msg = msg; st.at = now;
  if (again) return 'again';
  if (now - st.buzz < ERR.buzz) return 'tick';
  st.buzz = now;
  return 'buzz';
}
// A cooldown just over: an ability whose full cooldown is `ring` s or more pings a gold ring from its
// button for `ms`; one of `bell` s or more rings a soft bell too.
const READY = { ring: 4, bell: 15, ms: 400 };
// What a wheel button does as its own cooldown goes from `before` to `now` seconds left (of `full`):
// 0 nothing, 1 the ring, 2 the ring and the bell.
function readyPing(before, now, full) { return before > 0 && now <= 0 ? (full >= READY.bell ? 2 : full >= READY.ring ? 1 : 0) : 0; }
// The stats a level raised, in words: "+3 Strength, +2 Stamina".
function statGainText(g) { return ['str', 'agi', 'sta', 'int', 'spi'].filter((k) => g && g[k] > 0).map((k) => `+${g[k]} ${STAT_NAMES[k]}`).join(', '); }
// Levels gained in one run (from one grant of experience) told as one: the last level, the stats and
// health summed, the training (each ability once) and the new quests added up.
function mergeDing(d, lvl, gains, info) {
  d = d || { to: lvl, gains: {}, hp: 0, training: [], quests: 0, swift: false };
  d.to = Math.max(d.to, lvl);
  if (gains && typeof gains === 'object') for (const k in gains) d.gains[k] = (d.gains[k] || 0) + gains[k];
  if (info) {
    d.hp += info.hp || 0;
    for (const t of info.training || []) if (!d.training.includes(t)) d.training.push(t);
    d.quests += info.quests || 0;
    d.swift = d.swift || !!info.swift;
  }
  return d;
}
// Where a new notice of `tier` goes among those showing (their tiers, oldest first): null when there is
// room, the index of the one that gives way (the oldest of the lowest tier), or -1 when the new one is
// lower than all of them and is not shown.
function toastRoom(tiers, tier) {
  if (tiers.length < TOAST.max) return null;
  const low = Math.min(...tiers);
  return tier < low ? -1 : tiers.indexOf(low);
}
// Which notices give way so that the list ({ tier, h, fade }, oldest first, drawn from `top`, `gap`
// apart) ends above `floor`: any already fading first, then the oldest of the lowest tier, as for
// toastRoom. Indices into the list as given, in the order they go.
function toastsFit(list, top, floor, gap) {
  const keep = list.map((t, i) => i), out = [];
  const bottom = () => keep.reduce((y, i, n) => y + (n ? gap : 0) + list[i].h, top);
  while (keep.length && bottom() > floor) {
    let at = keep.findIndex((i) => list[i].fade);
    if (at < 0) { at = 0; for (let n = 1; n < keep.length; n++) if (list[keep[n]].tier < list[keep[at]].tier) at = n; }
    out.push(keep.splice(at, 1)[0]);
  }
  return out;
}
// The windows a person talks through (a giver, a merchant, a trainer, a stable): the level-up moment
// keeps clear of their buttons (UI.showDing), and the pause menu leaves them open beneath it.
const DIALOGS = ['npc', 'vendor', 'stable', 'train', 'qm'];
// What the pause menu leaves open beneath it: the dialogs, what goes with them (the bank chest, a
// gem's setting, the Rift's gate), and death and victory.
const MENU_KEEPS = [...DIALOGS, 'bank', 'socket', 'rift', 'death', 'victory'];
// The comfort switches under the sound settings: the Settings key, the label, whether the row is
// offered here (show) and what follows a change (then). Vibration shows where something can vibrate (the
// app, or a touch browser that can), Large Controls on a touch screen.
const COMFORT_ROWS = [
  { k: 'shake', label: 'Screen Shake' },
  { k: 'calm', label: 'Reduce Motion', then: () => UI.applyComfort() },
  { k: 'lessFx', label: 'Fewer Effects' },
  { k: 'haptics', label: 'Vibration', show: () => IS_APP || (Input.touch && typeof navigator !== 'undefined' && !!navigator.vibrate), then: () => { if (Settings.haptics) haptic('confirm'); } },
  { k: 'bigCtl', label: 'Large Controls', show: () => Input.touch, then: () => Render.resize() },
];
const UI = {
  root: null, wins: {}, isDirty: true, preview: null, sel: null, npc: null, detail: null, choice: null,
  errT: 0, logLines: [], createState: null,

  init() {
    this.root = document.getElementById('ui');
    this.root.innerHTML = '';
    this.tip = h('<div id="tooltip" class="tooltip hidden"></div>');
    document.getElementById('stage').appendChild(this.tip);
    this.root.addEventListener('mouseover', (e) => this.onHover(e));
    this.root.addEventListener('mouseout', (e) => { if (!Input.touch && e.target.closest('[data-tip]')) this.hideTip(); });
    this.applyComfort();
    this.showTitle();
  },

  dirty() { this.isDirty = true; },
  blocking() { return !!(this.wins.npc || this.wins.vendor || this.wins.stable || this.wins.menu || this.wins.death || this.wins.victory || this.wins.intro); },

  // ================================================================= title
  showTitle() {
    if (Render.canvas) Render.resize(); // back to the full 16:9 stage for menus
    this.clearScreens();
    const chars = loadCharacters();
    if (!chars.some((c) => c.id === this.sel)) this.sel = chars.length ? chars[0].id : null;
    this.stage = { x: 480, y: 398, s: 2.6, dais: 320 };
    const el = h(`<div class="screen" id="title">
      <div class="logo"><div class="logo-main">EMBERVALE</div><div class="logo-sub">LEGENDS</div></div>
      <div class="t-plate"><div class="t-name"></div><div class="t-sub"></div></div>
      <div class="panel charlist"><div class="ph">Your Heroes</div><div class="list"></div>
        <button class="gbtn gold" id="t-new">New Hero</button></div>
      <div class="panel title-actions">
        <div class="t-detail"></div>
        <div class="gm-set t-set" hidden>${this.settingsHTML()}</div>
        <div class="t-btns"><button class="gbtn" id="t-opt">Settings</button><button class="gbtn" id="t-del">Delete</button></div>
      </div>
      <button class="gbtn gold big" id="t-play">Enter World</button></div>`);
    this.root.appendChild(el);
    const list = $('.list', el);
    const where = (c) => (SCREENS[c.screen] ? ZONES[SCREENS[c.screen].zone].name : 'Unknown');
    const renderList = () => {
      const cs = loadCharacters();
      list.innerHTML = cs.length ? '' : '<div class="dim small pad">No heroes yet. Create one to begin your journey.</div>';
      for (const c of cs) {
        const row = h(`<div class="charrow ${c.id === this.sel ? 'sel' : ''}"><canvas class="cr-bust" width="96" height="96"></canvas><div class="cr-txt"><div class="cr-name" style="color:${CLASSES[c.cls].color}">${escapeHTML(heroFullName(c))}</div><div class="cr-sub">Level ${c.level} ${CLASSES[c.cls].name}</div><div class="cr-loc">${escapeHTML(where(c))}</div></div></div>`);
        this.drawBust($('.cr-bust', row), c, true);
        row.onclick = () => { if (this.sel === c.id) return; this.sel = c.id; SFX.play('click'); renderList(); };
        row.ondblclick = () => this.play();
        list.appendChild(row);
      }
      const c = cs.find((x) => x.id === this.sel);
      const was = this.preview && this.preview.id;
      this.preview = c ? { id: c.id, race: c.race, cls: c.cls, skin: c.skin, hair: c.hair, hairStyle: c.hairStyle, facialHair: c.facialHair, body: c.body, level: c.level, equip: c.equip, tmog: c.tmog, screen: c.screen } : null;
      if (c && was !== c.id) this.previewAt = Render.titleT || 0; // a flourish of light as the hero steps up
      $('#t-play', el).disabled = !c; $('#t-del', el).disabled = !c;
      $('.t-plate', el).style.visibility = c ? '' : 'hidden';
      if (!c) { $('.t-detail', el).innerHTML = `<div class="small dim">A side-scrolling fantasy RPG. ${RACE_ORDER.length} races, ${CLASS_ORDER.length} classes, ${ZONE_ORDER.length} zones, level 1-${LEVEL_CAP}.</div>`; return; }
      const C = CLASSES[c.cls], R = RACES[c.race], F = FACTIONS[R.faction];
      $('.t-name', el).textContent = c.name; $('.t-name', el).style.color = C.color;
      $('.t-sub', el).innerHTML = `Level ${c.level} ${R.name} ${C.name} <span class="t-dot">◆</span> ${escapeHTML(where(c))}`;
      const eq = Object.values(c.equip || {}).filter(Boolean), il = eq.length ? Math.round(eq.reduce((n, it) => n + (it.ilvl || 0), 0) / eq.length) : 0;
      const t = Math.floor(c.played || 0), played = t >= 3600 ? `${Math.floor(t / 3600)}h ${Math.floor((t % 3600) / 60)}m` : `${Math.floor(t / 60)}m`;
      const profs = Object.keys(c.prof || {}).filter((id) => PROFS[id]).map((id) => `<div class="t-prof"><span>${PROFS[id].name}</span><b>${c.prof[id]}</b></div>`).join('');
      $('.t-detail', el).innerHTML = `<div class="t-head">${classPortrait(c.cls)}<div><div class="t-cls" style="color:${C.color}">${C.name}</div><div class="small">${C.role}</div></div></div>
        <div class="t-fac" style="color:${F.color}">${F.name}</div>
        <div class="t-stats"><div><span>Level</span><b>${c.level}</b></div><div><span>Item level</span><b>${il}</b></div>
          <div><span>Quests done</span><b>${(c.done || []).length}</b></div><div><span>Foes slain</span><b>${c.kills || 0}</b></div>
          <div><span>Deaths</span><b>${c.deaths || 0}</b></div><div><span>Played</span><b>${played}</b></div></div>
        <div class="t-gold"><span>Purse</span><b>${fmtMoneyHTML(c.money || 0)}</b></div>
        <div class="t-gear">${SLOTS.map((sl) => { const it = c.equip && c.equip[sl]; return it ? `<div class="slot q${it.q}"><img src="${itemIcon(it)}"></div>` : '<div class="slot empty"></div>'; }).join('')}</div>
        ${profs ? `<div class="t-profs">${profs}</div>` : ''}`;
    };
    renderList();
    $('#t-new', el).onclick = () => { SFX.play('click'); this.showCreate(); };
    $('#t-play', el).onclick = () => this.play();
    $('#t-opt', el).onclick = () => { SFX.play('click'); const on = $('.t-set', el).hidden; $('.t-set', el).hidden = !on; $('.t-detail', el).hidden = on; $('#t-opt', el).textContent = on ? 'Back' : 'Settings'; };
    $('#t-del', el).onclick = () => {
      const c = loadCharacters().find((x) => x.id === this.sel);
      if (!c) return;
      this.confirm(`Delete ${c.name}, level ${c.level} ${CLASSES[c.cls].name}? This cannot be undone.`, () => { deleteCharacter(c.id); const cs = loadCharacters(); this.sel = cs.length ? cs[0].id : null; renderList(); });
    };
    this.bindSettings(el);
    this.onEnter = () => this.play();
    if (!loadCharacters().length) this.showCreate();
  },

  // into the world with the chosen hero (or ch, a hero the store would not take)
  play(ch) {
    const c = ch || loadCharacters().find((x) => x.id === this.sel);
    if (!c) return;
    SFX.unlock(); SFX.play('questaccept');
    this.clearScreens();
    this.preview = null;
    if (typeof Preload !== 'undefined') Preload.hero(c); // their spell effects are decoded in idle time
    Game.start(c);
    if (ch) Game.lastSaveAt = 0; // a hero handed in here never reached the store (createChar's 'Play anyway')
  },

  clearScreens() { this.root.querySelectorAll('.screen').forEach((e) => e.remove()); this.onEnter = null; },

  confirm(msg, yes) {
    const el = h(`<div class="modal-bg"><div class="panel modal"><div class="pad">${escapeHTML(msg)}</div><div class="row"><button class="btn gold" id="cf-y">Yes</button><button class="btn" id="cf-n">Cancel</button></div></div></div>`);
    this.root.appendChild(el);
    $('#cf-y', el).onclick = () => { el.remove(); yes(); };
    $('#cf-n', el).onclick = () => el.remove();
  },

  // ================================================================= creation
  // Three columns, like hero selection: who (race and class) on the left, the hero on the dais in the
  // middle under a plate that says what they are, how they look on the right, each choice a row that
  // shows its value between its arrows; the name and Create at the bottom right, under the thumb.
  showCreate() {
    this.clearScreens();
    this.stage = { x: 480, y: 404, s: 3.35, dais: 258, fit: true };
    const st = this.createState = { race: 'human', cls: 'warrior', skin: 0, hair: 0, style: 0, facial: 0, body: 'm', name: '' };
    const palette = (k, label) => `<div class="cr-palette" data-palette="${k}"><span class="cr-lab">${label}</span><div></div></div>`;
    const row = (k, label) => `<div class="cr-row" data-k="${k}"><button class="btn cr-arr" data-d="-1" aria-label="Previous">‹</button><button class="cr-val" data-d="1"><span class="cr-lab">${label}</span><b></b></button><button class="btn cr-arr" data-d="1" aria-label="Next">›</button></div>`;
    const el = h(`<div class="screen" id="create">
      <div class="panel cr-left">
        <div class="cr-h">Race</div>
        <div class="cr-facs">${Object.keys(FACTIONS).map((f) => `<div style="color:${FACTIONS[f].color}">${FACTIONS[f].name.replace(/^The /, '')}</div>`).join('')}</div>
        <div class="grid races"></div>
        <div class="cr-h">Class</div>
        <div class="grid classes"></div>
      </div>
      <div class="cr-plate"><div class="cr-tname"></div><div class="cr-tsub"></div><div class="cr-about"></div></div>
      <div class="cr-modes"><button data-mode="idle" class="sel">Stand</button><button data-mode="run">Run</button><button data-mode="strike">Combat</button><button data-mode="face">Face</button></div>
      <div class="cr-lore"></div>
      <div class="panel cr-right">
        <div class="cr-h">Appearance</div>
        ${row('body', 'Body')}${palette('skin', 'Skin tone')}${palette('hair', 'Hair colour')}${row('style', 'Hairstyle')}${row('facial', 'Facial hair')}
        <div class="cr-tools"><button class="gbtn" id="cr-default">Reset look</button><button class="gbtn cr-rand" id="c-rand">Randomize</button></div>
        <div class="cr-status"></div>
        <input id="c-name" maxlength="14" placeholder="Name your hero" autocomplete="off" spellcheck="false">
        <div class="cr-btns"><button class="gbtn" id="c-back">Back</button><button class="gbtn gold" id="c-ok">Create hero</button></div>
      </div>
    </div>`);
    this.root.appendChild(el);
    const races = $('.races', el), classes = $('.classes', el);
    // the races in two columns, one per faction
    const fr = Object.keys(FACTIONS).map((f) => RACE_ORDER.filter((r) => RACES[r].faction === f));
    for (let i = 0; i < Math.max(...fr.map((x) => x.length)); i++) for (const col of fr) {
      const r = col[i];
      if (!r) { races.appendChild(h('<div></div>')); continue; }
      const b = h(`<button class="pick" data-r="${r}"><canvas width="96" height="96" class="ancestry"></canvas><span class="pk-name">${RACES[r].name}</span></button>`);
      b.onclick = () => {
        // horns and hair are different lists, and a minotaur has fewer facial styles: keep what still fits
        const keep = (list, i, to) => Math.max(0, to.findIndex(([k]) => k === list[i][0]));
        st.style = keep(stylesFor(st.race), st.style, stylesFor(r)); st.facial = keep(facialFor(st.race), st.facial, facialFor(r));
        st.race = r; st.skin = 0; st.hair = 0; SFX.play('click'); refresh();
      };
      races.appendChild(b);
    }
    for (const c of CLASS_ORDER) {
      const b = h(`<button class="pick" data-c="${c}">${classPortrait(c)}<img alt="" src="${Icons.cls(c)}"><span class="pk-name" style="color:${CLASSES[c].color}">${CLASSES[c].name}</span></button>`);
      b.onclick = () => { st.cls = c; SFX.play('click'); refresh(); };
      classes.appendChild(b);
    }
    const name = $('#c-name', el);
    name.oninput = () => { st.name = name.value; };
    // each appearance row steps its own list, both ways; the value itself steps forward
    // a facial style that looks just like the race's own ('Clean-shaven' on most faces, a dwarf man's
    // 'Full beard') is folded into 'default', so every step of the row changes the face
    const fhSame = (i) => { const k = facialFor(st.race)[i][0], f = st.body === 'f'; return k !== 'default' && facialHairOf(st.race, k, f) === facialHairOf(st.race, 'default', f); };
    const size = { body: () => BODIES.length, skin: () => RACES[st.race].skins.length, hair: () => RACES[st.race].hairs.length, style: () => stylesFor(st.race).length, facial: () => facialFor(st.race).length };
    for (const rw of el.querySelectorAll('.cr-row')) for (const b of rw.querySelectorAll('button')) b.onclick = () => {
      const k = rw.dataset.k, n = size[k](), d = +b.dataset.d;
      if (k === 'body') st.body = BODIES[(BODIES.findIndex(([x]) => x === st.body) + d + n) % n][0];
      else { st[k] = (st[k] + d + n) % n; if (k === 'facial' && fhSame(st.facial)) st.facial = (st.facial + d + n) % n; }
      SFX.play('click'); refresh();
    };
    $('#cr-default', el).onclick = () => { st.skin = st.hair = st.style = st.facial = 0; refresh(); };
    $('#c-rand', el).onclick = () => { Object.assign(st, randomCreate(Math.random)); name.value = st.name = randomName(st.race); SFX.play('click'); refresh(); };
    $('#c-back', el).onclick = () => { if (loadCharacters().length) this.showTitle(); };
    $('#c-back', el).disabled = !loadCharacters().length;
    $('#c-ok', el).onclick = () => this.createChar();
    this.onEnter = () => this.createChar();
    const val = (k, html) => { $(`.cr-row[data-k="${k}"] .cr-val b`, el).innerHTML = html; };
    for (const b of el.querySelectorAll('[data-mode]')) b.onclick = () => {
      this.stage.mode = b.dataset.mode;
      this.stage.start = Render.titleT || 0;
      for (const x of el.querySelectorAll('[data-mode]')) x.classList.toggle('sel', x === b);
      SFX.play('click');
    };
    const swatches = (k, colors) => {
      const box = $(`[data-palette="${k}"] div`, el);
      box.innerHTML = colors.map((c,i) => `<button style="background:${c}" aria-label="${k} ${i+1}" aria-pressed="${st[k] === i}"></button>`).join('');
      [...box.children].forEach((b,i) => b.onclick = () => { st[k] = i; SFX.play('click'); refresh(); });
    };
    const refresh = () => {
      races.querySelectorAll('.pick').forEach((b) => b.classList.toggle('sel', b.dataset.r === st.race));
      for (const icon of races.querySelectorAll('canvas.ancestry')) {
        const race = icon.parentElement.dataset.r, R = RACES[race];
        const look = lookForPlayer({race, cls:st.cls, body:st.body, skin:R.skins[0], hair:R.hairs[0], equip:{}});
        const g = icon.getContext('2d');
        g.clearRect(0,0,96,96);
        drawHeroHead(g, look, 46, 46, look.horns ? 27 : 33, {t:0});
      }
      classes.querySelectorAll('.pick').forEach((b) => b.classList.toggle('sel', b.dataset.c === st.cls));
      const R = RACES[st.race], C = CLASSES[st.cls], F = FACTIONS[R.faction];
      st.skin %= R.skins.length; st.hair %= R.hairs.length; st.style %= stylesFor(st.race).length; st.facial %= facialFor(st.race).length;
      if (fhSame(st.facial)) st.facial = 0;
      $('.cr-tname', el).textContent = `${R.name} ${C.name}`; $('.cr-tname', el).style.color = C.color;
      $('.cr-tsub', el).innerHTML = `${C.role} <span class="t-dot">◆</span> ${C.res === 'mana' ? 'Mana' : C.res === 'rage' ? 'Rage' : 'Energy'} <span class="t-dot">◆</span> ${cap(C.armorType)} armor<div class="cr-tfac"><span style="color:${tint(F.color, 0.25)}">${F.name}</span> <span class="t-dot">◆</span> starts in ${F.home}</div>`;
      // the race's gift in the card under the plate, what the class does on the ground under the dais
      $('.cr-lore', el).textContent = C.desc;
      // each of the race's traits on its own line, its name in bold
      const perk = R.perk.split(/\. (?=[A-Z][A-Za-z' ]+:)/).map((t, i, all) => `<div>${(i < all.length - 1 ? t + '.' : t).replace(/^([^:]+):/, '<b>$1:</b>')}</div>`).join('');
      $('.cr-about', el).innerHTML = `${perk}${heirEarned() ? `<div class="cr-heir">Heir's Boon: +${Math.round((HEIR_BOON - 1) * 100)}% experience until level ${LEVEL_CAP}</div>` : ''}`;
      val('body', st.body === 'f' ? 'Female' : 'Male');
      swatches('skin', R.skins); swatches('hair', R.hairs);
      $('.cr-row[data-k="style"] .cr-lab', el).textContent = st.race === 'minotaur' ? 'Horns' : 'Hairstyle';
      // the race's own facial hair is named for what it shows
      const fl = facialFor(st.race), fh = st.facial ? fl[st.facial][0] : facialHairOf(st.race, 'default', st.body === 'f') || 'none';
      val('style', stylesFor(st.race)[st.style][1]); val('facial', fl.find(([x]) => x === fh)[1]);
      $('.cr-status', el).textContent = 'Choose Face for a closer look';
      this.preview = { race: st.race, cls: st.cls, skin: R.skins[st.skin], hair: R.hairs[st.hair], hairStyle: stylesFor(st.race)[st.style][0], facialHair: facialFor(st.race)[st.facial][0], body: st.body, level: 1, equip: starterGear(st.cls), screen: F.start };
    };
    refresh();
    // A WebView can report dimensions before the atlas has decoded.
    for (const sheet of [faceSheet,locksSheet,beardSheet]) {
      if (sheet && !sheet.complete) sheet.addEventListener('load', () => {
        if (el.isConnected && this.createState === st) refresh();
      }, {once:true});
    }
    setTimeout(() => { try { if (!Input.touch) name.focus(); } catch (e) { /* ignore */ } }, 50);
  },

  createChar() {
    const st = this.createState;
    let n = (st.name || '').trim().replace(/[^A-Za-zÀ-ÿ' -]/g, '');
    if (n.length < 2) { this.flashInput(); return; }
    n = n.charAt(0).toUpperCase() + n.slice(1);
    const R = RACES[st.race];
    const ch = newCharacter(n, st.race, st.cls, R.skins[st.skin], R.hairs[st.hair], stylesFor(st.race)[st.style][0], st.body, facialFor(st.race)[st.facial][0]);
    if (!storeCharacter(ch)) {
      // this browser keeps nothing (storage full or blocked): say so before the hero is played
      SFX.play('error');
      this.confirm(`This browser is not keeping saved data (storage is full or blocked), so ${n} will be lost when the game closes. Play anyway?`, () => this.play(ch));
      return;
    }
    this.sel = ch.id;
    this.play();
  },

  flashInput() { const i = $('#c-name'); if (!i) return; i.classList.add('bad'); i.placeholder = 'Name needs 2+ letters'; setTimeout(() => i.classList.remove('bad'), 600); SFX.play('error'); },

  // The hero on show: a painted dais under a shaft of light, runes and embers in the
  // class colour, and a burst of light when another hero steps up.
  drawPreview(ctx, t) {
    const pv = this.preview;
    if (!pv) return;
    const st = this.stage || { x: 480, y: 400, s: 2.6, dais: 320 }, col = CLASSES[pv.cls].color;
    const fake = { race: pv.race, cls: pv.cls, skin: pv.skin, hair: pv.hair, hairStyle: pv.hairStyle, facialHair: pv.facialHair, body: pv.body, equip: pv.equip || {}, tmog: pv.tmog };
    const since = t - (this.previewAt == null ? -9 : this.previewAt), burst = since >= 0 && since < 0.7 ? 1 - since / 0.7 : 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.7), rx = st.dais * 0.5;
    ctx.save();
    ctx.translate(st.x, st.y);
    // the shaft of light from above
    ctx.globalCompositeOperation = 'lighter';
    let g = ctx.createLinearGradient(0, -st.y, 0, 10);
    g.addColorStop(0, rgba('#fff2d0', 0.02)); g.addColorStop(0.55, rgba('#fff2d0', 0.1 + 0.03 * pulse + 0.18 * burst)); g.addColorStop(1, rgba(col, 0.16 + 0.22 * burst));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-rx * 0.3, -st.y); ctx.lineTo(rx * 0.3, -st.y); ctx.lineTo(rx * 0.74, 8); ctx.lineTo(-rx * 0.74, 8); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    const img = typeof BLD !== 'undefined' && BLD.dais;
    if (img) { const dh = st.dais * img.naturalHeight / img.naturalWidth; ctx.drawImage(img, -rx, -dh * 0.22, st.dais, dh); }
    else ellipse(ctx, 0, 6, rx * 0.8, rx * 0.16, 'rgba(60,56,70,0.9)');
    // the runes on the dais wake in the hero's colour
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.scale(1, 0.24);
    g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx * 0.78);
    g.addColorStop(0, rgba(col, 0.2 + 0.14 * pulse + 0.4 * burst)); g.addColorStop(0.7, rgba(col, 0.1 + 0.08 * pulse + 0.25 * burst)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx * 0.78, 0, TAU); ctx.fill();
    if (burst) { ctx.strokeStyle = rgba('#fff6dc', burst * 0.8); ctx.lineWidth = 10 * burst + 2; ctx.beginPath(); ctx.arc(0, 0, rx * (0.2 + 0.75 * (1 - burst)), 0, TAU); ctx.stroke(); }
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    const L = lookForPlayer(fake), sc = st.fit ? st.s * Math.min(1.22, Math.sqrt(1 / (L.h || 1))) : st.s; // fit: the small races shown a little larger
    ellipse(ctx, 0, 1, 24 * sc, 4.2 * sc, 'rgba(0,0,0,0.4)');
    ctx.save();
    const run = st.mode === 'run', fight = st.mode === 'strike', face = st.mode === 'face';
    const elapsed = t - (st.start || 0), phase = (elapsed % 1.65) / 0.82;
    const magic = fight && CLASSES[pv.cls].start.weapon === 'staff';
    if (face) {
      const hp = heroHeadPos(L), zoom = (L.horns || FH_LONG[L.fhair] ? 44 : 53) / hp.r;
      ctx.beginPath(); ctx.arc(0, -120, 114, 0, TAU); ctx.clip();
      ctx.fillStyle = '#101927'; ctx.fillRect(-120,-240,240,240);
      ctx.translate(0,-146); ctx.scale(zoom,zoom); ctx.translate(-2,-hp.y);
    } else ctx.scale(sc, sc);
    drawHumanoid(ctx, L, { t, walk: elapsed * 8, moving: run, atk: fight && !magic && phase < 1 ? phase : -1,
      combo: Math.floor(elapsed / 1.65) % 3, cast: magic, aim: magic ? Math.sin(Math.PI * phase / 2) ** 2 : 0,
      castColor: col, ranged: pv.cls === 'hunter' });
    ctx.restore();
    if (face) { ctx.restore(); return; }
    // embers drift up around the hero
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const a = i * 12.9898, life = (((t * (0.09 + 0.07 * ((i * 7) % 5) / 4) + i * 0.137) % 1) + 1) % 1;
      const x = Math.sin(a) * rx * (0.82 - 0.25 * life) + Math.sin(t * 0.9 + a) * 7, y = 6 - life * st.y * 0.62;
      const al = Math.sin(Math.PI * life) * (0.55 + 0.35 * burst), r = 1.1 + ((i * 5) % 4) * 0.45;
      ctx.fillStyle = rgba(i % 3 ? col : '#ffe2a0', al * 0.3); ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#fff4d8', al); ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, TAU); ctx.fill();
    }
    ctx.restore();
  },

  // ================================================================= HUD
  enterWorld(p) {
    if (Render.canvas) Render.resize(); // the play stage fills wide screens
    this.clearScreens();
    this.root.querySelectorAll('.hud, .win, .touch').forEach((e) => e.remove());
    this.wins = {}; this.storyOn = false;
    this.logLines = [];
    const cls = CLASSES[p.cls];
    const hud = h(`<div class="hud">
      <div class="uframe" id="pf"><canvas class="portrait" width="64" height="64"></canvas><div class="uf-body"><div class="uf-name"><span class="nm"></span><span class="lv"></span></div>
        <div class="bar hp"><div class="fill"></div><span></span></div><div class="bar res ${p.resType}"><div class="fill"></div><span></span></div><div class="cps"></div></div></div>
      <div class="uframe target hidden" id="tf"><div class="taffix hidden"></div><div class="uf-body"><div class="uf-name"><span class="nm"></span><span class="lv"></span></div><div class="bar hp"><div class="fill"></div><span></span></div><div class="tguard hidden"><div class="fill"></div></div><div class="tcast hidden"><div class="fill"></div><span></span></div></div></div>
      <div class="buffs" id="pbuffs"></div><div class="buffs" id="tbuffs"></div>
      <div id="zone"><div class="zn"></div><div class="sn"></div><div class="strip"></div><div class="rep hidden"><div class="rt"></div><div class="pbar ch-bar"><div></div><span></span></div></div></div><div id="lstat" class="hidden"></div>
      <div id="menubar"></div>
      <div id="tracker"></div>
      <div id="log"></div>
      <div id="castbar" class="hidden"><div class="fill"></div><span></span></div>
      <div id="wheel"></div>
      <div id="xpbar"><div class="fill"></div><span></span></div>
      <div id="money"></div>
      <div id="errors"></div><div id="toasts"></div><div id="banner" class="hidden"></div><div id="moment" class="hidden"></div><div id="emotes"></div><div id="coach"></div>
    </div>`);
    this.root.appendChild(hud);
    this.hud = hud;
    // a new hero starts with no level-up waiting, the XP bar at its own level and the fades worked out afresh
    clearTimeout(this._dingT); this._ding = null; this._dingT = 0; this._dingWait = false; this.bannerLockT = 0; this.bannerUntil = 0; this._tfOn = false;
    this._xpLv = p.level; this._xpRoll = 0; this._bump = null; this.occ = null;
    this._coach = null; // a tip showing went with the old HUD; those waiting wait for their own hero (coachNext)
    // menu buttons
    const mb = $('#menubar', hud);
    for (const [k, label, key] of [['char', 'Character', 'C'], ['bags', 'Bags', 'B'], ['quests', 'Quests', 'L'], ['spells', 'Spells', 'P'], ['talents', 'Skill Tree', 'T'], ['crafts', 'Crafts', 'O'], ['chron', 'Deeds', 'Y'], ['map', 'Map', 'M'], ['menu', 'Menu', 'Esc']]) {
      const b = h(`<button class="mbtn" data-w="${k}" title="${label} (${key})"><img alt="" src="${Icons.getArt({char:'chest_plate5',bags:'bag10',quests:'ac_rep',spells:'ac_rift',talents:'ac_trial',crafts:'ac_prof',chron:'ac_boss',map:'ac_explore',menu:'ac_combat'}[k])}"><small>${label}</small></button>`);
      b.onclick = () => { SFX.play('click'); k === 'menu' ? this.escape() : this.toggle(k); };
      mb.appendChild(b);
    }
    // an arrow folds the row of menu buttons away
    const fold = h('<button class="mbtn mb-fold" title="Hide or show the menu buttons"></button>');
    const setFold = (shut) => { mb.classList.toggle('shut', shut); fold.textContent = shut ? '◂' : '▸'; };
    fold.onclick = () => { const shut = !mb.classList.contains('shut'); Store.set('embervale_menufold', shut); SFX.play('click'); setFold(shut); };
    mb.appendChild(fold); setFold(!!Store.get('embervale_menufold', false));
    // skill wheel, bottom right: a big attack button, the four abilities chosen
    // in the Spells window around it, and the potions. Buttons fire on press.
    const wheel = $('#wheel', hud);
    // a press is felt as a tap under the thumb, or as a refusal when it ends in an error (errN counts them)
    const press = (el, fn) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (Game.paused) return; SFX.unlock(); el.classList.add('on'); const n = this.errN; fn(); haptic(this.errN !== n ? 'reject' : 'tap'); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => el.classList.remove('on'));
    };
    const atk = h(`<div class="wh-btn wh-atk" data-act="attack" data-tip="attack"><img src="${Icons.attack(p)}"><span class="kb" data-kb="attack">R</span></div>`);
    press(atk, () => startAttack(Game.player));
    wheel.appendChild(atk);
    for (let i = 0; i < WHEEL_SLOTS; i++) {
      const b = h(`<div class="wh-btn wh-sk s${i}" data-slot="${i}"><img alt=""><div class="cdm"></div><span class="cdt"></span><span class="kb" data-kb="s${i + 1}">${i + 1}</span><span class="plus">+</span></div>`);
      press(b, () => { const id = Game.player.slots[i]; if (id) useAbility(Game.player, ABIL[id]); else this.openWin('spells'); });
      wheel.appendChild(b);
    }
    for (const [type, key] of [['hp', '7'], ['mp', '8']]) {
      if (type === 'mp' && p.resType !== 'mana') continue;
      const b = h(`<div class="wh-btn wh-pot ${type}" data-pot="${type}" data-tip="pot:${type}"><img src="${itemIcon(makePotion(type === 'hp' ? 'hp1' : 'mp1', 1))}"><div class="cdm"></div><span class="kb" data-kb="${type}">${key}</span><span class="cnt"></span></div>`);
      press(b, () => usePotion(Game.player, type));
      wheel.appendChild(b);
    }
    // the way home, beside the potions
    const tp = h(`<div class="wh-btn wh-tp${p.resType === 'mana' ? ' far-l' : ''}" data-tip="recall"><img src="${Icons.spell('portal')}"><div class="cdm"></div><span class="kb" data-kb="recall">9</span></div>`);
    press(tp, () => startRecall(Game.player));
    wheel.appendChild(tp);
    this.anglerWheel(wheel, press, p);
    this.refreshKeyLabels();
    this.renderWheel();
    this.buildTouch();
    this.drawPortrait(p);
    this.log(`Welcome to Embervale, ${escapeHTML(p.name)}.`, 'sys', true);
    if (p.ch.bagsMoved) {
      const n = p.ch.bagsMoved; delete p.ch.bagsMoved; Game.save();
      this.log(`Your old packs were retired: every character now starts with a 6-slot backpack. ${n} item${n > 1 ? 's' : ''} that no longer fit ${n > 1 ? 'were' : 'was'} moved to the bank chest, open it in any town.`, 'sys', true);
      setTimeout(() => this.toast(`${n} item${n > 1 ? 's' : ''} moved to the bank chest`, 'info'), 1800);
    }
    if (p.ch.eraNote) {
      delete p.ch.eraNote; Game.save();
      this.log(`Embervale has grown: the level cap is now ${LEVEL_CAP} and the old lands span levels 1 to 25, so ${p.name} is now level ${p.level}, the level of the zone you were in. New talent points and spell ranks are waiting.`, 'sys', true);
      setTimeout(() => this.toast(`You are now level ${p.level} · cap raised to ${LEVEL_CAP}`, 'info'), 1500);
    }
    if (p.ch.trainingIntro) {
      delete p.ch.trainingIntro; Game.save();
      this.log('Abilities are now taught by Class Trainers, found in every town. You keep everything you knew; new abilities and stronger ranks cost gold to learn. Your skill wheel holds four abilities: choose them in Spells (P).', 'sys', true);
      setTimeout(() => this.toast('New: Class Trainers and the skill wheel', 'info'), 1500);
    }
    if (p.ch.treeNote) {
      delete p.ch.treeNote; Game.save();
      this.log('Talents are now the Skill Tree: every skill has points to put in and two upgrades to choose from, and passives open tier by tier. You keep every ability you had; all your other points are given back, free, in both builds. Open the Skill Tree to spend them, or tap a ready-made build.', 'sys', true);
      setTimeout(() => this.toast('New: the Skill Tree · your points are back', 'info'), 1500);
    }
    this.talentsRefunded(1200);
    this.dirty();
  },
  // A talent build the trees no longer allow was given back (on loading, or on taking up a stored build).
  talentsRefunded(delay) {
    const p = Game.player;
    if (!p || !p.talentsWereReset) return;
    const why = p.talentResetWhy || 'the skill tree changed';
    delete p.talentsWereReset; delete p.talentResetWhy;
    this.log(`Your Skill Tree points were given back: ${why}. Open the Skill Tree and spend them again, or tap a ready-made build.`, 'sys', true);
    setTimeout(() => this.toast(`Skill Tree refunded: ${why}`, 'info'), delay);
  },

  buildTouch() {
    if (!Input.touch) return;
    this.root.classList.add('is-touch');
    // the buttons sit in a box the size of the wheel's, in the same corner, so Large Controls grows both alike
    const t = h(`<div class="touch">
      <div class="stick idle"><div class="knob"></div></div>
      <div class="tbtns"><div class="tb tj" data-k="jump">▲</div><div class="tb tint hidden" data-k="interact">E</div><div class="tb ttgt" data-k="target">◎</div></div>
    </div>`);
    this.root.appendChild(t);
    const set = (k, v) => {
      if (k === 'left') Input.touchLeft = v;
      if (k === 'right') Input.touchRight = v;
      Input.sync();
    };
    t.querySelectorAll('.tb').forEach((b) => {
      const k = b.dataset.k;
      const down = (e) => {
        e.preventDefault(); if (Game.paused) return; SFX.unlock(); b.classList.add('on');
        const n = this.errN; // a press that ends in an error feels refused under the thumb
        if (k === 'left' || k === 'right') set(k, true);
        else if (k === 'jump') { if (!this.blocking()) Input.jumpPressed = true; }
        else if (k === 'attack') startAttack(Game.player);
        else if (k === 'interact') Game.interact();
        else if (k === 'target') cycleTarget(Game.player);
        haptic(this.errN !== n ? 'reject' : 'tap');
      };
      const up = (e) => { e.preventDefault(); b.classList.remove('on'); if (k === 'left' || k === 'right') set(k, false); };
      b.addEventListener('touchstart', down, { passive: false });
      b.addEventListener('touchend', up, { passive: false });
      b.addEventListener('touchcancel', up, { passive: false });
      b.addEventListener('mousedown', down); b.addEventListener('mouseup', up); b.addEventListener('mouseleave', up);
    });
  },

  // The floating stick under the left thumb (see Input.initStick); at rest it waits faintly bottom-left.
  stick(on, x, y, dx = 0, dy = 0) {
    const st = $('.stick', this.root);
    if (!st) return;
    st.classList.toggle('idle', !on);
    // x, y are screen coordinates in game units; the stage shows the lower STAGE_H rows, and the
    // touch layer starts inside the safe area (Render.safe)
    const sa = Render.safe || { l: 0, t: 0 };
    st.style.left = on ? `${x - sa.l}px` : ''; st.style.top = on ? `${y - (VH - STAGE_H) - sa.t}px` : '';
    st.firstChild.style.transform = `translate(${dx}px, ${dy}px)`;
  },

  drawPortrait(p) {
    const cv = $('#pf .portrait', this.hud);
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);
    const g = ctx.createRadialGradient(32, 26, 4, 32, 32, 34); g.addColorStop(0, '#4a4a5a'); g.addColorStop(1, '#14141c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(32, 32, 31, 0, TAU); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(32, 32, 30, 0, TAU); ctx.clip();
    const L = lookForPlayer(p);
    const hp = heroHeadPos(L);
    const sc = 15 / hp.r;
    ctx.translate(32 - hp.r * 0.3 * sc, 33 - hp.y * sc); ctx.scale(sc, sc); // the face, centred in the ring
    drawHumanoid(ctx, L, { t: 0, walk: 0, moving: false, atk: -1 });
    ctx.restore();
  },

  // The chip behind a frame's health bar: its CSS width follows hpChip's trailing value (written only
  // when it moves by a tenth of a percent).
  _chipP: {}, _chipT: {},
  setChip(el, o, hp, max, dt) {
    const v = Math.round(hpChip(o, hp, max, dt) * 1000);
    if (o.css !== v) { o.css = v; el.style.setProperty('--chip', v / 10 + '%'); }
  },

  updateHUD(dt = 1 / 60) {
    if (Game.mode !== 'play' || !this.hud) return;
    const p = Game.player, hud = this.hud;
    const setBar = (el, cur, max, text) => { el.firstElementChild.style.width = (max > 0 ? clamp(cur / max, 0, 1) * 100 : 0) + '%'; el.lastElementChild.textContent = text; };
    $('#pf .nm', hud).textContent = p.name;
    $('#pf .lv', hud).textContent = p.level;
    const tb = $('#menubar [data-w="talents"]', hud);
    // a point to spend lights its button: talents on the Talents button, Legend ranks on the Deeds one;
    // folded away, the fold button carries their sum
    const db = $('#menubar [data-w="chron"]', hud);
    if (tb) {
      const n = talentsUnspent(p), ln = legendUnspent(p);
      if (tb.dataset.n !== String(n) || (db && db.dataset.n !== String(ln))) {
        tb.dataset.n = n; tb.classList.toggle('pts', n > 0);
        if (db) { db.dataset.n = ln; db.classList.toggle('pts', ln > 0); }
        const fd = $('#menubar .mb-fold', hud); if (fd) { fd.dataset.n = n + ln; fd.classList.toggle('pts', n + ln > 0); }
      }
    }
    // the open Legend tab's take-back buttons follow combat and the Rift (legendHold)
    if (this.wins.chron && this.chronTab === 'legend' && legendHold(p) !== this.lgHold) this.renderChron();
    const hpb = $('#pf .hp', hud);
    setBar(hpb, p.hp, p.st.maxHp, `${Math.ceil(p.hp)} / ${p.st.maxHp}`);
    // the health just lost lingers as a pale chip behind the bar (style.css .bar.hp::before), timed like
    // the world: it holds through a hit-stop and drains slowly in slow motion
    const cdt = Render.dt ?? dt;
    if (this._chipP.of !== p) this._chipP = { of: p };
    this.setChip(hpb, this._chipP, p.hp, p.st.maxHp, cdt);
    setBar($('#pf .res', hud), p.res, p.st.maxRes, `${Math.floor(p.res)} / ${p.st.maxRes}`);
    const cps = $('#pf .cps', hud);
    if (p.cls === 'rogue' && cps.dataset.n !== String(p.cp)) { cps.dataset.n = p.cp; cps.classList.toggle('full', p.cp >= 5); cps.innerHTML = '<i class="on"></i>'.repeat(p.cp) + '<i></i>'.repeat(5 - p.cp); }
    if (p.form === 'bear' && !hud.classList.contains('bear')) hud.classList.add('bear'); else if (p.form !== 'bear') hud.classList.remove('bear');
    // target frame
    const tf = $('#tf', hud), t = p.target, tfOn = !!(t && Game.units.includes(t));
    if (tfOn !== this._tfOn) { this._tfOn = tfOn; tf.classList.toggle('hidden', !tfOn); this.fitToasts(); } // it moves the notices down
    if (tfOn) {
      tf.classList.remove('hidden');
      const nm = $('.nm', tf); nm.textContent = t.name;
      nm.style.color = t.kind !== 'mob' || t.tpl.pet ? '' : mobNameColor(t); // yellow: leaves you alone, red: attacks
      const lv = $('.lv', tf); lv.textContent = t.rank === 'boss' ? '☠' : t.level + (t.rank === 'elite' ? '+' : ''); lv.style.color = conColor(t.level, p.level);
      tf.classList.toggle('elite', t.rank !== 'normal');
      // a champion's or a rare's affixes, in gold over the frame (the plate's line is small and often covered)
      const ta = $('.taffix', tf), al = (t.alive && t.affixLine) || '';
      if (ta.textContent !== al) ta.textContent = al;
      ta.classList.toggle('hidden', !al);
      const thb = $('.hp', tf);
      setBar(thb, t.hp, t.st.maxHp, t.alive ? `${Math.ceil(t.hp)} / ${t.st.maxHp}` : 'Dead');
      if (this._chipT.of !== t) this._chipT = { of: t }; // a new target never shows the last one's chip
      this.setChip(thb, this._chipT, t.alive ? t.hp : 0, t.st.maxHp, cdt);
      // a guarded foe (a boss): its gold guard bar, and its casts grey, for they cannot be stopped
      const tg = $('.tguard', tf), guarded = !!(t.guardMax && t.alive);
      tg.classList.toggle('hidden', !guarded);
      if (guarded) tg.firstElementChild.style.width = clamp(t.guard / t.guardMax, 0, 1) * 100 + '%';
      tg.classList.toggle('broken', guarded && Game.t < (t.guardUp || 0)); // broken: an empty bar that flashes while it reels
      const tc = $('.tcast', tf);
      tc.classList.toggle('guarded', guarded);
      if (t.cast && t.alive) { tc.classList.remove('hidden'); tc.firstElementChild.style.width = (t.cast.el / t.cast.total) * 100 + '%'; tc.lastElementChild.textContent = t.cast.name || 'Casting'; }
      else tc.classList.add('hidden');
      this.renderAuras($('#tbuffs', hud), t.auras.filter((a) => a.icon), true);
    } else { tf.classList.add('hidden'); $('#tbuffs', hud).innerHTML = ''; if (this._chipT.of) this._chipT = {}; }
    const buffs = p.auras.filter((a) => a.icon);
    if (p.tonic) buffs.push({ id: 'tonic', name: `${p.tonic.name} (${ELIXIRS[p.tonic.eid].text(p.tonic.tier)})`, dur: p.tonic.left, mins: true, icon: ['drop', ELIXIRS[p.tonic.eid].color, '#201810'] });
    if (p.meal) buffs.push({ id: 'meal', name: `Well Fed: ${p.meal.name} (${foodText(p.meal.fid, p.meal.tier, p)})`, dur: p.meal.left, mins: true, icon: ['drop', '#ffb060', '#201810'] });
    buffs.sort((a, b) => (a.debuff ? 1 : 0) - (b.debuff ? 1 : 0)); // buffs from the left, debuffs pushed to the right end
    this.renderAuras($('#pbuffs', hud), buffs, false);
    // cast bar
    const cb = $('#castbar', hud);
    if (p.cast && !p.cast.gather) { cb.classList.remove('hidden'); cb.firstElementChild.style.width = (p.cast.el / p.cast.total) * 100 + '%'; cb.lastElementChild.textContent = p.cast.ab.name; } // gathering shows its own small bar over the hero
    else cb.classList.add('hidden');
    // skill wheel: a dark sweep runs round each button while it cools down
    const sweep = (b, frac, txt) => {
      const m = b.querySelector('.cdm'), v = Math.round(clamp(frac, 0, 1) * 100);
      if (m.dataset.sweep !== String(v)) { m.dataset.sweep = v; m.style.background = v > 0 ? `conic-gradient(rgba(8,5,14,0.74) ${v}%, transparent 0)` : 'none'; }
      const t = b.querySelector('.cdt'); if (t && t.textContent !== String(txt)) t.textContent = txt;
    };
    const tnow = performance.now();
    for (const b of hud.querySelectorAll('#wheel .wh-sk')) {
      const ab = ABIL[b.dataset.ab];
      if (!ab) continue;
      const own = p.cds[ab.id] || 0, cd = Math.max(own, ab.offGcd ? 0 : p.gcd);
      // a long cooldown that just ran out pings (readyPing): a gold ring off the button's face, a bell for the longest
      if (b._ab === ab.id && b._cd > 0 && own <= 0 && p.alive) {
        const k = readyPing(b._cd, own, playerCd(p, ab));
        if (k) { b.classList.add('ready'); b._readyT = tnow + READY.ms; if (k > 1) SFX.play('ready'); }
      }
      b._ab = ab.id; b._cd = own;
      if (b._readyT && tnow >= b._readyT) { b._readyT = 0; b.classList.remove('ready'); }
      sweep(b, cd > 0 ? cd / (own > 0 ? playerCd(p, ab) : 1) : 0, own >= 1 ? Math.ceil(own) : '');
      // lit while an aura makes its next cast instant (Squall Line, Static Build-up, Kindled Faith...)
      const inst = ab.cast ? instantAura(p, ab) : null;
      b.classList.toggle('proc', !!instantProc(p, ab));
      b.classList.toggle('nores', p.res < (inst && inst.free ? 0 : playerCost(p, ab)) && !(ab.toggle && p.form));
      b.classList.toggle('active', (ab.toggle && p.form === 'bear') || (ab.id === 'r_shroud' && hasFlag(p, 'stealth')) || (p.cast && p.cast.ab === ab));
      const far = p.target && p.target.alive && ab.range && ab.range !== 0 && checkRange(p, ab, p.target);
      const radius = CONTACT_RADIUS[ab.id];
      const empty = radius && !enemiesNear(p,p.x,radius,1).length;
      b.classList.toggle('far', !!(far || empty));
      b.classList.toggle('queued', p.queued === ab); // pressed early: it fires the moment it can
    }
    for (const b of hud.querySelectorAll('#wheel .wh-pot')) {
      const type = b.dataset.pot;
      let n = 0; for (const it of p.bags) if (it && it.kind === 'potion' && POTIONS[it.pid].type === type && POTIONS[it.pid].req <= p.level) n += it.count;
      const c = b.querySelector('.cnt'); if (c.textContent !== String(n || '')) c.textContent = n || '';
      b.classList.toggle('nores', n === 0);
      sweep(b, p.potionCd > 0 ? p.potionCd / POTION_CD : 0, '');
    }
    const tp = $('#wheel .wh-tp', hud);
    // the way home cannot be taken in a fight: its button steps aside until the fight is over
    if (tp) { tp.classList.toggle('hidden', inCombat(p) && !(p.cast && p.cast.recall)); tp.classList.toggle('nores', inCombat(p) || Game.screen.id === recallHub(p)); tp.classList.toggle('active', !!(p.cast && p.cast.recall)); }
    const atk = $('#wheel .wh-atk', hud); atk.classList.toggle('active', p.autoAttack);
    // xp: a level gained fills the bar to the end, then it starts again from empty (_xpRoll);
    // at level 30 it shows the Legend rank's bar instead
    const xb = $('#xpbar', hud), xf = xb.firstElementChild;
    if (this._xpLv !== p.level) {
      if (p.level > (this._xpLv || 0) && this._xpLv) { this._xpRoll = performance.now() + 260; xf.style.width = '100%'; }
      this._xpLv = p.level;
    }
    if (this._xpRoll && performance.now() >= this._xpRoll) { // at the cap the bar stays full
      this._xpRoll = 0;
      if (p.level < LEVEL_CAP) { xf.style.transition = 'none'; xf.style.width = '0%'; void xf.offsetWidth; xf.style.transition = ''; }
    }
    const xpText = `Level ${p.level}  ·  XP ${p.xp} / ${xpToNext(p.level)}${heirBoon(p) > 1 ? `  ·  Heir's Boon +${Math.round((HEIR_BOON - 1) * 100)}%` : ''}`;
    if (p.level >= LEVEL_CAP) { // the Legend rank's bar (past the last rank, the way to the next shards); the pill's step is looked up once a second
      if (!this._xpRoll) {
        const C = Chron.get();
        if (C.lrank < LEGEND.max) setBar(xb, C.lxp, legendNeed(C.lrank), `Legend rank ${C.lrank}  ·  ${C.lxp} / ${legendNeed(C.lrank)}`);
        else setBar(xb, C.lxp, LEGEND.overflow, `Legend rank ${C.lrank}  ·  ${C.lxp} / ${LEGEND.overflow} to ${Math.round(LEGEND.overflowShards * fortuneK(p))} Rift Shards`);
      }
      if (!(this.capT > 0) || !this.capEl || !this.capEl.isConnected) { this.capT = 1; this.capGoal(p); } else this.capT -= dt;
    }
    else if (this._xpRoll) xb.lastElementChild.textContent = xpText;
    else setBar(xb, p.xp, xpToNext(p.level), xpText);
    // in a fight the tracker steps back; the buttons over the hero or the target fade (every third frame)
    hud.classList.toggle('fight', inCombat(p));
    if ((this.occN = (this.occN || 0) + 1) % 3 === 0) this.updateOcclusion(p);
    // touch interact button
    if (Input.touch) { const it = Game.nearestInteractable(); const ib = $('.tint', this.root); if (ib) { ib.classList.toggle('hidden', !it); if (it) ib.textContent = it.kind === 'npc' ? '💬' : it.kind === 'door' ? '⇥' : '✋'; } }
    if (this.coachTick) this.coachTick(dt);
    // errors fade
    if (this.errT > 0) { this.errT -= dt; if (this.errT <= 0) $('#errors', hud).textContent = ''; } // in real time, so a message stays as long on any screen
    if (this.isDirty) { this.isDirty = false; this.refreshDirty(); }
    this.legendHUD();
    this.anglerHUD();
    // the bank closes when you walk away from its chest
    if (this.wins.bank && !Game.objects.some((o) => o.t === 'bank' && Math.abs(o.x - Game.player.x) < 150)) this.closeWin('bank');
  },

  // What an aura does, in words, from what it carries (for the tap on a buff or debuff).
  auraTip(a) {
    const out = [], pct = (v) => `${v >= 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`, F = a.flags || {}, M = a.mods || {};
    if (a.desc) out.push(a.desc);
    if (F.stun) out.push('Stunned: cannot move, attack or cast.');
    if (F.root) out.push('Rooted: cannot move.');
    if (F.fear) out.push('Terrified: runs in fear and cannot act.');
    if (F.stealth) out.push('Hidden: creatures of your level or lower let you pass; higher ones notice you only up close. Striking ends it.');
    if (F.immune) out.push('Immune to all harm.');
    if (M.speed != null) out.push(`Movement speed ${pct(M.speed)}.`);
    if (M.haste != null) out.push(`Attack and casting speed ${pct(M.haste)}.`);
    if (M.dmg != null) out.push(`Damage dealt ${pct(M.dmg)}.`);
    if (M.taken != null) out.push(`Damage taken ${pct(M.taken)}.`);
    if (M.dodge) out.push(`+${Math.round(M.dodge * 100)}% chance to dodge.`);
    if (a.perTick > 0) out.push(`${Math.max(1, Math.round(a.perTick))} ${a.school || ''} damage every ${a.tick || 1} sec.`.replace('  ', ' '));
    if (a.perTickHeal > 0) out.push(`Restores ${Math.max(1, Math.round(a.perTickHeal))} health every ${a.tick || 1} sec.`);
    if (a.absorb > 0) out.push(`Absorbs the next ${Math.ceil(a.absorb)} damage.`);
    if (a.thorns > 0) out.push(`Attackers take ${Math.round(a.thorns)} nature damage${a.charges > 0 ? ` (${a.charges} charge${a.charges > 1 ? 's' : ''} left)` : ''}.`);
    const left = a.mins ? `${Math.ceil(a.dur / 60)} min` : a.dur < 1e4 ? `${Math.ceil(a.dur)} sec` : '';
    return `<div class="tt-name" style="color:${a.debuff ? '#ff8070' : '#ffe9b0'}">${escapeHTML(a.name || '')}</div><div class="tt-dim">${a.debuff ? 'Debuff' : 'Buff'}${left ? ` · ${left} left` : ''}</div>${out.map((x) => `<div>${escapeHTML(x)}</div>`).join('')}`;
  },
  renderAuras(el, auras, debuffView) {
    el._auras = auras;
    if (!el._tap) { // a tap (or click) on one says what it does; it fades on its own
      el._tap = true;
      el.addEventListener('pointerdown', (e) => {
        const n = e.target.closest('.aura'); if (!n) return;
        e.stopPropagation(); e.preventDefault();
        const a = (el._auras || [])[[...el.children].indexOf(n)]; if (!a) return;
        const r = n.getBoundingClientRect();
        this.showTip(this.auraTip(a), r.left + r.width / 2, r.bottom + 90);
        clearTimeout(this._auraT); this._auraT = setTimeout(() => this.hideTip(), 4000);
      });
    }
    const key = auras.map((a) => a.id + (a.dur < 100 ? Math.ceil(a.dur) : a.mins ? Math.ceil(a.dur / 60) + 'm' : 'x')).join(',');
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    el.innerHTML = auras.map((a) => `<div class="aura ${a.debuff ? 'debuff' : ''}" title="${escapeHTML(a.name)}"><img src="${Icons.aura(a)}"><span>${a.dur < 100 ? Math.ceil(a.dur) : a.mins ? Math.ceil(a.dur / 60) + 'm' : ''}</span></div>`).join('');
  },

  // At the level cap the experience bar's place goes to the next thing to do there (endgameStep): a
  // pill over the full bar that opens the map on it.
  capGoal(p) {
    const g = endgameStep(p), key = g ? g.screen + ':' + g.text : '';
    let el = this.capEl;
    if (!el || !el.isConnected) {
      el = this.capEl = h('<button id="xpgoal" class="hidden"></button>');
      el.onclick = () => { const g = endgameStep(Game.player); if (!g) return; SFX.play('click'); this.mapGoal = g.screen; this.openWin('map'); };
      this.hud.appendChild(el);
    }
    if (el._k === key) return;
    el._k = key; el.classList.toggle('hidden', !g);
    if (g) el.innerHTML = `<b>◆</b> ${escapeHTML(g.text)} <small>· ${escapeHTML(SCREENS[g.screen].name)} ›</small>`;
  },

  // Buttons over the hero or the target fade (a pressed one stays solid), so the fight shows through:
  // only those buttons, never the whole wheel. Their places are measured now and then (every 30 calls,
  // after a resize, UI.occV, and when the tracker is drawn anew); the hero and the target every call.
  updateOcclusion(p) {
    const o = this.occ;
    if (!o || o.v !== this.occV || ++o.n > 30) {
      const stage = document.getElementById('stage').getBoundingClientRect(), k = stage.width / VW;
      const els = [...this.hud.querySelectorAll('#wheel .wh-btn:not(.hidden)'), ...this.root.querySelectorAll('.touch .tb:not(.hidden)'), $('#tracker', this.hud)];
      const items = [];
      for (const el of els) {
        const r = el.getBoundingClientRect(), x1 = (r.left - stage.left) / k, y1 = (r.top - stage.top) / k, x2 = (r.right - stage.left) / k, y2 = (r.bottom - stage.top) / k;
        if (x2 > x1 && y2 > y1) items.push({ el, x1, y1, x2, y2, area: (x2 - x1) * (y2 - y1), on: el.classList.contains('thru') });
        else el.classList.remove('thru');
      }
      if (o) for (const it of o.items) if (!items.some((x) => x.el === it.el)) it.el.classList.remove('thru'); // hidden since: no longer faded
      this.occ = { v: this.occV, n: 0, items };
    }
    // the hero's and the target's boxes on the stage: 24 px either side, from the feet to a little over the head
    const cx = Render.camX || 0, cy = (Render.camY || 0) - (VH - STAGE_H), t = p.target && p.target.alive && Game.units.includes(p.target) ? p.target : null;
    const hx = p.x - cx, hy2 = p.y + cy, hy1 = hy2 - unitTall(p) - 10, tx = t ? t.x - cx : 0, ty2 = t ? t.y + cy : 0, ty1 = t ? ty2 - unitTall(t) - 10 : 0;
    for (const it of this.occ.items) {
      const hit = overlapArea(it, hx - 24, hy1, hx + 24, hy2) > it.area * OCCLUDE || (!!t && overlapArea(it, tx - 24, ty1, tx + 24, ty2) > it.area * OCCLUDE);
      if (hit !== it.on) { it.on = hit; it.el.classList.toggle('thru', hit); }
    }
  },

  refreshDirty() {
    const p = Game.player;
    this.showMoney(p);
    this.renderTracker();
    this.renderZone();
    if (this.wins.char) this.renderChar();
    if (this.wins.bags) this.renderBags();
    if (this.wins.quests) this.renderQuests();
    if (this.wins.vendor) this.renderVendor();
    if (this.wins.bank) this.renderBank();
    if (this.wins.crafts) this.renderCrafts();
    if (this.wins.npc) this.renderNPC();
    if (this.wins.spells) this.renderSpells();
    if (this.wins.train) this.renderTrainer();
    if (this.wins.chron) this.renderChron();
    if (this.wins.qm) this.renderQuarter();
    if (this.wins.rift) this.renderRift();
    if (this.wins.socket) this.renderSocket();
    if (this.wins.empower) this.renderEmpower();
    this.renderWheel();
    this.drawPortrait(p);
  },

  // The wheel's four ability buttons follow p.slots.
  renderWheel() {
    const p = Game.player;
    if (!this.hud || !p) return;
    for (const b of this.hud.querySelectorAll('#wheel .wh-sk')) {
      const id = p.slots[+b.dataset.slot], ab = id ? ABIL[id] : null;
      if (b.dataset.drawn && (b.dataset.ab || '') === (id || '')) continue;
      b.dataset.drawn = 1; b.dataset.ab = id || '';
      b.classList.toggle('empty', !ab);
      const img = b.querySelector('img');
      if (ab) { img.src = Icons.ability(ab); b.dataset.tip = 'ab:' + ab.id; } else { img.removeAttribute('src'); delete b.dataset.tip; b.classList.remove('nores', 'far', 'active', 'queued', 'proc', 'ready'); b._ab = null; }
    }
  },

  renderZone() {
    const sc = Game.screen, z = ZONES[sc.zone];
    const el = $('#zone', this.hud);
    $('.zn', el).textContent = z.name;
    $('.zn', el).style.color = conColor(Math.round((z.lvl[0] + z.lvl[1]) / 2), Game.player.level);
    $('.sn', el).textContent = sc.name + (sc.safe ? ' (safe)' : '');
    const chain = zoneChain(sc.zone);
    $('.strip', el).innerHTML = chain.map((id) => `<i class="${id === sc.id || (sc.cave && caveExit(sc) === id) ? 'here' : ''} ${SCREENS[id].safe ? 'town' : ''}"></i>`).join('');    this.renderRep();
  },
  // Standing with the town of the land the hero is in: rank, and the way to the next one.
  renderRep() {
    const el = this.hud && $('#zone .rep', this.hud), sc = Game.screen, p = Game.player;
    if (!el || !sc || !p) return;
    const z = repZone(sc.rift ? sc.riftZone : sc.zone);
    el.classList.toggle('hidden', !z);
    if (!z) return;
    const v = (p.rep && p.rep[z]) || 0, r = repRank(v), next = REP_RANKS[r + 1], base = REP_RANKS[r].at;
    const key = z + ':' + v;
    if (el._k === key) return;
    el._k = key;
    $('.rt', el).innerHTML = `${escapeHTML(SCREENS[ZONES[z].hub].name)} · <b class="r${r}">${REP_RANKS[r].name}</b>`;
    $('.pbar div', el).style.width = (next ? ((v - base) / (next.at - base)) * 100 : 100) + '%';
    $('.pbar span', el).textContent = next ? `${v - base} / ${next.at - base} to ${next.name}` : 'Highest standing';
  },

  // The quests in the tracker: those ready to hand in first, then those whose work is on this screen
  // (a creature here they need, or a place to search), then the rest, nearest first. Show the next task only. Tap for the full journal.
  renderTracker() {
    const p = Game.player;
    const el = $('#tracker', this.hud);
    const ids = Object.keys(p.quests);
    if (!ids.length) { if (el._html !== '') el.innerHTML = el._html = ''; return; }
    const id = ids.find(k => p.quests[k].pinned) || trackerOrder(p)[0], q = QUESTS[id], st = p.quests[id];
    const i = questOpenObj(p,q);
    const o = i < 0 ? null : q.obj[i];
    const label = o ? objLabel(o) : (q.obj ? 'Return to ' : 'Speak to ') + NPCS[questFinisher(q)].name;
    const count = o ? (st.prog[i] || 0) + '/' + o.n : '✓';
    const way = this.questWay(p,q,true);
    const html = `<button type="button" class="tq${o ? '' : ' done'}" aria-label="Open quest log · ${escapeHTML(q.name)}">
      <span class="tq-o" data-o="${id}:${i}"><span>${escapeHTML(label)}</span><b>${count}</b></span>
      <span class="tq-dir">${way || '<div class="tq-w">' + escapeHTML(q.name) + '</div>'}${ids.length > 1 ? '<small>+' + (ids.length-1) + '</small>' : ''}</span></button>`;
    el.onclick = () => { this.qsel = id; this.openWin('quests'); };
    if (el._html === html) return; // unchanged: no rewrite (a tick's pulse keeps playing)
    el.innerHTML = el._html = html;
    const b = this._bump;
    if (b && performance.now() < b.until) { const o = el.querySelector(`[data-o="${b.key}"]`); if (o) o.classList.add('bump'); }
    if (this.occ) this.occ.n = 99; // the tracker changed size: the fades measure it again
    if (this._coach && this._coach.at === 'tracker') this.coachGlow(); // a coach tip about it glows on the new line
  },
  // The way line under a quest's name: ◆ here, or the way to go (← → by the edges, ⤓ into a cave, ⇥ through
  // another door) and where it leads, with the screens left to cross; ✈ a town to travel to that is nearer.
  questWay(p, q, compact = false) {
    const s = questStep(p, q);
    if (!s) return '';
    if (s.how === 'here') return '<div class="tq-w">◆ Here</div>';
    const go = s.how === 'left' ? '←' : s.how === 'right' ? '→' : SCREENS[s.door.to].cave ? '⤓' : '⇥';
    const way = `<div class="tq-w">${go} ${escapeHTML(SCREENS[s.target].name)}${s.hops > 1 ? ` · ${s.hops} away` : ''}</div>`;
    return s.fly && !compact ? `${way}<div class="tq-w">✈ Faster: fly to ${escapeHTML(SCREENS[s.fly].name)}</div>` : way;
  },
  // An objective just ticked: its tracker line pulses gold as it is drawn again.
  trackerBump(qid, i) { this._bump = { key: qid + ':' + i, until: performance.now() + 350 }; this.dirty(); },

  // ================================================================= feedback
  // A refusal: red words at the top, and the thing it is about shakes once where the thumb is (anchor:
  // 'ab:<id>' a wheel button, 'slot:<i>' an empty one, 'pot:hp'/'pot:mp', 'recall', 'mount', 'bags' the
  // bags button, 'res' the resource bar, 'target' the target frame). Mashing the same refused press only
  // ticks and shakes again; the buzzer sounds at most once per ERR.buzz ms (errorCue). errN counts them,
  // so a press can tell it was refused (a 'reject' haptic).
  error(msg, anchor) {
    this.errN = (this.errN || 0) + 1;
    if (!this.hud) return;
    const cue = errorCue(this._err || (this._err = { msg: null, at: -1e9, buzz: -1e9 }), msg, performance.now());
    this.nope(anchor);
    const el = $('#errors', this.hud);
    this.errT = 1.6;
    if (cue === 'again' && el.textContent === msg) return SFX.play('tick');
    el.textContent = msg;
    SFX.play(cue === 'buzz' ? 'error' : 'tick');
  },
  // The anchor of a refusal gives one small shake (the translate property, so nothing is laid out again);
  // the resource bar flushes red instead.
  nope(anchor) {
    const el = this.anchorEl(anchor);
    if (!el) return;
    const cls = anchor === 'res' ? 'nope-res' : 'nope';
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    clearTimeout(el._nopeT); el._nopeT = setTimeout(() => el.classList.remove(cls), 450);
  },
  // The HUD piece an anchor names (refusals and coach tips), or null when it is not showing.
  anchorEl(a) {
    if (!a || !this.hud) return null;
    const shown = (el) => (el && !el.classList.contains('hidden') ? el : null);
    if (a.startsWith('ab:')) { for (const b of this.hud.querySelectorAll('#wheel .wh-sk')) if (b.dataset.ab === a.slice(3)) return b; return null; }
    if (a.startsWith('slot:')) return $(`#wheel .wh-sk.s${+a.slice(5) || 0}`, this.hud);
    if (a.startsWith('pot:')) return $(`#wheel .wh-pot[data-pot="${a === 'pot:mp' ? 'mp' : 'hp'}"]`, this.hud);
    if (a === 'recall') return shown($('#wheel .wh-tp', this.hud));
    if (a === 'mount') return shown($('#wheel .wh-mnt', this.hud));
    if (a === 'res') return $('#pf .bar.res', this.hud);
    if (a === 'target') return shown($('#tf', this.hud));
    if (a === 'bags') { const mb = $('#menubar', this.hud); return mb && (mb.classList.contains('shut') ? $('.mb-fold', mb) : $('[data-w="bags"]', mb)); }
    if (a === 'tracker') return $('#tracker .tq-w', this.hud) || $('#tracker .tq', this.hud);
    if (a === 'stick') return $('.touch .stick', this.root);
    return null;
  },
  // A notice under the top of the screen. Its tier (TOAST.tier: 3 a level or a find of note, 2 the gold and
  // rare ones, 1 the rest) sets how long it stays and which one gives way when a fourth comes; one with a
  // key (an objective's count) is written over in place while it shows, with a small bump.
  toast(msg, kind, key) {
    if (!this.hud) return;
    const box = $('#toasts', this.hud);
    if (key) for (const c of box.children) if (c._key === key && !c.classList.contains('fade')) {
      c.textContent = msg; this.toastLife(c);
      c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
      return;
    }
    const tier = TOAST.tier[kind] || 1;
    const el = h(`<div class="toast ${kind || ''} t${tier}">${escapeHTML(msg)}</div>`);
    el._key = key || null;
    this.pushToast(el, tier);
  },
  // Into the list of notices (at most TOAST.max): the oldest of the lowest tier gives way, and a notice
  // lower than every one showing is not shown at all (the log keeps it). Deeds come through here too.
  pushToast(el, tier) {
    const box = $('#toasts', this.hud);
    for (const c of [...box.children]) if (c.classList.contains('fade')) { clearTimeout(c._fadeT); clearTimeout(c._goneT); c.remove(); } // on their way out already
    const at = toastRoom([...box.children].map((c) => c._tier), tier);
    if (at === -1) return null;
    if (at != null) { const c = box.children[at]; clearTimeout(c._fadeT); clearTimeout(c._goneT); c.remove(); }
    el._tier = tier;
    box.appendChild(el);
    this.toastLife(el);
    this.fitToasts();
    return el.isConnected ? el : null;
  },
  // The notices keep clear of the log and of the coach's pill: when the map's ribbon, the level-up moment
  // or a target frame pushes them down, those that no longer fit give way (toastsFit; the log keeps
  // them all). Measured only when something moves them, never every frame.
  fitToasts() {
    const box = this.hud && $('#toasts', this.hud);
    if (!box || !box.children.length) return;
    const kids = [...box.children], gap = parseFloat(getComputedStyle(box).rowGap) || 0;
    const drop = toastsFit(kids.map((c) => ({ tier: c._tier || 1, h: c.offsetHeight, fade: c.classList.contains('fade') })), box.offsetTop + kids[0].offsetTop, this.toastFloor() - 4, gap);
    for (const i of drop) { const c = kids[i]; clearTimeout(c._fadeT); clearTimeout(c._goneT); c.remove(); }
  },
  // Where the notices must end (stage px): the top of the log at its tallest (its last lines, as many as
  // it keeps), or of the coach's pill while one shows.
  toastFloor() {
    const log = $('#log', this.hud), pill = $('#coach', this.hud), sb = (Render.safe && Render.safe.b) || 0;
    const line = (log.lastElementChild && log.lastElementChild.offsetHeight) || 14, foot = log.offsetTop + log.offsetHeight;
    let floor = Math.min(log.offsetTop, foot - line * (Input.touch ? 3 : 5)) - sb;
    if (pill && pill.classList.contains('show') && !pill.classList.contains('held')) floor = Math.min(floor, pill.offsetTop - sb);
    return floor;
  },
  // How long a notice stays (by its tier), then its fade; started again when it is written over.
  toastLife(el) {
    clearTimeout(el._fadeT); clearTimeout(el._goneT); el.classList.remove('fade');
    const life = el._life || TOAST.life[el._tier || 1];
    el._fadeT = setTimeout(() => el.classList.add('fade'), life);
    el._goneT = setTimeout(() => el.remove(), life + TOAST.fade);
  },
  // Loot goes into the bags where the eye can follow it: the item's icon, in a ring of its quality's
  // colour, arcs from where it was picked up (world x, y), or from the chosen reward in the quest
  // window (fromChoice), to the Bags button (the fold arrow while the menu is folded), which bumps
  // as it lands. Materials, junk and potions only bump the button; at most FLY.max fly at once.
  flyIcon(it, x, y, fromChoice) {
    if (!this.hud || !it) return;
    const mb = $('#menubar', this.hud), btn = mb && $(mb.classList.contains('shut') ? '.mb-fold' : '[data-w="bags"]', mb);
    if (!btn || !btn.offsetParent) return;
    const col = (QUALITY[Math.min(5, it.q || 0)] || QUALITY[1]).color;
    const bump = () => {
      btn.style.setProperty('--gq', col); btn.classList.remove('got'); void btn.offsetWidth; btn.classList.add('got');
      clearTimeout(btn.gotT); btn.gotT = setTimeout(() => btn.classList.remove('got'), FLY.bump);
    };
    const flies = FLY.kinds.includes(it.kind) || (fromChoice != null && it.kind !== 'mat' && it.kind !== 'junk');
    if (!flies || this.flying >= FLY.max || !Render.scale) return bump();
    // the stage's own units: #ui is scaled with the stage, so a screen rectangle is divided once
    const s = Render.scale, box = this.root.getBoundingClientRect();
    const centre = (el) => { const r = el.getBoundingClientRect(); return { x: (r.left + r.width / 2 - box.left) / s, y: (r.top + r.height / 2 - box.top) / s }; };
    const rw = fromChoice ? $('#w-npc [data-rw].sel .slot', this.root) : null;
    const a = rw ? centre(rw) : { x: x - (Render.camX || 0), y: y - 8 + (STAGE_H - VH) + (Render.camY || 0) }, b = centre(btn);
    const cy = a.y - FLY.arc, r = FLY.size / 2;
    const el = h(`<img class="fly" alt="" src="${itemIcon(it)}">`);
    el.style.setProperty('--gq', col);
    this.root.appendChild(el);
    this.flying = (this.flying || 0) + 1;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / FLY.ms), e = k * k, u = 1 - e; // eased in along a curve through a point above the start
      const px = u * u * a.x + 2 * u * e * a.x + e * e * b.x, py = u * u * a.y + 2 * u * e * cy + e * e * b.y;
      el.style.transform = `translate(${px - r}px, ${py - r}px) scale(${1 - 0.45 * e})`;
      if (k > 0.75) el.style.opacity = 1 - (k - 0.75) * 1.6;
      if (k < 1 && el.isConnected) return requestAnimationFrame(step);
      el.remove(); this.flying--; bump();
    };
    step(t0);
  },
  // How much gold the purse shows: a gain counts up over 0.4 s with a gold flash; a loss is shown at once.
  showMoney(p) {
    const el = this.hud && $('#money', this.hud);
    if (!el) return;
    const to = p.money, from = this.moneyShown;
    if (from == null || to <= from || this.moneyFor !== el) { cancelAnimationFrame(this.moneyRaf); this.moneyFor = el; this.moneyShown = this.moneyTo = to; el.innerHTML = fmtMoneyHTML(to); return; }
    if (to === this.moneyTo) return; // already counting up to it
    this.moneyTo = to;
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    cancelAnimationFrame(this.moneyRaf);
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 400), v = Math.round(from + (to - from) * (1 - (1 - k) * (1 - k) * (1 - k)));
      if (v !== this.moneyShown || k >= 1) { this.moneyShown = k >= 1 ? to : v; el.innerHTML = fmtMoneyHTML(this.moneyShown); }
      if (k < 1) this.moneyRaf = requestAnimationFrame(step);
    };
    this.moneyRaf = requestAnimationFrame(step);
  },
  log(msg, cls, isHTML) {
    if (!this.hud) return;
    const el = $('#log', this.hud);
    const line = h(`<div class="ll ${cls || ''}"></div>`);
    if (isHTML) line.innerHTML = msg; else line.textContent = msg;
    el.appendChild(line);
    while (el.children.length > (Input.touch ? 3 : 5)) el.firstChild.remove();
    setTimeout(() => line.classList.add('old'), 5000);
    return line;
  },
  questMsg(msg, key) { this.toast(msg, 'quest', key); },
  yell(msg) { this.emoteLine(msg, 'yell'); },
  emote(msg) { this.emoteLine(msg, 'emote'); },
  emoteLine(msg, kind) {
    if (!this.hud) return;
    const el = h(`<div class="em ${kind}">${escapeHTML(msg)}</div>`);
    const box = $('#emotes', this.hud);
    box.appendChild(el); while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => el.remove(), 2800);
    this.log(msg, kind);
  },
  // the map ribbons wait while a level-up moment shows (bannerLockT); the music still follows the map
  bannerLocked() { return performance.now() < (this.bannerLockT || 0); },
  // The open dialog a person is talking through (DIALOGS), if any.
  dialogWin() { for (const k of DIALOGS) { const w = this.wins[k]; if (w && !w.classList.contains('hidden')) return w; } return null; },
  // An element's box in stage pixels (the stage is scaled to the window).
  stageRect(el) {
    const s = Render.scale || 1, r = el.getBoundingClientRect(), o = this.root.getBoundingClientRect();
    return { left: (r.left - o.left) / s, top: (r.top - o.top) / s, right: (r.right - o.left) / s, bottom: (r.bottom - o.top) / s };
  },
  zoneBanner(z, screenName, changed) {
    const el = this.hud && $('#banner', this.hud);
    if (!el) return;
    if (this.bannerLocked()) { SFX.setMood(sceneMood(Game.screen)); if (changed) this.log(`Entering ${z.name}.`, 'sys'); return; }
    el.innerHTML = `<div class="b-zone"><span>${escapeHTML(z.name)}</span></div><div class="b-sub">${escapeHTML(screenName)} · ${(typeof legendBannerSub === 'function' && legendBannerSub()) || `Levels ${z.lvl[0]}-${z.lvl[1]}`}</div>`;
    el.classList.remove('hidden', 'show'); fitRibbon(el.firstElementChild, 37); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => el.classList.add('hidden'), 3200);
    this.bannerUntil = performance.now() + 3200; this.fitToasts(); // the notices wait under it, and a coach tip waits it out
    SFX.setMood(sceneMood(Game.screen));
    if (changed) this.log(`Entering ${z.name}.`, 'sys');
  },
  screenBanner(name) {
    SFX.setMood(sceneMood(Game.screen));
    const el = this.hud && $('#banner', this.hud);
    if (!el || this.bannerLocked()) return;
    el.innerHTML = `<div class="b-sub big"><span>${escapeHTML(name)}</span></div>`;
    el.classList.remove('hidden', 'show'); fitRibbon(el.firstElementChild, 24); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => el.classList.add('hidden'), 1600);
    this.bannerUntil = performance.now() + 1600; this.fitToasts();
  },
  // A level gained: its log line now, and the level-up moment once every level from one grant of
  // experience is in (a turn-in that gives two levels shows one moment, for the last of them).
  levelUp(lvl, gains, info) {
    this.log(`You have reached level ${lvl}! ${typeof gains === 'string' ? gains : statGainText(gains)}`, 'xp');
    if (!this.hud) return;
    this._ding = mergeDing(this._ding, lvl, gains, info);
    if (!this._dingT) this._dingT = setTimeout(() => { this._dingT = 0; this.showDing(); }, 0);
  },
  // The level-up moment: the level on the parchment ribbon over every window, what it raised, and as
  // pills what it brought (a talent point, training, a ride, new quests). The map's ribbon waits it out.
  showDing() {
    const d = this._ding, p = Game.player, el = this.hud && $('#moment', this.hud);
    if (!d || !el || !p) { this._ding = null; return; }
    const sub = [statGainText(d.gains), d.hp > 0 ? `+${d.hp} Health` : ''].filter(Boolean).join(' · ');
    const pills = [], tp = talentsUnspent(p);
    if (tp > 0) pills.push(`${tp > 1 ? tp + ' skill points' : 'Skill point'}${Input.touch ? '' : ' (T)'}`);
    if (d.training.length) pills.push(`Train: ${d.training[0]}${d.training.length > 1 ? ` and ${d.training.length - 1} more` : ''}`);
    if (d.swift) pills.push('Swift Riding');
    if (d.quests) pills.push(`${d.quests} new quest${d.quests > 1 ? 's' : ''}`);
    el.innerHTML = `<div class="b-zone"><span>Level ${d.to}</span></div>${sub ? `<div class="b-sub">${escapeHTML(sub)}</div>` : ''}${pills.length ? `<div class="b-pills">${pills.slice(0, 3).map((x) => `<span>${escapeHTML(x)}</span>`).join('')}</div>` : ''}`;
    // over a dialog (a quest just handed in) the moment shows below it, beneath the windows, so its
    // ribbon never hides the dialog's buttons, and the notices wait below it; with no room there it
    // waits for the dialog to close (closeWin)
    const dlg = this.dialogWin(), box = $('#toasts', this.hud);
    el.style.top = ''; box.style.top = '';
    el.classList.remove('hidden', 'show'); el.classList.toggle('under', !!dlg); fitRibbon(el.firstElementChild, 32);
    if (dlg) {
      const top = Math.ceil(this.stageRect(dlg).bottom) + 6, tall = el.offsetHeight;
      if (top + tall > this.toastFloor()) { el.classList.add('hidden'); this._dingWait = true; return; }
      el.style.top = top + 'px'; box.style.top = top + tall + 4 + 'px';
    }
    this._ding = null; this._dingWait = false;
    void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.momentT); this.momentT = setTimeout(() => { el.classList.add('hidden'); box.style.top = ''; }, LEVEL_MOMENT);
    // the map's ribbon gives way, and waits until the moment is over
    const bn = $('#banner', this.hud);
    clearTimeout(this.bannerT); bn.classList.add('hidden');
    this.bannerLockT = performance.now() + LEVEL_MOMENT;
    this.fitToasts();
    // the level ring on the portrait pulses with it
    const lv = $('#pf .uf-name .lv', this.hud);
    if (lv) { lv.classList.remove('ding'); void lv.offsetWidth; lv.classList.add('ding'); clearTimeout(this.lvT); this.lvT = setTimeout(() => lv.classList.remove('ding'), 700); }
    if (typeof haptic === 'function') haptic('confirm');
  },
  // Reduce motion stills the interface's endless pulses (body.calm in style.css; the canvas reads Settings.calm).
  applyComfort() { document.body.classList.toggle('calm', !!Settings.calm); },
  // A save that did not reach the store, or a hero taken over by another tab: one red notice under
  // the menu buttons, kept (and updated in place) until a save goes through again.
  saveNotice(head, body) {
    if (!this.hud) return null;
    let el = $('#savefail', this.hud);
    const fresh = !el;
    if (fresh) { el = h('<div id="savefail"><b></b><span></span></div>'); this.hud.appendChild(el); }
    el.firstChild.textContent = head; el.lastChild.textContent = body;
    return fresh;
  },
  saveFail() {
    let at = '';
    try { at = new Date(Game.lastSaveAt || Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { /* ignore */ }
    const kept = Game.lastSaveAt ? `Nothing since ${at} is kept.` : 'This hero has not been saved on this device yet.';
    if (this.saveNotice('Progress could not be saved', `Storage is full or blocked: free some space or allow site data. ${kept}`)) {
      this.log('Progress could not be saved: storage is full or blocked.', 'bad');
      SFX.play('error');
    }
  },
  saveOk() {
    const el = this.hud && $('#savefail', this.hud);
    if (!el) return;
    el.remove();
    this.toast('Progress saved again', 'info');
  },
  saveStale() {
    if (this.saveNotice('Playing in another window', `${Game.player ? Game.player.name : 'This hero'} was saved in another tab or window, so this one no longer saves.`)) {
      this.log('Saving stopped: this hero is played in another window.', 'bad');
      SFX.play('error');
    }
  },

  // ================================================================= windows
  // (the Deeds button lit by Legend points to spend opens on the Legend tab, as Talents opens on its points)
  toggle(name) { if (this.wins[name]) this.shut(name); else { if (name === 'chron' && Game.player && legendUnspent(Game.player)) this.chronTab = 'legend'; this.openWin(name); } },
  // Closed by the player (its ✕ or its menu button): Spells opened from the talent window's 'Put on
  // wheel' goes back to the talents.
  shut(name) {
    const back = name === 'spells' && this.returnTo;
    this.closeWin(name);
    if (back && Game.player && Game.player.alive) this.openWin(back);
  },
  openWin(name) {
    if (Game.mode !== 'play') return;
    if (['npc', 'vendor', 'stable'].includes(name) === false && ['quests', 'spells', 'talents', 'map', 'menu', 'crafts', 'chron'].includes(name)) { for (const k of ['quests', 'spells', 'talents', 'map', 'crafts', 'chron']) if (k !== name) this.closeWin(k); }
    // the pause menu stands alone: the other windows close (bags beside a merchant or the bank stay), and
    // the dialogs (DIALOGS) wait beneath it
    if (name === 'menu') for (const k of Object.keys(this.wins)) if (k !== name && !MENU_KEEPS.includes(k) && !(k === 'bags' && this.bagsByVendor)) this.closeWin(k);
    // a coach tip about a window says no more once that window is open (the gear tip and the bags)
    const ct = this._coach && typeof COACH !== 'undefined' && COACH[this._coach.id];
    if (ct && ct.win === name) this.coachEnd();
    if (this.wins[name]) { this.wins[name].remove(); }
    const el = h(`<div class="win panel" id="w-${name}"><div class="wh"><span class="wt"></span><button class="x">✕</button></div><div class="wb"></div></div>`);
    $('.x', el).onclick = () => { SFX.play('close'); this.shut(name); };
    this.root.appendChild(el);
    this.wins[name] = el;
    SFX.play('open');
    const r = { char: () => this.renderChar(), bags: () => this.renderBags(), quests: () => this.renderQuests(), spells: () => this.renderSpells(), talents: () => this.renderTalents(), map: () => this.renderMap(), menu: () => this.renderMenu(), crafts: () => this.renderCrafts(), bank: () => this.renderBank(), chron: () => this.renderChron() }[name];
    if (r) r();
    this.syncPause();
    return el;
  },
  closeWin(name) {
    const w = this.wins[name];
    if (!w) return;
    w.remove(); delete this.wins[name];
    this.hideTip(); this.closeCtx();
    if (name === 'spells') { this.spellFocus = null; this.returnTo = null; }
    if (name === 'map') this.mapGoal = null;
    if (name === 'npc') { this.npc = null; this.detail = null; if (this.wins.vendor) this.closeWin('vendor'); if (this.wins.stable) this.closeWin('stable'); if (this.wins.train) this.closeWin('train'); if (this.wins.qm) this.closeWin('qm'); }
    if ((name === 'vendor' || name === 'bank' || name === 'qm') && this.wins.bags && this.bagsByVendor) { this.closeWin('bags'); this.bagsByVendor = false; }
    if (name === 'bank' || name === 'vendor') this.dirty();
    if ((name === 'vendor' || name === 'stable' || name === 'train' || name === 'qm') && this.wins.npc) this.wins.npc.classList.remove('hidden');
    this.syncPause();
    if (this._dingWait && !this.dialogWin()) this.showDing(); // a level-up moment that waited for the dialog
  },
  // The game menu, the key bindings, the welcome window and the opening story hold the world still:
  // creatures, cooldowns, auras, respawns and the Rift's clock all wait.
  syncPause() { Game.paused = Game.mode === 'play' && !!(this.wins.menu || this.wins.keys || this.wins.intro || this.storyOn); },
  // The game left the screen (another app, the notification shade, a tab switch): the menu opens, so
  // the world waits, over a dialog too (it waits beneath). Never over death or victory, or what already
  // holds the world still (the menu, the welcome or help, the key bindings, the story).
  autoPause() {
    const w = this.wins;
    if (Game.mode === 'play' && Game.player && Game.player.alive && !w.death && !w.victory && !w.menu && !w.intro && !w.keys && !this.storyOn) this.openWin('menu');
  },
  closeAll() { for (const k of Object.keys(this.wins)) if (k !== 'death' && k !== 'victory') this.closeWin(k); },
  escape() {
    if (this.ctxEl) return this.closeCtx();
    const open = Object.keys(this.wins).filter((k) => k !== 'death' && k !== 'victory');
    const back = this.wins.intro && this.wins.intro._back; // help opened from the menu goes back to it
    if (open.length) { this.closeAll(); if (back && Game.player && Game.player.alive) this.openWin(back); return; }
    // on a phone the menu button pauses a fight at once (Esc on a keyboard first lets go of the target)
    if (Input.touch && Game.player && inCombat(Game.player)) return this.openWin('menu');
    if (Game.player && Game.player.target) { setTarget(Game.player, null); return; }
    this.openWin('menu');
  },

  // ---------------------------------------------------------------- character
  renderChar() {
    const p = Game.player, w = this.wins.char;
    $('.wt', w).textContent = `${heroFullName(p.ch)} - Level ${p.level} ${RACES[p.race].name} ${CLASSES[p.cls].name}`;
    const st = p.st;
    const slot = (s) => { const it = p.equip[s]; return `<div class="slot ${it ? 'q' + it.q : 'empty'}" data-eq="${s}" ${it ? `data-tip="eq:${s}"` : ''}>${it ? `<img src="${itemIcon(it)}">` : `<span class="sl">${SLOT_NAME[s]}</span>`}</div>`; };
    const dps = ((st.wmin + st.wmax) / 2 + (st.ap / 14) * st.wspd) / st.wspd;
    // all equip effects, summed (two items helping the same ability add up)
    const gfx = {};
    for (const s of EQUIP_SLOTS) { const it = p.equip[s]; if (it && it.fx) for (const k in it.fx) gfx[k] = (gfx[k] || 0) + it.fx[k]; }
    for (const k in gfx) if (k.startsWith('cd_') || k.startsWith('cast_')) { const ab = ABIL[k.slice(k.indexOf('_') + 1)]; if (ab) gfx[k] = Math.min(gfx[k], (k.startsWith('cd_') ? ab.cd : ab.cast) * 0.5); }
    const gl = gearFxLines(gfx, p), fxl = gl.map((l, i) => `<div class="tt-stat${gl.dead.has(i) ? ' tt-dim' : ''}">• ${escapeHTML(l)}</div>`);
    // two tabs: the hero in its gear, and the numbers
    const tab = ['stats', 'looks'].includes(this.charTab) ? this.charTab : 'gear';
    const tabs = `<div class="tabs">${[['gear', 'Gear'], ['looks', 'Wardrobe'], ['stats', 'Stats']].map(([k, n]) => `<button class="tab ${tab === k ? 'on' : ''}" data-ctab="${k}">${n}</button>`).join('')}</div>`;
    $('.wb', w).innerHTML = tabs + (tab === 'looks' ? this.wardrobeHTML(p) : tab === 'gear' ? `<div class="charwin">
      <div class="eqcol">${['head', 'neck', 'chest', 'hands', 'ring'].map(slot).join('')}</div>
      <div class="char-model"><canvas id="char-model" width="560" height="480"></canvas></div>
      <div class="eqcol">${['legs', 'feet', 'weapon', 'offhand', 'ring2'].map(slot).join('')}</div>
    </div>` : `<div class="charstats">
      <div class="stats">
        <div><span>Health</span><b>${st.maxHp}</b></div><div><span>${cap(resName(p))}</span><b>${st.maxRes}</b></div>
        ${['str', 'agi', 'sta', 'int', 'spi'].map((k) => `<div><span>${STAT_NAMES[k]}</span><b>${st[k]}</b></div>`).join('')}
        <div><span>Armor</span><b>${st.armor}</b></div>
        <div><span>Damage reduction</span><b>${(armorDR(st.armor, p.level) * 100).toFixed(1)}%</b></div>
        <div><span>${p.cls === 'hunter' ? 'Ranged power' : 'Attack power'}</span><b>${p.cls === 'hunter' ? st.rap : st.ap}</b></div>
        <div><span>Weapon DPS</span><b>${dps.toFixed(1)}</b></div>
        <div><span>Spell power</span><b>${st.sp}</b></div>
        <div><span>Crit chance</span><b>${(st.crit * 100).toFixed(1)}% / ${(st.scrit * 100).toFixed(1)}%</b></div>
        <div><span>Dodge</span><b>${(st.dodge * 100).toFixed(1)}%</b></div>
      </div>
      <div class="small dim pad-t">${RACES[p.race].perk}</div>
      <div class="small dim">Kills: ${p.kills} · Deaths: ${p.deaths}</div>
      ${fxl.length ? `<div class="char-fx"><div class="ph sm">Gear effects</div>${fxl.join('')}</div>` : '<div class="small dim pad-t">Rare and better gear adds effects to your abilities; they are listed here.</div>'}
    </div>`);
    w.querySelectorAll('[data-ctab]').forEach((el) => { el.onclick = () => { if (this.charTab !== el.dataset.ctab) { this.charTab = el.dataset.ctab; SFX.play('click'); this.renderChar(); } }; });
    const model = $('#char-model',w);
    if (model) {
      const turn = h('<button class="btn sm turn-hero" type="button">Turn around</button>');
      model.parentElement.appendChild(turn);
      turn.onclick = () => {
        this.inspectLeft = !this.inspectLeft;
        this.drawCharModel(model,p);
      };
      this.drawCharModel(model,p);
    }
    if (tab === 'looks') this.bindWardrobe(w, p);
    w.querySelectorAll('[data-eq]').forEach((el) => { el.onclick = (e) => this.slotClick(e, 'eq', el.dataset.eq); el.oncontextmenu = (e) => { e.preventDefault(); unequipItem(p, el.dataset.eq); }; });
  },

  // The character in its current gear, standing on a lit floor. The canvas is
  // only drawn to, never read back (the Android app runs from file://).
  drawCharModel(cv, p) {
    if (!cv || typeof drawHumanoid !== 'function') return;
    const ctx = cv.getContext('2d');
    const W = cv.width, Hc = cv.height;
    ctx.clearRect(0, 0, W, Hc);
    const g = ctx.createRadialGradient(W / 2, Hc * 0.55, 10, W / 2, Hc * 0.55, W * 0.75);
    g.addColorStop(0, 'rgba(90, 80, 120, 0.55)'); g.addColorStop(1, 'rgba(10, 10, 16, 0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hc);
    const L = lookForPlayer(p);
    const H = 62 * (L.h || 1);
    const k = (Hc * 0.74) / H;
    const floor = Hc - 34;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath(); ctx.ellipse(W / 2, floor, H * k * 0.32, H * k * 0.06, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    const left = !!this.inspectLeft;
    // Leave room on the weapon side, even when showing the shield face.
    ctx.translate(W * (left ? .56 : .44), floor);
    ctx.scale(left ? -k : k, k);
    try { drawHumanoid(ctx, L, { t: 0.6, back:left, walk: 0, moving: false, atk: -1, cast: false, ranged: false }); } catch (e) { /* drawing is cosmetic */ }
    ctx.restore();
  },

  // ---------------------------------------------------------------- bags
  renderBags() {
    const p = Game.player, w = this.wins.bags;
    const cap = p.bags.length;
    $('.wt', w).textContent = `Bags (${cap - freeSlots(p)}/${cap})`;
    const vendor = !!this.wins.vendor, bank = !!this.wins.bank;
    const bagbar = `<div class="bagbar"><div class="slot bp" title="Backpack: ${BACKPACK} slots">${Icons.hasArt('bag6') ? `<img src="${Icons.getArt('bag6')}">` : '<span class="sl">Pack</span>'}<span class="cnt">${BACKPACK}</span></div>${p.bagSlots.map((b, j) => {
      return b ? `<div class="slot q${b.q}" data-bs="${j}" data-tip="bs:${j}"><img src="${itemIcon(b)}"><span class="cnt">${b.size}</span></div>` : `<div class="slot empty" data-tip="bs:${j}"><span class="sl">Bag</span></div>`;
    }).join('')}</div>`;
    $('.wb', w).innerHTML = `${bagbar}<div class="bags">${p.bags.map((it, i) => `<div class="slot ${it ? 'q' + it.q : 'empty'} ${it && it.kind === 'equip' && !canEquip(p, it) && isUpgrade(p, it) ? 'upg' : ''}" data-bag="${i}" ${it ? `data-tip="bag:${i}"` : ''}>${it ? `<img src="${itemIcon(it)}">${it.count > 1 ? `<span class="cnt">${it.count}</span>` : ''}` : ''}</div>`).join('')}</div>
      <div class="row bagfoot"><div class="money">${fmtMoneyHTML(p.money)}</div>${vendor ? '<button class="btn sm" id="sell-junk">Sell Junk</button>' : ''}${bank ? '<button class="btn sm" id="dep-mats">Deposit materials</button>' : ''}<button class="btn sm" id="sort-bags">Sort</button></div>
      <div class="small dim">${Input.touch ? 'Tap an item for options.' : 'Click an item for options, right-click to ' + (vendor ? 'sell' : bank ? 'deposit' : 'equip/use') + '.'} Bags you find go in the four bag slots on top.</div>`;
    w.querySelectorAll('[data-bag]').forEach((el) => {
      const i = +el.dataset.bag;
      el.onclick = (e) => this.slotClick(e, 'bag', i);
      el.oncontextmenu = (e) => { e.preventDefault(); if (!p.bags[i]) return; if (this.wins.vendor) sellItem(p, i); else if (this.wins.bank) bankDeposit(p, i); else useItem(p, i); this.hideTip(); };
    });
    w.querySelectorAll('[data-bs]').forEach((el) => {
      const j = +el.dataset.bs;
      el.onclick = (e) => this.slotClick(e, 'bs', j);
      el.oncontextmenu = (e) => { e.preventDefault(); unequipBag(p, j); this.hideTip(); };
    });
    const sj = $('#sell-junk', w); if (sj) sj.onclick = () => sellJunk(p);
    const dm = $('#dep-mats', w); if (dm) dm.onclick = () => { let n = 0; for (let i = 0; i < p.bags.length; i++) if (p.bags[i] && p.bags[i].kind === 'mat' && bankDeposit(p, i)) n++; if (!n) this.error('No materials to deposit'); };
    $('#sort-bags', w).onclick = () => sortBags(p);
  },

  slotClick(e, where, key) {
    const p = Game.player;
    const it = where === 'bag' ? p.bags[key] : where === 'bs' ? p.bagSlots[key] : where === 'bank' ? Bank.load()[key] : p.equip[key];
    if (!it) return;
    this.closeCtx();
    const actions = [];
    const gems = it.kind === 'equip' && (where === 'eq' || where === 'bag') && (it.sockets || []).some(Boolean);
    if (where === 'eq') actions.push(['Unequip', () => unequipItem(p, key)]);
    else if (where === 'bs') actions.push(['Remove bag', () => unequipBag(p, key)]);
    else if (where === 'bank') actions.push(['Take', () => bankWithdraw(p, key)]);
    else {
      if (it.kind === 'equip') actions.push(['Equip', () => equipItem(p, key)]);
      if (it.kind === 'equip' && it.slot === 'weapon' && !canOffhandWeapon(p, it)) actions.push(['Equip in off hand', () => equipOffhand(p, key)]);
      if (it.kind === 'bag') actions.push(['Equip bag', () => equipBag(p, key)]);
      if (it.kind === 'potion' || it.kind === 'elixir') actions.push([it.kind === 'elixir' ? 'Drink' : 'Use', () => useItem(p, key)]);
      if (it.kind === 'gem' || it.kind === 'setting') actions.push([it.kind === 'gem' ? 'Set in a socket' : 'Add a socket', () => useItem(p, key)]);
      if (it.kind === 'recipe') actions.push(['Learn', () => useItem(p, key)]);
      if (it.kind === 'food') actions.push(['Eat', () => useItem(p, key)]);
      if (this.wins.bank) actions.push(['Deposit', () => bankDeposit(p, key)]);
      if (this.wins.vendor) actions.push([`Sell (${fmtMoney(itemPrice(it) * (it.count || 1))})`, () => sellItem(p, key)]);
      actions.push(['Destroy', () => this.confirm(`Destroy ${it.name}?`, () => destroyItem(p, key))]);
    }
    if (gems) actions.splice(1, 0, ['Remove gems', () => unsocket(p, { where, key })]);
    actions.push(['Cancel', () => {}]);
    const compare = where === 'bag' || where === 'bank' ? wornItem(p, it) : null;
    const el = h(`<div class="ctx panel"><div class="ctx-tip">${itemTooltipHTML(it, p, compare)}</div><div class="ctx-acts"></div></div>`);
    const acts = $('.ctx-acts', el);
    for (const [label, fn] of actions) { const b = h(`<button class="btn sm">${escapeHTML(label)}</button>`); b.onclick = () => { this.closeCtx(); fn(); }; acts.appendChild(b); }
    this.root.appendChild(el);
    this.fitCard(el, $('.ctx-tip', el));
    this.ctxEl = el;
    this.hideTip();
    const r = this.toLocal(e.clientX, e.clientY);
    el.style.left = clamp(r.x + 10, 4, VW - el.offsetWidth - 4) + 'px';
    el.style.top = clamp(r.y - 40, 4, STAGE_H - el.offsetHeight - 4) + 'px';
  },
  // An item card taller than the screen flows into two columns, the comparison on the right; one
  // still too tall (a set piece, with its set list) lets the columns balance; and a card taller
  // even then shows from its top and scrolls (a tap menu; a hover tip is cut at the bottom).
  fitCard(el, body) {
    const max = STAGE_H - 8;
    if (el.offsetHeight <= max) return;
    el.classList.add('cols');
    if (el.offsetHeight <= max) return;
    el.classList.add('flow');
    if (el.offsetHeight <= max || !body) return;
    el.classList.remove('cols', 'flow');
    body.classList.add('scroll');
    body.style.maxHeight = Math.max(120, max - (el.offsetHeight - body.offsetHeight)) + 'px';
  },
  closeCtx() { if (this.ctxEl) { this.ctxEl.remove(); this.ctxEl = null; } },
  toLocal(cx, cy) { const r = document.getElementById('stage').getBoundingClientRect(); const s = r.width / VW; return { x: (cx - r.left) / s, y: (cy - r.top) / s }; },

  // ---------------------------------------------------------------- tooltips
  onHover(e) {
    if (Input.touch) return;
    const el = e.target.closest('[data-tip]');
    if (!el) return;
    const p = Game.player;
    const k = el.dataset.tip;
    let html = '';
    if (k === 'attack') html = `<div class="tt-name">Attack</div><div>Start attacking your target with your ${CLASSES[p.cls].auto.ranged ? 'ranged weapon' : 'weapon'}.</div><div class="tt-dim">Key: R</div>`;
    else if (k.startsWith('ab:')) html = abilityTooltip(p, ABIL[k.slice(3)]);
    else if (k.startsWith('tal:')) {
      const t = TALENT_BY_ID[k.slice(4)], r = talentRank(p, t.id), gb = talentBonus(p, t.id), blk = talentBlock(p, t.id), sk = t.kind === 'skill';
      const now = r && !(sk && r === 1) ? `<div>${t.desc(r + gb)}</div>` : '';
      html = `<div class="tt-name">${t.name}</div><div class="tt-dim">${sk ? `Skill · ${r}/${t.max} points` : t.kind === 'up' ? `Upgrade of ${ABIL[t.ab].name}` : `Rank ${r}/${t.max}`}${gb ? ` <span class="tt-good">+${gb} from gear</span>` : ''}</div>${sk ? `<div class="tt-dim">${abilityMeta(p, ABIL[t.ab])}</div><div>${abilityDesc(p, ABIL[t.ab], knowsAbility(p, ABIL[t.ab]) ? 0 : 1)}</div>` : ''}${now}${r < t.max ? `<div${r ? ' class="tt-dim"' : ''}>${r ? 'Next: ' : ''}${t.desc(r + 1)}</div>` : ''}${blk && blk !== 'Fully learned' ? `<div class="tt-bad">${blk}</div>` : '<div class="tt-dim">Select for details</div>'}`;
    }
    else if (k === 'recall') html = `<div class="tt-name">Town Portal</div><div>Return to ${escapeHTML(SCREENS[recallHub(Game.player)].name)} after a short channel. Moving breaks it off.</div><div class="tt-dim">Key: 9 · not in combat</div>`;
    else if (k.startsWith('pot:')) html = `<div class="tt-name">${k.endsWith('hp') ? 'Healing' : 'Mana'} Potion</div><div>Drink your strongest ${k.endsWith('hp') ? 'healing' : 'mana'} potion.</div><div class="tt-dim">Key: ${k.endsWith('hp') ? '7' : '8'} · buy more from merchants</div>`;
    else if (k.startsWith('bag:')) { const it = p.bags[+k.slice(4)]; if (it) html = itemTooltipHTML(it, p, wornItem(p, it)); }
    else if (k.startsWith('eq:')) { const it = p.equip[k.slice(3)]; if (it) html = itemTooltipHTML(it, p, null); }
    else if (k.startsWith('rw:')) { const it = this.rewardItems && this.rewardItems[+k.slice(3)]; if (it) html = itemTooltipHTML(it, p, wornItem(p, it)); }
    else if (k.startsWith('buy:')) { const e = k.slice(4), it = vendorItem(e); html = (it.kind === 'tool' ? `<div class="tt-name">${it.name}</div><div>Tool for ${PROFS[TOOLS[it.tool].prof].name}. You keep it for good: it takes no bag slot.</div>` : itemTooltipHTML(it, p)) + `<div class="tt-price">Buy: ${fmtMoneyHTML(vendorPrice(e))}</div>`; }
    else if (k.startsWith('bs:')) { const b = p.bagSlots[+k.slice(3)]; html = b ? itemTooltipHTML(b, p) + '<div class="tt-dim">Right-click (or tap) to take it off. It must be empty.</div>' : '<div class="tt-name">Empty bag slot</div><div>Use a bag from your inventory to put it here. Creatures drop bags, and town merchants sell them.</div>'; }
    else if (k.startsWith('bank:')) { const it = Bank.load()[+k.slice(5)]; if (it) html = itemTooltipHTML(it, p, wornItem(p, it)) + '<div class="tt-dim">Click to take it.</div>'; }
    else if (k.startsWith('mat:')) { const m = MATS[k.slice(4)]; html = itemTooltipHTML(makeMat(m.id, 1), p); }
    else if (k.startsWith('lg:')) html = this.legendTip(k.slice(3));
    if (!html) return;
    this.showTip(html, e.clientX, e.clientY);
  },
  // `side`: a window the card should stand clear of (beside it, level with the tap) where there is room
  showTip(html, cx, cy, side) {
    const t = this.tip;
    t.innerHTML = html; t.classList.remove('hidden', 'cols', 'flow'); t.style.left = t.style.top = '0px'; // measured at full width
    this.fitCard(t, null);
    const r = this.toLocal(cx, cy);
    const w = t.offsetWidth, hh = t.offsetHeight;
    if (side) {
      const b = side.getBoundingClientRect(), a = this.toLocal(b.left, b.top), z = this.toLocal(b.right, b.bottom);
      const x = VW - z.x - 12 >= w ? z.x + 8 : a.x - 12 >= w ? a.x - 8 - w : null;
      if (x != null) { t.style.left = x + 'px'; t.style.top = clamp(r.y - hh / 2, 4, STAGE_H - hh - 4) + 'px'; return; }
    }
    t.style.left = clamp(r.x + 16, 4, VW - w - 4) + 'px';
    t.style.top = clamp(r.y - hh - 10, 4, STAGE_H - hh - 4) + 'px';
  },
  hideTip() { this.tip.classList.add('hidden'); },

  // ---------------------------------------------------------------- quest log
  renderQuests() {
    const p = Game.player, w = this.wins.quests;
    const ids = Object.keys(p.quests);
    $('.wt', w).textContent = `Quest Log (${ids.length})`;
    if (!this.qsel || !p.quests[this.qsel]) this.qsel = ids[0];
    const q = this.qsel && QUESTS[this.qsel];
    $('.wb', w).innerHTML = `<div class="qlog"><div class="ql-list">${ids.length ? ids.map((id) => `<div class="ql-row ${id === this.qsel ? 'sel' : ''} ${questIsComplete(p, QUESTS[id]) ? 'done' : ''}" data-q="${id}">${p.quests[id].pinned ? '◆ ' : ''}<span style="color:${conColor(QUESTS[id].lvl, p.level)}">[${QUESTS[id].lvl}]</span> ${escapeHTML(QUESTS[id].name)}</div>`).join('') : '<div class="dim pad">No active quests. Look for NPCs with a yellow <b class="gold-t">!</b></div>'}
      <div class="small dim pad-t">Completed: ${p.done.size}</div></div>
      <div class="ql-detail">${q ? questDetailHTML(p, q, true) + `<div class="row"><button class="btn sm" id="ql-pin">${p.quests[q.id].pinned ? 'Unpin' : 'Pin objective'}</button><button class="btn sm" id="ql-ab">Abandon</button></div>` : ''}</div></div>`;
    w.querySelectorAll('[data-q]').forEach((el) => (el.onclick = () => { this.qsel = el.dataset.q; this.renderQuests(); }));
    const pin = $('#ql-pin', w);
    if (pin) pin.onclick = () => {
      const wanted = !p.quests[q.id].pinned;
      for (const id of ids) delete p.quests[id].pinned;
      if (wanted) p.quests[q.id].pinned = true;
      this.renderTracker(); this.renderQuests(); Game.save();
    };
    const ab = $('#ql-ab', w); if (ab) ab.onclick = () => this.confirm(`Abandon "${q.name}"?`, () => abandonQuest(p, q.id));
    this.bindRewardTips(w, q);
  },

  bindRewardTips(w, q) {
    if (!q) return;
    const r = questRewards(Game.player, q);
    this.rewardItems = r.items;
    w.querySelectorAll('[data-rw]').forEach((el) => {
      const i = +el.dataset.rw;
      // a tap at a turn-in chooses the reward; on a phone it also shows the piece's card, held up
      // against what is worn (a second tap on the chosen one puts the card away)
      el.onclick = (e) => {
        if (this.detail && this.detail.mode === 'turnin') {
          const again = this.choice === i;
          this.choice = i; this.renderNPC();
          if (!Input.touch) return;
          if (again && !this.tip.classList.contains('hidden')) { this.hideTip(); return; }
        } else if (!Input.touch) return;
        this.showTip(itemTooltipHTML(r.items[i], Game.player, wornItem(Game.player, r.items[i])), e.clientX, e.clientY, w);
      };
    });
  },

  // ---------------------------------------------------------------- spellbook
  // Abilities, their ranks, and which four sit on the skill wheel: the number
  // buttons on a row put that ability on that wheel button (swapping places
  // with whatever was there); pressing its own number again takes it off.
  renderSpells() {
    const p = Game.player, w = this.wins.spells;
    if (!w) return;
    const wb = $('.wb', w), st = wb.scrollTop;
    $('.wt', w).textContent = `${CLASSES[p.cls].name} Abilities`;
    const wheel = p.slots.map((id, i) => `<div class="sw-slot ${id ? '' : 'empty'}" data-tip="${id ? 'ab:' + id : ''}">${id ? `<img src="${Icons.ability(ABIL[id])}">` : ''}<span>${i + 1}</span></div>`).join('');
    wb.innerHTML = `<div class="sw-head"><div class="sw-wheel">${wheel}</div><div class="small dim">Your skill wheel. Use the number buttons on an ability to put it on the wheel.</div></div>
      <div class="spells">${playerAbilities(p).map((ab) => {
        const known = knowsAbility(p, ab), rk = abilityRank(p, ab), max = abilityRanks(ab).length, at = p.slots.indexOf(ab.id);
        const rank = known ? `<span class="rank">Rank ${rk}${max > 1 ? '/' + max : ''}</span>` : `<span class="dim small">· ${ab.talent ? 'a deep skill of the Skill Tree, from level ' + ab.lvl : p.level < ab.lvl ? 'learned in the Skill Tree at level ' + ab.lvl : 'learn it in the Skill Tree'}</span>`;
        const slots = known ? `<div class="sw-btns">${[0, 1, 2, 3].map((i) => `<button class="sw-b ${at === i ? 'on' : ''}" data-ab="${ab.id}" data-i="${i}">${i + 1}</button>`).join('')}</div>` : '';
        return `<div class="sp-row ${known ? '' : 'locked'} ${this.spellFocus === ab.id ? 'focus' : ''}"><img src="${Icons.ability(ab)}"><div class="sp-txt"><div class="sp-n">${ab.name} ${rank}</div><div class="small">${abilityMeta(p, ab)}</div><div class="small">${abilityDesc(p, ab, known ? 0 : 1)}</div></div>${slots}</div>`;
      }).join('')}</div>
      <div class="small dim pad-t">New abilities are learned in the Skill Tree; stronger ranks are taught by the Class Trainer in every town. ${classTips(p)}</div>`;
    wb.querySelectorAll('.sw-b').forEach((b) => (b.onclick = () => { SFX.play('click'); const i = +b.dataset.i; slotAbility(p, i, p.slots[i] === b.dataset.ab ? null : b.dataset.ab); }));
    wb.scrollTop = st;
    // come from a talent's "Put on wheel": that ability's row is lit and brought into view once
    if (this.spellFocusScroll) { this.spellFocusScroll = false; const row = wb.querySelector('.sp-row.focus'); if (row) scrollToMiddle(wb, row); }
  },

  // ---------------------------------------------------------------- the Skill Tree
  // Inspect one tier at a time. Selecting never spends, even on desktop.
  renderTalents() {
    const p = Game.player, w = this.wins.talents;
    if (!w) return;
    const trees = TALENTS[p.cls], nodes = SKILL_NODES[p.cls];
    const free = talentsUnspent(p);
    $('.wt', w).textContent = `${CLASSES[p.cls].name} Skill Tree`;
    if (!this.tsel || !TALENT_BY_ID[this.tsel] || TALENT_BY_ID[this.tsel].cls !== p.cls || !nodes.includes(TALENT_BY_ID[this.tsel])) this.tsel = nodes[0].id;
    const node = (t, extra = '') => {
      const r = talentRank(p, t.id), blk = talentBlock(p, t.id);
      const off = r === 0 && blk && blk !== 'No points left' && !blk.startsWith('Next point');
      const big = t.kind === 'key' || (t.kind === 'skill' && ABIL[t.ab].talent);
      // idle: learned, but every ability it works through is off the skill wheel
      return `<div class="tn ${t.kind} ${extra} ${r ? 'has' : ''} ${r >= t.max ? 'max' : ''} ${off ? 'off' : ''} ${big ? 'cap' : ''} ${this.tsel === t.id ? 'sel' : ''} ${!blk ? 'can' : ''} ${talentIdle(p, t) ? 'idle' : ''}" data-tal="${t.id}" role="button" tabindex="0"><img src="${skillNodeIcon(t)}">${t.kind === 'up' ? `<b class="up-l">${skillUpLetter(t)}</b>` : ''}<span class="rk">${r}/${t.max}${talentBonus(p, t.id) ? `<i class="rk-g">+${talentBonus(p, t.id)}</i>` : ''}</span></div>`;
    };
    const named = u => `<div class="st-named">${node(u)}<span>${u.name}</span></div>`;
    const card = sk => {
      const ups = nodes.filter(u => u.upOf === sk.id);
      return `<div class="st-path ${talentRank(p,sk.id) >= 2 ? 'lit' : ''}">
        ${named(sk)}<div class="st-fork">${ups.map(u => node(u)).join('')}</div></div>`;
    };
    const section = i => {
      const skills = nodes.filter(u => u.kind === 'skill' && u.tier === i);
      const passives = trees.map(tr => {
        const mine = nodes.filter(u => u.tier === i && u.tree === tr.id && ['passive','key'].includes(u.kind));
        if (!mine.length) return '';
        return `<div class="st-branch"><div class="st-branch-title">${tr.name} · ${treeSpent(p,tr.id)}</div>
          <div class="st-pair">${mine.map(named).join(mine[0].pick ? '<small>or</small>' : '')}</div></div>`;
      }).join('');
      const links = i === 2 ? `<div class="st-branch"><div class="st-branch-title">Skill links · choose one</div>
        <div class="st-pair">${nodes.filter(u => u.kind === 'link').map(named).join('')}</div></div>` : '';
      return `${skills.length ? `<div class="st-paths">${skills.map(card).join('')}${links}</div>` : ''}
        ${passives ? `<div class="st-branches">${passives}</div>` : ''}`;
    };
    const t = TALENT_BY_ID[this.tsel];
    const r = talentRank(p, t.id), blk = talentBlock(p, t.id);
    migrateTalentSets(p.ch);
    const act = p.ch.activeSet;
    const offWheel = r ? talentOffWheel(p, t) : []; // only for a node learned: one not learned asks nothing yet
    const swap = !r && pickHeld(p, t); // the other of a pair is learned: trade it in place
    const kind = t.kind === 'link' ? 'skill link · choose one' : t.kind === 'skill' ? `skill · ${r}/${t.max} points` : t.kind === 'up' ? `upgrade of ${ABIL[t.ab].name} · choose one of two` : t.kind === 'key' ? 'key passive · one per hero' : `passive · ${trees.find((x) => x.id === t.tree).name} · rank ${r}/${t.max}${t.pick ? ' · choose one of two' : ''}`;
    const sab = t.kind === 'skill' ? ABIL[t.ab] : null;
    const tab = i => {
      const need = SKILL_TIER_REQ[i], have = tierSpent(p,i);
      const count = nodes.filter(u => u.tier === i).reduce((sum,u) => sum + nodeSpent(u,talentRank(p,u.id)),0);
      return `<button data-tier="${i}" class="${i === t.tier ? 'current' : ''}">${SKILL_TIERS[i]}
        <small>${have < need ? have + '/' + need + ' prior points' : count + ' invested'}</small></button>`;
    };
    const related = nodes.filter(u => u !== t && (
      (t.pick && t.pick === u.pick) || u.upOf === t.id || t.upOf === u.id ||
      (t.kind === 'skill' && talentTargets(u).includes(t.ab)) ||
      (u.kind === 'skill' && talentTargets(t).includes(u.ab)) || (t.cap && u.cap)));
    const plan = w._plan;
    const info = plan ? `<div class="st-detail"><b>${trees[plan.index].name}</b>
      <div>Preview · ${plan.cost} points</div></div>
      <div class="ti-b">${plan.changes.map(([u,n]) => `<div class="st-change">${u.name}<b>+${n}</b></div>`).join('')}</div>
      <div class="st-actions"><button class="btn" id="plan-back">Cancel</button><button class="btn gold" id="plan-use">Apply build</button></div>` :
      `<div class="st-detail"><img src="${skillNodeIcon(t)}"><div><b>${t.name}</b><div class="small dim">${kind}</div></div></div>
      <div class="ti-b">
        ${talentBonus(p,t.id) ? `<div class="tt-good">+${talentBonus(p,t.id)} from gear</div>` : ''}
        ${sab ? `<div class="small dim">${abilityMeta(p, sab)}</div><div class="small">${abilityDesc(p, sab, knowsAbility(p, sab) ? 0 : 1)}</div>` : ''}
        ${r && !(t.kind === 'skill' && r === 1) ? `<div>${t.desc(r + talentBonus(p, t.id))}</div>` : ''}
        ${r < t.max ? `<div class="${r ? 'dim' : ''}">${r ? (t.kind === 'skill' ? 'Next point: ' : 'Next rank: ') : ''}${t.desc(r + 1)}</div>` : ''}
        ${blk && blk !== 'Fully learned' ? `<div class="tt-bad small">${blk}</div>` : ''}
        ${t.tree && masteryText(t.tree) ? `<div class="tt-good">${masteryText(t.tree)} · ${Math.min(treeSpent(p,t.tree), MASTERY_CAP)}/${MASTERY_CAP}</div>` : ''}
        ${offWheel.length ? `<div class="ti-wheel">${offWheel.map((id) => `<span>${ABIL[id].name} is not on your skill wheel</span><button class="btn sm" data-wheel="${id}">Put on wheel</button>`).join('')}</div>` : ''}
        ${related.length ? `<div class="st-related">Connected talents</div>${related.map(u=>`<button data-jump="${u.id}"><img src="${skillNodeIcon(u)}"><span>${u.name}${u.pick && u.pick === t.pick ? '<small>' + u.desc(1) + '</small>' : ''}</span></button>`).join('')}` : ''}
      </div><div class="st-actions">
        ${nodeSpent(t,r) ? '<button class="btn" id="tal-minus">Refund 1</button>' : ''}
        ${swap ? `<button class="btn gold" id="tal-switch" ${linkRequirement(p,t) ? 'disabled' : ''}>Switch</button>` : `<button class="btn gold" id="tal-learn" ${blk ? 'disabled' : ''}>${r >= t.max ? 'Max rank' : r ? 'Rank up' : 'Learn'}</button>`}
      </div>`;
    $('.wb', w).innerHTML = `<div class="tal st">
      <div class="tal-top">${classPortrait(p.cls)}<span class="tal-pts"><b class="gold-t big-n">${free}</b> available <span class="dim small">· ${talentSpent(p)} spent</span></span>
        <span class="tal-sets">${p.ch.talentSets.map((_, i) => `<button class="btn sm tal-set ${i === act ? 'on' : ''}" data-set="${i}">Build ${i + 1}</button>`).join('')}</span>
        <button class="btn sm" id="tal-reset" ${talentSpent(p) ? '' : 'disabled'}>Free reset</button></div>
      <div class="st-map"><div class="st-nav">${SKILL_TIERS.map((_,i)=>tab(i)).join('')}</div>
        <div class="st-content">${section(t.tier)}</div>
        <div class="tal-fill"><span class="dim small">Preview build</span>${trees.map((tr,i)=>`<button class="btn sm tal-fb" data-fill="${i}" ${free && treeCanTake(p,i) ? '' : 'disabled'}><img src="${Icons.tree(p.cls,tr)}">${tr.name}</button>`).join('')}</div>
      </div><aside class="tal-info">${info}</aside></div>`;
    const select = id => { this.hideTip(); w._plan = null; this.tsel = id; SFX.play('click'); this.renderTalents(); };
    for (const el of w.querySelectorAll('[data-tier]')) el.onclick = () => select(nodes.find(u => u.tier === +el.dataset.tier).id);
    for (const el of w.querySelectorAll('[data-jump]')) el.onclick = () => select(el.dataset.jump);
    for (const el of w.querySelectorAll('[data-tal]')) {
      el.onclick = () => select(el.dataset.tal);
      el.onkeydown = e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault(); e.stopPropagation(); select(el.dataset.tal);
        $('.tn.sel',w).focus({preventScroll:true});
      };
      el.setAttribute('aria-label', TALENT_BY_ID[el.dataset.tal].name);
    }
    if ($('#tal-minus',w)) $('#tal-minus',w).onclick = () => {
      const err = refundTalent(p,t.id);
      if (err) return this.talNote(err);
      Game.save(); this.dirty(); select(t.id);
      if (this.wins.spells) this.renderSpells();
      if (this.wins.char) this.renderChar();
    };
    if ($('#tal-learn', w)) $('#tal-learn', w).onclick = () => this.learnSel();
    if ($('#tal-switch', w)) $('#tal-switch', w).onclick = () => {
      const err = switchPick(p, t.id);
      if (err) { this.error(err); return this.talNote(err); }
      Game.save(); SFX.play('quest'); spawnFx('glow', p.x, p.y, { color: '#ffd25a' });
      this.renderTalents(); if (this.wins.char) this.renderChar(); this.dirty();
      this.talNote(`${t.name} takes the place of ${swap.name}`, 'info');
    };
    $('#tal-reset', w).onclick = () => {
      if (inCombat(p)) { this.error('Cannot reset the Skill Tree in combat'); return this.talNote('Cannot reset the Skill Tree in combat'); }
      this.confirm(`Unlearn every skill and passive of Build ${act + 1} and get its points back? Trained ranks and the other build are kept.`, () => { w._plan = null; resetTalents(p); Game.save(); SFX.play('close'); this.renderTalents(); this.dirty(); });
    };
    // Simulate on isolated ranks and wheel. No auras, pets, saves or UI events are touched.
    for (const b of w.querySelectorAll('[data-fill]')) b.onclick = () => {
      const index = +b.dataset.fill;
      const draft = { cls:p.cls, level:p.level, talents:{...p.talents}, slots:p.slots.slice(), ranks:{...p.ranks}, equip:p.equip };
      autoTalents(draft,index,false);
      const changes = nodes.map(u => [u,talentRank(draft,u.id)-talentRank(p,u.id)]).filter(([,n])=>n>0);
      w._plan = { index, changes, cost: talentSpent(draft)-talentSpent(p), level:p.level };
      this.renderTalents();
    };
    if (plan) {
      $('#plan-back',w).onclick = () => select(t.id);
      $('#plan-use',w).onclick = () => {
      w._plan = null;
      if (plan.level !== p.level || !fillTalentTree(p,plan.index)) { this.renderTalents(); return this.talNote('Build changed. Preview again.'); }
      Game.save(); SFX.play('levelup'); spawnFx('glow', p.x, p.y, { color: '#ffd25a' });
      this.renderTalents(); if (this.wins.char) this.renderChar(); if (this.wins.spells) this.renderSpells(); this.dirty();
      // the fill may have learned talents that work through abilities left off the wheel
      const idle = nodes.filter((u) => talentIdle(p, u)).length;
      if (idle) this.talNote(`${idle} node${idle > 1 ? 's work' : ' works'} through abilities not on your wheel (amber dot)`, 'info');
      };
    }
    w.querySelectorAll('[data-set]').forEach((b) => (b.onclick = () => {
      const i = +b.dataset.set;
      if (i === p.ch.activeSet) return;
      w._plan = null;
      const err = swapTalentSet(p, i);
      if (err) { this.error(err); return this.talNote(err); }
      Game.save(); SFX.play('equip');
      const why = p.talentsWereReset && (p.talentResetWhy || 'the skill tree changed');
      this.talentsRefunded(600);
      this.renderTalents(); if (this.wins.char) this.renderChar(); if (this.wins.spells) this.renderSpells(); this.dirty();
      if (why) this.talNote(`Build ${i + 1} was given back: ${why}`, 'info');
      else if (!talentSpent(p)) this.talNote(`Build ${i + 1} is empty: spend its points. Build ${act + 1} is kept.`, 'info');
    }));
    // with a free slot the ability goes straight onto the wheel; else Spells opens on its row
    w.querySelectorAll('[data-wheel]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.wheel, i = p.slots.indexOf(null);
      SFX.play('click');
      if (i >= 0) { slotAbility(p, i, id); this.renderTalents(); if (this.wins.spells) this.renderSpells(); return this.talNote(`${ABIL[id].name} is on your skill wheel`, 'info'); }
      this.spellFocus = id; this.spellFocusScroll = true; this.openWin('spells'); this.returnTo = 'talents';
    }));
  },
  // A short note in the window's title bar: the HUD's messages sit behind an open window.
  talNote(msg, kind) {
    const top = this.wins.talents && $('.wh', this.wins.talents);
    if (!top) return;
    let n = $('.tal-note', top);
    if (!n) { n = h('<div class="tal-note"></div>'); top.appendChild(n); }
    n.textContent = msg; n.className = `tal-note ${kind || ''}`;
    clearTimeout(this.talNoteT); this.talNoteT = setTimeout(() => n.classList.add('fade'), 2200);
  },
  learnSel() {
    const p = Game.player;
    const err = learnTalent(p, this.tsel);
    if (err) { this.error(err); return; }
    SFX.play('quest');
    spawnFx('glow', p.x, p.y, { color: '#ffd25a' });
    Game.save();
    this.renderTalents();
    if (this.wins.char) this.renderChar();
    if (this.wins.spells) this.renderSpells();
    this.dirty();
  },

  // ---------------------------------------------------------------- map
  renderMap() {
    const p = Game.player, w = this.wins.map;
    $('.wt', w).textContent = 'Map of Embervale';
    const cur = Game.screen.cave ? caveExit(Game.screen) : Game.screen.id;
    const mk = mapMarks(p), goal = this.mapGoal;
    const rows = ZONE_ORDER.map((zid) => {
      const z = ZONES[zid];
      const chain = zoneChain(zid);
      const cells = chain.map((id, i) => {
        const s = SCREENS[id];
        // doors: a cave below (⤓), or a side road (⤷) to the maps listed at the end of the row; a cave
        // that holds a quest's work is lit
        const doors = (s.objects || []).filter((o) => o.t === 'door' && SCREENS[o.to] && (SCREENS[o.to].cave || SCREENS[o.to].fish || (SCREENS[o.to].side && !s.side)))
          .map((o) => [(SCREENS[o.to].fish ? '≈ ' : SCREENS[o.to].cave ? '⤓ ' : '⤷ ') + SCREENS[o.to].name, SCREENS[o.to].fish ? 'fishd' : mk.caves.has(o.to) ? 'tgt' : '']);
        const sep = i === 0 ? '' : s.side && !SCREENS[chain[i - 1]].side ? '<b>⤷</b>' : '<b>›</b>';
        const m = mk.cells[id];
        const marks = m ? `<i class="mk">${m.obj ? '<u class="mk-o">◆</u>' : ''}${m.turn ? `<u class="mk-q ${m.turn}">?</u>` : ''}${m.avail ? `<u class="mk-q ${m.avail}">!</u>` : ''}</i>` : '';
        return `${sep}<div class="mc ${id === cur ? 'here' : ''} ${s.safe ? 'town' : ''} ${s.side ? 'side' : ''} ${s.fish ? 'fish' : ''} ${id === goal ? 'goal' : ''}" title="${escapeHTML(s.name)}">${marks}<span>${escapeHTML(s.name)}</span>${doors.map(([d, c]) => `<em${c ? ` class="${c}"` : ''}>${escapeHTML(d)}</em>`).join('')}</div>`;
      }).join('');
      return `<div class="mz ${zid === Game.screen.zone ? 'cur' : ''}"><div class="mz-n" style="color:${conColor(Math.round((z.lvl[0] + z.lvl[1]) / 2), p.level)}">${z.name} <small>${z.lvl[0]}-${z.lvl[1]}</small></div><div class="mz-cells">${cells}</div><div class="small dim">${z.blurb}</div></div>`;
    }).join('');
    $('.wb', w).innerHTML = `<div class="map-key"><span><u class="mk-o">◆</u> your quests' work</span><span><u class="mk-q">!</u> a new quest</span><span><u class="mk-q">?</u> ready to hand in</span></div><div class="map">${rows}</div><div class="small dim pad-t">Brightvale and Scorchfield both lead to Greywood Forest. The road from Scorchfield's Canyon Road joins at the Forest Edge.</div>`;
    // opened on a place (the endgame pill): it is brought into view, else the hero's own map
    const at = $(goal ? '.mc.goal' : '.mc.here', w);
    if (at) scrollToMiddle($('.wb', w), at);
  },

  // ---------------------------------------------------------------- menu
  renderMenu() {
    const w = this.wins.menu, p = Game.player, fight = inCombat(p); // the paused world keeps its fight: the way home waits it out
    w.classList.add('gm');
    $('.wt', w).textContent = 'Paused'; // the menu holds the world still (syncPause)
    $('.wb', w).innerHTML = `<div class="gm-body">
      <div class="gm-card"><canvas class="gm-bust" width="320" height="400"></canvas>
        <div class="gm-name"><span>${escapeHTML(p.name)}</span></div><div class="gm-lv">${p.level}</div></div>
      <div class="gm-btns">
        <button class="gbtn" id="m-resume">Resume</button>
        <button class="gbtn" id="m-help">Controls & Help</button>
        ${Input.touch ? '' : '<button class="gbtn" id="m-keys">Key Bindings</button>'}
        <button class="gbtn" id="m-unstuck"${fight ? ' disabled' : ''}>Return to Town${fight ? '<small>after the fight</small>' : ''}</button>
        ${IS_APP ? '' : '<button class="gbtn" id="m-fs">Fullscreen</button>'}
        <button class="gbtn gold" id="m-quit">Save & Exit</button></div>
      <div class="gm-set"><div class="gm-sh">Settings</div>${this.settingsHTML()}</div></div>`;
    this.drawBust($('.gm-bust', w), p);
    fitLine($('.gm-name', w), 8); // the name on the middle of the card's scroll, a long one smaller
    this.bindSettings(w);
    $('#m-resume', w).onclick = () => this.closeWin('menu');
    if ($('#m-keys', w)) $('#m-keys', w).onclick = () => this.openKeys();
    $('#m-help', w).onclick = () => { this.closeWin('menu'); this.intro(Game.player, true, 'menu'); };
    if ($('#m-fs', w)) $('#m-fs', w).onclick = () => {
      try {
        const r = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        if (r && r.catch) r.catch(() => this.error('Fullscreen is not available here'));
      } catch (e) { this.error('Fullscreen is not available here'); }
    };
    $('#m-unstuck', w).onclick = () => { const p = Game.player; if (inCombat(p)) return; this.closeAll(); Game.goScreen(p.lastHub, 120); }; // a dialog left beneath the menu closes too
    $('#m-quit', w).onclick = () => { Game.quit(); this.root.querySelectorAll('.hud, .win, .touch').forEach((e) => e.remove()); this.wins = {}; this.hud = null; this.showTitle(); };
  },

  // The settings, shared by the game menu and the character screen: painted switches for effects
  // and music, a volume slider, then the comfort switches (COMFORT_ROWS, kept in Settings).
  settingsHTML() {
    const comfort = COMFORT_ROWS.filter((r) => !r.show || r.show()).map((r) => `<div class="gm-row"><span>${r.label}</span><button class="gm-sw" data-c="${r.k}"></button></div>`).join('');
    return `<div class="gm-sound"><div class="gm-row"><span>Sound Effects</span><button class="gm-sw" data-k="sfx"></button></div>
      <div class="gm-row"><span>Music</span><button class="gm-sw" data-k="mus"></button></div>
      <label class="gm-row gm-mix"><span>Score</span><input type="range" aria-label="Music volume" min="0" max="100" value="${Math.round(SFX.musicLevel*100)}"></label>
      <div class="gm-row gm-vol"><span>Master</span><div class="gm-slider"><div class="gm-fill"></div><div class="gm-knob"></div></div></div></div>
      <div class="gm-comfort">${comfort}</div>
      <div class="gm-gfx"><div class="gm-row"><span>Graphics</span></div><div class="gm-seg">${GFX_LEVELS.map((g) => `<button data-g="${g}"><span class="gl">${g[0].toUpperCase() + g.slice(1)}</span><span class="gs">${g === 'medium' ? 'Med' : g[0].toUpperCase() + g.slice(1)}</span></button>`).join('')}</div></div>`;
  },
  bindSettings(el) {
    const sws = el.querySelectorAll('.gm-sw[data-k]'), cws = el.querySelectorAll('.gm-sw[data-c]');
    const show = () => {
      for (const b of sws) b.classList.toggle('on', b.dataset.k === 'sfx' ? SFX.enabled : SFX.musicOn);
      for (const b of cws) b.classList.toggle('on', !!Settings[b.dataset.c]);
    };
    for (const b of sws) b.onclick = () => { if (b.dataset.k === 'sfx') SFX.setSfx(!SFX.enabled); else SFX.setMusic(!SFX.musicOn); SFX.play('click'); show(); };
    for (const b of cws) b.onclick = () => {
      const r = COMFORT_ROWS.find((x) => x.k === b.dataset.c);
      Settings[r.k] = !Settings[r.k]; saveSettings();
      if (r.then) r.then();
      SFX.play('click'); show();
    };
    // Graphics: Low, Medium or High (js/util.js gfxDpr); the canvas is sized again for it at once
    const gbs = el.querySelectorAll('.gm-seg button');
    const showG = () => { for (const b of gbs) b.classList.toggle('on', b.dataset.g === Settings.gfx); };
    for (const b of gbs) b.onclick = () => {
      if (Settings.gfx === b.dataset.g) return;
      Settings.gfx = b.dataset.g; saveSettings();
      if (typeof clearPoseCache === 'function') clearPoseCache();
      Render.resize();
      SFX.play('click'); showG();
    };
    showG();
    show();
    const musicLevel = $('.gm-mix input', el);
    musicLevel.oninput = () => SFX.setMusicLevel(+musicLevel.value/100);
    const sl = $('.gm-slider', el);
    if (!sl) return;
    const paint = () => { const v = SFX.volume * 100; $('.gm-fill', sl).style.width = v + '%'; $('.gm-knob', sl).style.left = v + '%'; };
    const set = (e) => { const r = sl.getBoundingClientRect(); SFX.setVolume(clamp((e.clientX - r.left) / r.width, 0, 1)); paint(); };
    sl.onpointerdown = (e) => { e.preventDefault(); sl.setPointerCapture(e.pointerId); set(e); sl.onpointermove = set; };
    sl.onpointerup = sl.onpointercancel = () => { sl.onpointermove = null; };
    paint();
  },
  // Head and shoulders of a hero, for the menu's portrait card.
  drawBust(cv, p, round) {
    if (!cv) return;
    cv._bust = [p, round]; // drawn again when a painted armour sheet arrives (kitRedrawBusts)
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H * 0.4, 6, W / 2, H * 0.5, H * 0.7); g.addColorStop(0, '#5a6a80'); g.addColorStop(1, '#141820');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const L = lookForPlayer(p), hp = heroHeadPos(L);
    const sc = (W * (round ? 0.27 : 0.2)) / hp.r; // a round portrait is the face alone
    ctx.save(); ctx.translate(W / 2 - hp.r * 0.3 * sc, H * (round ? 0.47 : 0.42) - hp.y * sc); ctx.scale(sc, sc);
    drawHumanoid(ctx, L, { t: 0, walk: 0, moving: false, atk: -1 });
    ctx.restore();
  },

  // ---------------------------------------------------------------- NPC dialog
  openNPC(npc) {
    if (!Game.player.alive) return;
    this.closeAll();
    this.npc = npc; this.detail = null; this.choice = null;
    this.openWin('npc');
    this.renderNPC();
  },
  renderNPC() {
    const p = Game.player, w = this.wins.npc, npc = this.npc;
    if (!w || !npc) return;
    $('.wt', w).textContent = npc.name + (npc.title ? ` <${npc.title}>` : '');
    const body = $('.wb', w);
    if (this.detail) {
      const q = QUESTS[this.detail.qid], mode = this.detail.mode;
      body.innerHTML = `<div class="qd">${questDetailHTML(p, q, false, mode, this.choice)}</div><div class="row">
        ${mode === 'offer' ? '<button class="btn gold" id="q-acc">Accept</button>' : ''}
        ${mode === 'turnin' ? `<button class="btn gold" id="q-done" ${questRewards(p, q).items.length && this.choice == null ? 'disabled' : ''}>Complete Quest</button>` : ''}
        <button class="btn" id="q-back">Back</button></div>`;
      const acc = $('#q-acc', body); if (acc) acc.onclick = () => { this.hideTip(); acceptQuest(p, q.id); this.detail = null; this.renderNPC(); };
      const dn = $('#q-done', body); if (dn) dn.onclick = () => { if (dn.disabled) return; dn.disabled = true; this.hideTip(); if (completeQuest(p, q.id, this.choice)) { this.detail = null; this.choice = null; this.renderNPC(); } else dn.disabled = false; };
      $('#q-back', body).onclick = () => { this.hideTip(); this.detail = null; this.choice = null; this.renderNPC(); };
      this.bindRewardTips(w, q);
      return;
    }
    const nq = npcQuests(p, npc.id);
    const factionLocked = Object.values(QUESTS).some((q) => q.giver === npc.id && q.faction && q.faction !== RACES[p.race].faction);
    let greet = npc.greet;
    if (factionLocked && !nq.available.length && !nq.turnin.length) greet = `${npc.name} looks you over. "You are not one of us, ${RACES[p.race].name}. But you are welcome to trade."`;
    const lowQ = Object.values(QUESTS).filter((q) => q.giver === npc.id && questStatus(p, q) === 'low');
    if (npc.bounty && dailyUntil(p.ch)) greet += ` (${dailyDone(p).length}/${DAILY_PER_DAY} done: ${p.name} may take more in ${timeLeft(dailyUntil(p.ch))}.)`;
    body.innerHTML = `<div class="greet">${escapeHTML(greet)}</div>
      <div class="qopts">
        ${nq.turnin.map((q) => `<div class="qopt" data-t="${q.id}"><b class="${q.daily ? 'blue-t' : 'gold-t'}">?</b> ${escapeHTML(q.name)}</div>`).join('')}
        ${nq.available.map((q) => `<div class="qopt" data-o="${q.id}"><b class="${q.daily ? 'blue-t' : 'gold-t'}">!</b> ${escapeHTML(q.name)} <span class="dim small">(level ${q.lvl})</span></div>`).join('')}
        ${nq.active.map((q) => `<div class="qopt" data-a="${q.id}"><b class="dim">?</b> ${escapeHTML(q.name)} <span class="dim small">(in progress)</span></div>`).join('')}
        ${lowQ.length ? `<div class="small dim">${npc.name} will have more work for you at level ${Math.min(...lowQ.map((q) => q.lvl - 2))}.</div>` : ''}
        ${npc.trainer ? `<div class="qopt" data-tr="1">✦ Train ability ranks${trainableCount(p) ? ` <span class="gold-t">(${trainableCount(p)} to train)</span>` : ''}</div>` : ''}
        ${npc.vendor ? '<div class="qopt" data-v="1">¤ Browse goods</div>' : ''}
        ${npc.quarter ? `<div class="qopt" data-qm="1">⚑ Show me the Quartermaster's stores <span class="dim small">(${REP_RANKS[repRank(p.rep[npc.quarter])].name})</span></div>` : ''}
        ${npc.shardVendor ? `<div class="qopt" data-qm="1">✧ Trade Rift Shards <span class="dim small">(you have ${p.shards || 0})</span></div>${this.empowerOpts ? this.empowerOpts(p) : ''}` : ''}
        ${npc.stable ? '<div class="qopt" data-s="1">✈ Travel to another town</div>' : ''}${this.anglerNpcOpts(p, npc)}
      </div><div class="row"><button class="btn" id="npc-bye">Goodbye</button></div>`;
    body.querySelectorAll('[data-t]').forEach((el) => (el.onclick = () => { this.detail = { qid: el.dataset.t, mode: 'turnin' }; this.choice = bestRewardIndex(p, questRewards(p, QUESTS[el.dataset.t]).items); SFX.play('talk'); this.renderNPC(); }));
    body.querySelectorAll('[data-o]').forEach((el) => (el.onclick = () => { this.detail = { qid: el.dataset.o, mode: 'offer' }; SFX.play('talk'); this.renderNPC(); }));
    body.querySelectorAll('[data-a]').forEach((el) => (el.onclick = () => { this.detail = { qid: el.dataset.a, mode: 'progress' }; this.renderNPC(); }));
    const v = body.querySelector('[data-v]'); if (v) v.onclick = () => this.openVendor(npc);
    const tr = body.querySelector('[data-tr]'); if (tr) tr.onclick = () => { SFX.play('talk'); this.openTrainer(npc); };
    const s = body.querySelector('[data-s]'); if (s) s.onclick = () => this.openStable(npc);
    const qm = body.querySelector('[data-qm]'); if (qm) qm.onclick = () => { SFX.play('talk'); this.openQuarter(npc.quarter || null); };
    this.bindAnglerNpc(body, p, npc);
    if (this.bindEmpowerOpts) this.bindEmpowerOpts(body);
    $('#npc-bye', body).onclick = () => this.closeWin('npc');
  },

  // ---------------------------------------------------------------- vendor
  openVendor(npc) {
    this.vendorNpc = npc;
    if (this.wins.npc) this.wins.npc.classList.add('hidden');
    this.openWin('vendor');
    if (!this.wins.bags) { this.openWin('bags'); this.bagsByVendor = true; }
    this.renderVendor();
    this.renderBags();
  },
  renderVendor() {
    const p = Game.player, w = this.wins.vendor, npc = this.vendorNpc;
    if (!w) return;
    $('.wt', w).textContent = `${npc.name} - Goods`;
    $('.wb', w).innerHTML = `<div class="vend">${npc.vendor.map((e) => {
      const it = vendorItem(e), req = it.kind === 'potion' ? POTIONS[it.pid].req : 1, owned = it.kind === 'tool' && hasTool(p, it.tool);
      const sub = it.kind === 'bag' ? ` · ${it.size} slots` : it.kind === 'tool' ? (owned ? ' · you have one' : ` · for ${PROFS[TOOLS[it.tool].prof].name}`) : req > 1 ? ` · req. level ${req}` : '';
      return `<div class="v-row ${req > p.level || owned ? 'locked' : ''}" data-buy="${e}" data-tip="buy:${e}"><img src="${itemIcon(it)}"><div><div style="color:${QUALITY[it.q].color}">${escapeHTML(it.name)}</div><div class="small">${fmtMoneyHTML(vendorPrice(e))}${sub}</div></div></div>`;
    }).join('')}</div>
      <div class="row"><button class="btn sm" id="v-junk">Sell all junk</button>${p.buyback ? `<button class="btn sm" id="v-bb">Buy back ${escapeHTML(p.buyback.name)}</button>` : ''}</div>
      <div class="small dim">Click an item to buy one. ${Input.touch ? 'Tap items in your bags to sell them.' : 'Right-click items in your bags to sell them.'}</div>`;
    w.querySelectorAll('[data-buy]').forEach((el) => (el.onclick = () => buyItem(p, el.dataset.buy)));
    $('#v-junk', w).onclick = () => sellJunk(p);
    const bb = $('#v-bb', w);
    if (bb) bb.onclick = () => { const it = p.buyback; const cost = itemPrice(it) * (it.count || 1); if (p.money < cost) return this.error('You cannot afford that'); if (!addItem(p, it)) return this.error('Inventory is full'); p.money -= cost; p.buyback = null; this.dirty(); };
  },

  // ---------------------------------------------------------------- class trainer
  openTrainer(npc) {
    this.trainNpc = npc;
    if (this.wins.npc) this.wins.npc.classList.add('hidden');
    this.openWin('train');
    this.renderTrainer();
  },
  renderTrainer() {
    const p = Game.player, w = this.wins.train, npc = this.trainNpc;
    if (!w || !npc) return;
    const wb = $('.wb', w), st = wb.scrollTop;
    $('.wt', w).textContent = `${npc.name} - ${CLASSES[p.cls].name} Training`;
    const rows = trainerList(p).map((e) => {
      const ab = e.ab, have = e.cur ? `Rank ${e.cur}${e.max > 1 ? '/' + e.max : ''}` : 'Not learned';
      let act;
      if (e.state === 'tree') act = `<div class="tr-lvl">${p.level < e.lvl ? 'Level ' + e.lvl : 'Not learned'}</div><div class="small dim">Skill Tree</div>`;
      else if (e.state === 'max') act = '<div class="tr-done">Fully trained</div>';
      else if (e.state === 'level') act = `<div class="tr-lvl">${e.cur ? 'Rank ' + e.next : 'Learn'} at level ${e.lvl}</div><div class="small">${fmtMoneyHTML(e.price)}</div>`;
      else act = `<button class="btn ${p.money >= e.price ? 'gold' : ''} sm" data-train="${ab.id}" ${p.money >= e.price ? '' : 'disabled'}>${e.cur ? 'Train rank ' + e.next : 'Learn'}</button><div class="small ${p.money >= e.price ? '' : 'down'}">${fmtMoneyHTML(e.price)}</div>`;
      const desc = e.state === 'tree' ? 'Learn it in the Skill Tree, then train its ranks here.' : e.state === 'max' ? abilityDesc(p, ab) : abilityDesc(p, ab, e.next);
      return `<div class="tr-row ${e.state}"><img src="${Icons.ability(ab)}" data-tip="ab:${ab.id}"><div class="tr-txt"><div class="sp-n">${ab.name} <span class="rank">${have}</span></div><div class="small">${e.state === 'max' || e.state === 'tree' ? '' : `<span class="gold-t">Rank ${e.next}:</span> `}${desc}</div></div><div class="tr-act">${act}</div></div>`;
    }).join('');
    wb.innerHTML = `<div class="greet small">${escapeHTML(npc.greet)}</div><div class="trains">${rows}</div>
      <div class="row tr-foot"><span class="small dim">A spell keeps the strength of the rank you trained until you train the next one.</span><span>${fmtMoneyHTML(p.money)}</span></div>`;
    wb.querySelectorAll('[data-train]').forEach((b) => (b.onclick = () => trainAbility(p, b.dataset.train)));
    wb.scrollTop = st;
  },

  // ---------------------------------------------------------------- bank
  openBank() {
    if (!Game.player.alive) return;
    this.closeAll();
    this.openWin('bank');
    if (!this.wins.bags) { this.openWin('bags'); this.bagsByVendor = true; }
    this.renderBags();
  },
  renderBank() {
    const p = Game.player, w = this.wins.bank;
    if (!w) return;
    const slots = Bank.load(), tabs = Bank.tabs(), price = bankTabPrice();
    const tab = this.bankTab = clamp(this.bankTab || 0, 0, tabs - 1), at = tab * BANK_SIZE;
    const used = (t) => slots.slice(t * BANK_SIZE, (t + 1) * BANK_SIZE).filter(Boolean).length;
    $('.wt', w).textContent = `Bank Chest (${slots.filter(Boolean).length}/${slots.length})`;
    const tabRow = `<div class="tabs bank-tabs">${Array.from({ length: tabs }, (_, t) => `<button class="tab ${t === tab ? 'on' : ''}" data-btab="${t}" title="Tab ${t + 1}: ${used(t)}/${BANK_SIZE}">${t + 1}${used(t) >= BANK_SIZE ? ' <span class="dim">full</span>' : ''}</button>`).join('')}${price == null ? '' : `<button class="tab buy" id="bank-buy" title="Buy another tab">+ ${price % 10000 ? fmtMoneyHTML(price) : `<span class="m-g">${price / 10000}</span>`}</button>`}</div>`;
    $('.wb', w).innerHTML = `${tabRow}<div class="row bank-gold"><div class="money" title="Gold in the chest">${fmtMoneyHTML(Bank.gold())}</div><input id="bank-amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="all" title="Amount in gold; empty moves all"><button class="btn sm" id="bank-put">Put in</button><button class="btn sm" id="bank-take">Take</button></div><div class="bags">${slots.slice(at, at + BANK_SIZE).map((it, j) => { const k = at + j; return `<div class="slot ${it ? 'q' + it.q : 'empty'}" data-bank="${k}" ${it ? `data-tip="bank:${k}"` : ''}>${it ? `<img src="${itemIcon(it)}">${it.count > 1 ? `<span class="cnt">${it.count}</span>` : ''}` : ''}</div>`; }).join('')}</div>
      <div class="small dim pad-t">Shared by all your characters: put gear, materials and gold here on one, take them out on another, in any town. ${Input.touch ? 'Tap an item to take it, or tap items in your bags to deposit.' : 'Click to take an item; right-click items in your bags to deposit.'} For gold, type an amount (1.5 is 1 gold 50 silver) or leave the box empty to move it all.${price == null ? '' : ' More tabs can be bought for gold, once for everyone.'}</div>`;
    w.querySelectorAll('[data-btab]').forEach((el) => { el.onclick = () => { this.bankTab = +el.dataset.btab; this.hideTip(); this.renderBank(); }; });
    // gold: the box takes an amount in gold (1.5 is 1 gold 50 silver); empty moves everything
    const amt = () => { const v = parseFloat($('#bank-amt', w).value); return v > 0 ? Math.round(v * 10000) : Infinity; };
    $('#bank-put', w).onclick = () => { const a = amt(); if (bankMoveGold(p, a === Infinity ? p.money : a)) this.renderBags(); };
    $('#bank-take', w).onclick = () => { const a = amt(); if (bankMoveGold(p, a === Infinity ? -Bank.gold() : -a)) this.renderBags(); };
    const buy = $('#bank-buy', w);
    if (buy) buy.onclick = () => {
      if (p.money < price) return this.error('Not enough money');
      this.confirm(`Buy bank tab ${tabs + 1} for ${fmtMoney(price)}? It adds ${BANK_SIZE} slots for all your characters.`, () => { if (bankBuyTab(p)) { this.bankTab = tabs; this.renderBank(); this.renderBags(); } });
    };
    w.querySelectorAll('[data-bank]').forEach((el) => {
      const k = +el.dataset.bank;
      el.onclick = (e) => { if (!Bank.load()[k]) return; if (Input.touch) this.slotClick(e, 'bank', k); else bankWithdraw(p, k); this.hideTip(); };
      el.oncontextmenu = (e) => { e.preventDefault(); bankWithdraw(p, k); this.hideTip(); };
    });
  },

  // ---------------------------------------------------------------- professions
  renderCrafts() {
    const p = Game.player, w = this.wins.crafts;
    if (!w) return;
    $('.wt', w).textContent = 'Professions';
    const known = craftProfs(p);
    if (!this.cprof || (!PROFS[this.cprof].gather && !PROFS[this.cprof].free && !profSkill(p, this.cprof) && known.length)) this.cprof = known[0] || 'mining';
    const art = (k, fb) => (Icons.hasArt(k) ? `<img src="${Icons.getArt(k)}">` : `<img src="${Icons.get(fb, '#c0a060', '#302010')}">`);
    const bar = (v) => `<div class="pbar"><div style="width:${v}%"></div><span>${v}/${SKILL_MAX}</span></div>`;
    const row = (id) => {
      const pr = PROFS[id], sk = profSkill(p, id), sel = this.cprof === id;
      let right;
      if (pr.gather) right = hasTool(p, pr.tool) ? bar(sk || 1) : `<div class="small dim">Needs a ${TOOLS[pr.tool].name}</div>`;
      else right = sk ? bar(sk) : `<button class="btn sm" data-learn="${id}" ${known.length >= MAX_CRAFT_PROFS && !pr.free ? 'disabled' : ''}>Learn</button>`;
      return `<div class="pf-row ${sel ? 'sel' : ''} ${pr.gather || sk ? '' : 'unk'}" data-prof="${id}">${art(pr.art, pr.gather === 'ore' ? 'gem' : pr.gather ? 'leaf' : 'hammer')}<div class="pf-b"><div>${pr.name}</div>${right}</div></div>`;
    };
    const id = this.cprof, pr = PROFS[id];
    let detail = '';
    if (id === 'fishing') detail = this.fishingHTML(p);
    else if (pr.gather) {
      const sk = profSkill(p, id) || 1;
      detail = `<div class="pf-desc">${pr.desc}</div>
        <div class="ph sm">Where to find ${pr.gather === 'ore' ? 'ore' : 'herbs'}</div>
        ${range1(TIERS).map((t) => { const m = MATS[pr.gather + t], c = skillColor(sk, t); return `<div class="pf-tier"><img src="${itemIcon(makeMat(m.id, 1))}" data-tip="mat:${m.id}"><div><b style="color:${SKILL_COLOR[c]}">${m.name}</b> <span class="small dim">skill ${TIER_REQ[t - 1]} · ${tierPlaces(t).join(', ')}</span></div></div>`; }).join('')}
        <div class="small dim pad-t">${hasTool(p, pr.tool) ? `Walk up to a ${pr.gather === 'ore' ? 'vein' : 'plant'} and press E (or tap the action button). They grow back after ${NODE_RESPAWN / 60} minutes.${pr.gather === 'ore' ? ' Veins sometimes hold a gem.' : ''} Orange and yellow ones raise your skill.` : `Buy a ${TOOLS[pr.tool].name} from any town merchant to start.`}</div>`;
    } else if (!profSkill(p, id)) {
      detail = pr.free ? `<div class="pf-desc">${pr.desc}</div><div class="row"><button class="btn gold" data-learn="${id}">Learn ${pr.name}</button></div>` : `<div class="pf-desc">${pr.desc}</div><div class="small dim pad-t">You can learn ${MAX_CRAFT_PROFS} crafting professions${known.length ? ` (you know ${known.map((k) => PROFS[k].name).join(' and ')})` : ''}. Learning is free; forgetting one loses its skill.</div>
        <div class="row"><button class="btn gold" data-learn="${id}" ${known.length >= MAX_CRAFT_PROFS ? 'disabled' : ''}>Learn ${pr.name}</button></div>`;
    } else {
      const recs = RECIPES.filter((r) => r.prof === id);
      if (!this.crec || RECIPE_BY_ID[this.crec].prof !== id) this.crec = recs[0].id;
      const r = RECIPE_BY_ID[this.crec], sk = profSkill(p, id);
      if (!this.ctier || this.ctier < recipeMinTier(r)) this.ctier = recipeMinTier(r);
      const tier = this.ctier;
      const classes = recipeClasses(r);
      if (classes.length && !classes.includes(this.ccls)) this.ccls = classes.includes(p.cls) ? p.cls : classes[0];
      const mats = recipeMats(r, tier);
      const blk = craftBlock(p, r, tier);
      const c = skillColor(sk, tier);
      const odds = r.make.slot ? craftQualityOdds(sk, tier) : null;
      const what = r.make.food ? `${makeFood(r.make.food, tier, 1).name}: Well Fed for ${FOOD_DUR / 60} minutes, ${foodText(r.make.food, tier, p)}` : r.make.potion ? `${tier >= 5 ? 3 : 2} × ${POTIONS[r.make.potion + potionTier(p, tier)].name}` : r.make.elixir ? `${makeElixir(r.make.elixir, tier).name}: ${ELIXIRS[r.make.elixir].text(tier)}${ELIXIRS[r.make.elixir].stat ? ' for 1 hour' : ''}`
        : r.make.bag ? `${BAGS[tailorBagSize(tier)].name} (${tailorBagSize(tier)} slots)` : r.make.gem ? `${makeGem(r.make.gem, tier, 1).name}: +${gemAmount(r.make.gem, tier)} ${STAT_NAMES[r.make.gem]} in a socket`
        : r.make.setting ? "Jeweler's Setting: adds a socket to a piece of gear that has none" : r.make.bigbag ? `${BAGS[r.make.bigbag].name} (${r.make.bigbag} slots)` : `${CRAFT_ADJ[r.adj][tier - 1]} ${r.name} · item level ${craftItemLevel(r, sk, tier)}, requires level ${craftReq(r, sk, tier)}${tier >= TIERS && craftIlvl(sk, tier) < TIER_ILVL[TIERS - 1] + 3 ? ' (grows with skill)' : ''}`;
      detail = `<div class="pf-craft">
        <div class="pf-recs">${recs.map((x) => `<div class="pf-rec ${x.id === r.id ? 'sel' : ''}" data-rec="${x.id}">${escapeHTML(x.name)}${x.kind ? ` <span class="dim small">${x.kind}</span>` : ''}${recipeKnown(p, x) ? '' : ' <span class="dim small">scroll</span>'}${x.minTier ? ` <span class="small" style="color:#ffd070">${TIER_REQ[x.minTier - 1]}+</span>` : ''}</div>`).join('')}</div>
        <div class="pf-det">
          <div class="pf-tiers">${range1(TIERS).filter((t) => t >= recipeMinTier(r)).map((t) => { const cc = skillColor(sk, t); return `<button class="tab ${t === tier ? 'on' : ''}" data-tier="${t}" style="color:${SKILL_COLOR[cc]}" title="Needs skill ${TIER_REQ[t - 1]}">${t}</button>`; }).join('')}</div>
          <div class="pf-what">${escapeHTML(what)}</div>
          <div class="pf-mats">${mats.map(([mid, n]) => { const have = countMat(p, mid); return `<div class="pf-mat ${have >= n ? '' : 'short'}" data-tip="mat:${mid}"><img src="${itemIcon(makeMat(mid, 1))}"><span>${MATS[mid].name}</span><b>${have}/${n}</b></div>`; }).join('')}</div>
          ${classes.length ? `<div class="pf-for">Made for: <select id="pf-cls">${classes.map((k) => `<option value="${k}" ${k === this.ccls ? 'selected' : ''}>${CLASSES[k].name}</option>`).join('')}</select> <span class="small dim">picks its stats and effects</span></div>` : ''}
          ${odds ? `<div class="small">Uncommon, <span style="color:${QUALITY[3].color}">${Math.round(odds.rare * 100)}% rare</span>${odds.epic ? `, <span style="color:${QUALITY[4].color}">${Math.round(odds.epic * 100)}% epic</span>` : ''}</div>` : ''}
          <div class="small">Skill: <b style="color:${SKILL_COLOR[c]}">${c === 'red' ? `needs ${TIER_REQ[tier - 1]}` : c === 'grey' ? 'too easy to learn from' : c + ' (' + Math.round(SKILL_UP[c] * 100) + '% to improve)'}</b></div>
          ${blk ? `<div class="tt-bad small">${escapeHTML(blk)}</div>` : ''}
          <div class="row"><button class="btn gold" id="pf-make" ${blk ? 'disabled' : ''}>Craft</button><button class="btn sm" id="pf-forget">Forget ${pr.name}</button></div>
        </div></div>`;
    }
    $('.wb', w).innerHTML = `<div class="prof">
      <div class="pf-list"><div class="ph sm">Gathering</div>${GATHER_PROFS.map(row).join('')}<div class="ph sm">Crafting <span class="dim small">(${known.length}/${MAX_CRAFT_PROFS})</span></div>${CRAFT_PROFS.map(row).join('')}<div class="ph sm">Camp</div>${FREE_PROFS.map(row).join('')}</div>
      <div class="pf-main"><div class="pf-title">${art(pr.art, 'hammer')}<b>${pr.name}</b>${profSkill(p, id) ? ` <span class="dim small">skill ${profSkill(p, id)}</span>` : ''}</div>${detail}</div></div>`;
    w.querySelectorAll('[data-prof]').forEach((el) => (el.onclick = (e) => { if (e.target.closest('[data-learn]')) return; this.cprof = el.dataset.prof; SFX.play('click'); this.renderCrafts(); }));
    w.querySelectorAll('[data-learn]').forEach((el) => (el.onclick = () => { const err = learnProf(p, el.dataset.learn); if (err) return this.error(err); this.cprof = el.dataset.learn; SFX.play('quest'); this.renderCrafts(); }));
    w.querySelectorAll('[data-rec]').forEach((el) => (el.onclick = () => { this.crec = el.dataset.rec; SFX.play('click'); this.renderCrafts(); }));
    w.querySelectorAll('[data-tier]').forEach((el) => (el.onclick = () => { this.ctier = +el.dataset.tier; SFX.play('click'); this.renderCrafts(); }));
    const sel = $('#pf-cls', w); if (sel) sel.onchange = () => { this.ccls = sel.value; };
    const mk = $('#pf-make', w); if (mk) mk.onclick = () => { if (craft(p, RECIPE_BY_ID[this.crec], this.ctier, this.ccls)) this.renderCrafts(); };
    const fg = $('#pf-forget', w); if (fg) fg.onclick = () => this.confirm(`Forget ${pr.name}? Your skill (${profSkill(p, id)}) will be lost.`, () => { forgetProf(p, id); this.renderCrafts(); });
  },

  // ---------------------------------------------------------------- stable / travel
  openStable(npc) {
    const p = Game.player;
    if (this.wins.npc) this.wins.npc.classList.add('hidden');
    this.openWin('stable');
    const w = this.wins.stable;
    $('.wt', w).textContent = `${npc.name} - Travel`;
    const here = Game.screen.id;
    // priced by the distance along the road: a side country's town (SCREENS[id].hubAt) sits between its
    // neighbours, every other town by its place in HUBS, so no existing pair of towns changes price
    const roadAt = (id) => (SCREENS[id].hubAt != null ? SCREENS[id].hubAt : HUBS.indexOf(id));
    const cost = (id) => 10 + p.level * 6 + Math.abs(roadAt(id) - roadAt(here)) * 4;
    // and listed in the order of the road
    const towns = HUBS.filter((id) => id !== here).sort((a, b) => ZONE_ORDER.indexOf(SCREENS[a].zone) - ZONE_ORDER.indexOf(SCREENS[b].zone));
    $('.wb', w).innerHTML = `<div class="travel">${towns.map((id) => { const known = p.hubs.has(id); return `<div class="v-row ${known ? '' : 'locked'}" data-go="${known ? id : ''}"><div><div>${escapeHTML(SCREENS[id].name)} <span class="dim small">${ZONES[SCREENS[id].zone].name}</span></div><div class="small">${known ? fmtMoneyHTML(cost(id)) : 'Not discovered yet'}</div></div></div>`; }).join('')}</div>
      <div class="small dim">Discover towns by walking to them.</div>`;
    w.querySelectorAll('[data-go]').forEach((el) => {
      if (!el.dataset.go) return;
      el.onclick = () => {
        const id = el.dataset.go, c = cost(id);
        if (p.money < c) return this.error('You cannot afford that');
        p.money -= c; SFX.play('coin');
        this.closeAll();
        Game.goScreen(id, 120);
        this.log(`You travel to ${SCREENS[id].name}.`, 'sys');
      };
    });
  },

  // ---------------------------------------------------------------- death / victory / intro
  death() {
    const p = Game.player, el = this.openWin('death');
    $('.wt', el).textContent = 'You have died';
    $('.x', el).remove();
    // what struck you, the worst first, each with how to meet it (a hint said once)
    const said = new Set();
    const rows = deathRecap(p, Game.t).map((r) => {
      const h = r.hint && !said.has(r.hint) ? (said.add(r.hint), r.hint) : '';
      // the sum first, so a long name can never push it out of sight; a titled foe goes by its name alone
      const who = String(r.who).split(', ')[0];
      return `<div class="rc"><div class="rc-n"><span class="rc-a">${Math.round(r.sum)}</span> <b>${escapeHTML(r.what)}</b> · ${escapeHTML(who)}</div>${h ? `<div class="rc-h">${escapeHTML(h)}</div>` : ''}</div>`;
    }).join('');
    const hub = escapeHTML(SCREENS[p.lastHub].name), rise = lairEntrance(Game.screen);
    $('.wb', el).innerHTML = `${rows ? `<div class="recap">${rows}</div>` : ''}<div class="pad center small">${rise ? `Rise at this lair's entrance or return to <b>${hub}</b>, with half health.` : `Your spirit lingers... You will return to <b>${hub}</b> with half health.`} Nothing is lost.</div>
      <div class="row">${rise ? '<button class="btn" id="rise">Rise at the entrance</button>' : ''}<button class="btn gold" id="rel">Return to Town</button></div>`;
    $('#rel', el).onclick = () => { this.closeWin('death'); releaseSpirit(p); };
    if (rise) $('#rise', el).onclick = () => { this.closeWin('death'); releaseSpirit(p, rise); };
  },

  victory(p) {
    const el = this.openWin('victory');
    $('.wt', el).textContent = 'Embervale is Free!';
    const mins = Math.round(((p.ch.played || 0) + Game.playT) / 60);
    $('.wb', el).innerHTML = `<div class="pad center"><div class="big gold-t">Vhalor, the Eclipse King, has fallen.</div>
      <p>The eclipse breaks over Starfall Reach and the stars climb back into the sky. From the farms of Brightvale and the steppe of Scorchfield to the islands above the clouds, the land breathes again. Concord and Pact will argue about who deserves the credit for years. You know the truth.</p>
      <p class="small">${escapeHTML(p.name)}, level ${p.level} ${RACES[p.race].name} ${CLASSES[p.cls].name} · ${p.kills} kills · ${p.deaths} deaths · about ${mins} minutes</p>
      <p class="small dim">Return to Skywarden Aurelia for your reward. You can keep exploring, or try another race and class.</p></div>
      <div class="row"><button class="btn gold" id="v-ok">Continue</button></div>`;
    $('#v-ok', el).onclick = () => this.closeWin('victory');
    SFX.play('levelup');
  },

  // The welcome, or (helpOnly) Controls & Help; opened from a window (back: the pause menu), closing it
  // goes back there.
  intro(p, helpOnly, back) {
    const el = this.openWin('intro');
    el._back = back || null;
    const F = FACTIONS[RACES[p.race].faction];
    $('.wt', el).textContent = helpOnly ? 'Controls & Help' : `Welcome, ${p.name}`;
    const keys = Input.touch
      ? `<div>Drag on the left half of the screen to move (drag up to jump or to climb a rope, down to drop from a ledge). Bottom right: the big button attacks, the four circles around it are your abilities, <b>▲</b> jumps, <b>◎</b> picks the next target, and a hand appears near people and doors.</div><div>Tap a creature to target it, tap again to attack. Choose which four abilities sit on the wheel in Spells.</div>`
      : `<div><b>A / D</b> or <b>← →</b> move · <b>W / Space</b> jump · <b>W</b> at a rope climbs · <b>S / ↓</b> drop from a ledge · <b>E</b> talk, enter, gather</div><div><b>1-4</b> the abilities on your skill wheel · <b>R</b> attack · <b>Tab</b> next target · <b>7 / 8</b> potions · click creatures to target</div><div><b>C</b> character · <b>B</b> bags · <b>L</b> quests · <b>P</b> abilities · <b>T</b> talents · <b>O</b> professions · <b>M</b> map · <b>Esc</b> menu</div>`;
    // the welcome says only what the first minute needs; the rest is told as it comes (UI.coach) and
    // kept here, under Controls & Help in the menu
    const quests = '<p>Talk to people with a yellow <b class="gold-t">!</b> over their heads to get quests. A yellow <b class="gold-t">?</b> means a quest is ready to hand in.</p>';
    $('.wb', el).innerHTML = `<div class="pad">
      ${helpOnly ? `${quests}<p>The Class Trainer in every town (a <b class="gold-t">✦</b> over their head when you have something to learn) teaches new abilities and stronger ranks for gold. Walk off the edge of the screen to travel, and look for cave entrances.</p>`
        : `<p>The land of Embervale is troubled. Wolves grow bold, the dead walk, and strangers pay bandits in black coin. You begin in <b style="color:${F.color}">${F.home}</b>, home of ${F.name}.</p>${quests}`}
      ${keys}
      ${helpOnly ? '<p class="small dim">Each zone is meant for the levels shown on its banner. If quests run dry, hunt creatures for experience. Ledges hang over most wild places: climb the rope hanging from each (hold up at it), and expect creatures up there too. Bosses telegraph their big attacks: jump over slams and run out of glowing circles. Your progress saves automatically.</p>' : ''}</div>
      <div class="row"><button class="btn gold" id="i-ok">${helpOnly ? 'Close' : 'Begin'}</button></div>`;
    const done = () => { this.closeWin('intro'); if (back && Game.player && Game.player.alive) this.openWin(back); };
    $('#i-ok', el).onclick = done;
    if (back) $('.x', el).onclick = () => { SFX.play('close'); done(); };
  },
};

// ------------------------------------------------------------------ helpers
// Brings `el` to the middle of the window body `sc` that scrolls it. Only that box scrolls:
// scrollIntoView would scroll every box above it too, the clipped stage among them.
function scrollToMiddle(sc, el) {
  const s = Render.scale || 1, a = sc.getBoundingClientRect(), b = el.getBoundingClientRect();
  sc.scrollTop += (b.top - a.top) / s - (sc.clientHeight - b.height / s) / 2;
}
function zoneChain(zid) {
  const ids = Object.keys(SCREENS).filter((id) => SCREENS[id].zone === zid && !SCREENS[id].cave);
  // order by walking right from the leftmost screen
  const start = ids.find((id) => !SCREENS[id].left || SCREENS[SCREENS[id].left].zone !== zid) || ids[0];
  const out = [];
  let cur = start;
  while (cur && SCREENS[cur] && SCREENS[cur].zone === zid && !out.includes(cur)) { out.push(cur); cur = SCREENS[cur].right; }
  for (const id of ids) if (!out.includes(id)) out.push(id); // side roads come last
  if (zid === 'citadel') return ['oc1', 'oc2', 'oc3'];
  return out;
}

// The tracker's order: quests ready to hand in, then those whose work is on this screen (it is one of
// their targets, or a creature they need is about), then the rest, nearest first; ties as taken.
function trackerOrder(p) {
  const here = Game.screen && Game.screen.id, rank = {}, hops = {}, ids = Object.keys(p.quests);
  for (const id of ids) {
    const q = QUESTS[id], s = questStep(p, q);
    hops[id] = s ? s.hops : 999;
    rank[id] = questIsComplete(p, q) ? 0 : (s && s.target === here) || Game.units.some((u) => u.alive && u.kind === 'mob' && questWantsMob(p, q, u.tpl.id)) ? 1 : 2;
  }
  return ids.map((id, n) => [id, n]).sort((a, b) => rank[a[0]] - rank[b[0]] || (rank[a[0]] === 2 ? hops[a[0]] - hops[b[0]] : 0) || a[1] - b[1]).map((x) => x[0]);
}

// The map's marks, by the cell they fall in (a cave's on the map it opens from): ◆ where an active
// quest's work is (questTargets), ! where a quest can be taken, ? where one is ready to hand in
// (blue for bounties, as over the givers' heads). { cells: { id: { obj, avail, turn } }, caves: Set }.
function mapMarks(p) {
  const cells = {}, caves = new Set(), shown = new Set(ZONE_ORDER.flatMap(zoneChain));
  const cell = (id) => {
    let s = SCREENS[id];
    for (let n = 0; s && !shown.has(s.id) && s.cave && n < 6; n++) { caves.add(s.id); s = SCREENS[caveExit(s)]; }
    return s && shown.has(s.id) ? cells[s.id] || (cells[s.id] = {}) : null;
  };
  for (const q of Object.values(QUESTS)) {
    const st = questStatus(p, q), blue = q.daily ? 'blue' : 'gold';
    if (st === 'available' && NPCS[q.giver]) {
      const z = ZONES[questZone(q)]; // not on the other side's home ground
      if (z && z.faction && z.faction !== RACES[p.race].faction) continue;
      const c = cell(NPCS[q.giver].screen); if (c && c.avail !== 'gold') c.avail = blue;
    }
    else if (st === 'complete') { const n = NPCS[questFinisher(q)], c = n && cell(n.screen); if (c && c.turn !== 'gold') c.turn = blue; }
    else if (st === 'active') for (const id of questTargets(p, q)) { const c = cell(id); if (c) c.obj = true; }
  }
  return { cells, caves };
}

function isUpgrade(p, it) {
  if (!it || it.kind !== 'equip' || canEquip(p, it)) return false;
  // the tooltip's verdict uses the same tests: better than what is worn, or (for a hero with two
  // weapons) better than what the off hand holds
  return itemScore(p, it) > wornScore(p, it) + 0.01 || offhandUpgrade(p, it);
}

function abilityMeta(p, ab) {
  const cost = playerCost(p, ab);
  const parts = [];
  if (cost) parts.push(`${cost} ${resName(p)}`);
  const cast = playerCast(p, ab), cd = playerCd(p, ab);
  parts.push(cast ? `${+cast.toFixed(2)} sec cast` : 'Instant');
  if (cd) parts.push(`${+cd.toFixed(1)} sec cooldown`);
  if (ab.range === 'melee') parts.push('Melee range');
  else if (ab.range) parts.push((ab.minRange ? ab.minRange + '–' : '') + ab.range + ' range');
  else if (CONTACT_RADIUS[ab.id]) parts.push('Needs a foe within ' + CONTACT_RADIUS[ab.id]);
  else if (ab.target === 'self') parts.push('Self');
  return parts.join(' · ');
}

// A Skill Tree node's picture: a skill's own spell painting, an upgrade's painting where it has one
// (a deep skill's old mastery) or else its skill's with a letter over it, a passive's talent painting.
function classPortrait(cls) {
  const i = CLASS_ORDER.indexOf(cls);
  return `<i class="archetype" style="background-position:${i%3*50}% ${Math.floor(i/3)*50}%"></i>`;
}
function skillNodeIcon(t) {
  if (t.kind === 'link') return Icons.ability(ABIL[t.abs[1]]);
  if (t.kind === 'skill' || (t.kind === 'up' && !TALENT_ART.has(t.id))) return Icons.ability(ABIL[t.ab]);
  return Icons.talent(t);
}
function skillUpLetter(t) { return 'AB'[(SKILL_NODES[t.cls] || []).filter((u) => u.upOf === t.upOf).indexOf(t)] || ''; }

function abilityTooltip(p, ab) {
  const known = knowsAbility(p, ab), rk = abilityRank(p, ab), max = abilityRanks(ab).length;
  return `<div class="tt-name">${ab.name}${known && max > 1 ? ` <span class="tt-dim">Rank ${rk}/${max}</span>` : ''}</div><div class="tt-dim">${abilityMeta(p, ab)}</div><div>${abilityDesc(p, ab, known ? 0 : 1)}</div>${known ? '' : `<div class="tt-bad">Learned in the Skill Tree${p.level < ab.lvl ? ' from level ' + ab.lvl : ''}</div>`}`;
}

function classTips(p) {
  return {
    warrior: 'Rage builds as you hit and get hit, and drains out of combat. Open with Skyward Leap, keep Bleeding Cut up, finish with Finishing Blow.',
    paladin: 'Your weapon blows restore mana, so keep swinging: Sunbrand Strike on cooldown, heal yourself between fights, and stun dangerous casters with Solar Lance.',
    hunter: 'Your wolf holds enemies while you shoot. Keep distance, and Bola Shot anything that reaches you to root it.',
    rogue: 'Build combo points with Gouging Strike, then spend them on Gut or Pinning Shuriken. Open from Smoke Veil for double damage.',
    priest: 'Shield up before a fight, dot with Shadow Blight, then Hallowed Bolt. Heal yourself with Mend, and Sanctuary Bell if overwhelmed.',
    shaman: 'Raise a Storm Pylon, throw Lightning Bolts, break healers\' spells with Gale Snap, and fight in melee with a shield.',
    mage: 'Fireball from range. When enemies get close, Ice Ring freezes them and shields you; step away and keep casting.',
    warlock: 'Stir the Bones for a skeleton to hold enemies, set Grave Rot, then Bone Lance. Grave Draught heals you. Wail of the Dead sends a dangerous enemy running.',
    druid: 'Cast from range in your own shape, heal with Verdant Bloom. For tough fights, take Elderbark Form to tank with high armor.',
  }[p.cls];
}

function questDetailHTML(p, q, inLog, mode, choice) {
  const r = questRewards(p, q);
  const st = p.quests[q.id];
  let objHTML = '';
  if (q.obj) objHTML = q.obj.map((o, i) => `<div class="${st && st.prog[i] >= o.n ? 'ok' : ''}">- ${escapeHTML(objLabel(o))}${st ? `: ${st.prog[i]}/${o.n}` : ` x${o.n}`}</div>${st && st.prog[i] >= o.n ? '' : questFoundIn(q, i)}`).join('');
  else objHTML = `<div>- Speak to ${escapeHTML(NPCS[q.to].name)} (${escapeHTML(SCREENS[NPCS[q.to].screen].name)}, ${escapeHTML(ZONES[SCREENS[NPCS[q.to].screen].zone].name)})</div>`;
  const text = mode === 'turnin' ? q.done : q.text;
  const where = !q.obj ? '' : `<div class="small dim">Quest giver: ${escapeHTML(NPCS[q.giver].name)}, ${escapeHTML(SCREENS[NPCS[q.giver].screen].name)}</div>`;
  const rewards = `<div class="ph sm">Rewards</div>
    ${r.items.length ? `<div class="small">${mode === 'turnin' ? 'Choose one:' : 'You may choose one of:'}${r.finer ? ` <span style="color:${QUALITY[r.items[0].q].color}">· Finer than usual: ${QUALITY[r.items[0].q].name}</span>` : ''}</div><div class="rwlist">${rewardRowsHTML(p, r.items, choice)}</div>` : ''}
    ${r.potions.map(([pid, n]) => `<div class="small">${n} x ${POTIONS[pid].name}</div>`).join('')}
    ${q.reward && q.reward.mount && MOUNTS[q.reward.mount] ? `<div class="small" style="color:${QUALITY[4].color}">Mount: ${escapeHTML(MOUNTS[q.reward.mount].name)}${ownMount(q.reward.mount) ? ' <span class="dim">(already in your stable)</span>' : ''}</div>` : ''}
    <div class="small">${r.xp} ${p.level >= LEVEL_CAP ? 'Legend experience' : 'experience'} · ${fmtMoneyHTML(r.money)}</div>`;
  return `<div class="ph" style="color:${conColor(q.lvl, p.level)}">${escapeHTML(q.name)} <span class="small dim">level ${q.lvl}</span></div>
    <div class="qtext">${escapeHTML(text)}</div>
    ${mode === 'turnin' ? '' : `<div class="ph sm">Objectives</div>${objHTML}${where}`}
    ${rewards}`;
}

// Where an objective's work is done, for the quest's page: two places at most, those in the quest
// giver's land first, each land named once ("Found in: Old Road, Wolf Den (Brightvale)").
function questFoundIn(q, i) {
  const zone = questZone(q), ids = objTargets(q, i).slice().sort((a, b) => (SCREENS[b].zone === zone) - (SCREENS[a].zone === zone)).slice(0, 2);
  if (!ids.length) return '';
  const lands = [];
  for (const id of ids) { const z = SCREENS[id].zone, g = lands.find((x) => x.z === z); if (g) g.n.push(SCREENS[id].name); else lands.push({ z, n: [SCREENS[id].name] }); }
  return `<div class="small dim q-where">Found in: ${lands.map((g) => `${escapeHTML(g.n.join(', '))} (${escapeHTML(ZONES[g.z].name)})`).join(', ')}</div>`;
}

// Quest reward rows: each item's own stats.
// The reward that improves the character most (preselected at turn-in; 0 when there is no choice).
function bestRewardIndex(p, items) {
  if (!items.length) return 0;
  const gain = items.map((it) => itemScore(p, it) - wornScore(p, it));
  return gain.indexOf(Math.max(...gain));
}

function rewardRowsHTML(p, items, choice) {
  return items.map((it, i) => {
    const err = canEquip(p, it), fl = gearFxLines(it.fx, p);
    const st = [];
    if (it.dmin) st.push(`${it.dmin}-${it.dmax} Dmg`, `${it.speed.toFixed(1)} spd`, `<b>${((it.dmin + it.dmax) / 2 / it.speed).toFixed(1)} DPS</b>`);
    if (it.armor) st.push(`${it.armor} Armor`);
    for (const s of STAT_KEYS) if (it.stats[s]) st.push(`<span class="up">+${it.stats[s]} ${STAT_NAMES[s]}</span>`);
    return `<div class="rw ${choice === i ? 'sel' : ''}" data-rw="${i}" data-tip="rw:${i}">
      <div class="slot q${it.q}"><img src="${itemIcon(it)}"></div>
      <div class="rw-b">
        <div class="rw-n"><span style="color:${QUALITY[it.q].color}">${escapeHTML(it.name)}</span></div>
        <div class="small dim">${SLOT_NAME[it.slot]}${it.sub && cap(it.sub) !== SLOT_NAME[it.slot] ? ' · ' + cap(it.sub) : ''} · level ${it.req}${err ? ` · <span class="down">${escapeHTML(err)}</span>` : ''}</div>
        <div class="rw-st">${st.join(' · ')}</div>
        ${fl.map((l, j) => `<div class="rw-fx${fl.dead.has(j) ? ' tt-dim' : ''}">Equip: ${escapeHTML(l)}</div>`).join('')}
      </div></div>`;
  }).join('');
}

// Syllables for a suggested name; no pair spells a name from another game or book.
function randomName(race) {
  const parts = {
    human: [['Al', 'Bren', 'Cor', 'Ed', 'Mar', 'Ros', 'Wil', 'Tess'], ['ric', 'wyn', 'den', 'ira', 'ton', 'elle', 'mund']],
    dwarf: [['Bor', 'Dur', 'Ost', 'Thra', 'Hel', 'Bru'], ['rek', 'gar', 'dun', 'ga', 'nna', 'mek']],
    elf: [['Ael', 'Ely', 'Syl', 'Tha', 'Lor', 'Ny'], ['wen', 'thir', 'ara', 'dris', 'iel', 'anna']],
    gnome: [['Fizz', 'Tink', 'Bim', 'Wiz', 'Nib', 'Sprock'], ['wick', 'bolt', 'le', 'gear', 'sy', 'ket']],
    orc: [['Bru', 'Grak', 'Kar', 'Mog', 'Ur', 'Ruk'], ['tusk', 'gul', 'nok', 'dar', 'ka', 'rok']],
    undead: [['Mor', 'Vex', 'Sil', 'Cra', 'Ash', 'Nyx'], ['ten', 'ith', 'ul', 'vane', 'ira', 'grave']],
    minotaur: [['Bram', 'Tor', 'Hoof', 'Gar', 'Mak', 'Hrun'], ['hide', 'horn', 'dur', 'ok', 'ra', 'stomp']],
    troll: [['Zek', 'Ja', 'Mok', 'Ra', 'Tik', 'Uzo'], ['wu', 'ko', 'zi', 'tal', 'mun', 'ji']],
  }[race];
  return pick(parts[0]) + pick(parts[1]);
}
