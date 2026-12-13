'use strict';
// Scenery life: the small painted things that move on a screen (assets/props/lf_<name>.webp, SpriteCook).
// Butterflies and bees over the flowers, birds that cross the sky or sit on a stone until someone
// comes near, crabs, frogs, bats, will-o-wisps, falling leaves and petals, rising embers and motes,
// gusts of snow, chimney smoke, a fish leaping; grass that leans in the wind and bends under a runner,
// and the living light of lanterns and braziers. What a screen holds is worked out here from its id
// alone (the same on every visit); js/render/life.js moves and draws it.
// All of it is scenery: nothing here can be targeted, named, picked up or walked on.

// Every sprite: [width, height in game units, anchor x, anchor y as fractions of the image]. The anchor
// is the head of a flyer (so its body holds still while the wings beat), the feet of a walker, the
// middle of anything else. Written by the art pipeline.
const LIFE_SPR = { bfly_o1: [11.2, 11.8, 0.89, 0.56], bfly_o2: [11.0, 9.5, 0.88, 0.41], bfly_o3: [12.5, 6.8, 0.89, 0.19], bfly_o4: [11.2, 8.0, 0.89, 0.11], bfly_b1: [11.0, 12.2, 0.88, 0.58], bfly_b2: [10.5, 10.5, 0.88, 0.47], bfly_b3: [12.5, 7.2, 0.88, 0.23], bfly_b4: [11.0, 8.0, 0.88, 0.12], moth1: [10.0, 11.2, 0.85, 0.52], moth2: [12.0, 7.8, 0.85, 0.35], bee1: [8.0, 8.2, 0.85, 0.54], bee2: [8.0, 5.8, 0.85, 0.34], dfly1: [18.0, 17.2, 0.87, 0.72], dfly2: [18.0, 8.8, 0.87, 0.45], sparrow_f1: [16.0, 17.0, 0.86, 0.57], sparrow_f2: [15.8, 14.0, 0.85, 0.52], sparrow_f3: [16.0, 8.8, 0.86, 0.27], sparrow_f4: [15.8, 12.0, 0.86, 0.14], gull_f1: [23.2, 26.0, 0.87, 0.7], gull_f2: [22.8, 20.8, 0.86, 0.64], gull_f3: [28.0, 11.2, 0.86, 0.39], gull_f4: [23.8, 17.5, 0.86, 0.2], crow_f1: [22.2, 22.0, 0.87, 0.63], crow_f2: [22.0, 19.0, 0.87, 0.58], crow_f3: [23.0, 10.8, 0.87, 0.39], crow_f4: [21.8, 16.0, 0.86, 0.15], bat1: [17.0, 20.2, 0.87, 0.61], bat2: [15.5, 17.8, 0.87, 0.55], bat3: [19.0, 12.8, 0.87, 0.43], bat4: [16.0, 14.8, 0.88, 0.21], sparrow_g1: [14.0, 11.5, 0.46, 1.0], sparrow_g2: [15.0, 7.8, 0.61, 1.0], sparrow_g3: [13.8, 11.0, 0.49, 1.0], sparrow_g4: [16.0, 16.8, 0.86, 0.55], gull_g1: [23.0, 18.2, 0.62, 1.0], gull_g2: [22.2, 23.5, 0.58, 1.0], gull_g3: [22.5, 17.8, 0.61, 1.0], gull_g4: [22.8, 27.2, 0.84, 0.51], crow_g1: [19.0, 15.8, 0.39, 1.0], crow_g2: [19.8, 11.0, 0.64, 1.0], crow_g3: [20.8, 14.0, 0.47, 1.0], crow_g4: [20.5, 24.8, 0.86, 0.56], crab1: [16.0, 12.8, 0.48, 1.0], crab2: [16.8, 14.2, 0.34, 1.0], crab3: [18.0, 14.2, 0.33, 1.0], crab4: [18.2, 13.2, 0.43, 1.0], frog1: [12.0, 10.0, 0.45, 1.0], frog2: [19.2, 12.8, 0.54, 0.41], leaf_oak: [9.0, 11.2, 0.49, 0.44], leaf_willow: [8.5, 11.0, 0.63, 0.55], leaf_maple: [9.5, 10.0, 0.46, 0.51], leaf_dry: [9.0, 9.8, 0.45, 0.47], leaf_jungle: [11.0, 12.8, 0.52, 0.48], petal_pink: [6.0, 6.0, 0.47, 0.47], petal_white: [6.0, 6.5, 0.46, 0.48], seed: [8.0, 10.5, 0.47, 0.36], feather: [10.0, 11.8, 0.54, 0.5], ember: [4.8, 6.5, 0.53, 0.51], cinder: [6.0, 7.2, 0.51, 0.5], ash: [7.0, 7.8, 0.51, 0.5], spore: [6.0, 7.0, 0.48, 0.44], star: [8.8, 10.0, 0.48, 0.5], shard: [5.0, 7.8, 0.51, 0.49], firefly: [8.5, 8.2, 0.58, 0.46], wisp1: [11.0, 20.5, 0.5, 0.7], wisp2: [9.8, 20.2, 0.48, 0.7], wisp3: [11.8, 19.8, 0.5, 0.7], wisp4: [10.5, 19.8, 0.53, 0.7], smoke1: [14.0, 14.8, 0.47, 0.5], smoke2: [19.0, 22.2, 0.49, 0.51], smoke3: [21.5, 30.2, 0.48, 0.51], smoke4: [27.2, 36.0, 0.51, 0.46], splash1: [11.5, 13.8, 0.5, 1.0], splash2: [20.0, 18.0, 0.47, 1.0], splash3: [9.2, 20.2, 0.62, 1.0], ripple: [17.0, 7.2, 0.52, 0.45], fish1: [9.0, 18.0, 0.46, 0.42], fish2: [9.0, 16.0, 0.56, 0.5], carp: [9.0, 16.0, 0.41, 0.41], pennant1: [45.9, 112.7, 0.49, 1.0], pennant2: [50.0, 113.2, 0.48, 1.0], pennant3: [47.3, 113.2, 0.48, 1.0], pennant4: [45.5, 113.2, 0.5, 1.0], marker1: [44.1, 92.3, 0.24, 1.0], marker2: [43.2, 92.3, 0.25, 1.0], marker3: [49.1, 92.3, 0.22, 1.0], marker4: [36.8, 92.3, 0.29, 1.0], snow_curl: [16.0, 15.5, 0.53, 0.46], snow_streak: [63.8, 27.2, 0.5, 0.51] };
Object.assign(LIFE_SPR, { lizard1: [25.0, 11.5, 0.5, 1], lizard2: [22.0, 11.8, 0.5, 1], lizard3: [25.0, 8.8, 0.5, 1], lizard4: [29.8, 6.8, 0.5, 1], sand_curl: [20.0, 12.8, 0.5, 0.5], sand_streak: [64.0, 11.2, 0.5, 0.5] });   // Starscar Dunes
const DECOR_PERCH = { meadow_milestone: [0.48, 0.01], meadow_fence: [0.24, 0.25], meadow_stump: [0.33, 0.03], meadow_boulder: [0.54, 0.01], meadow_cairn: [0.52, 0.01], orchard_gatepost: [0.31, 0.01], orchard_wall: [0.25, 0.01], savanna_boulder: [0.38, 0.01], savanna_cairn: [0.5, 0.02], forest_stump: [0.41, 0.02], forest_boulder: [0.52, 0.01], forest_stake: [0.59, 0.01], graveyard_headstone: [0.38, 0.01], graveyard_cross: [0.46, 0.01], graveyard_angel: [0.33, 0.01], barrows_stone: [0.53, 0.01], barrows_marker: [0.57, 0.02], beach_rock: [0.38, 0.02], beach_post: [0.55, 0.01], beach_barrel: [0.57, 0.01], beach_anchor: [0.74, 0.11], swamp_post: [0.56, 0.02], swamp_stump: [0.55, 0.02], swamp_boulder: [0.35, 0.01], snow_cairn: [0.52, 0.01], snow_marker: [0.24, 0.01], snow_boulder: [0.45, 0.01], tundra_stone: [0.53, 0.01], town_barrel: [0.45, 0.0], town_crates: [0.4, 0.01], town_hay: [0.5, 0.03], set_skeleton: [0.49, 0.16], set_menhir: [0.25, 0.0], set_boat: [0.39, 0.05], town_well: [0.25, 0.01], port_nets: [0.4, 0.11], set_wagon: [0.31, 0.01], orchard_barrel: [0.49, 0.01] };
const DECOR_LIGHT = { town_lamp: [0.75, 0.35, 'warm'], swamp_lantern: [0.76, 0.48, 'green'], graveyard_lantern: [0.73, 0.57, 'cool'], hold_lantern: [0.65, 0.49, 'warm'], cave_lantern: [0.77, 0.48, 'warm'], cave_torch: [0.52, 0.19, 'warm'], stilts_lantern: [0.8, 0.54, 'green'], forge_lamp: [0.62, 0.43, 'warm'], forge_brazier: [0.5, 0.14, 'warm'], lodge_lamp: [0.78, 0.42, 'warm'], skyport_lamp: [0.82, 0.4, 'cool'], canopy_lamp: [0.66, 0.32, 'warm'], tents_torch: [0.5, 0.1, 'warm'], citadel_brazier: [0.5, 0.14, 'warm'], citadel_candles: [0.52, 0.13, 'warm'], crypt_candelabra: [0.5, 0.14, 'cool'], rift_brazier: [0.5, 0.2, 'cool'], astral_brazier: [0.5, 0.12, 'cool'], zigg_brazier: [0.6, 0.1, 'warm'], sky_lantern: [0.52, 0.57, 'cool'], village_shrine: [0.54, 0.36, 'warm'], barrows_bowl: [0.5, 0.25, 'cool'] };
// Starscar Dunes: perches, the oasis lamps, the grass that leans and the flowering cactus
Object.assign(DECOR_PERCH, { dunes_boulder: [0.47, 0.01], dunes_urn: [0.61, 0.02], halimar_column: [0.59, 0.02], halimar_tablet: [0.53, 0.01], arches_hoodoo: [0.59, 0.01], crater_meteorite: [0.64, 0.01] });
DECOR_LIGHT.oasis_lamp = [0.73, 0.35, 'warm'];

// Decoration pieces that lean in the wind and bend when someone runs through them (drawn one by one
// by js/render/life.js, not baked into the decoration strip).
const DECOR_SWAY = { meadow_grass: 1, meadow_daisies: 1, meadow_poppies: 1, orchard_dandelions: 1, orchard_lavender: 1, savanna_grass: 1, savanna_flowers: 1, wallow_reeds: 1,
  forest_fern: 1, forest_bluebells: 1, barrows_thistles: 1, beach_grass: 1, swamp_reeds: 1, swamp_irises: 1, swamp_sedge: 1, stilts_reeds: 1, jungle_grass: 1, jungle_heliconia: 1,
  tundra_heather: 1, sky_grass: 1, sky_bells: 1, sky_cotton: 1, prism_foxglove: 1, temple_ferns: 1 };
// How each of them bends: [the share of its height, from the ground up, that stays still; how far the
// rest gives]. The painting's foot never moves, and the bend grows with height, so tall blades, reed
// heads and flower spikes move most and a leafy clump barely at all. Unlisted: DECOR_BEND_DEF.
const DECOR_BEND_DEF = [0.3, 1];
const DECOR_BEND = { meadow_grass: [0.22, 1], meadow_daisies: [0.4, 0.6], meadow_poppies: [0.4, 0.65], orchard_dandelions: [0.3, 1], orchard_lavender: [0.42, 0.8],
  savanna_grass: [0.25, 0.95], savanna_flowers: [0.45, 0.55], wallow_reeds: [0.22, 1], forest_fern: [0.45, 0.55], forest_bluebells: [0.42, 0.7], barrows_thistles: [0.25, 0.9],
  beach_grass: [0.25, 1], swamp_reeds: [0.22, 1], swamp_irises: [0.42, 0.7], swamp_sedge: [0.25, 1], stilts_reeds: [0.6, 0.12], jungle_grass: [0.3, 0.9],
  jungle_heliconia: [0.38, 0.75], tundra_heather: [0.45, 0.55], sky_grass: [0.28, 1], sky_bells: [0.28, 0.9], sky_cotton: [0.28, 0.9], prism_foxglove: [0.3, 0.8], temple_ferns: [0.5, 0.55] };
DECOR_SWAY.dunes_grass = 1;   // Starscar Dunes
DECOR_BEND.dunes_grass = [0.25, 0.95];   // (a tall desert grass, painted like savanna_grass: it bends the same)
// Decoration pieces whose cloth moves: their painted frames (LIFE_SPR), in playing order, and frames a second.
const DECOR_ANIM = { tents_pennant: [['pennant1', 'pennant2', 'pennant3', 'pennant4', 'pennant3', 'pennant2'], 4.5], snow_marker: [['marker4', 'marker1', 'marker2', 'marker3', 'marker2', 'marker1'], 6] };
// Flowers: butterflies and bees keep to them.
const DECOR_BLOOM = { meadow_daisies: 1, meadow_poppies: 1, orchard_dandelions: 1, orchard_lavender: 1, orchard_skep: 1, orchard_blackberry: 1, savanna_flowers: 1, forest_bluebells: 1,
  swamp_irises: 1, jungle_heliconia: 1, jungle_hibiscus: 1, sky_bells: 1, sky_roses: 1, sky_cotton: 1, prism_foxglove: 1, town_planter: 1, skyport_planter: 1, barrows_thistles: 1, tundra_heather: 1 };
DECOR_BLOOM.dunes_bulb = 1;   // Starscar Dunes: the cactus in flower

// The animals. frames: flight or walk frames; size is in LIFE_SPR.
const LIFE_KIND = {
  bfly_o: { frames: ['bfly_o1', 'bfly_o2', 'bfly_o3', 'bfly_o4', 'bfly_o3', 'bfly_o2'], fps: 11, rx: 34, ry: 14, w: 0.5 },
  bfly_b: { frames: ['bfly_b1', 'bfly_b2', 'bfly_b3', 'bfly_b4', 'bfly_b3', 'bfly_b2'], fps: 10, rx: 40, ry: 16, w: 0.45 },
  moth: { frames: ['moth1', 'moth2'], fps: 9, rx: 26, ry: 14, w: 0.55, glow: 'cool' },
  bee: { frames: ['bee1', 'bee2'], fps: 22, rx: 16, ry: 7, w: 1.1 },
  dfly: { frames: ['dfly1', 'dfly2'], fps: 24, rx: 60, ry: 12, w: 0.28, dart: 1 },
  firefly: { frames: ['firefly'], fps: 1, rx: 30, ry: 16, w: 0.32, blink: 1, glow: 'green' },
  wisp: { frames: ['wisp1', 'wisp2', 'wisp3', 'wisp4'], fps: 7, rx: 20, ry: 7, w: 0.22, glow: 'cool', upright: 1 },
  sparrow: { stand: 'sparrow_g1', peck: 'sparrow_g2', hop: 'sparrow_g3', rise: 'sparrow_g4', fly: ['sparrow_f1', 'sparrow_f2', 'sparrow_f3', 'sparrow_f4', 'sparrow_f3', 'sparrow_f2'], fps: 16, v: 120 },
  gull: { stand: 'gull_g1', peck: 'gull_g2', hop: 'gull_g3', rise: 'gull_g4', fly: ['gull_f1', 'gull_f2', 'gull_f3', 'gull_f4', 'gull_f3', 'gull_f2'], fps: 9, v: 100, walk: 1 },
  crow: { stand: 'crow_g1', peck: 'crow_g2', hop: 'crow_g3', rise: 'crow_g4', fly: ['crow_f1', 'crow_f2', 'crow_f3', 'crow_f4', 'crow_f3', 'crow_f2'], fps: 10, v: 105 },
  bat: { fly: ['bat1', 'bat2', 'bat3', 'bat4', 'bat3', 'bat2'], fps: 14, v: 95 },
};

// What lives on each painted backdrop (the key is decorKey(sc)).
//   fl: flutterers [kind, how many]            pe: birds that sit until someone comes near [kind, how many]
//   cr: flyers crossing the view [kind, how many, top, bottom, scale]
//   crab, frog, wisp, gust, sandgust, lizard: how many    fa: falling [[sprites], how many]
//   ri: rising glowing motes [[sprites], how many]
//   smoke: chimneys [x, y, size, dark] and fish: water [x1, x2, y, scale, sprite], both in the painting's
//   own 960 x 540 coordinates.
const LIFE_BG = {
  meadow: { fl: [['bfly_o', 3], ['bee', 2]], pe: [['sparrow', 2]], cr: [['sparrow', 2, 70, 190, 0.6]], fa: [['seed'], 3] },
  orchard: { fl: [['bee', 4], ['bfly_o', 2]], pe: [['sparrow', 2]], fa: [['petal_pink', 'petal_white', 'petal_pink'], 9] },
  savanna: { fl: [['bfly_o', 1]], pe: [['crow', 2]], cr: [['crow', 2, 60, 170, 0.55]], fa: [['leaf_dry'], 3, 1] },
  wallow: { fl: [['dfly', 2]], pe: [['crow', 1]], frog: 2, cr: [['crow', 1, 60, 170, 0.55]] },
  forest: { fl: [['bfly_b', 1], ['moth', 1]], pe: [['sparrow', 2]], fa: [['leaf_oak', 'leaf_willow', 'leaf_oak', 'leaf_maple'], 7] },
  forest_river: { fl: [['dfly', 2], ['bfly_b', 1]], pe: [['sparrow', 1]], fa: [['leaf_oak', 'leaf_willow'], 6] },
  graveyard: { pe: [['crow', 3]], cr: [['bat', 2, 90, 250, 0.8]], fa: [['leaf_dry', 'leaf_maple'], 5], wisp: 1 },
  barrows: { pe: [['crow', 2]], wisp: 4, fa: [['leaf_dry'], 4] },
  crypt: { cr: [['bat', 2, 110, 300, 0.85]], fl: [['moth', 1]] },
  beach: { pe: [['gull', 2]], cr: [['gull', 2, 60, 200, 0.6]], crab: 2, fish: [[220, 600, 398, 0.55, 'fish1']] },
  shoals: { pe: [['gull', 2]], cr: [['gull', 2, 60, 190, 0.6]], crab: 3 },
  hold: { fl: [['moth', 2]] },
  swamp: { fl: [['firefly', 7], ['dfly', 2]], frog: 2 },
  rotwood: { fl: [['firefly', 5]], frog: 1, ri: [['spore'], 10] },
  temple: { fl: [['moth', 2]], ri: [['spore'], 5] },
  volcanic: { ri: [['ember', 'ember', 'cinder'], 10], fa: [['ash'], 6] },
  glass: { ri: [['ember', 'shard', 'ember'], 9], fa: [['ash'], 5] },
  jungle: { fl: [['bfly_b', 3], ['dfly', 1]], fa: [['leaf_jungle', 'leaf_willow'], 5] },
  zigg: { fl: [['bfly_b', 2], ['bfly_o', 1]], fa: [['leaf_jungle', 'leaf_willow'], 4] },
  falls: { fl: [['bfly_b', 2], ['dfly', 2]], fa: [['leaf_jungle', 'petal_pink'], 4], fish: [[340, 690, 413, 0.6, 'fish1']] },
  sunken: { fl: [['moth', 2]], ri: [['spore'], 6] },
  snow: { pe: [['crow', 1]], cr: [['crow', 1, 70, 180, 0.5]], gust: 3 },
  tundra: { pe: [['crow', 2]], gust: 3 },
  cave: { cr: [['bat', 3, 110, 300, 0.9]], fl: [['moth', 1]] },
  citadel: { cr: [['bat', 2, 100, 280, 0.85]], fa: [['ash'], 5] },
  sky: { fl: [['moth', 3]], ri: [['star'], 7], fa: [['petal_white', 'feather'], 4] },
  prism: { fl: [['moth', 2], ['bfly_b', 2]], ri: [['shard', 'star'], 8] },
  astral: { ri: [['star', 'star', 'shard'], 12] },
  rift: { ri: [['shard', 'star'], 8], fa: [['ash'], 4] },
  town_abbey: { fl: [['bfly_o', 3], ['bee', 1]], pe: [['sparrow', 4]], cr: [['sparrow', 2, 60, 170, 0.6]], smoke: [[208, 233, 1], [936, 228, 1]] },
  town_village: { fl: [['bfly_b', 1], ['firefly', 4]], pe: [['sparrow', 3]], fa: [['leaf_oak', 'leaf_willow'], 7], smoke: [[293, 208, 1], [713, 232, 0.9], [500, 257, 0.5]], fish: [[650, 810, 425, 0.6, 'carp']] },
  town_port: { pe: [['gull', 4]], cr: [['gull', 3, 50, 190, 0.6]], crab: 2, fish: [[270, 650, 415, 0.6, 'fish1']] },
  town_tents: { pe: [['crow', 2]], cr: [['crow', 2, 50, 150, 0.55]], fa: [['leaf_dry'], 4, 1], ri: [['ember'], 8, [[150, 318], [745, 328]]] },
  town_stilts: { fl: [['firefly', 8], ['dfly', 2]], frog: 2, fish: [[310, 610, 408, 0.6, 'fish1']] },
  town_forge: { ri: [['ember', 'ember', 'cinder'], 12], fa: [['ash'], 6] },
  town_lodge: { pe: [['crow', 2]], gust: 3, smoke: [[332, 235, 1], [198, 265, 0.7], [252, 270, 0.7], [800, 260, 0.9], [467, 315, 0.6]] },
  town_skyport: { fl: [['moth', 3]], pe: [['sparrow', 3]], ri: [['star'], 8] },
  town_canopy: { fl: [['bfly_b', 3], ['bfly_o', 1]], pe: [['sparrow', 3]], fa: [['leaf_jungle', 'leaf_willow'], 6] },
  fish_bv: { fl: [['dfly', 2], ['bfly_o', 2]], fish: [[640, 930, 470, 1, 'fish1']], cr: [['sparrow', 1, 70, 190, 0.6]] },
  fish_sf: { fl: [['dfly', 2]], fish: [[650, 930, 466, 1, 'carp']], cr: [['crow', 1, 60, 160, 0.55]] },
  fish_gw: { fl: [['firefly', 6], ['moth', 1]], fish: [[640, 930, 470, 1, 'fish1']] },
  fish_sm: { cr: [['gull', 3, 60, 220, 0.65]], fish: [[640, 930, 472, 1, 'fish1']] },
  fish_df: { fl: [['firefly', 7], ['dfly', 1]], fish: [[620, 930, 466, 1, 'fish1']] },
  fish_cp: { ri: [['ember'], 8], fish: [[640, 900, 472, 1, 'carp']] },
  fish_tb: { fl: [['bfly_b', 2], ['dfly', 2]], fish: [[640, 880, 464, 1, 'carp']] },
  fish_fs: { gust: 2, fish: [[660, 930, 472, 1, 'fish1']] },
  fish_sr: { fl: [['moth', 2]], ri: [['star'], 7], fish: [[660, 930, 472, 1, 'fish1']] },
};
// The Starscar: crows over the dunes, sand blowing across the view, lizards dashing over the sand.
Object.assign(LIFE_BG, {
  dunes: { pe: [['crow', 1]], cr: [['crow', 2, 60, 170, 0.5]], sandgust: 3, lizard: 2 },
  crater: { ri: [['star', 'shard'], 9], fa: [['ash'], 3], lizard: 1 },
  arches: { pe: [['crow', 2]], sandgust: 2, lizard: 2 },
  halimar: { fl: [['moth', 1]], ri: [['shard'], 4], sandgust: 2, lizard: 1 },
  observatory: { ri: [['star', 'shard'], 10], cr: [['bat', 2, 110, 300, 0.85]] },
  town_oasis: { fl: [['dfly', 3], ['bfly_o', 1]], pe: [['sparrow', 3]], fish: [[330, 690, 405, 0.6, 'fish1']] },
  fish_ss: { fl: [['dfly', 2]], ri: [['star'], 5], fish: [[660, 930, 470, 1, 'fish1']] },   // Starwell Spring, the fishing spot off the Starscar crater
});
const LIFE_MAX = 34;           // the most moving sprites a screen may hold
const LIFE_SPOOK = 62;         // a sitting bird takes off when someone comes this near
const LIFE_SQUIRREL_HI = 740;  // a squirrel on a one-screen map keeps left of this: the touch skill wheel stands over the rest

// Everything living on a screen: a list of plain records, the same on every visit.
//   { t: 'fl', kind, x, y, p1, p2 }           a flutterer and the spot it keeps to
//   { t: 'pe', kind, x, y, flip, on }         a sitting bird (on: the decoration piece it sits on)
//   { t: 'cr', kind, y, s, dir, ph, wait }    a flyer crossing the view
//   { t: 'crab' | 'lizard', x0, x1, y, ph }  { t: 'frog', x, y, d, ph }  { t: 'gust', y, ph, sand }  { t: 'squirrel', x0, x1, y, ph }
//   { t: 'fa' | 'ri', s, x, y, v, ph, k, box } one falling or rising bit (y: where it lands or starts)
//   { t: 'smoke', x, y, s, dark, ph }  { t: 'fish', x1, x2, y, s, spr, ph }
function screenLife(sc) {
  if (sc._life) return sc._life;
  const out = (sc._life = []), cfg = LIFE_BG[decorKey(sc)];
  if (!cfg) return out;
  const W = sc.w || VW, kx = W / VW, wide = W / VW, R = makeRng('life-' + sc.id), dec = screenDecor(sc);
  const n = (c) => Math.max(1, Math.round(c * (wide > 1 ? 1.25 : 1)));
  const keep = decorKeepOut(sc, 'f');
  const free = (x, w) => decorFits(keep, x, w, 99);
  const blooms = dec.back.filter((d) => DECOR_BLOOM[d.id]);
  for (const [kind, c] of cfg.fl || []) {
    const K = LIFE_KIND[kind], low = kind === 'bee' || kind === 'bfly_o' || kind === 'bfly_b';
    for (let i = 0; i < n(c); i++) {
      const b = low && blooms.length ? blooms[(i + R.i(0, 9)) % blooms.length] : null;
      const x = b ? b.x + R.r(-14, 14) : R.r(60, W - 60);
      const y = b ? b.y - b.h - R.r(4, 20) : kind === 'firefly' ? GROUND - R.r(14, 120) : kind === 'dfly' ? GROUND - R.r(26, 70) : GROUND - R.r(30, K.glow ? 150 : 95);
      out.push({ t: 'fl', kind, x: Math.round(x), y: Math.round(y), p1: R.r(0, 6.28), p2: R.r(0, 6.28) });
    }
  }
  // will-o-wisps keep to the old stones
  if (cfg.wisp) {
    const stones = R.shuffle(dec.back.filter((d) => d.h > 44));
    for (let i = 0; i < cfg.wisp; i++) {
      const st = stones.length ? stones[i % stones.length] : null;
      out.push({ t: 'fl', kind: 'wisp', x: Math.round(st ? st.x + R.r(-26, 26) : R.r(80, W - 80)), y: Math.round(GROUND - R.r(22, 52)), p1: R.r(0, 6.28), p2: R.r(0, 6.28) });
    }
  }
  // sitting birds: on a stone, a post or a fence where there is one, else on the grass at the back edge
  const seats = dec.back.filter((d) => DECOR_PERCH[d.id] && d.y - d.h > GROUND - 112), taken = [];
  R.shuffle(seats);
  for (const [kind, c] of cfg.pe || []) {
    for (let i = 0; i < n(c); i++) {
      const d = seats.length && R.chance(0.7) ? seats.pop() : null;
      if (d) {
        const [fx, fy] = DECOR_PERCH[d.id];
        out.push({ t: 'pe', kind, x: Math.round(d.x + (fx - 0.5) * d.w * (d.flip ? -1 : 1)), y: Math.round(d.y - d.h * (1 - fy) + 1), flip: R.chance(0.5), on: d.id });
        continue;
      }
      for (let tries = 0; tries < 12; tries++) {
        const x = Math.round(R.r(40, W - 40));
        if (!free(x, 30) || taken.some((q) => Math.abs(q - x) < 50) || dec.back.some((o) => Math.abs(o.x - x) < o.w / 2 + 12)) continue;
        taken.push(x); out.push({ t: 'pe', kind, x, y: GROUND + 1, flip: R.chance(0.5) }); break;
      }
    }
  }
  for (const [kind, c, top, bottom, s] of cfg.cr || []) for (let i = 0; i < n(c); i++) out.push({ t: 'cr', kind, y: Math.round(R.r(top, bottom)), s: Math.round(s * R.r(0.85, 1.15) * 100) / 100, dir: R.chance(0.5) ? 1 : -1, ph: R.r(0, 1), wait: R.r(4, 11) });
  // no little crabs where crabs are the creatures you fight: they would read as one more of them
  const crabs = (sc.spawns || []).some(([m]) => typeof MOBS === 'object' && MOBS[m] && MOBS[m].arch === 'crab') ? 0 : cfg.crab || 0;
  for (let i = 0; i < n(crabs) && crabs; i++) {
    for (let tries = 0; tries < 12; tries++) {
      const x = Math.round(R.r(60, W - 120)), len = R.r(46, 90);
      if (!free(x + len / 2, len + 20)) continue;
      out.push({ t: 'crab', x0: x, x1: Math.round(x + len), y: GROUND + 2, ph: R.r(0, 1) }); break;
    }
  }
  for (let i = 0; i < n(cfg.frog || 0) && cfg.frog; i++) {
    for (let tries = 0; tries < 12; tries++) {
      const x = Math.round(R.r(60, W - 100));
      if (!free(x + 14, 60) || dec.back.some((o) => Math.abs(o.x - x - 14) < o.w / 2 + 22)) continue;
      out.push({ t: 'frog', x, y: GROUND + 2, d: 28, ph: R.r(0, 1) }); break;
    }
  }
  // squirrels (the Amberfall Wolds): a bounding dash along the ground, a sit, and back again. They are drawn
  // over what stands on the ground (Life.drawGround) and behind the townsfolk and the pieces in front, so they
  // sit clear of those two. On a one-screen map they keep left of the touch skill wheel (x 740 and up is under
  // the buttons on a phone).
  if (cfg.squirrel) {
    const hi = W > VW ? W - 60 : LIFE_SQUIRREL_HI, runs = [], spots = [];   // where one may sit, every 4 px
    const seen = (x) => (sc.npcs || []).every((id) => Math.abs(NPCS[id].x - x) > 34) && dec.front.every((d) => Math.abs(d.x - x) > d.w / 2 + 6);
    for (let x = 60; x <= hi; x += 4) if (seen(x)) spots.push(x);
    for (let i = 0; i < n(cfg.squirrel) && spots.length; i++) {
      for (let tries = 0; tries < 40; tries++) {
        const x = spots[Math.floor(R.r(0, spots.length))], ends = spots.filter((e) => e - x >= 60 && e - x <= 150 && !runs.some(([a, b]) => x < b + 40 && e > a - 40));
        if (!ends.length) continue;
        const e = ends[Math.floor(R.r(0, ends.length))];
        runs.push([x, e]); out.push({ t: 'squirrel', x0: x, x1: e, y: GROUND + 2, ph: R.r(0, 1) }); break;
      }
    }
  }
  for (let i = 0; i < (cfg.gust || 0); i++) out.push({ t: 'gust', y: Math.round(GROUND - R.r(6, 110)), ph: R.r(0, 1) });
  for (let i = 0; i < (cfg.sandgust || 0); i++) out.push({ t: 'gust', y: Math.round(GROUND - R.r(4, 90)), ph: R.r(0, 1), sand: 1 });
  // lizards: a quick dash across open sand, a long still pause, and a dash back
  for (let i = 0; i < n(cfg.lizard || 0) && cfg.lizard; i++) {
    for (let tries = 0; tries < 30; tries++) {
      const x = Math.round(R.r(30, W - 80)), len = R.r(50, 110);
      if (!free(x + len / 2, len + 8) || out.some((a) => a.t === 'lizard' && x < a.x1 + 80 && x + len > a.x0 - 80)) continue;
      out.push({ t: 'lizard', x0: x, x1: Math.round(x + len), y: GROUND + 3, ph: R.r(0, 1) }); break;
    }
  }
  if (cfg.fa) {
    const [sprs, c, blown] = cfg.fa;
    for (let i = 0; i < n(c); i++) out.push({ t: 'fa', s: sprs[i % sprs.length], x: Math.round(R.r(0, W)), y: Math.round(GROUND + R.r(-6, 22)), v: R.r(16, 30), ph: R.r(0, 1), k: R.r(0.8, 1.15), blown: blown ? 1 : 0 });
  }
  if (cfg.ri) {
    const [sprs, c, boxes] = cfg.ri;
    for (let i = 0; i < n(c); i++) {
      const b = boxes ? boxes[i % boxes.length] : null;
      out.push({ t: 'ri', s: sprs[i % sprs.length], x: Math.round(b ? b[0] * kx + R.r(-8, 8) : R.r(0, W)), y: Math.round(b ? b[1] : GROUND + R.r(-4, 20)), v: R.r(14, 30), ph: R.r(0, 1), k: R.r(0.75, 1.15), box: b ? 1 : 0 });
    }
  }
  for (const [x, y, s, dark] of cfg.smoke || []) out.push({ t: 'smoke', x: Math.round(x * kx), y, s, dark: dark ? 1 : 0, ph: R.r(0, 1) });
  for (const [x1, x2, y, s, spr] of cfg.fish || []) out.push({ t: 'fish', x1: Math.round(x1 * kx), x2: Math.round(x2 * kx), y, s, spr, ph: R.r(0, 1) });
  if (out.length > LIFE_MAX) out.length = LIFE_MAX;
  return out;
}
// The lamps, torches and braziers standing on a screen: [x, y, kind of light, size].
function screenLights(sc) {
  if (sc._lights) return sc._lights;
  const out = (sc._lights = []), d = screenDecor(sc);
  for (const it of d.back) {
    const L = DECOR_LIGHT[it.id];
    if (L) out.push([Math.round(it.x + (L[0] - 0.5) * it.w * (it.flip ? -1 : 1)), Math.round(it.y - it.h * (1 - L[1])), L[2], Math.round(Math.max(18, Math.min(34, it.h * 0.3)))]);
  }
  return out;
}
