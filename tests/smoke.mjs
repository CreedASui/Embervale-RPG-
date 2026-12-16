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
await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 60000 }); // the loading screen hands over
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
if (await page.$('.st-skip')) await page.click('.st-skip'); // past the opening story
await page.click('#i-ok');
await wait(300);
await shot('04-start');
// talk to the first quest giver
await page.evaluate(() => { const G = window.__game.Game; G.player.x = NPCS.aldous.x; G.interact(); });
await wait(300);
await shot('05-npc');
await page.evaluate(() => { document.querySelector('.qopt[data-o]')?.click(); });
await wait(200);
await shot('06-quest-offer');
await page.evaluate(() => { document.querySelector('#q-acc')?.click(); document.querySelector('#npc-bye')?.click(); });
// walk right into the next screen
await page.evaluate(() => { window.__game.Game.player.x = WORLD_W - 300; });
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
// Skill Tree: a level 6 character (5 level points + 2 skill points) spends a point and the stat sheet follows
const tal = await page.evaluate(() => {
  const p = window.__game.Game.player; const before = p.level;
  p.level = 6; recalcPlayer(p);
  const err = learnTalent(p, TALENTS[p.cls][0].talents[0].id);
  const r = { unspent: talentsUnspent(p), err, spent: talentSpent(p), pts: talentPoints(p) };
  resetTalents(p); p.level = before; recalcPlayer(p); return r;
});
if (tal.err || tal.spent !== 1 || tal.unspent !== tal.pts - 1 || tal.pts !== 7) throw new Error('talents: ' + JSON.stringify(tal));
// finish the first quest, hand it in, take a reward and equip it
await page.evaluate(() => { const p = window.__game.Game.player; for (let i = 0; i < 5; i++) questOnKill(p, 'young_wolf'); });
await page.evaluate(() => { const G = window.__game.Game; G.transition = null; G.enterScreen('bv1', NPCS.aldous.x); G.interact(); });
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
await page.evaluate(() => { UI.closeAll(); const G = window.__game.Game; G.player.x = NPCS.pell.x; G.interact(); });
await wait(150);
await page.evaluate(() => { const p = window.__game.Game.player; p.money = 500; addItem(p, makeJunk('Test Junk', 10)); document.querySelector('[data-v]').click(); });
await wait(150);
await page.evaluate(() => { document.querySelector('#v-junk').click(); document.querySelector('[data-buy="hp1"]').click(); });
await wait(150);
await shot('12-vendor');
// travel to another town
await page.evaluate(() => { UI.closeAll(); const G = window.__game.Game; G.player.hubs.add('gw3'); G.player.x = NPCS.wren.x; G.interact(); document.querySelector('[data-s]').click(); });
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
// level a character to the cap and check the citadel renders with abilities
// (skills are learned in the Skill Tree, ranks bought from the trainer, then fill the wheel)
const trained = await page.evaluate(() => {
  const G = window.__game.Game; const p = G.player; while (p.level < LEVEL_CAP) levelUp(p);
  autoTalents(p, 0); p.money = 1e7; let e, n = 0; while ((e = trainerList(p).find((x) => x.state === 'learn')) && n < 200) { trainAbility(p, e.ab.id); n++; }
  const all = trainerList(p).every((x) => x.state === 'max' || (x.state === 'tree' && x.ab.talent));
  CLASSES[p.cls].abilities.slice(2, 6).forEach((ab, i) => slotAbility(p, i, ab.id));
  G.enterScreen('oc3', 300);
  return { n, all, slots: p.slots.join(',') };
});
console.log('trained', trained);
if (!trained.all) throw new Error('trainer could not teach every rank');
await wait(300);
for (const k of ['1', '2', '3', '4']) { await page.keyboard.press(k); await wait(400); }
await wait(1500);
await shot('z-final-boss');
// a drawing error while the hero flashes from a hit leaves nothing behind: no tint stays on the screen
// (the flash's filter once stayed on and greyed every frame after), and the hero is drawn again next frame
const unstuck = await page.evaluate(async () => {
  const W = window.__game, p = W.Game.player, R = W.Render, keep = window.drawHumanoidCached, ce = console.error;
  let armed = true, drawn = 0;
  window.drawHumanoidCached = function (...a) { if (armed && p.anim.hurt > 0) { armed = false; throw new Error('test: a failed draw'); } if (!armed) drawn++; return keep.apply(this, a); };
  console.error = () => {};
  p.anim.hurt = 0.3; p.anim.hurtK = 1;
  await new Promise((r) => setTimeout(r, 900));
  console.error = ce; window.drawHumanoidCached = keep;
  return { fired: !armed, filter: R.ctx.filter, alpha: R.ctx.globalAlpha, drawn };
});
if (!unstuck.fired || unstuck.filter !== 'none' || unstuck.alpha !== 1 || unstuck.drawn < 3) errors.push('a failed draw left the canvas tinted or the hero gone: ' + JSON.stringify(unstuck));
const state = await page.evaluate(() => ({ lvl: window.__game.Game.player.level, hp: window.__game.Game.player.hp, units: window.__game.Game.units.length }));
console.log('state', state);
// the map opened on a far place (the cap pill's way) scrolls its own body to it, never the clipped stage
const mapAt = await page.evaluate(() => {
  const ids = Object.keys(SCREENS).filter((id) => !SCREENS[id].cave && !SCREENS[id].fish && !SCREENS[id].side);
  UI.closeAll(); UI.mapGoal = ids[ids.length - 1]; UI.openWin('map');
  const wb = document.querySelector('#w-map .wb'), a = wb.getBoundingClientRect(), b = document.querySelector('#w-map .mc.goal')?.getBoundingClientRect();
  const r = { stage: document.getElementById('stage').scrollTop, inView: !!b && b.top >= a.top - 1 && b.bottom <= a.bottom + 1 };
  UI.closeAll(); return r;
});
console.log('map goal', mapAt);
if (mapAt.stage !== 0 || !mapAt.inView) throw new Error('the map did not bring its goal into view on its own: ' + JSON.stringify(mapAt));
// phone in landscape: touch controls and scaled HUD
const phone = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pp = await phone.newPage();
pp.on('pageerror', (e) => errors.push(String(e)));
await pp.goto(`http://127.0.0.1:${port}/`);
await pp.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 60000 }); // the loading screen hands over
// the phone turns and the keyboard opens after it is gone: no errors (pp's page errors are counted)
await pp.setViewportSize({ width: 780, height: 360 }); await pp.waitForTimeout(150);
await pp.setViewportSize({ width: 844, height: 390 });
await pp.waitForTimeout(400);
await pp.screenshot({ path: path.join(OUT, 'p1-create.png') });
await pp.fill('#c-name', 'Pocket');
await pp.tap('.races .pick[data-r="troll"]');
await pp.tap('.classes .pick[data-c="hunter"]');
await pp.tap('#c-ok');
await pp.waitForTimeout(500);
if (await pp.$('.st-skip')) await pp.tap('.st-skip');
await pp.tap('#i-ok');
await pp.waitForTimeout(300);
await pp.evaluate(() => { const G = window.__game.Game; G.transition = null; G.enterScreen('sf2', 120); });
await pp.waitForTimeout(400);
await pp.screenshot({ path: path.join(OUT, 'p2-hud.png') });
const checks = {};
// the touch targets: none within 3 css px of another (as the circles they are), jump and the skill wheel
// at least 44 css px on this 844-px phone, and Large Controls makes every one of them bigger
const targets = () => pp.evaluate(() => [...document.querySelectorAll('.touch .tb, #wheel .wh-btn:not(.hidden)')].map((e) => { const r = e.getBoundingClientRect(); return { k: e.className, x: r.left + r.width / 2, y: r.top + r.height / 2, d: r.width }; }));
const t0 = await targets();
checks.touchTargetsApart = t0.length >= 9 && t0.every((a, i) => t0.every((b, j) => j <= i || Math.hypot(a.x - b.x, a.y - b.y) - (a.d + b.d) / 2 >= 3));
checks.touchTargetsBig = t0.filter((t) => /\b(tj|wh-sk|wh-atk)\b/.test(t.k)).every((t) => t.d >= 44);
await pp.evaluate(() => { Settings.bigCtl = true; Render.resize(); });
const t1 = await targets();
checks.largeControls = t1.length === t0.length && t1.every((t, i) => t.d >= t0[i].d * 1.09) && t1.every((a, i) => t1.every((b, j) => j <= i || Math.hypot(a.x - b.x, a.y - b.y) - (a.d + b.d) / 2 >= 3));
await pp.evaluate(() => { Settings.bigCtl = false; Render.resize(); });
// Real taps on the HUD. Playwright refuses to tap an element that something else
// covers, so these fail if an overlay ever swallows touches again.
const mob = await pp.evaluate(() => {
  const G = window.__game.Game, m = G.units.find((u) => u.kind === 'mob' && u.alive);
  const r = document.getElementById('game').getBoundingClientRect();
  return { x: r.left + (m.x / 960) * r.width, y: r.top + ((m.y - m.h * 0.5) / 540) * r.height, id: m.id };
});
await pp.touchscreen.tap(mob.x, mob.y);
await pp.waitForTimeout(150);
checks.tapTargetsCreature = await pp.evaluate((id) => window.__game.Game.player.target?.id === id, mob.id);
await pp.tap('#wheel .wh-sk[data-ab="h_quick"]');
await pp.waitForTimeout(150);
checks.abilityButtonWorks = await pp.evaluate(() => (window.__game.Game.player.cds.h_quick || 0) > 0);
await pp.tap('#wheel .wh-atk');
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
// the Skill Tree: learn a new skill with real taps; it goes on the wheel
await pp.evaluate(() => { const G = window.__game.Game; const p = G.player; while (p.level < 4) levelUp(p); p.money = 5000; G.transition = null; G.enterScreen('sf1', 300); UI.openWin('talents'); });
await pp.waitForTimeout(250);
await pp.tap('#w-talents [data-tal="sk_h_wolf"]');
await pp.tap('#tal-learn');
const tt = await pp.evaluate(() => { const p = window.__game.Game.player; return { tal: p.talents, knows: knowsAbility(p, ABIL.h_wolf), slots: p.slots }; });
checks.treeTeaches = tt.tal.sk_h_wolf === 1 && tt.knows && tt.slots.includes('h_wolf');
if (!checks.treeTeaches) console.log('skill tree', tt);
await pp.screenshot({ path: path.join(OUT, 'p4-skilltree.png') });
// the class trainer: open from the town trainer's dialog, buy a rank with real taps
await pp.evaluate(() => { UI.closeAll(); UI.openNPC(NPCS.t_sf); });
await pp.waitForTimeout(250);
await pp.tap('#w-npc [data-tr]');
checks.trainerOpens = await pp.evaluate(() => !!UI.wins.train && document.querySelectorAll('#w-train .tr-row').length === 6);
await pp.screenshot({ path: path.join(OUT, 'p4-trainer.png') });
await pp.tap('#w-train [data-train="h_quick"]');
checks.trainerTeaches = await pp.evaluate(() => { const p = window.__game.Game.player; return p.ranks.h_quick === 2 && p.money < 5000; });
await pp.evaluate(() => UI.closeAll());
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
await ap.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 60000 }); // the loading screen hands over
await ap.waitForTimeout(1200);
await ap.evaluate(() => { const ch = newCharacter('Appy', 'dwarf', 'paladin', '#e8b08c', '#b5562a'); ch.level = 12; ch.intro = true; storeCharacter(ch); UI.sel = ch.id; UI.play(); });
await ap.waitForTimeout(1200);
const appChecks = await ap.evaluate(() => {
  const r = { touchControls: document.querySelectorAll('.touch .tb').length === 3 && !!document.querySelector('.touch .stick'), skillWheel: document.querySelectorAll('#wheel .wh-sk').length === 4 && !!document.querySelector('#wheel .wh-atk') && !document.querySelector('#bar') };
  for (const w of ['char', 'bags', 'quests', 'spells', 'talents', 'crafts', 'map', 'menu']) { UI.openWin(w); r['win_' + w] = !!UI.wins[w]; UI.closeAll(); }
  const p = window.__game.Game.player;
  // both builds and every hairstyle draw, from the side and from behind; a woman keeps her build and has no beard
  {
    const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200;
    const c2 = cv.getContext('2d'); let n = 0;
    for (const [b] of BODIES) for (const [st] of HAIR_STYLES.concat(HORN_STYLES)) for (const race of ['human', 'minotaur', 'troll']) for (const P of [{}, { climb: 1 }]) {
      c2.setTransform(1, 0, 0, 1, 100, 180);
      drawHumanoid(c2, lookForPlayer({ race, cls: 'rogue', skin: '#e8b08c', hair: '#553322', hairStyle: st, body: b, equip: starterGear('rogue') }), Object.assign({ t: 0.3, walk: 0, moving: false, atk: -1 }, P));
      n++;
    }
    r.heroBuilds = n === BODIES.length * (HAIR_STYLES.length + HORN_STYLES.length) * 6 && HAIR_STYLES.length >= 20;
    // a minotaur's style is its horns, and it keeps the race's own hair
    const ml = lookForPlayer({ race: 'minotaur', cls: 'warrior', skin: '#8a6a4a', hair: '#3a2a1a', hairStyle: 'ram', body: 'm', equip: {} });
    r.hornStyle = ml.hornStyle === 'ram' && !ml.hairStyle && lookForPlayer({ race: 'minotaur', cls: 'warrior', skin: '#8a6a4a', hair: '#3a2a1a', hairStyle: 'ponytail', equip: {} }).hornStyle === 'default' && stylesFor('minotaur') === HORN_STYLES && stylesFor('elf') === HAIR_STYLES;
    const fc = newCharacter('Fem', 'dwarf', 'warrior', '#e8b08c', '#b5562a', 'bob', 'f'), fl = lookForPlayer(makePlayer(fc));
    r.femBody = fc.body === 'f' && fl.fem === true && !fl.beard && fl.hairStyle === 'bob' && p.body === 'm' && !lookForPlayer(p).fem && !!lookForPlayer(p).beard;
  }
  // a new character has a 6-slot backpack and 4 empty bag slots; a bag adds its slots
  r.backpack = p.bags.length === BACKPACK && p.bagSlots.every((b) => !b);
  addItem(p, makeBag(5)); equipBag(p, p.bags.findIndex((x) => x && x.kind === 'bag')); r.bagEquipped = p.bags.length === BACKPACK + 5;
  // the town chest opens the shared bank and items go in and out
  const chest = window.__game.Game.objects.find((o) => o.t === 'bank'); r.townChest = !!chest;
  addItem(p, makeMat('ore1', 3)); UI.openBank(); r.win_bank = !!UI.wins.bank;
  const i = p.bags.findIndex((x) => x && x.kind === 'mat'); bankDeposit(p, i); r.bankRoundTrip = Bank.load().some((x) => x && x.mid === 'ore1') && bankWithdraw(p, Bank.load().findIndex((x) => x && x.mid === 'ore1')) && countMat(p, 'ore1') === 3;
  // a second tab is bought for gold, once: 30 more slots, and deposits go to the tab being looked at
  const m0 = (p.money = 40000); r.bankTabOffer = !!document.querySelector('#bank-buy') && Bank.tabs() === 1 && Bank.load().length === 30;
  document.querySelector('#bank-buy').click(); document.querySelector('#cf-y').click();
  r.bankTabBought = Bank.tabs() === 2 && Bank.load().length === 60 && p.money === m0 - 30000 && document.querySelectorAll('#w-bank [data-btab]').length === 2 && UI.bankTab === 1;
  bankDeposit(p, p.bags.findIndex((x) => x && x.kind === 'mat')); r.bankTabDeposit = Bank.load().findIndex((x) => x && x.mid === 'ore1') === 30;
  p.money = 10; r.bankTabPoor = !bankBuyTab(p) && Bank.tabs() === 2;
  bankWithdraw(p, 30);
  // gold goes in and comes out, for another character to take: an amount, or all of it
  p.money = 25000; document.querySelector('#bank-amt').value = '1.5'; document.querySelector('#bank-put').click();
  r.bankGoldIn = p.money === 10000 && Bank.gold() === 15000 && Bank.tabs() === 2;
  document.querySelector('#bank-take').click(); r.bankGoldOut = p.money === 25000 && Bank.gold() === 0;
  bankMoveGold(p, 1e9); r.bankGoldAll = p.money === 0 && Bank.gold() === 25000 && !bankMoveGold(p, 5); bankMoveGold(p, -1e9);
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
  // two rings: the first fills one finger, the second the other, a third replaces the weaker
  p.equip.ring = p.equip.ring2 = null;
  const ring = (ilvl) => { const it = genEquip({ ilvl, q: 2, cls: p.cls, slot: 'ring', req: 1 }); it.stats.sta = (it.stats.sta || 0) + 2; p.bags[p.bags.indexOf(null)] = it; equipItem(p, p.bags.indexOf(it)); return it; };
  const r1 = ring(6), sta1 = p.st.sta, r2 = ring(3), r3 = ring(9);
  r.twoRings = p.equip.ring === r1 && p.equip.ring2 === r3 && p.bags.includes(r2) && p.st.sta > sta1;
  UI.openWin('char'); r.ringSlots = document.querySelectorAll('#w-char [data-eq^="ring"] img').length === 2;
  unequipItem(p, 'ring2'); r.ringOff = !p.equip.ring2 && p.bags.includes(r3);
  UI.closeAll();
  // map events. A swarm rushes in frail, and its last kill pays a bonus; a goblin runs when hit,
  // drops a rare piece or better when caught, and is gone when its time is up
  const G = window.__game.Game; G.paused = false; G.transition = null; G.enterScreen('sm1', 300);
  const step = (sec) => { for (let i = 0; i < sec * 30; i++) { p.hp = p.st.maxHp; G.update(1 / 30); } };
  G.units = G.units.filter((u) => u.kind !== 'mob');
  r.swarmStart = startSwarm(); const pack = G.swarm.left; step(5);
  const sw = G.units.filter((u) => u.swarm);
  r.swarmPack = sw.length === pack && pack >= 5 && sw.every((u) => u.state === 'chase' && u.st.maxHp < mobStats(u.tpl, u.level).maxHp * 0.5);
  const lv0 = p.level, xp0 = p.xp; for (const u of sw) killUnit(u, p);
  r.swarmCleared = G.swarm === null && (p.level > lv0 || p.xp > xp0);
  G.drops = []; p.x = 200;
  const gb = maybeGoblin(G.screen, true); gb.x = 420; r.goblin = gb.state === 'idle' && eventScreen(G.screen) && !eventScreen(SCREENS.sm2);
  step(1); r.goblinCalm = gb.state === 'idle'; aggroMob(gb, p); step(1.5);
  r.goblinRuns = gb.x > 500 && G.units.includes(gb); killUnit(gb, p);
  r.goblinLoot = G.drops.some((d) => d.item && d.item.kind === 'equip' && d.item.q >= 3) && G.drops.some((d) => d.money > 0);
  const gb2 = maybeGoblin(G.screen, true); aggroMob(gb2, p); step(0.2); gb2.used.run.left = 0.01; step(0.2);
  r.goblinEscapes = !G.units.includes(gb2);
  G.drops = [];
  // auto-target keeps to the player's footing: a calm creature on a ledge above is passed over,
  // even when it is the nearest, and taken only once it has joined the fight
  {
    for (const u of G.units) if (u.kind === 'mob') u.gone = true;
    step(0.05);
    const id = G.screen.spawns.find(([k]) => !MOBS[k].rank)[0];
    p.x = 400; p.y = GROUND; p.gy = GROUND; p.vy = 0; p.air = false; p.facing = 1; p.target = null;
    const up = makeMob(id, p.level, 440, null), flat = makeMob(id, p.level, 640, null);
    up.y = up.gy = GROUND - PLAT_STEP; flat.y = flat.gy = GROUND;
    G.units.push(up, flat);
    r.targetSameFloor = !sameLevel(p, up) && autoTarget(p, 460) === flat;
    flat.alive = false;
    r.targetSkipsLedge = autoTarget(p, 460) === null;
    up.state = 'chase';
    r.targetLedgeFighter = autoTarget(p, 460) === up;
    flat.alive = true; flat.x = 900;
    r.cycleSameFloorFirst = (cycleTarget(p), p.target === flat);
    up.gone = flat.gone = true; p.target = null;
  }
  // an auto-attack's swing starts ahead of the blow and takes its time: the wind-up is under way when the damage lands
  {
    const id = G.screen.spawns.find(([k]) => !MOBS[k].rank)[0], m = makeMob(id, p.level, p.x + 40, null);
    m.y = m.gy = GROUND; m.st.maxHp = m.hp = 1e6; m.st.hitMin = m.st.hitMax = 0; G.units.push(m);
    p.facing = 1; p.target = m; p.swing = 0.5; p.anim.atk = -1; startAttack(p);
    // the blow is the frame the swing timer starts over (a dodge still counts)
    let early = false, atHit = -1, frames = 0, sw = p.swing;
    for (let i = 0; i < 90; i++) { p.hp = p.st.maxHp; G.update(1 / 60); const blow = p.swing > sw; sw = p.swing; if (blow && atHit < 0) atHit = p.anim.atk; if (p.anim.atk >= 0) { frames++; if (atHit < 0) early = true; } }
    r.swingWindsUp = early && atHit > 0.2 && atHit < 0.55 && frames >= 20;
    p.autoAttack = false; p.target = null; m.gone = true;
  }
  // a stat elixir adds its stat for an hour of play, is saved with the character, and wears off
  {
    const i = Math.max(0, p.bags.findIndex((b) => !b)), held = p.bags[i], before = p.st.str;
    p.bags[i] = makeElixir('brawn', 3, 1); useItem(p, i); p.bags[i] = held;
    const up = p.st.str - before;
    G.save();
    const kept = !!p.ch.tonic && p.ch.tonic.eid === 'brawn' && p.ch.tonic.left > 3500;
    p.tonic.left = 0.001; G.update(1 / 60);
    r.statElixir = up >= ELIXIRS.brawn.amt(3) && kept && !p.tonic && p.st.str === before && RECIPES.filter((x) => x.make.elixir && ELIXIRS[x.make.elixir].stat).length === 5;
  }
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
