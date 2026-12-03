'use strict';
// Playable races. Visual proportions drive the procedural character renderer.

const FACTIONS = {
  concord: { name: 'The Dawn Concord', short: 'Concord', color: '#6b9cf0', start: 'bv1', home: 'Brightvale' },
  pact: { name: 'The Ashen Pact', short: 'Pact', color: '#e0623f', start: 'sf1', home: 'Scorchfield' },
};

// Hairstyles a player can pick at creation ('default' keeps the race's own look).
const HAIR_STYLES = [
  ['default', 'Race style'], ['short', 'Short'], ['long', 'Long'], ['ponytail', 'Ponytail'], ['braid', 'Braid'],
  ['bun', 'Bun'], ['mohawk', 'Mohawk'], ['spiky', 'Spiky'], ['topknot', 'Topknot'], ['bald', 'Bald'],
  ['bob', 'Bob'], ['wavy', 'Long waves'], ['fringe', 'Fringe'], ['highpony', 'High ponytail'], ['pigtails', 'Pigtails'],
  ['sidebraid', 'Side braid'], ['curly', 'Curls'], ['locs', 'Locks'], ['slick', 'Swept back'], ['buzz', 'Cropped'],
];
// Build: [key, label]. A woman's 'Race style' hair, where it differs from the race's own.
const BODIES = [['m', 'Male'], ['f', 'Female']];
// A minotaur chooses horns where the others choose hair: [key, label].
const HORN_STYLES = [
  ['default', 'Forward'], ['long', 'Long'], ['up', 'Upright'], ['back', 'Swept back'],
  ['ram', 'Ram curl'], ['stub', 'Short'], ['broken', 'Broken'], ['banded', 'Gilded'],
];
function stylesFor(race) { return race === 'minotaur' ? HORN_STYLES : HAIR_STYLES; }
const FEM_HAIR = { human: 'ponytail', dwarf: 'braid', gnome: 'pigtails' };

const RACES = {
  human: {
    name: 'Human', faction: 'concord',
    base: { str: 20, agi: 20, sta: 20, int: 20, spi: 20 },
    look: { h: 1, w: 1, head: 1 },
    skins: ['#f1c9a5', '#d9a37a', '#a86f4c', '#7a4e34'],
    hairs: ['#5a3b22', '#e6c46a', '#2a2320', '#a3471f', '#c8c8c8'],
    perk: 'Adaptable: +10% experience from all sources and +2 to every stat.',
    lore: 'Stubborn farmers and knights of the river valleys, quick to learn any craft.',
  },
  dwarf: {
    name: 'Dwarf', faction: 'concord',
    base: { str: 22, agi: 16, sta: 23, int: 19, spi: 19 },
    look: { h: 0.8, w: 1.22, head: 1.05, beard: true },
    skins: ['#e8b08c', '#c98a64', '#9b6a4f', '#d6a890'],
    hairs: ['#b5562a', '#3a2a20', '#d9d0c0', '#e0a040', '#6a6a6a'],
    perk: 'Stoneblood: +15% armor and +4% maximum health.',
    lore: 'Mountain-folk who forge in deep halls and settle grudges for centuries.',
  },
  elf: {
    name: 'Elf', faction: 'concord',
    base: { str: 17, agi: 25, sta: 19, int: 20, spi: 20 },
    look: { h: 1.08, w: 0.9, head: 0.96, ears: 'long' },
    skins: ['#f3dcc8', '#e0c4a8', '#c9b4dc', '#b9d0c4'],
    hairs: ['#e8e8f0', '#d8c070', '#4a3060', '#3a6a50', '#1e2a4a'],
    perk: 'Fleetfoot: +6% dodge chance and +8% movement speed.',
    lore: 'Long-lived wardens of the old forests, graceful and patient.',
  },
  gnome: {
    name: 'Gnome', faction: 'concord',
    base: { str: 15, agi: 23, sta: 19, int: 24, spi: 20 },
    look: { h: 0.62, w: 0.88, head: 1.35, ears: 'big' },
    skins: ['#f6d2b8', '#e2b496', '#c89a7c', '#f0c8c0'],
    hairs: ['#f06aa8', '#6ad0f0', '#f0e060', '#ffffff', '#8a5ae0'],
    perk: 'Arcane Mind: +15% maximum mana and +3% damage (non-casters: +8% damage).',
    lore: 'Tiny tinkerers whose curiosity has blown up more workshops than any war.',
  },
  orc: {
    name: 'Orc', faction: 'pact',
    base: { str: 23, agi: 17, sta: 22, int: 17, spi: 23 },
    look: { h: 1.04, w: 1.2, head: 1, tusks: 'short', brow: true },
    skins: ['#6f9a4a', '#5d7f3c', '#8aa060', '#7a8a50'],
    hairs: ['#1e1e1e', '#4a2a1a', '#7a1a1a', '#5a5a5a'],
    perk: 'Bloodfury: +8% damage dealt.',
    lore: 'Proud clans of the red steppe who value strength, honor and a good fight.',
  },
  undead: {
    name: 'Undead', faction: 'pact',
    base: { str: 19, agi: 18, sta: 21, int: 18, spi: 25 },
    look: { h: 0.98, w: 0.86, head: 0.96, glowEyes: '#e8f070', bones: true },
    skins: ['#9aa7a0', '#8c9a9e', '#b3b0a0', '#a39ab4'],
    hairs: ['#2a2a2a', '#d8d8d8', '#5a3a6a', '#3a4a3a'],
    perk: 'Grave Will: +60% health and mana regeneration out of combat and 4% less damage taken.',
    lore: 'Risen from forgotten graves with their minds their own, they want revenge on the Undying King.',
  },
  minotaur: {
    name: 'Minotaur', faction: 'pact',
    base: { str: 25, agi: 15, sta: 22, int: 15, spi: 22 },
    look: { h: 1.18, w: 1.32, head: 1.1, horns: true, snout: true },
    skins: ['#6b4a32', '#3e2e22', '#9a7a5a', '#c8b8a0'],
    hairs: ['#2a1e14', '#5a3a22', '#e0d8c8', '#1a1a1a'],
    perk: 'Thick Hide: +12% maximum health.',
    lore: 'Gentle giants of the high plains who become a stampede when roused.',
  },
  troll: {
    name: 'Troll', faction: 'pact',
    base: { str: 21, agi: 22, sta: 21, int: 16, spi: 21 },
    look: { h: 1.12, w: 0.98, head: 1.02, tusks: 'long', ears: 'long', mohawk: true, hunch: true },
    skins: ['#4f8fa0', '#5f9a7a', '#7a8ab0', '#6aa0a8'],
    hairs: ['#e05a2a', '#3ad0a0', '#e0e0e0', '#a03ad0', '#2a6ad0'],
    perk: 'Regrowth: +60% health regeneration in combat and +3% critical strike chance.',
    lore: 'Jungle tribes of the southern isles, cunning and unnervingly hard to kill.',
  },
};

const RACE_ORDER = ['human', 'dwarf', 'elf', 'gnome', 'orc', 'undead', 'minotaur', 'troll'];
