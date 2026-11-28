// Data integrity: every quest, NPC, creature, door and screen link must point
// at something that exists, and every quest must be completable in the world.
// Run: node tests/data.mjs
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
      else if (!(SCREENS[o.to].objects || []).some((d) => d.t === 'door' && d.to === id)) err(`${id}: door to ${o.to} has no way back`);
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
    const next = [s.left, s.right, ...(s.objects || []).filter((o) => o.t === 'door').map((o) => o.to)].filter(Boolean);
    for (const n of next) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  }
  for (const id of Object.keys(SCREENS)) if (!seen.has(id)) err(`${id} is unreachable from ${start}`);
}
for (const c of CLASS_ORDER) if (CLASSES[c].abilities.length !== 6) err(`${c}: expected 6 abilities`);
if (Object.keys(RACES).length !== 8 || CLASS_ORDER.length !== 9) err('expected 8 races and 9 classes');

// talents: 3 trees x 12 points per class, every description renders, every
// ability-specific effect names a real ability, and each plan spends 19 points
// on exactly one capstone
const SCHOOLS = ['fire', 'frost', 'arcane', 'nature', 'shadow', 'holy', 'physical'];
for (const c of CLASS_ORDER) {
  const trees = G.TALENTS[c];
  if (!trees || trees.length !== 3) { err(`${c}: expected 3 talent trees`); continue; }
  for (const tr of trees) {
    const pts = tr.talents.reduce((a, t) => a + t.max, 0);
    if (pts !== 12) err(`${c}/${tr.id}: ${pts} points, expected 12`);
    if (tr.talents.filter((t) => t.row === 2).length !== 1) err(`${c}/${tr.id}: expected one capstone`);
    for (const t of tr.talents) {
      for (let r = 1; r <= t.max; r++) { const d = t.desc(r); if (typeof d !== 'string' || /undefined|NaN/.test(d)) err(`${t.id}: bad description at rank ${r}`); }
      for (const k in t.fx) { const m = k.match(/^(?:dmg|cd|cast|cost|dur|crit)_(.+)$/); if (m && !SCHOOLS.includes(m[1]) && !G.ABIL[m[1]]) err(`${t.id}: ${k} names no ability`); }
    }
  }
  for (let i = 0; i < 3; i++) {
    const plan = G.talentPlan(c, i);
    if (plan.length !== 19) err(`${c}: plan ${i} spends ${plan.length} points`);
    if (plan.filter((id) => G.TALENT_BY_ID[id].cap).length !== 1) err(`${c}: plan ${i} must take one capstone`);
  }
}

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`data ok: ${Object.keys(SCREENS).length} screens, ${Object.keys(QUESTS).length} quests, ${Object.keys(NPCS).length} NPCs, ${Object.keys(MOBS).length} creature types`);
