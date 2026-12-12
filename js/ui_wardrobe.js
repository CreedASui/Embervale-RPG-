'use strict';
// The wardrobe (wear the look of gear you have owned over what you have on) and the
// key bindings window.

// ----------------------------------------------------------------- wardrobe
// Looks are kept by the account (the Chronicle); each hero picks its own per slot.
// A hero can only wear looks its class could equip, and a weapon or off-hand look
// only over a weapon of the same type.
const WARD_SLOTS = ['head', 'chest', 'legs', 'hands', 'feet', 'weapon', 'offhand'];
// lt: how fine the piece looks (lookTier), which chooses its painted armour set; looks saved before it was kept have none.
function lookSnap(it) { return { slot: it.slot, sub: it.sub, q: it.q || 0, color: it.color, color2: it.color2, look: itemArtKey(it), name: it.name, lt: typeof lookTier === 'function' ? lookTier(it) : undefined }; }
function lookKey(s) { return [s.slot, s.sub, s.look, s.color].join('|'); }
function lookItem(s) { return { kind: 'equip', slot: s.slot, sub: s.sub, q: s.q, color: s.color, color2: s.color2, look: s.look, name: s.name, lt: s.lt }; }
// May this class wear the look at all?
function lookUsable(p, s) {
  const cls = CLASSES[p.cls];
  if (s.slot === 'weapon') return cls.weapons.includes(s.sub);
  if (s.slot === 'offhand') return s.sub === cls.offhand;
  return ARMOR_RANK[s.sub] == null || ARMOR_RANK[s.sub] <= ARMOR_RANK[cls.armorType];
}
// Why the look cannot go over what is worn in its slot right now, or null.
// at: the worn slot it would go over (a weapon look may also go over an off-hand weapon).
function lookBlock(p, s, at) {
  const eq = p.equip[at || s.slot];
  if (!lookUsable(p, s)) return `${CLASSES[p.cls].name}s cannot use that`;
  if (!eq) return 'Wear something in that slot first';
  if ((s.slot === 'weapon' || s.slot === 'offhand') && eq.sub !== s.sub) return `Only over a ${s.sub}: you are holding a ${eq.sub}`;
  return null;
}
function wardrobeLearn(p, it) {
  if (!it || it.kind !== 'equip' || !WARD_SLOTS.includes(it.slot)) return false;
  const s = lookSnap(it), L = Chron.get().looks, k = lookKey(s);
  if (!lookUsable(p, s)) return false;
  if (L[k]) { if (s.q > L[k].q || (s.q === L[k].q && (s.lt || 0) > (L[k].lt || 0))) { L[k] = s; Chron.dirty = true; } return false; }
  L[k] = s; Chron.dirty = true;
  return true;
}
// Everything the hero wears or carries joins the wardrobe.
function wardrobeScan(p) {
  let n = 0;
  for (const it of [...Object.values(p.equip || {}), ...(p.bags || [])]) if (wardrobeLearn(p, it)) n++;
  if (n) Chron.save();
  return n;
}
function heroLooks(p, at) {
  const L = Chron.get().looks, slot = at === 'offhand' && offWeapon(p) ? 'weapon' : at; // a second weapon wears weapon looks
  return Object.keys(L).filter((k) => L[k].slot === slot && lookUsable(p, L[k])).sort((a, b) => L[b].q - L[a].q || (L[a].name < L[b].name ? -1 : 1));
}
// The gear as it is drawn: the worn pieces with the chosen looks over them.
function shownEquip(p) {
  const tm = (p.ch && p.ch.tmog) || p.tmog, e = p.equip || {};
  if (!tm) return e;
  const L = Chron.get().looks, out = Object.assign({}, e);
  for (const slot of WARD_SLOTS) {
    const k = tm[slot], it = e[slot];
    if (!k || !it) continue;
    if (k === 'hide') { if (slot === 'head') out.head = null; continue; }
    const s = L[k];
    if (s && !lookBlock(p, s, slot)) out[slot] = Object.assign({}, it, { sub: s.sub, color: s.color, color2: s.color2, q: s.q, look: s.look, name: s.name, lt: s.lt });
  }
  return out;
}
function setLook(p, slot, k) {
  const ch = p.ch;
  if (!ch.tmog) ch.tmog = {};
  if (k) ch.tmog[slot] = k; else delete ch.tmog[slot];
  if (typeof Chron !== 'undefined' && k && k !== 'hide') Chron.bump('looksWorn');
  Game.save();
}

Object.assign(UI, {
  wardSlot: 'chest',
  // The third tab of the character window.
  wardrobeHTML(p) {
    wardrobeScan(p);
    const L = Chron.get().looks, tm = p.ch.tmog || {}, sl = this.wardSlot, shown = shownEquip(p);
    const slotBtn = (s) => { const it = shown[s] || (tm[s] === 'hide' ? null : p.equip[s]); return `<div class="slot wd-slot ${it ? 'q' + it.q : 'empty'} ${s === sl ? 'on' : ''}" data-wslot="${s}">${it ? `<img src="${itemIcon(it)}">` : `<span class="sl">${SLOT_NAME[s]}</span>`}${tm[s] ? '<span class="wd-dot">◆</span>' : ''}</div>`; };
    const keys = heroLooks(p, sl), cur = tm[sl];
    const cells = keys.map((k) => { const s = L[k], blk = lookBlock(p, s, sl); return `<div class="slot q${s.q} ${cur === k ? 'on' : ''} ${blk ? 'no' : ''}" data-look="${escapeHTML(k)}" title="${escapeHTML(s.name || '')}${blk ? ' - ' + escapeHTML(blk) : ''}"><img src="${itemIcon(lookItem(s))}"></div>`; }).join('');
    const eq = p.equip[sl];
    return `<div class="charwin wardwin">
      <div class="eqcol">${WARD_SLOTS.map(slotBtn).join('')}</div>
      <div class="char-model"><canvas id="char-model" width="560" height="480"></canvas></div>
      <div class="wd-list"><div class="ph sm">${SLOT_NAME[sl]} looks <span class="dim small">${keys.length}</span></div>
        <div class="wd-btns"><button class="btn sm ${cur ? '' : 'on'}" data-look="">Own look</button>${sl === 'head' ? `<button class="btn sm ${cur === 'hide' ? 'on' : ''}" data-look="hide">Hide</button>` : ''}</div>
        <div class="wd-grid">${cells || '<div class="small dim">No looks for this slot yet.</div>'}</div>
        <div class="small dim pad-t">${eq ? (sl === 'weapon' || sl === 'offhand' ? `Looks of the same type as what you hold (${eq.sub}) can be worn.` : 'Any look your class can wear goes over this piece.') : 'Wear something in this slot to give it a look.'} Every piece your heroes own is added here for good.</div></div>
    </div>`;
  },
  bindWardrobe(w, p) {
    w.querySelectorAll('[data-wslot]').forEach((el) => { el.onclick = () => { this.wardSlot = el.dataset.wslot; SFX.play('click'); this.renderChar(); }; });
    w.querySelectorAll('[data-look]').forEach((el) => {
      el.onclick = () => {
        const k = el.dataset.look, sl = this.wardSlot;
        if (k && k !== 'hide') { const blk = lookBlock(p, Chron.get().looks[k], sl); if (blk) return this.error(blk); }
        setLook(p, sl, (p.ch.tmog || {})[sl] === k ? null : k);
        SFX.play('equip'); this.dirty();
      };
    });
  },

  // ---------------------------------------------------------------- key bindings
  openKeys() { this.closeWin('menu'); this.openWin('keys'); this.renderKeys(); },
  renderKeys() {
    const w = this.wins.keys;
    if (!w) return;
    $('.wt', w).textContent = 'Key Bindings';
    const wait = this.keyWait;
    const rows = KEY_DEFS.map(([a, name]) => `<div class="kb-row"><span>${name}</span>${[0, 1].map((i) => {
      const k = Keys.binds[a][i], on = wait && wait[0] === a && wait[1] === i;
      return `<button class="btn sm kb-key ${on ? 'on' : ''}" data-ka="${a}" data-ki="${i}">${on ? 'Press a key…' : k ? escapeHTML(Keys.label(k)) : '<span class="dim">-</span>'}</button>`;
    }).join('')}</div>`).join('');
    $('.wb', w).innerHTML = `<div class="small dim">Click a key, then press the new one. Backspace clears it, Esc cancels. A key already in use moves to the new action.</div>
      <div class="kb-list">${rows}</div><div class="kb-foot"><button class="btn" id="kb-reset">Reset to defaults</button><button class="btn" id="kb-done">Done</button></div>`;
    w.querySelectorAll('[data-ka]').forEach((el) => {
      el.onclick = () => {
        const a = el.dataset.ka, i = +el.dataset.ki;
        this.keyWait = [a, i];
        Input.capture = (k) => {
          this.keyWait = null;
          if (k === 'Backspace' || k === 'Delete') Keys.set(a, i, null);
          else if (k !== 'Escape' && k !== 'Enter') Keys.set(a, i, k);
          this.renderKeys(); this.refreshKeyLabels();
        };
        this.renderKeys();
      };
    });
    $('#kb-reset', w).onclick = () => { Keys.reset(); this.keyWait = null; Input.capture = null; this.renderKeys(); this.refreshKeyLabels(); };
    $('#kb-done', w).onclick = () => { this.keyWait = null; Input.capture = null; this.closeWin('keys'); };
  },
  // The key hints on the skill wheel and the menu buttons follow the bindings.
  refreshKeyLabels() {
    if (!this.hud) return;
    this.hud.querySelectorAll('[data-kb]').forEach((el) => { el.textContent = Keys.first(el.dataset.kb); });
    this.hud.querySelectorAll('.mbtn[data-w]').forEach((el) => { const k = Keys.first(el.dataset.w); el.title = el.title.replace(/ \(.*\)$/, '') + (el.dataset.w === 'menu' ? ' (Esc)' : k ? ` (${k})` : ''); });
  },
});
