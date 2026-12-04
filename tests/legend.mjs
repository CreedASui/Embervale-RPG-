// Browser test for the legend systems: the Chronicle, renown and the Quartermaster, sockets and
// sets, a Rift run with its modifiers, the Heroic Citadel, a rare creature, Voidmaw and a trial.
// Run: node tests/legend.mjs [outdir]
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
await wait(500);
await page.click('.races .pick[data-r="orc"]');
await page.click('.classes .pick[data-c="warrior"]');
await page.fill('#c-name', 'Legend');
await page.click('#c-ok');
await wait(500);
if (await page.$('.st-skip')) await page.click('.st-skip'); // past the opening story
await page.click('#i-ok');
await wait(300);

// a hero at the cap, in epics
await page.evaluate(() => {
  const G = window.__game.Game, p = G.player;
  p.level = 30; p.money = 5000000;
  for (const s of EQUIP_SLOTS) p.equip[s] = genEquip({ ilvl: 30, q: 4, cls: p.cls, slot: s === 'ring2' ? 'ring' : s, req: 30, sockets: 1 });
  p.bagSlots = [makeBag(10), makeBag(10), makeBag(10), makeBag(10)];
  while (p.bags.length < 46) p.bags.push(null);
  recalcPlayer(p); p.hp = p.st.maxHp;
  for (const z of REP_ZONES) p.rep[z] = 0;
  UI.dirty();
});

// ---- renown: quests and kills raise it; the Quartermaster sells by standing
R.repStart = await page.evaluate(() => repRank(window.__game.Game.player.rep.scorchfield) === 0);
await page.evaluate(() => { const p = window.__game.Game.player; gainRep(p, 'scorchfield', REP_RANKS[2].at + 50, 'test'); });
R.repFriend = await page.evaluate(() => repRank(window.__game.Game.player.rep.scorchfield) === 2);
await page.evaluate(() => { const G = window.__game.Game; G.player.x = NPCS.qm_sf1.x; G.interact(); });
await wait(300);
R.qmOption = await page.evaluate(() => !!document.querySelector('.qopt[data-qm]'));
await page.evaluate(() => document.querySelector('.qopt[data-qm]').click());
await wait(300);
await shot('L01-quartermaster');
R.qmRows = await page.evaluate(() => document.querySelectorAll('#w-qm .v-row').length);
R.qmLocked = await page.evaluate(() => document.querySelectorAll('#w-qm .v-row.locked').length);
// buy a gem (rank 1) and try the locked standard (rank 3)
await page.evaluate(() => document.querySelector('#w-qm .v-row[data-qb="0"]').click());
R.boughtGem = await page.evaluate(() => window.__game.Game.player.bags.some((b) => b && b.kind === 'gem'));
await page.evaluate(() => { const p = window.__game.Game.player; gainRep(p, 'scorchfield', REP_RANKS[4].at); });
await wait(200);
await page.evaluate(() => { const rows = [...document.querySelectorAll('#w-qm .v-row')]; for (const r of rows) r.click(); });
await wait(200);
R.boughtStd = await page.evaluate(() => cosmeticOwned('std_scorchfield') && window.__game.Game.player.ch.std === 'std_scorchfield');
R.boughtSetting = await page.evaluate(() => window.__game.Game.player.bags.some((b) => b && b.kind === 'setting'));
R.signetOnce = await page.evaluate(() => { const p = window.__game.Game.player; const n = () => p.bags.filter((b) => b && /^Signet of/.test(b.name)).length; const a = n(); document.querySelectorAll('#w-qm .v-row').forEach((r) => r.click()); return a === 1 && n() === 1; });
await page.evaluate(() => { UI.closeAll(); });

// ---- sockets: a gem goes into worn gear and adds its stat; it comes out again
R.socket = await page.evaluate(() => {
  const p = window.__game.Game.player, i = p.bags.findIndex((b) => b && b.kind === 'gem'), g = p.bags[i], before = p.st[g.stat];
  useItem(p, i);
  const row = document.querySelector('#w-socket .v-row');
  if (!row) return 'no picker';
  row.click();
  const after = p.st[g.stat];
  return after > before ? true : `stat ${before} -> ${after}`;
});
await page.evaluate(() => UI.openWin('char'));
await wait(250);
await page.hover('#w-char .slot[data-eq="head"]');
await wait(250);
await shot('L02-socketed-gear');
R.unsocket = await page.evaluate(() => {
  const p = window.__game.Game.player, s = EQUIP_SLOTS.find((k) => p.equip[k] && (p.equip[k].sockets || []).some(Boolean));
  const n = p.bags.filter((b) => b && b.kind === 'gem').reduce((a, b) => a + b.count, 0);
  unsocket(p, { where: 'eq', key: s });
  return p.bags.filter((b) => b && b.kind === 'gem').reduce((a, b) => a + b.count, 0) === n + 1 && !p.equip[s].sockets.some(Boolean);
});
R.setting = await page.evaluate(() => {
  const p = window.__game.Game.player;
  const it = genEquip({ ilvl: 20, q: 2, cls: p.cls, slot: 'hands', sockets: 0 }); addItem(p, it);
  const i = p.bags.findIndex((b) => b && b.kind === 'setting');
  const t = socketTargets(p, true).find((x) => x.it === it);
  return !!t && applySetting(p, i, t) && it.sockets.length === 1;
});
await page.evaluate(() => UI.closeAll());

// ---- the Riftwarden and the class regalia
await go('sr0', 300);
await shot('L03-rift-terrace');
await page.evaluate(() => { const G = window.__game.Game; G.player.shards = 600; G.player.x = NPCS.riftwarden.x; G.interact(); });
await wait(300);
await page.evaluate(() => document.querySelector('.qopt[data-qm]').click());
await wait(300);
await shot('L04-riftwarden');
await page.evaluate(() => { for (let i = 0; i < 5; i++) document.querySelector(`#w-qm .v-row[data-qb="${i}"]`).click(); });
R.setPieces = await page.evaluate(() => window.__game.Game.player.bags.filter((b) => b && b.set).length);
R.setBonus = await page.evaluate(() => {
  const p = window.__game.Game.player, hp0 = p.st.maxHp;
  const equipSet = (n) => { let k = 0; for (let i = 0; i < p.bags.length && k < n; i++) if (p.bags[i] && p.bags[i].set) { equipItem(p, i); k++; } };
  equipSet(2); const two = setCounts(p).warrior === 2 && p.T.hp >= 0.06 && p.T.str >= 0.06;
  equipSet(2); const four = setCounts(p).warrior === 4 && p.T.dmg_w_blow >= 0.2;
  return two && four ? true : JSON.stringify({ two, four, T: p.T, hp0, hp: p.st.maxHp });
});
await page.evaluate(() => { UI.closeAll(); UI.openWin('char'); });
await wait(250);
await page.hover('#w-char .slot[data-eq="chest"]');
await wait(250);
await shot('L05-set-tooltip');
await page.evaluate(() => UI.closeAll());

// ---- the Rift: pick a tier, clear three rooms and the echo, open the cache
await page.evaluate(() => { const G = window.__game.Game; G.player.riftTier = 4; G.player.x = 560; G.interact(); });
await wait(300);
await shot('L06-rift-picker');
R.riftPicker = await page.evaluate(() => !!document.querySelector('#w-rift #rf-go') && UI.riftTier === 5);
await page.evaluate(() => document.querySelector('#rf-go').click());
await wait(900);
R.riftRoom1 = await page.evaluate(() => { const G = window.__game.Game; return G.screen.id === 'rift1' && !!G.rift && G.units.filter((u) => u.kind === 'mob').length >= 5; });
R.riftScaled = await page.evaluate(() => { const G = window.__game.Game, m = G.units.find((u) => u.kind === 'mob'); return m.level === 30 && m.st.maxHp > mobStats(m.tpl, 30).maxHp * 1.4; });
// force the two hazard modifiers so both are seen
await page.evaluate(() => { const G = window.__game.Game; G.rift.mods = ['molten', 'volatile']; G.rift.moltenT = 0.2; G.player.x = 200; });
await wait(1700);
await shot('L07-rift-room');
R.molten = await page.evaluate(() => (window.__game.Game.hazards || []).some((h) => h.fire));
R.sealed = await page.evaluate(() => { const G = window.__game.Game, p = G.player; p.x = WORLD_W - 2; return new Promise((r) => setTimeout(() => r(G.screen.id === 'rift1' && !G.transition), 300)); });
R.moltenHurts = await page.evaluate(() => { const G = window.__game.Game, p = G.player, h = G.hazards.find((x) => x.fire); if (!h) return 'no fire'; p.x = h.x; p.hp = p.st.maxHp; return new Promise((r) => setTimeout(() => r(p.hp < p.st.maxHp), 1500)); });
R.volatile = await page.evaluate(() => { const G = window.__game.Game, p = G.player, m = G.units.find((u) => u.kind === 'mob' && u.alive); killUnit(m, p); return (G.hazards || []).some((h) => h.burst); });
await wait(300);
await shot('L08-rift-hazards');
const clearRoom = () => page.evaluate(() => { const G = window.__game.Game, p = G.player; G.rift.mods = []; G.hazards = []; for (const m of G.units.filter((u) => u.kind === 'mob' && u.alive)) killUnit(m, p); p.hp = p.st.maxHp; });
for (let room = 1; room <= 3; room++) {
  await clearRoom();
  await wait(200);
  await page.evaluate(() => { window.__game.Game.player.x = WORLD_W - 2; });
  await wait(900);
}
R.riftBossRoom = await page.evaluate(() => { const G = window.__game.Game; const b = G.units.find((u) => u.kind === 'mob' && u.rank === 'boss'); return G.screen.id === 'rift4' && !!b && b.echo && /^Echo of /.test(b.name); });
await wait(400);
await shot('L09-rift-echo');
await clearRoom();
await wait(900);
R.cache = await page.evaluate(() => !!window.__game.Game.objects.find((o) => o.t === 'cache'));
await shot('L10-rift-cache');
R.cacheLoot = await page.evaluate(() => {
  const G = window.__game.Game, p = G.player, o = G.objects.find((x) => x.t === 'cache'), sh = p.shards;
  p.x = o.x; G.interact();
  return p.shards > sh && p.riftTier === 5 && G.drops.length >= 3 && !!G.objects.find((x) => x.t === 'door' && x.to === 'sr0') && Chron.get().riftBest === 5;
});
await wait(1200);
await shot('L11-rift-cleared');
await page.evaluate(() => { const G = window.__game.Game; G.player.x = 140; G.interact(); });
await wait(900);
R.riftLeft = await page.evaluate(() => { const G = window.__game.Game; return G.screen.id === 'sr0' && !G.rift; });

// ---- a rare creature
await go('bv7', 120);
R.rare = await page.evaluate(() => !!window.__game.Game.units.find((u) => u.tpl && u.tpl.rare));
await page.evaluate(() => { const G = window.__game.Game, m = G.units.find((u) => u.tpl && u.tpl.rare); G.player.x = m.x - 150; });
await wait(900);
await shot('L12-rare');
R.rareKill = await page.evaluate(() => { const G = window.__game.Game, p = G.player, m = G.units.find((u) => u.tpl && u.tpl.rare), n = G.drops.length; killUnit(m, p); return G.drops.length >= n + 2 && Chron.get().kills.rare_strawjack === 1; });
R.rareGone = await page.evaluate(() => { const G = window.__game.Game; return maybeRare(G.screen) === null; });

// ---- the world boss
await go('sr8', 800);
await shot('L13-crater-door');
await go('sr8c', 120);
await wait(600);
R.voidmaw = await page.evaluate(() => { const G = window.__game.Game, m = G.units.find((u) => u.tpl && u.tpl.world); return !!m && MobSprites.has('voidmaw') && !!(MobSprites.anim.voidmaw || {}).attack; });
await page.evaluate(() => { const G = window.__game.Game; G.player.x = 430; });
await wait(1200);
await shot('L14-voidmaw');
R.voidmawKill = await page.evaluate(() => { const G = window.__game.Game, p = G.player, m = G.units.find((u) => u.tpl && u.tpl.world), sh = p.shards; p.hp = p.st.maxHp; killUnit(m, p); return p.shards === sh + 30 && G.screenState.sr8c.dead[m.spawnIdx] > G.t + 600; });

// ---- a trial: climb, touch the trophy
await go('gw7', 880);
await shot('L15-trial-arch');
await go('tr1', 100);
R.trial = await page.evaluate(() => { const G = window.__game.Game; return !!G.trial && G.plats.length === 6 && !!G.objects.find((o) => o.t === 'trophy'); });
await wait(300);
await shot('L16-trial');
// really jump the first two steps, then stand on the top ledge
await page.keyboard.down('d'); await wait(350); await page.keyboard.press(' '); await wait(900); await page.keyboard.up('d');
R.trialJump = await page.evaluate(() => { const p = window.__game.Game.player; return footY(p) < GROUND || p.air; });
await page.evaluate(() => { const G = window.__game.Game, p = G.player, o = G.objects.find((x) => x.t === 'trophy'); p.x = o.x - 60; p.y = o.y; p.gy = o.y; p.air = false; p.vy = 0; });
await wait(400);
await shot('L17-trial-top');
await page.keyboard.down('d'); await wait(700); await page.keyboard.up('d');
await wait(300);
R.trialDone = await page.evaluate(() => { const G = window.__game.Game; return G.trial.done && Chron.get().best.tr1 > 0 && G.player.ch.trials.tr1 === 1; });
await shot('L18-trial-done');

// ---- the Heroic Citadel
await go('fs5', 100);
R.heroicChoice = await page.evaluate(() => { const G = window.__game.Game, p = G.player, d = G.objects.find((o) => o.heroic); p.done.add(d.needs); p.x = d.x; G.interact(); const b = [...document.querySelectorAll('.modal .btn')].find((x) => x.textContent === 'Heroic'); if (!b) return false; b.click(); return true; });
await wait(900);
R.heroic = await page.evaluate(() => { const G = window.__game.Game, m = G.units.find((u) => u.kind === 'mob'); return G.screen.id === 'oc1h' && m.st.maxHp > mobStats(m.tpl, m.level).maxHp * 1.8; });
await shot('L19-heroic');
R.heroicShards = await page.evaluate(() => { const G = window.__game.Game, p = G.player, sh = p.shards, m = G.units.find((u) => u.kind === 'mob' && u.rank === 'elite'); killUnit(m, p); return p.shards === sh + HEROIC.shardsElite; });

// ---- the Chronicle: deeds are recorded, every tab draws, a title and an aura are worn
await page.evaluate(() => { const p = window.__game.Game.player; Chron.dirty = true; chronCheck(p); });
await wait(300);
await shot('L20-deed-toasts');
R.deeds = await page.evaluate(() => { const C = Chron.get(); return ['rift1', 'rift5', 'rare_strawjack', 'voidmaw', 'set2', 'level30', 'epic', 'rep_scorchfield'].filter((k) => !C.ach[k]); });
await go('sr1', 400);
await page.keyboard.press('y');
await wait(400);
await shot('L21-chronicle-deeds');
R.chronOpen = await page.evaluate(() => !!document.querySelector('#w-chron .ch-ach'));
for (const [tab, name] of [['beasts', 'L22-chronicle-bestiary'], ['renown', 'L23-chronicle-renown'], ['rewards', 'L24-chronicle-rewards']]) {
  await page.evaluate((t) => document.querySelector(`#w-chron .tab[data-ct="${t}"]`).click(), tab);
  await wait(400);
  await shot(name);
}
R.rewards = await page.evaluate(() => {
  const p = window.__game.Game.player;
  const t = document.querySelector('#w-chron [data-ti]:not([data-ti=""])'); if (!t) return 'no title';
  t.click();
  const a = document.querySelector('#w-chron [data-au]:not(.locked)'); if (!a) return 'no aura';
  a.click();
  return !!heroTitle(p.ch) && !!heroAura(p.ch) && heroFullName(p.ch) !== p.name;
});
await page.evaluate(() => UI.closeAll());
await wait(600);
await shot('L25-aura-and-standard');
R.saved = await page.evaluate(() => { const G = window.__game.Game; G.save(); const ch = loadCharacters().find((c) => c.id === G.player.ch.id); return ch.shards === G.player.shards && ch.riftTier === 5 && !!ch.title && Store.get('embervale.chronicle', null).riftBest === 5 && Store.get('embervale.chronicle', null).rep.scorchfield === G.player.rep.scorchfield && G.player.rep.scorchfield > 0; });
// the title shows in the hero list
await page.evaluate(() => { window.__game.Game.quit(); UI.showTitle(); });
await wait(500);
await shot('L26-title-list');
R.titleShown = await page.evaluate(() => /Legend[ ,]/.test((document.querySelector('.cr-name') || {}).textContent || ''));

await browser.close();
server.close();
console.log(R);
const bad = Object.entries(R).filter(([, v]) => v !== true && !(Array.isArray(v) && !v.length) && typeof v !== 'number');
if (errors.length) { console.error('console errors:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
if (bad.length) { console.error('failed: ' + bad.map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ')); process.exit(1); }
console.log('legend ok, screenshots in ' + OUT);
