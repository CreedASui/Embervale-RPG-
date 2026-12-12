'use strict';
// Pure formulas: experience curve, creature scaling, character stats.
// No DOM access here, so tools/balance.mjs can load it in Node.

const LEVEL_CAP = 30;
const QUEST_XP_SCALE = 0.28;
const KILL_XP_SCALE = 0.6;

// The base curve: a level is worth roughly (14 + 4.3*L) same-level kills at full kill XP,
// and quest rewards are measured against it. Each level then takes levelPace(L) times the
// base: the first six levels ease in from 0.75x to 2.2x, so the first session brings a new level
// every few minutes and the step up is gentle, and from level 7 the pace grows from 2.3x to about
// 3.5x near the cap. A zone's quests carry part of its levels, and the rest comes from its
// creatures, daily bounties, gathering and crafting, which leaves the time to work each zone's
// materials up to the next zone's tier before moving on (tools/balance.mjs models the road).
function baseXP(L) { return Math.round((mobXP(L) * (14 + 4.3 * L)) / 10) * 10; }
const EARLY_PACE = [0, 0.75, 1.0, 1.35, 1.65, 1.95, 2.2];
function levelPace(L) { return L <= 6 ? EARLY_PACE[L] : 1.95 + 0.053 * L; }
function xpToNext(L) { return L >= LEVEL_CAP ? 0 : Math.round((baseXP(L) * levelPace(L)) / 10) * 10; }
function mobXP(L) { return 20 + 6 * L; }
function grayGap(pL) { return pL < 10 ? 4 : 5; }
function xpLevelMult(mobL, pL) {
  const d = mobL - pL;
  if (d >= 0) return 1 + 0.1 * Math.min(d, 4);
  if (-d >= grayGap(pL)) return 0;
  return Math.max(0, 1 + 0.18 * d);
}
const KILL_XP_BONUS = 1.25 * 1.15; // creatures alone give more: a quarter, then 15% on top (gathering and fishing do not)
function killXP(mobL, rank, pL) { return Math.round(mobXP(mobL) * KILL_XP_SCALE * KILL_XP_BONUS * RANK[rank || 'normal'].xp * xpLevelMult(mobL, pL)); }
function questXP(q, pL) {
  const base = Math.round((baseXP(q.lvl) * (q.xpf || 0.35) * QUEST_XP_SCALE * (0.9 + 0.012 * q.lvl) * (q.daily ? 2 : 1)) / 5) * 5;
  const over = pL - q.lvl;
  return over <= 2 ? base : Math.round(base * Math.max(0.2, 1 - 0.25 * (over - 2)));
}
function questMoney(q) { return (q.reward && q.reward.money) || Math.round(20 + q.lvl * q.lvl * 6 + q.lvl * 20); }

// Difficulty colour of a creature relative to the player.
function conColor(mobL, pL) {
  const d = mobL - pL;
  if (d >= 5) return '#ff2020';
  if (d >= 3) return '#ff8020';
  if (d >= -2) return '#ffff00';
  if (-d < grayGap(pL)) return '#40ff40';
  return '#9d9d9d';
}

// Creature stats at a level. Creatures grow a little tougher with level to
// answer the talent points a player has by then (about half of what a full
// talent build adds), so talents stay a clear gain without trivialising fights.
function talentEraHp(L) { return 1 + 0.012 * (L - 1); }
const TWO_HAND_GRIP = 1.5;
// And a tenth more health since gear carries Spell Power and Attack Power.
const POWER_ERA_HP = 1.1;
function talentEraDmg(L) { return 1 + 0.006 * (L - 1); }
function mobStats(tpl, L) {
  const rank = RANK[tpl.rank || 'normal'];
  const hpMul = (tpl.hpMul || 1) * rank.hp * talentEraHp(L) * POWER_ERA_HP;
  const atkSpeed = tpl.atkSpeed || 2.0;
  const hit = mobBaseDps(L) * atkSpeed * rank.dmg * (tpl.dmgMul || 1) * (tpl.rank === 'boss' ? 1 : talentEraDmg(L));
  return {
    maxHp: Math.round(mobBaseHp(L) * hpMul),
    hitMin: Math.max(1, Math.round(hit * 0.85)), hitMax: Math.max(2, Math.round(hit * 1.15)),
    atkSpeed, armor: 0, dodge: 0.05, crit: 0.05, scrit: 0.05,
    ap: 0, rap: 0, sp: L * 3, maxRes: 0, dmgMult: 1,
    speed: 150 * (tpl.speed || 1),
  };
}

// Evens out how long the road takes, tree by tree (measured with whole playthroughs of all 27
// talent trees, each played the way it is built): the trees that clear the road fastest give a
// little, the slowest gain a little. These are the values of a built tree: a hero's damage
// follows the tree that holds most of its talent points, and the pet of a hunter or necromancer
// follows its master. A cut does not make a tree thirstier: a hero whose pace is below 1 pays
// that much less mana for a spell (playerCost), so the cut is fought out, not sat out drinking.
const TREE_PACE = {
  warrior: [0.79, 0.635, 1.59], paladin: [1.11, 1.47, 0.615], hunter: [0.9, 0.75, 1.18],
  rogue: [0.85, 0.96, 1], priest: [1.105, 0.695, 1.14], shaman: [1.02, 0.705, 1.01],
  mage: [0.91, 1.01, 0.815], warlock: [1.175, 0.895, 0.925], druid: [0.675, 1.035, 1],
};
// A tree's cut (a value below 1) comes in as its points build up and is whole from the row that
// teaches the tree's spell. A boost applies from the first point. A hero with no points fights at
// full pace.
function treePaceAt(v, n) {
  const ramp = typeof TALENT_REQ !== 'undefined' ? TALENT_REQ[4] : 14;
  return v < 1 ? 1 + (v - 1) * Math.min(1, n / ramp) : v;
}
// The tree a hero has put the most points in sets the pace of the whole hero: spare points in a
// tree that is given a boost (a tank's or a healer's) buy its talents, not its pace.
function heroPace(p) {
  const tp = TREE_PACE[p.cls];
  if (!tp) return 1;
  const n = typeof treePoints === 'function' ? treePoints(p) : [0, 0, 0], top = Math.max(n[0], n[1], n[2]);
  if (!top) return 1;
  const i = n.indexOf(top);
  return treePaceAt(tp[i], top);
}

const FIST = { dmin: 1, dmax: 2, speed: 2.0 };

// Full stat block for the player from race, class, level, gear and form.
function computeStats(p) {
  const race = RACES[p.race], cls = CLASSES[p.cls], L = p.level;
  const s = {};
  for (const k of ['str', 'agi', 'sta', 'int', 'spi']) {
    s[k] = race.base[k] + cls.mod[k] + Math.floor(cls.growth[k] * (L - 1)) + (p.race === 'human' ? 1 : 0);
  }
  s.sp = 0; s.ap = 0; // power comes from gear alone
  const T = p.T || {};
  let armor = 0;
  const twoH = isTwoHand(p.equip.weapon);
  for (const slot of EQUIP_SLOTS) {
    const it = p.equip[slot];
    if (!it || (slot === 'offhand' && twoH)) continue; // nothing is held beside a two-hander
    for (const k in it.stats) s[k] += it.stats[k];
    for (const g of it.sockets || []) if (g) s[g.stat] += g.amt;
    armor += it.armor || 0;
  }
  const tonic = typeof tonicBonus === 'function' ? tonicBonus(p) : null; // a stat elixir counts like gear
  if (tonic) s[tonic.stat] += tonic.amt;
  const meal = typeof mealBonus === 'function' ? mealBonus(p) : null; // and so does a meal
  if (meal) for (const k in meal) s[k] += meal[k];
  for (const k of ['str', 'agi', 'sta', 'int', 'spi']) if (T[k]) s[k] = Math.round(s[k] * (1 + T[k]));
  armor += s.agi * 2;
  armor *= 1 + (T.armor || 0);
  if (p.race === 'dwarf') armor *= 1.1;

  let maxHp = cls.hp0 + cls.hpL * (L - 1) + s.sta * 4;
  if (p.race === 'minotaur') maxHp *= 1.08;
  if (p.race === 'dwarf') maxHp *= 1.04;
  maxHp *= 1 + (T.hp || 0);
  let maxRes = 100;
  if (cls.res === 'mana') { maxRes = cls.mana0 + cls.manaL * (L - 1) + s.int * 5; if (p.race === 'gnome') maxRes *= 1.12; maxRes *= 1 + (T.mana || 0); }

  let ap = ((p.cls === 'rogue' || p.cls === 'hunter') ? s.str + s.agi : s.str * 2) + s.ap;
  const rap = p.cls === 'hunter' ? s.agi * 2 + s.ap : 0;
  const w = p.equip.weapon || FIST;
  let wmin = w.dmin, wmax = w.dmax, wspd = w.speed;
  const ow = p.form || twoH ? null : offWeapon(p); // a second weapon in the off hand
  // A two-handed weapon is swung with both arms: more of the wielder's attack power goes into
  // each blow (what a second weapon adds for those who hold two), and its slow, heavy hits
  // build Rage as fast as quick ones do.
  const grip = twoH && !p.form && !cls.auto.ranged ? TWO_HAND_GRIP : 1;

  const pace = heroPace(p);
  let dmgMult = pace;
  if (p.race === 'orc') dmgMult *= 1.04;
  if (p.race === 'gnome') dmgMult *= cls.res !== 'mana' ? 1.05 : 1.03;

  if (p.form === 'bear') {
    armor *= 3; maxHp *= 1.3; ap = s.str * 2 + s.agi + s.ap; dmgMult *= 1.1 * (1 + (T.bear || 0));
    const dps = 4 + 2.1 * L; // bear claws keep pace with the weapons of other fighters
    wspd = 2.5; wmin = Math.round(dps * wspd * 0.85); wmax = Math.round(dps * wspd * 1.15);
  }

  return {
    str: s.str, agi: s.agi, sta: s.sta, int: s.int, spi: s.spi,
    armor: Math.round(armor), maxHp: Math.round(maxHp), maxRes: Math.round(maxRes),
    ap: Math.round(ap), rap: Math.round(rap), sp: s.int + s.sp,
    crit: 0.05 + s.agi * 0.0005 + (p.race === 'elf' ? 0.02 : 0) + (T.crit || 0) + (p.form === 'bear' && T.primal ? 0.06 : 0),
    scrit: 0.05 + s.int * 0.0004 + (p.race === 'elf' ? 0.02 : 0) + (T.scrit || 0),
    dodge: 0.03 + s.agi * 0.0004 + (p.race === 'elf' ? 0.05 : 0) + (T.dodge || 0),
    wmin, wmax, wspd, dmgMult, grip, pace,
    owmin: ow ? ow.dmin : 0, owmax: ow ? ow.dmax : 0, owspd: ow ? ow.speed : 0,
    // casters' spells hit harder (not in bear form), growing with level the way weapons grow for fighters
    spellMult: p.form === 'bear' || !cls.spellMult ? 1 : cls.spellMult * (1 + 0.016 * (L - 1)),
    speed: 168 * (p.race === 'elf' ? 1.08 : 1) * (1 + (T.speed || 0)),
    regenOOC: 1,
    regenHpCombat: (p.race === 'troll' ? 1.4 : 1),
  };
}

// Physical damage reduction from armor against an attacker of a level.
function armorDR(armor, attackerL) { return clamp(armor / (armor + 400 + 85 * attackerL), 0, 0.75); }
