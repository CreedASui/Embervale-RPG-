'use strict';
// Items: procedurally generated gear (class-aware), potions, junk and quest items.

const QUALITY = [
  { name: 'Poor', color: '#9d9d9d', budget: 0, price: 0.5, dps: 0.9 },
  { name: 'Common', color: '#ffffff', budget: 0.25, price: 1, dps: 1 },
  { name: 'Uncommon', color: '#1eff00', budget: 1, price: 2.5, dps: 1.1 },
  { name: 'Rare', color: '#3a8cff', budget: 1.35, price: 5, dps: 1.2 },
  { name: 'Epic', color: '#b048f8', budget: 1.8, price: 10, dps: 1.35 },
  { name: 'Legendary', color: '#ff8000', budget: 2.25, price: 20, dps: 1.5 },
];

const SLOTS = ['weapon', 'offhand', 'head', 'chest', 'legs', 'hands', 'feet', 'neck', 'ring'];
// Where gear is worn. An item's own slot is one of SLOTS; a ring fits either finger.
const EQUIP_SLOTS = [...SLOTS, 'ring2'];
const SLOT_NAME = { ring2: 'Finger', weapon: 'Main Hand', offhand: 'Off Hand', head: 'Head', chest: 'Chest', legs: 'Legs', hands: 'Hands', feet: 'Feet', neck: 'Neck', ring: 'Finger' };
const SLOT_BUDGET = { weapon: 0.6, offhand: 0.6, head: 1, chest: 1, legs: 1, hands: 0.75, feet: 0.75, neck: 0.7, ring: 0.7 };
const SLOT_WEIGHT = { weapon: 11, offhand: 7, head: 12, chest: 14, legs: 14, hands: 12, feet: 12, neck: 8, ring: 9 };
const ARMOR_RANK = { cloth: 0, leather: 1, mail: 2, plate: 3 };
const ARMOR_A = { cloth: 1.4, leather: 2.8, mail: 4.8, plate: 7.2 };
const ARMOR_B = { cloth: 3, leather: 6, mail: 10, plate: 14 };
const ARMOR_SLOT = { head: 1, chest: 1.4, legs: 1.2, hands: 0.8, feet: 0.9 };

const WEAPON_BASES = {
  sword: { names: ['Shortsword', 'Longsword', 'Broadsword', 'Saber', 'Bastard Sword'], speed: 2.1, dpsMul: 1 },
  axe: { names: ['Hatchet', 'Hand Axe', 'Cleaver', 'War Axe', 'Splitter'], speed: 2.3, dpsMul: 1.02 },
  mace: { names: ['Cudgel', 'Mace', 'War Hammer', 'Morningstar', 'Flanged Mace'], speed: 2.3, dpsMul: 1 },
  dagger: { names: ['Knife', 'Dagger', 'Dirk', 'Stiletto', 'Kris'], speed: 1.5, dpsMul: 0.96 },
  staff: { names: ['Walking Staff', 'Quarterstaff', 'Gnarled Staff', 'Battle Staff', 'Spire Staff'], speed: 3.0, dpsMul: 1.25 },
  bow: { names: ['Shortbow', 'Hunting Bow', 'Longbow', 'Recurve Bow', 'Warbow'], speed: 2.8, dpsMul: 1.05 },
  // two-handed: slower, harder hits and bigger stats, but no shield
  greatsword: { names: ['Greatsword', 'Claymore', 'Zweihander', 'Executioner Blade', 'Kingsblade'], speed: 3.8, dpsMul: 1.5 },
  greatmace: { names: ['Maul', 'Great Hammer', 'War Maul', 'Earthsplitter', 'Titan Hammer'], speed: 3.9, dpsMul: 1.5 },
};
const TWO_HAND = { greatsword: 1, greatmace: 1 };
// A staff fills both hands too (it is not in the table: that one is the great melee weapons).
function isTwoHand(it) { return !!(it && it.slot === 'weapon' && (TWO_HAND[it.sub] || it.sub === 'staff')); }
// Dual wielding: warriors and rogues may hold a second one-handed weapon in the off hand.
// It swings on its own timer for half damage (talents raise that). There is no miss penalty:
// the game has no hit chance on gear to offset one.
const DUAL_OFF_MULT = 0.5;
function offWeapon(p) { const o = p.equip && p.equip.offhand; return o && o.slot === 'weapon' ? o : null; }
// Whether a hero fights with a weapon in the off hand: one is held there, or the class holds
// nothing else there (a rogue). Aimed finds for that hand are then one-handed weapons, not shields.
function dualHand(p) { const cls = CLASSES[p.cls]; return !!(cls.dualOff && (offWeapon(p) || !cls.offhand)); }
function canOffhandWeapon(p, it) {
  const cls = CLASSES[p.cls];
  if (!it || it.kind !== 'equip' || it.slot !== 'weapon') return 'That is not a weapon';
  if (!cls.dualOff) return `${cls.name}s cannot wield two weapons`;
  if (TWO_HAND[it.sub]) return 'A two-handed weapon needs both hands';
  if (!cls.dualOff.includes(it.sub)) return `${cls.name}s cannot hold a ${it.sub} in the off hand`;
  if (it.req > p.level) return `Requires level ${it.req}`;
  if (isTwoHand(p.equip.weapon)) return 'You cannot use an off-hand weapon with a two-handed weapon';
  return null;
}
// Weapons made before a speed change take the new speed: one-handers keep their damage per
// second (smaller, quicker hits), two-handers also gain the bigger two-hand bonus.
// A weapon that fills both hands is worth about two one-handers: BOTH_HANDS times the
// stats (a staff, worth a one-hander and an orb, has twice) and, for the melee ones,
// half again the damage per second - what a second weapon in the off hand adds.
const BOTH_HANDS = 1.9;
function bothHands(it) { return !!(it && it.slot === 'weapon' && (TWO_HAND[it.sub] || it.sub === 'bow')); }
// Names retired because another game uses them word for word: stored items take the new
// ones (their ids and keys are unchanged). Returns whether the name changed.
const RENAMED_ITEMS = [[/ of Starfire\b/, ' of Starglow'], [/\bElixir of Stoneskin\b/, 'Elixir of Bedrock'], [/\bFlask of the Titan\b/, 'Mountainheart Flask']];
function migrateItemName(it) {
  if (!it || typeof it.name !== 'string') return false;
  let n = it.name;
  for (const [re, to] of RENAMED_ITEMS) n = n.replace(re, to);
  if (n === it.name) return false;
  it.name = n;
  return true;
}

function migrateWeapon(it) {
  if (!it || it.kind !== 'equip' || it.slot !== 'weapon') return;
  const b = WEAPON_BASES[it.sub];
  // made before two-handers were worth two weapons
  if (b && !it.hb) {
    it.hb = 1;
    if (bothHands(it)) {
      const k = BOTH_HANDS / (TWO_HAND[it.sub] ? 1.7 : 1);
      for (const s in it.stats || {}) it.stats[s] = Math.max(it.stats[s], Math.round(it.stats[s] * k));
      if (TWO_HAND[it.sub]) { it.dmin = Math.round(it.dmin * 1.5 / 1.4); it.dmax = Math.max(it.dmin + 1, Math.round(it.dmax * 1.5 / 1.4)); }
    }
  }
  if (!b || !it.speed || Math.abs(it.speed - b.speed) < 0.01) return;
  const k = (b.speed / it.speed) * (TWO_HAND[it.sub] ? 1.5 / 1.34 : 1);
  it.dmin = Math.max(1, Math.round(it.dmin * k)); it.dmax = Math.max(it.dmin + 1, Math.round(it.dmax * k));
  it.speed = b.speed;
}
const ARMOR_NAMES = {
  cloth: { head: ['Hood', 'Cowl', 'Circlet'], chest: ['Robe', 'Vestments', 'Tunic'], legs: ['Leggings', 'Trousers'], hands: ['Gloves', 'Handwraps'], feet: ['Slippers', 'Sandals'] },
  leather: { head: ['Cap', 'Mask', 'Headband'], chest: ['Jerkin', 'Vest', 'Tunic'], legs: ['Breeches', 'Legguards'], hands: ['Gloves', 'Grips'], feet: ['Boots', 'Treads'] },
  mail: { head: ['Coif', 'Chain Helm'], chest: ['Hauberk', 'Chain Vest', 'Mail Shirt'], legs: ['Chain Leggings', 'Mail Kilt'], hands: ['Mail Gloves', 'Chain Gauntlets'], feet: ['Chain Boots', 'Mail Sabatons'] },
  plate: { head: ['Helm', 'Greathelm', 'Visor'], chest: ['Breastplate', 'Chestguard', 'Cuirass'], legs: ['Legplates', 'Greaves'], hands: ['Gauntlets', 'Handguards'], feet: ['Sabatons', 'Warboots'] },
};
const OFFHAND_NAMES = { shield: ['Buckler', 'Round Shield', 'Kite Shield', 'Tower Shield', 'Aegis'], orb: ['Orb', 'Tome', 'Crystal', 'Focus', 'Lantern'] };
const JEWEL_NAMES = { neck: ['Pendant', 'Amulet', 'Choker', 'Talisman'], ring: ['Band', 'Ring', 'Signet', 'Loop'] };
const COMMON_PREFIX = ['Worn', 'Simple', 'Sturdy', 'Fine', 'Tempered', 'Gleaming'];
const RARE_PREFIX = ['Runed', 'Ancestral', 'Moonlit', 'Emberforged', 'Gravewarden', 'Tidebound', 'Thornwoven', 'Frostbitten', 'Sunblessed', 'Duskwoven'];

const SUFFIX = {
  might: { n: 'of Might', w: { str: 1 } },
  grace: { n: 'of Grace', w: { agi: 1 } },
  endure: { n: 'of Endurance', w: { sta: 1 } },
  insight: { n: 'of Insight', w: { int: 1 } },
  serene: { n: 'of Serenity', w: { spi: 1 } },
  warden: { n: 'of the Warden', w: { str: 0.6, sta: 0.4 } },
  stalker: { n: 'of the Stalker', w: { agi: 0.6, sta: 0.4 } },
  sage: { n: 'of the Sage', w: { int: 0.6, spi: 0.4 } },
  seer: { n: 'of the Seer', w: { int: 0.6, sta: 0.4 } },
  duelist: { n: 'of the Duelist', w: { str: 0.5, agi: 0.5 } },
  pilgrim: { n: 'of the Pilgrim', w: { spi: 0.5, sta: 0.5 } },
  tempest: { n: 'of the Tempest', w: { int: 0.5, agi: 0.5 } },
  champion: { n: 'of the Champion', w: { str: 0.4, sta: 0.4, agi: 0.2 } },
  archmage: { n: 'of the Archmage', w: { int: 0.45, spi: 0.3, sta: 0.25 } },
  shadow: { n: 'of the Shadowstalker', w: { agi: 0.45, sta: 0.35, str: 0.2 } },
  oracle: { n: 'of the Oracle', w: { int: 0.4, spi: 0.3, sta: 0.3 } },
  storm: { n: 'of the Storm', w: { int: 0.4, str: 0.3, sta: 0.3 } },
  thunder: { n: 'of Thunder', w: { str: 0.5, sta: 0.3, int: 0.2 } },
  wild: { n: 'of the Wild', w: { agi: 0.35, int: 0.35, sta: 0.3 } },
  ranger: { n: 'of the Ranger', w: { agi: 0.45, sta: 0.3, int: 0.25 } },
};
const CLASS_SUFFIX = {
  warrior: ['might', 'warden', 'duelist', 'endure', 'champion'],
  paladin: ['might', 'warden', 'endure', 'champion', 'storm'],
  hunter: ['grace', 'stalker', 'ranger', 'tempest'],
  rogue: ['grace', 'stalker', 'duelist', 'shadow'],
  priest: ['insight', 'sage', 'serene', 'pilgrim', 'oracle'],
  shaman: ['insight', 'seer', 'warden', 'storm', 'thunder'],
  mage: ['insight', 'sage', 'seer', 'archmage'],
  warlock: ['insight', 'seer', 'sage', 'archmage'],
  druid: ['insight', 'sage', 'tempest', 'wild', 'seer'],
};
// A second family of suffixes: half the usual main stat, and a secondary effect in its place
// (dodge, critical strikes, armor, health, mana return, attack speed, one school of magic, healing).
// `main` takes the wearer's first stat (d when found by nobody in particular); fx uses the talent keys of p.T.
const SIDE_SUFFIX = {
  evasion: { n: 'of Evasion', main: 1, d: 'agi', fx: { dodge: 0.01 } },
  precision: { n: 'of Precision', main: 1, d: 'agi', fx: { crit: 0.01 } },
  brilliance: { n: 'of Brilliance', main: 1, d: 'int', fx: { scrit: 0.01 } },
  bulwark: { n: 'of the Bulwark', w: { sta: 0.5 }, fx: { armor: 0.03 } },
  vigor: { n: 'of Vigor', w: { sta: 0.5 }, fx: { hp: 0.02 } },
  focus: { n: 'of Focus', main: 1, d: 'int', fx: { regen: 0.04 } },
  swiftness: { n: 'of Swiftness', main: 1, d: 'agi', fx: { haste: 0.01 } },
  mending: { n: 'of Mending', main: 1, d: 'int', fx: { heal: 0.02 } },
  cinders: { n: 'of Cinders', main: 1, d: 'int', fx: { dmg_fire: 0.02 } },
  rime: { n: 'of Rime', main: 1, d: 'int', fx: { dmg_frost: 0.02 } },
  grove: { n: 'of the Grove', main: 1, d: 'int', fx: { dmg_nature: 0.02 } },
  gloom: { n: 'of Gloom', main: 1, d: 'int', fx: { dmg_shadow: 0.02 } },
  daybreak: { n: 'of Daybreak', main: 1, d: 'int', fx: { dmg_holy: 0.02 } },
  starfire: { n: 'of Starglow', main: 1, d: 'int', fx: { dmg_arcane: 0.02 } },
};
const CLASS_SIDE = {
  warrior: ['precision', 'bulwark', 'vigor', 'swiftness'],
  paladin: ['precision', 'bulwark', 'vigor', 'daybreak', 'mending'],
  hunter: ['precision', 'evasion', 'swiftness', 'vigor'],
  rogue: ['precision', 'evasion', 'swiftness', 'vigor'],
  priest: ['brilliance', 'focus', 'mending', 'daybreak', 'gloom'],
  shaman: ['brilliance', 'focus', 'mending', 'grove', 'precision'],
  mage: ['brilliance', 'focus', 'cinders', 'rime', 'starfire'],
  warlock: ['brilliance', 'focus', 'gloom', 'vigor'],
  druid: ['brilliance', 'focus', 'mending', 'grove', 'starfire', 'evasion'],
};
const SIDE_CHANCE = 0.3; // of uncommon and rare finds
const SIDE_MAIN = 0.5; // share of the stat budget left to the main stat
for (const k in SIDE_SUFFIX) SUFFIX[k] = SIDE_SUFFIX[k];
function sideWeights(sx, clsKey) {
  if (sx.w) return sx.w;
  const cls = clsKey && CLASSES[clsKey];
  // casters' effects ride on Intellect, fighters' on their own first stat
  const stat = !cls ? sx.d : sx.d === 'int' ? (cls.prio.includes('int') ? 'int' : cls.prio[0]) : cls.prio[0] === 'int' ? (cls.prio.find((x) => x === 'agi' || x === 'str') || 'int') : cls.prio[0];
  return { [stat]: SIDE_MAIN };
}
const MULTI_SUFFIX = ['champion', 'archmage', 'shadow', 'oracle', 'storm', 'thunder', 'wild', 'ranger'];
const STAT_NAMES = { str: 'Strength', agi: 'Agility', sta: 'Stamina', int: 'Intellect', spi: 'Spirit', sp: 'Spell Power', ap: 'Attack Power' };
const STAT_KEYS = ['str', 'agi', 'sta', 'int', 'spi', 'sp', 'ap']; // every stat a piece can carry, in the order they are listed

// Power. Intellect and Spirit on a piece bring Spell Power with them, Strength and Agility
// Attack Power - a little more on one piece, a little less on another. What is held in the
// hands (a weapon, an orb, a shield) carries twice the Spell Power, so a caster's blade is a
// caster's blade. A class with no use for one of the two does not get it.
const POWER_ONLY = { warrior: 'ap', rogue: 'ap', hunter: 'ap', mage: 'sp', priest: 'sp', warlock: 'sp' };
const POWER_SP = { int: 0.35, spi: 0.2 }, POWER_AP = 0.5, POWER_HELD = 2;
function gearPower(it, clsKey, roll) {
  const st = it.stats, only = POWER_ONLY[clsKey], k = roll == null ? 1 : roll;
  const held = it.slot === 'weapon' || it.slot === 'offhand' ? POWER_HELD : 1;
  const sp = Math.round(((st.int || 0) * POWER_SP.int + (st.spi || 0) * POWER_SP.spi) * held * k);
  const ap = Math.round(((st.str || 0) + (st.agi || 0)) * POWER_AP * k);
  if (sp > 0 && only !== 'ap') st.sp = sp;
  if (ap > 0 && only !== 'sp') st.ap = ap;
  it.pw = 1;
}
// ---------- legendaries ----------
// Every legendary is one of a kind: a named piece with its own spread of stats, its own
// strike of power and its own share of Spell Power or Attack Power (1 is the usual amount).
// Found at any level from the high teens on, it has the strength of where it was found.
// (The relics of js/data/angler.js are the legendary rings and amulets of the talent trees.)
// [id, name, slot, kind, stats, proc, power, the classes it is found by]
const UNIQUE_LIST = [
  // two-handed
  ['mountainfall', 'Mountainfall', 'weapon', 'greatmace', { str: 0.8, sta: 0.2 }, 'flame', 1.3, 'warrior paladin shaman'],
  ['tempestanvil', 'Anvil of the Tempest', 'weapon', 'greatmace', { int: 0.45, str: 0.3, sta: 0.25 }, 'storm', 1.1, 'shaman paladin'],
  ['lastoath', 'The Last Oath', 'weapon', 'greatsword', { str: 0.55, sta: 0.3, agi: 0.15 }, 'dawn', 1, 'warrior paladin'],
  ['crownfall', 'Crownfall', 'weapon', 'greatsword', { sta: 0.55, str: 0.45 }, 'shadow', 0.9, 'warrior paladin'],
  ['redwinter', 'Red Winter', 'weapon', 'greatsword', { str: 0.6, agi: 0.4 }, 'frost', 1.4, 'warrior'],
  ['dawnchoir', 'Pillar of the Dawn Choir', 'weapon', 'staff', { spi: 0.5, int: 0.5 }, 'dawn', 1.1, 'priest druid'],
  ['emberspire', 'Emberspire', 'weapon', 'staff', { int: 0.8, sta: 0.2 }, 'flame', 1.4, 'mage warlock'],
  ['rootmother', "Rootmother's Crook", 'weapon', 'staff', { int: 0.4, sta: 0.35, spi: 0.25 }, 'life', 1, 'druid shaman'],
  ['gravebloom', 'Gravebloom Stave', 'weapon', 'staff', { int: 0.55, sta: 0.45 }, 'shadow', 1.2, 'warlock priest'],
  ['stormwake', 'Stormwake', 'weapon', 'staff', { int: 0.65, sta: 0.35 }, 'storm', 1.2, 'shaman mage'],
  ['skysplitter', 'Skysplitter', 'weapon', 'bow', { agi: 0.8, sta: 0.2 }, 'storm', 1.3, 'hunter'],
  ['wintersbreath', "Winter's Breath", 'weapon', 'bow', { agi: 0.5, int: 0.25, sta: 0.25 }, 'frost', 1, 'hunter'],
  ['longwatch', 'The Long Watch', 'weapon', 'bow', { sta: 0.55, agi: 0.45 }, 'life', 0.9, 'hunter'],
  // one-handed
  ['emberfang', 'Emberfang', 'weapon', 'sword', { str: 0.6, sta: 0.25, agi: 0.15 }, 'flame', 1.1, 'warrior paladin'],
  ['duskrazor', 'Duskrazor', 'weapon', 'sword', { agi: 0.7, sta: 0.3 }, 'shadow', 1.1, 'rogue'],
  ['ninthstar', 'Blade of the Ninth Star', 'weapon', 'sword', { int: 0.7, spi: 0.3 }, 'frost', 1.4, 'mage warlock priest druid'],
  ['unbroken', 'Gavel of the Unbroken', 'weapon', 'mace', { sta: 0.55, str: 0.45 }, 'life', 0.9, 'warrior paladin'],
  ['morninglight', 'Morninglight Scepter', 'weapon', 'mace', { spi: 0.5, int: 0.5 }, 'dawn', 1.2, 'priest druid mage'],
  ['gravebell', 'Gravebell', 'weapon', 'mace', { int: 0.6, sta: 0.4 }, 'shadow', 1.3, 'warlock mage priest'],
  ['thunderhead', 'Thunderhead', 'weapon', 'mace', { int: 0.4, str: 0.35, sta: 0.25 }, 'storm', 1.1, 'shaman paladin'],
  ['knucklebone', 'Old Knucklebone', 'weapon', 'mace', { agi: 0.5, str: 0.3, sta: 0.2 }, 'frost', 1, 'rogue'],
  ['reaversgrin', "Reaver's Grin", 'weapon', 'axe', { str: 0.7, sta: 0.3 }, 'flame', 1.2, 'warrior shaman'],
  ['galecleaver', 'Galecleaver', 'weapon', 'axe', { str: 0.4, int: 0.3, agi: 0.3 }, 'storm', 1, 'shaman warrior'],
  ['hollowmoon', 'Fang of the Hollow Moon', 'weapon', 'dagger', { agi: 0.75, sta: 0.25 }, 'shadow', 1.3, 'rogue'],
  ['patientneedle', 'The Patient Needle', 'weapon', 'dagger', { agi: 0.45, str: 0.3, sta: 0.25 }, 'frost', 1, 'rogue'],
  ['unspoken', 'Athame of Unspoken Names', 'weapon', 'dagger', { int: 0.7, sta: 0.3 }, 'shadow', 1.6, 'warlock mage priest'],
  ['starlessnight', 'Icicle of the Starless Night', 'weapon', 'dagger', { int: 0.5, spi: 0.5 }, 'frost', 1.2, 'mage priest druid'],
  ['thornkiss', 'Thornkiss', 'weapon', 'dagger', { int: 0.4, agi: 0.3, sta: 0.3 }, 'life', 1, 'druid'],
  // the off hand
  ['sleepingking', 'Bulwark of the Sleeping King', 'offhand', 'shield', { sta: 0.6, str: 0.4 }, 'life', 0.9, 'warrior paladin'],
  ['sunwall', 'Sunwall', 'offhand', 'shield', { str: 0.65, sta: 0.35 }, 'dawn', 1.2, 'paladin warrior shaman'],
  ['tideturner', 'Tideturner', 'offhand', 'shield', { int: 0.5, sta: 0.5 }, 'frost', 1.1, 'shaman paladin'],
  ['eyeninth', 'Eye of the Ninth Star', 'offhand', 'orb', { int: 0.75, spi: 0.25 }, 'frost', 1.5, 'mage warlock'],
  ['kindghosts', 'Lantern of Kind Ghosts', 'offhand', 'orb', { spi: 0.6, int: 0.4 }, 'life', 1.1, 'priest druid'],
  ['firstliar', 'Skull of the First Liar', 'offhand', 'orb', { int: 0.55, sta: 0.45 }, 'shadow', 1.2, 'warlock priest mage'],
  ['greenheart', 'The Green Heart', 'offhand', 'orb', { int: 0.45, sta: 0.3, agi: 0.25 }, 'life', 1, 'druid'],
  // cloth
  ['c_head', 'Crown of the Ninth Star', 'head', 'cloth', { int: 0.65, spi: 0.35 }, 'frost', 1.3, 'mage priest warlock'],
  ['c_chest', 'Shroud of Kind Ghosts', 'chest', 'cloth', { int: 0.4, spi: 0.3, sta: 0.3 }, 'life', 1, 'priest mage warlock'],
  ['c_legs', 'Leggings of Unspoken Names', 'legs', 'cloth', { int: 0.6, sta: 0.4 }, 'shadow', 1.3, 'warlock mage priest'],
  ['c_hands', 'Handwraps of the First Spark', 'hands', 'cloth', { int: 0.85, sta: 0.15 }, 'flame', 1.5, 'mage warlock priest'],
  ['c_feet', 'Slippers of the Slow Hour', 'feet', 'cloth', { sta: 0.55, int: 0.45 }, 'storm', 0.9, 'mage priest warlock'],
  // leather
  ['l_head', 'Mask of the Hollow Moon', 'head', 'leather', { agi: 0.7, sta: 0.3 }, 'shadow', 1.2, 'rogue'],
  ['l_head2', 'Antlers of the First Spring', 'head', 'leather', { int: 0.55, sta: 0.45 }, 'life', 1.1, 'druid'],
  ['l_chest', "Cutthroat's Last Coat", 'chest', 'leather', { agi: 0.5, str: 0.25, sta: 0.25 }, 'flame', 1.1, 'rogue'],
  ['l_chest2', 'Jerkin of the Green Heart', 'chest', 'leather', { int: 0.4, agi: 0.3, sta: 0.3 }, 'life', 1, 'druid'],
  ['l_legs', 'Breeches of the Patient Knife', 'legs', 'leather', { agi: 0.5, str: 0.3, sta: 0.2 }, 'frost', 1, 'rogue'],
  ['l_legs2', 'Mossfall Legguards', 'legs', 'leather', { int: 0.5, spi: 0.3, sta: 0.2 }, 'storm', 1.2, 'druid'],
  ['l_hands', 'Fingers of the Quiet Hour', 'hands', 'leather', { agi: 0.85, sta: 0.15 }, 'shadow', 1.4, 'rogue'],
  ['l_hands2', 'Grips of the Briar Queen', 'hands', 'leather', { int: 0.6, spi: 0.4 }, 'dawn', 1.2, 'druid'],
  ['l_feet', 'Treads of the Last Shadow', 'feet', 'leather', { agi: 0.5, sta: 0.5 }, 'frost', 0.9, 'rogue druid'],
  // mail
  ['m_head', 'Crown of the Thunderhead', 'head', 'mail', { int: 0.5, sta: 0.3, str: 0.2 }, 'storm', 1.2, 'shaman'],
  ['m_head2', "Hawk's Regard", 'head', 'mail', { agi: 0.65, int: 0.35 }, 'frost', 1.2, 'hunter'],
  ['m_chest', 'Hauberk of the Long Hunt', 'chest', 'mail', { agi: 0.5, sta: 0.5 }, 'life', 1, 'hunter'],
  ['m_chest2', 'Stormwake Hauberk', 'chest', 'mail', { str: 0.45, int: 0.3, sta: 0.25 }, 'flame', 1.1, 'shaman'],
  ['m_legs', 'Legguards of the Rising Tide', 'legs', 'mail', { int: 0.55, sta: 0.45 }, 'frost', 1.2, 'shaman'],
  ['m_legs2', 'Trailbreaker Leggings', 'legs', 'mail', { agi: 0.6, sta: 0.4 }, 'storm', 1.1, 'hunter'],
  ['m_hands', 'Skysplitter Gauntlets', 'hands', 'mail', { agi: 0.8, int: 0.2 }, 'storm', 1.4, 'hunter'],
  ['m_hands2', 'Fists of the Galecleaver', 'hands', 'mail', { str: 0.6, agi: 0.2, int: 0.2 }, 'storm', 1.3, 'shaman'],
  ['m_feet', 'Winterstride', 'feet', 'mail', { agi: 0.55, sta: 0.45 }, 'frost', 1, 'hunter'],
  ['m_feet2', 'Boots of the Rising Tide', 'feet', 'mail', { int: 0.5, sta: 0.3, spi: 0.2 }, 'life', 1, 'shaman'],
  // plate
  ['p_head', 'Helm of the Sleeping King', 'head', 'plate', { sta: 0.6, str: 0.4 }, 'life', 0.9, 'warrior paladin'],
  ['p_chest', 'Breastplate of the Last Oath', 'chest', 'plate', { str: 0.5, sta: 0.3, int: 0.2 }, 'dawn', 1.1, 'paladin warrior'],
  ['p_legs', 'Greaves of the Unbroken', 'legs', 'plate', { sta: 0.55, str: 0.45 }, 'shadow', 1, 'warrior paladin'],
  ['p_hands', 'Mountainfall Gauntlets', 'hands', 'plate', { str: 0.85, agi: 0.15 }, 'flame', 1.4, 'warrior paladin'],
  ['p_feet', 'Red Winter Sabatons', 'feet', 'plate', { str: 0.5, agi: 0.5 }, 'frost', 1.2, 'warrior'],
  ['p_feet2', 'Sunwall Treads', 'feet', 'plate', { str: 0.4, int: 0.3, sta: 0.3 }, 'dawn', 1, 'paladin'],
  // amulets and rings
  ['n_mountain', 'Heart of the Mountain', 'neck', 'neck', { str: 0.6, sta: 0.4 }, 'flame', 1.2, 'warrior paladin shaman'],
  ['n_star', 'Tear of the Ninth Star', 'neck', 'neck', { int: 0.7, spi: 0.3 }, 'frost', 1.4, 'mage priest warlock druid shaman'],
  ['n_moon', 'Hollow Moon Pendant', 'neck', 'neck', { agi: 0.7, sta: 0.3 }, 'shadow', 1.2, 'rogue hunter druid'],
  ['r_king', 'Band of the Sleeping King', 'ring', 'ring', { sta: 0.7, str: 0.3 }, 'life', 0.9, 'warrior paladin'],
  ['r_ghosts', 'Loop of Kind Ghosts', 'ring', 'ring', { spi: 0.5, int: 0.5 }, 'life', 1.1, 'priest druid shaman mage warlock'],
  ['r_hunt', 'Signet of the Long Hunt', 'ring', 'ring', { agi: 0.55, sta: 0.25, int: 0.2 }, 'storm', 1.1, 'hunter rogue'],
  ['r_tempest', 'Coil of the Tempest', 'ring', 'ring', { str: 0.4, int: 0.35, sta: 0.25 }, 'storm', 1.1, 'shaman paladin'],
];
const UNIQUES = {};
for (const [id, name, slot, sub, w, proc, pw, cls] of UNIQUE_LIST) UNIQUES[id] = { id, name, slot, sub, w, proc, pw, cls: cls.split(' ') };
// The legendary a find turns out to be: one of the class's own (any, with no class), in the
// slot asked for when there is one there, otherwise in a slot drawn the way other gear's is.
function pickUnique(clsKey, slot, rng, not) {
  let pool = UNIQUE_LIST.map((u) => UNIQUES[u[0]]).filter((u) => (!clsKey || u.cls.includes(clsKey)) && !(not && not.includes(u.id)));
  if (!pool.length) pool = UNIQUE_LIST.map((u) => UNIQUES[u[0]]).filter((u) => !clsKey || u.cls.includes(clsKey));
  if (!slot || !pool.some((u) => u.slot === slot)) {
    const w = {};
    for (const u of pool) w[u.slot] = SLOT_WEIGHT[u.slot];
    slot = pickWeighted(rng, w);
  }
  return rng.pick(pool.filter((u) => u.slot === slot));
}
// The legendaries a hero already has, worn, in the bags or in the shared bank, at this item level or
// above: a find passes over them while the class has others left (an older, weaker copy may come again).
function ownedUniques(p, ilvl) {
  const out = [], bank = typeof Bank !== 'undefined' ? Bank.load() : [];
  for (const it of [...Object.values(p.equip || {}), ...(p.bags || []), ...bank]) if (it && it.uq && (it.ilvl || 0) >= ilvl && !out.includes(it.uq)) out.push(it.uq);
  return out;
}
// A legendary from before they were all named takes the name, the stats and the strike of the
// unique nearest to it in kind and in spread; its level, sockets and other effects stay.
function migrateLegendary(it, clsKey) {
  if (!it || it.kind !== 'equip' || (it.q || 0) < 5 || it.uq || it.relic || !it.stats) return;
  const P = ['str', 'agi', 'sta', 'int', 'spi'];
  const total = P.reduce((n, k) => n + (it.stats[k] || 0), 0);
  let best = null, bs = -1;
  for (const row of UNIQUE_LIST) {
    const u = UNIQUES[row[0]];
    if (u.slot !== it.slot || u.sub !== it.sub) continue;
    let dot = 0, len = 0;
    for (const k of P) { dot += (it.stats[k] || 0) * (u.w[k] || 0); len += (u.w[k] || 0) ** 2; }
    const s = dot / Math.sqrt(len || 1) + (clsKey && u.cls.includes(clsKey) ? total * 0.05 : 0);
    if (s > bs) { bs = s; best = u; }
  }
  if (!best) return;
  const shield = it.slot === 'offhand' && it.sub === 'shield', budget = shield ? total / 1.3 : total;
  it.stats = {};
  for (const k in best.w) { const v = Math.round(budget * best.w[k]); if (v > 0) it.stats[k] = v; }
  if (shield) it.stats.sta = (it.stats.sta || 0) + Math.max(1, Math.round(budget * 0.3));
  const fx = {}; let val = gearProcValue(it.ilvl || 1);
  for (const k in it.fx || {}) { if (k.startsWith('gx_')) val = it.fx[k]; else fx[k] = it.fx[k]; }
  fx['gx_' + best.proc] = val;
  it.fx = fx; it.proc = best.proc; it.uq = best.id; it.name = best.name;
  gearPower(it, clsKey, best.pw);
}

// Gear made before power existed gains it once, at the plain amount.
function migratePower(it, clsKey) { if (it && it.kind === 'equip' && it.stats && !it.pw) gearPower(it, clsKey); }

const EPIC_TINT = { cloth: '#6a3aa8', leather: '#4a3450', mail: '#8a86ac', plate: '#a4a6c4' };
const LEGEND_TINT = { cloth: '#b8402a', leather: '#7a4a24', mail: '#c89a40', plate: '#d8a436' };
const TINTS = {
  plate: ['#a8acb4', '#8a8f98', '#c8a050', '#5a6070', '#b0b8c8', '#7a4040'],
  mail: ['#8a96a0', '#9a8060', '#6a7a6a', '#708090', '#a07050'],
  leather: ['#7a5232', '#5a4030', '#6a6a3a', '#3a4a30', '#8a5a3a', '#4a3a50'],
  cloth: ['#4a5ab0', '#8a2a3a', '#e0e0e0', '#3a7a5a', '#6a3a8a', '#b08a3a', '#2a2a3a'],
  shield: ['#8a6a3a', '#5a6a8a', '#8a3030', '#c0a040'],
  orb: ['#80a0ff', '#c060ff', '#60ffc0', '#ff8060'],
  metal: ['#c0c4cc', '#a0a4ac', '#d0b060', '#8090a0'],
  wood: ['#8a6a40', '#6a4a2a', '#a08050'],
};

// ---------- equip effects ----------
// Rare and better gear carries an effect, epic gear two, and legendary gear two plus a
// proc of its own: a bonus rank to a talent, critical strike chance, or help for one ability.
// The keys are the same ones talents use (js/data/talents.js), so gear and
// talents add up in p.T. Each kind has values for [rare, epic, legendary].
const GEAR_FX_KIND = {
  dmg: [0.1, 0.15, 0.2],
  crit: [0.05, 0.08, 0.1],
  cd: [0.15, 0.2, 0.25], // share of the ability's cooldown
  cast: [0.2, 0.3, 0.4],
  cost: [0.12, 0.18, 0.25],
  dur: [2, 3, 4],
  heal: [0.1, 0.15, 0.22],
  pet: [0.1, 0.15, 0.2],
};
const GEAR_FX = {
  warrior: ['dmg:w_blow', 'crit:w_blow', 'dmg:w_rend', 'dur:w_rend', 'dmg:w_slam', 'cd:w_slam', 'dmg:w_finish', 'crit:w_finish', 'cd:w_charge', 'cd:w_iron'],
  paladin: ['dmg:p_strike', 'cd:p_strike', 'heal:p_heal', 'cast:p_heal', 'dmg:p_hammer', 'cd:p_hammer', 'dmg:p_consec', 'cd:p_consec', 'cd:p_zeal', 'dur:p_zeal', 'cd:p_ward'],
  hunter: ['dmg:h_quick', 'crit:h_quick', 'cd:h_quick', 'dmg:h_venom', 'dmg:h_hobble', 'dmg:h_volley', 'cd:h_volley', 'cd:h_focus', 'dur:h_focus', 'pet:pet'],
  rogue: ['dmg:r_gouge', 'crit:r_gouge', 'cost:r_gouge', 'dmg:r_gut', 'crit:r_gut', 'dmg:r_whirl', 'cd:r_whirl', 'cd:r_knee', 'cd:r_blur'],
  priest: ['dmg:pr_bolt', 'cast:pr_bolt', 'crit:pr_bolt', 'heal:pr_mend', 'cast:pr_mend', 'cd:pr_ward', 'dmg:pr_blight', 'dur:pr_blight', 'dmg:pr_spike', 'cd:pr_spike', 'cd:pr_terrify'],
  shaman: ['dmg:s_bolt', 'cast:s_bolt', 'crit:s_bolt', 'dmg:s_jolt', 'cd:s_jolt', 'heal:s_heal', 'cast:s_heal', 'dmg:s_totem', 'cd:s_totem', 'dmg:s_fork', 'cd:s_fork'],
  mage: ['dmg:m_fire', 'cast:m_fire', 'crit:m_fire', 'dmg:m_frost', 'crit:m_frost', 'cd:m_ring', 'dmg:m_burst', 'cost:m_burst', 'cd:m_blink', 'dmg:m_meteor', 'cast:m_meteor'],
  warlock: ['dmg:wl_bolt', 'cast:wl_bolt', 'dmg:wl_curse', 'dur:wl_curse', 'dmg:wl_siphon', 'cd:wl_siphon', 'cd:wl_dread', 'dmg:wl_rain', 'cd:wl_rain', 'pet:pet'],
  druid: ['dmg:d_thorn', 'cast:d_thorn', 'crit:d_thorn', 'heal:d_bloom', 'dur:d_bloom', 'dmg:d_moon', 'dmg:d_vines', 'cd:d_vines', 'dmg:d_tempest', 'cd:d_tempest'],
};
// Legendary procs: a 15% chance on a direct hit, at most once every 3 sec each.
const GEAR_PROCS = {
  flame: { name: 'Emberheart', school: 'fire', text: (v) => `engulf the target in flame for ${v} Fire damage` },
  storm: { name: "Stormcaller's", school: 'nature', text: (v) => `call down lightning on the target for ${v} Nature damage` },
  frost: { name: 'Winterfang', school: 'frost', text: (v) => `blast the target with frost for ${v} Frost damage and slow it` },
  shadow: { name: 'Nightwhisper', school: 'shadow', text: (v) => `drain ${v} health from the target` },
  dawn: { name: 'Dawnbreaker', school: 'holy', text: (v) => `smite the target for ${v} Holy damage and heal you for half` },
  life: { name: "Lifebinder's", school: 'nature', text: (v) => `heal you for ${v}` },
};
const CLASS_PROCS = {
  warrior: ['flame', 'storm', 'shadow', 'life'], paladin: ['dawn', 'flame', 'storm', 'life'], hunter: ['storm', 'frost', 'flame', 'life'],
  rogue: ['shadow', 'frost', 'storm', 'flame'], priest: ['dawn', 'shadow', 'life'], shaman: ['storm', 'flame', 'frost', 'life'],
  mage: ['flame', 'frost', 'storm'], warlock: ['shadow', 'flame', 'life'], druid: ['storm', 'life', 'frost', 'dawn'],
};
function gearProcValue(ilvl) { return Math.round(8 + ilvl * 3.5); }

// The p.T key and value for one effect ('dmg:w_blow' at tier 0..2).
function gearFxEntry(spec, tier) {
  const [kind, id] = spec.split(':');
  const v = GEAR_FX_KIND[kind][tier];
  if (kind === 'pet') return ['petDmg', v];
  if (kind === 'cd') { const ab = ABIL[id]; return ['cd_' + id, Math.max(0.5, Math.round(((ab && ab.cd) || 4) * v * 2) / 2)]; }
  return [kind + '_' + id, v];
}

// What an effect slot rolls: most often a bonus rank to one of the class's talents or a
// share of critical strike chance; a bonus to one ability is the rarer kind.
const GEAR_CRIT = [0.01, 0.02, 0.03]; // rare, epic, legendary
const GEAR_CRIT_KEY = { warrior: ['crit'], rogue: ['crit'], hunter: ['crit'], paladin: ['crit'], priest: ['scrit'], mage: ['scrit'], warlock: ['scrit'], shaman: ['crit', 'scrit'], druid: ['crit', 'scrit'] };
// Gear can lift a learned talent this many ranks past its maximum, all pieces together.
const TALENT_OVER = 5;
// Talents gear may add a rank to: the ones with ranks to scale (not one-point spells or masteries);
// with a tree index, only that tree's.
function gearTalents(cls, tree) {
  const out = [];
  ((typeof TALENTS !== 'undefined' && TALENTS[cls]) || []).forEach((tr, i) => { if (tree == null || tree === i) for (const t of tr.talents) if (t.max >= 2 && !t.spell && !t.mastery && !t.cap && !t.noGear) out.push(t.id); });
  return out;
}
// What a hero's own finds favour: the talents gear can lift that the hero has learned. With none
// learned yet, `tree` holds those of the tree they lean to (most points, else the class's own).
function heroBuild(p) {
  const b = typeof talentRank === 'function' ? gearTalents(p.cls).filter((id) => talentRank(p, id) > 0) : [];
  if (!b.length) {
    const n = typeof treePoints === 'function' ? treePoints(p) : [0, 0, 0], top = Math.max(n[0], n[1], n[2]);
    b.tree = gearTalents(p.cls, top > 0 ? n.indexOf(top) : (typeof TALENT_MAIN !== 'undefined' && TALENT_MAIN[p.cls]) || 0);
  }
  return b;
}

// `build` (heroBuild of the finder, for a find of their own class): a talent effect names one of
// its talents four times in five, or one of the tree they lean to while none is learned.
function rollGearFx(it, cls, rng, build) {
  if (it.q < 3 || !cls || !GEAR_FX[cls]) return;
  const tier = Math.min(2, it.q - 3);
  const lvl = it.req || 1;
  // only abilities the character can have by the item's level; the ones a talent teaches count too
  const list = GEAR_FX[cls].filter((spec) => { const id = spec.split(':')[1]; return id === 'pet' ? lvl >= 3 : ABIL[id] && ABIL[id].lvl <= Math.max(lvl, 3); });
  for (const ab of CLASSES[cls].abilities) if (ab.talent && ab.cd && ab.lvl <= lvl) list.push('cd:' + ab.id);
  const tals = gearTalents(cls);
  const fx = {};
  const n = it.q >= 4 ? 2 : 1;
  const used = new Set();
  const pool = () => (!build ? tals : build.length ? (rng.f() < 0.8 ? build : tals) : build.tree && build.tree.length ? build.tree : tals);
  for (let i = 0; i < n; i++) {
    const r = rng.f();
    // each slot is a different effect; ranks to one talent stack across pieces, not within one
    const talent = () => { let k, tries = 0; do { k = 'tl_' + rng.pick(pool()); tries++; } while (fx[k] && tries < 12); if (fx[k]) return false; fx[k] = 1; return true; };
    const ck = rng.pick(GEAR_CRIT_KEY[cls]), critFree = !fx.crit && !fx.scrit;
    if (r < 0.5 && tals.length && talent()) continue;
    if (r < 0.82 || !list.length) { if (critFree) { fx[ck] = GEAR_CRIT[tier]; continue; } if (tals.length && talent()) continue; }
    let spec, tries = 0;
    do { spec = rng.pick(list); tries++; } while (used.has(spec.split(':')[1]) && tries < 12);
    used.add(spec.split(':')[1]);
    const [k, v] = gearFxEntry(spec, tier);
    fx[k] = (fx[k] || 0) + v;
  }
  if (it.q >= 5) { const pr = it.uq ? UNIQUES[it.uq].proc : rng.pick(CLASS_PROCS[cls]); fx['gx_' + pr] = gearProcValue(it.ilvl); it.proc = pr; }
  it.fx = fx;
}

// Readable lines for an item's effects. With a hero given, a talent effect says whether that hero
// has learned the talent; `dead` holds the indices of the lines that do nothing for them yet.
function gearFxLines(fx, p) {
  const out = [];
  out.dead = new Set();
  const pct = (v) => `${Math.round(v * 100)}%`;
  const name = (id) => (ABIL[id] ? ABIL[id].name : cap(id));
  for (const k in fx || {}) {
    const v = fx[k];
    if (k === 'petDmg') { out.push(`Your companion deals ${pct(v)} more damage.`); continue; }
    if (k === 'crit') { out.push(`+${pct(v)} critical strike chance.`); continue; }
    if (k === 'scrit') { out.push(`+${pct(v)} spell critical strike chance.`); continue; }
    if (k === 'dodge') { out.push(`+${pct(v)} chance to dodge.`); continue; }
    if (k === 'armor') { out.push(`+${pct(v)} armor.`); continue; }
    if (k === 'hp') { out.push(`+${pct(v)} maximum health.`); continue; }
    if (k === 'regen') { out.push(`+${pct(v)} mana regeneration.`); continue; }
    if (k === 'haste') { out.push(`+${pct(v)} attack speed.`); continue; }
    if (k === 'heal') { out.push(`+${pct(v)} healing done.`); continue; }
    if (k.startsWith('tl_')) {
      const t = typeof TALENT_BY_ID !== 'undefined' && TALENT_BY_ID[k.slice(3)];
      if (!t) continue;
      if (t.noGear) { out.dead.add(out.length); out.push(`${t.name} (talent): gear no longer raises it.`); }
      else if (!p || typeof talentRank !== 'function') out.push(`+${v} to ${t.name} (talent, once learned; may pass its maximum).`);
      else if (talentRank(p, t.id) > 0) out.push(`+${v} to ${t.name} (talent${talentRank(p, t.id) >= t.max ? ': lifts it past its maximum' : ''}).`);
      else { out.dead.add(out.length); out.push(`+${v} to ${t.name} (talent, not learned).`); }
      continue;
    }
    const rl = typeof relicFxLine === 'function' ? relicFxLine(k, v) : null;
    if (rl) { out.push(rl); continue; }
    const m = k.match(/^([a-z]+)_(.+)$/);
    if (!m) continue;
    const [, kind, id] = m;
    if (kind === 'gx') { const pr = GEAR_PROCS[id]; if (pr) out.push(`Chance on hit: ${pr.text(v)}.`); continue; }
    if (kind === 'dmg') out.push(ABIL[id] ? `${name(id)} deals ${pct(v)} more damage.` : `${cap(id)} damage +${pct(v)}.`);
    else if (kind === 'crit') out.push(`${name(id)} has +${pct(v)} critical strike chance.`);
    else if (kind === 'cd') out.push(`${name(id)} cooldown reduced by ${v} sec.`);
    else if (kind === 'cast') out.push(`${name(id)} casts ${v.toFixed(1)} sec faster.`);
    else if (kind === 'cost') out.push(`${name(id)} costs ${pct(v)} less.`);
    else if (kind === 'dur') out.push(`${name(id)} lasts ${v} sec longer.`);
    else if (kind === 'heal') out.push(`${name(id)} heals ${pct(v)} more.`);
  }
  return out;
}

function pickWeighted(rng, weights) {
  let tot = 0;
  for (const k in weights) tot += weights[k];
  let r = rng.f() * tot;
  for (const k in weights) { r -= weights[k]; if (r <= 0) return k; }
  return Object.keys(weights)[0];
}

function itemReq(ilvl) { return Math.max(1, ilvl - 1); }

// Merchants pay this share of a piece of gear's worth (selling gear was most of a hero's income).
const VENDOR_GEAR = 0.75;
function itemPrice(it) {
  if (it.kind === 'potion') return Math.floor((POTIONS[it.pid] || { price: 10 }).price / 4);
  if (it.kind === 'junk' || it.kind === 'mat' || it.kind === 'bag' || it.kind === 'elixir' || it.kind === 'tool' || it.kind === 'gem' || it.kind === 'setting' || it.kind === 'recipe' || it.kind === 'food' || it.kind === 'bait') return it.price || 1;
  const q = QUALITY[it.q || 1];
  return Math.max(1, Math.round((Math.pow(it.ilvl || 1, 1.6) * 8 + 10) * q.price * (it.slot === 'weapon' ? 1.3 : 1) * VENDOR_GEAR));
}

// Generate a piece of equipment.
// opts: { ilvl, q, cls, rng, slot, sub, prefix, suffixKey }
function genEquip(opts) {
  let rng = opts.rng || makeRng(Math.floor(Math.random() * 1e9));
  const ilvl = Math.max(1, opts.ilvl | 0);
  const q = opts.q == null ? 2 : opts.q;
  const cls = opts.cls ? CLASSES[opts.cls] : null;
  // a legendary is always one of the uniques (a relic comes with its own name)
  const uq = q >= 5 && !opts.name ? (opts.uq ? UNIQUES[opts.uq] : pickUnique(opts.cls, opts.slot, rng, opts.notUq)) : null;
  if (uq) rng = makeRng('uq:' + uq.id + ':' + (opts.fxCls || opts.cls || '')); // one of a kind: every find of it is the same piece for its class
  let slot = uq ? uq.slot : opts.slot;
  if (!slot) {
    const w = Object.assign({}, SLOT_WEIGHT);
    if (cls && !cls.offhand) delete w.offhand;
    slot = pickWeighted(rng, w);
  }
  const it = { uid: uid(), kind: 'equip', slot, ilvl, q, req: opts.req || itemReq(ilvl), stats: {} };
  if (uq) it.uq = uq.id;
  let baseName;
  const tier = clamp(Math.floor((ilvl - 1) / 4), 0, COMMON_PREFIX.length - 1);

  if (slot === 'weapon') {
    const sub = uq ? uq.sub : opts.sub || (cls ? rng.pick(cls.weapons) : rng.pick(Object.keys(WEAPON_BASES)));
    const b = WEAPON_BASES[sub];
    it.sub = sub; it.hb = 1; it.lk = 3;
    const dps = (1.5 + 0.75 * ilvl) * QUALITY[q].dps * b.dpsMul;
    it.speed = b.speed;
    const avg = dps * b.speed;
    it.dmin = Math.max(1, Math.round(avg * 0.78));
    it.dmax = Math.max(it.dmin + 1, Math.round(avg * 1.22));
    baseName = b.names[clamp(Math.floor((ilvl - 1) / 4.2), 0, b.names.length - 1)];
    it.color = rng.pick(sub === 'staff' || sub === 'bow' ? TINTS.wood : TINTS.metal);
    it.color2 = sub === 'staff' ? rng.pick(TINTS.orb) : rng.pick(TINTS.metal);
  } else if (slot === 'offhand') {
    const sub = uq ? uq.sub : opts.sub || (cls && cls.offhand) || rng.pick(['shield', 'orb']);
    it.sub = sub; it.lk = 3;
    baseName = OFFHAND_NAMES[sub][clamp(Math.floor((ilvl - 1) / 4.2), 0, 4)];
    if (sub === 'shield') it.armor = Math.round((20 + ilvl * 14) * (q >= 5 ? 1.35 : q >= 4 ? 1.25 : q >= 3 ? 1.15 : 1));
    it.color = rng.pick(TINTS[sub]);
  } else if (slot === 'neck' || slot === 'ring') {
    it.sub = slot; it.lk = 3;
    baseName = JEWEL_NAMES[slot][clamp(Math.floor((ilvl - 1) / 5.5), 0, 3)];
    it.color = rng.pick(['#e0c050', '#c0c0d0', '#e06060', '#60c0e0', '#80e080']);
  } else {
    const sub = uq ? uq.sub : opts.sub || (cls ? cls.armorType : rng.pick(Object.keys(ARMOR_NAMES)));
    it.sub = sub;
    baseName = rng.pick(ARMOR_NAMES[sub][slot]);
    it.armor = Math.round((ARMOR_B[sub] + ilvl * ARMOR_A[sub]) * ARMOR_SLOT[slot] * (q >= 5 ? 1.35 : q >= 4 ? 1.25 : q >= 3 ? 1.15 : 1));
    // epic gear is violet and silver, legendary crimson and gold, like its art
    it.color = q >= 5 ? LEGEND_TINT[sub] : q === 4 ? EPIC_TINT[sub] : rng.pick(TINTS[sub]);
    // from Saltmarsh on, some ordinary pieces come in a second painted style: starweave cloth,
    // wildhide leather, stormscale mail, embersteel plate (art keys <slot>_<armor>5), coloured to match
    if (q <= 3 && ilvl >= 10 && rng.chance(0.4)) { it.look = `${slot}_${sub}5`; it.color = STYLE5_TINT[sub]; }
    it.kv = 1; // worn as any of its tier's painted outfits (js/render/herokit.js); pieces made before keep theirs
  }

  // stats
  const budget = (ilvl * 0.75 + 1) * SLOT_BUDGET[slot] * QUALITY[q].budget * (slot === 'weapon' && it.sub === 'staff' ? 2 : bothHands(it) ? BOTH_HANDS : 1);
  let suffixKey = opts.suffixKey;
  if (q >= 2 && !suffixKey && !uq) {
    let list = cls ? CLASS_SUFFIX[opts.cls] : Object.keys(SUFFIX);
    if (q >= 3) { const m = list.filter((k) => MULTI_SUFFIX.includes(k)); if (m.length) list = m; }
    suffixKey = rng.pick(list);
    if (q <= 3 && !opts.noSide && rng.chance(SIDE_CHANCE)) suffixKey = rng.pick(cls ? CLASS_SIDE[opts.cls] : Object.keys(SIDE_SUFFIX));
  }
  const side = !uq && suffixKey && SIDE_SUFFIX[suffixKey] ? SIDE_SUFFIX[suffixKey] : null;
  if (uq || (q >= 2 && suffixKey)) {
    const w = uq ? uq.w : side ? sideWeights(side, opts.cls) : SUFFIX[suffixKey].w;
    for (const s in w) { const v = Math.round(budget * w[s]); if (v > 0) it.stats[s] = v; }
    if (!Object.keys(it.stats).length) it.stats[Object.keys(w)[0]] = 1;
  } else if (q === 1 && budget >= 1.5 && slot !== 'weapon') {
    it.stats.sta = Math.round(budget);
  }
  if (slot === 'offhand' && it.sub === 'shield' && q >= 2) it.stats.sta = (it.stats.sta || 0) + Math.max(1, Math.round(budget * 0.3));

  rollGearFx(it, opts.fxCls || opts.cls, rng, uq ? null : opts.build); // a unique is the same piece for everyone
  if (side) it.fx = Object.assign({}, side.fx, it.fx); // the suffix's own effect, beside whatever a rare piece rolled
  if (uq && !it.proc) { it.fx = Object.assign({}, it.fx, { ['gx_' + uq.proc]: gearProcValue(ilvl) }); it.proc = uq.proc; } // found by no class in particular

  if (opts.base) baseName = opts.base;
  // name
  if (uq) it.name = uq.name;
  else if (opts.prefix) it.name = `${opts.prefix} ${baseName}`;
  else if (q >= 5) it.name = `${GEAR_PROCS[it.proc] ? GEAR_PROCS[it.proc].name : 'Starfallen'} ${baseName} ${SUFFIX[suffixKey].n}`;
  else if (q === 4) it.name = `${rng.pick(['Eternal', 'Undying', 'Starfallen', 'Exalted', 'Worldforged'])} ${baseName} ${SUFFIX[suffixKey].n}`;
  else if (q === 3) it.name = `${rng.pick(RARE_PREFIX)} ${baseName}${side ? ' ' + side.n : ''}`;
  else if (q === 2) it.name = `${baseName} ${SUFFIX[suffixKey].n}`;
  else if (q === 0) it.name = `${rng.pick(['Cracked', 'Rusty', 'Tattered', 'Bent'])} ${baseName}`;
  else it.name = `${COMMON_PREFIX[tier]} ${baseName}`;
  if (opts.name) it.name = opts.name;
  // a shield or an off-hand piece is called what its painting shows (js/data/looks.js)
  else if (slot === 'offhand' && !uq && !opts.base && typeof lookWord === 'function') { const w = lookWord(it); if (w && w !== baseName) it.name = it.name.replace(baseName, w); }
  // a few legendaries come in a second painting for one of the classes that find them (js/data/looks.js)
  if (uq && typeof uniqueLook === 'function' && uniqueLook(uq.id, opts.fxCls || opts.cls)) it.look = uniqueLook(uq.id, opts.fxCls || opts.cls);
  // from the high teens on, some ordinary armor comes in a third painted style, by its name: plumeweave
  // cloth, raptorhide leather, hornback mail, sunstone plate (art keys <slot>_<armor>7)
  if (STYLE7_TINT[it.sub] && SLOTS_ARMOR7.includes(slot) && !it.look && q <= 3 && ilvl >= 16 && nameHash(it.name) % 100 < 30) { it.look = `${slot}_${it.sub}7`; it.color = STYLE7_TINT[it.sub]; }
  // sockets: room for a cut gem. Legendaries have two, epics one or two, a rare now and then one.
  const ns = opts.sockets != null ? opts.sockets : q >= 5 ? 2 : q === 4 ? (rng.chance(0.2) ? 2 : 1) : q === 3 && rng.chance(0.25) ? 1 : 0;
  if (ns > 0) it.sockets = new Array(ns).fill(null);
  gearPower(it, opts.cls, uq ? uq.pw : rng.r(0.7, 1.3));
  it.price = itemPrice(it);
  return it;
}
// What the gems set in a piece add to a stat.
function gemStat(it, s) { let n = 0; for (const g of (it && it.sockets) || []) if (g && g.stat === s) n += g.amt; return n; }

// ---------- consumables ----------
const POTIONS = {
  hp1: { name: 'Minor Healing Potion', type: 'hp', amount: 80, req: 1, price: 30 },
  hp2: { name: 'Lesser Healing Potion', type: 'hp', amount: 180, req: 7, price: 120 },
  hp3: { name: 'Healing Potion', type: 'hp', amount: 320, req: 13, price: 350 },
  hp4: { name: 'Greater Healing Potion', type: 'hp', amount: 520, req: 19, price: 800 },
  hp5: { name: 'Superior Healing Potion', type: 'hp', amount: 780, req: 25, price: 1400 },
  mp1: { name: 'Minor Mana Potion', type: 'mp', amount: 100, req: 1, price: 30 },
  mp2: { name: 'Lesser Mana Potion', type: 'mp', amount: 220, req: 7, price: 120 },
  mp3: { name: 'Mana Potion', type: 'mp', amount: 380, req: 13, price: 350 },
  mp4: { name: 'Greater Mana Potion', type: 'mp', amount: 600, req: 19, price: 800 },
  mp5: { name: 'Superior Mana Potion', type: 'mp', amount: 880, req: 25, price: 1400 },
  // brewed by alchemists from the frost tier on, and found on the strongest foes
  hp6: { name: 'Major Healing Potion', type: 'hp', amount: 1020, req: 28, price: 2000 },
  mp6: { name: 'Major Mana Potion', type: 'mp', amount: 1150, req: 28, price: 2000 },
};
const POTION_CD = 20;
function makePotion(pid, count) {
  const p = POTIONS[pid];
  return { uid: uid(), kind: 'potion', pid, name: p.name, q: 1, count: count || 1, req: p.req, stack: 10 };
}

function makeJunk(name, price, icon) {
  return { uid: uid(), kind: 'junk', name, q: 0, price: Math.max(1, Math.round(price)), icon: icon || 'junk', count: 1, stack: 20 };
}

const EXTRA_LOOKS = { staff: [5, 6, 7, 8, 9, 10, 11, 12].map((n) => 'staff' + n), sword: ['sword5', 'sword6', 'sword7', 'sword8', 'sword9'], axe: ['axe5', 'axe6', 'axe7'], mace: ['mace5', 'mace6', 'mace7'], dagger: ['dagger5'], bow: ['bow5'] };
// Showier looks, kept for rare or higher-level weapons.
const FINE_LOOKS = { sword: ['sword10'], axe: ['axe8'], mace: ['mace8'], dagger: ['dagger6', 'dagger7', 'dagger8'], bow: ['bow6', 'bow7', 'bow8'] };
// The second set of one-handers (weapons made since it arrived, marked lk 2, may wear them;
// older ones keep the look they had): plain ones for any weapon, showy ones as above.
const EXTRA_LOOKS2 = { sword: ['sword11', 'sword12'], axe: ['axe9', 'axe10'], mace: ['mace9', 'mace10'], dagger: ['dagger9', 'dagger10', 'dagger11'] };
const FINE_LOOKS2 = { sword: ['sword13', 'sword14'], axe: ['axe11', 'axe12'], mace: ['mace11'], dagger: ['dagger12', 'dagger13'] };
const STYLE5_TINT = { cloth: '#2c3a8c', leather: '#4c5c36', mail: '#3a8c8a', plate: '#3c3438' };
const STYLE7_TINT = { cloth: '#c8a030', leather: '#3f7a40', mail: '#7a8a6a', plate: '#d8c070' };
const SLOTS_ARMOR7 = ['head', 'chest', 'legs', 'hands', 'feet'];
// The third set (marked lk 3): bone, vine and sun-gold arms from Thunderfern Basin, and more
// rings, amulets and off-hand pieces. Plain ones for any item, showy ones for rare or higher-level ones.
const EXTRA_LOOKS3 = { staff: ['staff13', 'staff15'], bow: ['bow9', 'bow10'], sword: ['sword15'], axe: ['axe13'], mace: ['mace12'], dagger: ['dagger14'],
  ring: ['ring5', 'ring6', 'ring7'], neck: ['neck5', 'neck6', 'neck7'], orb: ['orb5', 'orb7'] };
const FINE_LOOKS3 = { staff: ['staff14'], bow: ['bow11'], sword: ['sword16'], dagger: ['dagger15'], ring: ['ring8', 'ring9', 'ring10'], neck: ['neck8', 'neck9', 'neck10'], orb: ['orb6', 'orb8'] };
const TWO_HAND_LOOKS3 = { greatsword: [10, 11], greatmace: [10, 11] };
function nameHash(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); }

// How fine an item may look, 1 (plain) to 5 (legendary), from its level and quality: early gear is
// ordinary, better and later gear is more striking, and only a legendary looks legendary.
function lookTier(it) {
  const q = it.q || 0, l = it.ilvl || 1;
  if (q >= 5) return 5;
  if (q >= 4) return 4;
  return Math.min(4, (l < 8 ? 1 : l < 15 ? 2 : l < 22 ? 3 : 4) + (q >= 3 ? 1 : 0));
}
// Painted icon for an item, or null to draw one.
function itemArtKey(it) {
  if (it.art) return it.art;
  if (it.kind === 'potion') { const pd = POTIONS[it.pid]; return `pot_${pd.type}${pd.req >= 11 ? '2' : ''}`; }
  if (it.kind === 'junk') return 'j_' + (it.icon || 'junk');
  if (it.kind === 'mat') return it.mid;
  if (it.kind === 'bag') return 'bag' + it.size;
  if (it.kind === 'elixir') return ELIXIRS[it.eid].art;
  if (it.kind === 'tool') return TOOLS[it.tool].art;
  if (it.kind === 'gem') return 'gem_' + it.stat;
  if (it.kind === 'setting') return 'setting';
  if (it.kind === 'recipe') return 'recipe';
  if (it.kind !== 'equip') return null;
  if (it.look) return it.look;
  // weapons, shields and off-hand pieces take their look from the look ladder (js/data/looks.js), by lookTier
  const ladder = typeof ladderLook === 'function' ? ladderLook(it) : null;
  if (ladder) return ladder;
  const base = it.slot === 'weapon' || it.slot === 'offhand' ? it.sub : it.slot === 'neck' || it.slot === 'ring' ? it.slot : `${it.slot}_${it.sub}`;
  // legendary and epic gear have art of their own; the rest picks the finer
  // of two looks for rare or high-level items
  // two-handers: nine painted looks; legendary and epic ones have their own, the rest pick by name
  if (TWO_HAND[base]) {
    if (it.q >= 5) return base + '8';
    if (it.q === 4) return base + '7';
    let h2 = 0; for (const ch of String(it.name || it.uid)) h2 = (h2 * 31 + ch.charCodeAt(0)) | 0;
    // the flame-bladed greatsword is for rare or higher-level ones, the stone maul for any
    const looks = [1, 2, 3, 4, 5, 6, ...(base === 'greatmace' || (it.q || 0) >= 3 || (it.ilvl || 0) >= 12 ? [9] : []), ...(it.lk >= 3 ? TWO_HAND_LOOKS3[base] || [] : [])];
    return base + looks[Math.abs(h2) % looks.length];
  }
  if (it.q >= 5) return base + '4';
  if (it.q === 4) return base + '3';
  const fine = (it.q || 0) >= 3 || (it.ilvl || 0) >= 12;
  const two = fine && !['hands', 'feet'].includes(it.slot) ? '2' : '';
  // weapons have extra looks; each item keeps the one its name picks
  const extra = EXTRA_LOOKS[base] || (it.lk >= 3 && EXTRA_LOOKS3[base] ? [] : null);
  if (extra) {
    const pool = [base + two, ...extra, ...(fine ? FINE_LOOKS[base] || [] : []), ...(it.lk >= 2 ? [...(EXTRA_LOOKS2[base] || []), ...(fine ? FINE_LOOKS2[base] || [] : [])] : []),
      ...(it.lk >= 3 ? [...(EXTRA_LOOKS3[base] || []), ...(fine ? FINE_LOOKS3[base] || [] : [])] : [])];
    let h = 0; for (const ch of String(it.name || it.uid)) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return pool[Math.abs(h) % pool.length];
  }
  return base + two;
}

function itemIcon(it) {
  const art = typeof Icons.hasArt === 'function' ? itemArtKey(it) : null;
  if (art && Icons.hasArt(art)) return Icons.getArt(art);
  if (it.kind === 'potion') return Icons.get(POTIONS[it.pid].type === 'hp' ? 'potion_red' : 'potion_blue', '#303040', '#101018');
  if (it.kind === 'junk') return Icons.get(it.icon || 'junk', '#4a4038', '#1a1410');
  if (it.kind === 'mat') { const m = MATS[it.mid]; return Icons.get(m.type === 'gem' || m.type === 'ore' ? 'gem' : m.type === 'herb' ? 'leaf' : 'sack', MAT_COLOR[m.type][m.tier - 1], '#1a1410'); }
  if (it.kind === 'bag') return Icons.get('sack', '#8a6a3a', QUALITY[it.q].color);
  if (it.kind === 'elixir') return Icons.get('potion_red', '#303040', '#101018');
  if (it.kind === 'tool') return Icons.get(it.tool === 'pick' ? 'hammer' : 'leaf', '#8a8a8a', '#202020');
  if (it.kind === 'gem' || it.kind === 'setting') return Icons.get('gem', '#b090ff', '#1a1410');
  if (it.kind === 'recipe') return Icons.get('scroll', '#d8c090', '#1a1410');
  if (it.kind === 'food' || it.kind === 'bait') return Icons.get('sack', '#c08a50', '#1a1410');
  const sub = it.sub;
  const kind = it.slot === 'weapon' ? sub : it.slot === 'offhand' ? sub : it.slot;
  return Icons.get('i_' + kind, it.color || '#888888', QUALITY[it.q].color);
}

function canEquip(p, it) {
  if (it.kind !== 'equip') return 'Cannot equip that';
  if (it.req > p.level) return `Requires level ${it.req}`;
  const cls = CLASSES[p.cls];
  if (it.slot === 'weapon' && !cls.weapons.includes(it.sub)) return `${cls.name}s cannot use ${it.sub}s`;
  if (it.slot === 'offhand' && it.sub !== cls.offhand) return cls.offhand ? `${cls.name}s use a ${cls.offhand} in the off hand` : `${cls.name}s cannot use an off-hand item`;
  if (ARMOR_RANK[it.sub] != null && ARMOR_RANK[it.sub] > ARMOR_RANK[cls.armorType]) return `${cls.name}s cannot wear ${it.sub}`;
  if (it.slot === 'offhand' && isTwoHand(p.equip.weapon)) return 'You cannot use an off-hand item with a two-handed weapon';
  return null;
}

// Starting gear for a new character.
function starterGear(clsKey) {
  const cls = CLASSES[clsKey];
  const rng = makeRng('starter-' + clsKey);
  const g = {};
  g.weapon = genEquip({ ilvl: 1, q: 1, cls: clsKey, slot: 'weapon', sub: cls.start.weapon, rng });
  g.chest = genEquip({ ilvl: 1, q: 1, cls: clsKey, slot: 'chest', sub: cls.start.chest, rng });
  g.legs = genEquip({ ilvl: 1, q: 1, cls: clsKey, slot: 'legs', sub: cls.start.legs, rng });
  g.feet = genEquip({ ilvl: 1, q: 1, cls: clsKey, slot: 'feet', sub: cls.start.legs, rng });
  if (cls.offhand === 'shield') g.offhand = genEquip({ ilvl: 1, q: 1, cls: clsKey, slot: 'offhand', sub: 'shield', rng });
  for (const k in g) { g[k].name = g[k].name.replace(/^(Worn|Simple)/, 'Recruit\'s').replace(/^Fine|^Sturdy/, 'Recruit\'s'); g[k].price = 1; delete g[k].kv; } // a recruit's clothes are one matched first outfit
  // Matched painted sets, cosmetic only. A saved recruit keeps their old clothing.
  const outfit = { warrior: 'plate1iron', paladin: 'plate1', hunter: 'leather1hide', rogue: 'leather1',
    priest: 'cloth1', shaman: 'leather1tan', mage: 'cloth1russet', warlock: 'cloth1moss', druid: 'leather1hide' };
  for (const slot of ['chest', 'legs', 'feet']) g[slot].kit = outfit[clsKey];
  g.weapon.look = g.weapon.sub; // recruits carry the plain, classic look of their weapon (a shaman's iron mace, not a spiked club)
  if (typeof RECRUIT_LOOKS !== 'undefined' && RECRUIT_LOOKS[g.weapon.sub]) g.weapon.look = RECRUIT_LOOKS[g.weapon.sub]; // (a bare wooden staff, not one with a crystal)
  return g;
}

// Item tooltip HTML, optionally compared with equipped item.
function itemTooltipHTML(it, p, compare) {
  const qc = QUALITY[it.q || 0].color;
  let h = `<div class="tt-name" style="color:${qc}">${escapeHTML(it.name)}${it.count > 1 ? ' x' + it.count : ''}</div>`;
  if (it.kind === 'equip') {
    // held up against what is worn (or an empty slot), a piece the hero can use gets a verdict
    // first, by the bag arrow's test
    const verdict = p && compare !== undefined && compare === wornItem(p, it) && !canEquip(p, it) && !EQUIP_SLOTS.some((s) => p.equip[s] === it);
    // (a one-hander that does not beat the main hand may still beat the second weapon)
    const up = verdict && itemScore(p, it) > wornScore(p, it) + 0.01, off = verdict && !up && offhandUpgrade(p, it), empty = !compare;
    if (verdict) h += `<div class="${up || off ? 'up' : 'down'}">${up ? (empty ? '▲ Upgrade: the slot is empty' : '▲ Upgrade for your build') : off ? '▲ Upgrade for your off hand' : empty ? '▼ Adds nothing to your build' : '▼ Weaker than what you wear'}</div>`;
    if (it.uq || it.relic) h += '<div class="tt-dim">Unique</div>';
    h += `<div class="tt-row"><span>${isTwoHand(it) ? 'Two-Hand' : SLOT_NAME[it.slot]}</span><span>${it.sub ? cap(it.sub) : ''}</span></div>`;
    if (it.dmin) {
      h += `<div class="tt-row"><span>${it.dmin} - ${it.dmax} Damage</span><span>Speed ${it.speed.toFixed(1)}</span></div>`;
      h += `<div class="tt-dim">(${((it.dmin + it.dmax) / 2 / it.speed).toFixed(1)} damage per second)</div>`;
      if (p && offWeapon(p) === it) h += `<div class="tt-dim">Held in the off hand: it strikes for ${Math.round(DUAL_OFF_MULT * (1 + tal(p, 'offDmg')) * 100)}% damage.</div>`;
      else if (p && it.slot === 'weapon' && !canOffhandWeapon(Object.assign({}, p, { equip: {} }), it)) h += '<div class="tt-dim">Can be held in the off hand.</div>';
    }
    if (it.armor) h += `<div>${it.armor} Armor</div>`;
    for (const s of STAT_KEYS) if (it.stats[s]) h += `<div class="tt-stat">+${it.stats[s]} ${STAT_NAMES[s]}</div>`;
    if (it.emp && typeof EMPOWER !== 'undefined') h += `<div class="tt-fx">Empowered ${it.emp}/${EMPOWER.max} (+${Math.round(it.emp * EMPOWER.step * 100)}%)</div>`;
    const fl = gearFxLines(it.fx, p);
    fl.forEach((l, i) => { h += `<div class="tt-fx${fl.dead.has(i) ? ' tt-dim' : ''}">Equip: ${escapeHTML(l)}</div>`; });
    for (const g of it.sockets || []) h += g ? `<div class="tt-gem"><i class="sock s-${g.stat}"></i>${gemLine(g)} <span class="tt-dim">${escapeHTML(g.name)}</span></div>` : `<div class="tt-sock"><i class="sock"></i>Empty socket</div>`;
    if (it.set) h += setTooltipHTML(it, p);
    const err = p ? canEquip(p, it) : null;
    h += `<div class="${p && it.req > p.level ? 'tt-bad' : ''}">Requires Level ${it.req}</div>`;
    if (err && !(p && it.req > p.level)) h += `<div class="tt-bad">${escapeHTML(err)}</div>`;
    h += `<div class="tt-dim">Item Level ${it.ilvl}</div>`;
    // held up against what it would replace: the off hand's weapon for a one-hander that only
    // beats that one; the weapon and the off hand both for a two-hander that takes both hands
    const held = p && p.equip.offhand;
    if (off) h += held ? gearCompareHTML(p, it, [held], 'Compared to your off hand', fl) : '<div class="tt-cmp"><span class="up">Your off hand is empty</span></div>';
    else if (compare) {
      const both = held && compare === p.equip.weapon && isTwoHand(it) && !isTwoHand(compare);
      const free = p && compare === p.equip.weapon && it.slot === 'weapon' && !isTwoHand(it) && isTwoHand(compare) && bagOffhand(p, it);
      const first = both ? `Replaces: ${escapeHTML(compare.name)} and ${escapeHTML(held.name)}` : it.slot === 'ring' ? `Replaces: ${escapeHTML(compare.name)}` : free ? `<span class="tt-dim">Frees your off hand for ${escapeHTML(free.name)}</span>` : '';
      h += gearCompareHTML(p, it, both ? [compare, held] : [compare], 'Compared to equipped', fl, first);
    } else if (p && !verdict && !err && !wornItem(p, it)) h += `<div class="tt-cmp"><span class="up">Empty slot - an upgrade!</span></div>`;
  } else if (it.kind === 'potion') {
    const pd = POTIONS[it.pid];
    h += `<div class="tt-stat">Use: Restores ${pd.amount} ${pd.type === 'hp' ? 'health' : 'mana'}.</div><div class="tt-dim">${POTION_CD} sec cooldown</div>`;
    if (pd.req > 1) h += `<div class="${p && pd.req > p.level ? 'tt-bad' : ''}">Requires Level ${pd.req}</div>`;
  } else if (it.kind === 'junk') {
    h += `<div class="tt-dim">Junk - sell it to any merchant.</div>`;
  } else if (typeof anglerTooltip === 'function' && anglerTooltip(it, p)) {
    h += anglerTooltip(it, p);
  } else if (it.kind === 'mat') {
    const m = MATS[it.mid];
    h += `<div>Crafting material · tier ${m.tier}</div><div class="tt-dim">Used in ${MAT_USE[m.type]}.</div>`;
  } else if (it.kind === 'bag') {
    h += `<div>${it.size} Slot Bag</div><div class="tt-stat">Use: put it in a bag slot for ${it.size} more inventory slots.</div>`;
  } else if (it.kind === 'elixir') {
    if (ELIXIRS[it.eid].stat) h += `<div class="tt-stat">Use: ${ELIXIRS[it.eid].text(it.tier)} for 1 hour. One stat elixir at a time; it runs beside a battle elixir and lasts through death.</div>`;
    else h += `<div class="tt-stat">Use: ${ELIXIRS[it.eid].text(it.tier)} for ${ELIXIR_DUR / 60} min. One elixir at a time.</div>`;
  } else if (it.kind === 'tool') {
    h += `<div>Tool for ${PROFS[TOOLS[it.tool].prof].name}. You keep it for good: it takes no bag slot.</div>`;
  } else if (it.kind === 'gem') {
    h += `<div>Cut gem · tier ${it.tier}</div><div class="tt-stat">Use: set it in an empty socket for +${gemAmount(it.stat, it.tier)} ${STAT_NAMES[it.stat]}.</div><div class="tt-dim">Gems can be prised out again and are never lost.</div>`;
  } else if (it.kind === 'setting') {
    h += `<div class="tt-stat">Use: add one socket to a piece of gear that has none (uncommon or better).</div>`;
  } else if (it.kind === 'recipe') {
    const r = RECIPE_BY_ID[it.rid], known = p && p.recipes && p.recipes[it.rid];
    h += `<div>${PROFS[r.prof].name} recipe</div><div class="tt-stat">Use: learn to make ${escapeHTML(r.name)}.</div>`;
    if (p && !(p.prof && p.prof[r.prof])) h += `<div class="tt-bad">Requires ${PROFS[r.prof].name}</div>`;
    else if (known) h += `<div class="tt-bad">Already known</div>`;
  }
  if (it.crafter) h += `<div class="tt-dim">&lt;Made by ${escapeHTML(it.crafter)}&gt;</div>`;
  h += `<div class="tt-price">Sell: ${fmtMoneyHTML(itemPrice(it) * (it.count || 1))}</div>`;
  return h;
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// The comparison block of an item card: an opening line (which ring goes, or both pieces a
// two-hander takes off), the numbers against what is worn (two pieces count together), then the
// effects only one side has (a dead one in grey), and a line on sockets and sets.
function gearCompareHTML(p, it, was, head, fl, first) {
  const d = first ? [first] : [];
  d.push(...itemScoreDiff(p, it, was.length > 1 ? gearPair(was[0], was[1]) : was[0]));
  const wfx = {}; // the effects of the pieces it replaces, a rank on both counted twice
  for (const w of was) for (const k in w.fx || {}) wfx[k] = (wfx[k] || 0) + w.fx[k];
  const cl = gearFxLines(wfx, p);
  fl.forEach((l, i) => { if (!cl.includes(l)) d.push(`<span class="${fl.dead.has(i) ? 'tt-dim' : 'up'}">Gains: ${escapeHTML(l)}</span>`); });
  cl.forEach((l, i) => { if (!fl.includes(l)) d.push(`<span class="${cl.dead.has(i) ? 'tt-dim' : 'down'}">Loses: ${escapeHTML(l)}</span>`); });
  const ns = (it.sockets || []).length, nw = was.reduce((n, w) => n + (w.sockets || []).length, 0), wset = was.some((w) => w.set), also = [];
  if (ns !== nw) also.push(`${ns || 'No'} socket${ns === 1 ? '' : 's'} (yours: ${nw || 'none'})`);
  if (!it.set !== !wset) also.push(it.set ? `a set piece (yours ${was.length > 1 ? 'are' : 'is'} not)` : `${was.length > 1 ? 'one of yours' : 'yours'} is a set piece`);
  if (also.length) d.push(`<span class="tt-dim">${cap(also.join(' · '))}</span>`);
  return d.length ? `<div class="tt-cmp">${head}:<br>${d.join('<br>')}</div>` : '';
}
// A weapon and what the off hand holds, as one piece to hold a two-hander against: their stats,
// armor and gems together, and the main hand's damage per second plus what a second weapon adds.
function gearPair(a, b) {
  const stats = Object.assign({}, a.stats);
  for (const k in b.stats) stats[k] = (stats[k] || 0) + b.stats[k];
  const dps = (w, k) => (w && w.dmin ? ((w.dmin + w.dmax) / 2 / w.speed) * k : 0), v = dps(a, 1) + (b.slot === 'weapon' ? dps(b, DUAL_OFF_MULT) : 0);
  return { name: a.name, stats, armor: (a.armor || 0) + (b.armor || 0), sockets: [...(a.sockets || []), ...(b.sockets || [])], dmin: v, dmax: v, speed: 1, fx: {} };
}

function itemScoreDiff(p, it, eq) {
  const out = [];
  const f = (v, label) => { if (Math.abs(v) >= 0.05) out.push(`<span class="${v > 0 ? 'up' : 'down'}">${v > 0 ? '+' : ''}${Number.isInteger(v) ? v : v.toFixed(1)} ${label}</span>`); };
  if (it.dmin || eq.dmin) f(((it.dmin || 0) + (it.dmax || 0)) / 2 / (it.speed || 1) - ((eq.dmin || 0) + (eq.dmax || 0)) / 2 / (eq.speed || 1), 'DPS');
  f((it.armor || 0) - (eq.armor || 0), 'Armor');
  for (const s of STAT_KEYS) f((it.stats[s] || 0) + gemStat(it, s) - (eq.stats[s] || 0) - gemStat(eq, s), STAT_NAMES[s]);
  return out;
}

// The slot an item would go into: a ring takes an empty finger, or else replaces the weaker ring.
function wornSlot(p, it) {
  if (it.slot !== 'ring') return it.slot;
  const a = p.equip.ring, b = p.equip.ring2;
  if (!a) return 'ring';
  if (!b) return 'ring2';
  return itemScore(p, b) < itemScore(p, a) ? 'ring2' : 'ring';
}
// What it would replace there (null for an empty slot).
function wornItem(p, it) { return (it && it.kind === 'equip' && p.equip[wornSlot(p, it)]) || null; }
// What a piece is worth in the off hand: a second weapon strikes for half there.
function offhandScore(clsKey, it) { return itemScore(clsKey, it) - (it && it.slot === 'weapon' && it.dmin ? ((it.dmin + it.dmax) / 2 / it.speed) * 1.1 : 0); }
// The best piece in the bags for the off hand, were the main hand to leave it free.
function bagOffhand(p, skip) {
  const cls = CLASSES[p.cls];
  let best = null, bs = 0;
  for (const it of p.bags) {
    if (!it || it === skip || it.kind !== 'equip' || it.req > p.level) continue;
    if (!(it.slot === 'offhand' ? it.sub === cls.offhand : it.slot === 'weapon' && cls.dualOff && cls.dualOff.includes(it.sub))) continue;
    const s = offhandScore(p, it);
    if (s > bs) { bs = s; best = it; }
  }
  return best;
}
// The score a piece has to beat to be an upgrade. A two-hander takes the place of both hands;
// a one-hander taken up instead of a two-hander frees a hand for what waits in the bags.
function wornScore(p, it) {
  const cur = wornItem(p, it), s = itemScore(p, cur);
  if (it && it.slot === 'offhand') return offhandScore(p, cur);
  if (!it || it.slot !== 'weapon' || !cur || isTwoHand(it) === isTwoHand(cur)) return s;
  return isTwoHand(it) ? s + offhandScore(p, p.equip.offhand) : s - offhandScore(p, bagOffhand(p, it));
}
// For a hero who fights with two weapons: a one-hander that would do more in the off hand than
// the weapon held there now (or than an empty off hand). A shield or orb held there is left be.
function offhandUpgrade(p, it) {
  const cur = p.equip.offhand;
  if (!it || it.slot !== 'weapon' || (cur && cur.slot !== 'weapon') || canOffhandWeapon(p, it)) return false;
  return offhandScore(p, it) > offhandScore(p, cur) + 0.01;
}

// What a talent tree wants from gear where it differs from its class: the three stats that count,
// in order, and the one power it uses. A Stormblade's blows come from Strength and Attack Power,
// so a Spell Power piece is no upgrade for one, whatever it is for a Thunderhead.
const TREE_GEAR = {
  warrior: [null, null, { prio: ['sta', 'str', 'agi'] }],
  paladin: [{ prio: ['int', 'spi', 'sta'], pw: 'sp' }, { prio: ['sta', 'str', 'int'], pw: 'ap' }, { prio: ['str', 'sta', 'agi'], pw: 'ap' }],
  shaman: [{ prio: ['int', 'sta', 'spi'], pw: 'sp' }, { prio: ['str', 'agi', 'sta'], pw: 'ap' }, { prio: ['int', 'spi', 'sta'], pw: 'sp' }],
  druid: [{ prio: ['int', 'sta', 'spi'], pw: 'sp' }, { prio: ['str', 'sta', 'agi'], pw: 'ap' }, { prio: ['int', 'spi', 'sta'], pw: 'sp' }],
};
// The tree a hero has put the most points in (none yet: the class's own leaning).
function gearTree(p) {
  if (!p || !p.talents || typeof treePoints !== 'function') return null;
  const n = treePoints(p), top = Math.max(n[0], n[1], n[2]);
  return top > 0 ? (TREE_GEAR[p.cls] || [])[n.indexOf(top)] || null : null;
}

// The slot where a hero is weakest: an empty slot first, otherwise the one whose piece is worth
// least beside a plain rare piece of that slot at the find's level (`ilvl`: the hero's own unless
// given), which is what a find will be (so an old piece counts as weak, a ring is not held to a
// chest piece's numbers, and a weapon, whose worth is mostly its damage, is not called weak while
// a rare one of the level would still be a step down). Rings fill either finger; the off hand
// counts only for a class that holds something there beside a one-handed weapon.
function weakestSlot(p, ilvl = p.level) {
  const cls = CLASSES[p.cls], two = isTwoHand(p.equip.weapon), dual = dualHand(p);
  let best = null, low = Infinity;
  for (const s of EQUIP_SLOTS) {
    const slot = s === 'ring2' ? 'ring' : s;
    if (slot === 'offhand' && ((!cls.offhand && !dual) || two)) continue;
    const it = p.equip[s];
    if (!it) return slot;
    const off = slot === 'offhand' && dual, rng = makeRng('weakest:' + p.cls + ':' + slot + ':' + ilvl);
    const ref = genEquip({ ilvl, q: 3, cls: p.cls, slot: off ? 'weapon' : slot, sub: slot === 'weapon' || off ? (off && it.slot !== 'weapon' ? cls.dualOff[0] : it.sub) : undefined, rng, noSide: true });
    const v = off ? offhandScore(p, it) / Math.max(1, offhandScore(p, ref)) : itemScore(p, it) / Math.max(1, itemScore(p, ref));
    if (v < low) { low = v; best = slot; }
  }
  return best;
}

// The piece an aimed rare find becomes (`spec`: what genEquip is asked for, without the slot). An
// empty slot is filled first. Otherwise one piece is rolled for every slot the hero uses, and the
// find is the one that betters what is worn there the most, by the hero's own measure; a weapon
// comes for the hand they fight with (a two-hander for a two-hander). With an old piece worn that
// is the weakest slot. Late on, when no slot stands out, it is whichever roll came out best: a
// find aimed at the weakest slot alone kept coming for boots no rare could better while a ring that
// could have been bettered went begging, and three aimed finds in four were no upgrade.
function aimedFind(p, spec) {
  const cls = CLASSES[p.cls], held = p.equip.weapon, two = isTwoHand(held), dual = dualHand(p);
  let best = null, top = -Infinity;
  for (const s of EQUIP_SLOTS) {
    if (s === 'ring2' || (s === 'offhand' && ((!cls.offhand && !dual) || two))) continue;
    // a hero who fights with a second weapon gets a one-hander of a kind the off hand takes
    const off = s === 'offhand' && dual;
    const hand = off ? cls.dualOff : s === 'weapon' && held ? cls.weapons.filter((w) => isTwoHand({ slot: 'weapon', sub: w }) === two) : null;
    const it = genEquip(Object.assign({}, spec, { slot: off ? 'weapon' : s, sub: hand && hand.length ? pick(hand) : undefined }));
    if (!p.equip[s] || (s === 'ring' && !p.equip.ring2)) return it;
    const v = off ? offhandScore(p, it) / Math.max(1, offhandScore(p, p.equip.offhand)) : itemScore(p, it) / Math.max(1, wornScore(p, it));
    if (v > top) { top = v; best = it; }
  }
  return best;
}

// Rough value of an item, used for auto-picking vendor junk and "upgrade" arrows: for a hero (by the
// tree they have built), or for a class by name.
function itemScore(who, it) {
  if (!it || it.kind !== 'equip') return 0;
  const clsKey = typeof who === 'string' ? who : who.cls, tree = typeof who === 'string' ? null : gearTree(who);
  const cls = CLASSES[clsKey], prio = tree ? tree.prio : cls.prio, only = tree && tree.pw ? tree.pw : POWER_ONLY[clsKey];
  const w = { str: 0.3, agi: 0.3, sta: 0.6, int: 0.3, spi: 0.2 };
  w[prio[0]] = 1; w[prio[1]] = Math.max(w[prio[1]], 0.75); w[prio[2]] = Math.max(w[prio[2]], 0.5);
  // power is the damage half of its stat: Spell Power of Intellect, Attack Power of Strength or Agility
  w.sp = only === 'ap' ? 0 : 0.9 * w.int;
  w.ap = only === 'sp' ? 0 : 0.5 * Math.max(w.str, w.agi);
  let s = 0;
  for (const k in it.stats) s += (w[k] != null ? w[k] : 0.2) * it.stats[k];
  for (const g of it.sockets || []) s += g ? (w[g.stat] || 0.2) * g.amt : 1.5; // an empty socket is worth a little too
  if (it.set) s += 6;
  s += (it.armor || 0) * 0.02;
  // a hero's own score counts a rank to a talent they have not learned at a quarter: it does nothing yet
  const own = typeof who !== 'string' && typeof talentRank === 'function';
  for (const k in it.fx || {}) s += k.startsWith('gx_') ? 2 + it.ilvl * 0.6 : (own && k.startsWith('tl_') && !(talentRank(who, k.slice(3)) > 0) ? 0.25 : 1) * (1 + it.ilvl * 0.25);
  if (it.dmin) s += ((it.dmin + it.dmax) / 2 / it.speed) * (cls.auto.ranged && clsKey !== 'hunter' ? 0.6 : 2.2);
  return s;
}
