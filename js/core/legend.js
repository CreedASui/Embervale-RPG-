'use strict';
// Rules for the legend systems (data in js/data/legend.js): the Chronicle shared by every hero,
// renown, sockets and sets, Rift runs, the Heroic Citadel, rare creatures and the climbing trials.

// ----------------------------------------------------------------- the Chronicle
// One record for every hero in this browser (or app install): deeds earned, kills per creature,
// counters, best trial times and unlocked cosmetics.
const CHRON_KEY = 'embervale.chronicle';
const Chron = {
  data: null, dirty: true, checkT: 0,
  get() {
    if (!this.data) {
      const d = Store.get(CHRON_KEY, null) || {};
      this.data = { ach: d.ach || {}, kills: d.kills || {}, n: d.n || {}, best: d.best || {}, cos: d.cos || {}, total: d.total || 0, riftBest: d.riftBest || 0, fish: d.fish || {}, pets: d.pets || {}, mounts: d.mounts || {}, looks: d.looks || {}, gleam: d.gleam || {}, rep: d.rep || null,
        lrank: d.lrank || 0, lxp: d.lxp || 0, // Legend ranks: shared by every hero, spent by each level-30 hero (ch.legend)
        riftTimes: d.riftTimes || {}, riftMedal: d.riftMedal || {} }; // the Rift's ledger: the best clear of each tier ({ t, cls, name }) and its best medal
      // renown used to be each hero's own: gather it once, and write it down at once
      if (!this.data.rep) { this.data.rep = repGather(); this.save(); }
      // the Nine Paths count heroes who reach level 30 (cap_<class>): those already there count once
      if (!this.data.n.capSeed) {
        for (const c of typeof loadCharacters === 'function' ? loadCharacters() || [] : []) if (c && c.level >= LEVEL_CAP && c.cls) this.data.n['cap_' + c.cls] = Math.max(1, this.data.n['cap_' + c.cls] || 0);
        this.data.n.capSeed = 1; this.save();
      }
    }
    return this.data;
  },
  save() { if (this.data) Store.set(CHRON_KEY, this.data); },
  bump(key, n) { const C = this.get(); C.n[key] = (C.n[key] || 0) + (n == null ? 1 : n); this.dirty = true; },
};
function achPoints() { const C = Chron.get(); let n = 0; for (const id in C.ach) if (ACH_BY_ID[id]) n += ACH_BY_ID[id].pts; return n; }
function achEarned(id) { return !!Chron.get().ach[id]; }

// A hero's chosen title, if its deed is earned.
// (a deed's title, or one bought with Chronicle points: MILESTONE_TITLES)
function heroTitle(ch) {
  if (!ch || !ch.title) return '';
  const a = ACH_BY_ID[ch.title];
  if (a) return a.title && achEarned(a.id) ? a.title : '';
  return MILESTONE_TITLES[ch.title] && cosmeticOwned(ch.title) ? MILESTONE_TITLES[ch.title] : '';
}
function heroFullName(ch) { const t = heroTitle(ch); return !t ? ch.name : /^(the|of) /.test(t) ? `${ch.name} ${t}` : `${ch.name}, ${t}`; }
function cosmeticOwned(id) { return !!Chron.get().cos[id]; }
function heroAura(ch) { return ch && ch.aura && cosmeticOwned(ch.aura) ? ch.aura : null; }
function heroStandard(ch) { return ch && ch.std && cosmeticOwned(ch.std) ? ch.std : null; }

// What the deeds are tested against.
function chronSnapshot(p) {
  const C = Chron.get();
  let seen = 0, mastered = 0;
  for (const b of BESTIARY) { const r = beastRank(C.kills[b.id]); if (r >= 1) seen++; if (r >= 3) mastered++; }
  const worn = EQUIP_SLOTS.map((s) => p.equip[s]).filter(Boolean);
  const cls = CLASSES[p.cls];
  const repAt = REP_RANKS.map((_, i) => REP_ZONES.filter((z) => repRank(p.rep[z]) >= i).length);
  const sets = setCounts(p);
  return {
    p, C, faction: RACES[p.race].faction, seen, mastered, worn,
    slots: EQUIP_SLOTS.length - ((!cls.offhand && !cls.dualOff) || isTwoHand(p.equip.weapon) ? 1 : 0),
    profMax: Math.max(0, ...Object.values(p.prof || {})), profTop: CRAFT_PROFS.filter((id) => (p.prof[id] || 0) >= SKILL_MAX).length,
    repAt, stds: Object.keys(C.cos).filter((k) => k.startsWith('std_')).length,
    gems: worn.reduce((a, it) => a + (it.sockets ? it.sockets.filter(Boolean).length : 0), 0),
    setMax: Math.max(0, ...Object.values(sets)),
  };
}

// Record every deed whose test now passes. A long list at once (an old hero's first visit) is
// summed up in one line.
function chronCheck(p) {
  const C = Chron.get(), S = chronSnapshot(p), fresh = [];
  for (const a of ACHS) {
    if (C.ach[a.id]) continue;
    let ok = false;
    try { ok = !!a.test(S); } catch (e) { ok = false; }
    if (!ok) continue;
    C.ach[a.id] = Date.now();
    if (a.aura) C.cos[a.aura] = 1;
    fresh.push(a);
  }
  Chron.dirty = false;
  const ms = chronMilestones();
  if (!fresh.length && !ms.length) return;
  Chron.save();
  if (fresh.length > 3) {
    UI.toast(`${fresh.length} deeds entered in the Chronicle (+${fresh.reduce((n, a) => n + a.pts, 0)} Chronicle points)`, 'gold');
    for (const a of fresh) UI.log(`Deed: ${a.name}`, 'xp');
  } else for (const a of fresh) UI.achToast(a);
  if (ms.length) {
    const last = ms[ms.length - 1];
    UI.toast(ms.length > 1 ? `${ms.length} Chronicle rewards unlocked (Chronicle · Rewards)` : `Chronicle reward: ${milestoneName(last)} (Chronicle · Rewards)`, 'gold');
    for (const m of ms) UI.log(`Chronicle reward at ${m.at} points: ${milestoneName(m)}.`, 'quest');
  }
  SFX.play('questdone');
  UI.dirty();
}
// The Chronicle points' rewards (CHRON_MILESTONES) reached and not yet given: given now.
function chronMilestones() {
  const C = Chron.get(), pts = achPoints(), got = [];
  for (const m of CHRON_MILESTONES) if (pts >= m.at && !C.cos[m.id]) { C.cos[m.id] = 1; got.push(m); }
  return got;
}
function nextMilestone() { const pts = achPoints(); return CHRON_MILESTONES.find((m) => m.at > pts) || null; }

// A kill for the bestiary and the tally.
function chronKill(m) {
  const C = Chron.get(), id = m.tpl.id, was = beastRank(C.kills[id]);
  C.total++;
  C.kills[id] = (C.kills[id] || 0) + 1;
  const now = beastRank(C.kills[id]);
  if (now > was && BESTIARY.some((b) => b.id === id)) {
    if (now === 1) UI.log(`Bestiary: ${m.tpl.name} entered.`, 'xp');
    else UI.toast(`Bestiary: ${m.tpl.name} ${BEAST_RANKS[now].name.toLowerCase()} (+${Math.round(BEAST_RANKS[now].dmg * 100)}% damage to it)`, 'info');
  }
  Chron.dirty = true;
}
// Extra damage against a creature the Chronicle knows well.
function beastBonus(tgt) { return tgt && tgt.kind === 'mob' && tgt.tpl ? BEAST_RANKS[beastRank(Chron.get().kills[tgt.tpl.id])].dmg : 0; }

// ----------------------------------------------------------------- renown
// A hero made before renown existed is credited for the quests already done.
function repMigrate(ch) {
  const rep = {};
  for (const id of ch.done || []) { const q = QUESTS[id]; if (!q) continue; const z = repZone(questZoneOf(q)); if (z) rep[z] = (rep[z] || 0) + REP_GAIN.quest; }
  return rep;
}
// Renown became shared by all heroes, and every standing 2.5 times as long a road. What the heroes
// had earned apart is carried over so that no standing is lost: the best hero's renown on the new
// scale, or everything they earned together if that is more.
function repGather() {
  const out = {}, chars = typeof loadCharacters === 'function' ? loadCharacters() || [] : [];
  for (const z of REP_ZONES) {
    let best = 0, sum = 0;
    for (const ch of chars) { const v = ((ch.rep || repMigrate(ch))[z]) || 0; best = Math.max(best, v); sum += v; }
    if (sum > 0) out[z] = Math.max(Math.round(best * REP_CARRY), sum);
  }
  return out;
}
function gainRep(p, zone, amt, why) {
  const z = repZone(zone);
  if (!z || !(amt > 0)) return 0;
  if (p.race === 'human') amt = Math.ceil(amt * 1.1);
  const was = repRank(p.rep[z]);
  p.rep[z] = (p.rep[z] || 0) + amt;
  const now = repRank(p.rep[z]);
  if (p.alive !== false && p.x != null) { // seen where it is earned, beside the experience; a quick run adds up in one number
    const f = Game.texts.find((g) => g.kind === 'rep' && g.u === p && g.t < 0.5);
    if (f) { f.n += amt; f.text = `+${f.n} renown`; } else ftext(p, `+${amt} renown`, '#8fd0ff', 0.9, 'rep').n = amt;
  }
  if (why) UI.log(`+${amt} renown with ${SCREENS[ZONES[z].hub].name}${typeof why === 'string' ? ` (${why})` : ''}.`, 'xp');
  if (now > was) {
    UI.toast(`${SCREENS[ZONES[z].hub].name}: you are now ${now === 2 || now === 3 ? '' : 'a '}${REP_RANKS[now].name}`, 'gold');
    UI.log(`Your standing with ${SCREENS[ZONES[z].hub].name} rose to ${REP_RANKS[now].name}. See the Quartermaster there.`, 'quest');
    SFX.play('quest');
    Chron.dirty = true;
    UI.dirty();
  }
  if (UI.renderRep) UI.renderRep();
  return amt;
}

// ----------------------------------------------------------------- sockets, settings, scrolls
function itemAt(p, t) { return t.where === 'eq' ? p.equip[t.key] : p.bags[t.key]; }
// Gear with room for a gem (or, for a setting, gear with no socket at all): worn first.
function socketTargets(p, forSetting) {
  const ok = (it) => it && it.kind === 'equip' && (forSetting ? !it.sockets && it.q >= 2 : emptySockets(it) > 0);
  const out = [];
  for (const s of EQUIP_SLOTS) if (ok(p.equip[s])) out.push({ where: 'eq', key: s, it: p.equip[s] });
  p.bags.forEach((it, i) => { if (ok(it)) out.push({ where: 'bag', key: i, it }); });
  return out;
}
function takeOne(p, i) { const it = p.bags[i]; it.count--; if (it.count <= 0) p.bags[i] = null; }
function socketGem(p, i, t) {
  const gem = p.bags[i], it = itemAt(p, t);
  if (!gem || gem.kind !== 'gem' || !it || !emptySockets(it)) return false;
  it.sockets[it.sockets.indexOf(null)] = { stat: gem.stat, amt: gemAmount(gem.stat, gem.tier), tier: gem.tier, name: gem.name };
  takeOne(p, i);
  if (t.where === 'eq') recalcPlayer(p, false);
  UI.log(`${gem.name} set in ${it.name}.`, 'loot');
  SFX.play('equip'); spawnFx('glow', p.x, p.y, { color: '#c0a0ff' });
  Chron.dirty = true; UI.dirty(); Game.save();
  return true;
}
// Prise the gems out again: they go back to the bags.
function unsocket(p, t) {
  const it = itemAt(p, t);
  const gems = it && it.sockets ? it.sockets.filter(Boolean) : [];
  if (!gems.length) return false;
  if (freeSlots(p) < gems.length) { UI.error('Not enough room in your bags for the gems', 'bags'); return false; }
  for (const g of gems) addItem(p, makeGem(g.stat, g.tier, 1));
  it.sockets = it.sockets.map(() => null);
  if (t.where === 'eq') recalcPlayer(p, false);
  SFX.play('equip'); UI.dirty(); Game.save();
  return true;
}
function applySetting(p, i, t) {
  const s = p.bags[i], it = itemAt(p, t);
  if (!s || s.kind !== 'setting' || !it || it.kind !== 'equip' || it.sockets) return false;
  it.sockets = [null];
  takeOne(p, i);
  UI.log(`${it.name} now has a socket.`, 'loot');
  SFX.play('equip'); UI.dirty(); Game.save();
  return true;
}
function recipeKnown(p, r) { return !r.learn || !!(p.recipes && p.recipes[r.id]); }
function learnScroll(p, i) {
  const s = p.bags[i], r = s && RECIPE_BY_ID[s.rid];
  if (!r) return;
  if (!profSkill(p, r.prof)) return UI.error(`Requires ${PROFS[r.prof].name}`);
  if (p.recipes[r.id]) return UI.error('You already know this recipe');
  p.recipes[r.id] = 1;
  takeOne(p, i);
  UI.toast(`Recipe learned: ${r.name}`, 'gold');
  UI.log(`You learned to make ${r.name} (${PROFS[r.prof].name}, from ${MAT_NAMES[r.mats[0][0]][recipeMinTier(r) - 1]} up).`, 'xp');
  SFX.play('quest'); UI.dirty(); Game.save();
}

// ----------------------------------------------------------------- shops
function quarterBuy(p, zone, e) {
  const rank = repRank(p.rep[zone]);
  if (rank < e.rank) return UI.error(`Requires ${REP_RANKS[e.rank].name} standing`);
  if (e.cosmetic && cosmeticOwned(e.cosmetic)) return UI.error('You already own it');
  if (e.once && p.ch.bought && p.ch.bought[zone + ':' + e.id]) return UI.error('You have already claimed it');
  if (p.money < e.price) return UI.error('You cannot afford that');
  if (e.cosmetic) {
    Chron.get().cos[e.cosmetic] = 1; Chron.save(); Chron.dirty = true;
    p.ch.std = e.cosmetic;
    UI.toast(`${e.name} unlocked for all your heroes`, 'gold');
  } else {
    const it = e.make(p);
    if (!addItem(p, it)) return UI.error('Inventory is full', 'bags');
    if (e.once) (p.ch.bought = p.ch.bought || {})[zone + ':' + e.id] = 1;
  }
  p.money -= e.price;
  SFX.play('coin'); UI.dirty(); Game.save();
}
// The Fortune track of the Legend ranks (p.T.fortune): more shards and more gold from a Rift cache.
function fortuneK(p) { return 1 + ((p && p.T && p.T.fortune) || 0); }
// n shards and Fortune's share of them. The share's fraction is kept (ch.fortuneRem) and paid once it
// makes a whole shard, so Fortune adds up on small grants too (a champion's 2, an elite's 3).
function fortuneShards(p, n) {
  const f = (p.T && p.T.fortune) || 0;
  if (!(f > 0) || !p.ch) return n;
  const x = n * f + (p.ch.fortuneRem || 0), k = Math.floor(x + 1e-9);
  p.ch.fortuneRem = Math.max(0, Math.round((x - k) * 1000) / 1000);
  return n + k;
}
function giveShards(p, n, quiet) {
  if (!(n > 0)) return;
  n = fortuneShards(p, n);
  p.shards = (p.shards || 0) + n;
  Chron.bump('shards', n);
  if (!quiet) { ftext(p, `+${n} shards`, '#b090ff', 1); UI.log(`You gather ${n} Rift Shard${n > 1 ? 's' : ''}.`, 'loot'); }
  UI.dirty();
}
function shardBuy(p, e) {
  if ((p.shards || 0) < e.price) return UI.error('Not enough Rift Shards');
  const it = e.make(p);
  if (!addItem(p, it)) return UI.error('Inventory is full', 'bags');
  p.shards -= e.price;
  UI.log(`You receive: <span style="color:${QUALITY[it.q].color}">[${escapeHTML(it.name)}]</span>`, 'loot', true);
  SFX.play('coin'); UI.dirty(); Game.save();
}

// ----------------------------------------------------------------- Legend ranks (LEGEND, js/data/legend.js)
// Experience earned at level 30 (giveXP sends it here). Ranks are the Chronicle's, so every hero
// shares them; past the last rank every LEGEND.overflow is paid in Rift Shards. quiet: no floating
// number (the leftover of the level that reached 30 was shown with it).
function legendXP(p, amt, why, quiet) {
  if (!(amt > 0)) return;
  const C = Chron.get();
  C.lxp = (C.lxp || 0) + amt;
  if (!quiet && p.x != null) { // a quick run of kills adds up in one rising number, as below the cap
    const f = Game.texts.find((g) => g.kind === 'xp' && g.t < 0.5);
    if (f) { f.n += amt; f.text = `+${f.n} Legend XP`; } else ftext(p, `+${amt} Legend XP`, '#c080ff', 0.9, 'xp').n = amt;
  }
  if (why) UI.log(`${why}: +${amt} Legend experience.`, 'xp');
  let up = 0;
  while (C.lrank < LEGEND.max && C.lxp >= legendNeed(C.lrank)) { C.lxp -= legendNeed(C.lrank); C.lrank++; up++; }
  if (up) { // one toast for the lot (a big turn-in can make more than one rank)
    const n = legendUnspent(p), pts = `${n} point${n === 1 ? '' : 's'} to spend`;
    UI.toast(C.lrank >= LEGEND.max ? `Legend rank ${C.lrank}, the highest: from now on Legend experience turns into Rift Shards` : `Legend rank ${C.lrank}: ${pts} (Chronicle · Legend)`, 'gold');
    UI.log(`You reached Legend rank ${C.lrank}. Every level-${LEVEL_CAP} hero of yours spends its ranks its own way in the Chronicle's Legend tab.`, 'xp');
    SFX.play('levelup'); if (p.x != null) spawnFx('levelup', p.x, p.y, {}); if (typeof haptic === 'function') haptic('confirm');
    Chron.save();
  }
  if (C.lrank >= LEGEND.max) while (C.lxp >= LEGEND.overflow) { C.lxp -= LEGEND.overflow; giveShards(p, LEGEND.overflowShards); }
  Chron.dirty = true; UI.dirty();
}
function legendSpent(ch) { let n = 0; const a = ch && ch.legend; if (a) for (const k in LEGEND.tracks) n += Math.max(0, a[k] || 0); return n; } // (asked every frame by the HUD: no allocation)
// Points this hero has yet to spend (none below level 30).
function legendUnspent(p) { return p.level >= LEVEL_CAP ? Math.max(0, Chron.get().lrank - legendSpent(p.ch)) : 0; }
// Why a hero cannot take Legend points back just now ('' when it can): not in combat, and not inside
// the Rift, where Fortune could be put on for the cache alone. (asked every frame while the tab is open)
function legendHold(p) { return inCombat(p) ? 'in combat' : Game.rift ? 'inside the Rift' : ''; }
// One rank into a track (d = 1) or back out of it (d = -1: free, out of combat and outside the Rift).
function legendSpend(p, k, d) {
  const no = (msg) => { if (msg) UI.error(msg); return false; };
  if (p.level < LEVEL_CAP) return no(`Legend ranks are spent from level ${LEVEL_CAP}`);
  if (!LEGEND.tracks[k] || !d) return no();
  const a = p.ch.legend || (p.ch.legend = {}), v = (a[k] || 0) + d;
  if (v < 0 || v > LEGEND.trackCap) return no();
  if (d > 0 && legendUnspent(p) < d) return no('No Legend points to spend');
  if (d < 0 && legendHold(p)) return no(`Legend points cannot be taken back ${legendHold(p)}`);
  a[k] = v;
  recalcPlayer(p, true);
  SFX.play(d > 0 ? 'learn' : 'click');
  UI.dirty(); Game.save();
  return true;
}
// Heir's Boon (HEIR_BOON): creature experience for a hero below 30 once the player has taken a hero
// to level 30 (the deed says so, or another hero in the list is there). Game.heir is set when a hero
// steps into the world (legendStart); the creation screen asks heirEarned() as well.
function heirEarned(exceptId) { return achEarned('level30') || (typeof loadCharacters === 'function' && (loadCharacters() || []).some((c) => c && c.id !== exceptId && c.level >= LEVEL_CAP)); }
function heirBoon(p) { return Game.heir && p.level < LEVEL_CAP ? HEIR_BOON : 1; }

// ----------------------------------------------------------------- the Rift
// The highest tier a hero may enter: the one above its best clear, or as high as its medals opened
// (ch.riftOpen), or, for a newcomer, half of the best tier any hero of the player has cleared.
function riftUnlocked(p) {
  return Math.min(RIFT.maxTier, Math.max((p.riftTier || 0) + 1, (p.ch && p.ch.riftOpen) || 0, Math.floor((Chron.get().riftBest || 0) / 2) + 1));
}
function riftPlats(sc) {
  const names = Object.keys(PLAT_LAYOUTS).flatMap((n) => (PLAT_MIRRORED.includes(n) ? [n, n + '~'] : [n]));
  const name = pick(names), fits = platFits(name, [[0, 190]]);
  if (!fits.length) return [];
  const cx = pick(fits), out = [];
  for (const [k, dx, tier] of platLayout(name)) {
    const w = PLAT_W[k], c = cx + dx, half = w * 0.46;
    out.push({ k, cx: c, w, tier, y: GROUND - PLAT_STEP * tier, x1: c - half, x2: c + half, art: 'plat_' + platBiome(sc) + '_' + k });
  }
  return out.sort((a, b) => a.x1 - b.x1);
}
// emp: the Rift is stoked at the gate (EMPOWER.runCost, paid here) for one more empowerment attempt.
// The fee is noted on the hero (ch.riftPaid) until the cache: a run cut short by a reload gets it
// back (legendEnter), one left or lost does not.
function riftStart(p, tier, emp) {
  if (p.level < RIFT.lvl) return UI.error(`The Rift opens to heroes of level ${RIFT.lvl}`);
  if (tier > riftUnlocked(p)) return UI.error('Clear the tier below first');
  if (emp && p.money < EMPOWER.runCost(tier)) return UI.error('You cannot afford to stoke the Rift');
  if (emp) { p.money -= EMPOWER.runCost(tier); p.ch.riftPaid = EMPOWER.runCost(tier); } else delete p.ch.riftPaid;
  const mods = riftMods(tier), zones = [];
  while (zones.length < RIFT.rooms) { const z = pick(REP_ZONES); if (!zones.includes(z)) zones.push(z); }
  const boss = pick(Object.values(ZONE_BOSSES).flat());
  zones.forEach((z, i) => {
    const sc = SCREENS['rift' + (i + 1)];
    for (const k of ['_plats', '_ropes', '_pspawns', '_platName']) delete sc[k];
    const pool = ZONE_CREATURES[z].slice(), a = pool.splice(randi(0, pool.length - 1), 1)[0], b = pool.length ? pick(pool) : a;
    Object.assign(sc, { theme: ZONE_THEME[z], bg: undefined, name: `${ZONES[z].name.split(' ')[0]} Echo`, riftZone: z,
      spawns: [[a, [330, 560, 790], [RIFT.lvl, RIFT.lvl]], [b, mods.includes('swarming') ? [240, 450, 680, 870] : [450, 680], [RIFT.lvl, RIFT.lvl]]] });
    sc._plats = riftPlats(sc);
  });
  const last = SCREENS.rift4;
  for (const k of ['_ropes', '_pspawns']) delete last[k];
  Object.assign(last, { theme: 'astral', bg: 'rift', name: `Echo of ${MOBS[boss].name.split(/,| the /)[0]}`, riftZone: null, spawns: [[boss, [700], [RIFT.lvl, RIFT.lvl]]], _plats: [] });
  for (let i = 1; i <= 4; i++) delete Game.screenState['rift' + i];
  Render.bgFor = null;
  Game.rift = { tier, mods, zones, boss, t0: Game.t, moltenT: 4, won: false, looted: false, empowered: !!emp };
  UI.closeAll();
  SFX.play('door');
  Game.goScreen('rift1', 90);
  UI.log(`You step into the Rift, tier ${tier}${mods.length ? ': ' + mods.map((m) => RIFT_MODS[m].name).join(', ') : ''}${emp ? ' (stoked: one more empowerment attempt)' : ''}.`, 'quest');
}
function riftSealed() { return Game.units.some((u) => u.kind === 'mob' && u.alive); }

// A fresh creature takes on what its room asks: Rift tiers and modifiers (and a room's champion),
// heroic halls (whose Dreadguards carry an affix).
function dressMob(m, sc) {
  let hp = 1, dmg = 1;
  if (sc.rift && Game.rift) {
    const R = Game.rift, s = riftScale(R.tier);
    hp = s.hp * (R.mods.includes('bulwark') ? 1.3 : 1); dmg = s.dmg * (R.mods.includes('savage') ? 1.2 : 1);
    if (R.mods.includes('hastened')) { m.st.speed *= 1.25; m.st.atkSpeed *= 0.85; }
    if (m.rank === 'boss') { m.name = `Echo of ${m.name}`; m.echo = true; }
    m.riftMob = true;
    if (R.tier >= CHAMPION.tier && m.rank !== 'boss' && m.spawnIdx === '0:1') {
      m.champion = true; setGuard(m, CHAMPION.guard);
      giveAffixes(m, rollAffixes(m, 1 + CHAMPION.more.filter((t) => R.tier >= t).length, liveRng()));
    }
  } else if (sc.heroic) {
    hp = HEROIC.hp; dmg = HEROIC.dmg;
    if (m.tpl.id === 'citadel_guard') giveAffixes(m, rollAffixes(m, 1, liveRng()));
  }
  m.dressHp = hp; m.dressDmg = dmg; // what a pack it calls is dressed in too
  if (m.champion) hp *= CHAMPION.hp;
  if (hp !== 1 || dmg !== 1) {
    m.st.maxHp = Math.round(m.st.maxHp * hp); m.hp = m.st.maxHp;
    m.st.hitMin = Math.max(1, Math.round(m.st.hitMin * dmg)); m.st.hitMax = Math.max(2, Math.round(m.st.hitMax * dmg));
  }
  return gleamRoll(m, sc);
}

// ----------------------------------------------------------------- affixes (AFFIXES, js/data/legend.js)
function liveRng() { return makeRng(Math.floor(Math.random() * 2147483647)); }
// n affixes for m: at most one of control and one of defence, never a banned pair, and no frost
// rings on a creature that already roots with a web.
function rollAffixes(m, n, rng, exclude) {
  const out = [], webs = (m.ab || []).some((a) => a.t === 'web');
  for (const k of rng.shuffle(Object.keys(AFFIXES))) {
    if (out.length >= n) break;
    if ((exclude && exclude.includes(k)) || (webs && k === 'frostbound')) continue;
    const cat = AFFIXES[k].cat;
    if (cat !== 'off' && out.some((o) => AFFIXES[o].cat === cat)) continue;
    if (AFFIX_BAN.some((b) => b.includes(k) && out.some((o) => b.includes(o)))) continue;
    out.push(k);
  }
  return out;
}
function giveAffixes(m, list) {
  if (!list || !list.length) return m;
  m.affixes = list.slice(); m.affT = {};
  m.affixLine = list.map((k) => AFFIXES[k].name).join(' · '); // the gold line over its name
  for (const k of list) m.affT[k] = (AFFIXES[k].every || 2) * rand(0.4, 0.7);
  if (list.includes('swift')) { m.st.speed *= 1.3; m.st.atkSpeed /= 1.15; }
  if (list.includes('bloodthirsty')) m.thirst = 0.25;
  return m;
}
// What a Kincaller (packleader) calls: lesser copies of its own kind (a rare's, of the creature it is drawn from),
// dressed for the room as it is.
function affixPack(m, t) {
  const id = m.tpl.rare && RARES[m.tpl.rare] ? RARES[m.tpl.rare].base : m.tpl.id, n0 = Game.units.length;
  summonAdds(m, id, 2, t);
  for (const a of Game.units.slice(n0)) {
    a.st.maxHp = Math.round(a.st.maxHp * (m.dressHp || 1)); a.hp = a.st.maxHp;
    a.st.hitMin = Math.max(1, Math.round(a.st.hitMin * (m.dressDmg || 1))); a.st.hitMax = Math.max(2, Math.round(a.st.hitMax * (m.dressDmg || 1)));
  }
  UI.emote(`${m.name} calls its kin!`); SFX.play('roar');
}
// A creature's affixes at work, every frame of a fight. Timers run on; a move waits while the creature
// is busy with its own wind-up, and the two ground attacks take a danger token like any special.
function updateAffixes(m, t, dt) {
  const T = m.affT, p = Game.player;
  const moved = m.affX != null && Math.abs(m.x - m.affX) > 0.5; m.affX = m.x;
  for (const k of m.affixes) if (T[k] > 0) T[k] -= dt;
  // the ward lands when its gold ring has closed (a stun as it gathers breaks it)
  if (m.wardT > 0 && (m.wardT -= dt) <= 0) {
    m.wardT = 0;
    addAura(m, { id: 'ward', name: 'Warded', dur: 3, flags: { immune: 1 }, icon: ['shield', '#ffd040', '#3a2800'] }, m);
    ftext(m, 'Warded', '#ffd040', 1.1); SFX.play('ward');
  }
  if (m.tele || m.cast || m.castLock > 0 || !p || !p.alive) return;
  for (const k of m.affixes) {
    if (T[k] > 0) continue;
    if (k === 'smoldering') {
      if (!moved) continue;
      T[k] = AFFIXES[k].every;
      addHazard({ x: m.x, y: m.fly ? floorBelow(m.x, m.y) : footY(m), r: 38, arm: 0.6, dur: 4, tick: 0.6, dmg: Math.max(1, Math.round(p.st.maxHp * 0.03)), fire: true,
        school: 'fire', src: m, who: m.name, what: 'Burning Trail', kind: 'smoldering' });
    } else if (k === 'stormcalled' || k === 'frostbound') {
      if (lockedIn(m, t) || t !== p) continue;
      if (mustWait(m)) { T[k] = rand(0.5, 1.5); continue; }
      T[k] = AFFIXES[k].every;
      SFX.play('warn');
      if (k === 'stormcalled') {
        // three strikes, each where the hero then stands: keep moving until the last has fallen
        tellWarning(m, { t: k }, `${m.name} calls down the storm! Keep moving: each strike falls where you stand!`);
        for (let i = 0; i < 3; i++) setTimeout0(i * 0.7, () => {
          if (!m.alive || !p.alive) return;
          addHazard({ x: clamp(p.x, 24, WORLD_W - 24), y: footY(p), r: 45, arm: 1.0, burst: true, fall: true, dmg: Math.max(1, Math.round(p.st.maxHp * 0.08)),
            school: 'nature', color: '#80c0ff', src: m, who: m.name, what: 'Falling Lightning', kind: 'stormcalled' });
        });
        m.recoverT = Game.t + 3.0; // its token is held until the last strike has fallen
      } else {
        // three frost rings in a row about the hero, with room to stand between them
        tellWarning(m, { t: k }, `${m.name} calls frost rings! Step between them!`);
        for (const off of [-130, 0, 130]) addHazard({ x: clamp(p.x + off, 24, WORLD_W - 24), y: footY(p), r: 44, arm: 1.6, burst: true, dmg: Math.max(1, Math.round(p.st.maxHp * 0.1)),
          root: 1.5, school: 'frost', color: '#a0e0ff', src: m, who: m.name, what: 'Frost Ring', kind: 'frostbound' });
        m.recoverT = Game.t + 2.2;
      }
      return;
    } else if (k === 'warded') {
      if (m.hp / m.st.maxHp < 0.25 || m.wardT > 0 || hasFlag(m, 'immune')) continue;
      T[k] = AFFIXES[k].every; m.wardT = 0.8;
    } else if (k === 'packleader') {
      if (m.used.pack) continue;
      m.used.pack = 1; affixPack(m, t);
    }
  }
}

// ----------------------------------------------------------------- gleaming creatures
// A fresh creature of the open world may be the gleaming one of its kind (GLEAM, js/data/legend.js):
// one at a time on a map, and it keeps its place there until it is felled.
function gleamRoll(m, sc, force) {
  const name = GLEAM_NAMES[m.tpl.id];
  if (!name || sc.rift || sc.heroic || sc.trial || m.riftMob) return m;
  const ss = Game.screenState && Game.screenState[sc.id], kept = ss && ss.gleam && m.spawnIdx != null && ss.gleam[m.spawnIdx];
  if (!force && !kept && (Math.random() >= GLEAM.chance || Game.units.some((u) => u.gleam && u.alive))) return m;
  m.gleam = true; m.kindName = m.name; m.name = name;
  // from level 6 it carries an affix (the same one each time this spawn's gleam comes back), and is
  // a little less of a wall for it
  if (m.level >= GLEAM.affixLvl) giveAffixes(m, rollAffixes(m, 1, makeRng('gleam-' + sc.id + '-' + m.spawnIdx)));
  m.st.maxHp = Math.round(m.st.maxHp * (m.affixes ? GLEAM.affixHp : GLEAM.hp)); m.hp = m.st.maxHp;
  m.st.hitMin = Math.max(1, Math.round(m.st.hitMin * GLEAM.dmg)); m.st.hitMax = Math.max(2, Math.round(m.st.hitMax * GLEAM.dmg));
  m.size *= GLEAM.size; m.w *= GLEAM.size; m.h *= GLEAM.size; if (m.dh) m.dh *= GLEAM.size;
  if (ss && m.spawnIdx != null) (ss.gleam || (ss.gleam = {}))[m.spawnIdx] = 1;
  return m;
}
function gleamAnnounce(m) {
  setTimeout0(0.6, () => { if (!m.alive) return; UI.toast(`✦ ${m.name}, a gleaming ${m.kindName}, is here!`, 'gleam'); UI.log(`✦ A gleaming creature: <b>${escapeHTML(m.name)}</b>, the ${escapeHTML(m.kindName)}.`, 'loot', true); SFX.play('levelup'); });
}
// Felled: written in the Chronicle, and it leaves a rare piece (now and then an epic one) and a fat purse.
function gleamKill(p, m) {
  const C = Chron.get(), id = m.tpl.id, first = !C.gleam[id], ss = Game.screenState[Game.screen.id];
  C.gleam[id] = (C.gleam[id] || 0) + 1; Chron.dirty = true;
  if (ss && ss.gleam) delete ss.gleam[m.spawnIdx];
  const L = m.level;
  dropAt(m, { item: genEquip({ ilvl: L + 1, req: Math.min(LEVEL_CAP, L), q: Math.random() < GLEAM.epic ? 4 : 3, cls: p.cls, build: heroBuild(p) }) });
  p.ch.lootDry = 0; // a rare find: the dry spell is over
  dropAt(m, { money: Math.round(randi(L * 3 + 2, L * 7 + 6) * 6) });
  UI.toast(`✦ ${m.name} has been felled!${first ? ' A new gleam for the bestiary.' : ''}`, 'gleam'); shake(5);
}

// The slot of a class-set piece the hero still lacks: one with no piece of the set worn, in the bags
// or in the shared bank (with all five owned, any of them).
function setPieceSlot(p) {
  const own = [...Object.values(p.equip || {}), ...(p.bags || []), ...(typeof Bank !== 'undefined' ? Bank.load() : [])];
  const miss = SET_SLOTS.filter((s) => !own.some((it) => it && it.set === p.cls && it.slot === s));
  return pick(miss.length ? miss : SET_SLOTS);
}

// The cache an echo leaves behind.
function riftOpenCache(p, o) {
  const R = Game.rift;
  if (!R || R.looted) return;
  R.looted = true; o.open = true;
  const C = Chron.get(), tier = R.tier, first = tier > (p.riftTier || 0), secs = (R.wonT != null ? R.wonT : Game.t) - R.t0;
  const at = { x: o.x, y: GROUND, h: 70, cache: true }; // a cache sprays its loot (see dropAt)
  giveShards(p, riftShards(tier) * (first ? 2 : 1));
  dropAt(at, { money: Math.round((30000 + 8000 * tier) * fortuneK(p)) });
  const leg = Math.random() < RIFT_CACHE.legendary(tier);
  const ilvl = 31 + (tier >= 5 ? 1 : 0);
  dropAt(at, { item: genEquip({ ilvl, q: leg ? 5 : 4, cls: p.cls, req: LEVEL_CAP, prefix: leg ? undefined : 'Riftworn', build: heroBuild(p), notUq: leg ? ownedUniques(p, ilvl) : undefined }) });
  if (Math.random() < RIFT_CACHE.set(tier)) dropAt(at, { item: makeSetPiece(p.cls, setPieceSlot(p)) });
  for (let i = 0; i < 1 + Math.floor(tier / 4); i++) dropAt(at, { item: makeGem(pick(Object.keys(GEM_CUTS)), 8, 1) });
  anglerRift(p, tier, at);
  // the clock against par: a medal, and silver or gold opens two or three tiers at once
  const before = riftUnlocked(p), medal = riftMedal(secs);
  p.riftTier = Math.max(p.riftTier || 0, tier);
  C.riftBest = Math.max(C.riftBest || 0, tier);
  p.ch.riftOpen = Math.max(p.ch.riftOpen || 0, Math.min(RIFT.maxTier, tier + Math.max(1, medal)));
  const bt = C.riftTimes[tier], best = !bt || secs < bt.t;
  if (best) C.riftTimes[tier] = { t: Math.round(secs * 10) / 10, cls: p.cls, name: p.name };
  if (medal > (C.riftMedal[tier] || 0)) C.riftMedal[tier] = medal;
  Chron.bump('rift');
  if (tier >= 3 && secs < 300) Chron.bump('riftFast');
  // attempts to empower worn gear, kept until used, each with the odds of the tier that left it
  const E = p.ch.emp || (p.ch.emp = { by: {} }), by = empowerBy(p);
  by[tier] = (by[tier] || 0) + EMPOWER.base + (R.empowered ? 1 : 0); E.last = tier;
  delete p.ch.riftPaid; // the stoking fee has paid for its run
  Chron.save();
  SFX.play('levelup'); spawnFx('quest', o.x, GROUND, {}); shake(6);
  const open = riftUnlocked(p);
  UI.toast(`Rift tier ${tier} cleared in ${fmtClock(secs)}${medal ? ' · ' + RIFT_MEDALS[medal] : ''}${open > before ? ` · tier ${open} open` : ''}`, 'epic');
  if (best && bt) UI.log(`A new best for tier ${tier}: ${fmtClock(secs)} (was ${fmtClock(bt.t)}).`, 'quest');
  if (medal >= 2 && open > tier + 1) UI.log(`Inside ${medal === 3 ? 'half' : 'three quarters'} of par: the Rift opens to tier ${open} (a tier passed over gives no first-clear bonus).`, 'quest');
  Game.objects.push({ t: 'door', key: 'out', t0: 0, x: 140, to: 'sr0', tx: 560, label: 'Return to the Terrace', kind: 'rift' });
  Game.save();
  // a moment for the cache's spray, then the empowerment window (the cache can be opened again for it)
  Game.timers.push({ at: Game.t + 1.4, fn: () => { if (Game.player === p && p.alive && empowerLeft(p)) UI.openEmpower && UI.openEmpower(); } });
}

// ----------------------------------------------------------------- empowerment (EMPOWER, js/data/legend.js)
// A hero's attempts, by the tier of the cache that left them: ch.emp = { by: { tier: n }, last }. Each
// keeps its own tier's odds (a low-tier run for a medal does not spoil attempts from the top, nor a
// top clear turn a pile of easy ones into sure things), and the best are rolled first. A save made
// before attempts were kept by tier ({ n, tier }) reads as n attempts of that tier.
function empowerBy(p) {
  const E = p && p.ch && p.ch.emp;
  if (!E) return null;
  if (!E.by) { E.by = {}; if (E.n > 0) E.by[E.tier || 1] = E.n; E.last = E.tier || 1; delete E.n; delete E.tier; }
  return E.by;
}
function empowerLeft(p) { const by = empowerBy(p); let n = 0; if (by) for (const t in by) if (by[t] > 0) n += by[t]; return n; }
// The tier the next attempt rolls at: the highest one held (with none, the latest cache's).
function empowerTier(p) {
  const by = empowerBy(p); let best = 0;
  if (by) for (const t in by) if (by[t] > 0 && +t > best) best = +t;
  return best || (p.ch.emp && p.ch.emp.last) || 1;
}
// One attempt on the piece worn in slot s. Returns 'up', 'miss' or null (no attempt was spent).
function empowerTry(p, s, roll) {
  const it = p.equip[s];
  if (!it || !empowerLeft(p)) return null;
  const r = it.emp || 0;
  if (r >= EMPOWER.max) { UI.error('That piece is fully empowered'); return null; }
  const t = empowerTier(p), by = p.ch.emp.by;
  if (--by[t] <= 0) delete by[t];
  const ok = (roll == null ? Math.random() : roll) < empowerChance(r + 1, t);
  if (ok) {
    empowerItem(it, r + 1);
    recalcPlayer(p, true);
    if (p.x != null) spawnFx('glow', p.x, p.y, { color: '#c0a0ff' });
    SFX.play('levelup'); if (typeof haptic === 'function') haptic('confirm');
    UI.log(`${it.name} is empowered to rank ${r + 1} (+${Math.round((r + 1) * EMPOWER.step * 100)}%).`, 'loot');
  } else {
    SFX.play('click');
    UI.log(`The echo slips away: ${it.name} stays at rank ${r}.`, 'sys');
  }
  UI.dirty(); Game.save();
  return ok ? 'up' : 'miss';
}
// The Riftwarden's service: an empowered piece in the bags hands its ranks to a worn piece of the
// same kind that has none, for EMPOWER.moveCost shards (the old piece goes back to what it was).
function empowerCarries(p) {
  const out = [];
  (p.bags || []).forEach((it, i) => {
    if (!it || it.kind !== 'equip' || !(it.emp > 0)) return;
    for (const s of EQUIP_SLOTS) { const w = p.equip[s]; if (w && w.slot === it.slot && !(w.emp > 0)) out.push({ bag: i, s, from: it, to: w }); }
  });
  return out;
}
function empowerCarry(p, c) {
  if (!c || p.bags[c.bag] !== c.from || p.equip[c.s] !== c.to || !(c.from.emp > 0) || c.to.emp > 0) return false;
  if ((p.shards || 0) < EMPOWER.moveCost) { UI.error('Not enough Rift Shards'); return false; }
  const n = c.from.emp;
  p.shards -= EMPOWER.moveCost;
  empowerItem(c.from, 0);
  empowerItem(c.to, n);
  recalcPlayer(p, true);
  SFX.play('levelup'); if (p.x != null) spawnFx('glow', p.x, p.y, { color: '#c0a0ff' });
  UI.log(`Ysolde carries rank ${n} from ${c.from.name} to ${c.to.name}.`, 'loot');
  UI.dirty(); Game.save();
  return true;
}
function fmtClock(s) { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`; }
// The second line of the zone banner where the land's level range would mislead.
function legendBannerSub() {
  const sc = Game.screen;
  if (sc.rift && Game.rift) return `Tier ${Game.rift.tier}`;
  if (sc.heroic) return 'Heroic · Level 30';
  if (sc.trial && TRIALS[sc.trial]) return `Par ${fmtClock(TRIALS[sc.trial].par).replace(/\.0$/, '')}`;
  return '';
}

// ----------------------------------------------------------------- hazards
// Things on the floor that hurt the hero: Rift fire, a volatile corpse about to burst, a boss's rain.
// h: { x, y, r, arm, dmg, burst | dur + tick, school?, color?, root? (seconds frozen on a hit),
// fall? (something drops from above as it arms), src? (a creature: its rings fade when it falls),
// who?, what?, kind? (named in the hero's hurt log) }.
function addHazard(h) { (Game.hazards = Game.hazards || []).push(Object.assign({ t: 0, tickT: 0 }, h)); }
function hazardHits(h, p) { return p.alive && Math.abs(p.x - h.x) <= h.r && Math.abs(footY(p) - h.y) < 44 && !(p.air && p.y < h.y - 46); }
function hazardHurt(h, p, dot) {
  dealDamage(null, p, h.dmg, h.school || (h.burst ? 'shadow' : 'fire'), { dot, who: h.who || 'The Rift', what: h.what || (h.burst ? 'Volatile Burst' : 'Rift Fire'), kind: h.kind || 'hazard' });
  // the root is its maker's (h.src), so that creature holds its other big moves while it lasts (lockedIn)
  if (h.root && p.alive) addAura(p, { id: 'root', name: 'Frozen', dur: h.root, flags: { root: 1 }, debuff: 1, icon: ['frost', '#a0e0ff', '#103050'] }, h.src || null);
}
function updateHazards(dt) {
  const p = Game.player, hs = Game.hazards;
  if (!hs || !hs.length) return;
  for (let i = hs.length - 1; i >= 0; i--) {
    const h = hs[i];
    if (h.src && !h.src.alive) { hs.splice(i, 1); continue; } // nothing of a fallen boss's lingers to finish the hero
    if (h.u) { h.x = h.u.x; h.y = h.u.air ? floorBelow(h.u.x, h.u.y) : footY(h.u); } // a corpse thrown by the killing blow carries its ring with it (off a ledge, to where it lands)
    h.t += dt;
    if (h.t < h.arm) continue;
    if (h.burst) {
      const col = h.color || '#b070ff';
      spawnFx('nova', h.x, h.y - 30, { color: col, r: h.r });
      burstParticles(h.x, h.y - 30, col, h.fall ? 12 : 22); shake(4); SFX.play('impact_' + (h.school || 'shadow'));
      if (hazardHits(h, p)) hazardHurt(h, p, false);
      hs.splice(i, 1);
      continue;
    }
    h.tickT += dt;
    if (h.tickT >= h.tick) { h.tickT -= h.tick; if (hazardHits(h, p)) hazardHurt(h, p, true); }
    if (h.t >= h.arm + h.dur) hs.splice(i, 1);
  }
}

// ----------------------------------------------------------------- rare creatures
function maybeRare(sc, force) {
  const z = Object.keys(RARES).find((k) => RARES[k].screen === sc.id);
  if (!z) return null;
  const r = RARES[z], T = Game.rareT || (Game.rareT = {});
  if (!force && Game.t < (T[z] || 0)) return null;
  // the first time is a sure thing: a hero should meet each of them once
  const sure = force || !Chron.get().kills[r.id];
  T[z] = Game.t + RARE.retry;
  if (!sure && Math.random() >= RARE.chance) return null;
  const p = Game.player;
  const x = p.x < WORLD_W / 2 ? rand(WORLD_W * 0.6, WORLD_W * 0.8) : rand(WORLD_W * 0.2, WORLD_W * 0.4);
  const m = giveAffixes(placeOnSpawn(makeMob(r.id, r.lvl, x, null), { plat: null }), r.affix ? [r.affix] : []);
  Game.units.push(m);
  setTimeout0(0.8, () => { UI.toast(`Rare: ${r.name} prowls here!`, 'rare'); SFX.play('aggro'); });
  return m;
}

// ----------------------------------------------------------------- climbing trials
function trialFinish(p) {
  const T = Game.trial, def = TRIALS[T.id], C = Chron.get();
  T.done = true; T.time = Game.t - T.t0;
  const best = C.best[T.id], record = !(best > 0) || T.time < best;
  if (record) { C.best[T.id] = Math.round(T.time * 10) / 10; Chron.save(); }
  Chron.dirty = true;
  const firsts = p.ch.trials || (p.ch.trials = {});
  SFX.play('levelup'); spawnFx('quest', p.x, p.y, {}); burstParticles(p.x, p.y - 40, '#ffe070', 26);
  UI.toast(`${def.name}: ${fmtClock(T.time)}${T.time <= def.par ? ' · under par!' : ''}${record && best > 0 ? ' · a new best' : ''}`, 'gold');
  if (!firsts[T.id]) {
    firsts[T.id] = 1;
    const money = 2000 + def.lvl * def.lvl * 60;
    p.money += money;
    UI.log(`Trial reward: ${fmtMoney(money)}.`, 'money');
    giveReward(p, genEquip({ ilvl: def.lvl + 1, q: 3, cls: p.cls, req: Math.min(LEVEL_CAP, def.lvl), prefix: 'Summit', build: heroBuild(p) }));
    gainRep(p, def.zone, REP_GAIN.trial, 'trial');
  }
  UI.dirty(); Game.save();
}

// ----------------------------------------------------------------- hooks from the game
// Walking onto a map.
function legendEnter(sc) {
  Game.hazards = [];
  if (!sc.rift) {
    // a stoked run's fee (ch.riftPaid) is spent when its run is left or lost; with no run under way
    // (the hero stepped into the world: a reload or a closed app cut it short) it comes back
    const p = Game.player, paid = p && p.ch && p.ch.riftPaid;
    if (paid) {
      delete p.ch.riftPaid;
      if (!Game.rift) { p.money += paid; setTimeout0(1.5, () => UI.log(`Riftwarden Ysolde returns ${fmtMoney(paid)}, the fee of a stoked run cut short.`, 'money')); }
    }
    Game.rift = null;
  }
  Game.trial = sc.trial ? { id: sc.trial, t0: Game.t, done: false } : null;
  maybeRare(sc);
  const g = Game.units.find((u) => u.gleam && u.alive);
  if (g) gleamAnnounce(g);
}

// Any creature dying (credited or not).
function legendMobDeath(m) {
  const R = Game.rift;
  if (m.spawnIdx != null && (m.riftMob || m.tpl.respawn)) Game.screenState[Game.screen.id].dead[m.spawnIdx] = m.riftMob ? 1e12 : Game.t + m.tpl.respawn;
  if (m.tpl.world) Game.voidmawBack = Game.t + m.tpl.respawn;
  if (R && m.riftMob && R.mods.includes('volatile') && !m.echo) addHazard({ x: m.x, y: footY(m), u: m, r: 95, arm: 1.3, burst: true, dmg: Math.round(Game.player.st.maxHp * 0.16) }); // (it bursts where the body comes to rest)
}

// A kill the hero has credit for.
function legendKill(p, m) {
  const tpl = m.tpl, sc = Game.screen, at = m;
  chronKill(m);
  // renown: where it fell (an echo counts for the land it echoes)
  const zone = sc.rift ? sc.riftZone : sc.zone;
  const grey = xpLevelMult(m.level, p.level) <= 0 && !sc.rift && !sc.heroic;
  if (zone && !m.summoned && !m.swarm) {
    let amt = tpl.rare ? REP_GAIN.rare : m.gleam ? GLEAM.rep : m.rank === 'boss' ? REP_GAIN.boss : m.rank === 'elite' ? REP_GAIN.elite : grey ? REP_GAIN.grey : REP_GAIN.kill;
    // the town's own enemies are worth more to it than a wolf is
    const foe = tpl.foe && !tpl.rare && !m.gleam && m.rank !== 'boss' && repZone(zone);
    if (foe) amt = grey ? REP_GAIN.greyFoe : amt + REP_GAIN.foe;
    gainRep(p, zone, amt, tpl.rare || m.rank === 'boss');
  }
  if (m.gleam) gleamKill(p, m);
  if (m.champion) giveShards(p, CHAMPION.shards);
  if (tpl.rare) {
    (Game.rareT || (Game.rareT = {}))[tpl.rare] = Game.t + RARE.gap;
    const L = m.level;
    dropAt(at, { item: genEquip({ ilvl: L + 1, req: Math.min(LEVEL_CAP, L), q: Math.random() < 0.35 ? 4 : 3, cls: p.cls, prefix: tpl.lootPrefix, build: heroBuild(p) }) });
    p.ch.lootDry = 0;
    dropAt(at, { item: makeGem(pick(Object.keys(GEM_CUTS)), ZONE_TIER[tpl.rare], 1) });
    UI.toast(`${m.name} has been slain!`, 'epic'); shake(6);
  }
  if (tpl.world) {
    giveShards(p, 30);
    for (let i = 0; i < 2; i++) dropAt(at, { item: makeGem(pick(Object.keys(GEM_CUTS)), 8, 1) });
    const q = Math.random() < 0.25 ? 5 : 4;
    dropAt(at, { item: genEquip({ ilvl: 32, req: LEVEL_CAP, q, cls: p.cls, prefix: tpl.lootPrefix, build: heroBuild(p), notUq: q >= 5 ? ownedUniques(p, 32) : undefined }) });
    if (Math.random() < 0.5) dropAt(at, { item: makeSetPiece(p.cls, setPieceSlot(p)) });
  }
  if (sc.heroic) {
    if (tpl.id === 'malgrath') {
      Chron.bump('heroic');
      const fresh = !(p.ch.heroicUntil > Date.now()); // this hero's own twelve hours
      if (fresh) p.ch.heroicUntil = Date.now() + DAILY_HOURS * 3600e3;
      giveShards(p, fresh ? HEROIC.shardsBoss : 8);
      if (fresh) dropAt(at, { item: makeSetPiece(p.cls, setPieceSlot(p)) });
      else UI.log(`The Heroic Citadel yields its full spoils once every twelve hours: again in ${timeLeft(p.ch.heroicUntil)} for ${p.name}.`, 'sys');
    } else if (m.rank === 'boss') { giveShards(p, 10); if (Math.random() < 0.3) dropAt(at, { item: makeSetPiece(p.cls, setPieceSlot(p)) }); }
    else if (m.rank === 'elite' && !m.summoned) giveShards(p, HEROIC.shardsElite, true);
  }
  if (m.echo && Game.rift && !Game.rift.won) {
    Game.rift.won = true; Game.rift.wonT = Game.t; // the clock stops as the echo falls
    Game.objects.push({ t: 'cache', key: 'cache', t0: Game.t, x: clamp(m.x, 220, WORLD_W - 160) });
    UI.toast('The echo is broken. Open the Rift Cache!', 'gold');
  }
  anglerKill(p, m);
}

function legendQuest(p, q) {
  const z = questZoneOf(q);
  gainRep(p, z, q.daily ? REP_GAIN.bounty : REP_GAIN.quest, true);
  if (q.daily) Chron.bump('bounty');
  Chron.dirty = true;
}
function legendCraft(p, r, it) {
  Chron.bump('craft');
  if (it.kind === 'equip' && it.q >= 4) Chron.bump('craftEpic');
  if (it.kind === 'gem') Chron.bump('cut');
}

// Once a frame.
function updateLegend(dt) {
  const p = Game.player;
  if (!p) return;
  updateHazards(dt);
  const R = Game.rift;
  if (R && Game.screen.rift && !R.won && p.alive && R.mods.includes('molten')) {
    R.moltenT -= dt;
    if (R.moltenT <= 0) {
      R.moltenT = 5.5;
      if (riftSealed()) addHazard({ x: p.x, y: footY(p), r: 64, arm: 1.1, dur: 6, tick: 0.6, dmg: Math.max(1, Math.round(p.st.maxHp * 0.045)), fire: true });
    }
  }
  const T = Game.trial;
  if (T && !T.done && p.alive) {
    const o = Game.objects.find((x) => x.t === 'trophy');
    if (o && Math.abs(p.x - o.x) < 36 && !p.air && Math.abs(footY(p) - o.y) < 4) trialFinish(p);
  }
  if (Game.voidmawBack && Game.t >= Game.voidmawBack) {
    Game.voidmawBack = null;
    if (p.level >= 27) UI.toast("Voidmaw stirs again in the Star-Eater's Crater.", 'epic');
  }
  Chron.checkT -= dt;
  if (Chron.checkT <= 0) { Chron.checkT = Chron.dirty ? 1 : 4; if (!UI.wins.death) chronCheck(p); }
}

// A hero steps into the world: old kills join the tally, once.
function legendStart(p) {
  const C = Chron.get();
  if (!p.ch.chronSeed) {
    p.ch.chronSeed = 1; C.total += p.kills || 0;
    // and the creatures its finished quests had it slay are entered in the bestiary
    for (const qid of p.done) for (const o of (QUESTS[qid] && QUESTS[qid].obj) || []) if (o.t === 'kill') for (const m of [].concat(o.m)) if (MOBS[m]) C.kills[m] = Math.max(C.kills[m] || 0, o.n || 1);
    Chron.save();
  }
  Game.rift = null; Game.trial = null; Game.hazards = []; Game.rareT = {}; Game.voidmawBack = null;
  // Legend points spent beyond the ranks there are (a Chronicle cleared on its own) go back to be spent again
  if (p.ch.legend && legendSpent(p.ch) > C.lrank) { p.ch.legend = {}; recalcPlayer(p, true); }
  Game.heir = heirEarned(p.ch.id);
  Chron.dirty = true; Chron.checkT = 2.5;
}
