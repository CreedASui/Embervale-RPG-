// Dual wielding: who may hold what in the off hand, half damage, the talents.
// (The off-hand wardrobe look is checked in tests/wardrobe.mjs.)
// Run: node tests/dual.mjs
import { loadGame } from '../tools/load.mjs';

const G = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
G.Input = { left: false, right: false, jumpPressed: false };
G.Store.get = (k, f) => f; G.Store.set = () => true;
const { Game, newCharacter, makePlayer, genEquip, makeMob, recalcPlayer, canOffhandWeapon, offWeapon, equipOffhand, equipItem, meleeStrike, TALENTS } = G;
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const hero = (cls, L = 20) => {
  const ch = newCharacter('T', 'human', cls, '#fff', '#000'); ch.level = L;
  Game.mode = 'play'; Game.t = 0; Game.units = []; Game.projectiles = []; Game.ground = []; Game.timers = []; Game.drops = []; Game.fx = []; Game.particles = []; Game.texts = [];
  Game.screen = { id: 'sim', zone: 'greywood' }; Game.screenState = { sim: { dead: {}, gathered: {} } };
  const p = makePlayer(ch); Game.player = p; return p;
};
const wpn = (cls, sub, n) => genEquip({ ilvl: 18, q: 2, cls, slot: 'weapon', sub, rng: G.makeRng('dw' + sub + n) });

// the rules of who holds what
const r = hero('rogue');
ok(!offWeapon(hero('rogue', 1)), 'a new rogue starts with one dagger');
ok(offWeapon(r), 'a rogue from an older save gets a second blade');
for (const s of ['dagger', 'sword', 'mace']) ok(!canOffhandWeapon(r, wpn('rogue', s, 1)), 'rogue off hand ' + s);
ok(canOffhandWeapon(r, wpn('warrior', 'axe', 1)), 'no axe for a rogue');
const w = hero('warrior');
w.equip.weapon = wpn('warrior', 'sword', 2);
for (const s of ['sword', 'mace', 'axe']) ok(!canOffhandWeapon(w, wpn('warrior', s, 3)), 'warrior off hand ' + s);
ok(canOffhandWeapon(w, wpn('warrior', 'greatsword', 3)), 'no two-hander in the off hand');
ok(canOffhandWeapon(hero('paladin'), wpn('paladin', 'mace', 3)), 'paladins do not dual wield');
w.bags[0] = wpn('warrior', 'axe', 4); equipOffhand(w, 0);
ok(offWeapon(w) && w.st.owspd > 0 && w.bags[0] && w.bags[0].sub === 'shield', 'the axe goes in, the shield comes out');
w.bags[1] = wpn('warrior', 'greatsword', 5); equipItem(w, 1);
ok(!w.equip.offhand && !w.st.owspd, 'a two-hander empties the off hand');

// damage and misses
const swing = (p, o, n = 4000) => { let hit = 0, sum = 0; for (let i = 0; i < n; i++) { const m = makeMob(Object.keys(G.MOBS)[0], p.level, p.x + 30, null); m.st.dodge = 0; m.hp = m.st.maxHp = 1e7; p.st.crit = 0; const d = meleeStrike(p, m, o) || 0; if (d > 0) { hit++; sum += d; } } return { miss: 1 - hit / n, avg: sum / Math.max(1, hit) }; };
const p = hero('rogue');
p.equip.weapon = wpn('rogue', 'sword', 7); p.equip.offhand = Object.assign({}, p.equip.weapon); recalcPlayer(p);
const main = swing(p, { auto: true }), off = swing(p, { auto: true, off: true }), abil = swing(p, {});
ok(Math.abs(off.avg / main.avg - 0.5) < 0.05, 'off hand deals half: ' + (off.avg / main.avg).toFixed(2));
ok(main.miss < 0.01 && off.miss < 0.01 && abil.miss < 0.01, 'two weapons bring no miss chance');
p.equip.offhand = null; recalcPlayer(p);
ok(swing(p, { auto: true }).miss < 0.01, 'one weapon: no penalty');
// talents
p.equip.offhand = Object.assign({}, p.equip.weapon);

p.talents = Object.assign({}, p.talents, { r_dual: 3 }); recalcPlayer(p);
ok(Math.abs(G.tal(p, 'offDmg') - 0.3) < 1e-6, 'Blade Specialization raises the off hand: ' + G.tal(p, 'offDmg'));

// melee needs a shared footing: nothing trades blows a ledge apart, a flier included
// (it has to glide down first); only a boss reaches past its own footing
{
  const h = hero('warrior'); h.x = 400; h.y = 452; h.gy = 452;
  const at = (id, y, x = 410) => { const m = makeMob(id, 6, x); m.y = y; m.gy = y; return m; };
  ok(G.inMelee(h, at('meadow_boar', 452)), 'a boar beside the hero is in reach');
  ok(!G.inMelee(h, at('meadow_boar', 324)), 'a boar on the ledge above is out of reach');
  ok(G.inMelee(h, at('vale_hornet', 452)), 'a hornet at the hero\'s height is in reach');
  ok(!G.inMelee(h, at('vale_hornet', 324)) && !G.inMelee(at('vale_hornet', 324), h), 'a hornet over a ledge and the hero below do not trade blows');
  ok(!G.inMelee(h, at('cinder_ogre', 324)), 'a tall creature on a ledge is out of reach too');
  const boss = Object.keys(G.MOBS).find((id) => G.MOBS[id].rank === 'boss');
  const b = at(boss, 452); h.y = 324; h.gy = 324;
  ok(G.sameLevel(h, b) === (Math.abs(h.y - b.y) < Math.max(h.h, b.h) * 0.75 - 6), 'a boss reaches a ledge only as high as its body');
}

// renown belongs to the player, not to one hero: every hero reads and raises the same standing,
// and what older heroes earned apart is carried over without the loss of a standing
{
  const a = hero('warrior'), was = a.rep.brightvale || 0;
  G.gainRep(a, 'brightvale', 100);
  const b = hero('mage');
  ok(b.rep === a.rep && (b.rep.brightvale || 0) > was, 'a second hero has the renown the first one earned');
  ok(G.REP_RANKS[1].at === 750 && G.REP_RANKS[4].at === 9000, 'every standing is 2.5 times as long a road');
  const get = G.Store.get;
  G.Store.get = (k, f) => ({ chars: [{ rep: { brightvale: 900 } }, { rep: { brightvale: 400, greywood: 100 } }, { done: [] }] });
  G.Chron.data = null;
  const r = G.Chron.get().rep;
  ok(r.brightvale === 2250 && G.repRank(r.brightvale) === 2, 'a Friend stays a Friend: ' + r.brightvale);
  ok(r.greywood === 250 && r.scorchfield === undefined, 'the rest is carried over by the same measure');
  G.Store.get = (k, f) => ({ chars: [{ rep: { brightvale: 300 } }, { rep: { brightvale: 290 } }, { rep: { brightvale: 280 } }] });
  G.Chron.data = null;
  ok(G.Chron.get().rep.brightvale === 870, 'many heroes: all they earned together, if that is more');
  G.Store.get = get; G.Chron.data = null;
}

// Echoing Thunder: Lightning Bolt and every strike of Skyfall Chain may strike a second time
{
  const s = hero('shaman', 20); s.talents = { s_overload: 1 }; recalcPlayer(s);
  const echoes = (ab, n = 300) => {
    let k = 0;
    for (let i = 0; i < n; i++) {
      const m = makeMob('meadow_boar', 20, 420); m.hp = m.st.maxHp = 1e9; Game.timers = [];
      G.withAbCtx(ab, () => G.dealDamage(s, m, 100, 'nature', {}));
      k += Game.timers.length;
    }
    return k / n;
  };
  const bolt = echoes('s_bolt'), fork = echoes('s_fork'), other = echoes('s_jolt');
  ok(bolt > 0.25 && bolt < 0.45, 'Lightning Bolt echoes about 35% of the time: ' + bolt);
  ok(fork > 0.25 && fork < 0.45, 'a strike of Skyfall Chain echoes as often: ' + fork);
  ok(other === 0, 'nothing else echoes: ' + other);
  Game.timers = [];
}

// Spell Power and Attack Power on gear; staffs fill both hands; casters hold a blade and an orb
{
  const gear = (cls, slot, sub, n = 1) => genEquip({ ilvl: 20, q: 3, cls, slot, sub, rng: G.makeRng('pw' + cls + slot + sub + n) });
  // what gear carries
  for (const cls of ['mage', 'priest', 'warlock']) for (const sub of ['sword', 'mace', 'dagger', 'staff']) {
    const it = gear(cls, 'weapon', sub);
    ok(it.stats.int > 0 && it.stats.sp > 0 && !it.stats.ap, `a ${cls}'s ${sub} has Intellect and Spell Power: ` + JSON.stringify(it.stats));
  }
  for (const cls of ['warrior', 'rogue', 'hunter']) for (let n = 0; n < 6; n++) {
    const it = genEquip({ ilvl: 20, q: 2, cls, slot: 'chest', rng: G.makeRng('pwc' + cls + n) });
    ok(!it.stats.sp && (it.stats.ap > 0 || !(it.stats.str || it.stats.agi)), `${cls} gear has Attack Power, never Spell Power: ` + JSON.stringify(it.stats));
  }
  const robe = gear('mage', 'chest'), sword = gear('mage', 'weapon', 'sword'), orb = gear('mage', 'offhand'), staff = gear('mage', 'weapon', 'staff');
  ok(sword.stats.sp >= robe.stats.sp * 0.6 && sword.stats.int < robe.stats.int, 'what is held carries twice the Spell Power for its Intellect');
  ok(staff.stats.int >= sword.stats.int * 1.8 && staff.stats.int <= sword.stats.int * 2.2, 'a staff has twice the stats of a one-hander: ' + staff.stats.int + ' vs ' + sword.stats.int);
  // what the stats do
  const m = hero('mage', 20);
  for (const k in m.equip) m.equip[k] = null;
  recalcPlayer(m); const sp0 = m.st.sp, int0 = m.st.int;
  m.equip.chest = robe; recalcPlayer(m);
  ok(m.st.sp === sp0 + robe.stats.int + robe.stats.sp && m.st.int === int0 + robe.stats.int, 'Spell Power on gear adds to spell power, not to Intellect');
  const wr = hero('warrior', 20), plate = gear('warrior', 'chest');
  for (const k in wr.equip) wr.equip[k] = null;
  recalcPlayer(wr); const ap0 = wr.st.ap;
  wr.equip.chest = plate; recalcPlayer(wr);
  ok(plate.stats.ap > 0 && wr.st.ap === ap0 + (plate.stats.str || 0) * 2 + plate.stats.ap, 'Attack Power on gear adds to attack power');
  const hu = hero('hunter', 20), hide = genEquip({ ilvl: 20, q: 2, cls: 'hunter', slot: 'chest', suffixKey: 'grace', rng: G.makeRng('pwh') });
  for (const k in hu.equip) if (k !== 'weapon') hu.equip[k] = null;
  recalcPlayer(hu); const rap0 = hu.st.rap;
  hu.equip.chest = hide; recalcPlayer(hu);
  ok(hide.stats.ap > 0 && hu.st.rap === rap0 + hide.stats.agi * 2 + hide.stats.ap, 'and to a hunter\'s ranged power');
  // the hands
  ok(G.isTwoHand(staff) && !G.isTwoHand(sword), 'a staff is a two-handed weapon');
  for (const cls of ['mage', 'priest', 'warlock', 'druid']) for (const sub of ['sword', 'mace', 'dagger']) ok(!G.canEquip(hero(cls, 20), gear(cls, 'weapon', sub)), `${cls}s can use a ${sub}`);
  const c = hero('mage', 20);
  c.equip.weapon = sword; c.equip.offhand = orb; recalcPlayer(c);
  ok(!G.canEquip(c, gear('mage', 'offhand', undefined, 2)), 'a mage with a sword holds an orb beside it');
  const both = c.st.int;
  c.bags[0] = staff; equipItem(c, 0);
  ok(c.equip.weapon === staff && !c.equip.offhand && c.bags.includes(orb) && c.bags.includes(sword), 'taking up a staff puts the orb away');
  ok(G.canEquip(c, orb), 'and no orb goes beside a staff');
  ok(Math.abs(c.st.int - both) <= 2, 'a staff is worth a one-hander and an orb: ' + c.st.int + ' vs ' + both);
  // upgrades are judged over both hands
  const big = genEquip({ ilvl: 26, q: 3, cls: 'mage', slot: 'weapon', sub: 'sword', rng: G.makeRng('pwbig') });
  const d = hero('mage', 26); for (let i = 0; i < d.bags.length; i++) d.bags[i] = null;
  d.equip.weapon = staff; d.equip.offhand = null;
  // (judged by the hero, whose score counts a rank to a talent they have not learned for less)
  ok(G.wornScore(d, sword) === G.itemScore(d, staff), 'a lone one-hander has to beat the whole staff');
  d.bags[1] = orb;
  ok(G.wornScore(d, sword) === G.itemScore(d, staff) - G.itemScore(d, orb), 'with an orb waiting in the bags it has to beat the rest');
  d.equip.weapon = big; d.equip.offhand = orb; d.bags[1] = null;
  ok(G.wornScore(d, staff) === G.itemScore(d, big) + G.itemScore(d, orb), 'a staff has to beat both hands together');
  // heroes from before: gear gains its power, a staff lets go of the orb
  const old = () => {
    const ch = newCharacter('O', 'human', 'priest', '#fff', '#000'); ch.level = 20;
    const st = gear('priest', 'weapon', 'staff', 3), ob = gear('priest', 'offhand', undefined, 3), rb = gear('priest', 'chest', undefined, 3);
    for (const it of [st, ob, rb]) { delete it.pw; delete it.stats.sp; delete it.stats.ap; }
    ch.equip.weapon = st; ch.equip.offhand = ob; ch.equip.chest = rb;
    return { ch, p: makePlayer(ch), st, ob, rb };
  };
  const o1 = old();
  ok(o1.rb.stats.sp === Math.round(o1.rb.stats.int * 0.35 + (o1.rb.stats.spi || 0) * 0.2) && o1.rb.pw === 1, 'old gear gains Spell Power: ' + JSON.stringify(o1.rb.stats));
  ok(!o1.p.equip.offhand && o1.p.bags.includes(o1.ob) && o1.ch.handsNote === o1.ob.name, 'an old hero\'s orb goes to the bags');
  const sp1 = o1.rb.stats.sp; G.migratePower(o1.rb, 'priest');
  ok(o1.rb.stats.sp === sp1, 'only once');
  {
    const ch = newCharacter('F', 'human', 'priest', '#fff', '#000'); ch.level = 20;
    ch.equip.weapon = gear('priest', 'weapon', 'staff', 4); ch.equip.offhand = gear('priest', 'offhand', undefined, 4);
    const p0 = makePlayer(JSON.parse(JSON.stringify(Object.assign({}, ch, { equip: Object.assign({}, ch.equip, { offhand: null }) }))));
    const filled = makePlayer(ch);
    ok(filled.bags.includes(ch.equip.offhand) || !filled.equip.offhand, 'room in the bags');
    const ch2 = JSON.parse(JSON.stringify(ch)); ch2.equip.offhand = gear('priest', 'offhand', undefined, 5);
    ch2.bags = ch2.bags.map((b, i) => b || { uid: 'j' + i, kind: 'junk', name: 'Pebble', price: 1 });
    const stuck = makePlayer(ch2);
    ok(stuck.equip.offhand && stuck.st.int === p0.st.int, 'with full bags the orb stays in the hand but adds nothing: ' + stuck.st.int + ' vs ' + p0.st.int);
  }
  // creatures: a tenth more health
  const tpl = G.MOBS.meadow_boar, st20 = G.mobStats(tpl, 20);
  ok(st20.maxHp === Math.round(G.mobBaseHp(20) * (tpl.hpMul || 1) * G.RANK[tpl.rank || 'normal'].hp * G.talentEraHp(20) * 1.1), 'creatures have a tenth more health: ' + st20.maxHp);
}

// Legendaries are uniques: named pieces, each with its own stats, strike and power
{
  const { UNIQUES, UNIQUE_LIST, CLASSES, CLASS_ORDER, ARMOR_RANK, GEAR_PROCS } = G;
  const usable = (cls, u) => {
    const c = CLASSES[cls];
    if (u.slot === 'weapon') return c.weapons.includes(u.sub);
    if (u.slot === 'offhand') return c.offhand === u.sub;
    if (ARMOR_RANK[u.sub] != null) return u.sub === c.armorType;
    return true;
  };
  const names = new Set(), relicNames = new Set(Object.values(G.RELICS).map((r) => r.name));
  for (const row of UNIQUE_LIST) {
    const u = UNIQUES[row[0]];
    ok(!names.has(u.name) && !relicNames.has(u.name), 'a name of its own: ' + u.name); names.add(u.name);
    ok(Math.abs(Object.values(u.w).reduce((a, b) => a + b, 0) - 1) < 1e-9, u.name + ': the stats add up to one piece');
    ok(GEAR_PROCS[u.proc] && u.pw >= 0.8 && u.pw <= 1.6, u.name + ': a strike and a share of power');
    for (const c of u.cls) ok(usable(c, u), `${u.name} is found by ${c}s, who can use it`);
  }
  for (const cls of CLASS_ORDER) {
    const mine = UNIQUE_LIST.map((r) => UNIQUES[r[0]]).filter((u) => u.cls.includes(cls));
    const slots = new Set(mine.map((u) => u.slot)), kinds = new Set(mine.filter((u) => u.slot === 'weapon').map((u) => u.sub));
    for (const sl of ['weapon', 'head', 'chest', 'legs', 'hands', 'feet', 'neck', 'ring']) ok(slots.has(sl), `${cls}: a legendary for the ${sl}`);
    if (CLASSES[cls].offhand) ok(slots.has('offhand'), `${cls}: a legendary for the off hand`);
    for (const sub of CLASSES[cls].weapons) ok(kinds.has(sub), `${cls}: a legendary ${sub}`);
    // what a legendary find is
    const seen = new Set();
    for (let n = 0; n < 150; n++) {
      const it = genEquip({ ilvl: 28, q: 5, cls, rng: G.makeRng('uq' + cls + n) }), u = UNIQUES[it.uq];
      if (!u) { ok(false, `${cls}: a legendary that is no unique: ` + it.name); break; }
      seen.add(u.id);
      if (!(u.cls.includes(cls) && it.name === u.name && it.slot === u.slot && it.sub === u.sub && it.proc === u.proc && it.fx['gx_' + u.proc] > 0)) { ok(false, `${cls}: ${it.name} is not its unique`); break; }
      const top = Object.keys(u.w).sort((x, y) => u.w[y] - u.w[x])[0], P = ['str', 'agi', 'sta', 'int', 'spi'];
      const most = P.slice().sort((x, y) => (it.stats[y] || 0) - (it.stats[x] || 0))[0];
      // (a shield has Stamina of its own on top)
      if (u.sub !== 'shield' && it.stats[most] !== it.stats[top]) { ok(false, `${it.name}: its first stat is ${top}, not ${most} ` + JSON.stringify(it.stats)); break; }
    }
    ok(seen.size >= Math.min(mine.length, 8), `${cls} finds many different legendaries: ${seen.size} of ${mine.length}`);
  }
  // the user's examples: a great mace heavy with Strength, a dagger for casters, another for rogues
  const mk = (id, cls, ilvl = 30) => genEquip({ ilvl, q: 5, cls, uq: id, rng: G.makeRng('mk' + id + cls) });
  const maul = mk('mountainfall', 'warrior'), sword2 = mk('lastoath', 'warrior'), athame = mk('unspoken', 'mage'), fang = mk('hollowmoon', 'rogue');
  ok(G.isTwoHand(maul) && maul.stats.str > sword2.stats.str * 1.3 && maul.stats.ap > 0 && !maul.stats.int, 'Mountainfall is a great mace heavy with Strength: ' + JSON.stringify(maul.stats));
  ok(athame.sub === 'dagger' && athame.stats.int > 0 && athame.stats.sp > athame.stats.int * 0.6 && !athame.stats.agi && !athame.stats.ap, 'a dagger for casters: ' + JSON.stringify(athame.stats));
  ok(fang.sub === 'dagger' && fang.stats.agi > 0 && fang.stats.ap > 0 && !fang.stats.int && !fang.stats.sp, 'and one for rogues: ' + JSON.stringify(fang.stats));
  ok(!G.canEquip(hero('mage', 30), athame) && !G.canEquip(hero('rogue', 30), fang), 'each can be used by its finder');
  // one of a kind: two finds of the same piece at the same level are the same piece
  const a1 = mk('unspoken', 'mage'), a2 = genEquip({ ilvl: 30, q: 5, cls: 'mage', uq: 'unspoken', rng: G.makeRng('other') });
  ok(JSON.stringify(a1.stats) === JSON.stringify(a2.stats) && JSON.stringify(a1.fx) === JSON.stringify(a2.fx) && a1.dmin === a2.dmin && a1.name === a2.name && a1.color === a2.color, 'the same piece twice: ' + JSON.stringify(a1.fx) + ' ' + JSON.stringify(a2.fx));
  ok(mk('unspoken', 'mage', 20).stats.int < a1.stats.int, 'found earlier, it is weaker');
  const r1 = G.makeRelic('mage0'), r2 = G.makeRelic('mage0');
  ok(JSON.stringify(r1.stats) === JSON.stringify(r2.stats) && JSON.stringify(r1.fx) === JSON.stringify(r2.fx), 'every copy of a relic is the same too');
  // no two alike in one haul; a slot asked for is the slot given
  const three = []; for (let i = 0; i < 3; i++) three.push(genEquip({ ilvl: 30, q: 5, cls: 'hunter', slot: 'weapon', rng: G.makeRng('h3'), notUq: three.map((x) => x.uq) }));
  ok(new Set(three.map((x) => x.uq)).size === 3 && three.every((x) => x.sub === 'bow'), 'three bows, three different ones: ' + three.map((x) => x.name).join(', '));
  // a legendary from before becomes the unique nearest to it
  const oldL = (cls, slot, sub, stats) => ({ uid: 'o' + slot + sub, kind: 'equip', slot, sub, ilvl: 28, q: 5, req: 27, name: 'Emberheart Thing of the Champion', stats, fx: { gx_flame: 106, crit: 0.03, tl_w_cruel: 1 }, proc: 'flame', sockets: [{ stat: 'str', amt: 4, tier: 3, name: 'Gem' }, null], dmin: 80, dmax: 120, speed: 3.9, hb: 1 });
  const o = oldL('warrior', 'weapon', 'greatmace', { str: 34, sta: 9 });
  G.migrateLegendary(o, 'warrior');
  ok(o.uq === 'mountainfall' && o.name === 'Mountainfall' && o.stats.str === 34 && o.stats.sta === 9 && o.stats.ap > 0, 'a Strength maul becomes Mountainfall and keeps its stats: ' + JSON.stringify(o.stats));
  ok(o.fx.gx_flame === 106 && o.fx.crit === 0.03 && o.fx.tl_w_cruel === 1 && o.sockets[0].amt === 4 && o.dmin === 80, 'its strike, effects, gem and damage stay');
  const o2 = oldL('shaman', 'weapon', 'greatmace', { int: 17, str: 13, sta: 13 });
  G.migrateLegendary(o2, 'shaman');
  ok(o2.uq === 'tempestanvil' && o2.proc === 'storm' && o2.fx.gx_storm === 106 && !o2.fx.gx_flame && o2.stats.int > o2.stats.str, 'a caster\'s maul becomes the Anvil of the Tempest: ' + JSON.stringify(o2.stats));
  const before = JSON.stringify(o2); G.migrateLegendary(o2, 'shaman');
  ok(JSON.stringify(o2) === before, 'only once');
  const rel = G.makeRelic('rogue1'), relBefore = JSON.stringify(rel); G.migrateLegendary(rel, 'rogue');
  ok(JSON.stringify(rel) === relBefore, 'a relic is left as it is');
  // the last quest offers three different legendaries
  {
    const p = hero('paladin', 30), q = Object.values(G.QUESTS).find((x) => x.reward && x.reward.q === 5);
    const r = G.questRewards(p, q);
    ok(r.items.length === 3 && r.items.every((it) => it.uq && UNIQUES[it.uq].cls.includes('paladin')) && new Set(r.items.map((it) => it.uq)).size === 3, 'the last quest: three different legendaries for the class: ' + r.items.map((it) => it.name).join(', '));
  }
}

// Gleaming creatures: any ordinary creature may come as its named, stronger self
{
  const { GLEAM, GLEAM_NAMES, MOBS, SCREENS, RARES, ACHS } = G;
  const names = new Set(), taken = new Set([...Object.values(MOBS).map((t) => t.name), ...Object.values(RARES).map((r) => r.name)]);
  const zones = new Set();
  for (const sid in SCREENS) for (const [id] of SCREENS[sid].spawns || []) {
    const t = MOBS[id];
    if ((t.rank || 'normal') === 'normal' && !t.rare && !t.world && !t.hoard && !t.pet) { ok(GLEAM_NAMES[id], 'a gleaming name for ' + id); if (GLEAM_NAMES[id] && SCREENS[sid].zone) zones.add(SCREENS[sid].zone); }
  }
  for (const id in GLEAM_NAMES) {
    const n = GLEAM_NAMES[id];
    ok(MOBS[id] && MOBS[id].rank !== 'boss' && !MOBS[id].rare, id + ' is an ordinary creature');
    ok(!names.has(n) && !taken.has(n), 'a name of its own: ' + n); names.add(n);
  }
  ok(zones.size >= 9, 'every land has creatures that may gleam: ' + zones.size);
  const p = hero('warrior', 14), sc = Game.screen;
  // how often
  let got = 0;
  for (let i = 0; i < 60000; i++) if (G.gleamRoll(makeMob('timber_wolf', 12, 400, null), sc).gleam) got++;
  ok(got > 60000 * GLEAM.chance * 0.7 && got < 60000 * GLEAM.chance * 1.3, 'about one creature in ' + Math.round(1 / GLEAM.chance) + ' gleams: ' + got + ' of 60000');
  ok(!G.gleamRoll(makeMob('morvane', 14, 400, null), sc, true).gleam && !G.gleamRoll(makeMob('timber_wolf', 12, 400, null), { id: 'sim', rift: 1 }, true).gleam, 'never a boss, never in the Rift');
  // what it is
  const plain = makeMob('timber_wolf', 12, 400, 'k1'), g = G.gleamRoll(makeMob('timber_wolf', 12, 400, 'k1'), sc, true);
  ok(g.gleam && g.name === 'Moonhowl' && g.kindName === 'Timber Wolf' && g.tpl === plain.tpl, 'it has its name and is still one of its kind');
  ok(g.st.maxHp === Math.round(plain.st.maxHp * (g.affixes ? GLEAM.affixHp : GLEAM.hp)) && g.hp === g.st.maxHp && g.st.hitMax > plain.st.hitMax && g.h > plain.h * 1.2, 'larger and far tougher');
  // from level 6 it carries one affix, the same each time that spawn's gleam comes back (and less health for it)
  const g2 = G.gleamRoll(makeMob('timber_wolf', 12, 400, 'k1'), sc, true), low = G.gleamRoll(makeMob('young_wolf', 3, 400, 'k1'), sc, true);
  ok(g.affixes && g.affixes.length === 1 && g2.affixes.join() === g.affixes.join() && g.st.maxHp === Math.round(plain.st.maxHp * GLEAM.affixHp) && !low.affixes, 'a gleam from level 6 carries one affix, kept per spawn: ' + (g.affixes || []).join());
  // it keeps its place until it is felled, and there is one at a time
  ok(G.dressMob(makeMob('timber_wolf', 12, 400, 'k1'), sc).gleam, 'coming back to the map finds it still there');
  Game.units = [g];
  const kills0 = (G.Chron.get().kills.timber_wolf || 0), xp0 = p.xp + 0, lvl0 = p.level;
  const plainXp = Math.round(G.killXP(12, 'normal', p.level) * (plain.tpl.xp || 1));
  Game.drops = [];
  G.aggroMob(g, p); G.dealDamage(p, g, 1e9, 'physical', {});
  const C = G.Chron.get();
  ok(!g.alive && C.gleam.timber_wolf === 1 && C.kills.timber_wolf === kills0 + 1, 'felled: written in the Chronicle, and it counts as one of its kind');
  ok(p.level > lvl0 || p.xp - xp0 >= plainXp * GLEAM.xp * 0.9, 'worth several kills of experience: ' + (p.xp - xp0) + ' vs ' + plainXp);
  ok(Game.drops.some((d) => d.item && d.item.kind === 'equip' && d.item.q >= 3), 'it leaves a rare piece or better');
  ok(!Game.screenState.sim.gleam.k1 && !G.dressMob(makeMob('timber_wolf', 12, 400, 'k1'), sc).gleam, 'and the next one there is ordinary again');
  // the deeds
  const S = (gleam) => ({ C: { gleam, kills: {}, n: {} } }), A = (id) => ACHS.find((a) => a.id === id);
  ok(A('gleam1') && !A('gleam1').test(S({})) && A('gleam1').test(S({ timber_wolf: 1 })), 'a deed for the first');
  ok(A('gleam10').test(S({ timber_wolf: 10 })) && !A('gleamk10').test(S({ timber_wolf: 10 })), 'ten of them is not ten kinds');
  ok(A('gleam_greywood').test(S({ timber_wolf: 1 })) && !A('gleam_brightvale').test(S({ timber_wolf: 1 })), 'a deed for each land');
  const lands = [...new Set(G.BESTIARY.filter((x) => GLEAM_NAMES[x.id]).map((x) => x.zone))], one = {};
  for (const z of lands) one[G.BESTIARY.find((x) => x.zone === z && GLEAM_NAMES[x.id]).id] = 1;
  ok(lands.length === G.ZONE_ORDER.length && lands.every((z) => A('gleam_' + z)) && A('gleam_lands').test(S(one)) && !A('gleam_lands').test(S({ timber_wolf: 5 })), 'and one for every land: ' + lands.join(' '));
  Game.units = []; Game.drops = [];
}

// Two-handed weapons: more of the wielder's attack power in each blow, and Rage to match their weight
{
  const arm = (cls, sub) => { const h = hero(cls, 20); for (const k in h.equip) h.equip[k] = null; h.equip.weapon = genEquip({ ilvl: 20, q: 2, cls, slot: 'weapon', sub, rng: G.makeRng('grip' + cls + sub) }); h.talents = {}; recalcPlayer(h); return h; };
  const two = arm('warrior', 'greatsword'), one = arm('warrior', 'sword');
  ok(two.st.grip === 1.5 && one.st.grip === 1, 'a two-hander puts half again the attack power into a blow');
  ok(arm('paladin', 'greatmace').st.grip === 1.5 && arm('shaman', 'staff').st.grip === 1.5 && arm('mage', 'staff').st.grip === 1, 'for all who swing one; a mage only casts with a staff');
  const swing = (h) => {
    let dmg = 0, rage = 0; const n = 400;
    for (let i = 0; i < n; i++) { const m = makeMob('meadow_boar', 20, h.x + 30); m.hp = m.st.maxHp = 1e9; m.st.dodge = -1; h.st.crit = -1; h.res = 0; dmg += meleeStrike(h, m, { auto: true }); rage += h.res; }
    return { dmg: dmg / n, rage: rage / n };
  };
  const a = swing(two), b1 = swing(one);
  const wavg = (h) => (h.st.wmin + h.st.wmax) / 2, exp2 = wavg(two) + (two.st.ap / 14) * two.st.wspd * 1.5, exp1 = wavg(one) + (one.st.ap / 14) * one.st.wspd;
  ok(Math.abs(a.dmg / b1.dmg - exp2 / exp1) < 0.08, 'its blow lands for what the rule says: ' + (a.dmg / b1.dmg).toFixed(2) + ' vs ' + (exp2 / exp1).toFixed(2));
  ok(Math.abs(b1.rage - 9) < 0.01 && Math.abs(a.rage - 9 * two.st.wspd / 2.2) < 0.01, 'and builds Rage by its weight: ' + a.rage.toFixed(1) + ' a blow, ' + b1.rage.toFixed(1) + ' for a sword');
  ok(Math.abs(a.rage / two.st.wspd - b1.rage / 2.2) < 0.01, 'as much Rage a second as a one-hander');
}
// Pet builds: the pet trees lend the pet its master's power, give mana back and make enemies turn on it
{
  const { petBlow, summonPet, dealDamage, tal } = G;
  const mk = (cls, tree) => { const h = hero(cls, 24); h.talents = {}; G.autoTalents(h, tree); recalcPlayer(h); const pet = summonPet(h, cls === 'hunter' ? 'wolf' : 'skeleton'); return { h, pet }; };
  const avg = (pet) => { let s = 0; for (let i = 0; i < 600; i++) s += petBlow(pet); return s / 600; };
  const own = (pet) => (pet.st.hitMin + pet.st.hitMax) / 2;
  const boar = (h) => { const m = makeMob('meadow_boar', 24, h.x + 30); m.hp = m.st.maxHp = 1e9; Game.units.push(m); return m; };
  const beast = mk('hunter', 0);
  ok(tal(beast.h, 'petAp') > 0 && Math.abs(avg(beast.pet) / beast.h.st.pace - own(beast.pet) - tal(beast.h, 'petAp') * (beast.h.st.rap / 14) * 2) < 1.5, 'a Beastbond wolf bites with a share of its hunter\'s Attack Power');
  const before = avg(beast.pet); beast.h.st.rap += 280;
  ok(Math.abs((avg(beast.pet) - before) / beast.h.st.pace - tal(beast.h, 'petAp') * 40) < 1.5, 'and new gear shows in the very next bite');
  ok(tal(beast.h, 'petThreat') > 0 && tal(beast.h, 'petMana') > 0, 'the tree also holds enemies and gives mana back');
  let m = boar(beast.h), d = dealDamage(beast.pet, m, 100, 'physical', {});
  ok(d > 0 && Math.abs(m.threat.get(beast.pet) / d - 2.2 * (1 + tal(beast.h, 'petThreat'))) < 0.01, 'its bites draw more attention: ' + (m.threat.get(beast.pet) / d).toFixed(2) + ' a point');
  beast.h.res = 0; dealDamage(beast.pet, m, 100, 'physical', {});
  ok(Math.abs(beast.h.res - beast.h.st.maxRes * tal(beast.h, 'petMana')) < 0.5, 'and give the hunter mana back: ' + beast.h.res.toFixed(1));
  const mark = mk('hunter', 1);
  ok(!tal(mark.h, 'petAp') && Math.abs(avg(mark.pet) / mark.h.st.pace - own(mark.pet)) < 1.5, 'a marksman\'s wolf bites for its own strength');
  m = boar(mark.h); d = dealDamage(mark.pet, m, 100, 'physical', {}); mark.h.res = 0; dealDamage(mark.pet, m, 100, 'physical', {});
  ok(Math.abs(m.threat.get(mark.pet) / (2 * d) - 2.2) < 0.3 && mark.h.res < 1, 'and neither holds enemies harder nor feeds mana');
  const bone = mk('warlock', 1);
  ok(tal(bone.h, 'petSp') > 0 && Math.abs(avg(bone.pet) / bone.h.st.pace - own(bone.pet) - tal(bone.h, 'petSp') * bone.h.st.sp) < 1.5, 'a Bonecraft skeleton strikes with a share of its master\'s Spell Power');
  m = boar(bone.h); d = dealDamage(bone.pet, m, 100, 'physical', {});
  ok(Math.abs(m.threat.get(bone.pet) / d - 1.8 * (1 + tal(bone.h, 'petThreat'))) < 0.01 && tal(bone.h, 'petThreat') > 0, 'and holds enemies harder');
  // the master's own blows give way while the pet lives, and only then
  const shot = (h, m) => { let t = 0; for (let i = 0; i < 300; i++) t += dealDamage(h, m, 100, 'nature', {}); return t / 300; };
  for (const x of [beast, bone]) {
    const lead = tal(x.h, 'lead'); m = boar(x.h);
    const withPet = shot(x.h, m); x.pet.alive = false; const alone = shot(x.h, m); x.pet.alive = true;
    ok(lead >= 0.5 && Math.abs(withPet / alone - (1 - lead)) < 0.03, x.h.cls + ' gives way to the pet while it lives: ' + (withPet / alone).toFixed(2) + ' of a blow, all of it alone');
  }
  // spare points of another build never buy that trade
  for (const [cls, tree] of [['hunter', 1], ['hunter', 2], ['warlock', 0], ['warlock', 2]]) ok(!tal(mk(cls, tree).h, 'lead'), cls + ' tree ' + tree + ' keeps its own damage');
  ok(tal(beast.h, 'petSpeed') > 0 && tal(bone.h, 'petSpeed') > 0, 'the pets of both trees run their prey down');
  const blight = mk('warlock', 0);
  ok(!tal(blight.h, 'petSp') && Math.abs(avg(blight.pet) / blight.h.st.pace - own(blight.pet)) < 1.5, 'a Blight necromancer\'s skeleton strikes for its own strength');
  // the pace of a hero follows the tree that holds most of its points; spare points elsewhere change nothing
  const TP = G.TREE_PACE;
  for (const cls of G.CLASS_ORDER) for (const tree of [0, 1, 2]) {
    const h = hero(cls, 24); h.talents = {}; G.autoTalents(h, tree); recalcPlayer(h);
    const n = G.treePoints(h), all = n[0] + n[1] + n[2];
    // a cut grows with the tree's points and is whole from the row that teaches its spell; a boost is whole at once
    const at = (v, k) => (v < 1 ? 1 + (v - 1) * Math.min(1, k / G.TALENT_REQ[4]) : v);
    const want = at(TP[cls][tree], n[tree]);
    ok(all === 23 && n[tree] === 18 && Math.abs(h.st.pace - want) < 1e-9, cls + ' tree ' + tree + ' pace ' + h.st.pace.toFixed(3) + ' points ' + n);
    // the same main tree with its spares in any other tree fights at the same pace
    for (const o of [0, 1, 2]) {
      if (o === tree) continue;
      const x = hero(cls, 30); x.talents = {};
      for (const id of G.talentPlan(cls, tree, o)) x.talents[id] = (x.talents[id] || 0) + 1;
      recalcPlayer(x);
      ok(Math.abs(x.st.pace - TP[cls][tree]) < 1e-9, cls + ' tree ' + tree + ' with spares in tree ' + o + ' keeps its pace: ' + x.st.pace.toFixed(3));
    }
    // a hero whose pace is cut pays that much less mana for a spell; a boost leaves the cost alone
    if (G.CLASSES[cls].res === 'mana') {
      const ab = G.CLASSES[cls].abilities.find((a) => G.abilityCost(a, 24) > 0);
      ok(ab, cls + ' has a spell that costs mana');
      if (ab) {
        const plain = Object.assign({}, h, { st: Object.assign({}, h.st, { pace: 1 }) });
        const c1 = G.playerCost(plain, ab), c = G.playerCost(h, ab);
        ok(c === Math.round(c1 * Math.min(1, h.st.pace)) || Math.abs(c - c1 * Math.min(1, h.st.pace)) <= 1, cls + ' tree ' + tree + ' pays ' + c + ' mana for ' + ab.id + ' at pace ' + h.st.pace.toFixed(2) + ' (' + c1 + ' at full pace)');
      }
    }
    if (n[tree] >= G.TALENT_REQ[4] && TP[cls][tree] < 1) ok(Math.abs(at(TP[cls][tree], n[tree]) - TP[cls][tree]) < 1e-9, cls + ' tree ' + tree + ' has its whole cut by its spell row');
  }
  const fresh = hero('mage', 1); fresh.talents = {}; recalcPlayer(fresh);
  ok(fresh.st.pace === 1, 'a hero without talents fights at full pace');
  // a level-2 warrior with its first point in Weaponmaster gives up a fourteenth of the tree's cut, not all of it
  const w2 = hero('warrior', 2); w2.talents = {}; G.autoTalents(w2, 0); recalcPlayer(w2);
  ok(G.treePoints(w2)[0] === 1 && Math.abs(w2.st.pace - (1 + (TP.warrior[0] - 1) / G.TALENT_REQ[4])) < 1e-9, 'one point brings in a share of a cut: ' + w2.st.pace.toFixed(3));
  const pal = hero('paladin', 2); pal.talents = {}; G.autoTalents(pal, 1); recalcPlayer(pal);
  ok(Math.abs(pal.st.pace - TP.paladin[1]) < 1e-9, 'and a boost is whole from the first point: ' + pal.st.pace.toFixed(3));
  Game.units = [];
}
console.log(bad ? `dual: ${bad} failed` : 'dual: all ok');
process.exit(bad ? 1 : 0);
