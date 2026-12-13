'use strict';
// Amberfall Wolds (levels 12 to 18): a second road from the Saltmarsh to Duskfen through autumn hill
// country. A cliff path climbs from Saltspray Cliffs, a coven's track runs down to Hag's Hollow, and in
// between lie Lanternfold (the town), four open maps, the Tapping Cellar and the Heart of the Old Amber.
// Loaded right after js/data/world.js: it adds to its tables, as the zone's own record.

ZONES.amberfall = { name: 'Amberfall Wolds', lvl: [12, 18], hub: 'af2', blurb: 'Autumn hill country where the leaves never stop falling, the lanterns have gone dark and a witch-coven taps the Old Amber for its sap.' };
ZONE_ORDER.splice(ZONE_ORDER.indexOf('saltmarsh') + 1, 0, 'amberfall');
HUBS.push('af2');

// ---------------------------------------------------------------- creatures
Object.assign(MOBS, {
  leafdrift_sprite: { name: 'Leafdrift Sprite', arch: 'treant', col: '#c8602a', col2: '#f0b040', size: 0.8, speed: 1.1, social: 1,
    ab: [{ t: 'poison', chance: 0.25, mult: 0.6, dur: 8, name: 'Itching Leaves' }], junk: ['Crumbled Leaves', 'junk'] },
  bracken_lynx: { name: 'Bracken Lynx', arch: 'wolf', col: '#b8682a', col2: '#3a2a1a', size: 1.05, speed: 1.15, ab: [{ t: 'charge', cd: 11, name: 'Bracken Pounce' }], junk: ['Tufted Ear', 'fang'] },
  duskwing_moth: { name: 'Duskwing Moth', arch: 'bat', fly: 1, col: '#8a5a3a', col2: '#f0c070', size: 1.4, ab: [{ t: 'web', cd: 16, dur: 2.5, name: 'Drowsing Dust' }], junk: ['Powdery Wing', 'junk'] },
  coven_tapper: { name: 'Coven Tapper', band: 'coven', foe: 1, arch: 'humanoid',
    look: { skin: '#a8b890', hood: '#5a3a2a', hunch: 1, gear: { chest: '#4a3a2a', legs: '#3a2a1a', weapon: { sub: 'mace', color: '#5a5a5a' } } },
    social: 1, flee: 1, money: 1, ab: [{ t: 'bash', cd: 13, dur: 1.5, name: 'Mallet Knock' }] },
  mother_sallow: {
    name: 'Mother Sallow, Eldest of the Coven', foe: 1, arch: 'humanoid', rank: 'elite', size: 1.25, lootPrefix: "Sallow's",
    look: { skin: '#c8b8a0', hair: '#8a6a3a', hood: '#4a5a2a', robe: 1, gear: { chest: '#4a5a2a', legs: '#4a5a2a', weapon: { sub: 'staff', color: '#4a3a2a', color2: '#ffb040' } } },
    ranged: { school: 'nature', proj: 'nature', range: 320 },
    ab: [{ t: 'heal', cd: 12, mult: 0.15, cast: 2 }, { t: 'web', cd: 14, dur: 3, name: 'Hedge Snare' }, { t: 'nova', name: 'Sapburst', cd: 13, r: 150, mult: 1.6, cast: 2, school: 'nature' },
      { t: 'summon', at: [0.5], mob: 'coven_tapper', n: 1 }],
  },
  // size 2.6: a boar's body is low, so at 2.6 the stag stands as tall as Hydrax, the fen's boss of the same level
  hearthorn: {
    name: 'Hearthorn, the Bleeding Stag', arch: 'boar', rank: 'boss', size: 2.6, col: '#a0522d', col2: '#ffb040', lootPrefix: "Hearthorn's",
    ab: [{ t: 'stomp', name: 'Hoofquake', cd: 9, r: 115, mult: 1.6 }, { t: 'charge', cd: 13, name: 'Crown Charge' }, { t: 'nova', name: 'Bellow of the Wold', cd: 12, r: 165, mult: 1.8, cast: 2.0, school: 'nature' },
      { t: 'summon', at: [0.6, 0.3], mob: 'leafdrift_sprite', n: 2 }, { t: 'enrage', hp: 0.15 }],
    phases: [{ at: 0.5, yell: 'Hearthorn tosses its burning crown, and the Old Amber sheds its leaves!', cdMul: 0.9,
      add: [{ t: 'rain', sig: 1, name: 'Amberfall', cd: 13, n: 4, arm: 1.2, school: 'nature', color: '#ffb040' }] }],
  },
});

// ---------------------------------------------------------------- the maps
// (each map's creatures span one level less at the top than the road beside it, so the Wolds are
// never the better place to grind; the lowest level, which a quest waits for, is the road's)
Object.assign(SCREENS, {
  af1: { zone: 'amberfall', name: 'Russet Climb', theme: 'autumn', right: 'af2',
    spawns: [['leafdrift_sprite', [340, 580, 820], [12, 12]], ['harpy', [460, 700], [12, 12]]],
    objects: [{ t: 'door', x: 60, to: 'sm3', tx: 760, label: 'Down to Saltspray Cliffs', kind: 'road' }, { t: 'sign', x: 240, text: 'Lanternfold' },
      { t: 'gather', g: 'waylamp', x: 380 }, { t: 'gather', g: 'waylamp', x: 490 }, { t: 'gather', g: 'waylamp', x: 600 }, { t: 'gather', g: 'waylamp', x: 710 }, { t: 'gather', g: 'waylamp', x: 810 }] },
  af2: { zone: 'amberfall', name: 'Lanternfold', theme: 'autumn', town: 'lantern', safe: 1, left: 'af1', right: 'af3', npcs: ['t_af', 'wendeline', 'ilse', 'mabb', 'ottar'] },
  af3: { zone: 'amberfall', name: "Tapper's Grove", theme: 'autumn', bg: 'sapgrove', left: 'af2', right: 'af4',
    spawns: [['leafdrift_sprite', [340, 700], [13, 13]], ['bracken_lynx', [460, 580, 820], [13, 14]]],
    objects: [{ t: 'gather', g: 'coven_tap', x: 380 }, { t: 'gather', g: 'coven_tap', x: 490 }, { t: 'gather', g: 'coven_tap', x: 600 }, { t: 'gather', g: 'coven_tap', x: 710 }, { t: 'gather', g: 'coven_tap', x: 810 }] },
  af4: { zone: 'amberfall', name: 'Redbracken Fells', theme: 'autumn', bg: 'fells', left: 'af3', right: 'af5', npcs: ['brindle'],
    spawns: [['duskwing_moth', [340, 580, 820], [14, 15]], ['coven_tapper', [460, 700], [15, 15]]],
    objects: [{ t: 'door', x: 300, to: 'df4', tx: 600, label: "Coven's track down to Hag's Hollow", kind: 'road' },
      { t: 'gather', g: 'bellwether', x: 400 }, { t: 'gather', g: 'bellwether', x: 475 }, { t: 'gather', g: 'bellwether', x: 545 }, { t: 'gather', g: 'bellwether', x: 615 },
      { t: 'door', x: 890, to: 'af4c', tx: 90, label: 'The Tapping Cellar', kind: 'cave' }] },
  af4c: { zone: 'amberfall', name: 'The Tapping Cellar', theme: 'cave', cave: 1, tint: '#5a3418',
    spawns: [['coven_tapper', [340], [17, 17]], ['bog_witch', [500], [17, 17]], ['mother_sallow', [760], [17, 17]]],
    objects: [{ t: 'door', x: 50, to: 'af4', tx: 890, label: 'Redbracken Fells', kind: 'exit' }] },
  af5: { zone: 'amberfall', name: 'The Antler Stair', theme: 'autumn', bg: 'henge', left: 'af4',
    spawns: [['coven_tapper', [340, 600], [17, 17]], ['bog_witch', [470, 840], [17, 17]], ['bracken_lynx', [720], [16, 16]]],
    objects: [{ t: 'gather', g: 'witch_charm', x: 380 }, { t: 'gather', g: 'witch_charm', x: 490 }, { t: 'gather', g: 'witch_charm', x: 600 }, { t: 'gather', g: 'witch_charm', x: 700 },
      { t: 'door', x: 885, to: 'af5c', tx: 90, label: 'Heart of the Old Amber', kind: 'temple', art: 'hollowroot', artW: 240, needs: 'af_sallow', needsMsg: 'Witch-iron bars the hollow. Mother Sallow holds the key.' }] },
  // noNodes: no ore veins growing out of the floor of a living tree
  af5c: { zone: 'amberfall', name: 'Heart of the Old Amber', theme: 'cave', bg: 'amberheart', cave: 1, noNodes: 1,
    spawns: [['leafdrift_sprite', [340, 520], [18, 18]], ['hearthorn', [760], [18, 18]]],
    objects: [{ t: 'door', x: 50, to: 'af5', tx: 840, label: 'The Antler Stair', kind: 'exit' }] },
});
for (const id of ['af1', 'af2', 'af3', 'af4', 'af4c', 'af5', 'af5c']) SCREENS[id].id = id;
// Lanternfold's place on the road, for the stable's prices: between Port Gullwatch and Rookmire (HUBS lists
// it last, so that no existing town's index moves)
SCREENS.af2.hubAt = HUBS.indexOf('sm2') + 0.5;
// the two roads in: up the cliffs from the Saltmarsh, and the coven's own track from Hag's Hollow
// (free: the ledges and ropes those maps already had stay where they were)
SCREENS.sm3.objects.push({ t: 'door', x: 760, to: 'af1', tx: 120, label: 'Cliff path up to the Amberfall Wolds', kind: 'road', free: 1 });
SCREENS.df4.objects.push({ t: 'door', x: 600, to: 'af4', tx: 300, label: "Coven's track up to the Amberfall Wolds", kind: 'road', free: 1 });

// ---------------------------------------------------------------- quest things on the ground (h: drawn height)
Object.assign(GATHER, {
  waylamp: { name: 'Dark Waylamp', icon: 'totemq', color: '#ffb040', verb: 'Rekindling', h: 78 },
  coven_tap: { name: 'Witch-Iron Tap', icon: 'junk', color: '#c08030', verb: 'Wrenching out', h: 60 },
  bellwether: { name: 'Lost Sheep Bell', icon: 'junk', color: '#d0a040', verb: 'Picking up', h: 34 },
  witch_charm: { name: 'Coven Charm', icon: 'totemq', color: '#c04030', verb: 'Cutting down', h: 72 },
});

// ---------------------------------------------------------------- townsfolk
const AF_NPCS = {
  t_af: { name: 'Lampwright Avelin', title: 'Class Trainer', screen: 'af2', x: 110, trainer: 1,
    look: { race: 'human', skin: '#e8c0a0', hair: '#3a2a1a', gear: { chest: '#8a4a2a', legs: '#6a3a20', feet: '#3a2a1a', weapon: { sub: 'staff', color: '#5a3a1a', color2: '#ffb040' } } },
    greet: 'A flame is a craft, and so is a blade. Pay, and I will teach you to keep either lit.' },
  wendeline: { name: 'Reeve Wendeline', title: 'Reeve of Lanternfold', screen: 'af2', x: 340,
    look: { race: 'human', skin: '#f0c8a8', hair: '#b0b0b0', gear: { chest: '#a03020', legs: '#5a3a2a', feet: '#3a2a1a', weapon: { sub: 'staff', color: '#4a3a2a', color2: '#3a3a3a' } } },
    greet: 'Forty autumns these lanterns burned. One night they all went out, and the leaves have not stopped falling since.' },
  ilse: { name: 'Hedge-Seer Ilse', title: 'Keeper of the Old Amber', screen: 'af2', x: 445,
    look: { race: 'elf', skin: '#f0dcc8', hair: '#c8a060', hood: '#4a6a3a', robe: 1, gear: { chest: '#4a6a3a', legs: '#4a6a3a', weapon: { sub: 'staff', color: '#e8e0d0', color2: '#ffb040' } } },
    greet: 'The Old Amber fed this wold before your kingdoms had names. Someone has put iron in its veins. I can hear it bleed.' },
  mabb: { name: 'Mabb Ciderwright', title: 'Cider & Supplies', screen: 'af2', x: 560, vendor: ['hp2', 'mp2', 'hp3', 'mp3'],
    look: { race: 'gnome', skin: '#f0c8b0', hair: '#c05a2a', gear: { chest: '#c8b090', legs: '#5a4a3a' } },
    greet: 'Cider, potions, lamp oil that will not light. Buy two and I will tell you what I think of witches.' },
  ottar: { name: 'Ottar the Drover', title: 'Stable Master', screen: 'af2', x: 770, stable: 1,
    look: { race: 'minotaur', skin: '#7a5a3a', hair: '#2a1e14', gear: { chest: '#8a7a5a', legs: '#4a3a2a' } },
    greet: 'My oxen go anywhere a cart can, and a few places it should not. Name the town.' },
  brindle: { name: 'Old Brindle', title: 'Fell Shepherd', screen: 'af4', x: 150,
    look: { race: 'troll', skin: '#6a9a8a', hair: '#d8d8d0', gear: { chest: '#d8d0b8', legs: '#5a4a3a', weapon: { sub: 'staff', color: '#6a4a2a', color2: '#6a4a2a' } } },
    greet: 'Forty sheep on these fells this spring. Now there be bells in the heather and no sheep under them.' },
};
for (const k in AF_NPCS) AF_NPCS[k].id = k;
Object.assign(NPCS, AF_NPCS);

// ---------------------------------------------------------------- quests
// Shaped like the Saltmarsh's (kill, collect, two-part, elite and boss in the ratios 0.40, 0.36, 0.44,
// 0.60, 0.90), but every one pays 0.4 of that. The Wolds lie beside the coast's back half and the fen,
// not instead of them: a player who clears them as well as the main road must not reach 30 sooner, and
// the whole-game bot did, by 20 to 30 minutes at full pay. Their choice rewards are unchanged.
const AF_QUESTS = {
  sm_lanterns: { name: 'Lights in the Hills', giver: 'quill', to: 'wendeline', lvl: 12, xpf: 0.08,
    text: 'The lantern-boats from Lanternfold stopped coming down the river, and last night the hills above the cliffs were dark for the first time in my life. There is a cliff path up from Saltspray Cliffs. Go and see why.',
    done: 'Port Gullwatch sent you? Then the dark has been seen from the sea. Good. Someone ought to see it besides us.' },
  af_sprites: { name: 'Leaves That Bite', giver: 'wendeline', lvl: 12, xpf: 0.16,
    obj: [{ t: 'kill', m: 'leafdrift_sprite', n: 8 }], reward: { choice: 2 },
    text: 'The leaves have started to walk. They whirl up off the Russet Climb and bite the lamplighters on their rounds. Scatter eight of the things before they bite someone who matters. Everyone matters. Go on.',
    done: 'Eight heaps of leaves that stay where they fall. That is all I ask of autumn.' },
  af_waylamps: { name: 'Rekindle the Climb', giver: 'wendeline', lvl: 12, xpf: 0.14,
    obj: [{ t: 'gather', g: 'waylamp', n: 5 }], reward: { potions: [['hp2', 2], ['mp2', 2]] },
    text: 'The carts will not climb the Russet Climb at dusk with every waylamp dark. Light five of them for me. Fresh oil, fresh wick. It should be simple.',
    done: 'They caught, and then they went out again? Fresh oil, and it will not hold a flame. Something is wrong with the sap, then. Something is wrong with all of it.' },
  af_jar: { name: 'A Jar of Summer', giver: 'mabb', lvl: 13, xpf: 0.14,
    obj: [{ t: 'loot', key: 'amber_drop', item: 'Amber Drop', n: 6, from: ['leafdrift_sprite'], p: 0.6 }], reward: { money: 450 },
    text: 'Those leaf-sprites carry beads of hardened sap inside them. Summer you can hold in your hand! Six beads in a vat of cider and the whole fold forgets the weather. Fetch them for me.',
    done: 'Smell that. June. Here, for your trouble, and come back when it has had a week to work.' },
  af_taps: { name: 'Iron in the Maples', giver: 'ilse', lvl: 13, xpf: 0.14,
    obj: [{ t: 'gather', g: 'coven_tap', n: 5 }], reward: { choice: 2 },
    text: "In Tapper's Grove someone has driven black iron spikes into the oldest maples and hung buckets under them. The trees are bleeding into the buckets. Wrench five of the taps out. The grove will thank you, even if it cannot say so.",
    done: 'Witch-iron. The fen sisters\' work, and someone has paid them well for it.' },
  af_lynx: { name: 'Eyes in the Bracken', giver: 'ottar', lvl: 14, xpf: 0.16,
    obj: [{ t: 'kill', m: 'bracken_lynx', n: 8 }], reward: { choice: 2 },
    text: 'The lynxes have come down out of the bleeding grove, and now they stalk my oxen from the bracken. An ox does not run. That is the whole trouble with oxen. Bring down eight of the cats.',
    done: 'Eight. My oxen will not thank you, they never thank anyone. I thank you.' },
  af_pelts: { name: 'A Coat Against Winter', giver: 'mabb', lvl: 14, xpf: 0.14,
    obj: [{ t: 'loot', key: 'lynx_pelt', item: 'Bracken Lynx Pelt', n: 5, from: ['bracken_lynx'], p: 0.6 }], reward: { potions: [['hp3', 1], ['mp3', 1]] },
    text: 'If the autumn is running away, winter is coming early, and nobody in this fold owns a proper coat. Five lynx pelts and I can line a dozen.',
    done: 'Warm as a cellar full of cider. I am keeping one for myself, and you cannot stop me.' },
  af_moths: { name: 'Dust on the Wind', giver: 'wendeline', lvl: 15, xpf: 0.16,
    obj: [{ t: 'kill', m: 'duskwing_moth', n: 8 }], reward: { choice: 2 },
    text: 'At night the duskwings come down off Redbracken Fells to our dark lanterns, and their dust puts whole households to sleep where they sit. Two families slept through a day and a night. Thin them out, eight at least.',
    done: 'The fold slept last night because it was tired, not because it was dusted. Thank you.' },
  af_dust: { name: 'Sleep in a Bottle', giver: 'mabb', lvl: 15, xpf: 0.14,
    obj: [{ t: 'loot', key: 'moth_dust', item: 'Duskwing Dust', n: 5, from: ['duskwing_moth'], p: 0.55 }], reward: { money: 550 },
    text: 'Dust that sends a grown man to sleep? I can brew with that. A draught for the tappers\' guard dogs, and maybe a small one for the reeve, who has not slept in a month. Five pinches will do.',
    done: 'Do not sniff it. I said do not... well. You will wake up in a minute. Your pay is in your hand.' },
  af_bells: { name: 'The Lost Flock', giver: 'brindle', lvl: 15, xpf: 0.14,
    obj: [{ t: 'gather', g: 'bellwether', n: 4 }], reward: { potions: [['hp3', 2]] },
    text: 'My flock is gone, and only the bells are left lying in the heather. Bring me four of them back. A shepherd keeps his bells, even when he has no sheep to hang them on.',
    done: 'Cut, not bitten. Them tappers drove my flock off toward the stair.' },
  af_tappers: { name: 'Tappers on the Fells', giver: 'brindle', lvl: 16, xpf: 0.16,
    obj: [{ t: 'kill', m: 'coven_tapper', n: 8 }], reward: { choice: 2 },
    text: 'Hunched little things in hoods, with spikes on their belts and buckets on their hips. They came up the coven\'s track from the fen and they cut my sheep loose for sport. Put eight of them down for old Brindle.',
    done: 'There. The fells be quieter. Not quiet. But quieter.' },
  af_ledger: { name: "The Coven's Ledger", giver: 'ilse', lvl: 16, xpf: 0.12, pre: ['af_taps'],
    obj: [{ t: 'loot', key: 'coven_ledger', item: "Coven's Ledger", n: 1, from: ['coven_tapper'], p: 0.35 }], reward: { money: 600 },
    text: 'The tappers do not take the sap for themselves. They count every jar of it, and someone keeps those counts. Bring me the book they keep them in.',
    done: '"Sap for the Eldest, so many jars a moon; paid in black coin by the hooded one." Black coin, hero. The same coin that bought the drowned captain. The Undying King is feeding on this wold, and Mother Sallow holds the key to the Old Amber.' },
  af_sallow: { name: 'The Eldest', giver: 'ilse', lvl: 17, xpf: 0.24, pre: ['af_ledger'],
    obj: [{ t: 'kill', m: 'mother_sallow', n: 1 }], reward: { choice: 2, q: 3 },
    text: 'Mother Sallow is the eldest of the Bog Coven, and her youth is bought with our summer. She keeps her cellar under Redbracken Fells, where the sap is bottled, and she wears the key to the Old Amber at her throat. End her, and bring me that key.',
    done: 'Her face withered as she fell, did it not? The coven\'s youth was the wold\'s summer all along. Here is the key. The Old Amber is open to you.' },
  af_charms: { name: 'Break the Circle', giver: 'ilse', lvl: 17, xpf: 0.14,
    obj: [{ t: 'gather', g: 'witch_charm', n: 4 }], reward: { potions: [['hp3', 2], ['mp3', 2]] },
    text: 'The coven has hung charms of twig and bone on the standing stones of the Antler Stair, and they hold the great stag deaf to the wold. Cut four of them down so Hearthorn can hear us again.',
    done: 'I felt that. The stones are breathing. The stag will hear you coming now, for good or ill.' },
  af_witches: { name: 'Sisters on the Stair', giver: 'wendeline', lvl: 17, xpf: 0.18,
    obj: [{ t: 'kill', m: 'bog_witch', n: 5 }, { t: 'kill', m: 'coven_tapper', n: 4 }], reward: { choice: 2 },
    text: 'The coven\'s sisters have come up out of the fen to guard their work on the Antler Stair, and their tappers with them. Five witches and four tappers, and the stair is ours again.',
    done: 'Hesper in Rookmire will want to hear of this. Some of those were her sisters once.' },
  af_hearthorn: { name: 'The Bleeding Stag', giver: 'wendeline', lvl: 18, xpf: 0.36, pre: ['af_sallow'],
    obj: [{ t: 'kill', m: 'hearthorn', n: 1 }], reward: { choice: 2, q: 3 },
    text: 'Hearthorn has guarded the Old Amber since before the first lantern was lit. The coven drove their taps into its flanks too, and now there is nothing left of it but pain. Go into the Heart of the Old Amber. Give it rest.',
    done: 'Look out of the window. The leaves have turned gold and they are holding still. And there: every lantern in the fold caught at once. Ilse is sending word to Hesper in Rookmire. Choose, hero. You have earned the pick of the fold.' },
};
for (const k in AF_QUESTS) AF_QUESTS[k].id = k;
Object.assign(QUESTS, AF_QUESTS);
