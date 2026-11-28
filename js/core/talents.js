'use strict';
// Talent points: spending, resetting, and the summed effects (p.T) that the
// stat and combat code reads. Data lives in js/data/talents.js.

// The ability whose effects are resolving right now ('auto' for weapon swings,
// null for anything else). Projectiles, auras, ground effects and timers
// remember it, so a talent such as "Rend deals 20% more damage" also reaches
// the ticks that land seconds later.
let AB_CTX = null;
function withAbCtx(id, fn) {
  const prev = AB_CTX;
  AB_CTX = id;
  try { return fn(); } finally { AB_CTX = prev; }
}

function tal(u, key) { return (u && u.T && u.T[key]) || 0; }

// The player whose talents apply to damage from u (the player, their pet or their totem).
function talentOwner(u) {
  if (!u) return null;
  if (u.kind === 'player') return u;
  if ((u.kind === 'pet' || u.kind === 'totem') && u.owner && u.owner.kind === 'player') return u.owner;
  return null;
}

function talentPoints(p) { return Math.max(0, p.level - 1); }
function talentRank(p, id) { return (p.talents && p.talents[id]) || 0; }
function talentSpent(p) { let n = 0; for (const k in p.talents || {}) n += p.talents[k]; return n; }
function treeSpent(p, treeId) {
  let n = 0;
  for (const k in p.talents || {}) if (TALENT_BY_ID[k] && TALENT_BY_ID[k].tree === treeId) n += p.talents[k];
  return n;
}
function talentsUnspent(p) { return talentPoints(p) - talentSpent(p); }

// Why a point cannot go into this talent right now, or null.
function talentBlock(p, id) {
  const t = TALENT_BY_ID[id];
  if (!t || t.cls !== p.cls) return 'Not your class';
  if (talentRank(p, id) >= t.max) return 'Fully learned';
  if (talentsUnspent(p) <= 0) return p.level >= LEVEL_CAP ? 'No points left' : `Next point at level ${p.level + 1}`;
  const need = TALENT_REQ[t.row];
  const have = treeSpent(p, t.tree);
  if (have < need) return `Requires ${need} points in ${TALENTS[p.cls].find((x) => x.id === t.tree).name} (${have}/${need})`;
  return null;
}

function learnTalent(p, id) {
  const err = talentBlock(p, id);
  if (err) return err;
  p.talents[id] = talentRank(p, id) + 1;
  applyTalents(p);
  return null;
}

function resetTalents(p) {
  p.talents = {};
  applyTalents(p);
  for (const id of ['rampage', 'pom', 'nightfall', 'secondwind', 'earthshield']) removeAura(p, id);
}

// Spend the character's points along a talent plan (bots, "Suggest" button).
function autoTalents(p, treeIdx) {
  const plan = talentPlan(p.cls, treeIdx);
  for (const id of plan) {
    if (talentsUnspent(p) <= 0) break;
    const want = plan.filter((x) => x === id).length;
    if (talentRank(p, id) < want && !talentBlock(p, id)) p.talents[id] = talentRank(p, id) + 1;
  }
  applyTalents(p);
}

function talentFx(p) {
  const T = {};
  for (const id in p.talents || {}) {
    const t = TALENT_BY_ID[id];
    if (!t || t.cls !== p.cls) continue;
    const r = Math.min(p.talents[id], t.max);
    for (const k in t.fx) T[k] = (T[k] || 0) + t.fx[k] * r;
  }
  return T;
}

// Recompute p.T (and the stats that depend on it), keeping hp/res proportional.
function applyTalents(p) {
  if (!p.talents) p.talents = {};
  // drop points that no longer fit (fewer levels, changed data)
  let over = talentSpent(p) - talentPoints(p);
  if (over > 0) p.talents = {};
  for (const id of Object.keys(p.talents)) if (!TALENT_BY_ID[id] || TALENT_BY_ID[id].cls !== p.cls) delete p.talents[id];
  p.T = talentFx(p);
  if (p.st) recalcPlayer(p, true);
  if (p.pet && p.pet.alive) { const pct = p.pet.hp / p.pet.st.maxHp; p.pet.st = petStats(p, p.pet.petKind); p.pet.hp = Math.max(1, Math.round(p.pet.st.maxHp * pct)); }
}

// ---------------------------------------------------------------- ability hooks
function playerCost(p, ab) {
  const base = abilityCost(ab, p.level);
  if (!base || p.kind !== 'player') return base;
  const red = Math.min(0.9, tal(p, 'cost') + tal(p, 'cost_' + ab.id));
  return Math.round(base * (1 - red));
}
function playerCd(p, ab) { return ab.cd ? Math.max(0.5, ab.cd - tal(p, 'cd_' + ab.id)) : 0; }
function playerCast(p, ab) { return ab.cast ? Math.max(0.4, ab.cast - tal(p, 'cast_' + ab.id)) : 0; }

// An aura that makes the next cast of these abilities instant ('*' = any).
function instantAura(p, ab) {
  if (!ab.cast) return null;
  return p.auras.find((a) => a.instant && (a.instant === '*' || a.instant === ab.id)) || null;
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
  if (T.shatter && school !== 'physical') {
    if (hasFlag(tgt, 'root')) m += 0.5;
    else if (tgt.auras.some((a) => a.debuff && a.mods && a.mods.speed < 1)) m += 0.25;
  }
  if (T.sealFate && src.finisherCp >= 5) m += 0.2;
  return m;
}

function talentCrit(c) { return c.kind === 'player' && AB_CTX ? tal(c, 'crit_' + AB_CTX) : 0; }

// After a hit landed: leech, procs and capstones.
function talentAfterHit(src, tgt, amt, raw, school, o) {
  const op = talentOwner(src);
  if (!op || !op.T || !op.alive) return;
  const T = op.T;
  if (src === op) {
    const leech = T['leech_' + school] || 0;
    if (leech && amt > 0) healUnit(op, op, amt * leech, { hot: true });
    if (T.swiftmend && AB_CTX === 'd_tempest') healUnit(op, op, amt * 0.2, { hot: true });
    if (T.primal && op.form === 'bear' && o.crit) healUnit(op, op, op.st.maxHp * 0.05, { hot: true });
    if (T.sealFate && AB_CTX === 'r_gouge' && o.crit) addCombo(op, 1);
    if (T.ignite && school === 'fire' && o.crit && !o.dot && tgt.alive) {
      addAura(tgt, { id: 'ignite', name: 'Ignite', ab: 'ignite', dur: 4, tick: 2, debuff: 1, school: 'fire', perTick: (amt * 0.5) / 2, icon: ['flame', '#ffe040', '#602000'] }, op);
    }
    if (T.nightfall && o.dot && school === 'shadow' && Math.random() < 0.15 && !op.auras.some((a) => a.id === 'nightfall')) {
      addAura(op, { id: 'nightfall', name: 'Nightfall', dur: 12, instant: 'wl_bolt', icon: ['moon', '#a060ff', '#200040'] }, op);
      ftext(op, 'Nightfall!', '#c080ff', 0.9);
    }
    if (T.overload && AB_CTX === 's_bolt' && !o.echo && Math.random() < 0.35) {
      setTimeout0(0.25, () => {
        if (!tgt.alive || !op.alive) return;
        spawnFx('lightning', tgt.x, tgt.y - 260, { tx: tgt.x, ty: tgt.y - tgt.h * 0.5 });
        dealDamage(op, tgt, raw * 0.6, 'nature', { echo: true, crit: Math.random() < op.st.scrit });
      });
    }
    if (T.eclipse && AB_CTX === 'd_thorn' && !o.dot && Math.random() < 0.35) {
      setTimeout0(0.15, () => { if (tgt.alive && op.alive) withAbCtx('d_moon', () => ABIL.d_moon.run(op, tgt)); });
    }
    if (T.holyNova && AB_CTX === 'pr_bolt' && !o.nova && !o.dot) {
      spawnFx('ring', tgt.x, tgt.y - 20, { color: SCHOOL_COLOR.holy, r: 95 });
      for (const e of enemiesNear(op, tgt.x, 95)) if (e !== tgt) dealDamage(op, e, raw * 0.35, 'holy', { nova: true });
    }
  } else if (src.kind === 'pet' && T.spiritBond && amt > 0) healUnit(op, op, amt * 0.15, { hot: true });
}

// When a player takes damage: Soul Link, Second Wind, Retribution.
function talentOnHurt(p, src, amt, o) {
  const T = p.T || {};
  if (T.soulLink && p.pet && p.pet.alive && amt > 1) {
    const share = Math.round(amt * 0.25);
    p.pet.hp -= share; p.pet.anim.hurt = 0.18;
    if (p.pet.hp <= 0) killUnit(p.pet, src);
    amt -= share;
  }
  return amt;
}
function talentAfterHurt(p, src, o) {
  const T = p.T || {};
  if (!p.alive) return;
  if (T.secondWind && p.hp < p.st.maxHp * 0.3 && Game.t >= (p.swReady || 0)) {
    p.swReady = Game.t + 45;
    addAura(p, { id: 'secondwind', name: 'Second Wind', dur: 6, tick: 1, perTickHeal: p.st.maxHp * 0.05, icon: ['heart', '#ff6060', '#401010'] }, p);
    ftext(p, 'Second Wind!', '#80ff80', 1);
  }
  if (T.retAura && o.melee && src && src.alive && src.kind === 'mob') {
    withAbCtx(null, () => dealDamage(p, src, 3 + 1.6 * p.level + p.st.sp * 0.12, 'holy', {}));
  }
}

// When the player (or their pet/totem) kills a creature.
function talentOnKill(p) {
  const T = p.T || {};
  if (T.rampage) { addAura(p, { id: 'rampage', name: 'Rampage', dur: 12, mods: { dmg: 1.2, haste: 1.2 }, icon: ['star', '#ff3010', '#300000'] }, p); }
  if (T.spiritTap) {
    healUnit(p, p, p.st.maxHp * 0.15, { hot: true });
    if (p.resType === 'mana') p.res = Math.min(p.st.maxRes, p.res + p.st.maxRes * 0.15);
  }
  if (T.exec && AB_CTX === 'w_finish') { p.res = Math.min(p.st.maxRes, p.res + 20); ftext(p, '+20 Rage', '#ff6040', 0.9); }
}

// Weapon swing procs.
function talentSwingProc(p, t) {
  const T = p.T || {};
  if (!t || !t.alive) return;
  if (T.sealCmd && Math.random() < 0.3) {
    spawnFx('burst', t.x, t.y - t.h * 0.5, { color: SCHOOL_COLOR.holy });
    withAbCtx('seal', () => spellDamage(p, t, ((p.st.wmin + p.st.wmax) / 2 + (p.st.ap / 14) * p.st.wspd) * 0.7, 'holy', { canCrit: true }));
  }
  if (T.stormstrike && Math.random() < 0.3) {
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

// Shadowstep: Shroud in combat makes every creature fighting you lose track of you.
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
