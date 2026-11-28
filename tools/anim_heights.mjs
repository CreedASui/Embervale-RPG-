// Writes tools/anim_heights.json: the sheet height (px) to bake each creature's
// animations at, about 2.6x its on-screen height (the canvas renders at up to
// 2.5x on high-density screens).
import fs from 'node:fs';
import { loadGame } from './load.mjs';
const G = loadGame(['js/render/sprites.js']);
const out = {};
for (const id in G.MOBS) out[id] = Math.round(Math.min(320, Math.max(150, G.spriteHeight(G.MOBS[id]) * 2.6)));
fs.writeFileSync(new URL('./anim_heights.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(out);
