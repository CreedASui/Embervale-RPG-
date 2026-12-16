// Loads the game's classic scripts into a Node vm context so tools and tests
// can use the real data and formulas. Usage: const G = loadGame(['js/core/stats.js', ...], { seed })
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DATA_FILES = [
  'js/util.js', 'js/data/races.js', 'js/data/classes.js', 'js/data/talents.js', 'js/data/deep.js', 'js/data/moves.js', 'js/data/skilltree.js', 'js/data/items.js', 'js/data/looks.js',
  'js/data/mobs.js', 'js/data/world.js', 'js/data/zone_amberfall.js', 'js/data/zone_starscar.js', 'js/data/crafts.js', 'js/data/dailies.js', 'js/core/platforms.js', 'js/data/legend.js', 'js/data/angler.js', 'js/data/decor.js', 'js/data/life.js', 'js/data/zone_amberfall_dress.js', 'js/core/stats.js', 'js/core/talents.js', 'js/core/training.js', 'js/core/crafts.js',
];

// A seed (opts.seed, or SEED in the environment) makes a run repeatable: the game gets its own Math
// whose random() is a mulberry32 stream from that seed (util.js's lives inside the vm), and a clock
// stopped on a fixed morning (the Rift's modifiers, the bounty board and the dailies read the date).
// Without one the game runs on the real Math and Date, as the tests always have.
export const SEED_DATE = Date.UTC(2026, 0, 5, 9);
export function seededMath(seed) {
  let a = 2166136261; // a number is its own seed; a word is hashed (FNV-1a)
  if (/^\d+$/.test(String(seed))) a = Number(seed) >>> 0;
  else for (const c of String(seed)) a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0;
  const M = Object.create(Math);
  M.random = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return M;
}
export function stoppedDate(at = SEED_DATE) {
  return class D extends Date {
    constructor(...a) { if (a.length) super(...a); else super(at); }
    static now() { return at; }
  };
}

export function loadGame(extra = [], opts = {}) {
  const noop = new Proxy(function () {}, { get: () => noop, apply: () => undefined });
  const seed = opts.seed != null && opts.seed !== '' ? opts.seed : process.env.SEED;
  const seeded = seed != null && seed !== '';
  const ctx = { console, Math: seeded ? seededMath(seed) : Math, Date: seeded ? stoppedDate() : Date, JSON, setTimeout, window: {}, Icons: noop, UI: noop, SFX: noop, Render: noop };
  vm.createContext(ctx);
  let src = '';
  for (const f of [...DATA_FILES, ...extra]) src += fs.readFileSync(path.join(ROOT, f), 'utf8') + '\n;\n';
  // Expose top-level lexical declarations on the context object.
  const names = new Set();
  for (const m of src.matchAll(/^(?:const|let|function|class)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  src += `\n;Object.assign(globalThis, {${[...names].join(',')}});`;
  // TUNE='RANK.boss.hp = 4' runs in the scripts' own scope once they are loaded: a way to try a
  // number in fightsim or autoplay without editing the data (only when it is set)
  if (process.env.TUNE) src += `\n;${process.env.TUNE};`;
  vm.runInContext(src, ctx, { filename: 'game-bundle.js' });
  return ctx;
}
// A top-level name the context object does not carry (only the first name of a `const a = 1, b = 2`
// line is copied onto it): read it from the scripts' own scope, e.g. lexical(G, 'ZONE_BOSSES').
export function lexical(G, name) { return vm.runInContext(name, G); }
