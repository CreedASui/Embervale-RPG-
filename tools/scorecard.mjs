// Seeded whole-game runs of every talent tree, and a scorecard of where each tree's road goes.
// Each tree plays the game (tools/autoplay.mjs) once per seed, four runs at a time; a tree's numbers
// are the medians of its seeds, set against the median tree's:
//   time on the road   up to 4% slower is ok, 4-8% slower is watched, more than 8% slower is acted
//                      on, and so is more than 4% faster (the retune pass lowers a pace only then)
//   deaths             a median of 10 or more is acted on
//   resting for mana   more than 15% of the road is acted on
// and a tree to act on gets the lever its time points at: the largest excess over the median tree
// in fighting (TREE_PACE), in resting for health (leech or damage taken) or for mana (costs or
// mana return). A whole scorecard (27 trees x 3 seeds) takes hours: every run is a whole game.
// Run: node tools/scorecard.mjs [--seeds 3] [--jobs 4] [--class mage] [--tree 2] [--race human]
//        [--hours 45] [--out DIR] [--resume]
// --out keeps every run's log in DIR (a fresh folder otherwise); --resume reads the runs whose log
// in DIR already ends with a result and plays only the rest (an interrupted scorecard goes on).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadGame } from './load.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const SEEDS = Math.max(1, +arg('seeds', 3)), JOBS = Math.max(1, +arg('jobs', 4));
const RACE = arg('race', 'human'), HOURS = arg('hours', null), ONLY_CLS = arg('class', null), ONLY_TREE = arg('tree', null);
const OUT = arg('out', null) || fs.mkdtempSync(path.join(os.tmpdir(), 'embervale-scorecard-'));
const RESUME = args.includes('--resume');
fs.mkdirSync(OUT, { recursive: true });

// the thresholds (fractions of the median tree's road, or counts)
const CARD = { ok: 0.04, act: 0.08, fast: 0.04, deaths: 10, manaRest: 0.15 };
const LEVERS = { fight: 'TREE_PACE (fight time)', restHp: 'leech or damage taken (rest for health)', restMana: 'costs or mana return (rest for mana)' };

const G = loadGame();
const runs = [];
for (const cls of G.CLASS_ORDER) for (let tree = 0; tree < 3; tree++) {
  if ((ONLY_CLS && cls !== ONLY_CLS) || (ONLY_TREE != null && tree !== +ONLY_TREE)) continue;
  for (let seed = 1; seed <= SEEDS; seed++) runs.push({ cls, tree, seed, log: path.join(OUT, `${cls}-${tree}-${seed}.log`) });
}
if (!runs.length) { console.log('No trees to play: check --class and --tree.'); process.exit(1); }

// the result line autoplay ends with
function result(file) {
  if (!fs.existsSync(file)) return null;
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
  for (let i = lines.length - 1; i >= 0 && i >= lines.length - 3; i--) {
    if (!lines[i].startsWith('{')) continue;
    try { return JSON.parse(lines[i]); } catch (e) { return null; }
  }
  return null;
}
const hm = (s) => { const m = Math.round(s / 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
const treeName = (cls, tree) => G.TALENTS[cls][tree].name;

function play(r) {
  return new Promise((done) => {
    const a = [path.join(HERE, 'autoplay.mjs'), '--race', RACE, '--class', r.cls, '--tree', String(r.tree), '--seed', String(r.seed), '--quiet'];
    if (HOURS) a.push('--hours', String(HOURS));
    const out = fs.openSync(r.log, 'w');
    const c = spawn(process.execPath, a, { stdio: ['ignore', out, out] });
    c.on('close', () => { fs.closeSync(out); done(result(r.log)); });
  });
}

console.log(`Scorecard: ${runs.length} runs (${runs.length / SEEDS} trees x ${SEEDS} seeds), ${JOBS} at a time; logs in ${OUT}`);
let next = 0, n = 0;
async function worker() {
  while (next < runs.length) {
    const r = runs[next++];
    r.res = RESUME ? result(r.log) : null;
    const kept = !!r.res;
    if (!kept) r.res = await play(r);
    n++;
    const x = r.res;
    console.log(`[${n}/${runs.length}] ${r.cls} ${treeName(r.cls, r.tree)} seed ${r.seed}: ` + (x ? `${x.won ? 'finished' : 'did not finish'} in ${hm(x.total)}, ${x.deaths} deaths${kept ? ' (kept from an earlier run)' : ''}` : `no result (see ${r.log})`));
  }
}
await Promise.all(Array.from({ length: Math.min(JOBS, runs.length) }, worker));

// ---------------------------------------------------------------- the card
const median = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const KEYS = ['total', 'fight', 'restHp', 'restMana', 'travel', 'deaths', 'deathsL1to6'];
const trees = [];
for (const r of runs) {
  let t = trees.find((x) => x.cls === r.cls && x.tree === r.tree);
  if (!t) trees.push((t = { cls: r.cls, tree: r.tree, res: [] }));
  if (r.res) t.res.push(r.res);
}
for (const t of trees) { t.med = {}; for (const k of KEYS) t.med[k] = median(t.res.map((x) => x[k])); t.won = t.res.filter((x) => x.won).length; }
const played = trees.filter((t) => t.res.length);
const mid = {}; for (const k of KEYS) mid[k] = median(played.map((t) => t.med[k]));
const rows = [], acts = [];
for (const t of trees) {
  const name = `${t.cls} ${treeName(t.cls, t.tree)}`;
  if (!t.res.length) { rows.push({ tree: name, runs: `0/${SEEDS}`, verdict: 'act', lever: 'no result: see the logs' }); acts.push(`${name}: no run gave a result`); continue; }
  const m = t.med, d = m.total / mid.total - 1, why = [];
  let verdict = 'ok', lever = '';
  if (d > CARD.act) { verdict = 'act'; why.push(`${Math.round(d * 100)}% slower`); }
  else if (d > CARD.ok) { verdict = 'watch'; why.push(`${Math.round(d * 100)}% slower`); }
  else if (d < -CARD.fast) { verdict = 'act'; why.push(`${Math.round(-d * 100)}% faster`); lever = 'TREE_PACE (a cut: the tree is fast)'; }
  if (m.deaths >= CARD.deaths) { verdict = 'act'; why.push(`${m.deaths} deaths`); }
  if (m.restMana / m.total > CARD.manaRest) { verdict = 'act'; why.push(`${Math.round((m.restMana / m.total) * 100)}% of the road resting for mana`); }
  // (with --hours every run is cut short on purpose)
  if (t.won < t.res.length && !HOURS) { verdict = 'act'; why.push(`${t.res.length - t.won} of ${t.res.length} runs did not finish`); }
  if (!lever && verdict !== 'ok') {
    // where the time goes: the largest excess over the median tree
    const ex = ['fight', 'restHp', 'restMana'].map((k) => [k, m[k] - mid[k]]).sort((a, b) => b[1] - a[1])[0];
    lever = ex[1] > 0 ? LEVERS[ex[0]] + ` +${hm(ex[1])}` : m.deaths >= CARD.deaths ? LEVERS.restHp : '';
  }
  rows.push({ tree: name, runs: `${t.won}/${t.res.length}`, road: hm(m.total), 'vs median': `${d >= 0 ? '+' : ''}${(d * 100).toFixed(1)}%`, fight: hm(m.fight), 'rest hp': hm(m.restHp), 'rest mana': hm(m.restMana), travel: hm(m.travel), deaths: m.deaths, 'deaths L1-6': m.deathsL1to6, verdict, lever });
  if (verdict === 'act') acts.push(`${name}: ${why.join(', ')}${lever ? ' -> ' + lever : ''}`);
}
console.log(`\nMedian tree: ${hm(mid.total)} on the road (fight ${hm(mid.fight)}, rest for health ${hm(mid.restHp)}, for mana ${hm(mid.restMana)}, travel ${hm(mid.travel)}), ${mid.deaths} deaths`);
console.log(`ok up to ${CARD.ok * 100}% slower, watch to ${CARD.act * 100}%, act beyond or when more than ${CARD.fast * 100}% faster, at ${CARD.deaths}+ deaths, or above ${CARD.manaRest * 100}% of the road resting for mana`);
console.table(rows);
if (acts.length) console.log('\nAct on:\n  ' + acts.join('\n  '));
fs.writeFileSync(path.join(OUT, 'scorecard.json'), JSON.stringify({ seeds: SEEDS, race: RACE, median: mid, trees: trees.map((t) => ({ cls: t.cls, tree: t.tree, med: t.med, won: t.won, runs: t.res })) }, null, 1));
console.log(`\nThe card and every run: ${path.join(OUT, 'scorecard.json')}`);
