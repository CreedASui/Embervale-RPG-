// A bot plays the whole game headlessly with the real engine: it walks between
// screens, takes and hands in quests, fights, loots, gathers and equips upgrades,
// from level 1 until Malgrath falls. Proves every quest can be completed and
// reports the level reached in each zone.
// Run: node tools/autoplay.mjs [--race human] [--class warrior] [--quiet] [--check] [--shop] [--bands] [--boon]
// The end of a run prints a LOOT and ECONOMY ledger: drops by rank and quality, how many were
// upgrades when they fell, dry spells, rare-find gaps, gold by source and sink, and potions.
// --shop buys a mount at 10 and Swift Riding at 25; --bands fails a run whose ledger is out of band.
// --boon plays an alt with Heir's Boon (the player already has a level-30 hero): creatures give 40% more.
// --seed N (or SEED=N) makes the run repeatable: the same seed plays the same game (tools/load.mjs).
// Unseeded is the default, as CI runs it. The last line is the run as JSON, for tools/scorecard.mjs.
import { loadGame } from './load.mjs';
import { treeOf, specOf, NEAR, holdFirst } from './spec.mjs';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const RACE = arg('race', 'human'), CLS = arg('class', 'warrior');
const QUIET = args.includes('--quiet');
const MAX_HOURS = +arg('hours', 45);
// TALENTS=none plays without talents, 0/1/2 (or --tree n) a tree; otherwise the class's main tree
const TAL = process.env.TALENTS || arg('tree', 'main');
const SEED = arg('seed', process.env.SEED || '');

const G = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js'], { seed: SEED });
G.Input = { left: false, right: false, jumpPressed: false, dropPressed: false };
G.Store.get = (k, f) => f; G.Store.set = () => true;
const { Game, SCREENS, NPCS, QUESTS, MOBS, ZONES, ZONE_ORDER, CLASSES } = G;

// remember recent damage taken, to explain deaths
const recent = [];
const dealt = { pet: 0, me: 0 }; // damage on creatures: the pet's and the hero's own
const _deal = G.dealDamage;
G.dealDamage = function (src, tgt, amt, school, o) {
  const d = _deal(src, tgt, amt, school, o);
  if (src && tgt && tgt.kind === 'mob' && d > 0) dealt[src.kind === 'pet' ? 'pet' : 'me'] += d;
  if (tgt && tgt.kind === 'player' && d > 0) { recent.push({ t: Game.t, src: src ? src.name + ' L' + src.level : '?', d, school }); if (recent.length > 40) recent.shift(); }
  return d;
};
// ------------------------------------------------------------ loot and gold ledger
// One ledger for every drop and every coin: what fell (by rank and quality), whether it was an
// upgrade the moment it fell, how long the hero went without one, where the gold came from and
// where it went. Printed as LOOT and ECONOMY at the end.
const SHOP = args.includes('--shop'); // model a player's big purchases: a mount at 10, Swift Riding at 25
const LED = {};
const led = (k, v) => { if (v) LED[k] = (LED[k] || 0) + v; };
const POT = { drop: 0, quest: 0, drunk: 0, bought: 0 };
const LOOT = { drops: {}, n: {}, up: {}, bandN: {}, bandUp: {}, tl: 0, tlDead: 0, since: 0, rareGaps: [], quest: {}, perLvl: {}, eqGaps: [], lastEq: 0, lastEqL: 1, worst: '', uqDup: 0, setDup: 0 };
// the time since the last piece put on, and the levels the longest such stretch ran over
const eqGap = () => { const g = Game.t - LOOT.lastEq; if (g > Math.max(0, ...LOOT.eqGaps)) LOOT.worst = `L${LOOT.lastEqL}-${Game.player.level}`; LOOT.eqGaps.push(g); };
const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const rareFound = () => { LOOT.rareGaps.push(LOOT.since); LOOT.since = 0; };
// The purse on reaching each level, and the levels at which the big purchases could first be paid for:
// a mount from its level and Swift Riding from its own, each the moment the purse covers it after what
// is already set aside (with --shop, the levels they were bought at).
const ECO = { lvl: 0, purse: {}, mountL: 0, swiftL: 0, held: 0 };
function ecoLevel() {
  ECO.lvl = p.level; ECO.purse[p.level] = p.money;
}
function ecoAfford() {
  if (SHOP) {
    if (!ECO.mountL && G.ownMount('courser')) ECO.mountL = p.level;
    if (!ECO.swiftL && p.ch.swift) ECO.swiftL = p.level;
    return;
  }
  const c = G.MOUNTS.courser;
  if (!ECO.mountL && p.level >= c.lvl && p.money - ECO.held >= c.price) { ECO.mountL = p.level; ECO.held += c.price; }
  if (ECO.mountL && !ECO.swiftL && G.SWIFT && p.level >= G.SWIFT.lvl && p.money - ECO.held >= G.SWIFT.price) { ECO.swiftL = p.level; ECO.held += G.SWIFT.price; }
}
const _roll = G.rollLoot;
G.rollLoot = function (m, p) {
  const out = _roll(m, p);
  if (m.summoned || m.echo) return out; // their gear never reaches the ground
  let rare = false;
  for (const d of out) {
    const it = d.item;
    if (!it) continue;
    if (it.kind === 'potion') { POT.drop += it.count || 1; continue; }
    if (it.kind !== 'equip') continue;
    bump(LOOT.drops, m.rank + ':' + it.q);
    const up = !G.canEquip(p, it) && G.itemScore(p, it) > G.wornScore(p, it) + 0.01;
    const b = Math.floor((m.level - 1) / 4) * 4 + 1, band = `L${b}-${b + 3}`;
    bump(LOOT.n, it.q); bump(LOOT.bandN, band);
    if (up) { bump(LOOT.up, it.q); bump(LOOT.bandUp, band); }
    for (const k in it.fx || {}) if (k.startsWith('tl_')) { LOOT.tl++; if (!G.talentRank(p, k.slice(3))) LOOT.tlDead++; }
    if (it.q >= 3) rare = true;
  }
  // the kills between rare finds: ordinary creatures that still give experience (grey ones do not count)
  if (m.rank === 'normal' && !m.tpl.hoard && G.xpLevelMult(m.level, p.level) > 0) LOOT.since++;
  if (rare) rareFound();
  return out;
};
const _gleam = G.gleamKill;
G.gleamKill = function (p, m) { const r = _gleam(p, m); rareFound(); return r; };
const _collect = G.collectDrop;
G.collectDrop = function (p, d, silent) {
  const it = d.item, owned = it && it.kind === 'equip' ? [...Object.values(p.equip), ...p.bags].filter((o) => o && o.kind === 'equip') : [];
  const uqDup = !!(it && it.uq && owned.some((o) => o.uq === it.uq && o.ilvl >= it.ilvl));
  const setDup = !!(it && it.set && owned.some((o) => o.set === it.set && o.slot === it.slot));
  const ok = _collect(p, d, silent);
  if (ok && d.money) led('coin', d.money);
  if (ok && it) { if (uqDup) LOOT.uqDup++; if (setDup) LOOT.setDup++; }
  return ok;
};
const _complete = G.completeQuest;
G.completeQuest = function (p, qid, choice) {
  const q = QUESTS[qid], r = G.questRewards(p, q), m0 = p.money;
  const ok = _complete(p, qid, choice);
  if (ok) {
    led(q.daily ? 'bounty' : 'quest', p.money - m0);
    const it = r.items[choice];
    if (it) bump(LOOT.quest, it.q + (r.finer ? '+' : ''));
    for (const [, n] of r.potions) POT.quest += n;
  }
  return ok;
};
const _use = G.useItem;
G.useItem = function (p, i) {
  const it = p.bags[i], n = it && it.kind === 'potion' ? it.count : 0;
  const r = _use(p, i);
  if (n && (p.bags[i] !== it || it.count < n)) POT.drunk++;
  return r;
};
for (const k of ['equipItem', 'equipOffhand']) {
  const f = G[k];
  G[k] = function (p, i) {
    const it = p.bags[i], r = f(p, i);
    if (it && p.bags[i] !== it) { bump(LOOT.perLvl, p.level); eqGap(); LOOT.lastEq = Game.t; LOOT.lastEqL = p.level; }
    return r;
  };
}

const ch = G.newCharacter('Bot', RACE, CLS, '#ccc', '#333');
Game.start(ch);
if (args.includes('--boon')) Game.heir = true; // (legendStart finds no level-30 hero in a headless run)
const p = Game.player;
const dt = 1 / 30;
// PACE=1.5 tries a longer road: every level asks that many times the experience
if (process.env.PACE) { const k = +process.env.PACE, lp = G.levelPace; G.levelPace = (L) => lp(L) * k; }
const log = (...a) => { if (!QUIET) console.log(`[${fmtT(Game.t)} L${p.level}]`, ...a); };
function fmtT(t) { const m = Math.floor(t / 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`; }

// ------------------------------------------------------------ navigation
function links(id) {
  const s = SCREENS[id], out = [];
  if (s.left) out.push({ to: s.left, how: 'left' });
  if (s.right) out.push({ to: s.right, how: 'right' });
  for (const o of s.objects || []) if (o.t === 'door' && (!o.needs || p.done.has(o.needs))) out.push({ to: o.to, how: 'door', door: o });
  return out;
}
function route(from, to) {
  if (from === to) return [];
  const prev = { [from]: null }, q = [from];
  while (q.length) {
    const c = q.shift();
    for (const l of links(c)) if (!(l.to in prev)) { prev[l.to] = { from: c, l }; if (l.to === to) { const path = []; let k = to; while (prev[k]) { path.unshift(prev[k].l); k = prev[k].from; } return path; } q.push(l.to); }
  }
  return null;
}
function dist(a, b) { const r = route(a, b); return r ? r.length : 999; }
function stop() { G.Input.left = G.Input.right = G.Input.up = false; }
// (the ground's height: GROUND shares a const line, so loadGame does not expose it; footY of a unit on no ledge gives it)
const GROUND_Y = G.footY({});
function walkTo(x) { stop(); if (G.footY(p) < GROUND_Y - 10 && !p.air) G.Input.dropPressed = true; if (Math.abs(p.x - x) < 12) return true; if (x < p.x) G.Input.left = true; else G.Input.right = true; return false; }
// returns true when standing at (screen, x)
function goTo(screen, x) {
  if (Game.transition) { stop(); return false; }
  if (Game.screen.id === screen) return walkTo(x);
  const r = route(Game.screen.id, screen);
  if (!r) { log('no route to', screen); return false; }
  const step = r[0];
  if (step.how === 'left') { stop(); G.Input.left = true; }
  else if (step.how === 'right') { stop(); G.Input.right = true; }
  else if (walkTo(step.door.x)) Game.interact();
  return false;
}

// ------------------------------------------------------------ fighting
// How each talent tree is played and armed: tools/spec.mjs, shared with tools/fightsim.mjs.
const TREE = treeOf(G, CLS, TAL);
const spec = specOf(CLS, TREE);
const HEALS = ['p_heal', 'pr_mend', 's_heal'];
const BIG_HEALS = ['p_sunburst', 's_tide', 'd_grove']; // the healing trees' own spells
const DOTS = { w_rend: 'rend', h_venom: 'venom', pr_blight: 'blight', wl_curse: 'wither', d_moon: 'moonbeam' };
// The abilities a hero's talents improve are used first, the tree's own spell before all.
let favKey = '', fav = new Set();
function favored() {
  const key = Object.entries(p.talents || {}).map(([k, v]) => k + v).join();
  if (key === favKey) return fav;
  favKey = key; fav = new Set();
  for (const id in p.talents || {}) {
    const t = G.TALENT_BY_ID[id];
    if (!t || !(p.talents[id] > 0)) continue;
    for (const k in t.fx || {}) { const m = /^(?:dmg|crit|cast|cd|cost|dur)_(.+)$/.exec(k); if (m && G.ABIL[m[1]]) fav.add(m[1]); }
  }
  return fav;
}
// An aura that makes this ability's next cast instant (Squall Line, Static Build-up, Kindled
// Faith...), and what the cast costs with it.
const instant = (a) => (a.cast ? G.instantAura(p, a) : null);
const costOf = (a) => { const i = instant(a); return i && i.free ? 0 : G.playerCost(p, a); };
function useAbilities(m) {
  const f = favored(), hp = p.hp / p.st.maxHp, near = G.inMelee(p, m), foes = attackers().length;
  // a cast an aura has just made instant goes first, then the tree's spell, then what the talents improve
  const rank = (a) => { const i = instant(a); return i && i.instant !== '*' ? 3 : a.talent ? 2 : f.has(a.id) ? 1 : 0; };
  // (a pack at hand is frozen or stunned first: spec.mjs holdFirst)
  const abil = holdFirst(G, p, CLASSES[p.cls].abilities.filter((a) => a.lvl <= p.level && G.knowsAbility(p, a)).sort((a, b) => rank(b) - rank(a) || b.lvl - a.lvl));
  // the Wildwarden's Elderbark tree fights in its form; the other trees take it only against the strong
  if (p.cls === 'druid' && G.knowsAbility(p, G.ABIL.d_bear)) {
    const want = spec.style === 'bear' || (spec.style !== 'caster' && m.rank !== 'normal');
    if (want && !p.form && near && !p.cast && p.res >= G.playerCost(p, G.ABIL.d_bear)) return G.useAbility(p, G.ABIL.d_bear);
    if (p.form === 'bear') { if (G.knowsAbility(p, G.ABIL.d_maul) && !(p.cds.d_maul > 0) && near && p.res >= G.playerCost(p, G.ABIL.d_maul)) G.useAbility(p, G.ABIL.d_maul); return; }
  }
  for (const a of abil) {
    if ((p.cds[a.id] || 0) > 0 || p.cast) continue;
    if (costOf(a) > p.res) continue;
    if (['h_wolf', 'wl_imp', 'm_blink', 'd_bear'].includes(a.id)) continue;
    // Smoke Veil in a fight is the Shadow tree's Vanishing Act
    if (a.id === 'r_shroud' && !(G.tal(p, 'ambush') && Game.t >= (p.vanishReady || 0) && m.hp / m.st.maxHp > 0.3)) continue;
    if (HEALS.includes(a.id) && hp > (instant(a) ? 0.7 : f.has(a.id) ? 0.6 : 0.45)) continue; // an instant Mend is taken sooner
    if (BIG_HEALS.includes(a.id) && hp > 0.7) continue;
    if (a.id === 'd_bloom' && (hp > 0.7 || p.auras.some((x) => x.id === 'bloom'))) continue;
    if (a.id === 'pr_ward' && p.auras.some((x) => x.id === 'pw_ward')) continue;
    if (a.id === 's_static' && p.auras.some((x) => x.id === 'static')) continue;
    if (DOTS[a.id] && m.auras.some((x) => x.src === p && x.id === DOTS[a.id])) continue;
    if (a.id === 'w_finish' && m.hp / m.st.maxHp > (G.tal(p, 'exec') ? 0.35 : 0.25)) continue;
    if (a.finisher && a.id !== 'r_knee' && p.cp < 3) continue;
    // crowd control is kept for a tight spot: a stun, a fear or a snare when hurt or outnumbered
    // with Pinned Prey the shuriken also opens a sure critical Gouging Strike: thrown on one or two points
    if (a.id === 'r_knee' && !(p.cp >= 1 && (hp < 0.5 || (G.tal(p, 'pinned') > 0 && p.cp <= 2)))) continue;
    if (a.id === 'wl_dread' && !(hp < 0.5 || foes > 1)) continue;
    if (a.id === 'pr_terrify' && !(hp < 0.5 || foes > 1)) continue;
    if (a.id === 'd_vines' && near) continue;
    if (['w_iron', 'p_ward', 'r_blur'].includes(a.id) && hp > 0.4) continue;
    if (a.id === 'w_charge' && Math.abs(p.x - m.x) < 80) continue;
    if (a.id === 's_totem' && Game.units.some((u) => u.kind === 'totem')) continue;
    if (NEAR.includes(a.id) && !near) continue;
    // a melee tree keeps swinging: no long casts with the foe at hand (a cast stops the weapon; one an
    // aura has made instant does not), once it knows an instant strike to swing between (before that,
    // its bolt is all it has)
    if (spec.style === 'melee' && a.cast && !instant(a) && near && !HEALS.includes(a.id) && abil.some((b) => !b.cast && b.range === 'melee')) continue;
    const before = p.res, gcd = p.gcd;
    G.useAbility(p, a);
    if (p.cast || p.res !== before || p.cds[a.id] > 0 || p.gcd > gcd) break; // a free instant spends only the global cooldown
  }
}
// Close in on a creature, climbing the ropes to its ledge or dropping to its level like a player.
function approach(m) {
  const my = G.footY(p), ty = G.footY(m), toward = () => { if (m.x > p.x) G.Input.right = true; else G.Input.left = true; };
  // a flier that is after the hero glides to its height; one that idles over a ledge is climbed to
  if ((m.fly && m.state === 'chase') || p.air || Math.abs(my - ty) < 40) return toward();
  // one already coming for the hero (up a rope, or down off its ledge) is waited for, as a player would:
  // setting off toward it as well only passes it on the way (one that shoots keeps to its ledge)
  if (m.climb || (m.state === 'chase' && !m.tpl.ranged && G.mobTarget(m) === p)) return;
  if (ty > my) { G.Input.dropPressed = true; return; }
  // the rope that leads up there (one after another: onto a ledge, then up the rope standing on it)
  const r = G.ropeRoute(p.x, my, m.x, ty);
  if (!r) { if (my < GROUND_Y - 10) G.Input.dropPressed = true; else toward(); return; }
  if (Math.abs(r.x - p.x) < 10) G.Input.up = true; // at its foot: Up takes hold
  else if (r.x > p.x) G.Input.right = true; else G.Input.left = true;
}
// A boss's signature moves, met as a player meets them: jump a shockwave about to arrive, run in under
// an eye, go round behind a sweep, step out of a ring about to burst. True when it is moving.
function sigDodge() {
  const go = (dir) => { stop(); if (dir < 0) G.Input.left = true; else G.Input.right = true; return true; };
  for (const w of Game.waves || []) if (!p.air && Math.abs(w.x - p.x) < 60 && (p.x - w.x) * w.dir > -4 && G.levelWith(p, w.y)) G.Input.jumpPressed = true;
  for (const u of Game.units) {
    if (u.kind !== 'mob' || !u.alive) continue;
    if (u.cast && u.cast.kind === 'eye' && Math.abs(u.x - p.x) > 80) return go(u.x - p.x);
    if (u.tele && u.tele.shape === 'rect' && (p.x - u.tele.x) * u.tele.dir > -36) return go(-u.tele.dir);
  }
  const W = Game.screen.w || G.VW;
  for (const h of Game.hazards || []) if (h.burst && h.t < h.arm && Math.abs(p.x - h.x) < h.r + 10) {
    const d = p.x < h.x ? -1 : 1;
    return go(p.x + d * 80 < 30 || p.x + d * 80 > W - 30 ? -d : d);
  }
  // and off a burning trail (a Cinderstep creature's) once it has caught
  for (const h of Game.hazards || []) if (!h.burst && h.t > h.arm - 0.2 && Math.abs(p.x - h.x) < h.r + 6 && Math.abs(G.footY(p) - h.y) < 44) {
    const d = p.x < h.x ? -1 : 1;
    return go(p.x + d * 60 < 30 || p.x + d * 60 > W - 30 ? -d : d);
  }
  return false;
}
function fight(m) {
  G.setTarget(p, m);
  // halfway up a rope: on to the top first, as a player would
  if (p.climb) { stop(); G.Input.up = true; return; }
  // dodge like a player
  if (sigDodge()) return;
  for (const u of Game.units) {
    if (u.kind !== 'mob' || !u.alive) continue;
    if (u.tele && !u.tele.shape && u.tele.t < 0.4 && !p.air) G.Input.jumpPressed = true;
    // a charge about to land with the hero in its lane is jumped (a bash is taken)
    const c = u.cast;
    if (c && c.kind === 'charge' && c.total - c.el < 0.35 && !p.air && p.x >= Math.min(c.x0, c.x1) - 30 && p.x <= Math.max(c.x0, c.x1) + 30) G.Input.jumpPressed = true;
    if (u.cast && u.cast.kind === 'nova' && Math.abs(u.x - p.x) < u.cast.ab.r + 20) { stop(); if (u.x > p.x && p.x > 30) G.Input.left = true; else G.Input.right = true; return; }
  }
  if (p.hp / p.st.maxHp < 0.35 && p.potionCd <= 0) G.usePotion(p, 'hp');
  if (p.resType === 'mana' && p.res / p.st.maxRes < 0.15 && p.potionCd <= 0) G.usePotion(p, 'mp');
  const auto = G.autoAttackInfo(p);
  stop();
  // a caster tree of a class that swings a weapon holds back and lets the foe come
  // (with the mana gone it walks in and swings its weapon, as a player would)
  const reach = auto.ranged ? auto.range * 0.75 : spec.style === 'caster' && !p.form && p.res / p.st.maxRes > 0.2 ? 290 : 0;
  if (!p.cast) {
    if (reach ? Math.abs(m.x - p.x) > reach : !G.inMelee(p, m)) approach(m);
  }
  // a rogue opens from the Smoke Veil: the Gouging Strike out of it hits twice as hard
  if (p.cls === 'rogue' && G.knowsAbility(p, G.ABIL.r_shroud)) {
    if (G.hasFlag(p, 'stealth')) { if (G.inMelee(p, m)) G.useAbility(p, G.ABIL.r_gouge); return; }
    if (!G.inCombat(p) && m.state !== 'chase' && !(p.cds.r_shroud > 0) && Math.abs(m.x - p.x) > 90 && Math.abs(m.x - p.x) < 420) { G.useAbility(p, G.ABIL.r_shroud); return; }
  }
  if (!p.autoAttack) G.startAttack(p);
  if (!G.Input.left && !G.Input.right) useAbilities(m);
}
// a pet master lets the pet carry the fight (the first talent of the pet trees)
function petMaster() { return G.tal(p, 'lead') > 0; }
// the share of the mana bar the bot sits down below, and the share it rests up to: a pet master's pet
// does the work, a hero whose weapon blows restore mana (CLASSES.swingMana) earns it back in the fight,
// and a hunter's bow shoots on with the mana gone (its shots are a burst on top, not the fight)
function manaRest() { return petMaster() ? [0.2, 0.5] : CLASSES[p.cls].swingMana || p.cls === 'hunter' ? [0.3, 0.7] : [0.45, 0.85]; }
function petHurt(below) { return petMaster() && p.pet && p.pet.alive && p.pet.hp / p.pet.st.maxHp < below; }
function attackers() { return Game.units.filter((u) => u.kind === 'mob' && u.alive && u.state === 'chase'); }

// ------------------------------------------------------------ gear & bags
// Does a piece suit the way the hero's tree arms itself? A two-hander tree passes one-handers and
// shields by once it holds a two-hander (until then a better one-hander is still a better weapon),
// a shield or dual-wield tree passes two-handers by, a dual-wield tree shields too.
function suits(it) {
  if (!spec.hands || !it) return true;
  if (it.slot === 'weapon') return spec.hands === '2h' ? G.isTwoHand(it) || !G.isTwoHand(p.equip.weapon) : !G.isTwoHand(it);
  if (it.slot === 'offhand') return spec.hands === 'shield';
  return true;
}
function tidyBags() {
  for (let i = 0; i < p.bags.length; i++) if (p.bags[i] && p.bags[i].kind === 'bag') G.equipBag(p, i);
  // twice over: a one-hander taken up in place of a staff frees the hand for an orb passed by earlier
  // (a weapon the tree does not fight with is swapped out at once, and so is a two-hander tree's
  // one-hander when its first two-hander turns up)
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < p.bags.length; i++) {
    const it = p.bags[i];
    const swap = it && it.slot === 'weapon' && (!suits(p.equip.weapon) || (spec.hands === '2h' && G.isTwoHand(it) && !G.isTwoHand(p.equip.weapon)));
    if (it && it.kind === 'equip' && !G.canEquip(p, it) && suits(it) && (G.itemScore(p, it) > G.wornScore(p, it) + 0.01 || swap)) { G.equipItem(p, i); stats.upgrades++; }
  }
  // who can wield two weapons keeps the best spare one-hander in the off hand, if it beats what is there
  if (G.CLASSES[p.cls].dualOff && spec.hands !== 'shield' && spec.hands !== '2h') for (let i = 0; i < p.bags.length; i++) {
    const it = p.bags[i], cur = p.equip.offhand, blade = spec.hands === 'dual' && !(cur && cur.slot === 'weapon'); // a dual-wielding tree takes any blade over a shield
    if (it && !G.canOffhandWeapon(p, it) && (blade || G.offhandScore(p, it) > G.offhandScore(p, cur) + 0.01)) { G.equipOffhand(p, i); stats.upgrades++; }
  }
  if (G.freeSlots(p) < 3) for (let i = 0; i < p.bags.length; i++) { const it = p.bags[i]; if (it && (it.kind === 'junk' || it.kind === 'equip' || it.kind === 'mat' || it.kind === 'bag')) { const v = G.itemPrice(it) * (it.count || 1); p.money += v; led('sell_' + it.kind + (it.kind === 'equip' ? it.q : ''), v); p.bags[i] = null; } }
}

// ------------------------------------------------------------ quest planning
function npcSpot(id) { return { screen: NPCS[id].screen, x: NPCS[id].x - 30 }; }
function mobScreens(mobId) {
  return Object.keys(SCREENS).filter((s) => (SCREENS[s].spawns || []).some(([m]) => m === mobId)).sort((a, b) => dist(Game.screen.id, a) - dist(Game.screen.id, b));
}
function gatherScreen(g) { return Object.keys(SCREENS).filter((s) => (SCREENS[s].objects || []).some((o) => o.t === 'gather' && o.g === g)).sort((a, b) => dist(Game.screen.id, a) - dist(Game.screen.id, b))[0]; }
// the order a player takes the lands in: Starscar Dunes, the airship ride off Skyhaven's dock, before Starfall's own roads
const ROUTE = ZONE_ORDER.filter((z) => z !== 'starscar');
if (ZONE_ORDER.includes('starscar')) ROUTE.splice(ROUTE.indexOf('starfall'), 0, 'starscar');
function zoneIdx(q) { return ROUTE.indexOf(SCREENS[NPCS[q.giver].screen].zone); }
// A player grinds until the hero's level matches what a quest asks to fight. The level of a place:
// the lowest level of the creatures hunted there (or, for a gathering, of all that stand around it).
function spawnLvl(screen, mobs) {
  let lo = 0;
  for (const [m, , [a]] of SCREENS[screen].spawns || []) if (!mobs || mobs.includes(m)) lo = lo ? Math.min(lo, a) : a;
  return lo;
}
const zoneOpen = (q) => ZONES[SCREENS[NPCS[q.giver].screen].zone].lvl[0] <= p.level;
// a quest the hero keeps dying on (a boss, mostly, or a road to its giver through creatures above
// the hero's level) waits for the next level, or half an hour at the last one
const tooHard = new Map(), diedOn = {};
const setAside = (q) => { const h = tooHard.get(q.id); return !!h && p.level <= h.lvl && Game.t - h.t < 1800; };

let reached = 0;
const stood = new Set();
function plan() {
  const qs = Object.values(QUESTS);
  // 1. hand in completed quests
  const ready = qs.filter((q) => G.questStatus(p, q) === 'complete' && !setAside(q)).sort((a, b) => dist(Game.screen.id, NPCS[G.questFinisher(a)].screen) - dist(Game.screen.id, NPCS[G.questFinisher(b)].screen));
  if (ready.length) return { kind: 'turnin', q: ready[0] };
  // 2. pick up quests (earliest zone first, nearest giver)
  // quests of every zone reached so far (not only the one stood in: a side country like Thunderfern
  // lies off an earlier zone's road, and the plan must not change with each step across a border)
  reached = Math.max(reached, ROUTE.indexOf(Game.screen.zone)); stood.add(Game.screen.zone);
  // (a bounty only from a town of a zone already stood in: not a march across the map, at level 2, to the other people's home)
  const avail = qs.filter((q) => G.questStatus(p, q) === 'available' && q.lvl >= p.level - 3 && zoneOpen(q) && zoneIdx(q) <= Math.max(reached, 2) && (!q.daily || stood.has(SCREENS[NPCS[q.giver].screen].zone)) && !setAside(q)).sort((a, b) => zoneIdx(a) - zoneIdx(b) || dist(Game.screen.id, NPCS[a.giver].screen) - dist(Game.screen.id, NPCS[b.giver].screen));
  if (avail.length) return { kind: 'accept', q: avail[0] };
  // 3. work on active objectives, nearest first
  const tasks = [];
  for (const qid in p.quests) {
    const q = QUESTS[qid], st = p.quests[qid];
    (q.obj || []).forEach((o, i) => {
      if (st.prog[i] >= o.n) return;
      if (o.t === 'gather') tasks.push({ kind: 'gather', q, o, screen: gatherScreen(o.g) });
      else { const mobs = o.t === 'kill' ? [].concat(o.m) : o.from; const ss = mobScreens(mobs[0]); const s = ss.find((x) => spawnLvl(x, mobs) <= p.level) || ss[0]; tasks.push({ kind: 'hunt', q, o, mobs, screen: s }); }
    });
  }
  const all = tasks.length;
  for (let i = tasks.length - 1; i >= 0; i--) { const t = tasks[i]; if (setAside(t.q) || spawnLvl(t.screen, t.kind === 'hunt' ? t.mobs : null) > p.level) tasks.splice(i, 1); }
  let waiting = all > tasks.length || qs.some((q) => setAside(q) && G.questStatus(p, q) !== 'done');
  tasks.sort((a, b) => dist(Game.screen.id, a.screen) - dist(Game.screen.id, b.screen));
  // keep to the objective in hand while it stands: two equally near ones would otherwise swap at every map border
  const same = task && task.o && tasks.find((t) => t.q === task.q && t.o === task.o);
  if (same) return same;
  if (tasks.length) return tasks[0];
  // 4. nothing in hand: take up the quests outgrown while busy in a side country (the road on may
  // hang on them) before falling back on grinding
  const open = qs.filter((q) => G.questStatus(p, q) === 'available' && !q.daily && !setAside(q)).sort((a, b) => zoneIdx(a) - zoneIdx(b) || dist(Game.screen.id, NPCS[a.giver].screen) - dist(Game.screen.id, NPCS[b.giver].screen));
  const old = open.find((q) => q.lvl < p.level - 3);
  if (old) return { kind: 'accept', q: old };
  // 5. nothing left: grind near the next quest's level; with no such quest, any that is still open
  const low = qs.filter((q) => G.questStatus(p, q) === 'low').sort((a, b) => a.lvl - b.lvl)[0];
  // (quests of a zone above the hero's level wait as well: the hero grinds until it matches)
  const far = open.filter((q) => !zoneOpen(q));
  if (far.length) waiting = true;
  if (!low && !waiting) return open.length ? { kind: 'accept', q: open[0] } : null;
  let best = null;
  for (const [sid, s] of Object.entries(SCREENS)) for (const [m, , [a, b]] of s.spawns || []) {
    if (MOBS[m].rank || b > p.level + 1 || b < p.level - 3) continue;
    const score = b * 10 - dist(Game.screen.id, sid);
    if (!best || score > best.score) best = { score, screen: sid, mob: m };
  }
  if (!best) for (const [sid, s] of Object.entries(SCREENS)) for (const [m, , [a, b]] of s.spawns || []) {
    if (MOBS[m].rank || a > p.level) continue;
    const score = b * 10 - dist(Game.screen.id, sid);
    if (!best || score > best.score) best = { score, screen: sid, mob: m };
  }
  return best ? { kind: 'grind', mobs: [best.mob], screen: best.screen } : null;
}

// ------------------------------------------------------------ main loop
const stats = { deaths: 0, upgrades: 0, grindKills: 0, zones: {}, stuck: 0, diedLvl: [] };
let lastProgress = 0, lastKey = '';
const zoneLog = [];
let curZone = null;
const zoneOf = () => { const s = Game.screen; return s.zone; };
let task = null, taskT = 0, resting = false;
const trail = [];
const Input0 = () => (G.Input.left ? 'L' : '') + (G.Input.right ? 'R' : '');

let trainedAt = -1;
while (Game.t < MAX_HOURS * 3600) {
  // in town, buy whatever training the purse allows (as a player visiting the trainer would)
  if (Game.screen && Game.screen.safe && trainedAt !== p.level + ':' + Game.screen.id) {
    trainedAt = p.level + ':' + Game.screen.id;
    for (let e; (e = G.trainerList(p).find((x) => x.state === 'learn' && p.money >= x.price));) { G.trainAbility(p, e.ab.id); stats.trained = (stats.trained || 0) + e.price; led('train', -e.price); log(`trained ${e.ab.name} rank ${e.next} for ${G.fmtMoney(e.price)}`); }
    // and tops up on potions at the town's merchant: up to five, of the strongest it sells, counting
    // what the bags already hold of that tier and the one below (mana too, for a caster)
    const v = (Game.screen.npcs || []).map((id) => NPCS[id]).find((n) => n && n.vendor);
    if (v) for (const type of p.resType === 'mana' ? ['hp', 'mp'] : ['hp']) {
      const sold = v.vendor.filter((x) => G.POTIONS[x] && G.POTIONS[x].type === type && G.POTIONS[x].req <= p.level).sort((a, b) => G.POTIONS[b].amount - G.POTIONS[a].amount), e = sold[0];
      if (!e) continue;
      const floor = sold[1] ? G.POTIONS[sold[1]].amount : 0;
      const have = () => p.bags.reduce((n, it) => n + (it && it.kind === 'potion' && G.POTIONS[it.pid].type === type && G.POTIONS[it.pid].amount >= floor && G.POTIONS[it.pid].req <= p.level ? it.count : 0), 0);
      while (have() < 5 && p.money >= G.POTIONS[e].price && G.freeSlots(p) > 0) {
        const m0 = p.money; G.buyItem(p, e);
        if (p.money === m0) break;
        led('shop', p.money - m0); POT.bought++;
      }
    }
  }
  // --shop: a mount from a stable master once it can be paid for, and Swift Riding at its level
  if (SHOP && Game.screen && Game.screen.safe) {
    const c = G.MOUNTS.courser;
    if (!G.ownMount('courser') && p.level >= c.lvl && p.money >= c.price) { const m0 = p.money; G.buyMount(p, 'courser'); led('mount', p.money - m0); if (p.money < m0) log(`bought a ${c.name} for ${G.fmtMoney(m0 - p.money)}`); }
    if (typeof G.buySwift === 'function' && !p.ch.swift && p.level >= G.SWIFT.lvl && G.heroMount(p.ch) && p.money >= G.SWIFT.price) { const m0 = p.money; G.buySwift(p); led('swift', p.money - m0); if (p.money < m0) log(`learned Swift Riding for ${G.fmtMoney(m0 - p.money)}`); }
  }
  if (p.done.has('sr_vhalor')) break;
  if (p.level !== ECO.lvl) ecoLevel();
  ecoAfford();
  G.Input.jumpPressed = false; G.Input.dropPressed = false;
  if (G.talentsUnspent(p) > 0) G.autoTalents(p, TAL === 'none' ? -1 : TAL === 'main' ? G.TALENT_MAIN[p.cls] : +TAL); // 'none' still learns skills
  if (!p.alive) {
    stats.deaths++; stats.diedAt = stats.diedAt || {}; stats.diedAt[Game.screen.id] = (stats.diedAt[Game.screen.id] || 0) + 1;
    stats.diedLvl.push(p.level);
    const last = recent.filter((r) => Game.t - r.t < 12);
    const by = {}; for (const r of last) by[r.src + ' ' + r.school] = (by[r.src + ' ' + r.school] || 0) + r.d;
    if (task && task.q) { // on the way to a giver or back as much as on the hunt itself
      const k = task.q.id + ':' + p.level;
      if ((diedOn[k] = (diedOn[k] || 0) + 1) % 5 === 0) { tooHard.set(task.q.id, { lvl: p.level, t: Game.t }); stats.aside = (stats.aside || 0) + 1; log('set aside for now:', task.q.name); task = null; }
    }
    log('died in', Game.screen.name, 'maxHp', p.st.maxHp, 'armor', p.st.armor, JSON.stringify(by), 'on', task ? `${task.kind} ${task.q ? task.q.id : task.mobs || ''} @${task.screen || ''}` : 'no task');
    G.UI.closeWin = () => {}; G.releaseSpirit(p); Game.update(dt); continue;
  }
  // zone tracking
  const z = zoneOf();
  if (z !== curZone && !SCREENS[Game.screen.id].cave) { curZone = z; zoneLog.push({ zone: ZONES[z].name, range: ZONES[z].lvl.join('-'), arriveLvl: +(p.level + (p.xp / (G.xpToNext(p.level) || 1))).toFixed(2), time: fmtT(Game.t), purse: G.fmtMoney(p.money) }); log('== entered', ZONES[z].name); }

  const foes = attackers();
  stats.tFight = (stats.tFight || 0) + (foes.length ? dt : 0); stats.tRest = (stats.tRest || 0) + (!foes.length && resting ? dt : 0);
  if (foes.length && !Game.transition) {
    foes.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
    fight(p.target && p.target.alive && foes.includes(p.target) ? p.target : foes[0]);
  } else if ((resting || p.hp / p.st.maxHp < 0.6 || (p.resType === 'mana' && p.res / p.st.maxRes < manaRest()[0]) || petHurt(0.5)) && !Game.transition) {
    // rest until mostly topped up, like a player would; a pet master waits for the pet (manaRest)
    stop();
    resting = p.hp / p.st.maxHp < 0.92 || (p.resType === 'mana' && p.res / p.st.maxRes < manaRest()[1]) || petHurt(0.85);
    const why = p.hp / p.st.maxHp < 0.92 ? 'health' : p.resType === 'mana' && p.res / p.st.maxRes < manaRest()[1] ? 'mana' : 'pet';
    if (resting) (stats.restFor || (stats.restFor = {}))[why] = ((stats.restFor || {})[why] || 0) + dt;
    if (petHurt(0.6) && !p.cast && !G.inCombat(p)) G.useAbility(p, G.ABIL[p.cls === 'hunter' ? 'h_wolf' : 'wl_imp']); // the call mends it at once
    if ((p.cls === 'hunter' || p.cls === 'warlock') && G.knowsAbility(p, G.ABIL[p.cls === 'hunter' ? 'h_wolf' : 'wl_imp']) && !(p.pet && p.pet.alive) && !p.cast) G.useAbility(p, G.ABIL[p.cls === 'hunter' ? 'h_wolf' : 'wl_imp']);
  } else {
    if ((p.cls === 'hunter' || p.cls === 'warlock') && G.knowsAbility(p, G.ABIL[p.cls === 'hunter' ? 'h_wolf' : 'wl_imp']) && !(p.pet && p.pet.alive) && !p.cast && !G.inCombat(p)) { stop(); G.useAbility(p, G.ABIL[p.cls === 'hunter' ? 'h_wolf' : 'wl_imp']); }
    else if (p.cls === 'shaman' && G.knowsAbility(p, G.ABIL.s_static) && !p.auras.some((a) => a.id === 'static') && !p.cast) G.useAbility(p, G.ABIL.s_static);
    else if (!p.cast) {
      taskT -= dt;
      // a grind is thought over at every level and every few minutes: with creatures respawning
      // faster than the bot clears them it would otherwise never look up, and grind grey ones forever
      if (task && task.kind === 'grind' && (p.level !== task.lvl || Game.t - task.t0 > 240)) task = null;
      if (!task || taskT <= 0) { task = plan(); taskT = 1; if (task && task.kind === 'grind') { task.lvl = p.level; task.t0 = Game.t; } }
      if (!task) { log('nothing to do'); break; }
      if (task.kind === 'turnin' || task.kind === 'accept') {
        const spot = npcSpot(task.kind === 'turnin' ? G.questFinisher(task.q) : task.q.giver);
        if (goTo(spot.screen, spot.x)) {
          if (task.kind === 'accept') { G.acceptQuest(p, task.q.id); log('accepted', task.q.name); }
          else {
            const r = G.questRewards(p, task.q);
            let pick = 0, bd = -1e9;
            r.items.forEach((it, i) => { const d = G.itemScore(p, it) - G.wornScore(p, it); if (d > bd) { bd = d; pick = i; } });
            tidyBags();
            if (G.completeQuest(p, task.q.id, pick)) log('completed', task.q.name);
            tidyBags();
          }
          task = null;
        }
      } else if (task.kind === 'gather') {
        if (Game.screen.id !== task.screen) goTo(task.screen, 480);
        else {
          const ss = Game.screenState[Game.screen.id];
          const node = Game.objects.filter((o) => o.t === 'gather' && o.g === task.o.g && !ss.gathered[o.key]).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
          if (node) { if (walkTo(node.x)) Game.interact(); }
          else stop(); // wait for respawn
        }
      } else if (task.kind === 'hunt' || task.kind === 'grind') {
        if (Game.screen.id !== task.screen) goTo(task.screen, 480);
        else {
          // nearest first, those on the bot's own footing before those up a ledge; one it has not managed
          // to reach in 45 seconds is left alone for a while (a ledge the climb does not find)
          const far = (u) => Math.abs(u.x - p.x) + (Math.abs(G.footY(u) - G.footY(p)) < 40 || (u.fly && u.state === 'chase') ? 0 : 500);
          const t = Game.units.filter((u) => u.kind === 'mob' && u.alive && task.mobs.includes(u.tpl.id) && !(u._skip > Game.t)).sort((a, b) => far(a) - far(b))[0];
          if (t) { if (t._seen == null) t._seen = Game.t; if (Game.t - t._seen > 45 && t.hp >= t.st.maxHp && t.state !== 'chase') { t._skip = Game.t + 120; t._seen = null; }
            fight(t); if (task.kind === 'grind') taskT = 5; }
          else {
            // wait for respawns away from the spawn points, or try another screen
            const others = mobScreens(task.mobs[0]).filter((x) => task.kind === 'grind' || spawnLvl(x, task.mobs) <= p.level);
            if (others.length > 1 && taskT <= 0) task.screen = others[(others.indexOf(task.screen) + 1) % others.length];
            walkTo(Game.screen.cave ? 120 : 40);
          }
        }
      }
    }
  }
  if (process.env.TRACE_DEATH && Math.floor(Game.t) !== Math.floor(Game.t - dt)) {
    trail.push(`${fmtT(Game.t)} hp ${Math.round(p.hp)}/${p.st.maxHp} rage ${Math.round(p.res)} x ${Math.round(p.x)} task ${task ? task.kind : '-'} tgt ${p.target ? p.target.name + ' ' + Math.round(p.target.hp) + ' x' + Math.round(p.target.x) : '-'} auto ${p.autoAttack} in ${Input0()} foes ${attackers().map((u) => u.name.split(' ').pop() + ':' + Math.round(u.hp) + '@' + Math.round(u.x) + (G.hasFlag(u, 'fear') ? 'F' : '')).join(',')}`);
    if (trail.length > 30) trail.shift();
  }
  const killsBefore = p.kills;
  if (process.env.TRACE_HOURLY && Math.floor(Game.t / 1800) !== Math.floor((Game.t - dt) / 1800)) console.log(`T ${fmtT(Game.t)} L${p.level} [${p.equip.weapon ? p.equip.weapon.sub : '-'}/${p.equip.offhand ? p.equip.offhand.sub || 'off' : '-'}] +${Math.round(p.xp)} ${Game.screen.id} task ${task ? task.kind + ' ' + (task.q ? task.q.id : '') + ' ' + (task.mobs || '') + ' @' + task.screen : '-'} purse ${G.fmtMoney(p.money)} kills ${p.kills} deaths ${stats.deaths} quests ${p.done.size} active ${Object.keys(p.quests).join(',')}`);
  Game.update(dt);
  if (process.env.TRACE_DEATH && !p.alive && stats.deaths === 3) { console.log(trail.join('\n')); process.exit(0); }
  if (task && task.kind === 'grind' && p.kills > killsBefore) stats.grindKills++;
  if (p.kills > killsBefore) tidyBags();
  // stuck detection
  const key = `${p.done.size}|${p.level}|${Object.values(p.quests).map((s) => s.prog.join(',')).join(';')}|${p.kills}`;
  if (key !== lastKey) { lastKey = key; lastProgress = Game.t; }
  if (Game.t - lastProgress > 900) { console.log('STUCK', { screen: Game.screen.id, x: Math.round(p.x), y: Math.round(p.y), hp: Math.round(p.hp) + '/' + p.st.maxHp, alive: p.alive, resting, cast: !!p.cast, auras: p.auras.map((a) => a.id), task: task && { kind: task.kind, q: task.q && task.q.id, screen: task.screen, mobs: task.mobs }, quests: Object.keys(p.quests), mobs: Game.units.filter((m) => m.kind === 'mob' && m.alive).map((m) => `${m.tpl.name} L${m.level} x${Math.round(m.x)} y${Math.round(m.y)} ${m.state}`) }); stats.stuck = 1; break; }
}

const won = p.done.has('sr_vhalor');
console.log(`\n${RACE} ${CLS}${TREE >= 0 ? ' (' + G.TALENTS[CLS][TREE].name + ')' : ''}: ${won ? 'FINISHED the game' : 'did not finish'} in ${fmtT(Game.t)} of game time, level ${p.level}, ${p.done.size}/${Object.values(QUESTS).filter((q) => !q.faction || q.faction === G.RACES[RACE].faction).length} quests, ${p.kills} kills (${stats.grindKills} grinding), ${stats.deaths} deaths, ${stats.upgrades} gear upgrades, ${G.fmtMoney(p.money)} in the purse after ${G.fmtMoney(stats.trained || 0)} of training`);
console.log(`time: fighting ${fmtT(stats.tFight || 0)}, resting ${fmtT(stats.tRest || 0)}${stats.restFor ? ' (' + Object.entries(stats.restFor).map(([k, v]) => k + ' ' + fmtT(v)).join(', ') + ')' : ''}, travel and the rest ${fmtT(Game.t - (stats.tFight || 0) - (stats.tRest || 0))}`);
console.log(`hands: ${p.equip.weapon ? p.equip.weapon.sub : 'none'} + ${p.equip.offhand ? p.equip.offhand.sub || p.equip.offhand.slot : 'nothing'}`);
{ const C = G.Chron.get(); if (Game.heir || C.lrank || C.lxp) console.log(`legend: ${Game.heir ? "Heir's Boon on; " : ''}Legend rank ${C.lrank}, ${C.lxp} XP toward the next after reaching ${G.LEVEL_CAP}`); }
if (dealt.pet) console.log(`pet: dealt ${Math.round((dealt.pet / (dealt.pet + dealt.me)) * 100)}% of the damage`);
if (stats.aside) console.log(`aside: ${stats.aside} times a quest was left for later after five deaths`);
if (stats.diedAt) console.log('deaths by map:', Object.entries(stats.diedAt).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(', '));
console.table(zoneLog);

// ------------------------------------------------------------ the ledger
const at = (a, f) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
const pc = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%';
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const QN = ['grey', 'white', 'green', 'rare', 'epic', 'legendary'];
const nDrops = sum(LOOT.n), nUp = sum(LOOT.up);
eqGap(); // the stretch since the last upgrade counts too
const thin = [];
for (let L = 6; L <= Math.min(p.level, G.LEVEL_CAP); L++) if ((LOOT.perLvl[L] || 0) < 2) thin.push(L);
const dryMax = Math.max(...LOOT.eqGaps), rareP99 = at(LOOT.rareGaps, 0.99);
console.log(`\nLOOT drops by rank:quality: ${Object.entries(LOOT.drops).sort().map(([k, n]) => k + ' ' + n).join(', ')}`);
console.log(`LOOT upgrade the moment it fell: ${pc(nUp, nDrops)} of ${nDrops} (${Object.keys(LOOT.n).map((k) => `${QN[k]} ${pc(LOOT.up[k] || 0, LOOT.n[k])} of ${LOOT.n[k]}`).join(', ')})`);
console.log(`LOOT by creature level: ${Object.keys(LOOT.bandN).sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1))).map((k) => `${k} ${pc(LOOT.bandUp[k] || 0, LOOT.bandN[k])} of ${LOOT.bandN[k]}`).join(', ')}`);
console.log(`LOOT talent effects on dropped gear: ${LOOT.tl}, ${pc(LOOT.tlDead, LOOT.tl)} for talents the finder had not learned`);
console.log(`LOOT pieces put on: ${sum(LOOT.perLvl)}; per level ${Object.entries(LOOT.perLvl).map(([L, n]) => L + ':' + n).join(' ')}; time between them median ${fmtT(at(LOOT.eqGaps, 0.5))}, p90 ${fmtT(at(LOOT.eqGaps, 0.9))}, max ${fmtT(dryMax)} (${LOOT.worst})`);
console.log(`LOOT rare finds: ${LOOT.rareGaps.length}; ordinary kills between them median ${at(LOOT.rareGaps, 0.5)}, p90 ${at(LOOT.rareGaps, 0.9)}, p99 ${rareP99}, max ${at(LOOT.rareGaps, 1)}`);
console.log(`LOOT quest rewards taken: ${Object.entries(LOOT.quest).map(([k, n]) => QN[parseInt(k)] + (k.endsWith('+') ? ' (finer)' : '') + ' ' + n).join(', ') || 'none'}; duplicates picked up: ${LOOT.uqDup} legendary, ${LOOT.setDup} set`);
const money = (v) => G.fmtMoney(Math.abs(v));
const faucets = Object.entries(LED).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), sinks = Object.entries(LED).filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1]);
const earned = faucets.reduce((a, [, v]) => a + v, 0);
console.log(`ECONOMY faucets ${faucets.map(([k, v]) => `${k} ${money(v)} (${pc(v, earned)})`).join(', ')}`);
console.log(`ECONOMY sinks ${sinks.map(([k, v]) => `${k} ${money(v)}`).join(', ') || 'none'}; purse ${G.fmtMoney(p.money)}`);
console.log(`ECONOMY purse on reaching level ${[5, 10, 15, 20, 25, 30].filter((L) => ECO.purse[L] != null).map((L) => `${L} ${money(ECO.purse[L])}`).join(', ')}`);
console.log(`ECONOMY ${SHOP ? 'bought' : 'could pay for'} a mount (sold from level ${G.MOUNTS.courser.lvl}) ${ECO.mountL ? 'at level ' + ECO.mountL : 'not by the end'}, Swift Riding (from level ${G.SWIFT ? G.SWIFT.lvl : '-'}) ${ECO.swiftL ? 'at level ' + ECO.swiftL : 'not by the end'}`);
const potLeft = p.bags.reduce((n, it) => n + (it && it.kind === 'potion' ? it.count : 0), 0);
// what is left that still matters: potions of a kind the hero drinks, of the two strongest tiers they can drink
const useful = (it) => { const d = G.POTIONS[it.pid], tiers = Object.values(G.POTIONS).filter((x) => x.type === d.type && x.req <= p.level).map((x) => x.amount).sort((a, b) => b - a); return (d.type === 'hp' || p.resType === 'mana') && d.amount >= (tiers[1] || 0); };
const potLive = p.bags.reduce((n, it) => n + (it && it.kind === 'potion' && useful(it) ? it.count : 0), 0);
console.log(`POTIONS dropped ${POT.drop}, from quests ${POT.quest}, bought ${POT.bought}, drunk ${POT.drunk}, left ${potLeft} (${potLive} of a kind and tier still worth drinking)`);
// the bands a run should land in: drops that matter, no long dry spells, and a purse that ends
// with something left after a mount and Swift Riding (paid for with --shop, or reckoned here).
// --bands makes a run outside them fail (the loot targets are the whole loot plan's, not met by
// every step of it, so --check alone asks only that the game is won).
const lootBad = [];
if (nDrops && nUp / nDrops < 0.25) lootBad.push(`only ${pc(nUp, nDrops)} of drops were upgrades (want 25% or more)`);
if (thin.length) lootBad.push(`fewer than 2 upgrades at level ${thin.join(', ')}`);
if (dryMax > 45 * 60) lootBad.push(`${fmtT(dryMax)} without an upgrade (want at most 45 min)`);
if (rareP99 > 200) lootBad.push(`p99 of ${rareP99} kills between rare finds (want at most 200)`);
const owed = SHOP ? 0 : G.MOUNTS.courser.price + (G.SWIFT && p.level >= G.SWIFT.lvl ? G.SWIFT.price : 0);
const spent = p.money - owed;
const ecoBad = spent < 200000 || spent > 800000;
if (lootBad.length) console.log(`LOOT OUT OF BAND: ${lootBad.join('; ')}`);
if (ecoBad) console.log(`ECONOMY OUT OF BAND: ${spent < 0 ? '-' : ''}${money(spent)} left after a mount${G.SWIFT ? ' and Swift Riding' : ''}${SHOP ? '' : ' (reckoned)'} (want 20g to 80g)`);
// the run in one line, for tools/scorecard.mjs: game seconds spent fighting, resting for health and
// for mana, and on the road (travel and the rest), and the deaths, those of the first hour apart
const rf = stats.restFor || {}, secs = (v) => Math.round(v || 0);
console.log(JSON.stringify({ cls: CLS, tree: TREE, seed: SEED === '' ? null : /^\d+$/.test(SEED) ? +SEED : SEED, won, level: p.level, total: secs(Game.t), fight: secs(stats.tFight), restHp: secs(rf.health), restMana: secs(rf.mana), restPet: secs(rf.pet),
  travel: secs(Game.t - (stats.tFight || 0) - (stats.tRest || 0)), deaths: stats.deaths, deathsL1to6: stats.diedLvl.filter((L) => L <= 6).length,
  purse: p.money, mountL: ECO.mountL || null, swiftL: ECO.swiftL || null, upPct: nDrops ? Math.round((nUp / nDrops) * 100) : null, thin: thin.length, dryMax: secs(dryMax) }));
if (args.includes('--check') && !won) process.exit(1);
if (args.includes('--bands') && (lootBad.length || ecoBad)) process.exit(2);
