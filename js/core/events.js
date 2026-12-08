'use strict';
// Things that happen on a map now and then.
//  - A swarm: a pack of the map's own creatures rushes the player. They are frail and hit softly,
//    and each is worth most of a normal kill, so a swarm is a burst of experience.
//  - A Glint Goblin: rarely, one is skulking on a map as the player walks in. It does not fight.
//    Hit it and it runs for it in bursts, and slips away with its sack unless brought down in time.

// Seconds of field time before the first swarm and between two; pack size; a swarm creature's
// health, damage, experience and size beside the real thing.
const SWARM = { first: [240, 540], every: [540, 960], n: [5, 6], hp: 0.35, dmg: 0.3, xp: 0.7, size: 0.85 };
// Chance of a goblin per map entered and the least time between two; how long it runs before it
// gets away; its bursts of running and the breath it stops for.
const GOBLIN = { id: 'glint_goblin', chance: 0.012, gap: 1500, escape: 30, run: 2.6, rest: 1.3 };

// Events keep to the open field: no towns, no boss lairs, no dungeon.
function eventScreen(sc) {
  return !!sc && !sc.safe && sc.zone !== 'citadel' && (sc.spawns || []).length > 0 && !sc.spawns.some(([id]) => MOBS[id].rank === 'boss');
}
function resetEvents() { Game.swarm = null; }

function updateEvents(dt) {
  const p = Game.player;
  if (!p || !p.alive || Game.transition || Game.swarm || !eventScreen(Game.screen)) return;
  if (Game.swarmT == null) Game.swarmT = rand(SWARM.first[0], SWARM.first[1]);
  Game.swarmT -= dt;
  if (Game.swarmT > 0) return;
  // it waits for a quiet moment: the player healthy, on foot, with at most one creature on them
  const busy = Game.units.filter((u) => u.kind === 'mob' && u.alive && u.state === 'chase').length;
  if (p.hp < p.st.maxHp * 0.6 || p.climb || busy > 1 || UI.blocking()) { Game.swarmT = 4; return; }
  if (!startSwarm()) Game.swarmT = 30;
}

// ----------------------------------------------------------------- swarm
function startSwarm() {
  const p = Game.player, sc = Game.screen;
  // creatures of this map that are still worth experience and not far above the player
  const pool = (sc.spawns || []).filter(([id, , lv]) => !MOBS[id].rank && !MOBS[id].runner && xpLevelMult(lv[1], p.level) > 0 && lv[0] <= p.level + 3);
  if (!pool.length) return false;
  const [id, , lv] = pick(pool), n = randi(SWARM.n[0], SWARM.n[1]);
  Game.swarm = { left: n, lvl: lv[1] };
  Game.swarmT = rand(SWARM.every[0], SWARM.every[1]);
  UI.toast(`A swarm! ${MOBS[id].name} ×${n}: frail, and worth the hunt.`, 'gold');
  SFX.play('aggro');
  for (let i = 0; i < n; i++) setTimeout0(0.5 + i * 0.55, () => spawnSwarmMob(id, randi(lv[0], lv[1]), i));
  return true;
}

function spawnSwarmMob(id, L, i) {
  const p = Game.player;
  if (!Game.swarm) return;
  if (!p.alive) { if (--Game.swarm.left <= 0) Game.swarm = null; return; } // nobody left to rush
  const side = i % 2 ? 1 : -1;
  let x = p.x + side * rand(170, 260);
  if (x < 40 || x > WORLD_W - 40) x = p.x - side * rand(170, 260);
  const m = placeOnSpawn(makeMob(id, L, clamp(x, 40, WORLD_W - 40), null), { plat: null });
  m.swarm = true; m.state = 'chase'; m.threat.set(p, 5);
  m.st.maxHp = Math.max(1, Math.round(m.st.maxHp * SWARM.hp)); m.hp = m.st.maxHp;
  m.st.hitMin = Math.max(1, Math.round(m.st.hitMin * SWARM.dmg)); m.st.hitMax = Math.max(2, Math.round(m.st.hitMax * SWARM.dmg));
  m.size *= SWARM.size; m.w *= SWARM.size; m.h *= SWARM.size;
  Game.units.push(m);
  spawnFx('summon', m.x, m.y, { color: '#ffd060' });
}

// The last of a swarm is worth one more kill's experience.
function swarmKill(p) {
  if (!Game.swarm || --Game.swarm.left > 0) return;
  const bonus = killXP(Game.swarm.lvl, 'normal', p.level);
  Game.swarm = null;
  Chron.bump('swarm');
  UI.toast('Swarm cleared!', 'gold');
  giveXP(p, bonus, 'Swarm cleared');
}

// ----------------------------------------------------------------- goblin
// Called when the player walks onto a map. `force` skips the dice (tests).
function maybeGoblin(sc, force) {
  const p = Game.player;
  if (!eventScreen(sc)) return null;
  if (!force && (Game.t - (Game.goblinAt == null ? -1e9 : Game.goblinAt) < GOBLIN.gap || Math.random() >= GOBLIN.chance)) return null;
  const lv = sc.spawns.filter(([id]) => !MOBS[id].rank).map(([, , l]) => (l[0] + l[1]) / 2);
  if (!lv.length) return null;
  const L = Math.round(lv.reduce((a, b) => a + b, 0) / lv.length);
  if (!force && xpLevelMult(L, p.level) <= 0) return null; // nothing skulks where the player has outgrown the loot
  // well into the map, on the far side from where the player came in
  const x = p.x < WORLD_W / 2 ? rand(WORLD_W * 0.55, WORLD_W * 0.8) : rand(WORLD_W * 0.2, WORLD_W * 0.45);
  const m = placeOnSpawn(makeMob(GOBLIN.id, L, x, null), { plat: null });
  Game.units.push(m);
  Game.goblinAt = Game.t;
  setTimeout0(1, () => UI.toast(`A ${m.name} skulks nearby with a sack of loot. Catch it before it gets away!`, 'gold'));
  return m;
}

// A runner does not fight. It runs from its hunter in bursts, stops for breath, and is gone
// for good when its time is up.
function updateRunner(m, t, dt, spd, rooted) {
  const run = m.used.run || (m.used.run = { t: 0, dir: 0, left: GOBLIN.escape, burst: -1 });
  if (run.burst < 0) UI.yell(`${m.name}: "Mine! All mine!"`);
  run.left -= dt;
  if (run.left <= 0) { runnerEscapes(m); return; }
  run.t += dt;
  const cyc = GOBLIN.run + GOBLIN.rest, burst = Math.floor(run.t / cyc);
  if (burst !== run.burst) {
    // away from the hunter; with its back to the edge of the map it doubles back past them
    run.burst = burst;
    const away = m.x >= t.x ? 1 : -1, room = away > 0 ? WORLD_W - 40 - m.x : m.x - 40;
    run.dir = room < 200 ? -away : away;
  }
  if (run.t % cyc > GOBLIN.run || rooted) return; // out of breath
  if (m.x > WORLD_W - 44) run.dir = -1; else if (m.x < 44) run.dir = 1;
  moveToward(m, m.x + run.dir * 100, spd, dt);
}

function runnerEscapes(m) {
  const p = Game.player;
  ftext(m, 'Escaped!', '#ffd060', 1.2);
  UI.emote(`The ${m.name} slips away with its loot.`);
  spawnFx('summon', m.x, m.y, { color: '#ffd060' });
  burstParticles(m.x, m.y - m.h * 0.5, '#ffe070', 16);
  m.gone = true;
  if (p.target === m) { p.target = null; p.autoAttack = false; }
}

// What spills from a hoarder's sack: a fat purse, a rare piece or better for the player's class,
// often a second piece, a pile of crafting materials, potions and sometimes a bag.
function hoardLoot(m, p) {
  const L = m.level, r = Math.random, mt = tierForLevel(L), req = Math.min(LEVEL_CAP, L);
  const out = [{ money: Math.round(randi(L * 3 + 2, L * 7 + 6) * 8) }];
  const x = r(), q = L >= 20 && x < 0.03 ? 5 : L >= 10 && x < 0.22 ? 4 : 3;
  const ilvl = L + 1 + (q >= 4 ? 1 : 0), build = heroBuild(p);
  out.push({ item: genEquip({ ilvl, req, q, cls: p.cls, build, notUq: q >= 5 ? ownedUniques(p, ilvl) : undefined }) });
  p.ch.lootDry = 0; // a rare find: the dry spell is over
  if (r() < 0.6) out.push({ item: genEquip({ ilvl: L + 1, req, q: r() < 0.35 ? 3 : 2, cls: p.cls, build }) });
  out.push({ item: makeMat(pick(['hide', 'cloth', 'ore', 'herb']) + mt, randi(3, 5)) });
  if (r() < 0.2) out.push({ item: makeBag(Math.min(8, zoneBagSize(mt) + (r() < 0.3 ? 1 : 0))) });
  const tier = L >= 25 ? 5 : L >= 19 ? 4 : L >= 13 ? 3 : L >= 7 ? 2 : 1;
  out.push({ item: makePotion((p.resType === 'mana' && r() < 0.5 ? 'mp' : 'hp') + tier, 2) });
  return out;
}
