'use strict';
// Classes and their abilities. Ability `run(c, t)` uses the combat helpers in
// js/core/combat.js; it returns false when it could not be used (cost refunded).
// Power is written against rl(c), the level of the rank the caster has trained
// (js/core/training.js), not the caster's own level.

const R = Math.round;
const mc = (base, per) => (L) => R((base + per * L) * 0.85); // level-scaled mana cost

const SCHOOL_COLOR = {
  physical: '#e8e0d0', holy: '#ffe38a', fire: '#ff8a3a', frost: '#8ad8ff', nature: '#8aee6a',
  shadow: '#b07aff', arcane: '#ff8aff', lightning: '#a8d8ff',
};

const CLASSES = {
  warrior: {
    name: 'Warrior', color: '#c79c6e', res: 'rage', armorType: 'plate',
    weapons: ['sword', 'axe', 'mace', 'greatsword', 'greatmace'], offhand: 'shield', dualOff: ['sword', 'mace', 'axe'], auto: { ranged: false },
    hp0: 30, hpL: 13, mana0: 0, manaL: 0,
    mod: { str: 3, agi: 0, sta: 2, int: -2, spi: 0 },
    growth: { str: 2.6, agi: 1.2, sta: 2.4, int: 0.4, spi: 0.7 },
    prio: ['str', 'sta', 'agi'], role: 'Melee - Tank',
    desc: 'A master of arms who builds Rage by fighting and spends it on brutal strikes. Hard to kill, best in the thick of it.',
    start: { weapon: 'sword', chest: 'plate', legs: 'plate' },
    abilities: [
      {
        id: 'w_blow', name: 'Mighty Blow', icon: ['sword', '#b0402a', '#401010'], lvl: 1, cost: 15, cd: 0, range: 'melee', school: 'physical',
        desc: (c) => `A heavy strike for weapon damage plus ${R(6 + 3 * rl(c))}.`,
        run: (c, t) => { meleeStrike(c, t, { bonus: 6 + 3 * rl(c), noRage: true }); return true; },
      },
      {
        id: 'w_charge', name: 'Skyward Leap', icon: ['boot', '#c08030', '#402010'], lvl: 3, cost: 0, cd: 12, range: 320, minRange: 70, school: 'physical', offGcd: true,
        desc: () => 'Leap high and crash down on an enemy, stunning it for 1.5 sec and generating 15 Rage. Needs some distance.',
        run: (c, t) => { dashTo(c, t); spawnFx('ring', t.x, t.y, { color: '#e0c080', r: 70 }); shake(5); addAura(t, { id: 'stun', name: 'Charged', dur: 1.5, flags: { stun: 1 }, debuff: 1, icon: ['boot', '#c08030', '#402010'] }, c); c.res = Math.min(c.st.maxRes, c.res + 15); c.autoAttack = true; return true; },
      },
      {
        id: 'w_rend', name: 'Bleeding Cut', icon: ['blood', '#a01818', '#300808'], lvl: 5, cost: 10, cd: 0, range: 'melee', school: 'physical',
        desc: (c) => `Wound the target, bleeding it for ${R(8 + 5 * rl(c) + c.st.ap * 0.15)} over 12 sec.`,
        run: (c, t) => {
          const total = 8 + 5 * rl(c) + c.st.ap * 0.15;
          addAura(t, { id: 'rend', name: 'Bleeding Cut', dur: 12, tick: 3, debuff: 1, school: 'physical', perTick: total / 4, icon: ['blood', '#a01818', '#300808'] }, c);
          spawnFx('slash', t.x, t.y - t.h * 0.5, { color: '#d02020' }); return true;
        },
      },
      {
        id: 'w_slam', name: 'Thunder Slam', icon: ['hammer', '#5070c0', '#101830'], lvl: 8, cost: 20, cd: 6, range: 0, school: 'physical',
        desc: (c) => `Slam the ground, dealing ${R(10 + 4 * rl(c) + c.st.ap * 0.1)} to all nearby enemies and slowing them by 40% for 5 sec.`,
        run: (c) => {
          spawnFx('ring', c.x, c.y, { color: '#a0c0ff', r: 120 }); shake(6);
          for (const e of enemiesNear(c, c.x, 120)) {
            spellDamage(c, e, 10 + 4 * rl(c) + c.st.ap * 0.1, 'physical', { canCrit: true });
            addAura(e, { id: 'slow_slam', name: 'Thunderstruck', dur: 5, debuff: 1, mods: { speed: 0.6 }, icon: ['hammer', '#5070c0', '#101830'] }, c);
          }
          return true;
        },
      },
      {
        id: 'w_finish', name: 'Finishing Blow', icon: ['skull', '#c02020', '#200000'], lvl: 12, cost: 15, cd: 0, range: 'melee', school: 'physical',
        desc: (c) => `Only on enemies below ${tal(c, 'exec') ? 35 : 25}% health. Deals ${R(30 + 10 * rl(c))} plus weapon damage and converts extra Rage into more damage.`,
        can: (c, t) => { const th = tal(c, 'exec') ? 0.35 : 0.25; return t.hp / t.st.maxHp > th ? `Target must be below ${th * 100}% health` : null; },
        run: (c, t) => { const extra = Math.min(30, c.res); c.res -= extra; meleeStrike(c, t, { bonus: 30 + 10 * rl(c) + extra * 3, noRage: true }); shake(4); return true; },
      },
      {
        id: 'w_iron', name: 'Unbroken', icon: ['shield', '#909090', '#202020'], lvl: 16, cost: 0, cd: 60, range: 0, school: 'physical', offGcd: true,
        desc: () => 'Refuse to fall: all damage taken is reduced by 50% for 8 sec.',
        run: (c) => { addAura(c, { id: 'ironwill', name: 'Unbroken', dur: 8, mods: { taken: 0.5 }, icon: ['shield', '#909090', '#202020'] }, c); spawnFx('glow', c.x, c.y, { color: '#c0c0c0' }); return true; },
      },
    ],
  },

  paladin: {
    name: 'Dawnknight', color: '#f58cba', res: 'mana', armorType: 'plate',
    weapons: ['mace', 'sword', 'greatsword', 'greatmace'], offhand: 'shield', auto: { ranged: false },
    hp0: 30, hpL: 12, mana0: 40, manaL: 12,
    // each weapon swing restores this share of the mana bar per second of the weapon's speed, so
    // about 2% of the bar a second for any weapon, more with haste (updateAutoAttack)
    swingMana: 0.02,
    mod: { str: 2, agi: 0, sta: 2, int: 0, spi: 1 },
    growth: { str: 2.2, agi: 0.9, sta: 2.2, int: 1.2, spi: 1.1 },
    prio: ['str', 'sta', 'int'], role: 'Melee - Healer',
    desc: 'A knight sworn to the first light of morning. Heavy plate, sun-branded strikes, a lance of light and mending dawn. Very forgiving to play. Weapon blows restore mana.',
    start: { weapon: 'mace', chest: 'plate', legs: 'plate' },
    abilities: [
      {
        id: 'p_strike', name: 'Sunbrand Strike', icon: ['holy', '#e0b040', '#503010'], lvl: 1, cost: mc(8, 2), cd: 5, range: 'melee', school: 'holy',
        desc: (c) => `Brand the enemy with sunfire: weapon damage plus ${R(4 + 3 * rl(c) + c.st.sp * 0.3)} Holy damage.`,
        run: (c, t) => { meleeStrike(c, t, {}); if (t.alive) spellDamage(c, t, 4 + 3 * rl(c) + c.st.sp * 0.3, 'holy', { canCrit: true }); spawnFx('burst', t.x, t.y - t.h * 0.5, { color: SCHOOL_COLOR.holy }); removeAura(c, 'dawnans'); return true; }, // Dawn's Answer is spent on both blows
      },
      {
        id: 'p_heal', name: 'Mending Dawn', icon: ['cross', '#f0d060', '#604010'], lvl: 3, cost: mc(15, 5), cd: 0, cast: 2, range: 0, target: 'self', school: 'holy',
        desc: (c) => `Heals you for ${R(18 + 9 * rl(c) + c.st.sp * 0.9)}.`,
        run: (c) => {
          healUnit(c, c, 18 + 9 * rl(c) + c.st.sp * 0.9);
          if (tal(c, 'dawnAns')) addAura(c, { id: 'dawnans', name: "Dawn's Answer", dur: 8, tal: 'p_intel', desc: 'Your next Sunbrand Strike deals more damage.', icon: ['holy', '#e0b040', '#503010'] }, c);
          return true;
        },
      },
      {
        id: 'p_hammer', name: 'Solar Lance', icon: ['hammer', '#f0d060', '#403010'], lvl: 5, cost: mc(10, 3), cd: 20, range: 300, school: 'holy',
        desc: (c) => `Hurl a lance of sunlight for ${R(6 + 3 * rl(c))} Holy damage, pinning the target in place, stunned, for 3 sec.`,
        run: (c, t) => {
          fireProjectile(c, t, 'holy', (tt) => { spellDamage(c, tt, 6 + 3 * rl(c), 'holy'); addAura(tt, { id: 'stun', name: 'Stunned', dur: 3, flags: { stun: 1 }, debuff: 1, icon: ['hammer', '#f0d060', '#403010'] }, c); });
          return true;
        },
      },
      {
        id: 'p_consec', name: 'Daybreak Circle', icon: ['sun', '#f0c040', '#602000'], lvl: 8, cost: mc(20, 5), cd: 10, range: 0, school: 'holy',
        desc: (c) => `A circle of daybreak burns on the ground around you, dealing ${R((2 + 1.3 * rl(c) + c.st.sp * 0.1) * 8)} Holy damage over 8 sec to enemies standing in it.`,
        run: (c) => { addGroundEffect(c, c.x, { r: 105, dur: 8, tick: 1, color: '#ffe080', fn: (e) => spellDamage(c, e, 2 + 1.3 * rl(c) + c.st.sp * 0.1, 'holy') }); return true; },
      },
      {
        id: 'p_ward', name: 'Aegis of First Light', icon: ['shield', '#fff0a0', '#806020'], lvl: 12, cost: mc(20, 3), cd: 120, range: 0, school: 'holy', offGcd: true,
        desc: () => 'Wrap yourself in the first light of the world: immune to all damage for 6 sec.',
        run: (c) => { addAura(c, { id: 'sacred', name: 'Aegis of First Light', dur: 6, flags: { immune: 1 }, icon: ['shield', '#fff0a0', '#806020'] }, c); return true; },
      },
      {
        id: 'p_zeal', name: 'High Noon', icon: ['star', '#ffd040', '#802000'], lvl: 16, cost: mc(15, 3), cd: 60, range: 0, school: 'holy',
        desc: () => 'Blaze like the noon sun: +25% damage and +25% attack speed for 15 sec, and you heal 2% of your health every 3 sec.',
        run: (c) => { addAura(c, { id: 'zeal', name: 'High Noon', dur: 15, tick: 3, perTickHeal: c.st.maxHp * 0.02, mods: { dmg: 1.25, haste: 1.25 }, icon: ['star', '#ffd040', '#802000'] }, c); spawnFx('glow', c.x, c.y, { color: '#ffd040' }); return true; },
      },
    ],
  },

  hunter: {
    name: 'Hunter', color: '#abd473', res: 'mana', armorType: 'mail',
    weapons: ['bow'], offhand: null, auto: { ranged: true, range: 440, school: 'physical', proj: 'arrow' },
    hp0: 28, hpL: 10, mana0: 40, manaL: 12,
    mod: { str: 0, agi: 3, sta: 1, int: 0, spi: 1 },
    growth: { str: 0.9, agi: 2.6, sta: 1.9, int: 1.1, spi: 1.0 },
    prio: ['agi', 'sta', 'int'], role: 'Ranged - Pet',
    desc: 'A sharpshooter who fights from range with a loyal wolf companion holding enemies off.',
    start: { weapon: 'bow', chest: 'leather', legs: 'leather' },
    abilities: [
      {
        id: 'h_quick', name: 'Quick Shot', icon: ['arrow', '#60a040', '#102010'], lvl: 1, cost: mc(4.5, 1.5), cd: 6, range: 440, school: 'physical',
        desc: (c) => `A fast shot for ranged weapon damage plus ${R(5 + 3 * rl(c))}.`,
        run: (c, t) => { fireProjectile(c, t, 'arrow', (tt) => rangedStrike(c, tt, { bonus: 5 + 3 * rl(c) })); return true; },
      },
      {
        id: 'h_wolf', name: 'Call Wolf', icon: ['wolf', '#907050', '#302010'], lvl: 3, cost: mc(20, 4), cd: 5, cast: 2.5, range: 0, target: 'self', school: 'nature',
        desc: () => 'Summon your wolf companion, or bring it back to full health. It fights at your side and draws enemies to itself.',
        run: (c) => { summonPet(c, 'wolf'); return true; },
      },
      {
        id: 'h_venom', name: 'Venom Arrow', icon: ['drop', '#40b030', '#103010'], lvl: 5, cost: mc(7.5, 2.25), cd: 0, range: 440, school: 'nature',
        desc: (c) => `Poison the target for ${R(10 + 6 * rl(c) + c.st.rap * 0.15)} Nature damage over 15 sec.`,
        run: (c, t) => { fireProjectile(c, t, 'arrowg', (tt) => addAura(tt, { id: 'venom', name: 'Venom Arrow', dur: 15, tick: 3, debuff: 1, school: 'nature', perTick: (10 + 6 * rl(c) + c.st.rap * 0.15) / 5, icon: ['drop', '#40b030', '#103010'] }, c)); return true; },
      },
      {
        id: 'h_hobble', name: 'Bola Shot', icon: ['boot', '#8080c0', '#101030'], lvl: 8, cost: mc(10, 2), cd: 10, range: 440, school: 'physical',
        desc: (c) => `Throw weighted cords that deal ${R(4 + 2 * rl(c))} damage and tangle the target's legs, rooting it for 3 sec.`,
        run: (c, t) => { fireProjectile(c, t, 'arrow', (tt) => { spellDamage(c, tt, 4 + 2 * rl(c), 'physical'); addAura(tt, { id: 'root', name: 'Tangled', dur: 3, debuff: 1, flags: { root: 1 }, icon: ['boot', '#8080c0', '#101030'] }, c); }); return true; },
      },
      {
        id: 'h_volley', name: 'Volley Burst', icon: ['burst', '#c0a040', '#302000'], lvl: 12, cost: mc(15, 3.75), cd: 8, range: 440, school: 'physical',
        desc: (c) => `Fire at up to 3 enemies in front of you, each arrow dealing 80% weapon damage plus ${R(4 + 2 * rl(c))}.`,
        run: (c, t) => {
          const list = [t, ...foesAhead(c,440).filter(e => e !== t).sort((a,b) => Math.abs(a.x-t.x)-Math.abs(b.x-t.x))].slice(0, 3);
          list.forEach((e, i) => setTimeout0(i * 0.08, () => canAct(c) && e.alive && fireProjectile(c, e, 'arrow', (tt) => rangedStrike(c, tt, { mult: 0.8, bonus: 4 + 2 * rl(c) }))));
          return true;
        },
      },
      {
        id: 'h_focus', name: 'Falconsight', icon: ['eye', '#e0c060', '#403000'], lvl: 16, cost: mc(15, 2), cd: 60, range: 0, school: 'physical', offGcd: true,
        desc: () => 'See as the falcon sees: +40% attack speed and +15% movement speed for 12 sec.',
        run: (c) => { addAura(c, { id: 'hawk', name: 'Falconsight', dur: 12, mods: { haste: 1.4, speed: 1.15 }, icon: ['eye', '#e0c060', '#403000'] }, c); return true; },
      },
    ],
  },

  rogue: {
    name: 'Rogue', color: '#fff569', res: 'energy', armorType: 'leather',
    weapons: ['dagger', 'sword', 'mace'], offhand: null, dualOff: ['dagger', 'sword', 'mace'], auto: { ranged: false },
    hp0: 30, hpL: 11.5, mana0: 0, manaL: 0,
    mod: { str: 1, agi: 3, sta: 1, int: 0, spi: 0 },
    growth: { str: 1.2, agi: 2.7, sta: 1.8, int: 0.6, spi: 0.7 },
    prio: ['agi', 'sta', 'str'], role: 'Melee - Burst',
    desc: 'A blade in the dark. Builds combo points with strikes, then spends them on finishers. Can vanish into the shadows.',
    start: { weapon: 'dagger', chest: 'leather', legs: 'leather' },
    abilities: [
      {
        id: 'r_gouge', name: 'Gouging Strike', icon: ['dagger', '#c0c0c0', '#303030'], lvl: 1, cost: 40, cd: 0, range: 'melee', school: 'physical',
        desc: (c) => `Strike for weapon damage plus ${R(3 + 2.5 * rl(c))}. Awards 1 combo point (3 from Smoke Veil, with double damage).`,
        run: (c, t) => {
          const amb = hasFlag(c, 'stealth');
          if (meleeStrike(c, t, { bonus: 3 + 2.5 * rl(c), mult: amb ? 2 : 1 }) > 0) removeAura(t, 'pinned'); // Pinned Prey is spent on a blow that lands
          addCombo(c, amb ? 3 : 1); return true;
        },
      },
      {
        id: 'r_gut', name: 'Gut', icon: ['blood', '#e0c020', '#402000'], lvl: 3, cost: 35, cd: 0, range: 'melee', school: 'physical', finisher: true,
        desc: (c) => `Finisher. Deals ${R(6 + 3.5 * rl(c) + c.st.ap * 0.07)} damage per combo point.`,
        can: (c) => (c.cp < 1 ? 'No combo points' : null),
        run: (c, t) => { const cp = c.cp; c.cp = 0; spellDamage(c, t, (6 + 3.5 * rl(c) + c.st.ap * 0.07) * cp, 'physical', { canCrit: true, melee: true }); spawnFx('slash', t.x, t.y - t.h * 0.5, { color: '#ffe060' }); return true; },
      },
      {
        id: 'r_shroud', name: 'Smoke Veil', icon: ['moon', '#6050a0', '#100820'], lvl: 5, cost: 0, cd: 8, range: 0, school: 'shadow', outOfCombat: true,
        desc: () => 'Vanish in a puff of smoke. Enemies of your level or lower let you pass, even right by them; higher ones notice you only if you walk into them. Press again to step out of it. Your next Gouging Strike deals double damage. Move 30% slower.',
        run: (c) => { addAura(c, { id: 'stealth', name: 'Smoke Veil', dur: 600, flags: { stealth: 1 }, mods: { speed: 0.7 }, icon: ['moon', '#6050a0', '#100820'] }, c); c.autoAttack = false; return true; },
      },
      {
        id: 'r_knee', name: 'Pinning Shuriken', icon: ['fist', '#c08040', '#301000'], lvl: 8, cost: 25, cd: 15, range: 320, school: 'physical', finisher: true,
        desc: () => 'Finisher, from range. A thrown star pins the target, stunning it for 1 sec plus 0.5 sec per combo point.',
        can: (c) => (c.cp < 1 ? 'No combo points' : null),
        run: (c, t) => {
          const cp = c.cp; c.cp = 0;
          fireProjectile(c, t, 'arrowg', (tt) => {
            addAura(tt, { id: 'stun', name: 'Pinned', dur: 1 + 0.5 * cp, flags: { stun: 1 }, debuff: 1, icon: ['fist', '#c08040', '#301000'] }, c);
            if (tal(c, 'pinned')) addAura(tt, { id: 'pinned', name: 'Pinned Prey', dur: 6, debuff: 1, tal: 'r_knee', desc: 'The next Gouging Strike from the rogue who pinned it is a critical hit.', icon: ['dagger', '#c0c0c0', '#303030'] }, c);
            spawnFx('burst', tt.x, tt.y - tt.h * 0.4, { color: '#ffffff' });
          });
          return true;
        },
      },
      {
        id: 'r_whirl', name: 'Blade Gyre', icon: ['swirl', '#d0d0d0', '#202020'], lvl: 12, cost: 30, cd: 6, range: 0, school: 'physical',
        desc: () => 'Spin, hitting all nearby enemies for 70% weapon damage. Awards 1 combo point.',
        run: (c) => {
          const foes = enemiesNear(c, c.x, 100);
          if (!(c.act && c.act.m.whirl)) spawnFx('ring', c.x, c.y - 30, { color: '#e0e0e0', r: 100 }); // a whirl shows only its blades
          for (const e of foes) meleeStrike(c, e, { mult: 0.7, ignoreRange: true });
          if (foes.length) addCombo(c, 1);
          return true;
        },
      },
      {
        id: 'r_blur', name: 'Blur', icon: ['wind', '#a0a0ff', '#101040'], lvl: 16, cost: 0, cd: 60, range: 0, school: 'physical', offGcd: true,
        desc: () => '+50% dodge chance, 20% less damage taken and +30% movement speed for 10 sec.',
        run: (c) => { addAura(c, { id: 'blur', name: 'Blur', dur: 10, mods: { dodge: 0.5, speed: 1.3, taken: 0.8 }, icon: ['wind', '#a0a0ff', '#101040'] }, c); return true; },
      },
    ],
  },

  priest: {
    name: 'Priest', color: '#f0f0f0', res: 'mana', armorType: 'cloth',
    weapons: ['staff', 'mace', 'dagger', 'sword'], offhand: 'orb', auto: { ranged: true, range: 360, school: 'holy', proj: 'holy' },
    hp0: 26, hpL: 10.5, mana0: 60, manaL: 18, spellMult: 1.25,
    mod: { str: 0, agi: 0, sta: 0, int: 2, spi: 3 },
    growth: { str: 0.4, agi: 0.6, sta: 1.4, int: 2.4, spi: 2.4 },
    prio: ['int', 'spi', 'sta'], role: 'Caster - Healer',
    desc: 'Wields both holy light and shadow. Shields and heals itself through long fights, and wears enemies down with curses.',
    start: { weapon: 'staff', chest: 'cloth', legs: 'cloth' },
    abilities: [
      {
        id: 'pr_bolt', name: 'Hallowed Bolt', icon: ['holy', '#fff0b0', '#806020'], lvl: 1, cost: mc(12, 4), cd: 0, cast: 2, range: 380, school: 'holy',
        desc: (c) => `Smite an enemy for ${R(7 + 4.5 * rl(c) + c.st.sp * 0.45)} Holy damage.`,
        run: (c, t) => { fireProjectile(c, t, 'holy', (tt) => spellDamage(c, tt, 7 + 4.5 * rl(c) + c.st.sp * 0.45, 'holy', { canCrit: true })); return true; },
      },
      {
        id: 'pr_mend', name: 'Mend', icon: ['heart', '#ffe0a0', '#804020'], lvl: 3, cost: mc(15, 5), cd: 0, cast: 2, range: 0, target: 'self', school: 'holy',
        desc: (c) => `Heals you for ${R(16 + 9 * rl(c) + c.st.sp * 0.9)}.`,
        run: (c) => { healUnit(c, c, 16 + 9 * rl(c) + c.st.sp * 0.9); return true; },
      },
      {
        id: 'pr_blight', name: 'Shadow Blight', icon: ['skull', '#8040c0', '#200830'], lvl: 4, cost: mc(12, 3), cd: 0, range: 380, school: 'shadow',
        desc: (c) => `Afflict the target with ${R(12 + 7 * rl(c) + c.st.sp * 0.5)} Shadow damage over 18 sec.`,
        run: (c, t) => { addAura(t, { id: 'blight', name: 'Shadow Blight', dur: 18, tick: 3, debuff: 1, school: 'shadow', perTick: (12 + 7 * rl(c) + c.st.sp * 0.5) / 6, icon: ['skull', '#8040c0', '#200830'] }, c); spawnFx('burst', t.x, t.y - t.h * 0.5, { color: SCHOOL_COLOR.shadow }); return true; },
      },
      {
        id: 'pr_ward', name: 'Ward of Faith', icon: ['shield', '#fff8d0', '#706030'], lvl: 5, cost: mc(15, 4), cd: 12, range: 0, target: 'self', school: 'holy', offGcd: true,
        desc: (c) => `Shield yourself, absorbing ${R(14 + 8 * rl(c) + c.st.sp * 0.6)} damage for 20 sec.`,
        run: (c) => { addAura(c, { id: 'pw_ward', name: 'Ward of Faith', dur: 20, absorb: 14 + 8 * rl(c) + c.st.sp * 0.6, icon: ['shield', '#fff8d0', '#706030'] }, c); return true; },
      },
      {
        id: 'pr_terrify', name: 'Sanctuary Bell', icon: ['eye', '#a040e0', '#200030'], lvl: 12, cost: mc(15, 3), cd: 30, range: 0, school: 'holy',
        desc: () => 'Ring a bell of pure light. Nearby enemies are stunned for 3 sec by its toll.',
        run: (c) => { spawnFx('ring', c.x, c.y - 30, { color: '#ffe8a0', r: 130 }); shake(3); for (const e of enemiesNear(c, c.x, 130)) addAura(e, { id: 'stun', name: 'Tolled', dur: 3, flags: { stun: 1 }, debuff: 1, icon: ['eye', '#a040e0', '#200030'] }, c); return true; },
      },
      {
        id: 'pr_spike', name: 'Psyche Lance', icon: ['bolt', '#c060ff', '#300040'], lvl: 16, cost: mc(20, 5), cd: 8, cast: 1.5, range: 380, school: 'shadow',
        desc: (c) => `Pierce the target's mind for ${R(15 + 7 * rl(c) + c.st.sp * 0.6)} Shadow damage.`,
        run: (c, t) => { fireProjectile(c, t, 'shadow', (tt) => spellDamage(c, tt, 15 + 7 * rl(c) + c.st.sp * 0.6, 'shadow', { canCrit: true })); return true; },
      },
    ],
  },

  shaman: {
    name: 'Stormcaller', color: '#2f8fe0', res: 'mana', armorType: 'mail',
    weapons: ['mace', 'axe', 'greatmace', 'staff'], offhand: 'shield', auto: { ranged: false },
    hp0: 28, hpL: 11, mana0: 50, manaL: 15,
    mod: { str: 1, agi: 0, sta: 1, int: 1, spi: 2 },
    growth: { str: 1.6, agi: 0.9, sta: 2.0, int: 1.8, spi: 1.5 },
    prio: ['int', 'str', 'sta'], role: 'Hybrid - Totems',
    desc: 'Commands wind, rain and thunder. Hurls bolts of lightning, raises a storm pylon, mends with rain and fights well in mail.',
    start: { weapon: 'mace', chest: 'leather', legs: 'leather' },
    abilities: [
      {
        id: 's_bolt', name: 'Lightning Bolt', icon: ['bolt', '#80c0ff', '#102040'], lvl: 1, cost: mc(9.5, 3.2), cd: 0, cast: 2, range: 380, school: 'nature',
        desc: (c) => `Hurl a bolt of lightning at an enemy for ${R(7 + 4.6 * rl(c) + c.st.sp * 0.52)} Nature damage.`,
        run: (c, t) => { fireProjectile(c, t, 'bolt', (tt) => spellDamage(c, tt, 7 + 4.6 * rl(c) + c.st.sp * 0.52, 'nature', { canCrit: true })); return true; },
      },
      {
        id: 's_jolt', name: 'Gale Snap', icon: ['fist', '#a08040', '#302010'], lvl: 3, cost: mc(9, 2.7), cd: 6, range: 300, school: 'nature',
        desc: (c) => `A snapping gust strikes the target for ${R(5 + 3 * rl(c) + c.st.sp * 0.3)} Nature damage and breaks its spell. A guarded foe's spell runs on, but its guard takes a heavy blow.`,
        run: (c, t) => { spawnFx('burst', t.x, t.y - t.h * 0.3, { color: '#d0f0ff' }); spellDamage(c, t, 5 + 3 * rl(c) + c.st.sp * 0.3, 'nature', { canCrit: true }); interruptUnit(t); return true; },
      },
      {
        id: 's_strike', name: 'Stormcleave', icon: ['hammer', '#80c0ff', '#102040'], lvl: 4, cost: mc(9, 3), cd: 6, range: 'melee', school: 'nature',
        desc: (c) => `Strike with a weapon charged by the storm: weapon damage plus ${R(4 + 3 * rl(c) + c.st.sp * 0.3)} Nature damage. Gale Flurry makes the swing hit harder.`,
        run: (c, t) => { meleeStrike(c, t, {}); if (t.alive) spellDamage(c, t, 4 + 3 * rl(c) + c.st.sp * 0.3, 'nature', { canCrit: true }); spawnFx('lightning', t.x, t.y - t.h - 60, { tx: t.x, ty: t.y - t.h * 0.5 }); return true; },
      },
      {
        id: 's_heal', name: 'Rainmend', icon: ['drop', '#40a0ff', '#082040'], lvl: 5, cost: mc(18, 5), cd: 0, cast: 2.5, range: 0, target: 'self', school: 'nature',
        desc: (c) => `A warm rain heals you for ${R(20 + 10 * rl(c) + c.st.sp * 0.9)}.`,
        run: (c) => { healUnit(c, c, 20 + 10 * rl(c) + c.st.sp * 0.9); return true; },
      },
      {
        id: 's_totem', name: 'Storm Pylon', icon: ['totem', '#ff7030', '#401000'], lvl: 8, cost: mc(15, 4), cd: 20, range: 0, school: 'nature',
        desc: (c) => `Raise a crackling stone pylon that strikes enemies within range with lightning for 20 sec, ${R(4 + 2.4 * rl(c) + c.st.sp * 0.15)} damage per strike.`,
        run: (c) => { summonTotem(c); return true; },
      },
      {
        id: 's_static', name: 'Thundermantle', icon: ['swirl', '#80d0ff', '#102040'], lvl: 12, cost: mc(12, 2), cd: 0, range: 0, school: 'nature',
        desc: (c) => `Wrap yourself in a mantle of thunder for 5 min, 3 charges. Melee attackers take ${R(5 + 2.5 * rl(c) + c.st.sp * 0.2)} Nature damage, using a charge.`,
        run: (c) => { addAura(c, { id: 'static', name: 'Thundermantle', dur: 300, charges: 3, thorns: 5 + 2.5 * rl(c) + c.st.sp * 0.2, icon: ['swirl', '#80d0ff', '#102040'] }, c); return true; },
      },
      {
        id: 's_fork', name: 'Skyfall Chain', icon: ['bolt', '#c0e0ff', '#203060'], lvl: 16, cost: mc(16.2, 3.8), cd: 6, cast: 2, range: 380, school: 'nature',
        desc: (c) => `Lightning falls from the sky and leaps between up to 3 enemies, ${R(8 + 5 * rl(c) + c.st.sp * 0.5)} Nature damage to the first and 30% less per leap.`,
        run: (c, t) => {
          let src = { x: c.x + c.facing * 14, y: c.y - 44 }, amt = 8 + 5 * rl(c) + c.st.sp * 0.5;
          // Each leap originates at the last victim. Never cross an empty gap or hit twice.
          const seen = new Set();
          for (let e = t; e && seen.size < 3;) {
            seen.add(e);
            spawnFx('lightning', src.x, src.y, { tx:e.x, ty:e.y-e.h*.5 });
            spellDamage(c,e,amt,'nature',{canCrit:true});
            src = { x:e.x, y:e.y-e.h*.5 };
            amt *= .7;
            e = enemiesNear(c,e.x,200,0,e).find(u => !seen.has(u) && Math.abs(u.x-src.x) <= 200);
          }
          return true;
        },
      },
    ],
  },

  mage: {
    name: 'Mage', color: '#69ccf0', res: 'mana', armorType: 'cloth',
    weapons: ['staff', 'sword', 'dagger', 'mace'], offhand: 'orb', auto: { ranged: true, range: 360, school: 'arcane', proj: 'arcane' },
    hp0: 26, hpL: 10.5, mana0: 60, manaL: 18, spellMult: 1.3,
    mod: { str: 0, agi: 0, sta: 0, int: 3, spi: 2 },
    growth: { str: 0.4, agi: 0.6, sta: 1.4, int: 2.7, spi: 2.0 },
    prio: ['int', 'sta', 'spi'], role: 'Caster - Burst',
    desc: 'Commands fire, frost and arcane. Fragile, but roots and slows let it keep enemies at a distance while it burns them down.',
    start: { weapon: 'staff', chest: 'cloth', legs: 'cloth' },
    abilities: [
      {
        id: 'm_fire', name: 'Fireball', icon: ['flame', '#ff8020', '#501000'], lvl: 1, cost: mc(15, 4.5), cd: 0, cast: 2.5, range: 420, school: 'fire',
        desc: (c) => `Hurl a ball of fire for ${R(8 + 5 * rl(c) + c.st.sp * 0.5)} Fire damage, plus ${R(2 + rl(c))} burning over 4 sec.`,
        run: (c, t) => { fireProjectile(c, t, 'fire', (tt) => { spellDamage(c, tt, 8 + 5 * rl(c) + c.st.sp * 0.5, 'fire', { canCrit: true }); addAura(tt, { id: 'burn', name: 'Burning', dur: 4, tick: 2, debuff: 1, school: 'fire', perTick: (2 + rl(c)) / 2, icon: ['flame', '#ff8020', '#501000'] }, c); }); return true; },
      },
      {
        id: 'm_frost', name: 'Frost Lance', icon: ['frost', '#80d0ff', '#102050'], lvl: 3, cost: mc(13, 4), cd: 0, cast: 2, range: 420, school: 'frost',
        desc: (c) => `Deals ${R(6 + 4 * rl(c) + c.st.sp * 0.42)} Frost damage and slows the target by 40% for 5 sec.`,
        run: (c, t) => { fireProjectile(c, t, 'frost', (tt) => { spellDamage(c, tt, 6 + 4 * rl(c) + c.st.sp * 0.42, 'frost', { canCrit: true }); addAura(tt, { id: 'chill', name: 'Chilled', dur: 5, debuff: 1, mods: { speed: 0.6 }, icon: ['frost', '#80d0ff', '#102050'] }, c); }); return true; },
      },
      {
        id: 'm_ring', name: 'Ice Ring', icon: ['frost', '#c0f0ff', '#2060a0'], lvl: 5, cost: mc(15, 3), cd: 20, range: 0, school: 'frost', offGcd: false,
        desc: (c) => `Freeze nearby enemies in place for 5 sec, dealing ${R(2 + rl(c))} Frost damage, and wrap yourself in ice that absorbs ${R(10 + 6 * rl(c) + c.st.sp * 0.5)} damage.`,
        run: (c) => {
          spawnFx('ring', c.x, c.y, { color: '#c0f0ff', r: 125 });
          for (const e of enemiesNear(c, c.x, 125)) { spellDamage(c, e, 2 + rl(c), 'frost'); addAura(e, { id: 'root', name: 'Frozen', dur: 5, flags: { root: 1 }, debuff: 1, breakDmg: 0.25, icon: ['frost', '#c0f0ff', '#2060a0'] }, c); }
          addAura(c, { id: 'icebarrier', name: 'Rimeguard', dur: 15, absorb: 10 + 6 * rl(c) + c.st.sp * 0.5, icon: ['frost', '#c0f0ff', '#2060a0'] }, c);
          return true;
        },
      },
      {
        id: 'm_burst', name: 'Arcane Burst', icon: ['star', '#ff80ff', '#400040'], lvl: 8, cost: mc(20, 5), cd: 3, range: 0, school: 'arcane',
        desc: (c) => `Release a wave of arcane energy, dealing ${R(6 + 3.4 * rl(c) + c.st.sp * 0.28)} Arcane damage to nearby enemies.`,
        run: (c) => { spawnFx('ring', c.x, c.y - 30, { color: '#ff90ff', r: 115 }); for (const e of enemiesNear(c, c.x, 115)) spellDamage(c, e, 6 + 3.4 * rl(c) + c.st.sp * 0.28, 'arcane', { canCrit: true }); return true; },
      },
      {
        id: 'm_blink', name: 'Rift Step', icon: ['wind', '#d0a0ff', '#300050'], lvl: 12, cost: mc(10, 2), cd: 15, range: 0, school: 'arcane', offGcd: true, ignoreCC: true,
        desc: () => 'Step through a rift 220 yards forward, breaking stuns and roots.',
        run: (c) => { blinkUnit(c, 220); return true; },
      },
      {
        id: 'm_meteor', name: 'Meteor', icon: ['meteor', '#ff6020', '#300000'], lvl: 16, cost: mc(35, 7), cd: 10, cast: 3.5, range: 420, school: 'fire',
        desc: (c) => `Call down a meteor for ${R(25 + 10 * rl(c) + c.st.sp * 1.0)} Fire damage to the target and half that to enemies near it.`,
        run: (c, t) => {
          fireProjectile(c, t, 'meteor', (tt) => {
            const base = 25 + 10 * rl(c) + c.st.sp * 1.0; shake(8);
            spellDamage(c, tt, base, 'fire', { canCrit: true });
            for (const e of enemiesNear(c, tt.x, 110, 0, tt)) if (e !== tt) spellDamage(c, e, base * 0.5, 'fire');
            spawnFx('ring', tt.x, tt.y, { color: '#ff8030', r: 110 });
          }, { fromSky: true });
          return true;
        },
      },
    ],
  },

  warlock: {
    name: 'Necromancer', color: '#9482c9', res: 'mana', armorType: 'cloth',
    weapons: ['staff', 'dagger', 'sword', 'mace'], offhand: 'orb', auto: { ranged: true, range: 360, school: 'shadow', proj: 'shadow' },
    hp0: 24, hpL: 10, mana0: 60, manaL: 17, spellMult: 1.2,
    mod: { str: 0, agi: 0, sta: 1, int: 2, spi: 2 },
    growth: { str: 0.5, agi: 0.6, sta: 1.7, int: 2.4, spi: 2.0 },
    prio: ['int', 'sta', 'spi'], role: 'Caster - Minion',
    desc: 'Master of bone and grave. Raises a skeleton to fight at its side, rots enemies from within and drains their souls to stay alive.',
    start: { weapon: 'staff', chest: 'cloth', legs: 'cloth' },
    abilities: [
      {
        id: 'wl_bolt', name: 'Bone Lance', icon: ['skull', '#9050e0', '#200040'], lvl: 1, cost: mc(14, 4.5), cd: 0, cast: 2.5, range: 400, school: 'shadow',
        desc: (c) => `Launch a shard of cursed bone for ${R(8 + 5 * rl(c) + c.st.sp * 0.5)} Shadow damage.`,
        run: (c, t) => { fireProjectile(c, t, 'shadow', (tt) => spellDamage(c, tt, 8 + 5 * rl(c) + c.st.sp * 0.5, 'shadow', { canCrit: true })); return true; },
      },
      {
        id: 'wl_imp', name: 'Stir the Bones', icon: ['imp', '#ff6020', '#400800'], lvl: 3, cost: mc(20, 4), cd: 5, cast: 3, range: 0, target: 'self', school: 'shadow',
        desc: () => 'Raise a skeleton warrior that fights at your side and draws enemies to itself, or mend it to full health.',
        run: (c) => { summonPet(c, 'skeleton'); return true; },
      },
      {
        id: 'wl_curse', name: 'Grave Rot', icon: ['eye', '#60a020', '#102000'], lvl: 5, cost: mc(12, 3), cd: 0, range: 400, school: 'shadow',
        desc: (c) => `Rot the target from within for ${R(14 + 8 * rl(c) + c.st.sp * 0.6)} Shadow damage over 18 sec.`,
        run: (c, t) => { addAura(t, { id: 'wither', name: 'Grave Rot', dur: 18, tick: 3, debuff: 1, school: 'shadow', perTick: (14 + 8 * rl(c) + c.st.sp * 0.6) / 6, icon: ['eye', '#60a020', '#102000'] }, c); spawnFx('burst', t.x, t.y - t.h * 0.5, { color: '#80c040' }); return true; },
      },
      {
        id: 'wl_siphon', name: 'Grave Draught', icon: ['blood', '#c02060', '#300010'], lvl: 8, cost: mc(15, 4), cd: 10, range: 400, school: 'shadow',
        desc: (c) => `Tear ${R(6 + 4 * rl(c) + c.st.sp * 0.35)} health from the target's soul and heal yourself for the same.`,
        run: (c, t) => { spawnFx('drain', t.x, t.y - t.h * 0.5, { tx: c.x, ty: c.y - 30, color: '#e03060' }); const d = spellDamage(c, t, 6 + 4 * rl(c) + c.st.sp * 0.35, 'shadow', { canCrit: true }); if (d > 0) healUnit(c, c, d); return true; },
      },
      {
        id: 'wl_dread', name: 'Wail of the Dead', icon: ['eye', '#c040c0', '#300030'], lvl: 12, cost: mc(12, 3), cd: 20, cast: 1.5, range: 400, school: 'shadow',
        desc: () => 'The wail of the dead sends the target fleeing for 6 sec. Heavy damage may break the effect.',
        run: (c, t) => { addAura(t, { id: 'fear', name: 'Wail of the Dead', dur: 6, flags: { fear: 1 }, debuff: 1, fearFrom: c, breakDmg: 0.3, icon: ['eye', '#c040c0', '#300030'] }, c); return true; },
      },
      {
        id: 'wl_rain', name: 'Bone Hail', icon: ['meteor', '#ff4000', '#200000'], lvl: 16, cost: mc(30, 6), cd: 12, range: 400, school: 'shadow',
        desc: (c) => `Shards of bone hail down around the target for 3 sec, dealing ${R(6 + 3.2 * rl(c) + c.st.sp * 0.26)} Shadow damage each second to enemies there.`,
        run: (c, t) => { addGroundEffect(c, t.x, { at: t, r: 120, dur: 3, tick: 1, color: '#c8a0ff', rain: true, fn: (e) => spellDamage(c, e, 6 + 3.2 * rl(c) + c.st.sp * 0.26, 'shadow') }); return true; },
      },
    ],
  },

  druid: {
    name: 'Wildwarden', color: '#ff7d0a', res: 'mana', armorType: 'leather',
    weapons: ['staff', 'mace', 'dagger', 'sword'], offhand: 'orb', auto: { ranged: false },
    hp0: 30, hpL: 12, mana0: 55, manaL: 16, spellMult: 1.5,
    mod: { str: 1, agi: 0, sta: 0, int: 2, spi: 2 },
    growth: { str: 1.3, agi: 1.0, sta: 1.8, int: 2.0, spi: 1.8 },
    prio: ['int', 'sta', 'agi'], role: 'Hybrid - Shapeshifter',
    desc: 'Warden of the wild places. Throws thorns and starlight, heals with living bloom, and can become a walking elderbark treant.',
    start: { weapon: 'staff', chest: 'leather', legs: 'leather' },
    abilities: [
      {
        id: 'd_thorn', name: 'Thornshot', icon: ['leaf', '#60c040', '#103000'], lvl: 1, cost: mc(12, 4), cd: 0, cast: 2, range: 380, school: 'nature',
        desc: (c) => `Hurl a bolt of thorns for ${R(7 + 4.5 * rl(c) + c.st.sp * 0.5)} Nature damage.`,
        run: (c, t) => { fireProjectile(c, t, 'nature', (tt) => spellDamage(c, tt, 7 + 4.5 * rl(c) + c.st.sp * 0.5, 'nature', { canCrit: true })); return true; },
      },
      {
        id: 'd_bloom', name: 'Verdant Bloom', icon: ['leaf', '#a0ff80', '#205010'], lvl: 3, cost: mc(14, 4), cd: 0, range: 0, target: 'self', school: 'nature',
        desc: (c) => `Heals you for ${R(20 + 10 * rl(c) + c.st.sp * 0.9)} over 12 sec.`,
        run: (c) => { addAura(c, { id: 'bloom', name: 'Verdant Bloom', dur: 12, tick: 2, perTickHeal: (20 + 10 * rl(c) + c.st.sp * 0.9) / 6, icon: ['leaf', '#a0ff80', '#205010'] }, c); spawnFx('glow', c.x, c.y, { color: '#80ff60' }); return true; },
      },
      {
        id: 'd_moon', name: 'Starseed', icon: ['moon', '#c0a0ff', '#201040'], lvl: 5, cost: mc(10, 3), cd: 0, range: 380, school: 'arcane',
        desc: (c) => `Plant a seed of starlight in the enemy for ${R(4 + 2 * rl(c) + c.st.sp * 0.2)} Arcane damage, and it burns for ${R(6 + 3 * rl(c) + c.st.sp * 0.25)} more over 12 sec.`,
        run: (c, t) => { spawnFx('beam', t.x, t.y, { color: '#d0b0ff' }); spellDamage(c, t, 4 + 2 * rl(c) + c.st.sp * 0.2, 'arcane', { canCrit: true }); addAura(t, { id: 'moonbeam', name: 'Starseed', dur: 12, tick: 3, debuff: 1, school: 'arcane', perTick: (6 + 3 * rl(c) + c.st.sp * 0.25) / 4, icon: ['moon', '#c0a0ff', '#201040'] }, c); return true; },
      },
      {
        id: 'd_bear', name: 'Elderbark Form', icon: ['paw', '#8a5a30', '#201008'], lvl: 8, cost: mc(20, 2), cd: 1.5, range: 0, school: 'nature', toggle: true,
        desc: () => 'Become a walking treant of ironbark: armor x3, +30% maximum health, and your branches hit much harder. Casting any other spell turns you back.',
        run: (c) => { setForm(c, c.form === 'bear' ? null : 'bear'); return true; },
      },
      {
        id: 'd_vines', name: 'Bramble Snare', icon: ['vine', '#40a020', '#102000'], lvl: 12, cost: mc(15, 3), cd: 15, cast: 1.5, range: 380, school: 'nature',
        desc: (c) => `Brambles burst from the ground and hold the target for 6 sec, dealing ${R(6 + 3 * rl(c))} Nature damage over the duration.`,
        run: (c, t) => { addAura(t, { id: 'root', name: 'Bramble Snare', dur: 6, tick: 2, flags: { root: 1 }, debuff: 1, school: 'nature', perTick: (6 + 3 * rl(c)) / 3, icon: ['vine', '#40a020', '#102000'] }, c); return true; },
      },
      {
        id: 'd_tempest', name: 'Spirit Stampede', icon: ['wind', '#80e0a0', '#103020'], lvl: 16, cost: mc(30, 6), cd: 15, range: 0, school: 'nature',
        desc: (c) => `Call a stampede of spirit beasts through nearby enemies, dealing ${R(12 + 5 * rl(c) + c.st.sp * 0.4)} Nature damage and slowing them by 50%.`,
        run: (c) => { spawnFx('ring', c.x, c.y - 30, { color: '#a0ffc0', r: 135 }); shake(5); for (const e of enemiesNear(c, c.x, 135)) { spellDamage(c, e, 12 + 5 * rl(c) + c.st.sp * 0.4, 'nature', { canCrit: true }); addAura(e, { id: 'tempest', name: 'Spirit Stampede', dur: 5, debuff: 1, mods: { speed: 0.5 }, icon: ['wind', '#80e0a0', '#103020'] }, c); } return true; },
      },
    ],
  },
};

const CLASS_ORDER = ['warrior', 'paladin', 'hunter', 'rogue', 'priest', 'shaman', 'mage', 'warlock', 'druid'];

const ABIL = {};
for (const k of CLASS_ORDER) for (const a of CLASSES[k].abilities) { a.cls = k; ABIL[a.id] = a; }

function abilityCost(a, L) { return typeof a.cost === 'function' ? a.cost(L) : a.cost || 0; }
