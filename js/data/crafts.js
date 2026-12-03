'use strict';
// Professions, crafting materials, bags, tools and elixirs.
//
// Materials come in five tiers that follow the zones (Brightvale and
// Scorchfield are tier 1, Frostspire tier 5). Gathering (Mining, Herbalism)
// needs a tool from any merchant; a character may also learn two of the five
// crafting professions. Every skill runs from 1 to 100 and each material tier
// needs some skill (TIER_REQ) to gather or craft with.

const BACKPACK = 6; // slots every character has without bags
const BAG_SLOTS = 4;
const BANK_SIZE = 30; // the shared town chest
const SKILL_MAX = 100;
const TIER_REQ = [1, 15, 30, 45, 60];
const TIER_ILVL = [6, 10, 14, 18, 23];
// The level range a tier's materials come from, for the experience working them gives.
const TIER_LVLS = [[1, 6], [6, 10], [10, 14], [14, 18], [18, 30]];
// Masterwork: past skill 60 the top tier's gear gains an item level every 6 skill, up to 29.
function craftIlvl(skill, tier) { return TIER_ILVL[tier - 1] + (tier >= 5 ? clamp(Math.floor((skill - TIER_REQ[4]) / 6), 0, 6) : 0); }
const NODE_RESPAWN = 120; // seconds before a gathered vein or herb grows back
const MAX_CRAFT_PROFS = 2;

const ZONE_TIER = { brightvale: 1, scorchfield: 1, greywood: 2, saltmarsh: 3, duskfen: 4, cinderpeak: 5, frostspire: 5, citadel: 5, starfall: 5 };
function tierForLevel(L) { return L <= 6 ? 1 : L <= 10 ? 2 : L <= 14 ? 3 : L <= 18 ? 4 : 5; }

// ---------- materials ----------
const MAT_NAMES = {
  ore: ['Copper Ore', 'Iron Ore', 'Cobalt Ore', 'Duskiron Ore', 'Embersteel Ore'],
  gem: ['Agate', 'Jade', 'Aquamarine', 'Amethyst', 'Fire Opal'],
  herb: ['Dawnpetal', 'Briarroot', 'Saltbloom', 'Gloomcap', 'Emberbloom'],
  hide: ['Rough Hide', 'Sturdy Hide', 'Scaled Hide', 'Bog Hide', 'Wyrmhide'],
  cloth: ['Linen Cloth', 'Wool Cloth', 'Sailcloth', 'Duskweave Cloth', 'Starweave Cloth'],
};
// what each material is for, shown on its tooltip
const MAT_USE = { ore: 'Blacksmithing, Jewelcrafting', gem: 'Jewelcrafting', herb: 'Alchemy', hide: 'Leatherworking', cloth: 'Tailoring' };
const MAT_COLOR = { ore: ['#d0803a', '#8a8f98', '#3a6ad0', '#6a3a9a', '#ff6a20'], gem: ['#d08a40', '#40b060', '#60c0e0', '#9a50d0', '#ff7030'], herb: ['#f0e070', '#8a5a30', '#a0d0f0', '#8040c0', '#ff5030'], hide: ['#b08a60', '#7a5232', '#4a8a7a', '#4a6a3a', '#a03020'], cloth: ['#e8e0c8', '#a0a0a8', '#d8d0b0', '#6a3a8a', '#2a3a8a'] };
const MAT_PRICE = [4, 9, 16, 26, 40];
const MATS = {};
for (const type in MAT_NAMES) MAT_NAMES[type].forEach((n, i) => { MATS[type + (i + 1)] = { id: type + (i + 1), name: n, type, tier: i + 1, price: MAT_PRICE[i] * (type === 'gem' ? 3 : 1) }; });
function makeMat(id, count) {
  const m = MATS[id];
  return { uid: uid(), kind: 'mat', mid: id, name: m.name, q: m.type === 'gem' ? 2 : 1, count: count || 1, stack: 20, price: m.price };
}

// ---------- bags ----------
const BAGS = {
  4: { name: 'Small Pouch', q: 1, price: 150 },
  5: { name: 'Linen Satchel', q: 1, price: 400 },
  6: { name: "Traveler's Pack", q: 2, price: 900 },
  7: { name: 'Woven Rucksack', q: 2, price: 1800 },
  8: { name: "Adventurer's Backpack", q: 3, price: 3500 },
};
function makeBag(size, name) {
  const b = BAGS[size];
  return { uid: uid(), kind: 'bag', size, name: name || b.name, q: b.q, price: Math.round(b.price / 4) };
}
// the bag a zone's merchants sell, and the size creatures there drop
function zoneBagSize(tier) { return Math.min(8, 3 + tier); }

// ---------- tools ----------
const TOOLS = {
  pick: { name: 'Mining Pick', prof: 'mining', price: 80, art: 'tool_pick' },
  sickle: { name: "Herbalist's Sickle", prof: 'herbalism', price: 80, art: 'tool_sickle' },
};

// ---------- elixirs (Alchemy) ----------
const ELIXIR_TIER = ['Minor', 'Lesser', '', 'Greater', 'Superior'];
const ELIXIR_DUR = 900; // 15 minutes
const ELIXIRS = {
  might: { name: 'Elixir of Might', art: 'el_might', mods: (t) => ({ dmg: 1.03 + 0.015 * t }), text: (t) => `+${Math.round((0.03 + 0.015 * t) * 1000) / 10}% damage` },
  stoneskin: { name: 'Elixir of Stoneskin', art: 'el_stone', mods: (t) => ({ taken: 1 - (0.03 + 0.015 * t) }), text: (t) => `${Math.round((0.03 + 0.015 * t) * 1000) / 10}% less damage taken` },
  swiftness: { name: 'Elixir of Swiftness', art: 'el_swift', mods: (t) => ({ haste: 1.03 + 0.012 * t, speed: 1.1 }), text: (t) => `+${Math.round((0.03 + 0.012 * t) * 1000) / 10}% attack and casting speed, +10% movement speed` },
};
function makeElixir(eid, tier, count) {
  const e = ELIXIRS[eid];
  return { uid: uid(), kind: 'elixir', eid, tier, name: `${ELIXIR_TIER[tier - 1]} ${e.name}`.trim(), q: 1, count: count || 1, stack: 10, price: 6 * MAT_PRICE[tier - 1] };
}

// ---------- professions ----------
const PROFS = {
  mining: { name: 'Mining', gather: 'ore', tool: 'pick', art: 'pr_mining', desc: 'Mine ore, and now and then a gem, from rock veins. Needs a Mining Pick.' },
  herbalism: { name: 'Herbalism', gather: 'herb', tool: 'sickle', art: 'pr_herbalism', desc: "Pick herbs in the wild. Needs a Herbalist's Sickle." },
  blacksmithing: { name: 'Blacksmithing', art: 'pr_blacksmithing', desc: 'Forge weapons, shields, mail and plate from ore.' },
  leatherworking: { name: 'Leatherworking', art: 'pr_leatherworking', desc: 'Make leather armor and bows from the hides of beasts.' },
  tailoring: { name: 'Tailoring', art: 'pr_tailoring', desc: 'Sew cloth armor and bags from cloth taken from humanoids.' },
  alchemy: { name: 'Alchemy', art: 'pr_alchemy', desc: 'Brew healing and mana potions and elixirs from herbs.' },
  jewelcrafting: { name: 'Jewelcrafting', art: 'pr_jewelcrafting', desc: 'Set gems in metal: rings, amulets, orbs and staves.' },
};
const GATHER_PROFS = ['mining', 'herbalism'];
const CRAFT_PROFS = ['blacksmithing', 'leatherworking', 'tailoring', 'alchemy', 'jewelcrafting'];

// Adjective for crafted gear by its main material and tier.
const CRAFT_ADJ = {
  ore: ['Copper', 'Iron', 'Cobalt', 'Duskiron', 'Embersteel'],
  hide: ['Rugged', 'Sturdy', 'Scaled', 'Fenstalker', 'Wyrmhide'],
  cloth: ['Linen', 'Woolen', 'Sailcloth', 'Duskweave', 'Starweave'],
  gem: ['Agate', 'Jade', 'Aquamarine', 'Amethyst', 'Fire Opal'],
};

// Recipes. Every recipe can be made at any of the five tiers: the tier picks
// the materials, the skill needed and the item level. mats: [[type, n]...].
const RECIPES = [];
function addRecipe(r) { RECIPES.push(r); }
for (const [sub, noun, n] of [['sword', 'Longsword', 7], ['axe', 'War Axe', 7], ['mace', 'Mace', 7], ['dagger', 'Dagger', 5]]) addRecipe({ id: 'bs_' + sub, prof: 'blacksmithing', name: noun, make: { slot: 'weapon', sub }, mats: [['ore', n]], adj: 'ore' });
addRecipe({ id: 'bs_shield', prof: 'blacksmithing', name: 'Shield', make: { slot: 'offhand', sub: 'shield' }, mats: [['ore', 7]], adj: 'ore' });
const ARMOR_COST = { head: 5, chest: 8, legs: 7, hands: 4, feet: 4 };
for (const [prof, armor, mat, extra] of [['blacksmithing', 'mail', 'ore', 1], ['blacksmithing', 'plate', 'ore', 2], ['leatherworking', 'leather', 'hide', 0], ['tailoring', 'cloth', 'cloth', 0]]) {
  for (const slot of ['head', 'chest', 'legs', 'hands', 'feet']) {
    addRecipe({ id: `${prof.slice(0, 2)}_${armor}_${slot}`, prof, name: ARMOR_NAMES[armor][slot][0], kind: armor, make: { slot, sub: armor }, mats: [[mat, ARMOR_COST[slot] + extra]], adj: mat });
  }
}
addRecipe({ id: 'lw_bow', prof: 'leatherworking', name: 'Longbow', make: { slot: 'weapon', sub: 'bow' }, mats: [['hide', 6]], adj: 'hide' });
addRecipe({ id: 'tl_bag', prof: 'tailoring', name: 'Bag', make: { bag: 1 }, mats: [['cloth', 0]], adj: 'cloth' }); // cloth count by tier, below
addRecipe({ id: 'al_hp', prof: 'alchemy', name: 'Healing Potion', make: { potion: 'hp' }, mats: [['herb', 2]] });
addRecipe({ id: 'al_mp', prof: 'alchemy', name: 'Mana Potion', make: { potion: 'mp' }, mats: [['herb', 2]] });
for (const eid of ['might', 'stoneskin', 'swiftness']) addRecipe({ id: 'al_' + eid, prof: 'alchemy', name: ELIXIRS[eid].name, make: { elixir: eid }, mats: [['herb', 3]] });
for (const [slot, sub, noun, ore, gem] of [['ring', 'ring', 'Ring', 3, 1], ['neck', 'neck', 'Amulet', 3, 1], ['offhand', 'orb', 'Orb', 4, 2], ['weapon', 'staff', 'Staff', 6, 2]]) {
  addRecipe({ id: 'jc_' + sub, prof: 'jewelcrafting', name: noun, make: { slot, sub }, mats: [['ore', ore], ['gem', gem]], adj: 'gem' });
}
const RECIPE_BY_ID = {};
for (const r of RECIPES) RECIPE_BY_ID[r.id] = r;

// Materials a recipe needs at a tier: [[matId, n]...].
function recipeMats(r, tier) {
  if (r.make.bag) return [['cloth' + tier, 4 + 2 * tier]];
  return r.mats.map(([type, n]) => [type + tier, n]);
}
// Alchemy potion tier for a material tier; the top tier brews superior potions once
// the alchemist is high enough to drink them.
const POTION_TIER = [1, 2, 3, 4, 4];
function potionTier(p, tier) { return tier >= 5 && p.level >= POTIONS.hp5.req ? 5 : POTION_TIER[tier - 1]; }

// Skill-up chance for working a tier at a skill: orange always, yellow often,
// green rarely, grey never.
function skillColor(skill, tier) {
  const d = skill - TIER_REQ[tier - 1];
  return d < 0 ? 'red' : d < 15 ? 'orange' : d < 30 ? 'yellow' : d < 45 ? 'green' : 'grey';
}
const SKILL_UP = { orange: 1, yellow: 0.6, green: 0.25, grey: 0, red: 0 };
const SKILL_COLOR = { red: '#ff4040', orange: '#ff8040', yellow: '#ffff00', green: '#40c040', grey: '#808080' };

// ---------- world: merchants and the town chest ----------
// Every town merchant also sells both tools and the bag of their zone.
for (const id in NPCS) {
  const n = NPCS[id];
  if (!n.vendor || !SCREENS[n.screen]) continue;
  n.vendor.push('tool:pick', 'tool:sickle', 'bag:' + zoneBagSize(ZONE_TIER[SCREENS[n.screen].zone]));
}
// Towns are 35% wider than a screen (the camera follows the player), with
// their townsfolk and doors spread across the street.
const TOWN_W = Math.round(VW * 1.35);
for (const id of HUBS) {
  const sc = SCREENS[id];
  if (sc.w) continue;
  sc.w = TOWN_W;
  for (const n of sc.npcs || []) if (NPCS[n].screen === id) NPCS[n].x = Math.round(NPCS[n].x * 1.35);
  for (const o of sc.objects || []) o.x = Math.round(o.x * 1.35);
}
// A bank chest in every town, in the widest gap between townsfolk on the right
// half of the street (the screen edges sit under the phone's touch buttons).
for (const id of HUBS) {
  const sc = SCREENS[id];
  const xs = (sc.npcs || []).map((n) => NPCS[n].x).concat((sc.objects || []).map((o) => o.x)).sort((a, b) => a - b);
  let x = 760, best = 0;
  for (let i = 1; i < xs.length; i++) { const gap = xs[i] - xs[i - 1], mid = (xs[i] + xs[i - 1]) / 2; if (mid >= 650 && mid <= 1100 && gap >= best) { best = gap; x = Math.round(mid); } }
  (sc.objects || (sc.objects = [])).push({ t: 'bank', x });
}
