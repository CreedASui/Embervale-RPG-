'use strict';
// Damage, healing, auras, projectiles, ground effects and visual effect spawning.

function isPlayerSide(u) { return u.kind === 'player' || u.kind === 'pet' || u.kind === 'totem'; }
function isHostile(a, b) { return a && b && isPlayerSide(a) !== isPlayerSide(b) && !(b.kind === 'mob' && b.tpl.pet); }
function ownerOf(u) { return u.owner || u; }

function aMod(u, key) {
  let m = 1;
  for (const a of u.auras) if (a.mods && a.mods[key] != null) m *= a.mods[key];
  return m;
}
function aAdd(u, key) {
  let s = 0;
  for (const a of u.auras) if (a.mods && a.mods[key] != null) s += a.mods[key];
  return s;
}
function hasFlag(u, f) {
  for (const a of u.auras) if (a.flags && a.flags[f]) return true;
  return false;
}
function canAct(u) { return u.alive && !hasFlag(u, 'stun') && !hasFlag(u, 'fear'); }

function dist(a, b) { return Math.abs(a.x - b.x); }
// The hero's own arm is a little longer than a creature's: a blow that looks as if it lands, lands.
function reach(a, b) { return 34 + (a.kind === 'player' ? 12 : 0) + (a.w + b.w) * 0.36; }
function inMelee(a, b) { return dist(a, b) <= reach(a, b) && sameLevel(a, b); }

// Everything hostile to c within r of x, on the level of `at` (a unit or a height; c's own by default):
// a blast on the floor does not reach a ledge overhead, nor the other way.
function enemiesNear(c, x, r, max, at) {
  const out = [], y = at == null ? footY(c) : typeof at === 'number' ? at : footY(at);
  for (const u of Game.units) {
    if (!u.alive || u.kind === 'totem' || !isHostile(c, u)) continue;
    if (Math.abs(u.x - x) <= r + u.w * 0.4 && levelWith(u, y)) out.push(u);
  }
  if (Game.player && isHostile(c, Game.player) && Game.player.alive && Math.abs(Game.player.x - x) <= r && levelWith(Game.player, y)) out.push(Game.player);
  out.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  return max ? out.slice(0, max) : out;
}

// Frontal skills check direction as well as the outer edge of the attack.
function foesAhead(c, range) {
  return enemiesNear(c,c.x,range).filter(u => (u.x-c.x)*c.facing >= 0 && Math.abs(u.x-c.x) <= range);
}
function setTimeout0(delay, fn) { Game.timers.push({ at: Game.t + delay, fn, ab: AB_CTX }); }
// Screen shake (Render.frame turns it into a smooth wobble): a new jolt adds a little of the one
// still running instead of replacing it, up to a ceiling, and the whole decays smoothly (Game.update).
const SHAKE_MAX = 12;
function shake(amt) { const a = Game.shake || 0; Game.shake = Math.min(SHAKE_MAX, Math.max(a, amt) + Math.min(a, amt) * 0.35); }
// How much of the screen's motion to show: batch settings may turn it down (Screen shake / Reduce motion)
function shakeScale() { return typeof shakeK === 'function' ? shakeK() : 1; }
// Hit-stop: the world holds still for a moment on a blow (main.js skips Game.update while
// Game.freeze runs down in real time, so no timer, cooldown or damage over time moves). A blow
// freezes only if `gap` seconds of play have passed since the last stop, so a flurry freezes on its
// first blow; overlapping stops take the longest, never the sum. force: always (kills, heavy blows).
let TICK_HIT = false; // a ground effect's tick, or a blow returned as the hero is struck (thorns): no freeze
function quietHit(fn) { const was = TICK_HIT; TICK_HIT = true; try { return fn(); } finally { TICK_HIT = was; } }
function hitStop(d, u, cap = 0.12, force, gap = 0.25) {
  if (!force && Game.t - (Game.stopT ?? -9) < gap) return;
  d = Math.min(d, cap);
  if (d > (Game.freeze || 0)) { Game.freeze = d; Game.frozenUnit = u; }
  Game.stopT = Game.t;
}

// ----------------------------------------------------------------- damage
function levelScale(src, tgt) {
  if (!src) return 1;
  const d = (src.level || 1) - (tgt.level || 1);
  if (src.kind === 'mob') return clamp(1 + 0.05 * d, 0.7, 1.3);
  return clamp(1 + 0.03 * d, 0.7, 1.15);
}

// How much a pet's damage counts toward a creature's anger, against its owner's 1: a wolf or a
// skeleton draws it on itself, an imp keeps out of it.
function petThreat(pet) { return (pet.tpl.id === 'pet_wolf' ? 2.2 : pet.tpl.id === 'pet_skeleton' ? 1.8 : 0.6) * (1 + tal(pet.owner, 'petThreat')); }

// Rage from a creature's blow: a steady amount, at most once a second, more for a crushing blow.
// `hit` is the blow as the creature struck it, before the warrior's armor, shields and talents, so
// a well-armored tank (or one whose shield or dodge stops the blow) is not starved of Rage.
function rageFromBlow(p, hit) {
  if (Game.t < (p.rageHitT || 0)) return;
  p.rageHitT = Game.t + 1;
  p.res = Math.min(p.st.maxRes, p.res + Math.max(4, (40 * hit) / p.st.maxHp) * (1 + tal(p, 'rage')));
}
// A creature's blow that reaches a hero (not damage over time): it feeds a warrior's Rage, and
// Plated Faith gives a Dawnknight mana back, once a second. Gear that lifts Plated Faith past its
// three ranks lifts only its armor: the mana it gives back stops at MANA_GUARD_MAX of the bar.
const MANA_GUARD_MAX = 0.078;
function blowStruck(tgt, src, o) { return tgt.kind === 'player' && src && src.kind === 'mob' && !o.dot; }
function heroStruck(tgt, hit) {
  if (tgt.resType === 'rage') rageFromBlow(tgt, hit);
  else if (tgt.resType === 'mana' && tal(tgt, 'manaGuard') && Game.t >= (tgt.mgT || 0)) {
    tgt.mgT = Game.t + 1;
    tgt.res = Math.min(tgt.st.maxRes, tgt.res + tgt.st.maxRes * Math.min(MANA_GUARD_MAX, tal(tgt, 'manaGuard')));
  }
}

function dealDamage(src, tgt, amt, school, o = {}) {
  if (!tgt || !tgt.alive) return 0;
  if (tgt.kind === 'mob' && tgt.state === 'evade') { ftext(tgt, 'Evade', '#ffffff', 0.85, 'status'); return 0; }
  if (hasFlag(tgt, 'immune')) { ftext(tgt, 'Immune', '#ffffff', 0.85, 'status'); return 0; }
  const raw = amt;
  if (src) {
    amt *= (src.st.dmgMult || 1) * aMod(src, 'dmg');
    if (school !== 'physical' && src.st.spellMult) amt *= src.st.spellMult;
    const op = talentOwner(src);
    if (op && op.T) amt *= talentDamageMult(op, src, tgt, school, o);
    amt *= levelScale(src, tgt);
    if (src.kind === 'player' && hasFlag(src, 'stealth') && !o.dot) removeAura(src, 'stealth');
  }
  const critK = o.crit ? (school === 'physical' || o.melee ? 2 : tal(talentOwner(src), 'ruin') ? 2 : 1.5) : 1;
  const struck = blowStruck(tgt, src, o), hit = amt * critK; // the blow as struck, before the target's defences
  if (school === 'physical') amt *= 1 - armorDR(tgt.st.armor || 0, src ? src.level : 1);
  amt *= aMod(tgt, 'taken');
  if (tgt.T && tgt.T.taken) amt *= 1 - Math.min(0.3, tgt.T.taken);
  if (tgt.kind === 'player' && tgt.race === 'undead' && school === 'shadow') amt *= 0.88;
  amt *= critK;
  amt = Math.max(1, Math.round(amt));
  if (struck) heroStruck(tgt, hit); // a shield that soaks the blow still takes it

  // absorb shields
  let absorbed = 0;
  for (const a of tgt.auras) {
    if (a.absorb > 0 && amt > 0) { const take = Math.min(a.absorb, amt); a.absorb -= take; amt -= take; absorbed += take; if (a.absorb <= 0) a.dur = 0; }
  }
  if (absorbed && !o.dot && tgt.kind === 'player') SFX.play('block');
  if (amt <= 0) { ftext(tgt, 'Absorb', '#ffffff', 0.85, 'status'); return 0; }
  if (tgt.kind === 'player' && tgt.T) amt = talentOnHurt(tgt, src, amt, o);
  // the hero's last few hurts, for the death recap: who, with what (o.what, o.kind), and how much
  if (tgt.kind === 'player') {
    const L = tgt.hurtLog || (tgt.hurtLog = []);
    L.push({ t: Game.t, who: src ? src.name : o.who || 'The ground', what: o.what || (o.dot ? 'Damage over time' : 'Attack'), kind: o.kind || null, amt });
    if (L.length > 10) L.shift();
  }

  tgt.hp -= amt;
  // how the body reacts (drawn only): a blow makes it recoil away from the striker, a crit twice as
  // hard; a tick of damage over time only flashes it, and never cuts a recoil short
  const an = tgt.anim;
  if (!o.dot) { an.hurt = 0.18; an.hurtK = o.crit ? 2 : 1; an.kbDir = src ? (Math.sign(tgt.x - src.x) || src.facing || 1) : 0; }
  else if (!(an.hurt > 0 && an.hurtK)) { an.hurt = 0.18; an.hurtK = 0; }
  if (tgt.guardMax && o.crit && src && isPlayerSide(src) && tgt.hp > 0 && (!o.share || Math.random() < o.share)) guardHit(tgt, 3); // a telling blow rocks a guard a little (a strike, at its share of a swing's odds)
  enterCombat(tgt); if (src) enterCombat(src);

  // threat & aggro
  if (tgt.kind === 'mob' && src) {
    const k = src.kind === 'totem' ? src.owner : src;
    tgt.threat.set(k, (tgt.threat.get(k) || 0) + amt * (src.kind === 'pet' ? petThreat(src) : 1));
    if (tgt.state === 'idle') aggroMob(tgt, k);
  }
  // breakable crowd control
  for (const a of tgt.auras) if (a.breakDmg) { a.dmgTaken = (a.dmgTaken || 0) + amt; if (a.dmgTaken > a.breakDmg * tgt.st.maxHp) a.dur = 0; }
  if (tgt.kind === 'player' && hasFlag(tgt, 'stealth')) removeAura(tgt, 'stealth');
  // thorns (Thundermantle)
  if (o.melee && src && src.alive) {
    const sh = tgt.auras.find((a) => a.thorns && a.charges > 0);
    if (sh) { sh.charges--; if (sh.charges <= 0) sh.dur = 0; spawnFx('lightning', tgt.x, tgt.y - 40, { tx: src.x, ty: src.y - src.h * 0.5 }); quietHit(() => dealDamage(tgt, src, sh.thorns, 'nature', {})); }
  }

  // floating text
  let col = '#ffffff';
  if (tgt.kind === 'player') col = '#ff4040';
  else if (tgt.kind === 'pet') col = '#ff9070';
  else if (school !== 'physical') col = SCHOOL_COLOR[school] || '#ffffff';
  else if (src && src.kind === 'pet') col = '#d0d0d0';
  // a tick sits lower and smaller; a blow to the hero rises less; the hero's crit bursts on top
  ftext(tgt, amt + (o.crit ? '!' : ''), o.crit ? '#ffe040' : col, o.crit ? 1.55 : o.dot ? 0.8 : 1, o.dot ? 'dot' : tgt.kind === 'player' ? 'in' : o.crit ? 'crit' : null);
  // the hero's own blows hold the world still for a moment
  if (src && src.kind === 'player' && tgt !== src && !o.dot && !TICK_HIT) {
    const a = src.anim; // the freeze shows the weapon where it meets the body
    if (o.melee && !a.shot) {
      // a melee ability's blow that lands with the arm at rest or in its follow-through swings anew
      if ((a.atk < 0 || a.atk > 0.5) && !o.auto && AB_CTX && ABIL[AB_CTX] && ABIL[AB_CTX].range === 'melee') startSwing(src, null, SWING_HIT);
      if (a.atk >= 0 && a.atk < SWING_CONTACT) a.atk = SWING_CONTACT;
    }
    // a crit freezes longest, and unless the world froze a moment ago; the off hand's light stab only on a crit
    hitStop(o.crit ? 0.075 : o.melee ? 0.045 : 0.03, tgt, 0.12, false, o.crit ? 0.12 : o.off ? Infinity : 0.25);
  } else if (tgt.kind === 'player' && src && !o.dot && amt >= tgt.st.maxHp * 0.12) { // a heavy blow to the hero
    hitStop(0.06, tgt, 0.12, true); shake(4);
    if (typeof haptic === 'function') haptic('heavy');
  }
  if (o.crit && src && src.kind === 'player' && shakeScale() >= 1) shake(2.5); // a crit's jolt only with the full shake on
  if (src && src.kind === 'player' && !o.dot) {
    if (school === 'physical') SFX.hitOn(tgt, o.crit); // the blow, and the bone, stone or ooze it meets
    else { SFX.play('impact_' + school); if (o.crit) SFX.play('crit_spell'); }
  }
  if (tgt.kind === 'player') SFX.play('hurt');
  // the blow throws sparks of its school (blood for a weapon) out of the far side of the body; a crit twice as many
  if (!o.dot && !(typeof cfxHit === 'function' && cfxHit(tgt, school, o.crit, an.kbDir))) burstParticles(tgt.x, tgt.y - tgt.h * 0.5, school === 'physical' ? (tgt.kind === 'mob' ? bloodColor(tgt) : '#c03030') : SCHOOL_COLOR[school] || '#ffffff', o.crit ? 9 : 5, an.kbDir);

  if (tgt.hp <= 0) killUnit(tgt, src);
  else if (tgt.kind === 'player' && tgt.T) quietHit(() => talentAfterHurt(tgt, src, o)); // its returned blows do not freeze
  if (src) talentAfterHit(src, tgt, amt, raw, school, o);
  if (src && typeof relicAfterHit === 'function') relicAfterHit(src, tgt, amt, raw, school, o);
  return amt;
}

function bloodColor(u) {
  const a = u.tpl && u.tpl.arch;
  if (a === 'elemental' || a === 'slime' || a === 'treant') return u.tpl.col2 || '#a0a0a0';
  if (u.tpl && u.tpl.look && (u.tpl.look.headType === 'skull')) return '#e0dcc8';
  return '#b02020';
}

function rollDodge(src, tgt) {
  const d = (tgt.st.dodge || 0) + aAdd(tgt, 'dodge') - 0.01 * Math.max(0, (src.level || 1) - (tgt.level || 1));
  if (Math.random() < d) { ftext(tgt, 'Dodge', '#ffffff', 0.85, 'status'); SFX.play('whiff'); return true; }
  return false;
}

// A two-hander's swing builds Rage as a one-hander of this speed would, blow for blow.
const TWO_HAND_RAGE_SPEED = 2.2;
// Player/pet weapon strike. o: {mult, bonus, auto, off, noRage, ignoreRange, share}
// share: the part of a weapon's swing this strike is (an auto-attack's, STRIKE_SHARE): its damage and its Rage
function meleeStrike(c, t, o = {}) {
  if (!t || !t.alive) return 0;
  if (c.kind === 'player') startSwing(c, o.off ? 'off' : null, o.auto ? null : SWING_HIT); else c.anim.atk = 0;
  const st = c.st;
  if (rollDodge(c, t)) return 0;
  // the opener from stealth lands as a whole swing, not a strike's share of one
  if (o.share && hasFlag(c, 'stealth')) o = Object.assign({}, o, { share: 1 });
  let dmg = o.off ? (rand(st.owmin, st.owmax) + (st.ap / 14) * st.owspd) * DUAL_OFF_MULT * (1 + tal(c, 'offDmg')) : rand(st.wmin, st.wmax) + (st.ap / 14) * st.wspd * (st.grip || 1);
  dmg = dmg * (o.mult || 1) * (o.share || 1) + (o.bonus || 0) * rand(1 - DMG_SPREAD, 1 + DMG_SPREAD);
  const crit = (tal(c, 'ambush') > 0 && hasFlag(c, 'stealth')) || pinnedBy(t, c) || Math.random() < st.crit + talentCrit(c);
  const done = dealDamage(c, t, dmg, 'physical', { melee: true, crit, auto: o.auto, off: o.off, share: o.share });
  if (c.kind === 'player' && c.resType === 'rage' && !o.noRage && done > 0) c.res = Math.min(c.st.maxRes, c.res + (crit ? 13 : 9) * (o.off ? 0.5 : st.grip > 1 ? st.wspd / TWO_HAND_RAGE_SPEED : 1) * (1 + tal(c, 'rage')) * (o.share || 1));
  // the view kicks the way the hero's blow goes (Game.update eases it back): harder on a crit, less for the off hand's stab
  // a two-hander's blow lands heavier: a harder kick and a short jolt of the screen (shakeK may turn it down)
  const heavy = c.kind === 'player' && !o.off && !c.form && c.equip && c.equip.weapon && TWO_HAND[c.equip.weapon.sub];
  if (c.kind === 'player' && done > 0) Game.kick = c.facing * (crit ? 4 : 2.5) * (o.off ? 0.6 : heavy ? 1.4 : 1);
  if (heavy && done > 0) shake(1.5);
  // the slash is as wide as the weapon: a two-hander's sweep, a one-hander's, the off hand's short stab
  spawnFx('slash', t.x - c.facing * 6, t.y - t.h * 0.55, { color: crit ? '#ffe060' : '#ffffff', dir: c.facing, r: o.off ? 18 : st.grip > 1 ? 30 : 22, w: crit ? 1.5 : 1, move: c.kind !== 'player' || (c.equip.weapon && c.equip.weapon.sub === 'staff') ? 0 : o.off ? 2 : c.anim.combo || 0 });
  return done;
}

function rangedStrike(c, t, o = {}) {
  if (!t || !t.alive) return 0;
  if (rollDodge(c, t)) return 0;
  const st = c.st;
  let dmg = rand(st.wmin, st.wmax) + (st.rap / 14) * st.wspd;
  dmg = dmg * (o.mult || 1) * (o.share || 1) + (o.bonus || 0) * rand(1 - DMG_SPREAD, 1 + DMG_SPREAD);
  return dealDamage(c, t, dmg, 'physical', { crit: Math.random() < st.crit + talentCrit(c), auto: o.auto, share: o.share });
}

// Direct hits roll within this share of their listed amount (24 -> 20 to 28);
// damage over time and auras stay steady.
const DMG_SPREAD = 0.15;
function spellDamage(c, t, amt, school, o = {}) {
  if (!t || !t.alive) return 0;
  if (!o.dot) amt *= rand(1 - DMG_SPREAD, 1 + DMG_SPREAD);
  const crit = o.canCrit && Math.random() < (o.melee || school === 'physical' ? c.st.crit : c.st.scrit) + talentCrit(c);
  return dealDamage(c, t, amt, school, { crit, melee: o.melee, dot: o.dot });
}

function healUnit(c, t, amt, o = {}) {
  if (!t || !t.alive) return 0;
  const crit = !o.hot && Math.random() < (c.st.scrit || 0.05);
  if (!o.hot) amt *= rand(1 - DMG_SPREAD * 0.66, 1 + DMG_SPREAD * 0.66);
  if (c.kind === 'player' && c.T) amt *= 1 + (c.T.heal || 0) + ((AB_CTX && c.T['heal_' + AB_CTX]) || 0);
  amt = Math.round(amt * (crit ? 1.5 : 1));
  if (c.kind === 'player' && tal(c, 'earthShield') && AB_CTX === 's_heal' && !o.hot) {
    addAura(c, { id: 'earthshield', name: 'Riverstone Mantle', dur: 20, absorb: amt * 0.5, icon: ['shield', '#a08040', '#302010'] }, c);
  }
  const before = t.hp;
  t.hp = Math.min(t.st.maxHp, t.hp + amt);
  ftext(t, '+' + amt + (crit ? '!' : ''), '#40ff60', crit ? 1.3 : o.hot ? 0.8 : 1.05, o.hot ? 'dot' : 'heal'); // a heal over time ticks low and small, like damage over time
  if (!o.hot) { spawnFx('heal', t.x, t.y, { u: t, by: c }); SFX.play('heal'); }
  return t.hp - before;
}

function killUnit(u, killer) {
  if (!u.alive) return;
  // Locust Queen: a Plague Swarm leaps on from the creature it fed on
  const sw = u.kind === 'mob' ? u.auras.find((a) => a.id === 'swarm' && a.src && tal(a.src, 'wl_swarmm')) : null;
  u.alive = false; u.hp = 0; u.cast = null; u.deadT = 0;
  u.auras = [];
  if (sw && sw.src.alive) swarmLeap(sw.src, u);
  if (u.kind === 'player') return onPlayerDeath(u, killer);
  if (u.kind === 'pet') { UI.log(`Your ${u.name} has died.`, 'bad'); if (Game.player) Game.player.petAlive = false; return; }
  if (u.kind === 'mob') onMobDeath(u, killer);
}

function enterCombat(u) { if (u) u.combatT = Game.t; }
function inCombat(u) { return Game.t - (u.combatT || -99) < 5; }

// ----------------------------------------------------------------- auras
function addAura(t, def, src) {
  if (!t || !t.alive) return null;
  const isBoss = t.kind === 'mob' && t.rank === 'boss';
  const a = Object.assign({}, def);
  a.mods = def.mods ? Object.assign({}, def.mods) : null;
  a.flags = def.flags ? Object.assign({}, def.flags) : null;
  a.src = src; a.el = 0; a.tickT = 0; a.max = def.dur;
  if (a.ab === undefined) a.ab = AB_CTX;
  if (src && src.kind === 'player' && src.T) talentAuraHook(t, a, src);
  // a Warded creature's ward, while it gathers, is broken by a stun or a fear, guarded or not
  if (t.wardT > 0 && a.flags && (a.flags.stun || a.flags.fear)) { t.wardT = 0; ftext(t, 'Ward broken', '#ffd040', 1); }
  // A guarded foe (a boss) is not stunned, feared or slowed out of its moves: crowd control wears its
  // guard down instead, and a broken guard staggers it (guardHit). A stagger itself passes through.
  if (t.guardMax && !a.stagger) {
    if (a.flags && (a.flags.stun || a.flags.fear)) { guardHit(t, Math.min(40, Math.round(20 + 10 * a.dur))); return null; }
    // a root (kept, halved below) and a slow wear it once per kind every few seconds, not at every refresh
    if ((a.flags && a.flags.root) || (a.mods && a.mods.speed < 1)) guardWear(t, a, 10);
  }
  if (isBoss && a.flags) {
    if (a.flags.fear) { ftext(t, 'Immune', '#ffffff', 0.85, 'status'); return null; }
    if ((a.flags.stun || a.flags.root) && !a.stagger) { a.dur *= 0.5; a.max = a.dur; } // a stagger keeps its full opening
  }
  if (isBoss && a.mods && a.mods.speed) a.mods.speed = Math.max(a.mods.speed, 0.75);
  if (t.kind === 'player' && a.debuff) raceAuraHook(t, a);
  // the hero is never chain-stunned: after a stun, two seconds of freedom before the next can land
  if (t.kind === 'player' && a.flags && a.flags.stun) {
    if (Game.t < (t.stunDR || 0)) { ftext(t, 'Immune', '#ffffff', 0.9, 'status'); return null; }
    t.stunDR = Game.t + a.dur + 2;
    if (typeof haptic === 'function') haptic('heavy');
  }
  // nor rooted again and again: a second root within 15 s holds half as long, a third does not take
  if (t.kind === 'player' && a.flags && a.flags.root && a.debuff) {
    if (Game.t >= (t.rootDRT || 0)) { t.rootDRT = Game.t + 15; t.rootDRN = 1; }
    else if (++t.rootDRN === 2) { a.dur *= 0.5; a.max = a.dur; }
    else { ftext(t, 'Immune', '#ffffff', 0.9, 'status'); return null; }
  }
  const i = t.auras.findIndex((x) => x.id === a.id && (x.src === src || a.flags));
  if (i >= 0) t.auras.splice(i, 1);
  t.auras.push(a);
  if (a.flags && (a.flags.stun || a.flags.fear)) { interruptUnit(t, true); if (t.kind === 'mob') t.tele = null; }
  if (a.flags && a.flags.stun && !a.stagger) ftext(t, 'Stunned', '#ffd040', 0.85, 'status'); // a stagger names itself
  if (a.flags && a.flags.fear) ftext(t, 'Feared', '#c080ff', 0.85, 'status');
  if (a.flags && a.flags.root) ftext(t, 'Rooted', '#80d0ff', 0.85, 'status');
  if (src && src.kind !== 'mob' && t.kind === 'mob' && a.debuff) { enterCombat(t); if (t.state === 'idle') aggroMob(t, ownerOf(src)); }
  if (src && src.kind === 'player' && src.T) talentAfterAura(t, a, src);
  return a;
}

function removeAura(t, id) {
  const i = t.auras.findIndex((a) => a.id === id);
  if (i >= 0) t.auras.splice(i, 1);
}

function updateAuras(u, dt) {
  // iterate over a copy: a tick can kill the unit (clearing auras) or remove others
  for (const a of u.auras.slice()) {
    if (!u.auras.includes(a)) continue;
    a.el += dt; a.dur -= dt;
    if (a.tick && u.alive) {
      a.tickT += dt;
      while (a.tickT >= a.tick && u.alive) {
        a.tickT -= a.tick;
        const src = a.src && (a.src.alive || a.src.kind === 'player') ? a.src : null;
        withAbCtx(a.ab || null, () => {
          if (a.perTick) dealDamage(src, u, a.perTick, a.school || 'physical', { dot: true, what: a.name, who: a.src && a.src.name });
          if (a.perTickHeal) healUnit(a.src || u, u, a.perTickHeal, { hot: true });
          if (a.manaPct && u.resType === 'mana') u.res = Math.min(u.st.maxRes, u.res + u.st.maxRes * a.manaPct);
        });
      }
    }
  }
  if (u.auras.some((a) => a.dur <= 0)) u.auras = u.auras.filter((a) => a.dur > 0);
}

function interruptUnit(u, silent) {
  // a guarded foe's casts are not broken by a kick or a snap: they wear its guard (a stagger, silent, does break them)
  if (u.guardMax && !silent) { if (u.cast) guardHit(u, 40); return; }
  if (u.cast) {
    u.cast = null;
    if (!silent) ftext(u, 'Interrupted', '#ffffff', 0.85, 'status');
    if (u.kind === 'mob') u.castLock = 1.5;
  }
}

// ----------------------------------------------------------------- guard
// A boss (and a Rift champion) carries a gold guard bar under its health. Stuns, fears, roots, slows,
// interrupts and telling blows wear it down; at nothing it is Staggered: its move is broken, it stands
// dazed for 3 s and takes a quarter more damage for 4 s, and the guard comes back a little stronger
// once the daze is over (updateMob): the bar stays empty while it reels, and nothing wears it then.
function setGuard(m, n) { m.guard = m.guardMax = m.guard0 = n; }
function guardHit(m, n) {
  if (!m.guardMax || !m.alive || m.state === 'evade' || hasFlag(m, 'immune') || Game.t < (m.guardUp || 0)) return;
  m.guard -= n;
  if (n >= 10) ftext(m, `Guard -${n}`, '#ffd040', 0.85);
  if (m.guard > 0) return;
  m.cast = null; m.tele = null; m.castLock = 1.5;
  addAura(m, { id: 'stun', name: 'Staggered', dur: 3, flags: { stun: 1 }, stagger: 1 }, null);
  addAura(m, { id: 'staggered', name: 'Staggered', dur: 4, mods: { taken: 1.25 }, icon: ['burst', '#ffd040', '#3a2800'] }, null);
  ftext(m, 'Staggered!', '#ffd040', 1.4); shake(5); SFX.play('slam');
  spawnFx('ring', m.x, m.y - m.h * 0.5, { color: '#ffd040', r: 70 });
  m.guard = 0; m.guardUp = Game.t + 3;
}
// A root or a slow wears the guard once per kind (its name) in 8 s: a frost bolt's chill at every
// cast, or a root a ground effect lays each tick, must not keep a boss staggered.
function guardWear(m, a, n) {
  const T = m.guardT || (m.guardT = {}), k = a.name || a.id;
  if (Game.t < (T[k] || -1)) return;
  T[k] = Game.t + 8;
  guardHit(m, n);
}

function addCombo(c, n) { c.cp = Math.min(5, (c.cp || 0) + n); }

// ----------------------------------------------------------------- movement helpers
function dashTo(c, t) {
  const side = c.x < t.x ? -1 : 1;
  const tx = clamp(t.x + side * (reach(c, t) - 8), 16, WORLD_W - 16);
  spawnFx('dash', c.x, c.y, { tx });
  c.x = tx; c.facing = -side;
  if (!c.fly) { c.y = footY(t); c.gy = c.y; c.vy = 0; c.air = false; } // lands on the target's footing
  SFX.play('charge');
}

// Move a unit sideways by dx (a shove, a pull, a leap back), never off the map nor off the
// ledge it stands on, and never off a rope: one that is climbing stays put.
function shoveX(u, dx) {
  if (u.climb || !dx) return;
  let lo = 20, hi = WORLD_W - 20;
  const pl = !u.air && !u.fly && footY(u) < GROUND ? platUnder(u.x, footY(u)) : null;
  if (pl) { lo = Math.max(lo, pl.x1 + 12); hi = Math.min(hi, pl.x2 - 12); }
  // a unit already nearer the lip than that is not pushed back the other way
  u.x = dx < 0 ? Math.max(u.x + dx, Math.min(lo, u.x)) : Math.min(u.x + dx, Math.max(hi, u.x));
}

function blinkUnit(c, d) {
  const nx = clamp(c.x + c.facing * d, 16, WORLD_W - 16);
  spawnFx('blink', c.x, c.y - 30, {});
  c.x = nx;
  spawnFx('blink', c.x, c.y - 30, {});
  c.auras = c.auras.filter((a) => !(a.flags && (a.flags.stun || a.flags.root)));
  SFX.play('blink');
}

// ----------------------------------------------------------------- projectiles
const PROJ_SPEED = { arrow: 720, arrowg: 720, holy: 520, fire: 480, frost: 540, shadow: 480, arcane: 560, nature: 500, hammer: 560, meteor: 700, web: 460, bolt: 900 };

function fireProjectile(src, tgt, kind, onHit, o = {}) {
  if (!tgt) return;
  const y0 = src.y - src.h * 0.62;
  const p = { src, tgt, kind, onHit, x: src.x + src.facing * 16, y: y0, t: 0, rot: 0, ab: AB_CTX };
  if (o.fromSky) { p.x = tgt.x - 160; p.y = -40; }
  p.speed = PROJ_SPEED[kind] || 500;
  Game.projectiles.push(p);
  if (kind !== 'bolt') SFX.play(kind === 'arrow' || kind === 'arrowg' ? 'bow' : kind === 'hammer' ? 'throw' : 'cast_' + (kind === 'meteor' ? 'fire' : kind)); // a lightning bolt has its own crack
}

function updateProjectiles(dt) {
  for (let i = Game.projectiles.length - 1; i >= 0; i--) {
    const p = Game.projectiles[i];
    p.t += dt; p.rot += dt * 14;
    const t = p.tgt;
    if (!t.alive && p.t > 0.05) { Game.projectiles.splice(i, 1); continue; }
    const tx = t.x, ty = t.y - t.h * 0.5;
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    const step = p.speed * dt;
    if (d <= step + 10 || p.t > 3) {
      Game.projectiles.splice(i, 1);
      if (t.alive) {
        withAbCtx(p.ab || null, () => p.onHit(t));
        spawnFx('impact', tx, ty, { color: projColor(p.kind), kind: p.kind, ab: p.ab, ang: p.ang });
      }
      continue;
    }
    p.x += (dx / d) * step; p.y += (dy / d) * step;
    p.ang = Math.atan2(dy, dx);
    if (p.kind !== 'arrow' && p.kind !== 'arrowg' && Math.random() < 0.7 && !(typeof cfxOn === 'function' && cfxOn())) Game.particles.push({ x: p.x, y: p.y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.35, t: 0, c: projColor(p.kind), s: p.kind === 'meteor' ? 5 : 2.5 });
  }
}

function projColor(kind) {
  return { arrow: '#d0c0a0', arrowg: '#80e060', holy: '#ffe890', fire: '#ff8a30', frost: '#a0e0ff', shadow: '#b070ff', arcane: '#ff90ff', nature: '#90f070', hammer: '#ffe080', meteor: '#ff6020', web: '#e0e0e0', bolt: '#a0d8ff' }[kind] || '#ffffff';
}

// ----------------------------------------------------------------- ground effects
function addGroundEffect(src, x, o) {
  Game.ground.push(Object.assign({ src, x, y: o.at ? footY(o.at) : src ? footY(src) : GROUND, el: 0, tickT: 0, ab: AB_CTX }, o, { at: null }));
}

function updateGround(dt) {
  for (let i = Game.ground.length - 1; i >= 0; i--) {
    const g = Game.ground[i];
    g.el += dt; g.tickT += dt;
    if (g.tickT >= g.tick) {
      g.tickT -= g.tick;
      quietHit(() => withAbCtx(g.ab || null, () => {
        for (const e of enemiesNear(g.src, g.x, g.r, 0, g.y)) g.fn(e);
        if (g.onSelf && g.src && g.src.alive && levelWith(g.src,g.y) && Math.abs(g.src.x - g.x) <= g.r) g.onSelf(g.src);
      }));
      if (g.rain) for (let k = 0; k < 6; k++) Game.particles.push({ x: g.x + rand(-g.r, g.r), y: g.y - rand(160, 260), vx: 60, vy: 520, life: 0.45, t: 0, c: g.color, s: 4 });
    }
    if (g.el >= g.dur) Game.ground.splice(i, 1);
  }
}

// ----------------------------------------------------------------- visual effects
function spawnFx(type, x, y, o = {}) {
  // a heal or a buff circles the body it is for instead of standing over it as a column of light
  if ((type === 'heal' || type === 'glow') && typeof wrapFxHook === 'function' && wrapFxHook(type, x, y, o)) return;
  // a bolt's impact and a shock ring are painted (js/render/castfx.js)
  if (type === 'impact' && typeof cfxImpact === 'function' && cfxImpact(x, y, o)) return;
  if (type === 'ring' && typeof cfxRingAt === 'function' && cfxRingAt(x, y, o)) return;
  const life = { slash: 0.22, burst: 0.4, ring: 0.5, glow: 0.8, lightning: 0.25, beam: 0.6, drain: 0.5, heal: 0.8, levelup: 2.2, impact: 0.3, dash: 0.3, blink: 0.4, summon: 0.8, quest: 1.5 }[type] || 0.5;
  Game.fx.push(Object.assign({ type, x, y, t: 0, life }, o));
  if (type === 'heal' || type === 'levelup' || type === 'glow') for (let k = 0; k < (type === 'levelup' ? 40 : 12); k++) Game.particles.push({ x: x + rand(-18, 18), y: y - rand(0, 60), vx: rand(-15, 15), vy: rand(-90, -30), life: rand(0.5, 1.1), t: 0, c: type === 'levelup' ? '#ffe060' : o.color || '#80ff80', s: rand(2, 3.5) });
  if (type === 'quest') for (let k = 0; k < 24; k++) Game.particles.push({ x: x + rand(-26, 26), y: y - rand(0, 44), vx: rand(-20, 20), vy: rand(-160, -60), g: -40, life: rand(0.8, 1.4), t: 0, c: '#ffe070', s: rand(4, 6), sp: 1 }); // a turn-in: gold twinkles rise
}

// The chip of a health bar: the health lost in the last blows lingers CHIP_HOLD seconds (a new blow
// starts the wait again), then drains towards the bar, quickly at first and easing in (never slower
// than CHIP_MIN_RATE of the bar a second). A heal or regeneration past it clears it at once. It is kept
// in points of health, so a change of maximum health (gear, a buff) never shows as a blow. o keeps the
// state (a unit, or the HUD's own record); dt is the drawn frame's time, 0 through a hit-stop, so the
// chip holds while the world does. Returns where the chip ends, as a share of the bar.
const CHIP_HOLD = 0.4, CHIP_RATE = 7, CHIP_MIN_RATE = 0.12;
function hpChip(o, hp, max, dt) {
  hp = Math.max(0, hp);
  if (o.chipLag == null || hp >= o.chipLag) { o.chipLag = hp; o.chipHold = 0; }
  else if (hp < (o.chipHp ?? hp)) o.chipHold = CHIP_HOLD;
  o.chipHp = hp;
  if (o.chipLag > hp && (o.chipHold -= dt) <= 0) o.chipLag = Math.max(hp, o.chipLag - Math.max(CHIP_MIN_RATE * max * dt, (o.chipLag - hp) * (1 - Math.exp(-CHIP_RATE * dt))));
  return max > 0 ? Math.min(1, o.chipLag / max) : 0;
}

// A spray of particles; dir (-1 or 1) throws them all one way, as a blow carries through.
function burstParticles(x, y, c, n, dir) {
  for (let k = 0; k < n; k++) Game.particles.push({ x, y, vx: dir ? dir * rand(40, 220) : rand(-120, 120), vy: rand(-180, -30), g: 600, life: rand(0.3, 0.6), t: 0, c, s: rand(1.5, 3) });
}

// Floating text over a unit. kind: 'crit' (bursts, drawn on top), 'in' (a blow to the hero: rises
// less), 'dot' (a tick: smaller and lower), 'status' (Dodge, Stunned...: brief, no pop), 'heal', 'xp'
// (rises less, like 'in', so it stays under the toasts; giveXP merges a quick run of them), 'rep' (renown:
// beside the experience, and lingers), or none. Over a creature a text starts on its head, just under the
// bars of its plate, not on them. Every text rises and eases to a stop (Game.updateFx). The texts over one unit form
// a ladder: a new one starts at the bottom and pushes the older ones up out of its way (ftPush), so a
// flurry never piles numbers on one another; and texts that follow each other within FT_LANE_GAP step
// from the middle to the right and to the left, so the ladder zigzags. Ticks, experience and renown
// keep to the middle. Texts over different units keep clear of each other too (ftLayout), so over a
// pack bunched round the hero one blast's numbers fall into a row or two instead of a block. A ladder
// holds FT_UNIT_MAX (the top one goes when a new one comes), a text pushed far up fades out early
// (FT_HIGH), and there are at most FT_MAX texts at once.
const FT_LANE_GAP = 0.45, FT_LANE_X = [0, 16, -16], FT_SPACE = 7, FT_UNIT_MAX = 6, FT_MAX = 30;
function ftext(u, text, color, size, kind) {
  const T = Game.texts;
  // the newest text over this unit (the new one goes under it), the newest that took a lane, and the oldest
  let prev = null, lp = null, n = 0, top = -1;
  for (let i = T.length - 1; i >= 0; i--) { const g = T[i]; if (g.u !== u) continue; if (!prev) prev = g; if (!lp && g.lane >= 0) lp = g; n++; top = i; }
  if (n >= FT_UNIT_MAX) { T[top].gone = true; T.splice(top, 1); }
  const high = kind === 'xp' || kind === 'rep'; // what the hero earns
  const lane = kind === 'dot' || high ? -1 : lp && lp.t < FT_LANE_GAP ? (lp.lane + 1) % FT_LANE_X.length : 0;
  // from the top of the body as it is drawn (a painted creature's own height; the headless tools have no sprites)
  const head = u.y - (typeof unitHeight === 'function' && u.tpl ? unitHeight(u) : u.h) - (u.fly && u.alive ? 26 : 0);
  const x = u.x + (lane > 0 ? FT_LANE_X[lane] : 0) + rand(-3, 3);
  const y = head + (u.kind === 'mob' ? 4 : -12) + (kind === 'dot' ? 10 : 0);
  const f = { x, y, y0: y, push: 0, u, prev, lane, kind: kind || null, text: String(text), color: color || '#fff', size: size || 1, t: 0, life: kind === 'status' ? 0.7 : kind === 'rep' ? 1.4 : 1.1, vx: rand(-4, 4), n: 0, cut: null, gone: false };
  T.push(f);
  ftLayout(T); // make room at once (a hit-stop may hold the world now)
  if (T.length > FT_MAX) { // the oldest tick or status word goes first, then the oldest that is not a crit
    let i = T.findIndex((g) => g.kind === 'dot' || g.kind === 'status');
    if (i < 0) i = T.findIndex((g) => g.kind !== 'crit');
    T[Math.max(0, i)].gone = true; T.splice(Math.max(0, i), 1);
  }
  return f;
}
// Keeps the text above f clear of it, pushing it up if f has come too close (a younger text rises
// faster, so it catches up with the one before it). True if it moved it.
function ftPush(f) {
  const g = f.prev;
  if (!g) return false;
  if (g.gone) { f.prev = null; return false; }
  const top = f.y - (f.size + g.size) * FT_SPACE;
  if (g.y <= top) return false;
  g.push += g.y - top; g.y = top;
  return true;
}
// Lays every text out: first each unit's own ladder (ftPush, newest first); then, from the bottom of
// the screen up, each text pushes up whatever above it it would touch, over its own unit or another
// (side by side, as over a bunched pack, where one blast's numbers fall into a row or two). A pushed
// text only rises, above the ones already placed, so the sweep leaves no two touching. Widths are
// reckoned from a text's length (FT_CHAR_W is half a character of the 15 px bold face; the outline
// adds 2 px a side), so no canvas is needed. A text pushed more than FT_HIGH above where it started
// (a tall stack over a pack under a hail of blows), or above FT_TOP on the stage (where the frames and
// the menu sit), fades out over FT_CUT (cut: when), once it has been up FT_READ to be read, so the stack
// stays over the fight and never climbs behind the frames.
const FT_CHAR_W = 4.5, FT_HIGH = 92, FT_CUT = 0.2, FT_READ = 0.35, FT_TOP = 104;
const FT_ORD = []; // the texts from the bottom up (kept between frames, so a layout makes no garbage)
// a is placed before b: lower on the screen; on a level row, further left (a row then holds every other one)
function ftBefore(a, b) { return a.y > b.y + 0.5 || (a.y >= b.y - 0.5 && a.x < b.x); }
function ftLayout(T) {
  for (let i = T.length - 1; i >= 0; i--) ftPush(T[i]);
  const ceil = FT_TOP + VH - STAGE_H - ((typeof Render !== 'undefined' && Number(Render.camY)) || 0); // FT_TOP in world y
  const O = FT_ORD, n = T.length;
  for (let i = 0; i < n; i++) { // newest first (the lowest, mostly), so this sort has little to do
    const g = T[n - 1 - i]; let j = i;
    while (j > 0 && ftBefore(g, O[j - 1])) { O[j] = O[j - 1]; j--; }
    O[j] = g;
  }
  for (let i = 0; i < n; i++) {
    const f = O[i], hw = f.text.length * f.size * FT_CHAR_W + 2;
    for (let j = i + 1; j < n; j++) {
      const g = O[j];
      if (Math.abs(g.x - f.x) >= hw + g.text.length * g.size * FT_CHAR_W + 2) continue;
      const top = f.y - (f.size + g.size) * FT_SPACE;
      if (g.y <= top) continue;
      g.push = (g.push || 0) + g.y - top; g.y = top; // placed texts never move again, so none can come to touch it
      let k = j; // it rose: it waits its turn behind the texts now below it (and the one in its place is looked at)
      while (k + 1 < n && ftBefore(O[k + 1], g)) { O[k] = O[k + 1]; k++; }
      if (k > j) { O[k] = g; j--; }
    }
    if (f.cut == null && f.t >= FT_READ && (f.y0 - f.y > FT_HIGH || f.y < ceil)) f.cut = f.t;
  }
}
