'use strict';
// Static backdrops per screen, generated from the screen's theme and a seed,
// and drawn once into an offscreen canvas when the screen is entered.

const THEMES = {
  meadow: { sky: ['#6fb4ea', '#cdeeff'], sun: '#fff6c8', far: '#8fbf86', mid: '#5f9a52', top: '#79c054', ground: '#5e9c40', dirt: '#8a6a42', tree: 'oak', leaf: ['#3f8a3a', '#4f9a40', '#5aa848'], clouds: 1 },
  savanna: { sky: ['#e98a4a', '#ffd9a0'], sun: '#fff0c0', far: '#c07a50', mid: '#a4613c', top: '#d8b45e', ground: '#c08848', dirt: '#93562e', tree: 'acacia', leaf: ['#7a8a30', '#8a9a3a'], clouds: 1 },
  forest: { sky: ['#4f6e7c', '#a6bfb6'], far: '#36584a', mid: '#264536', top: '#4c7a3a', ground: '#365c2c', dirt: '#4a3a26', tree: 'pine', leaf: ['#1e4a2e', '#24553a', '#2c5f3a'], fog: 'rgba(210,230,220,0.16)', clouds: 0 },
  graveyard: { sky: ['#1e2040', '#4c4c70'], moon: '#e8ecff', far: '#262a3c', mid: '#1e2230', top: '#3a4a3a', ground: '#2a3428', dirt: '#2e2620', tree: 'dead', leaf: ['#2a2a2a'], fog: 'rgba(160,170,200,0.14)', night: 1 },
  beach: { sky: ['#58b2ee', '#c8eeff'], sun: '#fffbe0', sea: '#2a8cc4', far: '#7ab0c8', top: '#efdba0', ground: '#e2c98a', dirt: '#c8a868', tree: 'palm', leaf: ['#3a8a3a', '#4a9a40'], clouds: 1 },
  swamp: { sky: ['#2e3c30', '#76866a'], far: '#3a4a36', mid: '#2a3a28', top: '#4a5a2c', ground: '#3a4426', dirt: '#2a2a1a', water: '#3e5034', tree: 'swamp', leaf: ['#3a5a2a', '#4a6a30'], fog: 'rgba(150,190,120,0.2)' },
  jungle: { sky: ['#3f8a8a', '#c8f0d0'], sun: '#fff8d0', far: '#2f6a4a', mid: '#1f5236', top: '#4a9a3a', ground: '#2f6a2a', dirt: '#4a3420', tree: 'palm', leaf: ['#1e6a2e', '#2a7a34', '#38903a'], fog: 'rgba(200,240,210,0.14)', clouds: 1 },
  autumn: { sky: ['#e8a060', '#fce0b0'], sun: '#fff0c8', far: '#b0603a', mid: '#8a4a2a', top: '#c8843a', ground: '#8a5a2a', dirt: '#5a3a1e', tree: 'oak', leaf: ['#c8602a', '#d8842a', '#b8401a'], fog: 'rgba(255,220,170,0.12)', clouds: 1 },
  volcanic: { sky: ['#2a0c0a', '#a8401a'], far: '#2a1614', mid: '#1e1010', top: '#4a3632', ground: '#342826', dirt: '#241a18', tree: 'rock', lava: '#ff5a1a', embers: 1 },
  snow: { sky: ['#86acd6', '#e2f0ff'], sun: '#ffffff', far: '#d0deec', mid: '#a8bcd0', top: '#ffffff', ground: '#e8f0f8', dirt: '#b8c6d6', tree: 'snowpine', leaf: ['#2a4a3a', '#33584a'], snow: 1, clouds: 1 },
  sky: { sky: ['#3a2a7a', '#e8a0c8'], sun: '#fff0ff', far: '#6a5aa8', mid: '#4a4a8a', top: '#9ad0c0', ground: '#5a7a8a', dirt: '#3a3a5a', tree: 'rock', clouds: 1 },
  astral: { wall: '#0c1024', wall2: '#161c3a', top: '#2a3460', ground: '#10142a', dirt: '#080a18', inside: 1, bricks: 1 },
  cave: { wall: '#2a2622', wall2: '#3a342e', top: '#4a423a', ground: '#36302a', dirt: '#26201a', inside: 1 },
  crypt: { wall: '#23232c', wall2: '#33333e', top: '#4a4a56', ground: '#2c2c36', dirt: '#1c1c24', inside: 1, bricks: 1 },
  hold: { wall: '#3a2a1c', wall2: '#4a3626', top: '#5a4430', ground: '#3e2c1e', dirt: '#2a1c12', inside: 1, planks: 1 },
  temple: { wall: '#2a3a34', wall2: '#3a4a40', top: '#5a6a5a', ground: '#34443a', dirt: '#1e2a24', inside: 1, bricks: 1, waterline: 1 },
  citadel: { wall: '#141418', wall2: '#22222a', top: '#3a3440', ground: '#1e1c24', dirt: '#121016', inside: 1, bricks: 1, banners: 1 },
};
// Starscar Dunes (js/data/zone_starscar.js): golden sand under a high blue sky (the dune sea's painting is named for the theme)
THEMES.dunes = { sky: ['#5aa0d8', '#f8e0a8'], sun: '#fff4c8', far: '#d8a868', mid: '#c89050', top: '#e8c878', ground: '#d8b068', dirt: '#a87840', tree: 'rock', clouds: 1 };

function sceneTheme(sc) { return THEMES[sc.theme] || THEMES.meadow; }

// Painted backdrops, one per theme (assets/bg/*.webp, generated with SpriteCook).
// feet: the height in the image, as a fraction, where characters stand on its painted
// floor. That row is mapped to GROUND so feet always land on the floor.
// A theme without a loaded image falls back to the procedural scenery below.
const PAINTED_BG = {
  dunes: 0.89, crater: 0.87, arches: 0.9, halimar: 0.9, observatory: 0.885,  // Starscar Dunes
  meadow: 0.84, savanna: 0.85, forest: 0.92, forest_river: 0.9, graveyard: 0.84, beach: 0.86, swamp: 0.89, volcanic: 0.88,
  snow: 0.9, cave: 0.87, crypt: 0.87, hold: 0.88, temple: 0.84, citadel: 0.93, sky: 0.89, astral: 0.81,  // the side roads' own paintings (a screen picks one with bg:)
  orchard: 0.89, wallow: 0.89, barrows: 0.89, shoals: 0.9, rotwood: 0.9, glass: 0.9, tundra: 0.9, prism: 0.9,
  jungle: 0.885, zigg: 0.9, falls: 0.895, sunken: 0.89, // Thunderfern Basin: the trail, the causeway, the cascades and the Basin King's hall
  rift: 0.84, // the Rift Terrace, the echo's hall and the Star-Eater's Crater
  autumn: 0.88, sapgrove: 0.9, fells: 0.9, henge: 0.9, amberheart: 0.9, // Amberfall Wolds: the climb, the tapped grove, the fells, the stair and the Old Amber's heart
};
const BG_IMAGES = {};
// Towns have their own paintings with the buildings in them (assets/bg/town_<kind>.webp).
const PAINTED_TOWN = { abbey: 0.84, tents: 0.85, village: 0.92, port: 0.86, stilts: 0.89, forge: 0.88, lodge: 0.9, skyport: 0.87, canopy: 0.92 };
PAINTED_TOWN.lantern = 0.9; // Lanternfold, Amberfall Wolds
PAINTED_TOWN.oasis = 0.88;   // Mirrorwell, Starscar Dunes
const TOWN_IMAGES = {};

function loadPaintedBackdrops(onLoad) {
  if (typeof Image === 'undefined') return;
  for (const theme in PAINTED_BG) {
    const img = new Image();
    img.onload = () => { BG_IMAGES[theme] = img; onLoad(theme); };
    artSrc(img, 'assets/bg/' + theme + '.webp');
  }
  for (const kind in PAINTED_TOWN) {
    const img = new Image();
    img.onload = () => { TOWN_IMAGES[kind] = img; onLoad(kind); };
    artSrc(img, 'assets/bg/town_' + kind + '.webp');
  }
}

// The sky above (assets/bg/<name>_up.webp, outpainted from the backdrop itself with SpriteCook; see
// tools/backdrop_up.py): the same scene painted on upward, for the view that rises on a high ledge
// and looks over the backdrop's top edge. Every backdrop of a screen with a second tier of ledges
// has one; towns, lairs and fishing spots are flat and never rise that far. The image is as wide as
// its backdrop and drawn at the backdrop's own scale. Its lowest rows repaint the backdrop's first
// rows and end in a band whose alpha falls to nothing: they are laid over the backdrop (under the
// ledges and landmarks), so the two paintings cross-fade where they agree best. The number here is
// how many image rows lie over the backdrop, as tools/backdrop_up.py printed it for that painting.
const BG_UP = {
  dunes: 56, crater: 168, arches: 92, halimar: 200,  // Starscar Dunes
  meadow: 208, orchard: 96, forest: 56, graveyard: 56, barrows: 56, beach: 128, cave: 56, shoals: 156,
  savanna: 200, wallow: 160, swamp: 56, rotwood: 212, volcanic: 56, glass: 60, jungle: 156, zigg: 64,
  falls: 208, snow: 216, citadel: 128, tundra: 68, sky: 108, prism: 56,
  autumn: 80, sapgrove: 56, fells: 200, henge: 60,
};
// Only the current screen's is held (each is about 3 MB decoded): { key, img, ok }.
const BG_UP_NOW = { key: null, img: null, ok: false };
// A painting the loading screen fetched and decoded ahead (js/preload.js: the first screens' skies), taken
// by the first screen that wants it and let go with it like any other.
const BG_UP_PRE = {};
function backdropUpKey(sc) { const key = sc && !sc.town && (sc.bg || sc.theme); return key && BG_UP[key] ? key : null; }
// Asks for the screen's painting (dropping the last screen's); onLoad(key) when it is ready.
function loadBackdropUp(sc, onLoad) {
  const key = backdropUpKey(sc), N = BG_UP_NOW;
  if (N.key === key || typeof Image === 'undefined') return;
  N.key = key; N.img = null; N.ok = false;
  if (!key) return;
  const pre = BG_UP_PRE[key];
  delete BG_UP_PRE[key];
  const img = N.img = pre || new Image();
  if (pre && pre.complete && pre.naturalWidth) { N.ok = true; return; } // ready now: the screen is built with it
  img.onload = () => { if (N.img === img) { N.ok = true; onLoad(key); } };
  if (!pre) artSrc(img, 'assets/bg/' + key + '_up.webp');
}
// The screen's painting, if it is the one held and loaded: { img, vs, lap, rows }: vs is the scale
// drawPainted gives the backdrop above its floor (stage pixels per image row), lap the image rows
// over the backdrop and rows those above it.
function backdropUp(sc) {
  const key = backdropUpKey(sc), N = BG_UP_NOW, bg = key && BG_IMAGES[key];
  if (!bg || N.key !== key || !N.ok) return null;
  const lap = Math.min(BG_UP[key], N.img.naturalHeight - 1);
  return { img: N.img, vs: GROUND / (PAINTED_BG[key] * bg.naturalHeight), lap, rows: N.img.naturalHeight - lap };
}
// Lays the painting's lowest rows over the backdrop's first rows (drawPainted, before its tints).
function drawBackdropLap(ctx, sc) {
  const u = backdropUp(sc);
  if (u) ctx.drawImage(u.img, 0, u.rows, u.img.naturalWidth, u.lap, 0, 0, VW, u.lap * u.vs);
}
// The part above the backdrop at the canvas's scale, with the screen's own tints, or null while it
// is not there: { cv, h, pad, top }, h stage pixels tall, the lowest `pad` of them a sliver of the
// lap again so no gap can show where the two canvases meet; top is the colour beyond its upper
// edge, where the canvas can be read.
function buildBackdropUp(sc, k) {
  const u = typeof document !== 'undefined' && backdropUp(sc);
  if (!u) return null;
  const padRows = Math.min(4, u.lap), pad = padRows * u.vs, h = u.rows * u.vs + pad, cv = document.createElement('canvas');
  cv.width = Math.round(VW * k); cv.height = Math.max(1, Math.round(h * k));
  const ctx = cv.getContext('2d');
  ctx.scale(cv.width / VW, cv.height / h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(u.img, 0, 0, u.img.naturalWidth, u.rows + padRows, 0, 0, VW, h);
  if (sc.tint) { ctx.fillStyle = rgba(sc.tint, 0.32); ctx.fillRect(0, 0, VW, h); } // as drawPainted tints the backdrop
  if (sc.feat && sc.feat.includes('withered')) { ctx.fillStyle = 'rgba(80,40,90,0.22)'; ctx.fillRect(0, 0, VW, h); }
  const top = backdropTopColor(cv);
  if (top) { // its upper edge melts into one colour, for a view that ever rose past it
    const g = ctx.createLinearGradient(0, 0, 0, 28);
    g.addColorStop(0, `rgba(${top},1)`); g.addColorStop(1, `rgba(${top},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, 28);
  }
  return { cv, h, pad, top: top ? `rgb(${top})` : null };
}

// Painted buildings and landmarks (assets/buildings/<id>.webp, SpriteCook), each
// standing on the bottom edge of its image. Landmark features and cave, crypt,
// temple and gate entrances use them; without the image the drawn version stays.
// Painted ledges (three sizes per biome): how far down each image its walking surface lies, as a share of its height.
// Ropes (assets/buildings/rope_*.webp): drawn ROPE_H tall, strand centre at ROPE_CX of the width.
const ROPE_H = 300;
const ROPE_CX = { rope_hemp: 0.473, rope_vine: 0.494, rope_chain: 0.471 };
const PLAT_TOP = {'plat_beach_L': 0.091, 'plat_beach_S': 0.086, 'plat_forest_L': 0.286, 'plat_forest_S': 0.217, 'plat_meadow_L': 0.159, 'plat_meadow_S': 0.16, 'plat_savanna_L': 0.283, 'plat_savanna_S': 0.224, 'plat_sky_L': 0.107, 'plat_sky_S': 0.121, 'plat_snow_L': 0.087, 'plat_snow_S': 0.078, 'plat_stone_L': 0.07, 'plat_stone_S': 0.06, 'plat_swamp_L': 0.196, 'plat_swamp_S': 0.17, 'plat_volcanic_L': 0.075, 'plat_volcanic_S': 0.1, 'plat_meadow_XL': 0.162, 'plat_forest_XL': 0.308, 'plat_swamp_XL': 0.204, 'plat_savanna_XL': 0.285, 'plat_beach_XL': 0.084, 'plat_snow_XL': 0.098, 'plat_volcanic_XL': 0.056, 'plat_stone_XL': 0.069, 'plat_sky_XL': 0.091};
Object.assign(PLAT_TOP, { plat_autumn_L: 0.19, plat_autumn_S: 0.17, plat_autumn_XL: 0.175 }); // Amberfall Wolds
Object.assign(PLAT_TOP, { plat_desert_S: 0.25, plat_desert_L: 0.185, plat_desert_XL: 0.28 });   // Starscar Dunes' sandstone slabs
const BUILDING_ART = ['farm', 'camp_bandit', 'camp_raider', 'camp_ogre', 'hut', 'ruins_temple', 'ruins_fort', 'wreck', 'cave', 'crypt', 'gate', 'burrow',
  'bridge', 'cliff', 'hullcrack', 'web', 'web1', 'web2', 'web3', 'bones1', 'bones2', 'bones3', 'bones4', 'coral1', 'coral2', 'coral3', 'coral4',
  'shroom1', 'shroom2', 'shroom3', 'shroom4', 'flowers1', 'flowers2', 'flowers3', 'flowers4', 'bridge_rail', 'magma',
  ...Object.keys(PLAT_TOP), ...Object.keys(ROPE_CX)];
BUILDING_ART.push('hollowroot'); // the Heart of the Old Amber's way in
BUILDING_ART.push('starvault', 'camp_duskhand', 'sandarch');   // Starscar Dunes: the Sunken Observatory's gate, the Duskhand dig camp, a sandstone arch
const BLD = {};
const BLD_TINT = {};
// The buildings a screen asked for before their paintings came: only one of these, landing, has the
// screen built again (the rest of the world's arrive unseen, as the game streams them in).
const BLD_MISS = new Set();
function bld(id) { const img = BLD[id]; if (!img) BLD_MISS.add(id); return img; }
// Small world props: the town bank chest, ore veins and herbs (assets/props).
const PROP_ART = ['chest', 'anvil', ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((t) => ['node_ore' + t, 'node_herb' + t]),
  // quest items on the ground and quest gather nodes
  ...['boar_haunch', 'bone_sigil', 'carapace', 'citadel_key', 'crab_meat', 'frost_shard', 'harpy_plume', 'molten_core', 'ooze_sample', 'sealed_orders', 'spider_silk', 'venom_sac', 'wyrm_idol', 'yeti_pelt'].map((k) => 'q_' + k),
  ...['nightshade', 'glowcap', 'grain', 'crate', 'totem', 'ore', 'banner', 'starshard', 'eclipse_banner'].map((k) => 'g_' + k), 'totem_storm', 'rift',
  ...['antler_shard', 'aether_core', 'rune_plate', 'eclipse_sigil', 'storm_feather'].map((k) => 'q_' + k),
  ...['honeycomb', 'mudjaw_tooth', 'barrow_coin', 'siren_pearl', 'rot_heart', 'glass_stinger', 'tusker_ivory', 'prism_shard', 'raider_map', 'captains_log'].map((k) => 'q_' + k), 'signpost', 'sign_zone', 'dais',
  ...['raptor_plume', 'hornback_horn', 'snap_bulb', 'vinemask', 'sail_fin', 'sunstone', 'tyrant_tooth', 'sun_key'].map((k) => 'q_' + k), ...['fossil', 'nest', 'idol', 'supplies', 'drum'].map((k) => 'g_' + k),
  // signs dressed for their zone: the crossroads post per biome, the zone-border board where one stands
  ...['savanna', 'forest', 'beach', 'swamp', 'volcanic', 'snow', 'sky', 'jungle'].map((k) => 'signpost_' + k), 'sign_zone_forest', 'sign_zone_volcanic', 'sign_zone_jungle',
  // the legend systems: town standards carried on the back, the Rift gate and cache, the trial arch
  ...['brightvale', 'scorchfield', 'greywood', 'saltmarsh', 'duskfen', 'cinderpeak', 'thunderfern', 'frostspire', 'starfall'].map((z) => 'std_' + z), 'riftgate', 'riftcache', 'trialarch'];
// Amberfall Wolds: its quest finds and things on the ground, its signs and its town standard
PROP_ART.push(...['amber_drop', 'lynx_pelt', 'moth_dust', 'coven_ledger'].map((k) => 'q_' + k), ...['waylamp', 'coven_tap', 'bellwether', 'witch_charm'].map((k) => 'g_' + k),
  'signpost_autumn', 'sign_zone_autumn', 'std_amberfall');
// Starscar Dunes: quest items and gathering props, its signs and its town's standard
PROP_ART.push(...['basilisk_spine', 'star_core', 'duskhand_orders'].map((k) => 'q_' + k), ...['caravan_cache', 'starglass', 'shackle', 'observatory_lens'].map((k) => 'g_' + k), 'signpost_dunes', 'sign_zone_dunes', 'std_starscar');
function loadBuildings(onLoad) {
  if (typeof Image === 'undefined') return;
  for (const id of BUILDING_ART) {
    const img = new Image();
    img.onload = () => { BLD[id] = img; if (BLD_MISS.has(id)) { BLD_MISS.delete(id); onLoad('*'); } };
    artSrc(img, 'assets/buildings/' + id + '.webp');
  }
  for (const id of PROP_ART) {
    const img = new Image();
    img.onload = () => { BLD[id] = img; if (BLD_MISS.has(id)) { BLD_MISS.delete(id); onLoad('*'); } };
    artSrc(img, 'assets/props/' + id + '.webp');
  }
}
// The image for a building, recoloured once per filter (e.g. a cave mouth in red rock).
function buildingImage(id, filter) {
  const img = bld(id);
  if (!img || !filter) return img;
  const key = id + '|' + filter;
  if (BLD_TINT[key]) return BLD_TINT[key];
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const c = cv.getContext('2d');
  c.filter = filter; c.drawImage(img, 0, 0);
  return (BLD_TINT[key] = cv);
}
// Draw building `id` centred on x, `w` units wide, its base sunk `sink` units into the ground.
// Returns its height, or 0 when the image is not loaded.
function drawBuildingArt(ctx, id, x, w, sink, filter) {
  const img = buildingImage(id, filter);
  if (!img) return 0;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const h = (w * ih) / iw;
  ctx.drawImage(img, x - w / 2, GROUND + (sink || 0) - h, w, h);
  return h;
}
const THEME_ROCK = { savanna: 'sepia(0.55) saturate(1.4) hue-rotate(-12deg)', volcanic: 'brightness(0.55) sepia(0.7) saturate(1.6) hue-rotate(-25deg)', beach: 'sepia(0.35) saturate(1.1) brightness(1.05)', snow: 'saturate(0.3) brightness(1.15)', sky: 'saturate(0.35) hue-rotate(170deg) brightness(0.95)' };
// Landmark feature -> [building, x, width] (null: nothing painted for it)
function featureBuildings(f, sc) {
  if (f === 'farm') return [['farm', 720, 340]];
  if (f === 'camp') return [[sc.theme === 'savanna' ? 'camp_raider' : sc.theme === 'volcanic' ? 'camp_ogre' : 'camp_bandit', 660, sc.theme === 'meadow' ? 300 : 330]];
  if (f === 'hut') return [['hut', 760, 240]];
  if (f === 'ruins') return sc.theme === 'snow' ? [['ruins_fort', 330, 340]] : (sc.objects || []).some((o) => o.kind === 'temple') ? [] : [['ruins_temple', 300, 300]];
  if (f === 'wreck') return [['wreck', 560, 430]];
  if (f === 'sandarch') return [['sandarch', 200, 250]];       // Starscar Dunes: a wind-worn sandstone arch on the Glasswind
  if (f === 'digcamp') return [['camp_duskhand', 225, 320]];   // and the Duskhand's dig camp in Halimar
  return null;
}

// The painted bridge (SpriteCook), drawn at its painted proportions: bridge.webp (900x367) is an
// open plank deck seen a little from above, with tall braced legs and no rail; walkers' feet land
// near the front of its planks (row 40) and its front lip is row 52. bridge_rail.webp (900x80) is
// one long rail, seven posts and unbroken ropes, drawn in front of the walkers along that lip.
const BRIDGE = { x: 500, w: 400, feet: 40, front: 54 };
function drawBridge(ctx, part) {
  const x = BRIDGE.x - BRIDGE.w / 2, deck = BLD.bridge;
  if (!deck) return;
  const s = BRIDGE.w / deck.naturalWidth, top = GROUND - BRIDGE.feet * s;
  if (part === 'back') { ctx.drawImage(deck, x, top, BRIDGE.w, deck.naturalHeight * s); return; }
  const rail = BLD.bridge_rail;
  if (!rail) return;
  const rw = BRIDGE.w - 8, rh = rw * rail.naturalHeight / rail.naturalWidth;
  ctx.drawImage(rail, x + 4, top + BRIDGE.front * s - rh, rw, rh);
}

function buildBackdrop(sc, k, bare) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(VW * k); cv.height = Math.round(VH * k);
  const ctx = cv.getContext('2d');
  ctx.scale(k, k);
  const th = sceneTheme(sc);
  const R = makeRng('bg-' + sc.id);
  if (sc.town && TOWN_IMAGES[sc.town]) drawPainted(ctx, sc, th, R, TOWN_IMAGES[sc.town], PAINTED_TOWN[sc.town], true);
  else if (BG_IMAGES[sc.bg || sc.theme]) drawPainted(ctx, sc, th, R, BG_IMAGES[sc.bg || sc.theme], PAINTED_BG[sc.bg || sc.theme]);
  else if (th.inside) drawInterior(ctx, sc, th, R); else drawOutdoor(ctx, sc, th, R);
  if (bare) return cv; // a view of the place alone, for the menus
  // ledges, each drawn at its painted proportions with its walking surface on the footing line
  for (const p of screenPlats(sc)) {
    const img = bld(p.art);
    if (!img) { ctx.fillStyle = 'rgba(40,30,20,0.85)'; rr(ctx, p.x1, p.y, p.x2 - p.x1, 12, 5); ctx.fill(); continue; }
    const h = p.w * img.naturalHeight / img.naturalWidth;
    ctx.drawImage(img, p.cx - p.w / 2, p.y - (PLAT_TOP[p.art] || 0.1) * h, p.w, h);
  }
  // ropes hang over a ledge's lip down to the floor below, at the painted proportions (ROPE_H tall), cut off at the floor
  for (const r of screenRopes(sc)) {
    const img = bld(r.art), top = r.top - 10, len = r.bot - top + 4;
    if (!img) { ctx.fillStyle = '#8a6a3a'; ctx.fillRect(r.x - 2, r.top, 4, r.bot - r.top); continue; }
    const s = ROPE_H / img.naturalHeight, w = img.naturalWidth * s;
    ctx.drawImage(img, 0, 0, img.naturalWidth, Math.min(img.naturalHeight, len / s), r.x - w * ROPE_CX[r.art], top, w, Math.min(ROPE_H, len));
  }
  return cv;
}

// Landmarks drawn on top of a painting; the rest (sky, hills, trees) comes from the image.
const PAINTED_FEATURES = ['farm', 'camp', 'webs', 'bridge', 'reef', 'wreck', 'mushrooms', 'hut', 'ruins', 'lava', 'canyon', 'bones', 'citadel', 'flowers'];
PAINTED_FEATURES.push('sandarch', 'digcamp');

function drawPainted(ctx, sc, th, R, img, feet, townPainted) {
  const W = img.naturalWidth, H = img.naturalHeight, fy = feet * H;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, W, fy, 0, 0, VW, GROUND);
  ctx.drawImage(img, 0, fy, W, H - fy, 0, GROUND, VW, VH - GROUND);
  if (!townPainted) drawBackdropLap(ctx, sc); // the painting above it laps over its first rows (BG_UP)
  if (sc.tint) { ctx.fillStyle = rgba(sc.tint, 0.32); ctx.fillRect(0, 0, VW, VH); }
  if (sc.lava) { const g = ctx.createLinearGradient(0, GROUND - 120, 0, VH); g.addColorStop(0, 'rgba(255,90,20,0)'); g.addColorStop(1, 'rgba(255,90,20,0.35)'); ctx.fillStyle = g; ctx.fillRect(0, GROUND - 120, VW, VH); }
  if (sc.feat && sc.feat.includes('withered')) { ctx.fillStyle = 'rgba(80,40,90,0.22)'; ctx.fillRect(0, 0, VW, VH); }
  if (sc.town && !townPainted) drawTown(ctx, sc, th, R);
  if (sc.feat) for (const f of sc.feat) if (PAINTED_FEATURES.includes(f)) drawFeature(ctx, f, sc, th, R);
  if (sc.throne) { ctx.fillStyle = '#0c0c12'; ctx.fillRect(760, GROUND - 160, 120, 160); ctx.beginPath(); ctx.moveTo(760, GROUND - 160); ctx.lineTo(820, GROUND - 260); ctx.lineTo(880, GROUND - 160); ctx.fill(); circle(ctx, 820, GROUND - 200, 8, '#6080ff'); }
}

function isPainted(sc) { return !!(sc && BG_IMAGES[sc.theme]); }

// Rolling silhouette between y0 and y0+amp across the screen.
function ridge(ctx, R, y0, amp, col, jag, step) {
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(0, VH);
  let y = y0 + R.r(-amp, amp) * 0.5;
  const st = step || 40;
  for (let x = 0; x <= VW + st; x += st) {
    y = clamp(y + R.r(-amp, amp) * (jag ? 1 : 0.5), y0 - amp, y0 + amp);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VW, VH); ctx.closePath(); ctx.fill();
}

function drawOutdoor(ctx, sc, th, R) {
  // sky
  const g = ctx.createLinearGradient(0, 0, 0, GROUND);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  if (th.sun) { const sx = R.r(120, 840), sy = R.r(60, 120); const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 90); sg.addColorStop(0, th.sun); sg.addColorStop(0.25, rgba(th.sun, 0.8)); sg.addColorStop(1, rgba(th.sun, 0)); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 90, 0, TAU); ctx.fill(); }
  if (th.moon) { const mx = R.r(600, 860), my = 80; circle(ctx, mx, my, 26, th.moon); circle(ctx, mx + 9, my - 6, 22, th.sky[0]); for (let i = 0; i < 60; i++) circle(ctx, R.r(0, VW), R.r(0, 260), R.r(0.5, 1.4), 'rgba(255,255,255,0.7)'); }
  if (sc.theme === 'volcanic') { const vx = R.r(300, 700); ctx.fillStyle = '#1a0c0a'; ctx.beginPath(); ctx.moveTo(vx - 260, GROUND - 120); ctx.lineTo(vx - 40, 70); ctx.lineTo(vx + 40, 70); ctx.lineTo(vx + 260, GROUND - 120); ctx.fill(); const lg = ctx.createRadialGradient(vx, 70, 0, vx, 70, 120); lg.addColorStop(0, 'rgba(255,140,40,0.8)'); lg.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(vx, 70, 120, 0, TAU); ctx.fill(); ctx.strokeStyle = '#ff6a20'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(vx - 10, 74); ctx.quadraticCurveTo(vx - 40, 160, vx - 70, GROUND - 120); ctx.stroke(); }
  if (sc.feat && sc.feat.includes('citadel')) drawDistantCitadel(ctx, 720, GROUND - 120);
  // far hills / mountains
  if (sc.theme === 'snow') { ridge(ctx, R, 230, 70, '#b8cce0', true, 60); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ridge(ctx, R, 300, 30, '#d8e6f2', false, 50); }
  else if (sc.theme === 'beach') {
    ctx.fillStyle = th.sea; ctx.fillRect(0, 300, VW, GROUND - 300);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; for (let i = 0; i < 30; i++) ctx.fillRect(R.r(0, VW), R.r(310, GROUND - 40), R.r(20, 60), 2);
    if (sc.feat && sc.feat.includes('cliffs')) ridge(ctx, R, 250, 60, '#8a7a6a', true, 30);
    else ridge(ctx, R, 292, 8, th.far, false, 80);
  } else ridge(ctx, R, 260, 50, th.far, sc.theme === 'volcanic', 50);
  if (th.mid && sc.theme !== 'beach') ridge(ctx, R, 330, 30, th.mid, false, 40);

  // mid scenery
  if (sc.town) drawTown(ctx, sc, th, R);
  else drawTrees(ctx, sc, th, R, 0.75, 7);
  if (sc.feat) for (const f of sc.feat) drawFeature(ctx, f, sc, th, R);

  // swamp water strip
  if (th.water) { ctx.fillStyle = th.water; ctx.fillRect(0, GROUND - 26, VW, 30); ctx.fillStyle = 'rgba(200,230,180,0.15)'; for (let i = 0; i < 24; i++) ctx.fillRect(R.r(0, VW), R.r(GROUND - 24, GROUND), R.r(10, 40), 1.5); }

  drawGround(ctx, sc, th, R);
  if (!sc.town) drawTrees(ctx, sc, th, R, 1.0, 3, true);
}

function drawGround(ctx, sc, th, R) {
  ctx.fillStyle = th.ground; ctx.fillRect(0, GROUND - 4, VW, VH - GROUND + 4);
  const dg = ctx.createLinearGradient(0, GROUND, 0, VH);
  dg.addColorStop(0, th.ground); dg.addColorStop(0.25, th.dirt); dg.addColorStop(1, shade(th.dirt, -0.4));
  ctx.fillStyle = dg; ctx.fillRect(0, GROUND + 8, VW, VH - GROUND);
  ctx.fillStyle = th.top; ctx.fillRect(0, GROUND - 6, VW, 9);
  // tufts / stones
  for (let i = 0; i < 90; i++) {
    const x = R.r(0, VW), y = R.r(GROUND + 12, VH);
    ctx.fillStyle = rgba(i % 3 ? shade(th.dirt, 0.15) : shade(th.dirt, -0.25), 0.7);
    ctx.fillRect(x, y, R.r(2, 6), R.r(1.5, 3));
  }
  if (!th.inside && sc.theme !== 'volcanic' && sc.theme !== 'beach') {
    ctx.strokeStyle = shade(th.top, -0.15); ctx.lineWidth = 1.5;
    for (let i = 0; i < 120; i++) { const x = R.r(0, VW); ctx.beginPath(); ctx.moveTo(x, GROUND + 2); ctx.lineTo(x + R.r(-3, 3), GROUND - R.r(4, 10)); ctx.stroke(); }
  }
  // dirt road
  if (!th.inside) { ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(0, GROUND + 14, VW, 20); }
}

function drawTrees(ctx, sc, th, R, scale, n, fore) {
  for (let i = 0; i < n; i++) {
    let x = R.r(-20, VW + 20);
    if (fore) { x = R.chance(0.5) ? R.r(-30, 110) : R.r(VW - 110, VW + 30); }
    const s = scale * R.r(0.75, 1.2);
    const y = fore ? GROUND + 36 : GROUND - 2;
    if (fore) ctx.globalAlpha = 0.95;
    drawTree(ctx, th.tree, x, y, s, th, R);
    ctx.globalAlpha = 1;
  }
}

function drawTree(ctx, kind, x, y, s, th, R) {
  const leaf = th.leaf ? R.pick(th.leaf) : '#3a6a3a';
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (kind === 'oak') {
    limb(ctx, 0, 0, 0, -90, 16, '#6a4a2e');
    for (const [dx, dy, r] of [[0, -120, 46], [-34, -98, 34], [34, -100, 36], [-10, -150, 32], [20, -140, 30]]) circle(ctx, dx, dy, r, leaf);
    for (const [dx, dy, r] of [[-12, -128, 18], [18, -112, 14]]) circle(ctx, dx, dy, r, shade(leaf, 0.15));
  } else if (kind === 'pine' || kind === 'snowpine') {
    limb(ctx, 0, 0, 0, -50, 10, '#4a3420');
    for (let i = 0; i < 4; i++) {
      const w = 56 - i * 11, yy = -30 - i * 34;
      ctx.fillStyle = shade(leaf, i * 0.04); ctx.beginPath(); ctx.moveTo(-w, yy + 20); ctx.lineTo(0, yy - 44); ctx.lineTo(w, yy + 20); ctx.closePath(); ctx.fill();
      if (kind === 'snowpine') { ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.moveTo(-w * 0.7, yy + 6); ctx.lineTo(0, yy - 40); ctx.lineTo(w * 0.7, yy + 6); ctx.quadraticCurveTo(0, yy - 10, -w * 0.7, yy + 6); ctx.fill(); }
    }
  } else if (kind === 'acacia') {
    limb3(ctx, 0, 0, -6, -60, 10, -110, 9, '#6a4426');
    limb(ctx, 4, -70, 40, -100, 6, '#6a4426');
    ellipse(ctx, 0, -116, 70, 16, leaf); ellipse(ctx, 34, -104, 38, 10, shade(leaf, -0.1));
  } else if (kind === 'palm') {
    ctx.strokeStyle = '#8a6a40'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(20, -80, 6, -150); ctx.stroke();
    for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.55; ctx.strokeStyle = shade(leaf, (i % 2) * 0.1); ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(6, -150); ctx.quadraticCurveTo(6 + Math.cos(a) * 40, -150 + Math.sin(a) * 30 - 20, 6 + Math.cos(a) * 70, -150 + Math.sin(a) * 20 + 30); ctx.stroke(); }
    circle(ctx, 2, -146, 6, '#6a4a20');
  } else if (kind === 'dead' || kind === 'swamp') {
    const c = kind === 'swamp' ? '#3a3424' : '#2a2420';
    limb(ctx, 0, 0, 4, -110, 12, c);
    limb3(ctx, 2, -70, -30, -100, -46, -96, 5, c);
    limb3(ctx, 3, -90, 34, -120, 50, -136, 4, c);
    limb(ctx, -20, -96, -26, -120, 3, c);
    if (kind === 'swamp') { ctx.strokeStyle = 'rgba(90,120,60,0.8)'; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const xx = -30 + i * 16; ctx.beginPath(); ctx.moveTo(xx, -100 - (i % 2) * 20); ctx.lineTo(xx + 2, -60 - (i % 3) * 10); ctx.stroke(); } }
  } else if (kind === 'rock') {
    ctx.fillStyle = '#2a1e1c'; ctx.beginPath(); ctx.moveTo(-50, 0); ctx.lineTo(-30, -70); ctx.lineTo(10, -96); ctx.lineTo(40, -50); ctx.lineTo(56, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ff6a20'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-20, -40); ctx.lineTo(0, -60); ctx.lineTo(16, -30); ctx.stroke();
  }
  ctx.restore();
}

function drawFeature(ctx, f, sc, th, R) {
  const bl = featureBuildings(f, sc);
  if (bl && bl.map(([id]) => bld(id)).every(Boolean)) { for (const [id, x, w] of bl) drawBuildingArt(ctx, id, x, w, 8); return; }
  if (f === 'flowers' && bld('flowers1')) for (const [id, x, w, sink] of featureScatter(f, R)) drawBuildingArt(ctx, id, x, w, sink); // the spots: DECOR_SCATTER (js/data/decor.js)
  else if (f === 'flowers') for (let i = 0; i < 60; i++) circle(ctx, R.r(0, VW), GROUND - R.r(0, 6), 2.2, R.pick(['#ffe060', '#ff80c0', '#ffffff', '#c080ff']));
  if (f === 'farm') {
    ctx.strokeStyle = '#8a6a40'; ctx.lineWidth = 4;
    for (let x = 380; x < 960; x += 40) { limb(ctx, x, GROUND, x, GROUND - 30, 4, '#8a6a40'); }
    limb(ctx, 380, GROUND - 22, 960, GROUND - 22, 3, '#9a7a48'); limb(ctx, 380, GROUND - 10, 960, GROUND - 10, 3, '#9a7a48');
    // barn
    ctx.fillStyle = '#9a3a2a'; ctx.fillRect(40, GROUND - 120, 150, 120); ctx.fillStyle = '#6a2a1a'; ctx.beginPath(); ctx.moveTo(30, GROUND - 118); ctx.lineTo(115, GROUND - 180); ctx.lineTo(200, GROUND - 118); ctx.fill();
    ctx.fillStyle = '#f0e0c0'; ctx.fillRect(90, GROUND - 70, 50, 70); ctx.strokeStyle = '#9a3a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(90, GROUND - 70); ctx.lineTo(140, GROUND); ctx.moveTo(140, GROUND - 70); ctx.lineTo(90, GROUND); ctx.stroke();
    for (let i = 0; i < 3; i++) { ellipse(ctx, 230 + i * 34, GROUND - 14, 18, 14, '#d8b860'); }
  }
  if (f === 'camp') {
    for (let i = 0; i < 2; i++) { const x = R.r(140, 820); ctx.fillStyle = sc.theme === 'volcanic' ? '#5a3a2a' : R.pick(['#8a2a2a', '#6a5a3a', '#4a5a3a']); ctx.beginPath(); ctx.moveTo(x - 50, GROUND); ctx.lineTo(x, GROUND - 70); ctx.lineTo(x + 50, GROUND); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.moveTo(x - 10, GROUND); ctx.lineTo(x, GROUND - 40); ctx.lineTo(x + 10, GROUND); ctx.fill(); }
  }
  if (f === 'webs' && BLD.web1) for (const [id, x, w, sink] of featureScatter(f, R)) drawBuildingArt(ctx, id, x, w, sink);
  else if (f === 'webs') { ctx.strokeStyle = 'rgba(230,230,230,0.5)'; ctx.lineWidth = 1; for (let k = 0; k < 4; k++) { const cx = R.r(60, 900), cy = R.r(150, 300); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40); ctx.stroke(); } for (let r = 10; r < 40; r += 10) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); } } }
  if (f === 'withered') { ctx.fillStyle = 'rgba(80,40,90,0.18)'; ctx.fillRect(0, 0, VW, GROUND); for (let i = 0; i < 4; i++) drawTree(ctx, 'dead', R.r(0, VW), GROUND, R.r(0.8, 1.2), th, R); }
  if (f === 'bridge' && BLD.bridge) drawBridge(ctx, 'back');
  else if (f === 'bridge') { ctx.fillStyle = '#5a4430'; ctx.fillRect(250, GROUND - 14, 460, 12); for (let x = 250; x <= 710; x += 46) limb(ctx, x, GROUND - 14, x, GROUND - 50, 5, '#4a3424'); limb(ctx, 250, GROUND - 46, 710, GROUND - 46, 4, '#6a5038'); ctx.fillStyle = '#3a6a8a'; ctx.fillRect(250, GROUND - 2, 460, 8); }
  if (f === 'reef' && BLD.coral1) for (const [id, x, w, sink] of featureScatter(f, R)) drawBuildingArt(ctx, id, x, w, sink);
  else if (f === 'reef') for (let i = 0; i < 14; i++) { const x = R.r(0, VW); ctx.fillStyle = R.pick(['#e06a6a', '#e0a040', '#c060c0', '#40a0a0']); ellipse(ctx, x, GROUND - 6, R.r(10, 22), R.r(8, 16), ctx.fillStyle); }
  if (f === 'wreck') { ctx.save(); ctx.translate(560, GROUND + 6); ctx.rotate(-0.12); ctx.fillStyle = '#4a3020'; ctx.beginPath(); ctx.moveTo(-220, 0); ctx.quadraticCurveTo(-200, -110, 0, -120); ctx.lineTo(200, -110); ctx.quadraticCurveTo(230, -40, 180, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 3; for (let y = -100; y < 0; y += 18) { ctx.beginPath(); ctx.moveTo(-200, y); ctx.lineTo(200, y - 4); ctx.stroke(); } limb(ctx, -20, -120, -60, -300, 8, '#3a2618'); ctx.fillStyle = 'rgba(220,210,190,0.6)'; ctx.beginPath(); ctx.moveTo(-50, -280); ctx.lineTo(60, -240); ctx.lineTo(-40, -170); ctx.fill(); ctx.restore(); }
  if (f === 'mushrooms' && BLD.shroom1) for (const [id, x, w, sink] of featureScatter(f, R)) drawBuildingArt(ctx, id, x, w, sink);
  else if (f === 'mushrooms') for (let i = 0; i < 10; i++) { const x = R.r(0, VW), s = R.r(0.6, 1.6); limb(ctx, x, GROUND, x, GROUND - 22 * s, 5 * s, '#d8d0c0'); ellipse(ctx, x, GROUND - 24 * s, 16 * s, 9 * s, R.pick(['#b04a6a', '#8a4ab0', '#4ab08a'])); }
  if (f === 'hut') { ctx.fillStyle = '#3a3020'; ctx.fillRect(680, GROUND - 120, 120, 90); ctx.fillStyle = '#5a5030'; ctx.beginPath(); ctx.moveTo(660, GROUND - 118); ctx.lineTo(740, GROUND - 190); ctx.lineTo(820, GROUND - 118); ctx.fill(); for (const x of [690, 790]) limb(ctx, x, GROUND - 30, x, GROUND, 6, '#2a2418'); ctx.fillStyle = '#90ff60'; ctx.fillRect(728, GROUND - 96, 22, 18); }
  if (f === 'ruins') for (let i = 0; i < 5; i++) { const x = R.r(60, 900), h = R.r(40, 160); ctx.fillStyle = sc.theme === 'snow' ? '#6a6a78' : '#4a5a4a'; ctx.fillRect(x, GROUND - h, 34, h); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x, GROUND - h, 6, h); if (sc.theme === 'snow') { ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 2, GROUND - h - 4, 38, 6); } }
  if (f === 'lava' && BLD.magma) { const m = BLD.magma, w = VW + 80, h = w * m.naturalHeight / m.naturalWidth; ctx.drawImage(m, -40, GROUND - 16 - h, w, h); }
  else if (f === 'lava') { const y = GROUND - 30; const lg = ctx.createLinearGradient(0, y, 0, y + 30); lg.addColorStop(0, '#ffd040'); lg.addColorStop(1, '#ff4010'); ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(0, y + 10); for (let x = 0; x <= VW; x += 60) ctx.quadraticCurveTo(x + 30, y + R.r(-6, 6), x + 60, y + 10); ctx.lineTo(VW, y + 30); ctx.lineTo(0, y + 30); ctx.fill(); }
  if (f === 'ice') for (let i = 0; i < 6; i++) { const x = R.r(0, VW), h = R.r(30, 90); ctx.fillStyle = 'rgba(180,220,255,0.8)'; ctx.beginPath(); ctx.moveTo(x - 20, GROUND); ctx.lineTo(x - 6, GROUND - h); ctx.lineTo(x + 14, GROUND - h * 0.6); ctx.lineTo(x + 24, GROUND); ctx.fill(); }
  if (f === 'canyon' && BLD.cliff) { const c = BLD.cliff, h = 430, w = h * c.naturalWidth / c.naturalHeight; ctx.drawImage(c, VW - w + 20, GROUND + 10 - h, w, h); ctx.save(); ctx.scale(-1, 1); ctx.drawImage(c, -w - 0 + 20 - 0, GROUND + 10 - h, w, h); ctx.restore(); }
  else if (f === 'canyon') { ctx.fillStyle = '#8a4a2a'; ctx.beginPath(); ctx.moveTo(0, GROUND); ctx.lineTo(0, 120); ctx.lineTo(120, 160); ctx.lineTo(160, GROUND); ctx.fill(); ctx.beginPath(); ctx.moveTo(VW, GROUND); ctx.lineTo(VW, 100); ctx.lineTo(VW - 140, 150); ctx.lineTo(VW - 180, GROUND); ctx.fill(); }
  if (f === 'bones' && BLD.bones1) for (const [id, x, w, sink] of featureScatter(f, R)) drawBuildingArt(ctx, id, x, w, sink);
  else if (f === 'bones') for (let i = 0; i < 6; i++) { const x = R.r(100, 900); ctx.strokeStyle = '#e8e0c8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, GROUND - 2, 26, Math.PI, Math.PI * 1.6); ctx.stroke(); }
  if (f === 'trees') drawTrees(ctx, sc, th, R, 0.9, 4);
  if (f === 'cliffs') { }
  if (f === 'citadel') { }
}

function drawDistantCitadel(ctx, x, y) {
  ctx.fillStyle = '#20202a';
  ctx.fillRect(x - 90, y - 60, 180, 80);
  for (const [dx, h] of [[-90, 150], [-40, 210], [20, 260], [70, 180]]) { ctx.fillRect(x + dx, y - h, 26, h); ctx.beginPath(); ctx.moveTo(x + dx - 4, y - h); ctx.lineTo(x + dx + 13, y - h - 40); ctx.lineTo(x + dx + 30, y - h); ctx.fill(); }
  ctx.fillStyle = '#ff3030'; for (const dx of [-80, -30, 30, 80]) ctx.fillRect(x + dx, y - 30, 4, 6);
}

function drawTown(ctx, sc, th, R) {
  const kind = sc.town;
  const xs = [140, 360, 580, 800];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i] + R.r(-30, 30);
    if (kind === 'abbey' && i === 0) { drawAbbey(ctx, x + 40); continue; }
    drawBuilding(ctx, kind, x, R, i);
  }
  // lamp posts / banners
  for (let x = 80; x < VW; x += 220) {
    if (kind === 'tents' || kind === 'stilts') { limb(ctx, x, GROUND, x, GROUND - 60, 4, '#5a3a20'); circle(ctx, x, GROUND - 64, 6, '#ffb040'); }
    else { limb(ctx, x, GROUND, x, GROUND - 74, 4, '#2a2a2a'); rr(ctx, x - 6, GROUND - 90, 12, 16, 3); ctx.fillStyle = '#ffe080'; ctx.fill(); }
  }
}

function drawAbbey(ctx, x) {
  ctx.fillStyle = '#d8d0c0'; ctx.fillRect(x - 100, GROUND - 170, 200, 170);
  ctx.fillStyle = '#4a5a8a'; ctx.beginPath(); ctx.moveTo(x - 112, GROUND - 168); ctx.lineTo(x, GROUND - 240); ctx.lineTo(x + 112, GROUND - 168); ctx.fill();
  ctx.fillStyle = '#e0d8c8'; ctx.fillRect(x + 50, GROUND - 290, 46, 120); ctx.fillStyle = '#4a5a8a'; ctx.beginPath(); ctx.moveTo(x + 42, GROUND - 288); ctx.lineTo(x + 73, GROUND - 340); ctx.lineTo(x + 104, GROUND - 288); ctx.fill();
  ctx.fillStyle = '#ffe080'; circle(ctx, x + 73, GROUND - 250, 10, '#ffe080');
  ctx.fillStyle = '#5a3a2a'; rr(ctx, x - 22, GROUND - 80, 44, 80, 20); ctx.fill();
  ctx.fillStyle = '#80a0e0'; for (const dx of [-70, 40]) { rr(ctx, x + dx, GROUND - 140, 24, 40, 12); ctx.fill(); }
}

function drawBuilding(ctx, kind, x, R, i) {
  const pal = {
    village: { wall: '#e0d0b0', beam: '#5a3a24', roof: R.pick(['#8a3a2a', '#5a4a3a', '#3a4a6a']) },
    abbey: { wall: '#e0d8c8', beam: '#7a6a5a', roof: '#4a5a8a' },
    port: { wall: '#c8b898', beam: '#4a3a2a', roof: '#3a5a7a' },
    forge: { wall: '#6a5a50', beam: '#3a2a24', roof: '#4a3430' },
    lodge: { wall: '#7a5a3a', beam: '#4a3420', roof: '#f0f4ff' },
    tents: { wall: R.pick(['#a04a2a', '#8a6a3a', '#6a3a2a']), roof: '#5a2a1a' },
    stilts: { wall: '#5a4a30', beam: '#3a2a1a', roof: '#4a5a2a' },
  }[kind] || { wall: '#ccc', beam: '#555', roof: '#844' };
  const w = 150, h = 110;
  if (kind === 'tents') {
    ctx.fillStyle = pal.wall; ctx.beginPath(); ctx.moveTo(x - 80, GROUND); ctx.lineTo(x - 50, GROUND - 120); ctx.lineTo(x + 50, GROUND - 120); ctx.lineTo(x + 80, GROUND); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.moveTo(x - 20, GROUND); ctx.lineTo(x, GROUND - 60); ctx.lineTo(x + 20, GROUND); ctx.fill();
    limb(ctx, x - 50, GROUND - 120, x - 60, GROUND - 150, 4, '#3a2a1a'); limb(ctx, x + 50, GROUND - 120, x + 60, GROUND - 150, 4, '#3a2a1a');
    ctx.strokeStyle = '#f0e0c0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 60, GROUND - 70); ctx.lineTo(x + 60, GROUND - 70); ctx.stroke();
    return;
  }
  const base = kind === 'stilts' ? GROUND - 34 : GROUND;
  if (kind === 'stilts') for (const dx of [-60, -20, 20, 60]) limb(ctx, x + dx, GROUND, x + dx, base, 6, pal.beam);
  ctx.fillStyle = pal.wall; ctx.fillRect(x - w / 2, base - h, w, h);
  if (kind === 'village' || kind === 'stilts' || kind === 'port') { ctx.strokeStyle = pal.beam; ctx.lineWidth = 5; ctx.strokeRect(x - w / 2, base - h, w, h); ctx.beginPath(); ctx.moveTo(x - w / 2, base - h / 2); ctx.lineTo(x + w / 2, base - h / 2); ctx.moveTo(x, base - h); ctx.lineTo(x, base); ctx.stroke(); }
  if (kind === 'forge') { ctx.fillStyle = '#4a3a34'; for (let yy = base - h; yy < base; yy += 16) for (let xx = x - w / 2 + ((yy / 16) % 2) * 12; xx < x + w / 2; xx += 24) ctx.fillRect(xx, yy, 22, 14); ctx.fillStyle = '#ff8030'; rr(ctx, x + 20, base - 60, 40, 40, 6); ctx.fill(); }
  if (kind === 'lodge') { ctx.strokeStyle = '#5a3a24'; ctx.lineWidth = 2; for (let yy = base - h + 10; yy < base; yy += 12) { ctx.beginPath(); ctx.moveTo(x - w / 2, yy); ctx.lineTo(x + w / 2, yy); ctx.stroke(); } }
  ctx.fillStyle = pal.roof; ctx.beginPath(); ctx.moveTo(x - w / 2 - 16, base - h + 2); ctx.lineTo(x, base - h - 70); ctx.lineTo(x + w / 2 + 16, base - h + 2); ctx.closePath(); ctx.fill();
  if (kind === 'lodge') { ctx.fillStyle = '#ffffff'; ctx.fillRect(x - w / 2 - 16, base - h - 2, w + 32, 6); }
  ctx.fillStyle = shade(pal.beam || '#444', -0.2); rr(ctx, x - 16, base - 56, 32, 56, 6); ctx.fill();
  ctx.fillStyle = '#ffd880'; rr(ctx, x - w / 2 + 14, base - h + 22, 24, 22, 3); ctx.fill(); rr(ctx, x + w / 2 - 38, base - h + 22, 24, 22, 3); ctx.fill();
  if (i % 2 === 0) { limb(ctx, x + w / 2 - 20, base - h - 30, x + w / 2 - 20, base - h - 60, 10, '#5a5050'); }
}

function drawInterior(ctx, sc, th, R) {
  ctx.fillStyle = th.wall; ctx.fillRect(0, 0, VW, VH);
  if (th.bricks) {
    for (let y = 0; y < GROUND; y += 28) for (let x = ((y / 28) % 2) * 30; x < VW; x += 60) { ctx.fillStyle = rgba(th.wall2, R.r(0.5, 1)); ctx.fillRect(x + 2, y + 2, 56, 24); }
  } else if (th.planks) {
    for (let x = 0; x < VW; x += 34) { ctx.fillStyle = x / 34 % 2 ? th.wall2 : th.wall; ctx.fillRect(x, 0, 32, GROUND); }
    for (let x = 0; x < VW; x += 160) limb(ctx, x + 40, 0, x + 40, GROUND, 14, shade(th.wall, -0.3));
  } else {
    // natural cave: blobs of rock
    for (let i = 0; i < 70; i++) ellipse(ctx, R.r(0, VW), R.r(0, GROUND), R.r(30, 90), R.r(20, 60), rgba(i % 2 ? th.wall2 : shade(th.wall, -0.2), 0.7));
    if (sc.tint) { ctx.fillStyle = rgba(sc.tint, 0.35); ctx.fillRect(0, 0, VW, VH); }
    // stalactites
    ctx.fillStyle = shade(th.wall, -0.3);
    for (let x = 0; x < VW; x += R.r(30, 70)) { const h = R.r(20, 90); ctx.beginPath(); ctx.moveTo(x - 14, 0); ctx.lineTo(x, h); ctx.lineTo(x + 14, 0); ctx.fill(); }
  }
  // ceiling shadow
  const sg = ctx.createLinearGradient(0, 0, 0, 160); sg.addColorStop(0, 'rgba(0,0,0,0.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, VW, 160);
  if (th.banners) for (let x = 120; x < VW; x += 240) { ctx.fillStyle = '#8a1010'; ctx.beginPath(); ctx.moveTo(x - 24, 60); ctx.lineTo(x + 24, 60); ctx.lineTo(x + 24, 240); ctx.lineTo(x, 214); ctx.lineTo(x - 24, 240); ctx.fill(); ctx.fillStyle = '#1a1a1a'; circle(ctx, x, 130, 12, '#101010'); }
  if (sc.throne) { ctx.fillStyle = '#0c0c12'; ctx.fillRect(760, GROUND - 160, 120, 160); ctx.beginPath(); ctx.moveTo(760, GROUND - 160); ctx.lineTo(820, GROUND - 260); ctx.lineTo(880, GROUND - 160); ctx.fill(); ctx.fillStyle = '#4060ff'; circle(ctx, 820, GROUND - 200, 8, '#6080ff'); }
  if (th.waterline) { ctx.fillStyle = 'rgba(40,90,80,0.5)'; ctx.fillRect(0, GROUND - 24, VW, 24); }
  if (sc.lava) { ctx.fillStyle = 'rgba(255,80,20,0.25)'; ctx.fillRect(0, GROUND - 40, VW, 40); }
  // torches
  for (let x = 90; x < VW; x += 260) { limb(ctx, x, 230, x, 260, 5, '#3a2a1a'); }
  drawGround(ctx, sc, th, R);
}

// Animated torches for interiors are drawn live; positions mirror drawInterior.
function interiorTorchXs() { const out = []; for (let x = 90; x < VW; x += 260) out.push(x); return out; }
