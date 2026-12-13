'use strict';
// Units: creatures, pets and totems, and the AI that drives them.

const ARCH_SIZE = {
  wolf: [64, 40], boar: [62, 42], bear: [88, 60], spider: [66, 34], scorpion: [62, 34], crab: [58, 32], croc: [96, 30],
  drake: [96, 66], bat: [46, 30], slime: [52, 40], elemental: [56, 84], treant: [52, 78], beetle: [58, 34], imp: [30, 46],
  humanoid: [30, 62], totem: [18, 46],
};

function baseUnit(kind, o) {
  return Object.assign({
    id: uid(), kind, x: 0, y: GROUND, vx: 0, vy: 0, facing: 1, w: 30, h: 62, level: 1,
    hp: 1, res: 0, auras: [], cds: {}, gcd: 0, swing: rand(0.2, 0.8), cast: null, target: null,
    alive: true, combatT: -99, anim: { walk: 0, atk: -1, hurt: 0, hurtK: 0, kbDir: 0, t: Math.random() * 10 },
  }, o);
}

function makeMob(id, level, x, spawnIdx) {
  const tpl = MOBS[id];
  const st = mobStats(tpl, level);
  const [bw, bh] = ARCH_SIZE[tpl.arch] || [40, 50];
  const sz = tpl.size || 1;
  const lh = tpl.look ? (tpl.look.h || 1) : 1, lw = tpl.look ? (tpl.look.w || 1) : 1;
  const m = baseUnit('mob', {
    tpl, name: tpl.name, level, rank: tpl.rank || 'normal', st, hp: st.maxHp,
    x, home: x, spawnIdx, w: bw * sz * lw * US, h: bh * sz * lh * US, size: sz,
    state: 'idle', threat: new Map(), abT: {}, used: {}, wanderT: rand(1, 4), wanderX: x, castLock: 0,
    facing: Math.random() < 0.5 ? -1 : 1, fly: !!tpl.fly,
    dh: typeof spriteHeight === 'function' ? spriteHeight(tpl) : 0,
  });
  // its own list of moves: a boss's phases add to it (and an evade puts it back), timers run at cdMul
  m.ab = (tpl.ab || []).slice(); m.cdMul = 1;
  for (const a of m.ab) m.abT[a.t] = (a.cd || 0) * rand(0.3, 0.7);
  if (m.rank === 'boss') setGuard(m, 100);
  return m;
}

// ----------------------------------------------------------------- pets & totems
function petStats(owner, kind) {
  const L = owner.level;
  const imp = kind === 'imp', bones = kind === 'skeleton';
  const hit = mobBaseDps(L) * 2 * (imp ? 0.85 : bones ? 0.8 : 0.75);
  return {
    maxHp: Math.round(mobBaseHp(L) * (imp ? 0.6 : bones ? 0.9 : 1.0) * (1 + tal(owner, 'petHp'))), hitMin: Math.round(hit * 0.85), hitMax: Math.round(hit * 1.15), atkSpeed: 2,
    armor: imp ? 20 * L : bones ? 40 * L : 45 * L, dodge: 0.05, crit: 0.05, scrit: 0.05, ap: 0, rap: 0, sp: owner.st.sp * 0.5, maxRes: 0, dmgMult: 1, speed: owner.st.speed * 1.05,
    wmin: 1, wmax: 2, wspd: 2,
  };
}

// A pet's blow: its own strength, plus the share of its master's power that the pet talents lend it.
// Read from the master's stats at every blow, so new gear shows at once.
function petBlow(pet) {
  const o = pet.owner;
  return (rand(pet.st.hitMin, pet.st.hitMax) + tal(o, 'petAp') * (o.st.rap / 14) * 2 + tal(o, 'petSp') * o.st.sp) * (o.st.pace || 1); // it follows its master's pace
}

function summonPet(owner, kind) {
  const id = { imp: 'pet_imp', skeleton: 'pet_skeleton' }[kind] || 'pet_wolf';
  if (owner.pet && owner.pet.alive) {
    owner.pet.st = petStats(owner, kind); owner.pet.level = owner.level;
    healUnit(owner, owner.pet, owner.pet.st.maxHp);
    return owner.pet;
  }
  const tpl = MOBS[id];
  const [bw, bh] = ARCH_SIZE[tpl.arch];
  const pet = baseUnit('pet', { tpl, owner, name: tpl.name, level: owner.level, x: owner.x - owner.facing * 40, w: bw * tpl.size * US, h: bh * tpl.size * US, size: tpl.size, petKind: kind });
  pet.st = petStats(owner, kind); pet.hp = pet.st.maxHp;
  pet.dh = typeof spriteHeight === 'function' ? spriteHeight(tpl) : 0;
  owner.pet = pet; owner.petAlive = true; owner.petKind = kind;
  Game.units = Game.units.filter((u) => u.kind !== 'pet');
  Game.units.push(pet);
  spawnFx('summon', pet.x, pet.y, { color: kind === 'imp' ? '#ff6020' : kind === 'skeleton' ? '#b090ff' : '#a08060' });
  SFX.play('summon');
  return pet;
}

function summonTotem(owner) {
  Game.units = Game.units.filter((u) => !(u.kind === 'totem' && u.owner === owner));
  const t = baseUnit('totem', { owner, name: 'Storm Pylon', level: owner.level, x: clamp(owner.x + owner.facing * 30, 20, WORLD_W - 20), w: 18 * US, h: 46 * US, life: 20, shotT: 0.5 });
  t.y = footY(owner); t.gy = t.y; // stands where its maker stands
  t.st = { maxHp: 1, armor: 0, dodge: 0, crit: 0.05, scrit: owner.st.scrit, dmgMult: 1, sp: owner.st.sp };
  t.hp = 1;
  Game.units.push(t);
  spawnFx('summon', t.x, t.y, { color: '#80d0ff' });
  SFX.play('summon');
}

function setForm(p, form) {
  p.form = form;
  recalcPlayer(p, true);
  spawnFx('summon', p.x, p.y, { color: form ? '#a07040' : '#80ff60' });
  SFX.play('shift');
}

// ----------------------------------------------------------------- mob AI
// Name colours: yellow for a creature that leaves you alone until you strike it, red for one that
// attacks on sight (or a passive one you have provoked).
function mobNameColor(m) { return m.tpl.neutral && m.state !== 'chase' ? '#ffe04a' : '#ff5a4a'; }
// Whether a creature's plate (its name, bars and a quest's ◆) is drawn: the target, a hurt or chasing
// one, a champion or a gleam, and any within 220 px of the hero (Render.drawPlate).
function plateShown(p, u) { return p.target === u || u.hp < u.st.maxHp || u.state === 'chase' || u.rank !== 'normal' || !!u.gleam || Math.abs(p.x - u.x) < 220; }
function aggroMob(m, who) {
  if (!m.alive || m.tpl.pet) return;
  if (m.state === 'evade') return;
  if (!m.threat.has(who)) m.threat.set(who, 1);
  if (m.state !== 'chase') {
    m.state = 'chase';
    if (m.tpl.neutral || m.rank !== 'normal') SFX.play('aggro');
    if (m.guardMax) teachGuard(1.2);
    // the pack answers from its own footing only; so does a mixed camp (a band) gathered at one fire
    if (m.tpl.social || m.tpl.band) {
      for (const o of Game.units) {
        if (o === m || o.kind !== 'mob' || !o.alive || o.state !== 'idle' || !sharesFooting(o, m)) continue;
        const kin = m.tpl.social && o.tpl.id === m.tpl.id && Math.abs(o.x - m.x) < 95;
        const camp = m.tpl.band && o.tpl.band === m.tpl.band && !o.summoned && !o.swarm && Math.abs(o.home - m.home) < 110;
        if (kin || camp) { o.threat.set(who, 1); o.state = 'chase'; }
      }
    }
  }
  enterCombat(m);
}

// The first guarded foe a hero meets teaches the rule, once: crowd control wears the gold bar, and a
// grey cast bar cannot be broken (step out of it instead). It is taught as the hero walks in on one
// (game.js enterScreen), before the fight, in one short line while the plates are still far off; the
// whole rule goes to the log. A pull with no such moment (aggroMob) teaches it then.
function teachGuard(delay) {
  const p = Game.player;
  if (!p || !p.ch || p.ch.guardTaught) return;
  p.ch.guardTaught = 1;
  setTimeout0(delay || 0, () => {
    UI.toast('Stuns and interrupts wear down the gold guard. Grey casts: move!', 'info');
    UI.log('A gold guard bar: stuns, snares and interrupts wear it down, and a broken guard staggers the foe. Grey casts cannot be stopped: move.', 'sys');
  });
}

function mobTarget(m) {
  let best = null, bv = -1;
  for (const [u, v] of m.threat) {
    if (!u.alive || (u.kind === 'pet' && !Game.units.includes(u))) { m.threat.delete(u); continue; }
    if (v > bv) { bv = v; best = u; }
  }
  return best;
}

function evadeMob(m) {
  m.state = 'evade'; m.threat.clear(); m.cast = null; m.tele = null; m.wardT = 0;
  m.engFoot = null; m.lostT = 0;
  m.auras = m.auras.filter((a) => !a.debuff);
  dismissSummons(m, true); // a master that gives up the fight takes its called help with it
}

function moveToward(u, tx, speed, dt) {
  const dx = tx - u.x;
  if (Math.abs(dx) < 2) { u.vx = 0; return true; }
  const v = Math.min(Math.abs(dx) / dt, speed) * sign(dx);
  u.vx = v; u.facing = sign(dx);
  u.x = clamp(u.x + v * dt, 16, WORLD_W - 16);
  u.anim.walk += Math.abs(v) * dt * 0.055;
  return false;
}

// A blow the hero dodged still stokes a warrior's Rage, as much as if it had struck (rageFromBlow).
function dodgedBlow(m, t, dmg) { if (t.kind === 'player' && t.resType === 'rage') rageFromBlow(t, dmg * (m.st.dmgMult || 1) * levelScale(m, t)); }
// tag: { what, kind } names a special blow for the hero's hurt log (the death recap)
function mobHit(m, t, mult, tag) {
  const st = m.st;
  let dmg = rand(st.hitMin, st.hitMax) * (mult || 1) * aMod(m, 'dmg');
  if (rollDodge(m, t)) { dodgedBlow(m, t, dmg); return 0; }
  const crit = Math.random() < 0.05;
  m.anim.atk = 0;
  const done = dealDamage(m, t, dmg, 'physical', { melee: true, crit, what: tag && tag.what, kind: tag && tag.kind });
  // Bloodthirsty: what it draws mends it (quietly: a few red motes, no heal sound or number)
  if (done > 0 && m.thirst && m.alive && m.hp < m.st.maxHp) {
    m.hp = Math.min(m.st.maxHp, m.hp + done * m.thirst);
    for (let k = 0; k < 4; k++) Game.particles.push({ x: t.x + rand(-8, 8), y: t.y - t.h * rand(0.3, 0.7), vx: (m.x - t.x) * rand(1.2, 1.8), vy: rand(-50, -10), life: 0.6, t: 0, c: '#d02030', s: rand(2, 3) });
  }
  if (done && m.tpl.ab) for (const a of m.tpl.ab) if (a.t === 'poison' && Math.random() < a.chance && t.alive) {
    addAura(t, { id: 'poison_' + m.tpl.id, name: a.name || 'Poison', dur: a.dur, tick: 3, debuff: 1, school: 'nature', perTick: (st.hitMin * a.mult) / (a.dur / 3), icon: ['drop', '#40b030', '#103010'] }, m);
  }
  return done;
}

// A creature kind's warning is posted in the chat its first few times, enough to teach it, then the
// red marks speak for themselves. Each hero keeps its own count (saved with it; old saves start afresh).
function tellWarning(m, a, line) {
  const ch = Game.player && Game.player.ch;
  if (!ch) return;
  const T = ch.taught || (ch.taught = {}), k = m.tpl.id + a.t;
  if ((T[k] = (T[k] || 0) + 1) <= 3) UI.emote(line);
}

// Danger tokens: only so many creatures wind up a special at once (two in a deep Rift or the Heroic
// halls), so a pack's red marks come one after another instead of all together. A boss keeps a token
// of its own, and the help it summons holds back while it winds up.
const DANGER_FREE = ['bolt', 'heal'];
function dangerBusy(m) {
  let n = 0;
  for (const u of Game.units) if (u !== m && u.kind === 'mob' && u.alive && u.rank !== 'boss' && (u.tele || (u.cast && !DANGER_FREE.includes(u.cast.kind)) || (u.recoverT || 0) > Game.t)) n++;
  return n;
}
function dangerCap() { return (Game.rift && Game.rift.tier >= 8) || (Game.screen && Game.screen.heroic) ? 2 : 1; }
function mustWait(m) {
  if (m.rank === 'boss') return false;
  if (m.summoned && Game.units.some((u) => u.kind === 'mob' && u.alive && u.rank === 'boss' && (u.tele || (u.cast && u.cast.kind !== 'bolt')))) return true;
  return dangerBusy(m) >= dangerCap();
}
// A creature does not pin its foe and then drop a telegraph on it: a jump or a step out needs free
// feet. While its own root or stun holds on its target (or its web is still in flight), its big moves wait.
function lockedIn(m, t) {
  for (const a of t.auras) if (a.src === m && a.flags && (a.flags.root || a.flags.stun)) return true;
  for (const pr of Game.projectiles) if (pr.src === m && pr.kind === 'web') return true;
  return false;
}
// The whole walkway a point stands on: its ledge and any that abut it at the same height (as footOf).
function ledgeSpan(x, y) {
  const p = platUnder(x, y);
  if (!p) return null;
  let a = p.x1, b = p.x2;
  for (let again = true; again;) { again = false; for (const q of platsNow()) if (q.y === p.y && q.x1 <= b + 8 && q.x2 >= a - 8 && (q.x1 < a || q.x2 > b)) { a = Math.min(a, q.x1); b = Math.max(b, q.x2); again = true; } }
  return [a, b];
}

// Weaker copies called to a master's side, on its own footing. They answer to it (add.summoner) and
// fall with it.
function summonAdds(m, mobId, n, t) {
  const fy = footY(m), span = !m.fly && fy < GROUND - 2 ? ledgeSpan(m.x, fy) : null;
  for (let i = 0; i < n; i++) {
    const add = makeMob(mobId, Math.max(1, m.level - 1), clamp(m.x + (i % 2 ? 90 : -90) + rand(-20, 20), span ? span[0] + 12 : 40, span ? span[1] - 12 : WORLD_W - 40), null);
    if (span && !add.fly) { add.y = add.gy = add.homeGy = fy; add.px1 = span[0] + 12; add.px2 = span[1] - 12; }
    // summoned minions are weaker than the real thing
    add.summoned = true; add.summoner = m; add.state = 'chase'; add.threat.set(t, 5);
    add.st.maxHp = Math.round(add.st.maxHp * 0.45); add.hp = add.st.maxHp;
    add.st.hitMin = Math.max(1, Math.round(add.st.hitMin * 0.5)); add.st.hitMax = Math.max(2, Math.round(add.st.hitMax * 0.5));
    add.size *= 0.9; add.w *= 0.9; add.h *= 0.9;
    Game.units.push(add); spawnFx('summon', add.x, add.y, { color: '#a080ff' });
  }
}
// When a master falls (or gives up the fight), its summoned help crumbles to dust: no experience, no
// loot, nothing left to finish the hero after the real fight is won.
function dismissSummons(m, quiet) {
  const p = Game.player;
  let n = 0, was = null;
  for (const u of Game.units) {
    if (u.kind !== 'mob' || !u.alive || u.summoner !== m) continue;
    if (p && p.target === u) was = u;
    u.alive = false; u.hp = 0; u.cast = null; u.tele = null; u.auras = []; u.deadT = 0; u.dissolve = true; u.threat.clear();
    for (let k = 0; k < 12; k++) Game.particles.push({ x: u.x + rand(-0.4, 0.4) * u.w, y: u.y - rand(0.1, 0.9) * u.h, vx: rand(-18, 18), vy: rand(-70, -25), life: rand(0.6, 1.0), t: 0, c: k % 2 ? '#d8d0e8' : '#9a8ab8', s: rand(2.2, 3.8) });
    n++;
  }
  if (n && !quiet) setTimeout0(0.5, () => UI.toast(`${m.name}'s servants crumble.`, 'info'));
  if (was && p.alive) chainTarget(p, was); // a crumbling servant hands the target on, as a kill does
  return n;
}

function updateMob(m, dt) {
  m.anim.t += dt;
  if (m.anim.atk >= 0) { m.anim.atk += dt * 4; if (m.anim.atk > 1) m.anim.atk = -1; }
  if (m.anim.wind != null) { m.anim.wind += dt / 0.7; if (m.anim.wind >= 1) m.anim.wind = null; }
  if (m.anim.hurt > 0) m.anim.hurt -= dt;
  stepFall(m, dt);
  if (!m.alive) {
    m.deadT += dt;
    if (m.vx) { // knocked away by the killing blow: slides about 28 px and stops (off a ledge, it falls)
      m.x = clamp(m.x + m.vx * dt, 16, WORLD_W - 16); m.vx *= Math.exp(-5 * dt);
      if (Math.abs(m.vx) < 4) m.vx = 0;
    }
    return;
  }
  if (m.tpl.hoard && Math.random() < dt * 5) Game.particles.push({ x: m.x + rand(-16, 16), y: m.y - m.h * rand(0.3, 1.1), vx: rand(-10, 10), vy: rand(-45, -15), life: 0.7, t: 0, c: '#ffe070', s: rand(1.5, 2.6) }); // its sack glints
  updateAuras(m, dt);
  if (!m.alive) return;
  if (m.guardUp && Game.t >= m.guardUp) { m.guardUp = 0; m.guardMax += 25; m.guard = m.guardMax; } // a broken guard comes back stronger
  if (m.castLock > 0) m.castLock -= dt;
  for (const k in m.abT) m.abT[k] -= dt;
  m.vx = 0;
  if (m.climb) return; // on a rope: it climbs to the top (stepFall) before it does anything else

  const p = Game.player;
  const spd = m.st.speed * aMod(m, 'speed') * (m.rank === 'boss' ? 0.95 : 1);

  if (m.state === 'evade') {
    if (pathToward(m, { x: m.home, gy: m.homeGy == null ? GROUND : m.homeGy }, spd * 1.3, dt)) { m.state = 'idle'; m.hp = m.st.maxHp; m.used = {}; m.enraged = false; resetFight(m); }
    m.hp = Math.min(m.st.maxHp, m.hp + m.st.maxHp * dt * 0.5);
    return;
  }
  if (hasFlag(m, 'stun')) { m.cast = null; m.wardT = 0; return; } // (a stun breaks a ward as it gathers)
  if (m.phaseT > 0) { m.phaseT -= dt; return; } // shifting into its next phase
  if (hasFlag(m, 'fear')) {
    const fa = m.auras.find((a) => a.flags && a.flags.fear);
    // running for help: to the next of its band, which takes up the fight when it gets there
    const to = fa && fa.fearTo;
    if (to && to.alive) {
      if (Math.abs(m.x - to.x) < 40 || to.state !== 'idle') {
        if (to.state === 'idle') { aggroMob(to, fa.fearFrom && fa.fearFrom.alive ? fa.fearFrom : p); ftext(to, '!', '#ff4040', 1.2); }
        removeAura(m, 'fear');
      } else moveToward(m, to.x, spd * 0.75, dt);
      return;
    }
    const from = fa && fa.fearFrom ? fa.fearFrom.x : p.x;
    moveToward(m, m.x + (m.x > from ? 1 : -1) * 120, spd * 0.75, dt);
    return;
  }
  const rooted = hasFlag(m, 'root');

  if (m.state === 'idle') {
    // wander
    m.wanderT -= dt;
    const roam = m.tpl.band ? 30 : 70; // a camp keeps near its fire
    if (m.wanderT <= 0) { m.wanderX = clamp(m.home + rand(-roam, roam), m.px1 || 30, m.px2 || WORLD_W - 30); m.wanderT = rand(3, 7); }
    // back on its own footing first (a chase may have ended a tier away), then amble
    if (!rooted && Math.abs(footY(m) - (m.homeGy == null ? GROUND : m.homeGy)) > 30) pathToward(m, { x: m.home, gy: m.homeGy }, spd * 0.8, dt);
    else if (Math.abs(m.wanderX - m.x) > 3 && !rooted && !m.air) moveToward(m, m.wanderX, spd * 0.32, dt);
    // aggro the player; creatures far below the hero's level (grey to it) leave it alone unless struck
    const grey = p && m.rank !== 'boss' && p.level - m.level >= grayGap(p.level);
    if (!m.tpl.neutral && !grey && p && p.alive && !Game.transition) {
      const d = Math.abs(p.x - m.x);
      // veiled (Smoke Veil), the hero slips past anything of its own level or lower, even brushing by;
      // a higher one still notices a hero who walks right into it, and a boss always does
      const stealth = hasFlag(p, 'stealth');
      const unseen = stealth && m.rank !== 'boss' && m.level <= p.level;
      const r = unseen ? -1 : stealth ? 30 : clamp(84 + 9 * (m.level - p.level), 48, 150) * (m.rank === 'boss' ? 1.6 : 1);
      if (d < r && !p.climb && sharesFooting(m, p)) { aggroMob(m, p); ftext(m, '!', '#ff4040', 1.2); } // only what shares its footing
    }
    return;
  }

  // ---- chasing / fighting
  const t = mobTarget(m);
  if (!t) { evadeMob(m); return; }
  enterCombat(m);
  if (t.kind === 'player') enterCombat(t);
  const d = Math.abs(t.x - m.x);
  // a charge and a sweep are aimed when they wind up: walk round it and it does not turn
  if (m.tele && m.tele.dir) m.facing = m.tele.dir;
  else if (m.cast && m.cast.kind === 'charge') m.facing = sign(m.cast.x1 - m.cast.x0) || m.facing;
  else m.facing = sign((m.cast && m.cast.tgt && m.cast.tgt !== m ? m.cast.tgt.x : t.x) - m.x) || m.facing; // a healer turns to the ally it mends

  // Leave its footing and it gives up. Once a creature has met you on a ledge (or the floor), stepping
  // onto another one, or climbing away up or down a rope, ends the chase after a moment. A jump does
  // not count, and bosses, their summoned help and a swarm never forget.
  if (m.tpl.runner) { updateRunner(m, t, dt, spd, rooted); return; }
  if (m.rank !== 'boss' && !m.summoned && !m.swarm) {
    const tf = footOf(t), ty = footY(t), hung = !!t.climb;
    if (m.engFoot == null) {
      if (!t.air && !hung && !m.air && (m.fly ? Math.abs(m.y - ty) < 40 : footOf(m) === tf)) { m.engFoot = tf; m.engY = ty; }
    } else if (hung ? Math.abs(t.y - m.engY) > 30 : !t.air && tf !== m.engFoot) {
      m.lostT = (m.lostT || 0) + dt; m.cast = null; m.tele = null;
      if (m.lostT > 0.5) { ftext(m, '?', '#ffe04a', 1.1); evadeMob(m); }
      return; // it stops and looks about first
    } else m.lostT = 0;
  }

  // a boss's phase: at each threshold it shifts (a moment untouchable) and takes up its signature move
  if (m.tpl.phases) for (const ph of m.tpl.phases) if (m.hp / m.st.maxHp <= ph.at && !m.used['p' + ph.at]) { shiftPhase(m, ph); return; }
  // its affixes (js/core/legend.js): their timers run on through its wind-ups
  if (m.affixes && typeof updateAffixes === 'function') updateAffixes(m, t, dt);

  // telegraphed slam (or shockwave, or sweep) in progress
  if (m.tele) {
    m.tele.t -= dt;
    if (m.tele.t <= 0) {
      const tl = m.tele, ab = tl.ab; m.tele = null;
      if (tl.shape === 'wave') sigWave(m, ab);
      else if (tl.shape === 'rect') sigSweep(m, tl);
      else {
        shake(6); SFX.play('slam');
        spawnFx('ring', tl.x, m.y, { color: '#ff6040', r: ab.r });
        for (const e of enemiesNear(m, tl.x, ab.r)) { // a slam shakes its own level only
          if (e.kind === 'player' && jumpedClear(e)) { ftext(e, 'Jumped!', '#80ff80', 0.9); continue; }
          mobHit(m, e, ab.mult, { what: ab.name || 'Stamp', kind: 'stomp' });
        }
      }
      m.swing = Math.max(m.swing, 1.0); m.recoverT = Game.t + 0.6; // the opening after a big blow
    }
    return;
  }

  // spell cast in progress
  if (m.cast) {
    // held fast as it winds up a charge: the rush never comes (a root holds even a guarded foe in place)
    if (m.cast.kind === 'charge' && rooted) { m.cast = null; m.recoverT = Game.t + 0.6; return; }
    m.cast.el += dt;
    if (m.cast.el >= m.cast.total) {
      const c = m.cast; m.cast = null;
      finishMobCast(m, c, t);
    }
    return;
  }

  // phase triggers
  const hpf = m.hp / m.st.maxHp;
  for (const a of m.ab) {
    if (a.t === 'summon') {
      for (const th of a.at) if (hpf <= th && !m.used['s' + th]) {
        m.used['s' + th] = 1;
        UI.yell(`${m.name} calls for help!`);
        summonAdds(m, a.mob, a.n, t);
      }
    }
    if (a.t === 'enrage' && hpf <= a.hp && !m.enraged) {
      m.enraged = true;
      addAura(m, { id: 'enrage', name: 'Enraged', dur: 999, mods: { dmg: 1.5, haste: 1.3 } }, m);
      UI.yell(`${m.name} becomes enraged!`); SFX.play('roar');
    }
  }
  if (m.tpl.flee && hpf < 0.15 && !m.used.flee && m.rank === 'normal') {
    m.used.flee = 1;
    // one of a band runs to the next of its camp that has not joined in, and brings it into the fight
    // (from HELP_LVL: the first camps a new hero meets only flee)
    const help = m.tpl.band && !m.riftMob && m.level >= HELP_LVL ? bandHelp(m) : null;
    UI.emote(help ? `${m.name} runs for help!` : `${m.name} turns and flees in terror!`);
    addAura(m, { id: 'fear', name: 'Fleeing', dur: help ? 5 : 3.5, flags: { fear: 1 }, fearFrom: t, fearTo: help }, m);
    return;
  }

  // specials
  if (m.castLock <= 0) for (const a of m.ab) {
    if (m.abT[a.t] > 0) continue;
    if (a.sig) { // a boss's signature move (its phase brought it)
      if (!sigReady(m, a, t, d)) continue;
      if (lockedIn(m, t)) continue;
      if (mustWait(m)) { m.abT[a.t] = rand(0.5, 1.5); continue; }
      m.abT[a.t] = a.cd * m.cdMul;
      startSig(m, a);
      return;
    }
    if (a.t === 'charge' && d > 160 && d < 420 && !rooted && (m.fly || sharesFooting(m, t))) {
      if (lockedIn(m, t)) continue;
      if (mustWait(m)) { m.abT[a.t] = rand(0.5, 1.5); continue; }
      // a red lane from the creature to a little past its foe, kept to its own ledge: jump it or leave it
      const dir = sign(t.x - m.x) || m.facing, y = m.fly ? footY(t) : footY(m), span = m.fly ? null : ledgeSpan(m.x, y);
      const x1 = span ? clamp(t.x + dir * 40, span[0] + 12, span[1] - 12) : clamp(t.x + dir * 40, 16, WORLD_W - 16);
      m.abT[a.t] = a.cd * m.cdMul; m.cast = { kind: 'charge', ab: a, el: 0, total: m.rank === 'boss' ? 0.8 : 0.65, name: a.name || 'Rush', x0: m.x, x1, y };
      SFX.play('warn');
      return;
    }
    if (a.t === 'bash' && inMelee(m, t)) {
      if (lockedIn(m, t)) continue;
      if (mustWait(m)) { m.abT[a.t] = rand(0.5, 1.5); continue; }
      m.abT[a.t] = a.cd * m.cdMul; m.cast = { kind: 'bash', ab: a, el: 0, total: m.rank === 'boss' ? 0.6 : 0.45, name: a.name || 'Knock' };
      SFX.play('warn');
      return;
    }
    if (a.t === 'stomp' && d < 360) {
      if (lockedIn(m, t)) continue;
      if (mustWait(m)) { m.abT[a.t] = rand(0.5, 1.5); continue; }
      // a red circle marks where it will land, under the player: step out or jump
      const w = m.rank === 'boss' ? 1.5 : 1.1;
      m.abT[a.t] = a.cd * m.cdMul; m.tele = { ab: a, t: w, total: w, x: t.x };
      SFX.play('warn');
      tellWarning(m, a, `${m.name} prepares ${a.name || 'a slam'}! Get out of the red circle!`);
      return;
    }
    if (a.t === 'nova' && d < a.r + 120) {
      if (lockedIn(m, t)) continue;
      if (mustWait(m)) { m.abT[a.t] = rand(0.5, 1.5); continue; }
      m.abT[a.t] = a.cd * m.cdMul; m.cast = { kind: 'nova', ab: a, el: 0, total: a.cast || 2, name: a.name };
      SFX.play(m.rank === 'boss' ? 'warn_big' : 'warn');
      tellWarning(m, a, `${m.name} begins to cast ${a.name}! Get away!`);
      return;
    }
    if (a.t === 'heal') { // the worst hurt of its fight nearby (itself too)
      const tgt = healTarget(m);
      if (tgt) { m.abT[a.t] = a.cd * m.cdMul; m.cast = { kind: 'heal', ab: a, el: 0, total: a.cast || 2, name: 'Heal', tgt }; return; }
    }
    if (a.t === 'web' && d < 320 && d > 50) {
      if (mustWait(m)) { m.abT[a.t] = rand(0.5, 1.5); continue; }
      m.abT[a.t] = a.cd * m.cdMul; m.recoverT = Game.t + 0.6;
      fireProjectile(m, t, 'web', (tt) => addAura(tt, { id: 'root', name: a.name || 'Web', dur: a.dur, flags: { root: 1 }, debuff: 1, icon: ['web', '#e0e0e0', '#404040'] }, m)); return;
    }
  }

  // ranged casters keep distance and cast bolts
  const rg = m.tpl.ranged;
  if (rg && !inMelee(m, t)) {
    // a flier that shoots still comes to its target's height: it is fought there, not from a ledge away
    if (m.fly && !rooted) { m.y += clamp(footY(t) - m.y, -240 * dt, 240 * dt); m.gy = m.y; }
    if (d > rg.range * 0.85) { if (!rooted) pathToward(m, { x: t.x, gy: footY(m) }, spd, dt); return; }
    m.swing -= dt * aMod(m, 'haste');
    if (m.swing <= 0 && m.castLock <= 0) {
      m.swing = m.st.atkSpeed * 1.1;
      m.cast = { kind: 'bolt', el: 0, total: rg.school === 'physical' ? 0.6 : 1.6, name: rg.school === 'physical' ? 'Shoot' : 'Bolt' };
    }
    return;
  }

  // melee
  if (!inMelee(m, t)) { if (!rooted) pathToward(m, t, spd, dt); return; }
  if (m.fly && !rooted) { m.y += clamp(footY(t) - m.y, -240 * dt, 240 * dt); m.gy = m.y; } // and settles at its height
  const before = m.swing;
  m.swing -= dt * aMod(m, 'haste');
  if (before > 0.32 && m.swing <= 0.32) m.anim.wind = 0; // wind-up for frame-animated attacks
  if (m.swing <= 0) { m.swing = m.st.atkSpeed; mobHit(m, t, 1); }
}

function finishMobCast(m, c, t) {
  if (c.kind === 'bolt') {
    const rg = m.tpl.ranged;
    const dmg = rand(m.st.hitMin, m.st.hitMax) * (rg.school === 'physical' ? 0.85 : 1.05) * aMod(m, 'dmg');
    if (rg.school === 'physical') fireProjectile(m, t, rg.proj, (tt) => { if (!rollDodge(m, tt)) dealDamage(m, tt, dmg, 'physical', { what: 'Shot' }); else dodgedBlow(m, tt, dmg); });
    else fireProjectile(m, t, rg.proj, (tt) => dealDamage(m, tt, dmg, rg.school, { crit: Math.random() < 0.05, what: 'Bolt' }));
    m.anim.atk = 0; m.anim.wind = 0.5; // the attack animation's second half: the throw
  } else if (c.kind === 'nova') {
    shake(9); SFX.play('nova');
    spawnFx('ring', m.x, m.y - 20, { color: SCHOOL_COLOR[c.ab.school] || '#ffffff', r: c.ab.r });
    for (const e of enemiesNear(m, m.x, c.ab.r)) dealDamage(m, e, rand(m.st.hitMin, m.st.hitMax) * c.ab.mult * aMod(m, 'dmg'), c.ab.school, { what: c.ab.name, kind: 'nova' });
    m.swing = Math.max(m.swing, 1.0); m.recoverT = Game.t + 0.6;
  } else if (c.kind === 'charge') {
    // it rushes down its lane: whoever stands in it is struck, a jump clears it, and a charge that meets
    // nobody leaves the creature stumbling, open to a counter
    spawnFx('dash', m.x, m.y, { tx: c.x1 });
    m.x = c.x1; m.y = c.y; m.gy = c.y; m.vy = 0; if (!m.fly) m.air = false;
    SFX.play('charge'); m.anim.atk = 0; m.anim.wind = 0.5;
    let struck = false;
    for (const e of enemiesNear(m, (c.x0 + c.x1) / 2, Math.abs(c.x1 - c.x0) / 2, 0, c.y)) {
      if (e.kind === 'player' && jumpedClear(e)) { ftext(e, 'Jumped!', '#80ff80', 0.9); continue; }
      if (mobHit(m, e, 1.5, { what: c.name, kind: 'lunge' })) { struck = true; if (e.kind === 'player') addAura(e, { id: 'stun', name: 'Charged', dur: 1, flags: { stun: 1 }, debuff: 1 }, m); }
    }
    if (!struck) { ftext(m, 'Stumbles', '#ffd040', 1); addAura(m, { id: 'stun', name: 'Stumbled', dur: m.rank === 'boss' ? 1 : 1.5, flags: { stun: 1 }, stagger: 1 }, m); }
    m.swing = Math.max(m.swing, 1.0); m.recoverT = Game.t + 0.6;
  } else if (c.kind === 'bash') {
    // a step back while its bar fills and the blow finds nothing
    if (!inMelee(m, t)) ftext(t, 'Miss', '#ffffff');
    else if (mobHit(m, t, 0.6, { what: c.name, kind: 'bash' })) addAura(t, { id: 'stun', name: c.ab.name || 'Knock', dur: c.ab.dur, flags: { stun: 1 }, debuff: 1, icon: ['fist', '#a08060', '#302010'] }, m);
    m.recoverT = Game.t + 0.6;
  } else if (c.kind === 'eye') {
    // the eye of it: everything on its level beyond the pale circle at its feet is struck
    const r = c.ab.r || 100, col = SCHOOL_COLOR[c.ab.school] || '#ffffff';
    shake(9); SFX.play('nova');
    spawnFx('ring', m.x, m.y - 20, { color: '#b0ffc0', r });
    spawnFx('ring', m.x, m.y - 20, { color: col, r: 460 });
    for (const e of enemiesNear(m, m.x, WORLD_W)) if (Math.abs(e.x - m.x) > r) dealDamage(m, e, rand(m.st.hitMin, m.st.hitMax) * (c.ab.mult || 2) * aMod(m, 'dmg'), c.ab.school || 'shadow', { what: c.ab.name, kind: 'eye' });
    m.swing = Math.max(m.swing, 1.0); m.recoverT = Game.t + 0.6;
  } else if (c.kind === 'rain') {
    sigRain(m, c.ab);
  } else if (c.kind === 'heal') {
    const h = c.tgt && c.tgt.alive ? c.tgt : m;
    healUnit(m, h, h.st.maxHp * c.ab.mult);
  }
}

// A healer mends the worst hurt of the creatures in its fight (itself included): below 55% health,
// within 260 px and on its footing. Never a boss: a fifth of a boss's health is a fight undone.
function healTarget(m) {
  let best = null, bk = 0.55;
  for (const u of Game.units) {
    if (u.kind !== 'mob' || !u.alive || u.state !== 'chase' || u.rank === 'boss' || u.tpl.pet) continue;
    const k = u.hp / u.st.maxHp;
    if (k < bk && Math.abs(u.x - m.x) <= 260 && (u === m || sharesFooting(u, m))) { bk = k; best = u; }
  }
  return best;
}
// The nearest of a creature's band that has not joined the fight, within 300 px on its footing.
const HELP_LVL = 6;
function bandHelp(m) {
  let best = null, bd = 300;
  for (const o of Game.units) {
    if (o === m || o.kind !== 'mob' || !o.alive || o.state !== 'idle' || o.tpl.band !== m.tpl.band || o.summoned || o.swarm || !sharesFooting(o, m)) continue;
    const d = Math.abs(o.x - m.x);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// ----------------------------------------------------------------- boss phases and signature moves
// A fight put back as it was: an evaded boss forgets its phases, its quickened timers and its rage,
// and its guard is whole again.
function resetFight(m) {
  m.ab = (m.tpl.ab || []).slice(); m.cdMul = 1; m.phaseT = 0;
  removeAura(m, 'enrage'); removeAura(m, 'staggered');
  if (m.guard0) { m.guardMax = m.guard0; m.guard = m.guard0; m.guardT = null; m.guardUp = 0; }
}
// The shift: what it was doing is dropped, it stands untouchable for a moment while it calls out,
// then fights on with its new move added (soon ready) and its other timers quickened.
function shiftPhase(m, ph) {
  m.used['p' + ph.at] = 1;
  m.cast = null; m.tele = null; m.phaseT = 1.8;
  addAura(m, { id: 'immune', name: 'Shifting', dur: 1.8, flags: { immune: 1 } }, m);
  if (ph.yell) UI.yell(ph.yell);
  SFX.play('roar'); shake(6);
  spawnFx('ring', m.x, m.y - 20, { color: '#ffd060', r: 200 });
  for (const a of ph.add || []) { m.ab.push(a); m.abT[a.t] = 1.5; }
  m.cdMul *= ph.cdMul || 1;
}
// Whether a signature move suits the moment: a shockwave or a sweep wants its foe on its level and
// near enough; the rain and the eye reach anywhere in the room.
function sigReady(m, a, t, d) {
  if (a.t === 'wave') return d < 420 && sameLevel(m, t);
  if (a.t === 'sweep') return d < 220 && sameLevel(m, t);
  return d < 600;
}
function startSig(m, a) {
  SFX.play('warn_big');
  if (a.t === 'wave') {
    m.tele = { ab: a, t: a.tell || 0.9, total: a.tell || 0.9, x: m.x, shape: 'wave' };
    tellWarning(m, a, `${m.name} gathers ${a.name}! Jump the shockwave!`);
  } else if (a.t === 'sweep') {
    m.tele = { ab: a, t: a.tell || 1.3, total: a.tell || 1.3, x: m.x, dir: m.facing, len: a.len || 280, shape: 'rect' };
    tellWarning(m, a, `${m.name} winds up ${a.name}! Get behind it!`);
  } else if (a.t === 'rain') {
    m.cast = { kind: 'rain', ab: a, el: 0, total: 0.6, name: a.name };
    tellWarning(m, a, `${m.name} calls down ${a.name}! Move between the falling rings!`);
  } else if (a.t === 'eye') {
    m.cast = { kind: 'eye', ab: a, el: 0, total: a.cast || 2.4, name: a.name };
    tellWarning(m, a, `${m.name} begins ${a.name}! Run in close to it!`);
  }
}
// SHOCKWAVE: a crest runs out along the floor both ways (two, a beat apart, for some): jump it.
function sigWave(m, ab) {
  const go = () => {
    if (!m.alive) return;
    shake(5); SFX.play('slam');
    spawnFx('ring', m.x, footY(m), { color: ab.color || '#ffc870', r: 70 });
    const ws = Game.waves || (Game.waves = []);
    for (const dir of [-1, 1]) ws.push({ x: m.x, y: footY(m), dir, left: ab.range || 500, src: m, ab, mult: ab.mult || 1.4, hit: false, jumped: false });
  };
  go();
  for (let i = 1; i < (ab.count || 1); i++) setTimeout0(i * (ab.gap || 0.6), go);
  if (ab.rain) setTimeout0(0.5, () => sigRain(m, ab.rain)); // a storm follows the front
}
const WAVE_SPEED = 360;
function updateWaves(dt) {
  const ws = Game.waves;
  if (!ws || !ws.length) return;
  const p = Game.player;
  for (let i = ws.length - 1; i >= 0; i--) {
    const w = ws[i], x0 = w.x, step = Math.min(w.left, WAVE_SPEED * dt);
    w.x += w.dir * step; w.left -= step;
    if (!w.src.alive || w.left <= 0 || w.x < 0 || w.x > WORLD_W) { ws.splice(i, 1); continue; }
    if (Math.random() < 0.5) Game.particles.push({ x: w.x - w.dir * rand(0, 12), y: w.y - rand(0, 8), vx: -w.dir * rand(10, 40), vy: rand(-60, -20), life: 0.4, t: 0, c: w.ab.color || '#ffc870', s: rand(1.5, 3) });
    // the crest passed the hero this frame (swept, so a slow frame cannot skip it), on its own level
    if (w.hit || !p || !p.alive || !levelWith(p, w.y) || p.x < Math.min(x0, w.x) - 14 || p.x > Math.max(x0, w.x) + 14) continue;
    if (jumpedClear(p)) { if (!w.jumped) { w.jumped = true; ftext(p, 'Jumped!', '#80ff80', 0.9); } continue; }
    w.hit = true;
    dealDamage(w.src, p, rand(w.src.st.hitMin, w.src.st.hitMax) * w.mult * aMod(w.src, 'dmg'), w.ab.school || 'physical', { what: w.ab.name, kind: 'wave' });
  }
}
// SWEEP: a long blow across the whole front of it, too tall to jump: get behind it.
function sigSweep(m, tl) {
  const ab = tl.ab, half = tl.len / 2, cx = tl.x + tl.dir * half;
  shake(7); SFX.play('slam');
  for (let k = 0; k < 18; k++) Game.particles.push({ x: tl.x + tl.dir * rand(20, tl.len), y: m.y - rand(10, 110), vx: tl.dir * rand(80, 220), vy: rand(-30, 30), life: rand(0.25, 0.45), t: 0, c: ab.color || '#ffe0c0', s: rand(2, 3.5) });
  for (const e of enemiesNear(m, cx, half)) dealDamage(m, e, rand(m.st.hitMin, m.st.hitMax) * (ab.mult || 2) * aMod(m, 'dmg'), ab.school || 'physical', { what: ab.name, kind: 'sweep' });
}
// RAIN: rings drop one after another about the hero, each bursting a moment after it shows.
function sigRain(m, ab) {
  const n = ab.n || 3, p = Game.player;
  for (let i = 0; i < n; i++) setTimeout0(i * 0.3, () => {
    if (!m.alive || !p || !p.alive) return;
    const off = i === 0 ? 0 : (i % 2 ? -1 : 1) * rand(50, 110);
    addHazard({ x: clamp(p.x + off, 24, WORLD_W - 24), y: footY(p), r: ab.r || 50, arm: ab.arm || 1.2, burst: true, fall: true,
      dmg: Math.max(1, Math.round(p.st.maxHp * (ab.pct || 0.11))), school: ab.school, color: ab.color, src: m, who: m.name, what: ab.name, kind: 'rain' });
  });
}

// ----------------------------------------------------------------- pets
function updatePet(pet, dt) {
  pet.anim.t += dt;
  if (pet.anim.atk >= 0) { pet.anim.atk += dt * 4; if (pet.anim.atk > 1) pet.anim.atk = -1; }
  if (pet.anim.wind != null) { pet.anim.wind += dt / 0.7; if (pet.anim.wind >= 1) pet.anim.wind = null; }
  if (pet.anim.hurt > 0) pet.anim.hurt -= dt;
  stepFall(pet, dt);
  if (!pet.alive) { pet.deadT += dt; return; }
  updateAuras(pet, dt);
  const o = pet.owner;
  pet.vx = 0;
  if (pet.climb) return; // on a rope: up to the top first (stepFall)
  if (!inCombat(pet)) pet.hp = Math.min(pet.st.maxHp, pet.hp + pet.st.maxHp * 0.05 * dt);
  if (hasFlag(pet, 'stun')) return;
  // pick a target: owner's target, or whatever is attacking the owner or the pet
  let t = null;
  if (o.target && o.target.alive && isHostile(pet, o.target) && (o.autoAttack || inCombat(o.target))) t = o.target;
  // a wolf or a skeleton guards its owner from a pack: a second foe at the owner's throat that two of
  // its blows would turn on itself (one the owner has hardly struck) is pulled off first, then the pet
  // goes back to the owner's own foe. One the owner's own blows hold (a splash, a cleave) stays with
  // the owner, and an imp, which shoots from afar, keeps to the owner's foe.
  if (t && !pet.tpl.ranged) for (const u of Game.units) if (u !== t && u.kind === 'mob' && u.alive && u.state === 'chase' && mobTarget(u) === o && (u.threat.get(o) || 0) - (u.threat.get(pet) || 0) < 2 * pet.st.hitMax * petThreat(pet)) { t = u; break; }
  if (!t) for (const u of Game.units) if (u.kind === 'mob' && u.alive && u.state === 'chase' && (u.threat.has(o) || u.threat.has(pet))) { t = u; break; }
  if (!o.alive) t = null;
  if (!t) {
    // its place is a step behind its owner, but on the owner's own ledge: behind a hero who stands at
    // a lip there is only air, and a pet sent there climbs up, walks off and climbs again for ever
    let fx = o.x - o.facing * 46;
    const own = footY(o) < GROUND ? platUnder(o.x, footY(o)) : null;
    if (own) fx = clamp(fx, Math.min(o.x, own.x1 + 12), Math.max(o.x, own.x2 - 12));
    if (Math.abs(fx - pet.x) > 30 || Math.abs(footY(o) - footY(pet)) > 30 || pet.air) pathToward(pet, { x: fx, gy: footY(o) }, pet.st.speed * (Math.abs(fx - pet.x) > 200 ? 1.4 : 1), dt);
    else pet.facing = o.facing;
    return;
  }
  pet.facing = sign(t.x - pet.x) || pet.facing;
  if (pet.tpl.ranged) {
    // a pet that shoots keeps to its owner's footing: it climbs or drops with them in a fight too
    if (!pet.air && Math.abs(footY(o) - footY(pet)) > 30) { pathToward(pet, { x: o.x, gy: footY(o) }, pet.st.speed * (1 + tal(o, 'petSpeed')), dt); return; }
    if (Math.abs(t.x - pet.x) > 280 || pet.air) { pathToward(pet, { x: t.x, gy: footY(pet) }, pet.st.speed * (1 + tal(o, 'petSpeed')), dt); return; }
    pet.swing -= dt;
    if (pet.swing <= 0) { pet.swing = 2.0; pet.anim.atk = 0; pet.anim.wind = 0.3; const dmg = petBlow(pet); fireProjectile(pet, t, 'fire', (tt) => dealDamage(pet, tt, dmg, 'fire', { crit: Math.random() < 0.05 })); }
    return;
  }
  if (!inMelee(pet, t)) {
    if (tal(o, 'petSpeed')) pet.swing = Math.max(0.15, pet.swing - dt); // it pounces: the blow is ready on arrival
    pathToward(pet, t, pet.st.speed * (1 + tal(o, 'petSpeed')), dt); return;
  }
  const before = pet.swing;
  pet.swing -= dt;
  if (before > 0.32 && pet.swing <= 0.32) pet.anim.wind = 0;
  if (pet.swing <= 0) {
    pet.swing = 2.0; pet.anim.atk = 0;
    if (!rollDodge(pet, t)) dealDamage(pet, t, petBlow(pet), 'physical', { melee: true, crit: Math.random() < 0.05 });
  }
}

function updateTotem(t, dt) {
  t.anim.t += dt;
  t.life -= dt;
  if (t.life <= 0 || !t.owner.alive) { t.alive = false; t.gone = true; return; }
  t.shotT -= dt;
  if (t.shotT <= 0) {
    t.shotT = 2;
    const foes = enemiesNear(t, t.x, 320).filter((e) => e.kind === 'mob');
    if (foes.length) {
      const L = t.owner.level, sp = t.owner.st.sp;
      const f = foes[0]; // a bolt of lightning from the pylon's crown
      spawnFx('lightning', t.x, t.y - t.h * 0.9, { tx: f.x, ty: f.y - f.h * 0.5 });
      spellDamage(t.owner, f, 4 + 2.4 * L + sp * 0.15, 'nature', { canCrit: true });
    }
  }
}
