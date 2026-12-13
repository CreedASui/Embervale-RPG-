'use strict';
// Fishing and cooking, companions and mounts, and the relics of the 27 talent trees.
//
// Every land has a quiet fishing spot off one of its roads: no creatures, a jetty, an angler who
// sells tackle and teaches cooking. Fishing is a gathering skill (1 to 120) with a rod as its
// tool; each spot needs the skill of its land's material tier. Four fish swim in each: a common,
// an uncommon, a rare and one trophy. Cooking turns them into meals that feed a stat bonus.

// ----------------------------------------------------------------- fishing spots
const FISH_SPOTS = [
  { zz: 'bv', zone: 'brightvale', id: 'bvf', name: 'Willowmere Pond', from: 'bv2', npc: ['Old Marlow', 'human', 'A quiet pond, a full creel. Sit a while, friend.'] },
  { zz: 'sf', zone: 'scorchfield', id: 'sff', name: 'Sunscar Oasis', from: 'sf2', npc: ['Hooktusk', 'orc', 'Water in the red steppe is worth more than gold. The fish know it.'] },
  { zz: 'gw', zone: 'greywood', id: 'gwf', name: 'Moonlit Tarn', from: 'gw2', npc: ['Wispel', 'elf', 'Hush. The tarn is listening. Cast gently.'] },
  { zz: 'sm', zone: 'saltmarsh', id: 'smf', name: 'Gullwatch Pier', from: 'sm1', npc: ['Salty Brine', 'dwarf', "Tide's in, lines out. Mind the gulls, they are thieves."] },
  { zz: 'df', zone: 'duskfen', id: 'dff', name: 'Lanternmere', from: 'df1', npc: ['Mama Zuzu', 'troll', 'De lanterns bring dem up from de deep, darlin. Den we cook.'] },
  { zz: 'cp', zone: 'cinderpeak', id: 'cpf', name: 'Ember Springs', from: 'cp1', npc: ['Sootbeard', 'dwarf', 'Hot springs, lad. The fish come out half cooked already.'] },
  { zz: 'tb', zone: 'thunderfern', id: 'tbf', name: 'Lotus Lagoon', from: 'tb2', npc: ['Old Baku', 'minotaur', 'Slow water, slow fish, slow me. Sit. Nothing down here is in a hurry except the things that eat you.'] },
  { zz: 'fs', zone: 'frostspire', id: 'fsf', name: 'Frostmirror Lake', from: 'fs1', npc: ['Ingrid Icehook', 'human', 'The ice sings before a big one bites. Listen for it.'] },
  { zz: 'sr', zone: 'starfall', id: 'srf', name: 'Cloudfall Pool', from: 'sr2', npc: ['Nib', 'gnome', 'They swim down from the stars! I have charts. Many charts.'] },
  { zz: 'ss', zone: 'starscar', id: 'ssf', name: 'Starwell Spring', from: 'ss3', npc: ['Old Ashkel', 'undead', 'I died of thirst a hundred paces from this water. I have not gone far from it since. Sit. The fish do not mind me.'] },
];
const FISH_SPOT_BY_ZONE = {};
const FISH_DOOR_X = 130, FISH_JETTY = 592; // the door on the road; how far out the jetty lets you walk
// names of the four fish of each land: common, uncommon, rare, trophy
const FISH_NAMES = {
  bv: ['Dawn Minnow', 'Willow Perch', 'Goldscale Carp', 'Old Whiskers'],
  sf: ['Sand Loach', 'Sunfin', 'Tigerjaw', 'The Mirage Eel'],
  gw: ['Mosscale Trout', 'Owl-eye Pike', 'Moonglow Koi', 'The Barrow Lurker'],
  sm: ['Silver Herring', 'Reef Snapper', 'Stormfin Mackerel', "The Captain's Marlin"],
  df: ['Bog Gudgeon', 'Lantern Eel', 'Glowcap Catfish', 'Grandmother Gar'],
  cp: ['Ashfin', 'Cinder Bass', 'Obsidian Sturgeon', 'Emberjaw'],
  tb: ['Fernfin Guppy', 'Lotus Gourami', 'Sailfin Snapper', 'The Old Fossil'],
  fs: ['Icefin Smelt', 'Glacier Char', 'Rimescale Salmon', 'The White Pike'],
  sr: ['Cloud Darter', 'Starscale Ray', 'Comet Koi', 'The Wishing Fish'],
  ss: ['Spring Pupfish', 'Glassfin Barb', 'Starspeckled Catfish', 'The Glass Leviathan'],
};
const FISH_GRADES = ['c', 'u', 'r', 't'];
const FISH_GRADE = {
  c: { name: 'Common', q: 1, price: 1, w: [0.2, 1.1], hits: 1, zone: 0.3, speed: 0.85 },
  u: { name: 'Uncommon', q: 2, price: 2.5, w: [0.8, 2.6], hits: 2, zone: 0.25, speed: 1.05 },
  r: { name: 'Rare', q: 3, price: 7, w: [2, 6.5], hits: 3, zone: 0.2, speed: 1.3 },
  t: { name: 'Trophy', q: 4, price: 45, w: [9, 32], hits: 4, zone: 0.16, speed: 1.55 },
};
const FISHES = []; // { id, zz, zone, grade, tier, name }
MAT_USE.fish = 'Cooking';
MAT_COLOR.fish = ['#e8c860', '#e09040', '#70c0a0', '#60a8e0', '#90c060', '#ff7038', '#c0e8ff', '#c0a0ff'];
for (const s of FISH_SPOTS) {
  s.tier = ZONE_TIER[s.zone];
  s.req = TIER_REQ[s.tier - 1];
  FISH_SPOT_BY_ZONE[s.zone] = s;
  FISH_NAMES[s.zz].forEach((name, i) => {
    const g = FISH_GRADES[i], id = `fish_${s.zz}_${g}`;
    const f = { id, zz: s.zz, zone: s.zone, grade: g, tier: s.tier, name };
    FISHES.push(f);
    MATS[id] = { id, name, type: 'fish', tier: s.tier, q: FISH_GRADE[g].q, fish: f, price: Math.max(2, Math.round(MAT_PRICE[s.tier - 1] * FISH_GRADE[g].price)) };
  });
  // the spot itself: safe, no ledges, no veins; the painting has the bank under the hero's feet
  SCREENS[s.id] = {
    id: s.id, zone: s.zone, name: s.name, theme: SCREENS[s.from].theme, bg: 'fish_' + s.zz, safe: 1, fish: s.zone, noPlats: 1, noNodes: 1, npcs: ['angler_' + s.zz],
    objects: [{ t: 'door', x: 50, to: s.from, tx: FISH_DOOR_X, label: SCREENS[s.from].name, kind: 'exit' }, { t: 'deco', prop: 'fishrack', x: 196, w: 92 }, { t: 'cookfire', x: 408 },
      { t: 'deco', prop: 'tackle', x: 486, w: 56 }, { t: 'fishspot', x: 560 }],
  };
  (SCREENS[s.from].objects || (SCREENS[s.from].objects = [])).push({ t: 'door', x: FISH_DOOR_X, to: s.id, tx: 110, label: s.name, kind: 'fish' });
  const [nm, race, greet] = s.npc;
  NPCS['angler_' + s.zz] = { id: 'angler_' + s.zz, name: nm, title: 'Angler', screen: s.id, x: 300, angler: s.zz, greet, vendor: ['tool:rod', 'bait:bait', 'bait:lure'],
    look: { race, skin: '#d8b090', hair: '#6a5a4a', gear: { chest: '#5a6a4a', legs: '#4a4034' } } };
}
function makeFishMat(id, count) { return makeMat(id, count); }
// fish that can stand in for a cooking tier: the land (or lands) of that material tier; the top tier cooks Starfall's too
function fishOfTier(tier, grade) { return FISHES.filter((f) => f.grade === grade && f.tier === Math.min(tier, 7)); }

// ----------------------------------------------------------------- tackle
PROFS.fishing = { name: 'Fishing', gather: 'fish', tool: 'rod', art: 'pr_fishing', desc: 'Catch fish at the quiet fishing spot of every land. Needs a Fishing Rod.' };
PROFS.cooking = { name: 'Cooking', free: 1, art: 'pr_cooking', desc: 'Cook the fish you catch into meals. A meal feeds you for half an hour, beside any elixir. Cooking is free to learn and does not count against your two crafts.' };
GATHER_PROFS.push('fishing');
const FREE_PROFS = ['cooking'];
TOOLS.rod = { name: 'Fishing Rod', prof: 'fishing', price: 120, art: 'tool_rod' };
for (const id in NPCS) { const n = NPCS[id]; if (n.vendor && !n.angler && SCREENS[n.screen] && n.vendor.includes('tool:pick')) n.vendor.push('tool:rod'); }
const BAITS = {
  bait: { name: 'Juicy Worms', art: 'bait', q: 1, price: 12, desc: 'Used up one per cast: no junk on the hook, and better fish bite more often.' },
  lure: { name: 'Glimmer Lure', art: 'lure', q: 2, price: 60, desc: 'Used up one per cast (before worms): bites come quicker, and rare and trophy fish twice as often.' },
};
function makeBait(bid, count) { const b = BAITS[bid]; return { uid: uid(), kind: 'bait', bid, art: b.art, name: b.name, q: b.q, count: count || 1, stack: 20, price: Math.round(b.price / 4), buy: b.price }; }

// ----------------------------------------------------------------- cooking
const FOOD_TIER = ['Simple', 'Hearty', 'Savory', 'Spiced', 'Smoked', 'Glazed', 'Royal', 'Celestial'];
const FOOD_DUR = 1800;
// a meal's bonus: stamina and the eater's own main stat (Strength, Agility or Intellect, by talent tree);
// the feast adds Spirit
const FOODS = {
  grill: { name: 'Grilled Fish', art: 'food_grill', q: 1, grade: 'c', n: 2, bonus: (t, main) => ({ sta: 2 + t, [main]: 1 + t }) },
  stew: { name: 'Fish Stew', art: 'food_stew', q: 2, grade: 'u', n: 2, bonus: (t, main) => ({ sta: 3 + t, [main]: 3 + t }) },
  feast: { name: "Angler's Feast", art: 'food_feast', q: 3, grade: 'r', n: 2, bonus: (t, main) => ({ sta: 3 + 2 * t, [main]: 3 + 2 * t, spi: 2 + t }) },
};
// (`who` is a hero or a class name. A hero's meal feeds the stat of the tree they have built: a
// Stormblade eats for Strength, a Thunderhead for Intellect, from the same dish.)
function foodMain(who) {
  const tree = typeof who === 'string' ? null : gearTree(who), prio = tree ? tree.prio : CLASSES[typeof who === 'string' ? who : who.cls].prio;
  return prio.find((k) => k !== 'sta' && k !== 'spi') || prio[0];
}
function foodBonus(fid, tier, who) {
  const main = foodMain(who), b = FOODS[fid].bonus(tier, main), out = {};
  for (const k in b) if (b[k]) out[k] = (out[k] || 0) + b[k];
  return out;
}
function foodText(fid, tier, who) { const b = foodBonus(fid, tier, who); return Object.keys(b).map((k) => `+${b[k]} ${STAT_NAMES[k]}`).join(', '); }
function makeFood(fid, tier, count) {
  const f = FOODS[fid];
  return { uid: uid(), kind: 'food', fid, tier, art: f.art, name: `${FOOD_TIER[tier - 1]} ${f.name}`, q: f.q, count: count || 1, stack: 10, price: Math.round(MAT_PRICE[tier - 1] * FISH_GRADE[f.grade].price * 2.5) };
}
function mealBonus(p) { return p.meal && FOODS[p.meal.fid] ? foodBonus(p.meal.fid, p.meal.tier, p) : null; }
for (const fid in FOODS) { const r = { id: 'ck_' + fid, prof: 'cooking', name: FOODS[fid].name, make: { food: fid }, mats: [['fish', FOODS[fid].n]] }; addRecipe(r); RECIPE_BY_ID[r.id] = r; }
// The fish a cooking recipe takes at a tier: of the lands of that tier, the one the cook carries most of.
function foodMats(r, tier, p) {
  const f = FOODS[r.make.food], list = fishOfTier(tier, f.grade);
  let best = list[0], n = -1;
  if (p) for (const x of list) { const c = countMat(p, x.id); if (c > n) { n = c; best = x; } }
  return [[best.id, f.n * (tier >= 8 ? 2 : 1)]];
}

// ----------------------------------------------------------------- companions
// Small friends that trot behind the hero. Found once, kept by every hero of the account.
const PETS = {
  strawling: { name: 'Strawling', size: 0.62, from: 'rare:brightvale' }, vulture: { name: 'Vulture Chick', size: 0.6, from: 'rare:scorchfield' },
  wisp: { name: 'Barrow Wisp', size: 0.62, fly: 1, from: 'rare:greywood' }, snapling: { name: 'Snapling', size: 0.5, from: 'rare:saltmarsh' },
  sproutling: { name: 'Sproutling', size: 0.6, from: 'rare:duskfen' }, mote: { name: 'Cinder Mote', size: 0.56, fly: 1, from: 'rare:cinderpeak' },
  hornling: { name: 'Hornling', size: 0.6, from: 'rare:thunderfern' },
  kitten: { name: 'Rime Kitten', size: 0.6, from: 'rare:frostspire' }, cub: { name: 'Prism Cub', size: 0.62, from: 'rare:starfall' },
  voidpup: { name: 'Void Pup', size: 0.66, from: 'world' }, whelp: { name: 'Gargoyle Whelp', size: 0.68, from: 'heroic' },
  hopper: { name: 'Pond Hopper', size: 0.56, from: 'fish' }, glintling: { name: 'Glintling', size: 0.62, from: 'hoard' },
};
const PET_ODDS = { rare: 0.25, world: 0.2, heroic: 0.2, fish: 0.012, hoard: 0.25 };
const PET_PITY = { rare: 6, world: 6, heroic: 6, fish: 120, hoard: 6 }; // sure by this many tries
for (const id in PETS) { const c = PETS[id]; c.id = id; c.tpl = { id: 'cmp_' + id, arch: 'critter', size: c.size, fly: c.fly }; }
function petSource(c) {
  const [k, z] = c.from.split(':');
  return k === 'rare' ? `${RARES[z].name}, the rare creature of ${ZONES[z].name}` : k === 'world' ? 'Voidmaw, the world boss of Starfall Reach' : k === 'heroic' ? 'Malgrath, in the Heroic Citadel'
    : k === 'fish' ? 'Now and then on the line at any fishing spot' : 'A Glint Goblin';
}

// ----------------------------------------------------------------- mounts
// The two stable mounts cost what a hero has to spare soon after level 10: the purse holds 2 gold on
// reaching 10 and 5 to 6 on reaching 12 (tools/autoplay.mjs, every tree), so the offer at 10 is two
// levels of saving away (at 25 gold it was seven or eight). Swift Riding is the late purchase.
const MOUNT_SPEED = 1.5;
// Swift Riding: learned once by each hero (mounts are the account's, the skill to ride them fast
// is the hero's own), at a stable master from level 25. It lifts every mount's pace.
const SWIFT = { lvl: 25, price: 750000, speed: 1.75 };
function mountSpeed(p) { return p && p.ch && p.ch.swift ? SWIFT.speed : MOUNT_SPEED; }
// face: where the head is in the painting (centre x, centre y, width of the crop, as shares of the image).
const MOUNTS = {
  courser: { name: 'Sorrel Courser', size: 1.68, seat: [0.02, 0.6], face: [0.9, 0.2, 0.3], price: 50000, lvl: 10, how: 'Sold by stable masters for 5 gold, from level 10.' },
  wolf: { name: 'Ashmane Dire Wolf', size: 1.45, seat: [0.02, 0.62], face: [0.88, 0.27, 0.3], price: 50000, lvl: 10, how: 'Sold by stable masters for 5 gold, from level 10.' },
  strider: { name: 'Riftstrider', size: 1.8, seat: [-0.02, 0.55], face: [0.86, 0.2, 0.32], shards: 300, how: 'The Riftwarden trades it for 300 Rift Shards.' },
  raptor: { name: 'Fernclaw Runner', size: 1.6, seat: [0.0, 0.58], face: [0.86, 0.2, 0.32], how: 'Handler Okka raises one for you in Thunderfern Basin: bring her eggs from Thunder Flats.' },
  stag: { name: 'Starfall Stag', size: 1.9, seat: [0, 0.5], face: [0.87, 0.33, 0.34], how: 'A rare prize from Voidmaw, the world boss.' },
};
for (const id in MOUNTS) { const m = MOUNTS[id]; m.id = id; m.tpl = { id: 'mnt_' + id, arch: 'mount', size: m.size }; }

// ----------------------------------------------------------------- relics
// One legendary for each talent tree. A relic changes how the tree's signature ability plays.
const RELIC_KINDS = {
  echo: { v: 0.3, text: (ab, v) => `${ab} has a ${Math.round(v * 100)}% chance to strike a second time for half damage.` },
  splash: { v: 0.4, text: (ab, v) => `${ab} also hits up to two other enemies nearby for ${Math.round(v * 100)}% of its damage.` },
  leech: { v: 0.15, text: (ab, v) => `${ab} heals you for ${Math.round(v * 100)}% of the damage it deals.` },
  rush: { v: 1, text: (ab, v) => `Each hit of ${ab} takes ${v} sec off your other cooldowns.` },
  mark: { v: 0.1, text: (ab, v) => `${ab} marks its target: it takes ${Math.round(v * 100)}% more damage for 6 sec.` },
};
const RELIC_LIST = [
  ['warrior', 0, 'Edge of the Last Duel', 'echo', 'w_blow'], ['warrior', 1, 'Bloodhunger Charm', 'leech', 'w_finish'], ['warrior', 2, 'Thunderwall Sigil', 'mark', 'w_slam'],
  ['paladin', 0, 'Ember of First Light', 'leech', 'p_strike'], ['paladin', 1, 'Daybreak Censer', 'mark', 'p_consec'], ['paladin', 2, 'Lance of High Noon', 'echo', 'p_hammer'],
  ['hunter', 0, "Packleader's Fang", 'mark', 'h_venom'], ['hunter', 1, 'Twinstring Loop', 'echo', 'h_quick'], ['hunter', 2, "Trapper's Burr", 'splash', 'h_hobble'],
  ['rogue', 0, 'Venomtear Phial', 'leech', 'r_gut'], ['rogue', 1, 'Mirror-Edge Coin', 'echo', 'r_gouge'], ['rogue', 2, 'Umbral Hourglass', 'rush', 'r_whirl'],
  ['priest', 0, 'Litany Bead', 'mark', 'pr_bolt'], ['priest', 1, 'Choirbell Charm', 'splash', 'pr_bolt'], ['priest', 2, 'Whispering Eye', 'echo', 'pr_spike'],
  ['shaman', 0, 'Stormglass Rod', 'echo', 's_bolt'], ['shaman', 1, 'Galeforged Knuckle', 'rush', 's_strike'], ['shaman', 2, 'Tideheart Pearl', 'leech', 's_jolt'],
  ['mage', 0, 'Cinderheart Coal', 'splash', 'm_fire'], ['mage', 1, 'Rimeglass Prism', 'echo', 'm_frost'], ['mage', 2, 'Loop of Unwound Time', 'rush', 'm_burst'],
  ['warlock', 0, 'Rotbloom Seed', 'splash', 'wl_curse'], ['warlock', 1, 'Marrow Flute', 'echo', 'wl_bolt'], ['warlock', 2, 'Soulgorge Urn', 'rush', 'wl_siphon'],
  ['druid', 0, 'Seed of the Falling Star', 'echo', 'd_moon'], ['druid', 1, 'Heartwood Knot', 'leech', 'd_tempest'], ['druid', 2, 'Briarcrown Thorn', 'mark', 'd_vines'],
];
const RELICS = {};
for (const [cls, tree, name, kind, ab] of RELIC_LIST) { const id = `${cls}${tree}`; RELICS[id] = { id, cls, tree, name, kind, ab, key: `rl${kind}_${ab}` }; }
function classRelics(cls) { return [0, 1, 2].map((t) => RELICS[cls + t]); }
function makeRelic(id) {
  const r = RELICS[id];
  // one of a kind: every copy of a relic is the same piece
  const it = genEquip({ ilvl: 32, q: 5, cls: r.cls, slot: r.tree === 1 ? 'ring' : 'neck', req: LEVEL_CAP, name: r.name, rng: makeRng('relic:' + id) });
  it.relic = id; it.look = 'relic';
  it.fx = Object.assign({}, it.fx, { [r.key]: RELIC_KINDS[r.kind].v });
  it.price = itemPrice(it);
  return it;
}
// the line a relic's effect adds to an item's tooltip, or null
function relicFxLine(k, v) {
  const m = k.match(/^rl([a-z]+)_(.+)$/);
  return m && RELIC_KINDS[m[1]] && ABIL[m[2]] ? RELIC_KINDS[m[1]].text(ABIL[m[2]].name, v) : null;
}
const RELIC_ODDS = { rift: (tier) => Math.min(0.42, 0.06 + 0.02 * tier), heroic: 0.3, world: 0.25 }; // the Rift: 42% from tier 18

// ----------------------------------------------------------------- deeds
ACH_CATS.fish = 'Angling';
{
  const add = (a) => { ach(a); ACH_BY_ID[a.id] = a; };
  const species = (S) => FISHES.filter((f) => S.C.fish[f.id]).length, trophies = (S) => FISHES.filter((f) => f.grade === 't' && S.C.fish[f.id]).length;
  const pets = (S) => Object.keys(PETS).filter((k) => S.C.pets[k]).length, mounts = (S) => Object.keys(MOUNTS).filter((k) => S.C.mounts[k]).length;
  add({ id: 'fish1', cat: 'fish', name: 'First Bite', desc: 'Catch a fish.', pts: 5, test: (S) => (S.C.n.fish || 0) >= 1 });
  for (const [n, name, pts] of [[100, 'A Full Creel', 10], [500, 'Empty the Lake', 20]]) add({ id: 'fish' + n, cat: 'fish', name, desc: `Catch ${n} fish.`, pts, test: (S) => (S.C.n.fish || 0) >= n, prog: (S) => [S.C.n.fish || 0, n] });
  add({ id: 'fish_half', cat: 'fish', name: 'Well Travelled Line', desc: 'Catch 16 kinds of fish.', pts: 15, test: (S) => species(S) >= 16, prog: (S) => [species(S), 16] });
  add({ id: 'fish_all', cat: 'fish', name: 'Every Fish in Embervale', desc: `Catch all ${FISHES.length} kinds of fish.`, pts: 30, title: 'the Angler', test: (S) => species(S) >= FISHES.length, prog: (S) => [species(S), FISHES.length] });
  add({ id: 'fish_trophy', cat: 'fish', name: 'The One That Did Not Get Away', desc: 'Land a trophy fish.', pts: 10, test: (S) => trophies(S) >= 1 });
  add({ id: 'fish_trophies', cat: 'fish', name: 'Wall of Legends', desc: 'Land the trophy fish of every land.', pts: 30, title: 'Fisher of Legends', test: (S) => trophies(S) >= FISH_SPOTS.length, prog: (S) => [trophies(S), FISH_SPOTS.length] });
  add({ id: 'fish_skill', cat: 'fish', name: 'Master Angler', desc: `Reach ${SKILL_MAX} in Fishing.`, pts: 15, test: (S) => (S.p.prof.fishing || 0) >= SKILL_MAX, prog: (S) => [S.p.prof.fishing || 0, SKILL_MAX] });
  add({ id: 'cook1', cat: 'fish', name: 'Supper is Served', desc: 'Cook a meal.', pts: 5, test: (S) => (S.C.n.cook || 0) >= 1 });
  add({ id: 'cook50', cat: 'fish', name: 'Camp Cook', desc: 'Cook 50 meals.', pts: 10, test: (S) => (S.C.n.cook || 0) >= 50, prog: (S) => [S.C.n.cook || 0, 50] });
  add({ id: 'cook_skill', cat: 'fish', name: 'Master of the Pot', desc: `Reach ${SKILL_MAX} in Cooking.`, pts: 15, title: 'the Cook', test: (S) => (S.p.prof.cooking || 0) >= SKILL_MAX, prog: (S) => [S.p.prof.cooking || 0, SKILL_MAX] });
  add({ id: 'pet1', cat: 'loot', name: 'A Friend for the Road', desc: 'Find a companion.', pts: 5, test: (S) => pets(S) >= 1 });
  add({ id: 'pet6', cat: 'loot', name: 'Menagerie', desc: 'Find 6 companions.', pts: 15, test: (S) => pets(S) >= 6, prog: (S) => [pets(S), 6] });
  add({ id: 'pet_all', cat: 'loot', name: 'They Follow Me Home', desc: 'Find all 12 companions.', pts: 30, title: 'the Beastfriend', test: (S) => pets(S) >= 12, prog: (S) => [pets(S), 12] });
  add({ id: 'mount1', cat: 'loot', name: 'In the Saddle', desc: 'Own a mount.', pts: 10, test: (S) => mounts(S) >= 1 });
  add({ id: 'mount_all', cat: 'loot', name: 'A Stable of My Own', desc: 'Own all four mounts.', pts: 30, title: 'the Rider', test: (S) => mounts(S) >= 4, prog: (S) => [mounts(S), 4] });
  add({ id: 'relic1', cat: 'loot', name: 'A Thing of Power', desc: 'Find a relic, the legendary of a talent tree.', pts: 15, test: (S) => (S.C.n.relic || 0) >= 1 });
  add({ id: 'relic3', cat: 'loot', name: 'Three Paths, Three Relics', desc: "Wear or carry the relic of each of your class's three trees.", pts: 30, test: (S) => classRelics(S.p.cls).every((r) => S.worn.concat(S.p.bags.filter(Boolean)).some((it) => it.relic === r.id)) });
}

// ----------------------------------------------------------------- tooltips
// The body of the tooltip of a fish, a meal or bait ('' for anything else).
function anglerTooltip(it, p) {
  if (it.kind === 'mat' && MATS[it.mid] && MATS[it.mid].fish) {
    const f = MATS[it.mid].fish, s = FISH_SPOT_BY_ZONE[f.zone], rec = typeof fishRecord === 'function' ? fishRecord(f.id) : null;
    return `<div>${FISH_GRADE[f.grade].name} fish · ${escapeHTML(s.name)}</div><div class="tt-dim">${f.grade === 't' ? 'A trophy: sell it dear, or keep it to boast.' : `Cooks into ${FOODS[Object.keys(FOODS).find((k) => FOODS[k].grade === f.grade)].name}.`}</div>${rec ? `<div class="tt-dim">Caught ${rec.n} · best ${rec.w.toFixed(1)} kg</div>` : ''}`;
  }
  if (it.kind === 'food') return `<div class="tt-stat">Use: Well Fed for ${FOOD_DUR / 60} minutes${p ? `: ${foodText(it.fid, it.tier, p)}` : ''}, and restores some health.</div><div class="tt-dim">The second bonus is always the eater's main stat: Strength for warriors and dawnknights, Agility for hunters and rogues, Intellect for casters.</div><div class="tt-dim">A meal runs beside any elixir. Not in combat.</div>`;
  if (it.kind === 'bait') return `<div class="tt-stat">${BAITS[it.bid].desc}</div>`;
  return '';
}
