// Headless fight simulation using the real engine: a simple bot plays each class
// against same-level creatures and bosses. Reports time-to-kill and health lost.
// Run: node tools/fightsim.mjs  (add --check to fail on unwinnable fights)
import { loadGame } from './load.mjs';

const G = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
G.Input = { left: false, right: false, jumpPressed: false };
G.Store.get = (k, f) => f; G.Store.set = () => true;
const { Game, CLASSES, CLASS_ORDER, newCharacter, makePlayer, genEquip, makeMob, EQUIP_SLOTS, useAbility, startAttack, recalcPlayer, summonPet, abilityCost, inMelee } = G;

const dt = 1 / 30;
// TALENTS=none for no talents, 0/1/2 for a tree, default: each class's main tree
const TAL = process.env.TALENTS || 'main';

function gearUp(p, L) {
  for (const at of EQUIP_SLOTS) {
    const slot = at === 'ring2' ? 'ring' : at;
    if (slot === 'offhand' && !CLASSES[p.cls].offhand) continue;
    // realistic mix: about half the slots green, the rest white
    const q = L > 2 && ['weapon', 'chest', 'legs', 'head', 'ring'].includes(slot) ? 2 : 1;
    p.equip[at] = genEquip({ ilvl: Math.max(1, L - 1), q, cls: p.cls, slot, sub: slot === 'weapon' ? process.env.WEAPON : undefined, rng: G.makeRng(p.cls + at + L) });
  }
  // WEAPON=greatsword OFF=none|shield|<one-hander> picks the hands, to compare ways of arming a class
  if (G.isTwoHand(p.equip.weapon) || process.env.OFF === 'none') p.equip.offhand = null;
  else if (process.env.OFF && process.env.OFF !== CLASSES[p.cls].offhand) p.equip.offhand = genEquip({ ilvl: Math.max(1, L - 1), q: 2, cls: p.cls, slot: 'weapon', sub: process.env.OFF, rng: G.makeRng(p.cls + 'off' + L) });
  // a class with no shield or orb that can wield two weapons holds a plain second one
  if (!CLASSES[p.cls].offhand && CLASSES[p.cls].dualOff && !G.isTwoHand(p.equip.weapon)) p.equip.offhand = genEquip({ ilvl: Math.max(1, L - 1), q: 1, cls: p.cls, slot: 'weapon', sub: CLASSES[p.cls].dualOff[0], rng: G.makeRng(p.cls + 'off' + L) });
  recalcPlayer(p); p.hp = p.st.maxHp; p.res = p.resType === 'rage' ? 0 : p.st.maxRes;
}

function setup(cls, L, mobId, mobL) {
  const ch = newCharacter('Bot', cls === 'mage' || cls === 'warlock' ? 'gnome' : 'human', cls, '#fff', '#000');
  ch.level = L; delete ch.ranks; delete ch.slots; // fully trained for its level (the save migration's rule)
  Game.mode = 'play'; Game.t = 0; Game.units = []; Game.projectiles = []; Game.ground = []; Game.waves = []; Game.hazards = []; Game.timers = []; Game.drops = []; Game.fx = []; Game.particles = []; Game.texts = [];
  Game.screen = { id: 'sim', zone: 'greywood' }; Game.screenState = { sim: { dead: {}, gathered: {} } };
  const p = makePlayer(ch); Game.player = p;
  if (TAL !== 'none') G.autoTalents(p, TAL === 'main' ? G.TALENT_MAIN[cls] : +TAL);
  gearUp(p, L);
  p.x = 200;
  if ((cls === 'hunter' || cls === 'warlock') && L >= 3) summonPet(p, cls === 'hunter' ? 'wolf' : 'skeleton');
  const m = makeMob(mobId, mobL, 560, null);
  Game.units.push(m);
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
  // casters kite a rooted or slowed enemy: step back before casting again
  const kiter = ['mage', 'priest', 'warlock', 'hunter', 'druid', 'shaman'].includes(p.cls) && p.form !== 'bear';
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
  if (p.cls === 'druid' && p.level >= 8 && ['none', 'main', '1'].includes(TAL) && (m.rank !== 'normal' || G.TALENT_MAIN.druid === 1 && TAL !== 'none') && !p.form && inMelee(p, m) && !p.cast && p.res >= G.playerCost(p, G.ABIL.d_bear)) { useAbility(p, G.ABIL.d_bear); return; }
  if (p.form === 'bear') { if (p.hp / p.st.maxHp < 0.3 && p.potionCd <= 0) G.usePotion(p, 'hp'); return; }
  const abil = CLASSES[p.cls].abilities.filter((a) => a.lvl <= p.level && G.knowsAbility(p, a)).slice().reverse(); // (a talent's ability only once learned)
  for (const a of abil) {
    if ((p.cds[a.id] || 0) > 0 || p.cast) continue;
    const inst = a.cast ? G.instantAura(p, a) : null; // an instant cast does not stop the bot's step
    if ((G.Input.left || G.Input.right) && a.cast && !inst) continue;
    if ((inst && inst.free ? 0 : G.playerCost(p, a)) > p.res) continue;
    if (['h_wolf', 'wl_imp'].includes(a.id) && p.pet && p.pet.alive) continue;
    if (a.id === 'r_shroud' && !(G.tal(p, 'ambush') && Game.t >= (p.vanishReady || 0) && m.hp / m.st.maxHp > 0.3)) continue;
    if (a.id === 'm_blink' || a.id === 'd_bear') continue;
    if (['p_heal', 'pr_mend', 's_heal'].includes(a.id) && p.hp / p.st.maxHp > 0.45) continue;
    if (a.id === 'd_bloom' && (p.hp / p.st.maxHp > 0.7 || p.auras.some((x) => x.id === 'bloom'))) continue;
    if (a.id === 'pr_ward' && p.auras.some((x) => x.id === 'pw_ward')) continue;
    if (a.id === 's_static' && p.auras.some((x) => x.id === 'static')) continue;
    if (['w_rend', 'h_venom', 'pr_blight', 'wl_curse', 'd_moon'].includes(a.id) && m.auras.some((x) => x.src === p && ['rend', 'venom', 'blight', 'wither', 'moonbeam'].includes(x.id))) continue;
    if (a.id === 'w_finish' && m.hp / m.st.maxHp > (G.tal(p, 'exec') ? 0.35 : 0.25)) continue;
    if (a.id === 'r_gut' && p.cp < 3) continue;
    if (['w_iron', 'p_ward', 'r_blur'].includes(a.id) && p.hp / p.st.maxHp > 0.4) continue;
    if (a.id === 'w_charge' && Math.abs(p.x - m.x) < 80) continue;
    // Seething: a Warrior keeps its Rage above the line and spends only what is over it
    if (G.tal(p, 'seethe') && !['w_finish', 'w_iron', 'w_charge'].includes(a.id) && p.res - G.playerCost(p, a) < G.SEETHE_RAGE && p.hp / p.st.maxHp > 0.35) continue;
    const before = p.res, gcd = p.gcd;
    useAbility(p, a);
    if (p.cast || p.res !== before || p.cds[a.id] > 0 || p.gcd > gcd) break; // a free instant spends only the global cooldown
  }
  // drink a potion when low
  if (p.hp / p.st.maxHp < 0.3 && p.potionCd <= 0) G.usePotion(p, 'hp');
}

function fight(cls, L, mobId, mobL, maxT = 180) {
  const { p, m } = setup(cls, L, mobId, mobL);
  // give potions for boss fights
  p.bags[0] = G.makePotion(L >= 25 ? 'hp5' : L >= 19 ? 'hp4' : L >= 13 ? 'hp3' : L >= 7 ? 'hp2' : 'hp1', 3);
  G.aggroMob(m, p);
  let t = 0, lastLog = -9;
  const trace = process.env.TRACE;
  if (trace) { G.UI = new Proxy({}, { get: (o, k) => (k === 'blocking' ? () => false : (...a) => { if (['error', 'yell', 'emote', 'log', 'toast'].includes(k)) console.log(`  [${t.toFixed(1)}] ${k}: ${a[0]}`); }) }); console.log(`${cls} L${L} hp ${p.st.maxHp} armor ${p.st.armor} res ${p.st.maxRes} | ${m.name} hp ${m.st.maxHp} hit ${m.st.hitMin}-${m.st.hitMax}`); }
  while (t < maxT && p.alive && (m.alive || Game.units.some((u) => u.kind === 'mob' && u.alive))) {
    const live = m.alive ? m : Game.units.find((u) => u.kind === 'mob' && u.alive);
    botTurn(p, live);
    Game.update(dt);
    t += dt;
    if (trace && t - lastLog > 2) { lastLog = t; console.log(`${t.toFixed(1)}s p ${Math.round(p.hp)} res ${Math.round(p.res)} x ${Math.round(p.x)} | ` + Game.units.filter((u) => u.alive && u.kind === 'mob').map((u) => `${u.name} ${Math.round(u.hp)} x${Math.round(u.x)}`).join(', ')); }
  }
  return { win: p.alive && !m.alive, t, hpLeft: p.alive ? p.hp / p.st.maxHp : 0 };
}

// DPS=class,level: damage per second on a creature that does not die or hit back, over six 90-second fights
if (process.env.DPS) {
  const [c, l] = process.env.DPS.split(',');
  let sum = 0;
  for (let i = 0; i < 6; i++) {
    const { p, m } = setup(c, +l, 'meadow_boar', +l);
    m.st.maxHp = m.hp = 1e9; m.st.hitMin = 1; m.st.hitMax = 2; G.aggroMob(m, p);
    for (let t = 0; t < 90; t += dt) { botTurn(p, m); Game.update(dt); }
    sum += (1e9 - m.hp) / 90;
  }
  console.log(c, l, process.env.WEAPON || 'default', process.env.OFF || 'default', 'dps', (sum / 6).toFixed(1));
  process.exit(0);
}
if (process.env.TRACE) { const [c, b, l] = process.env.TRACE.split(','); console.log(fight(c, +l, b, +l, 300)); process.exit(0); }
const rows = [];
const fails = [];
const normalMob = { 1: 'young_wolf', 5: 'timber_wolf', 10: 'mireling', 15: 'blackscale', 20: 'obsidian_knight', 25: 'star_stag', 30: 'eclipse_knight' };
const bosses = [['gnawbone', 6], ['sizzrak', 6], ['morvane', 10], ['bramm', 14], ['hydrax', 18], ['ignaroth', 22], ['vexa', 24], ['tyrannox', 24], ['malgrath', 25], ['zephyra', 28], ['vhalor', 30]];
// MANA=class,level: how long a full mana bar lasts in an endless fight, and the damage dealt before it runs dry
if (process.env.MANA) {
  const [c, l] = process.env.MANA.split(',');
  let dry = 0, dealt = 0, dps = 0; const N = 6;
  for (let i = 0; i < N; i++) {
    const { p, m } = setup(c, +l, 'meadow_boar', +l);
    m.st.maxHp = m.hp = 1e9; m.st.hitMin = 1; m.st.hitMax = 2; G.aggroMob(m, p);
    let t = 0, at = 0;
    for (; t < 240; t += dt) { botTurn(p, m); Game.update(dt); if (!at && p.res / p.st.maxRes < 0.15) { at = t; dealt += 1e9 - m.hp; } }
    if (!at) { at = 240; dealt += 1e9 - m.hp; }
    dry += at; dps += (1e9 - m.hp) / 240;
  }
  console.log(`${c} ${l} tree ${TAL}: mana lasts ${(dry / N).toFixed(0)}s, ${Math.round(dealt / N)} damage on one bar, ${(dps / N).toFixed(1)} dps over four minutes`);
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
for (const cls of CLASS_ORDER) {
  const r = { class: cls };
  for (const L of [1, 5, 10, 15, 20, 25, 30]) {
    let wins = 0, tt = 0, hp = 0; const N = 6;
    for (let i = 0; i < N; i++) { const f = fight(cls, L, normalMob[L], L); wins += f.win; tt += f.t; hp += f.hpLeft; }
    r['L' + L] = `${(tt / N).toFixed(0)}s ${Math.round((hp / N) * 100)}%` + (wins < N ? ` (${wins}/${N})` : '');
    if (wins < N - 1) fails.push(`${cls} L${L} normal ${wins}/${N}`);
  }
  rows.push(r);
}
console.log('Same-level normal creature: average fight time, health left (wins if not all)');
console.table(rows);

const brow = [];
for (const cls of CLASS_ORDER) {
  const r = { class: cls };
  for (const [b, bl] of bosses) {
    const pl = Math.min(G.LEVEL_CAP, bl + (b === 'malgrath' ? -1 : 0));
    let wins = 0, tt = 0; const N = 5;
    for (let i = 0; i < N; i++) { const f = fight(cls, pl, b, bl, 300); wins += f.win; tt += f.t; }
    r[b] = `${wins}/${N} ${(tt / N).toFixed(0)}s`;
    if (wins === 0) fails.push(`${cls} vs ${b}: never wins`);
  }
  brow.push(r);
}
console.log('\nBoss fights at quest level with 3 potions (the bot jumps slams, charges and shockwaves, steps out of novas and rings, goes behind sweeps, runs in under eyes, takes bashes):');
console.table(brow);
if (fails.length) console.log('\nProblems:\n  ' + fails.join('\n  '));
if (process.argv.includes('--check') && fails.length) process.exit(1);
