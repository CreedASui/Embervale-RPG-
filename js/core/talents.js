'use strict';
// The Skill Tree's points (js/data/skilltree.js): spending, resetting, and the summed effects (p.T)
// that the stat and combat code reads. p.talents holds every node a hero has put points in: skills,
// their upgrades, passives and the key passive. The passives are the old talents (js/data/talents.js).

// The ability whose effects are resolving right now ('auto' for weapon swings,
// null for anything else). Projectiles, auras, ground effects and timers
// remember it, so a talent such as "Bleeding Cut deals 20% more damage" also reaches
// the ticks that land seconds later.
let AB_CTX = null;
function withAbCtx(id, fn) {
  const prev = AB_CTX;
  AB_CTX = id;
  try { return fn(); } finally { AB_CTX = prev; }
}

function tal(u, key) { return (u && u.T && u.T[key]) || 0; }
// The points a node holds toward its branch (an old tree: its ready-made build, its mastery bonus, the
// pace of js/core/stats.js): a deep skill counts its first point only, as the talent that taught it did.
function branchShare(t, r) { return t.kind === 'skill' ? Math.min(1, r) : r; }
// How many points the hero has in each of its three branches.
function treePoints(p) {
  const n = [0, 0, 0], trees = TALENTS[p.cls] || [];
  for (const id in p.talents || {}) {
    const t = TALENT_BY_ID[id], i = t && t.cls === p.cls && t.tree ? trees.findIndex((x) => x.id === t.tree) : -1;
    if (i >= 0) n[i] += branchShare(t, p.talents[id]);
  }
  return n;
}

// The player whose talents apply to damage from u (the player, their pet or their totem).
function talentOwner(u) {
  if (!u) return null;
  if (u.kind === 'player') return u;
  if ((u.kind === 'pet' || u.kind === 'totem') && u.owner && u.owner.kind === 'player') return u.owner;
  return null;
}

// A point every level from 2, and one more each time a class ability comes due: the level of each
// skill past the first, and DEEP_LVL for the deep skill of the hero's choice.
const DEEP_LVL = TALENT_REQ[4] + 2;
function skillPointsDue(cls, level) {
  let n = level >= DEEP_LVL ? 1 : 0;
  for (const ab of (CLASSES[cls] || { abilities: [] }).abilities) if (!ab.talent && ab.lvl > 1 && ab.lvl <= level) n++;
  return n;
}
function talentPoints(p) { return Math.max(0, p.level - 1) + skillPointsDue(p.cls, p.level); }
function talentRank(p, id) { return (p.talents && p.talents[id]) || 0; }
// Ranks that gear adds to a learned talent, past its maximum if need be (up to TALENT_OVER).
// A talent marked noGear counts steps or charges rather than a plain amount: gear rolled
// for it before its rework is inert (gearTalents rolls it no more).
function talentBonus(p, id) {
  const t = TALENT_BY_ID[id];
  if (!t || t.max < 2 || t.noGear || !talentRank(p, id)) return 0;
  let n = 0;
  for (const s in p.equip || {}) { const it = p.equip[s]; if (it && it.fx && it.fx['tl_' + id]) n += it.fx['tl_' + id]; }
  return Math.min(TALENT_OVER, n);
}
// Points spent: a skill's free first rank (the class's first ability) is no point.
function nodeSpent(t, r) { return Math.max(0, r - ((t && t.free) || 0)); }
function talentSpent(p) { let n = 0; for (const k in p.talents || {}) n += nodeSpent(TALENT_BY_ID[k], p.talents[k]); return n; }
function treeSpent(p, treeId) {
  let n = 0;
  for (const k in p.talents || {}) { const t = TALENT_BY_ID[k]; if (t && t.tree === treeId) n += branchShare(t, p.talents[k]); }
  return n;
}
// Points in the tiers below this one: a tier opens at SKILL_TIER_REQ of them.
function tierSpent(p, tier) {
  let n = 0;
  for (const k in p.talents || {}) { const t = TALENT_BY_ID[k]; if (t && t.cls === p.cls && t.tier < tier) n += nodeSpent(t, p.talents[k]); }
  return n;
}
// A skill's first point needs only its level (the point came with it); a deep skill and every
// other point need their tier open.
function tierGated(t, r) { return t.tier > 0 && !(t.kind === 'skill' && r === 0 && !ABIL[t.ab].talent); }
function talentsUnspent(p) { return talentPoints(p) - talentSpent(p); }

// A hero holds one capstone: the one it has learned other than `except`, or null.
function heldCapstone(p, except) {
  for (const tr of TALENTS[p.cls] || []) for (const x of tr.talents) if (x.cap && x.id !== except && talentRank(p, x.id) > 0) return x;
  return null;
}

// A hero takes one of each pair (a skill's two upgrades, the passive pairs of tier III): the one it
// holds instead of t, or null.
function pickHeld(p, t) {
  if (!t || !t.pick) return null;
  return (SKILL_NODES[t.cls] || []).find((x) => x.pick === t.pick && x.id !== t.id && talentRank(p, x.id) > 0) || null;
}

// Why a point cannot go into this node right now, or null.
function talentBlock(p, id) {
  const t = TALENT_BY_ID[id];
  if (!t || t.cls !== p.cls) return 'Not your class';
  if (t.spell) return `${ABIL[t.spell].name} is a skill of the tree now`;
  const r = talentRank(p, id);
  if (r >= t.max) return 'Fully learned';
  // before the points check, so a second key passive or the other of a pair stays greyed out even with no points to spend
  if (t.cap) { const o = heldCapstone(p, id); if (o) return `One key passive per hero: ${o.name} is learned (Reset to choose another)`; }
  if (linkRequirement(p, t)) return linkRequirement(p, t);
  if (t.pick) { const o = pickHeld(p, t); if (o) return `Choose one: ${o.name} is chosen (Switch trades it for this)`; }
  if (t.kind === 'skill' && p.level < t.lvl) return `Learned from level ${t.lvl}`;
  if (t.kind === 'up' && talentRank(p, t.upOf) < 2) return `Needs 2 points in ${ABIL[t.ab].name}`;
  if (talentsUnspent(p) <= 0) return p.level >= LEVEL_CAP ? 'No points left' : `Next point at level ${p.level + 1}`;
  if (tierGated(t, r)) {
    const need = SKILL_TIER_REQ[t.tier], have = tierSpent(p, t.tier);
    if (have < need) return `Requires ${need} points in the tiers above (${have}/${need})`;
  }
  return null;
}

// A spell a talent has just taught goes on the wheel if there is room (and it is not there
// already); otherwise a toast says where to find it.
function grantTalentSpell(p, sid) {
  const on = !!(p.slots && p.slots.includes(sid));
  const i = on || !p.slots ? -1 : p.slots.indexOf(null);
  if (i >= 0) p.slots[i] = sid;
  if (typeof UI !== 'undefined' && UI.toast) UI.toast(`Learned ${ABIL[sid].name}${on || i >= 0 ? '' : '. Put it on your skill wheel from Spells.'}`, 'gold');
}
// A skill the hero no longer knows leaves the wheel.
function dropLostTalentSpells(p) {
  if (!p.slots) return;
  for (let i = 0; i < p.slots.length; i++) { const ab = ABIL[p.slots[i]]; if (ab && !knowsAbility(p, ab)) p.slots[i] = null; }
}
// A skill learned in the tree: it has its first trained rank (js/core/training.js) and goes on the wheel.
function learnedSkill(p, t, toast) {
  if (!p.ranks) p.ranks = {};
  if (!ABIL[t.ab].talent && !(p.ranks[t.ab] > 0)) p.ranks[t.ab] = 1;
  if (toast) grantTalentSpell(p, t.ab);
}

function learnTalent(p, id) {
  const err = talentBlock(p, id);
  if (err) return err;
  const t = TALENT_BY_ID[id];
  p.talents[id] = talentRank(p, id) + 1;
  if (t.kind === 'skill' && p.talents[id] === 1) learnedSkill(p, t, true);
  applyTalents(p);
  return null;
}

// The auras a talent build leaves on its hero: a reset or a change of build takes them away.
const TALENT_AURAS = ['rampage', 'pom', 'nightfall', 'secondwind', 'earthshield', 'seethe', 'static_up', 'kindle_up', 'dawnans', 'stormeye'];
function clearTalentAuras(p) {
  if (!p.auras) return;
  for (let i = p.auras.length - 1; i >= 0; i--) if (TALENT_AURAS.includes(p.auras[i].id)) p.auras.splice(i, 1);
}

function resetTalents(p) {
  p.talents = {};
  applyTalents(p); // takes the skills off the wheel (the first one stays)
  clearTalentAuras(p);
}

// Of a pair, take the other instead of the one learned, at the same rank: the tier keeps its
// points, so the tiers below stay open. Out of combat only, like a reset.
function switchPick(p, id) {
  const t = TALENT_BY_ID[id], o = t && t.cls === p.cls ? pickHeld(p, t) : null;
  if (!o) return 'Nothing to switch';
  if (inCombat(p)) return 'Cannot change the Skill Tree in combat';
  if (linkRequirement(p, t)) return linkRequirement(p, t);
  const r = talentRank(p, o.id);
  if (r > t.max) return `${t.name} holds only ${t.max} points`;
  delete p.talents[o.id];
  p.talents[id] = r;
  clearTalentAuras(p);
  applyTalents(p);
  return null;
}

// The abilities a talent works through: those its fx keys name, the spell it teaches
// and its abs list. The talent window says when one the hero knows is not on the wheel.
const TALENT_TARGET_KEY = /^(?:dmg|heal|cd|cast|cost|dur|crit)_(.+)$/;
function talentTargets(t) {
  const out = [];
  const add = (id) => { if (id && ABIL[id] && !out.includes(id)) out.push(id); };
  for (const k in t.fx || {}) { const m = TALENT_TARGET_KEY.exec(k); if (m) add(m[1]); }
  add(t.spell);
  for (const id of t.abs || []) add(id);
  return out;
}
// Of those, the ones the hero knows but has not put on its skill wheel.
function talentOffWheel(p, t) { return talentTargets(t).filter((id) => knowsAbility(p, ABIL[id]) && !(p.slots || []).includes(id)); }
// A learned talent that works only through abilities the hero has left off the wheel.
function talentIdle(p, t) {
  if (!talentRank(p, t.id)) return false;
  const known = talentTargets(t).filter((id) => knowsAbility(p, ABIL[id]));
  return known.length > 0 && known.every((id) => !(p.slots || []).includes(id));
}

// A ready-made build button of the Skill Tree: spend the free points along build i (js/data/skilltree.js
// skillPlan), and put the skills it learns on the wheel. Returns how many points went in.
function fillTalentTree(p, i) {
  const before = talentSpent(p);
  autoTalents(p, i, true);
  return talentSpent(p) - before;
}
// Whether build i has a node that can take a point now (its button is lit).
function treeCanTake(p, i) {
  const trees = TALENTS[p.cls] || [];
  if (!trees[i]) return false;
  const plan = skillPlan(p.cls, i, null).map((id) => { const o = pickHeld(p, TALENT_BY_ID[id]); return o ? o.id : id; });
  return plan.some((id) => talentRank(p, id) < plan.filter((x) => x === id).length && !talentBlock(p, id));
}

// Spend the character's points along a build (bots, the build buttons of the Skill Tree): its
// skills as they come due, then the plan of branch treeIdx (-1: the skills alone). The second
// branch is the one the hero has already put points in, and a choice of a pair the hero has made
// stands. A passive that works from a later level (t.from: the ability it hooks arrives then)
// waits while another of its tier can take the point. With toast, a skill learned says so and
// goes on the wheel.
function autoTalents(p, treeIdx, toast) {
  const n = treePoints(p);
  let other = null;
  for (let i = 0; i < n.length; i++) if (i !== treeIdx && n[i] > 0 && (other == null || n[i] > n[other])) other = i;
  const plan = skillPlan(p.cls, treeIdx, other).map((id) => { const o = pickHeld(p, TALENT_BY_ID[id]); return o ? o.id : id; });
  const count = (id) => plan.filter((x) => x === id).length;
  const open = (id) => talentRank(p, id) < count(id) && !talentBlock(p, id);
  // a point at a time, each into the first node of the plan that can take it (as a hero levelling would)
  const waits = (id) => { const t = TALENT_BY_ID[id]; return t.from > p.level && plan.some((x) => x !== id && TALENT_BY_ID[x].tier === t.tier && !(TALENT_BY_ID[x].from > p.level) && open(x)); };
  for (let id; talentsUnspent(p) > 0 && (id = plan.find((x) => open(x) && !waits(x)));) {
    const t = TALENT_BY_ID[id];
    p.talents[id] = talentRank(p, id) + 1;
    if (t.kind === 'skill' && p.talents[id] === 1) learnedSkill(p, t, toast);
  }
  applyTalents(p);
}

function talentFx(p) {
  const T = {};
  for (const id in p.talents || {}) {
    const t = TALENT_BY_ID[id];
    if (!t || t.cls !== p.cls) continue;
    // a skill's fx is what each point past the first adds
    const r = (t.kind === 'skill' ? Math.max(0, Math.min(p.talents[id], t.max) - 1) : Math.min(p.talents[id], t.max)) + talentBonus(p, id);
    for (const k in t.fx) T[k] = (T[k] || 0) + t.fx[k] * r;
  }
  for (const tr of TALENTS[p.cls] || []) { // tree mastery
    const m = TREE_MASTERY[tr.id], n = m ? Math.min(MASTERY_CAP, treeSpent(p, tr.id)) : 0;
    if (n) for (const k in m) T[k] = (T[k] || 0) + m[k] * n;
  }
  // equip effects of rare and better gear use the same keys
  for (const slot in p.equip || {}) {
    const it = p.equip[slot];
    if (it && it.fx) for (const k in it.fx) T[k] = (T[k] || 0) + it.fx[k];
  }
  if (typeof setBonusFx === 'function') setBonusFx(p, T); // class sets: two and four pieces
  if (typeof legendFx === 'function') legendFx(p, T); // Legend ranks spent by a level-30 hero
  return T;
}

// Why the current Skill Tree no longer allows this build, or null: every node needs its tier's
// points in the tiers below it (a skill's first point its level), an upgrade two points in its
// skill, a hero takes one of each pair, and it holds one key passive.
function talentsInvalidWhy(p) {
  let caps = 0;
  for (const id in p.talents) {
    const t = TALENT_BY_ID[id], r = p.talents[id];
    if (!t || !r) continue;
    if (t.cap) caps++;
    if (t.spell || linkRequirement(p, t) || r > t.max || pickHeld(p, t)) return 'the skill tree changed';
    if (t.kind === 'skill' && p.level < t.lvl) return 'the skill tree changed';
    if (t.kind === 'up' && talentRank(p, t.upOf) < 2) return 'the skill tree changed';
    if (tierGated(t, r - 1) && tierSpent(p, t.tier) < SKILL_TIER_REQ[t.tier]) return 'the skill tree changed'; // its last point's gate
  }
  return caps > 1 ? 'a hero can hold only one key passive' : null;
}
// Every skill's free first rank (the class's first ability).
function freeSkills(p) {
  for (const t of SKILL_NODES[p.cls] || []) if (t.free && talentRank(p, t.id) < t.free) { p.talents[t.id] = t.free; learnedSkill(p, t, false); }
}
function talentsValid(p) { return !talentsInvalidWhy(p); }

// Recompute p.T (and the stats that depend on it), keeping hp/res proportional.
function applyTalents(p) {
  if (!p.talents) p.talents = {};
  // drop points that no longer fit (fewer levels, changed data)
  let over = talentSpent(p) - talentPoints(p);
  if (over > 0) p.talents = {};
  for (const id of Object.keys(p.talents)) if (!TALENT_BY_ID[id] || TALENT_BY_ID[id].cls !== p.cls) delete p.talents[id];
  const why = talentsInvalidWhy(p);
  if (why) {
    p.talents = {}; p.talentsWereReset = true; p.talentResetWhy = why;
    clearTalentAuras(p);
  }
  freeSkills(p);
  dropLostTalentSpells(p); // a build given back (or changed) takes its skills off the wheel
  p.staticN = 0; p.kindleN = 0; // the counts toward Static Build-up and Kindled Faith start over
  p.T = talentFx(p);
  if (p.st) recalcPlayer(p, true);
  if (p.pet && p.pet.alive) { const pct = p.pet.hp / p.pet.st.maxHp; p.pet.st = petStats(p, p.pet.petKind); p.pet.hp = Math.max(1, Math.round(p.pet.st.maxHp * pct)); }
}

// ---------------------------------------------------------------- two saved builds
// A hero keeps two talent builds, each with its own skill wheel, on its saved character:
// ch.talentSets [{ talents, slots }, { talents, slots }] and ch.activeSet. The active
// build is what p.talents and p.slots hold; its entry is brought up to date on a change.
// A build never taken up has slots: null and starts from the wheel the hero has then.
const TALENT_SETS = 2;
function migrateTalentSets(ch) {
  const ok = (x) => x && typeof x.talents === 'object' && x.talents && (Array.isArray(x.slots) || x.slots === null);
  if (!Array.isArray(ch.talentSets) || ch.talentSets.length !== TALENT_SETS || !ch.talentSets.every(ok)) {
    // the build the hero has becomes the first; the second starts with every point unspent
    ch.talentSets = [{ talents: Object.assign({}, ch.talents || {}), slots: (ch.slots || []).slice() }, { talents: {}, slots: null }];
    ch.activeSet = 0;
  }
  if (ch.activeSet !== 1) ch.activeSet = 0;
}
// Why the hero cannot change builds right now, or null.
function talentSetBlock(p) {
  if (inCombat(p)) return 'Cannot change builds in combat';
  if (p.cast) return 'Cannot change builds while casting';
  return null;
}
// Put the active build away and take up build i: its talents and its wheel, less what it no longer knows.
function swapTalentSet(p, i) {
  const err = talentSetBlock(p);
  if (err) return err;
  const ch = p.ch;
  migrateTalentSets(ch);
  if (i === ch.activeSet || !ch.talentSets[i]) return null;
  const wheel = p.slots.slice();
  ch.talentSets[ch.activeSet] = { talents: Object.assign({}, p.talents), slots: wheel };
  clearTalentAuras(p);
  const next = ch.talentSets[i];
  ch.activeSet = i;
  p.talents = Object.assign({}, next.talents);
  applyTalents(p); // a stored build the trees no longer allow is given back here (p.talentResetWhy)
  const slots = (next.slots || wheel).slice(0, WHEEL_SLOTS);
  while (slots.length < WHEEL_SLOTS) slots.push(null);
  p.slots = slots.map((id) => (id && ABIL[id] && knowsAbility(p, ABIL[id]) ? id : null));
  return null;
}

// ---------------------------------------------------------------- racial traits that react to a fight
// Troll: Fever Pitch.
function raceHaste(p) { return p.race === 'troll' ? (p.hp < p.st.maxHp * 0.5 ? 1.15 : 1.05) : 1; }
// Gnome: roots and slows are shrugged off; undead: stuns and fears.
function raceAuraHook(p, a) {
  const f = a.flags || {};
  if ((p.race === 'gnome' && (f.root || (a.mods && a.mods.speed < 1))) || (p.race === 'undead' && (f.stun || f.fear))) { a.dur *= 0.5; a.max = a.dur; }
}
function raceOnKill(p) {
  if (p.kind !== 'player' || !p.alive) return;
  if (p.race === 'orc') addAura(p, { id: 'bloodfury', name: 'Warblood', dur: 8, mods: { dmg: 1.1 }, icon: ['star', '#e04020', '#300800'] }, p);
  if (p.race === 'undead') { p.hp = Math.min(p.st.maxHp, p.hp + p.st.maxHp * 0.05); if (p.resType === 'mana') p.res = Math.min(p.st.maxRes, p.res + p.st.maxRes * 0.05); ftext(p, 'Devour', '#b0e080', 0.85); }
}
function raceAfterHurt(p, src, o) {
  if (p.race === 'dwarf' && p.hp < p.st.maxHp * 0.35 && Game.t >= (p.raceReady || 0)) {
    p.raceReady = Game.t + 60;
    addAura(p, { id: 'stoneform', name: 'Granite Skin', dur: 8, mods: { taken: 0.75 }, icon: ['shield', '#a0a0a0', '#303030'] }, p);
    ftext(p, 'Granite Skin!', '#d0d0d0', 1);
  }
  if (p.race === 'minotaur' && o && o.melee && src && src.kind === 'mob' && Game.t >= (p.raceReady || 0) && Math.random() < 0.2) {
    p.raceReady = Game.t + 20;
    spawnFx('ring', p.x, p.y, { color: '#e0c080', r: 120 }); shake(4); SFX.play('slam');
    ftext(p, 'Hoofquake!', '#e0c080', 1);
    for (const u of Game.units) if (u.kind === 'mob' && u.alive && Math.abs(u.x - p.x) < 130 && Math.abs(u.y - p.y) < 90) addAura(u, { id: 'stun', name: 'Hoofquake', dur: 2, flags: { stun: 1 }, debuff: 1, icon: ['boot', '#e0c080', '#402010'] }, p);
  }
}

// ---------------------------------------------------------------- ability hooks
function playerCost(p, ab) {
  const base = abilityCost(ab, p.kind === 'player' ? abilityLevel(p, ab) : p.level);
  if (!base || p.kind !== 'player') return base;
  const red = Math.min(0.9, tal(p, 'cost') + tal(p, 'cost_' + ab.id));
  // a tree whose pace is cut (TREE_PACE) spends mana in step with the damage it deals
  const pace = p.resType === 'mana' && p.st && p.st.pace < 1 ? p.st.pace : 1;
  return Math.round(base * (1 - red) * pace);
}
// The equip-effect share of a p.T key.
// Ranks that gear lifts a talent by count as gear too: Lance of the Just lifted to eight ranks
// would otherwise take 24 sec off a 20 sec cooldown.
function gearFx(p, k) {
  let v = 0;
  for (const s in p.equip || {}) { const it = p.equip[s]; if (it && it.fx && it.fx[k]) v += it.fx[k]; }
  for (const id in p.talents || {}) { const t = TALENT_BY_ID[id]; if (t && t.fx && t.fx[k]) v += t.fx[k] * talentBonus(p, id); }
  return v;
}
// Talents keep their full cut of a cooldown or a cast time, and gear can at most halve what they
// leave: Solar Lance, cut to 11 sec by Lance of the Just, comes down to 5.5 sec with gear, not 1.
function cutBy(p, key, base) { const g = gearFx(p, key), t = tal(p, key) - g; return t + Math.min(g, Math.max(0, base - t) * 0.5); }
function playerCd(p, ab) { return ab.cd ? Math.max(0.5, ab.cd - cutBy(p, 'cd_' + ab.id, ab.cd)) : 0; }
function playerCast(p, ab) { return ab.cast ? Math.max(0.4, ab.cast - cutBy(p, 'cast_' + ab.id, ab.cast)) : 0; }

// An aura that makes the next cast of these abilities instant: a.instant is an ability id,
// a list of them or '*' (any). One that stays for its whole duration (a.keep, a window) is
// used before one a cast would spend; a.free also makes the cast cost nothing.
function instantAura(p, ab) {
  if (!ab.cast) return null;
  let hit = null;
  for (const a of p.auras) {
    const i = a.instant;
    if (!i || !(i === '*' || i === ab.id || (Array.isArray(i) && i.includes(ab.id)))) continue;
    if (a.keep) return a;
    if (!hit) hit = a;
  }
  return hit;
}

// What lights the skill wheel's gold ring: an aura that makes this ability's own next cast
// instant. Stopped Clock ('*', ready for any spell most of the time) keeps to its buff icon.
function instantProc(p, ab) {
  if (!ab.cast) return null;
  for (const a of p.auras) { const i = a.instant; if (i && i !== '*' && (i === ab.id || (Array.isArray(i) && i.includes(ab.id)))) return a; }
  return null;
}

// Damage multiplier from the attacker's talents.
function talentDamageMult(op, src, tgt, school, o) {
  const T = op.T;
  if (!T) return 1;
  const ab = src.kind === 'totem' ? 's_totem' : src.kind === 'pet' ? null : AB_CTX;
  let m = 1 + (T.dmg || 0) + (T['dmg_' + school] || 0);
  if (ab) m += T['dmg_' + ab] || 0;
  if (o.dot) m += T.dot || 0;
  if (o.auto) m += T.auto || 0;
  if (src.kind === 'pet') m += T.petDmg || 0;
  if (op.race === 'orc' && (src.kind === 'pet' || src.kind === 'totem')) m += 0.1; // Warleader
  if (op.race === 'troll' && tgt.tpl && BEAST_ARCH.includes(tgt.tpl.arch)) m += 0.05; // Beastbane
  if (T.shatter && school !== 'physical') {
    if (hasFlag(tgt, 'root')) m += 0.5;
    else if (tgt.auras.some((a) => a.debuff && a.mods && a.mods.speed < 1)) m += 0.25;
  }
  if (T.sealFate && src.finisherCp >= 5) m += 0.2;
  if (T.dawnAns && ab === 'p_strike' && src === op && hasAuraId(op, 'dawnans')) m += T.dawnAns; // Dawn's Answer
  if (T.pinned && pinnedBy(tgt, src)) m += T.pinned; // Pinned Prey
  if (typeof beastBonus === 'function') m += beastBonus(tgt); // the bestiary: creatures you know well
  // a pet master fights through the pet: while it lives, the master's own blows give way (the pet trees' first talents)
  if (T.lead && src.kind === 'player' && op.pet && op.pet.alive) m *= 1 - Math.min(0.85, T.lead);
  return m;
}

function talentCrit(c) { return c.kind === 'player' && AB_CTX ? tal(c, 'crit_' + AB_CTX) : 0; }

function hasAuraId(u, id) { for (const a of u.auras) if (a.id === id) return true; return false; }
// Pinned Prey: a creature this rogue's Pinning Shuriken has marked takes its next Gouging
// Strike as a critical hit (meleeStrike), with more damage (talentDamageMult).
function pinnedBy(t, c) {
  if (AB_CTX !== 'r_gouge' || !t || !tal(c, 'pinned')) return false;
  for (const a of t.auras) if (a.id === 'pinned' && a.src === c) return true;
  return false;
}

// Static Build-up: Nature hits other than Lightning Bolt (and its echoes, damage over time,
// gear procs and relics) build charges; enough of them make the next Lightning Bolt instant and
// free. No charge builds while one waits or while Squall Line already makes bolts instant.
function staticCharge(op, o) {
  if (o.dot || o.echo || o.proc || o.relic || AB_CTX === 's_bolt' || hasAuraId(op, 'static_up') || hasAuraId(op, 'stormeye')) return;
  op.staticN = (op.staticN || 0) + 1;
  if (op.staticN < Math.max(3, 6 - op.T.staticN)) return;
  op.staticN = 0;
  addAura(op, { id: 'static_up', name: 'Static Build-up', dur: 10, instant: 's_bolt', free: 1, desc: 'Your next Lightning Bolt is instant and costs no mana.', icon: ['bolt', '#80c0ff', '#102040'] }, op);
  ftext(op, 'Static Build-up!', '#a0d0ff', 0.9);
}

// Kindled Faith: every few Hallowed Bolts that land make the next Mend instant, and the bolt that
// does gives back part of its cost (ECHO_REFUND). The count goes on while one waits, so a Mend saved
// for later stays ready.
function kindleCharge(op) {
  op.kindleN = (op.kindleN || 0) + 1;
  if (op.kindleN < Math.max(2, 5 - op.T.kindle)) return;
  op.kindleN = 0;
  if (op.resType === 'mana') op.res = Math.min(op.st.maxRes, op.res + playerCost(op, ABIL.pr_bolt) * ECHO_REFUND);
  addAura(op, { id: 'kindle_up', name: 'Kindled Faith', dur: 10, instant: 'pr_mend', desc: 'Your next Mend is instant.', icon: ['heart', '#ffe0a0', '#804020'] }, op);
}

// Marrow Splinters: a Bone Lance bursts into splinters that strike every enemy behind its
// target, on its footing, within 300 px, that is already in the fight. A creature standing idle
// behind is spared: the splinters of a first-row talent must not pull the next camp into every
// fight (a Deathcaller died 50-70 times on the road to 30 when they did, and 2-6 times since).
function splinterBehind(op, tgt, amt) {
  const dir = Math.sign(tgt.x - op.x) || op.facing, hit = [];
  for (const e of Game.units) {
    if (e === tgt || !e.alive || e.kind === 'totem' || !isHostile(op, e) || !sameLevel(tgt, e) || (e.kind === 'mob' && e.state !== 'chase')) continue;
    const d = (e.x - tgt.x) * dir;
    if (d >= 0 && d <= 300) hit.push(e); // one standing at its very spot (a pack bunches up) is struck too
  }
  for (const e of hit) {
    spawnFx('drain', tgt.x, tgt.y - tgt.h * 0.5, { tx: e.x, ty: e.y - e.h * 0.5, color: SCHOOL_COLOR.shadow });
    dealDamage(op, e, amt, 'shadow', { splinter: true });
  }
}

// Locust Queen: when a creature carrying the necromancer's Plague Swarm dies (killUnit),
// the swarm leaps to up to two enemies near it that carry none, at full strength.
function swarmLeap(c, dead) {
  let n = 0;
  withAbCtx('wl_swarm', () => {
    for (const e of enemiesNear(c, dead.x, 160, 0, dead)) {
      if (n >= 2) break;
      if (e === dead || e.kind !== 'mob' || e.summoner === dead || hasAuraId(e, 'swarm')) continue; // its servants crumble with it
      addAura(e, makeSwarmAura(c), c);
      spawnFx('drain', dead.x, dead.y - dead.h * 0.5, { tx: e.x, ty: e.y - e.h * 0.5, color: '#a0d040' });
      if (typeof spellFxCast === 'function') spellFxCast(c, ABIL.wl_swarm, e);
      n++;
    }
  });
}

// Seething: every ability that spends Rage stokes a Warrior's fury, and its attacks quicken for
// SEETHE_DUR seconds (executeAbility). Spending is what feeds it, so a Warrior fights as it always
// would: the old rule (faster while Rage was held at 60) made holding Rage cost more than it gave.
const SEETHE_DUR = 6;
function stokeSeething(p) {
  const v = tal(p, 'seethe');
  if (!(v > 0) || p.resType !== 'rage') return;
  const a = p.auras.find((x) => x.id === 'seethe');
  if (a) { a.dur = a.max = SEETHE_DUR; a.mods.haste = 1 + v; return; }
  addAura(p, { id: 'seethe', name: 'Seething', dur: SEETHE_DUR, mods: { haste: 1 + v }, tal: 'w_fury', desc: 'Spent Rage quickens your attacks.', icon: ['fist', '#e05030', '#300800'] }, p);
}

// After a hit landed: leech, procs and capstones.
function talentAfterHit(src, tgt, amt, raw, school, o) {
  const op = talentOwner(src);
  if (!op || !op.T || !op.alive) return;
  const T = op.T;
  if (src === op) {
    const leech = T['leech_' + school] || 0;
    if (leech && amt > 0) healUnit(op, op, amt * leech, { hot: true });
    if (T.swiftmend && AB_CTX === 'd_tempest') healUnit(op, op, amt * 0.2, { hot: true });
    if (T.primal && op.form === 'bear' && o.crit) healUnit(op, op, op.st.maxHp * 0.05 * (o.share || 1), { hot: true });
    if (T.sealFate && AB_CTX === 'r_gouge' && o.crit) addCombo(op, 1);
    if (T.r_cutsm && AB_CTX === 'r_cuts' && o.crit && !o.echo && !o.proc) addCombo(op, 1); // Thousand Cuts
    if (T.staticN && school === 'nature') staticCharge(op, o);
    if (T.kindle && AB_CTX === 'pr_bolt' && !o.dot && !o.nova && !o.echo && !o.proc && !o.relic) kindleCharge(op);
    // Steady Draw: every auto shot that lands takes time off Quick Shot's cooldown
    if (T.steady && o.auto && op.cds.h_quick > 0) op.cds.h_quick = Math.max(0, op.cds.h_quick - T.steady * (o.share || 1));
    if (T.splinter && AB_CTX === 'wl_bolt' && !o.dot && !o.splinter && !o.echo && !o.proc && !o.relic) splinterBehind(op, tgt, raw * T.splinter);
    // Hunter's Instinct: a Bola Shot that lands throws a Blazing Snare under its target, once every 10 sec
    if (T.snareBola && AB_CTX === 'h_hobble' && !o.dot && !o.relic && Game.t >= (op.snareReady || 0)) { op.snareReady = Game.t + 10; withAbCtx('h_trap', () => ABIL.h_trap.run(op, tgt)); }
    if (T.ignite && school === 'fire' && o.crit && !o.dot && tgt.alive) {
      addAura(tgt, { id: 'ignite', name: 'Smolder', ab: 'ignite', dur: 4, tick: 2, debuff: 1, school: 'fire', perTick: (amt * 0.5) / 2, icon: ['flame', '#ffe040', '#602000'] }, op);
    }
    if (T.nightfall && o.dot && school === 'shadow' && Math.random() < 0.15 && !op.auras.some((a) => a.id === 'nightfall')) {
      addAura(op, { id: 'nightfall', name: "Night's Harvest", dur: 12, instant: 'wl_bolt', icon: ['moon', '#a060ff', '#200040'] }, op);
      ftext(op, "Night's Harvest!", '#c080ff', 0.9);
    }
    // Echoing Thunder: a Lightning Bolt, or any strike of a Skyfall Chain, may strike again, and
    // each echo gives back part of a Lightning Bolt's cost (ECHO_REFUND)
    if (T.overload && (AB_CTX === 's_bolt' || AB_CTX === 's_fork') && !o.echo && Math.random() < 0.35) {
      setTimeout0(0.25, () => {
        if (!tgt.alive || !op.alive) return;
        spawnFx('lightning', tgt.x, tgt.y - 260, { tx: tgt.x, ty: tgt.y - tgt.h * 0.5 });
        dealDamage(op, tgt, raw * 0.7, 'nature', { echo: true, crit: Math.random() < op.st.scrit });
        if (op.resType === 'mana') op.res = Math.min(op.st.maxRes, op.res + playerCost(op, ABIL.s_bolt) * ECHO_REFUND);
      });
    }
    // Seedfall: a Thornshot may plant a free Starseed, and gives back part of its own cost when it does
    if (T.eclipse && AB_CTX === 'd_thorn' && !o.dot && Math.random() < 0.35) {
      if (op.resType === 'mana') op.res = Math.min(op.st.maxRes, op.res + playerCost(op, ABIL.d_thorn) * ECHO_REFUND);
      setTimeout0(0.15, () => { if (tgt.alive && op.alive) withAbCtx('d_moon', () => ABIL.d_moon.run(op, tgt)); });
    }
    if (T.holyNova && AB_CTX === 'pr_bolt' && !o.nova && !o.dot && !o.relic) { // (not off a relic's splash: the two would feed each other forever)
      spawnFx('ring', tgt.x, tgt.y - 20, { color: SCHOOL_COLOR.holy, r: 95 });
      for (const e of enemiesNear(op, tgt.x, 95, 0, tgt)) if (e !== tgt) dealDamage(op, e, raw * 0.35, 'holy', { nova: true });
    }
    if (!o.dot && !o.proc && !o.echo && !o.nova && !o.splinter && amt > 0) gearProcs(op, tgt, T, o.share || 1);
  } else if (src.kind === 'pet' && amt > 0) {
    if (T.spiritBond) healUnit(op, op, amt * 0.15, { hot: true });
    // Swift Recall, Swift Raising: the pet's blows give its master mana back
    if (T.petMana && op.resType === 'mana' && !o.dot) op.res = Math.min(op.st.maxRes, op.res + op.st.maxRes * T.petMana);
  }
}

// Legendary gear: a 15% chance on a direct hit, each proc at most every 3 sec.
function gearProcs(p, tgt, T, share = 1) {
  for (const id in GEAR_PROCS) {
    const v = T['gx_' + id];
    if (!v) continue;
    p.gxReady = p.gxReady || {};
    if (Game.t < (p.gxReady[id] || 0) || Math.random() >= 0.15 * share) continue; // a strike: its share of a blow's odds
    p.gxReady[id] = Game.t + 3;
    const pr = GEAR_PROCS[id];
    const ty = tgt.y - tgt.h * 0.5;
    withAbCtx(null, () => {
      if (id === 'life') { healUnit(p, p, v * 1.2, { hot: true }); spawnFx('glow', p.x, p.y, { color: '#60ff80' }); return; }
      if (!tgt.alive) return;
      if (id === 'storm') spawnFx('lightning', tgt.x, tgt.y - 260, { tx: tgt.x, ty });
      else spawnFx('burst', tgt.x, ty, { color: SCHOOL_COLOR[pr.school] });
      const dealt = dealDamage(p, tgt, v, pr.school, { proc: true, crit: Math.random() < p.st.scrit });
      if (id === 'frost' && tgt.alive) addAura(tgt, { id: 'gx_chill', name: 'Winterfang', dur: 4, debuff: 1, mods: { speed: 0.6 }, icon: ['frost', '#c0f0ff', '#2060a0'] }, p);
      if (id === 'shadow' && dealt > 0) healUnit(p, p, dealt, { hot: true });
      if (id === 'dawn' && dealt > 0) healUnit(p, p, dealt * 0.5, { hot: true });
    });
  }
}

// When a player takes damage: Marrow Ward, Grit, Searing Halo.
function talentOnHurt(p, src, amt, o) {
  const T = p.T || {};
  if (T.soulLink && p.pet && p.pet.alive && amt > 1) {
    const share = Math.round(amt * 0.25);
    const an = p.pet.anim; // a share is not a blow: it only flashes, like a tick (and never cuts a recoil short)
    p.pet.hp -= share; if (!(an.hurt > 0 && an.hurtK)) { an.hurt = 0.18; an.hurtK = 0; }
    if (p.pet.hp <= 0) killUnit(p.pet, src);
    amt -= share;
  }
  return amt;
}
function talentAfterHurt(p, src, o) {
  const T = p.T || {};
  if (!p.alive) return;
  raceAfterHurt(p, src, o);
  if (T.secondWind && p.hp < p.st.maxHp * 0.3 && Game.t >= (p.swReady || 0)) {
    p.swReady = Game.t + 45;
    addAura(p, { id: 'secondwind', name: 'Grit', dur: 6, tick: 1, perTickHeal: p.st.maxHp * 0.05, icon: ['heart', '#ff6060', '#401010'] }, p);
    ftext(p, 'Grit!', '#80ff80', 1);
  }
  if (T.retAura && o.melee && src && src.alive && src.kind === 'mob') {
    withAbCtx(null, () => dealDamage(p, src, 3 + 1.6 * p.level + p.st.sp * 0.12, 'holy', {}));
  }
}

// When the player (or their pet/totem) kills a creature.
function talentOnKill(p) {
  const T = p.T || {};
  raceOnKill(p);
  if (T.rampage) { addAura(p, { id: 'rampage', name: 'Red Tide', dur: 12, mods: { dmg: 1.2, haste: 1.2 }, icon: ['star', '#ff3010', '#300000'] }, p); }
  if (T.spiritTap) {
    healUnit(p, p, p.st.maxHp * 0.15, { hot: true });
    if (p.resType === 'mana') p.res = Math.min(p.st.maxRes, p.res + p.st.maxRes * 0.15);
  }
  if (T.exec && AB_CTX === 'w_finish') { p.res = Math.min(p.st.maxRes, p.res + 20); ftext(p, '+20 Rage', '#ff6040', 0.9); }
}

// Weapon swing procs.
function talentSwingProc(p, t, share = 1) {
  const T = p.T || {};
  if (!t || !t.alive) return;
  if (T.sealCmd && Math.random() < 0.3 * share) {
    spawnFx('burst', t.x, t.y - t.h * 0.5, { color: SCHOOL_COLOR.holy });
    withAbCtx('seal', () => spellDamage(p, t, ((p.st.wmin + p.st.wmax) / 2 + (p.st.ap / 14) * p.st.wspd * (p.st.grip || 1)) * 0.7, 'holy', { canCrit: true }));
  }
  if (T.stormstrike && Math.random() < 0.35 * share) {
    spawnFx('lightning', p.x + p.facing * 10, p.y - 50, { tx: t.x, ty: t.y - t.h * 0.5 });
    withAbCtx('storm', () => spellDamage(p, t, 6 + 3.2 * p.level + p.st.sp * 0.3, 'nature', { canCrit: true }));
  }
}

// Aura hook: talents that change a new aura cast by the player.
function talentAuraHook(t, a, src) {
  const T = src.T;
  if (a.ab && a.dur < 100) { const d = T['dur_' + a.ab] || 0; if (d) { a.dur += d; a.max = a.dur; } }
  if (a.absorb > 0 && t === src && T.absorb) a.absorb *= 1 + T.absorb;
  if (a.thorns) { a.thorns *= 1 + (T.thorns || 0); a.charges += T.charges || 0; }
  if (a.id === 'blur' && T.adrenaline) { a.mods.haste = 2; a.energyX = 2; }
}
function talentAfterAura(t, a, src) {
  const T = src.T;
  if (T.swiftmend && a.ab === 'd_bloom' && a.perTickHeal) healUnit(src, t, a.perTickHeal * (a.dur / a.tick) * 0.5, {});
}

// Vanishing Act: Smoke Veil in combat makes every creature fighting you lose track of you.
function talentVanish(p) {
  for (const m of Game.units) {
    if (m.kind !== 'mob' || !m.alive || !m.threat || !m.threat.has(p)) continue;
    m.threat.delete(p);
    const left = [...m.threat.keys()].filter((k) => k && k.alive);
    if (!left.length) { m.state = 'idle'; m.cast = null; m.tele = null; m.wanderT = 0; m.threat.clear(); }
  }
  p.combatT = -99; p.autoAttack = false;
  spawnFx('blink', p.x, p.y - 30, {});
}

function linkRequirement(p, t) {
  if (t.kind !== 'link') return null;
  const missing = t.abs.filter(id => !talentRank(p, 'sk_' + id));
  return missing.length ? 'Learn ' + missing.map(id => ABIL[id].name).join(' and ') + ' first' : null;
}

function triggerSkillLink(p, source) {
  const seconds = tal(p, 'link_' + source);
  if (!seconds) return;
  const target = TALENT_BY_ID['link_' + source].abs[1];
  if (p.cds[target] > 0) {
    const cut = Math.min(p.cds[target], seconds);
    p.cds[target] -= cut;
    if (typeof ftext === 'function') ftext(p, ABIL[target].name + (p.cds[target] ? ' −' + (+cut.toFixed(1)) + 's' : ' ready'), '#81ead8', 0.75);
  }
}

// Stage the deduction on a copy so removing a prerequisite never resets the build.
function refundTalent(p, id) {
  const err = talentSetBlock(p);
  if (err) return err;
  const t = TALENT_BY_ID[id], ranks = { ...p.talents };
  if (!t || t.cls !== p.cls || !nodeSpent(t, ranks[id] || 0)) return 'No paid ranks';
  if (!--ranks[id]) delete ranks[id];
  if (!talentsValid({ ...p, talents: ranks })) return 'Refund dependent upgrades, links or higher tiers first';
  p.talents = ranks;
  clearTalentAuras(p);
  applyTalents(p);
  return null;
}
