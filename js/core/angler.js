'use strict';
// Fishing, meals, companions, mounts and relics: the engine side of js/data/angler.js.

// ----------------------------------------------------------------- fishing
// A cast runs: cast (the line flies) > wait > bite (hook it in time) > reel (stop the sweeping
// marker inside the green band, once per fish grade) > done. Walking away drops the line.
const FISHING = { cast: 0.55, bite: 1.25, misses: 3, show: 1.6 };

function fishSpot() { const sc = Game.screen; return sc && sc.fish ? FISH_SPOT_BY_ZONE[sc.fish] : null; }
function fishBlock(p) {
  const s = fishSpot();
  if (!s) return 'There is nothing to fish here';
  if (!hasTool(p, 'rod')) return 'Requires a Fishing Rod (sold by anglers and town merchants)';
  const have = profSkill(p, 'fishing') || 1;
  if (have < s.req) return `Requires Fishing ${s.req} to fish at ${s.name} (you have ${have})`;
  if (inCombat(p)) return 'You are in combat';
  if (!freeSlots(p)) return 'Inventory is full';
  return null;
}
// use up one lure (or, without one, one worm) for the cast; returns which
function takeBait(p) {
  for (const bid of ['lure', 'bait']) {
    const i = p.bags.findIndex((it) => it && it.kind === 'bait' && it.bid === bid);
    if (i >= 0) { takeOne(p, i); UI.dirty(); return bid; }
  }
  return null;
}
function startFishing(p) {
  if (p.fish) return;
  const err = fishBlock(p);
  if (err) { UI.error(err); return; }
  if (p.mounted) dismount(p);
  if (p.form) setForm(p, null); // a rod is held in the hero's own hands, not a treant's
  const bait = takeBait(p);
  p.facing = 1; p.cast = null;
  p.fish = { st: 'cast', t: 0, wait: rand(1.8, 4.6) * (bait === 'lure' ? 0.55 : 1), bait, bx: rand(640, 700), by: GROUND + 18 };
  SFX.play('whoosh');
}
function rollCatch(p, s, bait) {
  const k = clamp(((profSkill(p, 'fishing') || 1) - s.req) / 30, 0, 1);
  const w = {
    junk: bait ? 0 : 11 * (1 - 0.6 * k), chest: 1.6, bottle: 1.2,
    c: 60, u: 20 + 6 * k + (bait ? 8 : 0), r: (6.5 + 4 * k) * (bait === 'lure' ? 2 : 1), t: (0.7 + 0.7 * k) * (bait === 'lure' ? 2 : 1),
  };
  let x = Math.random() * Object.values(w).reduce((a, b) => a + b, 0), kind = 'c';
  for (const key in w) { x -= w[key]; if (x <= 0) { kind = key; break; } }
  if (!FISH_GRADE[kind]) return { kind };
  const g = FISH_GRADE[kind], f = FISHES.find((q) => q.zone === s.zone && q.grade === kind);
  const r = Math.random(), wt = Math.round((g.w[0] + (g.w[1] - g.w[0]) * r * r) * (1 + 0.06 * s.tier) * 10) / 10; // big ones are rare
  return { kind: 'fish', f, w: wt };
}
function fishFail(p, msg) { p.fish = null; if (msg) UI.error(msg); UI.dirty(); }
function updateFishing(p, dt) {
  const f = p.fish;
  if (!f) return;
  if (!p.alive || Math.abs(p.vx) > 5 || p.air || p.climb || p.form || !fishSpot()) { p.fish = null; return; }
  f.t += dt;
  if (f.st === 'cast' && f.t >= FISHING.cast) { f.st = 'wait'; f.t = 0; burstParticles(f.bx, f.by, '#d8f0ff', 6); SFX.play('click'); }
  else if (f.st === 'wait' && f.t >= f.wait) { f.st = 'bite'; f.t = 0; f.c = rollCatch(p, fishSpot(), f.bait); burstParticles(f.bx, f.by, '#ffffff', 10); SFX.play('target'); }
  else if (f.st === 'bite' && f.t >= FISHING.bite) fishFail(p, 'It got away');
  else if (f.st === 'reel') { f.cur += f.dir * f.spd * dt; if (f.cur >= 1) { f.cur = 1; f.dir = -1; } else if (f.cur <= 0) { f.cur = 0; f.dir = 1; } if (f.flash > 0) f.flash -= dt; }
  else if (f.st === 'done' && f.t >= FISHING.show) p.fish = null;
}
// The action button (or E, or a tap on the water) while a line is out.
function fishPress(p) {
  const f = p.fish;
  if (!f || f.st === 'done') return;
  if (f.st === 'cast' || f.st === 'wait') { p.fish = null; UI.log('You reel in your empty line.', 'sys'); return; }
  if (f.st === 'bite') {
    if (f.c.kind !== 'fish') return landCatch(p, f);
    const g = FISH_GRADE[f.c.f.grade];
    Object.assign(f, { st: 'reel', t: 0, cur: 0, dir: 1, spd: g.speed, zw: g.zone, za: rand(0.3, 1 - g.zone), need: g.hits, hits: 0, miss: 0, flash: 0 });
    SFX.play('gather');
    return;
  }
  // reeling: is the marker in the band?
  if (f.cur >= f.za && f.cur <= f.za + f.zw) {
    f.hits++; f.flash = 0.25; f.good = true; SFX.play('equip');
    if (f.hits >= f.need) return landCatch(p, f);
    f.za = rand(0.04, 0.96 - f.zw); f.spd *= 1.1;
  } else {
    f.miss++; f.flash = 0.25; f.good = false; SFX.play('error');
    if (f.miss >= FISHING.misses) fishFail(p, 'The line snaps!');
  }
}
function fishRecord(id) { const C = Chron.get(); return C.fish[id] || null; }
function landCatch(p, f) {
  const s = fishSpot(), c = f.c, C = Chron.get();
  const give = (it) => {
    if (addItem(p, it)) UI.log(`You catch: <span style="color:${QUALITY[it.q].color}">[${escapeHTML(it.name)}]</span>${it.count > 1 ? ' x' + it.count : ''}`, 'loot', true);
    else { UI.error('Inventory is full', 'bags'); dropAt({ x: p.x - 30, y: GROUND, h: 40 }, { item: it }); }
  };
  let show;
  if (c.kind === 'fish') {
    const m = MATS[c.f.id], rec = C.fish[c.f.id] || (C.fish[c.f.id] = { n: 0, w: 0 }), first = rec.n === 0, best = c.w > rec.w;
    rec.n++; if (best) rec.w = c.w;
    give(makeMat(c.f.id, 1));
    Chron.bump('fish');
    show = { art: c.f.id, name: m.name, q: m.q, sub: `${c.w.toFixed(1)} kg${first ? ' · new fish!' : best ? ' · new record!' : ''}` };
    if (first) UI.toast(`New fish: ${m.name}`, m.q >= 4 ? 'epic' : m.q >= 3 ? 'rare' : 'info');
    else if (c.f.grade === 't') UI.toast(`Trophy: ${m.name}, ${c.w.toFixed(1)} kg!`, 'epic');
    if (c.f.grade === 't') { shake(4); spawnFx('quest', p.x, GROUND, {}); }
    fishXP(p, s.tier, c.f.grade === 't' ? 3 : c.f.grade === 'r' ? 1.6 : 1);
    skillUp(p, 'fishing', s.tier);
    petRoll(p, 'fish');
  } else if (c.kind === 'junk') {
    const it = Math.random() < 0.5 ? makeJunk('Waterlogged Boot', 3 * s.tier, 'boot') : makeJunk('Tangle of Waterweed', 2 * s.tier, 'weed');
    give(it); show = { art: 'j_' + it.icon, name: it.name, q: 0, sub: 'junk' };
  } else if (c.kind === 'chest') {
    const [lo, hi] = ZONES[s.zone].lvl, L = clamp(p.level, lo, hi), money = Math.round(MAT_PRICE[s.tier - 1] * rand(50, 110));
    p.money += money; SFX.play('coin');
    UI.log(`You haul up a sunken chest: ${fmtMoney(money)}.`, 'loot', true);
    give(genEquip({ ilvl: L + 1, req: Math.min(LEVEL_CAP, L), q: Math.random() < 0.3 ? 3 : 2, cls: p.cls, build: heroBuild(p) }));
    if (Math.random() < 0.5) give(makeBait('lure', 2));
    show = { art: 'sunken_chest', name: 'Sunken Chest', q: 3, sub: fmtMoney(money) };
    Chron.bump('fishChest');
  } else {
    gainRep(p, s.zone, 45, 'a message in a bottle');
    give(makeBait('bait', 5));
    show = { art: 'bottle', name: 'Message in a Bottle', q: 2, sub: 'renown and bait' };
  }
  Object.assign(f, { st: 'done', t: 0, show });
  burstParticles(f.bx, f.by, '#d8f0ff', 14);
  SFX.play('loot');
  UI.dirty();
  Game.save();
}
// A catch that still teaches is worth about a kill of experience (a trophy three).
function fishXP(p, tier, k) {
  if (skillColor(profSkill(p, 'fishing') || 1, tier) === 'grey') return;
  const [lo, hi] = TIER_LVLS[tier - 1], L = clamp(p.level, lo, hi);
  giveXP(p, Math.round(mobXP(L) * KILL_XP_SCALE * 1.1 * k * xpLevelMult(L, p.level)));
}

// ----------------------------------------------------------------- meals
function eatFood(p, i) {
  const it = p.bags[i];
  if (!it || !FOODS[it.fid]) return;
  if (inCombat(p)) return UI.error('You cannot eat while in combat');
  p.meal = { fid: it.fid, tier: it.tier, name: it.name, left: FOOD_DUR };
  recalcPlayer(p);
  healUnit(p, p, Math.round(p.st.maxHp * 0.3), { hot: true });
  ftext(p, 'Well Fed: ' + foodText(it.fid, it.tier, p), '#ffd890', 0.9);
  spawnFx('glow', p.x, p.y, { color: '#ffd890' });
  SFX.play('potion');
  Chron.bump('meal');
  takeOne(p, i);
  UI.dirty();
  Game.save();
}

// ----------------------------------------------------------------- companions
function ownPet(id) { return !!Chron.get().pets[id]; }
function heroPet(ch) { return ch && ch.critter && PETS[ch.critter] && ownPet(ch.critter) ? ch.critter : null; }
function grantPet(p, id) {
  const C = Chron.get();
  if (!PETS[id] || C.pets[id]) return false;
  C.pets[id] = 1; Chron.dirty = true; Chron.save();
  if (!heroPet(p.ch)) p.ch.critter = id;
  UI.toast(`New companion: ${PETS[id].name}!`, 'epic');
  UI.log(`${PETS[id].name} decides to follow you. Choose your companion in the Chronicle (Collection).`, 'loot', true);
  SFX.play('levelup'); spawnFx('quest', p.x, p.y, {});
  UI.dirty();
  return true;
}
// One try at the companion of a source ('rare' with its zone, 'world', 'heroic', 'fish', 'hoard'); sure after enough tries.
function petRoll(p, kind, zone) {
  const from = zone ? `${kind}:${zone}` : kind, id = Object.keys(PETS).find((k) => PETS[k].from === from), C = Chron.get();
  if (!id || C.pets[id]) return;
  const key = 'try_' + id;
  C.n[key] = (C.n[key] || 0) + 1;
  if (Math.random() < PET_ODDS[kind] || C.n[key] >= PET_PITY[kind]) grantPet(p, id);
}
// The little follower: it trots to a spot behind the hero and waits there.
function updateCritter(p, dt) {
  const id = heroPet(p.ch);
  if (!id) { Game.critter = null; return; }
  let c = Game.critter;
  if (!c || c.id !== id || c.screen !== Game.screen.id) c = Game.critter = { id, screen: Game.screen.id, x: clamp(p.x - p.facing * 46, 10, WORLD_W - 10), facing: p.facing, vx: 0, anim: { t: Math.random() * 4, walk: 0 }, tpl: PETS[id].tpl };
  c.anim.t += dt;
  // it keeps to the hero's footing: up on the ledge when the hero stands on one, never left on the floor below
  if (c.y == null) c.y = footY(p);
  const own = !p.air && footY(p) < GROUND ? platUnder(p.x, footY(p)) : null;
  if (!p.air) c.gy = footY(p);
  let want = clamp(p.x - p.facing * (p.mounted ? 78 : 46), 10, WORLD_W - 10);
  if (own) want = clamp(want, Math.min(p.x, own.x1 + 10), Math.max(p.x, own.x2 - 10));
  const d = want - c.x, far = Math.abs(d), gy = c.gy == null ? c.y : c.gy;
  if (far > 320) { c.x = want; c.y = gy; c.vx = 0; return; }
  if (c.y !== gy) { // a hop to the hero's level
    const step = 620 * dt;
    c.y = Math.abs(gy - c.y) <= step ? gy : c.y + Math.sign(gy - c.y) * step;
    c.x += d * Math.min(1, dt * 7); if (far > 2) c.facing = Math.sign(d); c.vx = 0;
    return;
  }
  const speed = far > 14 || c.vx ? Math.min(p.st.speed * (p.mounted ? mountSpeed(p) : 1) * 1.08, far * 5) : 0;
  c.vx = far > 3 && speed ? Math.sign(d) * speed : 0;
  if (c.vx) { c.x += c.vx * dt; c.facing = Math.sign(c.vx); c.anim.walk += Math.abs(c.vx) * dt * 0.055; } else c.facing = p.x >= c.x ? 1 : -1;
}

// ----------------------------------------------------------------- mounts
function ownMount(id) { return !!Chron.get().mounts[id]; }
function ownedMounts() { return Object.keys(MOUNTS).filter(ownMount); }
function heroMount(ch) { return ch && ch.mount && ownMount(ch.mount) ? ch.mount : ownedMounts()[0] || null; }
function grantMount(p, id) {
  const C = Chron.get();
  if (!MOUNTS[id] || C.mounts[id]) return false;
  C.mounts[id] = 1; Chron.dirty = true; Chron.save();
  p.ch.mount = id;
  UI.toast(`New mount: ${MOUNTS[id].name}!`, 'epic');
  UI.log(`${MOUNTS[id].name} is yours, for every hero of this account. Press X${Input.touch ? ' or the saddle button' : ''} to ride, out of combat and out of doors.`, 'loot', true);
  SFX.play('levelup');
  UI.dirty();
  return true;
}
function buyMount(p, id) {
  const m = MOUNTS[id];
  if (ownMount(id)) return UI.error('You already own it');
  if (m.price) {
    if (p.level < m.lvl) return UI.error(`Requires level ${m.lvl}`);
    if (p.money < m.price) return UI.error('You cannot afford that');
    p.money -= m.price;
  } else if (m.shards) {
    if ((p.shards || 0) < m.shards) return UI.error('Not enough Rift Shards');
    p.shards -= m.shards;
  } else return;
  SFX.play('coin');
  grantMount(p, id);
  Game.save();
}
// Swift Riding, bought once per hero from a stable master: every mount runs faster for them.
function buySwift(p) {
  if (p.ch.swift) return UI.error('You already ride swiftly');
  if (!heroMount(p.ch)) return UI.error('Buy a mount first');
  if (p.level < SWIFT.lvl) return UI.error(`Requires level ${SWIFT.lvl}`);
  if (p.money < SWIFT.price) return UI.error('You cannot afford that');
  p.money -= SWIFT.price;
  p.ch.swift = 1;
  SFX.play('levelup');
  UI.toast('Swift Riding: your mounts now run three-quarters again as fast', 'epic');
  UI.log(`You learned Swift Riding: every mount you ride runs three-quarters again as fast. It is ${escapeHTML(p.name)}'s own skill.`, 'loot', true);
  UI.dirty();
  Game.save();
}
function rideBanned(sc) { return !!(sc.cave || sc.rift || sc.trial || sc.fish || sc.zone === 'citadel'); }
function mountBlock(p) {
  const sc = Game.screen;
  if (!heroMount(p.ch)) return 'You have no mount. Stable masters sell them.';
  if (!p.alive) return 'You are dead';
  if (inCombat(p)) return 'You cannot mount in combat';
  if (rideBanned(sc)) return 'You cannot ride here';
  if (p.air || p.climb || p.form) return 'You cannot mount right now';
  return null;
}
function dismount(p) { if (p.mounted) { p.mounted = null; burstParticles(p.x, p.y - 20, '#e8dcc0', 8); UI.dirty(); } }
function toggleMount(p) {
  if (p.mounted) return dismount(p);
  if (Game.transition || UI.blocking()) return;
  const err = mountBlock(p);
  if (err) return UI.error(err, 'mount');
  p.mounted = heroMount(p.ch); p.cast = null; p.fish = null; p.autoAttack = false;
  spawnFx('summon', p.x, p.y, { color: '#e8dcc0' });
  SFX.play('summon');
  UI.dirty();
}

// ----------------------------------------------------------------- relics
function hasRelic(p, id) { return EQUIP_SLOTS.some((s) => p.equip[s] && p.equip[s].relic === id) || p.bags.some((it) => it && it.relic === id); }
// A relic for the hero's class: one they do not have yet if there is one.
function dropRelic(p, at) {
  const all = classRelics(p.cls), missing = all.filter((r) => !hasRelic(p, r.id)), r = pick(missing.length ? missing : all);
  dropAt(at, { item: makeRelic(r.id) });
  Chron.bump('relic');
  UI.toast(`A relic of the ${TALENTS[p.cls][r.tree].name}: ${r.name}!`, 'legendary');
}
// Called at the end of dealDamage: what the hero's relics add to a hit of their ability.
function relicAfterHit(src, tgt, amt, raw, school, o) {
  // the ability's own hits only: not the relic's, nor a Holy Nova's ring around a bolt
  if (!src || src.kind !== 'player' || !src.T || o.relic || o.nova || !AB_CTX || !(amt > 0)) return;
  const T = src.T, ab = AB_CTX;
  let v = T['rlleech_' + ab];
  if (v && src.alive) healUnit(src, src, amt * v, { hot: true, relic: true });
  v = T['rlmark_' + ab];
  if (v && tgt.alive) addAura(tgt, { id: 'relicmark', name: 'Marked', dur: 6, debuff: true, mods: { taken: 1 + v }, icon: ['eye', '#ffb040', '#402000'] }, src);
  v = T['rlsplash_' + ab];
  if (v) for (const u of enemiesNear(src, tgt.x, 120, 3, tgt).filter((x) => x !== tgt).slice(0, 2)) {
    spawnFx('lightning', tgt.x, tgt.y - tgt.h * 0.5, { tx: u.x, ty: u.y - u.h * 0.5 });
    dealDamage(src, u, raw * v, school, { relic: true, dot: o.dot });
  }
  if (o.dot) return;
  v = T['rlecho_' + ab];
  if (v && Math.random() < v) setTimeout0(0.22, () => { if (tgt.alive && src.alive) { ftext(tgt, 'Echo', '#ffd070', 0.8); dealDamage(src, tgt, raw * 0.5, school, { relic: true }); } });
  v = T['rlrush_' + ab];
  if (v && Game.t >= (src.rushT || 0)) { src.rushT = Game.t + 0.4; for (const k in src.cds) if (k !== ab && src.cds[k] > 0) src.cds[k] = Math.max(0, src.cds[k] - v); }
}

// ----------------------------------------------------------------- hooks
function anglerKill(p, m) {
  const tpl = m.tpl, sc = Game.screen;
  if (tpl.rare) petRoll(p, 'rare', tpl.rare);
  if (tpl.hoard) petRoll(p, 'hoard');
  if (tpl.world) {
    petRoll(p, 'world');
    const C = Chron.get();
    if (!C.mounts.stag) { C.n.try_stag = (C.n.try_stag || 0) + 1; if (Math.random() < 0.15 || C.n.try_stag >= 8) grantMount(p, 'stag'); }
    if (Math.random() < RELIC_ODDS.world) dropRelic(p, m);
  }
  if (sc.heroic && tpl.id === 'malgrath') { petRoll(p, 'heroic'); if (Math.random() < RELIC_ODDS.heroic) dropRelic(p, m); }
}
function anglerRift(p, tier, at) { if (Math.random() < RELIC_ODDS.rift(tier)) dropRelic(p, at); }
function updateAngler(dt) {
  const p = Game.player;
  if (!p) return;
  if (Game.screen.fish && p.x > FISH_JETTY) p.x = FISH_JETTY;
  updateFishing(p, dt);
  if (p.meal) {
    p.meal.left -= dt;
    if (p.meal.left <= 0) { const name = p.meal.name; p.meal = null; recalcPlayer(p); UI.toast(`${name} has worn off.`, 'info'); UI.dirty(); }
  }
  if (p.mounted && (!p.alive || inCombat(p) || p.climb || p.form || p.anim.atk >= 0 || (p.cast && !p.cast.recall) || rideBanned(Game.screen))) dismount(p);
  updateCritter(p, dt);
}
