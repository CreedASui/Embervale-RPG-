// Bundles the game into one self-contained HTML file (dist/embervale.html):
// the stylesheet and every script are inlined, so the file can be opened
// directly, shared, or hosted anywhere. Run: node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGame } from './load.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
// the stylesheet's image paths are relative to css/; inlined, they are relative to the page
const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8').replace(/url\(\.\.\/assets\//g, 'url(assets/');
// The loading screen paints before the rest of the page arrives: its own rules (and the title's, and the
// page's colours) go in a small style ahead of everything, the full stylesheet after the loading screen's
// markup, so the first paint never waits for the stylesheet with every interface painting inside it.
const bootCss = cssRules(css).filter((r) => /#boot|^\.logo|^:root|^\* |^html, body|^@keyframes boot/.test(r)).join('\n');
html = html.replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${bootCss}\n</style>`);
html = html.replace('<script src="js/boot.js"></script>', (m) => `${m}\n<style>\n${css}\n</style>`);
// the top-level rules of a stylesheet, comments dropped (an @media block is one rule)
function cssRules(src) {
  src = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) { out.push(src.slice(start, i + 1).trim()); start = i + 1; }
  }
  return out;
}
const block = html.match(/<!-- build:scripts -->([\s\S]*?)<!-- \/build:scripts -->/);
const files = [...block[1].matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
const js = files.map((f) => `// ---- ${f}\n` + fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
// --artifact: the host caps how many files one page may publish, so the
// talent, spell and item icons travel inside the page as data URLs
// (Icons reads them), and so do the interface images the stylesheet uses.
let inline = '';
if (process.argv.includes('--artifact')) {
  const pack = (sub, tag = '') => {
    const dir = path.join(ROOT, 'assets', sub);
    return Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).sort()
      .map((f) => [f.slice(0, -5), 'data:image/webp' + tag + ';base64,' + fs.readFileSync(path.join(dir, f)).toString('base64')]));
  };
  inline = `const TALENT_DATA = ${JSON.stringify(pack('talents'))};\nconst SPELL_DATA = ${JSON.stringify(pack('spells'))};\nconst ICON_DATA = ${JSON.stringify(pack('icons', ';i=1'))};\nconst FX_PACK = 'fxpack.json';\n`;
  // the spell-effect strips are too big to inline (the page caps at 16 MB): one JSON file beside the page
  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  const fxJson = JSON.stringify(pack('fx'));
  fs.writeFileSync(path.join(ROOT, 'dist', 'fxpack.json'), fxJson);
  // the packs' sizes, so the loading screen's bar can count their bytes before the first one answers
  inline += `const FX_PACK_BYTES = ${Buffer.byteLength(fxJson)};\n`;
  // The host also caps how many files one artifact may hold. tools/artifact-files.json lists the
  // backdrops and creature art published one file each; every other one, and all the props,
  // buildings and ledges, travel in a few JSON packs beside the page (ART_PACKED names them;
  // artSrc in js/util.js waits for its pack). Scenery goes first, so it is there soonest.
  const published = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'artifact-files.json'), 'utf8')));
  let loose = ['buildings', 'props', 'bg', 'mobs', 'mobs/anim'].flatMap((sub) => fs.readdirSync(path.join(ROOT, 'assets', sub)).filter((f) => f.endsWith('.webp')).sort().map((f) => `assets/${sub}/${f}`)).filter((p) => !published.has(p));
  // The first pack is what the loading screen waits for on a first visit and for a hero in the starting
  // zones (js/preload.js preloadPlan): the hero's painted armour sheets (js/render/herokit.js), then the
  // starting towns, the roads out of them and the rest of the two starting zones. It is closed there,
  // so it is small and comes first; the others follow once the loading screen has handed over.
  const G = loadGame(['js/render/units.js', 'js/render/hero.js', 'js/render/kitdata.js', 'js/render/herokit.js', 'js/render/anims.js', 'js/render/spellfxmeta.js', 'js/render/scenery.js', 'js/render/life.js', 'js/preload.js']);
  for (const f of G.FISH_SPOTS) G.PAINTED_BG['fish_' + f.zz] = 1; // as js/render/angler.js adds the fishing spots' backdrops
  const kits = fs.readdirSync(path.join(ROOT, 'assets', 'kits')).filter((f) => f.endsWith('.webp')).sort().map((f) => `assets/kits/${f}`);
  const first = [...new Set(kits.concat(G.preloadPlan([], { fx: false }).map((it) => it.path).filter((p) => loose.includes(p))))];
  loose = first.concat(loose.filter((p) => !first.includes(p)));
  const packs = []; let cur = {}, size = 0;
  for (const [i, p] of loose.entries()) {
    const buf = fs.readFileSync(path.join(ROOT, p));
    if (size && (size + buf.length > 7.5e6 || i === first.length)) { packs.push(cur); cur = {}; size = 0; }
    cur[p] = 'data:image/webp;base64,' + buf.toString('base64'); size += buf.length;
  }
  if (size) packs.push(cur);
  for (const f of fs.readdirSync(path.join(ROOT, 'dist'))) if (/^artpack\d+\.json$/.test(f)) fs.unlinkSync(path.join(ROOT, 'dist', f));
  const packJson = packs.map((pk) => JSON.stringify(pk));
  packJson.forEach((j, i) => fs.writeFileSync(path.join(ROOT, 'dist', `artpack${i + 1}.json`), j));
  // ART_PACKED: each packed painting's pack, by number (from 1)
  inline += `const ART_PACKED = ${JSON.stringify(Object.fromEntries(packs.flatMap((pk, i) => Object.keys(pk).map((p) => [p, i + 1]))))};\nconst ART_PACKS = ${JSON.stringify(packs.map((_, i) => `artpack${i + 1}.json`))};\nconst ART_PACK_BYTES = ${JSON.stringify(packJson.map((j) => Buffer.byteLength(j)))};\n`;
  console.log(`art packs: ${loose.length} images in ${packs.length} files (${packs.map((pk) => (JSON.stringify(pk).length / 1048576).toFixed(1) + ' MB').join(', ')})`);
  fs.copyFileSync(path.join(ROOT, 'assets', 'combat.js'), path.join(ROOT, 'dist', 'combat.js'));
  const ui = pack('ui');
  inline += `const MANTLE_DATA = ${JSON.stringify(ui.mantles)}, BEARD_DATA = ${JSON.stringify(ui.beards)}, LOCKS_DATA = ${JSON.stringify(ui.locks)}, FACE_DATA = ${JSON.stringify(ui.faces)};\n`;
  html = html.replace(/url\((['"]?)assets\/ui\/([\w-]+)\.webp\1\)/g, (m, q, id) => (ui[id] ? `url("${ui[id]}")` : m));
  // and the loading screen's own painting, so it shows with the page's first paint (the sharper one
  // for large screens stays behind: the page carries only the small one)
  html = html.replace(/<source[^>]*assets\/ui\/[\w-]+\.webp[^>]*>\s*/g, '');
  html = html.replace(/src="assets\/ui\/([\w-]+)\.webp"/g, (m, id) => (ui[id] ? `src="${ui[id]}"` : m));
  // the recorded soundtrack (assets/music, one script per theme) travels in a few JSON packs beside
  // the page, fetched when a theme is first wanted (MusicFiles in js/audio.js)
  for (const f of fs.readdirSync(path.join(ROOT, 'dist'))) if (/^musicpack\d+\.json$/.test(f)) fs.unlinkSync(path.join(ROOT, 'dist', f));
  const mdir = path.join(ROOT, 'assets', 'music'), mpacks = [], mwhere = {};
  let mcur = {}, msize = 0;
  for (const f of (fs.existsSync(mdir) ? fs.readdirSync(mdir) : []).filter((f) => f.endsWith('.js')).sort()) {
    const src = fs.readFileSync(path.join(mdir, f), 'utf8'), name = f.slice(0, -3);
    const entry = JSON.parse(src.slice(src.indexOf('] = ') + 4).trim().replace(/;$/, ''));
    if (msize && msize + src.length > 9e6) { mpacks.push(mcur); mcur = {}; msize = 0; }
    mcur[name] = entry; msize += src.length; mwhere[name] = mpacks.length + 1;
  }
  if (msize) mpacks.push(mcur);
  mpacks.forEach((pk, i) => fs.writeFileSync(path.join(ROOT, 'dist', `musicpack${i + 1}.json`), JSON.stringify(pk)));
  inline += `const MUSIC_PACKED = ${JSON.stringify(mwhere)};\nconst MUSIC_PACKS = ${JSON.stringify(mpacks.map((_, i) => `musicpack${i + 1}.json`))};\n`;
  console.log(`music packs: ${Object.keys(mwhere).length} themes in ${mpacks.length} files`);
  // the first art pack is asked for while the page itself is still arriving (artFetchJSON picks it up)
  html = html.replace('<script src="js/boot.js"></script>', (m) => `<link rel="preload" href="artpack1.json" as="fetch" type="application/json" crossorigin="anonymous">\n${m}`);
}
html = html.replace(block[0], () => `<script>\n${inline}${js.replace(/<\/script/gi, '<\\/script')}\n</script>`);
// a script outside the block (the loading screen's, js/boot.js) is inlined where it stands: it runs
// before the page's big script has even arrived
html = html.replace(/<script src="(js\/[\w./-]+)"><\/script>/g, (m, f) => `<script>\n${fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>`);
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const out = path.join(ROOT, 'dist', 'embervale.html');
fs.writeFileSync(out, html);
console.log(`wrote ${path.relative(ROOT, out)} (${(html.length / 1024).toFixed(0)} KB, ${files.length} scripts)`);

// --artifact: page content only (title, style, body markup, script), for hosts
// that wrap the page in their own document skeleton.
if (process.argv.includes('--artifact')) {
  const title = html.match(/<title>[\s\S]*?<\/title>/)[0];
  const style = html.match(/<style>[\s\S]*?<\/style>/)[0];
  const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
  const page = `${title}\n${style}\n${body.trim()}\n`;
  const aout = path.join(ROOT, 'dist', 'embervale-page.html');
  fs.writeFileSync(aout, page);
  console.log(`wrote ${path.relative(ROOT, aout)} (${(page.length / 1024).toFixed(0)} KB)`);
}
