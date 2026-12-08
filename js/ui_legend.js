'use strict';
// Windows for the legend systems: the Chronicle (deeds, bestiary, renown, rewards), the Rift
// picker, the Quartermaster's and the Riftwarden's stores, and the socket picker.

function medalFor(a) { return a.icon || (a.pts >= 25 ? 'medal3' : a.pts >= 15 ? 'medal2' : 'medal1'); }
function artURL(key) { return Icons.hasArt(key) ? Icons.getArt(key) : Icons.get('gem', '#b090ff', '#1a1410'); }
const REP_PERKS = ['', 'cut gems', 'a bigger bag and recipe scrolls', "the Jeweler's Setting and the town standard", 'an epic signet'];

Object.assign(UI, {
  chronTab: 'deeds', chronCat: 'combat', chronZone: null, riftTier: 0, qmZone: null, sockFrom: null,

  // ---------------------------------------------------------------- the Chronicle
  renderChron() {
    const p = Game.player, w = this.wins.chron;
    if (!w) return;
    const C = Chron.get(), S = chronSnapshot(p);
    $('.wt', w).textContent = `Chronicle · ${achPoints()} points`;
    const tabs = [['deeds', `Deeds ${ACHS.filter((a) => C.ach[a.id]).length}/${ACHS.length}`], ['beasts', `Bestiary ${S.seen}/${BESTIARY.length}`], ['fish', `Fish ${FISHES.filter((f) => C.fish[f.id]).length}/${FISHES.length}`], ['coll', 'Collection'], ['renown', 'Renown'], ['rewards', 'Rewards']];
    // the Legend ranks, once there is a level-30 hero to spend them or a rank to show
    const legend = p.level >= LEVEL_CAP || C.lrank > 0;
    if (legend) tabs.push(['legend', `Legend${legendUnspent(p) ? ` <i class="ch-dot">${legendUnspent(p)}</i>` : ''}`]);
    else if (this.chronTab === 'legend') this.chronTab = 'deeds';
    const body = this.chronTab === 'fish' ? this.chronFishHTML(S) : this.chronTab === 'coll' ? this.chronCollHTML(S) : this.chronTab === 'beasts' ? this.chronBeastsHTML(S) : this.chronTab === 'renown' ? this.chronRenownHTML(S) : this.chronTab === 'rewards' ? this.chronRewardsHTML(S) : this.chronTab === 'legend' ? this.chronLegendHTML(S) : this.chronDeedsHTML(S);
    const wb = $('.wb', w), old = wb.querySelector('.ch-scroll'), keep = old && old.dataset.k === this.chronTab + this.chronCat + this.chronZone ? old.scrollTop : 0;
    wb.innerHTML = `<div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === this.chronTab ? 'on' : ''}" data-ct="${k}">${l}</button>`).join('')}</div>${body}`;
    const sc = wb.querySelector('.ch-scroll');
    if (sc) { sc.dataset.k = this.chronTab + this.chronCat + this.chronZone; sc.scrollTop = keep; }
    const on = (sel, fn) => wb.querySelectorAll(sel).forEach((el) => (el.onclick = () => { SFX.play('click'); fn(el); this.renderChron(); }));
    on('[data-ct]', (el) => { this.chronTab = el.dataset.ct; });
    on('[data-cc]', (el) => { this.chronCat = el.dataset.cc; });
    on('[data-cz]', (el) => { this.chronZone = el.dataset.cz; });
    const choose = (key, v) => { p.ch[key] = p.ch[key] === v ? null : v; Game.save(); this.dirty(); };
    on('[data-ti]', (el) => choose('title', el.dataset.ti || null));
    on('[data-au]', (el) => { if (!el.classList.contains('locked')) choose('aura', el.dataset.au); });
    on('[data-sd]', (el) => { if (!el.classList.contains('locked')) choose('std', el.dataset.sd); });
    // a Legend rank in or out (legendSpend sounds and saves; nothing is redrawn on a refusal)
    wb.querySelectorAll('[data-lg]').forEach((el) => (el.onclick = () => { if (!el.disabled && legendSpend(p, el.dataset.lg, +el.dataset.d)) this.renderChron(); }));
    this.bindColl(on, p);
  },

  // The Legend ranks: the shared rank and its bar, then this hero's four tracks with a round - and +.
  chronLegendHTML(S) {
    const p = S.p, C = S.C, a = p.ch.legend || {}, cap = p.level >= LEVEL_CAP, free = legendUnspent(p);
    const max = C.lrank >= LEGEND.max, need = max ? LEGEND.overflow : legendNeed(C.lrank);
    const rows = Object.keys(LEGEND.tracks).map((k) => {
      const t = LEGEND.tracks[k], n = Math.min(LEGEND.trackCap, a[k] || 0);
      return `<div class="lg-row ${n ? 'on' : ''}"><div class="lg-name"><b>${t.name}</b><span class="small dim">${legendLine(k, 1)} a rank</span></div>
        <button class="lg-btn minus" data-lg="${k}" data-d="-1" ${cap && n > 0 ? '' : 'disabled'} aria-label="Take a rank out of ${t.name}"></button>
        <div class="lg-n"><b>${n}</b>/${LEGEND.trackCap}</div>
        <button class="lg-btn plus" data-lg="${k}" data-d="1" ${cap && free > 0 && n < LEGEND.trackCap ? '' : 'disabled'} aria-label="Put a rank into ${t.name}"></button>
        <div class="lg-now">${!cap ? `<span class="dim">from level ${LEVEL_CAP}</span>` : n ? legendLine(k, n) : '<span class="dim">no ranks yet</span>'}</div></div>`;
    }).join('');
    return `<div class="lg ch-scroll"><div class="lg-head"><div class="lg-rank"><small>Legend rank</small><b>${C.lrank}</b></div>
        <div class="lg-sum"><div class="lg-free">${cap ? (free ? `<b>${free}</b> point${free > 1 ? 's' : ''} to spend` : C.lrank ? 'Every point is spent' : 'No ranks yet') : `Spent by heroes of level ${LEVEL_CAP}`}</div>
        <div class="pbar ch-bar"><div style="width:${Math.min(100, (C.lxp / need) * 100)}%"></div><span>${max ? `${C.lxp} / ${need} to ${LEGEND.overflowShards} Rift Shards` : `${C.lxp} / ${need} to rank ${C.lrank + 1}`}</span></div></div></div>
      <div class="lg-rows">${rows}</div>
      <div class="small dim ch-foot">Experience earned at level ${LEVEL_CAP} raises the Legend rank, up to ${LEGEND.max}${max ? '; past it, Rift Shards' : ''}. Ranks are shared by all your heroes; each level-${LEVEL_CAP} hero spends them its own way, and can take points back out of combat for free.</div></div>`;
  },

  chronDeedsHTML(S) {
    const C = S.C;
    const cats = Object.keys(ACH_CATS).map((c) => {
      const all = ACHS.filter((a) => a.cat === c);
      return `<div class="ch-cat ${c === this.chronCat ? 'on' : ''}" data-cc="${c}"><img src="${artURL('ac_' + c)}"><span>${ACH_CATS[c]}</span><em>${all.filter((a) => C.ach[a.id]).length}/${all.length}</em></div>`;
    }).join('');
    const rows = ACHS.filter((a) => a.cat === this.chronCat).map((a) => {
      const got = !!C.ach[a.id];
      let pr = null;
      if (!got && a.prog) { try { pr = a.prog(S); } catch (e) { pr = null; } }
      const rew = [a.title ? `Title: ${a.title}` : '', a.aura ? `Unlocks the ${AURAS[a.aura]}` : ''].filter(Boolean).join(' · ');
      return `<div class="ch-ach ${got ? 'got' : ''}"><img src="${artURL(medalFor(a))}"><div class="ch-at"><b>${escapeHTML(a.name)}</b><div class="small">${escapeHTML(a.desc)}</div>
        ${rew ? `<div class="small ch-rew">${escapeHTML(rew)}</div>` : ''}${pr && pr[1] ? `<div class="pbar ch-bar"><div style="width:${Math.min(100, (pr[0] / pr[1]) * 100)}%"></div><span>${Math.min(pr[0], pr[1])} / ${pr[1]}</span></div>` : ''}</div><div class="ch-pts">${got ? '✔ ' : ''}${a.pts}</div></div>`;
    }).join('');
    return `<div class="ch-deeds"><div class="ch-cats">${cats}</div><div class="ch-list ch-scroll">${rows}</div></div>`;
  },

  chronBeastsHTML(S) {
    const C = S.C, zones = [...new Set(BESTIARY.map((b) => b.zone))];
    if (!zones.includes(this.chronZone)) this.chronZone = zones.includes(Game.screen.zone) ? Game.screen.zone : zones[0];
    const chips = zones.map((z) => {
      const all = BESTIARY.filter((b) => b.zone === z);
      return `<button class="ch-chip ${z === this.chronZone ? 'on' : ''}" data-cz="${z}">${z === 'world' ? 'Wanderers' : escapeHTML(ZONES[z].name)} <em>${all.filter((b) => C.kills[b.id]).length}/${all.length}</em></button>`;
    }).join('');
    const cards = BESTIARY.filter((b) => b.zone === this.chronZone).map((b) => {
      const n = C.kills[b.id] || 0, r = beastRank(n), tpl = MOBS[b.id], im = MobSprites.img[b.id], next = BEAST_RANKS[r + 1];
      return `<div class="ch-beast r${r} ${tpl.rare ? 'rare' : ''} ${tpl.rank === 'boss' ? 'boss' : ''}"><div class="ch-pic">${im ? `<img src="${im.src}">` : ''}</div><b>${r ? escapeHTML(tpl.name) : '???'}</b>
        <div class="small">${r ? `${BEAST_RANKS[r].name} · ${n} slain` : tpl.rare ? 'A rare creature' : 'Not yet met'}</div>
        ${C.gleam && C.gleam[b.id] ? `<div class="small ch-gleam">✦ ${escapeHTML(GLEAM_NAMES[b.id])}${C.gleam[b.id] > 1 ? ' ×' + C.gleam[b.id] : ''}</div>` : ''}
        ${r && next ? `<div class="pbar ch-bar"><div style="width:${(n / next.at) * 100}%"></div><span>${n} / ${next.at}</span></div>` : ''}${BEAST_RANKS[r].dmg ? `<div class="small ch-rew">+${Math.round(BEAST_RANKS[r].dmg * 100)}% damage to it</div>` : ''}</div>`;
    }).join('');
    return `<div class="ch-chips">${chips}</div><div class="ch-beasts ch-scroll">${cards}</div>
      <div class="small dim ch-foot">Study a creature (10 slain) to deal 2% more damage to its kind; master it (50) for 5%. Once in a long while a creature comes as its gleaming self, named and far stronger: those you fell are marked ✦. The bestiary is shared by all your heroes.</div>`;
  },

  chronRenownHTML(S) {
    const p = S.p;
    const rows = REP_ZONES.map((z) => {
      const v = p.rep[z] || 0, r = repRank(v), next = REP_RANKS[r + 1], base = REP_RANKS[r].at, hub = SCREENS[ZONES[z].hub];
      return `<div class="ch-rep"><div class="ch-rn"><b>${escapeHTML(hub.name)}</b><div class="small dim">${escapeHTML(ZONES[z].name)}</div></div><div class="ch-rk r${r}">${REP_RANKS[r].name}</div>
        <div class="ch-rb"><div class="pbar ch-bar"><div style="width:${next ? ((v - base) / (next.at - base)) * 100 : 100}%"></div><span>${next ? `${v - base} / ${next.at - base}` : 'Highest standing'}</span></div>
        <div class="small dim">${next ? `At ${next.name}: ${REP_PERKS[r + 1]}` : 'Every reward unlocked'}</div></div></div>`;
    }).join('');
    return `<div class="ch-reps ch-scroll">${rows}</div><div class="small dim ch-foot">Quests, daily bounties and kills raise your standing with the town of the land you are in; its enemies (bandits, raiders, cultists and their like) count three times. Renown is shared by all your heroes. Each town's Quartermaster sells by standing.
      <span class="ch-sh"><img src="${artURL('shard')}"> ${p.shards || 0} Rift Shards · highest Rift tier ${p.riftTier || 0}</span></div>`;
  },

  chronRewardsHTML(S) {
    const C = S.C, ch = S.p.ch;
    const titles = ACHS.filter((a) => a.title && C.ach[a.id]), more = ACHS.filter((a) => a.title && !C.ach[a.id]).length;
    const tHTML = `<div class="ch-opt ${heroTitle(ch) ? '' : 'on'}" data-ti=""><b>No title</b></div>` + titles.map((a) => `<div class="ch-opt ${heroTitle(ch) && ch.title === a.id ? 'on' : ''}" data-ti="${a.id}"><b>${escapeHTML(a.title)}</b></div>`).join('');
    const aHTML = Object.keys(AURAS).map((k) => {
      const own = C.cos[k], src = ACHS.find((a) => a.aura === k);
      return `<div class="ch-opt ${own ? '' : 'locked'} ${heroAura(ch) === k ? 'on' : ''}" data-au="${k}"><b>${AURAS[k]}</b><div class="small dim">${own ? 'Unlocked' : `Deed: ${escapeHTML(src ? src.name : '')}`}</div></div>`;
    }).join('');
    const sHTML = REP_ZONES.map((z) => {
      const k = 'std_' + z, own = C.cos[k];
      return `<div class="ch-opt std ${own ? '' : 'locked'} ${heroStandard(ch) === k ? 'on' : ''}" data-sd="${k}">${BLD[k] ? `<img src="${BLD[k].src}">` : ''}<div><b>${escapeHTML(ZONES[z].name)}</b><div class="small dim">${own ? 'Owned' : `${REP_RANKS[3].name} with ${escapeHTML(SCREENS[ZONES[z].hub].name)}`}</div></div></div>`;
    }).join('');
    return `<div class="ch-rw ch-scroll"><h4>Title <span class="small dim">shown with your name · ${heroTitle(ch) ? escapeHTML(heroFullName(ch)) : escapeHTML(ch.name)}</span></h4><div class="ch-opts">${tHTML}</div>
      ${more ? `<div class="small dim">${more} more title${more > 1 ? 's' : ''} to earn from deeds.</div>` : ''}
      <h4>Aura <span class="small dim">a glow at your feet</span></h4><div class="ch-opts">${aHTML}</div>
      <h4>Standard <span class="small dim">a town's banner carried on your back</span></h4><div class="ch-opts">${sHTML}</div>
      <div class="small dim ch-foot">Titles, auras and standards are earned once and worn by any of your heroes.</div></div>`;
  },

  // A deed earned: a banner with its medal.
  achToast(a) {
    if (!this.hud) return;
    const el = h(`<div class="toast ach"><img src="${artURL(medalFor(a))}"><div><small>Deed earned · ${a.pts} points</small><b>${escapeHTML(a.name)}</b>${a.title ? `<small>Title: ${escapeHTML(a.title)}</small>` : a.aura ? `<small>${AURAS[a.aura]} unlocked</small>` : ''}</div></div>`);
    const box = $('#toasts', this.hud);
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.classList.add('fade'), 4200);
    setTimeout(() => el.remove(), 5000);
    this.log(`Deed earned: ${a.name} (+${a.pts} points)`, 'quest');
  },

  // ---------------------------------------------------------------- a choice of buttons
  pick(title, text, options) {
    const el = h(`<div class="modal-bg"><div class="panel modal"><div class="pk-t">${escapeHTML(title)}</div><div class="pad small">${escapeHTML(text)}</div><div class="row"></div></div></div>`);
    const row = $('.row', el);
    for (const [label, fn] of options.concat([['Cancel', () => {}]])) {
      const b = h(`<button class="btn ${label === 'Heroic' ? 'gold' : ''}">${escapeHTML(label)}</button>`);
      b.onclick = () => { el.remove(); fn(); };
      row.appendChild(b);
    }
    this.root.appendChild(el);
  },

  // ---------------------------------------------------------------- the Rift
  openRift() {
    const p = Game.player;
    if (p.level < RIFT.lvl) return this.error(`The Rift opens to heroes of level ${RIFT.lvl}`);
    this.riftTier = riftUnlocked(p);
    this.openWin('rift');
    this.renderRift();
  },
  renderRift() {
    const p = Game.player, w = this.wins.rift;
    if (!w) return;
    const max = riftUnlocked(p), t = (this.riftTier = clamp(this.riftTier || max, 1, max)), mods = riftMods(t), s = riftScale(t), pct = (v) => (v <= 1 ? 'as in the world' : `+${Math.round((v - 1) * 100)}%`);
    $('.wt', w).textContent = 'The Rift';
    $('.wb', w).innerHTML = `<div class="rf-top"><button class="btn sm" id="rf-dn" ${t <= 1 ? 'disabled' : ''}>◀</button><div class="rf-tier"><small>Tier</small><b>${t}</b></div><button class="btn sm" id="rf-up" ${t >= max ? 'disabled' : ''}>▶</button></div>
      <div class="small dim rf-c">Highest cleared: ${p.riftTier || 0}${max < RIFT.maxTier && t === max ? ` · clear this tier to open tier ${max + 1}` : ''}</div>
      <div class="rf-info">Three echoes of the lands, then the echo of a tyrant. Every creature is level ${RIFT.lvl}, and a room opens when it is cleared.
        <div class="rf-row"><span>Creature health</span><b>${pct(s.hp)}</b></div><div class="rf-row"><span>Creature damage</span><b>${pct(s.dmg)}</b></div>
        <div class="rf-row"><span>The cache</span><b><img src="${artURL('shard')}">${riftShards(t) * (t > (p.riftTier || 0) ? 2 : 1)} shards, an epic${t > (p.riftTier || 0) ? ' (first clear: doubled)' : ''}</b></div></div>
      <div class="rf-mods">${mods.length ? mods.map((m) => `<div class="rf-mod"><b>${RIFT_MODS[m].name}</b><span>${RIFT_MODS[m].text}</span></div>`).join('') : '<div class="small dim">No modifiers at this tier.</div>'}</div>
      ${mods.length ? '<div class="small dim rf-c">The modifiers of a tier change every twelve hours.</div>' : ''}
      <div class="row"><button class="btn gold" id="rf-go">Enter the Rift</button><button class="btn" id="rf-x">Not now</button></div>`;
    $('#rf-dn', w).onclick = () => { this.riftTier--; SFX.play('click'); this.renderRift(); };
    $('#rf-up', w).onclick = () => { this.riftTier++; SFX.play('click'); this.renderRift(); };
    $('#rf-x', w).onclick = () => this.closeWin('rift');
    $('#rf-go', w).onclick = () => { this.closeWin('rift'); riftStart(p, t); };
  },

  // ---------------------------------------------------------------- stores
  // zone: a town's Quartermaster (gold, by standing); null: the Riftwarden (Rift Shards).
  openQuarter(zone) {
    this.qmZone = zone || null;
    if (this.wins.npc) this.wins.npc.classList.add('hidden');
    this.openWin('qm');
    if (!this.wins.bags) { this.openWin('bags'); this.bagsByVendor = true; }
    this.renderQuarter();
  },
  qmStock() { const p = Game.player; return this.qmZone ? quarterStock(this.qmZone) : shardStock(p); },
  renderQuarter() {
    const p = Game.player, w = this.wins.qm;
    if (!w) return;
    const z = this.qmZone, stock = (this.qmList = this.qmStock());
    let head, lastRank = -1;
    const v = z ? p.rep[z] || 0 : 0;
    if (z) {
      const r = repRank(v), next = REP_RANKS[r + 1], base = REP_RANKS[r].at;
      $('.wt', w).textContent = `${SCREENS[ZONES[z].hub].name} Quartermaster`;
      head = `<div class="qm-head"><div class="ch-rk r${r}">${REP_RANKS[r].name}</div><div class="ch-rb"><div class="pbar ch-bar"><div style="width:${next ? ((v - base) / (next.at - base)) * 100 : 100}%"></div><span>${next ? `${v - base} / ${next.at - base}` : 'Highest standing'}</span></div></div></div>`;
    } else {
      $('.wt', w).textContent = 'Riftwarden Ysolde';
      head = `<div class="qm-head"><img src="${artURL('shard')}"><b>${p.shards || 0} Rift Shards</b><span class="small dim">from Rift caches, the Heroic Citadel and Voidmaw</span></div>`;
    }
    const rows = stock.map((e, i) => {
      const it = (this.qmPrev = this.qmPrev || {})[(z || 'rift') + p.ch.id + e.id] || (this.qmPrev[(z || 'rift') + p.ch.id + e.id] = e.cosmetic || e.id === 'cache' ? null : e.make(p));
      const name = it ? it.name : e.name, q = it ? it.q : e.q || 3;
      const owned = (e.cosmetic && cosmeticOwned(e.cosmetic)) || (e.once && p.ch.bought && p.ch.bought[z + ':' + e.id]);
      const lock = z && repRank(p.rep[z]) < e.rank;
      const icon = it ? itemIcon(it) : e.cosmetic && BLD[e.cosmetic] ? BLD[e.cosmetic].src : artURL(e.id === 'cache' ? 'riftkey' : 'recipe');
      const price = z ? fmtMoneyHTML(e.price) : `<img class="sh" src="${artURL('shard')}">${e.price}`;
      const sub = owned ? 'owned' : lock ? `requires ${REP_RANKS[e.rank].name} standing` : e.cosmetic ? 'carried on the back of any of your heroes' : e.text || (it && it.kind === 'equip' ? `${SLOT_NAME[it.slot]}${it.set ? ' · class regalia' : ''}` : it && it.kind === 'bag' ? `${it.size} slots` : '');
      // a heading for each standing: what it takes, or that it is open
      let hdr = '';
      if (z && e.rank !== lastRank) {
        lastRank = e.rank;
        const need = REP_RANKS[e.rank].at - v;
        hdr = `<div class="qm-rank r${e.rank} ${need > 0 ? 'lk' : ''}"><b>${REP_RANKS[e.rank].name}</b><span>${need > 0 ? `${need} more renown to unlock` : 'unlocked'}</span></div>`;
      }
      return `${hdr}<div class="v-row ${lock || owned ? 'locked' : ''} ${this.qmSel === i ? 'sel' : ''}" data-qb="${i}" data-tip="lg:qm:${i}"><img class="${e.cosmetic ? 'tall' : ''}" src="${icon}"><div><div style="color:${QUALITY[q].color}">${escapeHTML(name)}</div><div class="small">${price}${sub ? ` · ${escapeHTML(sub)}` : ''}</div></div></div>`;
    }).join('');
    $('.wb', w).innerHTML = `${head}<div class="vend">${rows}</div><div class="small dim">${z ? 'Standing rises with quests, bounties and kills in this land; the enemies of the town count three times. It is shared by all your heroes.' : 'Click a ware to trade shards for it.'}${Input.touch ? ' Tap a ware to see it, tap it again to buy.' : ''}</div>`;
    w.querySelectorAll('[data-qb]').forEach((el) => (el.onclick = (ev) => {
      const i = +el.dataset.qb, e = stock[i];
      // on a touch screen the first tap shows what the ware is, the second buys it
      if (Input.touch && this.qmSel !== i) {
        this.qmSel = i;
        w.querySelectorAll('[data-qb]').forEach((x) => x.classList.toggle('sel', x === el));
        const html = this.legendTip('qm:' + i);
        if (html) this.showTip(html + '<div class="tt-dim">Tap again to buy.</div>', ev.clientX, ev.clientY);
        return;
      }
      this.qmSel = null; this.hideTip();
      if (z) quarterBuy(p, z, e); else shardBuy(p, e);
    }));
  },
  // Tooltips of this file's windows (data-tip="lg:...").
  legendTip(k) {
    const p = Game.player;
    if (k.startsWith('qm:')) {
      const e = (this.qmList || [])[+k.slice(3)];
      if (!e) return '';
      if (e.cosmetic) return `<div class="tt-name" style="color:${QUALITY[3].color}">${escapeHTML(e.name)}</div><div>A town's banner, carried on your back. Unlocked for every hero of yours; choose it in the Chronicle under Rewards.</div>`;
      if (e.id === 'cache') return `<div class="tt-name" style="color:${QUALITY[4].color}">${escapeHTML(e.name)}</div><div>${escapeHTML(e.text)}</div>`;
      const it = this.qmPrev && this.qmPrev[(this.qmZone || 'rift') + p.ch.id + e.id];
      return it ? itemTooltipHTML(it, p, wornItem(p, it)) : '';
    }
    if (k.startsWith('sock:')) { const t = (this.sockList || [])[+k.slice(5)]; return t ? itemTooltipHTML(t.it, p, null) : ''; }
    return '';
  },

  // ---------------------------------------------------------------- sockets
  // Using a gem or a setting from the bags: choose the piece it goes into.
  openSocket(i) {
    const p = Game.player, src = p.bags[i];
    if (!src) return;
    const setting = src.kind === 'setting';
    if (!socketTargets(p, setting).length) return this.error(setting ? 'No gear without a socket (uncommon or better) to set it in' : 'None of your gear has an empty socket');
    this.sockFrom = src.uid;
    this.openWin('socket');
    this.renderSocket();
  },
  renderSocket() {
    const p = Game.player, w = this.wins.socket;
    if (!w) return;
    const i = p.bags.findIndex((b) => b && b.uid === this.sockFrom), src = p.bags[i];
    if (!src) return this.closeWin('socket');
    const setting = src.kind === 'setting', list = (this.sockList = socketTargets(p, setting));
    if (!list.length) return this.closeWin('socket');
    $('.wt', w).textContent = setting ? "Jeweler's Setting" : src.name;
    $('.wb', w).innerHTML = `<div class="small dim">${setting ? 'Choose a piece to give a socket.' : `Choose a socket for +${gemAmount(src.stat, src.tier)} ${STAT_NAMES[src.stat]}.`}</div><div class="vend">${list.map((t, j) => `<div class="v-row" data-sk="${j}" data-tip="lg:sock:${j}"><img src="${itemIcon(t.it)}"><div><div style="color:${QUALITY[t.it.q].color}">${escapeHTML(t.it.name)}</div>
      <div class="small">${t.where === 'eq' ? 'worn' : 'in your bags'}${setting ? '' : ` · ${(t.it.sockets || []).map((g) => `<i class="sock ${g ? 's-' + g.stat : ''}"></i>`).join('')}`}</div></div></div>`).join('')}</div>`;
    w.querySelectorAll('[data-sk]').forEach((el) => (el.onclick = () => {
      const t = list[+el.dataset.sk], at = p.bags.findIndex((b) => b && b.uid === this.sockFrom);
      if (at < 0) return this.closeWin('socket');
      if (setting) applySetting(p, at, t); else socketGem(p, at, t);
      this.hideTip();
      if (!p.bags.some((b) => b && b.uid === this.sockFrom)) this.closeWin('socket'); else this.renderSocket();
    }));
  },

  // ---------------------------------------------------------------- the line under the zone name
  // What a Rift run, a heroic hall or a trial is doing right now.
  legendHUD() {
    const el = this.lstat || (this.lstat = this.hud && $('#lstat', this.hud));
    if (!el || !el.isConnected) { this.lstat = null; return; }
    const sc = Game.screen, R = Game.rift, T = Game.trial;
    let s = '';
    if (R && sc.rift) {
      const left = Game.units.filter((u) => u.kind === 'mob' && u.alive).length;
      s = `<b>Rift ${R.tier}</b> · room ${sc.rift}/4 · ${R.won ? (R.looted ? 'cleared' : 'open the cache') : left ? `${left} left` : 'the way is open'} · ${fmtClock(Math.floor(Game.t - R.t0)).replace(/\.0$/, '')}${R.mods.length ? `<small>${R.mods.map((m) => RIFT_MODS[m].name).join(' · ')}</small>` : ''}`;
    } else if (T) {
      const def = TRIALS[T.id], best = Chron.get().best[T.id];
      s = `<b>${def.name}</b> · ${fmtClock(T.done ? T.time : Game.t - T.t0)} · par ${fmtClock(def.par).replace(/\.0$/, '')}${best ? ` · best ${fmtClock(best)}` : ''}${T.done ? '' : '<small>Climb to the trophy</small>'}`;
    } else if (sc.heroic) s = '<b>Heroic</b> · the Obsidian Citadel';
    if (el._s !== s) { el._s = s; el.innerHTML = s; el.classList.toggle('hidden', !s); }
  },
});
