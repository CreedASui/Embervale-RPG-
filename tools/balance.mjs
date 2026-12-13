// Simulates a player questing through the world and reports, per zone, the
// level on arrival/departure and how many extra "grind" kills were needed to
// reach the next zone's minimum level. Run: node tools/balance.mjs
import { loadGame } from './load.mjs';

const G = loadGame(['js/core/quests.js']);
const { ZONES, SCREENS, NPCS, QUESTS, MOBS, xpToNext, killXP, questXP, LEVEL_CAP, mobStats, questLootChance } = G;
// the kills a quest item takes on average: each miss raises the next kill's chance (questLootChance)
const lootKills = (o) => { let e = 0, left = 1; for (let k = 0; left > 1e-9; k++) { e += left; left *= 1 - questLootChance(o, k); } return e; };

// average spawn level of each mob
const mobLvl = {};
for (const s of Object.values(SCREENS)) for (const [m, xs, [a, b]] of s.spawns || []) {
  mobLvl[m] = mobLvl[m] || [];
  for (let i = 0; i < xs.length; i++) mobLvl[m].push((a + b) / 2);
}
for (const k in mobLvl) mobLvl[k] = mobLvl[k].reduce((x, y) => x + y, 0) / mobLvl[k].length;
const zoneOfMob = {};
for (const s of Object.values(SCREENS)) for (const [m] of s.spawns || []) zoneOfMob[m] = zoneOfMob[m] || s.zone;

function questZone(q) { return SCREENS[NPCS[q.giver].screen].zone; }

function run(faction, verbose) {
  const start = faction === 'concord' ? 'brightvale' : 'scorchfield';
  const path = [start, 'greywood', 'saltmarsh', 'amberfall', 'duskfen', 'cinderpeak', 'thunderfern', 'frostspire', 'starscar', 'starfall'];
  const p = { level: 1, xp: 0 };
  const human = faction === 'concord'; // human gets +5% XP: ignore for worst case
  const done = new Set();
  const rows = [];
  let totalKills = 0, totalSec = 0, gained = 0;

  function gain(x) {
    if (p.level >= LEVEL_CAP) return;
    gained += x;
    p.xp += x;
    while (p.level < LEVEL_CAP && p.xp >= xpToNext(p.level)) { p.xp -= xpToNext(p.level); p.level++; }
  }
  function kill(m, n) {
    const tpl = MOBS[m];
    const L = Math.round(mobLvl[m] || 1);
    for (let i = 0; i < n; i++) gain(killXP(L, tpl.rank, p.level));
    totalKills += n; totalSec += n * (tpl.rank === 'boss' ? 60 : tpl.rank === 'elite' ? 35 : 16);
  }

  for (let zi = 0; zi < path.length; zi++) {
    const z = path[zi];
    const arrive = p.level >= LEVEL_CAP ? LEVEL_CAP : p.level + p.xp / xpToNext(p.level);
    const quests = Object.values(QUESTS).filter((q) => questZone(q) === z && (!q.faction || q.faction === faction));
    const zoneMobs = Object.keys(zoneOfMob).filter((m) => zoneOfMob[m] === z && !MOBS[m].rank);
    const topMob = zoneMobs.sort((a, b) => mobLvl[b] - mobLvl[a])[0];
    let grind = 0, qxp = 0, kxpBefore = 0;
    const secBefore = totalSec, gainedBefore = gained;
    let guard = 0;
    while (done.size < 999 && guard++ < 500) {
      const avail = quests.filter((q) => !done.has(q.id) && (q.pre || []).every((x) => done.has(x)) && q.lvl <= p.level + 1);
      const left = quests.filter((q) => !done.has(q.id));
      if (!left.length) break;
      if (!avail.length) { kill(topMob, 1); grind++; continue; }
      const q = avail[0];
      for (const o of q.obj || []) {
        if (o.t === 'kill') { const ms = Array.isArray(o.m) ? o.m : [o.m]; kill(ms[0], o.n); const tpl = MOBS[ms[0]]; if (tpl.ab) for (const a of tpl.ab) if (a.t === 'summon') kill(a.mob, a.n * a.at.length); }
        if (o.t === 'loot') kill(o.from[0], Math.ceil(o.n * lootKills(o)));
        if (o.t === 'gather') { kill(zoneMobs[0], Math.ceil(o.n / 2)); totalSec += o.n * 6; }
      }
      const x = questXP(q, p.level); qxp += x; gain(x); totalSec += 25;
      done.add(q.id);
    }
    const next = path[zi + 1] ? ZONES[path[zi + 1]].lvl[0] : LEVEL_CAP - 1;
    while (p.level < next && p.level < LEVEL_CAP) { kill(topMob, 1); grind++; }
    rows.push({ zone: ZONES[z].name, range: ZONES[z].lvl.join('-'), arrive: arrive.toFixed(2), leave: (p.level >= LEVEL_CAP ? LEVEL_CAP : p.level + p.xp / xpToNext(p.level)).toFixed(2), quests: quests.length, questXP: qxp, grindKills: grind, minutes: ((totalSec - secBefore) / 60).toFixed(0), questShare: +(qxp / Math.max(1, gained - gainedBefore)).toFixed(2) });
  }
  if (verbose) {
    console.log(`\n== ${faction.toUpperCase()} path ==`);
    console.table(rows);
    console.log(`final level ${p.level}, total kills ${totalKills}, ~${(totalSec / 60).toFixed(0)} min of play`);
  }
  return rows;
}

const a = run('concord', true);
const b = run('pact', true);

// The pace check (used by CI / tests): with quests and creatures alone the road to 30 should take
// about 20 to 34 hours; gathering, crafting and daily bounties, which this leaves out, bring a
// player who works their professions to about 20. Every zone's quests still carry a share of it.
const worst = Math.max(...a.concat(b).map((r) => r.grindKills));
const hours = Math.max(...[a, b].map((rows) => rows.reduce((s, r) => s + +r.minutes, 0) / 60));
const questShare = Math.min(...a.concat(b).map((r) => r.questShare));
console.log(`\nworst grind before a zone: ${worst} kills; about ${hours.toFixed(1)} h to the cap from quests and creatures; quests carry at least ${(questShare * 100).toFixed(0)}% of a zone's experience`);

// Quick creature sanity table
console.log('\nCreature scaling:');
const t = [];
for (const L of [1, 5, 10, 15, 20, 25, 30]) { const s = mobStats({}, L); t.push({ L, hp: s.maxHp, hit: `${s.hitMin}-${s.hitMax}`, xpToNext: xpToNext(L) }); }
console.table(t);
if (process.argv.includes('--check') && (hours < 14 || hours > 26 || questShare < 0.08)) { console.error('Leveling pace is off: aim for 14 to 26 hours from quests and creatures alone'); process.exit(1); }
