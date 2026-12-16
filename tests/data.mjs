// Data integrity: every quest, NPC, creature, door and screen link must point
// at something that exists, and every quest must be completable in the world.
// Run: node tests/data.mjs
import fs from 'node:fs';
import { loadGame, SEED_DATE } from '../tools/load.mjs';
import { SPEC } from '../tools/spec.mjs';
// An ability pressed and gone off at once: its skill move's wind-up skipped (js/data/moves.js)
function press(G, p, ab) { G.useAbility(p, ab); if (p.act && !p.act.fired) G.fireAct(p, p.act); }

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
    'Thunderstrike', 'Shadow Fang', 'Shadowfang', 'Stormbite', 'Flask of the Titan', 'Flask of the Titans', 'Wildstalker',
    // creature moves that are other games' word for word (and the old unnamed defaults)
    'Charge', 'Bash', 'Slam', 'Shield Bash', 'Pummel', 'Cleave', 'Pounce', 'Stormstrike', 'Storm strike', 'Release Spirit',
    // Chronicle deeds, titles and auras that are other games' (Rift Lords, Bloodmoon, The Riftbreaker)
    'Rift Lord', 'Riftlord', 'Bloodmoon', 'Riftbreaker',
    'Warbringer', 'Loremaster', 'Kingslayer', 'Undaunted',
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
  // what the hero reads of a creature's moves (cast bar, plate, stun, hurt log, death recap): a boss's phase
  // moves and the rain a wave brings, the affixes, the hurt-log names of hazards, and the word a move
  // without a name of its own falls back on (`a.name || 'Rush'`)
  for (const [id, m] of Object.entries(MOBS)) for (const ph of m.phases || []) for (const a of ph.add || []) { check(`${id} phase move`, a.name); if (a.rain) check(`${id} phase rain`, a.rain.name); }
  for (const [k, x] of Object.entries(G.AFFIXES)) check(`affix ${k}`, x.name);
  for (const dir of ['js/data', 'js/core']) for (const f of fs.readdirSync(new URL(`../${dir}`, import.meta.url))) {
    const src = fs.readFileSync(new URL(`../${dir}/${f}`, import.meta.url), 'utf8');
    for (const m of src.matchAll(/\bname \|\| (['"])(.+?)\1/g)) check(`fallback name in ${dir}/${f}`, m[2]);
    for (const m of src.matchAll(/\bwhat: (['"])(.+?)\1/g)) check(`hurt-log name in ${dir}/${f}`, m[2]);
  }
  { const ui = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8'); for (const m of ui.matchAll(/<button[^>]*>([^<$]+)<\/button>/g)) check('button in js/ui.js', m[1].trim()); }
  // a creature's move, phase move or affix never shares its name with a hero's spell or talent:
  // the hurt log and the death recap would name the hero's own spell as what struck it
  {
    const hero = new Map();
    for (const id in G.ABIL) hero.set(G.ABIL[id].name, `ability ${id}`);
    for (const c of CLASS_ORDER) for (const tr of G.TALENTS[c]) { hero.set(tr.name, `${c} tree ${tr.id}`); for (const t of tr.talents) hero.set(t.name, `talent ${t.id}`); }
    const clash = (what, name) => { if (name && hero.has(name)) err(`${what} "${name}" is also the hero's ${hero.get(name)}`); };
    for (const [id, m] of Object.entries(MOBS)) {
      for (const a of m.ab || []) clash(`${id} ability`, a.name);
      for (const ph of m.phases || []) for (const a of ph.add || []) { clash(`${id} phase move`, a.name); if (a.rain) clash(`${id} phase rain`, a.rain.name); }
    }
    for (const [k, x] of Object.entries(G.AFFIXES)) clash(`affix ${k}`, x.name);
  }
  // the Chronicle: its deeds, the titles they and its points award ('of the Nine Paths' is checked as
  // 'Nine Paths'), and its auras ('Ember Aura' as 'Ember')
  const bare = (t) => t.replace(/^(of )?(the )?/i, '');
  for (const a of G.ACHS) { check(`deed ${a.id}`, a.name); check(`deed ${a.id}`, bare(a.name)); if (a.title) check(`title of deed ${a.id}`, bare(a.title)); }
  for (const m of G.CHRON_MILESTONES) if (m.title) check(`Chronicle title ${m.id}`, bare(m.title));
  for (const [k, n] of Object.entries(G.AURAS)) check(`aura ${k}`, n.replace(/ Aura$/, ''));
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
// a hero holds one key passive: with one learned, every other is blocked (even with no points
// to spend, so the tree greys it out), and a saved build holding two is given back
for (const c of CLASS_ORDER) {
  const p = { kind: 'player', cls: c, level: G.LEVEL_CAP, talents: {}, equip: {}, auras: [], slots: [null, null, null, null] };
  G.autoTalents(p, 0);
  const keys = G.SKILL_NODES[c].filter((t) => t.kind === 'key'), capA = keys.find((t) => p.talents[t.id]), capB = keys.find((t) => t !== capA);
  if (keys.length !== 3 || !capA) { err(`${c}: expected three key passives, one of them in the first build`); continue; }
  const blk = G.talentBlock(p, capB.id);
  if (!/^One key passive per hero: /.test(blk || '')) err(`${c}: ${capB.name} should be blocked by ${capA.name}, got ${blk}`);
  if (G.talentBlock(p, capA.id) !== 'Fully learned') err(`${c}: the learned key passive reads ${G.talentBlock(p, capA.id)}`);
  if (!G.talentsValid(p)) err(`${c}: a build with one key passive reads as invalid: ${G.talentsInvalidWhy(p)}`);
  const spare = G.SKILL_NODES[c].find((t) => t.kind === 'passive' && t.tier === 0 && p.talents[t.id] > 1);
  p.talents[spare.id]--; p.talents[capB.id] = 1; // the point for the second key comes from a passive
  if (G.talentsValid(p)) err(`${c}: a build with two key passives reads as valid`);
  G.applyTalents(p);
  if (G.talentSpent(p) || p.talentResetWhy !== 'a hero can hold only one key passive') err(`${c}: a two-key build was not given back (${G.talentSpent(p)} spent, ${p.talentResetWhy})`);
}
// the Skill Tree (js/data/skilltree.js): every class ability is a skill node, its first point needs only
// its level, more points and its upgrades need their tier open; an upgrade needs two points in its
// skill and a hero takes one of the two; the first skill is free; points come with the skills
for (const c of CLASS_ORDER) {
  const N = G.SKILL_NODES[c], abs = CLASSES[c].abilities;
  for (const ab of abs) {
    const sk = G.TALENT_BY_ID['sk_' + ab.id], ups = N.filter((u) => u.upOf === 'sk_' + ab.id);
    if (!sk || sk.kind !== 'skill' || !N.includes(sk)) { err(`${c}: ${ab.id} has no skill node`); continue; }
    if (ups.length !== 2 || ups.some((u) => u.pick !== 'up:' + ab.id || u.max !== 1)) err(`${c}: ${ab.id} should offer two upgrades to choose from`);
    for (const u of ups) { const d = u.desc(1); if (typeof d !== 'string' || /undefined|NaN/.test(d)) err(`${u.id}: bad description ${d}`); for (const k in u.fx) { const m = k.match(/^(?:dmg|heal|cd|cast|cost|dur|crit)_(.+)$/); if (m && !G.ABIL[m[1]]) err(`${u.id}: ${k} names no ability`); } }
    for (let r = 1; r <= sk.max; r++) { const d = sk.desc(r); if (typeof d !== 'string' || /undefined|NaN/.test(d)) err(`${sk.id}: bad description at ${r}`); }
    if (ab.talent && !ups.some((u) => u.mastery)) err(`${c}: the deep skill ${ab.id} should keep its mastery as an upgrade`);
  }
  if (N.some((t) => t.spell)) err(`${c}: a spell-teaching talent is still a node`);
  const p = { kind: 'player', cls: c, level: 1, talents: {}, equip: {}, auras: [], slots: [abs[0].id, null, null, null] };
  G.applyTalents(p);
  if (!G.knowsAbility(p, abs[0]) || G.talentSpent(p) || G.talentPoints(p)) err(`${c}: a new hero knows its first skill for free`);
  const second = abs.filter((ab) => !ab.talent && ab.lvl > 1)[0];
  p.level = second.lvl;
  if (G.talentPoints(p) !== second.lvl - 1 + 1) err(`${c}: ${second.name} brings its own point (${G.talentPoints(p)})`);
  if (G.talentBlock(p, 'sk_' + second.id)) err(`${c}: ${second.name} cannot be learned at its level: ${G.talentBlock(p, 'sk_' + second.id)}`);
  p.level = second.lvl - 1;
  if (!/^Learned from level /.test(G.talentBlock(p, 'sk_' + second.id) || '')) err(`${c}: ${second.name} should wait for its level`);
  p.level = second.lvl;
  if (G.learnTalent(p, 'sk_' + second.id) || !G.knowsAbility(p, second) || !p.slots.includes(second.id) || p.ranks[second.id] !== 1) err(`${c}: learning ${second.name} should teach it at rank 1 and put it on the wheel`);
  const [ua, ub] = N.filter((u) => u.upOf === 'sk_' + abs[0].id);
  if (!/^Needs 2 points in /.test(G.talentBlock(p, ua.id) || '')) err(`${c}: an upgrade should need two points in its skill`);
  p.level = 10; G.learnTalent(p, 'sk_' + abs[0].id);
  if (G.talentRank(p, 'sk_' + abs[0].id) !== 2 || G.talentBlock(p, ua.id)) err(`${c}: a second point in ${abs[0].name} should open its upgrades: ${G.talentBlock(p, ua.id)}`);
  G.learnTalent(p, ua.id);
  if (!/^Choose one: /.test(G.talentBlock(p, ub.id) || '')) err(`${c}: the other upgrade should be blocked once one is chosen`);
  for (const k in ua.fx) if (Math.abs((p.T[k] || 0) - ua.fx[k] - ((N.find((t) => t.id === 'sk_' + abs[0].id).fx[k]) || 0)) > 1e-9 && !/^(petDmg|armor|hp|petHp)$/.test(k)) err(`${c}: ${ua.id} ${k} should add ${ua.fx[k]} (has ${p.T[k]})`);
  if (G.pickHeld(p, ub) !== ua) err(`${c}: Switch should find the chosen upgrade to trade`);
  delete p.talents[ua.id];
  const tier1 = N.find((t) => t.kind === 'passive' && t.tier === 1);
  if (!/^Requires 5 points in the tiers above/.test(G.talentBlock(p, tier1.id) || '')) err(`${c}: tier II should need 5 points above: ${G.talentBlock(p, tier1.id)}`);
  p.talents[ub.id] = 1; p.talents['sk_' + abs[0].id] = 3; // 4 points above, and an upgrade
  G.applyTalents(p);
  if (!G.talentsValid(p) || G.talentSpent(p) !== 4) err(`${c}: a small build of skill points reads wrong (${G.talentSpent(p)}, ${G.talentsInvalidWhy(p)})`);
  p.talents[tier1.id] = 1;
  if (G.talentsValid(p)) err(`${c}: a tier II passive with 4 points above reads as valid`);
  // at level 30 every class has its level points, one per skill past the first and one for a deep skill
  const k = { kind: 'player', cls: c, level: G.LEVEL_CAP, talents: {}, equip: {}, auras: [] };
  if (G.talentPoints(k) !== G.LEVEL_CAP - 1 + abs.filter((ab) => !ab.talent && ab.lvl > 1).length + 1) err(`${c}: ${G.talentPoints(k)} points at level ${G.LEVEL_CAP}`);
}
// a save from before the Skill Tree keeps its abilities (each learned in the tree) and gets every other point back
{
  const ch = { cls: 'mage', level: 20, rankV: 2, ranks: { m_fire: 9, m_frost: 8, m_ring: 6, m_burst: 2 } };
  ch.talents = { m_impfire: 3, m_power: 2, m_phoenix_t: 1 }; ch.slots = ['m_fire', 'm_phoenix', 'm_frost', null];
  G.migrateTalentSets(ch); G.migrateSkillTree(ch);
  const want = { sk_m_fire: 1, sk_m_frost: 1, sk_m_ring: 1, sk_m_burst: 1 };
  if (JSON.stringify(ch.talents) !== JSON.stringify(want) || JSON.stringify(ch.talentSets[0].talents) !== JSON.stringify(want) || ch.slots.join() !== 'm_fire,,m_frost,' || !ch.treeNote || ch.treeV !== G.SKILL_TREE_V) err('skill tree migration: ' + JSON.stringify(ch.talents) + ' ' + ch.slots);
  const again = JSON.stringify(ch); G.migrateSkillTree(ch);
  if (JSON.stringify(ch) !== again) err('the skill tree migration should run once');
}
// the passive pairs of tier III: with one of the pair learned the other is blocked (greyed out even
// with no points left), and a saved build holding both is given back once
for (const c of CLASS_ORDER) for (const tr of G.TALENTS[c]) {
  const pair = tr.talents.filter((t) => t.row === 2);
  if (pair.length !== 2 || pair.some((t) => t.pick !== tr.id + ':2' || t.tier !== 2) || tr.talents.some((t) => t.pick && t.row !== 2 && t.kind !== 'up')) { err(`${c}/${tr.id}: row 2 should be one pair to choose from`); continue; }
  const p = { kind: 'player', cls: c, level: G.LEVEL_CAP, talents: {}, equip: {}, auras: [] };
  for (const t of G.SKILL_NODES[c].filter((x) => x.kind === 'passive' && x.tier < 2)) p.talents[t.id] = t.max;
  if (G.talentBlock(p, pair[0].id) || G.talentBlock(p, pair[1].id)) err(`${c}/${tr.id}: the pair is blocked before either is learned`);
  p.talents[pair[0].id] = 1;
  if (G.talentBlock(p, pair[0].id)) err(`${c}/${tr.id}: a second rank of ${pair[0].name} is blocked: ${G.talentBlock(p, pair[0].id)}`);
  const blk = G.talentBlock(p, pair[1].id);
  if (blk !== `Choose one: ${pair[0].name} is chosen (Switch trades it for this)`) err(`${c}/${tr.id}: ${pair[1].name} should be blocked by ${pair[0].name}, got ${blk}`);
  if (!G.talentsValid(p)) err(`${c}/${tr.id}: a build with one of the pair reads as invalid`);
  p.talents[pair[1].id] = 1;
  if (G.talentsValid(p) || G.talentsInvalidWhy(p) !== 'the skill tree changed') err(`${c}/${tr.id}: a build with both of the pair reads as valid`);
  G.applyTalents(p);
  if (G.talentSpent(p) || p.talentResetWhy !== 'the skill tree changed') err(`${c}/${tr.id}: a build with both of the pair was not given back`);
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
  const p = { kind: 'player', cls: 'shaman', level: 20, talents: { s_overload: 1, sk_s_bolt: 1, sk_s_fork: 1 }, ranks: { s_bolt: 3, s_fork: 1 }, slots: ['s_bolt', null, null, null], equip: {}, auras: [] };
  const ov = G.TALENT_BY_ID.s_overload;
  if (G.talentOffWheel(p, ov).join() !== 's_fork' || G.talentIdle(p, ov)) err('Echoing Thunder with Lightning Bolt on the wheel: only Skyfall Chain is off it, and the talent is not idle');
  p.slots = [null, null, null, null];
  if (G.talentOffWheel(p, ov).join() !== 's_bolt,s_fork' || !G.talentIdle(p, ov)) err('Echoing Thunder with neither spell on the wheel should read as idle');
  delete p.talents.sk_s_fork; p.slots = ['s_bolt', null, null, null];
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
    // a ready-made build button keeps the hero's own choice of a pair, spends every free point along
    // its build, and puts the deep skill it learns on the wheel; then every button goes dark
    const tr = trees[i], pair = tr.talents.filter((t) => t.row === 2), k = { kind: 'player', cls: c, level: G.LEVEL_CAP, talents: {}, ranks: {}, equip: {}, auras: [], slots: ['x', null, null, null] };
    for (const ab of CLASSES[c].abilities) if (!ab.talent && ab.lvl > 1 && ab.lvl < 16) { k.talents['sk_' + ab.id] = 1; k.ranks[ab.id] = 1; }
    for (const t of tr.talents.filter((x) => x.row < 2)) k.talents[t.id] = t.max;
    k.talents[pair[1].id] = 1;
    const before = G.talentsUnspent(k), n = G.fillTalentTree(k, i), deep = CLASSES[c].abilities.find((ab) => ab.talent && G.TALENT_BY_ID[ab.talent].tree === tr.id);
    if (n !== before || k.talents[pair[0].id] || k.talents[pair[1].id] !== pair[1].max || G.talentsUnspent(k) || G.treePoints(k)[i] !== 18 || !G.knowsAbility(k, deep) || !k.slots.includes(deep.id)) err(`${c}: build button ${i} spent ${n} of ${before}, ${JSON.stringify(k.talents)}, wheel ${k.slots}`);
    if ([0, 1, 2].some((j) => G.treeCanTake(k, j))) err(`${c}: with every point spent the build buttons should go dark`);
    G.resetTalents(k);
    const j = (i + 1) % 3, m = G.fillTalentTree(k, j);
    if (m !== G.talentPoints(k) || G.talentsUnspent(k) || G.treePoints(k)[j] !== 18 || !G.talentsValid(k)) err(`${c}: build button ${j} after a reset spent ${m} (${G.treePoints(k)})`);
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
  // Smoke Veil: creatures of the hero's level or lower let a veiled rogue pass, even right by them; a
  // higher one still notices a hero who walks into it, and so does a boss
  for (const [lvl, set, veil, seen] of [[20, {}, true, false], [18, {}, true, false], [20, { rank: 'elite' }, true, false], [22, {}, true, true], [20, { rank: 'boss' }, true, true], [20, {}, false, true]]) {
    p = hero('rogue'); if (veil) C.addAura(p, { id: 'stealth', name: 'Smoke Veil', dur: 600, flags: { stealth: 1 } }, p);
    const k = mob(p, { set }); k.level = lvl; k.x = p.x + 10; k.home = k.x; k.wanderT = 99;
    for (let i = 0; i < 10; i++) C.updateMob(k, 1 / 60);
    if ((k.state === 'chase') !== seen) err(`stealth: a level ${lvl} ${set.rank || 'normal'} creature ${seen ? 'notices' : 'lets pass'} a ${veil ? 'veiled' : 'plain'} level 20 rogue beside it (state ${k.state})`);
  }  // pressed again while veiled, Smoke Veil steps back out of it, cooldown or not
  { p = hero('rogue'); const ab = C.CLASSES.rogue.abilities.find((a) => a.id === 'r_shroud');
    p.ranks = Object.assign(p.ranks || {}, { r_shroud: 1 }); p.talents.sk_r_shroud = 1; p.cds = {}; p.gcd = 0; press(C, p, ab);
    const on = C.hasFlag(p, 'stealth');
    p.gcd = 0; press(C, p, ab);
    if (!on || C.hasFlag(p, 'stealth')) err(`stealth: Smoke Veil veils (${on}) and a second press unveils (${!C.hasFlag(p, 'stealth')})`);
    if (!(p.cds.r_shroud > 0)) err('stealth: stepping out of the veil keeps its cooldown running'); }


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
  C.Settings.calm = true; Game.shake = 0; C.dealDamage(p, m, 30, 'physical', { melee: true, crit: true }); C.Settings.calm = false;
  if (Game.shake !== 0) err('shake: with the shake turned down (Reduce Motion), a crit does not jolt');
  // the slash is as wide as the weapon, thicker on a crit
  Game.fx = []; fixed(0.99, () => { C.meleeStrike(p, m, { mult: 1 }); p.st.grip = 2; C.meleeStrike(p, m, { mult: 1 }); p.st.grip = 1; });
  { const [a, b] = Game.fx.filter((f) => f.type === 'slash'); if (!a || !b || a.r !== 22 || b.r !== 30 || a.dir !== -1) err(`slash: a one-hander's is 22 wide, a two-hander's 30, got ${a && a.r}, ${b && b.r}`); }

  // floating text: texts that follow one another on a unit step from the middle to the right and the left;
  // each new one starts at the bottom of the unit's ladder and pushes the older ones up out of its way, so
  // in a flurry no two ever sit on one another; ticks and experience keep to the middle; a status word is brief
  p = hero('warrior'); m = mob(p); Game.texts = []; Game.units = []; // left out of the world: it never stirs
  const base = (u) => u.y - u.h + (u.kind === 'mob' ? 4 : -12), dxs = () => Game.texts.filter((f) => f.u === m).map((f) => Math.round((f.x - m.x) / 16)).join();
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
  // over a creature a text starts on its head, under its plate's bars; over the hero, above its head
  if (!near(Game.texts[0].y + Game.texts[0].push, m.y - m.h + 4) || m.kind !== 'mob') err('lanes: over a creature a text starts on its head, under the plate');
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
    if (Game.texts.includes(f)) err('pack text: a cut text is gone after FT_CUT');
    // one that has climbed into the top band (FT_TOP, 104: the frames and the menu) fades out once read
    Game.texts = []; C.ftext({ x: 300, y: 134, h: 40 }, '2', '#fff', 1); const g = Game.texts[0];
    Game.updateFx(0.2); if (g.cut != null) err('pack text: a young text near the top is not cut');
    Game.updateFx(0.2); if (g.cut == null) err('pack text: a read text under the frames fades out'); }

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
  p = hero('warrior'); Game.units = []; p.ranks.w_slam = 1; p.talents.sk_w_slam = 1; const slam = C.ABIL.w_slam;
  p.res = 100; p.cds.w_slam = 0.3; C.useAbility(p, slam);
  if (p.queued !== slam) err('queue: a press 0.3 s before the cooldown ends waits');
  step(p, 0.75); // the cooldown, then the slam's leap to its landing (js/data/moves.js)
  if (p.queued || !(p.cds.w_slam > 5)) err(`queue: and fires once the cooldown is over (cooldown ${p.cds.w_slam})`);
  p.cds.w_slam = 0.5; p.gcd = 0; C.useAbility(p, slam);
  if (p.queued) err('queue: a press 0.5 s before the cooldown ends is refused');
  p.cds.w_slam = 0; p.gcd = 5; C.useAbility(p, slam);
  if (p.queued !== slam) err('queue: a press during the global cooldown waits');
  step(p, 1.0); if (p.queued !== slam) err('queue: it still waits after 1 s');
  step(p, 0.2); if (p.queued) err('queue: and is dropped after 1.1 s');
  p.gcd = 5; C.useAbility(p, slam); p.auras.push({ id: 'stun_test', flags: { stun: 1 }, dur: 9, max: 9, el: 0 }); step(p, 1 / 60); p.auras.pop();
  if (p.queued) err('queue: a stun drops a waiting press');
  p = hero('mage'); m = mob(p); Game.units = [m]; m.x = p.x + 250; p.target = m; p.facing = 1; p.ranks.m_frost = 1; p.talents.sk_m_frost = 1; p.res = p.st.maxRes;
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
  // a jump from under a ledge does not reach it (its rope is the way up), and lands back on the floor
  p.x = 400; p.y = p.gy = GROUND; p.air = false; p.vy = 0; p.anim.land = 0; Game.particles = []; C.Input.jumpPressed = true;
  for (let i = 0; i < 60; i++) C.updatePlayer(p, 1 / 60);
  if (p.gy !== GROUND || p.air) err('jump: a jump from under a ledge falls short of it and lands on the floor');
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
  if (!stunOf(p, 'Buckler Smash')) err('bash: a hero in reach should be stunned by its named blow');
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
  // at nothing: Staggered (its cast broken, a full 3 s stun, a quarter more damage taken), its bar empty
  // while it reels (nothing wears it then), and the guard back stronger once the daze is over
  b.guard = 5; b.cast = { kind: 'nova', ab: { r: 100, school: 'fire' }, el: 0.5, total: 2, name: 'Test' };
  E.addAura(b, { id: 'fear', name: 'Feared', dur: 3, flags: { fear: 1 }, debuff: 1 }, null);
  const stg = b.auras.find((a) => a.name === 'Staggered' && a.flags && a.flags.stun);
  if (!stg || stg.max !== 3 || b.cast || E.aMod(b, 'taken') !== 1.25 || b.guard !== 0 || b.guardMax !== 100) err('guard: a broken guard should stagger for 3 s (not halved), its bar empty, guard ' + b.guard + '/' + b.guardMax);
  E.addAura(b, { id: 'stun', name: 'Stunned', dur: 2, flags: { stun: 1 }, debuff: 1 }, null);
  if (b.guard !== 0 || b.guardMax !== 100) err('guard: crowd control should not wear a guard that is already broken');
  run(2.9, b);
  if (b.guard !== 0) err('guard: the bar should stay empty until the daze is over');
  run(0.2, b);
  if (b.guardMax !== 125 || b.guard !== 125) err('guard: after the daze the guard should be back at 125, got ' + b.guard + '/' + b.guardMax);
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
  // a rare is a fair fight for a hero a level under it with no potions (tools/fightsim.mjs, the rares
  // table): an elite whose health grows with its land, its blows a little under an elite's, enraging
  // (if it does) only at a fifth of its health
  for (const z in RARES) {
    const r = RARES[z], m = G.MOBS[r.id];
    if (Math.abs(m.hpMul - G.rareHpMul(r)) > 1e-9 || m.dmgMul !== 0.95) err(`rare ${r.id}: health should follow rareHpMul and blows 0.95`);
    const en = (r.ab || []).find((a) => a.t === 'enrage');
    if (en && en.hp !== 0.2) err(`rare ${r.id}: should enrage at a fifth of its health`);
  }
  if (Math.abs(G.rareHpMul({ lvl: 7 }) - 1.125) > 1e-9 || !(G.rareHpMul({ lvl: 30 }) > G.rareHpMul({ lvl: 7 })) || G.rareHpMul({ lvl: 7, hp: 1.3 }) <= G.rareHpMul({ lvl: 7 })) err('rareHpMul: 1.125 in the first lands, more in later ones, a rare\'s own hp on top');
}
// a story boss has three to four and a half times a common creature's health at its level (30-60 s fights,
// tools/fightsim.mjs); the two level-6 bosses are the smallest. Voidmaw, the world boss, has some six.
{
  const vm = G.mobStats(MOBS.voidmaw, 30).maxHp / G.mobStats({}, 30).maxHp;
  if (!(vm > 5.6 && vm < 6.1)) err(`Voidmaw: some six times a common creature's health, has ${vm.toFixed(2)}`);
  const bosses = Object.entries(MOBS).filter(([, m]) => m.rank === 'boss' && !m.world);
  if (bosses.length < 10) err('story bosses: expected the eleven of them');
  for (const [id, m] of bosses) {
    const ratio = G.mobStats(m, 20).maxHp / G.mobStats({}, 20).maxHp;
    if (!(ratio >= 2.9 && ratio <= 4.8)) err(`${id}: a boss should have 2.9-4.8 times a common creature's health, has ${ratio.toFixed(2)}`);
  }
  if (!(MOBS.gnawbone.hpMul < 1 && MOBS.sizzrak.hpMul < 1 && MOBS.vhalor.hpMul > 1)) err('story bosses: the level-6 ones smaller, the last one larger');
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
  // Cinderstep (smoldering): a burning patch where it walks, at most every 2.5 s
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
  // fleeing for help: a bandit low on health runs to the next of its camp and brings it in (from level 6:
  // in the first camps a new hero meets, it only flees)
  p = fresh(); p.x = 300;
  const fl0 = put('redk_bandit', 360), help0 = put('redk_lookout', 560);
  E.aggroMob(fl0, p); help0.state = 'idle';
  for (const k in fl0.abT) fl0.abT[k] = 99; fl0.hp = fl0.st.maxHp * 0.1;
  run(DT, fl0);
  { const f0 = fl0.auras.find((a) => a.flags && a.flags.fear); if (!f0 || f0.fearTo || f0.max !== 3.5) err('flee: a level 5 bandit should only run away, not fetch help'); }
  p = fresh(); p.x = 300;
  const fl = put('redk_bandit', 360), help = put('redk_lookout', 560);
  fl.level = help.level = 6;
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
  E.dealDamage(null, p, 100, 'fire', { who: 'The Rift', what: 'Rift Fire', kind: 'hazard' });
  Game.t = 95; E.dealDamage(m, p, 9999, 'physical', {}); // too long ago
  Game.t = 102;
  const sum = (w) => p.hurtLog.filter((e) => e.what === w && e.t >= Game.t - 6).reduce((a, e) => a + e.amt, 0);
  const rec = E.deathRecap(p, Game.t);
  if (rec.length !== 3 || rec[0].what !== 'Soul Rend' || rec[0].who !== m.name || rec[0].sum !== sum('Soul Rend') || rec[0].hint !== 'Jump or step out of the red circle'
    || rec[1].what !== 'Rift Fire' || rec[1].hint !== 'Step off the glowing ring' || rec[2].what !== 'Attack' || rec[2].hint) err('recap: ' + JSON.stringify(rec));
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
  ch.level = 30; ch.ranks = { m_fire: 1, m_frost: 1, m_ring: 1, m_burst: 1, m_blink: 1, m_meteor: 1 }; ch.slots = ['m_fire', 'm_frost', null, null];
  const fire = G.talentPlan('mage', 0).slice(0, 6); ch.talents = { sk_m_fire: 1, sk_m_frost: 1, sk_m_ring: 1, sk_m_burst: 1, sk_m_blink: 1, sk_m_meteor: 1 }; for (const id of fire) ch.talents[id] = (ch.talents[id] || 0) + 1;
  const p = H.makePlayer(ch); Game.player = p;
  if (ch.talentSets.length !== 2 || ch.activeSet !== 0 || JSON.stringify(ch.talentSets[0].talents) !== JSON.stringify(ch.talents) || Object.keys(ch.talentSets[1].talents).length || ch.talentSets[1].slots !== null) err('an old save should keep its build as the first of two: ' + JSON.stringify(ch.talentSets));
  p.slots = ['m_fire', 'm_frost', 'm_ring', null];
  H.fillTalentTree(p, 0);
  const fireT = JSON.stringify(p.talents), fireW = p.slots.join();
  if (!p.slots.includes('m_phoenix')) err('the build button should put Firebird on the wheel: ' + fireW);
  H.addAura(p, { id: 'pom', name: 'Stopped Clock', dur: 30, instant: '*' }, p);
  // the second build, never taken up, starts from the wheel the hero has, less the first build's spells
  if (H.swapTalentSet(p, 1) || ch.activeSet !== 1 || H.talentSpent(p) || p.slots.join() !== 'm_fire,,,' || p.auras.some((a) => a.id === 'pom')) err(`the empty build: ${H.talentSpent(p)} spent, wheel ${p.slots}, auras ${p.auras.map((a) => a.id)}`);
  H.fillTalentTree(p, 1);
  if (H.treePoints(p)[1] !== 18 || !H.knowsAbility(p, H.ABIL.m_glacial)) err('the second build fills its own tree: ' + H.treePoints(p) + ' ' + p.slots);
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
  if (H.talentSpent(p) || !p.talentsWereReset || p.talentResetWhy !== 'the skill tree changed' || p.slots.includes('m_phoenix')) err('a stored build holding both of a pair should be given back: ' + JSON.stringify(p.talents));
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
      press(H, p, ABIL.s_bolt);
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
      press(H, p, ABIL.s_bolt);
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
    // Marrow Splinters: a Bone Lance hurts every enemy in the fight in a line behind its target, within
    // 300 px, and no other; one standing idle behind is spared (the splinters do not pull the next camp)
    {
      const p = hero('warlock', { wl_bane: 3 }, 10);
      const inFight = (x) => { const m = mob(x); m.state = 'chase'; return m; };
      const front = inFight(300), tgt = inFight(400), b1 = inFight(550), idle = mob(600), b2 = inFight(650), far = inFight(750);
      ctx('wl_bolt', () => H.dealDamage(p, tgt, 100, 'shadow', {}));
      const lost = (u) => 1e9 - u.hp;
      if (!(lost(b1) > 0 && lost(b2) > 0) || lost(front) || lost(far)) err(`Marrow Splinters: hit ${[front, b1, b2, far].map(lost)}`);
      if (lost(b1) >= lost(tgt)) err('Marrow Splinters: a splinter should deal a share of the bolt, not more');
      if (idle.state !== 'idle' || lost(idle)) err(`Marrow Splinters: a creature standing idle behind the target should be spared (state ${idle.state}, lost ${lost(idle)})`);
      // a pack bunches up: one standing on its target's very spot is struck too
      const twin = inFight(400), aim = inFight(400);
      ctx('wl_bolt', () => H.dealDamage(p, aim, 100, 'shadow', {}));
      if (!(lost(twin) > 0)) err('Marrow Splinters: a creature at its target\'s very spot should be struck');
    }
    // A pet guards its owner from a pack: a second foe at the owner's throat is pulled off first, then
    // the pet goes back to the owner's own foe; a foe the owner's own blows hold stays with the owner
    {
      const p = hero('hunter', {}, 30);
      H.summonPet(p, 'wolf');
      const pet = p.pet, a = mob(260), b = mob(262);
      for (const u of [a, b]) H.aggroMob(u, p);
      p.target = a; p.autoAttack = true; pet.x = 250; pet.facing = 1;
      const bit = () => { const ha = a.hp, hb = b.hp; pet.swing = 0; H.updatePet(pet, 1 / 30); return ha > a.hp ? 'a' : hb > b.hp ? 'b' : '-'; };
      const first = bit();
      if (first !== 'b' || H.mobTarget(b) !== pet) err(`pet guard: it should bite the foe its owner is not fighting and turn it, got ${first}`);
      if (bit() !== 'a') err('pet guard: with the second foe on itself, the pet should go back to its owner\'s foe');
      const c = mob(264); H.aggroMob(c, p); c.threat.set(p, 1e6);
      if (bit() !== 'a') err('pet guard: a foe its owner\'s own blows hold should stay with the owner');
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
      if (!p.T.snareBola) err("the Snarewright plan should hold Hunter's Instinct");
      const snares = () => Game.ground.filter((g) => g.ab === 'h_trap').length;
      ctx('h_hobble', () => H.spellDamage(p, m, 10, 'physical'));
      ctx('h_hobble', () => H.spellDamage(p, m, 10, 'physical'));
      if (snares() !== 1 || !has(m, 'root')) err("Hunter's Instinct: one Blazing Snare per 10 sec, got " + snares());
      Game.t += 10.1;
      ctx('h_hobble', () => H.spellDamage(p, m, 10, 'physical'));
      if (snares() !== 2) err("Hunter's Instinct: a second snare after 10 sec");
    }
    // Seething: an ability that spends Rage quickens attacks by 12% (3 ranks) for SEETHE_DUR sec; holding
    // Rage gives nothing, a free ability (the leap) does not stoke it, and a reset takes it away
    {
      const p = hero('warrior', { w_fury: 3 }, 10), m = mob(230);
      p.target = m; p.res = 90; H.updatePlayer(p, 0.02);
      if (has(p, 'seethe')) err('Seething: held Rage alone should not quicken attacks');
      p.gcd = 0; press(H, p, ABIL.w_blow);
      const a = has(p, 'seethe');
      if (!a || Math.abs(H.aMod(p, 'haste') - 1.12) > 1e-9 || a.dur !== H.SEETHE_DUR) err('Seething: spending Rage should give 12% faster attacks for ' + H.SEETHE_DUR + ' sec');
      if (!/6 sec/.test(G.TALENT_BY_ID.w_fury.desc(3)) || H.SEETHE_DUR !== 6) err('Seething: its text should name its time');
      a.dur = 1; p.gcd = 0; press(H, p, ABIL.w_blow);
      if (has(p, 'seethe').dur !== H.SEETHE_DUR || p.auras.filter((x) => x.id === 'seethe').length !== 1) err('Seething: a second spend should refresh the one aura');
      for (let i = 0; i < 7 / 0.1; i++) H.updateAuras(p, 0.1);
      if (has(p, 'seethe')) err('Seething: it should fade 6 sec after the last spend');
      const q = hero('warrior', {}, 10), m2 = mob(230); q.target = m2; q.res = 90; q.gcd = 0; press(H, q, ABIL.w_blow);
      if (has(q, 'seethe')) err('Seething: a warrior without the talent should not seethe');
      p.gcd = 0; press(H, p, ABIL.w_blow); H.resetTalents(p); H.updatePlayer(p, 0.02);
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
      if (!p.T.h_trapm) err('the Snarewright plan should hold Wildfire Trap');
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
      ch.slots = ['r_gouge', 'r_fang', null, null]; ch.treeV = H.SKILL_TREE_V;
      const p = H.makePlayer(ch);
      if (!p.talentsWereReset || H.talentSpent(p) || p.slots.includes('r_fang')) err(`an old build should be given back with its spell off the wheel: ${p.slots}`);
      H.fillTalentTree(p, 2);
      p.slots[3] = null; H.grantTalentSpell(p, 'r_fang'); H.grantTalentSpell(p, 'r_fang');
      if (p.slots.filter((x) => x === 'r_fang').length !== 1) err('refilling the tree should put the spell on the wheel once: ' + p.slots);
    }
    // Switch trades the learned half of a pair for the other in place, out of combat only
    {
      const p = hero('warrior', {}, 30, 0), pair = G.TALENTS.warrior[0].talents.filter((t) => t.row === 2);
      const r = p.talents[pair[0].id], spent = H.talentSpent(p);
      p.combatT = Game.t;
      if (H.switchPick(p, pair[1].id) !== 'Cannot change the Skill Tree in combat') err('Switch should be refused in combat');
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
    // a piece is weak beside a rare of the hero's level (what the find will be), not beside a green: an
    // epic weapon a few levels old, which a rare of the level would not better, is not the weakest slot
    // while gloves a rare would better are worn (most of a weapon's worth is its damage, which grows less
    // with quality than a piece's stats do)
    {
      const lv = p.level;
      p.level = 28;
      for (const s of C.EQUIP_SLOTS) p.equip[s] = s === 'offhand' ? null : C.genEquip({ ilvl: 28, q: 3, cls: 'warrior', slot: s === 'ring2' ? 'ring' : s, rng: C.makeRng('late' + s) });
      p.equip.weapon = C.genEquip({ ilvl: 25, q: 4, cls: 'warrior', slot: 'weapon', sub: 'greatmace', rng: C.makeRng('late-epic') });
      p.equip.hands = C.genEquip({ ilvl: 24, q: 3, cls: 'warrior', slot: 'hands', rng: C.makeRng('late-old') });
      const rare = C.genEquip({ ilvl: 28, q: 3, cls: 'warrior', slot: 'weapon', sub: 'greatmace', rng: C.makeRng('late-rare'), noSide: true });
      if (!(C.itemScore(p, rare) < C.itemScore(p, p.equip.weapon))) err('test setup: a level-28 rare greatmace should not better a level-25 epic one');
      if (C.weakestSlot(p) !== 'hands') err(`an epic weapon a rare would not better is not the weakest slot while old gloves are worn, got ${C.weakestSlot(p)}`);
      p.level = lv;
    }
    // an aimed find is cut to better what the hero wears: one piece is rolled for every slot the hero uses
    // and the find is the one that betters its slot the most. An old piece draws it to its slot, an empty
    // slot is filled first, and a hero with a two-hander is offered a two-hander and never an off hand
    {
      const lv = p.level; p.level = 22;
      const gear = () => { for (const s of C.EQUIP_SLOTS) p.equip[s] = s === 'offhand' ? null : C.genEquip({ ilvl: 22, q: 3, cls: 'warrior', slot: s === 'ring2' ? 'ring' : s, sub: s === 'weapon' ? 'greatsword' : undefined, rng: C.makeRng('af' + s) }); };
      const spec = { ilvl: 22, req: 21, q: 3, cls: 'warrior' };
      gear(); p.equip.legs = C.genEquip({ ilvl: 8, q: 2, cls: 'warrior', slot: 'legs', rng: C.makeRng('af-old') });
      let legs = 0;
      for (let i = 0; i < 40; i++) if (C.aimedFind(p, spec).slot === 'legs') legs++;
      if (legs !== 40) err(`an aimed find should come for the old leggings every time, got ${legs} of 40`);
      gear();
      let off = 0, oneH = 0, wrong = 0, up = 0, upAny = 0;
      for (let i = 0; i < 120; i++) {
        const it = C.aimedFind(p, spec), any = C.genEquip(spec);
        if (it.slot === 'offhand') off++;
        if (it.slot === 'weapon' && !C.isTwoHand(it)) oneH++;
        if (it.ilvl !== 22 || it.q !== 3 || it.req !== 21 || C.canEquip(p, it)) wrong++;
        if (C.itemScore(p, it) > C.wornScore(p, it) + 0.01) up++;
        if (!C.canEquip(p, any) && C.itemScore(p, any) > C.wornScore(p, any) + 0.01) upAny++;
      }
      if (off || oneH) err(`a hero with a two-hander was offered ${off} off-hand pieces and ${oneH} one-handed weapons`);
      if (wrong) err(`${wrong} aimed finds were not the rare piece of the level asked for, or could not be worn`);
      if (up < 96 || up <= upAny) err(`an aimed find should better what is worn far more often than a find for any slot: ${up} against ${upAny} of 120`);
      p.equip.neck = null;
      if (C.aimedFind(p, spec).slot !== 'neck') err('an aimed find fills an empty slot first');
      // and it is made at the hero's own level when the creature stood a level or two below (never more
      // than two above the creature, never below it)
      gear();
      const lm = { tpl: m.tpl, rank: 'normal' };
      for (const [heroL, mobL, want] of [[22, 20, 22], [21, 20, 21], [23, 20, 22], [20, 20, 20], [20, 22, 22]]) {
        p.level = heroL; lm.level = mobL;
        if (!(C.xpLevelMult(mobL, heroL) > 0)) { err(`test setup: a level ${mobL} creature should not be grey to a level ${heroL} hero`); continue; }
        for (let i = 0; i < 12; i++) {
          p.ch.lootDry = 1e6; // far into a dry spell: the find is sure, and aimed
          const d = C.rollLoot(lm, p).find((x) => x.item && x.item.kind === 'equip' && x.item.q >= 3 && x.item.q < 5);
          if (!d) continue; // a legendary keeps its own rules
          const base = d.item.ilvl - (d.item.q >= 4 ? 1 : 0);
          if (base !== want || d.item.req !== C.itemReq(want)) { err(`an aimed find from a level ${mobL} creature for a level ${heroL} hero should be of level ${want}, got ${base} (asks level ${d.item.req})`); break; }
        }
      }
      p.ch.lootDry = 0; p.level = lv;
    }
    // an aimed find for the off hand of a hero who fights with two weapons is a one-hander of a kind that
    // hand takes, never a shield: a warrior with an axe there, and a rogue (who holds nothing else there)
    {
      const r0 = Math.random; Math.random = rnd;
      for (const [cls, main, off] of [['warrior', 'sword', 'axe'], ['rogue', 'dagger', 'dagger']]) {
        const dch = C.newCharacter('D', 'human', cls, '#fff', '#000'); dch.level = 22;
        const d = C.makePlayer(dch); d.level = 22;
        for (const s of C.EQUIP_SLOTS) d.equip[s] = s === 'offhand' ? null : C.genEquip({ ilvl: 22, q: 3, cls, slot: s === 'ring2' ? 'ring' : s, sub: s === 'weapon' ? main : undefined, rng: C.makeRng('dw' + s) });
        d.equip.offhand = C.genEquip({ ilvl: 6, q: 2, cls, slot: 'weapon', sub: off, rng: C.makeRng('dw-old') });
        const spec = { ilvl: 22, req: 21, q: 3, cls };
        let bad = 0, off1 = 0;
        for (let i = 0; i < 60; i++) {
          const it = C.aimedFind(d, spec);
          if (it.slot === 'offhand') bad++;
          else if (it.slot === 'weapon' && C.CLASSES[cls].dualOff.includes(it.sub) && !C.canOffhandWeapon(d, it)) off1++;
        }
        if (bad || off1 < 50) err(`${cls} with an old off-hand ${off}: aimed finds should be off-hand weapons, got ${off1} of 60 and ${bad} shields`);
        if (C.weakestSlot(d) !== 'offhand') err(`${cls} with an old off-hand ${off}: the off hand should be the weakest slot, got ${C.weakestSlot(d)}`);
        // with the off hand as good as the rest, it no longer draws every find
        d.equip.offhand = C.genEquip({ ilvl: 22, q: 3, cls, slot: 'weapon', sub: off, rng: C.makeRng('dw-new') });
        let still = 0;
        for (let i = 0; i < 60; i++) if (C.aimedFind(d, spec).slot === 'weapon') still++;
        if (still > 45) err(`${cls} with a fresh off-hand weapon: ${still} of 60 aimed finds were still weapons`);
      }
      Math.random = r0;
    }
    // potions: one ordinary kill in about 65
    let pots = 0;
    for (let i = 0; i < 6000; i++) if (C.rollLoot(Object.assign({}, m, { level: 8 }), Object.assign(p, { level: 8 })).some((d) => d.item && d.item.kind === 'potion')) pots++;
    if (pots < 50 || pots > 140) err(`potions from ordinary creatures should be about 1.5%, got ${pots} in 6000`);
    // merchants pay three-quarters of a piece's worth for gear; potions and goods keep their price
    const it = C.genEquip({ ilvl: 20, q: 3, cls: 'warrior', slot: 'chest', rng: C.makeRng('price') });
    if (C.itemPrice(it) !== Math.round((Math.pow(20, 1.6) * 8 + 10) * 5 * C.VENDOR_GEAR) || C.VENDOR_GEAR !== 0.75) err(`gear sells for ${C.itemPrice(it)}`);
    if (C.itemPrice(C.makePotion('hp3', 1)) !== Math.floor(C.POTIONS.hp3.price / 4)) err('potion sale price changed');
    // the stable's mounts cost what a hero has to spare soon after level 10 (5 gold: the purse holds 2 on
    // reaching 10 and 5 to 6 on reaching 12); Swift Riding is the late purchase, fifteen times as dear
    if (C.MOUNTS.courser.price !== 50000 || C.MOUNTS.wolf.price !== 50000 || C.MOUNTS.courser.lvl !== 10 || !/5 gold/.test(C.MOUNTS.courser.how) || /25 gold/.test(C.MOUNTS.wolf.how)) err('the stable sells its mounts for 5 gold from level 10');
    if (C.SWIFT.price !== 750000 || C.SWIFT.lvl !== 25) err('Swift Riding costs 75 gold at level 25');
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
      // (the find is the roll that betters its slot the most, so now and then a piece that rolled
      // well beats the old weapon; a weapon always comes for the hand the hero fights with)
      let n = 0, wpn = 0;
      for (let i = 0; i < 40; i++) {
        p.ch.lootDry = 89;
        const d = C.rollLoot(mob, p).find((x) => x.item && x.item.kind === 'equip');
        if (!d || d.item.q >= 5) continue; // a legendary is the unique it is
        n++;
        if (d.item.slot === 'weapon') wpn++;
        if (d.item.slot === 'weapon' && C.isTwoHand(d.item) !== two) err(`${cls} with a ${sub}: the sure find should be a ${two ? 'two' : 'one'}-handed weapon, got ${d.item.sub}`);
      }
      if (n < 30) err(`${cls}: too few sure finds to judge (${n})`);
      else if (wpn < n * 0.8) err(`${cls} with an old ${sub}: only ${wpn} of ${n} sure finds came for the weapon`);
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
    // late rare finds: about three in four are aimed, and with an old piece worn they come for its slot (the rest anywhere)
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
      if (C.weakestSlot(w) !== 'feet' || n < 60 || feet / n < 0.65 || feet / n > 0.92) err(`late rare finds: ${feet} of ${n} for the weakest slot (want about three in four)`);
    }
    // and so are those of the middle levels, from RARE_FIND.aimLvl (10); below it a rare find comes for any slot
    for (const [L, lo, hi] of [[C.RARE_FIND.aimLvl + 2, 0.65, 0.92], [C.RARE_FIND.aimLvl - 2, 0, 0.35]]) {
      const w = hero('warrior', L);
      for (const s of C.EQUIP_SLOTS) w.equip[s] = C.genEquip({ ilvl: L, q: 3, cls: 'warrior', slot: s === 'ring2' ? 'ring' : s, sub: s === 'weapon' ? 'sword' : s === 'offhand' ? 'shield' : undefined, rng: C.makeRng('mid' + s) });
      w.equip.feet = C.genEquip({ ilvl: 2, q: 1, cls: 'warrior', slot: 'feet', rng: C.makeRng('mid-old') });
      const lm = { tpl: mob.tpl, level: L, rank: 'normal' };
      let n = 0, feet = 0;
      for (let i = 0; i < 30000 && n < 200; i++) {
        w.ch.lootDry = 150; // a dry spell, short of the sure find (180 kills below level 18)
        const d = C.rollLoot(lm, w).find((x) => x.item && x.item.kind === 'equip' && x.item.q >= 3 && x.item.q < 5);
        if (d) { n++; if (d.item.slot === 'feet') feet++; }
      }
      if (n < 60 || feet / n < lo || feet / n > hi) err(`level ${L} rare finds: ${feet} of ${n} for the weakest slot (want ${lo ? 'about three in four' : 'no aim'})`);
    }
    // the beams: a column in the quality's colour around a pale core, never a black one, edged dark
    const stops = [], g = { createLinearGradient: () => ({ addColorStop: (o, c) => stops.push(c) }), save() {}, restore() {}, translate() {}, fillRect() {} };
    for (const q of [3, 4, 5]) C.Render.drawDropBeam(g, 100, 400, q, C.QUALITY[q].color);
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number), part = (k) => stops.filter((c, i) => Math.floor(i / 3) % 3 === k).map(rgb);
    if (stops.length !== 27 || part(1).some(([a, b, c]) => a + b + c < 450) || part(2).some(([a, b, c]) => a + b + c > 0)) err(`a loot beam's core should be pale and its edges dark: ${stops.join(' ')}`);
  } finally { Math.random = rnd; C.Bank.load = bankLoad; }
}


// comfort, pause and saves (batch 3). The comfort switches live in 'embervale.settings' beside the
// sound keys and turn the shake down; a paused world stands still; a save says when it failed, keeps
// a copy of the last good store and falls back on it, makes room by dropping that copy, never keeps a
// hero at no health, and stops when another tab or window has saved the same hero since.
{
  const CORE = ['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js'];
  const A = loadGame([...CORE, 'js/audio.js']);
  A.Input = { left: false, right: false, jumpPressed: false };
  const mem = {}; let quota = Infinity;
  const used = (skip) => Object.keys(mem).reduce((n, k) => n + (k === skip ? 0 : k.length + mem[k].length), 0);
  A.window.localStorage = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => { v = String(v); if (used(k) + k.length + v.length > quota) throw new Error('QuotaExceededError'); mem[k] = v; },
    removeItem: (k) => { delete mem[k]; },
  };
  const calls = [];
  A.UI = new Proxy({}, { get: (t, k) => (...a) => { calls.push(k); } });
  const { Settings, Game } = A;
  // the switches: defaults, the shake they leave, and one key shared with the sound settings
  if (Settings.shake !== true || Settings.calm !== false || Settings.haptics !== true || Settings.bigCtl !== false) err(`comfort: defaults should be shake on, calm off, haptics on, big controls off: ${JSON.stringify(Settings)}`);
  const k3 = [A.shakeK()]; Settings.calm = true; k3.push(A.shakeK()); Settings.shake = false; k3.push(A.shakeK()); Settings.shake = true; Settings.calm = false;
  if (k3.join() !== '1,0.4,0') err(`comfort: shake strength should be 1 / 0.4 under Reduce Motion / 0 with Screen Shake off, got ${k3}`);
  mem['embervale.settings'] = JSON.stringify({ sfx: false, music: true, volume: 0.5 });
  Settings.calm = true; A.saveSettings(); Settings.calm = false;
  let kept = JSON.parse(mem['embervale.settings']);
  if (kept.sfx !== false || kept.volume !== 0.5 || kept.calm !== true || kept.shake !== true) err(`comfort: saving the switches should keep the sound settings: ${mem['embervale.settings']}`);
  A.SFX.enabled = true; A.SFX.saveSettings(); kept = JSON.parse(mem['embervale.settings']);
  if (kept.sfx !== true || kept.calm !== true) err(`comfort: saving the sound should keep the switches: ${mem['embervale.settings']}`);
  const back = A.loadSettings();
  if (back.calm !== true || back.shake !== true || 'sfx' in back) err(`comfort: the switches should load back, and only they: ${JSON.stringify(back)}`);
  mem['embervale.settings'] = '[1,2]';
  if (A.saveSettings() !== true || JSON.parse(mem['embervale.settings']).shake !== true) err('comfort: a mangled settings key is written over cleanly');

  // a hero in the world
  const ch = A.newCharacter('Saver', 'human', 'warrior', '#fff', '#000'); ch.level = 8; ch.intro = true;
  if (!A.storeCharacter(ch) || !A.loadCharacters().some((c) => c.id === ch.id)) err('save: a new hero should be stored');
  const scr = Object.keys(SCREENS).find((id) => !SCREENS[id].cave && !SCREENS[id].safe);
  Object.assign(Game, { mode: 'play', t: 10, units: [], projectiles: [], ground: [], timers: [], drops: [], fx: [], particles: [], texts: [], waves: [], screen: SCREENS[scr], screenState: { [scr]: { dead: {}, gathered: {} } }, plats: [], ropes: [], playT: 0 });
  Object.assign(Game, { saveBad: false, stale: false, seqSeen: ch.saveSeq || 0, lastSaveAt: 0, bakAt: 0, saveT: 0, paused: false });
  const p = A.makePlayer(ch); Game.player = p;
  const stored = () => JSON.parse(mem['embervale.v1']).chars.find((c) => c.id === ch.id);
  Game.save();
  if (stored().saveSeq !== 1 || stored().saveBy !== A.SAVE_SESSION || Game.saveBad || !mem['embervale.v1.bak']) err(`save: a save counts itself, marks this page and keeps a copy of the store: ${JSON.stringify({ seq: stored().saveSeq, bad: Game.saveBad, bak: !!mem['embervale.v1.bak'] })}`);
  p.hp = 0; Game.save();
  if (stored().hp !== Math.round(p.st.maxHp * 0.5)) err(`save: a fallen hero is kept at half health, not none: ${stored().hp}`);
  p.hp = p.st.maxHp;
  // a write that fails: said on screen, tried again in 10 s, and the next good one says so
  calls.length = 0; quota = 0; Game.save(); quota = Infinity;
  if (!Game.saveBad || Game.saveT !== 10 || !calls.includes('saveFail') || calls.includes('saveOk')) err(`save: a failed write should show and retry in 10 s: ${JSON.stringify({ bad: Game.saveBad, t: Game.saveT, calls })}`);
  if ('embervale.v1.bak' in mem) err('save: a full store gives up the kept copy first');
  calls.length = 0; Game.save();
  if (Game.saveBad || !calls.includes('saveOk') || stored().saveSeq !== 3) err(`save: the next good write clears the notice: ${JSON.stringify({ bad: Game.saveBad, calls, seq: stored().saveSeq })}`);
  // room for the store is made by dropping the copy
  Game.bakAt = 0; Game.save(); // a fresh copy (the last minute's was dropped)
  // the grown store fits beside everything but the copy
  ch.pad = 'x'.repeat(4000); quota = used() + 4100 - Math.floor(mem['embervale.v1.bak'].length / 2); Game.bakAt = Date.now(); calls.length = 0; Game.save(); quota = Infinity; delete ch.pad;
  if (Game.saveBad || 'embervale.v1.bak' in mem || !stored().pad) err(`save: a store with no room left drops its kept copy and saves: ${JSON.stringify({ bad: Game.saveBad, bak: 'embervale.v1.bak' in mem })}`);
  Game.save();
  // a store that no longer reads: the kept copy stands in, and the unreadable one is set aside
  const other = A.newCharacter('Other', 'dwarf', 'priest', '#fff', '#000');
  Game.bakAt = 0; A.storeCharacter(other); Game.save(); // the copy now holds both heroes
  mem['embervale.v1'] = '{"chars":[{"id":"x"'; // cut off mid-write
  const ids = A.loadCharacters().map((c) => c.id).sort().join();
  if (ids !== [ch.id, other.id].sort().join()) err(`save: an unreadable store falls back on the kept copy: ${ids}`);
  const third = A.newCharacter('Third', 'elf', 'mage', '#fff', '#000');
  A.storeCharacter(third);
  if (mem['embervale.v1.broken'] !== '{"chars":[{"id":"x"' || A.loadCharacters().length !== 3) err('save: the unreadable store is set aside, and the heroes written back whole');
  A.deleteCharacter(third.id);
  if (A.loadCharacters().some((c) => c.id === third.id) || JSON.parse(mem['embervale.v1.bak']).chars.some((c) => c.id === third.id)) err('save: a deleted hero leaves the kept copy too');
  // another tab or window saves the same hero: this page stops saving it
  const all = JSON.parse(mem['embervale.v1']), mine = all.chars.find((c) => c.id === ch.id);
  if (A.savedElsewhere(mine, Game.seqSeen)) err('save: this page\'s own save is not another tab\'s');
  mine.saveSeq = Game.seqSeen + 1; mine.saveBy = 'another-tab'; mine.level = 9;
  const raw = JSON.stringify(all);
  Game.checkStale(JSON.stringify(Object.assign({}, all, { chars: [Object.assign({}, mine, { saveSeq: Game.seqSeen })] })));
  if (Game.stale) err('save: an older save of the hero elsewhere does not take it over');
  mem['embervale.v1'] = raw; calls.length = 0; Game.save();
  if (!Game.stale || !calls.includes('saveStale') || stored().level !== 9 || stored().saveBy !== 'another-tab') err(`save: a newer save from another tab stops this one: ${JSON.stringify({ stale: Game.stale, calls, lvl: stored().level })}`);
  Game.stale = false; Game.seqSeen = mine.saveSeq; Game.save();
  if (Game.stale || stored().saveBy !== A.SAVE_SESSION) err('save: once caught up, this page saves again');
  mine.saveSeq = Game.seqSeen + 2; Game.checkStale(JSON.stringify(all));
  if (!Game.stale) err('save: hearing of a newer save from another tab stops this one');
  Game.stale = false;
  // an old save with no count loads and saves
  const old = A.newCharacter('Old', 'human', 'rogue', '#fff', '#000'); old.intro = true; A.storeCharacter(old);
  Game.player = A.makePlayer(old); Game.seqSeen = old.saveSeq || 0; Game.save();
  if (JSON.parse(mem['embervale.v1']).chars.find((c) => c.id === old.id).saveSeq !== 1 || Game.stale) err('save: a hero saved before the count starts it at 1');
  // the paused world stands still
  Game.player = p; const t0 = Game.t; Game.paused = true; Game.update(0.5);
  if (Game.t !== t0) err('pause: a paused world does not move');
  Game.paused = false; Game.update(0.5);
  if (!(Game.t > t0)) err('pause: an unpaused world moves');

  // the pause follows the windows; the game pauses itself when it leaves the screen; on a phone the
  // menu button opens the menu in a fight
  const B = loadGame([...CORE, 'js/ui.js']);
  B.Input = { left: false, right: false, jumpPressed: false, touch: false };
  B.Store.get = (k, f) => f; B.Store.set = () => true;
  const U = B.UI, opened = [];
  U.openWin = (n) => { opened.push(n); U.wins[n] = {}; U.syncPause(); };
  B.Game.mode = 'play'; B.Game.t = 50;
  U.wins = {}; U.syncPause(); const pz = [B.Game.paused];
  for (const w of ['menu', 'keys', 'intro', 'bags', 'npc']) { U.wins = { [w]: {} }; U.syncPause(); pz.push(B.Game.paused); }
  U.wins = {}; U.storyOn = true; U.syncPause(); pz.push(B.Game.paused); U.storyOn = false;
  B.Game.mode = 'title'; U.wins = { menu: {} }; U.syncPause(); pz.push(B.Game.paused); B.Game.mode = 'play';
  if (pz.join() !== 'false,true,true,true,false,false,true,false') err(`pause: the menu, key bindings, welcome and story pause, nothing else does: ${pz}`);
  const hp = { alive: true, auras: [], target: null, combatT: -99 }; B.Game.player = hp;
  const auto = (setup) => { U.wins = {}; opened.length = 0; setup(); U.autoPause(); return opened.join(); };
  const ap = [auto(() => {}), auto(() => { U.wins.death = {}; }), auto(() => { U.wins.npc = {}; }), auto(() => { hp.alive = false; }), auto(() => { hp.alive = true; U.storyOn = true; }), auto(() => { U.storyOn = false; U.wins.keys = {}; }), auto(() => { U.wins.intro = {}; }), auto(() => { U.wins.menu = {}; })];
  if (ap.join('|') !== 'menu||menu|||||') err(`pause: leaving the screen opens the menu (over a dialog too), but never over death, a fallen hero, the story, key bindings, help or the menu itself: ${ap.join('|')}`);
  U.wins = { npc: {} }; opened.length = 0; U.autoPause();
  if (!B.Game.paused || opened.join() !== 'menu') err('pause: the shade pulled down while talking to someone out in the wild pauses the world');
  // help opened from the menu goes back to the menu, by Esc too
  const ca = U.closeAll; U.closeAll = () => { U.wins = {}; };
  U.wins = { intro: { _back: 'menu' } }; opened.length = 0; U.escape();
  const back1 = opened.join(); U.wins = { intro: { _back: null } }; opened.length = 0; U.escape();
  if (back1 !== 'menu' || opened.length) err(`pause: Esc in help opened from the menu goes back to the menu, help from the welcome does not: ${back1} / ${opened}`);
  U.closeAll = ca;
  // the way home waits out a fight, and the menu says so instead of a refusal hidden behind it
  {
    const q = {}, mw = { classList: { add() {} }, querySelector: (k) => (q[k] = q[k] || { onclick: null }) };
    const rm = [B.UI.drawBust, B.UI.bindSettings];
    B.UI.drawBust = () => {}; B.UI.bindSettings = () => {};
    B.Game.player = { name: 'P', level: 9, alive: true, auras: [], target: null, combatT: 49 }; B.UI.wins = { menu: mw }; B.Game.t = 50;
    B.UI.renderMenu(); const inFight = q['.wb'].innerHTML;
    B.Game.player.combatT = -99; B.UI.renderMenu(); const calm = q['.wb'].innerHTML;
    if (!/id="m-unstuck" disabled>Return to Town<small>after the fight<\/small>/.test(inFight) || /m-unstuck" disabled/.test(calm) || /after the fight/.test(calm)) err('pause: Return to Town is grey in a fight and says why');
    [B.UI.drawBust, B.UI.bindSettings] = rm; B.UI.wins = {}; B.Game.player = hp;
  }
  B.Input.touch = true; hp.combatT = 49; U.wins = {}; opened.length = 0; U.escape();
  if (opened.join() !== 'menu') err('pause: on a phone in a fight the menu button opens the menu');
  B.Input.touch = false; hp.target = { id: 't' }; U.wins = {}; opened.length = 0; const st = B.setTarget; B.setTarget = (u, t) => { u.target = t; }; U.escape(); B.setTarget = st;
  if (opened.length || hp.target) err('pause: on a keyboard Esc in a fight first lets go of the target');
  const sh = U.settingsHTML();
  if (!/data-c="shake"/.test(sh) || !/data-c="calm"/.test(sh)) err('comfort: the settings offer Screen Shake and Reduce Motion');
}

// ---------------------------------------------------------------- the phone HUD's guidance
{
  const CORE = ['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js'];
  const Q = loadGame([...CORE, 'js/ui.js']);
  Q.Input = { left: false, right: false, jumpPressed: false, touch: false };
  Q.Store.get = (k, f) => f; Q.Store.set = () => true;
  const { Game, SCREENS: S, QUESTS: QS, NPCS: N } = Q, U = Q.UI;
  const ch = Q.newCharacter('Way', 'human', 'mage', '#fff', '#000'); ch.level = 30;
  const p = Q.makePlayer(ch); Game.player = p; Game.units = [];
  p.done = new Set(Object.keys(QS)); // every sealed door open
  const at = (id) => { Game.screen = S[id]; Q.questStepReset(); };
  // every objective is found somewhere in the world (never only in the Rift or the Heroic halls), and
  // following the tracker's way line from the quest giver's door reaches it, one screen less each step
  let walked = 0;
  for (const q of Object.values(QS)) {
    for (let i = 0; i < (q.obj || []).length; i++) {
      const ts = Q.objTargets(q, i);
      if (!ts.length) { err(`way: ${q.id} objective ${i} is found nowhere`); continue; }
      if (ts.some((id) => S[id].rift || S[id].heroic)) err(`way: ${q.id} objective ${i} points into the Rift or the Heroic halls`);
      p.quests[q.id] = { prog: q.obj.map((o, k) => (k < i ? o.n : 0)) };
      let cur = N[q.giver].screen, st;
      at(cur); st = Q.questStep(p, q);
      if (!st) { err(`way: no road from ${q.giver}'s ${cur} to ${q.id} objective ${i}`); delete p.quests[q.id]; continue; }
      for (let n = st.hops; n > 0; n--) {
        const sc = S[cur], next = st.how === 'left' ? sc.left : st.how === 'right' ? sc.right : st.how === 'door' ? st.door.to : null;
        if (!next) { err(`way: ${q.id} at ${cur}: a step '${st.how}' leads nowhere`); break; }
        cur = next; at(cur); const s2 = Q.questStep(p, q);
        if (!s2 || s2.hops !== n - 1) { err(`way: ${q.id} at ${cur}: one step on should leave ${n - 1}, got ${s2 && s2.hops}`); break; }
        st = s2;
      }
      if (st.how !== 'here' || st.hops !== 0 || !ts.includes(cur)) err(`way: ${q.id} objective ${i} should end on a target, ended at ${cur} (${st.how})`);
      walked++;
      delete p.quests[q.id];
    }
  }
  if (walked < 100) err(`way: too few objectives walked (${walked})`);
  // a quest done with its work points to the one who takes it in; a delivery too
  const kq = Object.values(QS).find((q) => !q.daily && q.obj && q.obj.length === 1 && q.obj[0].t === 'kill');
  p.quests[kq.id] = { prog: [kq.obj[0].n] };
  if (Q.questTargets(p, kq).join() !== N[Q.questFinisher(kq)].screen) err(`way: a complete quest should point to its finisher's screen, got ${Q.questTargets(p, kq)}`);
  at(N[Q.questFinisher(kq)].screen);
  if ((Q.questStep(p, kq) || {}).how !== 'here') err('way: at the finisher\'s screen the way line says here');
  delete p.quests[kq.id];
  const dq = Object.values(QS).find((q) => !q.obj && q.to);
  if (dq) { p.quests[dq.id] = { prog: [] }; if (Q.questTargets(p, dq).join() !== N[dq.to].screen) err('way: a delivery points to the one it goes to'); delete p.quests[dq.id]; }
  // a sealed door stays shut on the way until its quest is done
  const sealedAt = Object.keys(S).find((id) => (S[id].objects || []).some((o) => o.t === 'door' && o.needs));
  const sealed = S[sealedAt].objects.find((o) => o.t === 'door' && o.needs);
  const done0 = p.done; p.done = new Set();
  if (Q.questLinks(p, sealedAt).some((l) => l.to === sealed.to)) err(`way: the sealed door at ${sealedAt} should be no road before ${sealed.needs}`);
  p.done = done0;
  if (!Q.questLinks(p, sealedAt).some((l) => l.to === sealed.to)) err(`way: the door at ${sealedAt} opens once ${sealed.needs} is done`);
  // the Rift's rooms and the Heroic halls are no road, and inside them there is no way line
  if (Object.keys(S).some((id) => Q.questLinks(p, id).some((l) => S[l.to].rift || S[l.to].heroic))) err('way: no road leads into the Rift or the Heroic halls');
  const fq = Object.values(QS).find((q) => !q.daily && q.obj && q.obj.every((o) => o.t === 'kill') && Q.objTargets(q, 0).every((id) => S[id].zone === 'starfall'));
  p.quests[fq.id] = { prog: fq.obj.map(() => 0) };
  at('rift1');
  if (Q.questStep(p, fq) !== null) err('way: inside the Rift the tracker shows no way');
  // far from a target, a town the hero knows that lies 3+ screens nearer is named (✈); none known, none named
  const home = N[Object.values(QS).find((q) => q.giver && S[N[q.giver].screen].zone === 'brightvale').giver].screen;
  p.hubs = new Set([home]); at(home);
  const far = Q.questStep(p, fq);
  if (!far || far.hops < 5 || far.fly) err(`way: from Brightvale to Starfall with no town known there should be no ✈: ${JSON.stringify(far && { hops: far.hops, fly: far.fly })}`);
  p.hubs = new Set(Q.HUBS); at(home);
  const fly = Q.questStep(p, fq);
  if (!fly || !fly.fly || !Q.HUBS.includes(fly.fly)) err(`way: with the towns known a far target names one to travel to: ${JSON.stringify(fly && { hops: fly.hops, fly: fly.fly })}`);
  else {
    const reach = Q.questReach(p, home), toStable = Math.min(...Q.stableScreens().map((id) => (reach[id] ? reach[id][0] : 99))), r = Q.questReach(p, fly.fly)[fly.target];
    if (!r || toStable + r[0] > fly.hops - 3) err(`way: the walk to a stable and on from the town named should be 3+ screens shorter (${toStable} + ${r && r[0]} vs ${fly.hops})`);
  }
  delete p.quests[fq.id];
  // no flight that is no faster than the road: 5 screens east from the Eastern Road to the Old Graveyard,
  // the Abbey's stable 4 west, Hollowmere 2 from the graveyard
  const gq = Object.values(QS).find((q) => q.obj && Q.objTargets(q, 0)[0] === 'gw5');
  p.quests[gq.id] = { prog: gq.obj.map(() => 0) }; p.hubs = new Set(['bv1', 'gw3']); at('bv5');
  const gs = Q.questStep(p, gq);
  if (!gs || gs.how !== 'right' || gs.hops !== 5 || gs.fly) err(`way: from the Eastern Road the graveyard is walked, not flown to: ${JSON.stringify(gs && { how: gs.how, hops: gs.hops, fly: gs.fly })}`);
  // the way line: the arrow, where it leads and how far; a flight, when there is one, under it
  const wl = U.questWay(p, gq);
  at(home); p.hubs = new Set(Q.HUBS); p.quests[fq.id] = { prog: fq.obj.map(() => 0) };
  const wf = U.questWay(p, fq), fs = Q.questStep(p, fq);
  if (wl !== '<div class="tq-w">→ Old Graveyard · 5 away</div>' || !wf.includes(`· ${fs.hops} away</div><div class="tq-w">✈ Faster: fly to ${S[fs.fly].name}</div>`)) err(`way: the way line reads ${wl} / ${wf}`);
  delete p.quests[fq.id]; delete p.quests[gq.id];
  // the tracker's order: ready to hand in, then work on this screen, then the nearest
  const zq = Object.values(QS).filter((q) => !q.daily && q.obj && q.obj.length === 1 && q.obj[0].t === 'kill' && S[N[q.giver].screen].zone === 'greywood').slice(0, 3);
  if (zq.length === 3) {
    p.quests = {};
    for (const q of zq) p.quests[q.id] = { prog: [0] };
    const [a, b, c] = zq;
    at(Q.objTargets(c, 0)[0]);
    p.quests[a.id].prog = [a.obj[0].n];
    const o = Q.trackerOrder(p);
    if (o[0] !== a.id || o[1] !== c.id) err(`tracker: the quest to hand in first, then the one whose work is here: ${o} (${a.id}, ${c.id})`);
    p.quests = {};
  }
  // notices: where a fourth one goes (the tiers showing, oldest first)
  const room = [Q.toastRoom([1, 2], 1), Q.toastRoom([1, 2, 3], 1), Q.toastRoom([2, 3, 3], 1), Q.toastRoom([3, 2, 2], 2), Q.toastRoom([3, 3, 3], 3), Q.toastRoom([2, 1, 1], 3)];
  if (room.join() !== ',0,-1,1,0,1') err(`toasts: room should be none needed, oldest of the lowest, dropped, oldest of the lowest... got ${room.join()}`);
  if (Q.TOAST.tier.level !== 3 || Q.TOAST.tier.gold !== 2 || (Q.TOAST.tier.quest || 1) !== 1 || !(Q.TOAST.life[3] > Q.TOAST.life[2] && Q.TOAST.life[2] > Q.TOAST.life[1])) err('toasts: the weightier the tier, the longer it stays');
  // pushed down (a ribbon, the moment, a target), the notices end above the log and the coach: what does
  // not fit gives way, a fading one first, then the oldest of the lowest tier
  const row = (tier, fade) => ({ tier, h: 21, fade: !!fade });
  const fits = [Q.toastsFit([row(1), row(2), row(2)], 176, 300, 3), Q.toastsFit([row(2), row(1), row(3)], 262, 310, 3), Q.toastsFit([row(3), row(2, true), row(1)], 262, 310, 3), Q.toastsFit([row(2), row(2), row(1)], 286, 300, 3), Q.toastsFit([row(1)], 290, 300, 3)];
  if (fits.map((f) => f.join('.')).join('|') !== '|1|1|2.0.1|0') err(`toasts: what gives way when they are pushed down: ${fits.map((f) => f.join('.')).join('|')}`);
  // the level-up moment: levels from one grant of experience are told as one
  let d = Q.mergeDing(null, 11, { str: 2, sta: 1 }, { hp: 20, training: ['Fireball'], quests: 2, swift: false });
  d = Q.mergeDing(d, 12, { str: 1, int: 3 }, { hp: 22, training: ['Fireball', 'Frost Ring'], quests: 1, swift: true });
  if (d.to !== 12 || d.gains.str !== 3 || d.gains.int !== 3 || d.hp !== 42 || d.training.join() !== 'Fireball,Frost Ring' || d.quests !== 3 || !d.swift) err(`level-up: merged wrong: ${JSON.stringify(d)}`);
  if (Q.statGainText({ str: 3, sta: 2 }) !== '+3 Strength, +2 Stamina') err(`level-up: stat line ${Q.statGainText({ str: 3, sta: 2 })}`);
  const ups = [], toasts = [], lv = U.levelUp, to = U.toast;
  U.levelUp = (l, g, info) => ups.push([l, g, info]); U.toast = (m) => toasts.push(m);
  const lp = Q.makePlayer(Object.assign(Q.newCharacter('Ding', 'orc', 'warrior', '#fff', '#000'), { intro: true })); Game.player = lp;
  Game.screen = S.sf1; Game.texts = [];
  Q.giveXP(lp, Q.xpToNext(1) + Q.xpToNext(2) + 1);
  if (ups.length !== 2 || ups[1][0] !== 3 || typeof ups[1][1] !== 'object' || !(ups[1][2].hp > 0) || !Array.isArray(ups[1][2].training)) err(`level-up: two levels tell UI.levelUp twice, with the gains and what they brought: ${JSON.stringify(ups)}`);
  if (toasts.length) err(`level-up: what a level brings is in the moment, not in toasts: ${toasts}`);
  U.levelUp = lv; U.toast = to;
  // ...and UI.levelUp shows one moment for a run of them, once the run is in
  const shown = [], sd = U.showDing, lg = U.log;
  U.showDing = function () { shown.push(this._ding); this._ding = null; }; U.log = () => {}; U.hud = {};
  for (let l = 2; l <= 30; l++) U.levelUp(l, { sta: 1 }, { hp: 10 });
  await new Promise((r) => setTimeout(r, 5));
  if (shown.length !== 1 || shown[0].to !== 30 || shown[0].hp !== 290 || shown[0].gains.sta !== 29) err(`level-up: 29 levels at once should show one moment, for level 30: ${JSON.stringify(shown)}`);
  U.showDing = sd; U.log = lg; U.hud = null; clearTimeout(U._dingT); U._dingT = 0;
  // at the cap the experience bar points to the endgame: the Rift, then the Heroic gate, then the next tier
  const eg = Q.makePlayer(Object.assign(Q.newCharacter('End', 'elf', 'priest', '#fff', '#000'), { level: 29 }));
  const steps = [Q.endgameStep(eg)];
  eg.level = 30; steps.push(Q.endgameStep(eg));
  eg.riftTier = 1; steps.push(Q.endgameStep(eg));
  eg.ch.heroicUntil = Date.now(); steps.push(Q.endgameStep(eg));
  const riftAt = steps[1] && steps[1].screen, gateAt = steps[2] && steps[2].screen;
  if (steps[0] !== null) err('endgame: below the cap there is no pointer');
  if (!riftAt || !(S[riftAt].objects || []).some((o) => o.kind === 'riftgate')) err(`endgame: first the Rift's gate: ${JSON.stringify(steps[1])}`);
  if (!gateAt || !(S[gateAt].objects || []).some((o) => o.heroic)) err(`endgame: then the Heroic gate: ${JSON.stringify(steps[2])}`);
  if (!steps[3] || steps[3].screen !== riftAt || !/tier 2/.test(steps[3].text)) err(`endgame: then the Rift's next tier: ${JSON.stringify(steps[3])}`);
  // the end of the story is shown once a hero, and never again to one who has handed it in
  const vp = Q.makePlayer(Q.newCharacter('Vic', 'human', 'rogue', '#fff', '#000'));
  const seen = [Q.victorySeen(vp)]; vp.ch.vhalorDown = true; seen.push(Q.victorySeen(vp));
  const old = Q.makePlayer(Q.newCharacter('Old', 'human', 'rogue', '#fff', '#000')); old.done.add(Object.keys(QS).find((k) => QS[k].final)); seen.push(Q.victorySeen(old));
  if (seen.join() !== 'false,true,true') err(`victory: seen once a hero (old saves that handed in the last quest have seen it): ${seen}`);
  // the map's marks: ◆ where an active quest's work is, ! where a quest waits, ? where one is handed in
  const mp = Q.makePlayer(Object.assign(Q.newCharacter('Map', 'human', 'mage', '#fff', '#000'), { level: 8 }));
  Game.player = mp;
  const wq = Object.values(QS).find((q) => !q.daily && q.obj && q.obj[0].t === 'kill' && Q.questStatus(mp, q) === 'available' && S[N[q.giver].screen].zone === 'brightvale');
  Q.acceptQuest(mp, wq.id);
  const cq = Object.values(QS).find((q) => q !== wq && !q.daily && q.obj && Q.questStatus(mp, q) === 'available' && S[N[Q.questFinisher(q)].screen].zone === 'brightvale');
  mp.quests[cq.id] = { prog: cq.obj.map((o) => o.n) };
  const mk = Q.mapMarks(mp), cellOf = (id) => (S[id].cave ? Q.caveExit(S[id]) : id);
  if (!Q.objTargets(wq, 0).some((id) => mk.cells[cellOf(id)] && mk.cells[cellOf(id)].obj)) err(`map: ◆ where ${wq.id}'s work is`);
  if (!(mk.cells[N[Q.questFinisher(cq)].screen] || {}).turn) err(`map: ? where ${cq.id} is handed in`);
  if (!Object.values(mk.cells).some((c) => c.avail)) err('map: ! where a quest waits');
  if (Object.entries(mk.cells).some(([id, c]) => c.avail && S[id].zone === 'scorchfield')) err('map: no ! on the other side\'s home ground');
}

// ---------------------------------------------------------------- the thumb: haptics, refusals, Large Controls, coach tips
{
  // haptics are sparing (each kind keeps its own gap), off with the Vibration switch, the app's own
  // first, and in a browser never a buzz for a plain press
  const H = loadGame();
  let T = 1e6; const D0 = H.Date;
  H.Date = class extends D0 { static now() { return T; } };
  const nat = []; H.window.EmbervaleNative = { haptic: (k) => nat.push(k) };
  H.Settings.haptics = true;
  const hr = [H.haptic('tap'), H.haptic('tap')]; T += 79; hr.push(H.haptic('tap')); T += 2;
  hr.push(H.haptic('tap'), H.haptic('reject'), H.haptic('confirm')); T += 300;
  hr.push(H.haptic('confirm')); T += 101;
  hr.push(H.haptic('confirm'), H.haptic('boom'));
  if (hr.join() !== 'true,false,false,true,true,true,false,true,false' || nat.join() !== 'tap,tap,reject,confirm,confirm') err(`haptics: each kind keeps its own gap (tap 80 ms, confirm 400 ms), no unknown kinds: ${hr} / ${nat}`);
  H.Settings.haptics = false; T += 1000;
  if (H.haptic('heavy') || nat.length !== 5) err('haptics: the Vibration switch turns them all off');
  H.Settings.haptics = true; delete H.window.EmbervaleNative; T += 1000;
  const vib = []; H.navigator = { vibrate: (ms) => vib.push(ms) };
  const web = [H.haptic('tap'), H.haptic('reject'), H.haptic('heavy')];
  if (web.join() !== 'false,true,true' || vib.join() !== '12,25') err(`haptics: a browser buzzes for a refusal and a heavy blow, never for a plain press: ${web} / ${vib}`);
  H.Date = D0; delete H.navigator;
  if (!H.COMFORT.haptics || H.COMFORT.bigCtl) err('comfort: Vibration starts on, Large Controls off');
  // Large Controls: 1.1 to 1.2 times, more on a small screen; off, the controls keep their size
  const ks = [H.ctlScale(1, false), H.ctlScale(0.5, false), H.ctlScale(1, true), H.ctlScale(0.8, true), H.ctlScale(0.4, true)];
  if (ks[0] !== 1 || ks[1] !== 1 || ks[2] !== 1.1 || !(ks[3] > 1.1 && ks[3] < 1.2) || ks[4] !== 1.2) err(`comfort: Large Controls scale ${ks}`);

  const CORE = ['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js'];
  const Q = loadGame([...CORE, 'js/ui.js', 'js/ui_intro.js']);
  Q.Input = { left: false, right: false, jumpPressed: false, touch: false };
  Q.Store.get = (k, f) => f; Q.Store.set = () => true;
  const { Game } = Q, U = Q.UI;
  // a refusal: its words once, a mash of it only ticks, and the buzzer at most once in 1.5 s
  const st = { msg: null, at: -1e9, buzz: -1e9 };
  const cues = [['A', 0], ['A', 500], ['B', 800], ['B', 2000], ['B', 3600], ['A', 3700], ['A', 5300]].map(([m, t]) => Q.errorCue(st, m, t));
  if (cues.join() !== 'buzz,again,tick,again,buzz,tick,buzz') err(`refusals: mashed ones tick, the buzzer waits 1.5 s: ${cues}`);
  U.hud = null; const n0 = U.errN || 0; U.error('No'); U.error('No');
  if (U.errN !== n0 + 2) err('refusals: every refusal is counted (a press that was refused buzzes, not taps)');
  // a cooldown just over: a ring from 4 s, a bell too from 15 s, only as it reaches 0
  const pings = [Q.readyPing(0.3, 0, 20), Q.readyPing(0.3, 0, 8), Q.readyPing(0.3, 0, 2), Q.readyPing(0, 0, 20), Q.readyPing(1, 0.5, 20)];
  if (pings.join() !== '2,1,0,0,0' || Q.READY.ring !== 4 || Q.READY.bell !== 15) err(`ready: ring from 4 s, bell from 15 s, as the cooldown ends: ${pings}`);
  // the settings: Vibration where a phone can, Large Controls on a touch screen only
  const opts = () => (U.settingsHTML().match(/data-c="(\w+)"/g) || []).map((s) => s.slice(8, -1));
  const desk = opts(); Q.Input.touch = true; Q.navigator = { vibrate() {} }; const phone = opts(); Q.Input.touch = false; delete Q.navigator;
  if (desk.includes('bigCtl') || desk.includes('haptics') || !phone.includes('bigCtl') || !phone.includes('haptics')) err(`comfort: Vibration and Large Controls on a phone only: ${desk} / ${phone}`);

  // coach tips: a new hero gets them, one who played before the coach came does not; each once
  const ch = Q.newCharacter('Coach', 'human', 'mage', '#fff', '#000');
  if (ch.taught.tip !== 1 || !Q.coachDue(ch, 'quest')) err('coach: a new hero gets the tips');
  const vet = Object.assign(Q.newCharacter('Vet', 'human', 'rogue', '#fff', '#000'), { intro: true }); delete vet.taught;
  Q.coachStart(vet);
  const vet2 = Object.assign(Q.newCharacter('Vet2', 'human', 'rogue', '#fff', '#000'), { intro: true, taught: { wolfstun: 1 } }); delete vet2.taught.tip;
  Q.coachStart(vet2);
  const mid = Object.assign(Q.newCharacter('Mid', 'human', 'rogue', '#fff', '#000'), { intro: false, taught: {} }); Q.coachStart(mid);
  if (Q.coachDue(vet, 'quest') || Q.coachDue(vet2, 'quest') || vet2.taught.wolfstun !== 1 || !Q.coachDue(mid, 'quest')) err('coach: a hero from an old save who has played gets no tips (the danger warnings kept); one on the welcome does');
  // every tip is one short line, for a phone and for a keyboard, and there are few kinds
  const ids = Object.keys(Q.COACH);
  if (ids.length > Q.COACH_MAX) err(`coach: at most ${Q.COACH_MAX} kinds of tip, there are ${ids.length}`);
  for (const id of ids) for (const t of [true, false]) { const s = Q.coachText(id, t); if (!s || s.length > 64) err(`coach: ${id} (${t ? 'touch' : 'keys'}) should be one short line: ${s}`); }
  if (Q.coachText('potion', true) === Q.coachText('potion', false) || Q.coachText('rope', true) === Q.coachText('rope', false)) err('coach: the potion and rope tips name the key on a keyboard');
  // one at a time, in turn; a tip that cannot wait cuts in; each shows once a hero, for COACH_LIFE ms of play
  const pool = {};
  const fake = () => { const cls = new Set(); return { textContent: '', offsetWidth: 0, dataset: {}, children: [], cls, classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, querySelector: (s) => pool[s] || (pool[s] = fake()), querySelectorAll: () => [] }; };
  U.hud = fake(); U.root = fake(); U.storyOn = false; U._coach = null; U._coachQ = [];
  const pill = U.hud.querySelector('#coach'), tq = U.hud.querySelector('#tracker .tq-w');
  const p = Q.makePlayer(ch); Game.player = p; Game.paused = false;
  const seen = [], tick = (s) => { U.coachTick(s); const c = U._coach; if (c && seen[seen.length - 1] !== c.id) seen.push(c.id); };
  if (!U.coach('quest') || U.coach('quest')) err('coach: a tip waits once in the queue');
  tick(0.016);
  if (pill.textContent !== Q.coachText('quest', false) || !pill.cls.has('show') || !tq.cls.has('coached') || !ch.taught['tip:quest']) err('coach: the quest tip shows, its tracker glows, and it is marked as seen');
  U.coach('rope'); U.coach('gear');
  tick(4);
  U.coach('potion'); // cannot wait: the quest tip has had 4 s, so it is not shown again
  if ((U._coach || {}).id !== 'potion') err('coach: low health cuts in at once');
  Game.paused = true; tick(10); Game.paused = false;
  if ((U._coach || {}).id !== 'potion') err('coach: a tip waits out the pause');
  for (let i = 0; i < 40; i++) tick(0.5);
  if (seen.join() !== 'quest,potion,rope,gear' || U._coach || pill.cls.has('show') || tq.cls.has('coached')) err(`coach: one at a time, in turn, then gone: ${seen}`);
  U.coach('gear'); U.coach('quest');
  if (U._coachQ.length) err('coach: a tip is shown once a hero');
  // one cut short at its start comes back after the urgent one
  const ch2 = Q.newCharacter('Two', 'orc', 'warrior', '#fff', '#000'); Game.player = Q.makePlayer(ch2); seen.length = 0;
  U.coach('mark'); tick(0.016); tick(1); U.coach('potion'); for (let i = 0; i < 40; i++) tick(0.5);
  if (seen.join() !== 'mark,potion,mark') err(`coach: a tip cut short at its start shows again after: ${seen}`);
  // a tip waiting for one hero is not shown to the next
  seen.length = 0; Game.player = Q.makePlayer(Q.newCharacter('Three', 'elf', 'priest', '#fff', '#000'));
  U.coach('rope'); Game.player = Q.makePlayer(Q.newCharacter('Four', 'elf', 'priest', '#fff', '#000'));
  for (let i = 0; i < 4; i++) tick(0.5);
  if (seen.length) err(`coach: a tip waiting for another hero is dropped: ${seen}`);
  Game.player = Q.makePlayer(vet);
  if (U.coach('quest')) err('coach: a veteran gets none');
  // a tip waits, and one showing steps aside with its time held, while something else has the eye: the
  // level-up moment, a map's ribbon, any window
  {
    let T = 1000; Q.performance = { now: () => T };
    Game.player = Q.makePlayer(Q.newCharacter('Held', 'human', 'mage', '#fff', '#000')); seen.length = 0;
    U.bannerLockT = T + 3800; U.coach('quest'); tick(1);
    const waited = !U._coach; T += 4000; tick(0.016);
    const shownAfter = (U._coach || {}).id === 'quest' && pill.cls.has('show') && !pill.cls.has('held');
    tick(1); const left0 = U._coach.left;
    U.wins = { npc: {} }; tick(3); const held = pill.cls.has('held') && U._coach.left === left0 && !tq.cls.has('coached');
    U.wins = {}; tick(0.016); const back = !pill.cls.has('held') && tq.cls.has('coached');
    U.bannerUntil = T + 3200; tick(2); const banner = pill.cls.has('held') && Math.abs(U._coach.left - (left0 - 16)) < 1;
    T += 3300; for (let i = 0; i < 12; i++) tick(0.5);
    if (!waited || !shownAfter || !held || !back || !banner || U._coach) err(`coach: a tip waits out the level-up moment, a window and a ribbon, its time held: ${JSON.stringify({ waited, shownAfter, held, back, banner, left: U._coach && U._coach.left })}`);
    U.bannerLockT = 0; U.bannerUntil = 0; delete Q.performance;
  }
  if (Q.COACH.gear.win !== 'bags' || !/Equip/.test(Q.coachText('gear', true))) err('coach: the gear tip says a tap opens its options (Equip), and ends once the bags are open');
  // the ◆ tip waits until a creature a quest needs shows its plate (and so its mark)
  {
    const mp = Q.makePlayer(Q.newCharacter('Mark', 'human', 'warrior', '#fff', '#000')); mp.x = 100;
    const mq = Object.values(Q.QUESTS).find((q) => !q.daily && q.obj && q.obj[0].t === 'kill' && !Array.isArray(q.obj[0].m));
    mp.quests[mq.id] = { prog: [0] };
    const mob = Q.makeMob(mq.obj[0].m, 1, 700, null); Game.units = [mob]; Game.player = mp;
    const far = Q.questMarkShown(mp); mob.x = 260; const near = Q.questMarkShown(mp); mob.x = 700; mob.hp = mob.st.maxHp - 1; const hurt = Q.questMarkShown(mp);
    mob.hp = mob.st.maxHp; mob.x = 260; delete mp.quests[mq.id]; const none = Q.questMarkShown(mp);
    if (far || !near || !hurt || none) err(`coach: the ◆ tip waits for a needed creature's plate: ${[far, near, hurt, none]}`);
    Game.units = [];
  }
  // the low-health tip needs a healing potion the hero can drink
  const pp = Q.makePlayer(Q.newCharacter('Pots', 'human', 'warrior', '#fff', '#000'));
  const hpId = Object.keys(Q.POTIONS).find((k) => Q.POTIONS[k].type === 'hp' && Q.POTIONS[k].req <= 1), mpId = Object.keys(Q.POTIONS).find((k) => Q.POTIONS[k].type === 'mp');
  const hiId = Object.keys(Q.POTIONS).find((k) => Q.POTIONS[k].type === 'hp' && Q.POTIONS[k].req > 1);
  pp.bags = pp.bags.map(() => null); const hasPot = [Q.hasHpPotion(pp)];
  pp.bags[2] = Q.makePotion(mpId); hasPot.push(Q.hasHpPotion(pp));
  pp.bags[3] = Q.makePotion(hiId); hasPot.push(Q.hasHpPotion(pp));
  pp.bags[4] = Q.makePotion(hpId); hasPot.push(Q.hasHpPotion(pp));
  if (hasPot.join() !== 'false,false,false,true') err(`coach: a healing potion to drink (not mana, not above the level): ${hasPot}`);
  U.hud = null; U.root = null;
}

// the endgame: experience at level 30 feeds the shared Legend ranks, which each level-30 hero spends
// its own way; Heir's Boon speeds an alt's creature experience only; the wardens post two of up to
// four bounties each half-day, and at level 30 a bounty pays as one of the last land's
{
  const C = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  C.Input = { left: false, right: false, jumpPressed: false };
  let store = {};
  C.Store.get = (k, f) => (k in store ? JSON.parse(store[k]) : f); C.Store.set = (k, v) => { store[k] = JSON.stringify(v); return true; };
  const { Game, LEGEND } = C;
  const world = () => {
    Game.mode = 'play'; Game.t = 100; Game.units = []; Game.projectiles = []; Game.ground = []; Game.timers = []; Game.drops = []; Game.fx = []; Game.particles = []; Game.texts = []; Game.objects = [];
    Game.screen = { id: 'sim', zone: 'starfall' }; Game.screenState = { sim: { dead: {}, gathered: {} } }; Game.plats = [];
  };
  const hero = (cls, L, id) => { world(); const ch = C.newCharacter('T', 'human', cls, '#fff', '#000'); ch.level = L; if (id) ch.id = id; const p = C.makePlayer(ch); p.x = 400; Game.player = p; C.legendStart(p); return p; };
  const fresh = () => { store = {}; C.Chron.data = null; };
  // the numbers
  if (C.legendNeed(0) !== 15000 || C.legendNeed(10) !== 20000 || LEGEND.max !== 50 || LEGEND.trackCap * Object.keys(LEGEND.tracks).length <= LEGEND.max) err('Legend ranks: 15,000 XP and 500 more a rank, 50 ranks, and more track room than ranks (a choice)');
  // below the cap experience levels the hero as ever; the rest of the level that reaches 30 is kept
  fresh();
  let p = hero('mage', 29);
  C.giveXP(p, C.xpToNext(29) + 5000);
  let L = C.Chron.get();
  if (p.level !== 30 || p.xp !== 0 || L.lxp !== Math.round((C.xpToNext(29) + 5000) * 1.05) - C.xpToNext(29) || L.lrank !== 0) err(`the experience past level 30 should become Legend experience: level ${p.level}, xp ${p.xp}, legend ${L.lrank}/${L.lxp}`);
  // at the cap every point of it goes to the Legend bar, a rank at a time, shared by the Chronicle
  fresh(); p = hero('mage', 30); L = C.Chron.get();
  C.giveXP(p, 20000); // (a human: 21,000)
  if (L.lrank !== 1 || L.lxp !== 6000 || C.legendUnspent(p) !== 1) err(`20,000 XP at level 30 should make Legend rank 1 with 6,000 over, got ${L.lrank}/${L.lxp}`);
  if (!Game.texts.some((t) => /Legend XP/.test(t.text))) err('Legend experience shows as it is earned');
  // spending: only at the cap, only what there is, at most 15 in a track; a rank adds its effect
  const hp0 = p.st.maxHp;
  if (!C.legendSpend(p, 'vigor', 1) || p.ch.legend.vigor !== 1 || p.st.maxHp <= hp0 || Math.abs(p.T.hp - 0.01) > 1e-9) err(`a rank of Vigor should add 1% health: ${hp0} -> ${p.st.maxHp}`);
  if (C.legendSpend(p, 'vigor', 1) || C.legendSpend(p, 'might', 1) || C.legendUnspent(p) !== 0) err('a hero spends no more points than the Legend ranks give');
  // a free respec, out of combat only
  p.combatT = Game.t; if (C.legendSpend(p, 'vigor', -1)) err('Legend points cannot be taken back in combat');
  p.combatT = -99; if (!C.legendSpend(p, 'vigor', -1) || p.ch.legend.vigor !== 0 || p.st.maxHp !== hp0 || C.legendUnspent(p) !== 1) err('a Legend point taken back out of combat is free to spend again');
  if (C.legendSpend(p, 'vigor', -1)) err('a track cannot go below nothing');
  L.lrank = 40;
  for (let i = 0; i < 20; i++) C.legendSpend(p, 'precision', 1);
  if (p.ch.legend.precision !== LEGEND.trackCap || Math.abs(p.T.crit - 0.06) > 1e-9 || Math.abs(p.T.scrit - 0.06) > 1e-9) err(`Precision stops at 15 ranks (+6% critical strike): ${p.ch.legend.precision}, ${p.T.crit}`);
  C.legendSpend(p, 'might', 1); C.legendSpend(p, 'fortune', 1);
  if (Math.abs(p.T.dmg - 0.01) > 1e-9 || Math.abs(p.T.heal - 0.01) > 1e-9 || Math.abs(p.T.fortune - 0.02) > 1e-9) err('Might adds damage and healing, Fortune its 2% a rank');
  // Fortune: more Rift Shards (and more of a cache's gold)
  for (let i = 0; i < 9; i++) C.legendSpend(p, 'fortune', 1); // 10 ranks: +20%
  const sh = p.shards || 0; C.giveShards(p, 10, true);
  if (p.shards !== sh + 12) err(`ten ranks of Fortune turn 10 shards into 12, got ${p.shards - sh}`);
  // its share of a small grant is kept to the fraction: a rank of Fortune adds up on a champion's 2
  // shards and an elite's 3 too (a hundred grants of 3 at +2%: six more in all)
  p.ch.legend.fortune = 1; C.recalcPlayer(p, true); p.ch.fortuneRem = 0;
  let got3 = 0; for (let i = 0; i < 100; i++) { const s0 = p.shards; C.giveShards(p, 3, true); got3 += p.shards - s0; }
  if (got3 !== 306) err(`one rank of Fortune on a hundred grants of 3 shards should pay 306, got ${got3}`);
  // no taking back inside the Rift (where Fortune would be put on for the cache alone); putting in is fine
  Game.rift = { tier: 5, mods: [], won: true };
  if (C.legendSpend(p, 'fortune', -1) || p.ch.legend.fortune !== 1 || C.legendHold(p) !== 'inside the Rift') err('Legend points cannot be taken back inside the Rift');
  Game.rift = null;
  if (C.legendHold(p) || !C.legendSpend(p, 'fortune', -1) || !C.legendSpend(p, 'fortune', 1)) err('outside the Rift and out of combat a Legend point comes back out');
  p.ch.legend.fortune = 10; C.recalcPlayer(p, true);
  // another hero: the ranks are shared, the spending is its own, and below 30 nothing applies
  const ch2 = C.newCharacter('U', 'human', 'mage', '#fff', '#000'); ch2.level = 30; ch2.legend = { might: 15 };
  const p2 = C.makePlayer(ch2);
  if (C.legendUnspent(p2) !== 25 || Math.abs(p2.T.dmg - 0.15) > 1e-9) err(`a second level-30 hero spends the same 40 ranks its own way: ${C.legendUnspent(p2)} left, dmg ${p2.T.dmg}`);
  const ch3 = C.newCharacter('V', 'human', 'mage', '#fff', '#000'); ch3.level = 20; ch3.legend = { might: 15 };
  const p3 = C.makePlayer(ch3);
  if ((p3.T.dmg || 0) !== 0 || C.legendUnspent(p3) !== 0 || C.legendSpend(p3, 'might', 1)) err('below level 30 Legend ranks neither apply nor can be spent');
  if (C.makePlayer(C.newCharacter('W', 'human', 'mage', '#fff', '#000')).T.dmg) err('an old save (no ch.legend) gets nothing from Legend ranks');
  // the last rank, and then every 25,000 Legend XP is ten shards
  L.lrank = LEGEND.max - 1; L.lxp = 0; p.ch.legend = {}; C.recalcPlayer(p, true);
  const s0 = p.shards; C.legendXP(p, C.legendNeed(LEGEND.max - 1) + LEGEND.overflow * 2 + 100);
  if (L.lrank !== LEGEND.max || L.lxp !== 100 || p.shards !== s0 + 2 * LEGEND.overflowShards) err(`past rank 50 Legend experience pays shards: rank ${L.lrank}, over ${L.lxp}, shards +${p.shards - s0}`);
  // spent beyond the ranks there are (a Chronicle cleared on its own): given back on entering the world
  L.lrank = 2; p.ch.legend = { might: 5 }; C.legendStart(p);
  if (C.legendSpent(p.ch) !== 0) err('Legend points spent beyond the ranks there are should be given back');
  // the Chronicle keeps them, and an old Chronicle reads as rank 0
  C.Chron.save(); C.Chron.data = null;
  if (C.Chron.get().lrank !== 2) err('Legend ranks are saved with the Chronicle');
  store = { 'embervale.chronicle': JSON.stringify({ ach: {}, rep: {} }) }; C.Chron.data = null;
  if (C.Chron.get().lrank !== 0 || C.Chron.get().lxp !== 0) err('an old Chronicle starts at Legend rank 0');
  // Rift creatures give more with each tier
  fresh(); p = hero('warrior', 30); L = C.Chron.get();
  Game.screen = { id: 'sim', zone: 'rift', rift: 1 }; Game.rift = { tier: 10, mods: [], zones: [], t0: 0, won: false, looted: false };
  const rm = C.makeMob(Object.keys(C.MOBS).find((k) => !C.MOBS[k].rank && C.MOBS[k].arch === 'wolf'), 30, 450, null); rm.riftMob = true; rm.threat = new Map([[p, 1]]); Game.units.push(rm);
  const lx = L.lxp; C.killUnit(rm, p);
  if (L.lxp - lx !== Math.round(Math.round(C.killXP(30, 'normal', 30) * 1.5) * 1.05)) err(`a tier-10 Rift creature is worth half again as much: ${L.lxp - lx}`);
  Game.rift = null;
  // Heir's Boon: on once the player has a level-30 hero, for creatures only, and only below 30
  fresh(); p = hero('rogue', 12, 'alt');
  if (Game.heir || C.heirBoon(p) !== 1) err('no Heir\'s Boon without a level-30 hero');
  store['embervale.v1'] = JSON.stringify({ chars: [{ id: 'main', level: 30 }, { id: 'alt', level: 12 }] });
  C.legendStart(p);
  if (!Game.heir || C.heirBoon(p) !== C.HEIR_BOON) err('a level-30 hero in the list gives the others Heir\'s Boon');
  store['embervale.v1'] = JSON.stringify({ chars: [{ id: 'alt', level: 30 }] });
  C.legendStart(p);
  if (Game.heir) err('a hero is not its own heir');
  fresh(); C.Chron.get().ach.level30 = 1; p = hero('rogue', 12, 'alt2');
  if (!Game.heir) err('the level-30 deed gives Heir\'s Boon');
  const mk = () => { const m = C.makeMob(Object.keys(C.MOBS).find((k) => !C.MOBS[k].rank && C.MOBS[k].arch === 'wolf'), 12, 450, null); m.threat = new Map([[p, 1]]); Game.units.push(m); return m; };
  let x0 = p.xp; C.killUnit(mk(), p);
  const boonXP = p.xp - x0;
  Game.heir = false; x0 = p.xp; C.killUnit(mk(), p);
  const plainXP = p.xp - x0;
  if (boonXP !== Math.round(Math.round(C.killXP(12, 'normal', 12) * C.HEIR_BOON) * 1.05) || plainXP !== Math.round(C.killXP(12, 'normal', 12) * 1.05)) err(`Heir's Boon adds half to creature experience: ${boonXP} against ${plainXP}`);
  Game.heir = true; p.level = 30;
  if (C.heirBoon(p) !== 1) err('Heir\'s Boon ends at level 30');
  p.level = 12;
  const q0 = Object.values(C.QUESTS).find((q) => !q.daily && q.lvl === 12);
  if (C.questRewards(p, q0).xp !== C.questXP(q0, 12)) err('Heir\'s Boon leaves quest experience as it was');
  // bounties: up to four per warden, ids kept (the most common two are still _0 and _1), six or eight to slay
  const daily = Object.values(C.QUESTS).filter((q) => q.daily);
  const hubs = [...new Set(daily.map((q) => q.hub))];
  if (hubs.length !== C.HUBS.length || hubs.some((h) => !h)) err('every bounty names its warden\'s town');
  for (const h of hubs) {
    const qs = daily.filter((q) => q.hub === h).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (qs.length < 3 || qs.length > 4 || qs.some((q, i) => q.id !== `daily_${h}_${i}`)) err(`${h}: bounties should be daily_${h}_0.. up to _3, got ${qs.map((q) => q.id)}`);
    for (const q of qs) if (![6, 8].includes(q.obj[0].n) || !q.text.includes(q.obj[0].n === 8 ? 'eight' : 'six')) err(`${q.id}: a bounty asks for six or eight and says so`);
    const off = C.bountyOffer(h);
    if (off.length !== C.DAILY_PER_DAY || off.some((id) => !qs.some((q) => q.id === id)) || C.bountyOffer(h) !== off) err(`${h}: the warden posts ${C.DAILY_PER_DAY} of its own bounties, the same all half-day`);
  }
  if (C.QUESTS.daily_bv1_0.obj[0].m !== 'vale_hornet' || C.QUESTS.daily_bv1_1.obj[0].m !== 'scarecrow') err('the first two bounties of a town keep their creatures (old saves hold them)');
  // what is not posted is hidden, but one already taken goes on; at level 30 a bounty pays Legend experience
  p = hero('warrior', 10);
  const bv = daily.filter((q) => q.hub === 'bv1'), posted = C.bountyOffer('bv1');
  for (const q of bv) { const s = C.questStatus(p, q); if (posted.includes(q.id) ? s !== 'available' : s !== 'off') err(`${q.id}: ${s} though ${posted.includes(q.id) ? '' : 'not '}posted`); }
  const notPosted = bv.find((q) => !posted.includes(q.id));
  p.quests[notPosted.id] = { prog: [0] };
  if (C.questStatus(p, notPosted) !== 'active') err('a bounty taken before it was taken down goes on');
  if (C.npcQuests(p, 'warden_bv1').available.some((q) => !posted.includes(q.id))) err('a warden offers only the bounties posted');
  p = hero('warrior', 30);
  const capXP = C.questRewards(p, C.QUESTS.daily_bv1_0).xp;
  if (capXP !== C.questXP(Object.assign({}, C.QUESTS.daily_bv1_0, { lvl: C.LEVEL_CAP - 2 }), 30) || capXP < 7000) err(`a bounty at level 30 pays as a level-28 one: ${capXP}`);
  if (C.questRewards(hero('warrior', 5), C.QUESTS.daily_bv1_0).xp !== C.questXP(C.QUESTS.daily_bv1_0, 5)) err('below 30 a bounty pays as before');
  for (const n of [100, 250]) if (!C.ACH_BY_ID['bounty' + n]) err(`a deed for ${n} bounties`);
  if (C.ACH_BY_ID.bounty250.title !== 'the Warden-Sworn') err('the 250-bounty deed carries its title');
  // the quest markers ask every frame: once the half-day's offer is drawn, asking again makes no Date
  // or string (todayKey is called only when the board turns over at noon or midnight)
  {
    const realKey = C.todayKey, RealDate = C.Date; let calls = 0, off = 0;
    C.todayKey = () => { calls++; return realKey(); };
    for (const h of hubs) C.bountyOffer(h);
    calls = 0;
    for (let i = 0; i < 50; i++) { for (const h of hubs) C.bountyOffer(h); for (const q of bv) C.questStatus(p, q); }
    if (calls) err(`asking for the bounties posted made ${calls} todayKey calls once the offer was drawn`);
    // half a day on, the board turns over: a new draw, and only then
    C.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + off); } static now() { return RealDate.now() + off; } };
    off = 12.5 * 3600e3;
    C.bountyOffer('bv1');
    if (calls !== 1) err(`the board turns over once at noon or midnight: ${calls} draws`);
    C.bountyOffer('bv1'); C.bountyOffer('sf1');
    if (calls !== 2) err(`after the turn-over each town draws once: ${calls} draws`);
    C.Date = RealDate; C.todayKey = realKey;
  }
}

// the Rift's clock and ledger (a par, medals, tiers opened two or three at a time, best times, a head
// start for a newcomer), empowerment of worn gear, the Nine Paths and what Chronicle points buy
{
  const C = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  C.Input = { left: false, right: false, jumpPressed: false };
  let store = {};
  C.Store.get = (k, f) => (k in store ? JSON.parse(store[k]) : f); C.Store.set = (k, v) => { store[k] = JSON.stringify(v); return true; };
  const { Game, RIFT, EMPOWER } = C;
  const world = () => {
    Game.mode = 'play'; Game.t = 100; Game.units = []; Game.projectiles = []; Game.ground = []; Game.timers = []; Game.drops = []; Game.fx = []; Game.particles = []; Game.texts = []; Game.objects = [];
    Game.screen = { id: 'sim', zone: 'starfall' }; Game.screenState = { sim: { dead: {}, gathered: {} } }; Game.plats = [];
  };
  const hero = (cls, L, id) => { world(); const ch = C.newCharacter('T', 'human', cls, '#fff', '#000'); ch.level = L; if (id) ch.id = id; const p = C.makePlayer(ch); p.x = 400; Game.player = p; C.legendStart(p); return p; };
  const fresh = () => { store = {}; C.Chron.data = null; };
  // a run of `tier` won after `secs` seconds, its cache opened (emp: paid to be empowered)
  const clear = (p, tier, secs, emp) => { Game.rift = { tier, mods: [], zones: [], t0: 0, wonT: secs, won: true, looted: false, empowered: !!emp }; const sh = p.shards || 0; C.riftOpenCache(p, { x: 400 }); return p.shards - sh; };
  // the climb: steep up to the knee (tier 8), gentler after it, never easier from one tier to the next
  {
    const near = (a, b) => Math.abs(a - b) < 1e-9, s1 = C.riftScale(1), s8 = C.riftScale(RIFT.knee), s20 = C.riftScale(RIFT.maxTier);
    if (s1.hp !== 1 || s1.dmg !== 1) err('Rift tier 1 fights as the world does');
    if (!near(s8.hp, 1 + RIFT.hp * (RIFT.knee - 1)) || !near(s8.dmg, 1 + RIFT.dmg * (RIFT.knee - 1))) err(`Rift tier ${RIFT.knee}: ${JSON.stringify(s8)}`);
    if (!near(s20.hp, s8.hp + RIFT.hpLate * (RIFT.maxTier - RIFT.knee)) || !near(s20.dmg, s8.dmg + RIFT.dmgLate * (RIFT.maxTier - RIFT.knee))) err(`Rift tier ${RIFT.maxTier}: ${JSON.stringify(s20)}`);
    if (!(RIFT.hpLate < RIFT.hp && RIFT.dmgLate < RIFT.dmg && RIFT.knee > 1 && RIFT.knee < RIFT.maxTier)) err('the Rift climbs steeply to its knee and gently after it');
    for (let t = 2; t <= RIFT.maxTier; t++) { const a = C.riftScale(t - 1), b = C.riftScale(t); if (!(b.hp > a.hp && b.dmg > a.dmg)) err(`Rift tier ${t} should be harder than tier ${t - 1}`); }
    if (!(s8.dmg > 1.8 && s8.dmg < 2 && s20.dmg < 2.3 && s20.hp > 3.8 && s20.hp < 4.2)) err(`Rift scaling moved: tier 8 ${JSON.stringify(s8)}, tier 20 ${JSON.stringify(s20)} (rerun RIFT=scan in tools/fightsim.mjs)`);
  }
  // the medals: inside par bronze, inside three quarters silver, inside half gold
  for (const [s, m] of [[RIFT.par * 0.5, 3], [RIFT.par * 0.5 + 1, 2], [RIFT.par * 0.75, 2], [RIFT.par * 0.75 + 1, 1], [RIFT.par, 1], [RIFT.par + 1, 0]]) if (C.riftMedal(s) !== m) err(`a clear in ${s}s should earn medal ${m}, got ${C.riftMedal(s)}`);
  fresh(); let p = hero('mage', 30, 'm1'); let L = C.Chron.get();
  if (C.riftUnlocked(p) !== 1 || JSON.stringify(L.riftTimes) !== '{}' || JSON.stringify(L.riftMedal) !== '{}') err('a new player starts the Rift at tier 1 with an empty ledger');
  // gold opens three tiers; the clear is written in the ledger; three empowerment attempts
  let got = clear(p, 1, 170);
  if (C.riftUnlocked(p) !== 4 || p.ch.riftOpen !== 4 || p.riftTier !== 1) err(`a gold clear of tier 1 should open tier 4: ${C.riftUnlocked(p)}`);
  if (L.riftMedal[1] !== 3 || L.riftTimes[1].t !== 170 || L.riftTimes[1].cls !== 'mage' || L.riftTimes[1].name !== 'T') err(`the ledger keeps tier 1's medal and best clear: ${JSON.stringify(L.riftTimes[1])} ${L.riftMedal[1]}`);
  if (C.empowerLeft(p) !== EMPOWER.base || p.ch.emp.by[1] !== EMPOWER.base || C.empowerTier(p) !== 1) err(`a cache leaves ${EMPOWER.base} empowerment attempts of its tier: ${JSON.stringify(p.ch.emp)}`);
  if (!Game.timers.length) err('the empowerment window follows the cache');
  // a slower clear neither replaces the best time nor takes the medal away
  clear(p, 1, 400);
  if (L.riftTimes[1].t !== 170 || L.riftMedal[1] !== 3 || C.riftUnlocked(p) !== 4) err('a slower clear keeps the best time, the medal and the tiers opened');
  if (C.empowerLeft(p) !== 2 * EMPOWER.base || p.ch.emp.by[1] !== 2 * EMPOWER.base) err('attempts not used add up');
  // par never gates: over par the next tier still opens; a tier jumped to pays the first clear, one passed over does not
  const first = clear(p, 4, 999);
  if (C.riftUnlocked(p) !== 5 || first !== C.riftShards(4) * 2 || L.riftMedal[4]) err(`a clear over par still opens the next tier and pays a first clear double: open ${C.riftUnlocked(p)}, ${first} shards`);
  if (clear(p, 2, 200) !== C.riftShards(2)) err('a tier passed over gives no first-clear bonus');
  if (L.riftMedal[2] !== 2 || C.riftUnlocked(p) !== 5) err('silver on a lower tier is written down and opens nothing new');
  clear(p, 19, 100);
  if (C.riftUnlocked(p) !== RIFT.maxTier || p.ch.riftOpen !== RIFT.maxTier) err('the tiers opened stop at the last');
  // a newcomer starts at half the player's best tier; an empowered run pays one more attempt
  const p2 = hero('warrior', 30, 'w1');
  if (C.riftUnlocked(p2) !== 10 || L.riftBest !== 19) err(`a new level-30 hero starts at half the best tier: ${C.riftUnlocked(p2)}`);
  p2.money = EMPOWER.runCost(3) - 1; Game.rift = null;
  C.riftStart(p2, 3, true);
  if (Game.rift || p2.money !== EMPOWER.runCost(3) - 1) err('an empowered run that cannot be paid does not start');
  p2.money = EMPOWER.runCost(3) + 50; C.riftStart(p2, 3, true);
  if (!Game.rift || !Game.rift.empowered || p2.money !== 50) err(`an empowered run costs ${EMPOWER.runCost(3)}: ${p2.money} left`);
  if (EMPOWER.runCost(10) !== 120000 || EMPOWER.runCost(20) !== 200000) err('an empowered run costs 12 gold at tier 10 and 20 at tier 20');
  world(); clear(p2, 3, 300, true);
  if (C.empowerLeft(p2) !== EMPOWER.base + 1 || p2.ch.emp.by[3] !== EMPOWER.base + 1) err(`a stoked run leaves one more attempt: ${JSON.stringify(p2.ch.emp)}`);
  if (p2.ch.riftPaid) err('the stoking fee is settled once the cache is open');
  // the fee of a stoked run: back when a reload cut the run short, spent when the run is left or lost
  const fee = EMPOWER.runCost(3), sr0 = C.SCREENS.sr0;
  p2.money = fee; C.riftStart(p2, 3, true);
  if (p2.ch.riftPaid !== fee || p2.money !== 0) err(`a stoked run notes its fee: ${p2.ch.riftPaid}`);
  C.legendStart(p2); C.legendEnter(sr0);
  if (p2.money !== fee || p2.ch.riftPaid) err(`a run cut short by a reload gives the fee back: ${p2.money}`);
  C.riftStart(p2, 3, true); C.legendEnter(sr0);
  if (p2.money !== 0 || p2.ch.riftPaid || Game.rift) err('a stoked run left (or lost) keeps its fee');
  p2.money = fee; C.riftStart(p2, 3, false);
  if (p2.ch.riftPaid || p2.money !== fee) err('a run not stoked costs nothing and notes nothing');
  C.legendEnter(sr0);
  // a Chronicle and a hero from before the ledger
  store = { 'embervale.chronicle': JSON.stringify({ ach: {}, rep: {}, riftBest: 6 }) }; C.Chron.data = null;
  const old = C.makePlayer(Object.assign(C.newCharacter('O', 'human', 'rogue', '#fff', '#000'), { level: 30, riftTier: 6 }));
  if (C.riftUnlocked(old) !== 7 || JSON.stringify(C.Chron.get().riftTimes) !== '{}' || old.ch.riftOpen !== undefined || C.empowerLeft(old) !== 0) err('an old save reads as no ledger, no tiers opened by medals and no attempts');
  // the odds: rank n sure from tier 2n + 2, likely at 2n, a long shot below
  for (const [n, t, c] of [[1, 4, 1], [1, 2, 0.8], [1, 1, 0.4], [5, 12, 1], [5, 10, 0.8], [5, 9, 0.4], [5, 8, 0.15], [5, 7, 0.05], [9, 20, 1], [10, 20, 0.8], [10, 19, 0.4], [10, 18, 0.15], [10, 1, 0.05]]) if (C.empowerChance(n, t) !== c) err(`empowering to rank ${n} at tier ${t}: ${C.empowerChance(n, t)}, want ${c}`);
  // a rank writes +3% into the piece's stats, armor and damage; rank 0 puts it back exactly
  const wpn = C.genEquip({ ilvl: 31, q: 4, cls: 'warrior', slot: 'weapon', req: 30, rng: C.makeRng('emp-w') }), chest = C.genEquip({ ilvl: 31, q: 4, cls: 'warrior', slot: 'chest', req: 30, rng: C.makeRng('emp-c') });
  const was = JSON.stringify([wpn.stats, wpn.dmin, wpn.dmax, chest.stats, chest.armor]);
  C.empowerItem(wpn, 10); C.empowerItem(chest, 10);
  const k = 1 + EMPOWER.step * 10, sum = (o) => Object.values(o).reduce((a, v) => a + v, 0);
  if (wpn.emp !== 10 || wpn.dmin !== Math.round(wpn.base.dmin * k) || wpn.dmax !== Math.round(wpn.base.dmax * k) || chest.armor !== Math.round(chest.base.armor * k)
    || sum(chest.stats) !== sum(chest.base.stats) + Math.max(10, Math.round(sum(chest.base.stats) * EMPOWER.step * 10)) || Object.keys(chest.stats).some((s) => Math.abs(chest.stats[s] - chest.base.stats[s] * k) > 1)) err(`rank 10 adds 30% to stats, armor and weapon damage: ${JSON.stringify(chest.base.stats)} -> ${JSON.stringify(chest.stats)}`);
  if (!/Empowered 10\/10 \(\+30%\)/.test(C.itemTooltipHTML(chest, null))) err('an empowered piece says so in its tooltip');
  C.empowerItem(wpn, 0); C.empowerItem(chest, 0);
  if (JSON.stringify([wpn.stats, wpn.dmin, wpn.dmax, chest.stats, chest.armor]) !== was || wpn.emp || wpn.base || chest.base) err('rank 0 gives a piece back as it was');
  // every rank shows on a piece whose stats are small (a neck, a ring): their sum rises each rank, by
  // about 3% of it and at least a point, and no stat ever loses a point to a higher rank
  for (let i = 0; i < 40; i++) {
    const it = C.genEquip({ ilvl: 31, q: i % 2 ? 4 : 3, cls: C.CLASS_ORDER[i % 9], slot: i % 4 < 2 ? 'neck' : 'ring', req: 30, rng: C.makeRng('emp-s' + i) });
    let prev = JSON.parse(JSON.stringify(it.stats)), s0 = sum(prev);
    for (let r = 1; r <= EMPOWER.max; r++) {
      C.empowerItem(it, r);
      const now = sum(it.stats), want = s0 + Math.max(r, Math.round(s0 * EMPOWER.step * r));
      if (now !== want || Object.keys(prev).some((s) => it.stats[s] < prev[s])) { err(`${it.slot} ${JSON.stringify(it.base.stats)}: rank ${r} gives ${JSON.stringify(it.stats)} (sum ${now}, want ${want})`); break; }
      prev = Object.assign({}, it.stats);
    }
  }
  // an attempt: rolled at its own tier's odds, spent hit or miss, never on a full piece (an attempt
  // kept the old way, { n, tier }, reads as n of that tier)
  const p3 = hero('warrior', 30, 'w3'); p3.equip.chest = chest; C.recalcPlayer(p3, true);
  const arm0 = p3.st.armor;
  p3.ch.emp = { n: 3, tier: 2 };
  if (C.empowerLeft(p3) !== 3 || C.empowerTier(p3) !== 2 || p3.ch.emp.n !== undefined) err(`attempts kept the old way read as attempts of their tier: ${JSON.stringify(p3.ch.emp)}`);
  if (C.empowerTry(p3, 'chest', 0.79) !== 'up' || chest.emp !== 1 || C.empowerLeft(p3) !== 2 || p3.st.armor <= arm0) err(`an attempt under the odds empowers the piece and the hero: ${chest.emp}, ${arm0} -> ${p3.st.armor}`);
  if (C.empowerTry(p3, 'chest', 0.5) !== 'miss' || chest.emp !== 1 || C.empowerLeft(p3) !== 1) err('an attempt over the odds (rank 2 at tier 2: 15%) slips away and is spent');
  chest.emp = EMPOWER.max;
  if (C.empowerTry(p3, 'chest', 0) !== null || C.empowerLeft(p3) !== 1) err('a fully empowered piece takes no attempt');
  chest.emp = 1; p3.ch.emp.by = {};
  if (C.empowerTry(p3, 'chest', 0) !== null || C.empowerLeft(p3)) err('no attempts, no roll');
  // attempts keep the odds of the tier that left them, the best rolled first: a low run for a medal
  // does not spoil attempts from the top, nor does a top clear make a pile of low ones sure things
  world(); p3.riftTier = 19; clear(p3, 20, 400);
  for (let i = 0; i < 30; i++) clear(p3, 1, 400);
  if (C.empowerLeft(p3) !== 31 * EMPOWER.base || C.empowerTier(p3) !== 20 || p3.ch.emp.by[1] !== 30 * EMPOWER.base) err(`attempts are kept by tier: ${JSON.stringify(p3.ch.emp)}`);
  chest.emp = 7; // ranks 8 and 9 are sure at tier 20, rank 10 is 80%
  for (let i = 0; i < EMPOWER.base; i++) if (C.empowerTry(p3, 'chest', i < 2 ? 0.99 : 0.79) !== 'up') err(`a tier-20 attempt rolls at tier 20's odds (rank ${chest.emp + 1})`);
  if (C.empowerTier(p3) !== 1 || p3.ch.emp.by[20] !== undefined || chest.emp !== 10) err(`the tier-20 attempts went first: ${JSON.stringify(p3.ch.emp)}, rank ${chest.emp}`);
  chest.emp = 8;
  if (C.empowerTry(p3, 'chest', 0.06) !== 'miss' || C.empowerLeft(p3) !== 30 * EMPOWER.base - 1) err('tier-1 attempts keep tier 1\'s odds after a tier-20 clear');
  C.empowerItem(chest, 1); chest.emp = 1; p3.ch.emp.by = {};
  // the Riftwarden carries a bag piece's ranks to a plain worn piece of its kind, for shards
  const bagChest = C.genEquip({ ilvl: 31, q: 4, cls: 'warrior', slot: 'chest', req: 30, rng: C.makeRng('emp-b') }), plain = JSON.stringify(bagChest.stats);
  C.empowerItem(bagChest, 6); p3.bags[0] = bagChest;
  C.empowerItem(chest, 0); C.recalcPlayer(p3, true);
  let cs = C.empowerCarries(p3);
  if (cs.length !== 1 || cs[0].s !== 'chest' || cs[0].from !== bagChest) err(`one carry offered (bag chest to worn chest): ${cs.length}`);
  p3.shards = EMPOWER.moveCost - 1;
  if (C.empowerCarry(p3, cs[0]) || bagChest.emp !== 6) err('a carry costs shards');
  p3.shards = EMPOWER.moveCost + 4;
  if (!C.empowerCarry(p3, cs[0]) || chest.emp !== 6 || bagChest.emp || JSON.stringify(bagChest.stats) !== plain || p3.shards !== 4) err('a carry moves the ranks, puts the old piece back and takes the shards');
  if (C.empowerCarries(p3).length) err('an empowered worn piece takes no carry');
  const ring = C.genEquip({ ilvl: 31, q: 4, cls: 'warrior', slot: 'ring', req: 30, rng: C.makeRng('emp-r') }); C.empowerItem(ring, 2); p3.bags[1] = ring;
  p3.equip.ring = C.genEquip({ ilvl: 31, q: 3, cls: 'warrior', slot: 'ring', req: 30, rng: C.makeRng('emp-r1') }); p3.equip.ring2 = C.genEquip({ ilvl: 31, q: 3, cls: 'warrior', slot: 'ring', req: 30, rng: C.makeRng('emp-r2') });
  cs = C.empowerCarries(p3);
  if (cs.length !== 2 || !cs.every((c) => c.from === ring) || cs.map((c) => c.s).sort().join() !== 'ring,ring2') err('a ring can go to either finger');
  // the Nine Paths: reaching 30 counts the class; heroes already there count once, from the hero list
  fresh(); p = hero('priest', 29, 'pp');
  C.giveXP(p, C.xpToNext(29));
  L = C.Chron.get();
  if (L.n.cap_priest !== 1 || p.level !== 30) err('reaching level 30 counts the class for the Nine Paths');
  store = { 'embervale.v1': JSON.stringify({ chars: [{ id: 'a', cls: 'mage', level: 30 }, { id: 'b', cls: 'rogue', level: 30 }, { id: 'c', cls: 'hunter', level: 22 }] }) }; C.Chron.data = null;
  L = C.Chron.get();
  if (L.n.cap_mage !== 1 || L.n.cap_rogue !== 1 || L.n.cap_hunter || !L.n.capSeed) err('heroes already at 30 count for the Nine Paths once');
  L.n.cap_mage = 0; C.Chron.data = null; store['embervale.chronicle'] = JSON.stringify(Object.assign({}, L, { n: Object.assign({}, L.n, { cap_mage: 0 }) }));
  if (C.Chron.get().n.cap_mage !== 0) err('the hero list is read once, not at every load');
  const S = (n, cls, lvl) => ({ C: { n, ach: {}, kills: {} }, p: { cls: cls || 'warrior', level: lvl || 1 } });
  const A = (id) => C.ACH_BY_ID[id];
  const all9 = {}; for (const c of C.CLASS_ORDER) all9['cap_' + c] = 1;
  if (!A('path_paladin') || A('path_paladin').name !== 'Path of the Dawnknight' || !A('path_paladin').test(S({ cap_paladin: 1 })) || A('path_paladin').test(S({ cap_mage: 1 }))) err('a path deed for each class, by its name');
  if (!A('path_druid').test(S({}, 'druid', 30))) err('the hero at 30 counts for its own path');
  if (A('paths9').title !== 'of the Nine Paths' || A('paths9').aura !== 'aura_twilight' || !A('paths9').test(S(all9)) || A('paths9').test(S({ cap_mage: 1 })) || A('paths9').prog(S({ cap_mage: 1, cap_rogue: 1 }))[0] !== 2) err('The Nine Paths: every class at 30, a title and the Twilight Aura');
  // the Rift's medal deeds and deeper tiers
  const RS = (medal, best) => ({ C: { riftMedal: medal, riftBest: best || 0, n: {} } });
  const golds = (n) => { const o = {}; for (let t = 1; t <= n; t++) o[t] = 3; return o; };
  if (!A('rift_gold5').test(RS(golds(5))) || A('rift_gold5').test(RS(golds(4))) || !A('rift_gold20').test(RS(golds(20))) || A('rift_gold10').prog(RS(golds(7)))[0] !== 7) err('Swift Echoes count gold medals');
  if (A('rift_medals').title !== 'the Punctual' || A('rift_medals').test(RS(Object.assign(golds(19), { 20: 0 }))) || !A('rift_medals').test(RS(Object.assign(golds(19), { 20: 1 })))) err('the Punctual: a medal on every tier');
  if (A('rift20').title !== 'of the Deepest Echo' || A('rift20').pts !== 60 || A('rift12').pts !== 45 || A('rift15').pts !== 50 || !A('rift15').test(RS({}, 15))) err('deeds for tiers 12, 15 and 20');
  // the deeper the tier, the more a clear's deed is worth
  const riftPts = [1, 3, 5, 8, 10, 12, 15, 20].map((n) => A('rift' + n).pts);
  if (riftPts.some((v, i) => i && v <= riftPts[i - 1])) err(`a deeper Rift tier's deed is worth more: ${riftPts}`);
  // what Chronicle points buy: an aura or a title at each milestone, once, for every hero
  if (A('rep_all').desc !== 'Become the Champion of seven towns.') err('rep_all no longer says "with one hero" (renown is shared)');
  if (/renown points/.test(fs.readFileSync(new URL('../js/core/legend.js', import.meta.url), 'utf8'))) err('deeds are counted in Chronicle points');
  const meta = fs.readFileSync(new URL('../js/render/spellfxmeta.js', import.meta.url), 'utf8');
  for (const k in C.AURAS) {
    const src = C.TINTED_AURAS[k] ? C.TINTED_AURAS[k][0] : k;
    if (!new RegExp(`\\b${src}: \\{`).test(meta)) err(`aura ${k}: no painted strip ${src}`);
    if (!C.ACHS.some((a) => a.aura === k) && !C.CHRON_MILESTONES.some((m) => m.id === k)) err(`aura ${k} is given by no deed and no milestone`);
  }
  if (Object.keys(C.AURAS).length !== 9) err('nine auras');
  const total = C.ACHS.reduce((n, a) => n + a.pts, 0);
  if (C.CHRON_MILESTONES.some((m, i) => i && m.at <= C.CHRON_MILESTONES[i - 1].at) || C.CHRON_MILESTONES[C.CHRON_MILESTONES.length - 1].at > total) err(`milestones rise and the last is in reach (${total} points in all)`);
  fresh(); p = hero('mage', 30, 'cm'); L = C.Chron.get();
  let pts = 0; for (const a of C.ACHS) { if (pts >= 320) break; L.ach[a.id] = 1; pts += a.pts; }
  C.chronCheck(p);
  if (!L.cos.aura_frostflame || !L.cos.aura_gilded || L.cos.aura_seaglass || C.nextMilestone().id !== 'aura_seaglass') err(`at ${C.achPoints()} points the first two milestone auras are given`);
  p.ch.title = 'ms_chronicler';
  if (C.heroTitle(p.ch)) err('a milestone title is worn only once it is reached');
  for (const a of C.ACHS) L.ach[a.id] = 1;
  C.chronCheck(p);
  if (!C.CHRON_MILESTONES.every((m) => L.cos[m.id]) || C.nextMilestone() || C.heroTitle(p.ch) !== 'the Chronicler' || C.heroFullName(p.ch) !== 'T the Chronicler') err('every milestone given at full points, and its title worn');
  p.ch.title = 'ms_deeds';
  if (C.heroFullName(p.ch) !== 'T, Keeper of Deeds') err('a title that is not "the" or "of" follows a comma');
  // a reward's name in the toast and the Rewards bar: an aura by its name, a title in quotes
  if (C.milestoneName(C.CHRON_MILESTONES[0]) !== 'the Frostflame Aura' || C.milestoneName(C.CHRON_MILESTONES.find((m) => m.id === 'ms_chronicler')) !== 'the title \u201cthe Chronicler\u201d') err('milestone names read "the Frostflame Aura" and the title \u201cthe Chronicler\u201d');
}

// ---- the look ladder (js/data/looks.js): every weapon, shield and off-hand look sorted into five tiers
{
  const { LOOK_TIERS, LOOK_GRIPS, UNIQUE_LOOKS, UNIQUE_LIST } = G;
  const TYPES = ['sword', 'dagger', 'axe', 'mace', 'staff', 'bow', 'greatsword', 'greatmace', 'shield', 'orb'];
  const icon = (k) => new URL(`../assets/icons/${k}.webp`, import.meta.url);
  const heroSrc = fs.readFileSync(new URL('../js/render/hero.js', import.meta.url), 'utf8');
  // the size of a WebP, read from its header (plain, lossless or extended)
  const webpSize = (b) => {
    const f = b.toString('latin1', 12, 16);
    if (f === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (f === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  };
  if (Object.keys(LOOK_TIERS).join() !== TYPES.join()) err(`the ladder covers ${Object.keys(LOOK_TIERS)}, not the ten types`);
  const seen = new Map();
  for (const type of TYPES) {
    const tiers = LOOK_TIERS[type] || [];
    if (tiers.length !== 5) err(`ladder ${type}: ${tiers.length} tiers, not 5`);
    tiers.forEach((looks, i) => {
      if (looks.length < (i < 4 ? 5 : 4)) err(`ladder ${type} tier ${i + 1}: only ${looks.length} looks`);
      for (const k of looks) {
        if (seen.has(k)) err(`look ${k} is in the ladder twice (${seen.get(k)} and ${type} ${i + 1})`);
        seen.set(k, `${type} ${i + 1}`);
        if (k.replace(/\d+$/, '') !== type) err(`look ${k} is listed under ${type}`);
        for (const f of type === 'shield' ? [k, k + '_back'] : [k]) {
          if (!fs.existsSync(icon(f))) { err(`look ${f}: no painting in assets/icons`); continue; }
          const [w, h] = webpSize(fs.readFileSync(icon(f)));
          if (Math.max(w, h) > 128) err(`look ${f}: ${w}x${h}, over 128 px`);
        }
        if (type === 'shield' || type === 'orb') continue;
        const g = LOOK_GRIPS[k];
        if (!g && !new RegExp(`\\b${k}: \\[`).test(heroSrc)) { err(`look ${k}: no grip and tip measured`); continue; }
        if (!g) continue;
        if (g.length !== (type === 'bow' ? 5 : 4) || g.some((v) => typeof v !== 'number' || v < -0.25 || v > 1.25)) err(`look ${k}: bad grip ${g}`);
        else if (Math.hypot(g[2] - g[0], g[3] - g[1]) < 0.3) err(`look ${k}: grip and tip are too close`);
        else if (type !== 'bow' && !(g[0] < g[2] && g[1] > g[3])) err(`look ${k}: not handle bottom-left, head top-right`);
      }
    });
  }
  for (const k in LOOK_GRIPS) if (!seen.has(k)) err(`grip for ${k}, which is in no tier`);
  // no painting of these types is left out of the ladder
  for (const f of fs.readdirSync(new URL('../assets/icons/', import.meta.url))) {
    const m = /^((?:sword|dagger|axe|mace|staff|bow|greatsword|greatmace|shield|orb)\d*)\.webp$/.exec(f);
    if (m && !seen.has(m[1])) err(`painting ${f} is in no tier of the ladder`);
  }
  // every named legendary weapon, shield and off-hand piece carries a fifth-tier look of its own kind
  const worn = new Map();
  for (const [id, name, slot, sub] of UNIQUE_LIST) {
    if (slot !== 'weapon' && slot !== 'offhand') continue;
    const k = UNIQUE_LOOKS[id];
    if (!k) { err(`legendary ${name}: no look`); continue; }
    if (!(LOOK_TIERS[sub] || [])[4] || !LOOK_TIERS[sub][4].includes(k)) err(`legendary ${name}: ${k} is not a fifth-tier ${sub}`);
    if (worn.has(k)) err(`legendaries ${name} and ${worn.get(k)} share the look ${k}`);
    worn.set(k, name);
  }
  for (const id in UNIQUE_LOOKS) if (!G.UNIQUES[id]) err(`a look for ${id}, which is no legendary`);

  // ---- which look an item wears: lookTier decides, the item's own number picks within the tier
  const { lookTier, lookTierOf, itemArtKey, genEquip, makeRng } = G;
  // the ladder itself: 1 for early common gear, a step up every seven levels or so and for a rare, 4 for an epic, 5 only for a legendary
  for (const [q, l, want] of [[1, 1, 1], [0, 5, 1], [2, 7, 1], [3, 7, 2], [1, 8, 2], [2, 14, 2], [3, 14, 3], [1, 15, 3], [2, 21, 3], [3, 21, 4], [1, 22, 4], [3, 30, 4], [4, 1, 4], [4, 32, 4], [5, 1, 5], [5, 32, 5]]) {
    if (lookTier({ q, ilvl: l }) !== want) err(`lookTier(q${q}, level ${l}) is ${lookTier({ q, ilvl: l })}, not ${want}`);
  }
  const SUBS = { weapon: ['sword', 'dagger', 'axe', 'mace', 'staff', 'bow', 'greatsword', 'greatmace'], offhand: ['shield', 'orb'] };
  const named = new Set(Object.values(UNIQUE_LOOKS)), shown = new Set(), count = {};
  for (const slot in SUBS) for (const sub of SUBS[slot]) for (let l = 1; l <= 32; l++) for (const q of [1, 2, 3, 4]) for (let i = 0; i < 24; i++) {
    const it = genEquip({ ilvl: l, q, slot, sub, rng: makeRng(`look-${sub}-${l}-${q}-${i}`) });
    const k = itemArtKey(it), t = lookTier(it);
    if (lookTierOf(k) !== t) { err(`${it.name} (level ${l}, q${q}) looks like ${k}, tier ${lookTierOf(k)}, not tier ${t}`); continue; }
    if (k.replace(/\d+$/, '') !== sub) err(`${it.name}: a ${sub} that looks like ${k}`);
    if (named.has(k)) err(`${it.name} wears ${k}, a named legendary's look`);
    // the same piece looks the same on every load (a save keeps its fields, not its look)
    if (itemArtKey(JSON.parse(JSON.stringify(it))) !== k) err(`${it.name}: its look changes on a reload`);
    shown.add(k); const c = (count[sub + t] ||= {}); c[k] = (c[k] || 0) + 1;
  }
  // every look of the first four tiers is worn by something, and none crowds out the rest of its tier
  for (const type of TYPES) for (let t = 1; t <= 4; t++) {
    const looks = LOOK_TIERS[type][t - 1], c = count[type + t] || {}, total = Object.values(c).reduce((a, b) => a + b, 0);
    for (const k of looks) {
      if (!shown.has(k)) err(`look ${k} (${type} tier ${t}) is never worn`);
      else if (c[k] / total > 2.2 / looks.length) err(`look ${k} is ${Math.round(100 * c[k] / total)}% of ${type} tier ${t} (${looks.length} looks)`);
    }
  }
  // early common gear is plain; a new hero's own weapon and shield are of the first tier
  for (const c of CLASS_ORDER) {
    const g = G.starterGear(c);
    for (const sl of ['weapon', 'offhand']) if (g[sl] && lookTierOf(itemArtKey(g[sl])) !== 1) err(`${c}: the recruit's ${g[sl].sub} looks like ${itemArtKey(g[sl])}, not a first-tier piece`);
  }
  // every named legendary wears its own look, for every class that can find it
  for (const [id, name, slot, sub, , , , cls] of UNIQUE_LIST) {
    if (slot !== 'weapon' && slot !== 'offhand') continue;
    for (const c of cls.split(' ')) for (const l of [20, 32]) {
      const it = genEquip({ ilvl: l, q: 5, cls: c, uq: id }), want = G.uniqueLook(id, c) || UNIQUE_LOOKS[id];
      if (it.uq !== id || itemArtKey(it) !== want) err(`${name} for a ${c} looks like ${itemArtKey(it)}, not ${want}`);
      if (itemArtKey(JSON.parse(JSON.stringify(it))) !== want) err(`${name} for a ${c}: its look changes on a reload`);
    }
  }
  // a second painting for a class: a fifth-tier look of the legendary's kind and element, for a class that finds it, worn by no other
  {
    const all = Object.values(UNIQUE_LOOKS);
    for (const id in G.UNIQUE_CLASS_LOOKS) for (const c in G.UNIQUE_CLASS_LOOKS[id]) {
      const u = G.UNIQUES[id], k = G.UNIQUE_CLASS_LOOKS[id][c];
      if (!u || !u.cls.includes(c)) err(`second look for ${id} and ${c}: no such legendary for that class`);
      else if (!LOOK_TIERS[u.sub][4].includes(k) || G.LOOK_ELEMENT[k] !== u.proc) err(`second look for ${u.name}: ${k} is not a fifth-tier ${u.sub} of ${u.proc}`);
      if (all.includes(k)) err(`second look ${k} is a named legendary's own`);
      all.push(k);
    }
  }
  // a legendary with no name of its own takes a spare fifth-tier look, never a named one's
  for (const type of TYPES) {
    const k = itemArtKey({ kind: 'equip', slot: type === 'shield' || type === 'orb' ? 'offhand' : 'weapon', sub: type, q: 5, ilvl: 30, name: 'Nameless ' + type });
    if (lookTierOf(k) !== 5 || (named.has(k) && LOOK_TIERS[type][4].some((x) => !named.has(x)))) err(`a nameless legendary ${type} looks like ${k}`);
  }
  // a look chosen in the wardrobe, and the look an old save stored on a piece, stay as they are
  if (itemArtKey({ kind: 'equip', slot: 'weapon', sub: 'sword', q: 1, ilvl: 1, look: 'sword4', name: 'x' }) !== 'sword4') err('a stored look is not kept');
  // themes: every themed look is on the ladder, every name's themes exist, and a themed name gets a look of its theme
  const { LOOK_THEMES, NAME_THEMES, LOOK_ELEMENT, ELEMENT_LIGHT, ORB_LIGHT, RECRUIT_LOOKS } = G;
  for (const th in LOOK_THEMES) for (const k of LOOK_THEMES[th]) if (!seen.has(k)) err(`theme ${th}: ${k} is not on the ladder`); else if (lookTierOf(k) === 5) err(`theme ${th}: ${k} is a fifth-tier look`);
  for (const [word, ths] of NAME_THEMES) for (const th of ths) if (!LOOK_THEMES[th]) err(`name word ${word}: no theme ${th}`);
  for (const [word, th] of [['Emberforged', 'fire'], ['Frostbitten', 'frost'], ['Thornwoven', 'nature'], ['Sunblessed', 'sun'], ["Ignaroth's", 'fire']]) {
    for (const sub of ['sword', 'greatsword', 'staff', 'bow', 'shield']) for (const i of [1, 2, 3]) {
      const k = itemArtKey({ kind: 'equip', slot: sub === 'shield' ? 'offhand' : 'weapon', sub, q: 3, ilvl: 24, name: `${word} Thing ${i}`, color: '#abc' });
      if (LOOK_TIERS[sub][3].some((x) => LOOK_THEMES[th].includes(x)) && !LOOK_THEMES[th].includes(k)) err(`a "${word}" ${sub} looks like ${k}, which is not of ${th}`);
    }
  }
  // every fifth-tier look has its element and a colour for it; a named legendary's matches its strike
  for (const type of TYPES) for (const k of LOOK_TIERS[type][4]) if (!ELEMENT_LIGHT[LOOK_ELEMENT[k]]) err(`fifth-tier look ${k}: no element`);
  for (const k in LOOK_ELEMENT) if (lookTierOf(k) !== 5) err(`element for ${k}, which is not a fifth-tier look`);
  for (const id in UNIQUE_LOOKS) if (LOOK_ELEMENT[UNIQUE_LOOKS[id]] !== G.UNIQUES[id].proc) err(`${G.UNIQUES[id].name}: strikes with ${G.UNIQUES[id].proc} but its look is of ${LOOK_ELEMENT[UNIQUE_LOOKS[id]]}`);
  for (const k in ORB_LIGHT) if (!LOOK_TIERS.orb.some((t) => t.includes(k)) || !/^#[0-9a-f]{6}$/.test(ORB_LIGHT[k][0]) || !(ORB_LIGHT[k][1] > 0 && ORB_LIGHT[k][1] <= 0.8)) err(`off-hand light ${k}: bad entry`);
  for (const k of LOOK_TIERS.orb[4]) if (!ORB_LIGHT[k]) err(`fifth-tier off-hand piece ${k} gives no light`);
  for (const sub in RECRUIT_LOOKS) if (lookTierOf(RECRUIT_LOOKS[sub]) !== 1 || RECRUIT_LOOKS[sub].replace(/\d+$/, '') !== sub) err(`recruit look ${RECRUIT_LOOKS[sub]} is not a first-tier ${sub}`);
  // a shield or an off-hand piece is called what its painting shows, in the item table's own words
  {
    const { LOOK_WORDS, LOOK_WORD, OFFHAND_NAMES, itemArtKey: art } = G;
    for (const sub of ['shield', 'orb']) {
      for (const w in LOOK_WORDS[sub]) if (!OFFHAND_NAMES[sub].includes(w)) err(`look word ${w}: not one of the ${sub} names`);
      for (const tier of LOOK_TIERS[sub]) for (const k of tier) if (!OFFHAND_NAMES[sub].includes(LOOK_WORD[k])) err(`${k}: no word for what it shows`);
      const words = OFFHAND_NAMES[sub];
      for (let lvl = 1; lvl <= 32; lvl++) for (let q = 0; q <= 4; q++) for (let n = 0; n < 12; n++) {
        const it = genEquip({ ilvl: lvl, q, slot: 'offhand', sub, rng: makeRng(`word-${sub}-${lvl}-${q}-${n}`) });
        const m = G.LOOK_WORD_RE.exec(it.name), said = m && (m[1] === 'Relic' ? 'Focus' : m[1]);
        if (said !== LOOK_WORD[art(it)] || /Focus of Focus/.test(it.name)) err(`${it.name} (level ${lvl}) shows ${art(it)}, a ${LOOK_WORD[art(it)]}`);
        if (art(JSON.parse(JSON.stringify(it))) !== art(it)) err(`${it.name}: its look changes when saved`);
      }
      // a piece named before its look was chosen takes a look of the kind its name says, where its tier has one
      for (const w of words) for (let lvl = 1; lvl <= 32; lvl += 3) for (const q of [1, 3, 4]) {
        const it = { kind: 'equip', slot: 'offhand', sub, name: `Sturdy ${w}`, ilvl: lvl, q, color: '#808080' };
        const has = LOOK_TIERS[sub][G.lookTier(it) - 1].some((k) => LOOK_WORD[k] === w);
        if (has && LOOK_WORD[art(it)] !== w) err(`an old ${it.name} (level ${lvl}) shows ${art(it)}, a ${LOOK_WORD[art(it)]}`);
      }
    }
  }
}

// ---- The sky above: every backdrop the raised view can look over has its painting going on upward
{
  const src = fs.readFileSync(new URL('../js/render/scenery.js', import.meta.url), 'utf8');
  const lit = (name) => Function(`return (${src.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\});`))[1]})`)();
  const BG_UP = lit('BG_UP'), PAINTED = lit('PAINTED_BG');
  const file = (k) => new URL(`../assets/bg/${k}_up.webp`, import.meta.url);
  // the highest the view ever looks over a backdrop's top edge: the tallest hero at the top of a jump
  // from the highest ledge (followY in js/render/render.js keeps 22 px over the head), plus the 14 px
  // the view may shake
  const GROUND = +fs.readFileSync(new URL('../js/util.js', import.meta.url), 'utf8').match(/\bGROUND = (\d+)/)[1];
  const tall = 62 * Math.max(...Object.values(RACES).map((r) => r.look.h || 1)) * G.US + 12;
  const rise = (y) => 22 - (y - (G.JUMP_V * G.JUMP_V) / (2 * G.GRAVITY) - tall) + 14;
  const need = (sc) => Math.max(0, ...G.screenPlats(sc).map((q) => rise(q.y)));
  for (const [id, sc] of Object.entries(SCREENS)) {
    sc.id = sc.id || id;
    if (need(sc) <= 14) continue;
    const k = sc.bg || sc.theme;
    if (sc.town) err(`${id}: a town's view rises over its backdrop`);
    else if (!BG_UP[k]) err(`${id}: the view rises ${Math.round(need(sc))} px over backdrop ${k}, which has no painting above it (BG_UP)`);
  }
  if (rise(GROUND) > 14) err('a jump from the ground looks over the backdrop: flat screens would need a painting above too');
  // a Rift room borrows a zone's backdrop under ledges of any shape
  for (const z of G.REP_ZONES) if (!BG_UP[G.ZONE_THEME[z]]) err(`Rift rooms of ${z}: backdrop ${G.ZONE_THEME[z]} has no painting above it`);
  // (from the highest ledge the view still rises over the backdrop's top edge, past the 14 px of a shake)
  const most = rise(GROUND - 2 * G.PLAT_STEP);
  if (!(most > 14 && most < 140)) err(`the most the view looks over a backdrop is ${most} px`);
  if (Object.values(G.PLAT_LAYOUTS).some((l) => l.some(([, , tier]) => tier > 2))) err('a ledge above the second tier: check the paintings above are tall enough');
  for (const [k, lap] of Object.entries(BG_UP)) {
    if (!PAINTED[k]) { err(`BG_UP ${k}: not a painted backdrop`); continue; }
    if (!fs.existsSync(file(k))) { err(`BG_UP ${k}: assets/bg/${k}_up.webp is missing`); continue; }
    const b = fs.readFileSync(file(k));
    if (b.toString('latin1', 12, 16) !== 'VP8X' || !(b[20] & 0x10)) { err(`${k}_up.webp: no alpha (its lowest rows must fade out over the backdrop)`); continue; }
    const w = 1 + b.readUIntLE(24, 3), h = 1 + b.readUIntLE(27, 3), vs = GROUND / (PAINTED[k] * 1080);
    if (w !== 1920) err(`${k}_up.webp is ${w} wide, its backdrop 1920`);
    if (!(lap >= 40 && lap < h)) err(`BG_UP ${k}: ${lap} rows over the backdrop, of ${h}`);
    if ((h - lap) * vs < most) err(`${k}_up.webp shows ${Math.round((h - lap) * vs)} px above the backdrop, the view rises ${Math.round(most)}`);
    if (b.length > 320e3) err(`${k}_up.webp is ${Math.round(b.length / 1024)} KB`);
  }
  for (const f of fs.readdirSync(new URL('../assets/bg/', import.meta.url))) if (/_up\.webp$/.test(f) && !BG_UP[f.slice(0, -8)]) err(`assets/bg/${f}: no backdrop draws it (BG_UP)`);
  // and never a mirrored backdrop again
  const sky = fs.readFileSync(new URL('../js/render/render.js', import.meta.url), 'utf8').match(/\n  drawSkyAbove\([\s\S]*?\n  \},/);
  if (!sky || /scale\(\s*1\s*,\s*-1\s*\)/.test(sky[0])) err('drawSkyAbove mirrors the backdrop');
  // a painting that lands late fades in over the soft fill (no pop), and the fade makes nothing per frame
  const late = fs.readFileSync(new URL('../js/render/render.js', import.meta.url), 'utf8').match(/\n  drawSkyLate\([\s\S]*?\n  \},/);
  if (!sky || !/bgUpT < 1\) this\.drawSkyLate/.test(sky[0])) err('drawSkyAbove does not fade a late painting in');
  if (!late || /scale\(\s*1\s*,\s*-1\s*\)/.test(late[0]) || !/if \(!this\.skyLate\)/.test(late[0])) err('drawSkyLate: its gradient must be made once, and nothing mirrored');
}

// ---- wrap-around spell effects (js/render/wrapfx.js): heals, shields, buffs and self-casts circle the
// body with depth; every look is made of painted sprites that ship; the frame's work is bounded
{
  const W = loadGame(['js/render/wrapfx.js']);
  W.TAU = Math.PI * 2; // the renderer's own constant (js/render/units.js)
  const { WX_FX, WX_AB, WX_AURA, WX_SPRITES, WX_POOL, WX_CAP, WX_IMG } = W;
  const fxDir = new URL('../assets/fx/', import.meta.url);
  const files = fs.readdirSync(fxDir).filter((f) => f.startsWith('wx_')).map((f) => f.slice(3, -5));
  const kept = JSON.parse(fs.readFileSync(new URL('../assets/spritecook-assets.a3.json', import.meta.url), 'utf8'));
  for (const n of WX_SPRITES) if (!files.includes(n)) err(`wrap fx: sprite ${n} has no assets/fx/wx_${n}.webp`);
  for (const n of files) {
    if (!WX_SPRITES.includes(n)) err(`wrap fx: assets/fx/wx_${n}.webp ships and is never loaded`);
    if (!kept.some((k) => k.file === `assets/fx/wx_${n}.webp` && /^[0-9a-f-]{36}$/.test(k.asset_id))) err(`wrap fx: wx_${n}.webp is not in assets/spritecook-assets.a3.json`);
  }
  const used = new Set();
  for (const [id, fx] of Object.entries(WX_FX)) {
    if (!fx.L || !fx.L.length) err(`wrap fx ${id}: no layers`);
    for (const L of fx.L) {
      for (const n of L.s) { used.add(n); if (!WX_SPRITES.includes(n)) err(`wrap fx ${id}: sprite ${n} is not painted`); }
      for (const n of L.s) if (!!L.add !== W.WX_LIGHT.test(n)) err(`wrap fx ${id}: ${n} is ${L.add ? 'not light and drawn as light' : 'light and not drawn as light'}`);
      if (L.loop ? fx.life : !(fx.life > 0.3 && fx.life <= 2)) err(`wrap fx ${id}: a cast look lasts 0.3 to 2 s, a held one has no life`);
    }
  }
  for (const n of WX_SPRITES) if (!used.has(n)) err(`wrap fx: sprite ${n} is loaded and no look uses it`);
  for (const [id, w] of Object.entries(WX_AB)) {
    if (!G.ABIL[id]) err(`wrap fx: ${id} is not an ability`);
    for (const k of ['fx', 'pet']) if (w[k] && !WX_FX[w[k]]) err(`wrap fx: ability ${id} names the look ${w[k]}, which is not made`);
  }
  // every ability cast on oneself (a heal, a ward, a form, a summons) has its own look
  for (const [id, ab] of Object.entries(G.ABIL)) if (ab.target === 'self' && !WX_AB[id]) err(`wrap fx: ${id} (${ab.name}) is cast on oneself and has no wrap-around look`);
  const coreSrc = ['core', 'data'].map((d) => fs.readdirSync(new URL(`../js/${d}/`, import.meta.url)).map((f) => fs.readFileSync(new URL(`../js/${d}/${f}`, import.meta.url), 'utf8')).join('\n')).join('\n');
  for (const [id, w] of Object.entries(WX_AURA)) {
    if (!coreSrc.includes(`id: '${id}'`)) err(`wrap fx: no aura is called ${id}`);
    for (const k of ['add', 'tick', 'hold']) if (w[k] && !WX_FX[w[k]]) err(`wrap fx: aura ${id} names the look ${w[k]}, which is not made`);
    if (w.hold && !WX_FX[w.hold].L[0].loop) err(`wrap fx: what aura ${id} holds must loop`);
    if (w.tick && WX_FX[w.tick].L.reduce((n, L) => n + L.n, 0) > 4) err(`wrap fx: the recurring wisp of ${id} is more than a wisp`);
  }
  // every absorb and immunity the game gives shows a shell: by its own colour or the plain one
  for (const id of ['sacred', 'pw_ward', 'prism', 'icebarrier', 'bastion', 'earthshield', 'ward', 'immune']) if (!WX_AURA[id] || !WX_AURA[id].shell) err(`wrap fx: ${id} has no shell`);
  // drawing, counted on a canvas that only records: depth, the cap, Fewer Effects
  for (const n of WX_SPRITES) WX_IMG[n] = { naturalWidth: 96, naturalHeight: 48 };
  let draws = [];
  const ctx = { globalAlpha: 1, globalCompositeOperation: 'source-over', drawImage(img, x, y, w, h) { draws.push({ a: this.globalAlpha, w }); }, transform() {} };
  const B = { x: 0, y: 0, R: 20, H: 80, s: 1, a: 1 };
  const count = (fx, k) => { W.wxState.n = 0; draws = []; for (const L of fx.L) { W.wxDrawLayer(ctx, B, L, k, false, 1, 0, 0); W.wxDrawLayer(ctx, B, L, k, true, 1, 0, 0); } return W.wxState.n; };
  W.Settings.lessFx = false; W.Settings.calm = false; W.wxState.few = W.wxFew();
  if (W.COMFORT.lessFx !== false || W.wxState.few) err('Fewer Effects is off until the player turns it on');
  let worst = 0, worstFew = 0;
  for (const [id, fx] of Object.entries(WX_FX)) {
    if (!fx.life) continue;
    let seen = 0;
    for (let k = 0.02; k < 1; k += 0.02) { const n = count(fx, k); seen += n; worst = Math.max(worst, n); if (n > 110) err(`wrap fx ${id}: ${n} sprites in one frame (110 at most for one look)`); }
    if (!seen) err(`wrap fx ${id}: draws nothing`);
  }
  // a ring is half behind the body and half in front, and the far half is dimmer and smaller
  {
    const L = WX_FX.hold_sun.L[0]; W.wxState.n = 0;
    draws = []; W.wxDrawLayer(ctx, B, L, 1.3, false, 1, 0, 0); const back = draws;
    draws = []; W.wxDrawLayer(ctx, B, L, 1.3, true, 1, 0, 0); const front = draws;
    if (!back.length || !front.length || back.length + front.length !== L.n) err(`a ring of ${L.n} is drawn once each, some behind and some in front (${back.length}, ${front.length})`);
    if (Math.max(...back.map((d) => d.a)) >= Math.max(...front.map((d) => d.a)) || Math.max(...back.map((d) => d.w)) >= Math.max(...front.map((d) => d.w))) err('the far half of a turn is dimmer and smaller than the near half');
  }
  W.Settings.lessFx = true; W.wxState.few = W.wxFew();
  if (!W.wxState.few) err('Fewer Effects thins the looks');
  for (const fx of Object.values(WX_FX)) if (fx.life) for (let k = 0.02; k < 1; k += 0.02) worstFew = Math.max(worstFew, count(fx, k));
  if (!(worstFew < worst * 0.7)) err(`Fewer Effects draws clearly less (${worstFew} against ${worst})`);
  W.Settings.lessFx = false; W.Settings.calm = true;
  if (!W.wxFew()) err('Reduce Motion thins the looks too');
  W.Settings.calm = false; W.wxState.few = false;
  if (!/k: 'lessFx', label: 'Fewer Effects'/.test(fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8'))) err('Fewer Effects has a switch in the menu');
  // the pool: a fixed number of effects, the oldest gives way, the same look twice in a breath is one
  const size = WX_POOL.length;
  W.Game = { t: 10, units: [], player: { kind: 'player', alive: true, auras: [], x: 0, y: 0, w: 28, h: 80 } };
  const hero = W.Game.player, ids = Object.keys(WX_FX).filter((id) => WX_FX[id].life);
  for (let i = 0; i < 60; i++) { W.Game.t += 0.2; W.wxSpawn(hero, ids[i % ids.length]); }
  if (WX_POOL.length !== size || size > 16 || WX_CAP > 240) err(`wrap fx: the pool is fixed (${WX_POOL.length} of ${size}) and a frame draws ${WX_CAP} sprites at most`);
  for (const e of WX_POOL) e.on = false;
  W.wxSpawn(hero, 'pr_mend'); W.Game.t += 0.05; W.wxSpawn(hero, 'pr_mend');
  if (WX_POOL.filter((e) => e.on).length !== 1) err('the same look twice in a breath is one effect');
  // the column of light of a heal or a buff becomes a wrap around whoever it was for; a creature's heal is its own
  for (const e of WX_POOL) e.on = false;
  const mob = { kind: 'mob', alive: true, auras: [], x: 200, y: 0, w: 40, h: 50 };
  W.Game.units.push(mob); W.Game.t += 1;
  if (!W.wrapFxHook('heal', mob.x, mob.y, { u: mob, by: mob }) || WX_POOL.find((e) => e.on).fx !== WX_FX.heal_mob) err("a creature's heal wraps the creature");
  W.Game.t += 1;
  if (!W.wrapFxHook('glow', hero.x, hero.y, { color: '#60a0ff' }) || !WX_POOL.some((e) => e.on && e.u === hero && e.fx === WX_FX.blue_s)) err('a blue glow on the hero is a blue wrap around the hero');
  delete WX_IMG.st_gold;
  if (W.wrapFxHook('heal', hero.x, hero.y, { u: hero, by: hero }) || W.wrapCast(hero, G.ABIL.pr_mend)) err('before the sprites are in, the old effects play');
}

// ---- casting circles, bolt trails, impacts and ground edges (js/render/castfx.js): every spell with a
// cast time has a circle of its school, every bolt an element, every sprite ships and is recorded
{
  const C = loadGame(['js/render/wrapfx.js', 'js/render/castfx.js']);
  const { CFX_EL, CFX_CIRCLES, CFX_BURSTS, CFX_AB, CFX_AREA, CFX_BACK, CFX_GROUND, CFX_KIND, CFX_BITS, CFX_BURST, CFX_CIRC, CFX_RING, WX_SPRITES } = C;
  const fxDir = new URL('../assets/fx/', import.meta.url);
  const all = fs.readdirSync(fxDir);
  const kept = JSON.parse(fs.readFileSync(new URL('../assets/spritecook-assets.a3.json', import.meta.url), 'utf8'));
  for (const [pre, list] of [['cx_', CFX_CIRCLES], ['ix_', CFX_BURSTS]]) {
    for (const n of list) if (!all.includes(`${pre}${n}.webp`)) err(`cast fx: no assets/fx/${pre}${n}.webp`);
    for (const f of all.filter((f) => f.startsWith(pre))) {
      if (!list.includes(f.slice(3, -5))) err(`cast fx: assets/fx/${f} ships and is never loaded`);
      if (!kept.some((k) => k.file === `assets/fx/${f}` && /^[0-9a-f-]{36}$/.test(k.asset_id))) err(`cast fx: ${f} is not in assets/spritecook-assets.a3.json`);
    }
  }
  const usedC = new Set(), usedB = new Set(['ring', 'shock']);
  for (const [id, el] of Object.entries(CFX_EL)) {
    if (el.circle) { usedC.add(el.circle); if (!CFX_CIRCLES.includes(el.circle)) err(`cast fx ${id}: circle ${el.circle} is not painted`); }
    usedB.add(el.burst); if (!CFX_BURSTS.includes(el.burst)) err(`cast fx ${id}: burst ${el.burst} is not painted`);
    if (!/^\d+,\d+,\d+$/.test(el.rgb)) err(`cast fx ${id}: its light needs a colour`);
    if (!el.bits || !el.bits.length) err(`cast fx ${id}: throws nothing off`);
    for (const n of el.bits) if (!WX_SPRITES.includes(n)) err(`cast fx ${id}: bit ${n} is not painted`);
    if (el.trail && !WX_SPRITES.includes(el.trail)) err(`cast fx ${id}: trail ${el.trail} is not painted`);
    if (el.trail && !el.trail.startsWith('st_')) err(`cast fx ${id}: a trail is a streak`);
  }
  for (const n of CFX_CIRCLES) if (!usedC.has(n)) err(`cast fx: circle ${n} is loaded and no element uses it`);
  for (const n of CFX_BURSTS) if (!usedB.has(n)) err(`cast fx: burst ${n} is loaded and no element uses it`);
  for (const [name, map] of Object.entries({ CFX_AB, CFX_AREA, CFX_BACK, CFX_GROUND })) for (const [id, v] of Object.entries(map)) {
    if (!G.ABIL[id]) err(`cast fx: ${name} names ${id}, which is not an ability`);
    if (typeof v === 'string' && !CFX_EL[v]) err(`cast fx: ${name}.${id} names the element ${v}, which is not made`);
  }
  const meta = fs.readFileSync(new URL('../js/render/spellfxmeta.js', import.meta.url), 'utf8');
  for (const id of Object.keys(CFX_BACK)) if (!new RegExp(`\\b${id}: \\{[^}]*mode: '(hit|self)'`).test(meta)) err(`cast fx: ${id} is drawn behind the units and has no burst strip`);
  for (const id of Object.keys(CFX_GROUND)) if (!new RegExp(`\\b${id}: \\{[^}]*mode: 'ground'`).test(meta)) err(`cast fx: ${id} has a living edge and no ground strip`);
  // every spell with a cast time charges over a circle; every bolt the game fires has an element
  for (const [id, ab] of Object.entries(G.ABIL)) {
    const el = C.cfxElOf(ab);
    if (ab.cast && !(el && el.circle)) err(`cast fx: ${id} (${ab.name}) has a cast time and no casting circle`);
    if (ab.school !== 'physical' && !el) err(`cast fx: ${id} (${ab.name}) has no element`);
  }
  const coreSrc = ['core', 'data'].map((d) => fs.readdirSync(new URL(`../js/${d}/`, import.meta.url)).map((f) => fs.readFileSync(new URL(`../js/${d}/${f}`, import.meta.url), 'utf8')).join('\n')).join('\n');
  for (const m of coreSrc.matchAll(/fireProjectile\([^,]+,[^,]+, '(\w+)'/g)) if (m[1] !== 'web' && !CFX_EL[CFX_KIND[m[1]]]) err(`cast fx: a ${m[1]} projectile has no element`);
  for (const sc of Object.keys(G.SCHOOL_COLOR)) if (!CFX_EL[C.CFX_SCHOOL[sc]]) err(`cast fx: the ${sc} school has no element`);
  if (C.cfxElOf(G.ABIL.p_heal) !== CFX_EL.sun || C.cfxElOf(G.ABIL.s_bolt) !== CFX_EL.storm || C.cfxElOf(G.ABIL.s_heal) !== CFX_EL.water || C.cfxElOf(G.ABIL.h_quick, 'arrow') !== CFX_EL.steel || C.cfxElOf(null, 'frost') !== CFX_EL.frost) err('cast fx: a class keeps its own look (dawn sun, storm, tide, steel)');
  // bounded: fixed pools, nothing grows
  if (CFX_BITS.length > 96 || CFX_BURST.length > 16 || CFX_CIRC.length > 8 || CFX_RING.length > 12) err('cast fx: the pools are small and fixed');
  // before the sprites are in (and in every headless run) the code-drawn effects play
  if (C.cfxOn() || C.cfxImpact(0, 0, { kind: 'fire' }) || C.cfxRingAt(0, 0, { r: 50 }) || C.cfxHit({ x: 0, y: 0, h: 60 }, 'fire', false, 1) || C.cfxBehind('pr_nova')) err('before the sprites are in, the old impacts and rings play');
}

// ---- spell effects, second pass: the Priest's mending is gold-white, a slam throws plain stone, no
// painting's name is built while drawing, and a phone that cannot keep up thins its own effects
{
  const C = loadGame(['js/render/wrapfx.js', 'js/render/castfx.js']);
  const mend = C.WX_FX.pr_mend.L.filter((L) => L.arc);
  if (mend.length !== 2 || mend.some((L) => L.s[0] !== 'st_gold')) err('spell fx: the Priest\'s mending is a double helix of gold-white light (two st_gold ribbons)');
  if (C.CFX_EL.earth.bits.some((n) => /pebble|rune/.test(n))) err('spell fx: a ground slam throws plain stones, not rune stones');
  for (const [id, el] of Object.entries(C.CFX_EL)) if (el.ixKey !== 'ix_' + el.burst || el.cxKey !== (el.circle ? 'cx_' + el.circle : '')) err(`spell fx ${id}: its painting names are made once, not per frame`);
  const P = C.wxPace, few0 = C.wxFew();
  let now = 1000;
  for (let i = 0; i < 120; i++) C.wxPaceTick((now += 55));
  const slow = C.wxFew();
  for (let i = 0; i < 200; i++) C.wxPaceTick((now += 16));
  const early = C.wxFew();
  for (let i = 0; i < 400; i++) C.wxPaceTick((now += 16));
  const back = C.wxFew(), avg = P.avg;
  C.wxPaceTick((now += 5000));
  if (few0 || !slow || !early || back) err('spell fx: effects thin themselves under 25 frames a second and come back after a quick spell, never at once');
  if (P.avg !== avg) err('spell fx: a pause (a hidden page) is not counted as a slow frame');
}

// The hero's painted armour (js/render/herokit.js): one sheet of pieces for every armour type at every
// look tier, chosen from what an item is, the same one every time.
{
  const K = loadGame(['js/render/kitdata.js', 'js/render/herokit.js']);
  const { KIT_DATA, KIT_LOOKS } = K;
  const hex = (c) => /^#[0-9a-f]{6}$/.test(c);
  // early gear looks plain, later and better gear finer, and only a legendary looks legendary
  const tiers = [[1, 3, 1], [2, 10, 2], [3, 10, 3], [1, 30, 4], [3, 30, 4], [4, 5, 4], [5, 1, 5]];
  for (const [q, ilvl, want] of tiers) if (K.lookTier({ q, ilvl }) !== want) err(`lookTier: quality ${q} at item level ${ilvl} looks tier ${K.lookTier({ q, ilvl })}, not ${want}`);
  for (let q = 0; q <= 5; q++) for (let l = 1; l <= 40; l++) {
    const t = K.lookTier({ q, ilvl: l });
    if (!(t >= 1 && t <= 5) || (t === 5) !== (q >= 5)) err(`lookTier(${q}, ${l}) = ${t}`);
    if (l > 1 && t < K.lookTier({ q, ilvl: l - 1 })) err(`lookTier falls with item level at ${q}/${l}`);
  }
  const files = fs.readdirSync(new URL('../assets/kits/', import.meta.url)).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)).sort();
  if (files.join() !== Object.keys(KIT_DATA).sort().join()) err('assets/kits and KIT_DATA list the same sheets');
  const kept = ['a4', 'h1'].flatMap((n) => JSON.parse(fs.readFileSync(new URL(`../assets/spritecook-assets.${n}.json`, import.meta.url), 'utf8')));
  for (const id of files) if (kept.filter((a) => a.file === `assets/kits/${id}.webp` && /^[0-9a-f-]{36}$/.test(a.asset_id) && a.label).length !== 1) err(`assets/spritecook-assets.a4.json or .h1.json records ${id}.webp once`);
  for (const sub of ['cloth', 'leather', 'mail', 'plate']) for (let t = 1; t <= 5; t++) {
    const pool = KIT_LOOKS[sub + t];
    if (!pool || !pool.length) { err(`no painted ${sub} set for look tier ${t}`); continue; }
    for (const id of pool) {
      const d = KIT_DATA[id];
      for (const part of ['helm', 'pauldron', 'torso', 'uarm', 'fore', 'thigh', 'shin', 'foot'].concat(sub === 'cloth' ? ['skirt'] : [])) {
        const r = d.p[part];
        if (!r || r.length !== 6 || !r.every(Number.isFinite) || r[2] < 4 || r[3] < 4) err(`${id}: piece ${part}`);
      }
      for (const part of ['helm', 'torso', 'thigh', 'shin', 'fore']) if (!d.c[part] || d.c[part].length !== 3 || !d.c[part].every(hex)) err(`${id}: colours of ${part}`);
    }
  }
  const it = (slot, sub, q, ilvl, name) => ({ kind: 'gear', slot, sub, q, ilvl, name: name || `${sub} ${slot}` });
  if (K.kitIdFor(it('chest', 'plate', 3, 10)) !== 'plate3' || K.kitIdFor(it('head', 'cloth', 1, 3)) !== 'cloth1' || K.kitIdFor(it('feet', 'mail', 5, 30)) !== 'mail5') err('an armour piece takes the set of its type and look tier');
  if (K.kitIdFor(it('weapon', 'sword', 3, 10)) || K.kitIdFor(it('ring', undefined, 3, 10)) || K.kitIdFor(it('offhand', 'shield', 3, 10)) || K.kitIdFor(null)) err('only worn armour has a painted set');
  const two = new Set(); for (let i = 0; i < 40; i++) { const a = it('chest', 'plate', 4, 28, 'Breastplate ' + i); two.add(K.kitIdFor(a)); if (K.kitIdFor(a) !== K.kitIdFor(Object.assign({}, a))) err('an item keeps its look'); }
  if (two.size !== KIT_LOOKS.plate4.length) err(`tier-4 plate is spread over its ${KIT_LOOKS.plate4.length} looks by item name`);
  if (K.kitIdFor(Object.assign(it('chest', 'leather', 1, 3), { lt: 5 })) !== 'leather5') err('a look can carry its own tier (lt)');
  // what lookForPlayer gets: the sheets by slot, and the paintings' colours for the parts that stay drawn
  let L = { helm: '#111111' }, g = { chest: '#222222', legs: '#333333' };
  K.heroKitLook(L, { head: it('head', 'plate', 3, 10), chest: it('chest', 'plate', 3, 10), legs: it('legs', 'mail', 2, 10), weapon: it('weapon', 'sword', 3, 10) }, g);
  if (!L.kit || L.kit.head !== 'plate3' || L.kit.chest !== 'plate3' || L.kit.legs !== 'mail2' || L.kit.hands || L.kit.weapon) err('heroKitLook names the sheet of each worn piece');
  if (!hex(L.helm) || L.helm === '#111111' || !hex(g.chest) || !hex(g.legs) || !hex(L.kt.chest) || !hex(L.kt.head)) err('the drawn parts take their colours from the paintings');
  L = { helm: '#111111' }; K.heroKitLook(L, { head: null, chest: it('chest', 'cloth', 2, 10) }, {});
  if (L.kit.head || L.kit.chest !== 'cloth2') err('a hidden or missing helmet has no painted helmet');
  L = { helm: '#111111' }; K.heroKitLook(L, {}, {});
  if (L.kit || L.helm !== '#111111') err('a hero in no armour is drawn as before');
  const capId = Object.keys(KIT_DATA).find((id) => KIT_DATA[id].hair === 2);
  if (capId) { const m = capId.match(/^([a-z]+?)(\d)/); L = { helm: '#111111' }; K.heroKitLook(L, { head: { slot: 'head', sub: m[1], lt: +m[2], name: 'x', kit: capId } }, {}); if (L.helm || !hex(L.cap)) err('a cap lets the hair show below it'); }
  // a broad race wears a bigger size of the same pieces, never a stretched one; the slim races wear the human size
  if (K.kitWide(1) !== 1 || K.kitWide(0.86) !== 1 || !(K.kitWide(1.22) > 1.1 && K.kitWide(1.22) < 1.22) || !(K.kitWide(1.32) > K.kitWide(1.2))) err('kitWide: a bigger size for the broad races only');
  for (const r of Object.keys(RACES)) { const w = K.kitWide(RACES[r].look.w || 1); if (!(w >= 1 && w <= 1.3)) err(`${r}: piece size ${w}`); }
  // the wardrobe keeps how fine a look is, so a plain look over fine gear stays plain; looks saved before that still show
  const W = loadGame(['js/render/kitdata.js', 'js/render/herokit.js', 'js/ui_wardrobe.js']);
  if (typeof W.lookSnap === 'function') {
    const plain = Object.assign(it('chest', 'plate', 1, 3, 'Dented Breastplate'), { color: '#888888' }), snap = W.lookSnap(plain);
    if (snap.lt !== 1) err('a collected look keeps its look tier');
    if (W.kitIdFor(Object.assign({}, it('chest', 'plate', 4, 30), { sub: snap.sub, q: snap.q, lt: snap.lt })) !== 'plate1') err('a plain look over fine gear shows the plain set');
    if (W.kitIdFor(W.lookItem(snap)) !== 'plate1') err('a look in the wardrobe list has its own set');
    const old = Object.assign({}, snap); delete old.lt;
    if (!W.kitIdFor(Object.assign({}, it('chest', 'plate', 4, 30), { sub: old.sub, q: old.q, lt: old.lt }))) err('a look saved without a tier still has a set');
  } else err('ui_wardrobe.js: lookSnap not found');
  // the painted styles of the icons (<slot>_<type>5 and _7) wear their own sets where one is painted, so gear of
  // one look tier is spread over several outfits; every sheet, style ones too, has all its pieces and colours
  for (const id of Object.keys(KIT_DATA)) {
    const d = KIT_DATA[id];
    for (const part of ['helm', 'pauldron', 'torso', 'uarm', 'fore', 'thigh', 'shin', 'foot'].concat(id.startsWith('cloth') ? ['skirt'] : [])) if (!d.p[part]) err(`${id}: piece ${part}`);
    for (const part of ['helm', 'torso', 'thigh', 'shin', 'fore']) if (!d.c[part] || !d.c[part].every(hex)) err(`${id}: colours of ${part}`);
  }
  const sty = (slot, sub, q, ilvl, n) => Object.assign(it(slot, sub, q, ilvl), { look: `${slot}_${sub}${n}` });
  if (K.kitIdFor(sty('chest', 'plate', 2, 12, 5)) !== 'plate2ember' || K.kitIdFor(sty('legs', 'plate', 3, 10, 5)) !== 'plate3ember' || K.kitIdFor(sty('head', 'cloth', 2, 28, 7)) !== 'cloth4plume' || K.kitIdFor(sty('feet', 'mail', 3, 16, 7)) !== 'mail4horn') err('a piece in a painted style wears its style\'s set');
  if (K.kitIdFor(Object.assign(sty('chest', 'plate', 1, 3, 5), { lt: 1 })) !== 'plate1' || K.kitIdFor(sty('chest', 'plate', 5, 30, 5)) !== 'plate5') err('a style with no set at that look tier wears the plain set');
  for (const sub of ['cloth', 'leather', 'mail', 'plate']) for (const [q, il] of [[2, 12], [3, 12], [2, 28]]) {
    const ids = new Set([it('chest', sub, q, il), sty('chest', sub, q, il, 5), sty('chest', sub, q, il, 7)].map((x) => K.kitIdFor(x)));
    if (ids.size < (il >= 16 || q >= 3 ? 3 : 2)) err(`${sub} chests of quality ${q} at item level ${il} share ${ids.size} painted sets`);
  }
  if (typeof W.lookSnap === 'function') {
    // a plain look kept before tiers were stored shows plain over fine gear; one with the '2' of finer gear or a style may be finer
    const epic = it('chest', 'plate', 4, 28);
    const old = (look, q) => ({ slot: 'chest', sub: 'plate', q, color: '#888888', look, name: 'Old' });
    if (!['plate1', 'plate2'].includes(W.kitIdFor(Object.assign({}, epic, W.lookItem(old('chest_plate', 1), epic))))) err('an old plain look over an epic shows a plain set');
    if (W.lookItem(old('chest_plate', 1), it('chest', 'plate', 1, 3)).lt !== 1) err('an old plain look over plain gear is tier 1');
    if (W.lookItem(old('chest_plate2', 2), epic).lt !== 4 || W.lookItem(old('chest_plate7', 1), it('chest', 'plate', 1, 3)).lt !== 3) err('an old look of finer gear reads its tier from its icon');
    // the same icon at another tier is a look of its own; keys kept before tiers still resolve
    const a = W.lookSnap(Object.assign(it('hands', 'plate', 1, 3, 'Gauntlets'), { color: '#8a8f98' })), b = W.lookSnap(Object.assign(it('hands', 'plate', 2, 26, 'Gauntlets'), { color: '#8a8f98' }));
    if (a.look !== b.look || W.lookKey(a) === W.lookKey(b)) err('a plain and a fine look of one icon are kept apart');
    const looks = {}; W.Chron = { get: () => ({ looks }), dirty: false, save() {} };
    const hero = { cls: 'warrior', equip: {}, bags: [] };
    const ga = Object.assign(it('hands', 'plate', 1, 3, 'Gauntlets'), { kind: 'equip', color: '#8a8f98' }), gb = Object.assign(it('hands', 'plate', 2, 26, 'Gauntlets'), { kind: 'equip', color: '#8a8f98' });
    W.wardrobeLearn(hero, ga); W.wardrobeLearn(hero, gb);
    if (Object.keys(looks).length !== 2 || !Object.values(looks).some((s) => s.lt === 1)) err('finding a fine piece keeps the plain look collected before it');
    const k0 = 'chest|plate|chest_plate|#888888', looks2 = {}; looks2[k0] = old('chest_plate', 1); W.Chron = { get: () => ({ looks: looks2 }), dirty: false, save() {} };
    W.wardrobeLearn(hero, Object.assign(it('chest', 'plate', 1, 3, 'Old'), { kind: 'equip', color: '#888888' }));
    if (Object.keys(looks2).join() !== k0 || looks2[k0].lt !== 1) err('an old look found again keeps its key and learns its tier');
  }
  const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  if (!(page.indexOf('js/render/kitdata.js') > 0 && page.indexOf('js/render/kitdata.js') < page.indexOf('js/render/herokit.js'))) err('index.html loads kitdata.js before herokit.js');
}

// Painted decoration (js/data/decor.js): every piece has its painting, every screen's pieces stand
// where the rules allow, and the layout of a screen is the same on every visit.
{
  const D = loadGame();
  const root = new URL('../', import.meta.url);
  const has = (f) => fs.existsSync(new URL(f, root));
  const ids = [];
  for (const set in D.DECOR_SETS) for (const n in D.DECOR_SETS[set]) {
    const id = set + '_' + n, [h, flags] = D.DECOR_SETS[set][n];
    ids.push(id);
    if (!(h >= 16 && h <= 160) || !/^(b?f?m?1?|x)$/.test(flags) || !flags) err(`decor ${id}: height ${h} or flags "${flags}"`);
    if (!(D.DECOR_ASPECT[id] > 0.15 && D.DECOR_ASPECT[id] < 4)) err(`decor ${id}: no image aspect`);
    if (!has(`assets/props/dc_${id}.webp`)) err(`decor ${id}: assets/props/dc_${id}.webp is missing`);
  }
  for (const f of fs.readdirSync(new URL('assets/props/', root))) if (/^dc_/.test(f) && !ids.includes(f.slice(3, -5))) err(`assets/props/${f} belongs to no decoration piece`);
  const manifest = ['a5', ...fs.readdirSync(new URL('assets/', root)).filter((f) => /^spritecook-assets\.z\d+\.json$/.test(f)).map((f) => f.slice(18, -5))].flatMap((r) => JSON.parse(fs.readFileSync(new URL(`assets/spritecook-assets.${r}.json`, root), 'utf8')));   // and the zones' own records
  for (const id of ids) if (!manifest.some((m) => m.file === `assets/props/dc_${id}.webp` && /^[0-9a-f-]{36}$/.test(m.asset_id))) err(`decor ${id}: not in assets/spritecook-assets.a5.json`);
  for (const m of manifest) if (!has(m.file)) err(`spritecook-assets.a5.json lists ${m.file}, which is missing`);
  const known = (u) => !!D.DECOR_SETS[u] || ids.includes(u);
  for (const k in D.DECOR_BG) for (const u of D.DECOR_BG[k].use) if (!known(u)) err(`DECOR_BG.${k}: unknown set or piece ${u}`);
  for (const id in D.DECOR_SCREEN) {
    const own = D.DECOR_SCREEN[id];
    if (!D.SCREENS[id]) err(`DECOR_SCREEN.${id}: no such screen`);
    for (const u of [...(own.use || []), ...(own.not || []), ...(own.place || []).map((p) => p[0])]) if (!known(u)) err(`DECOR_SCREEN.${id}: unknown piece ${u}`);
  }
  const landmarks = new Set();
  let decorated = 0;
  for (const [id, sc] of Object.entries(D.SCREENS)) {
    const fishing = (sc.objects || []).some((o) => o.t === 'fishspot'), W = sc.w || D.VW;
    if (!fishing && !D.DECOR_BG[D.decorKey(sc)]) err(`${id}: backdrop ${D.decorKey(sc)} has no decoration rules`);
    const a = D.screenDecor(sc), first = JSON.stringify(a);
    delete sc._decor;
    if (JSON.stringify(D.screenDecor(sc)) !== first) err(`${id}: decoration is not the same on every visit`);
    if (fishing) { if (a.back.length || a.front.length) err(`${id}: a fishing camp's bank is full already, no decoration there`); continue; }
    if (a.back.length < ((sc.objects || []).filter((o) => o.t === 'gather').length >= 3 ? 1 : 2)) err(`${id}: only ${a.back.length} decoration pieces`);   // a quest field's own things fill it
    decorated++;
    const not = (D.DECOR_SCREEN[id] || {}).not || [], count = {};
    for (const layer of ['back', 'front']) {
      const keep = D.decorKeepOut(sc, layer === 'front' ? 'f' : 'b');
      for (const it of a[layer]) {
        const p = D.decorPiece(it.id), at = `${id}: ${it.id} at ${it.x} (${layer})`;
        if (!p) { err(`${at}: unknown piece`); continue; }
        count[it.id] = (count[it.id] || 0) + 1;
        if (it.hand) landmarks.add(it.id);
        if (not.includes(it.id)) err(`${at}: left out on this screen, yet placed`);
        if (Math.abs(it.w / it.h - p.aspect) > 0.02) err(`${at}: stretched`);
        if (it.x - it.w / 2 < 0 || it.x + it.w / 2 > W) err(`${at}: hangs over the screen's edge`);
        // clear of townsfolk, doors, signs, quest objects, chests, ropes, landmark buildings; low under a ledge
        if (!D.decorFits(keep, it.x, it.hand ? it.w * 0.8 : it.w - 0.2, it.h)) err(`${at}: stands in a kept-clear range`);
        if (layer === 'back') {
          if (!p.flags.includes('b') && !it.hand) err(`${at}: a front-only piece in the back layer`);
          if (it.y > D.GROUND + 6 || it.y < D.GROUND - 8) err(`${at}: not on the ground line (y ${it.y})`);
        } else {
          if (!p.flags.includes('f')) err(`${at}: not a front piece`);
          if (it.y - it.h < D.GROUND - D.DECOR_FRONT_TOP - 1) err(`${at}: a front piece hides more than boots (top ${Math.round(it.y - it.h)})`);
          if (it.y > D.VH - D.DECOR_HUD) err(`${at}: rooted in the HUD band (y ${it.y})`);
          if (!(D.DECOR_BG[D.decorKey(sc)] || {}).front) err(`${at}: this backdrop has no ground in front of the walkers`);
        }
      }
    }
    for (const k in count) if (count[k] > 4) err(`${id}: ${k} stands there ${count[k]} times`);
    if (a.front.length > 6) err(`${id}: ${a.front.length} front pieces crowd the fight`);
    for (const [x1, x2] of D.decorSolid(sc)) if (!(x2 > x1)) err(`${id}: decorSolid range ${x1}..${x2}`);
  }
  for (const id of ids) if (D.decorPiece(id).flags === 'x' && !landmarks.has(id)) err(`decor ${id}: a hand-placed piece that no screen places`);
  if (decorated < 85) err(`only ${decorated} screens are decorated`);
  // the scattered landmark art (flower beds, webs, coral, toadstools, bone heaps) keeps its count and stays on screen
  const want = { flowers: 9, webs: 3, reef: 7, mushrooms: 6, bones: 5 };
  for (const [id, sc] of Object.entries(D.SCREENS)) {
    const n = (sc.feat || []).reduce((s, f) => s + (want[f] || 0), 0), got = D.screenScatter(sc);
    if (got.length !== n || got.some(([b, x, w]) => typeof b !== 'string' || !(x > -40 && x < 1100) || !(w > 30))) err(`${id}: scattered landmark art changed (${got.length} of ${n})`);
  }
  // the hooks: the two scripts are loaded, and the frame draws the back layer behind everyone and the front layer over them
  const page = fs.readFileSync(new URL('index.html', root), 'utf8'), frame = fs.readFileSync(new URL('js/render/render.js', root), 'utf8');
  if (!page.includes('js/data/decor.js') || !page.includes('js/render/decor.js')) err('index.html loads js/data/decor.js and js/render/decor.js');
  if (!(frame.indexOf('Decor.prepare(') > 0 && frame.indexOf('Decor.drawBack(') > 0 && frame.indexOf('Decor.drawFront(') > frame.indexOf('Decor.drawBack('))) err('render.js prepares the decoration and draws its back layer before its front layer');
}

// Scenery life (js/data/life.js): every sprite has its painting, every screen's life is the same on
// every visit, stays on the screen and off the townsfolk, and none of it is a creature.
{
  const D = loadGame();
  const root = new URL('../', import.meta.url);
  const has = (f) => fs.existsSync(new URL(f, root));
  const manifest = ['a5', ...fs.readdirSync(new URL('assets/', root)).filter((f) => /^spritecook-assets\.z\d+\.json$/.test(f)).map((f) => f.slice(18, -5))].flatMap((r) => JSON.parse(fs.readFileSync(new URL(`assets/spritecook-assets.${r}.json`, root), 'utf8')));   // and the zones' own records
  const sprites = Object.keys(D.LIFE_SPR);
  for (const n of sprites) {
    const [w, h, ax, ay] = D.LIFE_SPR[n];
    if (!(w > 2 && w < 80 && h > 2 && h < 130 && ax >= 0 && ax <= 1 && ay >= 0 && ay <= 1)) err(`life sprite ${n}: size or anchor`);
    if (!has(`assets/props/lf_${n}.webp`)) err(`life sprite ${n}: assets/props/lf_${n}.webp is missing`);
    if (!manifest.some((m) => m.file === `assets/props/lf_${n}.webp` && /^[0-9a-f-]{36}$/.test(m.asset_id))) err(`life sprite ${n}: not in assets/spritecook-assets.a5.json`);
  }
  for (const f of fs.readdirSync(new URL('assets/props/', root))) if (/^lf_/.test(f) && !D.LIFE_SPR[f.slice(3, -5)]) err(`assets/props/${f} belongs to no life sprite`);
  const need = (n, why) => { if (!D.LIFE_SPR[n]) err(`${why}: no sprite ${n}`); };
  for (const k in D.LIFE_KIND) { const K = D.LIFE_KIND[k]; for (const n of [].concat(K.frames || [], K.fly || [], [K.stand, K.peck, K.hop, K.rise].filter(Boolean))) need(n, `life kind ${k}`); }
  for (const n of ['crab1', 'crab2', 'crab3', 'crab4', 'frog1', 'frog2', 'snow_streak', 'snow_curl', 'smoke1', 'smoke2', 'smoke3', 'smoke4', 'splash1', 'splash2', 'splash3', 'ripple']) need(n, 'life');
  for (const [name, tbl] of [['DECOR_SWAY', D.DECOR_SWAY], ['DECOR_BLOOM', D.DECOR_BLOOM], ['DECOR_PERCH', D.DECOR_PERCH], ['DECOR_LIGHT', D.DECOR_LIGHT], ['DECOR_ANIM', D.DECOR_ANIM]])
    for (const id in tbl) if (!D.decorPiece(id)) err(`${name}: ${id} is no decoration piece`);
  for (const id in D.DECOR_ANIM) { for (const n of D.DECOR_ANIM[id][0]) need(n, `DECOR_ANIM ${id}`); if (D.DECOR_SWAY[id]) err(`${id} both sways and is animated`); }
  for (const id in D.DECOR_LIGHT) if (!['warm', 'cool', 'green'].includes(D.DECOR_LIGHT[id][2])) err(`DECOR_LIGHT ${id}: kind of light`);
  const keys = new Set(Object.values(D.SCREENS).map((sc) => D.decorKey(sc)));
  for (const k in D.LIFE_BG) {
    if (!keys.has(k)) err(`LIFE_BG ${k}: no screen has this backdrop`);
    const c = D.LIFE_BG[k];
    for (const [kind] of [].concat(c.fl || [], c.pe || [], c.cr || [])) if (!D.LIFE_KIND[kind]) err(`LIFE_BG ${k}: no kind ${kind}`);
    for (const list of [c.fa, c.ri]) for (const n of (list && list[0]) || []) need(n, `LIFE_BG ${k}`);
    for (const [x, y] of c.smoke || []) if (!(x > 0 && x < 960 && y > 60 && y < 400)) err(`LIFE_BG ${k}: chimney at ${x}, ${y}`);
    for (const [x1, x2, y, s, spr] of c.fish || []) { need(spr, `LIFE_BG ${k}`); if (!(x1 >= 0 && x2 <= 960 && x2 - x1 > 100 && y > 380 && y < 480 && s > 0.4 && s <= 1)) err(`LIFE_BG ${k}: water ${x1}..${x2} at ${y}`); }
  }
  let alive = 0;
  for (const [id, sc] of Object.entries(D.SCREENS)) {
    if (!D.LIFE_BG[D.decorKey(sc)]) { err(`${id}: backdrop ${D.decorKey(sc)} has no life`); continue; }
    const W = sc.w || 960, first = JSON.stringify(D.screenLife(sc)), list = D.screenLife(sc);
    delete sc._life;
    if (JSON.stringify(D.screenLife(sc)) !== first) err(`${id}: life is not the same on every visit`);
    if (!list.length) err(`${id}: nothing lives here`); else alive++;
    if (list.length > D.LIFE_MAX) err(`${id}: ${list.length} living things, the cap is ${D.LIFE_MAX}`);
    const keep = D.decorKeepOut(sc, 'f');
    for (const a of list) {
      if ('name' in a || 'hp' in a) err(`${id}: scenery life must not look like a unit`);
      const xs = a.t === 'crab' ? [a.x0, a.x1] : a.t === 'frog' ? [a.x, a.x + a.d] : a.t === 'fish' ? [a.x1, a.x2] : 'x' in a ? [a.x] : [];
      for (const x of xs) if (!(x >= 0 && x <= W)) err(`${id}: ${a.t} at x ${x} is off the screen`);
      // what walks or sits on the ground keeps clear of townsfolk, doors, signs, chests and ropes
      if (a.t === 'crab' || a.t === 'frog' || (a.t === 'pe' && !a.on)) {
        if (Math.abs(a.y - 452) > 4) err(`${id}: ${a.t} is not on the ground line`);
        for (const x of xs) if (!D.decorFits(keep, x, 16, 99)) err(`${id}: ${a.t} at ${x} stands in a kept-clear range`);
      }
      if (a.t === 'pe' && a.on && !(D.DECOR_PERCH[a.on] && D.screenDecor(sc).back.some((d) => d.id === a.on))) err(`${id}: a bird sits on ${a.on}, which is not there`);
      if (a.t === 'cr' && !(a.y > 30 && a.y < 320 && a.s > 0.3 && a.s <= 1.1)) err(`${id}: a crossing flyer at ${a.y}, scale ${a.s}`);
      if ((a.t === 'fa' || a.t === 'ri') && !a.box && !(a.y <= 540 - D.DECOR_HUD + 4)) err(`${id}: ${a.t} lands in the HUD band`);
    }
    for (const [x, y, kind, r] of D.screenLights(sc)) if (!(x > 0 && x < W && y < 452 && r >= 18 && r <= 34 && kind)) err(`${id}: lamp light at ${x}, ${y}`);
  }
  if (alive < Object.keys(D.SCREENS).length) err(`only ${alive} screens have life`);
  // the hooks: both scripts load, the decoration layers call the life layers, and Reduce motion stills it
  const page = fs.readFileSync(new URL('index.html', root), 'utf8'), dec = fs.readFileSync(new URL('js/render/decor.js', root), 'utf8'), life = fs.readFileSync(new URL('js/render/life.js', root), 'utf8');
  if (!page.includes('js/data/life.js') || !page.includes('js/render/life.js')) err('index.html loads js/data/life.js and js/render/life.js');
  if (!dec.includes('Life.prepare(') || !dec.includes('Life.drawBack(') || !dec.includes('Life.drawFront(')) err('js/render/decor.js prepares and draws the scenery life');
  if (!life.includes('Settings.calm')) err('js/render/life.js honours the Reduce motion setting');
  if (/Game\.units\.push|Game\.npcs\.push/.test(life)) err('scenery life never becomes a unit');
}

// Decoration and the things that grow or live among it: ore veins and herbs stand clear of every bulky
// back piece and every front piece, on every screen and after every regrowth; a piece marked to stand
// once does; no little scenery crab scuttles where shore crabs are the creatures you fight.
{
  const D = loadGame();
  for (const [id, sc] of Object.entries(D.SCREENS)) {
    const d = D.screenDecor(sc), bulky = d.back.filter((it) => it.h > 30).concat(d.front);
    const nodes = D.screenNodes(sc, null);
    for (const n of nodes) if (!n.y) for (const it of bulky) if (Math.abs(it.x - n.x) < it.w / 2 + 12) err(`${id}: the ${n.kind} at ${n.x} stands against ${it.id} at ${it.x}`);
    for (let k = 0; k < 100 && nodes.length; k++) {
      const o = nodes[k % nodes.length], s = D.nodeSpot(sc, D.makeRng('node-' + id + '-regrow-' + k), nodes.filter((x) => x !== o));
      if (!s) { err(`${id}: a gathered node finds no spot to grow back`); break; }
      if (!s.y) for (const it of bulky) if (Math.abs(it.x - s.x) < it.w / 2 + 12) { err(`${id}: a node grows back at ${s.x}, against ${it.id} at ${it.x}`); k = 100; break; }
    }
    const count = {};
    for (const it of d.back.concat(d.front)) count[it.id] = (count[it.id] || 0) + 1;
    for (const pid in count) if (D.decorPiece(pid).flags.includes('1') && count[pid] > 1) err(`${id}: ${pid} stands ${count[pid]} times, once at most`);
    const crabMobs = (sc.spawns || []).some(([m]) => D.MOBS[m] && D.MOBS[m].arch === 'crab');
    if (crabMobs && D.screenLife(sc).some((a) => a.t === 'crab')) err(`${id}: a scenery crab among the Shore Crabs`);
  }
}

// The fishing line leaves the rod's painted tip, and a bending plant keeps its foot planted. Drawn
// through a pretend canvas that keeps the transform: for every race, both bodies and both facings,
// the point the rod records (RodTip) is where the tip of the rod's painting lands; the bands of a
// bending plant cover the whole painting, the foot is drawn untouched, the bend grows to B at the
// top, and the canvas's transform is left as it was.
{
  const R = loadGame(['js/render/units.js', 'js/render/hero.js', 'js/render/kitdata.js', 'js/render/herokit.js', 'js/render/heroback.js', 'js/render/life.js']);
  const mock = () => {
    const t = { m: [1, 0, 0, 1, 0, 0], st: [], draws: [] };
    const mul = (a, b, c, d, e, f) => { const m = t.m; t.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; };
    const api = {
      save() { t.st.push(t.m.slice()); }, restore() { if (t.st.length) t.m = t.st.pop(); },
      translate(x, y) { mul(1, 0, 0, 1, x, y); }, scale(x, y) { mul(x, 0, 0, y, 0, 0); }, rotate(a) { const c = Math.cos(a), s = Math.sin(a); mul(c, s, -s, c, 0, 0); },
      transform(a, b, c, d, e, f) { mul(a, b, c, d, e, f); }, setTransform(a, b, c, d, e, f) { t.m = [a, b, c, d, e, f]; }, resetTransform() { t.m = [1, 0, 0, 1, 0, 0]; },
      getTransform() { const m = t.m; return { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }; },
      drawImage(img, ...a) { t.draws.push({ img, a, m: t.m.slice() }); },
      measureText() { return { width: 10 }; },
    };
    const grad = { addColorStop() {} };
    return { t, ctx: new Proxy(api, { get: (o, k) => (k in o ? o[k] : k === 'canvas' ? { width: 300, height: 300 } : () => grad), set: () => true }) };
  };
  const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const rod = { naturalWidth: 240, naturalHeight: 200 }, g = R.WEAPON_GRIP.rod_cast;
  R.Icons = { art: { rod_cast: rod } };
  let checked = 0;
  for (const race of Object.keys(R.RACES)) for (const body of ['m', 'f']) for (const facing of [1, -1]) for (const workT of [0, 0.4, 1.3]) {
    const L = R.lookForPlayer({ race, cls: 'warrior', skin: '#e0b090', hair: '#553322', body, equip: {} });
    const WL = Object.assign({}, L, { dual: false, gear: Object.assign({}, L.gear, { weapon: { sub: 'rod', art: 'rod_cast', q: 0 }, offhand: null }) });
    const { t, ctx } = mock();
    const US = R.US || 1, ox = 400, oy = 452;
    Object.assign(R.RodTip, { on: false, want: true, ox, oy, sx: facing * US, sy: US });
    R.drawHumanoid(ctx, WL, { t: 0.3, walk: 0, moving: false, atk: -1, work: 'fish', workT, air: false, cast: false });
    R.RodTip.want = false;
    const d = t.draws.find((q) => q.img === rod);
    if (!d || !R.RodTip.on) { err(`fishing line: no rod tip for a ${race} (${body})`); continue; }
    const [dx, dy, dw, dh] = d.a.length === 4 ? d.a : d.a.slice(4);
    const [lx, ly] = at(d.m, dx + g[2] * dw, dy + g[3] * dh); // the tip of the painting, in the body's frame
    const wx = ox + facing * US * lx, wy = oy + US * ly;
    if (Math.hypot(wx - R.RodTip.x, wy - R.RodTip.y) > 0.01) err(`fishing line: a ${race} (${body}, facing ${facing}) holds the rod's tip at ${wx.toFixed(1)}, ${wy.toFixed(1)} and the line leaves ${R.RodTip.x.toFixed(1)}, ${R.RodTip.y.toFixed(1)}`);
    else checked++;
  }
  if (checked !== Object.keys(R.RACES).length * 12) err(`fishing line: ${checked} poses checked`);
  const ang = fs.readFileSync(new URL('../js/render/angler.js', import.meta.url), 'utf8'), rnd = fs.readFileSync(new URL('../js/render/render.js', import.meta.url), 'utf8');
  if (!/RodTip\.on \? RodTip\.x/.test(ang)) err('fishing line: js/render/angler.js does not start the line at RodTip');
  if (!/RodTip\.want = !!p\.fish/.test(rnd) || !/RodTip\.want = false/.test(rnd)) err('fishing line: Render.drawPlayer does not ask for the rod tip, and stop asking');
  if (!/RodTip\.ox = [^;]*jolt/.test(rnd)) err('fishing line: the hit-stop jolt is not added to the rod tip');
  const core = fs.readFileSync(new URL('../js/core/angler.js', import.meta.url), 'utf8');
  if (!/function startFishing[\s\S]*?if \(p\.form\) setForm\(p, null\)[\s\S]*?\n\}/.test(core) || !/function updateFishing[\s\S]*?p\.form \|\|[^\n]*p\.fish = null/.test(core)) err('fishing: a hero in a form (no rod in hand) must leave it to fish, and taking a form ends the fishing');

  // the bend
  for (const id in R.DECOR_BEND) {
    const b = R.DECOR_BEND[id];
    if (!R.DECOR_SWAY[id]) err(`DECOR_BEND ${id} does not sway`);
    if (!(b[0] >= 0.15 && b[0] <= 0.7 && b[1] >= 0 && b[1] <= 1)) err(`DECOR_BEND ${id}: ${b}`);
  }
  for (const id in R.DECOR_SWAY) if (!R.DECOR_BEND[id]) err(`${id} sways and has no DECOR_BEND (how much of it stays planted)`);
  const cv = { width: 80, height: 97 };
  for (const [K, oy] of [[2.37, 17.3], [4, -611.6]]) for (const [h, base] of [[48.5, 0.22], [28, 0.45], [70, 0.6]]) for (const B of [-14, -6, -1, 0.1, 0.6, 3, 9, 14]) {
    const s = { it: { x: 300, y: 452, w: 40, h }, cv, rest: Math.round(cv.height * (1 - base)) };
    const { t, ctx } = mock();
    R.Life.K = K; R.Life.oy = oy;
    R.Life.bent(ctx, s, 300, B);
    const tag = `bending plant (h ${h}, foot ${base}, bend ${B}, ${K} px a unit)`;
    if (t.m.some((v, i) => Math.abs(v - [1, 0, 0, 1, 0, 0][i]) > 1e-9)) err(`${tag}: the transform is not given back`);
    if (t.draws.length > R.LIFE_BANDS + 1) err(`${tag}: ${t.draws.length} draws`);
    const k = cv.height / h, top = 452 - h, bands = t.draws.map((q) => ({ m: q.m, a: q.a.length === 4 ? [0, 0, cv.width, cv.height, ...q.a] : q.a })).sort((p, q) => p.a[1] - q.a[1]);
    const footDraw = bands[bands.length - 1], foot = bands.length > 1 ? footDraw.a[5] : top + s.rest / k;
    if ((Math.abs(B) < 0.15) !== (bands.length === 1)) err(`${tag}: ${bands.length} draws`);
    if (bands.length > 1 && Math.abs(foot - (top + s.rest / k)) > 0.5 / K + 1e-6) err(`${tag}: the foot starts at ${foot.toFixed(2)}, not at its painted row`);
    const move = (q, y) => at(q.m, q.a[4], y)[0] - q.a[4]; // how far a row of this band is pushed
    if (Math.abs(move(footDraw, foot)) > 1e-6 || Math.abs(move(footDraw, 452)) > 1e-6 || Math.abs(footDraw.a[5] + footDraw.a[7] - 452) > 1e-6) err(`${tag}: the foot moves`);
    let src = 0, dst = top;
    for (const q of bands) {
      const [sx, sy, sw, sh, dx, dy, dw, dh] = q.a;
      if (Math.abs(dh - sh / k) > 1e-6 || Math.abs(dw - 40) > 1e-6 || sx !== 0 || sw !== cv.width) err(`${tag}: a band is stretched`);
      // each row of the painting is drawn once, the bands meet edge to edge, and where two meet is a whole row of the screen
      if (Math.abs(sy - src) > 1e-6 || Math.abs(dy - dst) > 1e-6) err(`${tag}: a band starts at row ${sy.toFixed(2)} (${dy.toFixed(2)}), the one above ended at ${src.toFixed(2)} (${dst.toFixed(2)}): a gap or a row painted twice`);
      if (q !== bands[0] && Math.abs((dy * K + oy) - Math.round(dy * K + oy)) > 1e-6) err(`${tag}: two bands meet between rows of the screen at ${dy.toFixed(3)} (a seam would show)`);
      src = sy + sh; dst = dy + dh;
      if (q !== footDraw) for (const y of [dy, dy + dh / 2, dy + dh]) { const u = (foot - y) / (foot - top), want = B * u * u; if (Math.abs(move(q, y) - want) > (y === dy + dh / 2 ? 0.25 : 1e-6)) err(`${tag}: a row at ${y.toFixed(1)} moves ${move(q, y).toFixed(2)}, its bend says ${want.toFixed(2)}`); }
    }
    if (Math.abs(src - cv.height) > 1e-6) err(`${tag}: rows of the painting are left out`);
    const topMove = move(bands[0], top);
    if (Math.abs(topMove - (Math.abs(B) < 0.15 ? 0 : B)) > 1e-6) err(`${tag}: the top moves ${topMove}, not ${B}`);
  }
  R.Life.K = 0; R.Life.oy = 0;
  const lifeSrc = fs.readFileSync(new URL('../js/render/life.js', import.meta.url), 'utf8').match(/\n  drawSway\([\s\S]*?\n  \},\n\n  \/\/ One swaying[\s\S]*?\n  bent\([\s\S]*?\n  \},/);
  if (!lifeSrc || /\bnew \w|\[\s*\]|\{\s*\}|=>|getTransform|\.slice\(|\.map\(/.test(lifeSrc[0]) || /ctx\.rotate/.test(lifeSrc[0])) err('js/render/life.js: drawSway and bent must allocate nothing a frame and never turn the whole piece');
}

// Facial hair: every style has a unique key and a label, 'default' keeps the race's own look (a dwarf
// man's full beard, a bare face for everyone else and every woman), each style draws on every race
// that offers it, from the side and from behind, a new hero stores the choice, a save from before it
// loads as 'default', and the creation screen's Random only rolls indices inside its lists.
{
  const F = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js',
    'js/render/units.js', 'js/render/hero.js', 'js/render/heroback.js']);
  F.Store.get = (k, f) => f; F.Store.set = () => true;
  const { FACIAL_HAIR, facialFor, facialHairOf, randomCreate } = F;
  const keys = FACIAL_HAIR.map(([k]) => k);
  if (new Set(keys).size !== keys.length) err('facial hair: every style key is unique');
  if (keys[0] !== 'default' || !keys.includes('none')) err("facial hair: the list starts with 'default' and has 'none'");
  if (keys.length < 11 || keys.length > 14) err(`facial hair: 10 to 12 styles besides the race's own, got ${keys.length - 1}`);
  for (const [k, label] of FACIAL_HAIR) if (!/^[a-z]+$/.test(k) || !label || label.length > 15) err(`facial hair: ${k} needs a short label (it shows between the arrows), got '${label}'`);
  for (const race of F.RACE_ORDER) {
    const list = facialFor(race);
    if (list[0][0] !== 'default' || !list.some(([k]) => k === 'none') || list.some(([k]) => !keys.includes(k))) err(`facial hair: ${race}'s list is drawn from FACIAL_HAIR, starting with 'default'`);
    for (const body of ['m', 'f']) {
      const own = facialHairOf(race, 'default', body === 'f');
      if (own !== (race === 'dwarf' && body === 'm' ? 'full' : null)) err(`facial hair: a ${race} ${body === 'f' ? 'woman' : 'man'} keeps the race's own face by default, got ${own}`);
      if (facialHairOf(race, 'none', body === 'f') !== null || facialHairOf(race, undefined, body === 'f') !== own || facialHairOf(race, 'nonsense', body === 'f') !== own) err(`facial hair: ${race}: 'none' is bare, a missing or unknown key is the race's own`);
    }
  }
  if (facialHairOf('minotaur', 'moustache', false) !== null) err('facial hair: a style a race does not offer falls back to its own look');
  // every style draws on every race that offers it: in profile standing, walking, striking, casting, fallen and riding, and from behind on a rope
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : k === 'getTransform' ? () => ({ a: 1, b: 0 }) : k === 'measureText' ? () => ({ width: 10 }) : noop), set: (o, k, v) => { o[k] = v; return true; } });
  let drawn = 0;
  for (const race of F.RACE_ORDER) for (const [k] of facialFor(race)) for (const body of ['m', 'f']) for (const P of [{}, { moving: true, walk: 1.3 }, { atk: 0.3 }, { cast: true }, { dead: true }, { ride: true }, { climb: 1 }]) {
    try {
      const L = F.lookForPlayer({ race, cls: 'warrior', skin: F.RACES[race].skins[0], hair: F.RACES[race].hairs[0], hairStyle: 'default', facialHair: k, body, equip: F.starterGear('warrior') });
      if (k !== 'default' && body === 'm' && L.fhair !== (k === 'none' ? null : k)) err(`facial hair: ${race} ${k} shows as ${L.fhair}`);
      F.drawHumanoid(ctx, L, Object.assign({ t: 0.4, walk: 0, moving: false, atk: -1 }, P)); drawn++;
    } catch (e) { err(`facial hair: ${race} ${k} (${body}) fails to draw: ${e.message}`); }
  }
  if (!drawn) err('facial hair: nothing was drawn');
  // a new hero keeps the choice; one made without it, and a save from before it, read 'default'
  const ch = F.newCharacter('Beard', 'human', 'warrior', '#fff', '#000', 'short', 'm', 'forked');
  if (ch.facialHair !== 'forked' || F.makePlayer(ch).facialHair !== 'forked') err('facial hair: newCharacter stores the chosen style and the hero carries it');
  if (F.newCharacter('Bare', 'human', 'warrior', '#fff', '#000').facialHair !== 'default') err("facial hair: a hero made without a choice has 'default'");
  const old = JSON.parse(JSON.stringify(F.newCharacter('Old', 'dwarf', 'warrior', '#fff', '#000', 'braid')));
  delete old.facialHair;
  const op = F.makePlayer(old);
  if (op.facialHair !== 'default' || F.lookForPlayer(op).fhair !== 'full') err("facial hair: a save from before facial hair loads as 'default' and a dwarf keeps his beard");
  // Random: every index within its list, women mostly bare, dwarf men mostly bearded
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let fem = 0, femBare = 0, dw = 0, dwBeard = 0;
  for (let i = 0; i < 4000; i++) {
    const r = randomCreate(i % 2 ? rnd : () => 0.9999999999);
    const R = F.RACES[r.race];
    if (!R || !F.CLASSES[r.cls] || !['m', 'f'].includes(r.body)) { err(`random: bad pick ${JSON.stringify(r)}`); break; }
    for (const [k, n] of [['skin', R.skins.length], ['hair', R.hairs.length], ['style', F.stylesFor(r.race).length], ['facial', facialFor(r.race).length]]) if (!(Number.isInteger(r[k]) && r[k] >= 0 && r[k] < n)) { err(`random: ${k} ${r[k]} is outside 0..${n - 1} for ${r.race}`); i = 1e9; }
    if (!(i % 2)) continue; // the edge rolls (all 0.9999…) only check the ranges
    if (r.body === 'f') { fem++; if (facialFor(r.race)[r.facial][0] === 'none') femBare++; }
    else if (r.race === 'dwarf') { dw++; if (facialHairOf('dwarf', facialFor('dwarf')[r.facial][0], false)) dwBeard++; }
  }
  if (fem && femBare / fem < 0.75) err(`random: women are clean-shaven most of the time, got ${femBare}/${fem}`);
  if (dw && dwBeard / dw < 0.75) err(`random: dwarf men are bearded most of the time, got ${dwBeard}/${dw}`);
}

// The hero worn slim and the names centred on their parchment: every painted set knows how thick its
// pieces are painted (KIT_DATA w, tools/build_kit.py), a piece painted thicker than the body is worn a
// size smaller and never larger, and both ribbons a name can be written on ship, the long one for long names.
{
  const K = loadGame(['js/render/kitdata.js', 'js/render/herokit.js']);
  const limbs = ['pauldron', 'uarm', 'fore', 'thigh', 'shin'];
  for (const [id, d] of Object.entries(K.KIT_DATA)) {
    // a set's arm socket (the shoulder moved onto its painted arm hole) stays a small nudge
    if (d.arm && !(Array.isArray(d.arm) && d.arm.length === 2 && d.arm.every((v) => Math.abs(v) <= 4))) err(`kit ${id}: arm socket ${JSON.stringify(d.arm)} should be [dx, dy] within 4 body units`);
    const w = d.w;
    if (!w) { err(`kit ${id}: no girth (run tools/build_kit.py --girth)`); continue; }
    const t = w.torso;
    if (!(Array.isArray(t) && t.length === 2 && t.every((v) => v > 4 && v < 40))) err(`kit ${id}: torso girth ${JSON.stringify(t)}`);
    if (w.skirt && !(Array.isArray(w.skirt) && w.skirt.length === 2 && w.skirt.every((v) => v > 4 && v < 60))) err(`kit ${id}: skirt girth ${JSON.stringify(w.skirt)}`);
    for (const n of limbs) if (d.p && d.p[n] && !(w[n] > 1 && w[n] < 30)) err(`kit ${id}: ${n} girth ${w[n]}`);
    const k = { w };
    for (const n of limbs) if (w[n]) {
      const f = K.kitFit(k, n, K.KIT_ROOM[n]);
      if (!(f > 0.4 && f <= 1)) err(`kit ${id}: ${n} worn at ${f}`);
      if (K.kitFit(k, n, w[n] + 1) !== 1) err(`kit ${id}: ${n} shrinks with room to spare`);
    }
    if (K.kitFit(k, 'torso', t[0] + 1, t[1] + 1) !== 1) err(`kit ${id}: cuirass shrinks with room to spare`);
    if (!(K.kitFit(k, 'torso', t[0] / 2, t[1]) <= 0.5 + 1e-9)) err(`kit ${id}: a cuirass too deep in front is not worn smaller`);
  }
  if (K.kitFit(null, 'torso', 1, 1) !== 1 || K.kitFit({}, 'uarm', 1) !== 1) err('kitFit: a sheet without girths is worn as painted');
  const ui = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8'), css = fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  for (const f of ['ribbon', 'ribbon_long']) if (!fs.existsSync(new URL(`../assets/ui/${f}.webp`, import.meta.url))) err(`assets/ui/${f}.webp is missing`);
  if (!css.includes('ribbon_long.webp')) err('style.css puts long names on the long ribbon');
  for (const hook of ['fitRibbon(el.firstElementChild, 37)', "fitLine($('.gm-name', w)"]) if (!ui.includes(hook)) err(`js/ui.js: ${hook} (names centred on their parchment)`);
  const R = loadGame(['js/ui.js']);
  for (const r of R.RIBBONS) if (!(r.room > 0.5 && r.room < 0.9 && r.cy > 0.5 && r.cy < 0.7 && r.w > r.h)) err(`ribbon ${r.cls}: ${JSON.stringify(r)}`);
  if (!(R.RIBBONS[1].w / R.RIBBONS[1].h > R.RIBBONS[0].w / R.RIBBONS[0].h)) err('the long ribbon is longer than the short one');
}

// ---- more outfits per armour type and look tier (KIT_MORE in js/render/herokit.js): a piece made now (kv) is
// worn as any painted outfit of its tier, picked by its own number so the outfits come up about as often each;
// a piece made before keeps the outfit it showed, and a look in the wardrobe keeps the outfit it was found in
{
  const K = loadGame(['js/render/kitdata.js', 'js/render/herokit.js']);
  const { KIT_DATA, KIT_LOOKS, KIT_MORE, KIT_POOL } = K;
  for (const k in KIT_MORE) for (const id of KIT_MORE[k]) if (!KIT_DATA[id] || !id.startsWith(k) || KIT_LOOKS[k].includes(id)) err(`outfit ${id}: a painted sheet of its own, added to ${k}`);
  const worn = {}, plain = {};
  for (const sub of ['cloth', 'leather', 'mail', 'plate']) for (const slot of ['head', 'chest', 'legs', 'hands', 'feet']) for (let l = 1; l <= 32; l += 1) for (const q of [1, 2, 3, 4, 5]) for (let i = 0; i < 3; i++) {
    const it = K.genEquip({ ilvl: l, q, slot, sub, rng: K.makeRng(`outfit-${sub}-${slot}-${l}-${q}-${i}`) });
    if (it.kv !== 1) { err(`${it.name}: a new armour piece is not marked to wear any outfit of its tier`); continue; }
    const t = K.lookTier(it), id = K.kitIdFor(it), k = it.sub + t;
    if (!id || !id.startsWith(it.sub)) { err(`${it.name} (${k}) wears ${id}`); continue; }
    if (K.kitIdFor(JSON.parse(JSON.stringify(it))) !== id) err(`${it.name}: its outfit changes on a reload`);
    (worn[k] ||= new Set()).add(id);
    if (KIT_POOL[k].includes(id)) { const c = (plain[k] ||= {}); c[id] = (c[id] || 0) + 1; }
  }
  for (const sub of ['cloth', 'leather', 'mail', 'plate']) for (let t = 1; t <= 5; t++) {
    const k = sub + t, need = t < 5 ? 3 : 2, n = worn[k] ? worn[k].size : 0;
    if (n < need) err(`${sub} gear of look tier ${t} is worn as ${n} outfits, fewer than ${need}`);
    const c = plain[k] || {}, total = Object.values(c).reduce((a, b) => a + b, 0), pool = KIT_POOL[k];
    for (const id of pool) if (!(c[id] / total > 0.5 / pool.length && c[id] / total < 1.6 / pool.length)) err(`outfit ${id} is ${Math.round(100 * (c[id] || 0) / total)}% of plain ${k} pieces (${pool.length} outfits)`);
  }
  // a piece made before (no kv) keeps its old outfit; a recruit's clothes are one matched first outfit
  for (let i = 0; i < 30; i++) {
    const a = { kind: 'equip', slot: 'chest', sub: ['cloth', 'leather', 'mail', 'plate'][i % 4], q: 2, ilvl: 3 + (i % 26), name: 'Old Vest ' + i };
    if (!KIT_LOOKS[a.sub + K.lookTier(a)].includes(K.kitIdFor(a))) err(`${a.name}: a piece made before the new outfits wears ${K.kitIdFor(a)}`);
  }
  for (const c of CLASS_ORDER) {
    const g = K.starterGear(c), ids = new Set();
    for (const sl of ['head', 'chest', 'legs', 'hands', 'feet']) if (g[sl]) { if (g[sl].kv) err(`${c}: the recruit's ${sl} is marked to wear any outfit`); ids.add(K.kitIdFor(g[sl])); }
    if (ids.size > 1) err(`${c}: the recruit's clothes are ${[...ids].join(', ')}, not one outfit`);
  }
  // an item may name its outfit (how a wardrobe look keeps it); one of another armour type or none painted is ignored
  const base = { kind: 'equip', slot: 'chest', sub: 'plate', q: 3, ilvl: 24, name: 'Warden Cuirass', kv: 1 };
  if (K.kitIdFor(Object.assign({}, base, { kit: 'plate1iron' })) !== 'plate1iron') err('an item that names its outfit wears it');
  if (K.kitIdFor(Object.assign({}, base, { kit: 'cloth1moss' })) === 'cloth1moss' || K.kitIdFor(Object.assign({}, base, { kit: 'nosuchkit' })) === 'nosuchkit') err('an outfit of another armour type, or none painted, is not worn');
  // the wardrobe keeps each outfit of one icon apart, shows each as found, and gives a look kept without one its outfit
  const W = loadGame(['js/render/kitdata.js', 'js/render/herokit.js', 'js/ui_wardrobe.js']);
  const piece = (kit) => ({ kind: 'equip', slot: 'chest', sub: 'plate', q: 1, ilvl: 3, name: 'Breastplate', color: '#888888', kit });
  const sa = W.lookSnap(piece('plate1iron')), sb = W.lookSnap(piece('plate1scrap'));
  if (sa.kit !== 'plate1iron' || sa.look !== sb.look || W.lookKey(sa) === W.lookKey(sb)) err('two outfits of one icon are two looks in the wardrobe');
  if (W.kitIdFor(W.lookItem(sa)) !== 'plate1iron' || W.kitIdFor(W.lookItem(JSON.parse(JSON.stringify(sb)))) !== 'plate1scrap') err('a look in the wardrobe shows the outfit it was found in');
  const looks = {}, hero = { cls: 'warrior', equip: {}, bags: [] };
  W.Chron = { get: () => ({ looks }), dirty: false, save() {} };
  const old = { slot: 'chest', sub: 'plate', q: 1, color: '#888888', look: sa.look, name: 'Old', lt: 1 }, ko = [old.slot, old.sub, old.look, old.color].join('|') + '|t1';
  looks[ko] = Object.assign({}, old);
  if (W.wardrobeLearn(hero, piece('plate1')) || Object.keys(looks).length !== 1 || looks[ko].kit !== 'plate1') err('a look kept without an outfit learns the outfit it showed');
  if (!W.wardrobeLearn(hero, piece('plate1iron')) || !W.wardrobeLearn(hero, piece('plate1scrap')) || Object.keys(looks).length !== 3) err('finding another outfit of a kept icon adds a look');
  if (W.wardrobeLearn(hero, piece('plate1iron')) || Object.keys(looks).length !== 3) err('an outfit found again is not a new look');
  if (!/class="wd-kit" style="background:#[0-9a-f]{6};border-color:#[0-9a-f]{6}"/.test(W.kitSwatch(sa)) || W.kitSwatch({ slot: 'chest', sub: 'plate' }) || W.kitSwatch({ slot: 'weapon', sub: 'sword', kit: 'nosuchkit' })) err('a wardrobe cell shows which outfit its look is');
  // the chest leads the outfit: the hero's new pieces of the chest's armour type and look tier wear its
  // outfit, painted style or not, so a full set is one matched outfit; a named outfit (a wardrobe look) still wins
  let one = 0, sets = 0;
  for (const sub of ['cloth', 'leather', 'mail', 'plate']) for (let l = 1; l <= 30; l++) for (const q of [1, 2, 3, 4]) for (let i = 0; i < 6; i++) {
    const e = {}; let t0 = 0, same = true;
    for (const slot of ['head', 'chest', 'legs', 'hands', 'feet']) {
      const it = K.genEquip({ ilvl: l, q, slot, sub, rng: K.makeRng(`lead-${sub}-${l}-${q}-${i}-${slot}`) });
      e[slot] = it; const t = K.lookTier(it);
      if (it.sub !== sub || (t0 && t !== t0)) same = false; t0 = t;
    }
    if (!same) continue;
    const L = { helm: '#111111' }; K.heroKitLook(L, e, {});
    const ids = new Set(Object.values(L.kit || {}));
    sets++; if (ids.size === 1 && ids.has(K.kitIdFor(e.chest))) one++; else err(`a full ${sub} set of look tier ${t0} is worn as ${[...ids].join(', ')}`);
    if (L.kit.chest !== K.kitIdFor(e.chest)) err('the chest wears its own outfit');
  }
  if (sets < 200 || one !== sets) err(`full sets worn as one outfit: ${one} of ${sets}`);
  const pc = (slot, extra) => Object.assign({ kind: 'equip', slot, sub: 'plate', q: 2, ilvl: 3, name: 'Piece ' + slot, kv: 1, lt: 1 }, extra);
  let L = {}; K.heroKitLook(L, { chest: pc('chest', { kit: 'plate1scrap' }), head: pc('head', { kit: 'plate1iron' }), legs: pc('legs'), feet: pc('feet', { kv: 0, name: 'Old Boots' }), hands: pc('hands', { lt: 2 }) }, {});
  if (L.kit.chest !== 'plate1scrap' || L.kit.legs !== 'plate1scrap') err('a new piece wears the outfit the chest is worn as');
  if (L.kit.head !== 'plate1iron') err('a piece that names its outfit keeps it under another chest');
  if (L.kit.feet !== K.kitIdFor(pc('feet', { kv: 0, name: 'Old Boots' }))) err('a piece made before the new outfits keeps its own outfit');
  if (!L.kit.hands.startsWith('plate2')) err('a piece of another look tier keeps an outfit of its own tier');
  L = {}; K.heroKitLook(L, { chest: pc('chest', { kit: 'plate1scrap' }), legs: pc('legs', { sub: 'mail', name: 'Mail Legs' }) }, {});
  if (!L.kit.legs.startsWith('mail1')) err('a piece of another armour type keeps an outfit of its own type');
  L = {}; K.heroKitLook(L, { chest: pc('chest', { kit: 'plate1iron', lt: 3 }), legs: pc('legs', { lt: 3, look: 'legs_plate5' }) }, {});
  if (L.kit.legs !== 'plate3ember') err('a piece in a painted style wears its style under a chest of another tier\'s outfit');
  L = {}; K.heroKitLook(L, { chest: pc('chest', { lt: 3, look: 'chest_plate7' }), legs: pc('legs', { lt: 3, look: 'legs_plate5' }), head: pc('head', { lt: 3 }) }, {});
  if (L.kit.chest !== 'plate3sun' || L.kit.legs !== 'plate3sun' || L.kit.head !== 'plate3sun') err('a chest in a painted style dresses the hero in its style');
  L = {}; K.heroKitLook(L, { legs: pc('legs', { kit: 'plate1iron' }), feet: pc('feet') }, {});
  if (L.kit.feet !== 'plate1iron') err('with no chest, the legs lead the outfit');
}

// The Amberfall Wolds (js/data/zone_amberfall.js, js/data/zone_amberfall_dress.js): between the coast and
// the fen, reached by a road from each and walked through to the Old Amber; every map of it dressed and alive.
{
  const D = loadGame(), af = Object.keys(D.SCREENS).filter((k) => D.SCREENS[k].zone === 'amberfall');
  const lifeJs0 = () => fs.readFileSync(new URL('../js/render/life.js', import.meta.url), 'utf8');
  const rj0 = () => fs.readFileSync(new URL('../js/render/render.js', import.meta.url), 'utf8');
  const zo = D.ZONE_ORDER;
  if (zo.indexOf('amberfall') !== zo.indexOf('saltmarsh') + 1) err('Amberfall comes right after the Saltmarsh in ZONE_ORDER');
  // (0.4 of the Saltmarsh's pay: the Wolds come on top of the main road, and the whole game keeps its pace)
  { const qs = Object.values(D.QUESTS).filter((q) => !q.daily && (D.SCREENS[D.NPCS[q.giver].screen].zone === 'amberfall' || q.id === 'sm_lanterns')), sum = Math.round(qs.reduce((x, q) => x + q.xpf, 0) * 100) / 100;
    if (qs.length !== 16 || sum !== 2.6) err(`Amberfall Wolds: 16 quests paying 2.60 in all, not ${qs.length} and ${sum}`); }
  if (af.length !== 7 || !D.HUBS.includes('af2') || !D.REP_ZONES.includes('amberfall') || D.ZONE_TIER.amberfall !== 4) err('Amberfall: seven maps, a hub, renown and a gathering tier');
  const road = (a, b) => (D.SCREENS[a].objects || []).find((o) => o.t === 'door' && o.to === b && o.kind === 'road');
  for (const [a, b] of [['sm3', 'af1'], ['af1', 'sm3'], ['df4', 'af4'], ['af4', 'df4']]) if (!road(a, b)) err(`Amberfall: no road from ${a} to ${b}`);
  for (const [a, b] of [['sm3', 'af1'], ['df4', 'af4']]) if (!road(a, b).free) err(`${a}: the road to ${b} leaves the map's ledges as they were`);
  // the ledges the coast and the fen had before the roads came
  const was = { sm3: [[420, 660]], df4: [[310, 550]] };
  for (const id in was) if (JSON.stringify(D.screenPlats(D.SCREENS[id]).map((p) => [Math.round(p.x1), Math.round(p.x2)])) !== JSON.stringify(was[id])) err(`${id}: its ledges moved`);
  const lair = (D.SCREENS.af5.objects || []).find((o) => o.to === 'af5c');
  if (!lair || lair.needs !== 'af_sallow' || !D.QUESTS.af_sallow) err('the Heart of the Old Amber opens once Mother Sallow is dead');
  const scen = fs.readFileSync(new URL('../js/render/scenery.js', import.meta.url), 'utf8');
  if (!scen.includes("BUILDING_ART.push('hollowroot')") || !fs.existsSync(new URL('../assets/buildings/hollowroot.webp', import.meta.url))) err('the hollow maple of the Old Amber is painted');
  for (const q of Object.values(D.QUESTS)) if (q.id.startsWith('af_') && !(q.lvl >= 12 && q.lvl <= 18)) err(`${q.id}: level ${q.lvl} outside the Wolds' 12-18`);
  if (D.QUESTS.sm_lanterns.giver !== 'quill' || D.QUESTS.sm_lanterns.to !== 'wendeline') err('the lanterns quest leads from Port Gullwatch to Lanternfold');
  if (!D.RARES.amberfall || D.RARES.amberfall.screen !== 'af5' || !D.MOBS.rare_emberpelt) err('Amberfall: its rare prowls the Antler Stair, the far end of the wolds');
  for (const m of ['leafdrift_sprite', 'bracken_lynx', 'duskwing_moth', 'coven_tapper']) if (!D.GLEAM_NAMES[m]) err(`${m}: no gleaming name`);
  if (D.MOBS.hearthorn.rank !== 'boss' || D.MOBS.mother_sallow.rank !== 'elite') err('Amberfall: Hearthorn is the boss, Mother Sallow the elite');
  { // the stag is drawn as tall as the fen's wyrm, its rival boss of the same level (a boar's body is low: 46 against a drake's 78)
    const SH = { boar: 46, drake: 78 }, tall = (m) => SH[m.arch] * m.size;
    if (tall(D.MOBS.hearthorn) < 0.95 * tall(D.MOBS.hydrax)) err('Amberfall: Hearthorn is drawn smaller than Hydrax');
    const sh = fs.readFileSync(new URL('../js/render/sprites.js', import.meta.url), 'utf8');
    if (!sh.includes('boar: 46') || !sh.includes('drake: 78')) err('Amberfall: the boss-height check needs the SPRITE_H values it copies');
  }
  if (!D.NPCS.warden_af2 || !D.NPCS.qm_af2 || !(D.SCREENS.af2.objects || []).some((o) => o.t === 'bank')) err('Lanternfold has its warden, quartermaster and bank');
  // every map decorated and alive; the squirrels keep to the ground, as many as asked for, left of the touch
  // skill wheel, and they sit where they are seen (drawn over the posts and veins): clear of townsfolk and the front pieces
  let squirrels = 0;
  for (const id of af) {
    const sc = D.SCREENS[id], d = D.screenDecor(sc), life = D.screenLife(sc), cfg = D.LIFE_BG[D.decorKey(sc)] || {};
    if (!d.back.length || !life.length) err(`${id}: undecorated or lifeless`);
    const sq = life.filter((a) => a.t === 'squirrel');
    if (sq.length !== (cfg.squirrel || 0)) err(`${id}: ${sq.length} squirrels of the ${cfg.squirrel || 0} asked for`);
    for (const a of sq) {
      squirrels++;
      if (Math.abs(a.y - 452) > 4 || !(a.x0 >= 60 && a.x1 <= ((sc.w || 960) > 960 ? sc.w : D.LIFE_SQUIRREL_HI) && a.x1 > a.x0)) err(`${id}: a squirrel off its ground or under the skill wheel (${a.x0}..${a.x1} at ${a.y})`);
      for (const x of [a.x0, a.x1]) {
        if ((sc.npcs || []).some((n) => Math.abs(D.NPCS[n].x - x) <= 34)) err(`${id}: a squirrel sits behind someone at ${x}`);
        if (d.front.some((f) => Math.abs(f.x - x) <= f.w / 2)) err(`${id}: a squirrel sits behind a front piece at ${x}`);
      }
    }
  }
  if (!squirrels) err('Amberfall: no squirrels');
  // Lanternfold: names and titles clear of each other (a short dwarf's title sits on his neighbours' name line,
  // so the quartermaster needs a wide berth), and the bank chest clear of everyone
  {
    const af2 = Object.values(D.NPCS).filter((n) => n.screen === 'af2').sort((a, b) => a.x - b.x), qm = D.NPCS.qm_af2;
    for (const n of af2) if (n !== qm && Math.abs(n.x - qm.x) < 150) err(`Lanternfold: ${n.id} stands under the quartermaster's title`);
    for (let i = 1; i < af2.length; i++) if (af2[i].x - af2[i - 1].x < 100) err(`Lanternfold: ${af2[i - 1].id} and ${af2[i].id} stand too close for their names`);
    const bank = D.SCREENS.af2.objects.find((o) => o.t === 'bank');
    if (af2.some((n) => Math.abs(n.x - bank.x) < 90)) err('Lanternfold: the bank chest stands on someone');
  }
  // the stable prices Lanternfold by the road, between Port Gullwatch and Rookmire, and no existing town moves
  {
    const at = D.SCREENS.af2.hubAt, i = (h) => D.HUBS.indexOf(h);
    if (!(at > i('sm2') && at < i('df2'))) err('Lanternfold is priced between Port Gullwatch and Rookmire');
    if (D.HUBS.slice(0, 9).join() !== 'bv1,sf1,gw3,sm2,df2,cp2,tb1,fs2,sr1') err('the old towns keep their places in HUBS');
    const ui = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');
    if (!ui.includes('Math.abs(roadAt(id) - roadAt(here))')) err('js/ui.js prices a flight by its road distance');
  }
  // no ore veins in the living tree; fish in the mill brook
  if (D.screenNodes(D.SCREENS.af5c).length) err('the Heart of the Old Amber grows ore veins');
  if (!(D.LIFE_BG.town_lantern.fish || []).length) err('Lanternfold: no fish in its mill brook');
  // the bracken and the heather sway only where plants bend at their tips (DECOR_BEND); else they stand still
  if (D.DECOR_BEND) { if (!D.DECOR_SWAY.amberwood_bracken || !D.DECOR_BEND.fells_heather) err('Amberfall: bracken and heather bend at the tips'); }
  else if (D.DECOR_SWAY.amberwood_bracken || D.DECOR_SWAY.fells_heather) err('Amberfall: bracken and heather would turn as a whole, cut line and all');
  // a door near the edge keeps its label on the stage
  const rj = fs.readFileSync(new URL('../js/render/render.js', import.meta.url), 'utf8');
  if (!rj.includes('lx = clamp(x, cam + half, cam + VW - half)')) err('a door label near the edge is clamped onto the stage');
  for (const n of ['squirrel1', 'squirrel2', 'squirrel3', 'squirrel4']) if (!D.LIFE_SPR[n]) err(`life sprite ${n} missing`);
  const lifeJs = lifeJs0();
  if (!lifeJs.includes("a.t === 'squirrel') this.squirrel(") || !rj0().includes('Life.drawGround(ctx)')) err('js/render/life.js draws the squirrels, over the things on the ground');
  if (!/\n  autumn: \d+, sapgrove: \d+, fells: \d+, henge: \d+,\n/.test(scen) || !scen.includes('PAINTED_TOWN.lantern') || D.ZONE_THEME.amberfall !== 'autumn' || D.PLAT_BIOME.autumn !== 'autumn') err('Amberfall: its sky above, its town painting and its ledges');
}

// Starscar Dunes (25-29): reached by airship from Skyhaven and back, its quests pay the planned
// share (16 of them, 7.30 in all), Sarqal waits behind the Starvault door until the lenses are found
// and the dig is broken, every screen has painted art, decoration rules, life, ore and herbs, its own
// music, and its lizards and blowing sand only where the sand is.
{
  const D = loadGame(), S = D.SCREENS, Z = 'starscar';
  const scs = Object.entries(S).filter(([, sc]) => sc.zone === Z && !sc.fish);   // (its fishing spot is checked below)
  if (!D.ZONES[Z] || D.ZONES[Z].lvl[0] !== 25 || D.ZONES[Z].lvl[1] !== 29 || !D.ZONE_ORDER.includes(Z) || !D.HUBS.includes('ss1')) err('Starscar Dunes is a 25-29 zone with its town in the hub list');
  if (scs.length !== 6) err(`Starscar Dunes has six screens, not ${scs.length}`);
  const door = (from, to) => (S[from].objects || []).find((o) => o.t === 'door' && o.to === to);
  if (!door('sr1', 'ss1') || !door('ss1', 'sr1') || !door('ss5', 'ss5c') || !door('ss5c', 'ss5')) err('Starscar Dunes: airship both ways between Skyhaven and Mirrorwell, and the Starvault door both ways');
  if (door('ss5', 'ss5c').needs !== 'ss_lenses') err('Starscar Dunes: the Starvault opens only once the lenses are found');
  if (D.SCREENS.ss1.hubAt !== D.HUBS.indexOf('sr1') + 1) err('Starscar Dunes: the stable prices Mirrorwell one stop past Skyhaven, wherever HUBS lists it');
  // Starwell Spring: a quiet fishing spot off the crater, with its painting, four painted fish and a painted angler
  if (!S.ssf || D.FISH_SPOT_BY_ZONE[Z] !== D.FISH_SPOTS.find((s) => s.id === 'ssf') || !door('ss3', 'ssf') || !door('ssf', 'ss3') || !D.LIFE_BG.fish_ss) err('Starscar Dunes: Starwell Spring, its fishing spot, joined to the Starscar both ways');
  if (!['assets/bg/fish_ss.webp', 'assets/mobs/npc_angler_ss.webp', 'assets/mobs/anim/npc_angler_ss_idle.webp', ...D.FISHES.filter((f) => f.zone === Z).map((f) => `assets/icons/${f.id}.webp`)].every((f) => fs.existsSync(f)) || D.FISHES.filter((f) => f.zone === Z).length !== 4) err('Starscar Dunes: Starwell Spring has its painting, its angler and four painted fish');
  const qs = Object.values(D.QUESTS).filter((q) => !q.daily && (S[D.NPCS[q.giver].screen].zone === Z || q.id === 'sr_mirrorwell'));
  const sum = Math.round(qs.reduce((a, q) => a + q.xpf, 0) * 100) / 100;
  // (0.3 of Starfall's pay: the Dunes come on top of Starfall, and the whole game keeps its pace)
  if (qs.length !== 16 || sum !== 2.22) err(`Starscar Dunes: 16 quests paying 2.22 in all, not ${qs.length} and ${sum}`);
  const boss = D.QUESTS.ss_sandcoil;
  if (!boss || !['ss_lenses', 'ss_dig'].every((p) => [].concat(boss.pre).includes(p)) || !boss.obj.some((o) => o.m === 'sarqal')) err('Starscar Dunes: Sarqal\'s quest follows the lenses and the dig');
  if (!(S.ss5c.spawns || []).some(([m]) => m === 'sarqal') || D.MOBS.sarqal.rank !== 'boss') err('Starscar Dunes: Sarqal is a boss and waits in the Starvault');
  if (D.PLAT_BIOME.dunes !== 'desert') err('Starscar Dunes: its ledges are the desert ones');
  const audio = fs.readFileSync('js/audio.js', 'utf8'), scen = fs.readFileSync('js/render/scenery.js', 'utf8'), rend = fs.readFileSync('js/render/render.js', 'utf8');
  if (!/\n  dunes: \{ key/.test(audio) || !/\n  town_oasis: \{ key/.test(audio) || !/\n  dunes: \{ bed/.test(audio) || !/\n  town_oasis: \{ bed/.test(audio)) err('Starscar Dunes: music and ambience for the dunes and for Mirrorwell');
  if (!scen.includes('THEMES.dunes = ') || !rend.includes('SIGN_FACE.dunes = ')) err('Starscar Dunes: sky colours and a signpost face for the dunes');
  for (const [id, sc] of scs) {
    const key = D.decorKey(sc);
    if (!D.DECOR_BG[key] || !D.LIFE_BG[key]) err(`${id}: decoration and life for ${key}`);
    if (sc.bg && !fs.existsSync(`assets/bg/${sc.bg}.webp`) && !fs.existsSync(`assets/bg/${sc.bg}.png`)) err(`${id}: painted backdrop ${sc.bg}`);
    if (!sc.safe) {
      const kinds = new Set(D.screenNodes(sc, null).map((n) => n.kind));
      if (!kinds.has('ore') || (!sc.cave && !kinds.has('herb'))) err(`${id}: ore${sc.cave ? '' : ' and herbs'} to gather`);
    }
    const life = D.screenLife(sc);
    if (life.some((a) => a.t === 'lizard' && (a.x1 <= a.x0 || a.x0 < 20 || a.x1 > (sc.w || D.VW) - 20))) err(`${id}: a lizard runs off its strip`);
  }
  for (const f of ['lizard1', 'lizard2', 'lizard3', 'lizard4', 'sand_curl', 'sand_streak']) if (!fs.existsSync(`assets/props/lf_${f}.webp`) || !D.LIFE_SPR[f]) err(`Starscar Dunes: scenery life sprite ${f}`);
  for (const b of ['starvault', 'camp_duskhand', 'sandarch']) if (!fs.readdirSync('assets/buildings').some((n) => n.startsWith(b + '.'))) err(`Starscar Dunes: building art ${b}`);
  if (!D.screenLife(S.ss2).some((a) => a.t === 'lizard') || !D.screenLife(S.ss2).some((a) => a.t === 'gust' && a.sand)) err('ss2: lizards and blowing sand on the open dunes');
  if (D.screenLife(S.ss1).some((a) => a.t === 'lizard') || D.screenLife(S.ss5c).some((a) => a.t === 'gust')) err('Starscar Dunes: no lizards in town, no blowing sand under the roof');
}

// The tuning tools: a seed makes a run repeatable (its own random stream and a stopped clock), and
// without one the game keeps the real Math and Date the tests have always used
{
  const a = loadGame([], { seed: 7 }), b = loadGame([], { seed: 7 }), c = loadGame([], { seed: 8 });
  const draw = (X) => [0, 1, 2, 3].map(() => X.Math.random());
  const da = draw(a), db = draw(b), dc = draw(c);
  if (da.join() !== db.join() || da.join() === dc.join() || da.some((v) => !(v >= 0 && v < 1))) err(`a seed gives its own repeatable stream: ${da} / ${db} / ${dc}`);
  if (a.Date.now() !== SEED_DATE || new a.Date().getTime() !== SEED_DATE || new a.Date(0).getTime() !== 0) err('a seeded game reads a stopped clock, and a date it is given as it is');
  if (a.todayKey() !== b.todayKey()) err('two seeded games share the same day (the Rift\'s modifiers and the bounty board)');
  if (a.genEquip({ ilvl: 10, q: 2, slot: 'chest', cls: 'mage' }).name !== b.genEquip({ ilvl: 10, q: 2, slot: 'chest', cls: 'mage' }).name) err('seeded games roll the same loot');
  if (!process.env.SEED && (G.Math !== Math || G.Date !== Date)) err('without a seed the game runs on the real Math and Date');
  if (loadGame([], { seed: 'rift' }).Math.random() === loadGame([], { seed: 'tier' }).Math.random()) err('a word seeds a stream of its own');
}
// How the bots arm and play each tree (tools/spec.mjs): what a tree asks for, its class can hold
{
  for (const [cls, trees] of Object.entries(SPEC)) {
    const c = CLASSES[cls];
    if (!c) { err(`SPEC: no class ${cls}`); continue; }
    if (trees.length > 3) err(`SPEC ${cls}: more than three trees`);
    trees.forEach((sp, i) => {
      const at = `SPEC ${cls} ${G.TALENTS[cls][i].name}`;
      if (sp.style && !['caster', 'melee', 'bear'].includes(sp.style)) err(`${at}: unknown style ${sp.style}`);
      if (sp.style === 'bear' && !c.abilities.some((a) => a.id === 'd_bear')) err(`${at}: fights in a form its class does not have`);
      if (sp.hands === '2h' && !c.weapons.some((w) => G.isTwoHand({ slot: 'weapon', sub: w }))) err(`${at}: a two-hander tree of a class without one`);
      if (sp.hands === 'dual' && !(c.dualOff && c.weapons.some((w) => !G.isTwoHand({ slot: 'weapon', sub: w })))) err(`${at}: two weapons for a class that cannot hold them`);
      if (sp.hands === 'shield' && c.offhand !== 'shield') err(`${at}: a shield for a class without one`);
      if (sp.hands && !['2h', 'dual', 'shield'].includes(sp.hands)) err(`${at}: unknown hands ${sp.hands}`);
      // a melee tree swings between its strikes: it has an instant melee strike to swing with
      if (sp.style === 'melee' && !c.abilities.some((a) => !a.cast && a.range === 'melee')) err(`${at}: a melee tree with no instant strike`);
    });
  }
}
// Holy Nova (Radiant Soul) and the Choirbell Charm's splash: each feeds on a bolt's own hits, never on
// the other's, so a Lightbearer with the relic hitting a pack ends its blow (they once fed each other
// until the stack gave out)
{
  const H = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  H.Store.get = (k, f) => f; H.Store.set = () => true;
  const { Game } = H;
  Object.assign(Game, { mode: 'play', t: 100, units: [], projectiles: [], ground: [], timers: [], drops: [], fx: [], particles: [], texts: [], hazards: [], screen: { id: 'sim', zone: 'greywood' }, screenState: { sim: { dead: {}, gathered: {} } } });
  const ch = H.newCharacter('T', 'human', 'priest', '#fff', '#000');
  ch.level = 30; delete ch.ranks; delete ch.slots;
  const p = H.makePlayer(ch); Game.player = p;
  H.autoTalents(p, 1);
  p.equip.ring = H.makeRelic('priest1');
  H.recalcPlayer(p);
  const foes = [500, 530, 560].map((x) => { const m = H.makeMob('timber_wolf', 30, x, null); m.st.maxHp = m.hp = 1e7; Game.units.push(m); return m; });
  let hits = 0;
  const _deal = H.dealDamage;
  H.dealDamage = function (...a) { if (++hits > 200) throw new Error('runaway'); return _deal.apply(this, a); };
  try {
    H.withAbCtx('pr_bolt', () => H.dealDamage(p, foes[0], 200, 'holy', {}));
    if (!(p.T.holyNova && p.T.rlsplash_pr_bolt)) err('the test hero has Radiant Soul and the Choirbell Charm');
    if (hits > 12 || !foes.slice(1).every((m) => m.hp < m.st.maxHp)) err(`a bolt into a pack: ${hits} hits, its neighbours struck ${foes.slice(1).map((m) => m.st.maxHp - m.hp)}`);
  } catch (e) { err('a Hallowed Bolt with Radiant Soul and the Choirbell Charm runs away: ' + e.message); }
  H.dealDamage = _deal;
}
// The first hour: the first six levels ease in with no cliff (the first two quick ones at most
// twice the one before, then at most 1.7 times), and join the formula at level 7 without a step
// back. A hero saved under the older, steeper curve with a level's worth of experience in hand
// takes that level on loading.
{
  const r = [];
  for (let L = 1; L < 8; L++) r.push(G.xpToNext(L + 1) / G.xpToNext(L));
  if (r.some((x, i) => x > (i < 2 ? 2 : 1.7) || x < 1)) err(`each early level asks a little more than the last: ${r.map((x) => x.toFixed(2))}`);
  if (!(G.levelPace(6) < G.levelPace(7) && G.levelPace(7) - G.levelPace(6) < 0.2)) err(`the early pace joins the formula at level 7: ${G.levelPace(6)} then ${G.levelPace(7)}`);
  const H = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  H.Store.get = (k, f) => f; H.Store.set = () => true;
  const ch = H.newCharacter('T', 'human', 'warrior', '#fff', '#000');
  ch.level = 4; ch.xp = 2900; ch.intro = true; // 2960 to level 5 before the curve eased
  H.Game.start(ch);
  const p = H.Game.player;
  if (p.level !== 5 || p.xp !== 2900 - H.xpToNext(4)) err(`an old save over the new threshold levels on loading: level ${p.level}, xp ${p.xp}`);
  const ch2 = H.newCharacter('T', 'human', 'mage', '#fff', '#000'); ch2.level = 9; ch2.xp = 100; ch2.intro = true;
  H.Game.start(ch2);
  if (H.Game.player.level !== 9 || H.Game.player.xp !== 100) err('a hero under its threshold loads as it was saved');
}
// Resources from blows: a warrior's Rage from a creature's blow is a steady amount counted before its
// defences (dodged and soaked blows too), once a second; a Dawnknight's swings restore mana, and
// Plated Faith adds mana from blows taken; the refunds of Echoing Thunder, Seedfall and Kindled Faith.
{
  const H = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  H.Input = { left: false, right: false, jumpPressed: false };
  H.Store.get = (k, f) => f; H.Store.set = () => true;
  const { Game, ABIL } = H;
  const rnd = Math.random;
  Math.random = () => 0.99; // no dodges, crits or procs unless a check asks for one
  try {
    const hero = (cls, talents, level = 30, tree = null) => {
      Object.assign(Game, { mode: 'play', transition: null, t: 100, units: [], projectiles: [], ground: [], timers: [], drops: [], fx: [], particles: [], texts: [], plats: [], screen: { id: 'sim', zone: 'greywood' }, screenState: { sim: { dead: {}, gathered: {} } } });
      const ch = H.newCharacter('T', 'human', cls, '#fff', '#000');
      ch.level = level; delete ch.ranks; delete ch.slots; ch.talents = talents || {};
      const p = H.makePlayer(ch); Game.player = p;
      if (tree != null) H.autoTalents(p, tree);
      p.x = 200; p.facing = 1; p.res = 0;
      return p;
    };
    const mob = (p, hit) => { const m = H.makeMob('meadow_boar', p.level, p.x + 30, null); m.st.maxHp = m.hp = 1e9; if (hit) m.st.hitMin = m.st.hitMax = hit; Game.units.push(m); return m; };
    const near = (a, b) => Math.abs(a - b) < 0.01;

    // Rage: 40 for a blow of the whole health bar, at least 4, counted before armor; once a second
    const w = hero('warrior', {}), wm = mob(w, Math.round(w.st.maxHp * 0.2)), want = 40 * wm.st.hitMin / w.st.maxHp;
    w.st.armor = 1e6; // the tank's own defences do not shrink it
    H.mobHit(wm, w, 1);
    if (!near(w.res, want)) err(`a creature's blow gives a warrior ${want.toFixed(1)} Rage before armor: ${w.res}`);
    H.mobHit(wm, w, 1);
    if (!near(w.res, want)) err(`and only once a second: ${w.res}`);
    Game.t += 1; Math.random = () => 0; H.mobHit(wm, w, 1); Math.random = () => 0.99; // dodged
    if (!near(w.res, 2 * want)) err(`a dodged blow still gives Rage: ${w.res}`);
    Game.t += 1; H.addAura(w, { id: 'soak', name: 'Soak', dur: 10, absorb: 1e6 }, w); const hp0 = w.hp; H.mobHit(wm, w, 1);
    if (!near(w.res, 3 * want) || w.hp !== hp0) err(`and so does one a shield soaks whole: ${w.res}`);
    Game.t += 1; wm.st.hitMin = wm.st.hitMax = 1; H.mobHit(wm, w, 1);
    if (!near(w.res, 3 * want + 4)) err(`a feeble blow still gives 4 Rage: ${w.res}`);
    Game.t += 1; const before = w.res; H.dealDamage(wm, w, 100, 'nature', { dot: true });
    if (w.res !== before) err('damage over time gives no Rage');

    // a Dawnknight's swing: a share of the bar (CLASSES.swingMana) per second of weapon speed, only when it lands;
    // a swing is STRIKES strikes, each giving its share
    const dk = hero('paladin', {}, 20), dm = mob(dk);
    dk.target = dm; dk.autoAttack = true; dk.swing = 0;
    H.updateAutoAttack(dk, 0.001);
    const per = dk.st.maxRes * H.CLASSES.paladin.swingMana * dk.st.wspd / 2; // STRIKES (js/core/player.js)
    if (!(per > 0) || !near(dk.res, per)) err(`a Dawnknight's swing restores ${per.toFixed(1)} mana: ${dk.res}`);
    dk.res = 0; dk.swing = 0; Math.random = () => 0; H.updateAutoAttack(dk, 0.001); Math.random = () => 0.99; // dodged
    if (dk.res !== 0) err(`a swing that misses restores none: ${dk.res}`);
    const sh = hero('shaman', {}, 20), sm = mob(sh); sh.target = sm; sh.autoAttack = true; sh.swing = 0; H.updateAutoAttack(sh, 0.001);
    if (sh.res !== 0) err('only a Dawnknight\'s swings restore mana');
    if (!/Weapon blows restore mana/.test(H.CLASSES.paladin.desc)) err('the Dawnknight\'s description tells of its mana from blows');

    // Plated Faith: a blow that strikes restores 2.6% of the mana per rank, once a second
    const bw = hero('paladin', { p_tough: 3 }, 20), bm = mob(bw, 10);
    H.mobHit(bm, bw, 1); H.mobHit(bm, bw, 1);
    if (!near(bw.res, bw.st.maxRes * 0.026 * 3)) err(`Plated Faith gives ${(bw.st.maxRes * 0.078).toFixed(1)} mana a second from blows: ${bw.res}`);
    const nf = hero('paladin', {}, 20), nm = mob(nf, 10); H.mobHit(nm, nf, 1);
    if (nf.res !== 0) err('without Plated Faith blows taken give no mana');
    // gear that lifts Plated Faith past its ranks lifts the armor, not the mana it gives back
    const gw = hero('paladin', { p_tough: 3 }, 20), gm = mob(gw, 10);
    gw.equip.neck = { uid: 'pf', kind: 'equip', slot: 'neck', sub: 'neck', ilvl: 20, q: 3, req: 1, stats: {}, fx: { tl_p_tough: 5 } };
    H.recalcPlayer(gw); gw.res = 0;
    if (!(H.tal(gw, 'manaGuard') > 0.1) || !(H.tal(gw, 'armor') > 0.5)) err(`test setup: gear should lift Plated Faith to 8 ranks: ${H.tal(gw, 'manaGuard')}`);
    H.mobHit(gm, gw, 1);
    if (!near(gw.res, gw.st.maxRes * H.MANA_GUARD_MAX) || H.MANA_GUARD_MAX !== 0.078) err(`Plated Faith lifted by gear still gives back at most 7.8% of the bar: ${gw.res} of ${gw.st.maxRes}`);
    // ranks gear lifts a talent by count as gear: with the gear's own cuts they can at most halve
    // what the learned ranks leave of a cooldown (Lance of the Just at eight ranks would take 24 sec
    // off Solar Lance's 20)
    const lj = hero('paladin', { p_tough: 3, p_vigor: 2, p_just: 3 }, 20), lance = H.ABIL.p_hammer;
    if (H.playerCd(lj, lance) !== lance.cd - 9) err(`three ranks of Lance of the Just take 9 sec off Solar Lance: ${H.playerCd(lj, lance)}`);
    lj.equip.neck = { uid: 'lj', kind: 'equip', slot: 'neck', sub: 'neck', ilvl: 20, q: 3, req: 1, stats: {}, fx: { tl_p_just: 5 } };
    H.recalcPlayer(lj);
    if (!(H.tal(lj, 'cd_p_hammer') >= 24)) err(`test setup: gear should lift Lance of the Just to 8 ranks: ${H.tal(lj, 'cd_p_hammer')}`);
    if (H.playerCd(lj, lance) !== (lance.cd - 9) / 2) err(`gear-lifted ranks take at most half of what the talent's own ranks leave of Solar Lance's cooldown: ${H.playerCd(lj, lance)}`);
    // and so does a cooldown cut rolled on gear: it halves what the talents leave, not the base
    lj.equip.neck = { uid: 'lj', kind: 'equip', slot: 'neck', sub: 'neck', ilvl: 20, q: 3, req: 1, stats: {}, fx: { cd_p_hammer: 15 } };
    H.recalcPlayer(lj);
    if (H.playerCd(lj, lance) !== (lance.cd - 9) / 2) err(`gear's cooldown cut halves at most what talents leave of Solar Lance: ${H.playerCd(lj, lance)}`);
    lj.equip.neck.fx = { cd_p_hammer: 3 }; H.recalcPlayer(lj);
    if (H.playerCd(lj, lance) !== lance.cd - 12) err(`a small cooldown cut on gear counts in full: ${H.playerCd(lj, lance)}`);

    // the refunds: 30% of the spell's cost (ECHO_REFUND)
    const flush = () => { for (const tm of Game.timers.splice(0)) H.withAbCtx(tm.ab, tm.fn); };
    const th = hero('shaman', {}, 30, 0), tm1 = mob(th);
    if (!th.T.overload) err('the Thunderhead plan holds Echoing Thunder');
    Math.random = () => 0.1; H.withAbCtx('s_bolt', () => H.dealDamage(th, tm1, 100, 'nature', {})); flush(); Math.random = () => 0.99;
    if (!near(th.res, H.playerCost(th, ABIL.s_bolt) * H.ECHO_REFUND)) err(`an echo of Echoing Thunder gives back 30% of a Lightning Bolt's cost: ${th.res}`);
    const sw = hero('druid', {}, 30, 0), dm2 = mob(sw);
    Math.random = () => 0.1; H.withAbCtx('d_thorn', () => H.dealDamage(sw, dm2, 100, 'nature', {})); flush(); Math.random = () => 0.99;
    if (!sw.T.eclipse || !near(sw.res, H.playerCost(sw, ABIL.d_thorn) * H.ECHO_REFUND)) err(`a Thornshot that plants a Seedfall Starseed gives back 30% of its cost: ${sw.res}`);
    const lb = hero('priest', {}, 30, 1), lm = mob(lb);
    lb.kindleN = 0;
    for (let i = 0; i < 2; i++) H.withAbCtx('pr_bolt', () => H.dealDamage(lb, lm, 100, 'holy', {}));
    if (lb.T.kindle !== 3 || !near(lb.res, H.playerCost(lb, ABIL.pr_bolt) * H.ECHO_REFUND)) err(`the Hallowed Bolt that readies a Kindled Faith Mend gives back 30% of its cost: ${lb.res}`);
    // Starweaver and Lightbearer: cheaper spells and a deeper bar from their first rows
    for (const [cls, tree] of [['druid', 0], ['priest', 1]]) {
      const h = hero(cls, {}, 30, tree);
      if (!(h.T.cost >= 0.12 && h.T.mana >= 0.15)) err(`${cls} tree ${tree}: its plan makes spells 12% cheaper and the bar 15% deeper (cost ${h.T.cost}, mana ${h.T.mana})`);
    }
    if (!(H.abilityCost(ABIL.s_fork, 30) < H.abilityCost(ABIL.s_bolt, 30) * 1.3)) err('Skyfall Chain costs at most 30% more than a Lightning Bolt');
  } finally { Math.random = rnd; }
}

// ---- The lower jump: it peaks at half its old height, the ledges stay where they were, and the ropes are
// the way up: every ledge on every map has one reaching it from the floor or the ledge below, clear of what
// stands on the floor; a gap between two ledges at one height is jumped or climbed round; creatures and
// pets climb the ropes; and a jump clears a slam, a charge or a shockwave for as long as it always did.
{
  const H = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
  H.Input = { left: false, right: false, up: false, down: false, jumpPressed: false, dropPressed: false }; H.Store.get = (k, f) => f; H.Store.set = () => true;
  const { Game } = H, GROUND = H.footY({}), OLD_PEAK = (715 * 715) / (2 * 1700);   // the jump was v 715 under a pull of 1700
  const hop = H.JUMP_PEAK / OLD_PEAK;
  if (!(hop > 0.45 && hop < 0.55)) err(`jump: it peaks at ${H.JUMP_PEAK.toFixed(1)}, ${Math.round(hop * 100)}% of the old ${OLD_PEAK.toFixed(1)}: about half`);
  if (H.PLAT_STEP !== 128) err(`ledges: one tier is still 128 high, not ${H.PLAT_STEP}`);
  if (!(H.JUMP_PEAK < H.PLAT_STEP - 30)) err('jump: it must not reach a ledge (the ropes are the way up)');
  // every ledge of every map where it was: the layouts and each map's pieces, to the pixel
  const shapes = JSON.stringify(H.PLAT_LAYOUTS) + JSON.stringify(H.PLAT_W);
  if (shapes !== '{"causeway":[["XL",0,1]],"summit":[["XL",0,1],["L",0,2]],"towers":[["XL",0,1],["S",-130,2],["S",130,2]],"overlook":[["XL",0,1],["S",135,2]],"highroad":[["S",-255,1],["XL",0,2]],"stairs":[["L",-120,1],["L",120,2]],"arch":[["L",-185,1],["S",0,2],["L",185,1]],"terraces":[["L",-250,1],["L",0,2],["L",250,1]],"gap":[["L",-165,1],["L",165,1]],"knoll":[["L",0,1],["S",0,2]],"shelf":[["L",0,1]]}{"XL":400,"L":260,"S":140}') err('ledges: a layout or a piece size changed');
  {
    const all = Object.keys(H.SCREENS).sort().map((id) => { const sc = H.SCREENS[id]; sc.id = sc.id || id; return [id, H.screenPlats(sc).map((q) => [q.k, q.x1, q.x2, q.y, q.art])]; }).filter(([, l]) => l.length);
    const str = JSON.stringify(all); let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
    if (all.length !== 62 || h.toString(16) !== 'f4d48e5') err(`ledges: the 62 maps' ledges moved (${all.length} maps, ${h.toString(16)})`);
  }
  // a hero's jump, frame by frame: how high, how long, how far at a walk, and how long it counts as clear
  const ch = H.newCharacter('T', 'human', 'warrior', '#fff', '#000'); ch.level = 20;
  Object.assign(Game, { mode: 'play', t: 100, units: [], projectiles: [], ground: [], waves: [], timers: [], drops: [], fx: [], particles: [], texts: [], plats: [], ropes: [], screen: { id: 'sim', zone: 'greywood' }, screenState: { sim: { dead: {}, gathered: {} } } });
  const p = H.makePlayer(ch); Game.player = p;
  const run = (n, fn) => { for (let i = 0; i < n; i++) { if (fn) fn(i); H.updatePlayer(p, 1 / 60); Game.t += 1 / 60; } };
  const stand = (x, y) => { Object.assign(p, { x, y, gy: y, vy: 0, air: false, climb: null, hop: false, hopLandT: null, jumpBuf: 0, coyote: 0, dropT: 0 }); Object.assign(H.Input, { left: false, right: false, up: false, down: false, jumpPressed: false, dropPressed: false }); };
  stand(300, GROUND); H.Input.jumpPressed = true; H.Input.right = true;
  let peak = 0, air = 0, clear = 0, landX = null;
  run(120, (i) => { if (p.air) air++; if (i > 2 && landX == null && !p.air) landX = p.x; peak = Math.max(peak, GROUND - p.y); if (H.jumpedClear(p)) clear++; });
  H.Input.right = false;
  if (!(peak > 65 && peak < 80)) err(`jump: a hero's jump peaks at ${peak.toFixed(1)}, about 75`);
  if (!(air / 60 > 0.58 && air / 60 < 0.75)) err(`jump: ${(air / 60).toFixed(2)} s in the air: quick, not floaty, not a hop`);
  // (the old jump spent 46 frames more than 22 over the floor: a slam, a charge or a crest found it clear that long)
  if (clear < 46) err(`jump: it counts as clear of a blow along the floor for ${clear} frames, less than the 46 it always had`);
  const reach = landX - 300;
  // gaps: two ledges at one height with a gap between are jumped from lip to lip at a walk, or each has a
  // rope route up from the floor; on every map every ledge has a rope reaching it from the footing below,
  // and the climb reaches every one from the floor
  const rift = H.SCREENS.rift1, maps = Object.values(H.SCREENS).filter((sc) => H.screenPlats(sc).length).map((sc) => [sc.id, sc]);
  for (let i = 0; i < 60; i++) { // the Rift's echo rooms draw a shape of any kind, anywhere it fits
    const sc = { id: 'rift-test' + i, zone: 'rift', theme: H.ZONE_THEME[H.REP_ZONES[i % H.REP_ZONES.length]], spawns: rift.spawns || [], objects: rift.objects || [] };
    sc._plats = H.riftPlats(sc); if (sc._plats.length) maps.push([sc.id, sc]);
  }
  let checked = 0;
  for (const [id, sc] of maps) {
    const ps = H.screenPlats(sc), rs = H.screenRopes(sc);
    Game.plats = ps; Game.ropes = rs; checked++;
    for (const q of ps) if (q.y !== GROUND - H.PLAT_STEP * q.tier || !(q.tier === 1 || q.tier === 2)) err(`${id}: a ledge at ${q.y}, not a whole tier up`);
    for (const r of rs) {
      const own = ps.find((q) => q.y === r.top && r.x >= q.x1 && r.x <= q.x2);
      if (!own) { err(`${id}: the rope at ${r.x} hangs from no ledge`); continue; }
      const under = ps.filter((q) => q.y > r.top && r.x >= q.x1 + 6 && r.x <= q.x2 - 6).sort((a, b) => a.y - b.y)[0];
      if (r.bot !== (under ? under.y : GROUND)) err(`${id}: the rope at ${r.x} stops at ${r.bot}, not on the footing below it`);
      if (ps.some((q) => q.y > r.top && q.y < r.bot && Math.abs(r.x - q.cx) <= q.w / 2 + 4)) err(`${id}: the rope at ${r.x} hangs down through a lower ledge's painting`);
      if (rs.some((o) => o !== r && Math.abs(o.x - r.x) <= 40)) err(`${id}: two ropes side by side at ${r.x}`);
      for (const o of sc.objects || []) if (o.t === 'door' && Math.abs(o.x - r.x) < 100) err(`${id}: the rope at ${r.x} hangs by a door`);
      for (const n of sc.npcs || []) if (Math.abs(H.NPCS[n].x - r.x) < 60) err(`${id}: the rope at ${r.x} hangs by ${n}`);
      if (r.bot === GROUND) {
        for (const o of sc.objects || []) if (o.t !== 'door' && !o.y && Math.abs(o.x - r.x) < 20) err(`${id}: the rope at ${r.x} hangs onto the ${o.t} at ${o.x}`);
        for (const [m, xs] of sc.spawns || []) for (const x of xs) if (Math.abs(x - r.x) < 20) err(`${id}: the rope at ${r.x} hangs onto ${m}'s spawn point at ${x}`);
      }
    }
    for (const [pid, x, , k] of (H.DECOR_SCREEN[sc.id] || {}).place || []) { const d = H.decorPiece(pid), half = d.h * (k || 1) * d.aspect * 0.4; for (const r of rs) if (Math.abs(r.x - x) < half + 22) err(`${id}: the rope at ${r.x} hangs in front of ${pid}`); }
    // every ledge: a rope up to it, and a climb that gets there from the floor (rope after rope)
    for (const q of ps) {
      if (!rs.some((r) => r.top === q.y && r.x >= q.x1 && r.x <= q.x2)) err(`${id}: the ${q.k} ledge at ${Math.round(q.cx)} has no rope`);
      const gx = Math.round(q.cx), r0 = H.ropeRoute(60, GROUND, gx, q.y);
      if (!r0 || r0.bot !== GROUND) err(`${id}: no climb from the floor up to the ${q.k} ledge at ${gx}`);
    }
    for (const a of ps) for (const b of ps) {
      if (a === b || a.y !== b.y || b.x1 <= a.x2 + 8) continue;
      const gap = b.x1 - a.x2;
      if (gap > reach && !(H.ropeRoute(60, GROUND, a.cx, a.y) && H.ropeRoute(60, GROUND, b.cx, b.y))) err(`${id}: a ${Math.round(gap)} gap the jump cannot cross, and no rope up to both sides`);
    }
    // a creature on the floor climbs to every ledge, and back down
    for (const q of ps) {
      const m = H.makeMob(Object.keys(H.MOBS).find((k) => !H.MOBS[k].rank && !H.MOBS[k].fly && H.MOBS[k].arch === 'wolf'), 10, 60, null);
      m.y = m.gy = GROUND; Game.units = [m];
      const goal = { x: Math.round(q.cx), gy: q.y };
      let got = false, climbed = false;
      for (let i = 0; i < 60 * 20 && !got; i++) { H.stepFall(m, 1 / 60); if (m.climb) climbed = true; if (!m.climb) got = H.pathToward(m, goal, 150, 1 / 60); }
      if (!got || !climbed) err(`${id}: a creature does not climb from the floor to the ${q.k} ledge at ${goal.x}`);
      got = false;
      for (let i = 0; i < 60 * 10 && !got; i++) { H.stepFall(m, 1 / 60); if (!m.climb) got = H.pathToward(m, { x: 120, gy: GROUND }, 150, 1 / 60); }
      if (!got) err(`${id}: a creature on the ${q.k} ledge at ${goal.x} does not come back down`);
    }
  }
  if (checked < 100) err(`ropes: only ${checked} maps with ledges checked`);
  // the hero takes a rope: Up at it, or (out of a fight) a jump at its foot; climbs a tier in about two
  // thirds of a second and steps off onto the ledge at the top; in a fight a jump is a jump
  Game.plats = [{ k: 'L', cx: 400, w: 260, tier: 1, x1: 280, x2: 520, y: GROUND - 128 }];
  Game.ropes = [{ x: 298, top: GROUND - 128, bot: GROUND, art: 'rope_hemp' }];
  stand(298 + H.ROPE_REACH - 2, GROUND); H.Input.up = true; run(1);
  if (!p.climb) err('rope: Up beside a rope takes hold of it');
  let t = 0; run(120, () => { if (p.climb) t++; });
  if (p.climb || p.gy !== GROUND - 128 || p.air || p.x !== 298) err(`rope: the climb ends standing on the ledge at its top (gy ${p.gy})`);
  if (!(t / 60 > 0.55 && t / 60 < 0.8)) err(`rope: one tier is climbed in ${(t / 60).toFixed(2)} s`);
  stand(304, GROUND); H.Input.jumpPressed = true; run(1);
  if (!p.climb) err('rope: a jump at a rope\'s foot takes hold of it');
  stand(304, GROUND); p.combatT = 0; Game.units = []; H.enterCombat(p); H.Input.jumpPressed = true; run(1);
  if (p.climb || !(p.vy < 0)) err('rope: in a fight a jump at a rope is a jump');
  // dodging: a jump taken as a slam lands still clears it in the jump's last moment, a step later does not
  stand(600, GROUND); Game.units = []; Game.plats = []; Game.ropes = []; p.combatT = 0;
  H.Input.jumpPressed = true; run(2); for (let i = 0; i < 80 && p.air; i++) run(1);
  if (p.air || !H.jumpedClear(p)) err('dodge: just down from a jump still counts as clear');
  run(12); if (H.jumpedClear(p)) err('dodge: 0.2 s after landing the hero is on the floor again');
  stand(600, GROUND); if (H.jumpedClear(p)) err('dodge: standing on the floor is not clear');
  // the README says how the ledges are climbed
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  if (!/climbed by (?:the|their) ropes/i.test(readme)) err('README: say that the ledges are climbed by their ropes');
}

// ---- a broad race's chest is strong, not a barrel, and two-handers have their own blow (js/render/hero.js
// trunkBuild, twoHandPose; js/render/herokit.js kitTrunkSize). Every painted cuirass on every race, body and
// armour type, drawn: no deeper than the drawn trunk and a thin shell (KIT_THICK), no bigger a size than
// KIT_LONG, and a broad race's chest at most a little deeper for its height than a man's; the slim races
// wear theirs as before. A greatsword or a greatmace takes the two-handed blow (the blade level at
// SWING_CONTACT a little below level and still cutting down, already coming down in front when an
// auto-attack's damage lands, low past the body in the follow-through, the trunk turned into it, the front
// foot out, the wrists cocked and both fists on the grip, the stance eased in and out of a stride);
// a one-hander, a staff and the off hand's stab keep theirs.
{
  const R = loadGame(['js/render/units.js', 'js/render/hero.js', 'js/render/kitdata.js', 'js/render/herokit.js', 'js/render/heroback.js']);
  const mock = () => {
    const t = { m: [1, 0, 0, 1, 0, 0], st: [], draws: [], fists: [] };
    const mul = (a, b, c, d, e, f) => { const m = t.m; t.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; };
    const api = {
      save() { t.st.push(t.m.slice()); }, restore() { if (t.st.length) t.m = t.st.pop(); },
      translate(x, y) { mul(1, 0, 0, 1, x, y); }, scale(x, y) { mul(x, 0, 0, y, 0, 0); }, rotate(a) { const c = Math.cos(a), s = Math.sin(a); mul(c, s, -s, c, 0, 0); },
      transform(a, b, c, d, e, f) { mul(a, b, c, d, e, f); }, setTransform(a, b, c, d, e, f) { t.m = [a, b, c, d, e, f]; }, resetTransform() { t.m = [1, 0, 0, 1, 0, 0]; },
      getTransform() { const m = t.m; return { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }; },
      drawImage(img, ...a) { t.draws.push({ img, a, m: t.m.slice() }); },
      // a hand's fist (hand(): an ellipse 0.44 by 0.5 of the arm's width), where it lands and after which drawing
      ellipse(x, y, rx, ry) { if (Math.abs(rx / ry - 0.88) < 1e-6) { const m = t.m; t.fists.push({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5], r: Math.hypot(m[0], m[1]) * ry, after: t.draws.length }); } },
      measureText() { return { width: 10 }; },
    };
    const grad = { addColorStop() {} };
    return { t, ctx: new Proxy(api, { get: (o, k) => (k in o ? o[k] : k === 'canvas' ? { width: 300, height: 300 } : () => grad), set: () => true }) };
  };
  for (const id of Object.keys(R.KIT_DATA)) { const d = R.KIT_DATA[id]; R.HeroKit.sheets[id] = { img: { id }, far: { id, far: 1 }, p: d.p, c: d.c, b: d.b || null, hair: !!d.hair, w: d.w || null }; }
  const P0 = { t: 0.3, walk: 0, moving: false, atk: -1, air: false, cast: false };
  // the cuirass as drawn: its scale (body px per sheet px) from the transform it is drawn with
  const cuirass = (race, body, type, id) => {
    const L = R.lookForPlayer({ race, cls: 'warrior', skin: '#e0b090', hair: '#553322', body, equip: {} });
    L.kit = { chest: id }; L.chestType = type; L.robe = false; L.cape = null;
    const { t, ctx } = mock(); R.drawHumanoid(ctx, L, P0);
    const p = R.KIT_DATA[id].p.torso, d = t.draws.find((q) => q.img === R.HeroKit.sheets[id].img && q.a[0] === p[0] && q.a[1] === p[1]);
    return d ? Math.hypot(d.m[0], d.m[1]) : null;
  };
  const deep = {}; let n = 0;
  for (const race of Object.keys(R.RACES)) for (const body of ['m', 'f']) for (const id of Object.keys(R.KIT_DATA)) {
    const type = id.replace(/\d.*/, ''), w = R.KIT_DATA[id].w && R.KIT_DATA[id].w.torso;
    if (!w || !R.KIT_DATA[id].p.torso) continue;
    const look = R.RACES[race].look, H = 62 * (look.h || 1), u = H / 62, heavy = type === 'mail' || type === 'plate';
    const tw = H * 0.3 * R.trunkBuild(look.w || 1, heavy, true) * (body === 'f' ? 0.87 : 0.91);
    const s = cuirass(race, body, type, id);
    if (!s) { err(`chest: no cuirass drawn for ${race} ${body} in ${id}`); continue; }
    n++;
    const size = s / (u / R.KIT_Q); // the size it is worn at, 1 as painted on a man
    if (size > R.KIT_LONG + 1e-9) err(`chest: ${race} ${body} wears ${id} ${size.toFixed(3)} times as painted (KIT_LONG ${R.KIT_LONG}): the hem hangs low`);
    for (const k of [0, 1]) if (w[k] * R.KIT_Q * s > 0.47 * tw + R.KIT_THICK * u + 1e-6) err(`chest: ${id} on a ${race} ${body} reaches ${(w[k] * R.KIT_Q * s / u).toFixed(2)} ${k ? 'behind' : 'in front'}, past the drawn trunk and a thin shell`);
    const key = `${body}:${type}`, dd = (deep[key] = deep[key] || {});
    dd[race] = Math.max(dd[race] || 0, (w[0] + w[1]) * R.KIT_Q * s / H);
  }
  if (n < 8 * 2 * 60) err(`chest: only ${n} cuirasses checked`);
  for (const key in deep) for (const race of ['dwarf', 'orc', 'minotaur']) {
    const r = deep[key][race] / deep[key].human;
    if (!(r < 1.16)) err(`chest: a ${race}'s ${key} chest is ${r.toFixed(2)} times a man's depth for its height (a barrel; at most 1.16)`);
  }
  // the slim races keep their build (their trunk and cuirass size as before the broad races were fitted)
  for (const race of Object.keys(R.RACES)) {
    const W = R.RACES[race].look.w || 1;
    if (W > 1.05) { if (R.trunkBuild(W, false, true) >= W || R.trunkBuild(W, false, false) !== W) err(`chest: a ${race} is leaner only under a painted chest piece`); continue; }
    for (const heavy of [false, true]) if (R.trunkBuild(W, heavy, true) !== (heavy ? (1 + (W - 1) * 0.5) * 0.92 : W) || R.kitTrunkSize(R.trunkBuild(W, heavy, true), heavy) !== 1) err(`chest: a ${race}'s trunk changed`);
  }

  // the blade's angle as drawn (0 hanging down, PI/2 pointing ahead), from the weapon painting's transform
  const KEY = { greatsword: 'greatsword1', greatmace: 'greatmace1', sword: 'sword', staff: 'staff' }, art = {};
  for (const k in KEY) art[KEY[k]] = { naturalWidth: 200, naturalHeight: 200, k };
  R.Icons = { art };
  const blade = (race, body, sub, P) => {
    const L = R.lookForPlayer({ race, cls: 'warrior', skin: '#e0b090', hair: '#553322', body, equip: {} });
    L.gear = Object.assign({}, L.gear, { weapon: { sub, art: KEY[sub], q: 1 }, offhand: null, offWeapon: null });
    const { t, ctx } = mock(); R.drawHumanoid(ctx, L, Object.assign({}, P0, P));
    const d = t.draws.find((q) => q.img === art[KEY[sub]]);
    if (!d) return null;
    const g = R.WEAPON_GRIP[KEY[sub]], m = d.m, dx = (g[2] - g[0]) * 200, dy = (g[3] - g[1]) * 200; // grip to tip, in the painting
    return Math.atan2(m[0] * dx + m[2] * dy, m[1] * dx + m[3] * dy);
  };
  for (const race of Object.keys(R.RACES)) for (const body of ['m', 'f']) {
    for (const sub of ['greatsword', 'greatmace']) {
      const at = (atk, more) => blade(race, body, sub, Object.assign({ atk }, more));
      const level = at(0.5), low = at(0.66), up = at(0.26), rest = at(-1), hit = at(0.38);
      if (!(level > 1.15 && level < 1.5)) err(`two-handed: a ${race} ${body}'s ${sub} is not a little below level, cutting down into the enemy, at the moment of contact (${level.toFixed(2)})`);
      if (!(hit > 2.0 && hit < 2.7)) err(`two-handed: a ${race} ${body}'s ${sub} is not already coming down in front of the body when an auto-attack lands (SWING_HIT, ${hit.toFixed(2)})`);
      if (!(low > 0.6 && low < 1.25)) err(`two-handed: a ${race} ${body}'s ${sub} does not carry on low past the body (${low.toFixed(2)})`);
      const back = (up + 2 * Math.PI) % (2 * Math.PI); // past straight up (PI) and above level behind (3 PI / 2)
      if (!(back > 3.4 && back < 4.7)) err(`two-handed: a ${race} ${body}'s ${sub} is not raised up over the back shoulder in the wind-up (${back.toFixed(2)})`);
      if (!(Math.abs(at(0) - rest) < 0.02 && Math.abs(at(1) - rest) < 0.02)) err(`two-handed: a ${race} ${body}'s blow does not start and end at rest`);
      let prev = at(0), jump = 0;
      for (let k = 0.01; k <= 1.0001; k += 0.01) { const a = at(Math.min(1, k)); let d = Math.abs(a - prev); if (d > Math.PI) d = 2 * Math.PI - d; jump = Math.max(jump, d); prev = a; }
      if (jump > 0.3) err(`two-handed: a ${race} ${body}'s ${sub} jumps ${jump.toFixed(2)} rad between frames`);
      for (const more of [{ moving: true, walk: 1.3 }, { ride: true }, { air: true }]) if (at(0.5, more) == null) err(`two-handed: no ${sub} drawn in a blow ${JSON.stringify(more)}`);
    }
    for (const sub of ['sword', 'staff']) { const a = blade(race, body, sub, { atk: 0.66 }); if (a > 0.6 && a < 1.25) err(`two-handed: a ${sub} takes the two-handed blow`); }
    // both fists on the grip, over the haft: the weapon hand at the grip and the off hand a fist behind it
    // on the haft's line, clear of each other; a one-hander has only its own hand there
    const fists = (sub, P) => {
      const L = R.lookForPlayer({ race, cls: 'warrior', skin: '#e0b090', hair: '#553322', body, equip: {} });
      L.gear = Object.assign({}, L.gear, { weapon: { sub, art: KEY[sub], q: 1 }, offhand: null, offWeapon: null });
      const { t, ctx } = mock(); R.drawHumanoid(ctx, L, Object.assign({}, P0, P));
      const i = t.draws.findIndex((q) => q.img === art[KEY[sub]]), d = t.draws[i];
      return d ? { d, on: t.fists.filter((f) => f.after > i) } : null;
    };
    for (const atk of [0.2, 0.3, 0.38, 0.5, 0.62, 0.76]) for (const back of [false, true]) {
      const f = fists('greatsword', { atk, back });
      if (!f) { err(`two-handed: no greatsword drawn for a ${race} ${body} at ${atk}`); continue; }
      const g = R.WEAPON_GRIP.greatsword1, m = f.d.m, dx = (g[2] - g[0]) * 200, dy = (g[3] - g[1]) * 200, ux = m[0] * dx + m[2] * dy, uy = m[1] * dx + m[3] * dy, ul = Math.hypot(ux, uy);
      const hx = m[4], hy = m[5]; // the grip, where the weapon hand holds it (the painting is drawn about it)
      const near = f.on.find((q) => Math.hypot(q.x - hx, q.y - hy) < q.r), off = f.on.find((q) => q !== near);
      if (!near || !off) { err(`two-handed: a ${race} ${body} at ${atk}${back ? ' facing left' : ''} does not show both fists over the grip (${f.on.length})`); continue; }
      const ox = off.x - hx, oy = off.y - hy, along = (ox * ux + oy * uy) / ul, across = Math.abs(ox * uy - oy * ux) / ul;
      if (!(along < -near.r * 1.4 && along > -near.r * 3.2 && across < near.r * 0.6)) err(`two-handed: a ${race} ${body}'s off hand at ${atk} is not on the haft a fist behind the weapon hand (along ${(along / near.r).toFixed(2)}, across ${(across / near.r).toFixed(2)} fists)`);
    }
    const one = fists('sword', { atk: 0.5 });
    if (!one || one.on.length !== 1) err(`two-handed: a one-handed sword shows ${one ? one.on.length : 0} fists over its grip`);
  }
  // the wrists stay cocked through the blow (the blade across the forearm, not along it, so the off hand
  // shows on the grip below the weapon hand)
  for (let k = 0.14; k <= 0.8; k += 0.01) {
    const p = R.twoHandPose(k, 0.2), cock = p.wa - p.ua - p.el;
    if (!(cock > 0.4)) { err(`two-handed: at ${k.toFixed(2)} the blade runs along the forearm (${cock.toFixed(2)}), hiding the off hand`); break; }
  }
  // stepping off or stopping mid-blow: the hand (and with it the legs, the hips and the lean) moves part
  // of the way at each eased step of P.stand (js/render/render.js), never all at once
  {
    const L = R.lookForPlayer({ race: 'orc', cls: 'warrior', skin: '#e0b090', hair: '#553322', body: 'm', equip: {} });
    L.gear = Object.assign({}, L.gear, { weapon: { sub: 'greatsword', art: KEY.greatsword, q: 1 }, offhand: null, offWeapon: null });
    const at = (stand) => { const { t, ctx } = mock(); R.drawHumanoid(ctx, L, Object.assign({}, P0, { atk: 0.55, moving: true, walk: 1.3, stand })); const d = t.draws.find((q) => q.img === art[KEY.greatsword]); return d.m; };
    const a = at(0), b = at(0.5), c = at(1), gap = Math.hypot(c[4] - a[4], c[5] - a[5]);
    if (!(gap > 1 && Math.hypot(b[4] - a[4], b[5] - a[5]) < gap * 0.85 && Math.hypot(c[4] - b[4], c[5] - b[5]) < gap * 0.85)) err('two-handed: half eased between a stride and a stand, the blow jumps to one or the other');
    if (!/P\.stand = st\.k/.test(fs.readFileSync(new URL('../js/render/render.js', import.meta.url), 'utf8'))) err('two-handed: the hero\'s stance in a blow is not eased (render.js P.stand)');
  }
  const pose = R.twoHandPose(0.5, 0.2); // SWING_CONTACT (js/core/player.js)
  if (!(pose.lunge > 0.95 && pose.lean > 0.1)) err('two-handed: at the moment of contact the trunk turns into the blow and the front foot is planted');
  if (!(R.twoHandPose(0, 0.2).lunge === 0 && R.twoHandPose(1, 0.2).lunge === 0)) err('two-handed: the feet stand as at rest before and after the blow');
  const combat = fs.readFileSync(new URL('../js/core/combat.js', import.meta.url), 'utf8');
  if (!/const heavy = [^\n]*TWO_HAND\[c\.equip\.weapon\.sub\]/.test(combat) || !/if \(heavy && done > 0\) shake\(/.test(combat)) err('two-handed: a two-hander\'s landed blow jolts the screen (combat.js meleeStrike)');
}

// The loading screen (index.html #boot, js/boot.js) and what it decodes before hero selection
// (js/preload.js): the list covers the heroes' armour, the starting backdrops and the interface; the
// tips are short and the game's own; the screen runs before the page's big script in both builds.
{
  const P = loadGame(['js/render/units.js', 'js/render/hero.js', 'js/render/kitdata.js', 'js/render/herokit.js', 'js/render/anims.js', 'js/render/spellfxmeta.js', 'js/render/scenery.js', 'js/render/life.js', 'js/preload.js', 'js/boot.js']);
  for (const f of P.FISH_SPOTS) P.PAINTED_BG['fish_' + f.zz] = 1; // as js/render/angler.js adds the fishing spots' backdrops
  const has = (plan, p) => plan.some((it) => it.path === p);
  const onDisk = (p) => fs.existsSync(new URL('../' + p, import.meta.url));
  const fresh = P.preloadPlan([], { ui: true, icons: true });
  const hero = { id: 'h1', name: 'Tester', race: 'dwarf', cls: 'paladin', skin: '#e8b08c', hair: '#553322', body: 'm', level: 1, screen: 'sf1', equip: P.starterGear('paladin'), bags: [] };
  const saved = P.preloadPlan([hero], { ui: true, icons: true });
  for (const [who, plan] of [['a new player', fresh], ['a saved hero', saved]]) {
    for (const it of plan) if (!/^data:/.test(it.path) && !onDisk(it.path)) err(`preload: ${who}'s list asks for ${it.path}, which is not there`);
    if (new Set(plan.map((it) => it.path)).size !== plan.length) err(`preload: ${who}'s list names a file twice`);
    for (const n of P.PRELOAD_UI) if (!has(plan, 'assets/ui/' + n + '.webp')) err(`preload: ${who}'s list misses the interface painting ${n}`);
    for (const k in P.KIT_POOL) if (/^[a-z]+[12]$/.test(k)) for (const id of P.KIT_POOL[k]) if (!has(plan, 'assets/kits/' + id + '.webp')) err(`preload: ${who}'s list misses the first-tier armour ${id}`);
    for (const z of P.PRELOAD_START) for (const id in P.SCREENS) {
      const sc = P.SCREENS[id];
      if (sc.zone !== z) continue;
      const bg = sc.town ? 'assets/bg/town_' + sc.town + '.webp' : 'assets/bg/' + (sc.bg || sc.theme) + '.webp';
      if (onDisk(bg) && !has(plan, bg)) err(`preload: ${who}'s list misses the backdrop of ${id} (${bg})`);
      for (const s of P.allSpawns(sc)) { const m = P.MOBS[s.mob], f = 'assets/mobs/' + ((m && m.sprite) || s.mob) + '.webp'; if (onDisk(f) && !has(plan, f)) err(`preload: ${who}'s list misses ${s.mob} in ${id}`); }
    }
    const kinds = new Set(plan.map((it) => it.kind));
    for (const k of kinds) if (!P.BOOT_LINES[k === 'prop' ? 'decor' : k]) err(`preload: the loading screen has no line for the kind ${k}`);
  }
  for (const cls of P.CLASS_ORDER) for (const id of P.heroKitIds({ race: 'human', cls, skin: '#e8b08c', hair: '#553322', body: 'm', equip: P.starterGear(cls) })) if (!has(fresh, 'assets/kits/' + id + '.webp')) err(`preload: hero creation does not decode the ${cls}'s starting armour ${id}`);
  const kits = P.heroKitIds(hero);
  if (!kits.length) err('preload: a saved hero in starting gear shows no armour kit');
  for (const id of kits) if (!has(saved, 'assets/kits/' + id + '.webp')) err(`preload: a saved hero's armour ${id} is not on the list`);
  for (const p of ['assets/bg/town_tents.webp', 'assets/props/dais.webp']) if (!has(saved, p)) err(`preload: a saved hero in Scorchfield does not decode ${p}`);
  for (const p of ['assets/bg/meadow.webp', 'assets/bg/town_abbey.webp', 'assets/bg/town_tents.webp']) if (!has(fresh, p)) err(`preload: hero creation does not decode ${p}`);
  if (!saved.some((it) => it.kind === 'fx') || saved.some((it) => it.kind === 'fx' && !P.CLASSES.paladin.abilities.some((a) => it.path === 'assets/fx/' + a.id + '.webp'))) err('preload: the spell effects decoded are not exactly the roster\'s classes\'');
  if (fresh.some((it) => it.kind === 'fx')) err('preload: hero creation decodes spell effects before a class is chosen');
  // the budget and the clock: a phone with little memory decodes less, and the screen never hangs
  const MB = P.PRELOAD_MB;
  if (!(MB.low < MB.mid && MB.mid < MB.high && MB.high <= 256)) err('preload: the decode budgets do not rise with the device\'s memory, or are past 256 MB');
  if (!(P.PRELOAD_MAX_MS > 0 && P.PRELOAD_MAX_MS <= 12000 && P.PRELOAD_STALL_MS > 0 && P.PRELOAD_STALL_MS <= P.PRELOAD_MAX_MS)) err('preload: the loading screen can wait too long');
  // every painting the stylesheet uses from assets/ui is decoded ahead
  const css = fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  for (const m of new Set([...css.matchAll(/assets\/ui\/([a-z0-9_]+)\.webp/g)].map((m) => m[1]))) if (m !== 'loading' && !P.PRELOAD_UI.includes(m)) err(`preload: the stylesheet's ${m}.webp is not on PRELOAD_UI`);
  for (const n of P.PRELOAD_UI) if (!onDisk('assets/ui/' + n + '.webp')) err(`preload: PRELOAD_UI names ${n}, which is not in assets/ui`);
  if (!onDisk('assets/ui/loading.webp')) err('preload: the loading screen\'s painting assets/ui/loading.webp is missing');
  // the tips: 15 to 25, one short line each, none twice, in Embervale's own names
  const tips = P.BOOT_TIPS;
  if (!(tips.length >= 15 && tips.length <= 25)) err(`boot: ${tips.length} tips, not 15 to 25`);
  if (new Set(tips).size !== tips.length) err('boot: a tip is listed twice');
  for (const t of tips) if (!(t.length >= 20 && t.length <= 96) || !/[.!]$/.test(t)) err(`boot: the tip "${t}" is not one short sentence (20 to 96 letters)`);
  const self = fs.readFileSync(new URL(import.meta.url), 'utf8');
  const retired = new Function('return ' + /const RETIRED_NAMES = (\[[\s\S]*?\]);/.exec(self)[1])();
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const t of tips.concat(Object.values(P.BOOT_LINES))) for (const n of retired) if (new RegExp(`\\b${esc(n)}\\b`).test(t)) err(`boot: "${t}" uses the retired name ${n}`);
  // the page: the loading screen's markup before the scripts, boot.js on its own ahead of the big
  // script (the build inlines it in place), preload.js before main.js
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const at = (x) => html.indexOf(x);
  if (!(at('id="boot"') > 0 && at('id="boot"') < at('<script src="js/boot.js">') && at('<script src="js/boot.js">') < at('<!-- build:scripts -->'))) err('boot: index.html does not show #boot and run js/boot.js ahead of the game\'s scripts');
  if (!(at('<script src="js/preload.js">') > at('<!-- build:scripts -->') && at('<script src="js/preload.js">') < at('<script src="js/main.js">'))) err('boot: js/preload.js is not loaded before js/main.js');
  if (!/aria-valuenow/.test(html.slice(at('id="boot"'), at('id="boot"') + 300))) err('boot: the loading bar is not a progressbar with a value');
  const build = fs.readFileSync(new URL('../tools/build.mjs', import.meta.url), 'utf8');
  if (!build.includes('html.replace(/<script src="(js\\/[\\w./-]+)"><\\/script>/g')) err('boot: tools/build.mjs does not inline js/boot.js into the single page');
  if (!/ART_PACK_BYTES/.test(build) || !/FX_PACK_BYTES/.test(build)) err('boot: the single page does not know the packs\' sizes (the bar fills by the bytes fetched)');
  if (!/Preload\.begin\(\)/.test(fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8'))) err('boot: main.js does not start the preload before Render.init');
  // what hero selection shows at once is marked to be waited for; the single-page build leaves the
  // spell effects to their own pack after the hand-over
  for (const p of ['assets/bg/meadow.webp', 'assets/props/dais.webp']) if (!fresh.some((it) => it.path === p && it.must)) err(`preload: hero creation does not wait for ${p}`);
  for (const p of ['assets/bg/town_tents.webp', 'assets/props/dais.webp'].concat(kits.map((id) => 'assets/kits/' + id + '.webp'))) if (!saved.some((it) => it.path === p && it.must)) err(`preload: hero selection does not wait for ${p}`);
  if (saved.filter((it) => it.must).length > 12) err('preload: too much is marked as never cut short');
  if (P.preloadPlan([hero], { fx: false }).some((it) => it.kind === 'fx')) err('preload: the single-page build waits for the spell-effect pack');
  // a screen entered brings its own creatures (and their animation sheets) and its neighbours' forward
  {
    const got = new Set(); const add = (k, p) => { if (p) got.add(p); };
    const sc = P.SCREENS.sf2;
    P.preloadScreen(sc, true, add); for (const n of P.preloadNear(sc)) P.preloadScreen(n, true, add);
    for (const s of P.allSpawns(sc)) { const m = P.MOBS[s.mob], id = (m && m.sprite) || s.mob; if (onDisk('assets/mobs/' + id + '.webp') && !got.has('assets/mobs/' + id + '.webp')) err(`preload: entering sf2 does not bring ${s.mob} forward`); for (const n of Object.keys((P.MOB_ANIMS || {})[id] || {})) if (!got.has(`assets/mobs/anim/${id}_${n}.webp`)) err(`preload: entering sf2 does not bring ${id}'s ${n} sheet forward`); }
    for (const n of P.preloadNear(sc)) if (P.preloadBg(n) && !got.has(P.preloadBg(n))) err(`preload: entering sf2 does not bring the backdrop of ${n.id} next door forward`);
  }
  // the art queue: brought forward, the latest call first, and what is asked for after the loading
  // screen goes ahead of all that waits (a set of armour put on never waits behind the world)
  {
    const Q = P.ART_Q, fake = (n) => ({ n });
    Q.max = 0; Q.hot = []; Q.cold = ['assets/mobs/a.webp', 'assets/fx/b.webp', 'assets/mobs/c.webp', 'assets/fx/d.webp'].map((p) => [fake(p), p, 0]); Q.want = null; Q.bulk = false; Q.front = 0;
    P.artFront((p) => p.startsWith('assets/fx/'));
    P.artFront((p) => p === 'assets/mobs/c.webp');
    P.artQueue(fake('kit'), 'assets/kits/k.webp', 'assets/kits/k.webp');
    const order = Q.hot.map((j) => j[1]).join(' ');
    if (order !== 'assets/kits/k.webp assets/mobs/c.webp assets/fx/b.webp assets/fx/d.webp' || Q.cold.length !== 1) err(`preload: the art queue brings art forward in the wrong order (${order})`);
  }
  // the loading screen can be resized (a phone turning, the keyboard opening) after it is gone
  try { P.Boot.el = null; P.Boot.fit(); P.Boot.set(0.5, 'bg'); } catch (e) { err('boot: Boot.fit or Boot.set throws once the loading screen is gone: ' + e.message); }
  const bootSrc = fs.readFileSync(new URL('../js/boot.js', import.meta.url), 'utf8');
  if (!/removeEventListener\('resize'/.test(bootSrc) || !/unhandledrejection/.test(bootSrc)) err('boot: the loading screen keeps its resize listener, or misses a failed promise');
  // the game waits under the loading screen (after a live update the hero is not left to the creatures),
  // and a screen entered asks for its art
  if (!/Preload\.done[^\n]*Boot\.el[^\n]*return;/.test(fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8'))) err('boot: main.js runs the game under the loading screen');
  if (!/Preload\.enter\(sc\)/.test(fs.readFileSync(new URL('../js/core/game.js', import.meta.url), 'utf8'))) err('preload: Game.enterScreen does not bring the screen\'s art forward');
  // the single page: the loading screen's own style ahead of the big stylesheet, the first pack asked for
  // early and ordered by the plan, the large painting left out of the page
  if (!/const bootCss = cssRules\(css\)/.test(build) || !/G\.preloadPlan\(\[\], \{ fx: false \}\)/.test(build) || !/rel="preload" href="artpack1\.json"/.test(build) || !/<source\[\^>\]\*assets/.test(build)) err('boot: tools/build.mjs does not put the loading screen first in the single page');
  if (!/srcset="assets\/ui\/loading_hd\.webp"/.test(html) || !onDisk('assets/ui/loading_hd.webp')) err('boot: large screens have no sharper loading painting');
}

// Graphics (js/util.js): High unless chosen, and it sets the drawing scale, the weather and the kept blows
{
  if (G.Settings.gfx !== 'high' || G.gfxDpr() !== 2 || G.gfxWeather() !== 1) err('graphics: a new player does not start on High at full sharpness');
  const budgets = ['low', 'medium', 'high'].map((g) => { G.Settings.gfx = g; return [G.gfxDpr(), G.gfxWeather(), G.gfxPoseBudget()]; });
  G.Settings.gfx = 'high';
  if (!(budgets[0][0] < budgets[1][0] && budgets[1][0] < budgets[2][0]) || budgets[0][1] !== 0 || !(budgets[0][2] < budgets[2][2])) err('graphics: Low, Medium and High do not step down in sharpness, weather and kept frames: ' + JSON.stringify(budgets));
  const ui = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8'), wx = fs.readFileSync(new URL('../js/render/wrapfx.js', import.meta.url), 'utf8');
  if (!/gm-seg/.test(ui) || !/Render\.resize\(\)/.test(ui.slice(ui.indexOf('gm-seg button')))) err('graphics: the settings have no Low/Medium/High buttons, or a change does not resize the canvas');
  if (!/Settings\.gfx === 'low'/.test(wx)) err('graphics: Low does not thin the effects as Fewer Effects does');
}

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`data ok: ${Object.keys(SCREENS).length} screens, ${Object.keys(QUESTS).length} quests, ${Object.keys(NPCS).length} NPCs, ${Object.keys(MOBS).length} creature types`);
