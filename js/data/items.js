'use strict';
// Items: procedurally generated gear (class-aware), potions, junk and quest items.

const QUALITY = [
  { name: 'Poor', color: '#9d9d9d', budget: 0, price: 0.5, dps: 0.9 },
  { name: 'Common', color: '#ffffff', budget: 0.25, price: 1, dps: 1 },
  { name: 'Uncommon', color: '#1eff00', budget: 1, price: 2.5, dps: 1.1 },
  { name: 'Rare', color: '#3a8cff', budget: 1.35, price: 5, dps: 1.2 },
  { name: 'Epic', color: '#b048f8', budget: 1.8, price: 10, dps: 1.35 },
];

const SLOTS = ['weapon', 'offhand', 'head', 'chest', 'legs', 'hands', 'feet', 'neck', 'ring'];
const SLOT_NAME = { weapon: 'Main Hand', offhand: 'Off Hand', head: 'Head', chest: 'Chest', legs: 'Legs', hands: 'Hands', feet: 'Feet', neck: 'Neck', ring: 'Finger' };
const SLOT_BUDGET = { weapon: 0.6, offhand: 0.6, head: 1, chest: 1, legs: 1, hands: 0.75, feet: 0.75, neck: 0.7, ring: 0.7 };
const SLOT_WEIGHT = { weapon: 11, offhand: 7, head: 12, chest: 14, legs: 14, hands: 12, feet: 12, neck: 8, ring: 9 };
const ARMOR_RANK = { cloth: 0, leather: 1, mail: 2, plate: 3 };
const ARMOR_A = { cloth: 1.4, leather: 2.8, mail: 4.8, plate: 7.2 };
const ARMOR_B = { cloth: 3, leather: 6, mail: 10, plate: 14 };
const ARMOR_SLOT = { head: 1, chest: 1.4, legs: 1.2, hands: 0.8, feet: 0.9 };

const WEAPON_BASES = {
  sword: { names: ['Shortsword', 'Longsword', 'Broadsword', 'Saber', 'Bastard Sword'], speed: 2.4, dpsMul: 1 },
  axe: { names: ['Hatchet', 'Hand Axe', 'Cleaver', 'War Axe', 'Splitter'], speed: 2.6, dpsMul: 1.02 },
  mace: { names: ['Cudgel', 'Mace', 'War Hammer', 'Morningstar', 'Flanged Mace'], speed: 2.6, dpsMul: 1 },
  dagger: { names: ['Knife', 'Dagger', 'Dirk', 'Stiletto', 'Kris'], speed: 1.7, dpsMul: 0.96 },
  staff: { names: ['Walking Staff', 'Quarterstaff', 'Gnarled Staff', 'Battle Staff', 'Spire Staff'], speed: 3.0, dpsMul: 1.25 },
  bow: { names: ['Shortbow', 'Hunting Bow', 'Longbow', 'Recurve Bow', 'Warbow'], speed: 2.8, dpsMul: 1.05 },
};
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
  wild: { n: 'of the Wild', w: { agi: 0.35, int: 0.35, sta: 0.3 } },
  ranger: { n: 'of the Ranger', w: { agi: 0.45, sta: 0.3, int: 0.25 } },
};
const CLASS_SUFFIX = {
  warrior: ['might', 'warden', 'duelist', 'endure', 'champion'],
  paladin: ['might', 'warden', 'endure', 'champion', 'storm'],
  hunter: ['grace', 'stalker', 'ranger', 'tempest'],
  rogue: ['grace', 'stalker', 'duelist', 'shadow'],
  priest: ['insight', 'sage', 'serene', 'pilgrim', 'oracle'],
  shaman: ['insight', 'seer', 'warden', 'storm'],
  mage: ['insight', 'sage', 'seer', 'archmage'],
  warlock: ['insight', 'seer', 'sage', 'archmage'],
  druid: ['insight', 'sage', 'tempest', 'wild', 'seer'],
};
const MULTI_SUFFIX = ['champion', 'archmage', 'shadow', 'oracle', 'storm', 'wild', 'ranger'];
const STAT_NAMES = { str: 'Strength', agi: 'Agility', sta: 'Stamina', int: 'Intellect', spi: 'Spirit' };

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

function pickWeighted(rng, weights) {
  let tot = 0;
  for (const k in weights) tot += weights[k];
  let r = rng.f() * tot;
  for (const k in weights) { r -= weights[k]; if (r <= 0) return k; }
  return Object.keys(weights)[0];
}

function itemReq(ilvl) { return Math.max(1, ilvl - 1); }

function itemPrice(it) {
  if (it.kind === 'potion') return Math.floor((POTIONS[it.pid] || { price: 10 }).price / 4);
  if (it.kind === 'junk') return it.price || 1;
  const q = QUALITY[it.q || 1];
  return Math.round((Math.pow(it.ilvl || 1, 1.6) * 8 + 10) * q.price * (it.slot === 'weapon' ? 1.3 : 1));
}

// Generate a piece of equipment.
// opts: { ilvl, q, cls, rng, slot, sub, prefix, suffixKey }
function genEquip(opts) {
  const rng = opts.rng || makeRng(Math.floor(Math.random() * 1e9));
  const ilvl = Math.max(1, opts.ilvl | 0);
  const q = opts.q == null ? 2 : opts.q;
  const cls = opts.cls ? CLASSES[opts.cls] : null;
  let slot = opts.slot;
  if (!slot) {
    const w = Object.assign({}, SLOT_WEIGHT);
    if (cls && !cls.offhand) delete w.offhand;
    slot = pickWeighted(rng, w);
  }
  const it = { uid: uid(), kind: 'equip', slot, ilvl, q, req: opts.req || itemReq(ilvl), stats: {} };
  let baseName;
  const tier = clamp(Math.floor((ilvl - 1) / 4), 0, COMMON_PREFIX.length - 1);

  if (slot === 'weapon') {
    const sub = opts.sub || (cls ? rng.pick(cls.weapons) : rng.pick(Object.keys(WEAPON_BASES)));
    const b = WEAPON_BASES[sub];
    it.sub = sub;
    const dps = (1.5 + 0.75 * ilvl) * QUALITY[q].dps * b.dpsMul;
    it.speed = b.speed;
    const avg = dps * b.speed;
    it.dmin = Math.max(1, Math.round(avg * 0.78));
    it.dmax = Math.max(it.dmin + 1, Math.round(avg * 1.22));
    baseName = b.names[clamp(Math.floor((ilvl - 1) / 4.2), 0, b.names.length - 1)];
    it.color = rng.pick(sub === 'staff' || sub === 'bow' ? TINTS.wood : TINTS.metal);
    it.color2 = sub === 'staff' ? rng.pick(TINTS.orb) : rng.pick(TINTS.metal);
  } else if (slot === 'offhand') {
    const sub = opts.sub || (cls && cls.offhand) || rng.pick(['shield', 'orb']);
    it.sub = sub;
    baseName = OFFHAND_NAMES[sub][clamp(Math.floor((ilvl - 1) / 4.2), 0, 4)];
    if (sub === 'shield') it.armor = Math.round((20 + ilvl * 14) * (q >= 3 ? 1.15 : 1));
    it.color = rng.pick(TINTS[sub]);
  } else if (slot === 'neck' || slot === 'ring') {
    it.sub = slot;
    baseName = JEWEL_NAMES[slot][clamp(Math.floor((ilvl - 1) / 5.5), 0, 3)];
    it.color = rng.pick(['#e0c050', '#c0c0d0', '#e06060', '#60c0e0', '#80e080']);
  } else {
    const sub = opts.sub || (cls ? cls.armorType : rng.pick(Object.keys(ARMOR_NAMES)));
    it.sub = sub;
    baseName = rng.pick(ARMOR_NAMES[sub][slot]);
    it.armor = Math.round((ARMOR_B[sub] + ilvl * ARMOR_A[sub]) * ARMOR_SLOT[slot] * (q >= 3 ? 1.15 : 1));
    it.color = rng.pick(TINTS[sub]);
  }

  // stats
  const budget = (ilvl * 0.75 + 1) * SLOT_BUDGET[slot] * QUALITY[q].budget * (slot === 'weapon' && it.sub === 'staff' ? 2 : 1);
  let suffixKey = opts.suffixKey;
  if (q >= 2 && !suffixKey) {
    let list = cls ? CLASS_SUFFIX[opts.cls] : Object.keys(SUFFIX);
    if (q >= 3) { const m = list.filter((k) => MULTI_SUFFIX.includes(k)); if (m.length) list = m; }
    suffixKey = rng.pick(list);
  }
  if (q >= 2 && suffixKey) {
    const w = SUFFIX[suffixKey].w;
    for (const s in w) { const v = Math.round(budget * w[s]); if (v > 0) it.stats[s] = v; }
    if (!Object.keys(it.stats).length) it.stats[Object.keys(w)[0]] = 1;
  } else if (q === 1 && budget >= 1.5 && slot !== 'weapon') {
    it.stats.sta = Math.round(budget);
  }
  if (slot === 'offhand' && it.sub === 'shield' && q >= 2) it.stats.sta = (it.stats.sta || 0) + Math.max(1, Math.round(budget * 0.3));

  // name
  if (opts.prefix) it.name = `${opts.prefix} ${baseName}`;
  else if (q >= 4) it.name = `${rng.pick(['Legendary', 'Eternal', 'Undying', 'Starfallen'])} ${baseName} ${SUFFIX[suffixKey].n}`;
  else if (q === 3) it.name = `${rng.pick(RARE_PREFIX)} ${baseName}`;
  else if (q === 2) it.name = `${baseName} ${SUFFIX[suffixKey].n}`;
  else if (q === 0) it.name = `${rng.pick(['Cracked', 'Rusty', 'Tattered', 'Bent'])} ${baseName}`;
  else it.name = `${COMMON_PREFIX[tier]} ${baseName}`;
  if (opts.name) it.name = opts.name;
  it.price = itemPrice(it);
  return it;
}

// ---------- consumables ----------
const POTIONS = {
  hp1: { name: 'Minor Healing Potion', type: 'hp', amount: 80, req: 1, price: 30 },
  hp2: { name: 'Lesser Healing Potion', type: 'hp', amount: 180, req: 6, price: 120 },
  hp3: { name: 'Healing Potion', type: 'hp', amount: 320, req: 11, price: 350 },
  hp4: { name: 'Greater Healing Potion', type: 'hp', amount: 520, req: 16, price: 800 },
  mp1: { name: 'Minor Mana Potion', type: 'mp', amount: 100, req: 1, price: 30 },
  mp2: { name: 'Lesser Mana Potion', type: 'mp', amount: 220, req: 6, price: 120 },
  mp3: { name: 'Mana Potion', type: 'mp', amount: 380, req: 11, price: 350 },
  mp4: { name: 'Greater Mana Potion', type: 'mp', amount: 600, req: 16, price: 800 },
};
const POTION_CD = 20;
function makePotion(pid, count) {
  const p = POTIONS[pid];
  return { uid: uid(), kind: 'potion', pid, name: p.name, q: 1, count: count || 1, req: p.req, stack: 10 };
}

function makeJunk(name, price, icon) {
  return { uid: uid(), kind: 'junk', name, q: 0, price: Math.max(1, Math.round(price)), icon: icon || 'junk', count: 1, stack: 20 };
}

// Painted icon for an item, or null to draw one.
function itemArtKey(it) {
  if (it.kind === 'potion') { const pd = POTIONS[it.pid]; return `pot_${pd.type}${pd.req >= 11 ? '2' : ''}`; }
  if (it.kind === 'junk') return 'j_' + (it.icon || 'junk');
  if (it.kind !== 'equip') return null;
  const fine = (it.q || 0) >= 3 || (it.ilvl || 0) >= 12;
  if (it.slot === 'weapon' || it.slot === 'offhand') return it.sub + (fine ? '2' : '');
  if (it.slot === 'neck' || it.slot === 'ring') return it.slot + (fine ? '2' : '');
  const two = fine && ['head', 'chest', 'legs'].includes(it.slot) ? '2' : '';
  return `${it.slot}_${it.sub}${two}`;
}

function itemIcon(it) {
  const art = typeof Icons.hasArt === 'function' ? itemArtKey(it) : null;
  if (art && Icons.hasArt(art)) return Icons.getArt(art, it.kind === 'equip' ? QUALITY[it.q || 0].color : null);
  if (it.kind === 'potion') return Icons.get(POTIONS[it.pid].type === 'hp' ? 'potion_red' : 'potion_blue', '#303040', '#101018');
  if (it.kind === 'junk') return Icons.get(it.icon || 'junk', '#4a4038', '#1a1410');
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
  for (const k in g) { g[k].name = g[k].name.replace(/^(Worn|Simple)/, 'Recruit\'s').replace(/^Fine|^Sturdy/, 'Recruit\'s'); g[k].price = 1; }
  return g;
}

// Item tooltip HTML, optionally compared with equipped item.
function itemTooltipHTML(it, p, compare) {
  const qc = QUALITY[it.q || 0].color;
  let h = `<div class="tt-name" style="color:${qc}">${escapeHTML(it.name)}${it.count > 1 ? ' x' + it.count : ''}</div>`;
  if (it.kind === 'equip') {
    h += `<div class="tt-row"><span>${SLOT_NAME[it.slot]}</span><span>${it.sub ? cap(it.sub) : ''}</span></div>`;
    if (it.dmin) {
      h += `<div class="tt-row"><span>${it.dmin} - ${it.dmax} Damage</span><span>Speed ${it.speed.toFixed(1)}</span></div>`;
      h += `<div class="tt-dim">(${((it.dmin + it.dmax) / 2 / it.speed).toFixed(1)} damage per second)</div>`;
    }
    if (it.armor) h += `<div>${it.armor} Armor</div>`;
    for (const s of ['str', 'agi', 'sta', 'int', 'spi']) if (it.stats[s]) h += `<div class="tt-stat">+${it.stats[s]} ${STAT_NAMES[s]}</div>`;
    const err = p ? canEquip(p, it) : null;
    h += `<div class="${p && it.req > p.level ? 'tt-bad' : ''}">Requires Level ${it.req}</div>`;
    if (err && !(p && it.req > p.level)) h += `<div class="tt-bad">${escapeHTML(err)}</div>`;
    h += `<div class="tt-dim">Item Level ${it.ilvl}</div>`;
    if (compare) {
      const d = itemScoreDiff(p, it, compare);
      if (d.length) h += `<div class="tt-cmp">Compared to equipped:<br>${d.join('<br>')}</div>`;
    } else if (p && !p.equip[it.slot]) h += `<div class="tt-cmp"><span class="up">Empty slot - an upgrade!</span></div>`;
  } else if (it.kind === 'potion') {
    const pd = POTIONS[it.pid];
    h += `<div class="tt-stat">Use: Restores ${pd.amount} ${pd.type === 'hp' ? 'health' : 'mana'}.</div><div class="tt-dim">${POTION_CD} sec cooldown</div>`;
    if (pd.req > 1) h += `<div class="${p && pd.req > p.level ? 'tt-bad' : ''}">Requires Level ${pd.req}</div>`;
  } else if (it.kind === 'junk') {
    h += `<div class="tt-dim">Junk - sell it to any merchant.</div>`;
  }
  h += `<div class="tt-price">Sell: ${fmtMoneyHTML(itemPrice(it) * (it.count || 1))}</div>`;
  return h;
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function itemScoreDiff(p, it, eq) {
  const out = [];
  const f = (v, label) => { if (Math.abs(v) >= 0.05) out.push(`<span class="${v > 0 ? 'up' : 'down'}">${v > 0 ? '+' : ''}${Number.isInteger(v) ? v : v.toFixed(1)} ${label}</span>`); };
  if (it.dmin || eq.dmin) f(((it.dmin || 0) + (it.dmax || 0)) / 2 / (it.speed || 1) - ((eq.dmin || 0) + (eq.dmax || 0)) / 2 / (eq.speed || 1), 'DPS');
  f((it.armor || 0) - (eq.armor || 0), 'Armor');
  for (const s of ['str', 'agi', 'sta', 'int', 'spi']) f((it.stats[s] || 0) - (eq.stats[s] || 0), STAT_NAMES[s]);
  return out;
}

// Rough value of an item for a class, used for auto-picking vendor junk and "upgrade" arrows.
function itemScore(clsKey, it) {
  if (!it || it.kind !== 'equip') return 0;
  const cls = CLASSES[clsKey];
  const w = { str: 0.3, agi: 0.3, sta: 0.6, int: 0.3, spi: 0.2 };
  w[cls.prio[0]] = 1; w[cls.prio[1]] = Math.max(w[cls.prio[1]], 0.75); w[cls.prio[2]] = Math.max(w[cls.prio[2]], 0.5);
  let s = 0;
  for (const k in it.stats) s += (w[k] || 0.2) * it.stats[k];
  s += (it.armor || 0) * 0.02;
  if (it.dmin) s += ((it.dmin + it.dmax) / 2 / it.speed) * (cls.auto.ranged && clsKey !== 'hunter' ? 0.6 : 2.2);
  return s;
}
