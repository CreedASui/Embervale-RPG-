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
    // spell, tree and item names that are other games' word for word
    'Ironbark', 'Ironbark Form', 'Raise Skeleton', 'Call of Bones', 'Soul Siphon', 'Holy Bolt', 'Whirling Blades',
    'Thunderstrike', 'Shadow Fang', 'Shadowfang', 'Stormbite', 'Flask of the Titan', 'Flask of the Titans',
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
  // gear and crafted goods: suffixes ('of Starglow' is checked as 'Starglow'), legendaries, procs, brews, recipes
  for (const tb of [G.SUFFIX, G.SIDE_SUFFIX]) for (const [k, x] of Object.entries(tb)) check(`gear suffix ${k}`, x.n.replace(/^of (the )?/, ''));
  for (const [k, u] of Object.entries(G.UNIQUES)) check(`legendary ${k}`, u.name);
  for (const [k, x] of Object.entries(G.GEAR_PROCS)) check(`gear proc ${k}`, x.name);
  for (const tb of [G.ELIXIRS, G.POTIONS, G.FOODS]) for (const [k, x] of Object.entries(tb)) { check(`brew ${k}`, x.name); check(`brew ${k}`, x.name.replace(/^(Elixir|Flask|Potion) of (the )?/, '')); }
  for (const rc of G.RECIPES) check(`recipe ${rc.id}`, rc.name);
  for (const [id, m] of Object.entries(MOBS)) for (const a of m.ab || []) if (a.name) check(`${id} ability`, a.name);
  for (const [id, q] of Object.entries(QUESTS)) { check(`quest ${id}`, q.name); for (const o of q.obj || []) if (o.item) check(`quest item of ${id}`, o.item); if (/\bLegion\b/.test([q.name, q.text, q.done].join(' '))) err(`quest ${id} names the Legion; the foe is the Obsidian Host`); }
}
// a hook that works from a later level waits for it: the tree button puts that level's point in its row partner
{
  const k = { kind: 'player', cls: 'priest', level: 2, talents: {}, equip: {}, auras: [], slots: [null, null, null, null] };
  G.fillTalentTree(k, 1);
  if (k.talents.pr_spec || k.talents.pr_fury !== 1) err('at level 2 the Lightbearer button should skip Kindled Faith (Mend comes at 3): ' + JSON.stringify(k.talents));
  k.level = 3; G.fillTalentTree(k, 1);
  if (k.talents.pr_spec !== 1) err('at level 3 Kindled Faith should take the point: ' + JSON.stringify(k.talents));
  k.level = 30; G.fillTalentTree(k, 1);
  if (G.treePoints(k)[1] !== 18 || k.talents.pr_spec !== 3) err('the full Lightbearer build should not change: ' + JSON.stringify(k.talents));
  for (const c of CLASS_ORDER) for (const tr of G.TALENTS[c]) for (const t of tr.talents) if (t.from) {
    const late = G.talentTargets(t).filter((id) => G.ABIL[id].lvl >= t.from);
    if (!t.desc(1) || t.row > 1 || t.from > G.TALENT_REQ[t.row] + 4) err(`${t.id}: from ${t.from} does not fit row ${t.row}`);
    if (!late.length && t.id !== 's_conc') err(`${t.id}: from ${t.from} names no ability that arrives then`);
  }
}
// stored items whose names were retired take the new ones
{
  const its = [{ name: 'Runed Staff of Starfire' }, { name: 'Greater Elixir of Stoneskin' }, { name: 'Flask of the Titan (Grand)' }, { name: 'Robe of Insight' }];
  const ch = its.map((it) => G.migrateItemName(it));
  if (ch.join() !== 'true,true,true,false' || its.map((it) => it.name).join('|') !== 'Runed Staff of Starglow|Greater Elixir of Bedrock|Mountainheart Flask (Grand)|Robe of Insight') err('item names: ' + its.map((it) => it.name));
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
  if (blk !== `Choose one: ${pair[0].name} is learned (Switch trades it for this)`) err(`${c}/${tr.id}: ${pair[1].name} should be blocked by ${pair[0].name}, got ${blk}`);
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
  const FREE_CAST = { d_eclipse: ['d_moon'], d_moonm: ['d_moon'], h_instinct: ['h_trap'] };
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
    // the tree button keeps the hero's own choice of a pair, spends only in its own tree, and puts
    // the spell it teaches on the wheel; a full tree's button goes dark, and another tree takes the rest
    const tr = trees[i], pair = tr.talents.filter((t) => t.row === 2), k = { kind: 'player', cls: c, level: G.LEVEL_CAP, talents: {}, equip: {}, auras: [], slots: ['x', null, null, null] };
    for (const t of tr.talents.filter((x) => x.row < 2)) k.talents[t.id] = t.max;
    k.talents[pair[1].id] = 1;
    const n = G.fillTalentTree(k, i), spell = tr.talents.find((t) => t.spell);
    if (n !== 6 || k.talents[pair[0].id] || k.talents[pair[1].id] !== pair[1].max || G.talentsUnspent(k) !== 11 || G.treePoints(k)[i] !== 18 || !k.slots.includes(spell.spell)) err(`${c}: tree button ${i} spent ${n}, ${JSON.stringify(k.talents)}, wheel ${k.slots}`);
    if (G.treeCanTake(k, i) || !G.treeCanTake(k, (i + 1) % 3)) err(`${c}: after filling tree ${i} its button should go dark and the next stay lit`);
    const j = (i + 1) % 3, m = G.fillTalentTree(k, j);
    if (m !== 11 || G.talentsUnspent(k) || G.treePoints(k)[i] !== 18 || G.treePoints(k)[j] !== 11 || !G.talentsValid(k) || G.treeCanTake(k, j)) err(`${c}: tree button ${j} after ${i} spent ${m} (${G.treePoints(k)})`);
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

// the early hooks and the masteries change how a spell plays: each one does what its text says
{
  const H = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  H.Input = { left: false, right: false, jumpPressed: false };
  H.Store.get = (k, f) => f; H.Store.set = () => true;
  const { Game, ABIL } = H;
  const rnd = Math.random;
  Math.random = () => 0.99; // no natural crits, dodges or procs: what is left comes from the talents
  try {
    const hero = (cls, talents, level = 30, tree = null) => {
      Object.assign(Game, { mode: 'play', transition: null, t: 100, units: [], projectiles: [], ground: [], timers: [], drops: [], fx: [], particles: [], texts: [], plats: [], screen: { id: 'sim', zone: 'greywood' }, screenState: { sim: { dead: {}, gathered: {} } } });
      const ch = H.newCharacter('T', 'human', cls, '#fff', '#000');
      ch.level = level; delete ch.ranks; delete ch.slots; ch.talents = talents || {};
      const p = H.makePlayer(ch); Game.player = p;
      if (tree != null) H.autoTalents(p, tree);
      p.x = 200; p.facing = 1; p.res = p.st.maxRes;
      return p;
    };
    const mob = (x, id = 'meadow_boar') => { const m = H.makeMob(id, 30, x, null); m.st.maxHp = m.hp = 1e9; Game.units.push(m); return m; };
    const has = (u, id) => u.auras.find((a) => a.id === id);
    const ctx = (id, fn) => H.withAbCtx(id, fn);

    // an instant window (keep) is used before a charge, and a list of abilities matches
    {
      const p = hero('shaman', {});
      H.addAura(p, { id: 'static_up', name: 'Static Build-up', dur: 10, instant: 's_bolt', free: 1 }, p);
      H.addAura(p, { id: 'stormeye', name: 'Squall Line', dur: 4, instant: ['s_bolt', 's_fork'], keep: 1, free: 1 }, p);
      if ((H.instantAura(p, ABIL.s_bolt) || {}).id !== 'stormeye' || (H.instantAura(p, ABIL.s_fork) || {}).id !== 'stormeye' || H.instantAura(p, ABIL.s_jolt)) err('instantAura: a window should win over a charge, and match each ability it lists');
    }
    // the wheel's gold ring marks an ability's own instant proc, not Stopped Clock's any-spell charge
    {
      const p = hero('mage', {});
      H.addAura(p, { id: 'pom', name: 'Stopped Clock', dur: 600, instant: '*' }, p);
      if (H.instantProc(p, ABIL.m_fire) || !H.instantAura(p, ABIL.m_fire)) err('Stopped Clock should make Fireball instant without lighting the wheel');
      H.addAura(p, { id: 'kindle_up', name: 'X', dur: 10, instant: 'm_fire' }, p);
      if ((H.instantProc(p, ABIL.m_fire) || {}).id !== 'kindle_up' || H.instantProc(p, ABIL.m_frost)) err('a proc for one ability should light only that ability');
    }
    // Squall Line: Thunderhead lasts 4 sec and opens a window of instant, free bolts that is not spent by a cast
    {
      const p = hero('shaman', {}, 30, 0), m = mob(400);
      p.target = m;
      if (!p.T.ss_headm || !p.T.staticN) err('the Thunderhead plan should hold Squall Line and Static Build-up');
      H.executeAbility(p, ABIL.s_thunderhead, m);
      const eye = has(p, 'stormeye');
      if (!eye || !eye.keep || !eye.free || Game.ground.length !== 1 || Game.ground[0].dur !== 4) err('Squall Line: Thunderhead should last 4 sec and open the window');
      p.res = 0; p.gcd = 0;
      H.useAbility(p, ABIL.s_bolt);
      if (p.cast || p.res !== 0 || !has(p, 'stormeye') || Game.projectiles.length !== 1) err('Squall Line: a Lightning Bolt in the window should go off at once, free, and leave the window open');
      ctx('s_jolt', () => H.dealDamage(p, m, 10, 'nature', {}));
      if (p.staticN) err('Static Build-up should not charge while Squall Line makes bolts instant');
    }
    // Static Build-up: every 3 Nature hits that are not bolts (at 3 ranks) make the next bolt instant and free
    {
      const p = hero('shaman', { s_conc: 3 }, 10), m = mob(400);
      p.target = m;
      ctx('s_bolt', () => H.dealDamage(p, m, 10, 'nature', {}));
      ctx('s_jolt', () => H.dealDamage(p, m, 10, 'nature', { dot: true }));
      if (p.staticN) err('Static Build-up: a bolt or a damage over time tick should not charge');
      for (let i = 0; i < 3; i++) ctx('s_jolt', () => H.dealDamage(p, m, 10, 'nature', {}));
      const up = has(p, 'static_up');
      if (!up || up.instant !== 's_bolt' || !up.free || p.staticN) err('Static Build-up: three Nature hits should ready an instant, free bolt');
      ctx('s_jolt', () => H.dealDamage(p, m, 10, 'nature', {}));
      if (p.staticN) err('Static Build-up: no charge should build while one waits');
      p.res = 0; p.gcd = 0;
      H.useAbility(p, ABIL.s_bolt);
      if (p.cast || p.res !== 0 || has(p, 'static_up')) err('Static Build-up: the bolt should go off at once and free, spending the charge');
      p.staticN = 2; H.applyTalents(p);
      if (p.staticN) err('a change of talents should start the count over');
    }
    // Kindled Faith: every second Hallowed Bolt that lands (at 3 ranks) makes the next Mend instant; its nova does not count
    {
      const p = hero('priest', { pr_spec: 3 }, 10), m = mob(400);
      ctx('pr_bolt', () => H.dealDamage(p, m, 10, 'holy', {}));
      ctx('pr_bolt', () => H.dealDamage(p, m, 10, 'holy', { nova: true }));
      if (has(p, 'kindle_up')) err('Kindled Faith: one bolt and a nova should not be enough');
      ctx('pr_bolt', () => H.dealDamage(p, m, 10, 'holy', {}));
      if ((has(p, 'kindle_up') || {}).instant !== 'pr_mend' || H.instantAura(p, ABIL.pr_mend) !== has(p, 'kindle_up')) err('Kindled Faith: the second bolt should make the next Mend instant');
    }
    // Dawn's Answer: a Mending Dawn makes the next Sunbrand Strike hit 60% harder (3 ranks), and that strike spends it
    {
      const p = hero('paladin', { p_intel: 3 }, 10), m = mob(240);
      const mult = () => ctx('p_strike', () => H.talentDamageMult(p, p, m, 'holy', {}));
      const before = mult();
      ctx('p_heal', () => ABIL.p_heal.run(p));
      if (!has(p, 'dawnans') || Math.abs(mult() - before - 0.6) > 1e-9) err(`Dawn's Answer: after a heal Sunbrand Strike should deal 60% more (${before} -> ${mult()})`);
      ctx('p_strike', () => ABIL.p_strike.run(p, m));
      if (has(p, 'dawnans')) err("Dawn's Answer: Sunbrand Strike should spend it");
    }
    // Steady Draw: an auto shot that lands takes 0.9 sec (3 ranks) off Quick Shot's cooldown
    {
      const p = hero('hunter', { h_lethal: 3 }, 10), m = mob(400);
      p.cds.h_quick = 5;
      H.dealDamage(p, m, 10, 'physical', { auto: true });
      H.dealDamage(p, m, 10, 'physical', {});
      if (Math.abs(p.cds.h_quick - 4.1) > 1e-9) err('Steady Draw: one auto shot should take 0.9 sec off Quick Shot, got ' + p.cds.h_quick);
    }
    // Marrow Splinters: a Bone Lance hurts every enemy in a line behind its target, within 300 px, and no other
    {
      const p = hero('warlock', { wl_bane: 3 }, 10);
      const front = mob(300), tgt = mob(400), b1 = mob(550), b2 = mob(650), far = mob(750);
      ctx('wl_bolt', () => H.dealDamage(p, tgt, 100, 'shadow', {}));
      const lost = (u) => 1e9 - u.hp;
      if (!(lost(b1) > 0 && lost(b2) > 0) || lost(front) || lost(far)) err(`Marrow Splinters: hit ${[front, b1, b2, far].map(lost)}`);
      if (lost(b1) >= lost(tgt)) err('Marrow Splinters: a splinter should deal a share of the bolt, not more');
    }
    // Pinned Prey: Pinning Shuriken marks its target; the next Gouging Strike on it is a critical hit, and spends the mark
    {
      const p = hero('rogue', { r_elus: 3, r_opp: 2, r_knee: 3 }, 10), m = mob(240);
      if (!p.T.pinned) err('Pinned Prey should be learnable with five points in Shadow');
      p.cp = 1;
      ctx('r_knee', () => ABIL.r_knee.run(p, m));
      ctx('r_knee', () => Game.projectiles.pop().onHit(m));
      if ((has(m, 'pinned') || {}).src !== p) err('Pinned Prey: the shuriken should mark its target');
      const crits = [], deal = H.dealDamage;
      H.dealDamage = (src, tgt, amt, school, o) => { if (src === p) crits.push(!!o.crit); return deal(src, tgt, amt, school, o); };
      ctx('r_gouge', () => ABIL.r_gouge.run(p, m));
      ctx('r_gouge', () => ABIL.r_gouge.run(p, m));
      H.dealDamage = deal;
      if (crits.join() !== 'true,false' || has(m, 'pinned')) err('Pinned Prey: the first Gouging Strike should crit and spend the mark, got ' + crits);
    }
    // Hunter's Instinct: a Bola Shot that lands throws a Blazing Snare under its target, once every 10 sec
    {
      const p = hero('hunter', {}, 30, 2), m = mob(400);
      if (!p.T.snareBola) err("the Wildstalker plan should hold Hunter's Instinct");
      const snares = () => Game.ground.filter((g) => g.ab === 'h_trap').length;
      ctx('h_hobble', () => H.spellDamage(p, m, 10, 'physical'));
      ctx('h_hobble', () => H.spellDamage(p, m, 10, 'physical'));
      if (snares() !== 1 || !has(m, 'root')) err("Hunter's Instinct: one Blazing Snare per 10 sec, got " + snares());
      Game.t += 10.1;
      ctx('h_hobble', () => H.spellDamage(p, m, 10, 'physical'));
      if (snares() !== 2) err("Hunter's Instinct: a second snare after 10 sec");
    }
    // Seething: 12% faster attacks (3 ranks) while Rage is at 60 or more
    {
      const p = hero('warrior', { w_fury: 3 }, 10);
      p.res = 70; H.updatePlayer(p, 0.02);
      if (!has(p, 'seethe') || Math.abs(H.aMod(p, 'haste') - 1.12) > 1e-9) err('Seething: at 70 Rage attacks should be 12% faster');
      p.res = 40; H.updatePlayer(p, 0.02);
      if (has(p, 'seethe')) err('Seething: below 60 Rage it should fade');
      p.res = 80; H.updatePlayer(p, 0.02); H.resetTalents(p); H.updatePlayer(p, 0.02);
      if (has(p, 'seethe')) err('Seething: a reset should take it away');
    }
    // a reworked talent counts steps, so gear no longer raises it: an old roll goes inert
    {
      const p = hero('warrior', { w_fury: 3 }, 10);
      p.equip.ring = { slot: 'ring', fx: { tl_w_fury: 1 } };
      H.applyTalents(p);
      if (H.talentBonus(p, 'w_fury') || Math.abs(p.T.seethe - 0.12) > 1e-9) err('noGear: old gear should not raise Seething');
      for (const c of CLASS_ORDER) for (const id of H.gearTalents(c)) if (G.TALENT_BY_ID[id].noGear) err(`noGear: gear still rolls ${id}`);
      if (!/no longer raises/.test(H.gearFxLines({ tl_w_fury: 1 })[0] || '')) err('noGear: an old roll should say it is inert');
    }
    // Frozen Core: Icefall Spike on a target already held freezes the enemies near it for 2 sec, and only then
    {
      const p = hero('mage', {}, 30, 1);
      const t1 = mob(400), n1 = mob(460);
      ctx('m_glacial', () => ABIL.m_glacial.run(p, t1));
      if (has(n1, 'root')) err('Frozen Core: a free target should not freeze its neighbours');
      ctx('m_glacial', () => ABIL.m_glacial.run(p, t1));
      if (!has(n1, 'root') || Math.abs(has(n1, 'root').dur - 2) > 1e-9 || !has(n1, 'root').frozen) err('Frozen Core: a held target should freeze its neighbours for 2 sec');
    }
    // Frozen Core never cuts short a hold: after Ice Ring the spike keeps every root for the time it
    // has left, and freezes it solid (damage no longer breaks it)
    {
      const p = hero('mage', {}, 30, 1);
      const t = mob(260), n1 = mob(300), n2 = mob(170);
      ctx('m_ring', () => ABIL.m_ring.run(p));
      const full = has(n1, 'root').dur;
      if (!(full > 5) || !has(n1, 'root').breakDmg) err('Frozen Core test: Ice Ring with Deep Chill should root for more than 5 sec, breakable, got ' + full);
      for (const u of [t, n1, n2]) has(u, 'root').dur -= 2; // the 2 sec cast of the spike
      ctx('m_glacial', () => ABIL.m_glacial.run(p, t));
      for (const u of [t, n1, n2]) { const a = has(u, 'root'); if (!a || a.dur < full - 2 - 1e-9 || a.breakDmg) err(`Frozen Core: Ice Ring then the spike should keep a solid hold of ${full - 2} sec, got ${a && a.dur} (break ${a && a.breakDmg})`); }
    }
    // Orbit: the orb leaves a rift that draws enemies in 1.5 sec later and bursts again for half the damage
    {
      const p = hero('mage', {}, 30, 2), t = mob(400), near = mob(520), boss = mob(300, 'gnawbone'), far = mob(700);
      if (!p.T.m_orbm) err('the Arcanist plan should hold Orbit');
      ctx('m_orb', () => ABIL.m_orb.run(p, t));
      const hp0 = t.hp;
      ctx('m_orb', () => Game.projectiles.pop().onHit(t));
      const first = hp0 - t.hp, tm = Game.timers.pop();
      if (!(first > 0) || !tm || Math.abs(tm.at - Game.t - 1.5) > 1e-9) err('Orbit: the orb should burst and leave a rift for 1.5 sec');
      const hp1 = t.hp;
      H.withAbCtx(tm.ab, tm.fn);
      if (near.x !== 460 || boss.x !== 300 || far.x !== 700) err(`Orbit: the rift should draw near enemies in and leave bosses and far ones (${near.x}, ${boss.x}, ${far.x})`);
      if (Math.abs((hp1 - t.hp) / first - 0.5) > 0.05) err(`Orbit: the second burst should do half the damage (${first}, ${hp1 - t.hp})`);
    }
    // Wildfire Trap: the snare roots whoever walks into the fire later, once each
    {
      const p = hero('hunter', {}, 30, 2), m = mob(400);
      if (!p.T.h_trapm) err('the Wildstalker plan should hold Wildfire Trap');
      ctx('h_trap', () => ABIL.h_trap.run(p, m));
      const g = Game.ground[0];
      if (!has(m, 'root') || !g || g.dur !== 8) err('Wildfire Trap: the snare should root its target and burn for 8 sec');
      H.removeAura(m, 'root');
      const late = mob(430);
      ctx('h_trap', () => { g.fn(m); g.fn(late); });
      if (has(m, 'root') || !has(late, 'root')) err('Wildfire Trap: a newcomer should be rooted, the first catch not again');
      H.removeAura(late, 'root'); ctx('h_trap', () => g.fn(late));
      if (has(late, 'root')) err('Wildfire Trap: each enemy is caught once');
    }
    // Hearth Flame: Fire damage heals the mage
    {
      const p = hero('mage', { m_impfire: 3, m_power: 3, m_mass: 3, m_impact: 2, m_kindle: 2 }), m = mob(300);
      p.hp = 100;
      ctx('m_fire', () => H.dealDamage(p, m, 1000, 'fire', {}));
      if (p.hp <= 100 || !p.T.leech_fire) err('Hearth Flame: Fire damage should heal the mage');
    }
    // an old build given back on load takes its talent spell off the wheel, and refilling the tree
    // puts the spell back once
    {
      Object.assign(Game, { units: [], ground: [], timers: [], projectiles: [] });
      const ch = H.newCharacter('T', 'human', 'rogue', '#fff', '#000');
      ch.level = 30;
      const tr = G.TALENTS.rogue[2];
      ch.talents = {};
      for (const t of tr.talents) ch.talents[t.id] = t.max; // the old way: both of the row 2 pair, the spell and the mastery
      ch.slots = ['r_gouge', 'r_fang', null, null];
      const p = H.makePlayer(ch);
      if (!p.talentsWereReset || H.talentSpent(p) || p.slots.includes('r_fang')) err(`an old build should be given back with its spell off the wheel: ${p.slots}`);
      H.fillTalentTree(p, 2);
      H.grantTalentSpell(p, 'r_fang');
      if (p.slots.filter((x) => x === 'r_fang').length !== 1) err('refilling the tree should put the spell on the wheel once: ' + p.slots);
    }
    // Switch trades the learned half of a pair for the other in place, out of combat only
    {
      const p = hero('warrior', {}, 30, 0), pair = G.TALENTS.warrior[0].talents.filter((t) => t.row === 2);
      const r = p.talents[pair[0].id], spent = H.talentSpent(p);
      p.combatT = Game.t;
      if (H.switchPick(p, pair[1].id) !== 'Cannot change talents in combat') err('Switch should be refused in combat');
      p.combatT = -99;
      const e = H.switchPick(p, pair[1].id);
      if (e || p.talents[pair[0].id] || p.talents[pair[1].id] !== r || H.talentSpent(p) !== spent || !H.talentsValid(p) || !p.T.w_arcm) err(`Switch: ${e}, ${JSON.stringify(p.talents)}`);
      if (H.switchPick(p, pair[1].id) !== 'Nothing to switch') err('Switch on the learned half should do nothing');
    }
    // Thousand Cuts: a Hundred Cuts strike that crits awards a combo point
    {
      const p = hero('rogue', {}, 30, 1), m = mob(240);
      p.cp = 0;
      ctx('r_cuts', () => H.dealDamage(p, m, 10, 'physical', { melee: true }));
      ctx('r_cuts', () => H.dealDamage(p, m, 10, 'physical', { melee: true, crit: true }));
      ctx('r_gouge', () => H.dealDamage(p, m, 10, 'physical', { melee: true, crit: true }));
      if (p.cp !== 1) err('Thousand Cuts: only the critical Hundred Cuts strike should award a point, got ' + p.cp);
    }
    // Gale Mastery: the gale throws back what it hits (bosses stand) and carries the hunter back,
    // never past the lip of its ledge, and not at all from a rope
    {
      const p = hero('hunter', {}, 30, 1);
      p.x = 300;
      const m = mob(500), boss = mob(540, 'gnawbone');
      ctx('h_gale', () => ABIL.h_gale.run(p, m));
      if (p.x !== 220) err('Gale Mastery: the hunter should step 80 px back, at ' + p.x);
      ctx('h_gale', () => Game.projectiles.pop().onHit(m));
      if (m.x !== 560 || boss.x !== 540) err(`Gale Mastery: the creature should be thrown 60 px and the boss stand (${m.x}, ${boss.x})`);
      Game.plats = [{ x1: 100, x2: 600, y: 300 }];
      p.x = 130; p.y = p.gy = 300; p.air = false; Game.projectiles = [];
      ctx('h_gale', () => ABIL.h_gale.run(p, m));
      if (p.x !== 112) err('Gale Mastery: the hunter should stop at the lip of its ledge, at ' + p.x);
      p.x = 105; ctx('h_gale', () => ABIL.h_gale.run(p, m));
      if (p.x !== 105) err('Gale Mastery: a hunter already at the lip should not be pushed back in or off, at ' + p.x);
      p.climb = { x: 300 }; p.x = 300; ctx('h_gale', () => ABIL.h_gale.run(p, m));
      if (p.x !== 300) err('Gale Mastery: a hunter on a rope should stay on it');
    }
    // Midday Verdict: the enemies near the target are dragged to its side and stunned, bosses stand fast
    {
      const p = hero('paladin', {}, 30, 2);
      const t = mob(400), near = mob(520), far = mob(640), boss = mob(330, 'gnawbone');
      ctx('p_noon', () => ABIL.p_noon.run(p, t));
      if (near.x !== 420 || !has(near, 'stun') || far.x !== 640 || has(far, 'stun') || boss.x !== 330) err(`Midday Verdict: near ${near.x}, far ${far.x}, boss ${boss.x}`);
    }
    // Locust Queen: when a host dies its swarm leaps to the two nearest enemies that carry none, at full strength
    {
      const p = hero('warlock', {}, 30, 0);
      const host = mob(400), a = mob(430), b = mob(470), c = mob(500), d = mob(800);
      H.addAura(host, H.makeSwarmAura(p), p);
      H.addAura(a, H.makeSwarmAura(p), p);
      has(a, 'swarm').dur = 2;
      H.killUnit(host, p);
      const sw = [a, b, c, d].map((u) => (has(u, 'swarm') ? Math.round(has(u, 'swarm').dur) : 0));
      if (sw.join() !== '2,9,9,0' || has(b, 'swarm').ab !== 'wl_swarm') err('Locust Queen: the swarm should leap to the two nearest bare enemies, got ' + sw);
    }
  } finally { Math.random = rnd; }
}

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`data ok: ${Object.keys(SCREENS).length} screens, ${Object.keys(QUESTS).length} quests, ${Object.keys(NPCS).length} NPCs, ${Object.keys(MOBS).length} creature types`);
