// Headless fight simulation using the real engine: a simple bot plays each class
// against same-level creatures, packs of three, every story boss and every named rare. Reports
// time-to-kill and health lost.
// Run: node tools/fightsim.mjs  (add --check to fail on unwinnable fights, and on a held caster tree
// whose full mana bar at level 30 runs dry in under 20 s)
// Each talent tree is armed and played as tools/spec.mjs says (the bot of tools/autoplay.mjs does the same).
// TALENTS=none|0|1|2 picks the tree (default: each class's main one). SEED=n makes every table
// repeatable: each fight draws its own stream from the seed (tools/load.mjs). PACK=n fights n
// same-level creatures at once in TRACE, DPS, MANA and PETS. POTIONS=n sets the potions carried
// (3; the rares are met with none). ONLY=normal,pack,boss,rare,mana runs just those tables.
// RIFT=tier,profile[,class] runs the Rift for every tree, RIFT=scan,profile[,class] finds the highest
// tier each tree clears (see the end). TUNE='RANK.boss.hp = 4' tries a number (tools/load.mjs).
import { loadGame, seededMath, lexical } from './load.mjs';
import { treeOf, specOf, NEAR, holdFirst } from './spec.mjs';

// the Rift benchmark is always seeded, so its tiers compare from one run to the next
const SEED = process.env.SEED || (process.env.RIFT ? 'rift' : '');
const G = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js'], { seed: SEED });
G.Input = { left: false, right: false, jumpPressed: false };
G.Store.get = (k, f) => f; G.Store.set = () => true;
const { Game, CLASSES, CLASS_ORDER, newCharacter, makePlayer, genEquip, makeMob, EQUIP_SLOTS, useAbility, startAttack, recalcPlayer, summonPet, abilityCost, inMelee } = G;

const dt = 1 / 30;
// TALENTS=none for no talents, 0/1/2 for a tree, default: each class's main tree
const TAL = process.env.TALENTS || 'main';
const PACK = Math.max(1, +(process.env.PACK || 1));
// POTIONS=n: the healing potions a hero carries into a fight (default 3; the rares table carries none)
const POTIONS = process.env.POTIONS != null ? +process.env.POTIONS : 3;
// how the tree in the current fight is played (tools/spec.mjs): set by every setup
let spec = {};
// With a seed, the n-th fight of a kind draws from its own stream, so one table never depends on another.
const drawn = new Map();
function reseed(key) {
  if (!SEED) return;
  const n = drawn.get(key) || 0;
  drawn.set(key, n + 1);
  G.Math.random = seededMath(`${SEED}:${key}:${n}`).random;
}

// Dresses a hero: every slot from piece(slot, key, sub, q) (genEquip), then the off hand by the
// class's rules, then the tree's own hands unless WEAPON or OFF picks them. plainQ: the quality of a
// plain second weapon. WEAPON=greatsword OFF=none|shield|<one-hander> compare ways of arming a class.
function dress(p, piece, plainQ) {
  const c = CLASSES[p.cls];
  for (const at of EQUIP_SLOTS) {
    const slot = at === 'ring2' ? 'ring' : at;
    if (slot === 'offhand' && !c.offhand) continue;
    p.equip[at] = piece(slot, at, slot === 'weapon' ? process.env.WEAPON : undefined);
  }
  if (G.isTwoHand(p.equip.weapon) || process.env.OFF === 'none') p.equip.offhand = null;
  else if (process.env.OFF && process.env.OFF !== c.offhand) p.equip.offhand = piece('weapon', 'off', process.env.OFF, Math.max(2, plainQ));
  // a class with no shield or orb that can wield two weapons holds a plain second one
  if (!c.offhand && c.dualOff && !G.isTwoHand(p.equip.weapon)) p.equip.offhand = piece('weapon', 'off', c.dualOff[0], plainQ);
  if (!spec.hands || process.env.WEAPON || process.env.OFF) return;
  // the tree's hands: its class's two-hander (no off hand), or a one-hander with two weapons or a shield
  const twoH = c.weapons.find((w) => G.TWO_HAND[w]) || 'staff', oneH = c.weapons.find((w) => !G.isTwoHand({ slot: 'weapon', sub: w }));
  if (spec.hands === '2h') {
    if (p.equip.weapon.sub !== twoH) p.equip.weapon = piece('weapon', 'weapon', twoH);
    p.equip.offhand = null;
    return;
  }
  if (G.isTwoHand(p.equip.weapon)) p.equip.weapon = piece('weapon', 'weapon', oneH);
  if (spec.hands === 'dual' && c.dualOff) p.equip.offhand = piece('weapon', 'off', c.dualOff[0], plainQ);
  if (spec.hands === 'shield' && c.offhand === 'shield' && !(p.equip.offhand && p.equip.offhand.sub === 'shield')) p.equip.offhand = piece('offhand', 'offhand', 'shield');
}
function topUp(p) { recalcPlayer(p); p.hp = p.st.maxHp; p.res = p.resType === 'rage' ? 0 : p.st.maxRes; }

function gearUp(p, L) {
  const ilvl = Math.max(1, L - 1);
  // realistic mix: about half the slots green, the rest white
  dress(p, (slot, key, sub, q) => genEquip({ ilvl, q: q != null ? q : L > 2 && ['weapon', 'chest', 'legs', 'head', 'ring'].includes(slot) ? 2 : 1, cls: p.cls, slot, sub, rng: G.makeRng(p.cls + key + L) }), 1);
  topUp(p);
}

// A fresh hero of this class at level L, fully trained and talented in its tree, in an empty world.
function makeHero(cls, L, tree) {
  const ch = newCharacter('Bot', cls === 'mage' || cls === 'warlock' ? 'gnome' : 'human', cls, '#fff', '#000');
  ch.level = L; delete ch.ranks; delete ch.slots; // fully trained for its level (the save migration's rule)
  Game.mode = 'play'; Game.t = 0; Game.units = []; Game.objects = []; Game.projectiles = []; Game.ground = []; Game.waves = []; Game.hazards = []; Game.timers = []; Game.drops = []; Game.fx = []; Game.particles = []; Game.texts = [];
  // and what a fight leaves behind, so no fight depends on the one before: the clocks Game.start resets,
  // and the Chronicle (its bestiary's kills add damage against a kind: every hero here is a new player's)
  Object.assign(Game, { freeze: 0, frozenUnit: null, stopT: -9, slowT: 0, shake: 0, kick: 0, saveT: 0, playT: 0, _respT: 0, lootLine: null, critter: null, stingT: -9, stingQ: 0 });
  G.Chron.data = null; G.Chron.checkT = 2.5; G.Chron.dirty = true;
  spec = specOf(cls, tree);
  const p = makePlayer(ch); Game.player = p;
  if (tree >= 0) G.autoTalents(p, tree);
  return p;
}
function setup(cls, L, mobId, mobL, pack = PACK, tree = treeOf(G, cls, TAL)) {
  reseed(`${cls}:${tree}:${L}:${mobId}:${mobL}:${pack}`);
  Game.screen = { id: 'sim', zone: 'greywood' }; Game.screenState = { sim: { dead: {}, gathered: {} } }; Game.rift = null;
  const p = makeHero(cls, L, tree);
  gearUp(p, L);
  p.x = 200;
  if ((cls === 'hunter' || cls === 'warlock') && L >= 3) summonPet(p, cls === 'hunter' ? 'wolf' : 'skeleton');
  const m = makeMob(mobId, mobL, 560, null);
  Game.units.push(m);
  // a pack: more of the same creature beside the first
  for (let i = 1; i < pack; i++) Game.units.push(makeMob(mobId, mobL, 560 + 40 * i, null));
  return { p, m };
}

// A charge about to land with the hero in its lane: the moment to jump.
function inLane(u, p) {
  const c = u.cast;
  return !!c && c.kind === 'charge' && c.total - c.el < 0.35 && p.x >= Math.min(c.x0, c.x1) - 30 && p.x <= Math.max(c.x0, c.x1) + 30;
}

// A boss's signature moves, met as a player meets them: jump a shockwave about to arrive, run in under
// an eye, go round behind a sweep, step out of a ring about to burst. True when it is moving.
function sigDodge(p) {
  const go = (dir) => { if (dir < 0) G.Input.left = true; else G.Input.right = true; return true; };
  for (const w of Game.waves || []) if (!p.air && Math.abs(w.x - p.x) < 60 && (p.x - w.x) * w.dir > -4 && G.levelWith(p, w.y)) G.Input.jumpPressed = true;
  for (const u of Game.units) {
    if (u.kind !== 'mob' || !u.alive) continue;
    if (u.cast && u.cast.kind === 'eye' && Math.abs(u.x - p.x) > 80) return go(u.x - p.x);
    if (u.tele && u.tele.shape === 'rect' && (p.x - u.tele.x) * u.tele.dir > -36) return go(-u.tele.dir);
  }
  for (const h of Game.hazards || []) if (h.burst && h.t < h.arm && Math.abs(p.x - h.x) < h.r + 10) {
    const d = p.x < h.x ? -1 : 1;
    return go(p.x + d * 80 < 30 || p.x + d * 80 > G.VW - 30 ? -d : d);
  }
  return false;
}

function botTurn(p, m) {
  p.target = m;
  // dodge like a player: jump telegraphed slams and charges, step out of novas (bashes are taken)
  G.Input.left = G.Input.right = false;
  if (sigDodge(p)) return;
  for (const u of Game.units) {
    if (u.kind !== 'mob' || !u.alive) continue;
    if (u.tele && !u.tele.shape && u.tele.t < 0.4 && !p.air) G.Input.jumpPressed = true; // (G.GROUND is not exposed by loadGame: it shares a const line)
    if (inLane(u, p) && !p.air) G.Input.jumpPressed = true;
    if (u.cast && u.cast.kind === 'nova' && Math.abs(u.x - p.x) < u.cast.ab.r + 20) { if (u.x > p.x) G.Input.left = true; else G.Input.right = true; return; }
  }
  // casters kite a rooted or slowed enemy: step back before casting again (a tree's own style says
  // who is a caster; a class without one goes by its kind)
  const kiter = (spec.style ? spec.style === 'caster' : ['mage', 'priest', 'warlock', 'hunter', 'druid', 'shaman'].includes(p.cls)) && p.form !== 'bear';
  if (kiter && !p.cast && inMelee(p, m) && (G.hasFlag(m, 'root') || G.hasFlag(m, 'fear') || G.aMod(m, 'speed') < 0.8)) {
    if (m.x > p.x && p.x > 40) { G.Input.left = true; return; }
    if (m.x <= p.x && p.x < G.VW - 40) { G.Input.right = true; return; }
  }
  // close the distance: melee to melee range, casters to spell range
  const auto = G.autoAttackInfo(p);
  const want = auto.ranged ? auto.range * 0.8 : 0;
  if (!p.cast && (auto.ranged ? Math.abs(m.x - p.x) > want : !inMelee(p, m))) { if (m.x > p.x) G.Input.right = true; else G.Input.left = true; }
  if (!p.autoAttack) startAttack(p);
  // ranged classes back off a little while the creature approaches
  // druids tank bosses in bear shape once they have it
  // (the Elderbark tree always, a druid without talents against the strong, the caster trees never)
  if (p.cls === 'druid' && p.level >= 8 && (spec.style === 'bear' || (!spec.style && m.rank !== 'normal')) && !p.form && inMelee(p, m) && !p.cast && p.res >= G.playerCost(p, G.ABIL.d_bear)) { useAbility(p, G.ABIL.d_bear); return; }
  if (p.form === 'bear') { if (p.hp / p.st.maxHp < 0.3 && p.potionCd <= 0) G.usePotion(p, 'hp'); return; }
  // (a talent's ability only once learned; a pack at hand is frozen or stunned first: spec.mjs holdFirst)
  const abil = holdFirst(G, p, CLASSES[p.cls].abilities.filter((a) => a.lvl <= p.level && G.knowsAbility(p, a)).slice().reverse());
  for (const a of abil) {
    if ((p.cds[a.id] || 0) > 0 || p.cast) continue;
    const inst = a.cast ? G.instantAura(p, a) : null; // an instant cast does not stop the bot's step
    if ((G.Input.left || G.Input.right) && a.cast && !inst) continue;
    // a melee tree keeps swinging: no cast with the foe at hand once it knows an instant strike
    if (spec.style === 'melee' && a.cast && !inst && inMelee(p, m) && !['p_heal', 'pr_mend', 's_heal'].includes(a.id) && abil.some((b) => !b.cast && b.range === 'melee')) continue;
    if ((inst && inst.free ? 0 : G.playerCost(p, a)) > p.res) continue;
    if (['h_wolf', 'wl_imp'].includes(a.id) && p.pet && p.pet.alive) continue;
    if (a.id === 'r_shroud' && !(G.tal(p, 'ambush') && Game.t >= (p.vanishReady || 0) && m.hp / m.st.maxHp > 0.3)) continue;
    if (a.id === 'm_blink' || a.id === 'd_bear') continue;
    if (NEAR.includes(a.id) && !inMelee(p, m)) continue; // around the hero: only with a foe at hand
    if (['p_heal', 'pr_mend', 's_heal'].includes(a.id) && p.hp / p.st.maxHp > 0.45) continue;
    if (a.id === 'd_bloom' && (p.hp / p.st.maxHp > 0.7 || p.auras.some((x) => x.id === 'bloom'))) continue;
    if (a.id === 'pr_ward' && p.auras.some((x) => x.id === 'pw_ward')) continue;
    if (a.id === 's_static' && p.auras.some((x) => x.id === 'static')) continue;
    if (['w_rend', 'h_venom', 'pr_blight', 'wl_curse', 'd_moon'].includes(a.id) && m.auras.some((x) => x.src === p && ['rend', 'venom', 'blight', 'wither', 'moonbeam'].includes(x.id))) continue;
    if (a.id === 'w_finish' && m.hp / m.st.maxHp > (G.tal(p, 'exec') ? 0.35 : 0.25)) continue;
    if (a.id === 'r_gut' && p.cp < 3) continue;
    if (['w_iron', 'p_ward', 'r_blur'].includes(a.id) && p.hp / p.st.maxHp > 0.4) continue;
    if (a.id === 'w_charge' && Math.abs(p.x - m.x) < 80) continue;
    const before = p.res, gcd = p.gcd;
    useAbility(p, a);
    if (p.cast || p.res !== before || p.cds[a.id] > 0 || p.gcd > gcd) break; // a free instant spends only the global cooldown
  }
  // drink a potion when low
  if (p.hp / p.st.maxHp < 0.3 && p.potionCd <= 0) G.usePotion(p, 'hp');
}

const mobsLeft = () => Game.units.some((u) => u.kind === 'mob' && u.alive);
// Whom the bot fights: its foe while it stands, then the nearest of those after it (any, if none is).
function targetOf(p, m) {
  if (m && m.alive) return m;
  if (p.target && p.target.alive && p.target.kind === 'mob') return p.target;
  let best = null, bd = 1e9;
  for (const u of Game.units) {
    if (u.kind !== 'mob' || !u.alive) continue;
    const d = Math.abs(u.x - p.x) + (u.state === 'chase' ? 0 : 1e4);
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}
// o.pots: healing potions in the bags (3 unless POTIONS=n says otherwise). A rare comes with its own
// affix, as maybeRare (js/core/legend.js) sends it out.
function fight(cls, L, mobId, mobL, maxT = 180, pack = PACK, o = {}) {
  const { p, m } = setup(cls, L, mobId, mobL, pack);
  const pots = o.pots != null ? o.pots : POTIONS;
  if (pots) p.bags[0] = G.makePotion(L >= 25 ? 'hp5' : L >= 19 ? 'hp4' : L >= 13 ? 'hp3' : L >= 7 ? 'hp2' : 'hp1', pots);
  const rare = G.MOBS[mobId].rare && G.RARES[G.MOBS[mobId].rare];
  if (rare && rare.affix) for (const u of Game.units) if (u.kind === 'mob') G.giveAffixes(u, [rare.affix]);
  for (const u of Game.units) if (u.kind === 'mob') G.aggroMob(u, p);
  let t = 0, lastLog = -9;
  const trace = process.env.TRACE;
  if (trace) { G.UI = new Proxy({}, { get: (o, k) => (k === 'blocking' ? () => false : (...a) => { if (['error', 'yell', 'emote', 'log', 'toast'].includes(k)) console.log(`  [${t.toFixed(1)}] ${k}: ${a[0]}`); }) }); console.log(`${cls} L${L} ${p.equip.weapon ? p.equip.weapon.sub : 'fists'}${p.equip.offhand ? ' + ' + (p.equip.offhand.sub || p.equip.offhand.slot) : ''} hp ${p.st.maxHp} armor ${p.st.armor} res ${p.st.maxRes} | ${m.name} hp ${m.st.maxHp} hit ${m.st.hitMin}-${m.st.hitMax}`); }
  while (t < maxT && p.alive && mobsLeft()) {
    botTurn(p, targetOf(p, m));
    Game.update(dt);
    t += dt;
    if (trace && t - lastLog > 2) { lastLog = t; console.log(`${t.toFixed(1)}s p ${Math.round(p.hp)} res ${Math.round(p.res)} x ${Math.round(p.x)}${p.pet ? ' pet ' + (p.pet.alive ? Math.round(p.pet.hp) : 'dead') : ''} | ` + Game.units.filter((u) => u.alive && u.kind === 'mob').map((u) => `${u.name} ${Math.round(u.hp)} x${Math.round(u.x)}`).join(', ')); }
  }
  return { win: p.alive && !mobsLeft(), t, hpLeft: p.alive ? p.hp / p.st.maxHp : 0 };
}

// Training dummies: the creatures of a setup (one, or PACK of them) that neither die nor hit back.
function dummies(p) {
  const foes = Game.units.filter((u) => u.kind === 'mob');
  for (const u of foes) { u.st.maxHp = u.hp = 1e9; u.st.hitMin = 1; u.st.hitMax = 2; G.aggroMob(u, p); }
  return foes;
}
const taken = (foes) => foes.reduce((a, u) => a + 1e9 - u.hp, 0);
// DPS=class,level: damage per second on a creature that does not die or hit back, over six 90-second fights
if (process.env.DPS) {
  const [c, l] = process.env.DPS.split(',');
  let sum = 0;
  for (let i = 0; i < 6; i++) {
    const { p, m } = setup(c, +l, 'meadow_boar', +l);
    const foes = dummies(p);
    for (let t = 0; t < 90; t += dt) { botTurn(p, m); Game.update(dt); }
    sum += taken(foes) / 90;
  }
  console.log(c, l, process.env.WEAPON || 'default', process.env.OFF || 'default', 'dps', (sum / 6).toFixed(1));
  process.exit(0);
}
// TRACE=class,creature,level[,creature level] follows one fight
if (process.env.TRACE) { const [c, b, l, ml] = process.env.TRACE.split(','); console.log(fight(c, +l, b, +(ml || l), 300)); process.exit(0); }
const rows = [];
const fails = [];
const normalMob = { 1: 'young_wolf', 5: 'timber_wolf', 10: 'mireling', 15: 'blackscale', 20: 'obsidian_knight', 25: 'star_stag', 30: 'eclipse_knight' };
const bosses = [['gnawbone', 6], ['sizzrak', 6], ['morvane', 10], ['bramm', 14], ['hydrax', 18], ['ignaroth', 22], ['vexa', 24], ['tyrannox', 24], ['malgrath', 25], ['zephyra', 28], ['vhalor', 30]];
// How long a full mana bar lasts in an endless fight (until it is under 15%), the damage dealt before
// it runs dry and over `span` seconds, the average of six fights. A short span stops at the last dry.
function manaBar(c, L, tree = treeOf(G, c, TAL), span = 240) {
  let dry = 0, dealt = 0, dps = 0; const N = 6;
  for (let i = 0; i < N; i++) {
    const { p, m } = setup(c, L, 'meadow_boar', L, PACK, tree);
    const foes = dummies(p);
    let t = 0, at = 0;
    for (; t < span && !(at && span < 240); t += dt) { botTurn(p, m); Game.update(dt); if (!at && p.res / p.st.maxRes < 0.15) { at = t; dealt += taken(foes); } }
    if (!at) { at = t; dealt += taken(foes); }
    dry += at; dps += taken(foes) / t;
  }
  return { dry: dry / N, dealt: dealt / N, dps: dps / N };
}
// MANA=class,level: how long a full mana bar lasts in an endless fight, and the damage dealt before it runs dry
if (process.env.MANA) {
  const [c, l] = process.env.MANA.split(',');
  const r = manaBar(c, +l);
  console.log(`${c} ${l} tree ${TAL}: mana lasts ${r.dry.toFixed(0)}s, ${Math.round(r.dealt)} damage on one bar, ${r.dps.toFixed(1)} dps over four minutes`);
  process.exit(0);
}
// PETS=class,level: who deals and who takes the damage in twelve fights with a same-level creature
if (process.env.PETS) {
  const [c, l] = process.env.PETS.split(','), L = +l;
  const mob = normalMob[[30, 25, 20, 15, 10, 5, 1].find((k) => k <= L)];
  const tot = { pet: 0, me: 0, onPet: 0, onMe: 0 };
  const _deal = G.dealDamage;
  G.dealDamage = function (src, tgt, amt, school, o) {
    const d = _deal(src, tgt, amt, school, o) || 0;
    if (src && tgt && tgt.kind === 'mob') tot[src.kind === 'pet' ? 'pet' : 'me'] += d;
    if (src && src.kind === 'mob' && tgt) { if (tgt.kind === 'pet') tot.onPet += d; else if (tgt.kind === 'player') tot.onMe += d; }
    return d;
  };
  let tt = 0, hp = 0, wins = 0; const N = 12;
  for (let i = 0; i < N; i++) { const f = fight(c, L, mob, L); tt += f.t; hp += f.hpLeft; wins += f.win; }
  const pct = (a, b) => Math.round((a / Math.max(1, a + b)) * 100) + '%';
  console.log(`${c} ${L} tree ${TAL} vs ${mob}: ${(tt / N).toFixed(1)}s, health left ${Math.round((hp / N) * 100)}%, wins ${wins}/${N}, pet deals ${pct(tot.pet, tot.me)}, pet takes ${pct(tot.onPet, tot.onMe)} of the hits (${Math.round(tot.onMe / N)} on the owner per fight)`);
  process.exit(0);
}
// ------------------------------------------------------------ the Rift
// RIFT=tier,profile[,class] runs the Rift at that tier for every tree (TALENTS=0|1|2 for one), five
// runs each through the same five room draws; RIFT=scan,profile[,class] finds by bisection the highest
// tier of 1-20 each tree clears. A run mirrors riftStart (js/core/legend.js): three rooms, each an echo
// of a different land (three of one of its creatures, two of another, the middle one of the three a
// champion from tier 3), then the echo of a boss; the pulls are fought back to back with health and
// resource carried over, the hero walking on to the next room. No modifiers (they change with the day).
// The profile is the hero's gear, 3 of the strongest healing potions in its bags:
//   epic  an item level 31 epic in every slot (what the Rift's caches give)
//   set   the class set, the tree's relic, item level 32 epics elsewhere
//   max   set, with Legend ranks 15/15/15/5 and every piece empowered to rank 10
// A tier is cleared when most of the runs (three of five) end without a death inside RIFT.par. A hero
// low on health or mana rests between rooms, on the clock. RIFT_TRACE=1 follows every run. The targets
// are where the median tree should land, and the widest spread from the best tree to the worst.
const RIFT_RUNS = 5, RIFT_SPREAD = 3;
const RIFT_TARGET = { epic: [7, 8], set: [12, 13], max: [20, 20] };
const ZONE_CREATURES = lexical(G, 'ZONE_CREATURES'), ZONE_BOSSES = lexical(G, 'ZONE_BOSSES');
function gearRift(p, profile, tree) {
  const cls = p.cls, set = profile !== 'epic';
  dress(p, (slot, key, sub, q) => genEquip({ ilvl: set ? 32 : 31, q: 4, cls, slot, sub, rng: G.makeRng(cls + key + 'epic') }), 4);
  if (set) {
    for (const s of G.SET_SLOTS) p.equip[s] = G.makeSetPiece(cls, s);
    const relic = G.makeRelic(cls + (tree >= 0 ? tree : G.TALENT_MAIN[cls]));
    p.equip[relic.slot] = relic; // its neck or ring
  }
  if (profile === 'max') {
    p.ch.legend = { might: 15, vigor: 15, precision: 15, fortune: 5 };
    for (const at of EQUIP_SLOTS) if (p.equip[at]) G.empowerItem(p.equip[at], G.EMPOWER.max);
  }
  topUp(p);
}
// The i-th room draw: the same for every tree, so trees are measured on the same Rift.
function riftRooms(i) {
  const rng = G.makeRng('rift-rooms-' + i), rooms = [];
  for (const z of rng.shuffle(G.REP_ZONES.slice()).slice(0, G.RIFT.rooms)) {
    const pool = ZONE_CREATURES[z].slice(), a = pool.splice(rng.i(0, pool.length - 1), 1)[0], b = pool.length ? rng.pick(pool) : a;
    rooms.push([[a, [330, 560, 790]], [b, [450, 680]]]);
  }
  rooms.push([[rng.pick(Object.values(ZONE_BOSSES).flat()), [700]]]);
  return rooms;
}
function riftRun(cls, tree, tier, profile, i) {
  reseed(`rift:${cls}:${tree}:${tier}:${profile}:${i}`);
  Game.screen = { id: 'sim', zone: 'rift', rift: 1 }; Game.screenState = { sim: { dead: {}, gathered: {} } };
  Game.rift = { tier, mods: [], zones: [], t0: 0, won: false, looted: false };
  const p = makeHero(cls, G.RIFT.lvl, tree);
  gearRift(p, profile, tree);
  p.bags[0] = G.makePotion('hp5', 3);
  if (cls === 'hunter' || cls === 'warlock') summonPet(p, cls === 'hunter' ? 'wolf' : 'skeleton');
  const rooms = riftRooms(i), maxT = G.RIFT.par * 3, trace = process.env.RIFT_TRACE;
  let t = 0, lastLog = -9, rest = 0;
  if (trace) console.log(`${cls} ${tree >= 0 ? G.TALENTS[cls][tree].name : ''} tier ${tier} run ${i}: hp ${p.st.maxHp} armor ${p.st.armor} res ${p.st.maxRes} | rooms ${rooms.map((g) => g.map(([id]) => id).join('+')).join(', ')}`);
  for (let r = 0; r < rooms.length; r++) {
    // a new room: the hero steps in at its left edge, the pet beside it, the creatures at their places
    Game.units = Game.units.filter((u) => u.kind === 'pet' && u.alive);
    Game.projectiles = []; Game.hazards = []; Game.waves = []; Game.ground = []; Game.drops = [];
    p.x = 90; if (p.pet && p.pet.alive) p.pet.x = 60;
    rooms[r].forEach(([id, xs], g) => xs.forEach((x, k) => Game.units.push(G.dressMob(G.placeOnSpawn(makeMob(id, G.RIFT.lvl, x, g + ':' + k), { plat: null }), Game.screen))));
    while (t < maxT && p.alive && mobsLeft()) {
      botTurn(p, targetOf(p, null)); Game.update(dt); t += dt;
      if (trace && t - lastLog > 3) { lastLog = t; console.log(`  ${t.toFixed(0)}s room ${r + 1} p ${Math.round(p.hp)} res ${Math.round(p.res)} x ${Math.round(p.x)}${p.pet ? ' pet ' + Math.round(p.pet.hp) : ''} | ` + Game.units.filter((u) => u.alive && u.kind === 'mob').map((u) => `${u.name}${u.champion ? '*' : ''} ${Math.round(u.hp)} x${Math.round(u.x)} ${u.state}`).join(', ')); }
    }
    if (trace) console.log(`  ${t.toFixed(0)}s room ${r + 1} ${!p.alive ? 'died' : mobsLeft() ? 'out of time' : 'cleared'} (rested ${rest.toFixed(0)}s so far)`);
    if (!p.alive || mobsLeft()) return { clear: false, died: !p.alive, t, rest };
    if (r === rooms.length - 1) break;
    // a cleared room is safe: a hero low on health or mana gets its breath back, on the clock, as the
    // road's bot does (tools/autoplay.mjs), then walks on to the next
    const hpF = () => p.hp / p.st.maxHp, mpF = () => (p.resType === 'mana' ? p.res / p.st.maxRes : 1);
    G.Input.left = G.Input.right = false;
    const [mLo, mHi] = CLASSES[p.cls].swingMana || p.cls === 'hunter' ? [0.3, 0.7] : [0.45, 0.85]; // a Dawnknight's blows win mana back, a hunter's bow shoots on without it
    if (hpF() < 0.6 || mpF() < mLo) while (t < maxT && (hpF() < 0.92 || mpF() < mHi)) { Game.update(dt); t += dt; rest += dt; }
    while (t < maxT && p.x < G.VW - 60) { G.Input.right = true; Game.update(dt); t += dt; }
    G.Input.right = false;
  }
  return { clear: true, died: false, t, rest };
}
// A tier's runs for one tree: cleared when most of them end alive inside par.
function riftTier(cls, tree, tier, profile) {
  const runs = [];
  for (let i = 0; i < RIFT_RUNS; i++) runs.push(riftRun(cls, tree, tier, profile, i));
  const ok = runs.filter((r) => r.clear && r.t <= G.RIFT.par).length;
  const times = runs.filter((r) => r.clear).map((r) => r.t).sort((a, b) => a - b);
  const rests = runs.map((r) => r.rest).sort((a, b) => a - b);
  return { runs, cleared: ok * 2 > RIFT_RUNS, deaths: runs.filter((r) => r.died).length, median: times.length ? times[Math.floor((times.length - 1) / 2)] : null, rest: rests[Math.floor((rests.length - 1) / 2)] };
}
// what stopped a tree at the tier above its best: deaths, or clears too slow for par
function riftWhy(r) {
  if (!r) return '-';
  const slow = r.runs.filter((x) => x.clear && x.t > G.RIFT.par).length, out = r.runs.filter((x) => !x.clear && !x.died).length;
  return [r.deaths && `${r.deaths} died`, slow && `${slow} over par`, out && `${out} out of time`].filter(Boolean).join(', ') || 'cleared';
}
const fmtClock = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
function riftMode(arg) {
  const [what, profile = 'epic', only] = arg.split(',');
  if (!RIFT_TARGET[profile]) { console.log(`RIFT profile is epic, set or max (not ${profile})`); process.exit(1); }
  const trees = TAL === 'main' ? [0, 1, 2] : TAL === 'none' ? [-1] : [+TAL];
  const classes = only ? [only] : CLASS_ORDER;
  const rows = [], best = [];
  for (const cls of classes) for (const tree of trees) {
    const name = tree >= 0 ? G.TALENTS[cls][tree].name : 'no talents';
    if (what === 'scan') {
      // bisection: the tiers below a clear are taken as cleared, those above a failure as failed
      let lo = 0, hi = G.RIFT.maxTier + 1;
      const seen = {};
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if ((seen[mid] = riftTier(cls, tree, mid, profile)).cleared) lo = mid; else hi = mid; }
      const at = seen[lo];
      rows.push({ class: cls, tree: name, tier: lo, time: at && at.median != null ? fmtClock(at.median) : '-', resting: at ? fmtClock(at.rest) : '-', 'next tier': lo < G.RIFT.maxTier ? riftWhy(seen[lo + 1]) : '-' });
      best.push(lo);
    } else {
      const tier = +what, r = riftTier(cls, tree, tier, profile);
      rows.push({ class: cls, tree: name, cleared: r.cleared ? 'yes' : 'no', time: r.median != null ? fmtClock(r.median) : '-', resting: fmtClock(r.rest), deaths: `${r.deaths}/${RIFT_RUNS}`, runs: r.runs.map((x) => (x.clear ? fmtClock(x.t) : x.died ? 'died' : 'out of time')).join(' ') });
    }
  }
  const par = fmtClock(G.RIFT.par);
  if (what === 'scan') {
    console.log(`Rift: the highest tier each tree clears (${RIFT_RUNS} room draws, most of them alive inside par ${par}), ${profile} gear`);
    console.table(rows);
    const s = best.slice().sort((a, b) => a - b), med = s[Math.floor((s.length - 1) / 2)], spread = s[s.length - 1] - s[0], [lo, hi] = RIFT_TARGET[profile];
    console.log(`median tree tier ${med} (target ${lo === hi ? lo : lo + '-' + hi}${med < lo ? ', below' : med > hi ? ', above' : ', on target'}); best to worst ${spread} tiers (target ${RIFT_SPREAD} or less${spread > RIFT_SPREAD ? ', too wide' : ''})`);
  } else {
    console.log(`Rift tier ${what}, ${profile} gear: ${RIFT_RUNS} runs per tree, cleared when most end alive inside par ${par} (time: the median clear)`);
    console.table(rows);
  }
  process.exit(0);
}
if (process.env.RIFT) riftMode(process.env.RIFT);
// ONLY=normal,pack,boss,rare,mana runs just those tables (default: all of them)
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const runs = (k) => !ONLY || ONLY.includes(k);
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
if (runs('normal')) {
  for (const cls of CLASS_ORDER) {
    const r = { class: cls };
    for (const L of [1, 5, 10, 15, 20, 25, 30]) {
      let wins = 0, tt = 0, hp = 0; const N = 6;
      for (let i = 0; i < N; i++) { const f = fight(cls, L, normalMob[L], L, 180, 1); wins += f.win; tt += f.t; hp += f.hpLeft; }
      r['L' + L] = `${(tt / N).toFixed(0)}s ${Math.round((hp / N) * 100)}%` + (wins < N ? ` (${wins}/${N})` : '');
      if (wins < N - 1) fails.push(`${cls} L${L} normal ${wins}/${N}`);
    }
    rows.push(r);
  }
  console.log('Same-level normal creature: average fight time, health left (wins if not all)');
  console.table(rows);
}

// Packs are where deaths gather on the road: three of the same creature at once, without potions'
// help being enough to carry a tree that cannot handle them. A tree that wins fewer than 5 of 6 is
// listed; PACK_GATE makes the list fail --check once every such result has been traced (TRACE with
// PACK=3) and fixed, as the 1v1 and boss tables already do. Traced so far: Marrow Splinters missed a
// creature on its target's very spot, the bots never froze a pack with Ice Ring, and a pet never
// pulled a second foe off its owner (all fixed). Still listed at SEED=1: the Shadow rogue at L5 (no
// blow that reaches more than one foe before Blade Gyre at 12, and its first points buy Slip Away)
// and the Deathcaller at L5 (its splinters hold every wolf on itself, away from the skeleton).
const PACK_GATE = false;
const packFails = [], prow = [];
if (runs('pack')) {
  for (const cls of CLASS_ORDER) {
    const r = { class: cls };
    for (const L of [5, 10, 15, 20, 25, 30]) {
      let wins = 0, tt = 0, hp = 0; const N = 6;
      for (let i = 0; i < N; i++) { const f = fight(cls, L, normalMob[L], L, 180, 3); wins += f.win; tt += f.t; hp += f.hpLeft; }
      r['L' + L] = `${(tt / N).toFixed(0)}s ${Math.round((hp / N) * 100)}%` + (wins < N ? ` (${wins}/${N})` : '');
      if (wins < N - 1) packFails.push(`${cls} L${L} pack of 3 ${normalMob[L]}: ${wins}/${N}`);
    }
    prow.push(r);
  }
  console.log('\nPack of 3 same-level creatures: average fight time, health left (wins if not all)');
  console.table(prow);
}

// A story boss is meant to be a fight of BOSS_TIME seconds for the median tree: long enough for its
// phases and signature moves to be met more than once. Times are reported against it, not failed.
// Every tree is held to a fair chance against every boss: with the 3 potions a hero carries it wins
// at least BOSS_FLOOR of 5 (fewer fails --check; 3 of 5 is listed), and with none it wins at least
// once (a boss a tree never beats without a potion fails --check; under 4 of 5 is listed). Pooled
// over SEED 1-3 every tree wins every boss at least 4 of 5 times with 3 potions.
const BOSS_TIME = [35, 60], BOSS_FLOOR = 3;
const bossMed = [], bossLow = [];
function bossTable(pots) {
  const brow = [], med = [];
  for (const cls of CLASS_ORDER) {
    const r = { class: cls }, times = [];
    for (const [b, bl] of bosses) {
      const pl = Math.min(G.LEVEL_CAP, bl + (b === 'malgrath' ? -1 : 0));
      let wins = 0, tt = 0, hp = 0; const N = 5;
      for (let i = 0; i < N; i++) { const f = fight(cls, pl, b, bl, 300, 1, { pots }); wins += f.win; tt += f.t; hp += f.hpLeft; }
      r[b] = `${wins}/${N} ${(tt / N).toFixed(0)}s ${Math.round((hp / N) * 100)}%`;
      times.push(tt / N);
      const tag = `${cls} vs ${b} with ${pots} potions`;
      if (wins === 0) fails.push(`${tag}: never wins`);
      else if (pots >= 3 && wins < BOSS_FLOOR) fails.push(`${tag}: wins ${wins}/${N}, want ${BOSS_FLOOR} or more`);
      else if (wins < N - 1) bossLow.push(`${tag}: ${wins}/${N}`);
    }
    med.push([cls, median(times)]);
    brow.push(r);
  }
  console.log(`\nBoss fights at quest level with ${pots} potions: wins, average time, health left (the bot jumps slams, charges and shockwaves, steps out of novas and rings, goes behind sweeps, runs in under eyes, takes bashes):`);
  console.table(brow);
  return med;
}
if (runs('boss')) {
  bossMed.push(...bossTable(POTIONS));
  const all = median(bossMed.map(([, t]) => t)), [lo, hi] = BOSS_TIME;
  console.log(`median boss fight ${all.toFixed(0)}s (target ${lo}-${hi}s); each class's median: ` + bossMed.map(([c, t]) => `${c} ${t.toFixed(0)}s`).join(', '));
  if (POTIONS > 0) bossTable(0);
}

// The named rares, each met by a hero one level under it with no potions (as one turns up on the
// road), with its affix. A tree that wins fewer than 3 of 5 against one is listed, not failed.
const rareLow = [];
if (runs('rare')) {
  const rrow = [];
  for (const cls of CLASS_ORDER) {
    const r = { class: cls };
    for (const z in G.RARES) {
      const rr = G.RARES[z];
      let wins = 0, tt = 0, hp = 0; const N = 5;
      for (let i = 0; i < N; i++) { const f = fight(cls, rr.lvl - 1, rr.id, rr.lvl, 240, 1, { pots: 0 }); wins += f.win; tt += f.t; hp += f.hpLeft; }
      r[rr.name.replace(/^(The|Old) /, '').split(' ')[0]] = `${wins}/${N} ${(tt / N).toFixed(0)}s ${Math.round((hp / N) * 100)}%`;
      if (wins < 3) rareLow.push(`${cls} vs ${rr.name}${rr.affix ? ` (${G.AFFIXES[rr.affix].name})` : ''} at level ${rr.lvl - 1}: ${wins}/${N}`);
    }
    rrow.push(r);
  }
  console.log('\nRares at one level under, no potions: wins, average time, health left');
  console.table(rrow);
}

// A full mana bar at level 30 against a dummy, for every tree that spends mana. The caster trees that
// once ran dry in 13-14 s (Thunderhead, Starweaver, Lightbearer) are held to MANA_FLOOR seconds and fail
// --check below it; any other tree under it is listed for the retune pass.
const MANA_FLOOR = 20, MANA_HELD = { shaman: 0, druid: 0, priest: 1 };
const manaFails = [], manaLow = [];
if (runs('mana')) {
  const mrow = {};
  for (const cls of CLASS_ORDER) {
    if (CLASSES[cls].res !== 'mana') continue;
    const tree = treeOf(G, cls, TAL);
    if (tree < 0) continue;
    const r = manaBar(cls, 30, tree, 60), name = G.TALENTS[cls][tree].name;
    mrow[cls] = { tree: name, 'mana lasts': `${r.dry.toFixed(0)}s`, 'damage on one bar': Math.round(r.dealt) };
    if (r.dry >= MANA_FLOOR) continue;
    (MANA_HELD[cls] === tree ? manaFails : manaLow).push(`${cls} ${name}: a full bar lasts ${r.dry.toFixed(0)}s at level 30 (want ${MANA_FLOOR}s or more)`);
  }
  console.log('\nA full mana bar at level 30 (an endless fight with a dummy):');
  console.table(mrow);
}
fails.push(...manaFails);
if (manaLow.length) console.log('\nShort mana bars (reported, not failing --check):\n  ' + manaLow.join('\n  '));
if (bossLow.length) console.log('\nBosses won fewer than 4 of 5 times (reported, not failing --check):\n  ' + bossLow.join('\n  '));
if (rareLow.length) console.log('\nRares won fewer than 3 of 5 times (reported, not failing --check):\n  ' + rareLow.join('\n  '));
if (fails.length) console.log('\nProblems:\n  ' + fails.join('\n  '));
if (packFails.length) console.log(`\nPack problems${PACK_GATE ? '' : ' (reported, not yet failing --check)'}:\n  ` + packFails.join('\n  '));
if (process.argv.includes('--check') && (fails.length || (PACK_GATE && packFails.length))) process.exit(1);
