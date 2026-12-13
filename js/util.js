'use strict';
// Shared helpers. Every script in this game is a classic <script>, so top-level
// declarations are shared across files (no build step, works from file://).

const VW = 960, VH = 540, GROUND = 452;
// The stage's height while playing: VH, or less on screens wider than 16:9,
// where the top of the sky is trimmed so the game fills the width (Render.resize).
let STAGE_H = VH;
// The current screen's width: VW, or wider for towns (the camera follows the player).
let WORLD_W = VW;
const US = 1.3; // unit scale: how big characters and creatures are drawn
// True inside the Android app (android/), which tags the WebView's user agent.
const IS_APP = typeof navigator !== 'undefined' && /EmbervaleApp/.test(navigator.userAgent || '');

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const chance = (p) => Math.random() < p;
const sign = (v) => (v < 0 ? -1 : 1);

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic random source: makeRng('seed') or makeRng(1234).
function makeRng(seed) {
  const r = mulberry32(typeof seed === 'string' ? hashStr(seed) : seed >>> 0);
  return {
    f: r,
    r: (a, b) => a + r() * (b - a),
    i: (a, b) => Math.floor(a + r() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    chance: (p) => r() < p,
    shuffle: (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; },
  };
}

let _uid = 1;
function uid() { return (Date.now().toString(36) + '-' + (_uid++).toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36)); }

// ---------- colour ----------
function hexToRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}
// amt in -1..1: negative darkens toward black, positive lightens toward white
function shade(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  if (amt < 0) return rgbToHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
  return rgbToHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt);
}
function mixColor(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
function hslHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(255 * f(0), 255 * f(8), 255 * f(4));
}

// ---------- money: stored in copper ----------
function fmtMoney(c) {
  c = Math.max(0, Math.floor(c));
  const g = Math.floor(c / 10000), s = Math.floor((c % 10000) / 100), cc = c % 100;
  const parts = [];
  if (g) parts.push(g + 'g');
  if (s || g) parts.push(s + 's');
  parts.push(cc + 'c');
  return parts.join(' ');
}
function fmtMoneyHTML(c) {
  c = Math.max(0, Math.floor(c));
  const g = Math.floor(c / 10000), s = Math.floor((c % 10000) / 100), cc = c % 100;
  let h = '';
  if (g) h += `<span class="m-g">${g}</span> `;
  if (s || g) h += `<span class="m-s">${s}</span> `;
  h += `<span class="m-c">${cc}</span>`;
  return h;
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// ---------- storage that never throws ----------
const Store = {
  get(key, fallback) {
    try {
      const v = window.localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  },
  set(key, val) {
    try { window.localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  },
  del(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* ignore */ }
  },
  // the stored text itself (null when missing or unreadable), and text written as it is
  raw(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  },
  setRaw(key, s) {
    try { window.localStorage.setItem(key, s); return true; } catch (e) { return false; }
  },
};

// ---------- comfort settings ----------
// The comfort switches in the Settings section (game menu and hero screen): screen shake, reduce
// motion (which also tones the shake down to 40%), vibration and large touch controls. They are
// kept in 'embervale.settings' beside the sound settings (SFX keeps its own keys there). A device
// set to reduce motion starts with Reduce motion on; the switch overrides it either way.
const SETTINGS_KEY = 'embervale.settings';
const COMFORT = { shake: true, calm: false, haptics: true, bigCtl: false, lessFx: false };
// what is kept under the key (an object, whatever was stored)
function storedSettings() { const v = Store.get(SETTINGS_KEY, null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function loadSettings() {
  const s = Object.assign({}, COMFORT), kept = storedSettings();
  try { if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) s.calm = true; } catch (e) { /* ignore */ }
  for (const k in COMFORT) if (typeof kept[k] === 'boolean') s[k] = kept[k];
  return s;
}
const Settings = loadSettings();
function saveSettings() {
  const all = storedSettings();
  for (const k in COMFORT) all[k] = Settings[k];
  return Store.set(SETTINGS_KEY, all);
}
// How much of the screen's shake and kick to show: none with Screen shake off, 40% under Reduce motion.
function shakeK() { return !Settings.shake ? 0 : Settings.calm ? 0.4 : 1; }
// Large Controls on a touch screen: the skill wheel and the touch buttons grow until an ability button
// is about 50 device pixels across (0.95 / s, s the stage's scale), by a tenth at least and a fifth at most.
function ctlScale(s, on) { return on ? clamp(0.95 / s, 1.1, 1.2) : 1; }

// ---------- haptics ----------
// A short touch under the thumb, kept for what matters: a press of the wheel or a touch button (tap), a
// press refused (reject), a quest handed in, a level or a boss down (confirm), and a heavy blow or a stun
// on the hero (heavy); never auto swings or ticks. Each kind plays at most once per HAPTIC_GAP ms. The
// Android app plays the view's own haptic constants (EmbervaleNative, no vibrate permission needed); a
// browser that can vibrate gives a short pulse for all but the tap. Vibration in the settings turns it off.
const HAPTIC_GAP = { tap: 80, reject: 250, confirm: 400, heavy: 400 }, _hapT = {};
function haptic(kind) {
  if (!Settings.haptics || !HAPTIC_GAP[kind]) return false;
  const now = Date.now();
  if (now - (_hapT[kind] || 0) < HAPTIC_GAP[kind]) return false;
  _hapT[kind] = now;
  try {
    const N = typeof window !== 'undefined' && window.EmbervaleNative;
    if (N && N.haptic) { N.haptic(kind); return true; }
    if (kind !== 'tap' && typeof navigator !== 'undefined' && navigator.vibrate) { navigator.vibrate(kind === 'heavy' ? 25 : 12); return true; }
  } catch (e) { /* ignore */ }
  return false;
}
// [1, 2, ..., n]
function range1(n) { return Array.from({ length: n }, (_, i) => i + 1); }

// Art that travels in packs on the single-page web build (tools/build.mjs --artifact names the
// packed paths in ART_PACKED and the pack files in ART_PACKS): a packed image waits for its pack,
// every other image loads from its own file.
// data: an image's own data URL where the page carries it (the icons, the spell-effect pack).
//   Every painting asked for here goes into a queue (ART_Q) before its file is asked for: at most
// ART_Q.max files load at once, and the ones the loading screen wants (ART_Q.want gives their rank on its
// list, js/preload.js) or that are asked for once the world is up go ahead of the whole world's art that
// Render.init asks for at boot (ART_Q.bulk). So the first screen's paintings never wait behind a thousand others, and the
// rest stream in behind them. While the loading screen is up (ART_Q.keep), each image is also kept by
// its path (ART_IMG) so it can be decoded before it is first drawn; the list is let go at the hand-over.
const ART_DATA = {}, ART_WAIT = [], ART_IMG = {};
const ART_Q = { hot: [], cold: [], busy: 0, max: 8, bulk: false, keep: false, want: null };
function artSrc(im, path, data) {
  if (ART_Q.keep) ART_IMG[path] = im;
  if (data) artQueue(im, data, path);
  else if (typeof ART_PACKED === 'undefined' || !ART_PACKED[path]) artQueue(im, path, path);
  else if (ART_DATA[path]) artQueue(im, ART_DATA[path], path);
  else ART_WAIT.push([im, path]);
}
function artQueue(im, src, path) {
  if (src.startsWith('data:')) { im.src = src; return; } // already in the page: nothing to fetch
  const rank = ART_Q.want ? ART_Q.want(path) : 0; // the loading screen's order (0: not on its list)
  if (ART_Q.bulk && !rank) ART_Q.cold.push([im, src, 0]);
  else artHot([im, src, rank]);
  artPump();
}
// Into the hot line by rank: what the loading screen needs first goes first; anything asked for
// outside its list (a screen entered, a set of armour put on) goes ahead of all of it.
function artHot(job) {
  const H = ART_Q.hot;
  let i = H.length;
  while (i > 0 && H[i - 1][2] > job[2]) i--;
  H.splice(i, 0, job);
}
function artPump() {
  const Q = ART_Q;
  while (Q.busy < Q.max && (Q.hot.length || Q.cold.length)) {
    const [im, src] = Q.hot.length ? Q.hot.shift() : Q.cold.shift();
    Q.busy++;
    const done = () => { im.removeEventListener('load', done); im.removeEventListener('error', done); Q.busy--; artPump(); };
    im.addEventListener('load', done); im.addEventListener('error', done);
    im.src = src;
  }
}
// Moves the queued images of these paths to the front (the loading screen's list, once it is known).
function artHurry(want) {
  const Q = ART_Q, keep = [];
  for (const j of Q.cold) { const r = want(j[1]); if (r) { j[2] = r; artHot(j); } else keep.push(j); }
  Q.cold = keep;
}
// The JSON packs beside the single-page build (the art packs and the spell-effect pack), fetched with
// their bytes counted for the loading screen's bar (ART_LOAD: total from the build's own sizes, got so
// far, files done or failed). A pack that fails is counted as done: the game carries on without it.
const ART_LOAD = { total: 0, got: 0, files: 0, done: 0 };
function artFetchJSON(url, bytes) {
  const L = ART_LOAD;
  L.files++; L.total += bytes || 0;
  let got = 0;
  const end = (d) => { L.done++; if (bytes) L.got += Math.max(0, bytes - got); return d; };
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error(url + ' ' + r.status);
    if (!r.body || !r.body.getReader || typeof TextDecoder === 'undefined') return r.json();
    const rd = r.body.getReader(), parts = [];
    const pump = () => rd.read().then(({ done, value }) => {
      if (done) return;
      parts.push(value); got += value.length; L.got += value.length;
      return pump();
    });
    return pump().then(() => {
      const all = new Uint8Array(got);
      let at = 0;
      for (const p of parts) { all.set(p, at); at += p.length; }
      return JSON.parse(new TextDecoder().decode(all));
    });
  }).then(end, (e) => { end(); throw e; });
}
(function loadArtPacks() {
  if (typeof ART_PACKS === 'undefined' || typeof fetch === 'undefined') return;
  ART_PACKS.forEach((url, i) => artFetchJSON(url, typeof ART_PACK_BYTES !== 'undefined' ? ART_PACK_BYTES[i] : 0).then((d) => {
    Object.assign(ART_DATA, d);
    for (let i = ART_WAIT.length - 1; i >= 0; i--) { const [im, p] = ART_WAIT[i]; if (d[p]) { artQueue(im, d[p], p); ART_WAIT.splice(i, 1); } }
  }).catch(() => {}));
})();
