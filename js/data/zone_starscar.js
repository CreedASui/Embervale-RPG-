'use strict';
// Starscar Dunes (levels 25 to 29): a desert under the cloud-sea of Starfall Reach, reached by
// airship from Skyhaven's dock. Stars the Eclipse Court pulls down that fall short of the Reach land
// here, glassing the sand; the Duskhand, raiders paid in the Court's black coin, dig through the
// buried city of Old Halimar for the oldest of them, the Lodestar, with a bound dune serpent to dig
// for them. A second place to climb 25 to 29 beside Starfall Reach, whose chain still ends the story.
// Loaded right after js/data/world.js (and mobs.js): it adds to their tables before anything is
// built from them (towns, bounties, quartermasters, the bestiary).

ZONES.starscar = { name: 'Starscar Dunes', lvl: [25, 29], hub: 'ss1', blurb: 'A golden desert under the cloud-sea, where stolen stars fall short and raiders dig up a buried city of star-readers. Reached by the airship at Skyhaven\'s dock.' };
ZONE_ORDER.push('starscar');
HUBS.push('ss1');

// ------------------------------------------------------------------ creatures
Object.assign(MOBS, {
  star_scarab: { name: 'Starback Scarab', neutral: 1, arch: 'beetle', col: '#2a4a6a', col2: '#60d0ff', size: 1.2, hpMul: 1.15, ab: [{ t: 'charge', cd: 13, name: 'Shell Roll' }], junk: ['Iridescent Shell', 'junk'] },
  glassback_basilisk: { name: 'Glassback Basilisk', arch: 'croc', col: '#c8a060', col2: '#80e0ff', size: 1.6, speed: 0.95,
    ab: [{ t: 'charge', cd: 12, name: 'Glass Rush' }, { t: 'bash', cd: 15, dur: 1.2, name: 'Stony Glare' }], junk: ['Glass Scale', 'hide'] },
  starsand_elemental: { name: 'Starsand Elemental', arch: 'elemental', kind: 'stone', col: '#d8b878', col2: '#80d0ff', size: 1.05, hpMul: 1.1, speed: 0.85,
    ab: [{ t: 'stomp', name: 'Sandburst', cd: 11, r: 100, mult: 1.4 }], junk: ['Fused Starsand', 'gem'] },
  duskhand_raider: { name: 'Duskhand Raider', band: 'duskhand', foe: 1, arch: 'humanoid',
    look: { skin: '#c09070', mask: '#2a2a4a', hood: '#d8c8a0', gear: { chest: '#3a3a5a', legs: '#d8c8a0', feet: '#5a4a3a', weapon: { sub: 'sword', color: '#d0d0e0' } } },
    social: 1, flee: 1, money: 1, ab: [{ t: 'poison', chance: 0.3, mult: 0.7, dur: 8, name: 'Envenomed Edge' }] },
  duskhand_glassbinder: { name: 'Duskhand Glassbinder', band: 'duskhand', foe: 1, arch: 'humanoid',
    look: { skin: '#b09080', hood: '#2a2a4a', robe: 1, gear: { chest: '#2a2a4a', legs: '#2a2a4a', weapon: { sub: 'staff', color: '#c0a040', color2: '#80e0ff' } } },
    ranged: { school: 'arcane', proj: 'arcane', range: 300 }, ab: [{ t: 'heal', cd: 14, mult: 0.2, cast: 2 }, { t: 'web', cd: 16, dur: 3, name: 'Glass Shackles' }], money: 1 },
  // the boss of the Sunken Observatory: as strong as Zephyra, with her one phase
  sarqal: {
    name: 'Sarqal the Sandcoil', arch: 'drake', rank: 'boss', size: 1.75, hpMul: 1.25, col: '#c8a060', col2: '#60d0ff', lootPrefix: "Sarqal's",
    ab: [{ t: 'stomp', name: 'Coil Slam', cd: 9, r: 125, mult: 1.8 }, { t: 'charge', cd: 11, name: 'Undertow Strike' }, { t: 'nova', name: 'Glass Breath', cd: 12, r: 180, mult: 2.0, cast: 2.2, school: 'arcane' },
      { t: 'summon', at: [0.6, 0.3], mob: 'starsand_elemental', n: 1 }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.5, yell: 'Sarqal thrashes beneath the sand, and the dunes rise into a storm!', cdMul: 0.9,
      add: [{ t: 'eye', sig: 1, name: 'Dunestorm', cd: 15, cast: 2.4, r: 100, mult: 2, school: 'nature' }] }],
  },
});
for (const k of ['star_scarab', 'glassback_basilisk', 'starsand_elemental', 'duskhand_raider', 'duskhand_glassbinder', 'sarqal']) MOBS[k].id = k;

// ------------------------------------------------------------------ the land
// (each road map's creatures span one level less at the top than Starfall's beside it, so the Dunes are
// never the better place to grind; the lowest level, which a quest waits for, is the same)
Object.assign(SCREENS, {
  ss1: { zone: 'starscar', name: 'Mirrorwell', theme: 'dunes', town: 'oasis', safe: 1, right: 'ss2', npcs: ['t_ss', 'sefa', 'ashet', 'kesh', 'hadu'],
    objects: [{ t: 'door', x: 60, to: 'sr1', tx: 628, label: 'Airship to Skyhaven', kind: 'road' }] },
  ss2: { zone: 'starscar', name: 'Glasswind Dunes', theme: 'dunes', left: 'ss1', right: 'ss3', feat: ['sandarch'],
    spawns: [['star_scarab', [340, 580, 820], [25, 25]], ['glassback_basilisk', [460, 700], [25, 25]]],
    objects: [{ t: 'gather', g: 'caravan_cache', x: 385 }, { t: 'gather', g: 'caravan_cache', x: 460 }, { t: 'gather', g: 'caravan_cache', x: 535 }, { t: 'gather', g: 'caravan_cache', x: 610 }, { t: 'gather', g: 'caravan_cache', x: 685 },
      { t: 'sign', x: 915, text: 'The Starscar' }] },
  ss3: { zone: 'starscar', name: 'The Starscar', theme: 'dunes', bg: 'crater', left: 'ss2', right: 'ss4',
    spawns: [['starsand_elemental', [340, 580, 820], [26, 26]], ['glassback_basilisk', [460, 700], [26, 26]]],
    objects: [{ t: 'gather', g: 'starglass', x: 380 }, { t: 'gather', g: 'starglass', x: 490 }, { t: 'gather', g: 'starglass', x: 600 }, { t: 'gather', g: 'starglass', x: 710 }, { t: 'gather', g: 'starglass', x: 810 }] },
  ss4: { zone: 'starscar', name: 'Windcarved Arches', theme: 'dunes', bg: 'arches', left: 'ss3', right: 'ss5', npcs: ['dannel'],
    spawns: [['duskhand_raider', [380, 600, 840], [27, 27]], ['duskhand_glassbinder', [470, 720], [27, 27]]],
    objects: [{ t: 'gather', g: 'shackle', x: 430 }, { t: 'gather', g: 'shackle', x: 550 }, { t: 'gather', g: 'shackle', x: 670 }, { t: 'gather', g: 'shackle', x: 790 }] },
  ss5: { zone: 'starscar', name: 'Halimar, the Buried City', theme: 'dunes', bg: 'halimar', left: 'ss4', feat: ['digcamp'],
    spawns: [['duskhand_raider', [380, 840], [28, 28]], ['eclipse_acolyte', [470], [28, 28]], ['starsand_elemental', [600, 720], [28, 28]]],
    objects: [{ t: 'gather', g: 'observatory_lens', x: 430 }, { t: 'gather', g: 'observatory_lens', x: 540 }, { t: 'gather', g: 'observatory_lens', x: 650 }, { t: 'gather', g: 'observatory_lens', x: 750 },
      { t: 'door', x: 885, to: 'ss5c', tx: 90, label: 'The Sunken Observatory', kind: 'temple', art: 'starvault', artW: 240, needs: 'ss_lenses', needsMsg: 'Sand chokes the observatory gate. Diviner Ashet knows how to open it.' }] },
  ss5c: { zone: 'starscar', name: 'The Sunken Observatory', theme: 'temple', bg: 'observatory', cave: 1,
    spawns: [['starsand_elemental', [340, 520], [29, 29]], ['sarqal', [760], [29, 29]]],
    objects: [{ t: 'door', x: 50, to: 'ss5', tx: 840, label: 'Halimar, the Buried City', kind: 'exit' }] },
});
for (const k of ['ss1', 'ss2', 'ss3', 'ss4', 'ss5', 'ss5c']) SCREENS[k].id = k;
// Mirrorwell's place on the road, for the stable's prices: one stop past Skyhaven, where its airship docks
// (HUBS lists it after the side towns added before it, so its own index says nothing)
SCREENS.ss1.hubAt = HUBS.indexOf('sr1') + 1;
// Skyhaven's airship dock: Dockmaster Brom's smallest ship goes down through the clouds (between Brom
// and Ilyra, at the painted gangway; the town stretch puts it at 628)
SCREENS.sr1.objects.push({ t: 'door', x: 465, to: 'ss1', tx: 150, label: 'Airship to Mirrorwell', kind: 'road' });

Object.assign(GATHER, {
  caravan_cache: { name: 'Lost Caravan Cargo', icon: 'sack', color: '#c08a50', verb: 'Digging out', h: 40 },
  starglass: { name: 'Fallen Starglass', icon: 'gem', color: '#60d0ff', verb: 'Prying loose', h: 48 },
  shackle: { name: "Diggers' Shackles", icon: 'junk', color: '#8a6a50', verb: 'Breaking open', h: 30 },
  observatory_lens: { name: 'Observatory Lens', icon: 'gem', color: '#d8b060', verb: 'Lifting out', h: 54 },
});

// ------------------------------------------------------------------ townsfolk
Object.assign(NPCS, {
  sefa: { name: 'Caravan-Mother Sefa', title: 'Mirrorwell', screen: 'ss1', x: 410,
    look: { race: 'orc', skin: '#6a8a48', hair: '#1a1a1a', gear: { chest: '#3a3a6a', legs: '#c89a40', feet: '#5a4a3a', weapon: { sub: 'sword', color: '#d0d0d8' } } },
    greet: 'You came down through the clouds? Then you saw what is falling with you. Every star that drops out here, someone digs up.' },
  ashet: { name: 'Diviner Ashet', title: 'Reader of Fallen Stars', screen: 'ss1', x: 537,
    look: { race: 'elf', skin: '#f0d8c0', hair: '#e8e8f0', robe: 1, gear: { chest: '#1a2a6a', legs: '#1a2a6a', weapon: { sub: 'staff', color: '#b08a40', color2: '#80c0ff' } } },
    greet: 'Each fallen star still sings the note of the sky it was torn from. Lately they all sing the same note: the eclipse.' },
  kesh: { name: 'Kesh', title: 'Water & Supplies', screen: 'ss1', x: 655, vendor: ['hp4', 'mp4', 'hp5', 'mp5'],
    look: { race: 'dwarf', skin: '#b07a54', hair: '#5a3a20', hat: '#d8c070', gear: { chest: '#8a6a3a', legs: '#5a4a3a', feet: '#3a2a1a' } },
    greet: 'Water first, potions second, opinions free. Out here the first one is worth more than gold.' },
  hadu: { name: 'Hadu', title: 'Stable Master', screen: 'ss1', x: 757, stable: 1,
    look: { race: 'troll', skin: '#5f8a8a', hair: '#e8e0c0', gear: { chest: '#6a4a2a', legs: '#4a3a2a', feet: '#3a2a1a' } },
    greet: 'Me gliders ride the hot wind from here to any town you seen. Where to, mon?' },
  dannel: { name: 'Dannel Glass-Picker', title: '', screen: 'ss4', x: 150,
    look: { race: 'gnome', skin: '#e8c0a0', hair: '#c06a2a', gear: { chest: '#7a6a4a', legs: '#5a4a3a', weapon: { sub: 'mace', color: '#8a8a94' } } },
    greet: 'Keep your head down. They chain anyone who can hold a shovel, and they pay their guards in black coin.' },
  t_ss: { name: 'Sand-Sage Oduya', title: 'Class Trainer', screen: 'ss1', x: 140, trainer: 1,
    look: { race: 'human', skin: '#6a4430', hair: '#1a1410', robe: 1, gear: { chest: '#e8e0d0', legs: '#e0a030', weapon: { sub: 'staff', color: '#8a6a40', color2: '#60c0ff' } } },
    greet: 'The desert teaches one lesson: waste nothing. I teach the rest.' },
});
for (const k of ['sefa', 'ashet', 'kesh', 'hadu', 'dannel', 't_ss']) NPCS[k].id = k;

// ------------------------------------------------------------------ quests
// A second road through 25 to 29 beside Starfall Reach. Its quests are shaped like Starfall's (kill
// 0.50, collect 0.45, two-part 0.55, boss 0.90, deliveries 0.20) but every one pays 0.3 of that, 2.22
// in all over 16 quests: a player takes the Dunes as well as Starfall, not instead, and at full pay
// the whole-game bot reached 30 40 minutes to an hour and a half sooner. Their choice rewards are unchanged.
Object.assign(QUESTS, {
  sr_mirrorwell: { name: 'A Flare Below the Clouds', giver: 'brom', to: 'sefa', lvl: 25, xpf: 0.06,
    text: 'A caravan flare came up through the clouds last night. There is a whole desert down there under the cloud-sea, and somebody in it needs help. My smallest ship can take you down. The gangway is right behind me.',
    done: 'Brom sent you down in that tub? Then you are braver than you look. Welcome to Mirrorwell. Drink first. Then we talk about the stars that keep falling on my roads.' },
  ss_scarabs: { name: 'Rollers in the Glass', giver: 'sefa', lvl: 25, xpf: 0.15,
    obj: [{ t: 'kill', m: 'star_scarab', n: 8 }], reward: { choice: 2 },
    text: 'The scarabs out on the Glasswind dig up our marker stones to get at the starglass underneath, and a caravan without its markers walks in circles until the water runs out. Crack eight of their shells.',
    done: 'Eight fewer diggers on my roads. The markers will stand tonight.' },
  ss_cargo: { name: 'What the Dunes Took', giver: 'kesh', lvl: 25, xpf: 0.14,
    obj: [{ t: 'gather', g: 'caravan_cache', n: 5 }], reward: { potions: [['hp5', 2], ['mp5', 2]] },
    text: 'The last caravan from the east ran when the stars came down, and dropped everything. Five crates are half buried out on the Glasswind Dunes. Dig them out before the sand swallows them for good.',
    done: 'Sand in everything, but nothing broken. Here, take some of it. You did the digging.' },
  ss_basilisks: { name: 'Glass on Their Backs', giver: 'sefa', lvl: 26, xpf: 0.15,
    obj: [{ t: 'kill', m: 'glassback_basilisk', n: 8 }], reward: { choice: 2 },
    text: 'Starglass in the sand grows into the basilisks\' spines, and it makes them mean. They used to sleep through the heat of the day. Now they hunt in it. Put down eight.',
    done: 'Good. Leave the glass where it falls. Nobody here wants to carry anything that sharp.' },
  ss_spines: { name: 'Spines for the Lens-Grinder', giver: 'ashet', lvl: 26, xpf: 0.14,
    obj: [{ t: 'loot', key: 'basilisk_spine', item: 'Glassback Spine', n: 5, from: ['glassback_basilisk'], p: 0.6 }], reward: { money: 1300 },
    text: 'A basilisk\'s glass spine, ground thin, makes a lens finer than any my teachers had. Bring me five whole ones and I will see further into the sky than anyone in Mirrorwell.',
    done: 'Clear all the way through. The basilisk grew these from a star. Think of that while you count your coin.' },
  ss_starglass: { name: 'Where the Stars Struck', giver: 'ashet', lvl: 26, xpf: 0.14,
    obj: [{ t: 'gather', g: 'starglass', n: 5 }], reward: { choice: 2 },
    text: 'In the Starscar the fallen stars have fused the sand into glass. Pry five pieces loose from where they struck, and I will listen to what they remember.',
    done: 'Each one was pulled, not dropped. And they all sing the eclipse\'s note. Someone up there is harvesting the sky, and these are the ones that slipped through the net.' },
  ss_elementals: { name: 'Sand That Walks', giver: 'sefa', lvl: 27, xpf: 0.15,
    obj: [{ t: 'kill', m: 'starsand_elemental', n: 7 }], reward: { choice: 2 },
    text: 'Where a star lands the sand gets up and walks. A pillar of glass and grit with a burning heart, and it does not stop for anything. Seven of them stand between my caravans and the east road.',
    done: 'Seven heaps of sand. Just sand now. Good.' },
  ss_cores: { name: 'Hearts of Fallen Stars', giver: 'ashet', lvl: 27, xpf: 0.14,
    obj: [{ t: 'loot', key: 'star_core', item: 'Fallen Star Core', n: 5, from: ['starsand_elemental'], p: 0.5 }], reward: { potions: [['hp5', 2], ['mp5', 2]] },
    text: 'Inside every starsand elemental is the star that woke it, cracked but still warm. Bring me five of those cores. They should not lie in the sand where the raiders can dig them up.',
    done: 'Still singing. Here, take these: the Duskhand will not be so easy, and you will want them.' },
  ss_raiders: { name: 'Veils in the Arches', giver: 'dannel', lvl: 27, xpf: 0.15,
    obj: [{ t: 'kill', m: 'duskhand_raider', n: 8 }], reward: { choice: 2 },
    text: 'The raiders call themselves the Duskhand. They came out of the east with chains and black coin and took every digger they could catch. I got out. Most did not. Cut down eight of their guards.',
    done: 'Eight! The camp will be shouting about that all night. Let them shout.' },
  ss_shackles: { name: 'Break the Chains', giver: 'dannel', lvl: 27, xpf: 0.14,
    obj: [{ t: 'gather', g: 'shackle', n: 4 }], reward: { money: 1500 },
    text: 'The diggers sleep chained to their picks under the arches. Break four sets of shackles open. They know the way to Mirrorwell, and they will run the moment the iron is off.',
    done: 'I saw them go. Four more free, and they took the guards\' water with them. Here, it is not much, but it is honest coin.' },
  ss_binders: { name: 'Glassbinders', giver: 'dannel', lvl: 28, xpf: 0.15, pre: ['ss_raiders'],
    obj: [{ t: 'kill', m: 'duskhand_glassbinder', n: 6 }], reward: { choice: 2 },
    text: 'The robed ones with the glass staves are worse than the guards. They bind your hands with starglass, and the glass does not break. Six of them, and the camp loses its chains.',
    done: 'Their beads went dark when they fell. I watched. Best thing I have seen in a month.' },
  ss_orders: { name: 'Paid in Black Coin', giver: 'sefa', lvl: 28, xpf: 0.09,
    obj: [{ t: 'loot', key: 'duskhand_orders', item: 'Duskhand Orders', n: 1, from: ['duskhand_glassbinder', 'duskhand_raider'], p: 0.35 }], reward: { money: 1200 },
    text: 'Raiders do not dig for a month in the sun for nothing. Someone is paying, and someone is giving orders. Their officers carry them sealed. Bring me one.',
    done: '"Dig until the Lodestar is found. The Sandcoil is bound to your service. For the King\'s eclipse." Black coin and a black sun. The same coin that bought Captain Bramm off the Saltmarsh coast. The Undying King was only ever spending his master\'s money.' },
  ss_dig: { name: 'The Dig at Halimar', giver: 'sefa', lvl: 29, xpf: 0.17, pre: ['ss_orders'],
    obj: [{ t: 'kill', m: 'duskhand_raider', n: 6 }, { t: 'kill', m: 'eclipse_acolyte', n: 3 }], reward: { choice: 2 },
    text: 'They are digging up Old Halimar for a star, and the Eclipse Court has sent its own acolytes down to watch them do it. Break the dig: six of the raiders and three of the Court\'s overseers.',
    done: 'The dig is quiet. Whatever they are looking for, they are not looking for it today.' },
  ss_lenses: { name: 'Lenses of Old Halimar', giver: 'ashet', lvl: 28, xpf: 0.12, pre: ['ss_orders'],
    obj: [{ t: 'gather', g: 'observatory_lens', n: 4 }], reward: { potions: [['hp5', 2], ['mp5', 2]] },
    text: 'The star-readers of Halimar sealed their observatory with sand, and only starlight can burn it out. Their great lenses still lie among the ruins. Bring me four, and I will show you how to open the gate.',
    done: 'Hold them so, and let the light fall through all four. The sand runs out of the gate like water. The Sunken Observatory is open.' },
  ss_sandcoil: { name: 'The Sandcoil', giver: 'sefa', lvl: 29, xpf: 0.27, pre: ['ss_lenses', 'ss_dig'],
    obj: [{ t: 'kill', m: 'sarqal', n: 1 }], reward: { choice: 2, q: 4 },
    text: 'Sarqal the Sandcoil has swum under these dunes since before Mirrorwell had a well. The Duskhand chained it and set it to dig beneath the Sunken Observatory. Go down through the gate Ashet opened, and end it before it reaches the Lodestar.',
    done: 'The shackles cracked and the ground went still. And look: a light is climbing out of the observatory shaft, straight up into the clouds. The dig is over. Choose, and then go and see Ashet.' },
  ss_lodestar: { name: 'Light for the Observatory', giver: 'ashet', to: 'ilyra', lvl: 29, xpf: 0.06, pre: ['ss_sandcoil'], reward: { money: 1200 },
    text: 'The Lodestar is free, and I have sent its light up the shaft to the sky it fell from. Stargazer Ilyra in Skyhaven has the only lens that can catch it. Tell her it is coming.',
    done: 'A whole star\'s light, sent up to my lens. I felt it arrive before you said a word. When you face their king, the sky will remember you.' },
});
for (const k of ['sr_mirrorwell', 'ss_scarabs', 'ss_cargo', 'ss_basilisks', 'ss_spines', 'ss_starglass', 'ss_elementals', 'ss_cores', 'ss_raiders', 'ss_shackles', 'ss_binders', 'ss_orders', 'ss_dig', 'ss_lenses', 'ss_sandcoil', 'ss_lodestar']) QUESTS[k].id = k;
