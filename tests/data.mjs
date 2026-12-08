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
  // the killing blow knocks the body about 28 px away, and a boss or a flier falls where it is
  for (const [set, moves] of [[{}, true], [{ rank: 'elite' }, true], [{ rank: 'boss' }, false], [{ fly: true }, false]]) {
    p = hero('warrior'); const k = mob(p, { hp: 5, set }); const x0 = k.x;
    C.dealDamage(p, k, 100, 'physical', { melee: true });
    for (let i = 0; i < 90; i++) C.updateMob(k, 1 / 60);
    const d = k.x - x0;
    if (moves ? !(d > 10 && d < 40 && k.vx === 0 && !k.air) : d !== 0) err(`reaction: a ${set.rank || (set.fly ? 'flying' : 'normal')} creature's body ${moves ? 'is knocked away' : 'stays'} (moved ${d.toFixed(1)})`);
  }
}

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`data ok: ${Object.keys(SCREENS).length} screens, ${Object.keys(QUESTS).length} quests, ${Object.keys(NPCS).length} NPCs, ${Object.keys(MOBS).length} creature types`);
