'use strict';
// DOM interface: title and character creation, HUD, windows, NPC dialogs,
// vendor, travel, tooltips and touch controls.

const $ = (sel, root) => (root || document).querySelector(sel);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

const UI = {
  root: null, wins: {}, isDirty: true, preview: null, sel: null, npc: null, detail: null, choice: null,
  errT: 0, logLines: [], createState: null,

  init() {
    this.root = document.getElementById('ui');
    this.root.innerHTML = '';
    this.tip = h('<div id="tooltip" class="tooltip hidden"></div>');
    document.getElementById('stage').appendChild(this.tip);
    this.root.addEventListener('mouseover', (e) => this.onHover(e));
    this.root.addEventListener('mouseout', (e) => { if (e.target.closest('[data-tip]')) this.hideTip(); });
    this.showTitle();
  },

  dirty() { this.isDirty = true; },
  blocking() { return !!(this.wins.npc || this.wins.vendor || this.wins.stable || this.wins.menu || this.wins.death || this.wins.victory || this.wins.intro); },

  // ================================================================= title
  showTitle() {
    this.clearScreens();
    const chars = loadCharacters();
    this.sel = chars.length ? chars[0].id : null;
    const el = h(`<div class="screen" id="title">
      <div class="logo"><div class="logo-main">EMBERVALE</div><div class="logo-sub">LEGENDS</div></div>
      <div class="panel charlist"><div class="ph">Characters</div><div class="list"></div>
        <button class="btn gold" id="t-new">Create New Character</button></div>
      <div class="panel title-actions">
        <button class="btn big gold" id="t-play">Enter World</button>
        <button class="btn" id="t-del">Delete Character</button>
        <div class="sound-row"><label><input type="checkbox" id="t-sfx"> Sound</label><label><input type="checkbox" id="t-mus"> Music</label></div>
        <div class="small dim">A side-scrolling fantasy RPG. 8 races, 9 classes, 7 zones, level 1-20.</div>
      </div></div>`);
    this.root.appendChild(el);
    const list = $('.list', el);
    const renderList = () => {
      const cs = loadCharacters();
      list.innerHTML = cs.length ? '' : '<div class="dim small pad">No characters yet. Create one to begin your journey.</div>';
      for (const c of cs) {
        const row = h(`<div class="charrow ${c.id === this.sel ? 'sel' : ''}"><div class="cr-name" style="color:${CLASSES[c.cls].color}">${escapeHTML(c.name)}</div><div class="cr-sub">Level ${c.level} ${RACES[c.race].name} ${CLASSES[c.cls].name}</div><div class="cr-loc">${escapeHTML(SCREENS[c.screen] ? ZONES[SCREENS[c.screen].zone].name : '')}</div></div>`);
        row.onclick = () => { this.sel = c.id; SFX.play('click'); renderList(); };
        row.ondblclick = () => this.play();
        list.appendChild(row);
      }
      const c = cs.find((x) => x.id === this.sel);
      this.preview = c ? { race: c.race, cls: c.cls, skin: c.skin, hair: c.hair, level: c.level, equip: c.equip } : null;
      $('#t-play', el).disabled = !c; $('#t-del', el).disabled = !c;
    };
    renderList();
    $('#t-new', el).onclick = () => { SFX.play('click'); this.showCreate(); };
    $('#t-play', el).onclick = () => this.play();
    $('#t-del', el).onclick = () => {
      const c = loadCharacters().find((x) => x.id === this.sel);
      if (!c) return;
      this.confirm(`Delete ${c.name}, level ${c.level} ${CLASSES[c.cls].name}? This cannot be undone.`, () => { deleteCharacter(c.id); const cs = loadCharacters(); this.sel = cs.length ? cs[0].id : null; renderList(); });
    };
    const sfx = $('#t-sfx', el), mus = $('#t-mus', el);
    sfx.checked = SFX.enabled; mus.checked = SFX.musicOn;
    sfx.onchange = () => SFX.setSfx(sfx.checked); mus.onchange = () => SFX.setMusic(mus.checked);
    this.onEnter = () => this.play();
    if (!loadCharacters().length) this.showCreate();
  },

  play() {
    const c = loadCharacters().find((x) => x.id === this.sel);
    if (!c) return;
    SFX.unlock(); SFX.play('questaccept');
    this.clearScreens();
    this.preview = null;
    Game.start(c);
  },

  clearScreens() { this.root.querySelectorAll('.screen').forEach((e) => e.remove()); this.onEnter = null; },

  confirm(msg, yes) {
    const el = h(`<div class="modal-bg"><div class="panel modal"><div class="pad">${escapeHTML(msg)}</div><div class="row"><button class="btn gold" id="cf-y">Yes</button><button class="btn" id="cf-n">Cancel</button></div></div></div>`);
    this.root.appendChild(el);
    $('#cf-y', el).onclick = () => { el.remove(); yes(); };
    $('#cf-n', el).onclick = () => el.remove();
  },

  // ================================================================= creation
  showCreate() {
    this.clearScreens();
    const st = this.createState = { race: 'human', cls: 'warrior', skin: 0, hair: 0, name: '' };
    const el = h(`<div class="screen" id="create">
      <div class="panel cr-left"><div class="ph">Race</div><div class="grid races"></div><div class="ph">Class</div><div class="grid classes"></div></div>
      <div class="cr-mid"><div class="faction-badge"></div><div class="looks">
        <button class="btn sm" id="c-skin">Skin ◀▶</button><button class="btn sm" id="c-hair">Hair ◀▶</button><button class="btn sm" id="c-rand">Random</button></div></div>
      <div class="panel cr-right"><div class="info"></div>
        <div class="ph">Name</div><input id="c-name" maxlength="14" placeholder="Enter a name" autocomplete="off" spellcheck="false">
        <div class="row"><button class="btn" id="c-back">Back</button><button class="btn gold" id="c-ok">Create</button></div></div>
    </div>`);
    this.root.appendChild(el);
    const races = $('.races', el), classes = $('.classes', el);
    for (const r of RACE_ORDER) {
      const b = h(`<button class="pick" data-r="${r}"><span class="pk-name">${RACES[r].name}</span><span class="pk-sub" style="color:${FACTIONS[RACES[r].faction].color}">${FACTIONS[RACES[r].faction].short}</span></button>`);
      b.onclick = () => { st.race = r; st.skin = 0; st.hair = 0; SFX.play('click'); refresh(); };
      races.appendChild(b);
    }
    for (const c of CLASS_ORDER) {
      const b = h(`<button class="pick" data-c="${c}"><img src="${Icons.ability(CLASSES[c].abilities[0])}"><span class="pk-name" style="color:${CLASSES[c].color}">${CLASSES[c].name}</span></button>`);
      b.onclick = () => { st.cls = c; SFX.play('click'); refresh(); };
      classes.appendChild(b);
    }
    const name = $('#c-name', el);
    name.oninput = () => { st.name = name.value; };
    $('#c-skin', el).onclick = () => { st.skin = (st.skin + 1) % RACES[st.race].skins.length; refresh(); };
    $('#c-hair', el).onclick = () => { st.hair = (st.hair + 1) % RACES[st.race].hairs.length; refresh(); };
    $('#c-rand', el).onclick = () => { st.race = pick(RACE_ORDER); st.cls = pick(CLASS_ORDER); st.skin = randi(0, 3); st.hair = randi(0, 3); name.value = st.name = randomName(st.race); refresh(); };
    $('#c-back', el).onclick = () => { if (loadCharacters().length) this.showTitle(); };
    $('#c-ok', el).onclick = () => this.createChar();
    this.onEnter = () => this.createChar();
    const refresh = () => {
      races.querySelectorAll('.pick').forEach((b) => b.classList.toggle('sel', b.dataset.r === st.race));
      classes.querySelectorAll('.pick').forEach((b) => b.classList.toggle('sel', b.dataset.c === st.cls));
      const R = RACES[st.race], C = CLASSES[st.cls], F = FACTIONS[R.faction];
      st.skin %= R.skins.length; st.hair %= R.hairs.length;
      $('.info', el).innerHTML = `<div class="ph" style="color:${C.color}">${R.name} ${C.name}</div>
        <div class="small"><b>${C.role}</b> · ${C.res === 'mana' ? 'Mana' : C.res === 'rage' ? 'Rage' : 'Energy'} · ${cap(C.armorType)} armor</div>
        <div class="small pad-t">${C.desc}</div>
        <div class="small pad-t gold-t">${R.perk}</div>
        <div class="small pad-t dim">${R.lore}</div>
        <div class="small pad-t">Starts in <b style="color:${F.color}">${F.home}</b> (${F.name}).</div>`;
      $('.faction-badge', el).innerHTML = `<span style="color:${F.color}">${F.name}</span>`;
      const gear = starterGear(st.cls);
      this.preview = { race: st.race, cls: st.cls, skin: R.skins[st.skin], hair: R.hairs[st.hair], level: 1, equip: gear };
    };
    refresh();
    setTimeout(() => { try { if (!Input.touch) name.focus(); } catch (e) { /* ignore */ } }, 50);
  },

  createChar() {
    const st = this.createState;
    let n = (st.name || '').trim().replace(/[^A-Za-zÀ-ÿ' -]/g, '');
    if (n.length < 2) { this.flashInput(); return; }
    n = n.charAt(0).toUpperCase() + n.slice(1);
    const R = RACES[st.race];
    const ch = newCharacter(n, st.race, st.cls, R.skins[st.skin], R.hairs[st.hair]);
    storeCharacter(ch);
    this.sel = ch.id;
    this.play();
  },

  flashInput() { const i = $('#c-name'); if (!i) return; i.classList.add('bad'); i.placeholder = 'Name needs 2+ letters'; setTimeout(() => i.classList.remove('bad'), 600); SFX.play('error'); },

  drawPreview(ctx, t) {
    const pv = this.preview;
    if (!pv) return;
    const fake = { race: pv.race, cls: pv.cls, skin: pv.skin, hair: pv.hair, equip: pv.equip || {} };
    ctx.save();
    ctx.translate(480, 400);
    ellipse(ctx, 0, 0, 70, 12, 'rgba(0,0,0,0.35)');
    ctx.scale(2.6, 2.6);
    drawHumanoid(ctx, lookForPlayer(fake), { t, walk: 0, moving: false, atk: -1, cast: Math.sin(t * 0.8) > 0.92, castColor: CLASSES[pv.cls].color, ranged: false });
    ctx.restore();
  },

  // ================================================================= HUD
  enterWorld(p) {
    this.clearScreens();
    this.root.querySelectorAll('.hud, .win, .touch').forEach((e) => e.remove());
    this.wins = {};
    this.logLines = [];
    const cls = CLASSES[p.cls];
    const hud = h(`<div class="hud">
      <div class="uframe" id="pf"><canvas class="portrait" width="64" height="64"></canvas><div class="uf-body"><div class="uf-name"><span class="nm"></span><span class="lv"></span></div>
        <div class="bar hp"><div class="fill"></div><span></span></div><div class="bar res ${p.resType}"><div class="fill"></div><span></span></div><div class="cps"></div></div></div>
      <div class="uframe target hidden" id="tf"><div class="uf-body"><div class="uf-name"><span class="nm"></span><span class="lv"></span></div><div class="bar hp"><div class="fill"></div><span></span></div><div class="tcast hidden"><div class="fill"></div><span></span></div></div></div>
      <div class="buffs" id="pbuffs"></div><div class="buffs" id="tbuffs"></div>
      <div id="zone"><div class="zn"></div><div class="sn"></div><div class="strip"></div></div>
      <div id="menubar"></div>
      <div id="tracker"></div>
      <div id="log"></div>
      <div id="castbar" class="hidden"><div class="fill"></div><span></span></div>
      <div id="bar"></div>
      <div id="xpbar"><div class="fill"></div><span></span></div>
      <div id="money"></div>
      <div id="errors"></div><div id="toasts"></div><div id="banner" class="hidden"></div><div id="emotes"></div>
    </div>`);
    this.root.appendChild(hud);
    this.hud = hud;
    // menu buttons
    const mb = $('#menubar', hud);
    for (const [k, label, key] of [['char', 'Character', 'C'], ['bags', 'Bags', 'B'], ['quests', 'Quests', 'L'], ['spells', 'Spells', 'P'], ['talents', 'Talents', 'T'], ['map', 'Map', 'M'], ['menu', 'Menu', 'Esc']]) {
      const b = h(`<button class="mbtn" data-w="${k}" title="${label} (${key})">${{ char: '☺', bags: '▣', quests: '!', spells: '✦', talents: '❖', map: '⌖', menu: '≡' }[k]}<small>${label}</small></button>`);
      b.onclick = () => { SFX.play('click'); k === 'menu' ? this.escape() : this.toggle(k); };
      mb.appendChild(b);
    }
    // action bar
    const bar = $('#bar', hud);
    const atk = h(`<div class="ab" data-act="attack" data-tip="attack"><img src="${Icons.get(cls.auto.ranged && p.cls === 'hunter' ? 'arrow' : cls.auto.ranged ? 'star' : 'sword', '#8a8a8a', '#202020')}"><span class="kb">R</span></div>`);
    atk.onclick = () => startAttack(Game.player);
    bar.appendChild(atk);
    playerAbilities(p).forEach((ab, i) => {
      const b = h(`<div class="ab" data-ab="${ab.id}" data-tip="ab:${ab.id}"><img src="${Icons.ability(ab)}"><div class="cd"></div><span class="kb">${i + 1}</span><span class="lock">${ab.lvl}</span></div>`);
      b.onclick = () => useAbility(Game.player, ab);
      bar.appendChild(b);
    });
    for (const [type, key] of [['hp', '7'], ['mp', '8']]) {
      if (type === 'mp' && p.resType !== 'mana') continue;
      const b = h(`<div class="ab pot" data-pot="${type}" data-tip="pot:${type}"><img src="${itemIcon(makePotion(type === 'hp' ? 'hp1' : 'mp1', 1))}"><div class="cd"></div><span class="kb">${key}</span><span class="cnt"></span></div>`);
      b.onclick = () => usePotion(Game.player, type);
      bar.appendChild(b);
    }
    this.buildTouch();
    this.drawPortrait(p);
    this.log(`Welcome to Embervale, ${escapeHTML(p.name)}.`, 'sys', true);
    if (p.talentsWereReset) {
      delete p.talentsWereReset;
      this.log('The talent trees grew a new row, so your talent points were given back. Open Talents (T) to spend them again.', 'sys', true);
      setTimeout(() => this.toast('Talents refunded: the trees have a new row!', 'info'), 1200);
    }
    this.dirty();
  },

  buildTouch() {
    if (!Input.touch) return;
    this.root.classList.add('is-touch');
    const t = h(`<div class="touch">
      <div class="tb tl" data-k="left">◀</div><div class="tb tr" data-k="right">▶</div><div class="tb tj" data-k="jump">▲</div>
      <div class="tb tatk" data-k="attack">⚔</div><div class="tb tint hidden" data-k="interact">E</div><div class="tb ttgt" data-k="target">◎</div>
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
        e.preventDefault(); SFX.unlock(); b.classList.add('on');
        if (k === 'left' || k === 'right') set(k, true);
        else if (k === 'jump') { if (!this.blocking()) Input.jumpPressed = true; }
        else if (k === 'attack') startAttack(Game.player);
        else if (k === 'interact') Game.interact();
        else if (k === 'target') cycleTarget(Game.player);
      };
      const up = (e) => { e.preventDefault(); b.classList.remove('on'); if (k === 'left' || k === 'right') set(k, false); };
      b.addEventListener('touchstart', down, { passive: false });
      b.addEventListener('touchend', up, { passive: false });
      b.addEventListener('touchcancel', up, { passive: false });
      b.addEventListener('mousedown', down); b.addEventListener('mouseup', up); b.addEventListener('mouseleave', up);
    });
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
    ctx.translate(30 - hp.r * 0.35 * sc, 36 - hp.y * sc); ctx.scale(sc, sc);
    drawHumanoid(ctx, L, { t: 0, walk: 0, moving: false, atk: -1 });
    ctx.restore();
  },

  updateHUD() {
    if (Game.mode !== 'play' || !this.hud) return;
    const p = Game.player, hud = this.hud;
    const setBar = (el, cur, max, text) => { el.firstElementChild.style.width = (max > 0 ? clamp(cur / max, 0, 1) * 100 : 0) + '%'; el.lastElementChild.textContent = text; };
    $('#pf .nm', hud).textContent = p.name;
    $('#pf .lv', hud).textContent = p.level;
    const tb = $('#menubar [data-w="talents"]', hud);
    if (tb) { const n = talentsUnspent(p); if (tb.dataset.n !== String(n)) { tb.dataset.n = n; tb.classList.toggle('pts', n > 0); } }
    setBar($('#pf .hp', hud), p.hp, p.st.maxHp, `${Math.ceil(p.hp)} / ${p.st.maxHp}`);
    setBar($('#pf .res', hud), p.res, p.st.maxRes, `${Math.floor(p.res)} / ${p.st.maxRes}`);
    const cps = $('#pf .cps', hud);
    if (p.cls === 'rogue') { const s = '●'.repeat(p.cp) + '○'.repeat(5 - p.cp); if (cps.textContent !== s) cps.textContent = s; }
    if (p.form === 'bear' && !hud.classList.contains('bear')) hud.classList.add('bear'); else if (p.form !== 'bear') hud.classList.remove('bear');
    // target frame
    const tf = $('#tf', hud), t = p.target;
    if (t && Game.units.includes(t)) {
      tf.classList.remove('hidden');
      $('.nm', tf).textContent = t.name;
      const lv = $('.lv', tf); lv.textContent = t.rank === 'boss' ? '☠' : t.level + (t.rank === 'elite' ? '+' : ''); lv.style.color = conColor(t.level, p.level);
      tf.classList.toggle('elite', t.rank !== 'normal');
      setBar($('.hp', tf), t.hp, t.st.maxHp, t.alive ? `${Math.ceil(t.hp)} / ${t.st.maxHp}` : 'Dead');
      const tc = $('.tcast', tf);
      if (t.cast && t.alive) { tc.classList.remove('hidden'); tc.firstElementChild.style.width = (t.cast.el / t.cast.total) * 100 + '%'; tc.lastElementChild.textContent = t.cast.name || 'Casting'; }
      else tc.classList.add('hidden');
      this.renderAuras($('#tbuffs', hud), t.auras.filter((a) => a.icon), true);
    } else { tf.classList.add('hidden'); $('#tbuffs', hud).innerHTML = ''; }
    this.renderAuras($('#pbuffs', hud), p.auras.filter((a) => a.icon), false);
    // cast bar
    const cb = $('#castbar', hud);
    if (p.cast) { cb.classList.remove('hidden'); cb.firstElementChild.style.width = (p.cast.el / p.cast.total) * 100 + '%'; cb.lastElementChild.textContent = p.cast.gather ? p.cast.name : p.cast.ab.name; }
    else cb.classList.add('hidden');
    // action bar
    for (const b of hud.querySelectorAll('#bar .ab[data-ab]')) {
      const ab = ABIL[b.dataset.ab];
      const locked = p.level < ab.lvl;
      b.classList.toggle('locked', locked);
      const cd = Math.max(p.cds[ab.id] || 0, ab.offGcd ? 0 : p.gcd);
      const tot = (p.cds[ab.id] || 0) > 0 ? playerCd(p, ab) : 1;
      b.querySelector('.cd').style.height = (cd > 0 ? (cd / tot) * 100 : 0) + '%';
      b.classList.toggle('nores', !locked && p.res < playerCost(p, ab) && !(ab.toggle && p.form));
      b.classList.toggle('active', (ab.toggle && p.form === 'bear') || (ab.id === 'r_shroud' && hasFlag(p, 'stealth')) || (p.cast && p.cast.ab === ab));
      const far = !locked && p.target && p.target.alive && ab.range && ab.range !== 0 && checkRange(p, ab, p.target);
      b.classList.toggle('far', !!far);
    }
    for (const b of hud.querySelectorAll('#bar .ab[data-pot]')) {
      const type = b.dataset.pot;
      let n = 0; for (const it of p.bags) if (it && it.kind === 'potion' && POTIONS[it.pid].type === type && POTIONS[it.pid].req <= p.level) n += it.count;
      b.querySelector('.cnt').textContent = n || '';
      b.classList.toggle('nores', n === 0);
      b.querySelector('.cd').style.height = (p.potionCd > 0 ? (p.potionCd / POTION_CD) * 100 : 0) + '%';
    }
    const atk = $('#bar .ab[data-act]', hud); atk.classList.toggle('active', p.autoAttack);
    // xp
    const xb = $('#xpbar', hud);
    if (p.level >= LEVEL_CAP) setBar(xb, 1, 1, `Level ${LEVEL_CAP} - maximum level`);
    else setBar(xb, p.xp, xpToNext(p.level), `Level ${p.level}  ·  XP ${p.xp} / ${xpToNext(p.level)}`);
    // touch interact button
    if (Input.touch) { const it = Game.nearestInteractable(); const ib = $('.tint', this.root); if (ib) { ib.classList.toggle('hidden', !it); if (it) ib.textContent = it.kind === 'npc' ? '💬' : it.kind === 'door' ? '⇥' : '✋'; } }
    // errors fade
    if (this.errT > 0) { this.errT -= 1 / 60; if (this.errT <= 0) $('#errors', hud).textContent = ''; }
    if (this.isDirty) { this.isDirty = false; this.refreshDirty(); }
  },

  renderAuras(el, auras, debuffView) {
    const key = auras.map((a) => a.id + Math.ceil(a.dur)).join(',');
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    el.innerHTML = auras.map((a) => `<div class="aura ${a.debuff ? 'debuff' : ''}" title="${escapeHTML(a.name)}"><img src="${Icons.get(a.icon[0], a.icon[1], a.icon[2])}"><span>${a.dur < 100 ? Math.ceil(a.dur) : ''}</span></div>`).join('');
  },

  refreshDirty() {
    const p = Game.player;
    $('#money', this.hud).innerHTML = fmtMoneyHTML(p.money);
    this.renderTracker();
    this.renderZone();
    if (this.wins.char) this.renderChar();
    if (this.wins.bags) this.renderBags();
    if (this.wins.quests) this.renderQuests();
    if (this.wins.vendor) this.renderVendor();
    if (this.wins.npc) this.renderNPC();
    this.drawPortrait(p);
  },

  renderZone() {
    const sc = Game.screen, z = ZONES[sc.zone];
    const el = $('#zone', this.hud);
    $('.zn', el).textContent = z.name;
    $('.zn', el).style.color = conColor(Math.round((z.lvl[0] + z.lvl[1]) / 2), Game.player.level);
    $('.sn', el).textContent = sc.name + (sc.safe ? ' (safe)' : '');
    const chain = zoneChain(sc.zone);
    $('.strip', el).innerHTML = chain.map((id) => `<i class="${id === sc.id || (sc.cave && caveExit(sc) === id) ? 'here' : ''} ${SCREENS[id].safe ? 'town' : ''}"></i>`).join('');
  },

  renderTracker() {
    const p = Game.player;
    const el = $('#tracker', this.hud);
    const ids = Object.keys(p.quests);
    if (!ids.length) { el.innerHTML = ''; return; }
    el.innerHTML = ids.slice(0, 6).map((id) => {
      const q = QUESTS[id], st = p.quests[id];
      const done = questIsComplete(p, q);
      const lines = q.obj ? q.obj.map((o, i) => `<div class="tq-o ${st.prog[i] >= o.n ? 'ok' : ''}">- ${escapeHTML(objLabel(o))}: ${st.prog[i]}/${o.n}</div>`).join('') : `<div class="tq-o">- Speak to ${escapeHTML(NPCS[q.to].name)}</div>`;
      return `<div class="tq ${done ? 'done' : ''}"><div class="tq-n">${escapeHTML(q.name)}${done ? ' (Complete)' : ''}</div>${done && q.obj ? `<div class="tq-o ok">Return to ${escapeHTML(NPCS[questFinisher(q)].name)}</div>` : lines}</div>`;
    }).join('') + (ids.length > 6 ? `<div class="tq-o dim">+${ids.length - 6} more (L)</div>` : '');
  },

  // ================================================================= feedback
  error(msg) {
    if (!this.hud) return;
    const el = $('#errors', this.hud);
    el.textContent = msg; this.errT = 1.6;
    SFX.play('error');
  },
  toast(msg, kind) {
    if (!this.hud) return;
    const el = h(`<div class="toast ${kind || ''}">${escapeHTML(msg)}</div>`);
    const box = $('#toasts', this.hud);
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.classList.add('fade'), 2600);
    setTimeout(() => el.remove(), 3400);
  },
  log(msg, cls, isHTML) {
    if (!this.hud) return;
    const el = $('#log', this.hud);
    const line = h(`<div class="ll ${cls || ''}"></div>`);
    if (isHTML) line.innerHTML = msg; else line.textContent = msg;
    el.appendChild(line);
    while (el.children.length > (Input.touch ? 4 : 7)) el.firstChild.remove();
    setTimeout(() => line.classList.add('old'), 12000);
  },
  questMsg(msg) { this.toast(msg, 'quest'); },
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
  zoneBanner(z, screenName, changed) {
    const el = this.hud && $('#banner', this.hud);
    if (!el) return;
    el.innerHTML = `<div class="b-zone">${escapeHTML(z.name)}</div><div class="b-sub">${escapeHTML(screenName)} · Levels ${z.lvl[0]}-${z.lvl[1]}</div>`;
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => el.classList.add('hidden'), 3200);
    SFX.setMood(Game.screen.safe ? 'town' : Game.screen.cave ? 'cave' : Game.screen.theme);
    if (changed) this.log(`Entering ${z.name}.`, 'sys');
  },
  screenBanner(name) {
    SFX.setMood(Game.screen.safe ? 'town' : Game.screen.cave ? 'cave' : Game.screen.theme);
    const el = this.hud && $('#banner', this.hud);
    if (!el) return;
    el.innerHTML = `<div class="b-sub big">${escapeHTML(name)}</div>`;
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => el.classList.add('hidden'), 1600);
  },
  levelUp(lvl, gains) {
    this.toast(`Level ${lvl}!`, 'level');
    this.log(`You have reached level ${lvl}! ${gains}`, 'xp');
  },

  // ================================================================= windows
  toggle(name) { if (this.wins[name]) this.closeWin(name); else this.openWin(name); },
  openWin(name) {
    if (Game.mode !== 'play') return;
    if (['npc', 'vendor', 'stable'].includes(name) === false && ['quests', 'spells', 'talents', 'map', 'menu'].includes(name)) { for (const k of ['quests', 'spells', 'talents', 'map']) if (k !== name) this.closeWin(k); }
    if (this.wins[name]) { this.wins[name].remove(); }
    const el = h(`<div class="win panel" id="w-${name}"><div class="wh"><span class="wt"></span><button class="x">✕</button></div><div class="wb"></div></div>`);
    $('.x', el).onclick = () => { SFX.play('close'); this.closeWin(name); };
    this.root.appendChild(el);
    this.wins[name] = el;
    SFX.play('open');
    const r = { char: () => this.renderChar(), bags: () => this.renderBags(), quests: () => this.renderQuests(), spells: () => this.renderSpells(), talents: () => this.renderTalents(), map: () => this.renderMap(), menu: () => this.renderMenu() }[name];
    if (r) r();
    return el;
  },
  closeWin(name) {
    const w = this.wins[name];
    if (!w) return;
    w.remove(); delete this.wins[name];
    this.hideTip(); this.closeCtx();
    if (name === 'npc') { this.npc = null; this.detail = null; if (this.wins.vendor) this.closeWin('vendor'); if (this.wins.stable) this.closeWin('stable'); }
    if (name === 'vendor' && this.wins.bags && this.bagsByVendor) { this.closeWin('bags'); this.bagsByVendor = false; }
    if ((name === 'vendor' || name === 'stable') && this.wins.npc) this.wins.npc.classList.remove('hidden');
  },
  closeAll() { for (const k of Object.keys(this.wins)) if (k !== 'death' && k !== 'victory') this.closeWin(k); },
  escape() {
    if (this.ctxEl) return this.closeCtx();
    const open = Object.keys(this.wins).filter((k) => k !== 'death' && k !== 'victory');
    if (open.length) { this.closeAll(); return; }
    if (Game.player && Game.player.target) { setTarget(Game.player, null); return; }
    this.openWin('menu');
  },

  // ---------------------------------------------------------------- character
  renderChar() {
    const p = Game.player, w = this.wins.char;
    $('.wt', w).textContent = `${p.name} - Level ${p.level} ${RACES[p.race].name} ${CLASSES[p.cls].name}`;
    const st = p.st;
    const slot = (s) => { const it = p.equip[s]; return `<div class="slot ${it ? 'q' + it.q : 'empty'}" data-eq="${s}" ${it ? `data-tip="eq:${s}"` : ''}>${it ? `<img src="${itemIcon(it)}">` : `<span class="sl">${SLOT_NAME[s]}</span>`}</div>`; };
    const dps = ((st.wmin + st.wmax) / 2 + (st.ap / 14) * st.wspd) / st.wspd;
    // all equip effects, summed (two items helping the same ability add up)
    const gfx = {};
    for (const s of SLOTS) { const it = p.equip[s]; if (it && it.fx) for (const k in it.fx) gfx[k] = (gfx[k] || 0) + it.fx[k]; }
    for (const k in gfx) if (k.startsWith('cd_') || k.startsWith('cast_')) { const ab = ABIL[k.slice(k.indexOf('_') + 1)]; if (ab) gfx[k] = Math.min(gfx[k], (k.startsWith('cd_') ? ab.cd : ab.cast) * 0.5); }
    const fxl = gearFxLines(gfx).map((l) => `<div class="tt-stat">• ${escapeHTML(l)}</div>`);
    // two tabs: the hero in its gear, and the numbers
    const tab = this.charTab === 'stats' ? 'stats' : 'gear';
    const tabs = `<div class="tabs">${[['gear', 'Gear'], ['stats', 'Stats']].map(([k, n]) => `<button class="tab ${tab === k ? 'on' : ''}" data-ctab="${k}">${n}</button>`).join('')}</div>`;
    $('.wb', w).innerHTML = tabs + (tab === 'gear' ? `<div class="charwin">
      <div class="eqcol">${['head', 'neck', 'chest', 'hands', 'ring'].map(slot).join('')}</div>
      <div class="char-model"><canvas id="char-model" width="560" height="480"></canvas></div>
      <div class="eqcol">${['legs', 'feet', 'weapon', 'offhand'].map(slot).join('')}</div>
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
    this.drawCharModel($('#char-model', w), p);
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
    ctx.translate(W / 2, floor);
    ctx.scale(k, k);
    try { drawHumanoid(ctx, L, { t: 0.6, walk: 0, moving: false, atk: -1, cast: false, ranged: false }); } catch (e) { /* drawing is cosmetic */ }
    ctx.restore();
  },

  // ---------------------------------------------------------------- bags
  renderBags() {
    const p = Game.player, w = this.wins.bags;
    $('.wt', w).textContent = `Bags (${BAG_SIZE - freeSlots(p)}/${BAG_SIZE})`;
    const vendor = !!this.wins.vendor;
    $('.wb', w).innerHTML = `<div class="bags">${p.bags.map((it, i) => `<div class="slot ${it ? 'q' + it.q : 'empty'} ${it && it.kind === 'equip' && !canEquip(p, it) && isUpgrade(p, it) ? 'upg' : ''}" data-bag="${i}" ${it ? `data-tip="bag:${i}"` : ''}>${it ? `<img src="${itemIcon(it)}">${it.count > 1 ? `<span class="cnt">${it.count}</span>` : ''}` : ''}</div>`).join('')}</div>
      <div class="row bagfoot"><div class="money">${fmtMoneyHTML(p.money)}</div>${vendor ? '<button class="btn sm" id="sell-junk">Sell Junk</button>' : ''}<button class="btn sm" id="sort-bags">Sort</button></div>
      <div class="small dim">${Input.touch ? 'Tap an item for options.' : 'Click an item for options, right-click to ' + (vendor ? 'sell' : 'equip/use') + '.'}</div>`;
    w.querySelectorAll('[data-bag]').forEach((el) => {
      const i = +el.dataset.bag;
      el.onclick = (e) => this.slotClick(e, 'bag', i);
      el.oncontextmenu = (e) => { e.preventDefault(); if (!p.bags[i]) return; if (this.wins.vendor) sellItem(p, i); else useItem(p, i); this.hideTip(); };
    });
    const sj = $('#sell-junk', w); if (sj) sj.onclick = () => sellJunk(p);
    $('#sort-bags', w).onclick = () => { const order = { equip: 0, potion: 1, junk: 2 }; const items = p.bags.filter(Boolean).sort((a, b) => order[a.kind] - order[b.kind] || (b.q || 0) - (a.q || 0) || (b.ilvl || 0) - (a.ilvl || 0)); p.bags = items.concat(new Array(BAG_SIZE - items.length).fill(null)); this.dirty(); };
    // highlight upgrades
    w.querySelectorAll('[data-bag]').forEach((el) => { const it = p.bags[+el.dataset.bag]; if (it && it.kind === 'equip' && !canEquip(p, it) && isUpgrade(p, it)) el.classList.add('upg'); else el.classList.remove('upg'); });
  },

  slotClick(e, where, key) {
    const p = Game.player;
    const it = where === 'bag' ? p.bags[key] : p.equip[key];
    if (!it) return;
    this.closeCtx();
    const actions = [];
    if (where === 'eq') actions.push(['Unequip', () => unequipItem(p, key)]);
    else {
      if (it.kind === 'equip') actions.push(['Equip', () => equipItem(p, key)]);
      if (it.kind === 'potion') actions.push(['Use', () => useItem(p, key)]);
      if (this.wins.vendor) actions.push([`Sell (${fmtMoney(itemPrice(it) * (it.count || 1))})`, () => sellItem(p, key)]);
      actions.push(['Destroy', () => this.confirm(`Destroy ${it.name}?`, () => destroyItem(p, key))]);
    }
    actions.push(['Cancel', () => {}]);
    const compare = it.kind === 'equip' && where === 'bag' ? p.equip[it.slot] : null;
    const el = h(`<div class="ctx panel"><div class="ctx-tip">${itemTooltipHTML(it, p, compare)}</div><div class="ctx-acts"></div></div>`);
    const acts = $('.ctx-acts', el);
    for (const [label, fn] of actions) { const b = h(`<button class="btn sm">${escapeHTML(label)}</button>`); b.onclick = () => { this.closeCtx(); fn(); }; acts.appendChild(b); }
    this.root.appendChild(el);
    this.ctxEl = el;
    this.hideTip();
    const r = this.toLocal(e.clientX, e.clientY);
    el.style.left = clamp(r.x + 10, 4, VW - 250) + 'px';
    el.style.top = clamp(r.y - 40, 4, VH - el.offsetHeight - 4) + 'px';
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
    else if (k.startsWith('tal:')) { const t = TALENT_BY_ID[k.slice(4)], r = talentRank(p, t.id), blk = talentBlock(p, t.id); html = `<div class="tt-name">${t.name}</div><div class="tt-dim">Rank ${r}/${t.max}</div>${r ? `<div>${t.desc(r)}</div>` : ''}${r < t.max ? `<div${r ? ' class="tt-dim"' : ''}>${r ? 'Next rank: ' : ''}${t.desc(r + 1)}</div>` : ''}${blk && blk !== 'Fully learned' ? `<div class="tt-bad">${blk}</div>` : '<div class="tt-dim">Click again to learn</div>'}`; }
    else if (k.startsWith('pot:')) html = `<div class="tt-name">${k.endsWith('hp') ? 'Healing' : 'Mana'} Potion</div><div>Drink your strongest ${k.endsWith('hp') ? 'healing' : 'mana'} potion.</div><div class="tt-dim">Key: ${k.endsWith('hp') ? '7' : '8'} · buy more from merchants</div>`;
    else if (k.startsWith('bag:')) { const it = p.bags[+k.slice(4)]; if (it) html = itemTooltipHTML(it, p, it.kind === 'equip' ? p.equip[it.slot] : null); }
    else if (k.startsWith('eq:')) { const it = p.equip[k.slice(3)]; if (it) html = itemTooltipHTML(it, p, null); }
    else if (k.startsWith('rw:')) { const it = this.rewardItems && this.rewardItems[+k.slice(3)]; if (it) html = itemTooltipHTML(it, p, p.equip[it.slot]); }
    else if (k.startsWith('buy:')) { const pd = POTIONS[k.slice(4)]; html = itemTooltipHTML(makePotion(k.slice(4), 1), p) + `<div class="tt-price">Buy: ${fmtMoneyHTML(pd.price)}</div>`; }
    if (!html) return;
    this.showTip(html, e.clientX, e.clientY);
  },
  showTip(html, cx, cy) {
    const t = this.tip;
    t.innerHTML = html; t.classList.remove('hidden');
    const r = this.toLocal(cx, cy);
    const w = t.offsetWidth, hh = t.offsetHeight;
    t.style.left = clamp(r.x + 16, 4, VW - w - 4) + 'px';
    t.style.top = clamp(r.y - hh - 10, 4, VH - hh - 4) + 'px';
  },
  hideTip() { this.tip.classList.add('hidden'); },

  // ---------------------------------------------------------------- quest log
  renderQuests() {
    const p = Game.player, w = this.wins.quests;
    const ids = Object.keys(p.quests);
    $('.wt', w).textContent = `Quest Log (${ids.length})`;
    if (!this.qsel || !p.quests[this.qsel]) this.qsel = ids[0];
    const q = this.qsel && QUESTS[this.qsel];
    $('.wb', w).innerHTML = `<div class="qlog"><div class="ql-list">${ids.length ? ids.map((id) => `<div class="ql-row ${id === this.qsel ? 'sel' : ''} ${questIsComplete(p, QUESTS[id]) ? 'done' : ''}" data-q="${id}"><span style="color:${conColor(QUESTS[id].lvl, p.level)}">[${QUESTS[id].lvl}]</span> ${escapeHTML(QUESTS[id].name)}</div>`).join('') : '<div class="dim pad">No active quests. Look for NPCs with a yellow <b class="gold-t">!</b></div>'}
      <div class="small dim pad-t">Completed: ${p.done.size}</div></div>
      <div class="ql-detail">${q ? questDetailHTML(p, q, true) + `<div class="row"><button class="btn sm" id="ql-ab">Abandon</button></div>` : ''}</div></div>`;
    w.querySelectorAll('[data-q]').forEach((el) => (el.onclick = () => { this.qsel = el.dataset.q; this.renderQuests(); }));
    const ab = $('#ql-ab', w); if (ab) ab.onclick = () => this.confirm(`Abandon "${q.name}"?`, () => abandonQuest(p, q.id));
    this.bindRewardTips(w, q);
  },

  bindRewardTips(w, q) {
    if (!q) return;
    const r = questRewards(Game.player, q);
    this.rewardItems = r.items;
    w.querySelectorAll('[data-rw]').forEach((el) => {
      const i = +el.dataset.rw;
      el.onclick = (e) => { if (this.detail && this.detail.mode === 'turnin') { this.choice = i; this.renderNPC(); } else if (Input.touch) this.showTip(itemTooltipHTML(r.items[i], Game.player, Game.player.equip[r.items[i].slot]), e.clientX, e.clientY); };
    });
  },

  // ---------------------------------------------------------------- spellbook
  renderSpells() {
    const p = Game.player, w = this.wins.spells;
    $('.wt', w).textContent = `${CLASSES[p.cls].name} Abilities`;
    $('.wb', w).innerHTML = `<div class="spells">${playerAbilities(p).map((ab, i) => `<div class="sp-row ${p.level < ab.lvl ? 'locked' : ''}"><img src="${Icons.ability(ab)}"><div><div class="sp-n">${i + 1}. ${ab.name} <span class="dim small">${p.level < ab.lvl ? '· learned at level ' + ab.lvl : ''}</span></div><div class="small">${abilityMeta(p, ab)}</div><div class="small">${ab.desc(p)}</div></div></div>`).join('')}</div>
      <div class="small dim pad-t">${classTips(p)}</div>`;
  },

  // ---------------------------------------------------------------- talents
  renderTalents() {
    const p = Game.player, w = this.wins.talents;
    if (!w) return;
    const trees = TALENTS[p.cls];
    const free = talentsUnspent(p);
    $('.wt', w).textContent = `${CLASSES[p.cls].name} Talents`;
    if (!this.tsel || !TALENT_BY_ID[this.tsel] || TALENT_BY_ID[this.tsel].cls !== p.cls) this.tsel = trees[0].talents[0].id;
    const node = (t) => {
      const r = talentRank(p, t.id), blk = talentBlock(p, t.id);
      const off = r === 0 && blk && blk !== 'No points left' && !blk.startsWith('Next point');
      return `<div class="tn ${r ? 'has' : ''} ${r >= t.max ? 'max' : ''} ${off ? 'off' : ''} ${t.cap ? 'cap' : ''} ${this.tsel === t.id ? 'sel' : ''} ${!blk ? 'can' : ''}" data-tal="${t.id}" data-tip="tal:${t.id}"><img src="${Icons.get(t.icon[0], t.icon[1], t.icon[2])}"><span class="rk">${r}/${t.max}</span></div>`;
    };
    const tree = (tr) => {
      const spent = treeSpent(p, tr.id);
      const rows = TALENT_REQ.map((_, row) => {
        const locked = spent < TALENT_REQ[row];
        return `<div class="tal-row ${locked ? 'locked' : ''}"><span class="req">${TALENT_REQ[row] ? (locked ? '🔒 ' : '') + TALENT_REQ[row] : ''}</span>${tr.talents.filter((t) => t.row === row).map(node).join('')}</div>`;
      }).join('');
      return `<div class="tal-tree"><div class="tt-h"><img src="${Icons.get(tr.icon[0], tr.icon[1], tr.icon[2])}"><div><b>${tr.name}</b> <span class="gold-t">${spent}</span><div class="dim small">${tr.desc}</div></div></div>${rows}</div>`;
    };
    const t = TALENT_BY_ID[this.tsel];
    const r = talentRank(p, t.id), blk = talentBlock(p, t.id);
    const trName = trees.find((x) => x.id === t.tree).name;
    $('.wb', w).innerHTML = `<div class="tal">
      <div class="tal-top"><span>Points to spend: <b class="gold-t big-n">${free}</b> <span class="dim small">· ${talentSpent(p)} spent · one point per level from 2 to ${LEVEL_CAP}</span></span>
        <span><button class="btn sm" id="tal-sug" ${free > 0 ? '' : 'disabled'} title="Spend remaining points along a ready-made build">Suggest</button> <button class="btn sm" id="tal-reset" ${talentSpent(p) ? '' : 'disabled'}>Reset (free)</button></span></div>
      <div class="tal-trees">${trees.map(tree).join('')}</div>
      <div class="tal-info"><img src="${Icons.get(t.icon[0], t.icon[1], t.icon[2])}"><div class="ti-b">
        <div><b class="${t.cap ? 'gold-t' : ''}">${t.name}</b> <span class="dim small">${trName} · rank ${r}/${t.max}${t.cap ? ' · capstone' : ''}</span></div>
        ${r ? `<div>${t.desc(r)}</div>` : ''}
        ${r < t.max ? `<div class="${r ? 'dim' : ''}">${r ? 'Next rank: ' : ''}${t.desc(r + 1)}</div>` : ''}
        ${blk && blk !== 'Fully learned' ? `<div class="tt-bad small">${blk}</div>` : ''}
      </div><button class="btn gold" id="tal-learn" ${blk ? 'disabled' : ''}>${r >= t.max ? 'Learned' : 'Learn'}</button></div>
    </div>`;
    w.querySelectorAll('[data-tal]').forEach((el) => {
      el.onclick = () => { if (this.tsel === el.dataset.tal && !Input.touch) this.learnSel(); else { this.tsel = el.dataset.tal; SFX.play('click'); this.renderTalents(); } };
    });
    $('#tal-learn', w).onclick = () => this.learnSel();
    $('#tal-reset', w).onclick = () => {
      if (inCombat(p)) return this.error('Cannot reset talents in combat');
      this.confirm('Unlearn all talents and get your points back?', () => { resetTalents(p); Game.save(); SFX.play('close'); this.renderTalents(); this.dirty(); });
    };
    $('#tal-sug', w).onclick = () => {
      const main = trees.reduce((b, tr, i) => (treeSpent(p, tr.id) > treeSpent(p, trees[b].id) ? i : b), talentSpent(p) ? 0 : TALENT_MAIN[p.cls]);
      autoTalents(p, main); Game.save(); SFX.play('levelup'); this.renderTalents(); this.dirty();
    };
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
    const rows = ZONE_ORDER.map((zid) => {
      const z = ZONES[zid];
      const chain = zoneChain(zid);
      const cells = chain.map((id) => {
        const s = SCREENS[id];
        const doors = (s.objects || []).filter((o) => o.t === 'door' && SCREENS[o.to] && SCREENS[o.to].cave).map((o) => SCREENS[o.to].name);
        return `<div class="mc ${id === cur ? 'here' : ''} ${s.safe ? 'town' : ''}" title="${escapeHTML(s.name)}"><span>${escapeHTML(s.name)}</span>${doors.length ? `<em>⤓ ${escapeHTML(doors[0])}</em>` : ''}</div>`;
      }).join('<b>›</b>');
      return `<div class="mz ${zid === Game.screen.zone ? 'cur' : ''}"><div class="mz-n" style="color:${conColor(Math.round((z.lvl[0] + z.lvl[1]) / 2), p.level)}">${z.name} <small>${z.lvl[0]}-${z.lvl[1]}</small></div><div class="mz-cells">${cells}</div><div class="small dim">${z.blurb}</div></div>`;
    }).join('');
    $('.wb', w).innerHTML = `<div class="map">${rows}</div><div class="small dim pad-t">Brightvale and Scorchfield both lead to Greywood Forest. The road from Scorchfield's Canyon Road joins at the Forest Edge.</div>`;
  },

  // ---------------------------------------------------------------- menu
  renderMenu() {
    const w = this.wins.menu;
    $('.wt', w).textContent = 'Game Menu';
    $('.wb', w).innerHTML = `<div class="menu">
      <button class="btn" id="m-resume">Resume</button>
      <button class="btn" id="m-help">Controls & Help</button>
      <label class="chk"><input type="checkbox" id="m-sfx"> Sound effects</label>
      <label class="chk"><input type="checkbox" id="m-mus"> Music</label>
      ${IS_APP ? '' : '<button class="btn" id="m-fs">Toggle Fullscreen</button>'}
      <button class="btn" id="m-unstuck">Return to last town</button>
      <button class="btn gold" id="m-quit">Save & Exit to Characters</button></div>`;
    $('#m-resume', w).onclick = () => this.closeWin('menu');
    $('#m-help', w).onclick = () => { this.closeWin('menu'); this.intro(Game.player, true); };
    const sfx = $('#m-sfx', w), mus = $('#m-mus', w);
    sfx.checked = SFX.enabled; mus.checked = SFX.musicOn;
    sfx.onchange = () => SFX.setSfx(sfx.checked); mus.onchange = () => SFX.setMusic(mus.checked);
    if ($('#m-fs', w)) $('#m-fs', w).onclick = () => {
      try {
        const r = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        if (r && r.catch) r.catch(() => this.error('Fullscreen is not available here'));
      } catch (e) { this.error('Fullscreen is not available here'); }
    };
    $('#m-unstuck', w).onclick = () => { const p = Game.player; if (inCombat(p)) return this.error('Cannot do that while in combat'); this.closeWin('menu'); Game.goScreen(p.lastHub, 120); };
    $('#m-quit', w).onclick = () => { Game.quit(); this.root.querySelectorAll('.hud, .win, .touch').forEach((e) => e.remove()); this.wins = {}; this.hud = null; this.showTitle(); };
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
      const acc = $('#q-acc', body); if (acc) acc.onclick = () => { acceptQuest(p, q.id); this.detail = null; this.renderNPC(); };
      const dn = $('#q-done', body); if (dn) dn.onclick = () => { if (completeQuest(p, q.id, this.choice)) { this.detail = null; this.choice = null; this.renderNPC(); } };
      $('#q-back', body).onclick = () => { this.detail = null; this.choice = null; this.renderNPC(); };
      this.bindRewardTips(w, q);
      return;
    }
    const nq = npcQuests(p, npc.id);
    const factionLocked = Object.values(QUESTS).some((q) => q.giver === npc.id && q.faction && q.faction !== RACES[p.race].faction);
    let greet = npc.greet;
    if (factionLocked && !nq.available.length && !nq.turnin.length) greet = `${npc.name} looks you over. "You are not one of us, ${RACES[p.race].name}. But you are welcome to trade."`;
    const lowQ = Object.values(QUESTS).filter((q) => q.giver === npc.id && questStatus(p, q) === 'low');
    body.innerHTML = `<div class="greet">${escapeHTML(greet)}</div>
      <div class="qopts">
        ${nq.turnin.map((q) => `<div class="qopt" data-t="${q.id}"><b class="gold-t">?</b> ${escapeHTML(q.name)}</div>`).join('')}
        ${nq.available.map((q) => `<div class="qopt" data-o="${q.id}"><b class="gold-t">!</b> ${escapeHTML(q.name)} <span class="dim small">(level ${q.lvl})</span></div>`).join('')}
        ${nq.active.map((q) => `<div class="qopt" data-a="${q.id}"><b class="dim">?</b> ${escapeHTML(q.name)} <span class="dim small">(in progress)</span></div>`).join('')}
        ${lowQ.length ? `<div class="small dim">${npc.name} will have more work for you at level ${Math.min(...lowQ.map((q) => q.lvl - 2))}.</div>` : ''}
        ${npc.vendor ? '<div class="qopt" data-v="1">¤ Browse goods</div>' : ''}
        ${npc.stable ? '<div class="qopt" data-s="1">✈ Travel to another town</div>' : ''}
      </div><div class="row"><button class="btn" id="npc-bye">Goodbye</button></div>`;
    body.querySelectorAll('[data-t]').forEach((el) => (el.onclick = () => { this.detail = { qid: el.dataset.t, mode: 'turnin' }; this.choice = questRewards(p, QUESTS[el.dataset.t]).items.length ? null : 0; SFX.play('talk'); this.renderNPC(); }));
    body.querySelectorAll('[data-o]').forEach((el) => (el.onclick = () => { this.detail = { qid: el.dataset.o, mode: 'offer' }; SFX.play('talk'); this.renderNPC(); }));
    body.querySelectorAll('[data-a]').forEach((el) => (el.onclick = () => { this.detail = { qid: el.dataset.a, mode: 'progress' }; this.renderNPC(); }));
    const v = body.querySelector('[data-v]'); if (v) v.onclick = () => this.openVendor(npc);
    const s = body.querySelector('[data-s]'); if (s) s.onclick = () => this.openStable(npc);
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
    $('.wb', w).innerHTML = `<div class="vend">${npc.vendor.map((pid) => { const pd = POTIONS[pid]; return `<div class="v-row ${pd.req > p.level ? 'locked' : ''}" data-buy="${pid}" data-tip="buy:${pid}"><img src="${itemIcon(makePotion(pid, 1))}"><div><div>${pd.name}</div><div class="small">${fmtMoneyHTML(pd.price)} ${pd.req > 1 ? `· req. level ${pd.req}` : ''}</div></div></div>`; }).join('')}</div>
      <div class="row"><button class="btn sm" id="v-junk">Sell all junk</button>${p.buyback ? `<button class="btn sm" id="v-bb">Buy back ${escapeHTML(p.buyback.name)}</button>` : ''}</div>
      <div class="small dim">Click a potion to buy one. ${Input.touch ? 'Tap items in your bags to sell them.' : 'Right-click items in your bags to sell them.'}</div>`;
    w.querySelectorAll('[data-buy]').forEach((el) => (el.onclick = () => buyItem(p, el.dataset.buy)));
    $('#v-junk', w).onclick = () => sellJunk(p);
    const bb = $('#v-bb', w);
    if (bb) bb.onclick = () => { const it = p.buyback; const cost = itemPrice(it) * (it.count || 1); if (p.money < cost) return this.error('You cannot afford that'); if (!addItem(p, it)) return this.error('Inventory is full'); p.money -= cost; p.buyback = null; this.dirty(); };
  },

  // ---------------------------------------------------------------- stable / travel
  openStable(npc) {
    const p = Game.player;
    if (this.wins.npc) this.wins.npc.classList.add('hidden');
    this.openWin('stable');
    const w = this.wins.stable;
    $('.wt', w).textContent = `${npc.name} - Travel`;
    const here = Game.screen.id;
    const cost = (id) => 10 + p.level * 6 + Math.abs(HUBS.indexOf(id) - HUBS.indexOf(here)) * 4;
    $('.wb', w).innerHTML = `<div class="travel">${HUBS.filter((id) => id !== here).map((id) => { const known = p.hubs.has(id); return `<div class="v-row ${known ? '' : 'locked'}" data-go="${known ? id : ''}"><div><div>${escapeHTML(SCREENS[id].name)} <span class="dim small">${ZONES[SCREENS[id].zone].name}</span></div><div class="small">${known ? fmtMoneyHTML(cost(id)) : 'Not discovered yet'}</div></div></div>`; }).join('')}</div>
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
    const el = this.openWin('death');
    $('.wt', el).textContent = 'You have died';
    $('.x', el).remove();
    $('.wb', el).innerHTML = `<div class="pad">Your spirit lingers... You will return to <b>${escapeHTML(SCREENS[Game.player.lastHub].name)}</b> with half health. Nothing is lost.</div><div class="row"><button class="btn gold" id="rel">Release Spirit</button></div>`;
    $('#rel', el).onclick = () => { this.closeWin('death'); releaseSpirit(Game.player); };
  },

  victory(p) {
    const el = this.openWin('victory');
    $('.wt', el).textContent = 'Embervale is Free!';
    const mins = Math.round(((p.ch.played || 0) + Game.playT) / 60);
    $('.wb', el).innerHTML = `<div class="pad center"><div class="big gold-t">Malgrath the Undying has fallen.</div>
      <p>From the farms of Brightvale and the steppe of Scorchfield to the frozen Citadel, the land breathes again. Concord and Pact will argue about who deserves the credit for years. You know the truth.</p>
      <p class="small">${escapeHTML(p.name)}, level ${p.level} ${RACES[p.race].name} ${CLASSES[p.cls].name} · ${p.kills} kills · ${p.deaths} deaths · about ${mins} minutes</p>
      <p class="small dim">Return to Captain Haldis for your reward. You can keep exploring, or try another race and class.</p></div>
      <div class="row"><button class="btn gold" id="v-ok">Continue</button></div>`;
    $('#v-ok', el).onclick = () => this.closeWin('victory');
    SFX.play('levelup');
  },

  intro(p, helpOnly) {
    const el = this.openWin('intro');
    const F = FACTIONS[RACES[p.race].faction];
    $('.wt', el).textContent = helpOnly ? 'Controls & Help' : `Welcome, ${p.name}`;
    const keys = Input.touch
      ? `<div><b>◀ ▶</b> move · <b>▲</b> jump · <b>⚔</b> attack · <b>◎</b> next target · <b>E</b> talk/enter/gather (appears when near)</div><div>Tap a creature to target it, tap again to attack. Tap the ability buttons to use them.</div>`
      : `<div><b>A / D</b> or <b>← →</b> move · <b>W / Space</b> jump · <b>E</b> talk, enter, gather</div><div><b>1-6</b> abilities · <b>R</b> attack · <b>Tab</b> next target · <b>7 / 8</b> potions · click creatures to target</div><div><b>C</b> character · <b>B</b> bags · <b>L</b> quests · <b>P</b> abilities · <b>M</b> map · <b>Esc</b> menu</div>`;
    $('.wb', el).innerHTML = `<div class="pad">
      ${helpOnly ? '' : `<p>The land of Embervale is troubled. Wolves grow bold, the dead walk, and strangers pay bandits in black coin. You begin in <b style="color:${F.color}">${F.home}</b>, home of ${F.name}.</p>
      <p>Talk to people with a yellow <b class="gold-t">!</b> over their heads to get quests. A yellow <b class="gold-t">?</b> means a quest is ready to hand in. Walk off the edge of the screen to travel, and look for cave entrances.</p>`}
      ${keys}
      <p class="small dim">Each zone is meant for the levels shown on its banner. If quests run dry, hunt creatures for experience. Bosses telegraph their big attacks: jump over slams and run out of glowing circles. Your progress saves automatically.</p></div>
      <div class="row"><button class="btn gold" id="i-ok">${helpOnly ? 'Close' : 'Begin'}</button></div>`;
    $('#i-ok', el).onclick = () => this.closeWin('intro');
  },
};

// ------------------------------------------------------------------ helpers
function zoneChain(zid) {
  const ids = Object.keys(SCREENS).filter((id) => SCREENS[id].zone === zid && !SCREENS[id].cave);
  // order by walking right from the leftmost screen
  const start = ids.find((id) => !SCREENS[id].left || SCREENS[SCREENS[id].left].zone !== zid) || ids[0];
  const out = [];
  let cur = start;
  while (cur && SCREENS[cur] && SCREENS[cur].zone === zid && !out.includes(cur)) { out.push(cur); cur = SCREENS[cur].right; }
  for (const id of ids) if (!out.includes(id)) out.push(id);
  if (zid === 'citadel') return ['oc1', 'oc2', 'oc3'];
  return out;
}

function isUpgrade(p, it) {
  if (!it || it.kind !== 'equip' || canEquip(p, it)) return false;
  return itemScore(p.cls, it) > itemScore(p.cls, p.equip[it.slot]);
}

function abilityMeta(p, ab) {
  const cost = playerCost(p, ab);
  const parts = [];
  if (cost) parts.push(`${cost} ${resName(p)}`);
  const cast = playerCast(p, ab), cd = playerCd(p, ab);
  parts.push(cast ? `${+cast.toFixed(2)} sec cast` : 'Instant');
  if (cd) parts.push(`${+cd.toFixed(1)} sec cooldown`);
  if (ab.range === 'melee') parts.push('Melee range'); else if (ab.range) parts.push(`${ab.range} range`);
  return parts.join(' · ');
}

function abilityTooltip(p, ab) {
  return `<div class="tt-name">${ab.name}</div><div class="tt-dim">${abilityMeta(p, ab)}</div><div>${ab.desc(p)}</div>${p.level < ab.lvl ? `<div class="tt-bad">Learned at level ${ab.lvl}</div>` : ''}`;
}

function classTips(p) {
  return {
    warrior: 'Rage builds as you hit and get hit, and drains out of combat. Open with Charge, keep Rend up, finish with Finishing Blow.',
    paladin: 'Mana-based melee. Radiant Strike on cooldown, heal yourself between fights, and stun dangerous casters with Hurled Hammer.',
    hunter: 'Your wolf holds enemies while you shoot. Keep distance, use Hobbling Shot to slow anything that reaches you.',
    rogue: 'Build combo points with Gouging Strike, then spend them on Gut or Kneecap. Open from Shroud for double damage.',
    priest: 'Shield up before a fight, dot with Shadow Blight, then Holy Bolt. Heal yourself with Mend, and Terrify if overwhelmed.',
    shaman: 'Plant a Flame Totem, throw Lightning Bolts, interrupt healers with Earthen Jolt, and fight in melee with a shield.',
    mage: 'Fireball from range. When enemies get close, Ice Ring freezes them and shields you; step away and keep casting.',
    warlock: 'Curse, then let your imp and the curse work. Siphon Life heals you. Dread sends a dangerous enemy running.',
    druid: 'Cast from range in caster form, heal with Bloom. For tough fights, take Bear Shape to tank with high armor.',
  }[p.cls];
}

function questDetailHTML(p, q, inLog, mode, choice) {
  const r = questRewards(p, q);
  const st = p.quests[q.id];
  let objHTML = '';
  if (q.obj) objHTML = q.obj.map((o, i) => `<div class="${st && st.prog[i] >= o.n ? 'ok' : ''}">- ${escapeHTML(objLabel(o))}${st ? `: ${st.prog[i]}/${o.n}` : ` x${o.n}`}</div>`).join('');
  else objHTML = `<div>- Speak to ${escapeHTML(NPCS[q.to].name)} (${escapeHTML(SCREENS[NPCS[q.to].screen].name)}, ${escapeHTML(ZONES[SCREENS[NPCS[q.to].screen].zone].name)})</div>`;
  const text = mode === 'turnin' ? q.done : q.text;
  const where = !q.obj ? '' : `<div class="small dim">Quest giver: ${escapeHTML(NPCS[q.giver].name)}, ${escapeHTML(SCREENS[NPCS[q.giver].screen].name)}</div>`;
  const rewards = `<div class="ph sm">Rewards</div>
    ${r.items.length ? `<div class="small">${mode === 'turnin' ? 'Choose one (tap to select, every stat is shown against what you wear):' : 'You may choose one of:'}</div><div class="rwlist">${rewardRowsHTML(p, r.items, choice)}</div>` : ''}
    ${r.potions.map(([pid, n]) => `<div class="small">${n} x ${POTIONS[pid].name}</div>`).join('')}
    <div class="small">${r.xp} experience · ${fmtMoneyHTML(r.money)}</div>`;
  return `<div class="ph" style="color:${conColor(q.lvl, p.level)}">${escapeHTML(q.name)} <span class="small dim">level ${q.lvl}</span></div>
    <div class="qtext">${escapeHTML(text)}</div>
    ${mode === 'turnin' ? '' : `<div class="ph sm">Objectives</div>${objHTML}${where}`}
    ${rewards}`;
}

// Quest reward rows: full stats of each item, the change against the equipped
// item, and what it does to the character sheet (health, attack power...).
function rewardRowsHTML(p, items, choice) {
  const gain = items.map((it) => itemScore(p.cls, it) - itemScore(p.cls, p.equip[it.slot]));
  const best = gain.indexOf(Math.max(...gain));
  return items.map((it, i) => {
    const eq = p.equip[it.slot];
    const err = canEquip(p, it);
    const st = [];
    if (it.dmin) st.push(`${it.dmin}-${it.dmax} Dmg`, `${it.speed.toFixed(1)} spd`, `<b>${((it.dmin + it.dmax) / 2 / it.speed).toFixed(1)} DPS</b>`);
    if (it.armor) st.push(`${it.armor} Armor`);
    for (const s of ['str', 'agi', 'sta', 'int', 'spi']) if (it.stats[s]) st.push(`<span class="up">+${it.stats[s]} ${STAT_NAMES[s]}</span>`);
    const cmp = eq ? itemScoreDiff(p, it, eq) : [];
    const sheet = statPreview(p, it);
    return `<div class="rw ${choice === i ? 'sel' : ''}" data-rw="${i}" data-tip="rw:${i}">
      <div class="slot q${it.q}"><img src="${itemIcon(it)}"></div>
      <div class="rw-b">
        <div class="rw-n"><span style="color:${QUALITY[it.q].color}">${escapeHTML(it.name)}</span>${i === best && gain[i] > 0 && items.length > 1 ? ' <span class="rw-best">★ Best for you</span>' : ''}</div>
        <div class="small dim">${SLOT_NAME[it.slot]}${it.sub && cap(it.sub) !== SLOT_NAME[it.slot] ? ' · ' + cap(it.sub) : ''} · level ${it.req}${err ? ` · <span class="down">${escapeHTML(err)}</span>` : ''}</div>
        <div class="rw-st">${st.join(' · ')}</div>
        ${gearFxLines(it.fx).map((l) => `<div class="rw-fx">Equip: ${escapeHTML(l)}</div>`).join('')}
        <div class="rw-cmp">${eq ? `<span class="dim">vs ${escapeHTML(eq.name)}:</span> ${cmp.length ? cmp.join(' ') : '<span class="dim">same</span>'}` : '<span class="up">Empty slot: pure upgrade</span>'}</div>
        ${sheet.length ? `<div class="rw-sheet"><span class="dim">Your stats:</span> ${sheet.join(' ')}</div>` : ''}
      </div></div>`;
  }).join('');
}

// What equipping an item would change on the character sheet.
function statPreview(p, it) {
  if (it.kind !== 'equip' || !p.st) return [];
  const a = computeStats(p);
  const b = computeStats(Object.assign({}, p, { equip: Object.assign({}, p.equip, { [it.slot]: it }) }));
  const out = [];
  const f = (v, label, pct) => {
    if (pct ? Math.abs(v) < 0.0005 : Math.abs(v) < 0.5) return;
    const s = pct ? (v * 100).toFixed(1) + '%' : Math.round(v);
    out.push(`<span class="${v > 0 ? 'up' : 'down'}">${v > 0 ? '+' : ''}${s} ${label}</span>`);
  };
  f(b.maxHp - a.maxHp, 'Health');
  if (p.resType === 'mana') f(b.maxRes - a.maxRes, 'Mana');
  if (CLASSES[p.cls].res !== 'mana' || ['paladin', 'shaman', 'druid'].includes(p.cls)) f((p.cls === 'hunter' ? b.rap - a.rap : b.ap - a.ap), 'Attack Power');
  if (CLASSES[p.cls].res === 'mana' && p.cls !== 'hunter') f(b.sp - a.sp, 'Spell Power');
  f(b.armor - a.armor, 'Armor');
  f(b.crit - a.crit, 'Crit', true);
  if (CLASSES[p.cls].res === 'mana' && p.cls !== 'hunter') f(b.scrit - a.scrit, 'Spell Crit', true);
  f(b.dodge - a.dodge, 'Dodge', true);
  return out;
}

function randomName(race) {
  const parts = {
    human: [['Al', 'Bren', 'Cor', 'Ed', 'Mar', 'Ros', 'Wil', 'Tess'], ['ric', 'wyn', 'den', 'ira', 'ton', 'elle', 'mund']],
    dwarf: [['Bor', 'Dur', 'Grim', 'Thra', 'Hel', 'Bru'], ['in', 'gar', 'dun', 'ga', 'nna', 'mek']],
    elf: [['Ael', 'Ely', 'Syl', 'Tha', 'Lor', 'Ny'], ['wen', 'thir', 'ara', 'dris', 'iel', 'anna']],
    gnome: [['Fizz', 'Tink', 'Bim', 'Wiz', 'Nib', 'Sprock'], ['wick', 'bolt', 'le', 'gear', 'sy', 'ket']],
    orc: [['Gro', 'Thrag', 'Kar', 'Mog', 'Ur', 'Zug'], ['mash', 'gul', 'nak', 'dar', 'ka', 'rok']],
    undead: [['Mor', 'Vex', 'Sil', 'Cra', 'Ash', 'Nyx'], ['ten', 'ith', 'ul', 'vane', 'ira', 'grave']],
    minotaur: [['Bram', 'Tor', 'Hoof', 'Gar', 'Mak', 'Hrun'], ['hide', 'horn', 'dur', 'ok', 'ra', 'stomp']],
    troll: [['Zul', 'Ja', 'Vol', 'Ra', 'Tik', 'Zan'], ['jin', 'ko', 'zi', 'tal', 'mun', 'ji']],
  }[race];
  return pick(parts[0]) + pick(parts[1]);
}
