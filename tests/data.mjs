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

// loot and economy, with the whole engine loaded: the quality floor rises with level, a dry spell
// ends in a sure rare find aimed at the hero's weakest slot (grey creatures neither count nor get
// help), potions are a find, merchants pay less for gear, and Swift Riding is each hero's own
{
  const C = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  const rnd = Math.random, tpl = { id: 'test' };
  try {
    const count = (L, n) => { const by = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) for (const q of C.gearDropQualities('normal', L, tpl)) by[q]++; return by; };
    const late = count(22, 6000), mid = count(12, 6000), early = count(3, 6000);
    if (late[0] + late[1] + late[2]) err(`level 22 creatures dropped pieces below rare: ${late}`);
    if (late[3] + late[4] < 60 || late[3] + late[4] > 200) err(`level 22 rare finds off one in 50: ${late}`);
    if (mid[0] + mid[1] || mid[2] < 250 || mid[2] > 600) err(`level 12 creatures should drop only greens below rare, about one kill in 14: ${mid}`);
    if (!early[0] || !early[1] || !early[2]) err(`level 3 creatures should still drop grey, white and green: ${early}`);
    if (C.gearDropQualities('elite', 18, tpl).some((q) => q < 3) || C.gearDropQualities('boss', 20, { id: 'b' }).some((q) => q < 3)) err('elites and bosses from level 18 drop rare or better');
    const ch = C.newCharacter('T', 'human', 'warrior', '#fff', '#000'); ch.level = 20;
    const p = C.makePlayer(ch); C.Game.player = p;
    Math.random = () => 0.99; // never lucky: only the guarantee brings a find
    let first = -1;
    for (let i = 1; i <= 100 && first < 0; i++) { const out = C.gearDropQualities('normal', 20, tpl, p); if (out.length) first = out.forced && out[0] === 3 ? i : -2; }
    if (first !== 90) err(`a dry spell at level 20 should end in a sure rare find on kill 90, got ${first}`);
    p.ch.lootDry = 5; p.level = 30; C.gearDropQualities('normal', 20, tpl, p);
    if (p.ch.lootDry !== 5) err('a grey creature counted toward a rare find');
    p.level = 20; p.ch.lootDry = 89;
    const m = { tpl: C.MOBS[Object.keys(C.MOBS).find((k) => !C.MOBS[k].rank && C.MOBS[k].money)], level: 20, rank: 'normal' };
    const drop = C.rollLoot(m, p).find((d) => d.item && d.item.kind === 'equip');
    if (!drop || drop.item.q !== 3 || drop.item.slot !== 'head' || p.ch.lootDry !== 0) err(`the sure find should be a rare for the empty head slot and end the dry spell: ${drop && drop.item.q} ${drop && drop.item.slot} dry ${p.ch.lootDry}`);
    p.ch.lootDry = 89; C.rollLoot(Object.assign({}, m, { summoned: true }), p);
    if (p.ch.lootDry !== 89) err('a summoned add counted toward a rare find');
    Math.random = rnd;
    // the weakest slot: an empty one first, else the piece worth least beside a fresh green of its slot
    for (const s of C.EQUIP_SLOTS) p.equip[s] = C.genEquip({ ilvl: 20, q: 3, cls: 'warrior', slot: s === 'ring2' ? 'ring' : s, sub: s === 'weapon' ? 'sword' : undefined, rng: C.makeRng('w' + s) });
    p.equip.hands = C.genEquip({ ilvl: 6, q: 2, cls: 'warrior', slot: 'hands', rng: C.makeRng('old') });
    if (C.weakestSlot(p) !== 'hands') err(`weakest slot should be the old gloves, got ${C.weakestSlot(p)}`);
    p.equip.hands = p.equip.chest; p.equip.ring2 = C.genEquip({ ilvl: 5, q: 1, cls: 'warrior', slot: 'ring', rng: C.makeRng('old2') });
    if (C.weakestSlot(p) !== 'ring') err(`a weak second ring should send the find to a ring, got ${C.weakestSlot(p)}`);
    p.equip.offhand = null;
    if (C.weakestSlot(p) !== 'offhand') err('an empty shield hand is the weakest slot');
    p.equip.weapon = C.genEquip({ ilvl: 20, q: 3, cls: 'warrior', slot: 'weapon', sub: 'greatsword', rng: C.makeRng('2h') });
    if (C.weakestSlot(p) === 'offhand') err('with a two-hander the off hand is no slot to aim at');
    // potions: one ordinary kill in about 65
    let pots = 0;
    for (let i = 0; i < 6000; i++) if (C.rollLoot(Object.assign({}, m, { level: 8 }), Object.assign(p, { level: 8 })).some((d) => d.item && d.item.kind === 'potion')) pots++;
    if (pots < 50 || pots > 140) err(`potions from ordinary creatures should be about 1.5%, got ${pots} in 6000`);
    // merchants pay three-quarters of a piece's worth for gear; potions and goods keep their price
    const it = C.genEquip({ ilvl: 20, q: 3, cls: 'warrior', slot: 'chest', rng: C.makeRng('price') });
    if (C.itemPrice(it) !== Math.round((Math.pow(20, 1.6) * 8 + 10) * 5 * C.VENDOR_GEAR) || C.VENDOR_GEAR !== 0.75) err(`gear sells for ${C.itemPrice(it)}`);
    if (C.itemPrice(C.makePotion('hp3', 1)) !== Math.floor(C.POTIONS.hp3.price / 4)) err('potion sale price changed');
    if (C.MOUNTS.courser.price !== 250000 || C.MOUNTS.wolf.price !== 250000 || !/25 gold/.test(C.MOUNTS.courser.how)) err('the stable sells its mounts for 25 gold');
    // Swift Riding: level 25, 75 gold and a mount; once per hero, and it lifts the mount's pace
    if (C.mountSpeed(p) !== C.MOUNT_SPEED || C.mountSpeed(null) !== C.MOUNT_SPEED) err('without Swift Riding a mount runs half again as fast');
    p.level = 25; p.money = C.SWIFT.price + 5;
    C.buySwift(p);
    if (p.ch.swift || p.money !== C.SWIFT.price + 5) err('Swift Riding sold without a mount');
    C.Chron.get().mounts.courser = 1; p.level = 24; C.buySwift(p);
    if (p.ch.swift) err('Swift Riding sold below level 25');
    p.level = 25; p.money = C.SWIFT.price - 1; C.buySwift(p);
    if (p.ch.swift) err('Swift Riding sold on credit');
    p.money = C.SWIFT.price + 5; C.buySwift(p); C.buySwift(p);
    if (p.ch.swift !== 1 || p.money !== 5 || C.mountSpeed(p) !== 1.75) err(`Swift Riding: swift ${p.ch.swift}, money left ${p.money}, speed ${C.mountSpeed(p)}`);
    if (C.mountSpeed({ ch: {} }) !== C.MOUNT_SPEED) err('Swift Riding belongs to one hero, not the account');
  } finally { Math.random = rnd; }
}

// smart loot: a hero's own finds lean to the talents they have learned and the score counts the rest
// for little; a comparison gives a verdict and names the effects gained and lost; quest gear can come
// out finer; and a legendary or set piece the hero already has is passed over while others remain
{
  const C = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  const ch = C.newCharacter('S', 'human', 'mage', '#fff', '#000'); ch.level = 20;
  const p = C.makePlayer(ch); C.Game.player = p;
  const tr = (i) => C.gearTalents('mage', i), [t1, t2] = tr(0), t3 = tr(1)[0], spell = C.TALENTS.mage[0].talents.find((t) => t.spell);
  p.talents = {};
  const b0 = C.heroBuild(p);
  if (b0.length || b0.tree.join() !== tr(C.TALENT_MAIN.mage).join()) err(`with no talents a find should lean to the class's own tree: ${b0.tree}`);
  p.talents = { [t3]: 1 };
  if (C.heroBuild(p).join() !== t3) err('a learned talent is the build');
  p.talents = { [t1]: 2, [t2]: 1, [spell.id]: 1 };
  const b = C.heroBuild(p);
  if (b.join() !== [t1, t2].join()) err(`the build is the learned talents gear can lift: ${b}`);
  const share = (build) => { let n = 0, inB = 0; for (let i = 0; i < 400; i++) { const it = C.genEquip({ ilvl: 20, q: 3, cls: 'mage', rng: C.makeRng('sb' + i), build }); for (const k in it.fx) if (k.startsWith('tl_')) { n++; if (b.includes(k.slice(3))) inB++; } } return inB / n; };
  const sb = share(b), sn = share(undefined);
  if (sb < 0.75 || sb > 0.92) err(`four talent effects in five should name a learned talent: ${sb.toFixed(2)}`);
  if (sn > 0.25) err(`without a build talent effects stay spread over the class: ${sn.toFixed(2)}`);
  for (let i = 0; i < 100; i++) { const it = C.genEquip({ ilvl: 20, q: 3, cls: 'mage', rng: C.makeRng('st' + i), build: b0 }); for (const k in it.fx) if (k.startsWith('tl_') && !b0.tree.includes(k.slice(3))) err(`a talent effect outside the leaning tree: ${k}`); }
  const u1 = C.genEquip({ ilvl: 30, q: 5, cls: 'mage', uq: 'unspoken', rng: C.makeRng('u1') }), u2 = C.genEquip({ ilvl: 30, q: 5, cls: 'mage', uq: 'unspoken', rng: C.makeRng('u2'), build: b });
  if (JSON.stringify(u1.fx) !== JSON.stringify(u2.fx)) err('a legendary is the same piece whoever finds it');
  // the score: a rank to an unlearned talent counts a quarter for the hero; by class it counts in full
  const ring = { kind: 'equip', slot: 'ring', ilvl: 20, stats: {}, fx: { ['tl_' + t1]: 1 } };
  if (C.itemScore(p, ring) !== 6 || C.itemScore('mage', ring) !== 6) err(`a learned talent's rank scores 6: ${C.itemScore(p, ring)}`);
  ring.fx = { ['tl_' + t3]: 1 };
  if (C.itemScore(p, ring) !== 1.5 || C.itemScore('mage', ring) !== 6) err(`an unlearned talent's rank scores a quarter for the hero: ${C.itemScore(p, ring)}`);
  const fl = C.gearFxLines({ ['tl_' + t1]: 1, ['tl_' + t3]: 1, scrit: 0.01 }, p), fl0 = C.gearFxLines({ ['tl_' + t1]: 1, ['tl_' + t3]: 1, scrit: 0.01 });
  if (fl.length !== 3 || fl0.length !== 3 || !/not learned/.test(fl[1]) || /not learned/.test(fl[0]) || fl.dead.size !== 1 || !fl.dead.has(1) || fl0.dead.size) err(`effect lines for a hero: ${fl.join(' | ')}`);
  // the verdict, the ring it replaces, effects gained and lost, sockets and sets
  const mk = (slot, ilvl, q, seed, extra) => Object.assign(C.genEquip({ ilvl, q, cls: 'mage', slot, rng: C.makeRng(seed) }), extra);
  p.equip.chest = mk('chest', 12, 2, 'c0', { fx: { scrit: 0.01 } });
  const better = mk('chest', 20, 3, 'c1', { fx: { ['tl_' + t1]: 1 }, sockets: [null, null] }), worse = mk('chest', 6, 2, 'c2');
  const tip = (it, cmp) => C.itemTooltipHTML(it, p, cmp);
  const tb = tip(better, C.wornItem(p, better));
  if (!/▲ Upgrade for your build/.test(tb) || !/Gains: \+1 to/.test(tb) || !/Loses: \+1% spell critical/.test(tb) || !/2 sockets \(yours: none\)/.test(tb)) err('the verdict on a better chest piece: ' + tb);
  if (tb.indexOf('▲') > tb.indexOf('Unique') && tb.includes('Unique')) err('the verdict comes first');
  if (!/▼ Weaker than what you wear/.test(tip(worse, C.wornItem(p, worse)))) err('a weaker piece says so');
  if (/[▲▼]/.test(tip(p.equip.chest, null)) || /[▲▼]/.test(tip(better)) || /[▲▼]/.test(tip(better, null))) err('no verdict on what is worn, or when not held up against it');
  p.equip.head = null;
  if (!/▲ Upgrade: the slot is empty/.test(tip(mk('head', 10, 2, 'h1'), null))) err('a piece for an empty slot is an upgrade');
  p.equip.ring = mk('ring', 20, 3, 'r1'); p.equip.ring2 = mk('ring', 8, 2, 'r2');
  const nr = mk('ring', 22, 3, 'r3');
  if (!tip(nr, C.wornItem(p, nr)).includes('Replaces: ' + p.equip.ring2.name)) err('a ring says which ring it replaces');
  const set = C.makeSetPiece('mage', 'chest');
  if (!/a set piece \(yours is not\)/i.test(tip(set, C.wornItem(p, set)))) err('a set piece says so beside a piece that is not');
  if (/undefined|NaN/.test(tb + tip(set, C.wornItem(p, set)))) err('a tooltip shows undefined');
  // finer quest rewards: per hero and quest, often enough by the quest's level, never above epic
  const QS = Object.values(C.QUESTS).filter((q) => q.reward && q.reward.choice);
  const seen = { a: [0, 0], b: [0, 0], c: [0, 0], e: [0, 0] };
  for (let h = 0; h < 30; h++) {
    const hp = C.makePlayer(Object.assign(C.newCharacter('Q' + h, 'human', 'warrior', '#fff', '#000'), { id: 'qh' + h, level: 30 }));
    for (const q of QS) {
      const base = q.reward.q || 2, r = C.questRewards(hp, q), band = base === 3 ? 'e' : base === 2 ? (q.lvl < 10 ? 'a' : q.lvl < 18 ? 'b' : 'c') : null;
      if (r.items.some((it) => it.q !== (r.finer ? base + 1 : base))) err(`${q.id}: offer quality ${r.items.map((it) => it.q)} for base ${base}, finer ${r.finer}`);
      if (base >= 4 && r.finer) err(`${q.id}: an epic or legendary reward came out finer`);
      if (band) { seen[band][0]++; if (r.finer) seen[band][1]++; }
    }
  }
  const rate = (k) => seen[k][1] / seen[k][0];
  if (rate('a') < 0.05 || rate('a') > 0.17 || rate('b') < 0.15 || rate('b') > 0.36 || rate('c') < 0.4 || rate('c') > 0.6 || rate('e') > 0.25) err(`finer quest rewards: ${JSON.stringify(seen)}`);
  const qx = QS.find((q) => (q.reward.q || 2) === 2 && q.lvl >= 18), hq = C.makePlayer(Object.assign(C.newCharacter('Z', 'human', 'mage', '#fff', '#000'), { id: 'stable', level: 20 }));
  const o1 = C.questRewards(hq, qx).items.map((it) => it.name + it.q).join();
  for (const k in C._rewardCache) delete C._rewardCache[k];
  if (C.questRewards(hq, qx).items.map((it) => it.name + it.q).join() !== o1) err('a quest offer is the same each time it is made');
  // no duplicates: the legendaries a hero has at this level or above, and the set pieces they lack
  const mine = C.UNIQUE_LIST.map((u) => C.UNIQUES[u[0]]).filter((u) => u.cls.includes('mage'));
  p.bags = mine.slice(1).map((u, i) => C.genEquip({ ilvl: 32, q: 5, cls: 'mage', uq: u.id, rng: C.makeRng('own' + i) }));
  p.bags[0].ilvl = 20;
  const own = C.ownedUniques(p, 32);
  if (own.length !== mine.length - 2 || own.includes(mine[1].id) || own.includes(mine[0].id)) err(`owned legendaries at item level 32: ${own.length} of ${mine.length - 2}`);
  p.bags[0].ilvl = 32; // the final boss's legendaries are item level 32
  const boss = { tpl: C.MOBS.vhalor, level: 30, rank: 'boss' };
  for (let i = 0; i < 5; i++) { const leg = C.rollLoot(boss, p).find((d) => d.item && d.item.q === 5); if (!leg || leg.item.uq !== mine[0].id) err(`the one legendary the hero lacks should drop: ${leg && leg.item.uq}`); }
  p.bags = ['head', 'chest', 'legs', 'hands'].map((s) => C.makeSetPiece('mage', s));
  for (let i = 0; i < 10; i++) if (C.setPieceSlot(p) !== 'feet') err('a set piece comes for the slot the hero lacks');
  p.bags.push(C.makeSetPiece('mage', 'feet'));
  if (!C.SET_SLOTS.includes(C.setPieceSlot(p))) err('with the whole set any piece may come');
}

// quest items: each miss raises the chance until the item is certain; Rift caches keep getting
// richer to tier 20; a boss or a cache sprays its loot one piece after another, and fine gear waits
// on the ground to be seen, glitters (within a cap) and marks its landing
{
  const C = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  const rnd = Math.random;
  try {
    const ch = C.newCharacter('P', 'human', 'warrior', '#fff', '#000'); ch.level = 3;
    const p = C.makePlayer(ch); C.Game.player = p;
    // the chance climbs a quarter of the base per miss and is certain by twice the expected kills
    for (const o of [{ p: 0.35 }, { p: 0.6 }, { p: 0.3 }, { p: 1 }]) {
      const cap = Math.ceil(2 / o.p);
      let last = 0;
      for (let k = 0; k < cap; k++) { const c = C.questLootChance(o, k); if (c < last || c > 1) err(`quest drop ${o.p}: chance ${c} after ${k} misses`); last = c; }
      if (C.questLootChance(o, 0) !== o.p || C.questLootChance(o, cap - 1) !== 1) err(`quest drop ${o.p}: starts at its base and is certain on kill ${cap}`);
    }
    if (Math.abs(C.questLootChance({ p: 0.35 }, 2) - 0.525) > 1e-9) err('a 35% quest drop is 52.5% after two misses');
    // in play: never lucky, the Sealed Orders still come on the sixth bandit, and the count starts over
    const q = C.QUESTS.bv_orders, o = q.obj[0], mob = { tpl: C.MOBS[o.from[0]], level: 3, rank: 'normal' };
    p.quests = { bv_orders: { prog: [0] } }; // an old save: no misses kept yet
    Math.random = () => 0.999;
    const kills = () => { for (let i = 1; i <= 20; i++) if (C.rollLoot(mob, p).some((d) => d.quest === o)) return i; return -1; };
    if (kills() !== 6 || p.quests.bv_orders.miss[0] !== 0) err(`the 35% Sealed Orders should be certain on the sixth kill: ${JSON.stringify(p.quests.bv_orders)}`);
    if (kills() !== 6) err('the misses start over after a quest item drops');
    p.quests.bv_orders.prog[0] = 1;
    if (C.rollLoot(mob, p).some((d) => d.quest)) err('a finished objective drops no more quest items');
    Math.random = rnd;
    // with chance: about 2.2 kills on average for a 35% item (2.86 before), and never more than 6
    p.quests.bv_orders = { prog: [0] };
    let sum = 0, worst = 0;
    for (let n = 0; n < 3000; n++) { const k = kills(); sum += k; worst = Math.max(worst, k); }
    if (sum / 3000 < 1.95 || sum / 3000 > 2.45 || worst > 6) err(`35% quest drops: ${(sum / 3000).toFixed(2)} kills on average, worst ${worst}`);
    // Rift caches: unchanged up to the old caps, then on to tier 20
    for (let t = 1; t <= 20; t++) {
      if (t <= 14 && Math.abs(C.RIFT_CACHE.legendary(t) - Math.min(0.25, 0.04 + 0.015 * t)) > 1e-9) err(`Rift tier ${t}: legendary odds changed below tier 14`);
      if (t <= 10 && Math.abs(C.RIFT_CACHE.set(t) - Math.min(0.6, 0.18 + 0.04 * t)) > 1e-9) err(`Rift tier ${t}: set odds changed below tier 11`);
      if (t <= 12 && Math.abs(C.RELIC_ODDS.rift(t) - Math.min(0.3, 0.06 + 0.02 * t)) > 1e-9) err(`Rift tier ${t}: relic odds changed below tier 12`);
      if (t > 1 && (C.RIFT_CACHE.legendary(t) <= C.RIFT_CACHE.legendary(t - 1) || C.RIFT_CACHE.set(t) < C.RIFT_CACHE.set(t - 1) || C.RELIC_ODDS.rift(t) < C.RELIC_ODDS.rift(t - 1))) err(`Rift tier ${t}: the cache should never get poorer`);
    }
    if (Math.abs(C.RIFT_CACHE.legendary(20) - 0.34) > 1e-9 || C.RIFT_CACHE.set(20) !== 0.8 || Math.abs(C.RELIC_ODDS.rift(20) - 0.42) > 1e-9) err(`Rift tier 20 cache: ${C.RIFT_CACHE.legendary(20)} ${C.RIFT_CACHE.set(20)} ${C.RELIC_ODDS.rift(20)}`);
    // the spray: a boss's pieces leave one after another, wider; an ordinary creature's all at once
    C.Game.drops = [];
    const boss = { kind: 'mob', rank: 'boss', tpl: {}, x: 400, y: 452, gy: 452, h: 60 }, wolf = { kind: 'mob', rank: 'normal', tpl: {}, x: 400, y: 452, gy: 452, h: 30 };
    for (let i = 0; i < 4; i++) C.dropAt(boss, { money: 1 });
    C.dropAt(wolf, { money: 1 }); C.dropAt(wolf, { money: 1 }); C.dropAt({ x: 300, y: 452, gy: 452, h: 70, cache: true }, { money: 1 });
    const ts = C.Game.drops.map((d) => +d.t.toFixed(2)).join();
    if (ts !== '0,-0.12,-0.24,-0.36,0,0,0') err(`drop delays: ${ts}`);
    C.Game.drops = [{ money: 1, x: 100, y: 300, gy: 452, vx: 50, vy: 0, t: -0.2 }];
    C.Game.updateDrops(0.1);
    if (C.Game.drops[0].x !== 100 || C.Game.drops[0].y !== 300) err('a piece still waiting in the spray should not move');
    // fine gear: a legendary lands with a burst and its sting, waits 0.9 s before it is picked up, and glitters
    p.alive = true; p.x = 500; p.y = 452; p.bags = p.bags.map(() => null);
    const legend = C.genEquip({ ilvl: 32, q: 5, cls: 'warrior', req: 1, rng: C.makeRng('lg') }), green = C.genEquip({ ilvl: 3, q: 2, cls: 'warrior', req: 1, rng: C.makeRng('gr') });
    const pickT = (it) => {
      C.Game.drops = []; C.Game.particles = []; C.Game.t = 100; C.Game.stingT = 0; C.Game.stingQ = 0;
      C.dropAt({ x: 500, y: 452, gy: 452, h: 30 }, { item: it });
      C.Game.drops[0].vx = 0; // straight up and down, so it lands at the hero's feet
      let t = 0;
      while (C.Game.drops.length && t < 5) { C.Game.updateDrops(1 / 30); C.Game.updateFx(1 / 30); C.Game.t += 1 / 30; t += 1 / 30; }
      return t;
    };
    const tl = pickT(legend);
    if (tl < 0.9 || tl > 1.5) err(`a legendary should wait 0.9 s on the ground before it is picked up: ${tl.toFixed(2)}`);
    if (C.Game.stingQ !== 5 || C.Game.shake <= 0 || !C.Game.particles.some((x) => x.c === C.QUALITY[5].color)) err('a legendary should land with its sting, a burst and a shake');
    const tg = pickT(green);
    if (tg >= 0.9 || C.Game.stingQ) err(`an uncommon piece is picked up at once and lands without a sting: ${tg.toFixed(2)} ${C.Game.stingQ}`);
    // no more than about 30 sparkles, however many epics lie about
    C.Game.drops = []; C.Game.particles = []; p.alive = false;
    for (let i = 0; i < 12; i++) C.Game.drops.push({ item: C.genEquip({ ilvl: 20, q: 4, cls: 'warrior', rng: C.makeRng('e' + i) }), x: 100 + i * 30, y: 446, gy: 452, vx: 0, vy: 0, t: 1, landed: true });
    let most = 0;
    for (let i = 0; i < 120; i++) { C.Game.updateDrops(1 / 30); C.Game.updateFx(1 / 30); most = Math.max(most, C.Game.particles.filter((x) => x.sp).length); }
    if (most < 12 || most > 30) err(`epic gear on the ground should glitter, within 30 sparkles: ${most}`);
    // a quest turn-in: gold motes rise with the rings
    C.Game.particles = []; C.spawnFx('quest', 100, 400, {});
    if (C.Game.particles.length !== 24 || C.Game.particles.some((x) => x.g !== -40 || x.vy > -60 || x.vy < -160)) err('a quest turn-in sends up 24 rising gold motes');
  } finally { Math.random = rnd; }
}

// loot fixes: a sure find for the weapon comes for the hand the hero fights with; every rare find
// ends a dry spell; the shared bank counts for duplicates; a two-weapon hero hears of off-hand
// upgrades; gear the hero cannot wear is never called an upgrade; quest gear leans to the build;
// and a loot beam's core is pale, not black
{
  const C = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js', 'js/render/render.js']);
  const rnd = Math.random, bankLoad = C.Bank.load;
  try {
    const hero = (cls, lvl) => { const ch = C.newCharacter('F' + cls, 'human', cls, '#fff', '#000'); ch.level = lvl; const p = C.makePlayer(ch); C.Game.player = p; return p; };
    const mob = { tpl: C.MOBS[Object.keys(C.MOBS).find((k) => !C.MOBS[k].rank && C.MOBS[k].money && !C.MOBS[k].hoard)], level: 20, rank: 'normal' };
    // the weapon slot as the weakest: rare gear everywhere else, an old weapon in hand
    for (const [cls, sub, two] of [['warrior', 'greatmace', true], ['mage', 'staff', true], ['priest', 'staff', true], ['warrior', 'sword', false]]) {
      const p = hero(cls, 20);
      for (const s of C.EQUIP_SLOTS) p.equip[s] = s === 'offhand' && (two || !C.CLASSES[cls].offhand) ? null : C.genEquip({ ilvl: 21, q: 3, cls, slot: s === 'ring2' ? 'ring' : s, rng: C.makeRng('fw' + cls + s) });
      p.equip.weapon = C.genEquip({ ilvl: 10, q: 3, cls, slot: 'weapon', sub, rng: C.makeRng('fw-old' + cls) });
      if (C.weakestSlot(p) !== 'weapon') { err(`${cls} with an old ${sub}: the weakest slot should be the weapon, got ${C.weakestSlot(p)}`); continue; }
      let n = 0;
      for (let i = 0; i < 40; i++) {
        p.ch.lootDry = 89;
        const d = C.rollLoot(mob, p).find((x) => x.item && x.item.kind === 'equip');
        if (!d || d.item.q >= 5) continue; // a legendary is the unique it is
        n++;
        if (d.item.slot !== 'weapon' || C.isTwoHand(d.item) !== two) err(`${cls} with a ${sub}: the sure find should be a ${two ? 'two' : 'one'}-handed weapon, got ${d.item.slot} ${d.item.sub}`);
      }
      if (n < 30) err(`${cls}: too few sure finds to judge (${n})`);
    }
    // every rare find ends a dry spell: a hoard, a gleaming creature and a named rare
    const p = hero('warrior', 20);
    C.Game.screen = C.SCREENS.bv7; C.Game.screenState = { bv7: { dead: {} } }; C.Game.drops = [];
    p.ch.lootDry = 50; C.rollLoot({ tpl: C.MOBS.glint_goblin, level: 20, rank: 'normal' }, p);
    if (p.ch.lootDry !== 0) err(`a hoard kill should end the dry spell: ${p.ch.lootDry}`);
    p.ch.lootDry = 50; C.gleamKill(p, { tpl: mob.tpl, level: 20, x: 300, y: 452, gy: 452, h: 30, spawnIdx: 0, gleam: 1, name: 'Gleaming' });
    if (p.ch.lootDry !== 0) err(`a gleaming kill should end the dry spell: ${p.ch.lootDry}`);
    p.ch.lootDry = 50; C.legendKill(p, { tpl: C.MOBS.rare_strawjack, level: 7, rank: 'elite', x: 300, y: 452, gy: 452, h: 50, name: 'Old Strawjack', threat: new Map() });
    if (p.ch.lootDry !== 0) err(`a named rare's kill should end the dry spell: ${p.ch.lootDry}`);
    // the shared bank: a legendary kept there is passed over, and so is a set piece's slot
    const mine = C.UNIQUE_LIST.map((u) => C.UNIQUES[u[0]]).filter((u) => u.cls.includes('warrior'));
    p.bags = p.bags.map(() => null);
    const banked = C.genEquip({ ilvl: 30, q: 5, cls: 'warrior', uq: mine[0].id, rng: C.makeRng('bk') });
    C.Bank.load = () => [banked, C.makeSetPiece('warrior', 'feet'), null];
    if (!C.ownedUniques(p, 30).includes(mine[0].id)) err('a legendary in the bank should count as owned');
    if (C.ownedUniques(p, 31).includes(mine[0].id)) err('an older legendary in the bank may come again');
    for (let i = 0; i < 20; i++) if (C.setPieceSlot(p) === 'feet') err('a set piece in the bank should not come again while others are missing');
    C.Bank.load = bankLoad;
    // two weapons: an off-hand upgrade is called one, beside a main hand it does not beat
    const r = hero('rogue', 20);
    r.equip.weapon = C.genEquip({ ilvl: 21, q: 3, cls: 'rogue', slot: 'weapon', sub: 'dagger', rng: C.makeRng('rm') });
    r.equip.offhand = C.genEquip({ ilvl: 6, q: 1, cls: 'rogue', slot: 'weapon', sub: 'dagger', rng: C.makeRng('ro') });
    const kris = C.genEquip({ ilvl: 18, q: 3, cls: 'rogue', slot: 'weapon', sub: 'dagger', rng: C.makeRng('rk') });
    const tk = C.itemTooltipHTML(kris, r, C.wornItem(r, kris));
    if (C.itemScore(r, kris) > C.wornScore(r, kris) || !C.offhandUpgrade(r, kris) || !tk.includes('▲ Upgrade for your off hand') || tk.includes('▼')) err('a rogue should hear that a better dagger is an off-hand upgrade: ' + tk);
    const twig = C.genEquip({ ilvl: 3, q: 1, cls: 'rogue', slot: 'weapon', sub: 'dagger', rng: C.makeRng('rt') });
    if (C.offhandUpgrade(r, twig) || !C.itemTooltipHTML(twig, r, C.wornItem(r, twig)).includes('▼ Weaker than what you wear')) err('a weak dagger is no off-hand upgrade');
    const w = hero('warrior', 20);
    w.equip.weapon = C.genEquip({ ilvl: 21, q: 3, cls: 'warrior', slot: 'weapon', sub: 'sword', rng: C.makeRng('wm') });
    w.equip.offhand = C.genEquip({ ilvl: 6, q: 1, cls: 'warrior', slot: 'offhand', sub: 'shield', rng: C.makeRng('ws') });
    if (C.offhandUpgrade(w, C.genEquip({ ilvl: 18, q: 3, cls: 'warrior', slot: 'weapon', sub: 'sword', rng: C.makeRng('wx') }))) err('a shield in the off hand is not called worse than a sword');
    // and its card holds it up against the off hand's weapon, not the main hand's
    if (!tk.includes('Compared to your off hand:') || tk.includes('Compared to equipped') || !C.itemScoreDiff(r, kris, r.equip.offhand).every((l) => tk.includes(l))) err('an off-hand upgrade should be compared with the off hand: ' + tk);
    const r0 = r.equip.offhand; r.equip.offhand = null;
    if (!C.itemTooltipHTML(kris, r, C.wornItem(r, kris)).includes('Your off hand is empty')) err('an empty off hand should be named on an off-hand upgrade');
    r.equip.offhand = r0;
    // a two-hander takes off the weapon and the shield both: the card names both and counts both
    const gs = C.genEquip({ ilvl: 20, q: 3, cls: 'warrior', slot: 'weapon', sub: 'greatsword', rng: C.makeRng('wg') }), tg = C.itemTooltipHTML(gs, w, C.wornItem(w, gs));
    const pair = C.gearPair(w.equip.weapon, w.equip.offhand);
    if (!tg.includes(`Replaces: ${w.equip.weapon.name} and ${w.equip.offhand.name}`) || !C.itemScoreDiff(w, gs, pair).every((l) => tg.includes(l)) || pair.armor !== (w.equip.weapon.armor || 0) + w.equip.offhand.armor) err('a two-hander should be held up against the weapon and the shield together: ' + tg);
    // a one-hander in place of a two-hander frees the off hand for what waits in the bags
    const t2 = hero('warrior', 20); t2.equip.weapon = gs; t2.equip.offhand = null; t2.bags[0] = C.genEquip({ ilvl: 20, q: 3, cls: 'warrior', slot: 'offhand', sub: 'shield', rng: C.makeRng('wb') });
    const sw = C.genEquip({ ilvl: 20, q: 3, cls: 'warrior', slot: 'weapon', sub: 'sword', rng: C.makeRng('wsw') });
    if (!C.itemTooltipHTML(sw, t2, C.wornItem(t2, sw)).includes(`Frees your off hand for ${t2.bags[0].name}`)) err('a one-hander should say it frees the off hand for the shield in the bags');
    // a talent lifted past its maximum says so plainly
    const tm = C.gearTalents('warrior')[0], tt = C.TALENT_BY_ID[tm];
    w.talents = { [tm]: tt.max };
    if (!C.gearFxLines({ ['tl_' + tm]: 1 }, w)[0].includes('lifts it past its maximum')) err('a maxed talent effect should read as lifting it past its maximum');
    // gear the hero cannot wear, or not yet, is no upgrade for an empty slot
    const m = hero('mage', 20); m.equip.head = null;
    const plate = C.genEquip({ ilvl: 20, q: 2, slot: 'head', sub: 'plate', rng: C.makeRng('pl') }), high = C.genEquip({ ilvl: 26, q: 2, cls: 'mage', slot: 'head', rng: C.makeRng('hi') }), cloth = C.genEquip({ ilvl: 18, q: 2, cls: 'mage', slot: 'head', rng: C.makeRng('cl') });
    high.req = 25; cloth.req = 18;
    for (const it of [plate, high]) for (const cmp of [undefined, null]) if (/Empty slot - an upgrade|▲/.test(C.itemTooltipHTML(it, m, cmp))) err(`${it.sub} req ${it.req}: gear a level-20 mage cannot wear was called an upgrade`);
    if (!C.itemTooltipHTML(cloth, m).includes('Empty slot - an upgrade!')) err('a wearable piece for an empty slot is still an upgrade');
    // quest gear: a rare offer's talent effects lean to the hero's build, and a new talent deals a fresh offer
    const QS = Object.values(C.QUESTS).filter((q) => q.reward && q.reward.choice && q.lvl >= 12 && q.lvl <= 28);
    for (const cls of ['mage', 'warrior']) {
      let n = 0, mineN = 0;
      for (let h = 0; h < 12; h++) {
        const hp = C.makePlayer(Object.assign(C.newCharacter('B' + h, 'human', cls, '#fff', '#000'), { id: 'bq' + cls + h, level: 20 }));
        const tr = C.gearTalents(cls, C.TALENT_MAIN[cls]).slice(0, 4);
        hp.talents = Object.fromEntries(tr.map((id) => [id, 2]));
        for (const q of QS) for (const it of C.questRewards(hp, q).items) for (const k in it.fx || {}) if (k.startsWith('tl_')) { n++; if (tr.includes(k.slice(3))) mineN++; }
      }
      if (!n || mineN / n < 0.6) err(`${cls} quest rewards: ${mineN} of ${n} talent effects for learned talents`);
    }
    // an offer not yet taken follows the build; once taken it is fixed, whatever talents come
    // (a quest taken before the build was kept is fixed the first time its offer is shown)
    const sig = (r) => r.items.map((it) => it.name + JSON.stringify(it.fx) + JSON.stringify(it.stats)).join('|');
    const tals = C.gearTalents('mage', 1), qx = QS.find((q) => (q.reward.q || 2) >= 3) || QS[0];
    const hq = C.makePlayer(Object.assign(C.newCharacter('R', 'human', 'mage', '#fff', '#000'), { id: 'respec', level: 20 }));
    hq.talents = {}; const o1 = C.questRewards(hq, qx);
    if (C.questRewards(hq, qx) !== o1) err('the same hero, level and talents get the same offer');
    hq.talents = { [tals[0]]: 1 };
    if (C.questRewards(hq, qx) === o1) err('a new talent should deal a fresh offer for a quest not yet taken');
    let changed = 0, took = 0;
    for (let h = 0; h < 30; h++) {
      const hp = C.makePlayer(Object.assign(C.newCharacter('K' + h, 'human', 'mage', '#fff', '#000'), { id: 'keep' + h, level: 20 }));
      hp.talents = { [tals[h % tals.length]]: 1 };
      for (const q of QS.filter((q) => C.questStatus(hp, q) === 'available').slice(0, 3)) {
        C.acceptQuest(hp, q.id); took++;
        const before = sig(C.questRewards(hp, q));
        hp.talents = { [tals[h % tals.length]]: 1, [tals[(h + 1) % tals.length]]: 2 };
        const s1 = sig(C.questRewards(hp, q));
        hp.talents = {}; // a respec
        if (s1 !== before || sig(C.questRewards(hp, q)) !== before) changed++;
        hp.talents = { [tals[h % tals.length]]: 1 };
      }
    }
    if (!took || changed) err(`a quest's offer should stay as shown once taken: ${changed} of ${took} changed after new talents`);
    const old = C.makePlayer(Object.assign(C.newCharacter('O', 'human', 'mage', '#fff', '#000'), { id: 'oldsave', level: 20 }));
    old.talents = { [tals[0]]: 1 }; old.quests[qx.id] = { prog: [] }; // saved before the build was kept
    const ob = sig(C.questRewards(old, qx)); old.talents = { [tals[1]]: 2 };
    if (sig(C.questRewards(old, qx)) !== ob || !old.quests[qx.id].bt) err('an old save\'s quest should keep the offer it first showed');
    if (JSON.parse(JSON.stringify(old.quests[qx.id])).bt.ids.join() !== tals[0]) err('the kept build should survive a save');
    // late rare finds: about half come for the weakest slot (the rest anywhere)
    {
      const w = hero('warrior', 22);
      for (const s of C.EQUIP_SLOTS) w.equip[s] = C.genEquip({ ilvl: 23, q: 3, cls: 'warrior', slot: s === 'ring2' ? 'ring' : s, sub: s === 'weapon' ? 'sword' : s === 'offhand' ? 'shield' : undefined, rng: C.makeRng('aim' + s) });
      w.equip.feet = C.genEquip({ ilvl: 12, q: 2, cls: 'warrior', slot: 'feet', rng: C.makeRng('aim-old') });
      const lm = { tpl: mob.tpl, level: 22, rank: 'normal' };
      let n = 0, feet = 0;
      for (let i = 0; i < 12000 && n < 300; i++) {
        w.ch.lootDry = 85; // a dry spell, short of the sure find
        const d = C.rollLoot(lm, w).find((x) => x.item && x.item.kind === 'equip' && x.item.q >= 3 && x.item.q < 5);
        if (d) { n++; if (d.item.slot === 'feet') feet++; }
      }
      if (C.weakestSlot(w) !== 'feet' || n < 60 || feet / n < 0.4 || feet / n > 0.75) err(`late rare finds: ${feet} of ${n} for the weakest slot (want about half)`);
    }
    // the beams: a column in the quality's colour around a pale core, never a black one, edged dark
    const stops = [], g = { createLinearGradient: () => ({ addColorStop: (o, c) => stops.push(c) }), save() {}, restore() {}, translate() {}, fillRect() {} };
    for (const q of [3, 4, 5]) C.Render.drawDropBeam(g, 100, 400, q, C.QUALITY[q].color);
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number), part = (k) => stops.filter((c, i) => Math.floor(i / 3) % 3 === k).map(rgb);
    if (stops.length !== 27 || part(1).some(([a, b, c]) => a + b + c < 450) || part(2).some(([a, b, c]) => a + b + c > 0)) err(`a loot beam's core should be pale and its edges dark: ${stops.join(' ')}`);
  } finally { Math.random = rnd; C.Bank.load = bankLoad; }
}

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`data ok: ${Object.keys(SCREENS).length} screens, ${Object.keys(QUESTS).length} quests, ${Object.keys(NPCS).length} NPCs, ${Object.keys(MOBS).length} creature types`);
