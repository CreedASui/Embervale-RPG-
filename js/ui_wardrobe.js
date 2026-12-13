'use strict';
// The wardrobe (wear the look of gear you have owned over what you have on) and the
// key bindings window.

// ----------------------------------------------------------------- wardrobe
// Looks are kept by the account (the Chronicle); each hero picks its own per slot.
// A hero can only wear looks its class could equip, and a weapon or off-hand look
// only over a weapon of the same type.
const WARD_SLOTS = ['head', 'chest', 'legs', 'hands', 'feet', 'weapon', 'offhand'];
// lt: how fine the piece looks (lookTier), which chooses its painted armour set; looks saved before it was kept have none.
// kit: the painted outfit an armour piece is worn as (kitIdFor), kept so the look stays that outfit.
function lookSnap(it) {
  const s = { slot: it.slot, sub: it.sub, q: it.q || 0, color: it.color, color2: it.color2, look: itemArtKey(it), name: it.name, lt: typeof lookTier === 'function' ? lookTier(it) : undefined };
  const kit = typeof kitIdFor === 'function' ? kitIdFor(it) : null;
  if (kit) s.kit = kit;
  return s;
}
// An armour look of each tier and outfit is a look of its own (the same icon can be a plain or a fine
// painted set, and one of several outfits of its tier); keys of looks kept before tiers or outfits were
// stored have neither, so the heroes' chosen looks still resolve.
const WARD_KIT = { cloth: 1, leather: 1, mail: 1, plate: 1 };
function lookKey(s) { return [s.slot, s.sub, s.look, s.color].join('|') + (s.lt && WARD_KIT[s.sub] ? '|t' + s.lt : '') + (s.kit && WARD_KIT[s.sub] ? '|' + s.kit : ''); }
// The tier of a kept look. One kept before tiers were stored says what it can in its icon, read
// against the piece it is worn over: plain armour (no '2' of finer gear, no painted style) was a common
// or uncommon piece below item level 12, a '2' one was from level 12, a style-5 one from level 10 and a
// style-7 one from level 16; never more than that because of what it is worn over now.
function lookSnapTier(s, it) {
  if (s.lt || typeof lookTier !== 'function') return s.lt;
  const q = s.q || 0, il = (it && it.ilvl) || 1;
  if (q >= 3) return lookTier({ q, ilvl: il });
  const m = /^[a-z]+_[a-z]+(\d+)$/.exec(s.look || ''), n = m ? +m[1] : 0;
  const lo = n === 7 ? 16 : n === 5 ? 10 : n === 2 ? 12 : 1, hi = n ? 99 : 11;
  return lookTier({ q, ilvl: Math.max(lo, Math.min(hi, il)) });
}
function lookItem(s, it) { return { kind: 'equip', slot: s.slot, sub: s.sub, q: s.q, color: s.color, color2: s.color2, look: s.look, name: s.name, lt: lookSnapTier(s, it), kit: s.kit }; }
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
  // a look kept before tiers or outfits were stored stays one look with the piece found again that wears
  // it at the tier and in the outfit it shows (and keeps them from then on); a piece of another tier or
  // outfit is a look of its own
  const k0 = [s.slot, s.sub, s.look, s.color].join('|');
  for (const ok of [k0 + (s.lt && WARD_KIT[s.sub] ? '|t' + s.lt : ''), k0]) {
    const old = ok !== k && L[ok];
    if (!old || (old.lt || lookSnapTier(old, it)) !== s.lt) continue;
    if (s.kit && (old.kit || kitIdFor(lookItem(old, it))) !== s.kit) continue;
    if (!old.lt || (s.kit && !old.kit) || s.q > old.q) { L[ok] = Object.assign({}, s.q > old.q ? s : old, { lt: s.lt }, s.kit ? { kit: s.kit } : null); Chron.dirty = true; }
    return false;
  }
  if (L[k]) { if (s.q > L[k].q) { L[k] = s; Chron.dirty = true; } return false; }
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
  return Object.keys(L).filter((k) => L[k].slot === slot && lookUsable(p, L[k])).sort((a, b) => L[b].q - L[a].q || (L[a].name < L[b].name ? -1 : L[a].name > L[b].name ? 1 : (L[a].lt || 0) - (L[b].lt || 0)));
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
    if (s && !lookBlock(p, s, slot)) out[slot] = Object.assign({}, it, { sub: s.sub, color: s.color, color2: s.color2, q: s.q, look: s.look, name: s.name, lt: lookSnapTier(s, it), kit: s.kit, kv: 0 });
  }
  return out;
}
// Outfits of one icon look alike in the list: an armour look that keeps its outfit shows a small swatch of
// the outfit's colours (its painted material, ringed in its trim) in the cell's corner.
const WARD_PIECE = { head: 'helm', chest: 'torso', legs: 'thigh', hands: 'fore', feet: 'shin' };
function kitSwatch(s) {
  const d = s.kit && typeof KIT_DATA !== 'undefined' && KIT_DATA[s.kit], c = d && d.c && (d.c[WARD_PIECE[s.slot]] || d.c.torso);
  return c ? `<span class="wd-kit" style="background:${c[0]};border-color:${c[1]}"></span>` : '';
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
    const cells = keys.map((k) => { const s = L[k], blk = lookBlock(p, s, sl); const lt = WARD_KIT[s.sub] ? lookSnapTier(s, p.equip[sl]) : 0; return `<div class="slot q${s.q} ${cur === k ? 'on' : ''} ${blk ? 'no' : ''}" data-look="${escapeHTML(k)}" title="${escapeHTML(s.name || '')}${blk ? ' - ' + escapeHTML(blk) : ''}"><img src="${itemIcon(lookItem(s))}">${kitSwatch(s)}${lt ? `<span class="wd-tier">${'<i></i>'.repeat(lt)}</span>` : ''}</div>`; }).join('');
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
