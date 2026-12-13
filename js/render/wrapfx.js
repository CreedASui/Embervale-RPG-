'use strict';
// Wrap-around spell effects: heals, shields, wards, buffs, forms and self-casts are not a picture
// laid over the body. Painted elements (ribbons of light, leaves, droplets, runes, feathers, embers,
// shards, shadow wisps; assets/fx/wx_<name>.webp, SpriteCook) travel on a helix around whoever is
// affected: the half of the turn that is behind the body is drawn before the unit, a little smaller
// and dimmer, and the near half after it. An effect follows its unit and is sized to it (a hero, a
// pet, a great boss).
//
//   WX_FX     the looks: each a list of layers of elements on a helix (see wxLayer)
//   WX_AB     ability id -> the look it plays when cast, on whom, and whether it replaces the strip
//   WX_AURA   aura id -> a burst when it lands, a small wisp now and then while it lasts, and what
//             stays around the body while it holds (a ward's shell and its orbiting runes)
//
// Nothing here allocates per frame: effects live in a fixed pool (WX_POOL), elements are computed
// from time alone, glows and shells are drawn once into small canvases and reused, and one frame
// draws at most WX_CAP sprites (trails are the first to go). Fewer Effects and Reduce Motion in the
// settings thin every look: no trails beyond a short one, no extras, no recurring wisps.

const WX_IMG = {};
const WX_SPRITES = [
  'st_gold', 'st_dawn', 'st_water', 'st_wind', 'st_fire', 'st_shadow', 'st_life', 'st_arcane', 'st_frost', 'st_necro', 'st_spirit', 'st_bolt',
  'rune_sun1', 'rune_sun2', 'rune_sun3', 'rune_sun4', 'rune_arc1', 'rune_arc2', 'rune_arc3', 'glint_prism', 'spark_star', 'mote_gold',
  'flake1', 'flake2', 'zap1', 'zap2', 'ember1', 'ember3',
  'leaf_oak', 'leaf_willow', 'leaf_round', 'leaf_gold', 'petal_pink', 'petal_white', 'blossom', 'feather1', 'feather2', 'bark1', 'bark2',
  'drop1', 'drop2', 'steel1', 'plate1', 'ice1', 'ice2', 'ice3', 'ice4', 'bone1', 'bone2', 'fang', 'wisp1', 'wisp2', 'wisp3', 'smoke',
  'prism1', 'prism2', 'stone1', 'pebble', 'seed', 'skull',
];
// A sprite of light is painted on black and kept as light: bright where it burns, thin where it only
// glows. Over a dark cave that is all it needs. Over a noon meadow or snow, light added to light is
// nothing, so each also has a body: the same painting, denser and deeper in its own colour, laid
// under the light. Made once when the sprite loads.
const WX_BODY = {};
const WX_LIGHT = /^(st_|rune_|glint|spark|mote|flake|zap|ember)/; // the sprites painted as light
function wxBodied(img) {
  if (typeof document === 'undefined') return img;
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const cx = cv.getContext('2d');
  if (!cx) return img;
  cx.drawImage(img, 0, 0); cx.drawImage(img, 0, 0); cx.drawImage(img, 0, 0);
  cx.globalCompositeOperation = 'multiply'; cx.drawImage(img, 0, 0); cx.drawImage(img, 0, 0);
  return cv;
}
// A streak is a comet: a bright head and the tail it drags. A ribbon is one head and many tails laid
// along its path, so each streak also has a cut without its head (the same painting, faded out towards
// the head end).
const WX_TAIL = {}, WX_TAILB = {};
function wxTailed(src) {
  if (typeof document === 'undefined') return src;
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d');
  if (!cx) return src;
  cx.drawImage(src, 0, 0);
  const g = cx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.58, 'rgba(0,0,0,1)'); g.addColorStop(0.9, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  cx.globalCompositeOperation = 'destination-in'; cx.fillStyle = g; cx.fillRect(0, 0, w, h);
  return cv;
}
function loadWrapFx(data) {
  if (typeof Image === 'undefined') return;
  for (const n of WX_SPRITES) {
    const img = new Image();
    img.onload = () => {
      WX_IMG[n] = img;
      if (WX_LIGHT.test(n)) WX_BODY[n] = wxBodied(img);
      if (n.startsWith('st_')) { WX_TAIL[n] = wxTailed(img); WX_TAILB[n] = wxTailed(WX_BODY[n]); }
    };
    artSrc(img, 'assets/fx/wx_' + n + '.webp', data && data['wx_' + n]);
  }
}

// ---- the looks -------------------------------------------------------------------------------
// A layer: n elements, each one sprite of s (taken in turn), circling the body.
//   turns     revolutions over an element's life; dir -1 turns the other way
//   r [a, b]  the circle's radius from start to end, in body radii
//   h [a, b]  height from start to end, in body heights (0 the feet, 1 the head)
//   size      the sprite's long side, in body heights
//   arc       a ribbon of light: the head's path behind it is drawn for this many radians of the turn
//   trail     or: this many copies drawn behind the head, gap apart (share of life)
//   stag      each element starts this share of the effect's life after the one before
//   span      share of the effect's life an element lives (default: what stag leaves)
//   jit       how far elements stray from one another (height, radius), 0 to 1
//   face      't' along its path (streaks), 's' tumbling (leaves, shards), else upright (runes, motes)
//   add       drawn as light (additive)
//   ease      1 slows to its end, 2 gathers speed
//   x         an extra: left out under Fewer Effects
//   loop      for what stays while an aura holds: one turn every `loop` seconds, never fading
//   b         how strongly a light's dense body copy is laid under it (pale light on a bright backdrop)
function wxLayer(s, n, o) {
  return Object.assign({ s, n, turns: 1.5, dir: 1, r: [1, 1], h: [0, 1], size: 0.2, arc: 0, trail: 0, gap: 0.025, stag: 0, span: 0, jit: 0, face: '', add: 0, ease: 0, x: 0, loop: 0, ph: 0, a: 1, b: 0.7 }, o);
}
// a ribbon of light climbing (or falling) around the body
const wxRibbon = (s, n, o) => wxLayer([s], n, Object.assign({ add: 1, face: 't', size: 0.34, arc: 5.0, turns: 2.2, h: [0.02, 1.1], r: [1.1, 0.9] }, o));
// loose things carried round and up: leaves, petals, feathers, motes
const wxSwirl = (s, n, o) => wxLayer(s, n, Object.assign({ face: 's', size: 0.17, turns: 1.3, stag: 0.07, span: 0.6, jit: 0.6, h: [0.05, 1.15], r: [1.15, 1.0] }, o));
// things on a ring that closes on the body (or holds, or flies apart)
const wxRing = (s, n, o) => wxLayer(s, n, Object.assign({ size: 0.2, turns: 0.8, h: [0.55, 0.55], r: [2.3, 1.05], ease: 1 }, o));

const WX_FX = {
  // ---- Priest: a rising double helix of gold-white light
  pr_mend: { life: 1.5, glow: '255,236,170', L: [wxRibbon('st_gold', 1, { turns: 2.4, b: 1 }), wxRibbon('st_gold', 1, { turns: 2.4, ph: Math.PI, b: 1 }), wxSwirl(['spark_star'], 5, { add: 1, face: '', size: 0.15, x: 1 })] },
  pr_ward: { life: 0.8, glow: '255,244,200', L: [wxRing(['spark_star', 'rune_sun4'], 6, { add: 1, size: 0.2 }), wxRibbon('st_gold', 2, { turns: 1, h: [0.5, 0.62], r: [1.9, 1.05], ease: 1, x: 1 })] },
  pr_prism: { life: 0.9, glow: '200,230,255', L: [wxRing(['prism1', 'prism2'], 6, { face: 's', size: 0.2, jit: 0.5, h: [0.3, 0.75] }), wxRing(['glint_prism'], 3, { add: 1, size: 0.24, turns: 0.5, r: [1.6, 1.1], x: 1 })] },
  holy_s: { life: 1.1, glow: '255,236,170', L: [wxRibbon('st_gold', 1, { turns: 1.6 }), wxSwirl(['spark_star'], 3, { add: 1, face: '', size: 0.13, x: 1 })] },
  // ---- Dawnknight: dawn light, and a ring of sun runes that closes around the body
  p_heal: { life: 1.5, glow: '255,214,150', L: [wxRibbon('st_dawn', 1, { turns: 1.9, size: 0.46 }), wxSwirl(['rune_sun2', 'mote_gold', 'rune_sun1'], 5, { add: 1, face: '', size: 0.17, turns: 0.9 })] },
  p_ward: { life: 0.95, glow: '255,230,140', L: [wxRing(['rune_sun1', 'rune_sun3', 'rune_sun4', 'rune_sun2'], 8, { add: 1, size: 0.25, turns: 0.75 }), wxRibbon('st_gold', 2, { turns: 1.1, h: [0.15, 0.2], r: [2.3, 1.1], ease: 1, x: 1 })] },
  p_zeal: { life: 1.1, glow: '255,190,90', L: [wxRibbon('st_dawn', 2, { turns: 2.8, size: 0.4 }), wxSwirl(['ember1', 'rune_sun3', 'ember1'], 6, { add: 1, face: '', size: 0.16 })] },
  p_sunburst: { life: 1.0, glow: '255,226,140', L: [wxRibbon('st_gold', 3, { turns: 1.3, r: [0.7, 1.5], h: [0.1, 0.95], ease: 1 }), wxSwirl(['mote_gold', 'rune_sun1'], 5, { add: 1, face: '', size: 0.16, turns: 0.8, r: [0.9, 1.5] })] },
  sun_tick: { life: 0.9, L: [wxSwirl(['mote_gold', 'rune_sun3', 'ember1'], 3, { add: 1, face: '', size: 0.14, turns: 0.9, span: 0.8 })] },
  // ---- Wildwarden: leaves and petals spiralling up
  d_bloom: { life: 1.6, glow: '170,255,140', L: [wxRibbon('st_life', 1, { turns: 2, a: 0.6, size: 0.28, arc: 4, x: 1 }), wxSwirl(['leaf_oak', 'petal_pink', 'leaf_round', 'petal_white', 'leaf_willow', 'blossom'], 12, { turns: 1.5, size: 0.17, stag: 0.05 })] },
  bloom_tick: { life: 1.0, L: [wxSwirl(['leaf_round', 'petal_pink', 'leaf_oak'], 3, { turns: 0.9, span: 0.8, size: 0.16 })] },
  d_bear: { life: 1.1, glow: '190,230,120', L: [wxRing(['bark1', 'bark2', 'leaf_oak', 'bark1', 'leaf_gold'], 9, { face: 's', size: 0.22, jit: 0.9, h: [0.2, 0.8], turns: 1.3, r: [2.4, 0.7] }), wxRibbon('st_life', 2, { turns: 1.6, x: 1 })] },
  d_unbear: { life: 0.9, L: [wxRing(['leaf_oak', 'leaf_gold', 'leaf_round', 'bark2'], 8, { face: 's', size: 0.2, jit: 0.9, h: [0.3, 0.9], turns: 1.0, r: [0.7, 2.4] })] },
  nature_s: { life: 1.1, glow: '170,255,140', L: [wxSwirl(['leaf_round', 'petal_white', 'seed', 'leaf_oak', 'blossom'], 5, { turns: 1.1, size: 0.17 })] },
  // ---- Stormcaller: rain that falls in a spiral, a tide of water ribbons, a mantle of thunder
  s_heal: { life: 1.6, glow: '120,200,255', L: [wxRibbon('st_water', 2, { turns: 1.6, h: [1.25, 0.05], r: [0.9, 1.1], dir: -1 }), wxSwirl(['drop2'], 7, { face: '', size: 0.13, turns: 0.5, h: [1.4, 0.02], jit: 0.35, ease: 2 })] },
  s_tide: { life: 1.0, glow: '120,200,255', L: [wxRibbon('st_water', 3, { turns: 1.5, size: 0.46, r: [0.7, 1.7], h: [0.02, 0.85], ease: 1 }), wxSwirl(['drop1', 'drop2'], 6, { face: '', size: 0.13, turns: 0.8, r: [0.8, 2.0], h: [0.3, 0.9], x: 1 })] },
  s_static: { life: 0.9, glow: '150,210,255', L: [wxRibbon('st_bolt', 2, { turns: 2.2, size: 0.4 }), wxSwirl(['zap1', 'zap2'], 4, { add: 1, face: '', size: 0.2, turns: 0.6, x: 1 })] },
  water_s: { life: 1.1, glow: '120,200,255', L: [wxRibbon('st_water', 1, { turns: 1.4 }), wxSwirl(['drop2', 'drop1'], 3, { face: '', size: 0.12, turns: 0.7, x: 1 })] },
  // ---- Mage: frost shards that gather into a guard, a rift that folds shut behind the step
  m_ring: { life: 0.9, glow: '190,235,255', L: [wxRing(['ice1', 'ice4', 'ice2', 'ice3'], 7, { face: 's', size: 0.22, jit: 0.7, h: [0.25, 0.8], turns: 0.9 }), wxRing(['flake1', 'flake2'], 3, { add: 1, size: 0.22, turns: 0.5, r: [1.7, 1.1], x: 1 }),
    wxRing(['ice2', 'ice3', 'ice1'], 5, { face: 's', size: 0.2, turns: 0.3, r: [0.9, 4.4], h: [0.14, 0.1], span: 0.6 }), wxRing(['flake2', 'flake1'], 5, { add: 1, size: 0.2, turns: 0.3, r: [0.9, 4.4], h: [0.16, 0.12], span: 0.6, ph: 0.6, x: 1 }), wxRibbon('st_frost', 3, { turns: 0.7, r: [0.8, 4.2], h: [0.08, 0.06], arc: 2.4, ease: 1, span: 0.7 })] },
  m_blink: { life: 0.65, glow: '210,160,255', L: [wxRibbon('st_arcane', 3, { turns: 1.4, r: [2.0, 0.5], h: [0.15, 0.9], ease: 1 }), wxRing(['rune_arc1', 'rune_arc2', 'rune_arc3'], 3, { add: 1, size: 0.24, turns: 0.6, r: [1.8, 0.9], x: 1 })] },
  fire_s: { life: 1.0, glow: '255,170,90', L: [wxRibbon('st_fire', 1, { turns: 1.5 }), wxSwirl(['ember1'], 3, { add: 1, face: '', size: 0.14, x: 1 })] },
  // ---- Necromancer: shadow wisps drawn inward; bones that climb around what is raised
  wl_pact: { life: 1.0, glow: '170,110,255', L: [wxRing(['wisp1', 'wisp2', 'wisp3'], 8, { face: 's', size: 0.3, jit: 0.9, h: [0.15, 0.9], turns: 1.2, r: [2.6, 0.35], ease: 0 }), wxRibbon('st_shadow', 2, { turns: 1.6, r: [2.3, 0.3], h: [1.0, 0.4], arc: 3.2, a: 0.85 })] },
  wl_raise: { life: 1.3, glow: '160,255,120', L: [wxSwirl(['bone2', 'fang', 'skull', 'bone1', 'bone2', 'fang'], 7, { size: 0.2, turns: 1.4 }), wxRibbon('st_necro', 2, { turns: 2 })] },
  marrow: { life: 0.9, L: [wxRing(['bone2', 'fang', 'bone1'], 6, { face: 's', size: 0.2, jit: 0.6, h: [0.3, 0.75], turns: 1.0 })] },
  // ---- Hunter: falcon feathers on a rising wind; spirit light around the wolf
  h_focus: { life: 1.2, glow: '255,220,130', L: [wxSwirl(['feather1', 'feather2'], 7, { size: 0.21, turns: 1.6 }), wxRibbon('st_wind', 2, { turns: 2.4, a: 0.9 })] },
  focus_tick: { life: 0.9, L: [wxSwirl(['feather2'], 1, { size: 0.2, turns: 1.0, span: 0.9 }), wxRibbon('st_wind', 1, { turns: 1.1, h: [0.3, 0.8], a: 0.8 })] },
  h_wolf: { life: 1.3, glow: '120,255,230', L: [wxRibbon('st_spirit', 2, { turns: 2.0 }), wxSwirl(['leaf_willow', 'leaf_oak'], 4, { size: 0.17, x: 1 })] },
  // ---- Warrior: a fast red-gold coil, iron that closes ranks
  war_coil: { life: 0.8, glow: '255,150,90', L: [wxRibbon('st_fire', 2, { turns: 3.0, size: 0.4 }), wxSwirl(['ember1', 'ember3'], 4, { add: 1, face: '', size: 0.15, turns: 1.2, x: 1 })] },
  w_iron: { life: 0.85, glow: '255,150,90', L: [wxRibbon('st_fire', 2, { turns: 3.0, size: 0.4 }), wxRing(['steel1', 'plate1', 'steel1'], 5, { face: 's', size: 0.2, jit: 0.6, h: [0.3, 0.8], turns: 0.9 })] },
  w_bastion: { life: 0.7, glow: '170,200,255', L: [wxRing(['plate1'], 5, { size: 0.24, turns: 0.6, h: [0.5, 0.5] }), wxRing(['steel1'], 4, { face: 's', size: 0.18, jit: 0.8, h: [0.25, 0.8], turns: 0.8, x: 1 })] },
  w_cyclone: { life: 1.25, L: [wxRibbon('st_fire', 2, { turns: 3.4, size: 0.42, arc: 3.6, h: [0.2, 0.3], r: [1.1, 1.4] }), wxRibbon('st_fire', 2, { turns: 3.4, size: 0.42, arc: 3.6, h: [0.52, 0.62], r: [1.5, 1.9], ph: 1.6 }), wxRibbon('st_wind', 2, { turns: 3.4, size: 0.4, arc: 3.6, h: [0.85, 0.98], r: [1.9, 2.4], ph: 0.8, a: 0.8, x: 1 })] },
  ember_tick: { life: 0.8, L: [wxSwirl(['ember3', 'ember1'], 2, { add: 1, face: '', size: 0.14, turns: 0.9, span: 0.85 })] },
  stone: { life: 0.8, L: [wxRing(['stone1', 'pebble', 'stone1'], 6, { face: 's', size: 0.19, jit: 0.8, h: [0.2, 0.8], turns: 0.9 })] },
  // ---- Rogue: smoke that closes over the body, wind that never holds still
  r_shroud: { life: 0.9, solid: 1, L: [wxRing(['smoke', 'wisp2', 'smoke', 'wisp1', 'smoke'], 10, { face: 's', size: 0.34, jit: 0.9, h: [0.15, 0.9], turns: 0.9, r: [2.1, 0.45] })] },
  r_blur: { life: 0.9, glow: '170,180,255', L: [wxRibbon('st_wind', 2, { turns: 2.6, h: [0.08, 0.95], r: [1.15, 1.05] }), wxRibbon('st_wind', 1, { turns: 2.3, dir: -1, h: [1.0, 0.15], r: [1.25, 1.15], ph: 1, a: 0.8, x: 1 })] },
  blur_tick: { life: 0.6, L: [wxRibbon('st_wind', 1, { turns: 1.1, h: [0.35, 0.6], a: 0.8 })] },
  // ---- anyone: potions, elixirs, a creature's mending, a creature's rage
  potion_hp: { life: 1.1, glow: '255,150,130', L: [wxRibbon('st_dawn', 1, { turns: 1.6 }), wxSwirl(['spark_star'], 3, { add: 1, face: '', size: 0.13, x: 1 })] },
  gold_s: { life: 1.1, glow: '255,226,140', L: [wxRibbon('st_gold', 1, { turns: 1.6 }), wxSwirl(['spark_star', 'mote_gold'], 4, { add: 1, face: '', size: 0.13, x: 1 })] },
  blue_s: { life: 1.1, glow: '120,190,255', L: [wxRibbon('st_frost', 1, { turns: 1.6 }), wxSwirl(['flake1'], 3, { add: 1, face: '', size: 0.14, x: 1 })] },
  violet_s: { life: 1.1, glow: '200,160,255', L: [wxRibbon('st_arcane', 1, { turns: 1.6 }), wxSwirl(['rune_arc1', 'rune_arc3'], 3, { add: 1, face: '', size: 0.15, x: 1 })] },
  shadow_s: { life: 1.0, glow: '170,110,255', L: [wxRibbon('st_shadow', 2, { turns: 1.5, r: [1.9, 0.35], h: [1.1, 0.35], arc: 3.4 }), wxRing(['wisp1', 'wisp3'], 3, { face: 's', size: 0.24, jit: 0.9, h: [0.2, 0.8], turns: 1.0, r: [2.2, 0.4], x: 1 })] },
  heal_mob: { life: 1.4, glow: '150,255,150', L: [wxRibbon('st_life', 2, { turns: 2.0 }), wxSwirl(['leaf_round', 'seed', 'leaf_willow'], 4, { size: 0.15, x: 1 })] },
  // ---- a talent wakes (the next cast is instant, the next blow is heavier): a few motes, once round
  faith_s: { life: 0.9, L: [wxSwirl(['spark_star', 'mote_gold', 'spark_star'], 3, { add: 1, face: '', size: 0.15, turns: 1.0, span: 0.8 })] },
  zap_s: { life: 0.7, L: [wxSwirl(['zap1', 'zap2', 'zap1'], 3, { add: 1, face: '', size: 0.2, turns: 0.8, span: 0.8 })] },
  arc_s: { life: 0.9, L: [wxSwirl(['rune_arc1', 'rune_arc3', 'rune_arc2'], 3, { add: 1, face: '', size: 0.17, turns: 1.0, span: 0.8 })] },
  shade_s: { life: 0.9, L: [wxRing(['wisp1', 'wisp3', 'wisp2'], 3, { face: 's', size: 0.22, jit: 0.8, h: [0.25, 0.8], turns: 1.0, r: [2.0, 0.4] })] },
  // ---- what stays while an aura holds
  hold_sun: { L: [wxLayer(['rune_sun1', 'rune_sun3', 'rune_sun4'], 6, { add: 1, size: 0.2, loop: 5, h: [0.3, 0.3], jit: 0.9, r: [1.2, 1.2] })] },
  hold_faith: { L: [wxLayer(['spark_star'], 3, { add: 1, size: 0.15, loop: 4.5, h: [0.5, 0.5], jit: 0.8, r: [1.15, 1.15] })] },
  hold_prism: { L: [wxLayer(['prism1', 'prism2'], 4, { size: 0.19, loop: 4, h: [0.5, 0.5], jit: 0.7, r: [1.2, 1.2] })] },
  hold_ice: { L: [wxLayer(['ice1', 'ice4', 'ice3', 'ice2'], 4, { size: 0.2, loop: 3.6, h: [0.5, 0.5], jit: 0.8, r: [1.2, 1.2] })] },
  hold_plate: { L: [wxLayer(['plate1'], 3, { size: 0.22, loop: 3.2, h: [0.5, 0.5], jit: 0.3, r: [1.2, 1.2] })] },
  hold_stone: { L: [wxLayer(['pebble', 'stone1', 'pebble'], 3, { size: 0.16, loop: 5, h: [0.4, 0.4], jit: 0.6, r: [1.2, 1.2] })] },
  hold_zap: { L: [wxLayer(['zap1', 'zap2'], 3, { add: 1, size: 0.2, loop: 2.1, h: [0.5, 0.5], jit: 0.25, r: [1.15, 1.15] })] },
};

// Ability -> its look. on: 'pet' wraps the caster's pet. keep: the painted strip still plays (an
// area burst around the caster). The rest replace their strip: nothing is laid over the body.
const WX_AB = {
  pr_mend: { fx: 'pr_mend' }, pr_ward: { fx: 'pr_ward' }, pr_prism: { fx: 'pr_prism' },
  p_heal: { fx: 'p_heal' }, p_ward: { fx: 'p_ward' }, p_zeal: { fx: 'p_zeal' }, p_sunburst: { fx: 'p_sunburst' },
  d_bloom: { fx: 'd_bloom' }, d_bear: { fx: 'd_bear' }, d_grove: { fx: 'nature_s', keep: 1 },
  s_heal: { fx: 's_heal' }, s_tide: { fx: 's_tide' }, s_static: { fx: 's_static' },
  m_ring: { fx: 'm_ring' }, m_blink: { fx: 'm_blink' },
  wl_imp: { fx: 'wl_pact', pet: 'wl_raise' }, wl_siphon: { fx: 'shadow_s', keep: 1 },
  h_wolf: { pet: 'h_wolf' }, h_focus: { fx: 'h_focus' },
  w_iron: { fx: 'w_iron' }, w_bastion: { fx: 'w_bastion', keep: 1 }, w_cyclone: { fx: 'w_cyclone' },
  r_shroud: { fx: 'r_shroud' }, r_blur: { fx: 'r_blur' },
};
// Aura -> add: a burst when it lands (when no ability already gave one); tick: a wisp each time it
// ticks (or every `every` seconds); hold: what circles the body while it lasts; shell: the colour of
// the volume around the body (wards and shields).
const WX_AURA = {
  sacred: { hold: 'hold_sun', shell: '255,226,130' },
  pw_ward: { hold: 'hold_faith', shell: '255,246,214' },
  prism: { hold: 'hold_prism', shell: '190,230,255' },
  icebarrier: { hold: 'hold_ice', shell: '170,225,255' },
  bastion: { hold: 'hold_plate', shell: '170,195,240' },
  earthshield: { hold: 'hold_stone', shell: '150,215,200' },
  static: { hold: 'hold_zap', charges: 1 },
  bloom: { tick: 'bloom_tick' }, zeal: { tick: 'sun_tick' }, sunburst: { tick: 'sun_tick' },
  ironwill: { tick: 'ember_tick', every: 2 }, rampage: { add: 'war_coil', tick: 'ember_tick', every: 2.4 },
  bloodfury: { add: 'war_coil' }, secondwind: { add: 'war_coil', tick: 'ember_tick' }, stoneform: { add: 'stone' },
  hawk: { tick: 'focus_tick', every: 3 }, blur: { tick: 'blur_tick', every: 1.7 },
  frenzy: { add: 'war_coil' }, marrow: { add: 'marrow' },
  enrage: { add: 'war_coil', tick: 'ember_tick', every: 2.6 },
  ward: { hold: 'hold_sun', shell: '255,226,130' }, immune: { hold: 'hold_sun', shell: '255,226,130' },
  kindle_up: { add: 'faith_s' }, dawnans: { add: 'faith_s' }, static_up: { add: 'zap_s' }, stormeye: { add: 'zap_s' }, pom: { add: 'arc_s' }, nightfall: { add: 'shade_s' },
};
const WX_SHELL_ANY = { shell: '200,230,255' }; // an absorb or an immunity nothing above names

// ---- the pool --------------------------------------------------------------------------------
const WX_POOL = [];
for (let i = 0; i < 14; i++) WX_POOL.push({ on: false, u: null, fx: null, t0: 0, seed: 0 });
const WX_CAP = 160, WX_TILT = 0.24, WX_STEP = 0.28;
const wxState = { n: 0, lastT: 0, dt: 0, few: false };
const WX_SEEN = typeof WeakSet !== 'undefined' ? new WeakSet() : null;

function wxFew() { return wxPace.auto || (typeof Settings !== 'undefined' && !!(Settings.lessFx || Settings.calm || Settings.gfx === 'low')); }
// A phone that cannot keep up thins its own effects: once frames have averaged slower than 25 a second,
// everything draws as under Fewer Effects (the setting itself is left alone) until they have stayed
// quicker than about 38 a second for five seconds. Measured in real time, once a frame (wxBegin).
const wxPace = { last: 0, avg: 16, auto: false, quick: 0 };
function wxPaceTick(now) {
  if (now === undefined) { if (typeof performance === 'undefined') return; now = performance.now(); }
  const d = now - wxPace.last;
  wxPace.last = now;
  if (!(d > 0) || d > 250) return; // a pause, a hidden page, the first frame
  wxPace.avg += (d - wxPace.avg) * 0.04;
  if (wxPace.avg > 40) { wxPace.auto = true; wxPace.quick = 0; }
  else if (wxPace.auto && wxPace.avg < 26) { if ((wxPace.quick += d) > 5000) wxPace.auto = false; }
  else wxPace.quick = 0;
}

// Start a look around a unit. Returns true when it plays.
function wxSpawn(u, id) {
  const fx = WX_FX[id];
  if (!fx || !u || typeof Game === 'undefined') return false;
  let slot = null;
  for (const e of WX_POOL) {
    if (e.on && e.u === u && e.fx === fx && Game.t - e.t0 < 0.15) return true; // the same look twice in a breath is one
    if (!e.on && !slot) slot = e;
  }
  if (!slot) { slot = WX_POOL[0]; for (const e of WX_POOL) if (e.t0 < slot.t0) slot = e; } // the oldest gives way
  slot.on = true; slot.u = u; slot.fx = fx; slot.t0 = Game.t; slot.seed = (slot.seed + 1.618) % 7;
  return true;
}

// An ability resolved (spellFxCast): its wrap-around look. True when the painted strip is not to play.
function wrapCast(c, ab) {
  const w = WX_AB[ab.id];
  if (!w || !WX_IMG.st_gold) return false;
  if (ab.id === 'd_bear') wxSpawn(c, c.form === 'bear' ? 'd_bear' : 'd_unbear');
  else if (w.fx) wxSpawn(c, w.fx);
  if (w.pet && c.pet && c.pet.alive) wxSpawn(c.pet, w.pet);
  return !w.keep;
}

// The code-drawn column of light of a heal or a buff (spawnFx 'heal' and 'glow') becomes a wrap
// around whoever it was for. True when it did, and the column is not to be drawn.
function wrapFxHook(type, x, y, o) {
  if (!WX_IMG.st_gold || typeof Game === 'undefined') return false;
  let u = o && o.u;
  if (!u) {
    const p = Game.player;
    if (p && Math.abs(p.x - x) < 2 && Math.abs(p.y - y) < 2) u = p;
    else for (const m of Game.units) if (m.alive && Math.abs(m.x - x) < 2 && Math.abs(m.y - y) < 2) { u = m; break; }
  }
  if (!u) return false;
  const ctx = typeof AB_CTX !== 'undefined' ? AB_CTX : null, ab = ctx && typeof ABIL !== 'undefined' ? ABIL[ctx] : null;
  if (ctx && WX_AB[ctx] && (WX_AB[ctx].fx || WX_AB[ctx].pet)) return true; // the ability's own look covers it
  let id;
  if (type === 'heal') {
    const by = o && o.by;
    if (by && by.kind === 'mob') id = 'heal_mob';
    else if (!ab) id = 'potion_hp';
    else id = ab.cls === 'druid' ? 'nature_s' : ab.cls === 'shaman' ? 'water_s' : ab.school === 'shadow' ? 'shadow_s' : ab.school === 'fire' ? 'fire_s' : ab.school === 'nature' ? 'nature_s' : 'holy_s';
  } else id = wxByColor(o && o.color);
  return wxSpawn(u, id);
}
// a small look by the colour a buff's glow was given
function wxByColor(c) {
  if (!c || c[0] !== '#' || c.length < 7) return 'gold_s';
  const r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
  if (b > r + 30 && b > g + 10) return r > g + 20 ? 'violet_s' : 'blue_s';
  if (g > r + 30 && g > b + 30) return 'nature_s';
  if (r > g + 70 && r > b + 70) return 'fire_s';
  return 'gold_s';
}

// ---- where a unit's body is ------------------------------------------------------------------
const WXB = { x: 0, y: 0, R: 0, H: 0, s: 1, a: 1 };
function wxBody(u) {
  const B = WXB;
  B.a = 1;
  if (u.kind === 'player') {
    const bear = u.form === 'bear';
    B.x = u.x; B.y = u.y - (u.mounted && typeof rideLift === 'function' ? rideLift(u) : 0);
    B.H = u.h * (bear ? 1.3 : 1); B.R = u.w * (bear ? 0.95 : 0.6) + 4;
    if (hasFlag(u, 'stealth')) B.a = 0.45;
  } else {
    const sprite = u.tpl && typeof MobSprites !== 'undefined' && MobSprites.has(u.tpl.id);
    const w = Math.min(u.w, sprite ? spriteShadowW(u.tpl, u.dh) : Infinity);
    B.x = u.x; B.y = u.y - (u.fly ? 26 : 0);
    B.H = typeof unitHeight === 'function' ? unitHeight(u) : u.h; B.R = w * 0.6 + 4;
  }
  B.R = clamp(B.R, 14, 120);
  B.s = clamp(B.H / 80, 0.8, 1.9); // a great boss's elements are larger, not as large as it is
  return B;
}

// ---- drawing ---------------------------------------------------------------------------------
function wxHash(i, k) { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }

// One layer of a look around body B at `k` (0 to 1 through its life; seconds for a loop), the far
// half or the near half.
function wxDrawLayer(ctx, B, L, k, front, alpha, seed, n) {
  const few = wxState.few;
  if (L.x && few) return;
  WXQ_B = L.b;
  const loop = L.loop > 0, cnt = n || L.n;
  const span = loop ? 1 : (L.span || Math.max(0.2, 1 - L.stag * (cnt - 1)));
  const stag = loop || cnt < 2 ? 0 : Math.min(L.stag, (1 - span) / (cnt - 1)); // the last one out still lives its whole life
  const w = L.dir * L.turns * TAU;
  // a ribbon is its head and the path behind it, a stamp every WX_STEP of the turn
  const trail = loop ? 0 : L.arc ? Math.ceil((few ? L.arc * 0.45 : L.arc) / WX_STEP) : few ? Math.min(3, L.trail) : L.trail;
  const gap = L.arc ? WX_STEP / Math.abs(w) : L.gap;
  const R0 = B.R * L.r[0], dR = B.R * (L.r[1] - L.r[0]), dH = B.H * (L.h[1] - L.h[0]);
  const base = 80 * L.size * B.s; // the sprite's long side in pixels: sized to the body, never as big as a boss
  // around the turn: evenly for a ring or a ribbon; by the golden angle when they set out one after
  // another, or the turn made while waiting would bring each to the same place as the last
  const dth = stag > 0 ? 2.39996 : TAU / cnt;
  for (let i = 0; i < cnt; i++) {
    const img = WX_IMG[L.s[i % L.s.length]];
    if (!img) continue;
    const sn = L.s[i % L.s.length], body0 = L.add ? WX_BODY[sn] : null, tail = trail ? WX_TAIL[sn] : null, tailB = tail ? WX_TAILB[sn] : null;
    const j1 = wxHash(i + seed, 1), j2 = wxHash(i + seed, 2), j3 = wxHash(i + seed, 3);
    const iw = img.naturalWidth, ih = img.naturalHeight, sc = base / Math.max(iw, ih);
    for (let j = 0; j <= trail; j++) {
      let tau, e, th;
      if (loop) { tau = 0.5; e = 0; th = L.ph + i * dth + L.dir * (k / L.loop) * TAU; }
      else {
        tau = (k - i * stag - j * gap) / span;
        if (tau <= 0 || tau >= 1) continue;
        e = L.ease === 1 ? 1 - (1 - tau) * (1 - tau) : L.ease === 2 ? tau * tau : tau;
        th = L.ph + seed + i * dth + w * e;
      }
      const z = Math.sin(th), c = Math.cos(th);
      if ((z >= 0) !== front) continue;
      if (wxState.n >= WX_CAP && j > 0) break;
      if (wxState.n >= WX_CAP + 60) { if (WXQ_N) wxFlush(ctx); ctx.globalAlpha = 1; return; }
      const r = (R0 + dR * e) * (1 + (j1 - 0.5) * 0.3 * L.jit);
      const hh = B.H * L.h[0] + dH * e + (loop ? (j2 - 0.5) * B.H * 0.75 * L.jit + Math.sin(k * 1.7 + i * 2.1) * 2 : (j2 - 0.5) * B.H * 0.5 * L.jit);
      const x = B.x + c * r, y = B.y - hh + z * r * WX_TILT;
      // in and out; a trail thins and fades behind its head; the far side is dimmer and a little smaller
      let a = loop ? 1 : Math.min(1, tau / 0.14, (1 - tau) / 0.25);
      const tk = trail ? j / (trail + 1) : 0;
      a *= (1 - tk * tk) * (front ? 1 : 0.6) * alpha * L.a;
      if (a <= 0.02) continue;
      // a streak seen end-on, where its path turns away at the body's side, is shorter: drawn smaller there
      const s = sc * (1 + 0.2 * z) * (1 - tk * 0.5) * (L.face === 't' ? 0.5 + 0.5 * Math.abs(z) : 1);
      const dw = iw * s, dh = ih * s;
      const lit = j && tail ? tail : img, body = j && tailB ? tailB : body0;
      wxState.n++;
      let ang = 0;
      if (L.face === 't') ang = Math.atan2(-dH + c * r * WX_TILT * w + z * dR * WX_TILT, -z * r * w + c * dR);
      else if (L.face === 's') ang = j3 * TAU + (loop ? k * 0.8 : tau * (3 + j1 * 4)) * (j2 > 0.5 ? 1 : -1);
      if (L.add) { // light waits its turn: the whole layer's bodies are laid first, then its light (wxFlush)
        const q = WXQ_N * 6;
        WXQ[q] = x; WXQ[q + 1] = y; WXQ[q + 2] = ang; WXQ[q + 3] = dw; WXQ[q + 4] = dh; WXQ[q + 5] = a;
        WXQ_LIT[WXQ_N] = lit; WXQ_BODY[WXQ_N] = body || null;
        if (++WXQ_N === WXQ_MAX) wxFlush(ctx);
      } else {
        ctx.globalAlpha = a;
        wxStamp(ctx, img, x, y, ang, dw, dh);
      }
    }
  }
  if (WXQ_N) wxFlush(ctx);
  ctx.globalAlpha = 1;
}
// one sprite, turned about its middle
function wxStamp(ctx, img, x, y, ang, dw, dh) {
  if (!ang) { ctx.drawImage(img, x - dw / 2, y - dh / 2, dw, dh); return; }
  const ca = Math.cos(ang), sa = Math.sin(ang);
  ctx.transform(ca, sa, -sa, ca, x, y);
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.transform(ca, -sa, sa, ca, -(ca * x + sa * y), -(-sa * x + ca * y)); // and back
}
// The light of a layer, held until all of it is known so the canvas changes its blending twice a layer
// and not twice a sprite: every body first (see wxBodied), then every light over them.
const WXQ_MAX = 96, WXQ = typeof Float32Array !== 'undefined' ? new Float32Array(WXQ_MAX * 6) : [], WXQ_LIT = new Array(WXQ_MAX).fill(null), WXQ_BODY = new Array(WXQ_MAX).fill(null);
let WXQ_N = 0, WXQ_B = 0.7;
function wxFlush(ctx) {
  const n = WXQ_N;
  WXQ_N = 0;
  if (WXQ_BODY[0]) {
    for (let i = 0, q = 0; i < n; i++, q += 6) {
      if (!WXQ_BODY[i]) continue;
      ctx.globalAlpha = WXQ[q + 5] * WXQ_B;
      wxStamp(ctx, WXQ_BODY[i], WXQ[q], WXQ[q + 1], WXQ[q + 2], WXQ[q + 3], WXQ[q + 4]);
    }
    ctx.globalCompositeOperation = 'lighter';
  }
  for (let i = 0, q = 0; i < n; i++, q += 6) {
    ctx.globalAlpha = WXQ[q + 5];
    wxStamp(ctx, WXQ_LIT[i], WXQ[q], WXQ[q + 1], WXQ[q + 2], WXQ[q + 3], WXQ[q + 4]);
    WXQ_LIT[i] = WXQ_BODY[i] = null;
  }
  ctx.globalCompositeOperation = 'source-over';
}

// Soft light, drawn once per colour into a small canvas: a glow (bright in the middle) and a shell
// (a bubble: clear in the middle, bright at its rim).
const WX_GLOW = {};
const WX_STROKE = {}; // 'r,g,b' -> 'rgb(r,g,b)', built once per colour
function wxLight(rgb, shell) {
  const key = (shell ? 's' : 'g') + rgb;
  if (WX_GLOW[key] !== undefined) return WX_GLOW[key];
  if (typeof document === 'undefined') return (WX_GLOW[key] = null);
  const cv = document.createElement('canvas'); cv.width = cv.height = 96;
  const cx = cv.getContext('2d');
  if (!cx) return (WX_GLOW[key] = null);
  const g = cx.createRadialGradient(48, 48, 0, 48, 48, 48);
  if (shell) { g.addColorStop(0, `rgba(${rgb},0.03)`); g.addColorStop(0.6, `rgba(${rgb},0.08)`); g.addColorStop(0.84, `rgba(${rgb},0.26)`); g.addColorStop(0.93, `rgba(${rgb},0.7)`); g.addColorStop(0.965, 'rgba(255,255,255,0.8)'); g.addColorStop(1, `rgba(${rgb},0)`); }
  else { g.addColorStop(0, `rgba(${rgb},0.5)`); g.addColorStop(0.45, `rgba(${rgb},0.2)`); g.addColorStop(1, `rgba(${rgb},0)`); }
  cx.fillStyle = g; cx.fillRect(0, 0, 96, 96);
  return (WX_GLOW[key] = cv);
}

// A ward as a volume: the far half of its shell behind the body (the whole bubble, which the body then
// covers), and in front only a thin sheen: a faint film, the rim's near edge and a highlight.
function wxShell(ctx, B, rgb, front, alpha) {
  const cv = wxLight(rgb, true);
  if (!cv) return;
  const rx = Math.max(B.R * 1.2, B.H * 0.36), ry = B.H * 0.6, cy = B.y - B.H * 0.5;
  const pulse = wxState.few ? 1 : 0.92 + 0.08 * Math.sin(Game.t * 3.2);
  if (!front) { ctx.globalAlpha = alpha * pulse; ctx.drawImage(cv, B.x - rx, cy - ry, rx * 2, ry * 2); ctx.globalAlpha = 1; return; }
  ctx.globalAlpha = alpha * 0.14; ctx.drawImage(cv, B.x - rx, cy - ry, rx * 2, ry * 2);
  ctx.globalAlpha = alpha * 0.7; ctx.strokeStyle = WX_STROKE[rgb] || (WX_STROKE[rgb] = 'rgb(' + rgb + ')'); ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(B.x, cy, rx * 0.97, ry * 0.97, 0, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke(); // the near rim, under the waist
  ctx.globalAlpha = alpha * 0.6; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(B.x, cy, rx * 0.8, ry * 0.82, 0, 1.12 * Math.PI, 1.36 * Math.PI); ctx.stroke(); // light caught on its shoulder
  ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
}

// Once a frame, before anything is drawn: new auras give their burst, lasting ones their wisps, and
// finished effects go back to the pool.
function wxBegin() {
  const S = wxState, t = Game.t;
  wxPaceTick();
  S.n = 0; S.few = wxFew();
  S.dt = t >= S.lastT ? Math.min(0.1, t - S.lastT) : 0; S.lastT = t;
  for (const e of WX_POOL) {
    if (!e.on) continue;
    const k = t - e.t0, u = e.u;
    if (k < 0 || k >= e.fx.life || !u.alive || (u !== Game.player && Game.units.indexOf(u) < 0)) { e.on = false; e.u = null; }
  }
  wxScan(Game.player);
  for (const u of Game.units) if (u.alive && u.auras && u.auras.length) wxScan(u);
}
function wxScan(u) {
  if (!u || !u.alive || !u.auras) return;
  const dt = wxState.dt;
  for (const a of u.auras) {
    const w = WX_AURA[a.id];
    if (!w) continue;
    if (w.add && WX_SEEN && !WX_SEEN.has(a)) { WX_SEEN.add(a); if (a.el < 0.25) wxSpawn(u, w.add); }
    if (w.tick && !wxState.few) {
      const per = w.every || a.tick;
      if (per > 0 && a.el > 0.3 && Math.floor(a.el / per) !== Math.floor((a.el - dt) / per)) wxSpawn(u, w.tick);
    }
  }
}
// what a unit's auras keep around it, far half or near half
function wxDrawHolds(ctx, u, front) {
  let B = null, shell = false, holds = 0;
  for (const a of u.auras) {
    const w = WX_AURA[a.id] || ((a.absorb > 0 || (a.flags && a.flags.immune)) ? WX_SHELL_ANY : null);
    if (!w || !(w.hold || w.shell)) continue;
    if (!B) B = wxBody(u);
    const al = Math.min(1, a.el / 0.35, a.dur / 0.4) * B.a;
    if (al <= 0) continue;
    if (w.shell && !shell) { shell = true; wxShell(ctx, B, w.shell, front, al); }
    if (w.hold && holds < 2 && WX_FX[w.hold]) {
      holds++;
      const L = WX_FX[w.hold].L[0];
      wxDrawLayer(ctx, B, L, a.el + holds, front, al, 0.37 * holds, w.charges ? Math.max(1, a.charges | 0) : wxState.few ? Math.ceil(L.n / 2) : 0);
    }
  }
}
// true when wxDrawHolds draws the shell or charges of this unit (the code-drawn ones then stay away)
function wxHolds() { return !!WX_IMG.st_gold; }

// The far half (front false) or the near half of everything around the hero (hero true) or around
// everyone else. Render.frame calls it four times, either side of the creatures and of the hero.
function wxDraw(ctx, front, hero) {
  if (!WX_IMG.st_gold) return;
  const p = Game.player;
  ctx.save();
  if (hero) { if (p.alive && p.auras.length) wxDrawHolds(ctx, p, front); }
  else for (const u of Game.units) if (u.alive && u.auras && u.auras.length) wxDrawHolds(ctx, u, front);
  for (const e of WX_POOL) {
    if (!e.on || (e.u === p) !== hero) continue;
    const fx = e.fx, k = (Game.t - e.t0) / fx.life;
    if (k < 0 || k >= 1) continue;
    const B = wxBody(e.u);
    if (!front && fx.glow && !wxState.few) { // a soft light on the body and the ground while it plays
      const cv = wxLight(fx.glow, false), a = Math.sin(k * Math.PI) * B.a;
      if (cv) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.7; ctx.drawImage(cv, B.x - B.R * 1.75, B.y - B.H * 1.05, B.R * 3.5, B.H * 1.2);
        ctx.globalAlpha = a * 0.8; ctx.drawImage(cv, B.x - B.R * 2.4, B.y - B.R * 0.55, B.R * 4.8, B.R * 1.1);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
    }
    for (const L of fx.L) wxDrawLayer(ctx, B, L, k, front, fx.solid ? 1 : B.a, e.seed, 0);
  }
  ctx.restore();
}
