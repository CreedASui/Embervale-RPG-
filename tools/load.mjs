// Loads the game's classic scripts into a Node vm context so tools and tests
// can use the real data and formulas. Usage: const G = loadGame(['js/core/stats.js', ...])
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DATA_FILES = [
  'js/util.js', 'js/data/races.js', 'js/data/classes.js', 'js/data/talents.js', 'js/data/deep.js', 'js/data/items.js', 'js/data/looks.js',
  'js/data/mobs.js', 'js/data/world.js', 'js/data/zone_amberfall.js', 'js/data/zone_starscar.js', 'js/data/crafts.js', 'js/data/dailies.js', 'js/core/platforms.js', 'js/data/legend.js', 'js/data/angler.js', 'js/data/decor.js', 'js/data/life.js', 'js/data/zone_amberfall_dress.js', 'js/core/stats.js', 'js/core/talents.js', 'js/core/training.js', 'js/core/crafts.js',
];

export function loadGame(extra = []) {
  const noop = new Proxy(function () {}, { get: () => noop, apply: () => undefined });
  const ctx = { console, Math, Date, JSON, setTimeout, window: {}, Icons: noop, UI: noop, SFX: noop, Render: noop };
  vm.createContext(ctx);
  let src = '';
  for (const f of [...DATA_FILES, ...extra]) src += fs.readFileSync(path.join(ROOT, f), 'utf8') + '\n;\n';
  // Expose top-level lexical declarations on the context object.
  const names = new Set();
  for (const m of src.matchAll(/^(?:const|let|function|class)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  src += `\n;Object.assign(globalThis, {${[...names].join(',')}});`;
  vm.runInContext(src, ctx, { filename: 'game-bundle.js' });
  return ctx;
}
