// Data integrity: every quest, NPC, creature, door and screen link must point
// at something that exists, and every quest must be completable in the world.
// Run: node tests/data.mjs
import fs from 'node:fs';
import { loadGame } from '../tools/load.mjs';

const G = loadGame();
const { SCREENS, NPCS, QUESTS, MOBS, GATHER, ZONES, HUBS, CLASSES, CLASS_ORDER, RACES } = G;
const errs = [];
const err = (m) => errs.push(m);

const spawned = new Set();
const gatherIn = new Set();
for (const [id, s] of Object.entries(SCREENS)) {
  if (!ZONES[s.zone]) err(`${id}: unknown zone ${s.zone}`);
  for (const dir of ['left', 'right']) {
    if (!s[dir]) continue;
    const o = SCREENS[s[dir]];
    if (!o) { err(`${id}.${dir} -> missing ${s[dir]}`); continue; }
    const back = dir === 'left' ? 'right' : 'left';
    if (o[back] !== id) err(`${id}.${dir} -> ${s[dir]} but ${s[dir]}.${back} is ${o[back]}`);
  }
  for (const [m, xs, lv] of s.spawns || []) {
    if (!MOBS[m]) err(`${id}: unknown mob ${m}`); else spawned.add(m);
    if (lv[0] > lv[1]) err(`${id}: bad level range for ${m}`);
    for (const x of xs) if (x < 200 && !s.cave) err(`${id}: ${m} at x=${x} is too close to the screen edge`);
  }
  for (const o of s.objects || []) {
    if (o.t === 'door') {
      if (!SCREENS[o.to]) err(`${id}: door to missing ${o.to}`);
      else if (!(SCREENS[o.to].objects || []).some((d) => d.t === 'door' && (d.to === id || d.heroic === id))) err(`${id}: door to ${o.to} has no way back`);
    }
    if (o.t === 'gather') { if (!GATHER[o.g]) err(`${id}: unknown gather ${o.g}`); gatherIn.add(o.g); }
  }
  for (const n of s.npcs || []) { if (!NPCS[n]) err(`${id}: unknown npc ${n}`); else if (NPCS[n].screen !== id) err(`${id}: npc ${n} says it lives in ${NPCS[n].screen}`); }
  if (s.safe && s.spawns && s.spawns.length) err(`${id}: safe town has creatures`);
}
for (const [id, n] of Object.entries(NPCS)) if (!(SCREENS[n.screen].npcs || []).includes(id)) err(`npc ${id} is not listed in ${n.screen}`);
for (const h of HUBS) if (!SCREENS[h] || !SCREENS[h].safe) err(`hub ${h} is not a safe screen`);
for (const m of Object.keys(MOBS)) for (const a of MOBS[m].ab || []) if (a.t === 'summon' && !MOBS[a.mob]) err(`${m}: summons unknown ${a.mob}`);

for (const [id, q] of Object.entries(QUESTS)) {
  if (!NPCS[q.giver]) err(`${id}: unknown giver ${q.giver}`);
  if (q.to && !NPCS[q.to]) err(`${id}: unknown turn-in ${q.to}`);
  if (!q.obj && !q.to) err(`${id}: no objectives and no delivery target`);
  for (const pre of q.pre || []) if (!QUESTS[pre]) err(`${id}: unknown prerequisite ${pre}`);
  for (const o of q.obj || []) {
    if (o.t === 'kill') for (const m of [].concat(o.m)) { if (!MOBS[m]) err(`${id}: unknown mob ${m}`); else if (!spawned.has(m)) err(`${id}: ${m} never spawns`); }
    if (o.t === 'loot') { for (const m of o.from) if (!spawned.has(m)) err(`${id}: loot source ${m} never spawns`); if (!(o.p > 0)) err(`${id}: loot chance missing`); }
    if (o.t === 'gather' && !gatherIn.has(o.g)) err(`${id}: no ${o.g} nodes anywhere`);
  }
  // quest level should match the zone of its giver
  const z = ZONES[SCREENS[NPCS[q.giver].screen].zone];
  if (q.lvl < z.lvl[0] || q.lvl > z.lvl[1]) err(`${id}: level ${q.lvl} outside ${z.name} ${z.lvl.join('-')}`);
}
// every non-starter zone screen reachable from both faction starts
for (const start of ['bv1', 'sf1']) {
  const seen = new Set([start]), todo = [start];
  while (todo.length) {
    const s = SCREENS[todo.pop()];
    const next = [s.left, s.right, ...(s.objects || []).filter((o) => o.t === 'door').flatMap((o) => [o.to, o.heroic])].filter(Boolean);
    for (const n of next) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  }
  for (const id of Object.keys(SCREENS)) if (!seen.has(id)) err(`${id} is unreachable from ${start}`);
}
for (const c of CLASS_ORDER) { const n = CLASSES[c].abilities.filter((a) => !a.talent).length, k = CLASSES[c].abilities.length - n; if (n < 6 || n > 7) err(`${c}: expected 6 or 7 trained abilities, has ${n}`); if (k !== 3) err(`${c}: expected 3 talent abilities, has ${k}`); }
if (Object.keys(RACES).length !== 8 || CLASS_ORDER.length !== 9) err('expected 8 races and 9 classes');

// training: every ability has ranks from its own level up, each with a price and
// a description that renders at that rank; every town has a class trainer; an
// old save keeps what its level knew, with the first four on the wheel
{
  const st = new Proxy({}, { get: () => 10 });
  for (const c of CLASS_ORDER) for (const ab of CLASSES[c].abilities) {
    const rk = G.abilityRanks(ab);
    if (rk[0] !== ab.lvl || rk.some((L, i) => i && L <= rk[i - 1]) || rk[rk.length - 1] > G.LEVEL_CAP) err(`${ab.id}: bad ranks ${rk}`);
    const p = { kind: 'player', cls: c, level: 20, ranks: {}, st, T: {}, auras: [], cp: 3, pet: null };
    let last = null;
    for (let r = 1; r <= rk.length; r++) {
      const d = G.abilityDesc(p, ab, r);
      if (typeof d !== 'string' || /undefined|NaN/.test(d)) err(`${ab.id}: bad description at rank ${r}`);
      if (rk.length > 1 && d === last) err(`${ab.id}: rank ${r} reads the same as rank ${r - 1}`);
      last = d;
      if (!(G.trainPrice(rk[r - 1]) > 0)) err(`${ab.id}: no price at rank ${r}`);
    }
  }
  { // a save from when ranks came every four levels keeps each spell's strength
    const sv = { cls: 'mage', level: 10, ranks: { m_fire: 3, m_frost: 1 }, slots: ['m_fire', 'm_frost', null, null] };
    G.migrateTraining(sv);
    const fire = G.ABIL.m_fire, lv = G.abilityRanks(fire)[sv.ranks.m_fire - 1];
    if (lv > 8 || lv < 7 || sv.ranks.m_frost !== 1 || sv.rankV !== 2) err('old ranks carried over wrongly: ' + JSON.stringify(sv));
    G.migrateTraining(sv); if (G.abilityRanks(fire)[sv.ranks.m_fire - 1] !== lv) err('rank migration ran twice');
  }
  for (const id of G.HUBS) if (!(SCREENS[id].npcs || []).some((n) => NPCS[n].trainer)) err(`${id}: no class trainer`);
  const old = { cls: 'mage', level: 10 };
  G.migrateTraining(old);
  if (old.ranks.m_fire !== 5 || old.ranks.m_ring !== 3 || old.ranks.m_meteor || old.slots.join() !== 'm_fire,m_frost,m_ring,m_burst') err('training migration: ' + JSON.stringify(old));
}

{ const seen = new Set(); for (const c of CLASS_ORDER) for (const tr of G.TALENTS[c] || []) for (const t of tr.talents) { if (seen.has(t.id)) err(`talent id ${t.id} is used twice`); seen.add(t.id); } }
// a talent only improves an ability the hero already has when its row opens (one level of
// grace; the first row may look ahead to level 5): no point is spent on a far-off skill
for (const c of CLASS_ORDER) for (const tr of G.TALENTS[c] || []) for (const t of tr.talents) for (const k in t.fx || {}) {
  const m = k.match(/^[a-z]+_(.+)$/), a = m && G.ABIL[m[1]];
  if (a && !a.talent && a.lvl > Math.max(5, G.TALENT_REQ[t.row] + 3)) err(`${c}/${tr.id}: ${t.id} (row ${t.row}) improves ${a.name}, learned only at level ${a.lvl}`);
}
// talents: 3 trees x 16 points per class, every description renders, every
// ability-specific effect names a real ability, and each plan spends 29 points
// on exactly one capstone
const SCHOOLS = ['fire', 'frost', 'arcane', 'nature', 'shadow', 'holy', 'physical'];
for (const c of CLASS_ORDER) {
  const trees = G.TALENTS[c];
  if (!trees || trees.length !== 3) { err(`${c}: expected 3 talent trees`); continue; }
  for (const tr of trees) {
    const pts = tr.talents.reduce((a, t) => a + t.max, 0);
    if (pts !== 20) err(`${c}/${tr.id}: ${pts} points, expected 20`);
    const last = G.TALENT_REQ.length - 1;
    if (tr.talents.filter((t) => t.row === 3 && t.cap).length !== 1 || tr.talents.some((t) => t.cap && t.row !== 3)) err(`${c}/${tr.id}: expected one capstone, in row 3`);
    if (tr.talents.filter((t) => t.row === last && t.mastery).length !== 1) err(`${c}/${tr.id}: expected one mastery in the last row`);
    if (tr.talents.filter((t) => t.row === 4 && t.spell && t.max === 1 && G.ABIL[t.spell] && G.ABIL[t.spell].talent === t.id).length !== 1) err(`${c}/${tr.id}: row 4 needs a 1-point talent that teaches a spell`);
    for (const row of [0, 1, 2, 4]) if (tr.talents.filter((t) => t.row === row).length !== 2) err(`${c}/${tr.id}: row ${row} needs two talents`);
    // the rows below a row must hold enough points to open it
    for (let row = 1; row <= last; row++) { const below = tr.talents.filter((t) => t.row < row).reduce((a, t) => a + t.max, 0); if (below < G.TALENT_REQ[row]) err(`${c}/${tr.id}: row ${row} can never open`); }
    for (const t of tr.talents) {
      for (let r = 1; r <= t.max; r++) { const d = t.desc(r); if (typeof d !== 'string' || /undefined|NaN/.test(d)) err(`${t.id}: bad description at rank ${r}`); }
      for (const k in t.fx) { const m = k.match(/^(?:dmg|cd|cast|cost|dur|crit)_(.+)$/); if (m && !SCHOOLS.includes(m[1]) && !G.ABIL[m[1]]) err(`${t.id}: ${k} names no ability`); }
    }
  }
  for (let i = 0; i < 3; i++) {
    const plan = G.talentPlan(c, i);
    if (plan.length !== 29) err(`${c}: plan ${i} spends ${plan.length} points`);
    if (plan.filter((id) => G.TALENT_BY_ID[id].cap).length !== 1) err(`${c}: plan ${i} must take one capstone`);
  }
}

// gear effects: every effect names a real ability of its class, and rare and
// better gear for every class rolls effects that describe themselves
for (const c of CLASS_ORDER) {
  for (const spec of G.GEAR_FX[c] || []) {
    const [kind, id] = spec.split(':');
    if (!G.GEAR_FX_KIND[kind]) err(`gear fx ${spec}: unknown kind`);
    if (id !== 'pet' && (!G.ABIL[id] || G.ABIL[id].cls !== c)) err(`gear fx ${spec}: not a ${c} ability`);
  }
  for (const q of [3, 4, 5]) for (let i = 0; i < 30; i++) {
    const it = G.genEquip({ ilvl: 4 + (i % 17), q, cls: c, rng: G.makeRng(`fx-${c}-${q}-${i}`) });
    const n = Object.keys(it.fx || {}).length, lines = G.gearFxLines(it.fx);
    if (n < (q >= 4 ? 2 : 1) - (it.req < 3 ? 1 : 0) || lines.length !== n || lines.some((l) => /undefined|NaN/.test(l))) err(`${c} q${q}: bad effects ${JSON.stringify(it.fx)}`);
    const art = G.itemArtKey(it);
    if (!fs.existsSync(new URL(`../assets/icons/${art}.webp`, import.meta.url))) err(`${it.name}: no icon ${art}`);
  }
}

// professions: every recipe's materials and results exist at every tier, the
// skill a tier needs can be reached, every town has a bank chest, and every
// zone has ore and herbs to gather
for (const r of G.RECIPES) {
  if (!G.PROFS[r.prof] || G.PROFS[r.prof].gather) err(`${r.id}: bad profession`);
  for (let t = 1; t <= 5; t++) {
    for (const [mid, n] of G.recipeMats(r, t)) if (!G.MATS[mid] || !(n > 0)) err(`${r.id} tier ${t}: bad material ${mid} x${n}`);
    if (r.make.slot && !G.recipeClasses(r).length) err(`${r.id}: nobody can use it`);
    if (r.make.potion && !G.POTIONS[r.make.potion + G.POTION_TIER[t - 1]]) err(`${r.id} tier ${t}: no potion`);
  }
}
for (const id of Object.keys(G.MATS)) if (!fs.existsSync(new URL(`../assets/icons/${id}.webp`, import.meta.url))) err(`${id}: no icon`);
for (const k of ['chest', ...[1, 2, 3, 4, 5].flatMap((t) => ['node_ore' + t, 'node_herb' + t])]) if (!fs.existsSync(new URL(`../assets/props/${k}.webp`, import.meta.url))) err(`${k}: no prop art`);
for (const h of HUBS) if (!(SCREENS[h].objects || []).some((o) => o.t === 'bank')) err(`${h}: no bank chest`);
// every quest item a creature drops has painted art (assets/props/q_<key>.webp)
for (const [id, q] of Object.entries(QUESTS)) for (const o of q.obj || []) if (o.t === 'loot' && !fs.existsSync(new URL(`../assets/props/q_${o.key}.webp`, import.meta.url))) err(`${id}: quest item ${o.key} has no art`);
for (const z of Object.keys(ZONES).filter((z) => z !== 'citadel' && z !== 'rift')) {
  const kinds = new Set(Object.values(SCREENS).filter((s) => s.zone === z).flatMap((s) => G.screenNodes(s).map((o) => o.kind)));
  if (!kinds.has('ore') || !kinds.has('herb')) err(`${z}: needs both ore and herbs to gather`);
}
for (let i = 1; i < G.TIER_REQ.length; i++) if (G.TIER_REQ[i] - G.TIER_REQ[i - 1] > 30) err('a tier needs more skill than the tier before can teach');

// rich hunting: every zone with side maps has exactly one creature worth extra experience,
// it lives only on those side maps, and it is no tougher than an ordinary creature
for (const z of new Set(Object.values(SCREENS).filter((s) => s.side).map((s) => s.zone))) {
  const rich = new Set(Object.values(SCREENS).filter((s) => s.zone === z).flatMap((s) => (s.spawns || []).map(([m]) => m)).filter((m) => MOBS[m].xp));
  if (rich.size !== 1) err(`${z}: ${rich.size} rich creatures, want 1`);
}
for (const [id, m] of Object.entries(MOBS)) if (m.xp && !m.rare) {
  if (m.rank || m.hpMul || !(m.xp > 1 && m.xp <= 1.5)) err(`${id}: a rich creature is an ordinary one with a modest bonus`);
  if (Object.values(SCREENS).some((s) => !s.side && (s.spawns || []).some(([k]) => k === id))) err(`${id}: rich creature off the side maps`);
}

// combat feel: hit-stop, the swing on the blow's frame, and how a struck creature reacts. All of it is
// presentation: the simulation (Game.update) never reads Game.freeze, so no number changes.
{
  const C = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  C.Input = { left: false, right: false, jumpPressed: false };
  C.Store.get = (k, f) => f; C.Store.set = () => true;
  const { Game } = C;
  const hero = (cls, L = 20) => {
    const ch = C.newCharacter('T', 'human', cls, '#fff', '#000'); ch.level = L;
    Game.mode = 'play'; Game.t = 100; Game.units = []; Game.projectiles = []; Game.ground = []; Game.timers = []; Game.drops = []; Game.fx = []; Game.particles = []; Game.texts = [];
    Game.screen = { id: 'sim', zone: 'greywood' }; Game.screenState = { sim: { dead: {}, gathered: {} } }; Game.plats = [];
    Game.freeze = 0; Game.frozenUnit = null; Game.stopT = -9; Game.slowT = 0; Game.shake = 0;
    const p = C.makePlayer(ch); p.x = 400; Game.player = p; return p;
  };
  const mob = (p, o = {}) => {
    const id = Object.keys(MOBS).find((k) => !MOBS[k].rank && !MOBS[k].fly && MOBS[k].arch === 'wolf');
    const m = C.makeMob(id, p.level, p.x + 40, null); m.st.dodge = 0; m.hp = m.st.maxHp = o.hp || 1e7; Object.assign(m, o.set || {}); Game.units.push(m); return m;
  };
  const reset = () => { Game.freeze = 0; Game.frozenUnit = null; Game.stopT = -9; };
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  let p = hero('warrior'), m = mob(p);
  // a hero's melee blow freezes on its target; a crit longer; a second blow within a quarter second does not
  C.dealDamage(p, m, 50, 'physical', { melee: true });
  if (!near(Game.freeze, 0.045) || Game.frozenUnit !== m) err(`hit-stop: a melee blow freezes 0.045 s on its target, got ${Game.freeze}`);
  Game.freeze = 0; Game.t += 0.1; C.dealDamage(p, m, 50, 'physical', { melee: true });
  if (Game.freeze !== 0) err('hit-stop: a blow 0.1 s after the last one does not freeze again');
  C.dealDamage(p, m, 50, 'physical', { melee: true, crit: true });
  if (Game.freeze !== 0) err('hit-stop: a crit 0.1 s after the last stop does not freeze again');
  Game.t += 0.05; C.dealDamage(p, m, 50, 'physical', { melee: true, crit: true });
  if (!near(Game.freeze, 0.075)) err(`hit-stop: a crit 0.15 s after the last stop freezes, 0.075 s, got ${Game.freeze}`);
  Game.t += 0.3; C.dealDamage(p, m, 50, 'physical', { melee: true });
  if (!near(Game.freeze, 0.075)) err('hit-stop: overlapping stops take the longest, never the sum');
  // the off hand's light stab freezes only on a crit
  reset(); Game.t += 1; C.dealDamage(p, m, 50, 'physical', { melee: true, auto: true, off: true });
  if (Game.freeze !== 0) err('hit-stop: an off-hand stab does not freeze');
  C.dealDamage(p, m, 50, 'physical', { melee: true, auto: true, off: true, crit: true });
  if (!near(Game.freeze, 0.075)) err('hit-stop: an off-hand crit freezes');
  reset(); Game.t += 1; C.dealDamage(p, m, 50, 'fire', {});
  if (!near(Game.freeze, 0.03)) err(`hit-stop: a spell's hit freezes 0.03 s, got ${Game.freeze}`);
  // damage over time, pets, ground effects and thorns never freeze
  reset(); Game.t += 1; C.dealDamage(p, m, 50, 'shadow', { dot: true });
  if (Game.freeze !== 0) err('hit-stop: a damage-over-time tick never freezes');
  Game.t += 1; C.dealDamage({ kind: 'pet', st: {}, auras: [], anim: {}, tpl: { id: 'pet_wolf' }, owner: p, level: p.level, x: p.x }, m, 50, 'physical', { melee: true });
  if (Game.freeze !== 0) err('hit-stop: a pet\'s blow never freezes');
  Game.t += 1; C.addGroundEffect(p, m.x, { r: 80, dur: 2, tick: 0.5, color: '#fff', fn: (e) => C.dealDamage(p, e, 20, 'frost', {}) }); C.updateGround(0.6); Game.ground = [];
  if (Game.freeze !== 0) err('hit-stop: a ground effect\'s tick never freezes');
  Game.t += 1; p.hp = p.st.maxHp; p.auras.push({ id: 'thorns_test', thorns: 20, charges: 2, dur: 10, max: 10, el: 0 });
  { const hp0 = m.hp; C.dealDamage(m, p, 1, 'physical', { melee: true }); p.auras.pop();
    if (Game.freeze !== 0 || !(m.hp < hp0)) err('hit-stop: a blow returned as the hero is struck (thorns) never freezes'); }
  // a heavy blow to the hero freezes and shakes; a light one does not
  reset(); Game.t += 1; p.hp = p.st.maxHp; C.dealDamage(m, p, p.st.maxHp * 0.05, 'fire', {});
  if (Game.freeze !== 0) err('hit-stop: a light blow to the hero does not freeze');
  p.st.armor = 0; C.dealDamage(m, p, p.st.maxHp * 0.3, 'fire', {});
  if (!near(Game.freeze, 0.06) || Game.frozenUnit !== p || !(Game.shake >= 4)) err('hit-stop: a blow of 12% of the hero\'s health or more freezes 0.06 s and shakes');
  // kills: an ordinary creature 0.09 s, an elite 0.12, a boss 0.2 and then slow motion
  for (const [rank, d] of [['normal', 0.09], ['elite', 0.12], ['boss', 0.2]]) {
    p = hero('warrior'); const k = mob(p, { hp: 5, set: { rank } }); Game.t += 1;
    C.dealDamage(p, k, 100, 'shadow', { dot: true });
    if (k.alive || !near(Game.freeze, d) || Game.frozenUnit !== k) err(`hit-stop: killing a ${rank} creature freezes ${d} s, got ${Game.freeze}`);
    if ((rank === 'boss') !== (Game.slowT > 0)) err(`hit-stop: only a boss's fall plays in slow motion (${rank})`);
  }
  // the hit-stop leaves the simulation alone: two runs of the same fight, one with stops cleared every frame
  const fight = (clear) => {
    const rnd = C.makeRng('stop'), was = Math.random; Math.random = () => rnd.r(0, 1);
    try {
      const h = hero('rogue'), t = mob(h, { hp: 4000 }); h.target = t; h.autoAttack = true; h.facing = 1;
      let frozen = 0;
      for (let i = 0; i < 600; i++) { if (Game.freeze > 0) frozen++; if (clear) Game.freeze = 0; Game.update(1 / 60); }
      return t.hp.toFixed(3) + ':' + h.hp.toFixed(3) + ':' + (clear ? '' : frozen > 0);
    } finally { Math.random = was; }
  };
  { const a = fight(false), b = fight(true); if (a.replace(/true$/, '') !== b || !a.endsWith('true')) err(`hit-stop: a fight comes out the same whether or not the world froze (${a} / ${b})`); }
  // an ability's blow shows on the frame its damage lands: the swing starts at the blow and the freeze holds contact
  p = hero('warrior'); m = mob(p); p.anim.atk = -1;
  C.meleeStrike(p, m, { mult: 1 });
  if (!near(p.anim.atk, C.SWING_CONTACT) || !near(C.SWING_HIT, 0.16 / 0.42)) err(`swing: an ability's blow is at contact as its damage lands, got ${p.anim.atk}`);
  p.anim.atk = 0.48; C.startSwing(p, null, C.SWING_HIT);
  if (!near(p.anim.atk, 0.48)) err('swing: a swing already past the blow is never wound back');
  p.anim.atk = 0.8; C.startSwing(p, null, C.SWING_HIT);
  if (!near(p.anim.atk, C.SWING_HIT)) err('swing: a swing in its follow-through starts a new blow');
  // an auto-attack's blow keeps its wind-up (it started SWING_LEAD early) and lands at contact; the off hand's
  // thrust at its full reach
  p.anim.atk = 0.37; C.meleeStrike(p, m, { auto: true });
  if (!near(p.anim.atk, C.SWING_CONTACT)) err(`swing: an auto-attack's blow lands at contact, got ${p.anim.atk}`);
  Game.t += 1; p.anim.atk = -1; C.startSwing(p, 'off'); p.anim.atk = 0.37; C.meleeStrike(p, m, { auto: true, off: true });
  if (!p.anim.off || !near(p.anim.atk, C.SWING_CONTACT)) err(`swing: the off hand's thrust lands at full reach, got ${p.anim.atk}`);
  // a melee ability's blow dealt straight through dealDamage swings the arm from rest
  Game.t += 1; p.anim.atk = -1; C.withAbCtx(Object.keys(C.ABIL).find((k) => C.ABIL[k].range === 'melee'), () => C.dealDamage(p, m, 30, 'physical', { melee: true }));
  if (!near(p.anim.atk, C.SWING_CONTACT) || p.anim.off) err(`swing: a melee ability's blow from rest shows at contact, got ${p.anim.atk}`);
  // a bow shot is never turned into a swing
  p.anim.atk = 0.2; p.anim.shot = true; C.dealDamage(p, m, 30, 'physical', { melee: true });
  if (!near(p.anim.atk, 0.2)) err('swing: a bow shot in flight is left alone');
  p.anim.shot = false;
  // a struck creature recoils away from the striker, harder on a crit; a tick only flashes
  p = hero('warrior'); m = mob(p); m.x = p.x - 40;
  C.dealDamage(p, m, 10, 'physical', { melee: true, crit: true });
  if (m.anim.hurtK !== 2 || m.anim.kbDir !== -1) err('reaction: a crit jolts twice as hard, away from the striker');
  m.anim.hurt = 0.1; C.dealDamage(p, m, 10, 'shadow', { dot: true });
  if (m.anim.hurtK !== 2 || !near(m.anim.hurt, 0.1)) err('reaction: a tick of damage over time never cuts a recoil short');
  m.anim.hurt = 0; C.dealDamage(p, m, 10, 'shadow', { dot: true });
  if (m.anim.hurtK !== 0 || !near(m.anim.hurt, 0.18)) err('reaction: a damage-over-time tick only flashes a creature');
  m.x = p.x; p.facing = 1; C.dealDamage(p, m, 10, 'physical', { melee: true });
  if (m.anim.hurtK !== 1 || m.anim.kbDir !== 1) err('reaction: a creature level with the striker recoils the way the blow goes');
  // Soul Link's share of a blow to the hero is not a blow to the pet: it only flashes it (never replays
  // the pet's last crit, never cuts its recoil short)
  { p = hero('warlock'); p.T = { soulLink: 1 }; const pet = mob(p); pet.kind = 'pet'; pet.alive = true; p.pet = pet; p.hp = p.st.maxHp;
    pet.anim.hurt = 0.18; pet.anim.hurtK = 2; pet.anim.kbDir = -1; C.talentOnHurt(p, m, 100, {});
    if (pet.anim.hurtK !== 2 || !near(pet.anim.hurt, 0.18)) err('reaction: a Soul Link share leaves a running recoil alone');
    pet.anim.hurt = 0; C.talentOnHurt(p, m, 100, {});
    if (pet.anim.hurtK !== 0 || !near(pet.anim.hurt, 0.18)) err(`reaction: a Soul Link share only flashes the pet, got hurtK ${pet.anim.hurtK}`); }
  // the killing blow knocks the body about 28 px away, and a boss or a flier falls where it is
  for (const [set, moves] of [[{}, true], [{ rank: 'elite' }, true], [{ rank: 'boss' }, false], [{ fly: true }, false]]) {
    p = hero('warrior'); const k = mob(p, { hp: 5, set }); const x0 = k.x;
    C.dealDamage(p, k, 100, 'physical', { melee: true });
    for (let i = 0; i < 90; i++) C.updateMob(k, 1 / 60);
    const d = k.x - x0;
    if (moves ? !(d > 10 && d < 40 && k.vx === 0 && !k.air) : d !== 0) err(`reaction: a ${set.rank || (set.fly ? 'flying' : 'normal')} creature's body ${moves ? 'is knocked away' : 'stays'} (moved ${d.toFixed(1)})`);
  }
  // in a Rift with volatile creatures, the burst's ring goes with the body the killing blow throws
  { p = hero('warrior'); Game.hazards = []; Game.rift = { mods: ['volatile'] }; const k = mob(p, { hp: 5, set: { riftMob: true } }); const x0 = k.x;
    C.dealDamage(p, k, 100, 'physical', { melee: true });
    for (let i = 0; i < 60; i++) { C.updateMob(k, 1 / 60); C.updateHazards(1 / 60); }
    const h = Game.hazards.find((z) => z.burst);
    if (!h || !(k.x - x0 > 10) || h.x !== k.x || h.y !== C.footY(k)) err(`volatile: the burst ring follows the thrown body, ring at ${h && h.x}, body at ${k.x}`);
    Game.rift = null; Game.hazards = []; }

  // the shake: a second jolt adds a third of the smaller one, up to 12; it decays smoothly and is gone in
  // about half a second; a crit's jolt only with the full shake on (a comfort setting may turn it down)
  p = hero('warrior'); Game.shake = 0; C.shake(4); C.shake(4);
  if (!near(Game.shake, 5.4)) err(`shake: two jolts of 4 make 5.4, got ${Game.shake}`);
  C.shake(12); C.shake(12);
  if (Game.shake !== 12) err('shake: never above 12');
  Game.shake = 10; for (let i = 0; i < 12; i++) Game.update(1 / 60);
  if (!(Game.shake > 2 && Game.shake < 10)) err(`shake: a big jolt is still felt after 0.2 s, got ${Game.shake}`);
  for (let i = 0; i < 18; i++) Game.update(1 / 60);
  if (Game.shake !== 0) err(`shake: a big jolt is gone after half a second, got ${Game.shake}`);
  // the hero's melee blow kicks the view the way it goes, a crit harder, the off hand's stab less; a pet's
  // blow does not; the kick is gone within a fifth of a second
  const fixed = (v, fn) => { const was = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = was; } };
  p = hero('warrior'); m = mob(p); p.facing = -1; m.x = p.x - 40;
  fixed(0.99, () => C.meleeStrike(p, m, { mult: 1 }));
  if (!near(Game.kick, -2.5)) err(`kick: a blow kicks the view 2.5 px the way the hero faces, got ${Game.kick}`);
  for (let i = 0; i < 12; i++) Game.update(1 / 60);
  if (Game.kick !== 0) err(`kick: eased back within 0.2 s, got ${Game.kick}`);
  fixed(0, () => C.meleeStrike(p, m, { auto: true }));
  if (!near(Game.kick, -4)) err(`kick: a crit kicks 4 px, got ${Game.kick}`);
  Game.kick = 0; Game.t += 1; fixed(0.99, () => C.meleeStrike(p, m, { auto: true, off: true }));
  if (!(Math.abs(Game.kick) > 0 && Math.abs(Game.kick) < 2.5)) err(`kick: the off hand's stab kicks less, got ${Game.kick}`);
  Game.kick = 0; Game.shake = 0;
  C.dealDamage(p, m, 30, 'physical', { melee: true, crit: true });
  if (!(Game.shake >= 2.5)) err('shake: the hero\'s crit jolts the view');
  C.shakeK = () => 0.5; Game.shake = 0; C.dealDamage(p, m, 30, 'physical', { melee: true, crit: true }); delete C.shakeK;
  if (Game.shake !== 0) err('shake: with the shake turned down, a crit does not jolt');
  // the slash is as wide as the weapon, thicker on a crit
  Game.fx = []; fixed(0.99, () => { C.meleeStrike(p, m, { mult: 1 }); p.st.grip = 2; C.meleeStrike(p, m, { mult: 1 }); p.st.grip = 1; });
  { const [a, b] = Game.fx.filter((f) => f.type === 'slash'); if (!a || !b || a.r !== 22 || b.r !== 30 || a.dir !== -1) err(`slash: a one-hander's is 22 wide, a two-hander's 30, got ${a && a.r}, ${b && b.r}`); }

  // floating text: texts that follow one another on a unit step from the middle to the right and the left;
  // each new one starts at the bottom of the unit's ladder and pushes the older ones up out of its way, so
  // in a flurry no two ever sit on one another; ticks and experience keep to the middle; a status word is brief
  p = hero('warrior'); m = mob(p); Game.texts = []; Game.units = []; // left out of the world: it never stirs
  const base = (u) => u.y - u.h - 12, dxs = () => Game.texts.filter((f) => f.u === m).map((f) => Math.round((f.x - m.x) / 16)).join();
  for (let i = 0; i < 5; i++) { C.ftext(m, 'x' + i, '#fff', 1); Game.update(0.2); }
  if (dxs() !== '0,1,-1,0,1') err(`lanes: middle, right, left in turn, got ${dxs()}`);
  Game.update(1); Game.texts = []; C.ftext(m, 'a', '#fff', 1); Game.update(0.5); C.ftext(m, 'b', '#fff', 1);
  if (dxs() !== '1,0' && dxs() !== '0,0') err(`lanes: after a pause the next text starts in the middle again, got ${dxs()}`);
  { // a long flurry: hits, crits, ticks and status words every few frames, checked every frame
    Game.texts = []; let worst = 99, n = 0;
    const kinds = [[null, 1], ['crit', 1.55], ['dot', 0.8], [null, 1], ['status', 0.85], ['dot', 0.8], [null, 1]];
    for (let fr = 0; fr < 240; fr++) {
      if (fr % 5 === 0) { const [k, z] = kinds[n++ % kinds.length]; C.ftext(m, String(n), '#fff', z, k); }
      if (fr % 37 === 0) { C.ftext(m, 'y', '#fff', 1); C.ftext(m, '3', '#fff', 0.8, 'dot'); } // two at once
      Game.update(1 / 60);
      for (const f of Game.texts) if (f.u === m && f.prev && !f.prev.gone) worst = Math.min(worst, (f.y - f.prev.y) / ((f.size + f.prev.size) * 7));
    }
    if (worst < 0.999) err(`lanes: in a flurry each text keeps clear of the one before it, worst ${worst.toFixed(2)} of the room it needs`);
  }
  Game.update(1); Game.texts = [];
  C.ftext(m, 'a', '#fff', 1); C.ftext(m, '5', '#fff', 0.8, 'dot');
  { const [a, d] = Game.texts; if (!near(d.y, base(m) + 10) || d.lane !== -1 || !near(a.y, d.y - 1.8 * 7)) err('lanes: a tick starts low in the middle, and pushes the text before it up'); }
  C.ftext(m, 'Dodge', '#fff', 0.85, 'status');
  if (Game.texts[2].life !== 0.7) err('lanes: a status word lasts 0.7 s');
  // what dealDamage, healUnit and rollDodge say, and how
  Game.texts = []; Game.t += 1; p.hp = p.st.maxHp * 0.5;
  C.dealDamage(p, m, 20, 'fire', {}); C.dealDamage(p, m, 20, 'fire', { crit: true }); C.dealDamage(p, m, 20, 'shadow', { dot: true });
  C.dealDamage(m, p, 5, 'fire', {}); C.healUnit(p, p, 30, {}); C.healUnit(p, p, 10, { hot: true });
  { const k = Game.texts.map((f) => f.kind + ':' + f.size).join(); if (k !== 'null:1,crit:1.55,dot:0.8,in:1,heal:1.05,dot:0.8' && k !== 'null:1,crit:1.55,dot:0.8,in:1,heal:1.3,dot:0.8') err(`text kinds: ${k}`); }
  // texts rise fast and ease to a stop (a blow to the hero rises less), then hang while they fade
  { const T = Game.texts, f = T[0], g = T[3], y0 = f.y + f.push, g0 = g.y + g.push; Game.update(0.35); Game.update(0.35);
    if (!near(y0 - f.y - f.push, 52) || !near(g0 - g.y - g.push, 24)) err(`text motion: 52 px up (24 for the hero's own hurt) in 0.7 s, got ${y0 - f.y - f.push}, ${g0 - g.y - g.push}`);
    const y1 = f.y; Game.update(0.2); if (f.y !== y1) err('text motion: a text hangs once it has risen'); }
  // a unit's ladder holds six texts: the top one goes when a seventh comes
  Game.texts = []; Game.t += 1;
  for (let i = 0; i < 7; i++) C.ftext(m, 'u' + i, '#fff', 1);
  if (Game.texts.map((f) => f.text).join() !== 'u1,u2,u3,u4,u5,u6' || Game.texts[0].prev) err('text cap: six to a unit, the oldest goes first');
  // at most 30 at once: the oldest tick or status word goes first, then the oldest non-crit
  Game.texts = []; Game.t += 1;
  const spot = (i) => ({ x: 40 * i, y: C.GROUND, h: 50 });
  C.ftext(m, '9!', '#fff', 1.55, 'crit'); C.ftext(spot(0), '3', '#fff', 0.8, 'dot');
  for (let i = 0; i < 29; i++) C.ftext(spot(i + 1), 'n' + i, '#fff', 1);
  if (Game.texts.length !== 30 || Game.texts.some((f) => f.kind === 'dot') || Game.texts[0].kind !== 'crit') err('text cap: 30 at most, ticks evicted first');
  C.ftext(spot(40), 'n29', '#fff', 1);
  if (Game.texts.length !== 30 || Game.texts[0].kind !== 'crit' || Game.texts[1].text !== 'n1') err('text cap: then the oldest that is not a crit');
  // experience earned in a quick run adds up in one number
  p = hero('warrior'); Game.texts = []; p.race = 'orc';
  C.giveXP(p, 10); C.giveXP(p, 15); Game.update(0.6); C.giveXP(p, 7);
  { const xs = Game.texts.filter((f) => f.kind === 'xp').map((f) => f.text).join('|'); if (xs !== '+25 XP|+7 XP') err(`xp text: a quick run merges, got ${xs}`); }
  // renown earned with a kill shows beside the experience, clear of it, and a quick run adds up too;
  // a text pushed in by hand (no y0) still rises and is drawn
  Game.texts = []; Game.t += 1;
  C.giveXP(p, 30); C.gainRep(p, 'greywood', 5); C.gainRep(p, 'greywood', 5);
  for (let i = 0; i < 20; i++) Game.updateFx(1 / 60);
  { const x = Game.texts.find((f) => f.kind === 'xp'), r = Game.texts.filter((f) => f.kind === 'rep');
    if (!x || r.length !== 1 || !/^\+1[01] renown$/.test(r[0].text) || !Number.isFinite(r[0].y) || !Number.isFinite(x.y) || Math.abs(r[0].y - x.y) < 12 || r[0].life !== 1.4)
      err(`renown text: one merged number, 12 px or more from the experience, got ${r.map((f) => f.text + '@' + f.y).join()} and xp at ${x && x.y}`); }
  Game.texts.push({ x: 10, y: 200, text: 'by hand', color: '#fff', size: 1, t: 0, life: 1, vx: 0 }); Game.updateFx(0.1);
  if (!(Game.texts.at(-1).y < 200)) err('text: one pushed in by hand still rises');

  // over a bunched pack, one blast's numbers sit side by side in a row or two, never run together, and
  // the next blast's stack up clear of them; a text pushed far up fades out early, but only once read
  { Game.texts = []; Game.t += 1;
    const pack = []; for (let i = 0; i < 6; i++) pack.push({ x: 300 + i * 13, y: C.footY({}), h: 40 });
    const hw = (f) => f.text.length * f.size * 4.5 + 2, touch = (a, b) => Math.abs(a.x - b.x) < hw(a) + hw(b) - 0.01 && Math.abs(a.y - b.y) < (a.size + b.size) * 7 - 0.01;
    let worst = 0, early = 0;
    for (let fr = 0; fr < 150; fr++) {
      if (fr % 20 === 0) for (const u of pack) C.ftext(u, String(40 + ((fr + u.x) % 90)) + (u.x % 3 === 0 ? '!' : ''), '#fff', u.x % 3 === 0 ? 1.55 : 1, u.x % 3 === 0 ? 'crit' : null);
      if (fr % 60 === 30) for (const u of pack) C.ftext(u, '7', '#fff', 0.8, 'dot');
      Game.updateFx(1 / 60);
      const T = Game.texts;
      for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) if (touch(T[i], T[j])) worst++;
      for (const f of T) if (f.cut != null && f.cut < C.FT_READ) early++;
    }
    Game.texts = []; // one blast of plain numbers over six creatures 15 px apart: two rows, every other one
    for (let i = 0; i < 6; i++) C.ftext({ x: 300 + i * 15, y: C.footY({}), h: 40 }, String(40 + i), '#fff', 1);
    { const rows = Game.texts.map((f) => Math.round(f.y0 - f.y)).join(); if (rows !== '0,14,0,14,0,14') err(`pack text: one blast's numbers fall into two rows, got ${rows}`); }
    if (worst) err(`pack text: numbers over a bunched pack touched ${worst} times`);
    if (early) err('pack text: a text faded out before it could be read');
    Game.texts = [];
    const u = pack[0]; C.ftext(u, '1', '#fff', 1); const f = Game.texts[0]; f.t = 0.2; f.push = 120; Game.updateFx(1 / 60);
    if (f.cut != null) err('pack text: a young text pushed far up is not cut');
    f.t = 0.4; Game.updateFx(1 / 60);
    if (f.cut == null) err('pack text: a read text pushed far up fades out');
    for (let i = 0; i < 15; i++) Game.updateFx(1 / 60);
    if (Game.texts.includes(f)) err('pack text: a cut text is gone after FT_CUT'); }

  // the health chip: holds 0.4 s after a blow (a new blow restarts the wait), then drains to the bar,
  // never below it; a heal clears it; a hit-stop (dt 0) holds it
  { const o = {}, M = 1000, chip = (k, dt = 1 / 60) => C.hpChip(o, k * M, M, dt), step = (k, t) => { let v; for (let i = 0; i < Math.round(t * 60); i++) v = chip(k); return v; };
    chip(1);
    if (chip(0.6) !== 1) err('chip: a blow leaves the lost share showing');
    if (step(0.6, 0.3) !== 1) err('chip: it holds through the first 0.3 s');
    if (step(0.5, 0.3) !== 1) err('chip: a new blow starts the wait again');
    for (let i = 0; i < 60; i++) chip(0.5, 0);
    if (o.chipLag !== M) err('chip: a hit-stop holds it');
    const mid = step(0.5, 0.25);
    if (!(mid > 0.5 && mid < 0.9)) err(`chip: then it drains, got ${mid}`);
    if (step(0.5, 0.8) !== 0.5) err('chip: and is gone within a second, never below the bar');
    chip(0.3); step(0.3, 0.2);
    if (!(chip(0.31) > 0.49)) err('chip: regeneration below it does not clear it');
    if (chip(0.9) !== 0.9) err('chip: a heal past it clears it');
    if (C.hpChip(o, 900, 1200, 1 / 60) !== 0.75) err('chip: more maximum health (gear, a buff) never shows as a blow'); }

  // impact particles: every school's blow throws them, out of the far side of the body; a crit more; ticks none
  p = hero('mage'); m = mob(p); m.x = p.x + 40; Game.particles = [];
  C.dealDamage(p, m, 20, 'frost', {});
  if (Game.particles.length !== 5 || Game.particles.some((q) => q.c !== C.SCHOOL_COLOR.frost || !(q.vx > 0))) err('particles: a frost blow throws five frost sparks away from the caster');
  Game.particles = []; m.x = p.x - 40; C.dealDamage(p, m, 20, 'physical', { crit: true });
  if (Game.particles.length !== 9 || Game.particles.some((q) => !(q.vx < 0) || q.c !== C.bloodColor(m))) err('particles: a crit throws nine, the other way when struck from the other side');
  Game.particles = []; C.dealDamage(p, m, 20, 'fire', { dot: true });
  if (Game.particles.length) err('particles: a tick throws none');

  // the ability queue: a press in the last 0.35 s of a cooldown or a cast, or during the global cooldown, waits
  // and fires the moment it can; an earlier one is refused; a waiting press is dropped after 1.1 s or by a stun
  const step = (h, s) => { for (let i = 0; i < Math.round(s * 60); i++) { h.hp = h.st.maxHp; C.updatePlayer(h, 1 / 60); Game.t += 1 / 60; } };
  Game.ropes = []; Game.plats = [];
  p = hero('warrior'); Game.units = []; p.ranks.w_slam = 1; const slam = C.ABIL.w_slam;
  p.res = 100; p.cds.w_slam = 0.3; C.useAbility(p, slam);
  if (p.queued !== slam) err('queue: a press 0.3 s before the cooldown ends waits');
  step(p, 0.4);
  if (p.queued || !(p.cds.w_slam > 5)) err(`queue: and fires once the cooldown is over (cooldown ${p.cds.w_slam})`);
  p.cds.w_slam = 0.5; p.gcd = 0; C.useAbility(p, slam);
  if (p.queued) err('queue: a press 0.5 s before the cooldown ends is refused');
  p.cds.w_slam = 0; p.gcd = 5; C.useAbility(p, slam);
  if (p.queued !== slam) err('queue: a press during the global cooldown waits');
  step(p, 1.0); if (p.queued !== slam) err('queue: it still waits after 1 s');
  step(p, 0.2); if (p.queued) err('queue: and is dropped after 1.1 s');
  p.gcd = 5; C.useAbility(p, slam); p.auras.push({ id: 'stun_test', flags: { stun: 1 }, dur: 9, max: 9, el: 0 }); step(p, 1 / 60); p.auras.pop();
  if (p.queued) err('queue: a stun drops a waiting press');
  p = hero('mage'); m = mob(p); Game.units = [m]; m.x = p.x + 250; p.target = m; p.facing = 1; p.ranks.m_frost = 1; p.res = p.st.maxRes;
  C.useAbility(p, C.ABIL.m_fire);
  if (!p.cast || p.cast.ab.id !== 'm_fire') err('queue: the mage begins a Fireball');
  C.useAbility(p, C.ABIL.m_frost);
  if (p.queued) err('queue: a press early in a cast is refused');
  p.cast.el = p.cast.total - 0.3; p.gcd = 0; C.useAbility(p, C.ABIL.m_frost);
  if (p.queued !== C.ABIL.m_frost) err('queue: a press in the last 0.35 s of a cast waits');
  step(p, 0.3 + 2 / 60);
  if (!p.cast || p.cast.ab.id !== 'm_frost' || p.queued) err('queue: and begins the frame after the cast ends');
  p.cast = null; p.queued = null;

  // jumping: a press a moment before landing is taken on touching down, one just after walking off an edge
  // still leaves from it, never a second time in the air; a hard landing puffs dust and bends the knees
  const GROUND = C.footY({}), LEDGE = GROUND - C.PLAT_STEP; // (the floor's height: util.js's GROUND)
  const drop = (h, y, pressAt) => { // from standing still at height y: the frame it lands, and whether it jumped again
    h.x = 600; h.y = h.gy = y; h.vy = 0; h.air = true; h.jumpBuf = 0; h.coyote = 0; C.Input.left = C.Input.right = false;
    let landed = -1;
    for (let i = 0; i < 120; i++) {
      if (i === pressAt) C.Input.jumpPressed = true;
      C.updatePlayer(h, 1 / 60);
      if (landed < 0 && !h.air) landed = i;
      if (landed >= 0 && i > landed) return { landed, again: h.vy < 0 };
    }
    return { landed, again: false };
  };
  p = hero('warrior'); Game.units = []; Game.plats = []; Game.particles = [];
  const fall = drop(p, GROUND - 200, -1);
  if (fall.landed < 0 || fall.again) err('jump: a fall from 200 lands and stays down');
  if (!(p.anim.land > 0) || Game.particles.length !== Math.min(10, Math.round(4 + 6 * p.anim.landK))) err(`jump: a hard landing bends the knees and puffs dust, got ${p.anim.land} and ${Game.particles.length}`);
  if (!drop(p, GROUND - 200, fall.landed - 6).again) err('jump: a press 0.1 s before landing jumps on touching down');
  if (drop(p, GROUND - 200, fall.landed - 10).again) err('jump: a press 0.17 s before landing is lost');
  Game.plats = [{ x1: 300, x2: 500, y: LEDGE }];
  const walkOff = (pressAfter) => { // walk right off the ledge's end, pressing jump some frames after leaving it
    p.x = 480; p.y = p.gy = LEDGE; p.vy = 0; p.air = false; p.jumpBuf = 0; p.coyote = 0; C.Input.right = true;
    let off = -1, jumped = false;
    for (let i = 0; i < 60; i++) {
      if (off >= 0 && i === off + pressAfter) C.Input.jumpPressed = true;
      C.updatePlayer(p, 1 / 60);
      if (off < 0 && p.air) off = i;
      if (off >= 0 && i >= off + pressAfter && p.vy < 0) jumped = true;
    }
    C.Input.right = false;
    return jumped;
  };
  if (!walkOff(3)) err('jump: a press 0.05 s after walking off an edge still jumps');
  if (walkOff(9)) err('jump: a press 0.15 s after walking off an edge does not');
  p.x = 700; p.y = p.gy = GROUND; p.air = false; p.vy = 0; C.Input.jumpPressed = true; C.updatePlayer(p, 1 / 60);
  { let twice = false; for (let i = 0; i < 60; i++) { if (i === 5 || i === 30) C.Input.jumpPressed = true; const v = p.vy; C.updatePlayer(p, 1 / 60); if (p.air && p.vy < v - 100) twice = true; }
    if (twice) err('jump: never a second jump in the air'); }
  // a hop up onto a ledge lands softly: no puff
  p.x = 400; p.y = p.gy = GROUND; p.air = false; p.vy = 0; p.anim.land = 0; Game.particles = []; C.Input.jumpPressed = true;
  for (let i = 0; i < 60; i++) C.updatePlayer(p, 1 / 60);
  if (p.gy !== LEDGE || p.anim.land > 0 || Game.particles.length) err('jump: a hop up onto a ledge lands without a puff');
  Game.plats = [];

  // after a kill the nearest creature already fighting becomes the target, one on the hero's footing before a
  // nearer one on a ledge, and the weapon keeps swinging if it is in reach; a calm one is never picked up
  const kill = (place) => {
    p = hero('warrior'); Game.units = []; p.facing = 1;
    const k = mob(p, { hp: 5 }); k.x = p.x + 30; k.state = 'chase'; k.threat.set(p, 1); p.target = k; p.autoAttack = true; // (already fighting: no pack call)
    const out = {};
    for (const [name, dx, ledge, fighting] of place) {
      const u = mob(p); u.x = p.x + dx; if (ledge) u.y = u.gy = LEDGE;
      if (fighting) { u.state = 'chase'; u.threat.set(p, 1); }
      out[name] = u;
    }
    C.dealDamage(p, k, 100, 'physical', { melee: true });
    out.k = k; return out;
  };
  let u = kill([['up', 20, true, true], ['flat', 60, false, true], ['calm', 10, false, false]]);
  if (p.target !== u.flat || p.autoAttack !== C.inMelee(p, u.flat) || !p.autoAttack) err('chain: the fighter on the hero\'s footing is taken, and swung at in reach');
  u = kill([['flat', 300, false, true]]);
  if (p.target !== u.flat || p.autoAttack) err('chain: a fighter out of reach is taken, the weapon waits');
  u = kill([['calm', 10, false, false]]);
  if (p.target !== u.k || p.autoAttack) err('chain: with no fighter left the body stays selected and the weapon stops');
  u = kill([['up', 20, true, true]]);
  if (p.target !== u.up) err('chain: a fighter on a ledge is taken when it is the only one');
  // the target button: fighting on the hero's footing, calm there, fighting on a ledge, calm on a ledge
  p = hero('warrior'); Game.units = []; p.target = null;
  { const a = mob(p), b = mob(p), c = mob(p), d = mob(p);
    a.x = p.x + 20; a.y = a.gy = LEDGE; a.state = 'chase'; b.x = p.x + 300; b.state = 'chase'; c.x = p.x + 100; d.x = p.x + 5; d.y = d.gy = LEDGE;
    const order = []; for (let i = 0; i < 4; i++) { C.cycleTarget(p); order.push([a, b, c, d].indexOf(p.target)); }
    if (order.join() !== '1,2,0,3') err(`cycle: fighters here, calm here, fighters up a ledge, calm up there; got ${order.join()}`); }
}

// sound: every new sound of the plan exists; a play strays a little from its pitch (and only while it
// plays), pickups in a run climb, fanfares move into the key of the music, and the music dips under them
{
  const A = loadGame(['js/audio.js']), { SFX, SOUNDS, TUNES, VARY } = A;
  for (const k of ['kill', 'land', 'tick', 'ready', 'drop3', 'drop4', 'drop5', 'warn', 'warn_big', 'mat_bone', 'mat_stone', 'mat_slime']) if (typeof SOUNDS[k] !== 'function') err(`audio: no sound '${k}'`);
  if (Object.values(VARY).some((c) => !(c > 0 && c <= 120))) err('audio: a sound strays 120 cents at most');
  const ks = (name) => { SFX.session = name ? { T: TUNES[name] } : null; return SFX.keyShift(); };
  const keys = [null, 'forest', 'meadow', 'swamp', 'savanna', 'beach', 'snow', 'sky'].map(ks).join();
  if (keys !== '0,0,-500,300,400,-200,200,100') err(`audio: fanfares move to the music's key (none, D dorian, G, C minor, E phrygian dominant, F mixolydian, B minor, F# lydian), got ${keys}`);
  const made = [];
  const param = () => ({ value: 0, calls: [], setValueAtTime(v, t) { this.calls.push(['set', v, t]); }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v, t) { this.calls.push(['to', +v.toFixed(4), t]); }, cancelScheduledValues() { this.calls.push(['cancel']); } });
  const node = (kind) => () => { const n = { kind, connect() {}, disconnect() {}, start() {}, stop() {}, frequency: param(), detune: param(), gain: param(), Q: param(), playbackRate: param() }; made.push(n); return n; };
  SFX.ctx = { state: 'running', currentTime: 0, sampleRate: 32000, createOscillator: node('osc'), createGain: node('gain'), createBiquadFilter: node('filter'), createBufferSource: node('src'), createBuffer: (c, len) => ({ getChannelData: () => new Float32Array(len) }) };
  SFX.sfxIn = node('in')(); SFX.musicBus = node('music')(); SFX.amb = node('amb')(); SFX.enabled = true; SFX.musicOn = true; SFX.noiseBuf = {};
  let clock = 1e6; A.performance = { now: () => clock };
  const play = (name, r) => { made.length = 0; const was = Math.random; Math.random = () => r; try { SFX.play(name); } finally { Math.random = was; } clock += 300; return made.slice(); };
  SFX.session = null;
  let nodes = play('hit', 0.75);
  if (!nodes.length || nodes.some((n) => (n.kind === 'osc' || n.kind === 'filter') && n.detune.value !== 35) || SFX.det !== 0) err('audio: a hit strays by its share of 70 cents, on every voice, and only while it plays');
  nodes = play('loot', 0.5); const rung = play('loot', 0.5); clock += 2000; const fresh = play('loot', 0.5);
  const fmDet = (ns) => ns.filter((n) => n.kind === 'osc').map((n) => n.detune.value);
  if (fmDet(nodes).some((v) => v !== 0) || fmDet(rung).some((v) => v !== 100) || fmDet(fresh).some((v) => v !== 0)) err('audio: a second pickup in a run is a semitone higher; after a pause it starts over');
  SFX.session = { T: TUNES.meadow }; SFX.musicBus.gain.calls = []; SFX.amb.gain.calls = [];
  nodes = play('levelup', 0.5);
  if (!fmDet(nodes).includes(-500) || !fmDet(nodes).includes(-505)) err('audio: the level-up fanfare plays in G over a tune in G');
  { const c = SFX.musicBus.gain.calls.filter((x) => x[0] === 'to').map((x) => x.slice(1).join('@')).join(); if (c !== '0.14@0,0.4@1.5') err(`audio: the music dips to a third under the fanfare and is back after 1.5 s, got ${c}`); }
  SFX.musicOn = false; SFX.musicBus.gain.calls = []; play('questdone', 0.5);
  if (SFX.musicBus.gain.calls.length) err('audio: with the music off nothing dips');
  SFX.last = {}; SFX.hitOn({ kind: 'mob', tpl: MOBS.restless_skeleton }, false); SFX.hitOn({ kind: 'mob', tpl: MOBS[Object.keys(MOBS).find((k) => MOBS[k].arch === 'wolf')] }, true);
  if (!SFX.last.hit || !SFX.last.crit || !SFX.last.mat_bone || SFX.last.mat_stone || SFX.last.mat_slime) err('audio: a blow on a skeleton clacks on bone; one on a wolf is a plain hit');
  SFX.play('no_such_sound');
}

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`data ok: ${Object.keys(SCREENS).length} screens, ${Object.keys(QUESTS).length} quests, ${Object.keys(NPCS).length} NPCs, ${Object.keys(MOBS).length} creature types`);
