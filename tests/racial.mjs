// Racial traits and the item effects that add talent ranks and critical strike chance.
// Run: node tests/racial.mjs
import { loadGame } from '../tools/load.mjs';

const G = loadGame(['js/core/combat.js', 'js/core/entities.js', 'js/core/events.js', 'js/core/player.js', 'js/core/quests.js', 'js/core/legend.js', 'js/core/angler.js', 'js/core/game.js']);
G.Input = { left: false, right: false, jumpPressed: false };
G.Store.get = (k, f) => f; G.Store.set = () => true;
const { Game, newCharacter, makePlayer, genEquip, makeMob, recalcPlayer, applyTalents, TALENT_BY_ID, TALENTS } = G;
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const hero = (race, cls, L = 20) => {
  const ch = newCharacter('T', race, cls, '#fff', '#000'); ch.level = L;
  Game.mode = 'play'; Game.t = 100; Game.units = []; Game.projectiles = []; Game.ground = []; Game.timers = []; Game.drops = []; Game.fx = []; Game.particles = []; Game.texts = [];
  Game.screen = { id: 'sim', zone: 'greywood' }; Game.screenState = { sim: { dead: {}, gathered: {} } };
  const p = makePlayer(ch); Game.player = p; return p;
};
const mobOf = (arch, p) => { const id = Object.keys(G.MOBS).find((k) => G.MOBS[k].arch === arch); const m = makeMob(id, p.level, p.x + 40, null); m.hp = m.st.maxHp = 1e7; Game.units.push(m); return m; };
const has = (u, id) => u.auras.some((a) => a.id === id);

// orc: a kill enrages, pets hit harder
let p = hero('orc', 'hunter');
G.raceOnKill(p); ok(has(p, 'bloodfury'), 'orc: Warblood after a kill');
const wolf = mobOf('wolf', p);
ok(Math.abs(G.talentDamageMult(p, { kind: 'pet' }, wolf, 'physical', {}) - G.talentDamageMult(hero('elf', 'hunter'), { kind: 'pet' }, wolf, 'physical', {}) - 0.1) < 1e-6, 'orc: Warleader adds 10% to pets');
// undead: a kill feeds, stuns are short, shadow hurts less
p = hero('undead', 'mage'); p.hp = 10; p.res = 0; G.raceOnKill(p);
ok(p.hp > 10 && p.res > 0, 'undead: Devour restores health and mana');
let a = G.addAura(p, { id: 'stun', name: 'S', dur: 4, flags: { stun: 1 }, debuff: 1 }, mobOf('humanoid', p)); ok(a && Math.abs(a.dur - 2) < 1e-6, 'undead: stuns last half as long');
// gnome: slows are short
p = hero('gnome', 'mage'); a = G.addAura(p, { id: 'slow', name: 'S', dur: 6, mods: { speed: 0.5 }, debuff: 1 }, mobOf('humanoid', p)); ok(a && Math.abs(a.dur - 3) < 1e-6, 'gnome: slows last half as long');
// dwarf: stone below 35%
p = hero('dwarf', 'warrior'); p.hp = p.st.maxHp * 0.3; G.raceAfterHurt(p, null, {}); ok(has(p, 'stoneform'), 'dwarf: Granite Skin'); p.auras = []; G.raceAfterHurt(p, null, {}); ok(!has(p, 'stoneform'), 'dwarf: once a minute');
// minotaur: the stomp stuns what is near
p = hero('minotaur', 'warrior'); const near = mobOf('humanoid', p); let stomped = false;
for (let i = 0; i < 200 && !stomped; i++) { G.raceAfterHurt(p, near, { melee: true }); stomped = has(near, 'stun'); }
ok(stomped, 'minotaur: Hoofquake stuns');
// troll: faster, more so when hurt; beasts take more
p = hero('troll', 'warrior'); ok(G.raceHaste(p) === 1.05, 'troll: Fever Pitch'); p.hp = p.st.maxHp * 0.4; ok(G.raceHaste(p) === 1.15, 'troll: faster when hurt');
ok(G.talentDamageMult(p, p, mobOf('wolf', p), 'physical', {}) - G.talentDamageMult(p, p, mobOf('humanoid', p), 'physical', {}) > 0.049, 'troll: Beastbane');
// human and elf
ok(hero('human', 'warrior').st.str === hero('orc', 'warrior').st.str - (G.RACES.orc.base.str - G.RACES.human.base.str) + 1, 'human: +1 to stats');
ok(Math.abs(hero('elf', 'rogue').st.crit - hero('human', 'rogue').st.crit - 0.02 - (G.RACES.elf.base.agi - G.RACES.human.base.agi - 1) * 0.0005) < 1e-6, 'elf: +2% crit');

// item effects: ranks to a talent past its maximum, and critical strike chance
p = hero('human', 'rogue', 30);
const t = TALENT_BY_ID.r_dual;
p.talents = { r_dual: t.max }; applyTalents(p);
const base = p.T.auto;
p.equip.neck = { kind: 'equip', slot: 'neck', q: 4, stats: {}, fx: { tl_r_dual: 1 } }; p.equip.ring = { kind: 'equip', slot: 'ring', q: 4, stats: {}, fx: { tl_r_dual: 1, crit: 0.02 } };
applyTalents(p);
ok(G.talentBonus(p, 'r_dual') === 2 && Math.abs(p.T.auto - base - 2 * t.fx.auto) < 1e-6, 'two pieces lift a talent two ranks past its maximum');
p.equip.ring2 = { kind: 'equip', slot: 'ring', q: 5, stats: {}, fx: { tl_r_dual: 9 } }; applyTalents(p);
ok(G.talentBonus(p, 'r_dual') === G.TALENT_OVER, 'at most five ranks from gear');
const c0 = p.st.crit; p.equip.ring.fx = { tl_r_dual: 1 }; recalcPlayer(p); applyTalents(p); ok(Math.abs(c0 - p.st.crit - 0.02) < 1e-6, 'crit on an item reaches the sheet');
p.talents = {}; applyTalents(p); ok(G.talentBonus(p, 'r_dual') === 0 && !p.T.auto, 'an unlearned talent gets nothing');
ok(G.gearFxLines({ tl_r_dual: 1, crit: 0.02, scrit: 0.01 }).length === 3, 'tooltip lines');
// what drops: every class, talent ranks only for talents with ranks, spells taught by talents included
const seen = { tl: 0, crit: 0, ab: 0, tspell: 0 };
for (const cls of G.CLASS_ORDER) for (let i = 0; i < 400; i++) {
  const it = genEquip({ ilvl: 28, q: 3 + (i % 3), cls, slot: 'chest', rng: G.makeRng(cls + i) });
  const keys = Object.keys(it.fx || {}).filter((k) => !k.startsWith('gx_'));
  // a piece with a secondary suffix (of Vigor, of Evasion...) carries that effect beside the rolled ones
  const side = Object.values(G.SIDE_SUFFIX).find((x) => it.name.endsWith(' ' + x.n));
  const sideKey = side ? Object.keys(side.fx)[0] : null;
  if (side) { ok(it.q === 3 && it.fx[sideKey] != null, `${it.name}: the suffix's effect is there`); seen.side = (seen.side || 0) + 1; }
  const base = it.q >= 4 ? 2 : 1;
  ok(keys.length === base + (side ? 1 : 0) || (side && keys.length === base), `${cls} q${it.q}: ${JSON.stringify(it.fx)}`);
  for (const k of keys) {
    if (k === sideKey) continue;
    if (k.startsWith('tl_')) { seen.tl++; const tt = TALENT_BY_ID[k.slice(3)]; ok(tt && tt.cls === cls && tt.max >= 2 && !tt.spell, 'talent rank on a fitting talent: ' + k); }
    else if (k === 'crit' || k === 'scrit') seen.crit++;
    else { seen.ab++; const id = k.replace(/^[a-z]+_/, ''); if (G.ABIL[id] && G.ABIL[id].talent) seen.tspell++; }
  }
  ok(G.gearFxLines(it.fx).length === Object.keys(it.fx).length, 'every effect has a line: ' + JSON.stringify(it.fx));
}
ok(seen.tl > seen.ab && seen.crit > 0 && seen.tspell > 0 && seen.side > 0, 'mix of effects ' + JSON.stringify(seen));
console.log(bad ? `racial: ${bad} failed` : 'racial: all ok', JSON.stringify(seen));
process.exit(bad ? 1 : 0);
