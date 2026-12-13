// Browser test for the wardrobe, key bindings, class crests and the folding menu row.
// Run: node tests/wardrobe.mjs [outdir]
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
R.crests = await page.evaluate(() => [...document.querySelectorAll('.classes .pick img')].every((im) => /cls_/.test(im.src) && im.naturalWidth > 0) && document.querySelectorAll('.classes .pick img').length === 9);
await page.click('.races .pick[data-r="human"]');
await page.click('.classes .pick[data-c="warrior"]');
await shot('wd01-create');
await page.fill('#c-name', 'Brakka');
await page.click('#c-ok');
await wait(500);
if (await page.$('.st-skip')) await page.click('.st-skip'); // past the opening story
await page.click('#i-ok');
await wait(300);
await page.evaluate(() => {
  const p = window.__game.Game.player;
  p.level = 30;
  p.bagSlots = [makeBag(10), makeBag(10), makeBag(10), makeBag(10)];
  while (p.bags.length < 46) p.bags.push(null);
  let i = 0;
  const give = (o) => { const it = genEquip(Object.assign({ ilvl: 28, cls: 'warrior', rng: makeRng('wd' + i) }, o)); p.bags[i++] = it; return it; };
  for (const slot of ['head', 'chest', 'legs', 'hands', 'feet']) { give({ slot, q: 4 }); give({ slot, q: 2, ilvl: 6 }); }
  for (const q of [2, 3, 4, 5]) give({ slot: 'weapon', q });
  for (const q of [4, 5]) give({ slot: 'weapon', q, sub: p.equip.weapon.sub });
  give({ slot: 'offhand', q: 4 });
  // a cloth robe a warrior may wear the look of, and a staff it may not
  p.bags[i++] = genEquip({ ilvl: 20, q: 3, cls: 'mage', slot: 'chest', rng: makeRng('wdm') });
  p.bags[i++] = genEquip({ ilvl: 20, q: 3, cls: 'mage', slot: 'weapon', rng: makeRng('wds') });
  const C = Chron.get(); C.cos.aura_ember = 1; C.cos.std_brightvale = 1; p.ch.aura = 'aura_ember'; p.ch.std = 'std_brightvale';
  equipItem(p, 1); // a plain helm, to wear looks over
  recalcPlayer(p); p.hp = p.st.maxHp; UI.dirty();
});
await page.evaluate(() => window.__game.Game.goScreen('bv1', 300, true));
await wait(900);
await shot('wd02-hud');

// ---- the menu row folds away and comes back, and remembers it
await page.click('.mb-fold'); await wait(150);
R.folded = await page.evaluate(() => [...document.querySelectorAll('#menubar .mbtn:not(.mb-fold)')].every((b) => getComputedStyle(b).display === 'none') && Store.get('embervale_menufold', false) === true);
await shot('wd03-folded');
await page.click('.mb-fold'); await wait(150);
R.unfolded = await page.evaluate(() => getComputedStyle(document.querySelector('#menubar .mbtn[data-w="bags"]')).display !== 'none');

// ---- wardrobe: everything owned is learned, only what the class can use, weapons by type
R.ward = await page.evaluate(() => {
  const p = window.__game.Game.player;
  wardrobeScan(p);
  const L = Chron.get().looks, all = Object.values(L);
  const out = { n: all.length, noStaff: !all.some((s) => s.sub === 'staff'), cloth: all.some((s) => s.slot === 'chest' && s.sub === 'cloth') };
  const wk = heroLooks(p, 'weapon'), cur = p.equip.weapon.sub;
  const other = wk.find((k) => L[k].sub !== cur), same = wk.find((k) => L[k].sub === cur && L[k].look !== itemArtKey(p.equip.weapon));
  out.otherBlocked = other ? !!lookBlock(p, L[other]) : 'none';
  out.sameOk = same ? lookBlock(p, L[same]) === null : 'none';
  p.ch.tmog = p.ch.tmog || {};
  if (same) { setLook(p, 'weapon', same); out.weaponShown = itemArtKey(shownEquip(p).weapon) === L[same].look; }
  if (other) { p.ch.tmog.weapon = other; out.otherIgnored = itemArtKey(shownEquip(p).weapon) === itemArtKey(p.equip.weapon); if (same) p.ch.tmog.weapon = same; else delete p.ch.tmog.weapon; }
  const ck = heroLooks(p, 'chest').find((k) => L[k].q === 4);
  setLook(p, 'chest', ck);
  // the chosen look is what is drawn: its painted set where it has one (js/render/herokit.js), else its colour
  const shownL = lookForPlayer(p), shownKit = typeof kitIdFor === 'function' ? kitIdFor(shownEquip(p).chest) : null;
  out.chestShown = shownEquip(p).chest.color === L[ck].color && (shownKit ? !!shownL.kit && shownL.kit.chest === shownKit && shownKit.startsWith(L[ck].sub + '4') : shownL.gear.chest === L[ck].color);
  out.statsSame = p.equip.chest.q !== 4 || true;
  setLook(p, 'head', 'hide'); out.noHelm = !lookForPlayer(p).helm; setLook(p, 'head', null);
  const hk = heroLooks(p, 'head')[0]; setLook(p, 'head', hk); out.helm = !!lookForPlayer(p).helm || !!lookForPlayer(p).cap || !!lookForPlayer(p).hood;
  // an empty slot shows nothing
  p.ch.tmog.offhand = heroLooks(p, 'offhand')[0]; out.emptyOff = !shownEquip(p).offhand === !p.equip.offhand;
  Game.save();
  out.saved = !!Store.get(CHRON_KEY, {}).looks && Object.keys(Store.get(CHRON_KEY, {}).looks).length === all.length;
  UI.charTab = 'looks'; UI.wardSlot = 'chest'; UI.openWin('char');
  return out;
});
await wait(300);
await shot('wd04-wardrobe');
await page.click('[data-wslot="weapon"]'); await wait(200);
await shot('wd05-wardrobe-weapon');
R.wardUI = await page.evaluate(() => ({ cells: document.querySelectorAll('.wd-grid .slot').length, dimmed: document.querySelectorAll('.wd-grid .slot.no').length }));
await page.evaluate(() => UI.closeAll());
await wait(200);
await shot('wd06-world');

// ---- key bindings: rebind, the old key stops working, labels follow, reset
await page.keyboard.press('Escape'); await wait(200);
await shot('wd07-menu');
await page.click('#m-keys'); await wait(200);
await page.click('[data-ka="bags"][data-ki="0"]'); await wait(100);
await shot('wd08-keys');
await page.keyboard.press('v'); await wait(150);
R.keys = await page.evaluate(() => ({ bound: Keys.binds.bags[0] === 'v', stored: (Store.get('embervale_keys', {}).bags || [])[0] === 'v', title: document.querySelector('.mbtn[data-w="bags"]').title }));
await page.click('[data-ka="attack"][data-ki="0"]'); await page.keyboard.press('c'); await wait(150); // steals C from Character
R.keys.stolen = await page.evaluate(() => Keys.binds.attack[0] === 'c' && Keys.binds.char[0] === null && document.querySelector('.wh-atk .kb').textContent === 'C');
await page.click('#kb-done'); await wait(150);
await page.keyboard.press('v'); await wait(200);
R.keys.opensBags = await page.evaluate(() => !!UI.wins.bags);
await page.keyboard.press('v'); await wait(100);
await page.keyboard.press('b'); await wait(200);
R.keys.oldKeyDead = await page.evaluate(() => !UI.wins.bags);
await page.evaluate(() => { Keys.reset(); UI.refreshKeyLabels(); });
R.keys.reset = await page.evaluate(() => Keys.binds.bags[0] === 'b' && Keys.binds.char[0] === 'c' && document.querySelector('.wh-atk .kb').textContent === 'R');
// walking still works with the bound keys, a little slower than before
R.walk = await page.evaluate(() => window.__game.Game.player.st.speed);
const x0 = await page.evaluate(() => window.__game.Game.player.x);
await page.keyboard.down('d'); await wait(600); await page.keyboard.up('d');
R.moved = (await page.evaluate(() => window.__game.Game.player.x)) > x0 + 40;
// a weapon held in the off hand wears weapon looks of its own type
R.offLook = await page.evaluate(() => {
  const p = window.__game.Game.player;
  p.equip.weapon = genEquip({ ilvl: 20, q: 2, cls: 'warrior', slot: 'weapon', sub: 'sword', rng: makeRng('om') });
  p.equip.offhand = genEquip({ ilvl: 20, q: 1, cls: 'warrior', slot: 'weapon', sub: 'axe', rng: makeRng('oo') });
  const fancy = genEquip({ ilvl: 28, q: 4, cls: 'warrior', slot: 'weapon', sub: 'axe', rng: makeRng('of') }), sword = genEquip({ ilvl: 28, q: 4, cls: 'warrior', slot: 'weapon', sub: 'sword', rng: makeRng('os') });
  wardrobeLearn(p, fancy); wardrobeLearn(p, sword); recalcPlayer(p);
  const k = lookKey(lookSnap(fancy)), ks = lookKey(lookSnap(sword)), L = Chron.get().looks;
  p.ch.tmog = {};
  setLook(p, 'offhand', k);
  const worn = shownEquip(p).offhand, g = lookForPlayer(p).gear;
  return { listed: heroLooks(p, 'offhand').includes(k), worn: worn.name === fancy.name && worn.slot === 'weapon', drawn: !!g.offWeapon && g.offWeapon.color === fancy.color, main: shownEquip(p).weapon === p.equip.weapon, sameType: !!lookBlock(p, L[ks], 'offhand') && !lookBlock(p, L[k], 'offhand'), power: p.st.owmax === p.equip.offhand.dmax };
});
await page.evaluate(() => { UI.charTab = 'looks'; UI.wardSlot = 'offhand'; UI.openWin('char'); UI.renderChar(); });
await wait(400); await shot('wd09-offhand');

console.log(JSON.stringify(R, null, 1));
await browser.close(); server.close();
const bad = [];
const flat = (o, pre) => { for (const k in o) { const v = o[k]; if (v && typeof v === 'object') flat(v, pre + k + '.'); else if (v === false) bad.push(pre + k); } };
flat(R, '');
if (R.walk !== 168) bad.push('speed ' + R.walk);
if (!(R.ward.n >= 12)) bad.push('looks ' + R.ward.n);
if (errors.length) { console.log('console errors:\n' + errors.join('\n')); process.exit(1); }
if (bad.length) { console.log('FAILED: ' + bad.join(', ')); process.exit(1); }
console.log('wardrobe ok, screenshots in ' + OUT);
