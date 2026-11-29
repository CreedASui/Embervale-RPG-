// Browser smoke test: create a character, play a little, visit every screen,
// open every window, and fail on any console error.
// Run: node tests/smoke.mjs [outdir]   (serves the repo on a local port)
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Playwright is resolved like require() so a globally installed copy works too.
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || path.join(ROOT, 'tests', 'shots');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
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

await page.goto(`http://127.0.0.1:${port}/`);
await wait(500);
await shot('01-create');
await page.click('.races .pick[data-r="dwarf"]');
await page.click('.classes .pick[data-c="paladin"]');
await page.fill('#c-name', 'Testy');
await wait(200);
await shot('02-create-dwarf-paladin');
await page.click('#c-ok');
await wait(600);
await shot('03-intro');
await page.click('#i-ok');
await wait(300);
await shot('04-start');
// talk to the first quest giver
await page.evaluate(() => { const G = window.__game.Game; G.player.x = 300; G.interact(); });
await wait(300);
await shot('05-npc');
await page.evaluate(() => { document.querySelector('.qopt[data-o]')?.click(); });
await wait(200);
await shot('06-quest-offer');
await page.evaluate(() => { document.querySelector('#q-acc')?.click(); document.querySelector('#npc-bye')?.click(); });
// walk right into the next screen
await page.keyboard.down('d'); await wait(4200); await page.keyboard.up('d');
await wait(600);
await shot('07-meadow');
// fight: target nearest wolf and attack
await page.evaluate(() => { const G = window.__game.Game; const p = G.player; const m = G.units.find((u) => u.kind === 'mob' && u.alive); p.x = m.x - 60; });
await page.keyboard.press('r');
for (let i = 0; i < 12; i++) { await page.keyboard.press('1'); await wait(500); }
await shot('08-fight');
// open windows
for (const k of ['c', 'b', 'l', 'p', 't', 'm']) { await page.keyboard.press(k); await wait(250); await shot('09-win-' + k); await page.keyboard.press(k); }
await page.evaluate(() => UI.openWin('menu')); await wait(200); await shot('10-menu'); await page.evaluate(() => UI.closeAll());
// talents: a level 6 character spends a point and the stat sheet follows
const tal = await page.evaluate(() => {
  const p = window.__game.Game.player; const before = p.level;
  p.level = 6; recalcPlayer(p);
  const err = learnTalent(p, TALENTS[p.cls][0].talents[0].id);
  const r = { unspent: talentsUnspent(p), err, spent: talentSpent(p) };
  resetTalents(p); p.level = before; recalcPlayer(p); return r;
});
if (tal.spent !== 1 || tal.unspent !== 4) throw new Error('talents: ' + JSON.stringify(tal));
// finish the first quest, hand it in, take a reward and equip it
await page.evaluate(() => { const p = window.__game.Game.player; for (let i = 0; i < 5; i++) questOnKill(p, 'young_wolf'); });
await page.evaluate(() => { const G = window.__game.Game; G.transition = null; G.enterScreen('bv1', 300); G.interact(); });
await wait(300);
await page.evaluate(() => document.querySelector('.qopt[data-t]').click());
await wait(150);
await page.evaluate(() => document.querySelector('[data-rw="0"]').click());
await wait(150);
await shot('11-turnin');
await page.evaluate(() => document.querySelector('#q-done').click());
await wait(200);
const rewarded = await page.evaluate(() => { const p = window.__game.Game.player; const i = p.bags.findIndex((b) => b && b.kind === 'equip'); if (i >= 0) equipItem(p, i); return { done: [...p.done], lvl: p.level, xp: p.xp }; });
console.log('after turn-in', rewarded);
if (!rewarded.done.includes('bv_wolves')) throw new Error('quest was not completed');
// vendor: sell junk and buy a potion
await page.evaluate(() => { UI.closeAll(); const G = window.__game.Game; G.player.x = 640; G.interact(); });
await wait(150);
await page.evaluate(() => { const p = window.__game.Game.player; p.money = 500; addItem(p, makeJunk('Test Junk', 10)); document.querySelector('[data-v]').click(); });
await wait(150);
await page.evaluate(() => { document.querySelector('#v-junk').click(); document.querySelector('[data-buy="hp1"]').click(); });
await wait(150);
await shot('12-vendor');
// travel to another town
await page.evaluate(() => { UI.closeAll(); const G = window.__game.Game; G.player.hubs.add('gw3'); G.player.x = 790; G.interact(); document.querySelector('[data-s]').click(); });
await wait(150);
await shot('13-travel');
await page.evaluate(() => document.querySelector('[data-go="gw3"]').click());
await wait(900);
await shot('14-hollowmere');
const where = await page.evaluate(() => window.__game.Game.screen.id);
if (where !== 'gw3') throw new Error('travel failed: ' + where);
// die and release
await page.evaluate(() => { UI.closeAll(); const G = window.__game.Game; G.transition = null; G.enterScreen('gw2', 300); const p = G.player; p.hp = 1; const m = G.units.find((u) => u.kind === 'mob'); m.x = p.x + 50; aggroMob(m, p); });
await wait(3500);
await shot('15-death');
await page.evaluate(() => document.querySelector('#rel')?.click());
await wait(900);
await shot('16-released');
const alive = await page.evaluate(() => window.__game.Game.player.alive);
if (!alive) throw new Error('release spirit failed');
// visit every screen
const ids = await page.evaluate(() => Object.keys(SCREENS));
for (const id of ids) {
  await page.evaluate((id) => { const G = window.__game.Game; G.transition = null; G.enterScreen(id, 120); G.player.hp = G.player.st.maxHp; }, id);
  await wait(350);
  await shot('s-' + id);
}
// level a character to 20 and check the final citadel renders with abilities
await page.evaluate(() => { const G = window.__game.Game; const p = G.player; while (p.level < 20) levelUp(p); G.enterScreen('oc3', 300); });
await wait(300);
for (const k of ['1', '2', '3', '4', '5', '6']) { await page.keyboard.press(k); await wait(400); }
await wait(1500);
await shot('z-final-boss');
const state = await page.evaluate(() => ({ lvl: window.__game.Game.player.level, hp: window.__game.Game.player.hp, units: window.__game.Game.units.length }));
console.log('state', state);
// phone in landscape: touch controls and scaled HUD
const phone = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pp = await phone.newPage();
pp.on('pageerror', (e) => errors.push(String(e)));
await pp.goto(`http://127.0.0.1:${port}/`);
await pp.waitForTimeout(400);
await pp.screenshot({ path: path.join(OUT, 'p1-create.png') });
await pp.fill('#c-name', 'Pocket');
await pp.tap('.races .pick[data-r="troll"]');
await pp.tap('.classes .pick[data-c="hunter"]');
await pp.tap('#c-ok');
await pp.waitForTimeout(500);
await pp.tap('#i-ok');
await pp.waitForTimeout(300);
await pp.evaluate(() => { const G = window.__game.Game; G.transition = null; G.enterScreen('sf2', 120); });
await pp.waitForTimeout(400);
await pp.screenshot({ path: path.join(OUT, 'p2-hud.png') });
// Real taps on the HUD. Playwright refuses to tap an element that something else
// covers, so these fail if an overlay ever swallows touches again.
const mob = await pp.evaluate(() => {
  const G = window.__game.Game, m = G.units.find((u) => u.kind === 'mob' && u.alive);
  const r = document.getElementById('game').getBoundingClientRect();
  return { x: r.left + (m.x / 960) * r.width, y: r.top + ((m.y - m.h * 0.5) / 540) * r.height, id: m.id };
});
await pp.touchscreen.tap(mob.x, mob.y);
await pp.waitForTimeout(150);
const checks = {};
checks.tapTargetsCreature = await pp.evaluate((id) => window.__game.Game.player.target?.id === id, mob.id);
await pp.tap('#bar .ab[data-ab="h_quick"]');
await pp.waitForTimeout(150);
checks.abilityButtonWorks = await pp.evaluate(() => (window.__game.Game.player.cds.h_quick || 0) > 0);
await pp.tap('#bar .ab[data-act="attack"]');
checks.attackButtonWorks = await pp.evaluate(() => window.__game.Game.player.autoAttack);
await pp.tap('#menubar .mbtn[data-w="bags"]');
checks.bagsOpen = await pp.evaluate(() => !!UI.wins.bags);
await pp.tap('#w-bags [data-bag="0"]');
checks.itemMenuOpens = await pp.evaluate(() => !!document.querySelector('.ctx'));
await pp.screenshot({ path: path.join(OUT, 'p3-tapped.png') });
await pp.tap('.ctx .btn:last-child');
await pp.tap('#menubar .mbtn[data-w="spells"]');
checks.spellsOpen = await pp.evaluate(() => !!UI.wins.spells);
await pp.tap('#w-spells .x');
checks.closeButtonWorks = await pp.evaluate(() => !UI.wins.spells);
checks.windowsScrollByTouch = await pp.evaluate(() => { UI.openWin('map'); const ta = getComputedStyle(document.querySelector('#w-map .wb')).touchAction; const b = getComputedStyle(document.body).touchAction; UI.closeAll(); return b !== 'none' && ta !== 'none'; });
console.log('phone taps', checks);
for (const [k, v] of Object.entries(checks)) if (!v) errors.push('phone tap check failed: ' + k);
await phone.close();

// The Android app loads the game from file://, where a canvas that drew an image
// can no longer be read back. Play the same steps from file:// with touch, as the
// app does: the touch controls must appear and nothing may throw.
const app = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const ap = await app.newPage();
ap.on('pageerror', (e) => errors.push('file:// ' + String(e)));
ap.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push('file:// ' + m.text()); });
await ap.goto('file://' + path.join(ROOT, 'index.html'));
await ap.waitForTimeout(1200);
await ap.evaluate(() => { const ch = newCharacter('Appy', 'dwarf', 'paladin', '#e8b08c', '#b5562a'); ch.level = 12; ch.intro = true; storeCharacter(ch); UI.sel = ch.id; UI.play(); });
await ap.waitForTimeout(1200);
const appChecks = await ap.evaluate(() => {
  const r = { touchControls: document.querySelectorAll('.touch .tb').length === 4 && !!document.querySelector('.touch .stick'), actionBar: document.querySelectorAll('#bar .ab').length >= 8 };
  for (const w of ['char', 'bags', 'quests', 'spells', 'talents', 'crafts', 'map', 'menu']) { UI.openWin(w); r['win_' + w] = !!UI.wins[w]; UI.closeAll(); }
  const p = window.__game.Game.player;
  // a new character has a 6-slot backpack and 4 empty bag slots; a bag adds its slots
  r.backpack = p.bags.length === BACKPACK && p.bagSlots.every((b) => !b);
  addItem(p, makeBag(5)); equipBag(p, p.bags.findIndex((x) => x && x.kind === 'bag')); r.bagEquipped = p.bags.length === BACKPACK + 5;
  // the town chest opens the shared bank and items go in and out
  const chest = window.__game.Game.objects.find((o) => o.t === 'bank'); r.townChest = !!chest;
  addItem(p, makeMat('ore1', 3)); UI.openBank(); r.win_bank = !!UI.wins.bank;
  const i = p.bags.findIndex((x) => x && x.kind === 'mat'); bankDeposit(p, i); r.bankRoundTrip = Bank.load().some((x) => x && x.mid === 'ore1') && bankWithdraw(p, Bank.load().findIndex((x) => x && x.mid === 'ore1')) && countMat(p, 'ore1') === 3;
  UI.closeAll();
  // crafting in town: learn, craft, skill goes up
  learnProf(p, 'tailoring'); addItem(p, makeMat('cloth1', 10)); UI.cprof = 'tailoring'; UI.openWin('crafts'); r.craftWindow = !!document.querySelector('#w-crafts .pf-rec');
  r.crafted = !!craft(p, RECIPE_BY_ID.ta_cloth_chest, 1, 'mage');
  UI.closeAll();
  const q = Object.values(QUESTS).find((x) => x.lvl >= 10 && questRewards(p, x).items.length >= 2);
  p.quests[q.id] = { prog: (q.obj || []).map((o) => o.n) };
  UI.openNPC(NPCS[q.to || q.giver]); UI.detail = { qid: q.id, mode: 'turnin' }; UI.choice = 0; UI.renderNPC();
  r.rewardIcons = document.querySelectorAll('#w-npc .rw img').length >= 2;
  UI.closeAll();
  return r;
});
await ap.screenshot({ path: path.join(OUT, 'a1-app-file.png') });
console.log('app (file://)', appChecks);
for (const [k, v] of Object.entries(appChecks)) if (!v) errors.push('file:// check failed: ' + k);
await app.close();
await browser.close();
server.close();
if (errors.length) { console.error('Console errors:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('smoke ok, screenshots in', OUT);
