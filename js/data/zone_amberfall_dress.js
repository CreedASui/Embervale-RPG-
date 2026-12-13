'use strict';
// Amberfall Wolds, dressed: its decoration sets and where they stand, and what lives on its backdrops
// (js/data/zone_amberfall.js is the zone itself). Loaded right after js/data/life.js: it adds to the
// tables of js/data/decor.js and js/data/life.js.

Object.assign(DECOR_SETS, {
  amberwood: { leafpile: [30, 'bfm'], sapling: [90, 'bm'], log: [40, 'bm'], gourds: [32, 'bfm'], lantern: [96, 'bm'], bracken: [48, 'bfm'] },
  sapgrove: { stump: [56, 'bm'], bucket: [46, 'b'], rack: [60, 'b'], roots: [40, 'bfm'], resin: [36, 'bm'] },
  fells: { wall: [36, 'bm'], heather: [34, 'bfm'], birch: [92, 'bm'], gate: [54, 'bm'], cairn: [50, 'b'] },
  henge: { stone: [72, 'bm'], charm: [86, 'bm'], bowl: [40, 'b'], shrine: [80, 'b1'] },
  lantern: { pole: [100, 'b'], press: [70, 'b1'], apples: [38, 'bm'], hay: [44, 'bm'], cart: [56, 'bm'], pumpkins: [36, 'bm'] },
});
Object.assign(DECOR_SETS.set, { covencamp: [100, 'x'], hayrick: [110, 'x'] });
Object.assign(DECOR_ASPECT, {
  amberwood_bracken: 1.344, amberwood_gourds: 1.494, amberwood_lantern: 0.636, amberwood_leafpile: 2.15, amberwood_log: 2.059, amberwood_sapling: 0.743,
  sapgrove_bucket: 0.569, sapgrove_rack: 1.053, sapgrove_roots: 1.4, sapgrove_stump: 1.144, sapgrove_resin: 1.212,
  fells_birch: 0.748, fells_cairn: 1.066, fells_gate: 1.353, fells_heather: 1.374, fells_wall: 1.805,
  henge_bowl: 1.24, henge_charm: 0.43, henge_shrine: 0.636, henge_stone: 0.785,
  lantern_apples: 1.141, lantern_cart: 1.556, lantern_hay: 1.415, lantern_pole: 0.507, lantern_press: 0.919, lantern_pumpkins: 1.344,
  set_covencamp: 1.202, set_hayrick: 1.005,
});
Object.assign(DECOR_BG, {
  autumn: { use: ['amberwood', 'forest_toadstool', 'forest_boulder'], front: 30, rise: 3 },
  sapgrove: { use: ['sapgrove', 'amberwood_leafpile', 'amberwood_bracken', 'forest_toadstool'], front: 22, rise: 3 },
  fells: { use: ['fells', 'amberwood_bracken', 'amberwood_leafpile'], front: 28, rise: 3 },
  henge: { use: ['henge', 'amberwood_leafpile', 'amberwood_bracken', 'fells_heather'], front: 22, rise: 2 },
  amberheart: { use: ['sapgrove_stump', 'sapgrove_roots', 'sapgrove_bucket', 'sapgrove_resin', 'henge_charm', 'henge_bowl', 'temple_ferns'], front: 0, n: 0.8 },
  town_lantern: { use: ['lantern', 'town_barrel', 'town_bench', 'amberwood_leafpile'], front: 24, keep: [[735, 865]] },
});
Object.assign(DECOR_SCREEN, {
  af1: { not: ['amberwood_lantern'] },   // the waylamps the reeve wants lit stand here
  af3: { not: ['sapgrove_bucket'] },     // and here the coven's taps
  af4: { place: [['set_hayrick', 733]] },
  af5: { place: [['set_covencamp', 105]], not: ['henge_charm'] },
});

// what lives there
Object.assign(LIFE_SPR, { leaf_birch: [8.25, 10.5, 0.5, 0.5], amber_mote: [6.0, 6.5, 0.5, 0.5],
  squirrel1: [12.25, 11.25, 0.8, 1.0], squirrel2: [15.75, 10.25, 0.84, 1.0], squirrel3: [17.75, 8.75, 0.86, 1.0], squirrel4: [14.5, 10.75, 0.83, 1.0] });
Object.assign(DECOR_PERCH, { amberwood_log: [0.45, 0.12], sapgrove_stump: [0.45, 0.05], fells_wall: [0.45, 0.06], fells_gate: [0.18, 0.03], fells_cairn: [0.52, 0.02], henge_stone: [0.5, 0.02] });
Object.assign(DECOR_LIGHT, { amberwood_lantern: [0.81, 0.43, 'warm'], lantern_pole: [0.83, 0.26, 'warm'], henge_shrine: [0.51, 0.41, 'warm'], set_covencamp: [0.49, 0.82, 'warm'],
  sapgrove_resin: [0.55, 0.45, 'warm'] });
// The bracken and the heather bend in the wind only where a plant keeps its foot planted and bends at the
// tips (DECOR_BEND, the fix for the whole painting turning with its cut line); without that they stand still.
if (typeof DECOR_BEND === 'object') {
  Object.assign(DECOR_SWAY, { amberwood_bracken: 1, fells_heather: 1 });
  Object.assign(DECOR_BEND, { amberwood_bracken: [0.42, 0.6], fells_heather: [0.45, 0.55] });
}
Object.assign(DECOR_BLOOM, { fells_heather: 1 });
Object.assign(LIFE_BG, {
  autumn: { fl: [['bfly_o', 2], ['moth', 1]], pe: [['crow', 1], ['sparrow', 1]], fa: [['leaf_maple', 'leaf_dry', 'leaf_birch'], 9], squirrel: 2 },
  sapgrove: { fl: [['bee', 2], ['bfly_o', 1]], pe: [['sparrow', 2]], fa: [['leaf_maple', 'leaf_birch'], 7], ri: [['amber_mote'], 5], squirrel: 1 },
  fells: { pe: [['crow', 2]], cr: [['crow', 2, 60, 170, 0.55]], fa: [['leaf_dry', 'leaf_birch'], 4] },
  henge: { fl: [['firefly', 5], ['moth', 1]], pe: [['crow', 1]], fa: [['leaf_maple'], 6], wisp: 2 },
  amberheart: { ri: [['amber_mote', 'spore'], 8], fl: [['moth', 2]] },
  town_lantern: { fl: [['bfly_o', 2], ['firefly', 4]], pe: [['sparrow', 3]], fa: [['leaf_maple', 'leaf_dry'], 6], smoke: [[158, 190, 0.8], [330, 222, 0.8], [672, 240, 0.7], [787, 195, 0.8]],
    fish: [[745, 855, 442, 0.5, 'fish1']] },   // the mill brook
});
