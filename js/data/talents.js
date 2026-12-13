'use strict';
// Talent trees. Every class has three trees; row n opens once TALENT_REQ[n]
// points are spent in that tree:
//   row 0: two talents, open from the start
//   row 1: two talents (5 points)
//   row 2: two talents, and a hero takes one of them (t.pick; 10 points): in most trees
//          one side hits harder and the other keeps you standing (switchPick trades them)
//   row 3: one capstone (13 points: rows 0-1 and the row 2 choice)
//   row 4: a talent that teaches a new spell and a 2-rank talent (14 points, js/data/deep.js)
//   row 5: a mastery that changes how that spell plays (16 points, js/data/deep.js)
// A character earns one point per level from 2 to 30 (29 points): a full tree
// is 18, and the other 11 fill a second tree's first two rows. A hero holds one
// capstone (talentBlock, talentsValid in js/core/talents.js), so that second tree
// stops short of its capstone even when two half trees would have the points for both.
//
// `fx` maps an effect key to its value per rank; js/core/talents.js sums them
// into p.T and the stat/combat code reads p.T. Keys:
//   str agi sta int spi hp armor mana ap ....... percent (0.05 = +5%)
//   crit scrit dodge ........................... added chance
//   haste speed regen energy rage heal absorb .. percent
//   taken ...................................... damage taken reduction
//   cost ....................................... all ability costs reduced
//   dmg dmg_<school> dmg_<abilityId> dot auto .. damage done
//   cost_<id> cd_<id> (seconds) cast_<id> (seconds) dur_<id> (seconds) crit_<id>
//   petDmg petHp ............................... companion damage/health
//   bear thorns charges ........................ class specials
// Capstones set a flag key (value 1, or a fraction) that combat code checks, and so do the
// early hooks (seethe staticN kindle dawnAns steady splinter pinned: js/core/talents.js).
// `noGear` keeps gear from raising a talent (gearTalents, talentBonus): its key counts steps
// or charges, so an old tl_<id> roll goes inert instead of breaking them.
// `from` is the level a talent starts to work at (the ability it hooks arrives then): the
// tree buttons and the bots put a point into its row partner first.
// `abs` lists the abilities a talent works through when no fx key names them
// (a capstone's flag, an absorb that only one spell makes), so the talent window
// can say when one of them is not on the skill wheel (talentTargets).

const TALENT_REQ = [0, 5, 10, 13, 14, 16];
// Echoing Thunder, Seedfall and Kindled Faith: the share of the spell's mana cost that each echo,
// each Thornshot that plants a free Starseed and each Hallowed Bolt that readies an instant Mend
// gives back (js/core/talents.js).
const ECHO_REFUND = 0.3;

const TALENTS = {
  warrior: [
    { id: 'arms', name: 'Weaponmaster', icon: ['sword', '#c08040', '#301808'], desc: 'Precise, crushing weapon strikes.', talents: [
      { id: 'w_edge', name: 'Honed Edge', row: 0, max: 3, icon: ['sword', '#d0a060', '#302010'], fx: { crit: 0.02 }, desc: (r) => `+${2 * r}% critical strike chance.` },
      { id: 'w_hands', name: 'Heavy Hands', row: 0, max: 3, icon: ['fist', '#b0402a', '#401010'], fx: { dmg_w_blow: 0.12 }, desc: (r) => `Mighty Blow deals ${12 * r}% more damage.` },
      { id: 'w_deep', name: 'Gashing Edge', row: 1, max: 3, icon: ['blood', '#c02020', '#300808'], fx: { dmg_w_rend: 0.2, dur_w_rend: 1 }, desc: (r) => `Bleeding Cut deals ${20 * r}% more damage and lasts ${r} sec longer.` },
      { id: 'w_lust', name: 'Battle Tempo', row: 1, max: 2, icon: ['burst', '#e06030', '#401008'], fx: { haste: 0.06 }, desc: (r) => `+${6 * r}% attack speed.` },
      { id: 'w_sweep', name: 'Wide Swing', row: 2, max: 2, icon: ['hammer', '#c08040', '#301808'], fx: { dmg_w_slam: 0.1, crit_w_blow: 0.04 }, desc: (r) => `Thunder Slam deals ${10 * r}% more damage and Mighty Blow has +${4 * r}% critical chance.` },
      { id: 'w_impale', name: 'Killing Thrust', row: 2, max: 2, icon: ['sword', '#e0b070', '#402010'], fx: { dmg_w_finish: 0.1, hp: 0.03 }, desc: (r) => `Finishing Blow deals ${10 * r}% more damage and +${3 * r}% maximum health.` },
      { id: 'w_exec', name: 'Executioner', row: 3, max: 1, icon: ['skull', '#ff4020', '#200000'], fx: { exec: 1 }, abs: ['w_finish'], cap: 1, desc: () => 'Finishing Blow can be used on enemies below 35% health, and refunds 20 Rage when it kills.' },
    ] },
    { id: 'fury', name: 'Berserker', icon: ['burst', '#e04020', '#300800'], desc: 'Rage, speed and relentless offence.', talents: [
      { id: 'w_fury', name: 'Seething', row: 0, max: 3, icon: ['fist', '#e05030', '#300800'], fx: { seethe: 0.04 }, noGear: 1, desc: (r) => `Every ability that spends Rage stokes your fury: you attack ${4 * r}% faster for 6 sec.` },
      { id: 'w_wrath', name: 'Quick Temper', row: 0, max: 3, icon: ['blood', '#ff6040', '#401000'], fx: { rage: 0.12 }, desc: (r) => `You generate ${12 * r}% more Rage.` },
      { id: 'w_clap', name: 'Quakefist', row: 1, max: 3, icon: ['hammer', '#6080d0', '#101830'], fx: { dmg_w_slam: 0.15, cd_w_slam: 1 }, desc: (r) => `Thunder Slam deals ${15 * r}% more damage and its cooldown is ${r} sec shorter.` },
      { id: 'w_intercept', name: 'Long Leap', row: 1, max: 2, icon: ['boot', '#d09030', '#402010'], fx: { cd_w_charge: 4 }, desc: (r) => `Skyward Leap cooldown reduced by ${4 * r} sec.` },
      { id: 'w_enrage', name: 'Restless Hands', row: 2, max: 2, icon: ['burst', '#ff5030', '#400800'], fx: { haste: 0.05, rage: 0.05, offDmg: 0.125 }, desc: (r) => `+${5 * r}% attack speed, ${5 * r}% more Rage, and your off-hand weapon deals ${(12.5 * r).toFixed(1)}% more damage.` },
      { id: 'w_craze', name: 'Crimson Hunger', row: 2, max: 2, icon: ['blood', '#e03030', '#300808'], fx: { leech_physical: 0.025 }, desc: (r) => `Your physical damage heals you for ${(2.5 * r).toFixed(1)}% of the damage done.` },
      { id: 'w_rampage', name: 'Red Tide', row: 3, max: 1, icon: ['star', '#ff3010', '#300000'], fx: { rampage: 1 }, cap: 1, desc: () => 'Killing an enemy raises a Red Tide in you: +20% damage and +20% attack speed for 12 sec.' },
    ] },
    { id: 'prot', name: 'Bulwark', icon: ['shield', '#9090a0', '#202028'], desc: 'Stand firm and outlast anything.', talents: [
      { id: 'w_tough', name: 'Ironhide', row: 0, max: 3, icon: ['shield', '#a0a0b0', '#202028'], fx: { armor: 0.07 }, desc: (r) => `+${7 * r}% armor.` },
      { id: 'w_const', name: 'Iron Constitution', row: 0, max: 3, icon: ['heart', '#c04040', '#300808'], fx: { hp: 0.04 }, desc: (r) => `+${4 * r}% maximum health.` },
      { id: 'w_parry', name: 'Turning Steel', row: 1, max: 3, icon: ['sword', '#c0c0d0', '#202030'], fx: { dodge: 0.02 }, desc: (r) => `+${2 * r}% chance to dodge attacks.` },
      { id: 'w_unyield', name: 'Unyielding', row: 1, max: 2, icon: ['shield', '#d0d0d0', '#303030'], fx: { taken: 0.03, hp: 0.02 }, desc: (r) => `+${2 * r}% maximum health and you take ${3 * r}% less damage.` },
      { id: 'w_wall', name: 'Shieldline', row: 2, max: 2, icon: ['shield', '#b0b0c0', '#202030'], fx: { armor: 0.05, taken: 0.02 }, desc: (r) => `+${5 * r}% armor and you take ${2 * r}% less damage.` },
      { id: 'w_defiance', name: 'Stubborn Fury', row: 2, max: 2, icon: ['heart', '#d06040', '#301010'], fx: { hp: 0.03, rage: 0.06 }, desc: (r) => `+${3 * r}% maximum health and ${6 * r}% more Rage.` },
      { id: 'w_second', name: 'Grit', row: 3, max: 1, icon: ['heart', '#ff6060', '#401010'], fx: { secondWind: 1 }, cap: 1, desc: () => 'When you drop below 30% health, you recover 30% of your maximum health over 6 sec. Can happen once every 45 sec.' },
    ] },
  ],

  paladin: [
    { id: 'holy', name: 'Sunrise', icon: ['holy', '#ffe080', '#605020'], desc: 'Healing light and holy power.', talents: [
      { id: 'p_intel', name: "Dawn's Answer", row: 0, max: 3, icon: ['star', '#ffe080', '#504010'], fx: { dawnAns: 0.2 }, noGear: 1, from: 3, abs: ['p_heal', 'p_strike'], desc: (r) => `After a Mending Dawn, your next Sunbrand Strike within 8 sec deals ${20 * r}% more damage.` },
      { id: 'p_gentle', name: 'Warm Light', row: 0, max: 3, icon: ['cross', '#ffe060', '#604010'], fx: { heal: 0.1, cast_p_heal: 0.2 }, desc: (r) => `Your heals are ${10 * r}% stronger and Mending Dawn casts ${(0.2 * r).toFixed(1)} sec faster.` },
      { id: 'p_illum', name: 'First Light', row: 1, max: 3, icon: ['sun', '#ffe0a0', '#605030'], fx: { cost: 0.08 }, desc: (r) => `Your abilities cost ${8 * r}% less mana.` },
      { id: 'p_power', name: "Sun's Edge", row: 1, max: 2, icon: ['holy', '#fff0c0', '#806020'], fx: { scrit: 0.03, crit: 0.02 }, desc: (r) => `+${3 * r}% spell critical chance and +${2 * r}% critical strike chance.` },
      { id: 'p_devotion', name: 'Morning Vow', row: 2, max: 2, icon: ['sun', '#fff0b0', '#605020'], fx: { dmg_holy: 0.06, regen: 0.04 }, desc: (r) => `Holy damage +${6 * r}% and mana regenerates ${4 * r}% faster.` },
      { id: 'p_grace', name: "Dawn's Grace", row: 2, max: 2, icon: ['cross', '#fff0a0', '#605010'], fx: { cast_p_heal: 0.25, cost_p_heal: 0.1 }, desc: (r) => `Mending Dawn casts ${(0.25 * r).toFixed(2)} sec faster and costs ${10 * r}% less.` },
      { id: 'p_beacon', name: 'Radiant Hunger', row: 3, max: 1, icon: ['sun', '#fff080', '#806000'], fx: { leech_holy: 0.25 }, cap: 1, desc: () => 'All Holy damage you deal heals you for 25% of the damage done.' },
    ] },
    { id: 'protp', name: 'Bulwark', icon: ['shield', '#f0d070', '#504020'], desc: 'An unbreakable holy shield.', talents: [
      { id: 'p_tough', name: 'Plated Faith', row: 0, max: 3, icon: ['shield', '#e0c070', '#403010'], fx: { armor: 0.07, manaGuard: 0.026 }, desc: (r) => `+${7 * r}% armor, and a blow that strikes you restores ${(2.6 * Math.min(r, 3)).toFixed(1)}% of your mana (at most once a second; gear lifts only the armor).` },
      { id: 'p_vigor', name: 'Blessed Vigor', row: 0, max: 3, icon: ['heart', '#ffd060', '#503010'], fx: { sta: 0.05 }, desc: (r) => `+${5 * r}% Stamina.` },
      { id: 'p_just', name: 'Lance of the Just', row: 1, max: 3, icon: ['hammer', '#ffe080', '#403010'], fx: { cd_p_hammer: 3, dur_p_hammer: 0.5 }, desc: (r) => `Solar Lance cooldown reduced by ${3 * r} sec and its stun lasts ${(0.5 * r).toFixed(1)} sec longer.` },
      { id: 'p_guard', name: 'Guarded by Light', row: 1, max: 2, icon: ['shield', '#fff0a0', '#806020'], fx: { taken: 0.03, heal: 0.05 }, desc: (r) => `You take ${3 * r}% less damage and your heals are ${5 * r}% stronger.` },
      { id: 'p_holyshield', name: 'Sunshield', row: 2, max: 2, icon: ['shield', '#ffe080', '#504010'], fx: { taken: 0.03, cd_p_ward: 30 }, desc: (r) => `You take ${3 * r}% less damage and Aegis of First Light cooldown is reduced by ${30 * r} sec.` },
      { id: 'p_redoubt', name: 'Dawnward Stance', row: 2, max: 2, icon: ['shield', '#d0c080', '#403010'], fx: { armor: 0.06, hp: 0.02 }, desc: (r) => `+${6 * r}% armor and +${2 * r}% maximum health.` },
      { id: 'p_ret', name: 'Searing Halo', row: 3, max: 1, icon: ['sun', '#ffb040', '#602000'], fx: { retAura: 1 }, cap: 1, desc: () => 'Enemies that strike you in melee take Holy damage in return.' },
    ] },
    { id: 'ret', name: 'Zenith', icon: ['hammer', '#ffb040', '#602000'], desc: 'Righteous fury on the front line.', talents: [
      { id: 'p_conv', name: 'Zealous Edge', row: 0, max: 3, icon: ['star', '#ffd040', '#603000'], fx: { crit: 0.02 }, desc: (r) => `+${2 * r}% critical strike chance.` },
      { id: 'p_sanct', name: 'Branded Strikes', row: 0, max: 3, icon: ['holy', '#ffc040', '#603010'], fx: { dmg_p_strike: 0.12, cd_p_strike: 0.5 }, desc: (r) => `Sunbrand Strike deals ${12 * r}% more damage and its cooldown is ${(0.5 * r).toFixed(1)} sec shorter.` },
      { id: 'p_veng', name: 'Noonfire', row: 1, max: 3, icon: ['burst', '#ffa020', '#602000'], fx: { dmg_holy: 0.06, auto: 0.04 }, desc: (r) => `Holy damage +${6 * r}% and weapon swings +${4 * r}%.` },
      { id: 'p_fanat', name: 'Ardor', row: 1, max: 2, icon: ['star', '#ffe040', '#803000'], fx: { dmg_p_consec: 0.15, haste: 0.02 }, desc: (r) => `Daybreak Circle deals ${15 * r}% more damage and +${2 * r}% attack speed.` },
      { id: 'p_crusader', name: 'Sunrunner', row: 2, max: 2, icon: ['star', '#ffc040', '#603000'], fx: { dmg: 0.03, haste: 0.03 }, desc: (r) => `+${3 * r}% damage and +${3 * r}% attack speed.` },
      { id: 'p_wrath', name: 'Dayblaze', row: 2, max: 2, icon: ['hammer', '#ffd060', '#603010'], fx: { dmg_p_hammer: 0.1, leech_holy: 0.02 }, desc: (r) => `Solar Lance deals ${10 * r}% more damage and your Holy damage heals you for ${2 * r}% of it.` },
      { id: 'p_seal', name: 'Twin Suns', row: 3, max: 1, icon: ['hammer', '#fff060', '#806000'], fx: { sealCmd: 1 }, cap: 1, desc: () => 'Your weapon swings have a 30% chance to strike again with a second sun for 70% weapon damage as Holy.' },
    ] },
  ],

  hunter: [
    { id: 'beast', name: 'Beastbond', icon: ['wolf', '#a08060', '#302010'], desc: 'You and your wolf, as one.', talents: [
      { id: 'h_unleash', name: 'Pack Command', row: 0, max: 3, icon: ['paw', '#c06040', '#401010'], fx: { petDmg: 0.2, petAp: 0.4, petSpeed: 0.2, lead: 0.22, cost: 0.15 }, desc: (r) => `You hunt through your wolf. It deals ${20 * r}% more damage, runs its prey down ${20 * r}% faster and bites with ${40 * r}% of your Attack Power. While it is at your side, your own attacks deal ${22 * r}% less and cost ${15 * r}% less mana.` },
      { id: 'h_endur', name: 'Hardy Companion', row: 0, max: 3, icon: ['heart', '#a08060', '#302010'], fx: { petHp: 0.12, hp: 0.02 }, desc: (r) => `Your wolf has ${12 * r}% more health and you have ${2 * r}% more.` },
      { id: 'h_pack', name: "Alpha's Call", row: 1, max: 3, icon: ['wolf', '#d0a060', '#402010'], fx: { dmg: 0.03, crit: 0.01 }, desc: (r) => `You and your wolf deal ${3 * r}% more damage, and you have +${r}% critical strike chance.` },
      { id: 'h_recall', name: 'Swift Recall', row: 1, max: 2, icon: ['wind', '#c0a080', '#302010'], fx: { cast_h_wolf: 1, cost_h_wolf: 0.4, petMana: 0.01 }, desc: (r) => `Call Wolf casts ${r} sec faster and costs ${40 * r}% less mana, and each of your wolf's bites restores ${r}% of your mana.` },
      { id: 'h_hide', name: 'Scarred Pelt', row: 2, max: 2, icon: ['shield', '#a08060', '#302010'], fx: { petHp: 0.1, armor: 0.05, petThreat: 0.75 }, desc: (r) => `Your wolf has ${10 * r}% more health and holds enemies ${75 * r}% harder, and you have +${5 * r}% armor.` },
      { id: 'h_ferocity', name: 'Savage Bite', row: 2, max: 2, icon: ['paw', '#e08040', '#401010'], fx: { petDmg: 0.3, crit: 0.01 }, desc: (r) => `Your wolf deals ${30 * r}% more damage and you have +${r}% critical strike chance.` },
      { id: 'h_bond', name: 'Kindred Blood', row: 3, max: 1, icon: ['heart', '#80ff80', '#104010'], fx: { spiritBond: 1 }, cap: 1, desc: () => 'You and your wolf regenerate 1.5% of maximum health every second, even in combat. Your wolf\'s bites heal you for 15% of their damage.' },
    ] },
    { id: 'mark', name: 'Marksman', icon: ['arrow', '#c0a040', '#302000'], desc: 'Every arrow finds its mark.', talents: [
      { id: 'h_lethal', name: 'Steady Draw', row: 0, max: 3, icon: ['arrow', '#e0c060', '#403000'], fx: { steady: 0.3 }, noGear: 1, abs: ['h_quick'], desc: (r) => `Every auto shot that lands takes ${(0.3 * r).toFixed(1)} sec off Quick Shot's cooldown.` },
      { id: 'h_mortal', name: 'Barbed Arrows', row: 0, max: 3, icon: ['arrow', '#ff8040', '#401000'], fx: { dmg_h_quick: 0.15, cd_h_quick: 0.7 }, desc: (r) => `Quick Shot deals ${15 * r}% more damage and its cooldown is ${(0.7 * r).toFixed(1)} sec shorter.` },
      { id: 'h_effic', name: 'Light Quiver', row: 1, max: 3, icon: ['drop', '#60a0ff', '#102040'], fx: { cost: 0.07, regen: 0.08 }, desc: (r) => `Your abilities cost ${7 * r}% less mana and mana regenerates ${8 * r}% faster.` },
      { id: 'h_trueshot', name: 'True Flight', row: 1, max: 2, icon: ['arrow', '#ffe080', '#403000'], fx: { auto: 0.06, crit: 0.01 }, desc: (r) => `Auto shots deal ${6 * r}% more damage and +${r}% critical strike chance.` },
      { id: 'h_barrage', name: "Fletcher's Volley", row: 2, max: 2, icon: ['burst', '#e0c040', '#302000'], fx: { dmg_h_volley: 0.18, cd_h_volley: 1 }, desc: (r) => `Volley Burst deals ${18 * r}% more damage and its cooldown is ${r} sec shorter.` },
      { id: 'h_rapid', name: 'Quick Hands', row: 2, max: 2, icon: ['wind', '#e0d080', '#403000'], fx: { haste: 0.03, dodge: 0.02 }, desc: (r) => `+${3 * r}% attack speed and +${2 * r}% chance to dodge attacks.` },
      { id: 'h_deadeye', name: 'Double Nock', row: 3, max: 1, icon: ['eye', '#ffe060', '#403000'], fx: { doubleShot: 1 }, cap: 1, desc: () => 'Your auto shots have a 25% chance to loose a second arrow for 70% damage.' },
    ] },
    { id: 'surv', name: 'Snarewright', icon: ['boot', '#80a060', '#102010'], desc: 'Traps, venom and a hunter\'s instincts.', talents: [
      { id: 'h_reflex', name: 'Wild Reflexes', row: 0, max: 3, icon: ['wind', '#a0c080', '#102010'], fx: { agi: 0.05, dmg: 0.02 }, desc: (r) => `+${5 * r}% Agility and +${2 * r}% damage.` },
      { id: 'h_survivalist', name: 'Hardened Ranger', row: 0, max: 3, icon: ['heart', '#80c060', '#103010'], fx: { hp: 0.04, taken: 0.04 }, desc: (r) => `+${4 * r}% maximum health and you take ${4 * r}% less damage.` },
      { id: 'h_toxic', name: 'Toxicology', row: 1, max: 3, icon: ['drop', '#40c030', '#103010'], fx: { dmg_h_venom: 0.2, dot: 0.05 }, desc: (r) => `Venom Arrow deals ${20 * r}% more damage, all your damage over time ${5 * r}% more.` },
      { id: 'h_entrap', name: 'Tangling Cords', row: 1, max: 2, icon: ['web', '#a0a0c0', '#202030'], fx: { dur_h_hobble: 1.5, cd_h_hobble: 2, taken: 0.06 }, desc: (r) => `Bola Shot lasts ${(1.5 * r).toFixed(1)} sec longer, its cooldown is ${2 * r} sec shorter and you take ${6 * r}% less damage.` },
      { id: 'h_resource', name: 'Field Craft', row: 2, max: 2, icon: ['drop', '#80c060', '#103010'], fx: { cost: 0.1, regen: 0.1, dmg: 0.035 }, desc: (r) => `Abilities cost ${10 * r}% less mana, mana regenerates ${10 * r}% faster and +${(3.5 * r).toFixed(1)}% damage.` },
      { id: 'h_savage', name: 'Brutal Aim', row: 2, max: 2, icon: ['arrow', '#ff8040', '#401000'], fx: { crit_h_quick: 0.05, dmg_h_hobble: 0.25 }, desc: (r) => `Quick Shot has +${5 * r}% critical chance and Bola Shot deals ${25 * r}% more damage.` },
      { id: 'h_instinct', name: 'Hunter\'s Instinct', row: 3, max: 1, icon: ['eye', '#c0ff80', '#204010'], fx: { snareBola: 1, speed: 0.05 }, noGear: 1, abs: ['h_hobble'], cap: 1, desc: () => 'A Bola Shot that lands also throws a Blazing Snare under its target, at most once every 10 sec, and you move 5% faster.' },
    ] },
  ],

  rogue: [
    { id: 'assa', name: 'Assassin', icon: ['dagger', '#80c040', '#102000'], desc: 'Combo points become killing blows.', talents: [
      { id: 'r_malice', name: 'Venomous Intent', row: 0, max: 3, icon: ['dagger', '#a0d060', '#203000'], fx: { crit: 0.02, dmg: 0.04 }, desc: (r) => `+${2 * r}% critical strike chance and +${4 * r}% damage.` },
      { id: 'r_ruth', name: 'Cold Cruelty', row: 0, max: 3, icon: ['blood', '#e0c020', '#402000'], fx: { dmg_r_gut: 0.12, taken: 0.07 }, desc: (r) => `Gut deals ${12 * r}% more damage and you take ${7 * r}% less damage.` },
      { id: 'r_lethal', name: 'Fatal Edge', row: 1, max: 3, icon: ['dagger', '#ff6040', '#300800'], fx: { crit_r_gouge: 0.05, dmg_r_gouge: 0.05, dmg: 0.04 }, desc: (r) => `Gouging Strike has +${5 * r}% critical chance and deals ${5 * r}% more damage, and all your damage +${4 * r}%.` },
      { id: 'r_relent', name: 'Quickening Finish', row: 1, max: 2, icon: ['wind', '#ffe060', '#403000'], fx: { relentless: 4 }, desc: (r) => `Finishers restore ${4 * r} Energy per combo point spent.` },
      { id: 'r_vile', name: 'Blackroot Venom', row: 2, max: 2, icon: ['drop', '#80e040', '#103000'], fx: { dot: 0.06, dmg_r_gut: 0.06 }, desc: (r) => `Damage over time +${6 * r}% and Gut deals ${6 * r}% more damage.` },
      { id: 'r_cold', name: 'Steady Hand', row: 2, max: 2, icon: ['dagger', '#c0e0ff', '#102040'], fx: { energy: 0.06, dodge: 0.015 }, desc: (r) => `Energy regenerates ${6 * r}% faster and +${(1.5 * r).toFixed(1)}% chance to dodge attacks.` },
      { id: 'r_seal', name: 'Blood Ledger', row: 3, max: 1, icon: ['skull', '#c0ff40', '#204000'], fx: { sealFate: 1 }, abs: ['r_gouge'], cap: 1, desc: () => 'Critical hits with Gouging Strike award an extra combo point, and finishers at 5 combo points deal 20% more damage.' },
    ] },
    { id: 'combat', name: 'Duelist', icon: ['sword', '#d0d0d0', '#202020'], desc: 'A storm of blades.', talents: [
      { id: 'r_dual', name: 'Blade Specialization', row: 0, max: 3, icon: ['sword', '#e0e0e0', '#202020'], fx: { auto: 0.08, offDmg: 0.1 }, desc: (r) => `Your weapon swings deal ${8 * r}% more damage, and your off-hand weapon ${10 * r}% more on top.` },
      { id: 'r_reflex', name: 'Quicksilver', row: 0, max: 3, icon: ['wind', '#c0c0ff', '#101040'], fx: { dodge: 0.02 }, desc: (r) => `+${2 * r}% chance to dodge.` },
      { id: 'r_riposte', name: 'Counterslash', row: 1, max: 3, icon: ['sword', '#e0e0e0', '#303030'], fx: { dodge: 0.01, auto: 0.03, offDmg: 0.07 }, desc: (r) => `+${r}% dodge, weapon swings deal ${3 * r}% more damage, and your off-hand weapon ${7 * r}% more on top.` },
      { id: 'r_vital', name: 'Wiry Frame', row: 1, max: 2, icon: ['heart', '#ffe060', '#403000'], fx: { energy: 0.12, sta: 0.04, taken: 0.03 }, desc: (r) => `Energy regenerates ${12 * r}% faster, +${4 * r}% Stamina and you take ${3 * r}% less damage.` },
      { id: 'r_whirlm', name: 'Steel Waltz', row: 2, max: 2, icon: ['swirl', '#e0e0e0', '#202020'], fx: { dmg_r_whirl: 0.2, cd_r_whirl: 1.5 }, desc: (r) => `Blade Gyre deals ${20 * r}% more damage and its cooldown is ${(1.5 * r).toFixed(1)} sec shorter.` },
      { id: 'r_aggr', name: 'Pressing Attack', row: 2, max: 2, icon: ['swirl', '#ffe060', '#403000'], fx: { dmg_r_gouge: 0.06, dodge: 0.015 }, desc: (r) => `Gouging Strike deals ${6 * r}% more damage and +${(1.5 * r).toFixed(1)}% chance to dodge attacks.` },
      { id: 'r_adren', name: 'Racing Pulse', row: 3, max: 1, icon: ['burst', '#ffe040', '#402000'], fx: { adrenaline: 1, cd_r_blur: 20 }, cap: 1, desc: () => 'Blur also doubles your Energy regeneration and attack speed while it lasts, and its cooldown is 20 sec shorter.' },
    ] },
    { id: 'sub', name: 'Shadow', icon: ['moon', '#7060c0', '#100820'], desc: 'Strike from the dark, vanish again.', talents: [
      { id: 'r_elus', name: 'Slip Away', row: 0, max: 3, icon: ['moon', '#8070d0', '#100820'], fx: { cd_r_shroud: 2, speed: 0.03, dodge: 0.01 }, desc: (r) => `Smoke Veil cooldown reduced by ${2 * r} sec, you move ${3 * r}% faster and dodge ${r}% more.` },
      { id: 'r_opp', name: 'Open Seam', row: 0, max: 3, icon: ['dagger', '#a090e0', '#201040'], fx: { dmg_r_gouge: 0.08, crit: 0.015, dmg: 0.03 }, desc: (r) => `Gouging Strike deals ${8 * r}% more damage, +${(1.5 * r).toFixed(1)}% critical strike chance and +${3 * r}% damage.` },
      { id: 'r_knee', name: 'Pinned Prey', row: 1, max: 3, icon: ['fist', '#c09060', '#301000'], fx: { pinned: 0.1 }, noGear: 1, from: 8, abs: ['r_knee', 'r_gouge'], desc: (r) => `Pinning Shuriken marks its target for 6 sec: your next Gouging Strike on it is a critical hit and deals ${10 * r}% more damage.` },
      { id: 'r_nerves', name: 'Numb to Pain', row: 1, max: 2, icon: ['shield', '#8080a0', '#101020'], fx: { taken: 0.08 }, desc: (r) => `You take ${8 * r}% less damage.` },
      { id: 'r_prep', name: 'Spare Stars', row: 2, max: 2, icon: ['wind', '#9080e0', '#100820'], fx: { cd_r_knee: 1.5, crit: 0.01 }, desc: (r) => `Pinning Shuriken cooldown reduced by ${(1.5 * r).toFixed(1)} sec and +${r}% critical strike chance.` },
      { id: 'r_deceive', name: 'Smoke and Mirrors', row: 2, max: 2, icon: ['moon', '#b0a0ff', '#201040'], fx: { dmg: 0.02, dodge: 0.02, speed: 0.03 }, desc: (r) => `+${2 * r}% damage, +${2 * r}% chance to dodge attacks and you move ${3 * r}% faster.` },
      { id: 'r_ambush', name: 'Vanishing Act', row: 3, max: 1, icon: ['moon', '#c080ff', '#200040'], fx: { ambush: 1 }, abs: ['r_shroud'], cap: 1, desc: () => 'Once every 30 sec, Smoke Veil can be used in combat and makes enemies lose track of you. Your first strike from Smoke Veil is always a critical hit.' },
    ] },
  ],

  priest: [
    { id: 'disc', name: 'Resolve', icon: ['shield', '#fff8d0', '#706030'], desc: 'Shields, focus and endless mana.', talents: [
      { id: 'pr_medit', name: 'Still Mind', row: 0, max: 3, icon: ['drop', '#80a0ff', '#102040'], fx: { regen: 0.15 }, desc: (r) => `Mana regenerates ${15 * r}% faster.` },
      { id: 'pr_ward', name: 'Steadfast Ward', row: 0, max: 3, icon: ['shield', '#fff0c0', '#706030'], fx: { absorb: 0.15 }, desc: (r) => `Your shields absorb ${15 * r}% more damage.` },
      { id: 'pr_agile', name: 'Swift Litany', row: 1, max: 3, icon: ['star', '#e0e0ff', '#202040'], fx: { cost: 0.07 }, desc: (r) => `Your abilities cost ${7 * r}% less mana.` },
      { id: 'pr_strength', name: 'Iron Creed', row: 1, max: 2, icon: ['eye', '#e0e0ff', '#303050'], fx: { int: 0.06, sta: 0.03 }, desc: (r) => `+${6 * r}% Intellect and +${3 * r}% Stamina.` },
      { id: 'pr_inner', name: 'Steeled Will', row: 2, max: 2, icon: ['eye', '#f0f0ff', '#303050'], fx: { scrit: 0.02, cost: 0.04 }, desc: (r) => `+${2 * r}% spell critical chance and abilities cost ${4 * r}% less mana.` },
      { id: 'pr_borrowed', name: 'Stolen Moment', row: 2, max: 2, icon: ['shield', '#fff8d0', '#706030'], fx: { absorb: 0.1, taken: 0.02 }, desc: (r) => `Your shields absorb ${10 * r}% more and you take ${2 * r}% less damage.` },
      { id: 'pr_tap', name: 'Harvest of Faith', row: 3, max: 1, icon: ['heart', '#c0c0ff', '#202060'], fx: { spiritTap: 1, cd_pr_ward: 12 }, cap: 1, desc: () => 'Each enemy you kill restores 15% of your health and mana, and Ward of Faith has no cooldown.' },
    ] },
    { id: 'holyp', name: 'Lightbearer', icon: ['holy', '#fff0b0', '#806020'], desc: 'Burning light.', talents: [
      { id: 'pr_spec', name: 'Kindled Faith', row: 0, max: 3, icon: ['holy', '#fff0b0', '#806020'], fx: { kindle: 1 }, noGear: 1, from: 3, abs: ['pr_bolt', 'pr_mend'], desc: (r) => `Every ${['fourth', 'third', 'second'][Math.min(r, 3) - 1]} Hallowed Bolt that lands makes your next Mend instant, and gives back ${ECHO_REFUND * 100}% of a Hallowed Bolt's mana cost.` },
      { id: 'pr_fury', name: 'Swift Verse', row: 0, max: 3, icon: ['bolt', '#fff0a0', '#806020'], fx: { cast_pr_bolt: 0.2, cost: 0.06 }, desc: (r) => `Hallowed Bolt casts ${(0.2 * r).toFixed(1)} sec faster and your spells cost ${6 * r}% less mana.` },
      { id: 'pr_sear', name: 'Scorching Hymn', row: 1, max: 3, icon: ['sun', '#ffe060', '#805000'], fx: { dmg_holy: 0.08, mana: 0.05 }, desc: (r) => `Holy damage +${8 * r}% and +${5 * r}% maximum mana.` },
      { id: 'pr_mend', name: 'Improved Mend', row: 1, max: 2, icon: ['heart', '#ffe0a0', '#804020'], fx: { heal: 0.12, cast_pr_mend: 0.3 }, desc: (r) => `Heals ${12 * r}% stronger and Mend casts ${(0.3 * r).toFixed(1)} sec faster.` },
      { id: 'pr_blessed', name: 'Mended Spirit', row: 2, max: 2, icon: ['heart', '#fff0c0', '#806020'], fx: { heal: 0.06, hp: 0.02 }, desc: (r) => `Heals ${6 * r}% stronger and +${2 * r}% maximum health.` },
      { id: 'pr_surge', name: 'Bright Surge', row: 2, max: 2, icon: ['holy', '#fff8c0', '#806020'], fx: { crit_pr_bolt: 0.05, dmg_pr_bolt: 0.06 }, desc: (r) => `Hallowed Bolt has +${5 * r}% critical chance and deals ${6 * r}% more damage.` },
      { id: 'pr_radiant', name: 'Radiant Soul', row: 3, max: 1, icon: ['sun', '#ffffc0', '#806000'], fx: { leech_holy: 0.3, holyNova: 1 }, abs: ['pr_bolt'], cap: 1, desc: () => 'Holy damage you deal heals you for 30% of the damage, and each Hallowed Bolt sends out a nova that burns nearby enemies.' },
    ] },
    { id: 'shadow', name: 'Umbral', icon: ['skull', '#8040c0', '#200830'], desc: 'Curses that feed on the living.', talents: [
      { id: 'pr_dark', name: 'Gloom', row: 0, max: 3, icon: ['skull', '#9050d0', '#200830'], fx: { dmg_shadow: 0.07 }, desc: (r) => `Shadow damage +${7 * r}%.` },
      { id: 'pr_blight', name: 'Improved Blight', row: 0, max: 3, icon: ['eye', '#a060e0', '#200030'], fx: { dmg_pr_blight: 0.15, leech_shadow: 0.03 }, desc: (r) => `Shadow Blight deals ${15 * r}% more damage and your Shadow damage heals you for ${3 * r}% of it.` },
      { id: 'pr_flay', name: 'Mind Rend', row: 1, max: 3, icon: ['bolt', '#c060ff', '#300040'], fx: { dmg_shadow: 0.04, cost: 0.1 }, desc: (r) => `Shadow damage +${4 * r}% and your spells cost ${10 * r}% less mana.` },
      { id: 'pr_weave', name: 'Dusk Weaving', row: 1, max: 2, icon: ['skull', '#a060e0', '#200830'], fx: { dot: 0.06, dur_pr_blight: 1.5 }, desc: (r) => `Damage over time +${6 * r}% and Shadow Blight lasts ${(1.5 * r).toFixed(1)} sec longer.` },
      { id: 'pr_terror', name: 'Dark Veil', row: 2, max: 2, icon: ['shield', '#a060e0', '#200030'], fx: { taken: 0.04, absorb: 0.1, cd_pr_terrify: 5 }, abs: ['pr_ward'], desc: (r) => `You take ${4 * r}% less damage, Ward of Faith absorbs ${10 * r}% more and Sanctuary Bell recharges ${5 * r} sec faster.` },
      { id: 'pr_twisted', name: 'Bent Prayer', row: 2, max: 2, icon: ['bolt', '#d080ff', '#300040'], fx: { dmg_pr_blight: 0.08, scrit: 0.01 }, desc: (r) => `Shadow Blight deals ${8 * r}% more damage and +${r}% spell critical chance.` },
      { id: 'pr_vamp', name: 'Hungering Dark', row: 3, max: 1, icon: ['blood', '#c040ff', '#300040'], fx: { leech_shadow: 0.25, dmg_shadow: 0.05 }, cap: 1, desc: () => 'Shadow damage you deal heals you for 25% of the damage, and Shadow damage +5%.' },
    ] },
  ],

  shaman: [
    { id: 'ele', name: 'Thunderhead', icon: ['bolt', '#80c0ff', '#102040'], desc: 'Lightning and thunder.', talents: [
      { id: 's_conc', name: 'Static Build-up', row: 0, max: 3, icon: ['bolt', '#a0d0ff', '#102040'], fx: { staticN: 1 }, noGear: 1, from: 3, abs: ['s_bolt'], desc: (r) => `Every ${Math.max(3, 6 - r)} Nature hits that are not Lightning Bolts make your next Lightning Bolt instant and free of mana.` },
      { id: 's_thunder', name: "Thunder's Voice", row: 0, max: 3, icon: ['bolt', '#ffffff', '#304060'], fx: { scrit: 0.02 }, desc: (r) => `+${2 * r}% spell critical chance.` },
      { id: 's_mastery', name: 'Thunder Mastery', row: 1, max: 3, icon: ['bolt', '#c0e0ff', '#203060'], fx: { cast_s_bolt: 0.2, dmg_s_bolt: 0.04 }, desc: (r) => `Lightning Bolt casts ${(0.2 * r).toFixed(1)} sec faster and deals ${4 * r}% more damage.` },
      { id: 's_reach', name: 'Pylon Reach', row: 1, max: 2, icon: ['swirl', '#80d0ff', '#102040'], fx: { dmg_s_totem: 0.15, scrit: 0.01 }, desc: (r) => `Storm Pylon deals ${15 * r}% more damage and +${r}% spell critical chance.` },
      { id: 's_eye', name: 'Calm Center', row: 2, max: 2, icon: ['eye', '#a0d0ff', '#102040'], fx: { scrit: 0.015, cost: 0.04 }, desc: (r) => `+${(1.5 * r).toFixed(1)}% spell critical chance and abilities cost ${4 * r}% less mana.` },
      { id: 's_reverb', name: 'Snapback', row: 2, max: 2, icon: ['fist', '#c0a060', '#302010'], fx: { cd_s_jolt: 1, dmg_s_jolt: 0.1 }, desc: (r) => `Gale Snap cooldown reduced by ${r} sec and it deals ${10 * r}% more damage.` },
      { id: 's_overload', name: 'Echoing Thunder', row: 3, max: 1, icon: ['bolt', '#ffffa0', '#405060'], fx: { overload: 1 }, abs: ['s_bolt', 's_fork'], cap: 1, desc: () => `Your Lightning Bolts, and every strike of Skyfall Chain, have a 35% chance to strike a second time for 70% damage, and each echo gives back ${ECHO_REFUND * 100}% of a Lightning Bolt's mana cost.` },
    ] },
    { id: 'enh', name: 'Stormblade', icon: ['fist', '#a08040', '#302010'], desc: 'Storm-charged melee.', talents: [
      { id: 's_ancestral', name: 'Storm Sinew', row: 0, max: 3, icon: ['drop', '#60a0ff', '#102040'], fx: { str: 0.06 }, desc: (r) => `+${6 * r}% Strength.` },
      { id: 's_shield', name: 'Mail Mastery', row: 0, max: 3, icon: ['shield', '#80a0c0', '#102030'], fx: { armor: 0.07, hp: 0.02, taken: 0.035 }, desc: (r) => `+${7 * r}% armor, +${2 * r}% maximum health and you take ${(3.5 * r).toFixed(1)}% less damage.` },
      { id: 's_flurry', name: 'Gale Flurry', row: 1, max: 3, icon: ['wind', '#a0c0ff', '#102040'], fx: { haste: 0.05, auto: 0.04 }, desc: (r) => `+${5 * r}% attack speed and weapon swings deal ${4 * r}% more damage.` },
      { id: 's_static', name: 'Improved Thundermantle', row: 1, max: 2, icon: ['swirl', '#80d0ff', '#102040'], fx: { thorns: 0.25, charges: 1 }, abs: ['s_static'], desc: (r) => `Thundermantle deals ${25 * r}% more damage and has ${r} more charge${r > 1 ? 's' : ''}.` },
      { id: 's_weapons', name: 'Charged Weapons', row: 2, max: 2, icon: ['fist', '#80d0ff', '#203060'], fx: { auto: 0.05, crit: 0.01, dmg: 0.04 }, desc: (r) => `Weapon swings deal ${5 * r}% more damage, +${r}% critical strike chance and +${4 * r}% damage.` },
      { id: 's_wolves', name: 'Tailwind', row: 2, max: 2, icon: ['wind', '#a0c0ff', '#102040'], fx: { haste: 0.04, speed: 0.03, taken: 0.03 }, desc: (r) => `+${4 * r}% attack speed, you move ${3 * r}% faster and take ${3 * r}% less damage.` },
      { id: 's_storm', name: 'Skyborn Edge', row: 3, max: 1, icon: ['fist', '#80e0ff', '#203060'], fx: { stormstrike: 1 }, cap: 1, desc: () => 'Your weapon swings have a 35% chance to discharge lightning into the target for extra Nature damage.' },
    ] },
    { id: 'resto', name: 'Tidekeeper', icon: ['drop', '#40a0ff', '#082040'], desc: 'Tides, totems and healing waters.', talents: [
      { id: 's_tidal', name: 'Tide Mind', row: 0, max: 3, icon: ['drop', '#60c0ff', '#082040'], fx: { cost: 0.06, regen: 0.06 }, desc: (r) => `Abilities cost ${6 * r}% less mana and mana regenerates ${6 * r}% faster.` },
      { id: 's_heal', name: 'Soft Rain', row: 0, max: 3, icon: ['heart', '#60c0ff', '#082040'], fx: { heal: 0.1, cast_s_heal: 0.3 }, desc: (r) => `Heals ${10 * r}% stronger and Rainmend casts ${(0.3 * r).toFixed(1)} sec faster.` },
      { id: 's_totem', name: 'Pylon Mastery', row: 1, max: 3, icon: ['totem', '#ff8040', '#401000'], fx: { dmg_s_totem: 0.18, cd_s_totem: 2 }, desc: (r) => `Storm Pylon deals ${18 * r}% more damage and its cooldown is ${2 * r} sec shorter.` },
      { id: 's_guard', name: 'Rooted Spirit', row: 1, max: 2, icon: ['leaf', '#60c060', '#103010'], fx: { hp: 0.05 }, desc: (r) => `+${5 * r}% maximum health.` },
      { id: 's_purify', name: 'Clear Waters', row: 2, max: 2, icon: ['drop', '#80e0ff', '#082040'], fx: { heal: 0.06, regen: 0.05 }, desc: (r) => `Heals ${6 * r}% stronger and mana regenerates ${5 * r}% faster.` },
      { id: 's_fortitude', name: 'Stormward', row: 2, max: 2, icon: ['shield', '#a0c080', '#203010'], fx: { armor: 0.06, absorb: 0.15 }, desc: (r) => `+${6 * r}% armor and your shields absorb ${15 * r}% more.` },
      { id: 's_earth', name: 'Riverstone Mantle', row: 3, max: 1, icon: ['shield', '#a08040', '#302010'], fx: { earthShield: 1 }, abs: ['s_heal'], cap: 1, desc: () => 'Rainmend also wraps you in stone that absorbs damage equal to 50% of the amount healed.' },
    ] },
  ],

  mage: [
    { id: 'fire', name: 'Pyromancy', icon: ['flame', '#ff8020', '#501000'], desc: 'Fire, and more fire.', talents: [
      { id: 'm_impfire', name: 'Rapid Flame', row: 0, max: 3, icon: ['flame', '#ffa040', '#501000'], fx: { cast_m_fire: 0.2 }, desc: (r) => `Fireball casts ${(0.2 * r).toFixed(1)} sec faster.` },
      { id: 'm_power', name: 'Searing Heart', row: 0, max: 3, icon: ['flame', '#ff6020', '#400800'], fx: { dmg_fire: 0.06 }, desc: (r) => `Fire damage +${6 * r}%.` },
      { id: 'm_mass', name: 'Flashpoint', row: 1, max: 3, icon: ['burst', '#ff8040', '#401000'], fx: { scrit: 0.025 }, desc: (r) => `+${(2.5 * r).toFixed(1)}% spell critical chance.` },
      { id: 'm_impact', name: 'Blast Front', row: 1, max: 2, icon: ['meteor', '#ff6020', '#300000'], fx: { crit_m_fire: 0.05 }, desc: (r) => `Fireball has +${5 * r}% critical strike chance.` },
      { id: 'm_burnsoul', name: 'Ember Soul', row: 2, max: 2, icon: ['flame', '#ff9040', '#501000'], fx: { dmg_m_fire: 0.08, cost_m_fire: 0.05 }, desc: (r) => `Fireball deals ${8 * r}% more damage and costs ${5 * r}% less.` },
      { id: 'm_kindle', name: 'Hearth Flame', row: 2, max: 2, icon: ['flame', '#ff9040', '#401000'], fx: { hp: 0.03, leech_fire: 0.02 }, desc: (r) => `+${3 * r}% maximum health and your Fire damage heals you for ${2 * r}% of it.` },
      { id: 'm_ignite', name: 'Smolder', row: 3, max: 1, icon: ['flame', '#ffe040', '#602000'], fx: { ignite: 1 }, cap: 1, desc: () => 'Fire critical strikes set the target ablaze, burning it for 50% of the damage over 4 sec.' },
    ] },
    { id: 'frost', name: 'Cryomancy', icon: ['frost', '#80d0ff', '#102050'], desc: 'Slow, freeze, shatter.', talents: [
      { id: 'm_shards', name: 'Rime Shards', row: 0, max: 3, icon: ['frost', '#a0e0ff', '#102050'], fx: { dmg_m_frost: 0.1, crit_m_frost: 0.03 }, desc: (r) => `Frost Lance deals ${10 * r}% more damage and has +${3 * r}% critical chance.` },
      { id: 'm_ward', name: 'Hoarfrost Ward', row: 0, max: 3, icon: ['shield', '#c0f0ff', '#2060a0'], fx: { absorb: 0.2, hp: 0.02 }, abs: ['m_ring'], desc: (r) => `Ice Ring's Rimeguard absorbs ${20 * r}% more and +${2 * r}% maximum health.` },
      { id: 'm_perma', name: 'Deep Chill', row: 1, max: 3, icon: ['frost', '#e0ffff', '#2060a0'], fx: { dur_m_ring: 1, dur_m_frost: 1, dmg_frost: 0.04 }, desc: (r) => `Ice Ring freezes and Frost Lance slows for ${r} sec longer, and Frost damage +${4 * r}%.` },
      { id: 'm_ring', name: 'Improved Ice Ring', row: 1, max: 2, icon: ['swirl', '#c0f0ff', '#2060a0'], fx: { cd_m_ring: 3 }, desc: (r) => `Ice Ring cooldown reduced by ${3 * r} sec.` },
      { id: 'm_winter', name: 'Bitter Cold', row: 2, max: 2, icon: ['frost', '#c0f0ff', '#2060a0'], fx: { crit_m_frost: 0.04, dur_m_frost: 0.5 }, desc: (r) => `Frost Lance has +${4 * r}% critical chance and its slow lasts ${(0.5 * r).toFixed(1)} sec longer.` },
      { id: 'm_arctic', name: 'Polar Gale', row: 2, max: 2, icon: ['wind', '#c0f0ff', '#204080'], fx: { taken: 0.02, dmg_frost: 0.04 }, desc: (r) => `You take ${2 * r}% less damage and Frost damage +${4 * r}%.` },
      { id: 'm_shatter', name: 'Splinterfrost', row: 3, max: 1, icon: ['frost', '#ffffff', '#4080c0'], fx: { shatter: 1, cast_m_frost: 0.5 }, cap: 1, desc: () => 'Your spells deal 50% more damage to frozen or rooted enemies and 25% more to chilled or slowed ones, and Frost Lance casts 0.5 sec faster.' },
    ] },
    { id: 'arcane', name: 'Arcanist', icon: ['star', '#ff80ff', '#400040'], desc: 'Raw arcane power and tricks.', talents: [
      { id: 'm_mind', name: 'Runic Mind', row: 0, max: 3, icon: ['star', '#ff90ff', '#400040'], fx: { int: 0.05 }, desc: (r) => `+${5 * r}% Intellect.` },
      { id: 'm_clear', name: 'Clear Sight', row: 0, max: 3, icon: ['drop', '#c080ff', '#300040'], fx: { cost: 0.06, regen: 0.06 }, desc: (r) => `Abilities cost ${6 * r}% less mana and mana regenerates ${6 * r}% faster.` },
      { id: 'm_burst', name: 'Improved Burst', row: 1, max: 3, icon: ['burst', '#ff80ff', '#400040'], fx: { dmg_m_burst: 0.12, dmg_arcane: 0.04 }, desc: (r) => `Arcane Burst deals ${12 * r}% more damage and Arcane damage +${4 * r}%.` },
      { id: 'm_medit', name: 'Quiet Weave', row: 1, max: 2, icon: ['drop', '#d0a0ff', '#300050'], fx: { regen: 0.1, mana: 0.04, taken: 0.05 }, desc: (r) => `Mana regenerates ${10 * r}% faster, +${4 * r}% maximum mana and you take ${5 * r}% less damage.` },
      { id: 'm_blink', name: 'Improved Rift Step', row: 2, max: 2, icon: ['wind', '#e0b0ff', '#300050'], fx: { cd_m_blink: 4, speed: 0.03 }, desc: (r) => `Rift Step cooldown reduced by ${4 * r} sec and you move ${3 * r}% faster.` },
      { id: 'm_instab', name: 'Unstable Weave', row: 2, max: 2, icon: ['star', '#ffa0ff', '#400040'], fx: { dmg: 0.03, scrit: 0.01 }, desc: (r) => `+${3 * r}% damage and +${r}% spell critical chance.` },
      { id: 'm_pom', name: 'Stopped Clock', row: 3, max: 1, icon: ['eye', '#ffc0ff', '#600060'], fx: { pom: 1 }, cap: 1, desc: () => 'Every 20 sec, your next spell with a cast time is cast instantly.' },
    ] },
  ],

  warlock: [
    { id: 'aff', name: 'Blight', icon: ['eye', '#60a020', '#102000'], desc: 'Rot that never stops eating.', talents: [
      { id: 'wl_curse', name: 'Deep Rot', row: 0, max: 3, icon: ['eye', '#80c040', '#102000'], fx: { dmg_wl_curse: 0.12 }, desc: (r) => `Grave Rot deals ${12 * r}% more damage.` },
      { id: 'wl_conc', name: 'Grave Focus', row: 0, max: 3, icon: ['drop', '#60a040', '#102010'], fx: { cost: 0.08, regen: 0.06 }, desc: (r) => `Abilities cost ${8 * r}% less mana and mana regenerates ${6 * r}% faster.` },
      { id: 'wl_siphon', name: 'Hungry Soul', row: 1, max: 3, icon: ['blood', '#e04080', '#300010'], fx: { dmg_wl_siphon: 0.15, cd_wl_siphon: 1 }, desc: (r) => `Grave Draught drains ${15 * r}% more and its cooldown is ${r} sec shorter.` },
      { id: 'wl_embrace2', name: 'Lingering Rot', row: 1, max: 2, icon: ['eye', '#a0e060', '#203000'], fx: { dot: 0.05, dur_wl_curse: 1.5 }, desc: (r) => `Damage over time +${5 * r}% and Grave Rot lasts ${(1.5 * r).toFixed(1)} sec longer.` },
      { id: 'wl_dread', name: 'Chorus of the Dead', row: 2, max: 2, icon: ['eye', '#e060e0', '#300030'], fx: { cd_wl_dread: 5, dot: 0.05 }, desc: (r) => `Wail of the Dead cooldown reduced by ${5 * r} sec and your damage over time is ${5 * r}% stronger.` },
      { id: 'wl_grim', name: 'Grim Harvest', row: 2, max: 2, icon: ['blood', '#e06080', '#300010'], fx: { dmg_wl_siphon: 0.1, leech_shadow: 0.02 }, desc: (r) => `Grave Draught drains ${10 * r}% more and your Shadow damage heals you for ${2 * r}% of it.` },
      { id: 'wl_night', name: "Night's Harvest", row: 3, max: 1, icon: ['moon', '#a060ff', '#200040'], fx: { nightfall: 1 }, abs: ['wl_bolt'], cap: 1, desc: () => 'Each tick of your Shadow damage over time has a 15% chance to make your next Bone Lance instant.' },
    ] },
    { id: 'demo', name: 'Bonecraft', icon: ['imp', '#ff6020', '#400800'], desc: 'Raise and harden your skeleton.', talents: [
      { id: 'wl_impdmg', name: 'Sharpened Bones', row: 0, max: 3, icon: ['imp', '#ff8040', '#400800'], fx: { petDmg: 0.2, petSp: 0.1, petSpeed: 0.2, lead: 0.25, cost: 0.15 }, desc: (r) => `You fight through your skeleton. It deals ${20 * r}% more damage, closes on its foe ${20 * r}% faster and strikes with ${10 * r}% of your Spell Power. While it stands, your own spells deal ${25 * r}% less and cost ${15 * r}% less mana.` },
      { id: 'wl_embrace', name: 'Knitted Bone', row: 0, max: 3, icon: ['heart', '#c04080', '#300020'], fx: { sta: 0.05 }, desc: (r) => `+${5 * r}% Stamina.` },
      { id: 'wl_felsta', name: 'Reinforced Bones', row: 1, max: 3, icon: ['imp', '#c06030', '#300800'], fx: { petHp: 0.2, petDmg: 0.1, hp: 0.02, petThreat: 0.5 }, desc: (r) => `Your skeleton has ${20 * r}% more health, deals ${10 * r}% more damage and holds enemies ${50 * r}% harder. You have ${2 * r}% more health.` },
      { id: 'wl_dom', name: 'Swift Raising', row: 1, max: 2, icon: ['wind', '#c080ff', '#300040'], fx: { cast_wl_imp: 1, cost_wl_imp: 0.4, petMana: 0.01 }, desc: (r) => `Stir the Bones casts ${r} sec faster and costs ${40 * r}% less mana, and each of your skeleton's blows restores ${r}% of your mana.` },
      { id: 'wl_master', name: 'Master of Bones', row: 2, max: 2, icon: ['imp', '#ff9060', '#400800'], fx: { petDmg: 0.2, taken: 0.02 }, desc: (r) => `Your skeleton deals ${20 * r}% more damage and you take ${2 * r}% less damage.` },
      { id: 'wl_unholy', name: 'Grave Vigor', row: 2, max: 2, icon: ['imp', '#e07040', '#300800'], fx: { petHp: 0.1, sta: 0.03 }, desc: (r) => `Your skeleton has ${10 * r}% more health and you have +${3 * r}% Stamina.` },
      { id: 'wl_link', name: 'Marrow Ward', row: 3, max: 1, icon: ['blood', '#ff4060', '#300010'], fx: { soulLink: 1, dmg: 0.05 }, cap: 1, desc: () => '25% of the damage you take is taken by your skeleton instead, and you deal 5% more damage.' },
    ] },
    { id: 'destro', name: 'Deathcaller', icon: ['meteor', '#ff4000', '#200000'], desc: 'Bone and shadow, as hard as it gets.', talents: [
      { id: 'wl_bane', name: 'Marrow Splinters', row: 0, max: 3, icon: ['skull', '#a060ff', '#200040'], fx: { splinter: 0.2 }, noGear: 1, abs: ['wl_bolt'], desc: (r) => `Bone Lance bursts into splinters as it lands: every enemy fighting you in a line behind its target takes ${20 * r}% of its damage.` },
      { id: 'wl_devast', name: 'Deathly Focus', row: 0, max: 3, icon: ['burst', '#ff6040', '#300800'], fx: { scrit: 0.02 }, desc: (r) => `+${2 * r}% spell critical chance.` },
      { id: 'wl_ember', name: 'Bone Dust', row: 1, max: 3, icon: ['flame', '#ff6020', '#400800'], fx: { dmg_wl_bolt: 0.06, crit_wl_bolt: 0.02 }, desc: (r) => `Bone Lance deals ${6 * r}% more damage and has +${2 * r}% critical chance.` },
      { id: 'wl_mastery', name: 'Grave Mastery', row: 1, max: 2, icon: ['skull', '#8040c0', '#200830'], fx: { dmg_shadow: 0.06 }, desc: (r) => `Shadow damage +${6 * r}%.` },
      { id: 'wl_cinders', name: 'Soul Cinders', row: 2, max: 2, icon: ['skull', '#80ffa0', '#002010'], fx: { scrit: 0.03, dmg_shadow: 0.04 }, desc: (r) => `+${3 * r}% spell critical chance and Shadow damage +${4 * r}%.` },
      { id: 'wl_backlash', name: 'Spite', row: 2, max: 2, icon: ['burst', '#ff8040', '#300800'], fx: { leech_shadow: 0.03, taken: 0.02 }, desc: (r) => `Your Shadow damage heals you for ${3 * r}% of it and you take ${2 * r}% less damage.` },
      { id: 'wl_ruin', name: 'Death Knell', row: 3, max: 1, icon: ['meteor', '#ffa040', '#400000'], fx: { ruin: 1 }, cap: 1, desc: () => 'Your spell critical strikes deal double damage instead of 50% extra.' },
    ] },
  ],

  druid: [
    { id: 'balance', name: 'Starweaver', icon: ['moon', '#c0a0ff', '#201040'], desc: 'Moon and thorn from afar.', talents: [
      { id: 'd_impthorn', name: 'Improved Thornshot', row: 0, max: 3, icon: ['leaf', '#80d060', '#103000'], fx: { cast_d_thorn: 0.2, taken: 0.03, cost: 0.05 }, desc: (r) => `Thornshot casts ${(0.2 * r).toFixed(1)} sec faster, your spells cost ${5 * r}% less mana and you take ${3 * r}% less damage.` },
      { id: 'd_moonfury', name: 'Sky and Root', row: 0, max: 3, icon: ['moon', '#d0b0ff', '#201040'], fx: { dmg_arcane: 0.05, dmg_nature: 0.05, mana: 0.05 }, desc: (r) => `Arcane and Nature damage +${5 * r}% and +${5 * r}% maximum mana.` },
      { id: 'd_veng', name: 'Wild Vengeance', row: 1, max: 3, icon: ['star', '#e0c0ff', '#302050'], fx: { scrit: 0.02, dmg: 0.03 }, desc: (r) => `+${2 * r}% spell critical chance and +${3 * r}% damage.` },
      { id: 'd_starlight', name: "Starlight", row: 1, max: 2, icon: ['moon', '#e0d0ff', '#201040'], fx: { dmg_d_moon: 0.1, dot: 0.04, dmg: 0.02 }, desc: (r) => `Starseed deals ${10 * r}% more damage, damage over time +${4 * r}% and all damage +${2 * r}%.` },
      { id: 'd_vines', name: 'Tightened Briars', row: 2, max: 2, icon: ['vine', '#60c030', '#102000'], fx: { cd_d_vines: 3, dur_d_vines: 1 }, desc: (r) => `Bramble Snare cooldown reduced by ${3 * r} sec and it holds ${r} sec longer.` },
      { id: 'd_starfire', name: 'Starburn', row: 2, max: 2, icon: ['star', '#d0d0ff', '#202050'], fx: { scrit: 0.03, dmg_arcane: 0.05 }, desc: (r) => `+${3 * r}% spell critical chance and Arcane damage +${5 * r}%.` },
      { id: 'd_eclipse', name: 'Seedfall', row: 3, max: 1, icon: ['sun', '#ffe0a0', '#403060'], fx: { eclipse: 1 }, abs: ['d_thorn'], cap: 1, desc: () => `Thornshot has a 35% chance to also plant a free Starseed in the target, and gives back ${ECHO_REFUND * 100}% of its mana cost when it does.` },
    ] },
    { id: 'feral', name: 'Elderbark', icon: ['paw', '#8a5a30', '#201008'], desc: 'The strength of the old trees.', talents: [
      { id: 'd_hide', name: 'Thick Bark', row: 0, max: 3, icon: ['shield', '#a07040', '#201008'], fx: { armor: 0.1, hp: 0.01 }, desc: (r) => `+${10 * r}% armor and +${r}% maximum health.` },
      { id: 'd_savage', name: 'Heartwood Fury', row: 0, max: 3, icon: ['paw', '#c07040', '#301008'], fx: { bear: 0.08, dmg: 0.03 }, desc: (r) => `Your treant deals ${8 * r}% more damage, and all your damage +${3 * r}%.` },
      { id: 'd_heart', name: 'Wildheart', row: 1, max: 3, icon: ['heart', '#c08040', '#301008'], fx: { sta: 0.05, str: 0.03 }, desc: (r) => `+${5 * r}% Stamina and +${3 * r}% Strength.` },
      { id: 'd_furor', name: 'Deep Roots', row: 1, max: 2, icon: ['paw', '#ffa040', '#402008'], fx: { cost_d_bear: 0.5, speed: 0.03 }, desc: (r) => `Elderbark Form costs ${50 * r}% less mana and you move ${3 * r}% faster.` },
      { id: 'd_predator', name: 'Splintering Blows', row: 2, max: 2, icon: ['paw', '#e08040', '#301008'], fx: { bear: 0.05, crit: 0.01, dmg: 0.035 }, desc: (r) => `Your treant deals ${5 * r}% more damage, +${r}% critical strike chance and +${(3.5 * r).toFixed(1)}% damage.` },
      { id: 'd_instinct', name: 'Bark Instinct', row: 2, max: 2, icon: ['heart', '#c08040', '#301008'], fx: { hp: 0.03, taken: 0.02 }, desc: (r) => `+${3 * r}% maximum health and you take ${2 * r}% less damage.` },
      { id: 'd_primal', name: 'Ancient Bark', row: 3, max: 1, icon: ['paw', '#ff6020', '#401000'], fx: { primal: 1 }, abs: ['d_bear'], cap: 1, desc: () => 'In Elderbark Form you gain +6% critical strike chance and every critical blow heals you for 5% of your maximum health.' },
    ] },
    { id: 'restod', name: 'Grovewarden', icon: ['leaf', '#a0ff80', '#205010'], desc: 'The patience of the forest.', talents: [
      { id: 'd_intensity', name: 'Green Vigor', row: 0, max: 3, icon: ['drop', '#80c0ff', '#102040'], fx: { regen: 0.15 }, desc: (r) => `Mana regenerates ${15 * r}% faster.` },
      { id: 'd_gift', name: 'Verdant Gift', row: 0, max: 3, icon: ['leaf', '#a0ff80', '#205010'], fx: { heal: 0.1 }, desc: (r) => `Heals ${10 * r}% stronger.` },
      { id: 'd_natural', name: 'Rooted Body', row: 1, max: 3, icon: ['heart', '#80e060', '#204010'], fx: { hp: 0.04, armor: 0.04 }, desc: (r) => `+${4 * r}% maximum health and +${4 * r}% armor.` },
      { id: 'd_tranq', name: 'Calm Grove', row: 1, max: 2, icon: ['leaf', '#c0ffa0', '#305020'], fx: { cost: 0.07, dur_d_bloom: 2 }, desc: (r) => `Abilities cost ${7 * r}% less mana and Verdant Bloom lasts ${2 * r} sec longer.` },
      { id: 'd_seed', name: 'Seed of Renewal', row: 2, max: 2, icon: ['leaf', '#c0ff80', '#305010'], fx: { heal: 0.06, dur_d_bloom: 1 }, desc: (r) => `Heals ${6 * r}% stronger and Verdant Bloom lasts ${r} sec longer.` },
      { id: 'd_focus', name: 'Patient Roots', row: 2, max: 2, icon: ['leaf', '#a0e0a0', '#204020'], fx: { cost: 0.04, regen: 0.06 }, desc: (r) => `Abilities cost ${4 * r}% less mana and mana regenerates ${6 * r}% faster.` },
      { id: 'd_swift', name: 'Quickening Sap', row: 3, max: 1, icon: ['heart', '#c0ff80', '#306010'], fx: { swiftmend: 1 }, abs: ['d_bloom', 'd_tempest'], cap: 1, desc: () => 'Verdant Bloom also heals 50% of its total instantly, and Spirit Stampede heals you for 20% of the damage it deals.' },
    ] },
  ],
};

// Lookups
const TALENT_BY_ID = {};
for (const cls in TALENTS) for (const tree of TALENTS[cls]) for (const t of tree.talents) {
  t.tree = tree.id; t.cls = cls; TALENT_BY_ID[t.id] = t;
  if (t.row === 2) t.pick = tree.id + ':2'; // the row 2 pair: a hero learns one of the two
}

// Mastery: a small bonus for every point spent in a tree (up to MASTERY_CAP points), so that
// each of the 27 trees can carry a hero through the last bosses and up the Rift. Trees whose
// talents already do that have none. Keys are p.T keys: dmg (damage done), taken (damage taken).
const MASTERY_CAP = 16;
const TREE_MASTERY = {
  holy: { dmg: 0.015 }, resto: { dmg: 0.025, taken: 0.013 }, restod: { dmg: 0.01, taken: 0.006 },
};
function masteryText(treeId) {
  const m = TREE_MASTERY[treeId];
  if (!m) return '';
  const pc = (v) => +(v * 100).toFixed(1);
  return 'Mastery: ' + [m.dmg && `+${pc(m.dmg)}% damage`, m.taken && `${pc(m.taken)}% less damage taken`].filter(Boolean).join(' and ') + ' per point spent here';
}
// The tree each class's bots fill first (and the tree a find leans to while a hero has no talents).
const TALENT_MAIN = { warrior: 0, paladin: 2, hunter: 1, rogue: 1, priest: 0, shaman: 0, mage: 2, warlock: 0, druid: 1 };

// Default builds for the bots and the tree buttons of the talent window: talent ids
// in order, each entry spends one point (repeat an id for more ranks). The main tree
// is filled to its mastery (18 points), then the first rows of a second tree (11).
// Of a row 2 pair the plan takes the first. The second tree is otherIdx, or else the
// next tree whose first talent does not hand the fight to a pet: a spare build skips
// that talent, and the rest of that tree's first two rows cannot hold the 11 points.
function talentPlan(cls, treeIdx, otherIdx) {
  const trees = TALENTS[cls];
  const main = trees[treeIdx];
  const leads = (tr) => tr.talents.some((x) => x.fx && x.fx.lead);
  if (otherIdx == null || otherIdx === treeIdx) otherIdx = leads(trees[(treeIdx + 1) % 3]) ? (treeIdx + 2) % 3 : (treeIdx + 1) % 3;
  const other = trees[otherIdx];
  const order = [], picked = new Set();
  const fill = (tree, rows) => {
    for (const row of rows) for (const t of tree.talents.filter((x) => x.row === row && !(tree !== main && x.fx && x.fx.lead))) {
      if (t.pick) { if (picked.has(t.pick)) continue; picked.add(t.pick); }
      for (let i = 0; i < t.max; i++) if (order.length < LEVEL_CAP - 1) order.push(t.id);
    }
  };
  fill(main, [0, 1, 2, 3, 4, 5]);
  fill(other, [0, 1, 2]);
  return order;
}
