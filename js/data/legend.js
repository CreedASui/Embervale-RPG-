'use strict';
// Legends: what a hero grows into beside and after the story.
//  - Renown: standing with every town, and a quartermaster in each.
//  - Gems and settings: cut gems for the sockets of rare and better gear.
//  - Class sets: five Riftforged pieces per class with two- and four-piece bonuses.
//  - The Rift: a climbing run of rooms from level 30, and the Heroic Citadel.
//  - Rare creatures, the world boss, and the climbing trials.
//  - The Chronicle: deeds (achievements) and the bestiary, shared by every hero.
// The rules live in js/core/legend.js, the windows in js/ui_legend.js.

// ----------------------------------------------------------------- renown
// Renown is shared by all of a player's heroes (it lives in the Chronicle), so the road is long.
const REP_RANKS = [{ name: 'Stranger', at: 0 }, { name: 'Wayfarer', at: 750 }, { name: 'Friend', at: 2250 }, { name: 'Trusted', at: 5000 }, { name: 'Champion', at: 9000 }];
// what a standing cost before renown was shared: old heroes' renown is carried over by this much
const REP_CARRY = 2.5;
// foe: added for a creature its land's town is at war with (mobs.js, foe: 1): bandits, raiders, cultists
const REP_GAIN = { kill: 4, grey: 1, foe: 8, greyFoe: 3, elite: 14, boss: 60, rare: 90, quest: 90, bounty: 200, trial: 150 };
const REP_ZONES = ['brightvale', 'scorchfield', 'greywood', 'saltmarsh', 'duskfen', 'cinderpeak', 'thunderfern', 'frostspire', 'starfall'];
REP_ZONES.push('amberfall'); // Amberfall Wolds (js/data/zone_amberfall.js)
REP_ZONES.push('starscar');   // Starscar Dunes (js/data/zone_starscar.js): renown, deeds, the Rift's echoes
// the Citadel stands in Frostspire's shadow: what is done there is to the Lodge's credit
function repZone(zone) { return zone === 'citadel' ? 'frostspire' : REP_ZONES.includes(zone) ? zone : null; }
function repRank(v) { let r = 0; for (let i = 0; i < REP_RANKS.length; i++) if ((v || 0) >= REP_RANKS[i].at) r = i; return r; }

// ----------------------------------------------------------------- gems, settings, recipe scrolls
const GEM_CUTS = { str: 'Bold', agi: 'Deft', sta: 'Stout', int: 'Bright', spi: 'Calm' };
function gemAmount(stat, tier) { return Math.round((2 + Math.floor(tier / 2)) * (stat === 'sta' ? 1.5 : 1)); }
function makeGem(stat, tier, count) {
  return { uid: uid(), kind: 'gem', stat, tier, name: `${GEM_CUTS[stat]} ${MAT_NAMES.gem[tier - 1]}`, q: tier >= 7 ? 4 : tier >= 4 ? 3 : 2, count: count || 1, stack: 20, price: MATS['gem' + tier].price * 2 };
}
function makeSetting(count) { return { uid: uid(), kind: 'setting', name: "Jeweler's Setting", q: 3, count: count || 1, stack: 10, price: 800 }; }
function makeScroll(rid) { return { uid: uid(), kind: 'recipe', rid, name: `Recipe: ${RECIPE_BY_ID[rid].name}`, q: 3, count: 1, price: 500 }; }
// What a socketed gem adds, as a line.
function gemLine(g) { return `+${g.amt} ${STAT_NAMES[g.stat]}`; }
function emptySockets(it) { return it && it.sockets ? it.sockets.filter((g) => !g).length : 0; }

// New recipes. The cuts are any jeweler's work; the rest are taught by a quartermaster's scroll (learn: 1).
for (const stat in GEM_CUTS) addRecipe({ id: 'jc_cut_' + stat, prof: 'jewelcrafting', name: `${GEM_CUTS[stat]} Gem`, kind: STAT_NAMES[stat].toLowerCase(), make: { gem: stat }, mats: [['gem', 2]] });
addRecipe({ id: 'jc_setting', prof: 'jewelcrafting', name: "Jeweler's Setting", make: { setting: 1 }, mats: [['ore', 4], ['gem', 2]], minTier: 4, learn: 1 });
addRecipe({ id: 'bs_setting', prof: 'blacksmithing', name: "Jeweler's Setting", make: { setting: 1 }, mats: [['ore', 9]], minTier: 4, learn: 1 });
BAGS[12] = { name: "Quartermaster's Satchel", q: 4, price: 60000 };
addRecipe({ id: 'tl_satchel', prof: 'tailoring', name: "Quartermaster's Satchel", make: { bigbag: 12 }, mats: [['cloth', 20], ['hide', 6]], minTier: 8, learn: 1 });
addRecipe({ id: 'lw_satchel', prof: 'leatherworking', name: "Quartermaster's Satchel", make: { bigbag: 12 }, mats: [['hide', 20], ['cloth', 6]], minTier: 8, learn: 1 });
for (const r of RECIPES) RECIPE_BY_ID[r.id] = r;

// ----------------------------------------------------------------- class sets
// Five pieces per class (head, chest, legs, hands, feet), epic, each with a socket. Two worn: more
// of the class's main stat and health. Four: two of its abilities grow (the keys are talent keys).
const SET_SLOTS = ['head', 'chest', 'legs', 'hands', 'feet'];
const SET_ILVL = 32;
const SET_TINT = { cloth: '#4a3a8a', leather: '#3a3050', mail: '#3a4466', plate: '#3a3448' };
const SETS = {
  warrior: { name: 'Ironvow', b4: { dmg_w_blow: 0.2, crit_w_finish: 0.15 } },
  paladin: { name: 'Dawnsworn', b4: { dmg_p_strike: 0.2, heal_p_heal: 0.2 } },
  hunter: { name: 'Windstalker', b4: { dmg_h_quick: 0.2, petDmg: 0.2 } },
  rogue: { name: 'Nightveil', b4: { dmg_r_gouge: 0.2, crit_r_gut: 0.15 } },
  priest: { name: 'Lightbinder', b4: { dmg_pr_bolt: 0.2, heal_pr_mend: 0.2 } },
  shaman: { name: 'Thunderbound', b4: { dmg_s_bolt: 0.2, dmg_s_totem: 0.25 } },
  mage: { name: 'Spellwright', b4: { dmg_m_fire: 0.2, crit_m_frost: 0.15 } },
  warlock: { name: 'Gravecall', b4: { dmg_wl_bolt: 0.2, petDmg: 0.2 } },
  druid: { name: 'Thornroot', b4: { dmg_d_thorn: 0.2, heal_d_bloom: 0.2 } },
};
const SET_B2 = 0.06;
function setB2(cls) { return { [CLASSES[cls].prio[0]]: SET_B2, hp: SET_B2 }; }
function makeSetPiece(cls, slot, rng) {
  const c = CLASSES[cls], sub = c.armorType;
  rng = rng || makeRng('set-' + cls + '-' + slot); // a set piece is the same piece wherever it comes from
  const it = genEquip({ ilvl: SET_ILVL, q: 4, cls, slot, sub, req: LEVEL_CAP, rng, sockets: 1, name: `${SETS[cls].name} ${ARMOR_NAMES[sub][slot][0]}` });
  it.set = cls; it.look = `${slot}_${sub}6`; it.color = SET_TINT[sub];
  it.price = itemPrice(it);
  return it;
}
function setCounts(p) {
  const n = {};
  for (const s of SET_SLOTS) { const it = p.equip && p.equip[s]; if (it && it.set) n[it.set] = (n[it.set] || 0) + 1; }
  return n;
}
// Added to p.T by talentFx.
function setBonusFx(p, T) {
  const n = setCounts(p);
  for (const cls in n) {
    if (!SETS[cls]) continue;
    if (n[cls] >= 2) { const b = setB2(cls); for (const k in b) T[k] = (T[k] || 0) + b[k]; }
    if (n[cls] >= 4) for (const k in SETS[cls].b4) T[k] = (T[k] || 0) + SETS[cls].b4[k];
  }
}

// ----------------------------------------------------------------- Legend ranks
// After level 30 experience feeds Legend ranks instead: one bar shared by all of a player's heroes
// (it lives in the Chronicle), with a rank needing 15,000 XP and 500 more for each rank after.
// Every level-30 hero spends the ranks its own way (ch.legend), on four tracks of up to 15 ranks
// each; 50 ranks fill three tracks and part of a fourth. Past the last rank, every 25,000 XP is
// paid out as Rift Shards. legendFx adds a hero's spent ranks to p.T (talentFx calls it).
// The first rank is about 90 kills of ordinary level-30 creatures (fewer in the Rift), the fiftieth
// about 230, all fifty some 1.4 million experience: the first ranks come at the road's own pace and
// the last are a long chase. RIFT=scan,max in tools/fightsim.mjs counts 15/15/15/5 of them.
const LEGEND = {
  max: 50, trackCap: 15, overflow: 25000, overflowShards: 10,
  tracks: {
    might: { name: 'Might', fx: { dmg: 0.01, heal: 0.01 }, line: 'damage and healing' },
    vigor: { name: 'Vigor', fx: { hp: 0.01 }, line: 'maximum health' },
    precision: { name: 'Precision', fx: { crit: 0.004, scrit: 0.004 }, line: 'critical strike chance' },
    fortune: { name: 'Fortune', fx: { fortune: 0.02 }, line: 'Rift Shards and cache gold' },
  },
};
function legendNeed(r) { return 15000 + 500 * r; }
function legendFx(p, T) {
  if (!p.ch || !(p.level >= LEVEL_CAP)) return;
  const a = p.ch.legend || {};
  for (const k in LEGEND.tracks) {
    const n = Math.max(0, Math.min(LEGEND.trackCap, a[k] || 0)), fx = LEGEND.tracks[k].fx;
    if (n) for (const s in fx) T[s] = (T[s] || 0) + fx[s] * n;
  }
}
// What n ranks of a track give, in words: "+6% maximum health", "+2.4% critical strike chance".
function legendLine(k, n) {
  const t = LEGEND.tracks[k], v = Math.round(Object.values(t.fx)[0] * n * 1000) / 10;
  return `+${v}% ${t.line}`;
}
// Heir's Boon: once a player has a level-30 hero, creatures give every hero below 30 this much
// more experience (kill experience only: quests, gathering and crafting keep the story's pace).
// Measured with tools/autoplay.mjs --boon: +40% takes a quarter off the road to 30 (warrior, mage,
// priest and rogue 71-77% of their time without it); +50% took a third off, more than meant.
const HEIR_BOON = 1.4;

function setTooltipHTML(it, p) {
  const set = SETS[it.set];
  if (!set) return '';
  const n = p ? setCounts(p)[it.set] || 0 : 0, c = CLASSES[it.set];
  const worn = (s) => p && p.equip[s] && p.equip[s].set === it.set;
  let h = `<div class="tt-set">${set.name} Regalia (${n}/5)</div>`;
  h += SET_SLOTS.map((s) => `<div class="tt-setp ${worn(s) ? 'on' : ''}">${set.name} ${ARMOR_NAMES[c.armorType][s][0]}</div>`).join('');
  h += `<div class="tt-setb ${n >= 2 ? 'on' : ''}">(2) Set: +${Math.round(SET_B2 * 100)}% ${STAT_NAMES[c.prio[0]]} and maximum health.</div>`;
  h += `<div class="tt-setb ${n >= 4 ? 'on' : ''}">(4) Set: ${gearFxLines(set.b4).join(' ')}</div>`;
  return h;
}

// ----------------------------------------------------------------- the Rift
// par: the clock a run is measured against (seconds, the same at every tier, so the climb finds a
// hero's own bracket). Under par is a bronze medal, under three quarters of it silver, under half
// gold; silver opens two tiers at once and gold three (riftOpenCache). Never a gate: any clear opens
// the next tier.
// hp, dmg: what each tier adds to the creatures' health and damage up to tier `knee`; hpLate and
// dmgLate: what each tier adds from there on. The first eight tiers climb steeply, so a hero in the
// story's epics meets a wall worth gearing for about a third of the way up; after it the health
// still grows and the blows hardly, so the rest of the ladder asks for the class set, Legend ranks
// and empowered gear rather than for ever more of the same. Measured with RIFT=scan in
// tools/fightsim.mjs: the median tree clears tier 7 in epics, 12 with its set and 20 with every
// rank and every piece empowered (it was 11, 15 and 20 at +14% health and +9% damage a tier).
// par stays at 6 minutes: a tree's clear at its best tier takes 2.5 to 6 (median about 4), so bronze
// marks the edge of a hero's reach and gold, under 3, the tiers a little below it.
const RIFT = { rooms: 3, hp: 0.22, dmg: 0.12, knee: 8, hpLate: 0.12, dmgLate: 0.025, shards: 10, shardsTier: 4, maxTier: 20, lvl: 30, par: 360 };
const RIFT_MODS = {
  hastened: { name: 'Hastened', text: 'Creatures move and strike faster.' },
  bulwark: { name: 'Bulwark', text: 'Creatures have 30% more health.' },
  savage: { name: 'Savage', text: 'Creatures hit 20% harder.' },
  volatile: { name: 'Volatile', text: 'The slain burst a moment after they fall: step away.' },
  molten: { name: 'Molten Ground', text: 'Rift fire wells up under your feet: keep moving.' },
  swarming: { name: 'Swarming', text: 'Every room holds two more creatures.' },
};
// A room's champion: from tier 3 the middle creature of a room's first group, tougher, guarded (see
// setGuard) and carrying affixes, one more at each of the tiers in `more`; it leaves a few shards.
const CHAMPION = { tier: 3, more: [8, 14], hp: 1.2, guard: 60, shards: 2 };
function riftModCount(tier) { return tier <= 1 ? 0 : tier <= 3 ? 1 : tier <= 6 ? 2 : 3; }
// A tier's modifiers change with the day.
function riftMods(tier) {
  const rng = makeRng('rift-' + tier + '-' + todayKey());
  return rng.shuffle(Object.keys(RIFT_MODS)).slice(0, riftModCount(tier));
}
function riftScale(tier) {
  const early = Math.min(tier, RIFT.knee) - 1, late = Math.max(0, tier - RIFT.knee);
  return { hp: 1 + RIFT.hp * early + RIFT.hpLate * late, dmg: 1 + RIFT.dmg * early + RIFT.dmgLate * late };
}
function riftShards(tier) { return RIFT.shards + RIFT.shardsTier * tier; }
const RIFT_MEDALS = ['', 'bronze', 'silver', 'gold'];
function riftMedal(secs) { const par = RIFT.par; return secs <= par * 0.5 ? 3 : secs <= par * 0.75 ? 2 : secs <= par ? 1 : 0; }

// Empowerment: every cleared cache leaves EMPOWER.base attempts (one more when the run was paid to be
// empowered at the gate, runCost copper, about the cache's own coin). An attempt raises a worn piece
// one rank, each rank +3% to all its stats, armor and weapon damage, up to 10; the odds follow the tier
// of the last cache (empowerChance): rank n is sure from tier 2n + 2, likely at 2n, a long shot below.
// The Riftwarden carries a piece's ranks to a new one of the same slot for moveCost shards.
const EMPOWER = { max: 10, step: 0.03, base: 3, runCost: (t) => 40000 + 8000 * t, moveCost: 10 };
function empowerChance(n, tier) { const need = 2 * n; return tier >= need + 2 ? 1 : tier >= need ? 0.8 : tier === need - 1 ? 0.4 : tier === need - 2 ? 0.15 : 0.05; }
// The rank's values are written into the piece (from its base, kept the first time), so everything
// that reads a piece's stats (computeStats, comparisons, scores) sees them as they are. Rank 0 puts
// the piece back as it was. The stats gain step x rank of their sum as a whole, and at least a point
// a rank, shared out by their sizes one point at a time (each to the stat furthest below its share),
// so a rank always shows and a higher rank never takes a point from any stat; armor and weapon
// damage are large enough to scale on their own.
function empowerItem(it, to) {
  if (!it.base) it.base = { stats: Object.assign({}, it.stats), armor: it.armor || 0, dmin: it.dmin || 0, dmax: it.dmax || 0 };
  const b = it.base.stats, m = 1 + EMPOWER.step * to;
  let sum = 0;
  for (const k in b) { it.stats[k] = b[k]; sum += b[k] > 0 ? b[k] : 0; }
  if (to > 0 && sum > 0) {
    for (let g = Math.max(to, Math.round(sum * EMPOWER.step * to)); g > 0; g--) {
      let best = null, bv = -1;
      for (const k in b) if (b[k] > 0) { const v = b[k] / (2 * (it.stats[k] - b[k]) + 1); if (v > bv) { bv = v; best = k; } }
      it.stats[best]++;
    }
  }
  if (it.base.armor) it.armor = Math.round(it.base.armor * m);
  if (it.base.dmin) { it.dmin = Math.round(it.base.dmin * m); it.dmax = Math.max(it.dmin + 1, Math.round(it.base.dmax * m)); }
  if (to > 0) it.emp = to;
  else { delete it.emp; delete it.base; }
}
// The cache's odds keep growing to the last tier: a legendary in place of the epic (34% at tier 20)
// and a class-set piece beside it (80% from tier 16). A relic's odds are RELIC_ODDS.rift.
const RIFT_CACHE = { legendary: (tier) => 0.04 + 0.015 * tier, set: (tier) => Math.min(0.8, 0.18 + 0.04 * tier) };
const ZONE_THEME = { brightvale: 'meadow', scorchfield: 'savanna', greywood: 'forest', saltmarsh: 'beach', duskfen: 'swamp', cinderpeak: 'volcanic', thunderfern: 'jungle', frostspire: 'snow', starfall: 'sky' };
ZONE_THEME.amberfall = 'autumn';
ZONE_THEME.starscar = 'dunes';   // Starscar Dunes: the Rift echoes the dune sea
// The ordinary creatures of a zone's open maps, and the bosses of its lairs (the Citadel's count for Frostspire).
const ZONE_CREATURES = {}, ZONE_BOSSES = {};
for (const id in SCREENS) {
  const s = SCREENS[id], z = repZone(s.zone);
  if (!z) continue;
  for (const [m] of s.spawns || []) {
    const M = MOBS[m];
    if (!M) continue;
    if (M.rank === 'boss') (ZONE_BOSSES[z] = ZONE_BOSSES[z] || []).includes(m) || ZONE_BOSSES[z].push(m);
    else if (!M.rank && !M.runner && !s.cave) (ZONE_CREATURES[z] = ZONE_CREATURES[z] || []).includes(m) || ZONE_CREATURES[z].push(m);
  }
}

ZONES.rift = { name: 'The Rift', lvl: [30, 30], hub: 'sr1', dungeon: 1, blurb: 'A wound between worlds, where echoes of every land gather.' };
ZONE_TIER.rift = 8;
// The terrace west of Skyhaven: the Riftwarden, and the gate.
SCREENS.sr0 = { id: 'sr0', zone: 'starfall', name: 'Rift Terrace', theme: 'astral', bg: 'rift', safe: 1, right: 'sr1', npcs: ['riftwarden'],
  objects: [{ t: 'door', x: 560, to: 'rift1', tx: 90, label: 'The Rift', kind: 'riftgate', rift: 1 }] };
SCREENS.sr1.left = 'sr0';
// Four rooms, dressed anew for every run (js/core/legend.js): three echoes of the lands, then a boss.
for (let i = 1; i <= 4; i++) {
  SCREENS['rift' + i] = { id: 'rift' + i, zone: 'rift', name: 'The Rift', theme: 'astral', bg: 'rift', cave: 1, rift: i, noPlats: 1, noNodes: 1, spawns: [],
    objects: i === 1 ? [{ t: 'door', x: 50, to: 'sr0', tx: 560, label: 'Leave the Rift', kind: 'exit' }] : [] };
  if (i > 1) { SCREENS['rift' + i].left = 'rift' + (i - 1); SCREENS['rift' + (i - 1)].right = 'rift' + i; }
}
NPCS.riftwarden = { id: 'riftwarden', name: 'Riftwarden Ysolde', title: 'Rift Shards', screen: 'sr0', x: 330, shardVendor: 1,
  look: { race: 'elf', skin: '#c8b8e0', hair: '#e0e0ff', robe: 1, gear: { chest: '#3a2a6a', legs: '#3a2a6a', weapon: { sub: 'staff', color: '#6a5a8a', color2: '#a080ff' } } },
  greet: 'The Rift does not end, hero. It only deepens. Step through at level 30, bring me the shards its echoes leave behind, and I will see you armoured for the next descent.' };

// The Heroic Citadel: the same halls at level 30, with more guards. Entered from the same gate.
const HEROIC = { hp: 1.9, dmg: 1.4, shardsBoss: 25, shardsElite: 3 };
for (const id of ['oc1', 'oc2', 'oc3']) {
  const s = SCREENS[id];
  SCREENS[id + 'h'] = { id: id + 'h', zone: 'citadel', name: s.name + ' (Heroic)', theme: s.theme, cave: 1, throne: s.throne, heroic: 1, noPlats: 1,
    left: s.left && s.left + 'h', right: s.right && s.right + 'h',
    spawns: s.spawns.map(([m, xs]) => [m, m === 'citadel_guard' ? [380, 560, 740] : xs, [30, 30]]).concat(id === 'oc2' ? [['citadel_guard', [570], [30, 30]]] : []),
    objects: (s.objects || []).map((o) => Object.assign({}, o)) };
}
for (const o of SCREENS.fs5.objects) if (o.t === 'door' && o.to === 'oc1') o.heroic = 'oc1h';

// ----------------------------------------------------------------- rare creatures and the world boss
// One named rare per zone, on its far side map. It wears the painting of a creature that lives there,
// larger; it is not always about (js/core/legend.js rolls for it when you walk in). Each has an affix
// of its own (AFFIXES, below) that suits it. A rare is a fair fight for any talent tree one level under
// it without potions (tools/fightsim.mjs, the rares table): it hits about as hard as an elite, and its
// health grows with its level a little faster than a creature's, since the hero who meets a late one
// has a fuller kit (rareHpMul); its own `hp` sets one apart from the rest. Those that enrage do so
// at a fifth of their health.
const RARE = { chance: 0.45, retry: 150, gap: 600 };
const RARES = {
  brightvale: { id: 'rare_strawjack', base: 'scarecrow', screen: 'bv7', name: 'Old Strawjack', prefix: "Strawjack's", affix: 'swift', lvl: 7, ab: [{ t: 'stomp', name: 'Scythe Sweep', cd: 9, r: 105, mult: 1.5 }, { t: 'enrage', hp: 0.2 }] },
  scorchfield: { id: 'rare_gorefeather', base: 'carrion_vulture', screen: 'sf7', name: 'Gorefeather', prefix: "Gorefeather's", affix: 'bloodthirsty', lvl: 7, ab: [{ t: 'charge', cd: 9, name: 'Carrion Dive' }, { t: 'enrage', hp: 0.2 }] },
  greywood: { id: 'rare_thane', base: 'barrow_wight', screen: 'gw8', name: 'The Hollow Thane', prefix: "Thane's", affix: 'warded', lvl: 11, hp: 1.15, ab: [{ t: 'web', cd: 13, dur: 3, name: 'Grave Chill' }, { t: 'stomp', name: 'Barrow Cleave', cd: 10, r: 110, mult: 1.6 }] },
  saltmarsh: { id: 'rare_ironshell', base: 'snapper', screen: 'sm7', name: 'Ironshell', prefix: "Ironshell's", affix: 'warded', lvl: 15, hp: 0.9, ab: [{ t: 'bash', cd: 11, dur: 2, name: 'Shell Ram' }, { t: 'enrage', hp: 0.2 }] },
  duskfen: { id: 'rare_rot', base: 'rot_treant', screen: 'df7', name: 'Grandfather Rot', prefix: "Grandfather's", affix: 'packleader', lvl: 19, ab: [{ t: 'stomp', name: 'Root Slam', cd: 9, r: 120, mult: 1.6 }, { t: 'heal', cd: 14, mult: 0.12, cast: 2 }] },
  cinderpeak: { id: 'rare_widow', base: 'ash_wraith', screen: 'cp7', name: 'The Ashen Widow', prefix: "Widow's", affix: 'smoldering', lvl: 23, hp: 1.3, ab: [{ t: 'nova', name: 'Cinder Veil', cd: 12, r: 150, mult: 1.7, cast: 2, school: 'fire' }] },
  thunderfern: { id: 'rare_grandhorn', base: 'hornback', screen: 'tb7', name: 'Grandhorn', prefix: "Grandhorn's", affix: 'stormcalled', lvl: 25, ab: [{ t: 'charge', cd: 9, name: 'Crashing Horns' }, { t: 'stomp', name: 'Earthshaker', cd: 10, r: 115, mult: 1.6 }, { t: 'enrage', hp: 0.2 }] },
  frostspire: { id: 'rare_rimefang', base: 'rime_cat', screen: 'fs7', name: 'Rimefang the White', prefix: "Rimefang's", affix: 'frostbound', lvl: 25, ab: [{ t: 'charge', cd: 8, name: 'Rime Leap' }, { t: 'poison', chance: 0.25, mult: 0.7, dur: 8, name: 'Frostbite' }, { t: 'enrage', hp: 0.2 }] },
  starfall: { id: 'rare_glimmerclaw', base: 'prism_stalker', screen: 'sr7', name: 'Glimmerclaw', prefix: "Glimmerclaw's", affix: 'swift', lvl: 30, hp: 1.3, ab: [{ t: 'charge', cd: 8, name: 'Glimmer Rush' }, { t: 'nova', name: 'Prism Burst', cd: 13, r: 150, mult: 1.6, cast: 1.8, school: 'arcane' }] },
  starscar: { id: 'rare_glasstooth', base: 'glassback_basilisk', screen: 'ss3', name: 'Old Glasstooth', prefix: "Glasstooth's", affix: 'warded', lvl: 30, ab: [{ t: 'charge', cd: 9, name: 'Glass Rush' }, { t: 'stomp', name: 'Shard Burst', cd: 10, r: 115, mult: 1.6 }, { t: 'enrage', hp: 0.2 }] },
};
RARES.amberfall = { id: 'rare_emberpelt', base: 'bracken_lynx', screen: 'af5', name: 'Emberpelt', prefix: "Emberpelt's", affix: 'swift', lvl: 19, ab: [{ t: 'charge', cd: 8, name: 'Ember Pounce' }, { t: 'stomp', name: 'Raking Fury', cd: 10, r: 105, mult: 1.5 }, { t: 'enrage', hp: 0.2 }] };
function rareHpMul(r) { return (1.125 + 0.0375 * (r.lvl - 7)) * (r.hp || 1); }
for (const z in RARES) {
  const r = RARES[z], b = MOBS[r.base];
  MOBS[r.id] = Object.assign({}, b, { name: r.name, rank: 'elite', rare: z, sprite: b.sprite || r.base, size: (b.size || 1) * 1.35, hpMul: rareHpMul(r), dmgMul: 0.95, xp: 2, social: 0, neutral: 0, flee: 0, ab: r.ab, lootPrefix: r.prefix, money: 1 });
}
// Affixes: a named trait shown in gold over a creature's name. Rift champions carry them (one from
// tier 3, two from tier 8, three from tier 14), as do the Heroic Citadel's Dreadguards (one each),
// gleaming creatures from level 6 (one) and every rare (its own). js/core/legend.js rolls and runs
// them. cat: off (offence), ctl (control), def (defence): at most one control and one defence on a
// creature, and never a pair from AFFIX_BAN. every: seconds between its move. hint: how to meet its
// harm, also given by the death recap.
const AFFIXES = {
  smoldering: { name: 'Cinderstep', cat: 'off', every: 2.5, hint: 'Keep off its burning trail' },
  stormcalled: { name: 'Stormcalled', cat: 'off', every: 11, hint: 'Keep moving while the strikes fall' },
  frostbound: { name: 'Rimebound', cat: 'ctl', every: 10, hint: 'Step between the frost rings' },
  warded: { name: 'Warded', cat: 'def', every: 15 },
  bloodthirsty: { name: 'Bloodthirsty', cat: 'def' },
  swift: { name: 'Swift', cat: 'off' },
  packleader: { name: 'Kincaller', cat: 'def' },
};
// never together: a ward and a thirst make a wall; frost rings that root you under a falling storm
const AFFIX_BAN = [['warded', 'bloodthirsty'], ['frostbound', 'stormcalled']];

// Gleaming creatures. Any ordinary creature may, once in a long while, come into the world as
// its gleaming self: larger, far tougher, with a name of its own, and worth the finding. It
// stays where it is until someone fells it. One name for each kind.
// affixLvl: from this level a gleam carries an affix, and then affixHp instead of hp
const GLEAM = { chance: 0.002, hp: 2.2, dmg: 1.2, size: 1.22, xp: 4, rep: 30, epic: 0.2, affixLvl: 6, affixHp: 1.8 };
const GLEAM_NAMES = {
  young_wolf: 'Whitepaw', meadow_boar: 'Old Tuskgold', ratkin_scav: 'Pockets the Light-Fingered', ratkin_digger: 'Deepnail', redk_bandit: 'Red Mabry', redk_lookout: 'One-Eye Corwin',
  ridge_wolf: 'Ridgeshadow', vale_hornet: 'Queen Amberwing', scarecrow: 'Pumpkin Tom',
  dune_hyena: 'Laughing Sadie', scrub_scorpion: 'Needletail', razorback: 'Rustmane', sandscale_raider: 'Kessh the Unburnt', sandscale_seer: 'Sun-Speaker Ixil', dust_devil: 'The Whirling Hush',
  mudjaw: 'Grandmother Mud', carrion_vulture: 'Boneglider',
  timber_wolf: 'Moonhowl', greywood_spider: 'Silkmother', mossback_bear: 'Old Lichenhide', thornling: 'Prickle', withered_cultist: 'Sister Hollow', restless_skeleton: 'Rattling Jory',
  ghoul: 'The Famished', hollow_brigand: 'Black-Hand Ansel', strix: 'Duskfeather', barrow_wight: 'Lady Wintermere',
  shore_crab: 'Big Pinch', mireling: 'Glubb the Bold', harpy: 'Shrill Maeve', tidecaller: 'Wavespeaker Oon', drowned_sailor: 'Bosun Greel', tide_siren: 'Nessa of the Low Tide', snapper: 'Reefback',
  bog_lurker: 'Stillwater', fen_ooze: 'Gloop', spore_shambler: 'Capwalker', bog_witch: 'Auntie Nightshade', gloom_bat: 'Velvetwing', blackscale: 'Sszarn the Scarred', fen_strider: 'Longshanks',
  rot_treant: 'The Weeping Alder',
  ash_hound: 'Cindersnap', cinder_imp: 'Fizzlewick', magma_elemental: 'Slagheart', fire_beetle: 'Emberback', cinder_ogre: 'Gruk Two-Clubs', ogre_mystic: 'Mugdo the Wise',
  flamescale_drake: 'Scorchwing', glass_scorpion: 'Prismsting', ash_wraith: 'The Pale Smoke',
  fern_raptor: 'Quickclaw', snapvine: 'Gulper', hornback: 'Thunderbrow', skyscreamer: 'Shrillbeak', vinemask_stalker: 'Leafwhisper', vinemask_hexer: 'Hexer Zuvi', sunstone_idol: 'The Smiling Idol',
  sailback: 'Sunfin',
  frost_wolf: 'Snowghost', yeti: 'Big Hrolf', ice_elemental: 'Shiverglass', frost_skeleton: 'Sir Coldbone', obsidian_knight: 'Ser Vance the Unyielding', obsidian_acolyte: 'Acolyte Mirelle',
  tusker: 'Avalanche', rime_cat: 'Frostwhisker',
  citadel_guard: 'Warden Krell', bone_colossus: 'The Ossuary',
  cloud_ray: 'Driftwing', star_stag: 'Silverpoint', aether_wisp: 'Little Star', rune_golem: 'Verse-in-Stone', eclipse_acolyte: 'Acolyte Umbrel', eclipse_knight: 'Dame Solenne',
  prism_stalker: 'Sevenshade', comet_drake: 'Tailspark',
  star_scarab: 'Old Lapis', glassback_basilisk: 'Prismback', starsand_elemental: 'The Wandering Dune', duskhand_raider: 'Veiled Saresh', duskhand_glassbinder: 'Binder Oskeh',
};
Object.assign(GLEAM_NAMES, { leafdrift_sprite: 'Scarletwhirl', bracken_lynx: 'Copperjaw', duskwing_moth: 'Lanternwing', coven_tapper: 'Tapper Grudge' });
// Voidmaw sleeps in a crater off Comet's Wake and is back a while after it falls. A world boss for a
// full kit: some six times a common creature's health (hpMul 1.67 on the boss rank's 4.2).
MOBS.voidmaw = { name: 'Voidmaw, the Star-Eater', arch: 'bear', rank: 'boss', size: 2.1, col: '#2a1a4a', col2: '#a060ff', hpMul: 1.67, dmgMul: 1.12, world: 1, respawn: 1200, lootPrefix: "Voidmaw's",
  ab: [{ t: 'stomp', name: 'Starquake', cd: 9, r: 150, mult: 1.7 }, { t: 'nova', name: 'Void Breath', cd: 14, r: 210, mult: 2.1, cast: 2.4, school: 'shadow' },
    { t: 'summon', at: [0.66, 0.33], mob: 'comet_drake', n: 2 }, { t: 'enrage', hp: 0.15 }],
  phases: [{ at: 0.5, yell: 'Voidmaw howls, and the stars it swallowed come crashing down!', cdMul: 0.9,
    add: [{ t: 'rain', sig: 1, name: 'Void Hail', cd: 14, n: 4, arm: 1.2, school: 'shadow', color: '#b080ff' }] }] };
SCREENS.sr8c = { id: 'sr8c', zone: 'starfall', name: "Star-Eater's Crater", theme: 'astral', bg: 'rift', cave: 1, noNodes: 1, spawns: [['voidmaw', [660], [30, 30]]],
  objects: [{ t: 'door', x: 50, to: 'sr8', tx: 790, label: "Comet's Wake", kind: 'exit' }] };
(SCREENS.sr8.objects = SCREENS.sr8.objects || []).push({ t: 'door', x: 790, to: 'sr8c', tx: 90, label: "Star-Eater's Crater", kind: 'rift', free: 1 });

// (The climbing trials were taken out: a ledge course does not fit the game. The table stays, empty,
// for the code and the saves that still name it.)
const TRIALS = {};

// ----------------------------------------------------------------- quartermasters
// One in every town, selling by standing. `recipes` are the scrolls that town teaches.
const QUARTERMASTERS = {
  bv1: { name: 'Quartermaster Edmund', race: 'human', x: 297, recipes: [] },
  sf1: { name: 'Quartermaster Dragha', race: 'orc', x: 297, recipes: [] },
  gw3: { name: 'Quartermaster Sylwen', race: 'elf', x: 945, recipes: [] },
  sm2: { name: 'Harbormaster Durn', race: 'dwarf', x: 668, recipes: [] },
  df2: { name: 'Quartermaster Zul', race: 'troll', x: 945, recipes: ['jc_setting'] },
  cp2: { name: 'Quartermaster Hilda', race: 'dwarf', x: 945, recipes: ['bs_setting'] },
  tb1: { name: 'Quartermaster Rhea', race: 'elf', x: 945, recipes: [] },
  fs2: { name: 'Quartermaster Ivar', race: 'human', x: 459, recipes: ['lw_satchel'] },
  sr1: { name: 'Quartermaster Pip', race: 'gnome', x: 277, recipes: ['tl_satchel'] },
  ss1: { name: 'Quartermaster Zahra', race: 'human', x: 360, recipes: [] },
};
QUARTERMASTERS.af2 = { name: 'Quartermaster Hesketh', race: 'dwarf', x: 300, recipes: [] };   // a short dwarf: his title is clear of his neighbours only out here
for (const hub in QUARTERMASTERS) {
  const q = QUARTERMASTERS[hub], sc = SCREENS[hub], zone = ZONES[sc.zone], id = 'qm_' + hub;
  NPCS[id] = { id, name: q.name, title: `${zone.name} Quartermaster`, screen: hub, x: q.x, quarter: sc.zone,
    look: { race: q.race, skin: q.race === 'orc' ? '#6a8a48' : q.race === 'troll' ? '#5f8a6a' : '#e0b090', hair: '#5a4a3a', gear: { chest: '#6a4a2a', legs: '#4a3a2a', feet: '#3a2a20' } },
    greet: `The stores of ${sc.name} are for those who have stood by us. Hunt here, run our errands and take the Warden's bounties, and these shelves open to you.` };
  sc.npcs.push(id);
}
// What a quartermaster sells: { id, rank needed, price (copper), name, q, make() or cosmetic }.
function quarterStock(zone) {
  const tier = ZONE_TIER[zone], hub = ZONES[zone].hub, q = QUARTERMASTERS[hub], top = ZONES[zone].lvl[1];
  const out = [];
  for (const stat in GEM_CUTS) out.push({ id: 'gem_' + stat, rank: 1, price: MATS['gem' + tier].price * 12, make: () => makeGem(stat, tier, 1) });
  const size = Math.min(9, zoneBagSize(tier) + 1);
  out.push({ id: 'bag', rank: 2, price: Math.round(BAGS[size].price * 1.5), make: () => makeBag(size) });
  for (const rid of q.recipes) out.push({ id: 'scroll_' + rid, rank: 2, price: 15000 + tier * 5000, make: () => makeScroll(rid) });
  out.push({ id: 'setting', rank: 3, price: 20000 + tier * 5000, make: () => makeSetting(1) });
  out.push({ id: 'std', rank: 3, price: 30000 + tier * 10000, cosmetic: 'std_' + zone, name: `Standard of ${ZONES[zone].name}`, q: 3 });
  if (zone === 'starfall') out.push({ id: 'satchel', rank: 4, price: 600000, make: () => makeBag(12) });
  out.push({ id: 'signet', rank: 4, price: 50000 + tier * 25000, once: 1,
    make: (p) => { const it = genEquip({ ilvl: Math.min(SET_ILVL, top + 2), q: 4, cls: p.cls, slot: 'ring', req: Math.min(LEVEL_CAP, top), sockets: 1, name: `Signet of ${SCREENS[hub].name}`, rng: makeRng('signet-' + zone + '-' + p.ch.id) }); return it; } });
  return out;
}
// What the Riftwarden sells for shards.
function shardStock(p) {
  const out = SET_SLOTS.map((slot) => ({ id: 'set_' + slot, price: slot === 'chest' || slot === 'legs' ? 90 : slot === 'head' ? 75 : 60, make: () => makeSetPiece(p.cls, slot) }));
  for (const stat in GEM_CUTS) out.push({ id: 'gem_' + stat, price: 8, make: () => makeGem(stat, 8, 1) });
  out.push({ id: 'setting', price: 20, make: () => makeSetting(1) });
  out.push({ id: 'cache', price: 35, name: 'Echo-Touched Relic', q: 4, text: 'A random epic piece for your class, item level 31.',
    make: () => genEquip({ ilvl: 31, q: 4, cls: p.cls, req: LEVEL_CAP, prefix: 'Riftworn' }) });
  return out;
}

// ----------------------------------------------------------------- cosmetics
// Shown on the hero: an aura at the feet, or a town's standard carried on the back. Unlocked for every hero.
const AURAS = { aura_ember: 'Ember Aura', aura_star: 'Starlight Aura', aura_leaf: 'Verdant Aura',
  aura_frostflame: 'Frostflame Aura', aura_gilded: 'Gilded Aura', aura_seaglass: 'Sea-glass Aura', aura_bloodmoon: 'Garnet Aura', aura_amethyst: 'Amethyst Aura', aura_twilight: 'Twilight Aura' };
// The later auras are the first three in other colours: [the painted strip, a canvas filter]. Each is
// drawn once into its own strip when the art loads (loadSpellFx); without filter support it shows as
// its source.
// (the sources' hues: ember about 15 degrees, starlight a pale 210, verdant 70; the gold is a sepia
// wash, since a pale blue turned round comes out olive)
const TINTED_AURAS = {
  aura_frostflame: ['aura_ember', 'hue-rotate(180deg)'], aura_gilded: ['aura_star', 'sepia(1) saturate(3) hue-rotate(-8deg) brightness(1.15)'], aura_twilight: ['aura_leaf', 'hue-rotate(160deg) saturate(1.3) brightness(0.9)'],
  aura_bloodmoon: ['aura_ember', 'hue-rotate(-25deg) saturate(1.6)'], aura_amethyst: ['aura_star', 'hue-rotate(50deg) saturate(1.8)'], aura_seaglass: ['aura_leaf', 'hue-rotate(90deg) saturate(0.8)'],
};
// What Chronicle points buy: at each total an aura or a title, unlocked for every hero (in the
// Chronicle's cosmetics, C.cos, under its id). The Twilight Aura comes with the deed The Nine Paths.
const CHRON_MILESTONES = [
  { at: 150, id: 'aura_frostflame' }, { at: 300, id: 'aura_gilded' }, { at: 500, id: 'aura_seaglass' }, { at: 750, id: 'aura_bloodmoon' }, { at: 1000, id: 'aura_amethyst' },
  { at: 1300, id: 'ms_chronicler', title: 'the Chronicler' }, { at: 1650, id: 'ms_deeds', title: 'Keeper of Deeds' }, { at: 2000, id: 'ms_keeper', title: 'Keeper of the Chronicle' },
];
const MILESTONE_TITLES = {};
for (const m of CHRON_MILESTONES) if (m.title) MILESTONE_TITLES[m.id] = m.title;
function milestoneName(m) { return m.title ? `the title “${m.title}”` : `the ${AURAS[m.id]}`; }

// ----------------------------------------------------------------- deeds
// { id, cat, name, desc, pts, test(S), title?, aura?, icon? }. S is the snapshot built by chronSnapshot().
const ACH_CATS = { combat: 'Battle', explore: 'Journey', boss: 'Tyrants', beast: 'Bestiary', prof: 'Craft', rift: 'The Rift', rep: 'Renown', loot: 'Treasure' };
const ACHS = [];
function ach(a) { ACHS.push(a); }
// The quests of a zone one faction can take (the Citadel's are Frostspire's).
function questZoneOf(q) { const n = NPCS[q.giver]; return (n && SCREENS[n.screen] && SCREENS[n.screen].zone) || 'world'; }
function zoneQuests(zone, faction) {
  return Object.values(QUESTS).filter((q) => !q.daily && repZone(questZoneOf(q)) === zone && (!q.faction || q.faction === faction));
}
// The creatures the bestiary lists: everything that walks the world, in the order of the lands.
const BESTIARY = [];
{
  const seen = new Set();
  const add = (m, zone) => { if (MOBS[m] && !seen.has(m) && !MOBS[m].pet) { seen.add(m); BESTIARY.push({ id: m, zone }); } };
  for (const z of ZONE_ORDER) {
    for (const id in SCREENS) {
      const s = SCREENS[id];
      if (s.zone !== z || s.heroic) continue;
      for (const [m] of s.spawns || []) { add(m, z); for (const a of MOBS[m].ab || []) if (a.t === 'summon') add(a.mob, z); }
    }
    if (RARES[z]) add(RARES[z].id, z);
  }
  add('glint_goblin', 'world');
}
const BEAST_RANKS = [{ name: 'Unseen', at: 0, dmg: 0 }, { name: 'Sighted', at: 1, dmg: 0 }, { name: 'Studied', at: 10, dmg: 0.02 }, { name: 'Mastered', at: 50, dmg: 0.05 }];
function beastRank(n) { let r = 0; for (let i = 0; i < BEAST_RANKS.length; i++) if ((n || 0) >= BEAST_RANKS[i].at) r = i; return r; }

{
  const G = 10000;
  // battle
  for (const [n, name, pts, title] of [[100, 'Skirmisher', 5], [500, 'Veteran', 10], [1500, 'Ashsworn', 20, 'the Ashsworn'], [4000, 'Scourge of Embervale', 30, 'Scourge of Embervale']]) {
    ach({ id: 'kills' + n, cat: 'combat', name, desc: `Defeat ${n} creatures across all your heroes.`, pts, title, test: (S) => S.C.total >= n, prog: (S) => [S.C.total, n] });
  }
  for (const [L, name, pts, title] of [[10, 'Seasoned', 5], [20, 'Hardened', 10], [30, 'Legend of Embervale', 25, 'the Legend']]) ach({ id: 'level' + L, cat: 'combat', name, desc: `Reach level ${L}.`, pts, title, test: (S) => S.p.level >= L });
  // the Nine Paths: a level-30 hero of every class (the Chronicle counts them, C.n.cap_<class>)
  const capped = (S, cls) => (S.C.n['cap_' + cls] || 0) >= 1 || (S.p.cls === cls && S.p.level >= LEVEL_CAP);
  for (const cls of CLASS_ORDER) ach({ id: 'path_' + cls, cat: 'combat', name: `Path of the ${CLASSES[cls].name}`, desc: `Reach level 30 with a ${CLASSES[cls].name}.`, pts: 10, test: (S) => capped(S, cls) });
  ach({ id: 'paths9', cat: 'combat', name: 'The Nine Paths', desc: 'Reach level 30 with a hero of every class.', pts: 40, title: 'of the Nine Paths', aura: 'aura_twilight',
    test: (S) => CLASS_ORDER.every((c) => capped(S, c)), prog: (S) => [CLASS_ORDER.filter((c) => capped(S, c)).length, CLASS_ORDER.length] });
  ach({ id: 'swarm10', cat: 'combat', name: 'Swarmbreaker', desc: 'Clear 10 swarms.', pts: 10, test: (S) => (S.C.n.swarm || 0) >= 10, prog: (S) => [S.C.n.swarm || 0, 10] });
  ach({ id: 'goblin1', cat: 'combat', name: 'Finders Keepers', desc: 'Catch a Glint Goblin before it slips away.', pts: 10, test: (S) => (S.C.kills.glint_goblin || 0) >= 1 });
  ach({ id: 'goblin5', cat: 'combat', name: 'No Sack Left Unturned', desc: 'Catch 5 Glint Goblins.', pts: 20, title: 'the Lucky', test: (S) => (S.C.kills.glint_goblin || 0) >= 5, prog: (S) => [S.C.kills.glint_goblin || 0, 5] });
  ach({ id: 'deaths9', cat: 'combat', name: 'Nine Lives', desc: 'Fall in battle nine times with one hero, and get up again.', pts: 5, test: (S) => S.p.deaths >= 9 });
  // journey
  for (const z of REP_ZONES) {
    ach({ id: 'quests_' + z, cat: 'explore', name: `Hero of ${ZONES[z].name}`, desc: `Complete every quest of ${ZONES[z].name}${z === 'frostspire' ? ' and the Obsidian Citadel' : ''}.`, pts: 10,
      test: (S) => { const qs = zoneQuests(z, S.faction); return qs.length > 0 && qs.every((q) => S.p.done.has(q.id)); }, prog: (S) => { const qs = zoneQuests(z, S.faction); return [qs.filter((q) => S.p.done.has(q.id)).length, qs.length]; } });
  }
  ach({ id: 'quests_all', cat: 'explore', name: 'Keeper of Every Tale', desc: 'Complete every quest in every land with one hero.', pts: 50, title: 'the Tale-Keeper',
    test: (S) => REP_ZONES.every((z) => { if (ZONES[z].faction && ZONES[z].faction !== S.faction) return true; return zoneQuests(z, S.faction).every((q) => S.p.done.has(q.id)); }) });
  for (const [n, name, pts] of [[25, 'Errand Runner', 5], [60, 'Trusted Hand', 10], [100, 'Quest Master', 20]]) ach({ id: 'quests' + n, cat: 'explore', name, desc: `Complete ${n} quests with one hero.`, pts, test: (S) => S.p.done.size >= n, prog: (S) => [S.p.done.size, n] });
  ach({ id: 'towns', cat: 'explore', name: 'Well Travelled', desc: 'Discover seven towns.', pts: 10, test: (S) => S.p.hubs.size >= 7, prog: (S) => [S.p.hubs.size, 7] });
  for (const [n, name, pts, title] of [[10, 'Bounty Hunter', 10], [50, "Warden's Right Hand", 25], [100, 'A Hundred Hunts', 30], [250, 'Sworn to the Wardens', 40, 'the Warden-Sworn']]) {
    ach({ id: 'bounty' + n, cat: 'explore', name, desc: `Complete ${n} daily bounties.`, pts, title, test: (S) => (S.C.n.bounty || 0) >= n, prog: (S) => [S.C.n.bounty || 0, n] });
  }
  // tyrants
  const bosses = Object.keys(MOBS).filter((m) => MOBS[m].rank === 'boss' && !MOBS[m].world);
  for (const m of bosses) ach({ id: 'boss_' + m, cat: 'boss', name: `${MOBS[m].name.split(/,| the /)[0]} Falls`, desc: `Defeat ${MOBS[m].name}.`, pts: MOBS[m].final ? 25 : 10, title: MOBS[m].final ? 'Tyrantsbane' : undefined, test: (S) => (S.C.kills[m] || 0) >= 1 });
  ach({ id: 'boss_all', cat: 'boss', name: 'Bane of Tyrants', desc: 'Defeat every boss of the story.', pts: 30, title: 'Bane of Tyrants', test: (S) => bosses.every((m) => S.C.kills[m]), prog: (S) => [bosses.filter((m) => S.C.kills[m]).length, bosses.length] });
  ach({ id: 'voidmaw', cat: 'boss', name: "The Star-Eater's End", desc: 'Defeat Voidmaw, the Star-Eater, in its crater off Comet\'s Wake.', pts: 30, title: 'Starbreaker', aura: 'aura_star', test: (S) => (S.C.kills.voidmaw || 0) >= 1 });
  ach({ id: 'voidmaw5', cat: 'boss', name: 'Feast of Stars', desc: 'Defeat Voidmaw five times.', pts: 20, test: (S) => (S.C.kills.voidmaw || 0) >= 5, prog: (S) => [S.C.kills.voidmaw || 0, 5] });
  ach({ id: 'heroic', cat: 'boss', name: 'Heroic: The Obsidian Citadel', desc: 'Defeat Malgrath the Undying in the Heroic Citadel.', pts: 30, title: 'Breaker of the Citadel', test: (S) => (S.C.n.heroic || 0) >= 1 });
  // bestiary
  for (const z in RARES) ach({ id: RARES[z].id, cat: 'beast', icon: 'rare_eye', name: `${RARES[z].name}`, desc: `Find and defeat ${RARES[z].name}, the rare terror of ${ZONES[z].name}.`, pts: 10, test: (S) => (S.C.kills[RARES[z].id] || 0) >= 1 });
  ach({ id: 'rare_all', cat: 'beast', icon: 'rare_eye', name: 'The Long Hunt', desc: 'Defeat the rare creature of every land.', pts: 30, title: 'the Huntsman', test: (S) => Object.values(RARES).every((r) => S.C.kills[r.id]), prog: (S) => [Object.values(RARES).filter((r) => S.C.kills[r.id]).length, Object.keys(RARES).length] });
  // gleaming creatures: the first, the many, the many kinds, and one from every land
  const gleamAll = (S) => Object.values(S.C.gleam || {}).reduce((a, b) => a + b, 0), gleamKinds = (S) => Object.keys(S.C.gleam || {}).length;
  const gleamZones = [...new Set(BESTIARY.filter((b) => GLEAM_NAMES[b.id]).map((b) => b.zone))];
  const gleamIn = (S, z) => BESTIARY.some((b) => b.zone === z && (S.C.gleam || {})[b.id]);
  ach({ id: 'gleam1', cat: 'beast', icon: 'rare_eye', name: 'A Gleam in the Grass', desc: 'Find and defeat a gleaming creature: a rare, named, far stronger one of its kind.', pts: 10, test: (S) => gleamAll(S) >= 1 });
  for (const [n, name, pts, title] of [[10, 'Glint Hunter', 15], [30, 'Gleamchaser', 30, 'the Gleamchaser']]) ach({ id: 'gleam' + n, cat: 'beast', icon: 'rare_eye', name, desc: `Defeat ${n} gleaming creatures.`, pts, title, test: (S) => gleamAll(S) >= n, prog: (S) => [gleamAll(S), n] });
  for (const [n, name, pts, title] of [[10, 'They All Have Names', 15], [30, 'A Shelf of Shining Things', 30, 'the Collector']]) ach({ id: 'gleamk' + n, cat: 'beast', icon: 'rare_eye', name, desc: `Defeat the gleaming one of ${n} different kinds of creature.`, pts, title, test: (S) => gleamKinds(S) >= n, prog: (S) => [gleamKinds(S), n] });
  for (const z of gleamZones) ach({ id: 'gleam_' + z, cat: 'beast', icon: 'rare_eye', name: `The Gleam of ${ZONES[z].name}`, desc: `Defeat a gleaming creature of ${ZONES[z].name}.`, pts: 5, test: (S) => gleamIn(S, z) });
  ach({ id: 'gleam_lands', cat: 'beast', icon: 'rare_eye', name: 'Every Land Has Its Light', desc: 'Defeat a gleaming creature of every land.', pts: 30, title: 'the Lightfinder', test: (S) => gleamZones.every((z) => gleamIn(S, z)), prog: (S) => [gleamZones.filter((z) => gleamIn(S, z)).length, gleamZones.length] });
  for (const [n, name, pts] of [[20, 'Field Notes', 5], [50, 'Zoologist', 15]]) ach({ id: 'seen' + n, cat: 'beast', name, desc: `Enter ${n} creatures in the bestiary.`, pts, test: (S) => S.seen >= n, prog: (S) => [S.seen, n] });
  ach({ id: 'seen_all', cat: 'beast', name: 'Nothing Left Unnamed', desc: 'Enter every creature in the bestiary.', pts: 30, title: 'Namer of Beasts', test: (S) => S.seen >= BESTIARY.length, prog: (S) => [S.seen, BESTIARY.length] });
  for (const [n, name, pts, aura] of [[5, 'A Keen Eye', 5], [20, 'Expert Tracker', 15], [40, 'Apex Predator', 30, 'aura_leaf']]) ach({ id: 'master' + n, cat: 'beast', name, desc: `Master ${n} creatures (50 kills each).`, pts, aura, test: (S) => S.mastered >= n, prog: (S) => [S.mastered, n] });
  // craft
  ach({ id: 'prof60', cat: 'prof', name: 'Journeyman', desc: 'Reach skill 60 in any profession.', pts: 5, test: (S) => S.profMax >= 60 });
  ach({ id: 'prof120', cat: 'prof', name: 'Grand Master', desc: `Reach skill ${SKILL_MAX} in any profession.`, pts: 20, title: 'Grand Master', test: (S) => S.profMax >= SKILL_MAX });
  ach({ id: 'prof2', cat: 'prof', name: 'Polymath', desc: `Reach skill ${SKILL_MAX} in two crafting professions.`, pts: 30, test: (S) => S.profTop >= 2 });
  ach({ id: 'gather120', cat: 'prof', name: 'Deep Roots, Deep Veins', desc: `Reach skill ${SKILL_MAX} in Mining or Herbalism.`, pts: 15, test: (S) => Math.max(S.p.prof.mining || 0, S.p.prof.herbalism || 0) >= SKILL_MAX });
  for (const [n, name, pts] of [[25, 'Busy Hands', 5], [150, 'Workshop Legend', 20]]) ach({ id: 'craft' + n, cat: 'prof', name, desc: `Craft ${n} items.`, pts, test: (S) => (S.C.n.craft || 0) >= n, prog: (S) => [S.C.n.craft || 0, n] });
  ach({ id: 'craft_epic', cat: 'prof', name: 'Masterwork', desc: 'Craft an epic piece of gear.', pts: 15, test: (S) => (S.C.n.craftEpic || 0) >= 1 });
  ach({ id: 'cut10', cat: 'prof', name: 'Facets', desc: 'Cut 10 gems.', pts: 10, test: (S) => (S.C.n.cut || 0) >= 10, prog: (S) => [S.C.n.cut || 0, 10] });
  // the rift
  for (const [n, name, pts, title, aura] of [[1, 'Into the Rift', 10], [3, 'Riftwalker', 15, 'Riftwalker'], [5, 'Five Echoes Deep', 20, undefined, 'aura_ember'], [8, 'Echo-Slayer', 30], [10, 'Champion of the Rift', 40, 'Rift Champion'],
    [12, 'Beyond the Echoes', 45], [15, 'Heart of the Rift', 50], [20, 'The Deepest Echo', 60, 'of the Deepest Echo']]) {
    ach({ id: 'rift' + n, cat: 'rift', name, desc: `Clear the Rift at tier ${n}.`, pts, title, aura, test: (S) => (S.C.riftBest || 0) >= n });
  }
  // medals against the par (RIFT.par): gold for half of it, any medal on every tier
  const golds = (S) => Object.values(S.C.riftMedal || {}).filter((m) => m >= 3).length, medals = (S) => Object.values(S.C.riftMedal || {}).filter((m) => m >= 1).length;
  for (const [n, num, pts] of [[5, 'I', 15], [10, 'II', 25], [20, 'III', 40]]) {
    ach({ id: 'rift_gold' + n, cat: 'rift', icon: 'hourglass', name: `Swift Echoes ${num}`, desc: `Earn a gold medal (inside half of par) on ${n} tiers of the Rift.`, pts, test: (S) => golds(S) >= n, prog: (S) => [golds(S), n] });
  }
  ach({ id: 'rift_medals', cat: 'rift', icon: 'hourglass', name: 'Every Echo on Time', desc: `Earn a medal (inside par) on all ${RIFT.maxTier} tiers of the Rift.`, pts: 30, title: 'the Punctual', test: (S) => medals(S) >= RIFT.maxTier, prog: (S) => [medals(S), RIFT.maxTier] });
  ach({ id: 'rift_fast', cat: 'rift', icon: 'hourglass', name: 'Against the Clock', desc: 'Clear the Rift at tier 3 or higher in under five minutes.', pts: 20, test: (S) => (S.C.n.riftFast || 0) >= 1 });
  ach({ id: 'rift_runs', cat: 'rift', name: 'Regular Visitor', desc: 'Clear the Rift 25 times.', pts: 20, test: (S) => (S.C.n.rift || 0) >= 25, prog: (S) => [S.C.n.rift || 0, 25] });
  ach({ id: 'shards500', cat: 'rift', name: 'Shard Hoarder', desc: 'Gather 500 Rift Shards in all.', pts: 15, test: (S) => (S.C.n.shards || 0) >= 500, prog: (S) => [S.C.n.shards || 0, 500] });
  // renown
  ach({ id: 'rep_friend', cat: 'rep', name: 'A Friendly Face', desc: 'Become a Friend of any town.', pts: 5, test: (S) => S.repAt[2] >= 1 });
  ach({ id: 'rep_champ', cat: 'rep', name: 'Town Champion', desc: 'Become the Champion of any town.', pts: 15, test: (S) => S.repAt[4] >= 1 });
  ach({ id: 'rep_champ4', cat: 'rep', name: 'Banner-Bearer', desc: 'Become the Champion of four towns.', pts: 25, test: (S) => S.repAt[4] >= 4, prog: (S) => [S.repAt[4], 4] });
  ach({ id: 'rep_all', cat: 'rep', name: 'Champion of the Realm', desc: 'Become the Champion of seven towns.', pts: 50, title: 'Champion of the Realm', test: (S) => S.repAt[4] >= 7, prog: (S) => [S.repAt[4], 7] });
  for (const z of REP_ZONES) ach({ id: 'rep_' + z, cat: 'rep', name: `Champion of ${ZONES[z].name}`, desc: `Reach Champion standing with ${SCREENS[ZONES[z].hub].name}.`, pts: 10, title: `of ${ZONES[z].name}`, test: (S) => repRank(S.p.rep[z]) >= 4 });
  ach({ id: 'std3', cat: 'rep', name: 'Colours of the Realm', desc: 'Own three town standards.', pts: 15, test: (S) => S.stds >= 3, prog: (S) => [S.stds, 3] });
  // treasure
  ach({ id: 'epic', cat: 'loot', name: 'Fit for a Hero', desc: 'Equip an epic item.', pts: 5, test: (S) => S.worn.some((it) => it.q >= 4) });
  ach({ id: 'legendary', cat: 'loot', name: 'The Stuff of Legend', desc: 'Equip a legendary item.', pts: 20, test: (S) => S.worn.some((it) => it.q >= 5) });
  ach({ id: 'allepic', cat: 'loot', name: 'Dressed to Conquer', desc: 'Wear epic or better gear in every slot.', pts: 30, test: (S) => S.worn.length >= S.slots && S.worn.every((it) => it.q >= 4) });
  ach({ id: 'socket1', cat: 'loot', name: 'A Perfect Fit', desc: 'Set a gem in a socket.', pts: 5, test: (S) => S.gems >= 1 });
  ach({ id: 'socket6', cat: 'loot', name: 'Brilliant', desc: 'Wear six socketed gems at once.', pts: 20, test: (S) => S.gems >= 6, prog: (S) => [S.gems, 6] });
  ach({ id: 'set2', cat: 'loot', name: 'A Matched Pair', desc: 'Wear two pieces of a class set.', pts: 10, test: (S) => S.setMax >= 2 });
  ach({ id: 'set4', cat: 'loot', name: 'Riftforged', desc: 'Wear four pieces of a class set.', pts: 25, title: 'the Riftforged', test: (S) => S.setMax >= 4 });
  ach({ id: 'set5', cat: 'loot', name: 'Full Regalia', desc: 'Wear all five pieces of a class set.', pts: 30, test: (S) => S.setMax >= 5 });
  for (const [g, name, pts] of [[100, 'Comfortable', 10], [1000, "A Dragon's Hoard", 30]]) ach({ id: 'gold' + g, cat: 'loot', name, desc: `Hold ${g} gold at once.`, pts, test: (S) => S.p.money >= g * G });
}
const ACH_BY_ID = {};
for (const a of ACHS) ACH_BY_ID[a.id] = a;

// everything added here carries its own key, like the rest of the data
for (const k in MOBS) MOBS[k].id = k;
for (const k in NPCS) NPCS[k].id = k;
for (const k in SCREENS) SCREENS[k].id = k;
