'use strict';
// Bags, the shared bank, gathering nodes, crafting and profession skills.
// Data lives in js/data/crafts.js.

// ----------------------------------------------------------------- bags
// p.bags is one flat list of slots: the 6-slot backpack first, then each
// equipped bag's slots in bag-slot order. p.bagSlots holds the 4 bags.
function bagCapacity(p) { return BACKPACK + p.bagSlots.reduce((a, b) => a + (b ? b.size : 0), 0); }
function bagStart(p, j) { let s = BACKPACK; for (let k = 0; k < j; k++) if (p.bagSlots[k]) s += p.bagSlots[k].size; return s; }
// [{ start, size, bag, slot }] for the backpack and every equipped bag
function bagRanges(p) {
  const out = [{ start: 0, size: BACKPACK, bag: null, slot: -1 }];
  let s = BACKPACK;
  p.bagSlots.forEach((b, j) => { if (b) { out.push({ start: s, size: b.size, bag: b, slot: j }); s += b.size; } });
  return out;
}

// Put the bag at p.bags[i] into a bag slot: an empty one, or in place of the
// smallest smaller bag (whose contents move into the new bag).
function equipBag(p, i) {
  const bag = p.bags[i];
  if (!bag || bag.kind !== 'bag') return false;
  const j = p.bagSlots.indexOf(null);
  if (j >= 0) {
    p.bags[i] = null;
    p.bags.splice(bagStart(p, j), 0, ...new Array(bag.size).fill(null));
    p.bagSlots[j] = bag;
  } else {
    let best = -1;
    p.bagSlots.forEach((b, k) => { if (b.size < bag.size && (best < 0 || b.size < p.bagSlots[best].size)) best = k; });
    if (best < 0) { UI.error('Your bag slots already hold bags this big'); return false; }
    const old = p.bagSlots[best];
    p.bags[i] = old; // the old bag takes the new one's place
    p.bags.splice(bagStart(p, best) + old.size, 0, ...new Array(bag.size - old.size).fill(null));
    p.bagSlots[best] = bag;
  }
  SFX.play('equip');
  UI.dirty();
  Game.save();
  return true;
}

// Take the bag in slot j off (it must be empty) and put it in the inventory.
function unequipBag(p, j) {
  const b = p.bagSlots[j];
  if (!b) return false;
  const s = bagStart(p, j);
  if (p.bags.slice(s, s + b.size).some(Boolean)) { UI.error('Empty that bag first'); return false; }
  p.bags.splice(s, b.size);
  p.bagSlots[j] = null;
  if (!addItem(p, b)) {
    p.bags.splice(s, 0, ...new Array(b.size).fill(null));
    p.bagSlots[j] = b;
    UI.error('No room to put the bag away');
    return false;
  }
  SFX.play('equip');
  UI.dirty();
  Game.save();
  return true;
}

// Characters saved before bags existed had 24 slots, and for a while they
// kept them as three "Worn Traveler's Packs". Every character now starts from
// the 6-slot backpack: the old packs go, and items that no longer fit move to
// the shared bank chest (a pack stays only if the bank has no room for them).
const WORN_PACK = "Worn Traveler's Pack";
function migrateBags(ch) {
  if (!ch.bagSlots) ch.bagSlots = new Array(BAG_SLOTS).fill(null);
  const capOf = () => BACKPACK + ch.bagSlots.reduce((a, b) => a + (b ? b.size : 0), 0);
  const worn = ch.bagSlots.filter((b) => b && b.name === WORN_PACK);
  if (!worn.length && Array.isArray(ch.bags) && ch.bags.length === capOf()) return;
  const items = (ch.bags || []).filter(Boolean);
  ch.bagSlots = ch.bagSlots.map((b) => (b && b.name === WORN_PACK ? null : b));
  let cap = capOf();
  const keep = items.slice(0, cap), extra = items.slice(cap);
  let moved = 0;
  if (extra.length && typeof Bank !== 'undefined') {
    const slots = Bank.load();
    for (let i = extra.length - 1; i >= 0; i--) if (bankPut(slots, extra[i])) { extra.splice(i, 1); moved++; }
    Bank.save(slots);
  }
  while (extra.length) {
    const j = ch.bagSlots.indexOf(null);
    if (j < 0) break;
    ch.bagSlots[j] = worn.pop() || makeBag(6, WORN_PACK);
    cap += ch.bagSlots[j].size;
    keep.push(...extra.splice(0, ch.bagSlots[j].size));
  }
  ch.bags = keep.concat(new Array(Math.max(0, cap - keep.length)).fill(null));
  if (moved) ch.bagsMoved = (ch.bagsMoved || 0) + moved;
}

// ----------------------------------------------------------------- bank
// One chest shared by every character in this browser (or app install).
const BANK_KEY = 'embervale.bank';
const Bank = {
  tabs() { const b = Store.get(BANK_KEY, null); return clamp(Math.floor((b && b.tabs) || 1), 1, BANK_TABS_MAX); },
  load() {
    const b = Store.get(BANK_KEY, null);
    const slots = b && Array.isArray(b.slots) ? b.slots : [];
    const n = BANK_SIZE * this.tabs();
    while (slots.length < n) slots.push(null);
    return slots;
  },
  // gold left in the chest (copper), for any character to take
  gold() { const b = Store.get(BANK_KEY, null); return Math.max(0, Math.floor((b && b.gold) || 0)); },
  save(slots, tabs, gold) { Store.set(BANK_KEY, { slots, tabs: tabs || this.tabs(), gold: gold == null ? this.gold() : gold }); },
};

// Move money between the purse and the chest: a positive amount (copper) goes in, a negative one
// comes out. More than there is moves all there is.
function bankMoveGold(p, amt) {
  const held = Bank.gold();
  amt = Math.trunc(amt) || 0;
  amt = amt > 0 ? Math.min(amt, p.money) : -Math.min(-amt, held);
  if (!amt) { UI.error(held || p.money ? 'Enter an amount' : 'No money to move'); return false; }
  p.money -= amt;
  Bank.save(Bank.load(), null, held + amt);
  Game.save();
  SFX.play('coin');
  UI.log(amt > 0 ? `You put ${fmtMoney(amt)} in the bank chest.` : `You take ${fmtMoney(-amt)} from the bank chest.`, 'money');
  UI.dirty();
  return true;
}

// What the next tab costs, or null when the chest has them all.
function bankTabPrice() { const n = Bank.tabs(); return n < BANK_TABS_MAX ? BANK_TAB_PRICE[n - 1] : null; }
function bankBuyTab(p) {
  const price = bankTabPrice(), n = Bank.tabs();
  if (price == null) return false;
  if (p.money < price) { UI.error('Not enough money'); return false; }
  p.money -= price;
  Bank.save(Bank.load(), n + 1);
  Game.save();
  SFX.play('coin');
  UI.toast(`Bank tab ${n + 1} is yours: ${BANK_SIZE} more slots for all your characters.`, 'gold');
  UI.dirty();
  return true;
}

// Put an item into bank slots (stacking first, then the first empty slot at or after `from`, the
// tab being looked at, then any). Returns true when all of it went in; a stack that only partly
// fits keeps the rest in it.count.
function bankPut(slots, it, from) {
  let left = it.count || 1;
  if (it.stack) for (const b of slots) if (b && b.kind === it.kind && b.name === it.name && b.count < b.stack) { const n = Math.min(left, b.stack - b.count); b.count += n; left -= n; if (!left) break; }
  if (left) {
    let k = slots.indexOf(null, from || 0);
    if (k < 0) k = slots.indexOf(null);
    if (k >= 0) { slots[k] = Object.assign({}, it, it.stack ? { count: left } : {}); left = 0; }
  }
  if (left && it.stack) it.count = left;
  return !left;
}

function bankDeposit(p, i) {
  const it = p.bags[i];
  if (!it) return false;
  const slots = Bank.load();
  const before = it.count || 1;
  const all = bankPut(slots, it, UI.wins && UI.wins.bank ? (UI.bankTab || 0) * BANK_SIZE : 0);
  if (!all && (it.count || 1) === before) { UI.error(bankTabPrice() == null ? 'The bank is full' : 'The bank is full. Buy another tab at the chest.'); return false; }
  if (all) p.bags[i] = null;
  Game.save(); Bank.save(slots);
  SFX.play('loot');
  UI.dirty();
  return true;
}

function bankWithdraw(p, k) {
  const slots = Bank.load();
  const it = slots[k];
  if (!it) return false;
  const copy = Object.assign({}, it);
  if (!addItem(p, copy)) {
    // a stack may have gone in partly
    if (it.stack && copy.count < it.count) { it.count = copy.count; Game.save(); Bank.save(slots); UI.dirty(); }
    UI.error('Inventory is full', 'bags');
    return false;
  }
  slots[k] = null;
  Game.save(); Bank.save(slots);
  SFX.play('loot');
  UI.dirty();
  return true;
}

// ----------------------------------------------------------------- skills
function profSkill(p, id) { return (p.prof && p.prof[id]) || 0; }
function craftProfs(p) { return CRAFT_PROFS.filter((id) => p.prof && p.prof[id]); }
function hasTool(p, tool) { return !!(p.tools && p.tools[tool]); }

function learnProf(p, id) {
  if (!PROFS[id] || PROFS[id].gather) return 'Not a crafting profession';
  if (profSkill(p, id)) return 'Already learned';
  if (!PROFS[id].free && craftProfs(p).length >= MAX_CRAFT_PROFS) return `You can know only ${MAX_CRAFT_PROFS} crafting professions. Forget one first.`;
  p.prof[id] = 1;
  UI.log(`You learned ${PROFS[id].name}.`, 'sys', true);
  Game.save();
  return null;
}
function forgetProf(p, id) { delete p.prof[id]; Game.save(); }

// Maybe raise a skill after working a tier. Returns the new skill.
function skillUp(p, id, tier) {
  if (!p.prof[id]) p.prof[id] = 1;
  const s = p.prof[id];
  if (s >= SKILL_MAX) return s;
  if (Math.random() < SKILL_UP[skillColor(s, tier)]) {
    p.prof[id] = s + 1;
    UI.log(`Your skill in ${PROFS[id].name} has increased to ${s + 1}.`, 'xp', true);
  }
  return p.prof[id];
}

// Working a tier that still teaches something is worth about two and a half kills of experience,
// so gathering and crafting are a real way to level alongside creatures and quests.
const PROF_XP_KILLS = 2.5;
function profXP(p, pid, tier) {
  if (skillColor(profSkill(p, pid) || 1, tier) === 'grey') return;
  const [lo, hi] = TIER_LVLS[tier - 1], L = clamp(p.level, lo, hi);
  giveXP(p, Math.round(mobXP(L) * KILL_XP_SCALE * PROF_XP_KILLS * xpLevelMult(L, p.level)));
}

// ----------------------------------------------------------------- gathering
// One herb and one ore vein on most outdoor screens, two veins in caves and
// dungeons, at deterministic spots away from doors, NPCs and the edges.
// Where a vein or a herb can sit: on the floor or up on any ledge, never two on the same ledge and
// clear of the ropes. `others` are the nodes already placed on the map.
function nodeSpot(sc, rng, others) {
  const plats = typeof screenPlats === 'function' ? screenPlats(sc) : [], ropes = plats.length ? screenRopes(sc) : [];
  const taken = (sc.npcs || []).map((n) => NPCS[n].x).concat((sc.objects || []).map((o) => o.x));
  const solid = typeof decorSolid === 'function' ? decorSolid(sc) : []; // boulders, stumps and the like: a vein or a herb does not grow in front of one
  const bridge = (sc.feat || []).includes('bridge');
  const free = plats.filter((p) => !others.some((o) => o.y === p.y && o.x >= p.x1 && o.x <= p.x2));
  const gap = (x) => Math.min(1e9, ...ropes.map((r) => Math.abs(r.x - x)));
  const ledge = () => {
    // a ledge: the spot along it that keeps furthest from the ropes
    const p = rng.pick(free);
    let best = null;
    for (let k = 0; k < 8; k++) {
      const x = Math.round(p.x1 + 16 + rng.r(0, 1) * (p.x2 - p.x1 - 32));
      if (!best || gap(x) > gap(best)) best = x;
      if (gap(best) > 40) break;
    }
    return { x: best, y: p.y };
  };
  if (free.length && rng.chance(0.6)) return ledge();
  // the ground: a spot drawn from the stretches still free, roomy first, a tighter fit on a crowded map
  for (const room of [90, 55]) {
    const spans = nodeSpans(solid, taken, others, bridge, room);
    let u = rng.r(0, spans.reduce((m, [a, b]) => m + b - a, 0));
    for (const [a, b] of spans) { if (u <= b - a) return { x: Math.round(a + u) }; u -= b - a; }
  }
  if (free.length) return ledge();
  for (let tries = 0; tries < 60; tries++) {
    const x = Math.round(rng.r(170, 800));
    if (bridge && x > 280 && x < 720) continue;
    if (tries < 50 && solid.some(([a, b]) => x > a - 26 && x < b + 26)) continue;
    const room = tries < 40 ? 90 : 55;
    if (taken.every((t) => Math.abs(t - x) >= room) && others.every((o) => o.y || Math.abs(o.x - x) >= room)) return { x };
  }
  return null;
}
// The stretches of the ground strip (170..800) where a node may stand: off the bridge, clear of bulky
// decoration, and `room` or more from townsfolk, objects and the other nodes on the ground.
function nodeSpans(solid, taken, others, bridge, room) {
  let spans = [[170, 800]];
  const cut = (a, b) => {
    const out = [];
    for (const [x1, x2] of spans) {
      if (b <= x1 || a >= x2) { out.push([x1, x2]); continue; }
      if (a > x1) out.push([x1, a]);
      if (b < x2) out.push([b, x2]);
    }
    spans = out;
  };
  if (bridge) cut(280, 720);
  for (const [a, b] of solid) cut(a - 26, b + 26);
  for (const t of taken) cut(t - room + 1, t + room - 1);
  for (const o of others) if (!o.y) cut(o.x - room + 1, o.x + room - 1);
  return spans;
}

// At most three to a map: a herb and two veins outdoors, three veins underground. `ss` (the screen's state)
// remembers where each one stands, since a node moves to a new spot every time it grows back.
function screenNodes(sc, ss) {
  if (sc.safe || sc.zone === 'citadel' || sc.noNodes) return [];
  const tier = screenTier(sc), out = [], at = ss ? ss.nodeAt || (ss.nodeAt = {}) : {};
  (sc.cave ? ['ore', 'ore', 'ore'] : ['herb', 'ore', 'ore']).forEach((kind, i) => {
    const key = 'node' + i;
    const spot = at[key] || nodeSpot(sc, makeRng('node-' + sc.id + '-' + i), out);
    if (!spot) return;
    at[key] = spot;
    out.push(Object.assign({ t: 'node', kind, tier, key }, spot));
  });
  return out;
}

// A gathered node grows back somewhere else on the map, so every ledge gets its turn.
function regrowNode(sc, ss, o, objects) {
  const spot = nodeSpot(sc, makeRng('node-' + sc.id + '-' + o.key + '-' + Math.random()), objects.filter((x) => x.t === 'node' && x !== o));
  if (!spot) return;
  o.x = spot.x;
  if (spot.y) o.y = spot.y; else delete o.y;
  (ss.nodeAt || (ss.nodeAt = {}))[o.key] = spot;
}

function nodeProf(o) { return o.kind === 'ore' ? 'mining' : 'herbalism'; }

// Why the player cannot gather this node right now, or null.
function nodeBlock(p, o) {
  const pid = nodeProf(o), pr = PROFS[pid];
  if (!hasTool(p, pr.tool)) return `Requires a ${TOOLS[pr.tool].name} (sold by town merchants)`;
  const need = TIER_REQ[o.tier - 1], have = profSkill(p, pid) || 1;
  if (have < need) return `Requires ${pr.name} ${need} (you have ${have})`;
  return null;
}

function startNode(p, o) {
  const err = nodeBlock(p, o);
  if (err) { UI.error(err); return; }
  if (Math.abs(o.x - p.x) > 4) p.facing = o.x > p.x ? 1 : -1; // turn to the work
  p.cast = { gather: true, obj: o, el: 0, total: 1.8, name: o.kind === 'ore' ? 'Mining...' : 'Gathering...' };
  SFX.play('gather');
}

function finishNode(p, o) {
  const ss = Game.screenState[Game.screen.id];
  if (ss.gathered[o.key]) return;
  ss.gathered[o.key] = Game.t + NODE_RESPAWN;
  const pid = nodeProf(o);
  const got = [makeMat(o.kind + o.tier, randi(1, 3))];
  if (o.kind === 'ore' && Math.random() < 0.2) got.push(makeMat('gem' + o.tier, 1));
  // what it yields falls to the ground beside the node, one piece at a time, to be picked up like any loot
  const at = { x: o.x, y: o.y || GROUND, h: 40, gy: o.y || GROUND };
  for (const it of got) {
    for (let i = it.count; i > 0; i--) { const d = { item: Object.assign({}, it, { count: 1 }) }; dropAt(at, d); d.vx *= 0.3; } // a short hop: they land within reach
    ftext(at, `+${it.count} ${it.name}`, QUALITY[it.q].color, 1);
  }
  profXP(p, pid, o.tier);
  skillUp(p, pid, o.tier);
  burstParticles(o.x, GROUND - 20, MAT_COLOR[o.kind][o.tier - 1], 12);
  SFX.play('loot');
  Game.save();
}

// ----------------------------------------------------------------- crafting
function countMat(p, id) { let n = 0; for (const it of p.bags) if (it && it.kind === 'mat' && it.mid === id) n += it.count; return n; }
function takeMat(p, id, n) {
  for (let i = p.bags.length - 1; i >= 0 && n > 0; i--) {
    const it = p.bags[i];
    if (!it || it.kind !== 'mat' || it.mid !== id) continue;
    const k = Math.min(n, it.count); it.count -= k; n -= k;
    if (it.count <= 0) p.bags[i] = null;
  }
}

// Who a gear recipe can be made for (any class able to use the result).
function recipeClasses(r) {
  if (!r.make.slot) return [];
  return CLASS_ORDER.filter((c) => {
    const cls = CLASSES[c], sub = r.make.sub, slot = r.make.slot;
    if (slot === 'weapon') return cls.weapons.includes(sub);
    if (slot === 'offhand') return cls.offhand === sub;
    if (ARMOR_RANK[sub] != null) return ARMOR_RANK[sub] <= ARMOR_RANK[cls.armorType];
    return true;
  });
}

// Item level of a gear recipe at a tier: the tier's, masterwork, and the late recipes' bonus.
// The level a crafted piece asks of its wearer: the first six tiers can be worn a level sooner than found gear of the same strength.
function craftReq(r, skill, tier) { return Math.max(1, itemReq(craftItemLevel(r, skill, tier)) - (tier <= 6 ? 1 : 0)); }
function craftItemLevel(r, skill, tier) { return Math.min(LEVEL_CAP + 1, craftIlvl(skill, tier) + (r.bonusIlvl || 0)); }

// Chance for a crafted piece of gear to come out rare (and, at the top tier, epic).
function craftQualityOdds(skill, tier) {
  const over = clamp(skill - TIER_REQ[tier - 1], 0, 40);
  return { rare: 0.1 + over * 0.005, epic: tier >= 7 ? 0.06 : tier >= 5 ? 0.04 : 0 };
}

function craftBlock(p, r, tier) {
  if (!profSkill(p, r.prof)) return `Learn ${PROFS[r.prof].name} first`;
  if (!recipeKnown(p, r)) return 'A quartermaster sells this recipe';
  if (tier < recipeMinTier(r)) return `Needs ${MAT_NAMES[r.mats[0][0]][recipeMinTier(r) - 1]} or better`;
  if (profSkill(p, r.prof) < TIER_REQ[tier - 1]) return `Requires ${PROFS[r.prof].name} ${TIER_REQ[tier - 1]}`;
  if (!Game.screen || !Game.screen.safe) return 'You need a town workshop to craft';
  if (inCombat(p)) return 'You are in combat';
  for (const [id, n] of recipeMats(r, tier)) if (countMat(p, id) < n) return `Missing ${MATS[id].name} (${countMat(p, id)}/${n})`;
  return null;
}

// Make the item(s) a recipe produces at a tier, for a class (gear only).
function craftResult(p, r, tier, forCls) {
  const m = r.make;
  if (m.potion) return makePotion(m.potion + potionTier(p, tier), tier >= 5 ? 3 : 2);
  if (m.elixir) return makeElixir(m.elixir, tier, 1);
  if (m.food) return makeFood(m.food, tier, 1);
  if (m.bag) return makeBag(tailorBagSize(tier));
  if (m.gem) return makeGem(m.gem, tier, 1);
  if (m.setting) return makeSetting(1);
  if (m.bigbag) return makeBag(m.bigbag);
  const odds = craftQualityOdds(profSkill(p, r.prof), tier);
  const x = Math.random();
  const q = x < odds.epic ? 4 : x < odds.epic + odds.rare ? 3 : 2;
  const ilvl = craftItemLevel(r, profSkill(p, r.prof), tier);
  const it = genEquip({ ilvl, q, cls: forCls, slot: m.slot, sub: m.sub, base: `${CRAFT_ADJ[r.adj][tier - 1]} ${r.name}`, req: craftReq(r, profSkill(p, r.prof), tier) });
  it.crafter = p.name;
  return it;
}

function craft(p, r, tier, forCls) {
  const err = craftBlock(p, r, tier);
  if (err) { UI.error(err); return null; }
  if (!freeSlots(p)) { UI.error('Inventory is full', 'bags'); return null; }
  const mats = recipeMats(r, tier);
  for (const [id, n] of mats) takeMat(p, id, n);
  const it = craftResult(p, r, tier, forCls || p.cls);
  if (!addItem(p, it)) { UI.error('Inventory is full', 'bags'); return null; }
  UI.log(`You create: <span style="color:${QUALITY[it.q].color}">[${escapeHTML(it.name)}]</span>${it.count > 1 ? ' x' + it.count : ''}`, 'loot', true);
  if (it.q >= 3 && it.kind !== 'gem' && it.kind !== 'setting') UI.toast(`${QUALITY[it.q].name} craft: ${it.name}!`, it.q >= 4 ? 'epic' : 'rare');
  legendCraft(p, r, it);
  if (r.make.food) Chron.bump('cook');
  profXP(p, r.prof, tier);
  skillUp(p, r.prof, tier);
  spawnFx('glow', p.x, p.y, { color: '#ffd25a' });
  SFX.play('quest');
  Game.save();
  return it;
}

// ----------------------------------------------------------------- elixirs
function drinkElixir(p, i) {
  const it = p.bags[i];
  const e = ELIXIRS[it.eid];
  if (e.stat) { // a stat elixir: an hour, beside any battle elixir
    p.tonic = { eid: it.eid, tier: it.tier, name: it.name, left: e.dur };
    recalcPlayer(p);
  } else {
    removeAura(p, 'elixir');
    addAura(p, { id: 'elixir', name: it.name, dur: ELIXIR_DUR, mins: true, mods: e.mods(it.tier), icon: ['drop', '#ffd060', '#402000'] }, p);
  }
  ftext(p, e.text(it.tier), e.color || '#ffd060', 0.9);
  spawnFx('glow', p.x, p.y, { color: e.color || '#ffd060' });
  SFX.play('potion');
  it.count--;
  if (it.count <= 0) p.bags[i] = null;
  UI.dirty();
}

// ----------------------------------------------------------------- merchants
// A merchant's goods: potion ids, 'tool:pick', 'bag:6'.
function vendorItem(entry) {
  if (entry.startsWith('tool:')) { const t = TOOLS[entry.slice(5)]; return { kind: 'tool', tool: entry.slice(5), name: t.name, q: 1, price: t.price }; }
  if (entry.startsWith('bait:')) return makeBait(entry.slice(5), 1);
  if (entry.startsWith('bag:')) { const b = makeBag(+entry.slice(4)); b.buy = BAGS[b.size].price; return b; }
  const it = makePotion(entry, 1); it.buy = POTIONS[entry].price; return it;
}
function vendorPrice(entry) { const it = vendorItem(entry); return it.kind === 'tool' ? it.price : it.buy; }
