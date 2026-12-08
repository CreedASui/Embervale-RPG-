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

function setTimeout0(delay, fn) { Game.timers.push({ at: Game.t + delay, fn, ab: AB_CTX }); }
function shake(amt) { Game.shake = Math.max(Game.shake, amt); }

// ----------------------------------------------------------------- damage
function levelScale(src, tgt) {
  if (!src) return 1;
  const d = (src.level || 1) - (tgt.level || 1);
  if (src.kind === 'mob') return clamp(1 + 0.05 * d, 0.7, 1.3);
  return clamp(1 + 0.03 * d, 0.7, 1.15);
}

function dealDamage(src, tgt, amt, school, o = {}) {
  if (!tgt || !tgt.alive) return 0;
  if (tgt.kind === 'mob' && tgt.state === 'evade') { ftext(tgt, 'Evade', '#ffffff'); return 0; }
  if (hasFlag(tgt, 'immune')) { ftext(tgt, 'Immune', '#ffffff'); return 0; }
  const raw = amt;
  if (src) {
    amt *= (src.st.dmgMult || 1) * aMod(src, 'dmg');
    if (school !== 'physical' && src.st.spellMult) amt *= src.st.spellMult;
    const op = talentOwner(src);
    if (op && op.T) amt *= talentDamageMult(op, src, tgt, school, o);
    amt *= levelScale(src, tgt);
    if (src.kind === 'player' && hasFlag(src, 'stealth') && !o.dot) removeAura(src, 'stealth');
  }
  if (school === 'physical') amt *= 1 - armorDR(tgt.st.armor || 0, src ? src.level : 1);
  amt *= aMod(tgt, 'taken');
  if (tgt.T && tgt.T.taken) amt *= 1 - Math.min(0.3, tgt.T.taken);
  if (tgt.kind === 'player' && tgt.race === 'undead' && school === 'shadow') amt *= 0.88;
  if (o.crit) amt *= school === 'physical' || o.melee ? 2 : tal(talentOwner(src), 'ruin') ? 2 : 1.5;
  amt = Math.max(1, Math.round(amt));

  // absorb shields
  let absorbed = 0;
  for (const a of tgt.auras) {
    if (a.absorb > 0 && amt > 0) { const take = Math.min(a.absorb, amt); a.absorb -= take; amt -= take; absorbed += take; if (a.absorb <= 0) a.dur = 0; }
  }
  if (amt <= 0) { ftext(tgt, 'Absorb', '#ffffff'); return 0; }
  if (tgt.kind === 'player' && tgt.T) amt = talentOnHurt(tgt, src, amt, o);
  // the hero's last few hurts, for the death recap: who, with what (o.what, o.kind), and how much
  if (tgt.kind === 'player') {
    const L = tgt.hurtLog || (tgt.hurtLog = []);
    L.push({ t: Game.t, who: src ? src.name : o.who || 'The ground', what: o.what || (o.dot ? 'Damage over time' : 'Attack'), kind: o.kind || null, amt });
    if (L.length > 10) L.shift();
  }

  tgt.hp -= amt;
  tgt.anim.hurt = 0.18;
  if (tgt.guardMax && o.crit && src && isPlayerSide(src) && tgt.hp > 0) guardHit(tgt, 3); // a telling blow rocks a guard a little
  enterCombat(tgt); if (src) enterCombat(src);

  // threat & aggro
  if (tgt.kind === 'mob' && src) {
    const k = src.kind === 'totem' ? src.owner : src;
    const mult = src.kind === 'pet' ? (src.tpl.id === 'pet_wolf' ? 2.2 : src.tpl.id === 'pet_skeleton' ? 1.8 : 0.6) * (1 + tal(src.owner, 'petThreat')) : 1;
    tgt.threat.set(k, (tgt.threat.get(k) || 0) + amt * mult);
    if (tgt.state === 'idle') aggroMob(tgt, k);
  }
  // rage from taking damage
  if (tgt.kind === 'player' && tgt.resType === 'rage') tgt.res = Math.min(tgt.st.maxRes, tgt.res + (amt / tgt.st.maxHp) * 55 * (1 + tal(tgt, 'rage')));
  // breakable crowd control
  for (const a of tgt.auras) if (a.breakDmg) { a.dmgTaken = (a.dmgTaken || 0) + amt; if (a.dmgTaken > a.breakDmg * tgt.st.maxHp) a.dur = 0; }
  if (tgt.kind === 'player' && hasFlag(tgt, 'stealth')) removeAura(tgt, 'stealth');
  // thorns (Thundermantle)
  if (o.melee && src && src.alive) {
    const sh = tgt.auras.find((a) => a.thorns && a.charges > 0);
    if (sh) { sh.charges--; if (sh.charges <= 0) sh.dur = 0; spawnFx('lightning', tgt.x, tgt.y - 40, { tx: src.x, ty: src.y - src.h * 0.5 }); dealDamage(tgt, src, sh.thorns, 'nature', {}); }
  }

  // floating text
  let col = '#ffffff';
  if (tgt.kind === 'player') col = '#ff4040';
  else if (tgt.kind === 'pet') col = '#ff9070';
  else if (school !== 'physical') col = SCHOOL_COLOR[school] || '#ffffff';
  else if (src && src.kind === 'pet') col = '#d0d0d0';
  ftext(tgt, (o.crit ? '' : '') + amt + (o.crit ? '!' : ''), o.crit ? '#ffe040' : col, o.crit ? 1.45 : o.dot ? 0.85 : 1);
  if (o.crit && src && src.kind === 'player') shake(2.5);
  if (src && src.kind === 'player' && !o.dot) {
    if (school === 'physical') SFX.play(o.crit ? 'crit' : 'hit');
    else { SFX.play('impact_' + school); if (o.crit) SFX.play('crit_spell'); }
  }
  if (tgt.kind === 'player') SFX.play('hurt');
  if (school === 'physical' && !o.dot) burstParticles(tgt.x, tgt.y - tgt.h * 0.5, tgt.kind === 'mob' ? bloodColor(tgt) : '#c03030', 5);

  if (tgt.hp <= 0) killUnit(tgt, src);
  else if (tgt.kind === 'player' && tgt.T) talentAfterHurt(tgt, src, o);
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
  if (Math.random() < d) { ftext(tgt, 'Dodge', '#ffffff'); SFX.play('whiff'); return true; }
  return false;
}

// A two-hander's swing builds Rage as a one-hander of this speed would, blow for blow.
const TWO_HAND_RAGE_SPEED = 2.2;
// Player/pet weapon strike. o: {mult, bonus, auto, noRage, ignoreRange}
function meleeStrike(c, t, o = {}) {
  if (!t || !t.alive) return 0;
  if (c.kind === 'player') startSwing(c, o.off ? 'off' : null); else c.anim.atk = 0;
  const st = c.st;
  if (rollDodge(c, t)) return 0;
  let dmg = o.off ? (rand(st.owmin, st.owmax) + (st.ap / 14) * st.owspd) * DUAL_OFF_MULT * (1 + tal(c, 'offDmg')) : rand(st.wmin, st.wmax) + (st.ap / 14) * st.wspd * (st.grip || 1);
  dmg = dmg * (o.mult || 1) + (o.bonus || 0) * rand(1 - DMG_SPREAD, 1 + DMG_SPREAD);
  const crit = (tal(c, 'ambush') > 0 && hasFlag(c, 'stealth')) || Math.random() < st.crit + talentCrit(c);
  const done = dealDamage(c, t, dmg, 'physical', { melee: true, crit, auto: o.auto });
  if (c.kind === 'player' && c.resType === 'rage' && !o.noRage && done > 0) c.res = Math.min(c.st.maxRes, c.res + (crit ? 13 : 9) * (o.off ? 0.5 : st.grip > 1 ? st.wspd / TWO_HAND_RAGE_SPEED : 1) * (1 + tal(c, 'rage')));
  spawnFx('slash', t.x - c.facing * 6, t.y - t.h * 0.55, { color: crit ? '#ffe060' : '#ffffff', dir: c.facing });
  return done;
}

function rangedStrike(c, t, o = {}) {
  if (!t || !t.alive) return 0;
  if (rollDodge(c, t)) return 0;
  const st = c.st;
  let dmg = rand(st.wmin, st.wmax) + (st.rap / 14) * st.wspd;
  dmg = dmg * (o.mult || 1) + (o.bonus || 0) * rand(1 - DMG_SPREAD, 1 + DMG_SPREAD);
  return dealDamage(c, t, dmg, 'physical', { crit: Math.random() < st.crit + talentCrit(c), auto: o.auto });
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
    addAura(c, { id: 'earthshield', name: 'Earth Shield', dur: 20, absorb: amt * 0.5, icon: ['shield', '#a08040', '#302010'] }, c);
  }
  const before = t.hp;
  t.hp = Math.min(t.st.maxHp, t.hp + amt);
  ftext(t, '+' + amt + (crit ? '!' : ''), '#40ff60', crit ? 1.3 : o.hot ? 0.85 : 1.05);
  if (!o.hot) { spawnFx('heal', t.x, t.y, {}); SFX.play('heal'); }
  return t.hp - before;
}

function killUnit(u, killer) {
  if (!u.alive) return;
  u.alive = false; u.hp = 0; u.cast = null; u.deadT = 0;
  u.auras = [];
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
    if (a.flags.fear) { ftext(t, 'Immune', '#ffffff'); return null; }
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
  if (a.flags && a.flags.stun && !a.stagger) ftext(t, 'Stunned', '#ffd040', 0.9); // a stagger names itself
  if (a.flags && a.flags.fear) ftext(t, 'Feared', '#c080ff', 0.9);
  if (a.flags && a.flags.root) ftext(t, 'Rooted', '#80d0ff', 0.9);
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
    if (!silent) ftext(u, 'Interrupted', '#ffffff', 0.9);
    if (u.kind === 'mob') u.castLock = 1.5;
  }
}

// ----------------------------------------------------------------- guard
// A boss (and a Rift champion) carries a gold guard bar under its health. Stuns, fears, roots, slows,
// interrupts and telling blows wear it down; at nothing it is Staggered: its move is broken, it stands
// dazed for 3 s and takes a quarter more damage for 4 s, and the guard comes back a little stronger.
function setGuard(m, n) { m.guard = m.guardMax = m.guard0 = n; }
function guardHit(m, n) {
  if (!m.guardMax || !m.alive || m.state === 'evade' || hasFlag(m, 'immune')) return;
  m.guard -= n;
  if (n >= 10) ftext(m, `Guard -${n}`, '#ffd040', 0.85);
  if (m.guard > 0) return;
  m.cast = null; m.tele = null; m.castLock = 1.5;
  addAura(m, { id: 'stun', name: 'Staggered', dur: 3, flags: { stun: 1 }, stagger: 1 }, null);
  addAura(m, { id: 'staggered', name: 'Staggered', dur: 4, mods: { taken: 1.25 }, icon: ['burst', '#ffd040', '#3a2800'] }, null);
  ftext(m, 'Staggered!', '#ffd040', 1.4); shake(5); SFX.play('slam');
  spawnFx('ring', m.x, m.y - m.h * 0.5, { color: '#ffd040', r: 70 });
  m.guardMax += 25; m.guard = m.guardMax;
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
        spawnFx('impact', tx, ty, { color: projColor(p.kind) });
      }
      continue;
    }
    p.x += (dx / d) * step; p.y += (dy / d) * step;
    p.ang = Math.atan2(dy, dx);
    if (p.kind !== 'arrow' && p.kind !== 'arrowg' && Math.random() < 0.7) Game.particles.push({ x: p.x, y: p.y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.35, t: 0, c: projColor(p.kind), s: p.kind === 'meteor' ? 5 : 2.5 });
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
      withAbCtx(g.ab || null, () => {
        for (const e of enemiesNear(g.src, g.x, g.r, 0, g.y)) g.fn(e);
        if (g.onSelf && g.src && g.src.alive && Math.abs(g.src.x - g.x) <= g.r) g.onSelf(g.src);
      });
      if (g.rain) for (let k = 0; k < 6; k++) Game.particles.push({ x: g.x + rand(-g.r, g.r), y: GROUND - rand(160, 260), vx: 60, vy: 520, life: 0.45, t: 0, c: g.color, s: 4 });
    }
    if (g.el >= g.dur) Game.ground.splice(i, 1);
  }
}

// ----------------------------------------------------------------- visual effects
function spawnFx(type, x, y, o = {}) {
  const life = { slash: 0.22, burst: 0.4, ring: 0.5, glow: 0.8, lightning: 0.25, beam: 0.6, drain: 0.5, heal: 0.8, levelup: 2.2, impact: 0.3, dash: 0.3, blink: 0.4, summon: 0.8, quest: 1.5 }[type] || 0.5;
  Game.fx.push(Object.assign({ type, x, y, t: 0, life }, o));
  if (type === 'heal' || type === 'levelup' || type === 'glow') for (let k = 0; k < (type === 'levelup' ? 40 : 12); k++) Game.particles.push({ x: x + rand(-18, 18), y: y - rand(0, 60), vx: rand(-15, 15), vy: rand(-90, -30), life: rand(0.5, 1.1), t: 0, c: type === 'levelup' ? '#ffe060' : o.color || '#80ff80', s: rand(2, 3.5) });
}

function burstParticles(x, y, c, n) {
  for (let k = 0; k < n; k++) Game.particles.push({ x, y, vx: rand(-120, 120), vy: rand(-180, -30), g: 600, life: rand(0.3, 0.6), t: 0, c, s: rand(1.5, 3) });
}

function ftext(u, text, color, size) {
  const x = u.x + rand(-10, 10), y = u.y - u.h - 12;
  Game.texts.push({ x, y, text: String(text), color: color || '#fff', size: size || 1, t: 0, life: 1.1, vx: rand(-14, 14) });
}
