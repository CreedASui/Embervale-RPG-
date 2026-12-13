'use strict';
// Painted decoration: small scenery pieces (assets/props/dc_<set>_<name>.webp, SpriteCook) standing
// on every screen in two depth layers. The back layer stands at the back edge of the walkable
// strip, behind everyone; the front layer is a few low pieces on the near edge of the ground, in
// front of the walkers and a little darker. Where each piece stands is worked out here, from the
// screen's id alone (the same on every visit), clear of townsfolk, doors, signs, quest objects,
// chests, ropes, ledges and landmark buildings. Drawing is js/render/decor.js.
// Decoration is scenery only: nothing here can be targeted, walked on or picked up.

// The sets. name: [height in game units, flags]. Flags: b stands in the back layer, f may also
// lie in the front layer, m may be mirrored, x is placed by hand only (DECOR_SCREEN), 1 stands once on a screen at most.
const DECOR_SETS = {
  meadow: { daisies: [28, 'fm'], boulder: [50, 'bm'], wheel: [48, 'bm'], milestone: [54, 'b'], fence: [46, 'bm'], grass: [46, 'bfm'], stump: [46, 'bm'], bramble: [44, 'bm'],
    cairn: [46, 'b'], poppies: [30, 'bfm'], log: [38, 'bm'], sheaf: [58, 'b'] },
  orchard: { skep: [64, 'b'], sapling: [90, 'bm'], barrow: [44, 'bm'], wall: [34, 'bm'], barrel: [46, 'b'], dandelions: [40, 'bfm'], stump: [54, 'bm'], birdhouse: [88, 'b'],
    lavender: [44, 'bm'], gatepost: [72, 'bm'], blackberry: [50, 'bm'] },
  savanna: { termite: [96, 'bm'], grass: [46, 'bfm'], bones: [36, 'bfm'], acacia: [96, 'bm'], boulder: [52, 'bm'], thorn: [52, 'bm'], jar: [40, 'bm'], stake: [76, 'b'],
    agave: [68, 'bm'], cairn: [46, 'b'], flowers: [28, 'bfm'], log: [38, 'bm'] },
  wallow: { mud: [34, 'bfm'], reeds: [66, 'bm'], nest: [90, 'bm'], ribs: [86, 'bm'] },
  forest: { fern: [42, 'bfm'], toadstool: [38, 'bm'], log: [40, 'bm'], stump: [60, 'bm'], boulder: [52, 'bm'], bluebells: [30, 'bfm'], roots: [52, 'bm'],
    firewood: [40, 'bm'], nest: [62, 'bm'], holly: [46, 'bm'], stake: [56, 'b'] },
  graveyard: { headstone: [54, 'bm'], cross: [70, 'bm'], urn: [62, 'b'], fence: [50, 'bm'], lantern: [92, 'bm'], skulls: [26, 'bfm'], angel: [84, 'bm'] },
  barrows: { stone: [70, 'bm'], bowl: [56, 'b'], fallen: [36, 'bfm'], thistles: [46, 'bm'], marker: [62, 'bm'], boulder: [40, 'bfm'] },
  crypt: { lid: [62, 'bm'], candelabra: [88, 'b'], urn: [58, 'b'], skulls: [40, 'bm'], drum: [34, 'bm'], gargoyle: [38, 'bm'], cage: [96, 'bm'], lectern: [60, 'b'], bench: [30, 'b'], bricks: [36, 'bm'] },
  temple: { pillar: [66, 'bm'], bowl: [58, 'b'], urn: [56, 'bm'], slab: [60, 'bm'], ferns: [34, 'bm'], burner: [46, 'b'] },
  beach: { driftwood: [34, 'bfm'], boat: [62, 'bm'], net: [34, 'bm'], grass: [44, 'bfm'], rock: [50, 'bm'], anchor: [58, 'bm'], pool: [22, 'bfm'],
    barrel: [40, 'bm'], palm: [84, 'bm'], post: [68, 'b'], kelp: [34, 'bm'] },
  shoals: { anemones: [44, 'bm'], coral: [62, 'bm'], urchins: [40, 'bm'] },
  hold: { kegs: [78, 'bm1'], rope: [44, 'bm'], cannon: [58, 'bm'], balls: [34, 'bfm'], sail: [50, 'bm'], wheel: [70, 'bm1'], lantern: [100, 'bm'], chain: [50, 'bm'], mast: [84, 'bm1'],
    planks: [40, 'bfm'], amphora: [54, 'bm'], post: [72, 'b'] },
  swamp: { reeds: [72, 'bm'], pool: [20, 'bfm'], post: [80, 'bm'], lantern: [104, 'bm'], roots: [62, 'bm'], boat: [52, 'bm'], stump: [62, 'bm'], irises: [42, 'bfm'], boulder: [52, 'bm'],
    traps: [70, 'bm'], sedge: [50, 'bfm'], skull: [84, 'b'] },
  rotwood: { stump: [78, 'bm'], puffballs: [40, 'bfm'], bramble: [56, 'bm'] },
  volcanic: { basalt: [70, 'bm'], trunk: [100, 'bm'], obsidian: [66, 'bm'], vent: [54, 'bm'], ash: [30, 'bm'], wheel: [44, 'bm'], thorn: [46, 'bm'], totem: [92, 'b'], spike: [76, 'bm'] },
  glass: { spikes: [62, 'bm'], splash: [60, 'bm'], tree: [96, 'bm'], ash: [28, 'bm'] },
  jungle: { leaves: [58, 'bm'], heliconia: [58, 'bm'], bamboo: [74, 'bm'], treefern: [84, 'bm'], log: [40, 'bm'], boulder: [50, 'bm'], grass: [42, 'bfm'], hibiscus: [50, 'bm'] },
  zigg: { pillar: [70, 'bm'], head: [50, 'bm'], blocks: [44, 'bm'], stele: [66, 'bm'], brazier: [60, 'b'], urn: [56, 'bm'] },
  falls: { boulder: [46, 'bm'] },
  snow: { pine: [92, 'bm'], boulder: [52, 'bm'], bush: [48, 'bm'], drift: [32, 'bm'], sled: [36, 'bm'], firewood: [40, 'bm'], marker: [96, 'bm'], cairn: [48, 'b'], log: [34, 'bm'],
    berries: [46, 'bm'], ribs: [34, 'bm'] },
  tundra: { birch: [84, 'bm'], tusk: [76, 'bm'], stone: [70, 'bm'], heather: [40, 'bm'] },
  cave: { stalagmites: [66, 'bm'], spire: [76, 'bm'], torch: [92, 'b'], cart: [50, 'bm'], barrel: [48, 'b'], bones: [30, 'bm'], pool: [20, 'bm'], mushrooms: [40, 'bm'], dripstone: [50, 'bm'],
    lantern: [86, 'bm'] },
  citadel: { brazier: [84, 'b'], candles: [104, 'b'], barricade: [62, 'bm'], plinth: [70, 'bm'], skulls: [34, 'bm'], cage: [108, 'bm'], banner: [56, 'bm'], urn: [30, 'bm'], obelisk: [80, 'b'],
    column: [62, 'bm'] },
  sky: { grass: [40, 'bm'], column: [66, 'bm'], lantern: [58, 'b'], sapling: [76, 'bm'], bells: [46, 'bm'], balustrade: [48, 'bm'], basin: [52, 'b'], capital: [38, 'bm'], cotton: [48, 'bm'],
    obelisk: [68, 'b'], roses: [50, 'bm'] },
  prism: { crystals: [62, 'bm'], bush: [50, 'bm'], boulder: [48, 'bm'], foxglove: [60, 'bm'] },
  rift: { pillar: [96, 'bm'], arch: [54, 'bm'], thorn: [60, 'bm'], slabs: [44, 'bm'], brazier: [74, 'b'], obelisk: [72, 'bm'], balustrade: [50, 'bm'] },
  astral: { sphere: [96, 'b'], brazier: [112, 'b'], drum: [34, 'bm'], telescope: [86, 'bm'] },
  town: { barrel: [46, 'b'], crates: [56, 'bm'], stall: [112, 'x'], lamp: [124, 'bm'], planter: [44, 'bm'], well: [108, 'x'], hay: [54, 'bm'], board: [86, 'x'], cart: [52, 'bm'], bench: [38, 'b'],
    trough: [28, 'b'], pot: [62, 'b'] },
  port: { pots: [48, 'bm'], nets: [82, 'bm'] },
  village: { woodpile: [70, 'bm'], shrine: [96, 'b'] },
  tents: { rugs: [78, 'bm'], jars: [58, 'bm'], hide: [80, 'bm'], torch: [104, 'b'], baskets: [50, 'bm'], pennant: [96, 'b'] },
  stilts: { lantern: [100, 'bm'], traps: [56, 'bm'], reeds: [54, 'bm'], barrel: [54, 'b'], rack: [80, 'bm'], post: [70, 'bm'] },
  forge: { brazier: [56, 'b'], grindstone: [56, 'bm'], coal: [44, 'bm'], lamp: [116, 'bm'] },
  lodge: { barrels: [60, 'bm'], furs: [82, 'bm'], sledge: [40, 'bm'], lamp: [122, 'bm'], hay: [50, 'bm'], post: [92, 'b'], trough: [30, 'b'], bench: [42, 'bm'] },
  skyport: { lamp: [120, 'bm'], planter: [56, 'b'], bollard: [44, 'bm'] },
  canopy: { lamp: [112, 'bm'], fruit: [50, 'bm'], pot: [62, 'bm'], cloth: [76, 'bm'] },
  // Starscar Dunes
  dunes: { grass: [40, 'bfm'], starglass: [36, 'bfm'], urn: [50, 'bm'], boulder: [52, 'bm'], bulb: [60, 'bm'], wheel: [44, 'bm'], shell: [44, 'bm'] },
  crater: { spikes: [62, 'bm'], meteorite: [50, 'bm'], rock: [40, 'bfm'], sheet: [24, 'bfm'] },
  arches: { hoodoo: [96, 'bm'], thorn: [40, 'bm'], picks: [52, 'bm'], pulley: [90, 'b'] },
  halimar: { column: [80, 'bm'], head: [56, 'bm'], tablet: [66, 'bm'], ring: [60, 'bm'], sundial: [56, 'b'] },
  oasis: { jars: [50, 'bm'], stall: [80, 'b1'], sacks: [40, 'bm'], lamp: [100, 'bm'], palm: [70, 'bm'] },
  // landmark set pieces, one or two screens each (DECOR_SCREEN)
  set: { shrine: [112, 'x'], wagon: [76, 'x'], hollowlog: [78, 'x'], skeleton: [72, 'x'], boat: [62, 'x'], statue: [104, 'x'], icewarrior: [132, 'x'], catapult: [104, 'x'],
    stargazer: [138, 'x'], menhir: [120, 'x'], hand: [108, 'x'], lanterntree: [150, 'x'] },
};

// Width over height of every piece's image, written by the art pipeline (tools: the slicer's sizes).
const DECOR_ASPECT = { astral_brazier: 0.294, astral_drum: 1.789, astral_sphere: 0.495, astral_telescope: 0.558, barrows_boulder: 1.619, barrows_bowl: 0.814, barrows_fallen: 1.658, barrows_marker: 0.669, barrows_stone: 0.904, barrows_thistles: 0.814, beach_anchor: 1.049, beach_barrel: 1.417, beach_boat: 1.177, beach_driftwood: 1.62, beach_grass: 1.033, beach_kelp: 1.577, beach_net: 1.775, beach_palm: 1.057, beach_pool: 2.022, beach_post: 0.671, beach_rock: 1.375, canopy_cloth: 1.094, canopy_fruit: 1.086, canopy_lamp: 0.477, canopy_pot: 0.777, cave_barrel: 0.792, cave_bones: 1.508, cave_cart: 1.2, cave_dripstone: 0.962, cave_lantern: 0.613, cave_mushrooms: 0.964, cave_pool: 1.568, cave_spire: 0.531, cave_stalagmites: 0.827, cave_torch: 0.477, citadel_banner: 0.992, citadel_barricade: 1.038, citadel_brazier: 0.443, citadel_cage: 0.485, citadel_candles: 0.317, citadel_column: 0.746, citadel_obelisk: 0.56, citadel_plinth: 0.755, citadel_skulls: 1.423, citadel_urn: 1.238, crypt_bench: 1.889, crypt_bricks: 1.592, crypt_cage: 0.515, crypt_candelabra: 0.492, crypt_drum: 1.761, crypt_gargoyle: 1.312, crypt_lectern: 0.889, crypt_lid: 0.969, crypt_skulls: 1.226, crypt_urn: 0.689, falls_boulder: 1.278, forest_bluebells: 1.429, forest_boulder: 1.239, forest_fern: 1.182, forest_firewood: 1.524, forest_holly: 1.196, forest_log: 1.655, forest_nest: 0.915, forest_roots: 1.22, forest_stake: 0.585, forest_stump: 1.0, forest_toadstool: 1.05, forge_brazier: 0.822, forge_coal: 1.076, forge_grindstone: 1.11, forge_lamp: 0.459, glass_ash: 1.61, glass_spikes: 0.862, glass_splash: 0.968, glass_tree: 0.713, graveyard_angel: 0.767, graveyard_cross: 0.653, graveyard_fence: 0.971, graveyard_headstone: 0.885, graveyard_lantern: 0.568, graveyard_skulls: 1.759, graveyard_urn: 0.638, hold_amphora: 0.69, hold_balls: 1.31, hold_cannon: 1.303, hold_chain: 1.162, hold_kegs: 0.738, hold_lantern: 0.543, hold_mast: 0.551, hold_planks: 1.202, hold_post: 0.57, hold_rope: 1.228, hold_sail: 1.105, hold_wheel: 0.932, jungle_bamboo: 0.897, jungle_boulder: 1.114, jungle_grass: 1.034, jungle_heliconia: 0.943, jungle_hibiscus: 1.152, jungle_leaves: 1.025, jungle_log: 1.369, jungle_treefern: 1.176, lodge_barrels: 1.071, lodge_bench: 1.534, lodge_furs: 1.151, lodge_hay: 1.375, lodge_lamp: 0.387, lodge_post: 0.513, lodge_sledge: 1.893, lodge_trough: 2.238, meadow_boulder: 1.371, meadow_bramble: 1.217, meadow_cairn: 1.052, meadow_daisies: 1.559, meadow_fence: 1.186, meadow_grass: 0.845, meadow_log: 1.5, meadow_milestone: 0.867, meadow_poppies: 1.413, meadow_sheaf: 0.631, meadow_stump: 1.278, meadow_wheel: 1.34, orchard_barrel: 0.742, orchard_barrow: 1.543, orchard_birdhouse: 0.384, orchard_blackberry: 0.914, orchard_dandelions: 1.06, orchard_gatepost: 0.722, orchard_lavender: 1.13, orchard_sapling: 0.54, orchard_skep: 0.828, orchard_stump: 0.929, orchard_wall: 1.676, port_nets: 1.035, port_pots: 1.238, prism_boulder: 1.07, prism_bush: 0.99, prism_crystals: 0.908, prism_foxglove: 0.786, rift_arch: 1.398, rift_balustrade: 1.286, rift_brazier: 0.484, rift_obelisk: 0.709, rift_pillar: 0.564, rift_slabs: 1.25, rift_thorn: 0.873, rotwood_bramble: 1.102, rotwood_puffballs: 1.179, rotwood_stump: 0.823, savanna_acacia: 1.134, savanna_agave: 0.825, savanna_bones: 1.684, savanna_boulder: 1.312, savanna_cairn: 1.175, savanna_flowers: 1.814, savanna_grass: 1.113, savanna_jar: 1.619, savanna_log: 1.8, savanna_stake: 0.475, savanna_termite: 0.856, savanna_thorn: 1.193, set_boat: 1.538, set_catapult: 0.986, set_hand: 0.63, set_hollowlog: 1.0, set_icewarrior: 0.581, set_lanterntree: 0.616, set_menhir: 0.5, set_shrine: 0.519, set_skeleton: 2.305, set_stargazer: 0.503, set_statue: 0.775, set_wagon: 1.425, shoals_anemones: 1.359, shoals_coral: 0.808, shoals_urchins: 1.393, sky_balustrade: 1.287, sky_basin: 0.972, sky_bells: 0.835, sky_capital: 1.363, sky_column: 0.842, sky_cotton: 0.95, sky_grass: 1.452, sky_lantern: 0.689, sky_obelisk: 0.755, sky_roses: 1.181, sky_sapling: 0.912, skyport_bollard: 0.913, skyport_lamp: 0.488, skyport_planter: 0.949, snow_berries: 1.062, snow_boulder: 1.239, snow_bush: 1.05, snow_cairn: 1.04, snow_drift: 1.746, snow_firewood: 1.452, snow_log: 1.732, snow_marker: 0.47, snow_pine: 0.684, snow_ribs: 1.901, snow_sled: 1.658, stilts_barrel: 0.788, stilts_lantern: 0.581, stilts_post: 0.687, stilts_rack: 1.071, stilts_reeds: 1.053, stilts_traps: 1.102, swamp_boat: 1.284, swamp_boulder: 1.294, swamp_irises: 1.273, swamp_lantern: 0.668, swamp_pool: 2.136, swamp_post: 0.637, swamp_reeds: 0.748, swamp_roots: 1.131, swamp_sedge: 0.848, swamp_skull: 0.381, swamp_stump: 0.985, swamp_traps: 0.884, temple_bowl: 1.0, temple_burner: 0.742, temple_ferns: 1.282, temple_pillar: 0.878, temple_slab: 0.897, temple_urn: 0.72, tents_baskets: 1.162, tents_hide: 0.911, tents_jars: 1.197, tents_pennant: 0.48, tents_rugs: 0.994, tents_torch: 0.284, town_barrel: 0.773, town_bench: 1.688, town_board: 0.878, town_cart: 1.44, town_crates: 1.102, town_hay: 1.425, town_lamp: 0.377, town_planter: 1.326, town_pot: 0.738, town_stall: 1.072, town_trough: 2.441, town_well: 0.806, tundra_birch: 0.949, tundra_heather: 1.357, tundra_stone: 0.755, tundra_tusk: 0.969, village_shrine: 0.45, village_woodpile: 1.231, volcanic_ash: 1.762, volcanic_basalt: 1.068, volcanic_obsidian: 0.942, volcanic_spike: 0.869, volcanic_thorn: 1.093, volcanic_totem: 0.477, volcanic_trunk: 0.586, volcanic_vent: 1.23, volcanic_wheel: 1.511, wallow_mud: 1.197, wallow_nest: 0.852, wallow_reeds: 0.734, wallow_ribs: 0.878, zigg_blocks: 1.293, zigg_brazier: 0.81, zigg_head: 1.39, zigg_pillar: 0.789, zigg_stele: 0.892, zigg_urn: 0.906 };
Object.assign(DECOR_ASPECT, { dunes_grass: 0.905, dunes_starglass: 1.092, dunes_urn: 1.181, dunes_boulder: 1.202, dunes_bulb: 1.032, dunes_wheel: 1.37, dunes_shell: 1.576, crater_spikes: 0.731, crater_meteorite: 1.267, crater_rock: 1.917, crater_sheet: 2.3, arches_hoodoo: 0.698, arches_thorn: 1.179, arches_picks: 1.0, arches_pulley: 0.735, halimar_column: 0.827, halimar_head: 1.449, halimar_tablet: 0.892, halimar_ring: 1.405, halimar_sundial: 0.737, oasis_jars: 1.0, oasis_stall: 0.94, oasis_sacks: 1.274, oasis_lamp: 0.524, oasis_palm: 0.857 });   // Starscar Dunes

// Where decoration may stand on each painted backdrop (the key is the screen's town painting,
// its bg, or its theme). use: the sets (or single pieces) scattered there. front: how far below
// the feet line the near edge of the painted ground lies (0: a cliff or a wall face starts right
// under the walkers, so nothing lies in front). rise: how far behind the feet line a piece may
// stand where the ground runs on into the distance. keep: x ranges of the painting (0..960) that
// already hold something at ground level, or have no ground. n: density, 1 is a piece every 120 or so.
const DECOR_BG = {
  meadow: { use: ['meadow', 'orchard_dandelions', 'orchard_wall'], front: 28, rise: 5 },
  orchard: { use: ['orchard', 'meadow_grass', 'meadow_poppies', 'meadow_log', 'meadow_boulder'], front: 16, rise: 4 },
  savanna: { use: ['savanna'], front: 34, rise: 2 },
  wallow: { use: ['wallow', 'savanna_grass', 'savanna_bones', 'savanna_boulder', 'savanna_thorn', 'savanna_log', 'savanna_flowers'], front: 34, rise: 2 },
  forest: { use: ['forest'], front: 14, rise: 4 },
  forest_river: { use: ['forest'], front: 14, rise: 4 },
  graveyard: { use: ['graveyard', 'barrows_thistles'], front: 8, rise: 3 },
  barrows: { use: ['barrows', 'graveyard_headstone', 'graveyard_fence', 'graveyard_skulls', 'graveyard_lantern'], front: 26, rise: 3 },
  crypt: { use: ['crypt'], front: 0 },
  beach: { use: ['beach'], front: 34, rise: 2 },
  shoals: { use: ['shoals', 'beach_rock', 'beach_kelp', 'beach_driftwood', 'beach_pool', 'beach_grass', 'beach_post'], front: 34, rise: 2 },
  hold: { use: ['hold'], front: 30, n: 0.7 },
  swamp: { use: ['swamp'], front: 32, rise: 3 },
  rotwood: { use: ['rotwood', 'swamp_reeds', 'swamp_sedge', 'swamp_roots', 'swamp_stump', 'swamp_irises', 'swamp_pool', 'swamp_boulder', 'swamp_post'], front: 32, rise: 3 },
  temple: { use: ['temple'], front: 0 },
  volcanic: { use: ['volcanic'], front: 0 },
  glass: { use: ['glass', 'volcanic_basalt', 'volcanic_spike', 'volcanic_obsidian', 'volcanic_thorn', 'volcanic_vent'], front: 0 },
  jungle: { use: ['jungle', 'falls_boulder'], front: 24, rise: 3 },
  zigg: { use: ['zigg', 'jungle_leaves', 'jungle_grass', 'jungle_treefern', 'jungle_hibiscus', 'jungle_boulder'], front: 0 },
  falls: { use: ['falls', 'jungle_leaves', 'jungle_heliconia', 'jungle_grass', 'jungle_hibiscus', 'jungle_treefern', 'jungle_log', 'jungle_bamboo'], front: 16, rise: 3 },
  sunken: { use: ['zigg', 'temple_ferns'], front: 0 },
  snow: { use: ['snow'], front: 0 },
  tundra: { use: ['tundra', 'snow_boulder', 'snow_drift', 'snow_bush', 'snow_log', 'snow_ribs', 'snow_cairn'], front: 0 },
  cave: { use: ['cave'], front: 0 },
  citadel: { use: ['citadel'], front: 0, n: 0.8 },
  sky: { use: ['sky'], front: 0 },
  prism: { use: ['prism', 'sky_grass', 'sky_bells', 'sky_cotton', 'sky_roses', 'sky_sapling', 'sky_capital'], front: 0 },
  astral: { use: ['astral'], front: 0, n: 0.7 },
  rift: { use: ['rift'], front: 0, n: 0.75 },
  town_abbey: { use: ['town', 'meadow_daisies', 'meadow_poppies', 'orchard_lavender'], front: 28, keep: [[385, 475]] },
  town_village: { use: ['village', 'town_barrel', 'town_crates', 'town_lamp', 'town_bench', 'town_trough', 'town_hay', 'town_cart', 'forest_fern', 'forest_firewood', 'forest_bluebells'], front: 0, tint: 'rgba(30,70,40,0.12)' },
  town_port: { use: ['port', 'town_barrel', 'town_crates', 'town_lamp', 'town_bench', 'town_pot', 'town_planter', 'beach_anchor', 'beach_post', 'beach_grass', 'beach_driftwood'], front: 34 },
  town_tents: { use: ['tents', 'savanna_grass', 'savanna_flowers', 'savanna_boulder'], front: 34 },
  town_stilts: { use: ['stilts', 'swamp_reeds', 'swamp_sedge', 'swamp_irises', 'swamp_pool'], front: 32, tint: 'rgba(20,70,50,0.26)' },
  town_forge: { use: ['forge', 'town_barrel', 'town_crates', 'town_bench', 'volcanic_basalt'], front: 0, tint: 'rgba(255,80,30,0.16)' },
  town_lodge: { use: ['lodge', 'snow_firewood', 'snow_pine', 'snow_drift'], front: 0 },
  town_skyport: { use: ['skyport', 'town_barrel', 'town_bench', 'town_pot', 'town_crates', 'sky_basin', 'sky_roses', 'sky_bells'], front: 0, tint: 'rgba(110,90,200,0.12)' },
  town_canopy: { use: ['canopy', 'jungle_leaves', 'jungle_hibiscus', 'jungle_grass', 'town_barrel', 'town_bench', 'tents_baskets'], front: 32 },
};
// Starscar Dunes (js/data/zone_starscar.js): the dune sea, the starfall crater, the raiders' arches, buried Halimar,
// the Sunken Observatory and the oasis town of Mirrorwell
Object.assign(DECOR_BG, {
  dunes: { use: ['dunes', 'savanna_bones'], front: 30, rise: 2 },
  crater: { use: ['crater'], front: 0, n: 0.8 },
  arches: { use: ['arches', 'dunes_grass', 'dunes_boulder', 'dunes_bulb', 'savanna_bones'], front: 30, rise: 2 },
  halimar: { use: ['halimar', 'dunes_grass', 'dunes_urn', 'dunes_boulder'], front: 28, rise: 2 },
  observatory: { use: ['halimar_column', 'halimar_tablet', 'halimar_ring', 'halimar_head', 'crater_spikes'], front: 0, n: 0.8 },
  town_oasis: { use: ['oasis', 'town_barrel', 'town_crates'], front: 0 },
});

// Hand placement and exceptions per screen. place: [piece, x, layer ('b' or 'f'), scale, mirrored].
// keep: more x ranges to leave empty. use: other sets than the backdrop's. n: density. none: no scatter.
// not: pieces left out here because they could be mistaken for something this screen lets you gather.
const DECOR_SCREEN = {
  bv1: { place: [['town_stall', 82], ['town_board', 966]] },   // the painting has its own well, behind Brother Aldous and the Marshal
  gw3: { place: [['town_board', 85], ['town_well', 459]] },
  sm2: { place: [['town_board', 85], ['town_stall', 459]] },
  bv4: { place: [['set_wagon', 884]] },
  bv5: { place: [['set_shrine', 290]] },
  gw2: { place: [['set_hollowlog', 628]] },
  gw5: { place: [['set_lanterntree', 850]] },
  gw7: { place: [['set_menhir', 862]] },
  gw8: { place: [['set_menhir', 108, 'b', 0.92, true]] },
  sf2: { place: [['set_skeleton', 800]] },
  sf7: { place: [['set_skeleton', 560, 'b', 0.94, true]] },
  sm1: { place: [['set_boat', 300]] },
  sm3: { place: [['set_boat', 860, 'b', 1, true]] },
  df1: { place: [['set_statue', 852]] },
  df4: { place: [['set_statue', 262, 'b', 0.88, true]] },
  cp1: { place: [['set_catapult', 880]] },
  cp4: { place: [['set_catapult', 360, 'b', 1, true]] },
  tb5: { place: [['set_hand', 180, 'b', 0.94, true]], not: ['zigg_head'] },
  tb7: { place: [['set_hand', 822]] },
  fs3: { place: [['set_icewarrior', 310]] },
  fs6: { place: [['set_icewarrior', 240, 'b', 0.94, true]] },
  sr4: { place: [['set_stargazer', 300]] },
  sr7: { place: [['set_stargazer', 520, 'b', 0.94, true]] },
  bv3: { not: ['meadow_sheaf'] },
  sf3: { not: ['savanna_jar'] },
  gw4: { not: ['forest_bluebells'] },
  sm4: { not: ['beach_post'] },
  df3: { not: ['swamp_boulder'] },
  fs4: { not: ['snow_marker'] },
  cp3: { not: ['volcanic_vent'] },
  ss3: { not: ['crater_spikes'] },   // blue glass spikes read as the starglass gathered here
};

const DECOR_EDGE = 20;          // nothing this close to a screen's edge
const DECOR_UNDER_LEDGE = 40;   // the tallest piece that may stand under a first-tier ledge (their roots hang low)
const DECOR_FRONT_TOP = 12;     // a front piece's top stays this far or less above the feet line: it hides boots, never bodies
const DECOR_HUD = 24;           // the bottom band the HUD owns: nothing is rooted in it
const DECOR_NODE_BAYS = [1 / 6, 1 / 2, 5 / 6], DECOR_BAY_HALF = 38;   // where gathering nodes find room on a dressed screen
// Half the width each kind of door takes up at ground level (its painted entrance), and other objects.
const DECOR_DOOR_HALF = { cave: 112, crypt: 98, gate: 132, burrow: 86, temple: 148, road: 46, exit: 58, rift: 62, fish: 40, hatch: 46, riftgate: 108, trial: 84 };
const DECOR_OBJ_HALF = { sign: 68, gather: 30, bank: 48, cookfire: 46, cache: 50, trophy: 50, node: 40 };
// Landmark buildings (the same ranges the ledges keep clear of), the bridge, the canyon walls, the throne.
const DECOR_FEAT_KEEP = { farm: [[540, 900]], camp: [[490, 830]], hut: [[630, 890]], ruins: [[140, 500]], wreck: [[330, 790]], bridge: [[236, 764]], canyon: [[0, 205], [755, 960]] };
Object.assign(DECOR_FEAT_KEEP, { sandarch: [[70, 330]], digcamp: [[60, 390]] });   // Starscar Dunes landmarks

function decorKey(sc) { return sc.town ? 'town_' + sc.town : sc.bg || sc.theme; }
function decorPiece(id) {
  const cut = id.indexOf('_'), set = DECOR_SETS[id.slice(0, cut)], d = set && set[id.slice(cut + 1)];
  return d ? { id, h: d[0], flags: d[1], aspect: DECOR_ASPECT[id] || 1 } : null;
}
// Every piece a list of sets and single pieces names (hand-only pieces left out).
function decorPool(use) {
  const out = [];
  for (const u of use || []) {
    if (DECOR_SETS[u]) { for (const n in DECOR_SETS[u]) if (!DECOR_SETS[u][n][1].includes('x')) out.push(decorPiece(u + '_' + n)); }
    else if (decorPiece(u)) out.push(decorPiece(u));
  }
  return out;
}

// The scattered landmark art of a screen (flower beds, webs, coral, toadstools, bone heaps): the very
// spots drawFeature paints, from the same seeded sequence. [[building, x, width, sink]...]
const DECOR_SCATTER = {
  flowers: (R) => Array.from({ length: 9 }, (_, i) => ['flowers' + (1 + (i % 4)), 40 + i * 110 + R.r(-20, 20), R.r(44, 62), 6]),
  webs: (R) => Array.from({ length: 3 }, (_, k) => ['web' + (1 + k), 190 + k * 290 + R.r(-40, 40), R.r(150, 185), 8]),
  reef: (R) => Array.from({ length: 7 }, (_, i) => ['coral' + (1 + (i % 4)), 60 + i * 140 + R.r(-25, 25), R.r(46, 70), 4]),
  mushrooms: (R) => Array.from({ length: 6 }, (_, i) => ['shroom' + (1 + (i % 4)), 70 + i * 165 + R.r(-30, 30), R.r(55, 90), 4]),
  bones: (R) => Array.from({ length: 5 }, (_, i) => ['bones' + (1 + (i % 4)), 90 + i * 190 + R.r(-30, 30), R.r(90, 130), 6]),
};
function featureScatter(f, R) { return DECOR_SCATTER[f] ? DECOR_SCATTER[f](R) : null; }
// All of a screen's scattered landmark art, replaying the backdrop's seed in the order it is painted.
function screenScatter(sc) {
  const R = makeRng('bg-' + sc.id), out = [];
  for (const f of sc.feat || []) { const s = featureScatter(f, R); if (s) out.push(...s); }
  return out;
}

// The x ranges a piece of a layer must stay out of on a screen: [x1, x2, tallest piece allowed there or 0].
function decorKeepOut(sc, layer) {
  const W = sc.w || VW, k = W / VW, out = [], front = layer === 'f';
  const add = (a, b, h) => out.push([a, b, h || 0]);
  add(-1e9, DECOR_EDGE); add(W - DECOR_EDGE, 1e9);
  for (const n of sc.npcs || []) if (NPCS[n]) add(NPCS[n].x - (front ? 28 : 40), NPCS[n].x + (front ? 28 : 40));
  for (const o of sc.objects || []) {
    if (o.t === 'fishspot') { add(o.x - 60, 1e9); continue; }   // the water starts here
    let half = o.t === 'door' ? DECOR_DOOR_HALF[o.kind] || 60 : o.t === 'deco' ? (o.w || 60) / 2 + 10 : DECOR_OBJ_HALF[o.t] || 40;
    if (front) half = Math.max(22, half * (o.t === 'door' ? 0.8 : 0.7));
    add(o.x - half, o.x + half);
  }
  const plats = typeof screenPlats === 'function' ? screenPlats(sc) : [];
  for (const r of plats.length ? screenRopes(sc) : []) add(r.x - (front ? 14 : 22), r.x + (front ? 14 : 22));
  if (!front) {
    for (const p of plats) if (p.tier === 1) add(p.x1 - 8, p.x2 + 8, DECOR_UNDER_LEDGE);
    for (const [, x, w] of screenScatter(sc)) add(x - w / 2 + 6, x + w / 2 - 6);
    if (sc.throne) add(740, 900);
  }
  for (const f of sc.feat || []) for (const [a, b] of DECOR_FEAT_KEEP[f] || []) if (!front || f === 'bridge' || f === 'canyon') add(a, b);
  // bays left for the ore veins and herbs that grow on the ground (js/core/crafts.js nodeSpot), spread
  // over the stretches they may use: only low tufts there in the back, nothing in front
  if (!(sc.safe || sc.zone === 'citadel' || sc.noNodes) && typeof nodeSpans === 'function') {
    const taken = (sc.npcs || []).map((n) => NPCS[n].x).concat((sc.objects || []).map((o) => o.x));
    const marks = (DECOR_SCREEN[sc.id] || {}).place || [], solid = [];
    for (const [pid, x, , s] of marks) { const p = decorPiece(pid), w = p ? p.h * (s || 1) * p.aspect : 0; solid.push([x - w / 2, x + w / 2]); }   // the landmarks stand where they stand
    const bridge = (sc.feat || []).includes('bridge'), B = makeRng('bays-' + sc.id), tall = front ? 0 : 30, total = (l) => l.reduce((m, [x1, x2]) => m + x2 - x1, 0);
    let spans = nodeSpans(solid, taken, [], bridge, 90);
    if (total(spans) < DECOR_BAY_HALF * 6) spans = nodeSpans(solid, taken, [], bridge, 55);   // a crowded map: the nodes settle for a tighter fit
    const len = total(spans);
    if (len < DECOR_BAY_HALF * 6) {
      // little room: a bay in the middle of each of the three widest stretches
      for (const [x1, x2] of spans.slice().sort((p, q) => q[1] - q[0] - (p[1] - p[0])).slice(0, DECOR_NODE_BAYS.length)) {
        const c = (x1 + x2) / 2, h = Math.max(DECOR_BAY_HALF, (x2 - x1) / 2 - 4) - 4;
        add(c - Math.min(h, DECOR_BAY_HALF), c + Math.min(h, DECOR_BAY_HALF), tall);
      }
    }
    else for (const f of DECOR_NODE_BAYS) {
      let u = len * (f + B.r(-0.05, 0.05));
      for (const [x1, x2] of spans) { if (u <= x2 - x1) { add(x1 + u - DECOR_BAY_HALF, x1 + u + DECOR_BAY_HALF, tall); break; } u -= x2 - x1; }
    }
  }
  const bg = DECOR_BG[decorKey(sc)] || {}, own = DECOR_SCREEN[sc.id] || {};
  for (const [a, b] of bg.keep || []) add(a * k, b * k);
  for (const [a, b] of (front ? bg.keepFront : null) || []) add(a * k, b * k);
  for (const [a, b] of own.keep || []) add(a, b);
  return out;
}
function decorFits(keep, x, w, h) {
  const a = x - w / 2, b = x + w / 2;
  for (const [x1, x2, tall] of keep) if (b > x1 && a < x2 && !(tall && h <= tall)) return false;
  return true;
}

// Everything standing on a screen: { back: [...], front: [...] }, each { id, x, y (its base), w, h, flip }.
// Hand-placed pieces first, then the scatter: a seeded walk along the strip, one piece every so often
// where there is room, never the same piece twice in a row and none more than a few times on a screen.
function screenDecor(sc) {
  if (sc._decor) return sc._decor;
  const res = (sc._decor = { back: [], front: [] });
  const bg = DECOR_BG[decorKey(sc)], own = DECOR_SCREEN[sc.id] || {};
  if (!bg && !own.place) return res;
  const W = sc.w || VW, R = makeRng('decor-' + sc.id);
  const frontY = (bg && bg.front) || 0, rise = (bg && bg.rise) || 0;
  const put = (layer, p, x, y, s, flip, hand) => {
    const h = p.h * s, w = h * p.aspect, it = { id: p.id, x: Math.round(x), y: Math.round(y), w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, flip: !!flip };
    if (hand) it.hand = 1;
    res[layer === 'f' ? 'front' : 'back'].push(it);
    return it;
  };
  for (const [id, x, layer, s, flip] of own.place || []) {
    const p = decorPiece(id);
    if (p) put(layer || 'b', p, x, layer === 'f' ? GROUND + frontY : GROUND + 3, s || 1, flip, true);
  }
  if (own.none) return res;
  const not = own.not || [], pool = decorPool(own.use || (bg && bg.use)).filter((p) => !not.includes(p.id));
  const dens = own.n != null ? own.n : bg && bg.n != null ? bg.n : 1;
  if (!pool.length || !dens) return res;
  const clear = (list, x, w, gap) => list.every((o) => Math.abs(o.x - x) >= (o.w + w) / 2 + gap);
  // the back layer
  const keep = decorKeepOut(sc, 'b'), used = {}, backPool = pool.filter((p) => p.flags.includes('b'));
  const cover = backPool.filter((p) => p.flags.includes('f')), most = backPool.length < 8 && W > VW ? 3 : 2;
  let last = null, prev = null;
  const low = backPool.filter((p) => p.h * 1.08 <= DECOR_UNDER_LEDGE);
  for (let x = DECOR_EDGE + R.r(10, 60); x < W - DECOR_EDGE && backPool.length; x += R.r(64, 116) / dens) {
    const under = low.length && keep.some(([a, b, tall]) => tall && x > a && x < b);   // under a ledge: only what fits there
    let done = false;
    for (let tries = 0; tries < 6 && !done; tries++) {
      const p = R.pick(under ? low : backPool);
      if (p.id === last || p.id === prev || (used[p.id] || 0) >= (p.flags.includes('1') ? 1 : under && low.length >= 5 ? most + 1 : most)) continue;
      const s = R.r(0.92, 1.08), h = p.h * s, w = h * p.aspect;
      for (const dx of [0, -14, 14, -28, 28, -42, 42]) {
        const px = Math.round(x + dx);
        if (!decorFits(keep, px, w, h) || !clear(res.back, px, w, 8)) continue;
        const it = put('b', p, px, GROUND + 3 - (h > 30 ? R.r(0, rise) : 0), s, p.flags.includes('m') && R.chance(0.5));
        used[p.id] = (used[p.id] || 0) + 1; prev = last; last = p.id; done = true;
        // now and then a tuft or a few flowers tucked against a bulky piece
        const c = h > 44 && cover.length && R.chance(0.4) ? R.pick(cover) : null;
        if (c && c.id !== p.id && (used[c.id] || 0) < most) {
          const cs = R.r(0.72, 0.9), ch = c.h * cs, cw = ch * c.aspect, cx = Math.round(it.x + (R.chance(0.5) ? -1 : 1) * (w / 2 + cw * 0.28));
          if (decorFits(keep, cx, cw, ch) && clear(res.back.filter((o) => o !== it), cx, cw, 4)) { put('b', c, cx, it.y + 2, cs, R.chance(0.5)); used[c.id] = (used[c.id] || 0) + 1; }
        }
        break;
      }
    }
  }
  // the front layer: sparse, low, only where the painted ground runs on in front of the walkers
  const frontPool = pool.filter((p) => p.flags.includes('f') && p.h * 0.85 <= frontY + DECOR_FRONT_TOP);
  if (frontY > 0 && frontPool.length && GROUND + frontY + 6 <= VH - DECOR_HUD) {
    const keepF = decorKeepOut(sc, 'f');
    let lastF = null;
    const usedF = {}, spare = (q) => q.id !== lastF && (usedF[q.id] || 0) < 2 && (used[q.id] || 0) + (usedF[q.id] || 0) < 3;
    for (let x0 = DECOR_EDGE + R.r(30, 180); x0 < W - DECOR_EDGE; x0 += R.r(170, 300) / dens) {
      const x = Math.round(x0);
      let p = R.pick(frontPool);
      // not the piece just laid down, and no piece more than three times on a screen
      if (!spare(p)) p = frontPool.slice(frontPool.indexOf(p) + 1).concat(frontPool).find(spare);
      if (!p) continue;
      // nearer the eye, so a little larger than life, but never taller than a walker's shins
      const y = GROUND + frontY + R.r(-3, 5), s = Math.min(1.45, (y - GROUND + DECOR_FRONT_TOP) / p.h) * R.r(0.9, 1), h = p.h * s, w = h * p.aspect;
      if (!decorFits(keepF, x, w, h) || !clear(res.front, x, w, 30)) continue;
      put('f', p, x, y, s, p.flags.includes('m') && R.chance(0.5));
      lastF = p.id; usedF[p.id] = (usedF[p.id] || 0) + 1;
    }
  }
  res.back.sort((a, b) => a.y - b.y || a.x - b.x);
  return res;
}
// The x ranges the bulky back pieces of a screen fill (ore veins and herbs grow clear of them).
// Every front piece counts too (it is painted over a node's foot), and every lamp, torch and brazier.
function decorSolid(sc) {
  const d = screenDecor(sc), lit = typeof DECOR_LIGHT === 'object' ? DECOR_LIGHT : {};
  return d.back.filter((it) => it.h > 30 || lit[it.id]).concat(d.front).map((it) => [it.x - it.w / 2, it.x + it.w / 2]);
}
