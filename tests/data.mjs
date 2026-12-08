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
// Embervale names its own things: the names these replaced were copied from another game and
// stay retired. A one-word name is retired as a whole name ('Rend', not 'Mind Rend'); a longer
// one wherever it appears. No class has two talents of the same name.
{
  const RETIRED_NAMES = [
    'Deep Wounds', 'Bloodlust', 'Sweeping Strikes', 'Impale', 'Unbridled Wrath', 'Thunderclap', 'Intercept', 'Enrage',
    'Blood Craze', 'Rampage', 'Toughness', 'Deflection', 'Shield Wall', 'Defiance', 'Second Wind', 'Raw Fury',
    'Redoubt', 'Conviction', 'Fanaticism', 'Solar Wrath', 'Beacon of Dawn', 'Dawnmind', 'Unleashed Fury',
    'Endurance Training', 'Pack Leader', 'Ferocity', 'Thick Hide', 'Spirit Bond', 'Mortal Shots', 'Efficiency',
    'Trueshot', 'Barrage', 'Rapid Killing', 'Lightning Reflexes', 'Survivalist', 'Entrapment', 'Savage Strikes',
    'Resourcefulness', 'Lethal Shots', 'Eagle Eye', 'Malice', 'Ruthlessness', 'Lethality', 'Relentless Strikes',
    'Vile Poisons', 'Cold Blood', 'Seal Fate', 'Riposte', 'Vitality', 'Aggression', 'Adrenaline Rush', 'Elusiveness',
    'Opportunity', 'Deadened Nerves', 'Preparation', 'Master of Deception', 'Shadowstep',
    'Crippling Pinning Shuriken', 'Meditation', 'Improved Ward', 'Mental Agility', 'Mental Strength', 'Inner Focus',
    'Borrowed Time', 'Spirit Tap', 'Divine Fury', 'Searing Light', 'Blessed Recovery', 'Surge of Light', 'Darkness',
    'Mind Flay', 'Shadow Weaving', 'Twisted Faith', 'Vampiric Embrace', 'Holy Specialization', 'Lightwell Nova',
    'Wellspring', 'Void Tendrils', 'Call of Thunder', 'Storm Reach', 'Eye of the Storm', 'Reverberation',
    'Healing Rain', "Nature's Guardian", 'Purification', 'Tidal Focus', 'Concussion', 'Riptide', 'Improved Fireball',
    'Fire Power', 'Critical Mass', 'Impact', 'Burning Soul', 'Ignite', 'Kindling', 'Ice Shards', 'Frost Warding',
    'Permafrost', "Winter's Chill", 'Arctic Winds', 'Shatter', 'Arcane Mind', 'Clearcasting', 'Arcane Meditation',
    'Arcane Instability', 'Presence of Mind', 'Pyroclasm', 'Deep Freeze', 'Arcane Focus', 'Glacial Spike',
    'Arcane Orb', 'Phoenix Flame', 'Rebirth', 'Bone Shield', 'Doom', 'Splintered Bone', 'Pestilence', 'Soul Harvest',
    'Soulfire Skull', 'Starfire', 'Starfall', 'Heart of the Wild', 'Survival Instincts', 'Intensity',
    'Gift of Nature', 'Naturalist', 'Tranquil Spirit', 'Living Seed', "Nature's Focus", 'Improved Brambles',
    'Brambles', 'Lifebloom', 'New Moon', 'Stormstrike', 'Rend', 'Mind Spike', 'Ice Barrier', 'Earth Shield', 'Frenzy',
    'Bloodthirst Fetish', 'Stoneform', 'War Stomp', 'Berserking', 'Beast Slayer', 'Command', 'Escape Artist',
    'Bloodfury', 'Regrowth', 'Nightfall', 'Obsidian Legion', 'Molten Core',
    // names the first list did not catch, or that its first replacements would have copied
    'Gathering Storm', 'Stone Skin', 'Stoneskin', 'Starfury', 'Trailblazer', 'Duskblade', 'Bone Armor', 'Whirlwind',
    'Whirlwind Mastery', 'Deadeye', 'Bone Storm', 'Bonestorm', 'Battle Trance', 'Boiling Blood', 'Fervor',
    'Fateweaver', 'Skyfire',
  ];
  const RETIRED_TREES = { priest: ['Discipline', 'Holy', 'Shadow'], hunter: ['Survival'] };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pats = RETIRED_NAMES.map((n) => [n, new RegExp(n.includes(' ') ? `\\b${esc(n)}\\b` : `^${esc(n)}$`)]);
  const check = (what, name) => { const hit = pats.find(([, re]) => re.test(String(name).replace(/!$/, ''))); if (hit) err(`${what} "${name}" uses the retired name ${hit[0]}`); };
  for (const c of CLASS_ORDER) {
    const names = new Set();
    for (const tr of G.TALENTS[c]) {
      check(`${c} tree`, tr.name);
      if ((RETIRED_TREES[c] || []).includes(tr.name)) err(`${c} tree ${tr.id} uses the retired name ${tr.name}`);
      for (const t of tr.talents) { check(`talent ${t.id}`, t.name); if (names.has(t.name)) err(`${c}: two talents are named ${t.name}`); names.add(t.name); }
    }
  }
  for (const id in G.ABIL) check(`ability ${id}`, G.ABIL[id].name);
  for (const dir of ['js/data', 'js/core']) for (const f of fs.readdirSync(new URL(`../${dir}`, import.meta.url))) {
    const src = fs.readFileSync(new URL(`../${dir}/${f}`, import.meta.url), 'utf8');
    for (const m of src.matchAll(/addAura\([^{]*\{ id: '[^']+', name: (['"])(.+?)\1/g)) check(`aura in ${dir}/${f}`, m[2]);
    for (const m of src.matchAll(/ftext\([^,]+, (['"])(.+?)\1/g)) check(`floating text in ${dir}/${f}`, m[2]);
  }
  for (const [r, race] of Object.entries(RACES)) {
    for (const m of race.perk.matchAll(/(?:^|\. )([^.:]+):/g)) check(`${r} racial`, m[1]);
    for (const [n, re] of pats) if (n.includes(' ') && re.test(race.perk)) err(`${r} racial text uses the retired name ${n}`);
  }
  for (const rl of G.RELIC_LIST) check(`relic of ${rl[0]}`, rl[2]);
  for (const [id, m] of Object.entries(MOBS)) for (const a of m.ab || []) if (a.name) check(`${id} ability`, a.name);
  for (const [id, q] of Object.entries(QUESTS)) { check(`quest ${id}`, q.name); for (const o of q.obj || []) if (o.item) check(`quest item of ${id}`, o.item); if (/\bLegion\b/.test([q.name, q.text, q.done].join(' '))) err(`quest ${id} names the Legion; the foe is the Obsidian Host`); }
}
// a hero holds one capstone: with one learned, every other capstone is blocked (even with no
// points to spend, so the tree greys it out), and a saved build holding two is given back
for (const c of CLASS_ORDER) {
  const p = { kind: 'player', cls: c, level: G.LEVEL_CAP, talents: {}, equip: {}, auras: [] };
  const [a, b] = G.TALENTS[c];
  const toCap = (tr) => { // the cheapest way to the capstone: 13 points in rows 0-2 (one of the row 2 pair), then the capstone
    for (const t of tr.talents.filter((x) => x.row < 3).sort((x, y) => x.row - y.row)) while ((p.talents[t.id] || 0) < t.max && !G.pickHeld(p, t) && G.treeSpent(p, tr.id) < G.TALENT_REQ[3]) p.talents[t.id] = (p.talents[t.id] || 0) + 1;
    return tr.talents.find((t) => t.cap);
  };
  const capA = toCap(a), capB = toCap(b);
  if (G.talentBlock(p, capA.id) || G.talentBlock(p, capB.id)) err(`${c}: a capstone is blocked before any is learned: ${G.talentBlock(p, capA.id) || G.talentBlock(p, capB.id)}`);
  p.talents[capA.id] = 1;
  const blk = G.talentBlock(p, capB.id);
  if (!/^One capstone per hero: /.test(blk || '')) err(`${c}: ${capB.name} should be blocked by ${capA.name}, got ${blk}`);
  if (G.talentBlock(p, capA.id) !== 'Fully learned') err(`${c}: the learned capstone reads ${G.talentBlock(p, capA.id)}`);
  p.level = G.talentSpent(p) + 1;
  if (!/^One capstone per hero: /.test(G.talentBlock(p, capB.id) || '')) err(`${c}: with no points left the second capstone should still read as blocked`);
  p.level = G.LEVEL_CAP;
  if (!G.talentsValid(p)) err(`${c}: a build with one capstone reads as invalid`);
  p.talents[capB.id] = 1;
  if (G.talentSpent(p) > G.talentPoints(p)) err(`${c}: two capstones should fit in ${G.talentPoints(p)} points`);
  if (G.talentsValid(p)) err(`${c}: a build with two capstones reads as valid`);
  G.applyTalents(p);
  if (G.talentSpent(p) || p.talentResetWhy !== 'a hero can hold only one capstone') err(`${c}: a two-capstone build was not given back (${G.talentSpent(p)} spent, ${p.talentResetWhy})`);
}
// row 2 is a choice: with one of the pair learned the other is blocked (greyed out even with no
// points left), the capstone opens on rows 0-1 and one of the pair, and a saved build holding
// both is given back once
for (const c of CLASS_ORDER) for (const tr of G.TALENTS[c]) {
  const pair = tr.talents.filter((t) => t.row === 2);
  if (pair.length !== 2 || pair.some((t) => t.pick !== tr.id + ':2') || tr.talents.some((t) => t.pick && t.row !== 2)) { err(`${c}/${tr.id}: row 2 should be one pair to choose from`); continue; }
  const p = { kind: 'player', cls: c, level: G.LEVEL_CAP, talents: {}, equip: {}, auras: [] };
  for (const t of tr.talents.filter((x) => x.row < 2)) p.talents[t.id] = t.max;
  if (G.talentBlock(p, pair[0].id) || G.talentBlock(p, pair[1].id)) err(`${c}/${tr.id}: the row 2 pair is blocked before either is learned`);
  p.talents[pair[0].id] = 1;
  if (G.talentBlock(p, pair[0].id)) err(`${c}/${tr.id}: a second rank of ${pair[0].name} is blocked: ${G.talentBlock(p, pair[0].id)}`);
  const blk = G.talentBlock(p, pair[1].id);
  if (blk !== `Choose one: ${pair[0].name} is learned (Reset to switch)`) err(`${c}/${tr.id}: ${pair[1].name} should be blocked by ${pair[0].name}, got ${blk}`);
  p.level = G.talentSpent(p) + 1;
  if (!/^Choose one: /.test(G.talentBlock(p, pair[1].id) || '')) err(`${c}/${tr.id}: with no points left the other of the pair should still read as blocked`);
  p.level = G.LEVEL_CAP;
  p.talents[pair[0].id] = pair[0].max;
  const cap = tr.talents.find((t) => t.cap);
  if (G.talentBlock(p, cap.id)) err(`${c}/${tr.id}: rows 0-1 and one of the pair should open the capstone: ${G.talentBlock(p, cap.id)}`);
  if (!G.talentsValid(p)) err(`${c}/${tr.id}: a build with one of the pair reads as invalid`);
  p.talents[pair[1].id] = 1;
  if (G.talentsValid(p) || G.talentsInvalidWhy(p) !== 'the trees changed') err(`${c}/${tr.id}: a build with both of the pair reads as valid`);
  G.applyTalents(p);
  if (G.talentSpent(p) || p.talentResetWhy !== 'the trees changed') err(`${c}/${tr.id}: a build with both of the pair was not given back`);
}
// the talent window says when an ability a talent works through is off the skill wheel
// (talentTargets): every ability a description names is one, unless the talent casts it free
{
  const FREE_CAST = { d_eclipse: ['d_moon'], d_moonm: ['d_moon'] };
  for (const c of CLASS_ORDER) for (const tr of G.TALENTS[c]) for (const t of tr.talents) {
    const tg = G.talentTargets(t), d = t.desc(t.max);
    for (const ab of CLASSES[c].abilities) if (d.includes(ab.name) && !tg.includes(ab.id) && !(FREE_CAST[t.id] || []).includes(ab.id)) err(`${t.id}: names ${ab.name}, but no fx key or abs entry points at ${ab.id}`);
    for (const id of t.abs || []) if (!G.ABIL[id] || G.ABIL[id].cls !== c) err(`${t.id}: abs lists ${id}, not a ${c} ability`);
  }
  const p = { kind: 'player', cls: 'shaman', level: 20, talents: { s_overload: 1 }, ranks: { s_bolt: 3, s_fork: 1 }, slots: ['s_bolt', null, null, null], equip: {}, auras: [] };
  const ov = G.TALENT_BY_ID.s_overload;
  if (G.talentOffWheel(p, ov).join() !== 's_fork' || G.talentIdle(p, ov)) err('Echoing Thunder with Lightning Bolt on the wheel: only Skyfall Chain is off it, and the talent is not idle');
  p.slots = [null, null, null, null];
  if (G.talentOffWheel(p, ov).join() !== 's_bolt,s_fork' || !G.talentIdle(p, ov)) err('Echoing Thunder with neither spell on the wheel should read as idle');
  delete p.ranks.s_fork; p.slots = ['s_bolt', null, null, null];
  if (G.talentOffWheel(p, ov).length || G.talentIdle(p, ov)) err('a spell the hero has not learned is not reported as off the wheel');
  p.talents = {}; if (G.talentIdle(p, ov)) err('an unlearned talent is never idle');
}
// a talent only improves an ability the hero already has when its row opens (one level of
// grace; the first row may look ahead to level 5): no point is spent on a far-off skill
for (const c of CLASS_ORDER) for (const tr of G.TALENTS[c] || []) for (const t of tr.talents) for (const k in t.fx || {}) {
  const m = k.match(/^[a-z]+_(.+)$/), a = m && G.ABIL[m[1]];
  if (a && !a.talent && a.lvl > Math.max(5, G.TALENT_REQ[t.row] + 3)) err(`${c}/${tr.id}: ${t.id} (row ${t.row}) improves ${a.name}, learned only at level ${a.lvl}`);
}
// talents: 3 trees x 20 points per class (18 to learn, one of the row 2 pair), every
// description renders, every ability-specific effect names a real ability, and each plan
// spends 29 points on exactly one capstone, one of each pair, and all of them can be spent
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
    // the rows below a row must hold enough points to open it, counting one talent of a pair
    const learnable = (row) => { const seen = new Set(); let n = 0; for (const t of tr.talents.filter((x) => x.row < row)) { if (t.pick && seen.has(t.pick)) continue; if (t.pick) seen.add(t.pick); n += t.pick ? Math.min(...tr.talents.filter((x) => x.pick === t.pick).map((x) => x.max)) : t.max; } return n; };
    for (let row = 1; row <= last; row++) if (learnable(row) < G.TALENT_REQ[row]) err(`${c}/${tr.id}: row ${row} can never open (${learnable(row)} of ${G.TALENT_REQ[row]})`);
    if (learnable(last + 1) !== 18) err(`${c}/${tr.id}: a full tree takes ${learnable(last + 1)} points, expected 18`);
    for (const t of tr.talents) {
      for (let r = 1; r <= t.max; r++) { const d = t.desc(r); if (typeof d !== 'string' || /undefined|NaN/.test(d)) err(`${t.id}: bad description at rank ${r}`); }
      for (const k in t.fx) { const m = k.match(/^(?:dmg|cd|cast|cost|dur|crit)_(.+)$/); if (m && !SCHOOLS.includes(m[1]) && !G.ABIL[m[1]]) err(`${t.id}: ${k} names no ability`); }
    }
  }
  for (let i = 0; i < 3; i++) {
    const plan = G.talentPlan(c, i);
    if (plan.length !== 29) err(`${c}: plan ${i} spends ${plan.length} points`);
    if (plan.filter((id) => G.TALENT_BY_ID[id].cap).length !== 1) err(`${c}: plan ${i} must take one capstone`);
    const picks = new Map(); for (const id of plan) { const t = G.TALENT_BY_ID[id]; if (t.pick && picks.has(t.pick) && picks.get(t.pick) !== id) err(`${c}: plan ${i} takes both ${G.TALENT_BY_ID[picks.get(t.pick)].name} and ${t.name}`); if (t.pick) picks.set(t.pick, id); }
    // a level 30 hero spends every point along it, the whole main tree included
    const h = { kind: 'player', cls: c, level: G.LEVEL_CAP, talents: {}, equip: {}, auras: [], slots: [null, null, null, null] };
    G.autoTalents(h, i);
    if (G.talentsUnspent(h) || G.treePoints(h)[i] !== 18 || !G.talentsValid(h)) err(`${c}: plan ${i} leaves ${G.talentsUnspent(h)} points unspent (${G.treePoints(h)})`);
    // the tree button keeps the hero's own choice of a pair, and puts the spell it teaches on the wheel
    const tr = trees[i], pair = tr.talents.filter((t) => t.row === 2), k = { kind: 'player', cls: c, level: G.LEVEL_CAP, talents: {}, equip: {}, auras: [], slots: ['x', null, null, null] };
    for (const t of tr.talents.filter((x) => x.row < 2)) k.talents[t.id] = t.max;
    k.talents[pair[1].id] = 1;
    const n = G.fillTalentTree(k, i), spell = tr.talents.find((t) => t.spell);
    if (n !== G.talentPoints(k) - 12 || k.talents[pair[0].id] || k.talents[pair[1].id] !== pair[1].max || G.talentsUnspent(k) || !k.slots.includes(spell.spell)) err(`${c}: tree button ${i} spent ${n}, ${JSON.stringify(k.talents)}, wheel ${k.slots}`);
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

// two saved builds: an old save keeps its build as the first and gets an empty second; a change
// of build keeps each build's talents and wheel, drops from the wheel what the new build does not
// know, takes the old build's auras away and is refused in a fight; a stored build the trees no
// longer allow is given back when taken up
{
  const H = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  H.Input = { left: false, right: false, jumpPressed: false };
  H.Store.get = (k, f) => f; H.Store.set = () => true;
  const { Game } = H;
  Object.assign(Game, { mode: 'play', t: 100, units: [], projectiles: [], ground: [], timers: [], drops: [], fx: [], particles: [], texts: [], screen: { id: 'sim', zone: 'greywood' }, screenState: { sim: { dead: {}, gathered: {} } } });
  const ch = H.newCharacter('T', 'human', 'mage', '#fff', '#000');
  ch.level = 30; ch.ranks = { m_fire: 1, m_frost: 1, m_ring: 1, m_burst: 1, m_blink: 1 }; ch.slots = ['m_fire', 'm_frost', null, null];
  const fire = G.talentPlan('mage', 0).slice(0, 12); ch.talents = {}; for (const id of fire) ch.talents[id] = (ch.talents[id] || 0) + 1;
  const p = H.makePlayer(ch); Game.player = p;
  if (ch.talentSets.length !== 2 || ch.activeSet !== 0 || JSON.stringify(ch.talentSets[0].talents) !== JSON.stringify(ch.talents) || Object.keys(ch.talentSets[1].talents).length || ch.talentSets[1].slots !== null) err('an old save should keep its build as the first of two: ' + JSON.stringify(ch.talentSets));
  H.fillTalentTree(p, 0);
  const fireT = JSON.stringify(p.talents), fireW = p.slots.join();
  if (!p.slots.includes('m_phoenix')) err('the tree button should put Firebird on the wheel: ' + fireW);
  H.addAura(p, { id: 'pom', name: 'Stopped Clock', dur: 30, instant: '*' }, p);
  // the second build, never taken up, starts from the wheel the hero has, less the first build's spells
  if (H.swapTalentSet(p, 1) || ch.activeSet !== 1 || H.talentSpent(p) || p.slots.join() !== fireW.replace('m_phoenix', '') || p.auras.some((a) => a.id === 'pom')) err(`the empty build: ${H.talentSpent(p)} spent, wheel ${p.slots}, auras ${p.auras.map((a) => a.id)}`);
  H.fillTalentTree(p, 1);
  if (H.treePoints(p)[1] !== 18 || !p.slots.includes('m_glacial')) err('the second build fills its own tree: ' + H.treePoints(p) + ' ' + p.slots);
  const frostT = JSON.stringify(p.talents), frostW = p.slots.join();
  if (H.swapTalentSet(p, 0) || JSON.stringify(p.talents) !== fireT || p.slots.join() !== fireW) err(`back to the first build: ${JSON.stringify(p.talents)} wheel ${p.slots}`);
  p.combatT = Game.t;
  if (H.swapTalentSet(p, 1) !== 'Cannot change builds in combat' || ch.activeSet !== 0) err('a change of build in a fight should be refused');
  p.combatT = -99; p.cast = { ab: H.ABIL.m_fire, t: 0 };
  if (!/casting/.test(H.swapTalentSet(p, 1) || '')) err('a change of build while casting should be refused');
  p.cast = null;
  if (H.swapTalentSet(p, 1) || JSON.stringify(p.talents) !== frostT || p.slots.join() !== frostW) err('the second build comes back as it was left');
  Game.save();
  if (ch.activeSet !== 1 || JSON.stringify(ch.talents) !== frostT || JSON.stringify(ch.talentSets[0].talents) !== fireT) err('the save holds both builds and the active one');
  const pair = G.TALENTS.mage[0].talents.filter((t) => t.row === 2);
  ch.talentSets[0].talents = { [pair[0].id]: 2, [pair[1].id]: 1 };
  for (const t of G.TALENTS.mage[0].talents.filter((x) => x.row < 2)) ch.talentSets[0].talents[t.id] = t.max;
  H.swapTalentSet(p, 0);
  if (H.talentSpent(p) || !p.talentsWereReset || p.talentResetWhy !== 'the trees changed' || p.slots.includes('m_phoenix')) err('a stored build holding both of a pair should be given back: ' + JSON.stringify(p.talents));
}

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`data ok: ${Object.keys(SCREENS).length} screens, ${Object.keys(QUESTS).length} quests, ${Object.keys(NPCS).length} NPCs, ${Object.keys(MOBS).length} creature types`);
