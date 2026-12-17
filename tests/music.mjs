// The recorded soundtrack in the browser: every theme's recording loads and decodes, the title plays
// from its recording, a zone's fight drums join in combat and leave after, a missing recording falls
// back to the synthesized band, and the level of a recording sits where the band's was.
// Run: node tests/music.mjs [--level]   (serves the repo on a local port)
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)('playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const errors = [];
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
const fail = (m) => { console.error('FAIL', m); process.exitCode = 1; };
const wait = (ms) => page.waitForTimeout(ms);

await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 90000 });
await page.mouse.click(5, 5);
await page.evaluate(() => SFX.unlock());
await page.waitForFunction(() => SFX.ctx && SFX.ctx.state === 'running', null, { timeout: 10000 });

// Check every cue in the decoded buffer, its routing, and the two independent faders.
await page.waitForFunction(() => !!SFX.combatBank, null, {timeout:30000});
const effects = await page.evaluate(() => {
  const {index, buffer, rate} = SFX.combatBank, samples = buffer.getChannelData(0);
  const silent = Object.entries(index).filter(([, [start,len]]) => {
    const a = Math.round(buffer.sampleRate*start/rate), b = Math.round(buffer.sampleRate*(start+len)/rate);
    return !samples.subarray(a,b).some(v => Math.abs(v) > .01);
  }).map(([id]) => id);
  const ids = CLASS_ORDER.flatMap(cls => CLASSES[cls].abilities.map(ab => ab.id));
  const missing = ids.filter(id => !index[id]);
  SFX.ability(ABIL.m_fire);
  SFX.play('hit'); SFX.play('crit'); SFX.play('block');
  SFX.setMusicLevel(.37); SFX.setVolume(.82);
  const kept = storedSettings();
  SFX.setMusicLevel(1); SFX.setVolume(1);
  return {silent,missing,total:Object.keys(index).length,skills:ids.length,played:Object.keys(SFX.combatBank.turns),
    mix:kept.musicLevel === .37 && kept.volume === .82};
});
if (effects.silent.length || effects.missing.length || !effects.mix ||
    !['m_fire','hit','crit','block'].every(key => effects.played.includes(key))) fail(JSON.stringify(effects));
console.log(effects.total+' combat cues, '+effects.skills+' skill releases',effects);

// the title theme, from its recording
await page.waitForFunction(() => SFX.session && SFX.session.file && SFX.session.name === 'title', null, { timeout: 30000 })
  .catch(() => fail('the title theme did not start from its recording'));

// every recording decodes, with a loop as long as it says and, where it has one, its fight layer
const names = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'music', 'index.json'), 'utf8'));
const tunes = await page.evaluate(() => Object.keys(TUNES));
for (const t of tunes) if (!names.includes(t)) fail(`no recording for the theme ${t}`);
for (const n of names) {
  const r = await page.evaluate(async (n) => {
    const d = await MusicFiles.load(n);
    const r = await MusicFiles.decode(SFX.ctx, d);
    return { dur: r.main.duration, loop: r.loop, fight: !!r.fight, fl: r.fightLoop, fdur: r.fight ? r.fight.duration : 0, ch: r.main.numberOfChannels };
  }, n).catch((e) => ({ err: String(e) }));
  if (r.err) { fail(`${n}: ${r.err}`); continue; }
  if (Math.abs(r.dur - r.loop) > 0.1 || r.ch !== 2) fail(`${n}: ${r.dur.toFixed(2)} s decoded for a ${r.loop.toFixed(2)} s loop, ${r.ch} channels`);
  if (r.fight && Math.abs(r.fdur - r.fl) > 0.1) fail(`${n}: fight layer ${r.fdur.toFixed(2)} s for ${r.fl.toFixed(2)} s`);
  if (n !== 'boss' && n !== 'title' && !n.startsWith('town_') && !r.fight) fail(`${n}: no fight layer`);
}
console.log(`${names.length} recordings decode`);

// a level meter on the output
await page.evaluate(() => {
  const a = SFX.ctx.createAnalyser(); a.fftSize = 2048; SFX.out.connect(a); window.__an = a;
  window.__rms = async (ms) => {
    const buf = new Float32Array(a.fftSize); let sum = 0, n = 0;
    const end = performance.now() + ms;
    while (performance.now() < end) { a.getFloatTimeDomainData(buf); for (const x of buf) sum += x * x; n += buf.length; await new Promise((r) => setTimeout(r, 40)); }
    return 20 * Math.log10(Math.sqrt(sum / n) + 1e-9);
  };
});

// into the game, and a fight in the first zone
await page.click('.races .pick[data-r="human"]');
await page.click('.classes .pick[data-c="warrior"]');
await page.fill('#c-name', 'Tuney');
await page.click('#c-ok');
await wait(500);
if (await page.$('.st-skip')) await page.click('.st-skip');
await page.click('#i-ok');
await wait(300);
const mood = await page.evaluate(() => sceneMood(window.__game.Game.screen));
await page.waitForFunction((m) => SFX.session && SFX.session.file && SFX.session.name === m, mood, { timeout: 30000 })
  .catch(() => fail(`the ${mood} theme did not start from its recording`));
await page.evaluate(() => { window.__inCombat = inCombat; window.inCombat = () => true; });
await wait(1500);
const fightOn = await page.evaluate(() => !SFX.session.fg || (SFX.session.fightOn && SFX.session.fg.gain.value > 0.5));
if (!fightOn) fail('the fight layer did not join the fight');
await page.evaluate(() => { window.inCombat = window.__inCombat; });
await wait(4000);
const fightOff = await page.evaluate(() => !SFX.session.fg || (!SFX.session.fightOn && SFX.session.fg.gain.value < 0.1));
if (!fightOff) fail('the fight layer stayed after the fight');

// a place without a recording falls back to the band
await page.evaluate(() => { MusicFiles.st.meadow = 'missing'; MusicFiles.st[SFX.session.name] = 'missing'; SFX.endSession(); });
await wait(1500);
if (!(await page.evaluate(() => SFX.session && !SFX.session.file))) fail('no synthesized stand-in for a missing recording');

if (process.argv.includes('--level')) {
  // the band against the recording of the same place, both through the whole chain
  await page.evaluate(() => SFX.setSfx(false));
  await wait(3000);
  const band = await page.evaluate(() => window.__rms(12000));
  await page.evaluate(() => { delete MusicFiles.st[SFX.session.name]; delete MusicFiles.st.meadow; });
  await page.waitForFunction(() => SFX.session && SFX.session.file, null, { timeout: 30000 });
  await wait(3500);
  const rec = await page.evaluate(() => window.__rms(12000));
  console.log(`level: band ${band.toFixed(1)} dB, recording ${rec.toFixed(1)} dB (${(rec - band).toFixed(1)} dB)`);
}

const real = errors.filter((e) => !/favicon/.test(e));
if (real.length) fail('console errors:\n' + real.join('\n'));
await browser.close(); server.close();
if (!process.exitCode) console.log('music ok');
