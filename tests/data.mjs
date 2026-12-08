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

// encounters, on the real engine: a charge and a bash wind up before they land and leave an opening;
// only one creature (two in a deep Rift or the Heroic halls) winds up a special at a time; the hero
// cannot be chain-stunned or kept rooted; a creature does not drop a telegraph on a foe it holds pinned;
// summoned help crumbles, worth nothing, when its master falls
{
  const E = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  E.Input = { left: false, right: false, jumpPressed: false }; E.Store.get = (k, f) => f; E.Store.set = () => true;
  const { Game } = E, DT = 1 / 30;
  const fresh = () => {
    Object.assign(Game, { mode: 'play', t: 0, units: [], projectiles: [], ground: [], timers: [], drops: [], fx: [], particles: [], texts: [], plats: [], rift: null });
    Game.screen = { id: 'sim', zone: 'greywood' }; Game.screenState = { sim: { dead: {}, gathered: {} } };
    const ch = newChar(); const p = E.makePlayer(ch); Game.player = p; p.x = 200; p.st.dodge = 0; return p;
  };
  const newChar = () => { const ch = E.newCharacter('Test', 'human', 'warrior', '#fff', '#000'); ch.level = 20; delete ch.ranks; delete ch.slots; return ch; };
  const mob = (id, x, ready) => { const m = E.makeMob(id, 20, x, null); Game.units.push(m); E.aggroMob(m, Game.player); for (const k in m.abT) m.abT[k] = k === ready ? 0 : 99; return m; };
  const run = (secs, ...ms) => { for (let t = 0; t < secs - 1e-9; t += DT) { Game.t += DT; for (const m of ms) E.updateMob(m, DT); } };
  const stunOf = (u, name) => u.auras.find((a) => a.flags && a.flags.stun && (!name || a.name === name));
  // a charge: a lane to 40 past its foe, then a jump clears it and the creature stumbles
  let p = fresh(), m = mob('mudjaw', 500, 'charge');
  run(DT, m);
  if (!(m.cast && m.cast.kind === 'charge' && m.cast.x1 === 160 && m.cast.total === 0.65)) err('charge: no wind-up lane ' + JSON.stringify(m.cast && { k: m.cast.kind, x1: m.cast.x1 }));
  p.y = E.footY(p) - 80; run(0.7, m); p.y = E.footY(p);
  if (p.hp !== p.st.maxHp || m.x !== 160 || !stunOf(m, 'Stumbled') || m.swing < 0.9) err('charge: a jumped charge should miss and leave the creature stumbling');
  // standing in the lane: struck and stunned, and no stumble
  p = fresh(); m = mob('mudjaw', 500, 'charge');
  run(0.75, m);
  if (!(p.hp < p.st.maxHp) || !stunOf(p, 'Charged') || stunOf(m)) err('charge: a hero in the lane should be struck and stunned');
  // a boss's stumble keeps its full second (a stagger is not halved)
  p = fresh(); m = mob('sizzrak', 520, 'charge');
  run(DT, m); p.y = E.footY(p) - 80; run(0.85, m);
  const st = stunOf(m, 'Stumbled');
  if (!st || st.max !== 1) err('charge: a boss that charges into nothing should stumble for 1 s, got ' + (st && st.max));
  // a creature rooted as it winds up its charge is held in place: no rush, no blow
  p = fresh(); m = mob('mudjaw', 500, 'charge');
  run(DT, m); E.addAura(m, { id: 'root', name: 'Frost Nova', dur: 4, flags: { root: 1 }, debuff: 1 }, p); run(0.8, m);
  if (m.cast || Math.abs(m.x - 500) > 1 || p.hp !== p.st.maxHp || stunOf(p)) err('charge: a root during the wind-up should hold the creature in place, x ' + Math.round(m.x));
  // a bash: a short wind-up; a step back and it finds nothing
  p = fresh(); m = mob('blackscale', 235, 'bash');
  run(DT, m);
  if (!(m.cast && m.cast.kind === 'bash' && m.cast.total === 0.45)) err('bash: no wind-up');
  p.x = 420; run(0.5, m);
  if (stunOf(p) || p.hp !== p.st.maxHp) err('bash: stepping back should avoid it');
  p = fresh(); m = mob('blackscale', 235, 'bash');
  run(0.5, m);
  if (!stunOf(p, 'Bash')) err('bash: a hero in reach should be stunned');
  // danger tokens: the second creature waits while the first winds up, unless the room allows two
  p = fresh();
  const g1 = mob('citadel_guard', 300, 'stomp'), g2 = mob('citadel_guard', 330, 'stomp');
  run(DT, g1, g2);
  if (!g1.tele || g2.tele || !(g2.abT.stomp >= 0.4 && g2.abT.stomp <= 1.5)) err('danger tokens: a second slam should wait its turn');
  Game.screen.heroic = true; g2.abT.stomp = 0; run(DT, g2);
  if (!g2.tele) err('danger tokens: the Heroic halls allow two at once');
  Game.screen.heroic = false; g1.tele = null; g2.tele = null; g1.recoverT = Game.t + 0.6;
  if (!E.mustWait(g2)) err('danger tokens: a creature recovering from a special still holds the token');
  g1.recoverT = 0;
  const boss = mob('malgrath', 600);
  g2.summoned = true; boss.tele = { ab: { r: 100 }, t: 1, total: 1, x: 200 };
  if (!E.mustWait(g2) || E.mustWait(boss)) err('danger tokens: summoned help waits while its boss winds up; a boss never waits');
  // stuns: a second within two seconds of the first one's end does not take
  p = fresh();
  const src = mob('mudjaw', 600);
  const stun = () => E.addAura(p, { id: 'stun', name: 'S', dur: 1, flags: { stun: 1 }, debuff: 1 }, src);
  if (!stun() || stun()) err('stun limit: a second stun at once should not take');
  Game.t = 3.05; if (!stun()) err('stun limit: a stun after the window should take');
  // roots: the second within 15 s holds half as long, the third does not take
  const root = () => E.addAura(p, { id: 'root', name: 'R', dur: 3, flags: { root: 1 }, debuff: 1 }, src);
  Game.t = 10; const r1 = root(); Game.t = 14; const r2 = root(); Game.t = 18; const r3 = root(); Game.t = 25.5; const r4 = root();
  if (!r1 || r1.dur !== 3 || !r2 || r2.dur !== 1.5 || r3 || !r4 || r4.dur !== 3) err('root limit: expected 3 s, 1.5 s, none, then 3 s again');
  // no telegraph on a foe its own root holds (or its web is still flying at)
  p = fresh(); m = mob('malgrath', 420, 'stomp');
  E.addAura(p, { id: 'root', name: 'Grave Chill', dur: 3, flags: { root: 1 }, debuff: 1 }, m);
  run(DT, m);
  if (m.tele) err('root lock: a boss should not slam a foe its own root holds');
  p.auras = []; Game.projectiles.push({ src: m, tgt: p, kind: 'web', x: 400, y: 300, t: 0 });
  run(DT, m);
  if (m.tele) err('root lock: nor while its web is in flight');
  Game.projectiles = []; run(DT, m);
  if (!m.tele) err('root lock: once its foe is free, the slam comes');
  // servants fall with their master: no kills, no experience for them
  p = fresh(); m = mob('malgrath', 420);
  E.summonAdds(m, 'frost_skeleton', 2, p);
  const adds = Game.units.filter((u) => u.summoner === m), kills = p.kills;
  E.killUnit(m, p);
  if (adds.length !== 2 || adds.some((u) => u.alive || !u.dissolve) || p.kills !== kills + 1) err('servants: summoned help should crumble with its master, worth nothing');
}

// bosses: phases with one signature move each, enrage at 15%; a guard bar that crowd control wears
// down instead of breaking their moves, and a stagger when it breaks
const SIGS = ['wave', 'rain', 'sweep', 'eye'];
for (const [id, m] of Object.entries(MOBS)) {
  if (m.rank !== 'boss' || m.pet) continue;
  const ph = m.phases || [];
  if (!ph.length) err(`${id}: a boss without phases`);
  if ((id === 'malgrath' || id === 'vhalor') ? ph.map((x) => x.at).join() !== '0.66,0.33' : ph.length !== 1 || ph[0].at !== 0.5) err(`${id}: phase thresholds ${ph.map((x) => x.at).join()}`);
  for (const x of ph) {
    if (!x.yell || !(x.cdMul > 0 && x.cdMul <= 1) || !(x.add || []).length) err(`${id}: a phase needs a yell, a cdMul in (0, 1] and a move`);
    for (const a of x.add || []) if (!a.sig || !SIGS.includes(a.t) || !a.name || !(a.cd > 0) || (m.ab || []).some((b) => b.t === a.t)) err(`${id}: bad signature move ${JSON.stringify(a)}`);
  }
  const en = (m.ab || []).find((a) => a.t === 'enrage');
  if (en && en.hp !== 0.15) err(`${id}: a boss's enrage comes at 15%, not ${en.hp}`);
}
{
  const E = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  E.Input = { left: false, right: false, jumpPressed: false }; E.Store.get = (k, f) => f; E.Store.set = () => true;
  const { Game } = E, DT = 1 / 30;
  const fresh = () => {
    Object.assign(Game, { mode: 'play', t: 0, units: [], projectiles: [], ground: [], waves: [], hazards: [], timers: [], drops: [], fx: [], particles: [], texts: [], plats: [], rift: null });
    Game.screen = { id: 'sim', zone: 'greywood' }; Game.screenState = { sim: { dead: {}, gathered: {} } };
    const ch = E.newCharacter('Test', 'human', 'warrior', '#fff', '#000'); ch.level = 20; delete ch.ranks; delete ch.slots;
    const p = E.makePlayer(ch); Game.player = p; p.x = 200; p.st.dodge = 0; p.st.maxHp = p.hp = 1e6; return p;
  };
  const boss = (id, x) => { const m = E.makeMob(id, 20, x, null); Game.units.push(m); E.aggroMob(m, Game.player); for (const k in m.abT) m.abT[k] = 99; return m; };
  // the whole world ticks (timers, shockwaves, rings) but only the creatures given act
  const run = (secs, ...ms) => {
    for (let t = 0; t < secs - 1e-9; t += DT) {
      Game.t += DT; for (const m of ms) E.updateMob(m, DT);
      E.updateWaves(DT); E.updateHazards(DT);
      for (let i = Game.timers.length - 1; i >= 0; i--) if (Game.timers[i].at <= Game.t) { const tm = Game.timers[i]; Game.timers.splice(i, 1); tm.fn(); }
    }
  };
  const hits = [], dd = E.dealDamage;
  E.dealDamage = function (s, t, a, sc, o) { if (o && o.kind) hits.push(o.kind + ':' + (t && t.kind)); return dd(s, t, a, sc, o); };
  const sig = (m, t) => m.tpl.phases.flatMap((x) => x.add).find((a) => a.t === t);

  // the guard: a stun, a fear, a root, a slow and an interrupt wear it down instead of taking hold
  let p = fresh(), b = boss('sizzrak', 520);
  if (b.guard !== 100 || b.guardMax !== 100) err('guard: a boss starts with a full guard of 100');
  if (E.addAura(b, { id: 'stun', name: 'Stunned', dur: 2, flags: { stun: 1 }, debuff: 1 }, null) || b.guard !== 60 || E.hasFlag(b, 'stun')) err('guard: a 2 s stun should take 40 guard and not stun, guard ' + b.guard);
  E.addAura(b, { id: 'slow_x', name: 'Chilled', dur: 4, debuff: 1, mods: { speed: 0.5 } }, null);
  E.addAura(b, { id: 'slow_x', name: 'Chilled', dur: 4, debuff: 1, mods: { speed: 0.5 } }, null);
  if (b.guard !== 50) err('guard: a slow wears 10 once, not again at each refresh, guard ' + b.guard);
  const rt = E.addAura(b, { id: 'root', name: 'Snared', dur: 4, debuff: 1, flags: { root: 1 } }, null);
  if (b.guard !== 40 || !rt || rt.dur !== 2) err('guard: a root wears 10 and holds half as long');
  b.guard = 100; b.cast = { kind: 'nova', ab: { r: 100, school: 'fire' }, el: 0.5, total: 2, name: 'Test' };
  E.interruptUnit(b);
  if (!b.cast || b.guard !== 60) err('guard: an interrupt should take 40 guard and not break a guarded cast');
  // at nothing: Staggered (its cast broken, a full 3 s stun, a quarter more damage taken), the guard back stronger
  b.guard = 5; b.cast = { kind: 'nova', ab: { r: 100, school: 'fire' }, el: 0.5, total: 2, name: 'Test' };
  E.addAura(b, { id: 'fear', name: 'Feared', dur: 3, flags: { fear: 1 }, debuff: 1 }, null);
  const stg = b.auras.find((a) => a.name === 'Staggered' && a.flags && a.flags.stun);
  if (!stg || stg.max !== 3 || b.cast || E.aMod(b, 'taken') !== 1.25 || b.guardMax !== 125 || b.guard !== 125) err('guard: a broken guard should stagger for 3 s (not halved), with the guard back at 125');
  const g0 = b.guard; E.dealDamage(p, b, 10, 'physical', { crit: true });
  if (b.guard !== g0 - 3) err('guard: a crit from the hero should take 3 guard');
  // an evaded boss is put back whole: guard, moves, timers and rage
  b.auras = []; b.hp = b.st.maxHp * 0.1; b.used['p0.5'] = 1; b.ab.push(sig(b, 'wave')); b.cdMul = 0.9; b.x = b.home;
  E.addAura(b, { id: 'enrage', name: 'Enraged', dur: 999, mods: { dmg: 1.5 } }, b);
  E.evadeMob(b); run(DT, b);
  if (b.state !== 'idle' || b.guard !== 100 || b.guardMax !== 100 || b.ab.length !== MOBS.sizzrak.ab.length || b.cdMul !== 1 || b.auras.some((a) => a.id === 'enrage')) err('evade: a boss back home should have its guard, moves, timers and rage reset');

  // a phase: past 50% it shifts untouchable for 1.8 s and takes up its signature move, timers quickened
  p = fresh(); b = boss('gnawbone', 420);
  b.hp = b.st.maxHp * 0.49; run(DT, b);
  if (!b.used['p0.5'] || !E.hasFlag(b, 'immune') || !b.ab.some((a) => a.t === 'rain') || b.abT.rain !== 1.5 || b.cdMul !== 0.9) err('phase: no shift at 50%');
  if (E.dealDamage(p, b, 50, 'physical', {}) !== 0) err('phase: a shifting boss should be untouchable');
  run(1.9, b);
  if (E.hasFlag(b, 'immune') || b.phaseT > 0) err('phase: the shift should end after 1.8 s');
  // RAIN: a short cast, then rings drop one after another about the hero, each bursting after its tell
  for (const k in b.abT) b.abT[k] = 99; b.abT.rain = 0; b.x = 420; p.x = 200; b.cast = null; Game.hazards = []; Game.timers = [];
  run(DT, b);
  if (!(b.cast && b.cast.kind === 'rain' && b.cast.name === 'Burrow Collapse')) err('rain: no cast');
  if (b.abT.rain < 11 || b.abT.rain > 11.8) err('rain: its timer should run at the boss cdMul, got ' + b.abT.rain);
  hits.length = 0; run(1.4, b);
  const hz = Game.hazards.filter((h) => h.kind === 'rain');
  if (hz.length !== 3 || hz.some((h) => h.school !== 'nature' || h.color !== '#c8a070' || h.arm !== 1.2 || !h.burst)) err('rain: three rings, in its own school and colour, expected ' + hz.length);
  run(1.2, b);
  if (!hits.includes('rain:player')) err('rain: the ring dropped where the hero stood should hit it');
  E.sigRain(b, sig(b, 'rain')); run(0.7, b);
  const pending = Game.hazards.length; b.alive = false; run(DT, b); b.alive = true;
  if (!pending || Game.hazards.length) err('rain: a fallen boss\'s rings should fade, not finish the hero');
  Game.timers = [];
  // a ring that freezes (an affix's): a hit roots for its time
  E.addHazard({ x: p.x, y: E.footY(p), r: 40, arm: 0.1, burst: true, dmg: 5, root: 1.5, school: 'frost', color: '#a0e0ff' });
  p.auras = []; run(0.2, b);
  const fz = p.auras.find((a) => a.name === 'Frozen' && a.flags && a.flags.root);
  if (!fz || fz.dur > 1.5 || fz.dur < 1.2) err('hazard: a freezing ring should root the hero');

  // SHOCKWAVE: a crest runs out both ways along the floor; it strikes a hero on the ground once, a jump clears it
  p = fresh(); b = boss('sizzrak', 420); b.hp = b.st.maxHp * 0.4; b.used['p0.5'] = 1; p.x = 260;
  E.startSig(b, sig(b, 'wave'));
  if (!(b.tele && b.tele.shape === 'wave' && b.tele.total === 1.2)) err('wave: no 1.2 s tell');
  hits.length = 0; run(1.25, b);
  if (Game.waves.length !== 2 || Game.waves[0].dir === Game.waves[1].dir) err('wave: two crests, running both ways');
  run(1.0, b);
  if (hits.filter((h) => h === 'wave:player').length !== 1) err('wave: a hero on the ground should be struck once, got ' + hits.join());
  Game.waves = []; E.startSig(b, sig(b, 'wave')); hits.length = 0;
  run(1.25, b); p.y = E.footY(p) - 80; run(0.6, b); p.y = E.footY(p);
  if (hits.includes('wave:player')) err('wave: a jump should clear the crest');
  // SWEEP: the whole front of it, aimed when it winds up; behind it is safe, a jump is not
  p = fresh(); b = boss('bramm', 420); p.x = 330; b.facing = -1;
  E.startSig(b, sig(b, 'sweep'));
  if (!(b.tele && b.tele.shape === 'rect' && b.tele.dir === -1 && b.tele.len === 280)) err('sweep: no aimed tell');
  hits.length = 0; p.y = E.footY(p) - 80; run(1.35, b); p.y = E.footY(p);
  if (!hits.includes('sweep:player')) err('sweep: a hero in front should be struck, even in the air');
  b.facing = -1; E.startSig(b, sig(b, 'sweep')); p.x = 470; hits.length = 0;
  run(0.4, b);
  if (b.facing !== -1) err('sweep: it should not turn to follow the hero');
  run(1.0, b);
  if (hits.includes('sweep:player')) err('sweep: behind it should be safe');
  // EYE: everything beyond the pale circle at its feet is struck; in close is safe
  p = fresh(); b = boss('morvane', 520); p.x = 200;
  E.startSig(b, sig(b, 'eye'));
  if (!(b.cast && b.cast.kind === 'eye' && b.cast.total === 2.4)) err('eye: no 2.4 s cast');
  hits.length = 0; run(2.45, b);
  if (!hits.includes('eye:player')) err('eye: a hero far off should be struck');
  p.x = 460; E.startSig(b, sig(b, 'eye')); hits.length = 0; run(2.45, b);
  if (hits.includes('eye:player')) err('eye: a hero in close should be safe');
  // no signature on a hero its own root holds
  p = fresh(); b = boss('malgrath', 420); b.hp = b.st.maxHp * 0.6; b.used['p0.66'] = 1; b.ab.push(sig(b, 'eye')); b.abT.eye = 0;
  E.addAura(p, { id: 'root', name: 'Grave Chill', dur: 3, flags: { root: 1 }, debuff: 1 }, b);
  run(DT, b);
  if (b.cast && b.cast.kind === 'eye') err('eye: a boss should not start a signature on a hero its root holds');
  E.dealDamage = dd;
}

// affixes: named traits for champions; never a banned pair, at most one control and one defence
{
  const { AFFIXES, AFFIX_BAN, RARES } = G;
  for (const [k, a] of Object.entries(AFFIXES)) if (!a.name || !['off', 'ctl', 'def'].includes(a.cat)) err(`affix ${k}: needs a name and a category`);
  if (!AFFIX_BAN.some((b) => b.includes('frostbound') && b.includes('stormcalled'))) err('affixes: frost rings must never roll with the storm');
  for (const z in RARES) if (!AFFIXES[RARES[z].affix]) err(`rare ${RARES[z].id}: no affix of its own`);
}
{
  const E = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  E.Input = { left: false, right: false, jumpPressed: false }; E.Store.get = (k, f) => f; E.Store.set = () => true;
  const { Game, AFFIXES, AFFIX_BAN } = E, DT = 1 / 30;
  for (let i = 0; i < 400; i++) {
    const n = 1 + (i % 3), got = E.rollAffixes({ ab: i % 5 ? [] : [{ t: 'web' }] }, n, E.makeRng('aff' + i));
    const cats = got.map((k) => AFFIXES[k].cat);
    if (got.length !== n || new Set(got).size !== n || cats.filter((c) => c === 'ctl').length > 1 || cats.filter((c) => c === 'def').length > 1
      || AFFIX_BAN.some((b) => b.every((k) => got.includes(k))) || (i % 5 === 0 && got.includes('frostbound'))) { err('rollAffixes: bad set ' + got.join()); break; }
  }
  const fresh = () => {
    Object.assign(Game, { mode: 'play', t: 0, units: [], projectiles: [], ground: [], waves: [], hazards: [], timers: [], drops: [], fx: [], particles: [], texts: [], plats: [], rift: null });
    Game.screen = { id: 'sim', zone: 'greywood' }; Game.screenState = { sim: { dead: {}, gathered: {} } };
    const ch = E.newCharacter('Test', 'human', 'warrior', '#fff', '#000'); ch.level = 20; delete ch.ranks; delete ch.slots;
    const p = E.makePlayer(ch); Game.player = p; p.x = 200; p.st.dodge = 0; p.st.maxHp = p.hp = 1e5; return p;
  };
  const run = (secs, ...ms) => {
    for (let t = 0; t < secs - 1e-9; t += DT) {
      Game.t += DT; for (const m of ms) E.updateMob(m, DT);
      E.updateHazards(DT);
      for (let i = Game.timers.length - 1; i >= 0; i--) if (Game.timers[i].at <= Game.t) { const tm = Game.timers[i]; Game.timers.splice(i, 1); tm.fn(); }
    }
  };
  const fight = (id, x, aff) => { const m = E.giveAffixes(E.makeMob(id, 20, x, null), aff); Game.units.push(m); E.aggroMob(m, Game.player); for (const k in m.abT) m.abT[k] = 99; for (const k in m.affT) m.affT[k] = 99; return m; };
  // a Rift room's champion: the middle creature of the first group, from tier 3, guarded, tougher, with affixes
  let p = fresh();
  const room = { id: 'rift1', rift: 1 };
  const dressed = (tier, key, id) => { Game.rift = { tier, mods: [] }; return E.dressMob(E.makeMob(id || 'timber_wolf', 30, 400, key), room); };
  const plainHp = dressed(5, '0:0').st.maxHp, c5 = dressed(5, '0:1'), c8 = dressed(8, '0:1'), c14 = dressed(14, '0:1');
  if (!c5.champion || c5.guardMax !== 60 || c5.affixes.length !== 1 || c5.st.maxHp !== Math.round(E.mobStats(c5.tpl, 30).maxHp * E.riftScale(5).hp * 1.2)) err('champion: tier 5 should give the middle creature guard 60, 1.2x health and one affix');
  if (c8.affixes.length !== 2 || c14.affixes.length !== 3) err('champion: two affixes from tier 8, three from tier 14');
  if (dressed(2, '0:1').champion || dressed(5, '0:0').champion || dressed(5, '0:0', 'malgrath').affixes || !(plainHp < c5.st.maxHp)) err('champion: none below tier 3, none off its spawn, never a boss');
  Game.rift = null;
  const hg = E.dressMob(E.makeMob('citadel_guard', 30, 400, '0:0'), { id: 'oc1h', heroic: 1 });
  if (!hg.affixes || hg.affixes.length !== 1 || hg.guardMax) err('heroic: each Dreadguard carries one affix (and no guard)');
  // a champion's kill leaves two shards
  p = fresh(); const sh = p.shards || 0; const ck = dressed(5, '0:1'); Game.rift = null; Game.units.push(ck); E.killUnit(ck, p);
  if ((p.shards || 0) !== sh + 2) err('champion: its kill should leave 2 shards, got ' + ((p.shards || 0) - sh));
  // Swift: a third faster on its feet, quicker blows
  const sw = E.giveAffixes(E.makeMob('timber_wolf', 20, 400, null), ['swift']), base = E.makeMob('timber_wolf', 20, 400, null);
  if (Math.abs(sw.st.speed / base.st.speed - 1.3) > 1e-9 || !(sw.st.atkSpeed < base.st.atkSpeed)) err('swift: 1.3x speed and quicker swings');
  // Stormcalled: three strikes 0.7 s apart, each where the hero then stands; the creature holds a danger token meanwhile
  p = fresh(); let m = fight('timber_wolf', 420, ['stormcalled']); m.affT.stormcalled = 0;
  run(DT, m); p.x = 260; run(0.75, m);
  const st = Game.hazards.filter((h) => h.kind === 'stormcalled');
  if (st.length !== 2 || st[0].x !== 200 || st[1].x !== 260 || st[0].school !== 'nature' || !E.mustWait(fight('timber_wolf', 600, []))) err('stormcalled: strikes follow the hero, and it holds the token, got ' + st.map((h) => h.x).join());
  // Frostbound: three rings in a row with room between; a hit roots, and the root is its maker's (so it waits)
  p = fresh(); m = fight('timber_wolf', 420, ['frostbound']); m.affT.frostbound = 0;
  run(DT, m);
  const fr = Game.hazards.filter((h) => h.kind === 'frostbound').map((h) => h.x - p.x).sort((a, b) => a - b);
  if (fr.join() !== '-130,0,130') err('frostbound: rings at -130, 0, +130, got ' + fr.join());
  run(1.7, m);
  const fz = p.auras.find((a) => a.name === 'Frozen');
  if (!fz || fz.src !== m || !E.lockedIn(m, p)) err('frostbound: a ring should root, and the root should hold its maker\'s moves');
  // ... and frost rings wait while another creature winds up
  p = fresh(); m = fight('timber_wolf', 420, ['frostbound']); const other = fight('citadel_guard', 600, []); other.tele = { ab: { r: 90 }, t: 1, total: 1, x: 200 };
  m.affT.frostbound = 0; run(DT, m);
  if (Game.hazards.length || !(m.affT.frostbound >= 0.4)) err('frostbound: should wait for the danger token');
  // Smoldering: a burning patch where it walks, at most every 2.5 s
  p = fresh(); p.x = 100; m = fight('timber_wolf', 600, ['smoldering']); m.affT.smoldering = 0;
  run(2, m);
  const sm = Game.hazards.filter((h) => h.kind === 'smoldering');
  if (sm.length !== 1 || !sm[0].fire || sm[0].dur !== 4) err('smoldering: one burning patch per 2.5 s while it moves, got ' + sm.length);
  // Warded: a 0.8 s gold ring, then 3 s untouchable; a stun as it gathers breaks it
  p = fresh(); m = fight('timber_wolf', 240, ['warded']); m.affT.warded = 0;
  run(DT, m);
  if (!(m.wardT > 0.7)) err('warded: a ward should gather first');
  run(0.85, m);
  if (!E.hasFlag(m, 'immune') || E.dealDamage(p, m, 50, 'physical', {}) !== 0) err('warded: then it should be untouchable');
  run(3.1, m);
  if (E.hasFlag(m, 'immune')) err('warded: for 3 s only');
  m.affT.warded = 0; run(DT, m); E.addAura(m, { id: 'stun', name: 'S', dur: 1, flags: { stun: 1 }, debuff: 1 }, p); run(1.2, m);
  if (E.hasFlag(m, 'immune') || m.wardT) err('warded: a stun as it gathers should break the ward');
  // ... on a guarded champion too: the stun wears its guard instead of landing, and breaks the ward all the same
  p = fresh(); m = fight('timber_wolf', 240, ['warded']); E.setGuard(m, 60); m.affT.warded = 0;
  run(DT, m); E.addAura(m, { id: 'stun', name: 'S', dur: 1, flags: { stun: 1 }, debuff: 1 }, p); run(1.0, m);
  if (E.hasFlag(m, 'immune') || m.wardT || m.guard !== 30) err('warded: a stun on a guarded champion should break its gathering ward (guard ' + m.guard + ')');
  // Packleader: once a fight it calls two lesser copies of its kind, which crumble when it falls
  p = fresh(); m = fight('timber_wolf', 420, ['packleader']); m.affT.packleader = 0;
  run(0.2, m); run(0.2, m);
  const pack = Game.units.filter((u) => u.summoner === m);
  if (pack.length !== 2 || pack.some((u) => u.tpl.id !== 'timber_wolf' || !u.summoned)) err('packleader: two copies of its kind, once');
  E.killUnit(m, p);
  if (pack.some((u) => u.alive)) err('packleader: the pack crumbles with its leader');
  // a rare's pack is of the creature it is drawn from, not more rares
  p = fresh(); m = fight('rare_rot', 420, ['packleader']); m.affT.packleader = 0; run(0.1, m);
  if (Game.units.filter((u) => u.summoner === m).some((u) => u.tpl.id !== 'rot_treant')) err('packleader: a rare calls its base creature');
  // a master that gives up the fight takes its help with it
  const pk2 = Game.units.filter((u) => u.summoner === m); E.evadeMob(m);
  if (!pk2.length || pk2.some((u) => u.alive)) err('packleader: an evading master should take its pack with it');
  // Bloodthirsty: a quarter of what it draws comes back to it
  p = fresh(); m = fight('timber_wolf', 230, ['bloodthirsty']); m.hp = m.st.maxHp * 0.5; const h0 = m.hp;
  const done = E.mobHit(m, p, 1);
  if (!(done > 0) || Math.abs(m.hp - (h0 + done * 0.25)) > 1e-6) err('bloodthirsty: should mend 25% of the damage it deals');
}

// camps: a band answers together from its fire, healers mend the worst hurt, a fleeing one fetches help
{
  const E = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  E.Input = { left: false, right: false, jumpPressed: false }; E.Store.get = (k, f) => f; E.Store.set = () => true;
  const { Game } = E, DT = 1 / 30;
  const fresh = () => {
    Object.assign(Game, { mode: 'play', t: 0, units: [], projectiles: [], ground: [], waves: [], hazards: [], timers: [], drops: [], fx: [], particles: [], texts: [], plats: [], rift: null });
    Game.screen = { id: 'sim', zone: 'brightvale' }; Game.screenState = { sim: { dead: {}, gathered: {} } };
    const ch = E.newCharacter('Test', 'human', 'warrior', '#fff', '#000'); ch.level = 5; delete ch.ranks; delete ch.slots;
    const p = E.makePlayer(ch); Game.player = p; p.x = 200; p.st.dodge = 0; p.st.maxHp = p.hp = 1e5; return p;
  };
  const put = (id, x) => { const m = E.makeMob(id, 5, x, null); Game.units.push(m); return m; };
  const run = (secs, ...ms) => { for (let t = 0; t < secs - 1e-9; t += DT) { Game.t += DT; for (const m of ms) E.updateMob(m, DT); } };
  for (const [id, b] of [['redk_bandit', 'redk'], ['redk_lookout', 'redk'], ['tidecaller', 'mire'], ['eclipse_knight', 'eclipse']]) if (MOBS[id].band !== b) err(`${id}: should be of band ${b}`);
  // every early camp keeps one linked pair: a member within 110 px of one of another kind of its band
  for (const id of ['bv4', 'sf4', 'gw5', 'sm4', 'tb4']) {
    const sp = SCREENS[id].spawns.flatMap(([m, xs]) => xs.map((x) => ({ m, x })));
    if (!sp.some((a) => sp.some((b) => a.m !== b.m && MOBS[a.m].band && MOBS[a.m].band === MOBS[b.m].band && Math.abs(a.x - b.x) < 110))) err(`${id}: no mixed pair of its band close enough to pull together`);
  }
  let p = fresh();
  const b1 = put('redk_bandit', 720), lk = put('redk_lookout', 800), far = put('redk_lookout', 960);
  E.aggroMob(b1, p);
  if (lk.state !== 'chase' || far.state !== 'idle') err('band: a camp member within 110 px should join, one further off should not');
  // a healer mends the worst hurt ally below 55% (not itself when it is whole), and the line shows its target
  p = fresh();
  const tc = put('tidecaller', 400), ml = put('mireling', 470), ml2 = put('mireling', 500);
  for (const u of [tc, ml, ml2]) E.aggroMob(u, p);
  for (const k in tc.abT) tc.abT[k] = 99; tc.abT.heal = 0;
  ml.hp = ml.st.maxHp * 0.5; ml2.hp = ml2.st.maxHp * 0.3; p.x = 380;
  run(DT, tc);
  if (!(tc.cast && tc.cast.kind === 'heal' && tc.cast.tgt === ml2)) err('healer: should cast on the worst hurt ally');
  const before = ml2.hp; run(2.1, tc);
  if (!(ml2.hp > before)) err('healer: the heal should land on its ally');
  tc.abT.heal = 0; ml.hp = ml.st.maxHp; ml2.hp = ml2.st.maxHp * 0.9; run(DT, tc);
  if (tc.cast && tc.cast.kind === 'heal') err('healer: nobody below 55%, no heal');
  // fleeing for help: a bandit low on health runs to the next of its camp and brings it in
  p = fresh(); p.x = 300;
  const fl = put('redk_bandit', 360), help = put('redk_lookout', 560);
  E.aggroMob(fl, p); help.state = 'idle';
  for (const k in fl.abT) fl.abT[k] = 99; fl.hp = fl.st.maxHp * 0.1;
  run(DT, fl);
  const fa = fl.auras.find((a) => a.flags && a.flags.fear);
  if (!fa || fa.fearTo !== help) err('flee: a fleeing bandit should run to the lookout');
  run(4, fl);
  if (help.state !== 'chase' || E.hasFlag(fl, 'fear')) err('flee: on arrival the help should join and the fear end');
}

// the death recap: what struck the hero in its last six seconds, grouped, the worst first, with hints;
// and a hero who fell in a lair may rise at its door
{
  const E = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  E.Input = { left: false, right: false, jumpPressed: false }; E.Store.get = (k, f) => f; E.Store.set = () => true;
  const { Game } = E;
  Object.assign(Game, { mode: 'play', t: 100, units: [], projectiles: [], ground: [], waves: [], hazards: [], timers: [], drops: [], fx: [], particles: [], texts: [], plats: [], rift: null });
  Game.screen = { id: 'sim', zone: 'greywood' }; Game.screenState = { sim: { dead: {}, gathered: {} } };
  const ch = E.newCharacter('Test', 'human', 'warrior', '#fff', '#000'); ch.level = 20; delete ch.ranks; delete ch.slots;
  const p = E.makePlayer(ch); Game.player = p; p.st.dodge = 0; p.st.maxHp = p.hp = 1e6; p.st.armor = 0;
  const m = E.makeMob('malgrath', 20, 400, null);
  E.dealDamage(m, p, 50, 'physical', {});
  Game.t = 101; E.dealDamage(m, p, 300, 'shadow', { what: 'Soul Rend', kind: 'stomp' }); E.dealDamage(m, p, 200, 'shadow', { what: 'Soul Rend', kind: 'stomp' });
  E.dealDamage(null, p, 100, 'fire', { who: 'The Rift', what: 'Rift fire', kind: 'hazard' });
  Game.t = 95; E.dealDamage(m, p, 9999, 'physical', {}); // too long ago
  Game.t = 102;
  const sum = (w) => p.hurtLog.filter((e) => e.what === w && e.t >= Game.t - 6).reduce((a, e) => a + e.amt, 0);
  const rec = E.deathRecap(p, Game.t);
  if (rec.length !== 3 || rec[0].what !== 'Soul Rend' || rec[0].who !== m.name || rec[0].sum !== sum('Soul Rend') || rec[0].hint !== 'Jump or step out of the red circle'
    || rec[1].what !== 'Rift fire' || rec[1].hint !== 'Step off the glowing ring' || rec[2].what !== 'Attack' || rec[2].hint) err('recap: ' + JSON.stringify(rec));
  for (let i = 0; i < 20; i++) E.dealDamage(m, p, 1, 'physical', {});
  if (p.hurtLog.length !== 10) err('recap: the hurt log keeps the last ten');
  // two moves of one foe stay two rows, each with its own hint: Zephyra's shockwave and the rain after it
  const z = E.makeMob('zephyra', 20, 400, null), zw = z.tpl.phases[0].add[0];
  if (zw.name === zw.rain.name) err('zephyra: the shockwave and its rain need names of their own');
  p.hurtLog = [];
  E.dealDamage(z, p, 300, 'nature', { what: zw.name, kind: 'wave' }); E.dealDamage(z, p, 200, 'nature', { what: zw.rain.name, kind: 'rain' });
  E.dealDamage(z, p, 90, 'nature', { what: 'Gust', kind: 'wave' }); E.dealDamage(z, p, 60, 'nature', { what: 'Gust', kind: 'rain' });
  const zr = E.deathRecap(p, Game.t), hintOf = (w, k) => (zr.find((r) => r.what === w && r.kind === k) || {}).hint;
  if (zr.length !== 4 || hintOf(zw.name, 'wave') !== 'Jump the shockwave' || hintOf(zw.rain.name, 'rain') !== 'Move between the falling rings'
    || hintOf('Gust', 'wave') !== 'Jump the shockwave' || hintOf('Gust', 'rain') !== 'Move between the falling rings') err('recap: a foe\'s two moves should stay apart, got ' + JSON.stringify(zr));
  // an affix's gold name is not a word from a creature's or a quest's name (a gold 'X' over 'X Skeleton' reads as one name)
  for (const k in E.AFFIXES) {
    const n = E.AFFIXES[k].name;
    for (const id in MOBS) if (MOBS[id].name && MOBS[id].name.includes(n)) err(`affix ${k}: '${n}' is also in the creature name '${MOBS[id].name}'`);
    for (const id in QUESTS) if (QUESTS[id].name.includes(n)) err(`affix ${k}: '${n}' is also in the quest name '${QUESTS[id].name}'`);
  }
  // the guard's rule is taught once, as the hero walks in on a guarded foe, before the fight
  delete p.ch.guardTaught; Game.transition = null; Game.enterScreen('gw5', 100);
  if (p.ch.guardTaught) err('guard tip: no guarded foe on gw5, nothing to teach');
  Game.enterScreen('gw5c', 100);
  if (!p.ch.guardTaught || !Game.timers.some((tm) => tm.at > Game.t + 2)) err('guard tip: entering a boss\'s lair should teach the guard (after the banner)');
  const ent = E.lairEntrance(SCREENS.oc3), here = E.lairEntrance(SCREENS.gw5c);
  if (!ent || ent.id !== 'oc1' || ent.x !== 110 || !here || here.id !== 'gw5c' || E.lairEntrance(SCREENS.rift2) || E.lairEntrance(SCREENS.gw5)) err('rise: the way in is oc1 from oc3, the lair itself for gw5c, none in the Rift or the open');
  p.alive = false; p.hp = 0; Game.transition = null; Game.player.ch.screen = 'gw5c';
  E.releaseSpirit(p, here);
  if (!p.alive || p.hp !== Math.round(p.st.maxHp * 0.5) || Game.screen.id !== 'gw5c' || p.x !== 110 || p.hurtLog.length) err('rise: should revive at the lair door with half health, got ' + Game.screen.id + ' ' + p.x);
}

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`data ok: ${Object.keys(SCREENS).length} screens, ${Object.keys(QUESTS).length} quests, ${Object.keys(NPCS).length} NPCs, ${Object.keys(MOBS).length} creature types`);
