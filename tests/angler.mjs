// Browser test for fishing and cooking, the fishing spots, companions, mounts and relics.
// Run: node tests/angler.mjs [outdir]
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || path.join(ROOT, 'tests', 'shots');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const port = server.address().port;
const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const wait = (ms) => page.waitForTimeout(ms);
const R = {};
const go = async (id, x) => { await page.evaluate(([id, x]) => window.__game.Game.goScreen(id, x, true), [id, x]); await wait(700); };

await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 60000 }); // the loading screen hands over
await wait(500);
await page.click('.races .pick[data-r="human"]');
await page.click('.classes .pick[data-c="mage"]');
await page.fill('#c-name', 'Izaak');
await page.click('#c-ok');
await wait(500);
if (await page.$('.st-skip')) await page.click('.st-skip'); // past the opening story
await page.click('#i-ok');
await wait(300);
await page.evaluate(() => {
  const p = window.__game.Game.player;
  p.level = 30; p.money = 9000000;
  p.bagSlots = [makeBag(10), makeBag(10), makeBag(10), makeBag(10)];
  while (p.bags.length < 46) p.bags.push(null);
  recalcPlayer(p); p.hp = p.st.maxHp; UI.dirty();
});

// ---- the road has a fish sign; the spot is safe and has no creatures; fishing needs a rod, then skill
await go('bv2', 190);
await shot('an01-fishsign');
R.door = await page.evaluate(() => (SCREENS.bv2.objects || []).some((o) => o.kind === 'fish' && o.to === 'bvf'));
await page.evaluate(() => { const G = window.__game.Game; G.player.x = 130; G.interact(); });
await wait(1200);
R.atPond = await page.evaluate(() => { const G = window.__game.Game; return G.screen.id === 'bvf' && G.screen.safe === 1 && !G.units.some((u) => u.kind === 'mob'); });
R.noRod = await page.evaluate(() => /Fishing Rod/.test(fishBlock(window.__game.Game.player) || ''));
// buy the rod, worms and a lure from the angler
await page.evaluate(() => { const G = window.__game.Game; G.player.x = NPCS.angler_bv.x - 30; G.interact(); });
await wait(300);
await shot('an02-angler');
await page.click('[data-v]');
await wait(300);
await page.click('[data-buy="tool:rod"]'); await page.click('[data-buy="bait:bait"]'); await page.click('[data-buy="bait:lure"]');
await wait(200);
await shot('an03-tackle');
R.rod = await page.evaluate(() => { const p = window.__game.Game.player; return hasTool(p, 'rod') && p.prof.fishing === 1 && p.bags.some((it) => it && it.kind === 'bait'); });
await page.evaluate(() => UI.closeAll());
// skill gates: the pond is open at 1, the frozen lake needs 75
R.gate = await page.evaluate(() => { const G = window.__game.Game, p = G.player; const a = fishBlock(p); const sc = G.screen; G.screen = SCREENS.fsf; const b = fishBlock(p); G.screen = sc; return a === null && /Requires Fishing 75/.test(b); });
// the first nine spots keep their skill; a spot added since asks for its land's material tier like the rest
R.reqs = await page.evaluate(() => ['bvf', 'sff', 'gwf', 'smf', 'dff', 'cpf', 'tbf', 'fsf', 'srf'].map((id) => FISH_SPOTS.find((s) => s.id === id).req).join(',') + (FISH_SPOTS.every((s) => s.req === TIER_REQ[ZONE_TIER[s.zone] - 1]) ? '' : ' (a spot off its tier)'));

// ---- a cast: wait, bite, hook, reel
await page.evaluate(() => { const G = window.__game.Game; G.player.x = 570; G.player.facing = 1; });
await wait(200);
await shot('an04-jetty');
await page.evaluate(() => window.__game.Game.interact());
await wait(900);
R.casting = await page.evaluate(() => { const f = window.__game.Game.player.fish; return !!f && f.st === 'wait' && f.bait === 'lure'; });
await shot('an05-waiting');
// force the bite of a rare fish and play the reel by pressing only inside the band
await page.evaluate(() => { const p = window.__game.Game.player, f = p.fish; f.wait = 0; });
await wait(150);
await page.evaluate(() => { const p = window.__game.Game.player, f = p.fish; f.c = { kind: 'fish', f: FISHES.find((x) => x.id === 'fish_bv_r'), w: 4.2 }; });
await shot('an06-bite');
await page.evaluate(() => window.__game.Game.interact());
await wait(250);
R.reeling = await page.evaluate(() => { const f = window.__game.Game.player.fish; return f.st === 'reel' && f.need === 3; });
await shot('an07-reel');
R.missCounts = await page.evaluate(() => { const p = window.__game.Game.player, f = p.fish; f.cur = f.za + f.zw + 0.05 > 1 ? f.za - 0.05 : f.za + f.zw + 0.05; fishPress(p); return f.miss === 1 && f.hits === 0; });
for (let i = 0; i < 3; i++) { await page.evaluate(() => { const p = window.__game.Game.player, f = p.fish; if (f && f.st === 'reel') { f.cur = f.za + f.zw / 2; fishPress(p); } }); await wait(120); }
await wait(250);
await shot('an08-caught');
R.caught = await page.evaluate(() => { const p = window.__game.Game.player, C = Chron.get(); return countMat(p, 'fish_bv_r') === 1 && C.fish.fish_bv_r.n === 1 && C.fish.fish_bv_r.w === 4.2 && C.n.fish === 1 && p.prof.fishing >= 2; });
await wait(1800);
R.lineIn = await page.evaluate(() => !window.__game.Game.player.fish);
// walking away drops the line; three misses snap it; the jetty ends
R.walkOff = await page.evaluate(() => { const G = window.__game.Game, p = G.player; startFishing(p); p.vx = 60; updateFishing(p, 0.016); p.vx = 0; return !p.fish; });
R.snap = await page.evaluate(() => { const p = window.__game.Game.player; startFishing(p); const f = p.fish; f.st = 'bite'; f.c = { kind: 'fish', f: FISHES[0], w: 1 }; fishPress(p); for (let i = 0; i < 3; i++) { f.cur = f.za > 0.5 ? 0 : 1; fishPress(p); } return !p.fish; });
R.jetty = await page.evaluate(() => { const G = window.__game.Game; G.player.x = 800; updateAngler(0.016); return G.player.x === FISH_JETTY; });
// every kind of catch lands, and odds add up
R.catches = await page.evaluate(() => {
  const p = window.__game.Game.player, out = {};
  for (const kind of ['junk', 'chest', 'bottle']) { startFishing(p); p.fish.st = 'bite'; p.fish.c = { kind }; fishPress(p); out[kind] = p.fish && p.fish.st === 'done'; p.fish = null; }
  const n = {}; for (let i = 0; i < 4000; i++) { const c = rollCatch(p, FISH_SPOT_BY_ZONE.brightvale, null); const k = c.kind === 'fish' ? c.f.grade : c.kind; n[k] = (n[k] || 0) + 1; }
  out.odds = n.c > n.u && n.u > n.r && n.r > n.t && n.t > 0 && n.junk > 0;
  const m = {}; for (let i = 0; i < 4000; i++) { const c = rollCatch(p, FISH_SPOT_BY_ZONE.brightvale, 'lure'); const k = c.kind === 'fish' ? c.f.grade : c.kind; m[k] = (m[k] || 0) + 1; }
  out.lure = !m.junk && m.r > n.r * 1.4;
  return out;
});

// ---- cooking: free to learn at the fire, a meal feeds for half an hour and is saved
await page.evaluate(() => { const p = window.__game.Game.player; addItem(p, makeMat('fish_bv_c', 6)); addItem(p, makeMat('fish_bv_u', 4)); addItem(p, makeMat('fish_sf_c', 2)); });
await page.evaluate(() => { const G = window.__game.Game; G.player.x = 408; G.interact(); });
await wait(300);
await shot('an09-cooking');
R.cookLearned = await page.evaluate(() => { const p = window.__game.Game.player; return p.prof.cooking === 1 && craftProfs(p).length === 0; });
R.cooked = await page.evaluate(() => {
  const p = window.__game.Game.player, sta = p.st.sta;
  const it = craft(p, RECIPE_BY_ID.ck_grill, 1);
  if (!it || it.kind !== 'food' || countMat(p, 'fish_bv_c') !== 4) return 'craft';
  useItem(p, p.bags.findIndex((x) => x && x.kind === 'food'));
  if (!(p.meal && p.st.sta === sta + 3)) return 'meal ' + p.st.sta + ' ' + sta;
  window.__game.Game.save();
  return p.ch.meal && p.ch.meal.fid === 'grill' && makePlayer(p.ch).st.sta === p.st.sta && Chron.get().n.cook === 1;
});
await page.evaluate(() => UI.closeAll());
await page.evaluate(() => { UI.cprof = 'fishing'; UI.openWin('crafts'); });
await wait(250);
await shot('an10-fishing-prof');
await page.evaluate(() => { UI.closeAll(); UI.chronTab = 'fish'; UI.openWin('chron'); });
await wait(250);
await shot('an11-fish-page');

// ---- companions: a rare's companion is sure by the sixth kill, follows the hero, and is account-wide
R.pet = await page.evaluate(() => {
  const G = window.__game.Game, p = G.player, C = Chron.get();
  for (let i = 0; i < 6; i++) petRoll(p, 'rare', 'brightvale');
  if (!C.pets.strawling || heroPet(p.ch) !== 'strawling') return 'grant';
  for (let i = 0; i < 30; i++) updateAngler(0.033);
  return !!G.critter && Math.abs(G.critter.x - (p.x - p.facing * 46)) < 20;
});
await page.evaluate(() => { for (const id in PETS) grantPet(window.__game.Game.player, id); UI.closeAll(); UI.chronTab = 'coll'; UI.openWin('chron'); });
await wait(300);
await shot('an12-collection');
await page.evaluate(() => UI.closeAll());

// ---- mounts: bought from a stable master, faster, off in combat, not in caves or at fishing spots
await go('bv1', await page.evaluate(() => NPCS.wren.x - 40));
await page.evaluate(() => window.__game.Game.interact());
await wait(300);
await shot('an13-stable');
// the stable's list: a face, a name and a price for each mount, and a Buy button for what the
// hero can buy now (a tag naming what is missing for the rest)
await page.click('[data-mt]'); await wait(300);
const shopOk = () => page.evaluate(() => {
  const p = window.__game.Game.player, r = [...document.querySelectorAll('.mt-shop .mt-row:not(.mt-swift)')], ms = Object.values(MOUNTS).filter((m) => m.price);
  const tag = (x) => (x.querySelector('.mt-tag') || {}).textContent || '';
  return r.length === 2 && r.every((x, i) => {
    const m = ms[i], why = ownMount(m.id) ? 'Owned' : p.level < m.lvl ? `From level ${m.lvl}` : p.money < m.price ? 'short' : '';
    return /url\(/.test(x.querySelector('.mt-face i').style.backgroundImage) && (why ? (why === 'short' ? / short$/.test(tag(x)) : tag(x) === why) && !x.querySelector('[data-buy]') : !!x.querySelector('[data-buy].gold'));
  });
});
// and Swift Riding, the hero's own lesson, below them
const swiftOk = () => page.evaluate(() => {
  const p = window.__game.Game.player, r = document.querySelector('.mt-shop .mt-swift');
  const why = p.ch.swift ? 'Learned' : !heroMount(p.ch) ? 'Needs a mount' : p.level < SWIFT.lvl ? `From level ${SWIFT.lvl}` : p.money < SWIFT.price ? 'short' : '';
  return !!r && /Swift Riding/.test(r.textContent) && /url\(/.test(r.querySelector('.mt-face i').style.backgroundImage) && (why ? (why === 'short' ? / short$/.test((r.querySelector('.mt-tag') || {}).textContent) : (r.querySelector('.mt-tag') || {}).textContent === why) && !r.querySelector('[data-swift]') : !!r.querySelector('[data-swift].gold'));
});
R.mountShop = await shopOk();
R.swiftRow = await swiftOk();
// with the level and the money: Buy buttons, and a tag for Swift Riding until there is a mount
await page.evaluate(() => { const p = window.__game.Game.player; p.level = Math.max(p.level, MOUNTS.courser.lvl); p.money += 1000000; UI.mountShop(p, 'gold'); });
await wait(200);
R.mountShopBuy = (await shopOk()) && (await swiftOk()) && (await page.evaluate(() => document.querySelectorAll('.mt-shop [data-buy]').length === 2));
await page.evaluate(() => { const p = window.__game.Game.player; p.money -= 1000000; });
await shot('an13b-mount-shop');
await page.evaluate(() => document.querySelector('.mt-shop').remove());
R.mountBuy = await page.evaluate(() => { const p = window.__game.Game.player; UI.closeAll(); const m = p.money; buyMount(p, 'courser'); return ownMount('courser') && p.money === m - MOUNTS.courser.price && heroMount(p.ch) === 'courser'; });
await go('bv1', 300);
R.mounted = await page.evaluate(() => { const p = window.__game.Game.player; toggleMount(p); return p.mounted === 'courser'; });
await page.keyboard.down('d'); await wait(700);
R.fast = await page.evaluate(() => { const p = window.__game.Game.player; return Math.abs(p.vx) > p.st.speed * 1.4; });
// Swift Riding: bought once by this hero at level 25, every mount runs faster
R.swift = await page.evaluate(() => { const p = window.__game.Game.player, L = p.level; p.level = SWIFT.lvl; p.money += SWIFT.price; const m = p.money; buySwift(p); const ok = p.ch.swift === 1 && p.money === m - SWIFT.price && mountSpeed(p) === SWIFT.speed; p.level = L; return ok; });
await wait(400);
R.swiftFast = await page.evaluate(() => { const p = window.__game.Game.player; return Math.abs(p.vx) > p.st.speed * 1.7; });
await page.evaluate(() => { window.__game.Game.player.ch.swift = 0; });
await shot('an14-riding');
await page.keyboard.up('d'); await wait(200);
await shot('an15-mounted-idle');
for (const id of ['wolf', 'strider', 'stag']) {
  await page.evaluate((id) => { const p = window.__game.Game.player; grantMount(p, id); p.mounted = id; p.ch.critter = { wolf: 'kitten', strider: 'voidpup', stag: 'wisp' }[id]; }, id);
  await page.keyboard.down('d'); await wait(450); await shot('an16-' + id); await page.keyboard.up('d'); await wait(100);
}
await page.evaluate(() => { const C = Chron.get(); delete C.mounts.stag; UI.closeAll(); UI.chronTab = 'coll'; UI.openWin('chron'); });
await wait(400);
R.mountRows = await page.evaluate(() => { const r = [...document.querySelectorAll('.mt-list .mt-row')]; return r.length === Object.keys(MOUNTS).length && r.filter((x) => x.classList.contains('lock')).length === 2 && r.filter((x) => x.classList.contains('on')).length === 1; });
await shot('an17-mount-list');
await page.evaluate(() => { grantMount(window.__game.Game.player, 'stag'); UI.closeAll(); });
R.combatOff = await page.evaluate(() => { const G = window.__game.Game, p = G.player; p.mounted = 'courser'; p.combatT = G.t; updateAngler(0.016); const off = !p.mounted; p.combatT = -99; return off && /combat/.test(mountBlock(Object.assign(p, { combatT: G.t })) || '') && ((p.combatT = -99), true); });
R.noRideInside = await page.evaluate(() => rideBanned(SCREENS.bvf) && rideBanned(SCREENS.bv3c) && !rideBanned(SCREENS.bv1));

// ---- relics: one per tree, a line on the tooltip, and the effect changes the ability
R.relics = await page.evaluate(() => Object.keys(RELICS).length === 27 && CLASS_ORDER.every((c) => classRelics(c).every((r) => r && ABIL[r.ab])));
R.relicItem = await page.evaluate(() => { const it = makeRelic('mage0'); return it.q === 5 && it.relic === 'mage0' && it.fx.rlsplash_m_fire === 0.4 && gearFxLines(it.fx).some((l) => /Fireball also hits/.test(l)); });
R.relicFx = await page.evaluate(() => {
  const G = window.__game.Game, p = G.player;
  p.equip.neck = makeRelic('mage0'); applyTalents(p); recalcPlayer(p);
  const a = makeMob(Object.keys(MOBS)[0], 30, p.x + 60), b = makeMob(Object.keys(MOBS)[0], 30, p.x + 90);
  for (const m of [a, b]) { m.st.maxHp = m.hp = 1e6; G.units.push(m); }
  withAbCtx('m_fire', () => dealDamage(p, a, 100, 'fire', {}));
  const splash = b.hp < 1e6 && a.hp < 1e6;
  p.T.rlleech_m_fire = 0.15; p.hp = 1; withAbCtx('m_fire', () => dealDamage(p, a, 100, 'fire', {})); const leech = p.hp > 1;
  p.T.rlmark_m_fire = 0.1; withAbCtx('m_fire', () => dealDamage(p, a, 100, 'fire', {})); const mark = a.auras.some((x) => x.id === 'relicmark');
  p.cds.m_blink = 10; p.T.rlrush_m_fire = 1; p.rushT = 0; withAbCtx('m_fire', () => dealDamage(p, a, 100, 'fire', {})); const rush = p.cds.m_blink === 9;
  a.gone = b.gone = true; a.alive = b.alive = false; p.combatT = -99; p.hp = p.st.maxHp;
  return { splash, leech, mark, rush };
});
await page.evaluate(() => { UI.closeAll(); const p = window.__game.Game.player; addItem(p, makeRelic('mage1')); UI.openWin('bags'); });
await wait(200);
await page.hover('.bags .slot.q5');
await wait(300);
await shot('an17-relic');
await page.evaluate(() => UI.closeAll());

// ---- every fishing spot, for the eye
for (const s of ['sff', 'gwf', 'smf', 'dff', 'cpf', 'fsf', 'srf']) {
  await go(s, 560);
  await page.evaluate(() => { const p = window.__game.Game.player; p.prof.fishing = 120; p.facing = 1; startFishing(p); });
  await wait(900);
  await shot('an20-' + s);
}
R.deeds = await page.evaluate(() => { chronCheck(window.__game.Game.player); const C = Chron.get(); return ['fish1', 'cook1', 'pet_all', 'mount_all'].every((id) => C.ach[id]); });

await browser.close();
server.close();
console.log(JSON.stringify(R, null, 1));
if (errors.length) { console.log('ERRORS:\n' + errors.slice(0, 12).join('\n')); process.exit(1); }
const flat = (o) => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v).map(([a, b]) => [k + '.' + a, b]) : [[k, v]]));
const bad = flat(R).filter(([k, v]) => k !== 'reqs' && v !== true);
if (R.reqs !== '1,1,15,30,45,60,60,75,90') bad.push(['reqs', R.reqs]);
if (bad.length) { console.log('FAILED: ' + bad.map(([k, v]) => `${k}=${v}`).join(', ')); process.exit(1); }
console.log('angler ok, screenshots in ' + OUT);
