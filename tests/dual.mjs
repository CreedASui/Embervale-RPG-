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
console.log(bad ? `dual: ${bad} failed` : 'dual: all ok');
process.exit(bad ? 1 : 0);
