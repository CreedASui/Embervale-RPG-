'use strict';
// The player character: creation, stats, abilities, auto-attack, regen, levels, bags.

function newCharacter(name, race, cls, skin, hair, hairStyle, body, facialHair) {
  const gear = starterGear(cls);
  const bags = new Array(BACKPACK).fill(null);
  bags[0] = makePotion('hp1', 3);
  if (CLASSES[cls].res === 'mana') bags[1] = makePotion('mp1', 2);
  const first = CLASSES[cls].abilities[0].id;
  return {
    id: uid(), name, race, cls, skin, hair, hairStyle: hairStyle || 'default', facialHair: facialHair || 'default', body: body === 'f' ? 'f' : 'm', level: 1, xp: 0, money: 0,
    screen: FACTIONS[RACES[race].faction].start, x: 150, hp: null, res: null,
    equip: gear, bags, bagSlots: new Array(BAG_SLOTS).fill(null), prof: {}, tools: {}, qitems: {}, quests: {}, done: [], hubs: [FACTIONS[RACES[race].faction].start], lastHub: FACTIONS[RACES[race].faction].start,
    petAlive: false, created: Date.now(), played: 0, kills: 0, deaths: 0, intro: false, era: 2,
    ranks: { [first]: 1 }, rankV: 2, treeV: SKILL_TREE_V, talents: { ['sk_' + first]: 1 }, slots: [first, null, null, null], taught: { tip: 1 },
  };
}

// Coach tips (UI.coach): one-line hints, each shown the first time its moment comes. They are kept in
// ch.taught beside the danger warnings: 'tip' is 1 for a hero who gets them (one made since they came)
// and 0 for one who had already played before (set on its first start since: it needs no tips), and
// 'tip:<id>' marks one shown.
function coachStart(ch) { const T = ch.taught || (ch.taught = {}); if (T.tip == null) T.tip = ch.intro ? 0 : 1; }
function coachDue(ch, id) { const T = ch && ch.taught; return !!(T && T.tip && !T['tip:' + id]); }
function coachMark(ch, id) { (ch.taught || (ch.taught = {}))['tip:' + id] = 1; }

// The world was stretched from 20 to 25 levels when the cap rose to 30: an older
// character moves to the level its zone now has, keeping its place in the story.
const ERA2_LEVEL = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 17, 18, 19, 21, 22, 23, 24];
function migrateEra(ch) {
  if (ch.era >= 2) return;
  ch.era = 2;
  const L = ERA2_LEVEL[ch.level] || ch.level;
  if (L !== ch.level) { ch.level = L; ch.xp = 0; ch.hp = null; ch.res = null; ch.eraNote = true; }
}

function makePlayer(ch) {
  migrateEra(ch);
  migrateBags(ch);
  migrateTraining(ch);
  migrateTalentSets(ch);
  migrateSkillTree(ch);
  for (const it of [...Object.values(ch.equip || {}), ...(ch.bags || []), ...(ch.bank || [])]) { migrateWeapon(it); migrateItemName(it); }
  // legendaries from before they were all named become the unique nearest to them
  for (const it of [...Object.values(ch.equip || {}), ...(ch.bags || [])]) migrateLegendary(it, ch.cls);
  // gear from before Spell Power and Attack Power gains them: worn pieces for this class, the rest for whoever wears them
  for (const it of Object.values(ch.equip || {})) migratePower(it, ch.cls);
  for (const it of ch.bags || []) migratePower(it);
  if (typeof Bank !== 'undefined') { const slots = Bank.load(); if (slots.map(migrateItemName).some(Boolean)) Bank.save(slots); }
  if (typeof Bank !== 'undefined') { const slots = Bank.load(); if (slots.some((it) => it && it.kind === 'equip' && (!it.pw || (it.q >= 5 && !it.uq && !it.relic)))) { for (const it of slots) { migrateLegendary(it); migratePower(it); } Bank.save(slots); } }
  // a staff needs both hands now: what the other hand held goes back to the bags
  // (with no room there it stays where it is, idle, until a later visit finds room)
  if (ch.equip && isTwoHand(ch.equip.weapon) && ch.equip.offhand) {
    const i = (ch.bags || []).indexOf(null);
    if (i >= 0) { ch.handsNote = ch.equip.offhand.name; ch.bags[i] = ch.equip.offhand; ch.equip.offhand = null; }
  }
  // recruit weapons from before starter looks existed take the plain look too
  for (const it of [...Object.values(ch.equip || {}), ...(ch.bags || [])]) if (it && it.slot === 'weapon' && /^Recruit's/.test(it.name || '') && !it.look) it.look = it.sub;
  for (const it of [...Object.values(ch.equip || {}), ...(ch.bags || [])]) if (it && it.slot === 'weapon' && /^Recruit's/.test(it.name || '') && it.look === it.sub && typeof RECRUIT_LOOKS !== 'undefined' && RECRUIT_LOOKS[it.sub]) it.look = RECRUIT_LOOKS[it.sub];
  // rogues from before dual wielding (new ones start with one dagger) get a plain blade for the empty off hand, once
  if (ch.cls === 'rogue' && ch.equip && !ch.dwGiven) {
    ch.dwGiven = 1;
    if ((ch.level || 1) > 1 && !ch.equip.offhand && !isTwoHand(ch.equip.weapon)) { const d = genEquip({ ilvl: Math.max(1, (ch.level || 1) - 3), q: 1, cls: 'rogue', slot: 'weapon', sub: 'dagger', rng: makeRng('dw' + ch.id) }); d.look = 'dagger'; ch.equip.offhand = d; }
  }
  const p = baseUnit('player', {
    ch, name: ch.name, race: ch.race, cls: ch.cls, skin: ch.skin, hair: ch.hair, hairStyle: ch.hairStyle || 'default', facialHair: ch.facialHair || 'default', body: ch.body === 'f' ? 'f' : 'm',
    level: ch.level, xp: ch.xp, money: ch.money, equip: ch.equip, bags: ch.bags, qitems: ch.qitems,
    quests: ch.quests, done: new Set(ch.done), hubs: new Set(ch.hubs), lastHub: ch.lastHub,
    petAlive: ch.petAlive, x: ch.x || 150, resType: CLASSES[ch.cls].res, cp: 0, form: null,
    autoAttack: false, potionCd: 0, lastSpendT: -99, kills: ch.kills || 0, deaths: ch.deaths || 0,
    talents: Object.assign({}, ch.talents || {}), ranks: Object.assign({}, ch.ranks), slots: ch.slots.slice(),
    bagSlots: ch.bagSlots, prof: Object.assign({}, ch.prof || {}), tools: Object.assign({}, ch.tools || {}),
    tonic: ch.tonic && ELIXIRS[ch.tonic.eid] && ch.tonic.left > 0 ? Object.assign({}, ch.tonic) : null,
    meal: ch.meal && FOODS[ch.meal.fid] && ch.meal.left > 0 ? Object.assign({}, ch.meal) : null,
    rep: Chron.get().rep, shards: ch.shards || 0, riftTier: ch.riftTier || 0, recipes: Object.assign({}, ch.recipes || {}),
  });
  const look = RACES[ch.race].look;
  p.w = 30 * (look.w || 1) * US; p.h = 62 * (look.h || 1) * US;
  applyTalents(p);
  recalcPlayer(p);
  p.hp = ch.hp == null ? p.st.maxHp : Math.min(ch.hp, p.st.maxHp);
  p.res = p.resType === 'rage' ? 0 : ch.res == null ? p.st.maxRes : Math.min(ch.res, p.st.maxRes);
  if (p.hp <= 0) p.hp = Math.round(p.st.maxHp * 0.5);
  return p;
}

// Recompute stats after level/gear/form changes, keeping hp/res proportional.
function recalcPlayer(p, keepPct) {
  const old = p.st;
  if (p.kind === 'player' && typeof talentFx === 'function') p.T = talentFx(p);
  p.st = computeStats(p);
  if (old && keepPct) {
    p.hp = Math.max(1, Math.round((p.hp / old.maxHp) * p.st.maxHp));
  }
  if (old) { p.hp = Math.min(p.hp, p.st.maxHp); p.res = Math.min(p.res, p.st.maxRes); }
}

function playerAbilities(p) { return CLASSES[p.cls].abilities; }

function resName(p) { return { mana: 'mana', rage: 'rage', energy: 'energy' }[p.resType]; }

function validEnemy(p, t) { return t && t.alive && t.kind === 'mob' && Game.units.includes(t); }

// Choose a target in front of the player (or nearest overall), among the creatures on the player's
// own footing. One on another ledge is chosen only when it is already in the fight, and then last;
// to pick a calm one up there, tap it or use the target button.
function autoTarget(p, range) {
  let best = null, bd = 1e9;
  for (const u of Game.units) {
    if (u.kind !== 'mob' || !u.alive) continue;
    const dx = u.x - p.x, d = Math.abs(dx);
    if (range && d > range) continue;
    const level = sameLevel(p, u);
    if (!level && u.state !== 'chase') continue;
    const score = d + (sign(dx) === p.facing ? 0 : 260) - (u.state === 'chase' ? 120 : 0) + (level ? 0 : 600);
    if (score < bd) { bd = score; best = u; }
  }
  return best;
}

function setTarget(p, t) {
  if (p.target === t) return;
  p.target = t;
  if (t) SFX.play('target');
}

function cycleTarget(p) {
  // nearest first: those fighting on the player's footing, then calm ones there, then those fighting on
  // other ledges, then calm ones up there
  const far = (u) => Math.abs(u.x - p.x) + (u.state === 'chase' ? 0 : 2000) + (sameLevel(p, u) ? 0 : 10000);
  const list = Game.units.filter((u) => u.kind === 'mob' && u.alive).sort((a, b) => far(a) - far(b));
  if (!list.length) { setTarget(p, null); return; }
  const i = list.indexOf(p.target);
  setTarget(p, list[(i + 1) % list.length]);
}

function abilityRange(ab) { return ab.range === 'melee' ? 'melee' : ab.range || 0; }

function checkRange(p, ab, t) {
  const r = abilityRange(ab);
  if (r === 'melee') return inMelee(p, t) ? null : 'Out of range';
  if (r > 0 && Math.abs(t.x - p.x) > r) return 'Out of range';
  if (ab.minRange && Math.abs(t.x - p.x) < ab.minRange) return 'Too close';
  return null;
}

// The ability queue: a press this close to the end of a cast or a cooldown waits for it (always during the
// global cooldown, which lasts 1 s), and is dropped if it has not fired within QUEUE_LIFE. The skill wheel
// rings the waiting button.
const QUEUE_LEAD = 0.35, QUEUE_LIFE = 1.1;
function queueAbility(p, ab) { p.queued = ab; p.queuedT = Game.t; }
function runQueue(p) {
  const q = p.queued;
  if (!q) return;
  if (Game.t - (p.queuedT || 0) > QUEUE_LIFE || (hasFlag(p, 'stun') && !q.ignoreCC) || hasFlag(p, 'fear')) { p.queued = null; return; }
  if ((q.offGcd || p.gcd <= 0) && !p.cast && !actWinding(p) && !((p.cds[q.id] || 0) > 0)) { p.queued = null; useAbility(p, q); }
}

// Only immediate, offensive pulses need contact. Ground zones, buffs and mixed
// shield/heal abilities are still useful before enemies arrive.
const CONTACT_RADIUS = { w_slam:120, r_whirl:100, pr_terrify:130, m_burst:115, d_tempest:135 };
function useAbility(p, ab) {
  if (!p.alive || Game.mode !== 'play' || Game.transition) return;
  if (!knowsAbility(p, ab)) return UI.error(p.level < ab.lvl ? `${ab.name} is learned in the Skill Tree from level ${ab.lvl}` : `Learn ${ab.name} in the Skill Tree`, 'ab:' + ab.id);
  if (!ab.ignoreCC && hasFlag(p, 'stun')) return UI.error('You are stunned', 'ab:' + ab.id);
  if (hasFlag(p, 'fear')) return UI.error('You are terrified', 'ab:' + ab.id);
  // Smoke Veil pressed again while veiled steps back out of it (its cooldown runs on from the veiling)
  if (ab.id === 'r_shroud' && hasFlag(p, 'stealth')) { removeAura(p, 'stealth'); if (p.queued === ab) p.queued = null; return; }
  // A press near the end of a cast, a cooldown or the global cooldown is kept (queueAbility) and fires the
  // moment it can; one made earlier is refused as before. A gathering or the portal never queues anything.
  if (p.cast) {
    if (p.cast.ab === ab && (ab.cd || p.cast.total - p.cast.el > QUEUE_LEAD)) return;
    if (!p.cast.gather && p.cast.ab && p.cast.total - p.cast.el <= QUEUE_LEAD) return queueAbility(p, ab);
    return UI.error('You are busy', 'ab:' + ab.id);
  }
  if (actWinding(p)) return p.act.ab === ab ? undefined : queueAbility(p, ab); // a move winding up: the press is kept for after it
  const cdl = p.cds[ab.id] || 0;
  if (cdl > 0) return cdl <= QUEUE_LEAD ? queueAbility(p, ab) : UI.error('That ability is not ready yet', 'ab:' + ab.id);
  if (!ab.offGcd && p.gcd > 0) return queueAbility(p, ab);
  const inst = instantAura(p, ab); // a cast it makes instant and free goes off even with too little left
  const cost = inst && inst.free ? 0 : playerCost(p, ab);
  if (p.res < cost && !(ab.toggle && p.form)) return UI.error(`Not enough ${resName(p)}`, 'res');
  if (ab.outOfCombat && inCombat(p) && !(ab.id === 'r_shroud' && tal(p, 'ambush') && Game.t >= (p.vanishReady || 0))) return UI.error(ab.id === 'r_shroud' && tal(p, 'ambush') ? 'Vanishing Act is not ready yet' : 'Cannot do that while in combat', 'ab:' + ab.id);

  let t = p;
  const needsEnemy = ab.target !== 'self' && abilityRange(ab) !== 0;
  if (needsEnemy) {
    t = validEnemy(p, p.target) ? p.target : null;
    // A melee ability never fizzles on a far target while something stands in reach: it lands on the
    // closest creature in reach (the chosen target keeps it when it is in reach itself).
    if (abilityRange(ab) === 'melee' && !(t && inMelee(p, t))) {
      let near = null;
      for (const u of Game.units) if (u.kind === 'mob' && u.alive && inMelee(p, u) && (!near || Math.abs(u.x - p.x) < Math.abs(near.x - p.x))) near = u;
      if (near) { t = near; setTarget(p, t); }
    }
    if (!t) { t = autoTarget(p, abilityRange(ab) === 'melee' ? 140 : abilityRange(ab)); if (t) setTarget(p, t); }
    if (!t) return UI.error('No target', 'ab:' + ab.id);
    const err = checkRange(p, ab, t);
    if (err) return UI.error(err, 'ab:' + ab.id);
    p.facing = sign(t.x - p.x) || p.facing;
  }
  const radius = CONTACT_RADIUS[ab.id];
  if (radius && !enemiesNear(p,p.x,radius,1).length) return UI.error('No enemies nearby','ab:'+ab.id);
  if (ab.can) { const err = ab.can(p, t); if (err) return UI.error(err, 'ab:' + ab.id); }
  if (p.form && !ab.toggle && !ab.inForm) setForm(p, null); // Ancient Maul is the form's own blow

  if (ab.cast) {
    if (inst) {
      if (!inst.keep) removeAura(p, inst.id); // a window (Squall Line) lasts its time out
      if (inst.id === 'pom') p.pomReady = Game.t + 20;
      if (!ab.offGcd) p.gcd = 1;
      actOrExecute(p, ab, t, !!inst.free);
      return;
    }
    p.cast = { ab, t, el: 0, total: playerCast(p, ab) / (aMod(p, 'haste') * raceHaste(p)) };
    if (!ab.offGcd) p.gcd = 1;
    SFX.castStart(ab.school, p.cast.total);
    return;
  }
  if (!ab.offGcd) p.gcd = 1;
  actOrExecute(p, ab, t);
}

// ---- skill moves (js/data/moves.js): the body acts the ability out and it goes off on the impact
function moveOf(p, ab) { return !p.form && typeof SKILL_MOVE !== 'undefined' && SKILL_MOVE[ab.id] ? MOVES[SKILL_MOVE[ab.id]] : null; }
function actWinding(p) { return !!(p.act && !p.act.fired); }
function actOrExecute(p, ab, t, free, fromCast) {
  const m = moveOf(p, ab);
  if (!m) return executeAbility(p, ab, t, free);
  const from = fromCast ? m.h * m.dur : 0; // a cast was the wind-up: it releases at once, into the follow-through
  p.act = { ab, t, m, el: from, from, hit: m.h * m.dur, fired: false, free: !!free, dx: m.body ? moveBody(m, from / m.dur).dx : 0 };
  if (m.bow && usesBow(p)) { const a = p.anim; a.atk = Math.max(0, 0.5 - (p.act.hit - from) / SHOT_T); a.atkRate = 1 / SHOT_T; a.shot = true; a.nock = true; }
  // a move that dashes forward kicks dust up behind the heels as it goes
  if (m.body && !m.travel && moveBody(m, 1).dx >= 20 && !fromCast) moveFx(p, 'mv_dust', p.x - p.facing * 18, footY(p), 46, p.facing < 0);
  // its cost is set aside at the press, as an ability without a move pays it, so the bar shows what
  // is left (and what it would start next) during the wind-up; the impact puts it back and pays it
  if (p.act.hit > from && !free) { const c = playerCost(p, ab); if (!(ab.toggle && p.form) && c > 0 && p.res >= c) { p.res -= c; p.act.held = c; } }
  if (p.act.hit <= from) fireAct(p, p.act);
}
// A painted effect of a move (assets/fx/mv_*.webp), when its strip has loaded
function moveFx(p, id, x, y, h, flip) {
  if (typeof spellFx !== 'function' || !spellFx(id)) return;
  const m = SPELL_FX_META[id];
  Game.fx.push({ type: 'spell', ab: id, x, y, h, flip: !!flip, t: 0, life: m.life || 0.6 });
}
// The impact: the ability goes off (paid for and timed now). A target that fell meanwhile is traded for
// the next one in reach; with none left, the move just plays out.
function fireAct(p, a) {
  a.fired = true;
  if (a.held) { p.res = Math.min(p.st.maxRes, p.res + a.held); a.held = 0; } // the cost set aside at the press, paid now (or kept, if nothing goes off)
  const ab = a.ab;
  let t = a.t;
  if (!p.alive || (hasFlag(p, 'stun') && !ab.ignoreCC) || hasFlag(p, 'fear')) return;
  if (t && t !== p) {
    // Respect deliberate switches. A lost target must not pull an idle pack.
    if (!validEnemy(p,t)) {
      const next = p.target;
      if (!validEnemy(p,next) || checkRange(p,ab,next)) return;
      a.t = t = next;
    }
    if (ab.can && ab.can(p,t)) return UI.error(ab.can(p,t),'ab:'+ab.id);
    if (abilityRange(ab) === 'melee' && !inMelee(p,t)) return UI.error('Out of reach','ab:'+ab.id);
    p.facing = sign(t.x-p.x) || p.facing;
  }
  if (CONTACT_RADIUS[ab.id] && !enemiesNear(p,p.x,CONTACT_RADIUS[ab.id],1).length) return;
  if (!a.free && p.res < playerCost(p, ab) && !(ab.toggle && p.form)) return UI.error(`Not enough ${resName(p)}`, 'res');
  if (a.m.swing) p.anim.combo = a.m.swing[0][1]; // the blade's smear takes the swing's shape
  executeAbility(p, ab, t, a.free);
  if (a.m.land) { // the ground takes the blow: a painted quake at the feet, a jolt and flying grit
    const fy = footY(p), x = p.x + p.facing * (a.m.travel ? 0 : 14);
    moveFx(p, 'mv_quake', x, fy + 4, 62, p.facing < 0);
    burstParticles(x, fy - 4, '#c8b898', 6); shake(2.5);
  }
  if (a.m.smear) spawnFx('slash', p.x + p.facing * 14, p.y - p.h * 0.62, { color: SCHOOL_COLOR[ab.school] || '#ffffff', dir: p.facing, r: 40, w: 1.4, move: a.m.smear, life: 0.3 });
}
// A move under way: the hero travels as its keys say (never through the target, nor while rooted or
// stunned), and the ability goes off on the impact.
function updateAct(p, dt) {
  const a = p.act;
  if (!a) return;
  a.el += dt;
  const u = Math.min(1, a.el / a.m.dur);
  if (a.m.body && !a.m.travel) {
    const d = moveBody(a.m, u).dx - a.dx;
    a.dx += d;
    let step = d;
    const t = a.t && a.t !== p && a.t.alive ? a.t : null;
    if (step > 0 && t && sign(t.x - p.x) === p.facing) step = Math.min(step, Math.max(0, Math.abs(t.x - p.x) - reach(p, t) * 0.7));
    if (step && p.alive && !p.climb && !hasFlag(p, 'root') && !hasFlag(p, 'stun') && !p.mounted) shoveX(p, p.facing * step);
  }
  if (!a.fired && a.el >= a.hit) fireAct(p, a);
  if (a.el >= a.m.dur) p.act = null;
}

function executeAbility(p, ab, t, free) {
  const cost = free || (ab.toggle && p.form) ? 0 : playerCost(p, ab);
  const moved = moveOf(p, ab) && p.act && p.act.ab === ab; // the move is its animation, its wind-up already timed
  const cp0 = p.cp || 0;
  p.finisherCp = ab.finisher ? cp0 : 0;
  const ok = withAbCtx(ab.id, () => ab.run(p, t));
  p.finisherCp = 0;
  if (ok === false) return;
  triggerSkillLink(p, ab.id);
  SFX.ability(ab);
  if (typeof spellFxCast === 'function') spellFxCast(p, ab, t);
  p.lastSchool = ab.school;
  p.res = Math.max(0, p.res - cost);
  if (cost > 0 && p.resType === 'rage' && tal(p, 'seethe')) stokeSeething(p); // Seething
  if (ab.finisher && cp0 > 0 && tal(p, 'relentless')) p.res = Math.min(p.st.maxRes, p.res + tal(p, 'relentless') * cp0);
  if (ab.id === 'r_shroud' && tal(p, 'ambush') && inCombat(p)) { talentVanish(p); p.vanishReady = Game.t + 30; }
  if (p.resType === 'mana' && cost > 0) p.lastSpendT = Game.t;
  if (ab.cd) p.cds[ab.id] = playerCd(p, ab) - (moved ? p.act.el - p.act.from : 0); // counted from the press
  if (!ab.offGcd && !ab.cast && !moved) p.gcd = 1;
  const nightstep = ab.id === 'r_fang' && tal(p,'r_fangm') && hasFlag(p,'stealth');
  if (!nightstep && hasFlag(p,'stealth') && t !== p) removeAura(p,'stealth');
  if (t && t !== p && t.kind === 'mob') { p.autoAttack = !nightstep; enterCombat(p); }
  if (moved) { if (p.act.m.bow && usesBow(p)) startShot(p, false); }
  else if (ab.cast) p.anim.castDone = 0.25;
  else if (ab.range === 'melee') startSwing(p, null, SWING_HIT);
  if (!moved && ab.range !== 'melee' && !ab.cast) { if (usesBow(p) && t && t !== p && t.kind === 'mob') startShot(p, false); else p.anim.castDone = 0.3; }
}

function updateCast(p, dt) {
  const c = p.cast;
  if (!c) return;
  if (c.gather) {
    if (c.obj && !c.recall) { // chips fly as the pick lands; leaves as the sickle cuts
      const ore = c.obj.t === 'node' && c.obj.kind === 'ore', step = ore ? 0.6 : 0.35, at = ore ? 0.3 : 0.15;
      if (Math.floor((c.el - at) / step) !== Math.floor((c.el + dt - at) / step) && c.el + dt >= at) {
        const y = (c.obj.y || GROUND) - (ore ? 16 : 8);
        if (ore) { burstParticles(c.obj.x, y, '#ffe2a0', 4); burstParticles(c.obj.x, y, '#8f8a84', 3); SFX.play('gather'); shake(1.5); }
        else burstParticles(c.obj.x, y, c.obj.t === 'node' ? '#7ac050' : '#e8e0b0', 2);
      }
    }
    c.el += dt;
    if (c.el >= c.total) { p.cast = null; if (c.recall) finishRecall(p, c.recall); else finishGather(p, c.obj); }
    return;
  }
  if (c.t !== p && !validEnemy(p,c.t)) { p.cast = null; UI.error('Target died', 'target'); return; }
  c.el += dt;
  if (c.el >= c.total) {
    p.cast = null;
    if (c.t !== p) {
      const err = checkRange(p, Object.assign({}, c.ab, { range: c.ab.range === 'melee' ? 'melee' : (c.ab.range || 0) * 1.1 }), c.t);
      if (err) return UI.error(err, 'target');
    }
    const cost = playerCost(p, c.ab);
    if (p.res < cost) return UI.error(`Not enough ${resName(p)}`, 'res');
    actOrExecute(p, c.ab, c.t, false, true);
  }
}

// The portal button: a short channel, then you stand in the village of the zone you are in (or the
// last village you visited, if you have not found this zone's yet). Moving breaks it off.
function recallHub(p) {
  const z = Game.screen && ZONES[Game.screen.zone];
  return z && p.hubs.has(z.hub) ? z.hub : p.lastHub;
}
function startRecall(p) {
  if (!p.alive || Game.transition || UI.blocking()) return;
  if (p.cast && p.cast.recall) return;
  if (inCombat(p)) return UI.error('Cannot do that while in combat', 'recall');
  if (p.air || p.climb) return UI.error('Cannot do that right now', 'recall');
  const hub = recallHub(p);
  if (Game.screen.id === hub) return UI.error('You are already in ' + SCREENS[hub].name, 'recall');
  p.cast = { gather: true, recall: hub, el: 0, total: 2.5, name: 'Returning to ' + SCREENS[hub].name + '...' };
  SFX.play('gather');
}
function finishRecall(p, hub) {
  if (inCombat(p)) return UI.error('Cannot do that while in combat');
  spawnFx('summon', p.x, p.y, { color: '#8fb4ff' });
  Game.goScreen(hub, 120);
}

function cancelCast(p, msg) {
  if (!p.cast) return;
  p.cast = null;
  if (msg) UI.error(msg);
}

// The hero's attack animations. anim.atk runs 0..1 at anim.atkRate a second.
//  - a melee swing lasts SWING_T: the wind-up is its first quarter and the blow the next, so an
//    auto-attack starts it SWING_LEAD early and the damage lands in the middle of the blow
//  - a bow shot lasts SHOT_T: bow up, draw, loose at the half, bow down; an auto-shot starts
//    SHOT_LEAD early with an arrow on the string, a shot from an ability just brings the bow up
const SWING_T = 0.42, SWING_LEAD = 0.16, SHOT_T = 0.62, SHOT_LEAD = 0.31;
// A weapon's swing (its listed speed) is two strikes, each for half its damage: the same damage a
// second as one slow blow, with something landing about every second instead of every two to four.
// Everything a single blow gives (Rage, a Dawnknight's mana, a talent's or a legendary's chance) is
// given half per strike (o.share), so a strike is worth exactly its share of the swing.
const STRIKES = 2, STRIKE_SHARE = 1 / STRIKES;
// SWING_HIT: the phase an auto-attack's swing is in when its damage lands (about 0.38). An ability's
// blow lands at once, so its swing starts there instead of at a wind-up that would end after the
// number had shown.
const SWING_HIT = SWING_LEAD / SWING_T;
// SWING_CONTACT: the end of the blow, the blade level with the target's body (and the off hand's
// thrust at full reach). A landed blow jumps its swing there, so the hit-stop (see hitStop) holds the
// weapon where it meets the body.
const SWING_CONTACT = 0.5;
// hand 'off': the off-hand weapon's blow, a straight stab with the far arm.
// at: start the swing at this phase (never rewinding a swing already past it, short of its follow-through).
function startSwing(p, hand, at) {
  if (p.act) return; // a skill move is the body's animation now
  const a = p.anim, rate = 1 / (p.swingT || SWING_T);
  if (at != null) {
    const cur = a.atk >= 0 && !a.shot && a.atk <= 0.5 ? a.atk : 0;
    a.atk = Math.max(cur, at); a.off = hand === 'off'; a.atkRate = rate; a.shot = false; a.nock = false;
    return;
  }
  if (a.atk >= 0 && a.atk < 0.45 && !a.shot) return; // already winding up for this blow
  a.off = hand === 'off';
  a.atk = 0; a.atkRate = rate; a.shot = false; a.nock = false;
  // each blow of a chain is a different move: a chop, a rising cut, a thrust (drawHumanoid)
  if (hand !== 'off') a.combo = Game.t - (a.comboT || -9) < 2.5 ? ((a.combo || 0) + 1) % 3 : 0;
  if (hand !== 'off') a.comboT = Game.t;
}
// nock: the draw is shown from the start (the arrow leaves at the half). Without it the shot is
// already on its way, so the bow only comes up and goes down again.
function startShot(p, nock) {
  const a = p.anim;
  if (a.atk >= 0 && a.shot) { if (!nock && a.nock) { a.atk = Math.max(a.atk, 0.5); a.nock = false; } return; } // the drawn arrow is loosed now
  a.atk = nock ? 0 : 0.08; a.atkRate = 1 / SHOT_T; a.shot = true; a.nock = !!nock;
}
function usesBow(p) { return p.cls === 'hunter' && !p.form; }

// Basic attack button: start attacking the current/nearest target.
function startAttack(p) {
  if (!p.alive) return;
  let t = validEnemy(p, p.target) ? p.target : autoTarget(p, 460);
  if (!t) return UI.error('No target');
  setTarget(p, t);
  p.autoAttack = true;
  p.facing = sign(t.x - p.x) || p.facing;
}

function autoAttackInfo(p) {
  const a = CLASSES[p.cls].auto;
  if (p.form === 'bear') return { ranged: false };
  return a;
}

function updateAutoAttack(p, dt) {
  if (!p.autoAttack) return;
  const t = p.target;
  if (!validEnemy(p, t)) { p.autoAttack = false; return; }
  if (p.cast || !canAct(p)) return;
  const a = autoAttackInfo(p);
  const haste = aMod(p, 'haste') * raceHaste(p) * (1 + tal(p, 'haste'));
  const dual = !a.ranged && p.st.owspd;
  // a blow's pose takes no longer than the gap to the next strike of either hand (a fast pair of
  // daggers strikes every third of a second), and its wind-up shrinks with it
  const gap = (dual ? Math.min(p.st.wspd, p.st.owspd) / 2 : p.st.wspd) * STRIKE_SHARE / haste;
  p.swingT = clamp(gap * 0.9, 0.24, SWING_T);
  const lead = SWING_LEAD * p.swingT / SWING_T;
  p.swing -= dt * haste;
  // the off-hand weapon strikes on a timer of its own, half a beat after the main hand
  if (dual) {
    const ow = p.st.owspd * STRIKE_SHARE;
    p.swingOff = (p.swingOff == null ? ow * 0.5 : p.swingOff) - dt * haste;
    if (p.swingOff > 0) { if (p.swingOff <= lead && p.anim.atk < 0 && !p.climb && inMelee(p, t)) startSwing(p, 'off'); }
    else if (inMelee(p, t)) {
      if (p.vx === 0) p.facing = sign(t.x - p.x) || p.facing;
      p.swingOff = ow;
      meleeStrike(p, t, { auto: true, off: true, share: STRIKE_SHARE });
      SFX.play('swing'); enterCombat(p);
      if (!validEnemy(p, t)) return;
    } else p.swingOff = 0;
  } else p.swingOff = null;
  if (p.swing > 0) { // about to strike: begin the wind-up, or the draw of the bow, so it ends as the blow lands
    if (p.anim.atk < 0 && !p.climb) {
      if (a.ranged) { if (usesBow(p) && p.swing <= SHOT_LEAD && Math.abs(t.x - p.x) <= a.range) { if (p.vx === 0) p.facing = sign(t.x - p.x) || p.facing; startShot(p, true); } }
      else if (p.swing <= lead && inMelee(p, t)) startSwing(p);
    }
    return;
  }
  const share = STRIKE_SHARE;
  if (a.ranged) {
    if (Math.abs(t.x - p.x) > a.range) return;
    if (p.vx === 0) p.facing = sign(t.x - p.x) || p.facing;
    p.swing = p.st.wspd * share;
    if (usesBow(p)) startShot(p, false); else p.anim.castDone = 0.3;
    if (p.cls === 'hunter') {
      fireProjectile(p, t, 'arrow', (tt) => rangedStrike(p, tt, { auto: true, share }));
      if (tal(p, 'doubleShot') && Math.random() < 0.25 * share) setTimeout0(0.15, () => { if (validEnemy(p, t)) fireProjectile(p, t, 'arrow', (tt) => rangedStrike(p, tt, { auto: true, mult: 0.7, share })); });
    }
    else {
      const dmg = (rand(p.st.wmin, p.st.wmax) * 0.8 + p.level * 0.5) * share;
      fireProjectile(p, t, a.proj, (tt) => dealDamage(p, tt, dmg, a.school, { crit: Math.random() < p.st.scrit, share }));
    }
    enterCombat(p);
  } else {
    if (!inMelee(p, t)) return;
    if (p.vx === 0) p.facing = sign(t.x - p.x) || p.facing;
    p.swing = p.st.wspd * share;
    const done = meleeStrike(p, t, { auto: true, mult: 1, share });
    // a Dawnknight buys its spells with its blows: a strike that lands restores mana in step with
    // the weapon's speed (the main hand's only; a talent's extra strikes do not count)
    const sm = CLASSES[p.cls].swingMana;
    if (sm && done > 0 && p.resType === 'mana') p.res = Math.min(p.st.maxRes, p.res + p.st.maxRes * sm * p.st.wspd * share);
    talentSwingProc(p, t, share);
    SFX.play('swing');
    enterCombat(p);
  }
}

function updateRegen(p, dt) {
  const st = p.st;
  const combat = inCombat(p);
  const resting = !combat && Math.abs(p.vx) < 1;
  if (!combat) {
    p.hp = Math.min(st.maxHp, p.hp + (st.maxHp * 0.035 * st.regenOOC * st.regenHpCombat * (resting ? 1.4 : 1) + st.spi * 0.05) * dt);
  } else {
    p.hp = Math.min(st.maxHp, p.hp + st.spi * 0.03 * st.regenHpCombat * dt);
  }
  if (p.resType === 'mana') {
    let r;
    if (!combat) r = st.maxRes * 0.045 * st.regenOOC * (resting ? 1.4 : 1) + st.spi * 0.1;
    else if (Game.t - p.lastSpendT > 5) r = st.spi * 0.12 + st.maxRes * 0.006;
    else r = st.spi * 0.03;
    p.res = Math.min(st.maxRes, p.res + r * (1 + tal(p, 'regen')) * dt);
  } else if (p.resType === 'energy') {
    p.res = Math.min(st.maxRes, p.res + 11 * (1 + tal(p, 'energy')) * (p.auras.some((a) => a.energyX) ? 2 : 1) * dt);
  } else if (p.resType === 'rage' && !combat) {
    p.res = Math.max(0, p.res - 3 * dt);
  }
  if (tal(p, 'spiritBond')) {
    p.hp = Math.min(st.maxHp, p.hp + st.maxHp * 0.015 * dt);
    if (p.pet && p.pet.alive) p.pet.hp = Math.min(p.pet.st.maxHp, p.pet.hp + p.pet.st.maxHp * 0.015 * dt);
  }
  if (!combat && p.cp > 0) { p.cpDecay = (p.cpDecay || 0) + dt; if (p.cpDecay > 10) { p.cp = 0; p.cpDecay = 0; } } else p.cpDecay = 0;
}

// Jumping: JUMP_BUFFER and COYOTE in seconds (see updatePlayer). A landing faster than LAND_V (a flat
// jump comes down at 459, a drop from a ledge at 600) puffs dust, thuds and bends the hero's knees a
// little, more after a longer fall.
const JUMP_BUFFER = 0.12, COYOTE = 0.1, LAND_V = 245, LAND_T = 0.12;
function heroLanded(p, k) {
  p.anim.land = LAND_T; p.anim.landK = k;
  const th = typeof sceneTheme === 'function' && Game.screen ? sceneTheme(Game.screen) : null;
  const c = !th ? '#e6dcc8' : th.snow ? '#ffffff' : mixColor(th.dirt || '#8a6a42', '#e6dcc8', 0.45);
  // the puff kicks out from under both boots, wider after a longer fall
  const n = Math.min(10, Math.round(4 + 6 * k)), y = footY(p) - 2, sp = 0.4 + 0.6 * k;
  for (let i = 0; i < n; i++) { const d = i % 2 ? 1 : -1; Game.particles.push({ x: p.x + d * rand(5, 15), y, vx: d * rand(60, 140) * sp, vy: -rand(25, 70) * sp, g: 300, life: 0.4, t: 0, c, s: rand(2.5, 4.5) }); }
  SFX.play('land');
}

function updatePlayer(p, dt) {
  p.anim.t += dt;
  if (p.anim.atk >= 0) { p.anim.atk += dt * (p.anim.atkRate || 1 / SWING_T); if (p.anim.atk > 1) { p.anim.atk = -1; p.anim.shot = false; p.anim.nock = false; } }
  if (p.anim.hurt > 0) p.anim.hurt -= dt;
  if (p.anim.land > 0) p.anim.land -= dt;
  if (p.anim.castDone > 0) p.anim.castDone -= dt;
  if (!p.alive) return;
  updateAuras(p, dt);
  if (!p.alive) return;
  if (p.gcd > 0) p.gcd = Math.max(0, p.gcd - dt);
  for (const k in p.cds) if (p.cds[k] > 0) p.cds[k] = Math.max(0, p.cds[k] - dt);
  if (p.potionCd > 0) p.potionCd -= dt;
  if (p.tonic) { // a stat elixir runs out after its hour of play
    p.tonic.left -= dt;
    if (p.tonic.left <= 0) { const name = p.tonic.name; p.tonic = null; recalcPlayer(p); UI.toast(`${name} has worn off.`, 'info'); UI.dirty(); }
  }
  if (tal(p, 'pom') && Game.t >= (p.pomReady || 0) && !p.auras.some((a) => a.id === 'pom')) addAura(p, { id: 'pom', name: 'Stopped Clock', dur: 600, instant: '*', icon: ['eye', '#ffc0ff', '#600060'] }, p);
  runQueue(p);

  const I = Input;
  const stunned = hasFlag(p, 'stun');
  const feared = hasFlag(p, 'fear');
  const rooted = hasFlag(p, 'root');
  let dir = 0;
  if (!stunned && !feared && !Game.transition && !UI.blocking()) dir = (I.right ? 1 : 0) - (I.left ? 1 : 0);
  if (feared) dir = p.facing;
  if (rooted || stunned) dir = 0;
  const speed = p.st.speed * aMod(p, 'speed') * (p.mounted ? mountSpeed(p) : 1);
  // Ropes, the way up to the ledges: hold Up at one (or Down at its top) to take hold, or out of a fight
  // jump at one (from its foot with no Left or Right held, or pressing Jump again as a jump reaches it);
  // climb with Up and Down, and step off at either end; Left or Right lets go, Jump leaps off.
  if (!p.climb && !stunned && !rooted && !feared && !Game.transition && !UI.blocking()) {
    const held = (I.up && ropeAt(p.x, p.y, false)) || (I.down && !p.air && ropeAt(p.x, footY(p), true));
    const r = held || (I.jumpPressed && (p.air || !dir) && !inCombat(p) && ropeAt(p.x, p.y, false));
    if (r) {
      p.climb = r; p.x = r.x; p.vx = 0; p.vy = 0; p.air = false; p.dropT = 0; p.hop = false;
      p.climbUp = !held; // taken with a jump: the hero climbs on up by itself (Down stops it)
      if (p.y < r.top + 6) p.y = r.top + 6;
      I.jumpPressed = false; I.dropPressed = false; p.jumpBuf = 0; p.coyote = 0;
      if (p.cast) cancelCast(p, p.cast.gather ? null : 'Interrupted');
    }
  }
  if (p.climb) {
    const r = p.climb;
    if (I.down || dir) p.climbUp = false;
    const v = stunned || feared ? 0 : (I.up || p.climbUp ? -1 : 0) + (I.down ? 1 : 0);
    if (I.jumpPressed && !stunned && !UI.blocking()) { p.climb = null; p.vy = JUMP_V * 0.6; p.air = true; p.hop = true; p.vx = dir * speed; if (dir) p.facing = dir; SFX.play('jump'); }
    else if (dir !== 0 && v === 0) { p.climb = null; p.air = true; p.vy = 0; p.facing = dir; }
    else {
      p.y += v * CLIMB_V * dt; p.anim.walk += Math.abs(v) * dt * 6.9; // the hands keep pace with the climb (CLIMB_V)
      if (p.y <= r.top) { p.y = r.top; p.climb = null; }        // up onto the ledge
      else if (p.y >= r.bot) { p.y = r.bot; p.climb = null; }   // down on the floor below
      p.gy = p.y; p.vy = 0; p.air = false;
    }
    I.jumpPressed = false; I.dropPressed = false; p.jumpBuf = 0; p.coyote = 0; // letting go of a rope is no ledge to jump from
  }
  if (!p.climb) {
  p.vx = dir * speed;
  if (dir !== 0) {
    p.facing = dir;
    if (p.cast) cancelCast(p, p.cast.gather ? null : 'Interrupted');
  }
  // A jump pressed a moment before landing is kept (JUMP_BUFFER) and taken on touching down; one pressed
  // just after walking off an edge still leaves from it (COYOTE), but never a second time in the air.
  if (I.jumpPressed) p.jumpBuf = JUMP_BUFFER;
  I.jumpPressed = false;
  p.coyote = !p.air ? COYOTE : Math.max(0, (p.coyote || 0) - dt);
  if (p.jumpBuf > 0 && (!p.air || (p.coyote > 0 && p.vy >= 0)) && !stunned && !rooted && !feared && !UI.blocking()) {
    p.vy = JUMP_V; p.air = true; p.hop = true; p.jumpBuf = 0; p.coyote = 0; SFX.play('jump');
    if (p.cast) cancelCast(p, p.cast.gather ? null : 'Interrupted');
  } else p.jumpBuf = Math.max(0, (p.jumpBuf || 0) - dt);
  // Down on a ledge: drop through it
  if (I.dropPressed && !p.air && footY(p) < GROUND && !stunned && !UI.blocking()) { p.dropT = 0.3; p.air = true; p.coyote = 0; }
  I.dropPressed = false;
  p.x += p.vx * dt;
  const air0 = p.air, vy0 = p.vy;
  stepFall(p, dt);
  if (air0 && !p.air && vy0 > LAND_V && !p.mounted) heroLanded(p, clamp((vy0 - LAND_V) / 600, 0.2, 1));
  if (air0 && !p.air) { if (p.hop) p.hopLandT = Game.t; p.hop = false; } // a jump's last moment still clears a blow (jumpedClear)
  if (dir !== 0) p.anim.walk += Math.abs(p.vx) * dt * 0.041 / (RACES[p.race].look.h || 1); // a stride is as long as the legs: short folk take more steps
  }

  updateCast(p, dt);
  updateAct(p, dt);
  updateAutoAttack(p, dt);
  updateRegen(p, dt);
  if (p.target && !p.target.alive && p.target.deadT > 0.6) { p.target = null; p.autoAttack = false; }
  // low in a fight with a potion to hand, the first time: the coach points at the potion button
  if (p.hp < p.st.maxHp * 0.35 && coachDue(p.ch, 'potion') && p.potionCd <= 0 && inCombat(p) && hasHpPotion(p) && UI.coach) UI.coach('potion');
  // the first creature a quest needs whose ◆ can be seen (its plate shows): the coach says what the mark is
  // (looked for four times a second, while the tip is still to come)
  if ((coachMarkT -= dt) <= 0) { coachMarkT = 0.25; if (coachDue(p.ch, 'mark') && UI.coach && questMarkShown(p)) UI.coach('mark'); }
}
let coachMarkT = 0;
// A healing potion in the bags this hero can drink (a plain loop: it is asked every frame while low).
function hasHpPotion(p) {
  for (let i = 0; i < p.bags.length; i++) { const it = p.bags[i]; if (it && it.kind === 'potion' && POTIONS[it.pid].type === 'hp' && POTIONS[it.pid].req <= p.level) return true; }
  return false;
}

// ----------------------------------------------------------------- potions
function usePotion(p, type) {
  if (!p.alive) return;
  if (p.potionCd > 0) return UI.error('Potions are not ready yet', 'pot:' + type);
  if (type === 'mp' && p.resType !== 'mana') return UI.error('You do not use mana');
  let best = -1, bestAmt = -1;
  p.bags.forEach((it, i) => {
    if (it && it.kind === 'potion' && POTIONS[it.pid].type === type && POTIONS[it.pid].req <= p.level && POTIONS[it.pid].amount > bestAmt) { best = i; bestAmt = POTIONS[it.pid].amount; }
  });
  if (best < 0) return UI.error(`No ${type === 'hp' ? 'healing' : 'mana'} potions: town merchants sell them`, 'pot:' + type);
  useItem(p, best);
}

function useItem(p, i) {
  const it = p.bags[i];
  if (!it) return;
  if (it.kind === 'potion') {
    const pd = POTIONS[it.pid];
    if (pd.req > p.level) return UI.error(`Requires level ${pd.req}`);
    if (p.potionCd > 0) return UI.error('Potions are not ready yet', 'pot:' + pd.type);
    if (pd.type === 'mp' && p.resType !== 'mana') return UI.error('You do not use mana');
    if (pd.type === 'hp') healUnit(p, p, pd.amount, {});
    else { p.res = Math.min(p.st.maxRes, p.res + pd.amount); ftext(p, '+' + pd.amount, '#60a0ff', 1); spawnFx('glow', p.x, p.y, { color: '#60a0ff' }); }
    p.potionCd = POTION_CD;
    SFX.play('potion');
    it.count--;
    if (it.count <= 0) p.bags[i] = null;
    // the first time a hero drinks its last one, it is told where more are (once: p.ch.potTip)
    if (!p.ch.potTip && !p.bags.some((b) => b && b.kind === 'potion' && POTIONS[b.pid].type === pd.type)) {
      p.ch.potTip = 1;
      UI.toast(`That was your last ${pd.type === 'hp' ? 'healing' : 'mana'} potion: merchants in town sell more`, 'info');
      UI.log(`Out of ${pd.type === 'hp' ? 'healing' : 'mana'} potions. Every town's merchant and alchemist sells them, and creatures drop a few.`, 'sys', true);
    }
    UI.dirty();
  } else if (it.kind === 'equip') {
    equipItem(p, i);
  } else if (it.kind === 'bag') {
    equipBag(p, i);
  } else if (it.kind === 'elixir') {
    drinkElixir(p, i);
  } else if (it.kind === 'gem' || it.kind === 'setting') {
    UI.openSocket(i);
  } else if (it.kind === 'recipe') {
    learnScroll(p, i);
  } else if (it.kind === 'food') {
    eatFood(p, i);
  }
}

// ----------------------------------------------------------------- bags & gear
function freeSlots(p) { return p.bags.filter((b) => !b).length; }

function addItem(p, it) {
  if (it.stack) {
    for (const b of p.bags) if (b && b.kind === it.kind && b.name === it.name && b.count < b.stack) {
      const n = Math.min(it.count, b.stack - b.count); b.count += n; it.count -= n;
      if (it.count <= 0) { UI.dirty(); return true; }
    }
  }
  const i = p.bags.indexOf(null);
  if (i < 0) return false;
  p.bags[i] = it;
  UI.dirty();
  return true;
}

function equipItem(p, i) {
  const it = p.bags[i];
  if (!it) return;
  const err = canEquip(p, it);
  if (err) return UI.error(err);
  // a two-handed weapon needs both hands: the off-hand item goes back to the bags
  if (isTwoHand(it) && p.equip.offhand) {
    const free = p.bags.findIndex((b, j) => !b && j !== i);
    if (free < 0 && p.equip.weapon) return UI.error('No room in your bags for your off-hand item', 'bags');
    p.bags[free >= 0 ? free : i] = p.equip.offhand; p.equip.offhand = null;
    if (free < 0) { p.equip.weapon = it; recalcPlayer(p, false); SFX.play('equip'); UI.dirty(); Game.save(); return; }
  }
  const slot = wornSlot(p, it), old = p.equip[slot] || null;
  p.equip[slot] = it;
  p.bags[i] = old;
  recalcPlayer(p, false);
  SFX.play('equip');
  UI.dirty();
  Game.save();
}

// A one-handed weapon from the bags into the off hand (warriors and rogues).
function equipOffhand(p, i) {
  const it = p.bags[i];
  if (!it) return;
  const err = canOffhandWeapon(p, it);
  if (err) return UI.error(err);
  p.bags[i] = p.equip.offhand || null;
  p.equip.offhand = it;
  recalcPlayer(p, false);
  SFX.play('equip');
  UI.dirty();
  Game.save();
}

function unequipItem(p, slot) {
  const it = p.equip[slot];
  if (!it) return;
  const i = p.bags.indexOf(null);
  if (i < 0) return UI.error('Inventory is full', 'bags');
  p.bags[i] = it; p.equip[slot] = null;
  recalcPlayer(p, false);
  SFX.play('equip');
  UI.dirty();
}

function sellItem(p, i) {
  const it = p.bags[i];
  if (!it) return;
  const v = itemPrice(it) * (it.count || 1);
  p.money += v;
  p.bags[i] = null;
  p.buyback = it;
  UI.log(`Sold ${it.name}${it.count > 1 ? ' x' + it.count : ''} for ${fmtMoney(v)}.`, 'money');
  SFX.play('coin');
  UI.dirty();
}

function sellJunk(p) {
  let total = 0, n = 0;
  p.bags.forEach((it, i) => { if (it && (it.kind === 'junk' || it.q === 0)) { total += itemPrice(it) * (it.count || 1); p.bags[i] = null; n++; } });
  if (!n) return UI.error('No junk to sell');
  p.money += total;
  UI.log(`Sold ${n} junk item${n > 1 ? 's' : ''} for ${fmtMoney(total)}.`, 'money');
  SFX.play('coin');
  UI.dirty();
}

// Buy one of a merchant's goods: a potion id, 'tool:pick' or 'bag:6'.
function buyItem(p, entry) {
  const it = vendorItem(entry), price = vendorPrice(entry);
  if (it.kind === 'tool' && hasTool(p, it.tool)) return UI.error('You already have one');
  if (p.money < price) return UI.error('You cannot afford that');
  if (it.kind === 'tool') {
    p.tools[it.tool] = 1;
    const pid = TOOLS[it.tool].prof;
    if (!p.prof[pid]) p.prof[pid] = 1;
    UI.log(pid === 'fishing' ? 'You can now fish. Every land has a quiet fishing spot off one of its roads: look for the fish sign.' : `You can now use ${PROFS[pid].name}. Look for ${pid === 'mining' ? 'ore veins' : 'herbs'} out in the wild.`, 'sys', true);
  } else {
    delete it.buy;
    if (!addItem(p, it)) return UI.error('Inventory is full', 'bags');
  }
  p.money -= price;
  SFX.play('coin');
  UI.dirty();
  Game.save();
}

// Sort the inventory without changing its size.
function sortBags(p) {
  const order = { equip: 0, bag: 1, potion: 2, elixir: 3, gem: 3.4, setting: 3.6, recipe: 3.8, mat: 4, junk: 5 };
  const items = p.bags.filter(Boolean).sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || (b.q || 0) - (a.q || 0) || (b.ilvl || 0) - (a.ilvl || 0) || String(a.mid || a.name).localeCompare(String(b.mid || b.name)));
  p.bags = items.concat(new Array(p.bags.length - items.length).fill(null));
  UI.dirty();
}

function destroyItem(p, i) { p.bags[i] = null; UI.dirty(); }

// ----------------------------------------------------------------- experience
// At level 30 experience is not thrown away: it feeds the Legend ranks (legendXP, js/core/legend.js),
// and so does whatever is left over from the level that reaches 30.
function giveXP(p, amt, why) {
  if (!(amt > 0)) return;
  if (p.race === 'human') amt = Math.round(amt * 1.05);
  const legend = typeof legendXP === 'function';
  if (p.level >= LEVEL_CAP) { if (legend) legendXP(p, amt, why); return; }
  p.xp += amt;
  // a quick run of experience (a pack falling to one blast) adds up in one rising number
  const f = Game.texts.find((g) => g.kind === 'xp' && g.t < 0.5);
  if (f) { f.n += amt; f.text = `+${f.n} XP`; } else ftext(p, `+${amt} XP`, '#c080ff', 0.9, 'xp').n = amt;
  if (why) UI.log(`${why}: +${amt} experience.`, 'xp');
  while (p.level < LEVEL_CAP && p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    levelUp(p);
  }
  if (p.level >= LEVEL_CAP && p.xp > 0) { const left = p.xp; p.xp = 0; if (legend) legendXP(p, left, null, true); }
  UI.dirty();
}

function levelUp(p) {
  const before = p.st;
  const tooLow = Object.values(QUESTS).filter((q) => questStatus(p, q) === 'low'); // which quests this level opens
  p.level++;
  if (p.level === LEVEL_CAP && typeof Chron !== 'undefined') Chron.bump('cap_' + p.cls); // the Nine Paths
  recalcPlayer(p, false);
  p.hp = p.st.maxHp;
  if (p.resType === 'mana') p.res = p.st.maxRes;
  spawnFx('levelup', p.x, p.y, {});
  SFX.play('levelup');
  const gains = {};
  for (const k of ['str', 'agi', 'sta', 'int', 'spi']) if (p.st[k] - before[k] > 0) gains[k] = p.st[k] - before[k];
  // what the level brought is told once, in the level-up moment (UI.levelUp); the log keeps the detail
  const fresh = trainerList(p).filter((e) => e.state === 'learn' && e.lvl === p.level);
  // quests this level opened, by the place their giver stands in
  const opened = tooLow.filter((q) => {
    if (questStatus(p, q) !== 'available' || !NPCS[q.giver]) return false;
    const sc = SCREENS[NPCS[q.giver].screen], z = sc && ZONES[sc.zone]; // not the other side's home ground
    return !(z && z.faction && z.faction !== RACES[p.race].faction);
  });
  // the stable's lesson: a hero who rides can now learn to ride faster
  const swift = typeof SWIFT !== 'undefined' && p.level === SWIFT.lvl && !p.ch.swift && typeof heroMount === 'function' && !!heroMount(p.ch);
  UI.levelUp(p.level, gains, { hp: p.st.maxHp - before.maxHp, training: fresh.map((e) => e.ab.name), quests: opened.length, swift });
  if (fresh.length) UI.log(`A Class Trainer in any town can now teach you ${fresh.map((e) => e.cur ? `${e.ab.name} (rank ${e.next})` : e.ab.name).join(', ')}.`, 'xp');
  if (opened.length) {
    const places = {};
    for (const q of opened) { const n = NPCS[q.giver], sc = SCREENS[n.screen]; (places[sc ? sc.name : 'the world'] || (places[sc ? sc.name : 'the world'] = [])).push(q.name); }
    for (const k of Object.keys(places)) UI.log(`New quest${places[k].length > 1 ? 's' : ''} at ${k}: ${places[k].join(', ')}.`, 'xp');
  }
  const due = CLASSES[p.cls].abilities.filter((ab) => ab.lvl === p.level && !ab.talent && !knowsAbility(p, ab));
  if (due.length) UI.log(`${due.map((ab) => ab.name).join(' and ')} can now be learned in the Skill Tree.`, 'xp');
  if (talentsUnspent(p) > 0) UI.log(`You have ${talentsUnspent(p)} unspent skill point${talentsUnspent(p) > 1 ? 's' : ''}. ${typeof Input !== 'undefined' && Input.touch ? 'Tap Skill Tree' : `Press ${typeof Keys !== 'undefined' ? Keys.first('talents') || 'T' : 'T'}`} to spend ${talentsUnspent(p) > 1 ? 'them' : 'it'}.`, 'xp');
  if (swift) UI.log(`A stable master in town can now teach you Swift Riding for ${fmtMoney(SWIFT.price)}: your mounts run three-quarters again as fast.`, 'xp');
  if (p.pet && p.pet.alive) { p.pet.st = petStats(p, p.pet.petKind); p.pet.level = p.level; p.pet.hp = p.pet.st.maxHp; }
  Game.save();
}

function onPlayerDeath(p) {
  p.deaths++;
  p.autoAttack = false; p.cast = null; p.queued = null; p.form = null;
  recalcPlayer(p, false); p.hp = 0;
  for (const u of Game.units) if (u.kind === 'mob' && u.alive && u.state === 'chase') evadeMob(u);
  SFX.play('death');
  UI.death();
}

// Back on your feet with half health (and mana), auras and cooldowns cleared: in the last town you
// passed through, or with `at` ({ id, x }, see lairEntrance) at the door of the lair you fell in.
function releaseSpirit(p, at) {
  const hub = p.lastHub || FACTIONS[RACES[p.race].faction].start;
  p.alive = true;
  p.hp = Math.round(p.st.maxHp * 0.5);
  if (p.resType === 'mana') p.res = Math.round(p.st.maxRes * 0.5);
  p.auras = []; p.cds = {}; p.hurtLog = [];
  p.combatT = -99;
  if (at) { Game.goScreen(at.id, at.x, true); UI.toast('You rise at the entrance, weakened but alive.', 'info'); return; }
  Game.goScreen(hub, 120, true);
  UI.toast('You return to the world, weakened but alive.', 'info');
}
// Where a hero who fell in a lair may rise: just inside its way out, in this room or (for halls of
// several rooms) the first one, back along the way in. Not in the Rift, which is run from its start.
function lairEntrance(sc) {
  for (let s = sc, n = 0; s && s.cave && !s.rift && n < 5; s = SCREENS[s.left], n++) {
    const door = (s.objects || []).find((o) => o.t === 'door' && o.kind === 'exit');
    if (door) { const w = s.w || VW; return { id: s.id, x: door.x < w / 2 ? door.x + 60 : door.x - 60 }; }
  }
  return null;
}

// The death recap: what struck the hero in its last six seconds, grouped by foe and blow, the worst
// first (four at most), each with a word on how to meet it next time.
const DEATH_HINT = {
  stomp: 'Jump or step out of the red circle', nova: 'Leave the dashed ring before the cast ends', lunge: 'Jump the red lane',
  bash: 'Step back while its bar fills', hazard: 'Step off the glowing ring', wave: 'Jump the shockwave',
  rain: 'Move between the falling rings', sweep: 'Get behind it', eye: 'Run in to the boss',
};
function deathRecap(p, now) {
  const by = {}, out = [];
  for (const e of p.hurtLog || []) {
    if (e.t < now - 6) continue;
    const k = e.who + '|' + e.what + '|' + (e.kind || ''); // two moves of one name stay apart, each with its own hint
    const r = by[k] || (by[k] = out[out.push({ who: e.who, what: e.what, kind: e.kind || null, sum: 0 }) - 1]);
    r.sum += e.amt;
  }
  out.sort((a, b) => b.sum - a.sum);
  for (const r of out) r.hint = DEATH_HINT[r.kind] || (typeof AFFIXES !== 'undefined' && AFFIXES[r.kind] && AFFIXES[r.kind].hint) || '';
  return out.slice(0, 4);
}
