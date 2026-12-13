'use strict';
// Creature templates. `arch` picks the procedural body drawn by render.js.
// ab: special abilities (see AI in js/core/entities.js).
// xp: a creature worth more experience than its level says. One lives on each zone's side maps,
// unmarked: a good hunting ground is for the player to find.
// band: a mixed camp. Members standing close answer each other's fight, keep near their fire, and
// one that flees runs to the next of its band for help (js/core/entities.js).

// Health and damage by rank. Fights are meant to last: creatures soak more and hit a little
// softer, and a boss has three to four and a half times a common creature's health: a story boss is
// a fight of some 30-60 seconds for most talent trees, long enough to meet each of its phases and signature
// moves more than once (tools/fightsim.mjs). A boss's own hpMul evens them out: the two level-6
// bosses, met with few talents and spells, are smaller and hit softer; the late ones, met with a
// full kit, are larger.
const RANK = {
  normal: { hp: 1.2, dmg: 0.9, xp: 1, label: '' },
  elite: { hp: 2.04, dmg: 0.9, xp: 2.5, label: 'Elite' },
  boss: { hp: 4.2, dmg: 0.78, xp: 6, label: 'Boss' },
};

function mobBaseHp(L) { return 70 + 33 * L; }
function mobBaseDps(L) { return 2.6 + 1.15 * L; }

const MOBS = {
  // ---------------- Brightvale (1-5) ----------------
  young_wolf: { name: 'Young Wolf', arch: 'wolf', col: '#8a8070', col2: '#5e544a', size: 0.8, social: 1, junk: ['Ragged Pelt', 'fang'] },
  meadow_boar: { name: 'Meadow Boar', arch: 'boar', col: '#8a6248', col2: '#5a3e2e', size: 0.85, neutral: 1, junk: ['Boar Bristles', 'hide'] },
  ratkin_scav: { name: 'Ratkin Scavenger', foe: 1, arch: 'humanoid', look: { headType: 'rat', h: 0.78, w: 0.9, skin: '#8a7a6a', tail: 'rat', gear: { chest: '#6a5038', legs: '#4a3a2a', weapon: { sub: 'dagger', color: '#a0a0a0' } } }, flee: 1, money: 1 },
  redk_bandit: { name: 'Redkerchief Bandit', band: 'redk', foe: 1, arch: 'humanoid', look: { skin: '#d9a37a', hair: '#3a2a20', mask: '#c02020', gear: { chest: '#5a4030', legs: '#3a3030', hands: '#2a2020', feet: '#2a2020', weapon: { sub: 'sword', color: '#b0b0b0' } } }, social: 1, flee: 1, money: 1 },
  redk_lookout: { name: 'Redkerchief Lookout', band: 'redk', foe: 1, arch: 'humanoid', look: { skin: '#f1c9a5', hair: '#5a3b22', mask: '#c02020', gear: { chest: '#4a5030', legs: '#3a3030', feet: '#2a2020', weapon: { sub: 'bow', color: '#8a6a40' } } }, ranged: { school: 'physical', proj: 'arrow', range: 330 }, money: 1 },
  ridge_wolf: { name: 'Ridge Wolf', arch: 'wolf', col: '#6a6a72', col2: '#44444c', size: 0.95, social: 1, junk: ['Wolf Fang', 'fang'] },
  ratkin_digger: { name: 'Ratkin Digger', foe: 1, arch: 'humanoid', look: { headType: 'rat', h: 0.8, w: 0.95, skin: '#6a5a4a', tail: 'rat', helm: '#c0a040', gear: { chest: '#5a4030', legs: '#3a2a20', weapon: { sub: 'mace', color: '#8a8a8a' } } }, flee: 1, money: 1, social: 1 },
  gnawbone: {
    name: 'Gnawbone the Rat King', arch: 'humanoid', rank: 'boss', hpMul: 0.9, dmgMul: 0.85, size: 1.45, lootPrefix: "Gnawbone's",
    look: { headType: 'rat', h: 0.9, w: 1.2, skin: '#7a6a5a', tail: 'rat', crown: '#e0c040', gear: { chest: '#6a2a2a', legs: '#3a2a20', weapon: { sub: 'mace', color: '#c0a060' } } },
    ab: [{ t: 'stomp', name: 'Tail Sweep', cd: 9, r: 110, mult: 1.6 }, { t: 'summon', at: [0.6, 0.3], mob: 'ratkin_digger', n: 1 }],
    phases: [{ at: 0.5, yell: 'Gnawbone shrieks, and the tunnel roof starts to give way!', cdMul: 0.9,
      add: [{ t: 'rain', sig: 1, name: 'Burrow Collapse', cd: 13, n: 3, arm: 1.2, school: 'nature', color: '#c8a070' }] }],
  },

  // ---------------- Scorchfield (1-5) ----------------
  dune_hyena: { name: 'Dune Hyena', arch: 'wolf', col: '#c0a060', col2: '#8a6a3a', spots: 1, size: 0.8, social: 1, junk: ['Mangy Pelt', 'hide'] },
  scrub_scorpion: { name: 'Scrub Scorpion', arch: 'scorpion', col: '#b06a30', col2: '#6a3a18', size: 0.75, ab: [{ t: 'poison', chance: 0.25, mult: 0.8, dur: 9 }], junk: ['Chitin Shard', 'junk'] },
  razorback: { name: 'Razorback', arch: 'boar', col: '#5a3a2a', col2: '#2a1a12', spikes: 1, size: 0.9, junk: ['Razor Tusk', 'fang'] },
  sandscale_raider: { name: 'Sandscale Raider', band: 'sandscale', foe: 1, arch: 'humanoid', look: { headType: 'lizard', skin: '#c0a050', tail: 'lizard', gear: { chest: '#8a3a20', legs: '#5a3a20', weapon: { sub: 'axe', color: '#a0a0a0' } } }, social: 1, flee: 1, money: 1 },
  sandscale_seer: { name: 'Sandscale Seer', band: 'sandscale', foe: 1, arch: 'humanoid', look: { headType: 'lizard', skin: '#d0b060', tail: 'lizard', robe: 1, gear: { chest: '#3a5a8a', legs: '#3a5a8a', weapon: { sub: 'staff', color: '#8a6a40', color2: '#ff8040' } } }, ranged: { school: 'fire', proj: 'fire', range: 300 }, money: 1 },
  dust_devil: { name: 'Dust Devil', arch: 'elemental', kind: 'air', col: '#d8c090', col2: '#a08050', size: 0.85, junk: ['Sandy Grit', 'junk'] },
  sizzrak: {
    name: 'Warchief Sizzrak', arch: 'humanoid', rank: 'boss', hpMul: 0.9, dmgMul: 0.85, size: 1.4, lootPrefix: "Sizzrak's",
    look: { headType: 'lizard', skin: '#b08a40', tail: 'lizard', helm: '#a02020', gear: { chest: '#8a2020', legs: '#5a3a20', hands: '#3a2a10', weapon: { sub: 'axe', color: '#d0d0d0' } } },
    ab: [{ t: 'charge', cd: 10, name: 'Dune Rush' }, { t: 'stomp', name: 'Sand Slam', cd: 8, r: 105, mult: 1.6 }, { t: 'summon', at: [0.6, 0.3], mob: 'sandscale_raider', n: 1 }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.5, yell: 'Warchief Sizzrak strikes the ground, and the sand begins to ripple!', cdMul: 0.9,
      add: [{ t: 'wave', sig: 1, name: 'Sand Ripple', cd: 12, tell: 1.2, mult: 1.4, color: '#e8c878' }] }],
  },

  // ---------------- Greywood Forest (5-9) ----------------
  timber_wolf: { name: 'Timber Wolf', arch: 'wolf', col: '#5a5a5e', col2: '#38383c', size: 1, social: 1, junk: ['Thick Wolf Pelt', 'hide'] },
  greywood_spider: { name: 'Greywood Spider', arch: 'spider', col: '#5a6a4a', col2: '#2a3420', size: 0.9, ab: [{ t: 'web', cd: 14, dur: 3 }, { t: 'poison', chance: 0.2, mult: 0.7, dur: 9 }], junk: ['Spider Leg', 'junk'] },
  mossback_bear: { name: 'Mossback Bear', neutral: 1, arch: 'bear', col: '#5a4030', col2: '#4a7a3a', size: 1, junk: ['Bear Claw', 'fang'] },
  thornling: { name: 'Thornling', arch: 'treant', col: '#6a4a2a', col2: '#4a8a3a', size: 0.8, junk: ['Twisted Bark', 'junk'] },
  withered_cultist: { name: 'Withered Cultist', band: 'grave', foe: 1, arch: 'humanoid', look: { skin: '#c0b0a0', hood: '#4a2a5a', robe: 1, gear: { chest: '#3a1a4a', legs: '#3a1a4a', weapon: { sub: 'staff', color: '#4a3a2a', color2: '#a060ff' } } }, ranged: { school: 'shadow', proj: 'shadow', range: 300 }, money: 1, social: 1 },
  restless_skeleton: { name: 'Restless Skeleton', band: 'grave', arch: 'humanoid', look: { headType: 'skull', skin: '#e0dcc8', bones: 1, w: 0.85, gear: { chest: '#5a5040', weapon: { sub: 'sword', color: '#8a8a80' } } }, money: 1, social: 1 },
  ghoul: { name: 'Hungering Ghoul', arch: 'humanoid', look: { headType: 'ghoul', skin: '#8a9a80', hunch: 1, gear: { legs: '#4a4038' } }, speed: 1.1, money: 1, ab: [{ t: 'poison', chance: 0.2, mult: 0.6, dur: 9, name: 'Festering Bite' }] },
  hollow_brigand: { name: 'Hollow Brigand', foe: 1, arch: 'humanoid', look: { skin: '#a86f4c', hair: '#2a2320', mask: '#2a4a2a', gear: { chest: '#3a4a2a', legs: '#2a3020', hands: '#2a2020', feet: '#2a2020', weapon: { sub: 'axe', color: '#a0a0a0' } } }, social: 1, flee: 1, money: 1, ab: [{ t: 'bash', cd: 14, dur: 1.5, name: 'Haft Knock' }] },
  morvane: {
    name: 'Morvane the Gravecaller', arch: 'humanoid', rank: 'boss', hpMul: 0.85, size: 1.3, lootPrefix: "Morvane's",
    look: { headType: 'skull', skin: '#d8d4c0', bones: 1, hood: '#2a1a3a', robe: 1, glowEyes: '#a060ff', gear: { chest: '#2a1a3a', legs: '#2a1a3a', weapon: { sub: 'staff', color: '#3a3a3a', color2: '#a060ff' } } },
    ranged: { school: 'shadow', proj: 'shadow', range: 320 },
    ab: [{ t: 'stomp', name: 'Grave Burst', cd: 10, r: 105, mult: 1.6 }, { t: 'nova', name: 'Grave Pulse', cd: 12, r: 170, mult: 2.0, cast: 2.2, school: 'shadow' }, { t: 'summon', at: [0.7, 0.4], mob: 'restless_skeleton', n: 1 }],
    phases: [{ at: 0.5, yell: 'Morvane draws a pale circle about himself, and the dead stir beyond it!', cdMul: 0.9,
      add: [{ t: 'eye', sig: 1, name: 'Circle of the Dead', cd: 15, cast: 2.4, r: 100, mult: 2, school: 'shadow' }] }],
  },

  // ---------------- Saltmarsh Coast (9-12) ----------------
  shore_crab: { name: 'Shore Crab', neutral: 1, arch: 'crab', col: '#c04a30', col2: '#7a2a18', size: 0.9, junk: ['Cracked Shell', 'junk'] },
  mireling: { name: 'Mireling Raider', band: 'mire', foe: 1, arch: 'humanoid', look: { headType: 'fish', skin: '#4a9a8a', h: 0.85, fins: '#2a6a7a', gear: { legs: '#5a4030', weapon: { sub: 'dagger', color: '#c0c0c0' } } }, social: 1, flee: 1, money: 1 },
  harpy: { name: 'Saltspray Harpy', arch: 'humanoid', look: { skin: '#d8b8a0', hair: '#8a5a8a', wings: '#7a5a8a', birdLegs: 1, gear: { chest: '#6a4a6a' } }, fly: 1, money: 1, junk: ['Harpy Talon', 'fang'] },
  tidecaller: { name: 'Mireling Tidecaller', band: 'mire', foe: 1, arch: 'humanoid', look: { headType: 'fish', skin: '#3a8aaa', h: 0.85, fins: '#2a5a8a', robe: 1, gear: { chest: '#2a4a6a', legs: '#2a4a6a', weapon: { sub: 'staff', color: '#6a5a3a', color2: '#60c0ff' } } }, ranged: { school: 'frost', proj: 'frost', range: 300 }, ab: [{ t: 'heal', cd: 14, mult: 0.25, cast: 2 }], money: 1 },
  drowned_sailor: { name: 'Drowned Sailor', arch: 'humanoid', look: { headType: 'ghoul', skin: '#7a9a9a', hair: '#2a3a3a', gear: { chest: '#3a4a6a', legs: '#5a5040', weapon: { sub: 'sword', color: '#7a8a7a' } } }, money: 1, social: 1 },
  brinescale: {
    name: 'Oracle Brinescale', foe: 1, arch: 'humanoid', rank: 'elite', size: 1.25, lootPrefix: "Brinescale's",
    look: { headType: 'fish', skin: '#2a7aaa', fins: '#e0c040', robe: 1, crown: '#e0c040', gear: { chest: '#1a3a6a', legs: '#1a3a6a', weapon: { sub: 'staff', color: '#6a5a3a', color2: '#60ffff' } } },
    ranged: { school: 'frost', proj: 'frost', range: 320 }, ab: [{ t: 'heal', cd: 12, mult: 0.15, cast: 2 }, { t: 'nova', name: 'Brine Swell', cd: 13, r: 150, mult: 1.6, cast: 2, school: 'frost' }],
  },
  bramm: {
    name: 'Captain Bramm the Drowned', arch: 'humanoid', rank: 'boss', hpMul: 0.95, size: 1.4, lootPrefix: "Bramm's",
    look: { headType: 'ghoul', skin: '#6a9a9a', hat: '#2a2a2a', beard: true, hair: '#2a3a3a', gear: { chest: '#5a1a1a', legs: '#2a2a3a', hands: '#2a2a2a', feet: '#1a1a1a', weapon: { sub: 'sword', color: '#d0c080' } } },
    ab: [{ t: 'stomp', name: 'Anchor Swing', cd: 8, r: 115, mult: 1.7 }, { t: 'charge', cd: 12, name: 'Boarding Rush' }, { t: 'summon', at: [0.6, 0.3], mob: 'drowned_sailor', n: 1 }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.5, yell: 'Captain Bramm bellows for the guns to be run out!', cdMul: 0.9,
      add: [{ t: 'sweep', sig: 1, name: 'Cannonade', cd: 12, tell: 1.3, len: 280, mult: 2, color: '#d8e8f0' }] }],
  },

  // ---------------- Duskfen Swamp (12-15) ----------------
  bog_lurker: { name: 'Bog Lurker', arch: 'croc', col: '#4a5a3a', col2: '#2a3420', size: 1, junk: ['Scaly Hide', 'hide'] },
  fen_ooze: { name: 'Fen Ooze', neutral: 1, arch: 'slime', col: '#6a9a3a', col2: '#3a5a1a', size: 0.9, ab: [{ t: 'poison', chance: 0.3, mult: 0.6, dur: 9, name: 'Acidic Slime' }], junk: ['Gooey Residue', 'junk'] },
  spore_shambler: { name: 'Spore Shambler', arch: 'treant', col: '#8a7a6a', col2: '#b04a6a', cap: 1, size: 0.95, junk: ['Glowing Spores', 'junk'] },
  bog_witch: { name: 'Bog Witch', foe: 1, arch: 'humanoid', look: { skin: '#8aa070', hair: '#3a3a2a', hood: '#2a3a1a', robe: 1, hunch: 1, gear: { chest: '#2a3a1a', legs: '#2a3a1a', weapon: { sub: 'staff', color: '#3a2a1a', color2: '#80ff40' } } }, ranged: { school: 'nature', proj: 'nature', range: 300 }, ab: [{ t: 'web', cd: 16, dur: 3, name: 'Bog Snare' }], money: 1 },
  gloom_bat: { name: 'Gloom Bat', arch: 'bat', col: '#4a3a4a', col2: '#2a1a2a', size: 0.9, fly: 1, social: 1, junk: ['Leathery Wing', 'hide'] },
  blackscale: { name: 'Blackscale Warrior', foe: 1, arch: 'humanoid', look: { headType: 'lizard', skin: '#3a4a3a', tail: 'lizard', helm: '#5a5a5a', gear: { chest: '#4a4a4a', legs: '#2a2a2a', weapon: { sub: 'sword', color: '#c0c0c0' }, offhand: { sub: 'shield', color: '#4a3a2a' } } }, social: 1, money: 1, ab: [{ t: 'bash', cd: 12, dur: 1.5, name: 'Buckler Smash' }] },
  hydrax: {
    name: 'Hydrax the Fen Wyrm', arch: 'drake', rank: 'boss', hpMul: 1.1, col: '#4a7a3a', col2: '#2a4a1a', size: 1.55, lootPrefix: "Hydrax's",
    ab: [{ t: 'stomp', name: 'Tail Crash', cd: 9, r: 115, mult: 1.7 }, { t: 'nova', name: 'Venom Breath', cd: 11, r: 165, mult: 1.9, cast: 2, school: 'nature' }, { t: 'charge', cd: 14, name: 'Wyrm Rush' }, { t: 'poison', chance: 0.3, mult: 0.6, dur: 9 }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.5, yell: 'Hydrax rears up, venom streaming from its jaws!', cdMul: 0.9,
      add: [{ t: 'sweep', sig: 1, name: 'Venom Spray', cd: 12, tell: 1.3, len: 280, mult: 2, school: 'nature', color: '#a0e060' }] }],
  },

  // ---------------- Cinderpeak Foothills (15-18) ----------------
  ash_hound: { name: 'Ash Hound', arch: 'wolf', col: '#3a3030', col2: '#1a1414', ember: 1, size: 1, social: 1, junk: ['Charred Pelt', 'hide'] },
  cinder_imp: { name: 'Cinder Imp', arch: 'imp', col: '#d04a20', col2: '#6a1a08', size: 0.9, ranged: { school: 'fire', proj: 'fire', range: 300 }, money: 1, social: 1 },
  magma_elemental: { name: 'Magma Elemental', arch: 'elemental', kind: 'magma', col: '#5a3a30', col2: '#ff6020', size: 1.1, junk: ['Smoldering Rock', 'junk'] },
  fire_beetle: { name: 'Fire Beetle', neutral: 1, arch: 'beetle', col: '#8a2a10', col2: '#ffa030', size: 0.95, junk: ['Glowing Carapace', 'junk'] },
  cinder_ogre: { name: 'Cinder Ogre', band: 'ogre', foe: 1, arch: 'humanoid', look: { headType: 'ogre', skin: '#a08a6a', h: 1.3, w: 1.45, gear: { legs: '#5a3a20', chest: '#4a3a2a', weapon: { sub: 'mace', color: '#6a5040' } } }, size: 1.1, social: 1, money: 1, ab: [{ t: 'stomp', name: 'Ground Pound', cd: 12, r: 90, mult: 1.3 }] },
  ogre_mystic: { name: 'Ogre Firemystic', band: 'ogre', foe: 1, arch: 'humanoid', look: { headType: 'ogre', skin: '#b09a7a', h: 1.25, w: 1.35, robe: 1, gear: { chest: '#8a2a1a', legs: '#8a2a1a', weapon: { sub: 'staff', color: '#4a3a2a', color2: '#ff6020' } } }, size: 1.05, ranged: { school: 'fire', proj: 'fire', range: 300 }, money: 1 },
  flamescale_drake: { name: 'Flamescale Drake', arch: 'drake', col: '#a03a20', col2: '#5a1a10', size: 1, ab: [{ t: 'nova', name: 'Flame Breath', cd: 14, r: 120, mult: 1.3, cast: 1.5, school: 'fire' }] },
  ignaroth: {
    name: 'Ignaroth the Molten', arch: 'elemental', kind: 'magma', rank: 'boss', hpMul: 1.05, col: '#4a2a20', col2: '#ff7020', size: 1.7, lootPrefix: "Ignaroth's",
    ranged: { school: 'fire', proj: 'fire', range: 320 },
    ab: [{ t: 'nova', name: 'Eruption', cd: 12, r: 175, mult: 2.0, cast: 2.2, school: 'fire' }, { t: 'stomp', name: 'Magma Slam', cd: 9, r: 110, mult: 1.5 }, { t: 'summon', at: [0.65, 0.35], mob: 'cinder_imp', n: 2 }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.5, yell: 'Ignaroth splits open, and the sky above the peak glows red!', cdMul: 0.9,
      add: [{ t: 'rain', sig: 1, name: 'Meteor Shower', cd: 15, n: 5, arm: 1.2, pct: 0.1, school: 'fire', color: '#ff7a28' }] }],
  },

  // ---------------- Thunderfern Basin (18-24) ----------------
  fern_raptor: { name: 'Fernclaw Raptor', arch: 'wolf', col: '#3a8a4a', col2: '#e0a030', size: 1.5, speed: 1.15, social: 1, ab: [{ t: 'charge', cd: 11, name: 'Fernleap' }], junk: ['Raptor Claw', 'fang'] },
  snapvine: { name: 'Snapvine', arch: 'treant', col: '#2a6a3a', col2: '#d04a70', size: 1.05, speed: 0.8, ab: [{ t: 'poison', chance: 0.3, mult: 0.7, dur: 9, name: 'Digestive Sap' }, { t: 'web', cd: 16, dur: 2.5, name: 'Grasping Vines' }], junk: ['Sticky Tendril', 'junk'] },
  hornback: { name: 'Hornback', neutral: 1, arch: 'boar', col: '#7a8a5a', col2: '#e8dcc0', size: 1.7, hpMul: 1.15, speed: 0.9, ab: [{ t: 'charge', cd: 12, name: 'Horn Rush' }], junk: ['Thick Frill Scale', 'hide'] },
  skyscreamer: { name: 'Skyscreamer', arch: 'bat', col: '#b06a3a', col2: '#f0d080', size: 1.7, fly: 1, ab: [{ t: 'bash', cd: 14, dur: 1.2, name: 'Piercing Shriek' }], junk: ['Leathery Wing', 'hide'] },
  sailback: { name: 'Sailback', xp: 1.25, arch: 'croc', col: '#4a6a7a', col2: '#e07a40', size: 2, speed: 0.9, ab: [{ t: 'charge', cd: 13, name: 'Lunge' }], junk: ['Sail Spine', 'fang'] },
  vinemask_stalker: { name: 'Vinemask Stalker', band: 'vinemask', foe: 1, arch: 'humanoid', look: { skin: '#5a8a4a', h: 0.9, hood: '#8a5a2a', gear: { chest: '#4a6a2a', legs: '#5a4028', weapon: { sub: 'dagger', color: '#d8d0b0' } } }, social: 1, flee: 1, money: 1, ab: [{ t: 'poison', chance: 0.3, mult: 0.7, dur: 8, name: 'Dart Venom' }] },
  vinemask_hexer: { name: 'Vinemask Hexer', band: 'vinemask', foe: 1, arch: 'humanoid', look: { skin: '#5a8a4a', h: 0.95, hood: '#d0a030', robe: 1, gear: { chest: '#3a5a2a', legs: '#3a5a2a', weapon: { sub: 'staff', color: '#6a4a2a', color2: '#60e080' } } }, ranged: { school: 'nature', proj: 'nature', range: 300 }, ab: [{ t: 'web', cd: 16, dur: 3, name: 'Hex of Roots' }], money: 1 },
  sunstone_idol: { name: 'Sunstone Idol', arch: 'elemental', still: 1, col: '#8a8a70', col2: '#ffd040', size: 0.95, hpMul: 1.1, speed: 0.85, ab: [{ t: 'stomp', name: 'Temple Quake', cd: 11, r: 100, mult: 1.4 }], junk: ['Chipped Sunstone', 'gem'] },
  shriekmother: {
    name: 'The Shriekmother', arch: 'bat', rank: 'elite', col: '#8a4a2a', col2: '#f0d080', size: 2.8, fly: 1, lootPrefix: "Shriekmother's",
    ab: [{ t: 'nova', name: 'Storm Shriek', cd: 13, r: 150, mult: 1.5, cast: 1.8, school: 'nature' }, { t: 'charge', cd: 11, name: 'Dive' }, { t: 'summon', at: [0.5], mob: 'skyscreamer', n: 2 }],
  },
  tyrannox: {
    name: 'Tyrannox, the Basin King', arch: 'drake', rank: 'boss', hpMul: 1, col: '#4a5a3a', col2: '#80d0ff', size: 1.7, lootPrefix: "Tyrannox's",
    ab: [{ t: 'nova', name: 'Thunder Roar', cd: 12, r: 170, mult: 1.9, cast: 2.1, school: 'nature' }, { t: 'stomp', name: 'Earthshaker', cd: 9, r: 115, mult: 1.5 }, { t: 'charge', cd: 14, name: 'Kingstride' },
      { t: 'summon', at: [0.6, 0.3], mob: 'fern_raptor', n: 2 }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.5, yell: 'Tyrannox stamps twice, and the whole basin shakes!', cdMul: 0.9,
      add: [{ t: 'wave', sig: 1, name: 'Twin Tremor', cd: 13, tell: 1.0, mult: 1.4, count: 2, gap: 0.6, color: '#a8d8ff' }] }],
  },

  // ---------------- Frostspire Heights (18-20) ----------------
  frost_wolf: { name: 'Frostfang Wolf', arch: 'wolf', col: '#d8e0e8', col2: '#9aa8b8', size: 1.05, social: 1, junk: ['Frosted Pelt', 'hide'] },
  yeti: { name: 'Shaggy Yeti', arch: 'humanoid', look: { headType: 'yeti', skin: '#e8eef0', fur: 1, h: 1.25, w: 1.4, gear: {} }, size: 1.1, junk: ['Yeti Fur', 'hide'], ab: [{ t: 'bash', cd: 13, dur: 1.5, name: 'Snowfist' }] },
  ice_elemental: { name: 'Rime Elemental', arch: 'elemental', kind: 'ice', col: '#a0d0f0', col2: '#e0f8ff', size: 1.05, ab: [{ t: 'web', cd: 15, dur: 3, name: 'Frost Grip' }], junk: ['Everfrost Shard', 'junk'] },
  frost_skeleton: { name: 'Frostbound Skeleton', arch: 'humanoid', look: { headType: 'skull', skin: '#c8e0f0', bones: 1, glowEyes: '#60d0ff', w: 0.9, helm: '#6a7a8a', gear: { chest: '#4a5a6a', weapon: { sub: 'axe', color: '#a0c0e0' } } }, money: 1, social: 1 },
  obsidian_knight: { name: 'Obsidian Knight', band: 'obsidian', foe: 1, arch: 'humanoid', look: { skin: '#c0a090', helm: '#1a1a22', visor: '#ff4040', gear: { chest: '#22222c', legs: '#1a1a22', hands: '#1a1a22', feet: '#1a1a22', weapon: { sub: 'sword', color: '#5a5a6a' }, offhand: { sub: 'shield', color: '#2a2a34' } } }, money: 1, social: 1, ab: [{ t: 'bash', cd: 12, dur: 1.5, name: 'Shield Shove' }] },
  obsidian_acolyte: { name: 'Obsidian Acolyte', band: 'obsidian', foe: 1, arch: 'humanoid', look: { skin: '#b0a0a0', hood: '#1a1a22', robe: 1, glowEyes: '#ff4040', gear: { chest: '#1a1a22', legs: '#1a1a22', weapon: { sub: 'staff', color: '#2a2a2a', color2: '#ff3030' } } }, ranged: { school: 'shadow', proj: 'shadow', range: 300 }, ab: [{ t: 'heal', cd: 15, mult: 0.2, cast: 2 }], money: 1 },

  // ---------------- Obsidian Citadel (20) ----------------
  citadel_guard: { name: 'Citadel Dreadguard', foe: 1, arch: 'humanoid', rank: 'elite', size: 1.15, look: { skin: '#a08070', helm: '#101016', visor: '#ff3030', horns: false, gear: { chest: '#141418', legs: '#101014', hands: '#101014', feet: '#101014', weapon: { sub: 'axe', color: '#4a4a5a' }, offhand: { sub: 'shield', color: '#1a1a22' } } }, money: 1, ab: [{ t: 'bash', cd: 12, dur: 1.5, name: 'Tower Shove' }, { t: 'stomp', name: 'Dread Sweep', cd: 9, r: 90, mult: 1.2 }] },
  bone_colossus: { name: 'Bone Colossus', arch: 'humanoid', rank: 'elite', size: 1.5, look: { headType: 'skull', skin: '#d8d0b8', bones: 1, glowEyes: '#ff4040', w: 1.2, gear: { weapon: { sub: 'mace', color: '#d8d0b8' } } }, ab: [{ t: 'stomp', name: 'Bone Quake', cd: 9, r: 120, mult: 1.4 }] },
  vexa: {
    name: 'Commander Vexa', arch: 'humanoid', rank: 'boss', hpMul: 1.2, size: 1.3, lootPrefix: "Vexa's",
    look: { skin: '#d0a890', hair: '#e0e0e8', helm: '#202028', visor: '#ff3030', gear: { chest: '#2a1a2a', legs: '#1a1a22', hands: '#1a1a22', feet: '#1a1a22', weapon: { sub: 'sword', color: '#c03030' }, offhand: { sub: 'shield', color: '#2a1a2a' } } },
    ab: [{ t: 'charge', cd: 9, name: 'Crimson Advance' }, { t: 'bash', cd: 11, dur: 2, name: 'Pommel Crack' }, { t: 'stomp', name: 'Ashen Sweep', cd: 10, r: 120, mult: 1.5 }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.5, yell: 'Commander Vexa raises her blade high: no more drills!', cdMul: 0.9,
      add: [{ t: 'sweep', sig: 1, name: 'Blade Arc', cd: 11, tell: 1.3, len: 280, mult: 2, color: '#ff9080' }] }],
  },
  malgrath: {
    name: 'Malgrath the Undying', arch: 'humanoid', rank: 'boss', size: 1.6, lootPrefix: "Malgrath's",
    look: { headType: 'skull', skin: '#c8d0d8', bones: 1, crown: '#6a8aff', glowEyes: '#60a0ff', robe: 1, gear: { chest: '#141a2a', legs: '#141a2a', hands: '#2a3a5a', weapon: { sub: 'staff', color: '#2a2a3a', color2: '#60a0ff' } } },
    ranged: { school: 'frost', proj: 'frost', range: 340 }, hpMul: 0.9,
    ab: [{ t: 'stomp', name: 'Soul Rend', cd: 8, r: 120, mult: 1.9 }, { t: 'nova', name: 'Death Wave', cd: 11, r: 185, mult: 2.0, cast: 2.2, school: 'shadow' }, { t: 'web', cd: 13, dur: 3, name: 'Grave Chill' }, { t: 'summon', at: [0.7, 0.4], mob: 'frost_skeleton', n: 1 }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.66, yell: 'Malgrath calls the winter of the grave about him!', cdMul: 0.9,
      add: [{ t: 'eye', sig: 1, name: 'Soul Gale', cd: 15, cast: 2.4, r: 100, mult: 2, school: 'frost' }] },
    { at: 0.33, yell: 'Malgrath shatters his dead, and their bones rain down!', cdMul: 0.9,
      add: [{ t: 'rain', sig: 1, name: 'Grave Shards', cd: 13, n: 4, arm: 1.2, school: 'frost', color: '#d0e0f8' }] }],
  },

  // ---------------- companions ----------------
  pet_wolf: { name: 'Wolf', arch: 'wolf', col: '#7a6450', col2: '#4a3a2a', size: 0.9, pet: 1 },
  // the Wildwarden's Elderbark Form (drawn for the player, never spawned)
  ironbark: { name: 'Elderbark', arch: 'treant', col: '#5a4028', col2: '#5f8a3a', size: 1.15, pet: 1 },
  pet_skeleton: { name: 'Skeleton', arch: 'humanoid', sprite: 'restless_skeleton', look: { headType: 'skull', skin: '#e0dcc8', bones: 1, w: 0.85, gear: { chest: '#5a5040', weapon: { sub: 'sword', color: '#8a8a80' } } }, size: 0.95, pet: 1 },
  pet_imp: { name: 'Imp', arch: 'imp', col: '#e05020', col2: '#7a1a08', size: 0.75, pet: 1, ranged: { school: 'fire', proj: 'fire', range: 320 } },
  // ---- Starfall Reach
  cloud_ray: { name: 'Skyray', neutral: 1, arch: 'bat', col: '#2a4a9a', col2: '#60d0ff', size: 1.7, fly: 1, social: 1, junk: ['Ray Fin', 'hide'] },
  star_stag: { name: 'Starhorn Stag', neutral: 1, arch: 'humanoid', size: 1.4, look: { skin: '#e8ecf4' }, ab: [{ t: 'charge', cd: 12, name: 'Starhorn Rush' }], junk: ['Starlit Hide', 'hide'] },
  aether_wisp: { name: 'Aether Wisp', arch: 'imp', col: '#a0d8ff', col2: '#ffffff', size: 1.5, fly: 1, ranged: { school: 'arcane', proj: 'arcane', range: 300 }, junk: ['Fading Spark', 'gem'] },
  rune_golem: { name: 'Runebound Golem', arch: 'elemental', kind: 'stone', col: '#7a7a70', col2: '#60e0e0', size: 0.86, hpMul: 1.3, speed: 0.82, atkSpeed: 2.5,
    ab: [{ t: 'stomp', name: 'Rune Slam', cd: 10, r: 100, mult: 1.3 }], junk: ['Cracked Runestone', 'junk'] },
  eclipse_acolyte: { name: 'Eclipse Acolyte', band: 'eclipse', foe: 1, arch: 'humanoid', size: 1.05, look: { skin: '#b0a0a0', hood: '#1a2250', robe: 1, gear: { chest: '#1a2250', legs: '#1a2250', weapon: { sub: 'staff', color: '#c0a040', color2: '#6080ff' } } },
    ranged: { school: 'shadow', proj: 'shadow', range: 300 }, ab: [{ t: 'heal', cd: 15, mult: 0.2, cast: 2 }], social: 1, money: 1 },
  eclipse_knight: { name: 'Eclipse Knight', band: 'eclipse', foe: 1, arch: 'humanoid', size: 1.12, look: { skin: '#a08070', helm: '#1a1a2a', visor: '#60a0ff', gear: { chest: '#1a1a2a', legs: '#141420', hands: '#141420', feet: '#141420', weapon: { sub: 'sword', color: '#60a0ff' }, offhand: { sub: 'shield', color: '#1a1a2a' } } },
    ab: [{ t: 'bash', cd: 13, dur: 1.5, name: 'Crescent Bash' }], social: 1, money: 1 },
  zephyra: {
    name: 'Zephyra, Storm Matriarch', arch: 'drake', rank: 'boss', size: 1.7, hpMul: 1.3, col: '#8a96a8', col2: '#e0e8f0', lootPrefix: "Zephyra's",
    ab: [{ t: 'charge', cd: 10, name: 'Gale Swoop' }, { t: 'stomp', name: 'Skyquake', cd: 9, r: 130, mult: 1.6 }, { t: 'nova', name: 'Tempest', cd: 14, r: 180, mult: 1.8, cast: 2.2, school: 'nature' }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.5, yell: 'Zephyra beats her wings, and a storm front rolls across the sky!', cdMul: 0.9,
      add: [{ t: 'wave', sig: 1, name: 'Storm Front', cd: 14, tell: 1.0, mult: 1.4, color: '#c0d8ff',
        rain: { name: 'Lightning Rain', n: 3, arm: 1.2, school: 'nature', color: '#80c0ff' } }] }],
  },
  vhalor: {
    name: 'Vhalor, the Eclipse King', arch: 'humanoid', rank: 'boss', size: 1.8, lootPrefix: "Vhalor's", final: 1,
    look: { skin: '#b0a8a0', helm: '#101018', visor: '#ffc040', crown: '#ffc040', gear: { chest: '#14141c', legs: '#101014', hands: '#101014', feet: '#101014', weapon: { sub: 'sword', color: '#ffd060' } } },
    hpMul: 1.2,
    ab: [{ t: 'stomp', name: 'Dusk Hammer', cd: 8, r: 125, mult: 1.9 }, { t: 'nova', name: 'Total Eclipse', cd: 12, r: 190, mult: 2.1, cast: 2.2, school: 'shadow' }, { t: 'web', cd: 14, dur: 3, name: 'Umbral Chains' },
      { t: 'summon', at: [0.65, 0.35], mob: 'eclipse_knight', n: 2 }, { t: 'charge', cd: 15, name: 'Eclipse Stride' }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.66, yell: "Vhalor's blade drinks the light: the eclipse begins!", cdMul: 0.9,
      add: [{ t: 'sweep', sig: 1, name: 'Crescent Cleave', cd: 12, tell: 1.3, len: 280, mult: 2, school: 'shadow', color: '#ffd060' }] },
    { at: 0.33, yell: 'Vhalor tears the stars from the sky!', cdMul: 0.9,
      add: [{ t: 'eye', sig: 1, name: 'Heart of the Eclipse', cd: 16, cast: 2.4, r: 100, mult: 2, school: 'shadow' },
        { t: 'rain', sig: 1, name: 'Falling Stars', cd: 14, n: 4, arm: 1.2, school: 'arcane', color: '#ffd878' }] }],
  },
  // ---- side roads: two more kinds in every zone (js/data/world.js, SIDE_ROADS)
  vale_hornet: { name: 'Vale Hornet', arch: 'bat', col: '#e0a020', col2: '#2a2018', size: 1.15, fly: 1, social: 1, ab: [{ t: 'poison', chance: 0.25, mult: 0.6, dur: 8, name: 'Sting' }], junk: ['Hornet Wing', 'junk'] },
  scarecrow: { name: 'Harvest Scarecrow', xp: 1.25, arch: 'humanoid', size: 1.05, look: { skin: '#b89a60', hood: '#8a6a3a', gear: { chest: '#7a5a30', legs: '#5a4428' } }, junk: ['Hexed Straw', 'junk'] },
  mudjaw: { name: 'Mudjaw', arch: 'croc', col: '#6a5238', col2: '#3a2c1c', size: 1.35, hpMul: 1.15, speed: 0.9, ab: [{ t: 'charge', cd: 13, name: 'Mud Lunge' }], junk: ['Muddy Scale', 'hide'] },
  carrion_vulture: { name: 'Carrion Vulture', xp: 1.25, neutral: 1, arch: 'bat', col: '#4a3a30', col2: '#c08080', size: 1.5, fly: 1, social: 1, junk: ['Ragged Feather', 'junk'] },
  strix: { name: 'Greywood Strix', arch: 'bear', col: '#7a6a58', col2: '#c0a070', size: 1.15, hpMul: 1.15, ab: [{ t: 'bash', cd: 13, dur: 1.3, name: 'Talon Slam' }], junk: ['Strix Feather', 'hide'] },
  barrow_wight: { name: 'Barrow Wight', xp: 1.25, arch: 'humanoid', size: 1.05, look: { headType: 'skull', skin: '#8aa0a0', bones: 1, gear: { chest: '#4a6a5a', legs: '#3a4a44', weapon: { sub: 'sword', color: '#8a7a50' } } },
    ab: [{ t: 'poison', chance: 0.25, mult: 0.7, dur: 9, name: 'Barrow Rot' }], social: 1, money: 1 },
  tide_siren: { name: 'Tide Siren', xp: 1.25, arch: 'humanoid', size: 1.12, look: { headType: 'fish', skin: '#3a9a9a', fins: '#2a6a7a', robe: 1, gear: { chest: '#2a5a4a', legs: '#2a5a4a', weapon: { sub: 'staff', color: '#8a6a4a', color2: '#ffb0a0' } } },
    ranged: { school: 'frost', proj: 'frost', range: 300 }, ab: [{ t: 'web', cd: 16, dur: 3, name: 'Siren Song' }], money: 1 },
  snapper: { name: 'Barnacle Snapper', arch: 'croc', col: '#6a7a4a', col2: '#c06a6a', size: 1.45, hpMul: 1.3, speed: 0.8, atkSpeed: 2.4, junk: ['Barnacled Shell', 'junk'] },
  fen_strider: { name: 'Fen Strider', xp: 1.25, arch: 'humanoid', size: 1.3, look: { skin: '#2a6a6a', birdLegs: 1 }, speed: 1.1, ab: [{ t: 'charge', cd: 12, name: 'Stilt Rush' }], junk: ['Strider Plume', 'junk'] },
  rot_treant: { name: 'Rotwood Treant', arch: 'treant', col: '#4a4a2a', col2: '#80e040', size: 1.2, hpMul: 1.2, speed: 0.85, ab: [{ t: 'stomp', name: 'Root Slam', cd: 11, r: 100, mult: 1.5 }], junk: ['Shelf Fungus', 'junk'] },
  glass_scorpion: { name: 'Glass Scorpion', arch: 'scorpion', col: '#1a1a20', col2: '#ff7a20', size: 1.35, ab: [{ t: 'poison', chance: 0.3, mult: 0.8, dur: 9, name: 'Molten Sting' }], junk: ['Glass Splinter', 'gem'] },
  ash_wraith: { name: 'Ash Wraith', xp: 1.25, arch: 'imp', col: '#5a5a5a', col2: '#ff8030', size: 1.6, fly: 1, ranged: { school: 'fire', proj: 'fire', range: 300 }, junk: ['Warm Ashes', 'junk'] },
  tusker: { name: 'Woolly Tusker', neutral: 1, arch: 'boar', col: '#d8d0c0', col2: '#8a6a4a', size: 1.4, hpMul: 1.2, ab: [{ t: 'charge', cd: 12, name: 'Tusk Rush' }], junk: ['Matted Wool', 'hide'] },
  rime_cat: { name: 'Rime Sabercat', xp: 1.25, arch: 'wolf', col: '#e0ecf4', col2: '#80c0f0', size: 1.1, speed: 1.15, social: 1, junk: ['Saber Fang', 'fang'] },
  prism_stalker: { name: 'Prism Stalker', xp: 1.25, arch: 'wolf', col: '#6a50d0', col2: '#a0e0ff', size: 1.15, speed: 1.15, ab: [{ t: 'charge', cd: 11, name: 'Shimmer Leap' }], junk: ['Crystal Whisker', 'gem'] },
  comet_drake: { name: 'Comet Drakeling', arch: 'bat', col: '#2a3a8a', col2: '#80d0ff', size: 1.6, fly: 1, social: 1, ranged: { school: 'arcane', proj: 'arcane', range: 300 }, junk: ['Stardust Scale', 'gem'] },

  // ---------------- wandering finds ----------------
  // Turns up now and then on a map (js/core/events.js). It does not fight: hit it and it runs,
  // and it gets away with its sack unless brought down in time.
  glint_goblin: { name: 'Glint Goblin', arch: 'humanoid', size: 1, neutral: 1, runner: 1, hoard: 1, hpMul: 0.75, speed: 0.86, look: { skin: '#6aa040', h: 0.75, gear: { chest: '#6a3a6a', legs: '#5a4028' } } },
};

for (const k in MOBS) MOBS[k].id = k;
