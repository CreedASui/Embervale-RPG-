'use strict';
// Sound for Embervale, synthesized with WebAudio, and a recorded soundtrack:
//  - SFX.play(name): one-shot effects for combat, spells and the interface;
//    SFX.castStart(school, secs) while a spell is being cast, SFX.ability(ab)
//    for abilities whose effect makes no sound of its own.
//  - The soundtrack: every zone, town, dungeon and boss fight has its own theme,
//    recorded (tools/music writes each one out for a sampled orchestra: folk band,
//    strings, brass, choir and drums; see MusicFiles). Fights bring in a drum layer;
//    engaging a boss switches to the boss theme. Where a recording is missing, a
//    small synthesized band plays the theme instead (TUNES: key, mode, tempo,
//    instruments, chord progressions and a melody built from a repeating motif).
//  - Ambience: sparse sounds of the place (birds, wind, waves, frogs, drips, lava).

const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11], phrygdom: [0, 1, 4, 5, 7, 8, 10],
};

// Melody rhythms, one bar each, in beats. CADENCE bars end a phrase on a long note.
const RHYTHMS = {
  lyrical: [[2, 2], [3, 1], [1, 1, 2], [1.5, 0.5, 2], [1, 1, 1, 1], [2, 1, 1], [1, 2, 1]],
  sparse: [[4], [3, 1], [2, 2], [2, 1, 1]],
  heroic: [[1.5, 0.5, 2], [1, 1, 2], [3, 1], [0.75, 0.25, 1, 2], [2, 1, 1], [1, 0.5, 0.5, 2]],
  active: [[0.5, 0.5, 1, 1, 1], [1, 0.5, 0.5, 2], [0.5, 0.5, 0.5, 0.5, 2], [1, 1, 1, 1], [0.75, 0.25, 0.5, 0.5, 2]],
  waltz: [[2, 1], [3], [1, 1, 1], [1.5, 0.5, 1], [1, 2]],
  hymn: [[2, 1], [3], [1, 2]],
  jig: [[3, 3], [2, 1, 3], [2, 1, 2, 1], [1, 1, 1, 3], [3, 2, 1]],
};
const CADENCE = { 4: [[4], [2, 2], [1, 1, 2]], 3: [[3], [1, 2]], 6: [[6], [3, 3], [2, 1, 3]] };

// Percussion, one bar per string: x = hit, o = soft hit, . = rest.
const DRUMS = {
  march: { kick: 'x.......x.......', snare: '....x..o....x.o.', shaker: 'o.o.o.o.o.o.o.o.' },
  timpani: { timp: 'x.......o.......' },
  desert: { hand: 'x..x..x...x..x..', tek: '..o...o.o...o.oo', shaker: 'o.o.o.o.o.o.o.o.' },
  desertFight: { taiko: 'x.......x.......', hand: 'x..x..x.x.x..x..', tek: '.ooo.o.o.ooo.o.o' },
  tribal: { taiko: 'x.......x.....o.', hand: '....x..o....x...' },
  war: { taiko: 'x...o...x...o...', snare: '..o.......o...oo' },
  warFight: { taiko: 'x.o.x...x.o.x.o.', snare: '..x...x...x...xx', crash: 'x...............' },
  boss: { kick: 'x.......x.......', taiko: 'x..x..x.x..x..x.', snare: '....x.......x...', shaker: 'oooooooooooooooo' },
  dirge: { taiko: 'x...........', timp: '........o...' },
  waltzFight: { taiko: 'x.....o.....', snare: '....x...x...' },
  shanty: { hand: 'x..o..', tamb: '..x..x' },
  shantyFight: { taiko: 'x..x..', tamb: 'x.xx.x' },
  tavern: { hand: 'x..o..', tamb: '.oo.oo' },
  forge: { anvil: 'x.......o.......', kick: 'x.......x.......' },
  swamp: { hand: 'x.....o...x.....', tek: '....o.......o.o.' },
  jungle: { hand: 'x..x..x.x..x..o.', tek: '..o...o...o.o...', shaker: 'o.o.o.o.o.o.o.o.' },
  jungleFight: { taiko: 'x..x..x.x..x..x.', hand: 'x.xx.ox.x.xx.ox.', shaker: 'oooooooooooooooo' },
};

// Themes. key: MIDI tonic of the melody; A/B: chord progressions (scale degrees,
// one per bar); form: order of sections (R = a quiet bar-4 breather, no melody);
// lead/echo/acc/pad/bass: instrument parts; drums: always on; fight: added in combat.
const TUNES = {
  title: { key: 62, mode: 'mixolydian', bpm: 74, meter: 4, A: [1, 5, 6, 4, 1, 5, 4, 5], B: [6, 4, 1, 5, 6, 4, 2, 5], form: 'AABA',
    lead: { inst: 'brass', rhythm: 'heroic', vel: 0.8 }, echo: { inst: 'harp', oct: 12, vel: 0.3 },
    acc: { inst: 'harp', pattern: 'arp', oct: -12, vel: 0.5 }, pad: { inst: 'strings', oct: -12, vel: 0.7 },
    bass: { inst: 'cello', pattern: 'half', oct: -24, vel: 0.8 }, drums: 'timpani' },
  meadow: { key: 67, mode: 'ionian', bpm: 88, meter: 4, A: [1, 4, 1, 5, 1, 4, 5, 1], B: [4, 5, 6, 3, 4, 1, 2, 5], form: 'AABAR',
    lead: { inst: 'flute', rhythm: 'lyrical', vel: 0.8, rest: 0.1 }, echo: { inst: 'celesta', oct: 12, vel: 0.25 },
    acc: { inst: 'harp', pattern: 'arp', oct: -12, vel: 0.5 }, pad: { inst: 'strings', oct: -12, vel: 0.45 },
    bass: { inst: 'pbass', pattern: 'half', oct: -24, vel: 0.6 }, fight: 'march' },
  forest: { key: 62, mode: 'dorian', bpm: 70, meter: 4, A: [1, 7, 4, 1, 1, 7, 4, 5], B: [3, 4, 1, 7, 3, 4, 5, 5], form: 'ARABA',
    lead: { inst: 'flute', rhythm: 'sparse', vel: 0.7, rest: 0.15 }, acc: { inst: 'harp', pattern: 'arp', oct: -12, vel: 0.45 },
    pad: { inst: 'strings', oct: -12, vel: 0.4 }, bass: { inst: 'bass', pattern: 'root', oct: -24, vel: 0.5 }, fight: 'tribal' },
  savanna: { key: 64, mode: 'phrygdom', bpm: 96, meter: 4, A: [1, 2, 1, 2, 1, 4, 2, 1], B: [4, 4, 2, 2, 4, 6, 2, 1], form: 'AABA',
    lead: { inst: 'reed', rhythm: 'active', vel: 0.75, rest: 0.12 }, acc: { inst: 'oud', pattern: 'strum', oct: -12, vel: 0.5 },
    bass: { inst: 'pbass', pattern: 'drone', oct: -24, vel: 0.6 }, drums: 'desert', fight: 'desertFight' },
  beach: { key: 65, mode: 'mixolydian', bpm: 200, meter: 6, A: [1, 7, 4, 1, 1, 7, 4, 1], B: [4, 1, 7, 1, 4, 1, 7, 7], form: 'AABA',
    lead: { inst: 'flute', rhythm: 'jig', vel: 0.75 }, acc: { inst: 'marimba', pattern: 'arp', oct: -12, vel: 0.45 },
    bass: { inst: 'pbass', pattern: 'dotted', oct: -24, vel: 0.6 }, drums: 'shanty', fight: 'shantyFight' },
  swamp: { key: 60, mode: 'aeolian', bpm: 64, meter: 4, A: [1, 1, 6, 7, 1, 1, 4, 5], B: [6, 7, 1, 1, 4, 4, 5, 5], form: 'ARAB',
    lead: { inst: 'reed', oct: -12, rhythm: 'sparse', vel: 0.6, rest: 0.25 }, acc: { inst: 'pbass', pattern: 'broken', oct: -12, vel: 0.4 },
    pad: { inst: 'strings', oct: -12, vel: 0.3 }, bass: { inst: 'bass', pattern: 'root', oct: -24, vel: 0.5 }, drums: 'swamp', fight: 'tribal' },
  volcanic: { key: 60, mode: 'harmonic', bpm: 100, meter: 4, A: [1, 1, 6, 5, 1, 1, 4, 5], B: [6, 4, 1, 5, 6, 4, 5, 5], form: 'AABA',
    lead: { inst: 'brass', rhythm: 'heroic', vel: 0.75 }, acc: { inst: 'stacc', pattern: 'ostinato', oct: -12, vel: 0.6 },
    pad: { inst: 'choir', oct: -12, vel: 0.4 }, bass: { inst: 'bass', pattern: 'pulse', oct: -24, vel: 0.45 }, drums: 'war', fight: 'warFight' },
  snow: { key: 71, mode: 'aeolian', bpm: 66, meter: 3, A: [1, 6, 3, 7, 1, 6, 4, 5], B: [4, 5, 1, 6, 4, 5, 7, 7], form: 'AABAR',
    lead: { inst: 'celesta', rhythm: 'waltz', vel: 0.75, rest: 0.08 }, acc: { inst: 'harp', pattern: 'waltz', oct: -12, vel: 0.4 },
    pad: { inst: 'choir', oct: -12, vel: 0.35 }, bass: { inst: 'bass', pattern: 'root', oct: -24, vel: 0.4 }, fight: 'waltzFight' },
  graveyard: { key: 69, mode: 'harmonic', bpm: 60, meter: 3, A: [1, 4, 5, 1, 6, 4, 5, 5], B: [4, 1, 6, 5, 4, 1, 5, 5], form: 'AABA',
    lead: { inst: 'celesta', rhythm: 'waltz', vel: 0.6, rest: 0.12 }, pad: { inst: 'organ', oct: -12, vel: 0.45 },
    bass: { inst: 'cello', pattern: 'root', oct: -24, vel: 0.55 }, fight: 'dirge' },
  crypt: { key: 62, mode: 'phrygian', bpm: 52, meter: 4, A: [1, 2, 1, 7, 1, 6, 2, 1], B: [6, 7, 1, 1, 6, 2, 1, 1], form: 'ARAB',
    lead: { inst: 'choir', oct: -12, rhythm: 'sparse', vel: 0.55, rest: 0.2 }, acc: { inst: 'bell', pattern: 'toll', oct: -12, vel: 0.35 },
    pad: { inst: 'organ', oct: -24, vel: 0.35 }, bass: { inst: 'bass', pattern: 'drone', oct: -24, vel: 0.45 }, fight: 'tribal' },
  cave: { key: 57, mode: 'aeolian', bpm: 58, meter: 4, A: [1, 1, 6, 6, 4, 4, 5, 5], B: [6, 6, 7, 7, 1, 1, 5, 5], form: 'ARAB',
    lead: { inst: 'harp', oct: 12, rhythm: 'sparse', vel: 0.6, rest: 0.3 }, pad: { inst: 'strings', oct: -12, vel: 0.3 },
    bass: { inst: 'bass', pattern: 'drone', oct: -24, vel: 0.45 }, fight: 'tribal' },
  hold: { key: 63, mode: 'dorian', bpm: 62, meter: 4, A: [1, 4, 1, 7, 1, 4, 5, 5], B: [3, 4, 3, 4, 1, 7, 4, 5], form: 'ARAB',
    lead: { inst: 'celesta', rhythm: 'sparse', vel: 0.6, rest: 0.2 }, acc: { inst: 'harp', pattern: 'arp', oct: -12, vel: 0.35 },
    pad: { inst: 'strings', oct: -12, vel: 0.35 }, bass: { inst: 'bass', pattern: 'drone', oct: -24, vel: 0.45 }, fight: 'tribal' },
  temple: { key: 65, mode: 'phrygian', bpm: 56, meter: 4, A: [1, 2, 7, 1, 6, 7, 2, 1], B: [4, 2, 1, 1, 6, 7, 2, 2], form: 'ARAB',
    lead: { inst: 'choir', oct: -12, rhythm: 'sparse', vel: 0.55, rest: 0.2 }, acc: { inst: 'bell', pattern: 'toll', oct: -12, vel: 0.3 },
    pad: { inst: 'organ', oct: -24, vel: 0.35 }, bass: { inst: 'bass', pattern: 'drone', oct: -24, vel: 0.45 }, fight: 'tribal' },
  citadel: { key: 62, mode: 'harmonic', bpm: 84, meter: 4, A: [1, 6, 4, 5, 1, 6, 4, 5], B: [6, 4, 1, 5, 6, 4, 5, 5], form: 'AABA',
    lead: { inst: 'brass', rhythm: 'heroic', vel: 0.75 }, acc: { inst: 'stacc', pattern: 'ostinato', oct: -12, vel: 0.55 },
    pad: { inst: 'choir', oct: -12, vel: 0.45 }, bass: { inst: 'bass', pattern: 'pulse', oct: -24, vel: 0.45 }, drums: 'war', fight: 'warFight' },
  boss: { key: 62, mode: 'harmonic', bpm: 138, meter: 4, A: [1, 1, 6, 5, 1, 1, 4, 5], B: [6, 4, 6, 5, 6, 4, 5, 5], form: 'AABA',
    lead: { inst: 'brass', rhythm: 'active', vel: 0.8 }, acc: { inst: 'stacc', pattern: 'ostinato', oct: -12, vel: 0.6 },
    pad: { inst: 'choir', oct: -12, vel: 0.45 }, bass: { inst: 'bass', pattern: 'pulse', oct: -24, vel: 0.5 }, drums: 'boss' },
  // towns
  town_abbey: { key: 65, mode: 'ionian', bpm: 66, meter: 3, A: [1, 4, 1, 5, 1, 4, 5, 1], B: [6, 4, 1, 5, 6, 4, 5, 5], form: 'AABA',
    lead: { inst: 'flute', rhythm: 'hymn', vel: 0.65 }, acc: { inst: 'harp', pattern: 'waltz', oct: -12, vel: 0.4 },
    pad: { inst: 'organ', oct: -12, vel: 0.35 }, bass: { inst: 'cello', pattern: 'root', oct: -24, vel: 0.45 } },
  town_village: { key: 67, mode: 'ionian', bpm: 210, meter: 6, A: [1, 1, 4, 5, 1, 1, 5, 1], B: [4, 4, 1, 6, 4, 2, 5, 5], form: 'AABA',
    lead: { inst: 'flute', rhythm: 'jig', vel: 0.75 }, acc: { inst: 'lute', pattern: 'arp', oct: -12, vel: 0.45 },
    bass: { inst: 'pbass', pattern: 'dotted', oct: -24, vel: 0.55 }, drums: 'tavern' },
  town_tents: { key: 64, mode: 'phrygian', bpm: 84, meter: 4, A: [1, 2, 1, 7, 1, 2, 7, 1], B: [6, 7, 1, 1, 6, 7, 2, 2], form: 'AABA',
    lead: { inst: 'horn', rhythm: 'heroic', vel: 0.7 }, acc: { inst: 'oud', pattern: 'strum', oct: -12, vel: 0.45 },
    bass: { inst: 'bass', pattern: 'drone', oct: -24, vel: 0.5 }, drums: 'war' },
  town_port: { key: 69, mode: 'dorian', bpm: 186, meter: 6, A: [1, 1, 7, 7, 1, 4, 7, 1], B: [3, 7, 4, 1, 3, 7, 5, 5], form: 'AABA',
    lead: { inst: 'accordion', rhythm: 'jig', vel: 0.7 }, acc: { inst: 'lute', pattern: 'arp', oct: -12, vel: 0.4 },
    bass: { inst: 'pbass', pattern: 'dotted', oct: -24, vel: 0.55 }, drums: 'shanty' },
  town_stilts: { key: 62, mode: 'dorian', bpm: 92, meter: 4, A: [1, 4, 1, 4, 1, 4, 5, 1], B: [7, 4, 1, 1, 7, 4, 5, 5], form: 'AABA',
    lead: { inst: 'marimba', rhythm: 'active', vel: 0.7 }, acc: { inst: 'pbass', pattern: 'broken', oct: -12, vel: 0.35 },
    bass: { inst: 'bass', pattern: 'half', oct: -24, vel: 0.5 }, drums: 'swamp' },
  town_forge: { key: 62, mode: 'mixolydian', bpm: 92, meter: 4, A: [1, 7, 4, 1, 1, 7, 4, 1], B: [4, 4, 1, 1, 4, 4, 7, 7], form: 'AABA',
    lead: { inst: 'horn', rhythm: 'lyrical', vel: 0.7 }, acc: { inst: 'lute', pattern: 'strum', oct: -12, vel: 0.45 },
    pad: { inst: 'strings', oct: -12, vel: 0.3 }, bass: { inst: 'pbass', pattern: 'half', oct: -24, vel: 0.55 }, drums: 'forge' },
  town_lodge: { key: 64, mode: 'ionian', bpm: 72, meter: 3, A: [1, 4, 6, 5, 1, 4, 5, 1], B: [4, 5, 3, 6, 4, 5, 1, 1], form: 'AABA',
    lead: { inst: 'flute', rhythm: 'waltz', vel: 0.65 }, acc: { inst: 'harp', pattern: 'waltz', oct: -12, vel: 0.4 },
    pad: { inst: 'strings', oct: -12, vel: 0.35 }, bass: { inst: 'bass', pattern: 'root', oct: -24, vel: 0.45 } },
  // Starfall Reach: a floating lydian waltz over the clouds, a bright harbour tune for
  // Skyhaven, and a slow dark march under the eclipse.
  sky: { key: 66, mode: 'lydian', bpm: 70, meter: 3, A: [1, 2, 6, 5, 1, 2, 4, 5], B: [6, 5, 2, 1, 6, 2, 5, 5], form: 'AABAR',
    lead: { inst: 'celesta', rhythm: 'waltz', vel: 0.7, rest: 0.08 }, acc: { inst: 'harp', pattern: 'waltz', oct: -12, vel: 0.42 },
    pad: { inst: 'choir', oct: -12, vel: 0.38 }, bass: { inst: 'bass', pattern: 'root', oct: -24, vel: 0.38 }, fight: 'waltzFight' },
  astral: { key: 59, mode: 'harmonic', bpm: 76, meter: 4, A: [1, 6, 4, 5, 1, 2, 4, 5], B: [6, 4, 2, 5, 6, 4, 5, 5], form: 'AABA',
    lead: { inst: 'brass', rhythm: 'heroic', vel: 0.7 }, acc: { inst: 'stacc', pattern: 'ostinato', oct: -12, vel: 0.5 },
    pad: { inst: 'choir', oct: -12, vel: 0.5 }, bass: { inst: 'bass', pattern: 'pulse', oct: -24, vel: 0.45 }, drums: 'war', fight: 'warFight' },
  town_skyport: { key: 69, mode: 'lydian', bpm: 76, meter: 3, A: [1, 5, 6, 4, 1, 5, 2, 1], B: [4, 5, 6, 1, 4, 2, 5, 5], form: 'AABA',
    lead: { inst: 'flute', rhythm: 'waltz', vel: 0.65 }, acc: { inst: 'harp', pattern: 'waltz', oct: -12, vel: 0.42 },
    pad: { inst: 'strings', oct: -12, vel: 0.35 }, bass: { inst: 'bass', pattern: 'root', oct: -24, vel: 0.42 } },
  // Thunderfern Basin: marimba over hand drums on the trail, a lazy flute for the watch in the treetops
  jungle: { key: 64, mode: 'mixolydian', bpm: 104, meter: 4, A: [1, 7, 1, 4, 1, 7, 4, 1], B: [4, 1, 7, 1, 4, 5, 7, 7], form: 'AABA',
    lead: { inst: 'marimba', rhythm: 'active', vel: 0.75, rest: 0.12 }, echo: { inst: 'flute', oct: 12, vel: 0.22 },
    acc: { inst: 'pbass', pattern: 'broken', oct: -12, vel: 0.38 }, bass: { inst: 'bass', pattern: 'pulse', oct: -24, vel: 0.5 }, drums: 'jungle', fight: 'jungleFight' },
  town_canopy: { key: 67, mode: 'mixolydian', bpm: 92, meter: 4, A: [1, 4, 1, 7, 1, 4, 5, 1], B: [4, 1, 7, 4, 4, 1, 5, 5], form: 'AABA',
    lead: { inst: 'flute', rhythm: 'lyrical', vel: 0.7, rest: 0.1 }, acc: { inst: 'marimba', pattern: 'arp', oct: -12, vel: 0.45 },
    bass: { inst: 'pbass', pattern: 'half', oct: -24, vel: 0.5 }, drums: 'swamp' },
  // Amberfall Wolds: a folk waltz on a bowed reed for the wolds, a warmer one for Lanternfold
  autumn: { key: 62, mode: 'dorian', bpm: 80, meter: 3, A: [1, 4, 7, 1, 1, 4, 5, 5], B: [3, 7, 4, 1, 6, 4, 5, 5], form: 'AABAR',
    lead: { inst: 'reed', rhythm: 'waltz', vel: 0.7, rest: 0.1 }, echo: { inst: 'harp', oct: 12, vel: 0.22 },
    acc: { inst: 'lute', pattern: 'waltz', oct: -12, vel: 0.42 }, pad: { inst: 'strings', oct: -12, vel: 0.32 },
    bass: { inst: 'bass', pattern: 'root', oct: -24, vel: 0.45 }, fight: 'waltzFight' },
  town_lantern: { key: 65, mode: 'ionian', bpm: 84, meter: 3, A: [1, 4, 5, 1, 1, 4, 2, 5], B: [6, 4, 1, 5, 6, 2, 5, 1], form: 'AABA',
    lead: { inst: 'flute', rhythm: 'waltz', vel: 0.65 }, acc: { inst: 'lute', pattern: 'waltz', oct: -12, vel: 0.45 },
    pad: { inst: 'accordion', oct: -12, vel: 0.3 }, bass: { inst: 'pbass', pattern: 'root', oct: -24, vel: 0.5 } },
  // the desert: a slow caravan in A hijaz on the dunes, a cool D hijaz in the oasis
  dunes: { key: 69, mode: 'harmonic', bpm: 90, meter: 4, A: [1, 1, 6, 5, 1, 1, 4, 5], B: [6, 6, 4, 5, 6, 4, 5, 5], form: 'AABA',
    lead: { inst: 'reed', rhythm: 'lyrical', vel: 0.7, rest: 0.1 }, acc: { inst: 'oud', pattern: 'strum', oct: -12, vel: 0.45 },
    bass: { inst: 'pbass', pattern: 'drone', oct: -24, vel: 0.55 }, drums: 'desert', fight: 'desertFight' },
  town_oasis: { key: 62, mode: 'phrygdom', bpm: 92, meter: 4, A: [1, 2, 1, 1, 4, 2, 1, 1], B: [4, 4, 7, 1, 7, 2, 1, 1], form: 'AABA',
    lead: { inst: 'reed', rhythm: 'lyrical', vel: 0.65, rest: 0.12 }, acc: { inst: 'oud', pattern: 'strum', oct: -12, vel: 0.42 },
    bass: { inst: 'pbass', pattern: 'drone', oct: -24, vel: 0.5 }, drums: 'desert' },
};

// Loudness trims per theme (measured), and the music level under the effects.
const TUNE_GAIN = {
  title: 0.96, meadow: 0.83, forest: 1, savanna: 1.13, beach: 0.88, swamp: 1.19, volcanic: 0.99, snow: 1.12,
  graveyard: 1.31, crypt: 1.05, cave: 1.13, hold: 1.06, temple: 1.26, citadel: 1, boss: 0.85, town_abbey: 1,
  town_village: 0.89, town_tents: 0.97, town_port: 1.12, town_stilts: 1.17, town_forge: 1.09, town_lodge: 0.95,
  sky: 1.1, astral: 1, town_skyport: 0.95, jungle: 1, town_canopy: 1,
  autumn: 1.05, town_lantern: 0.95, dunes: 1.13, town_oasis: 1.1,
};
const MUSIC_VOL = 0.4;

// Ambience per place: a continuous bed and occasional events (mean seconds between them).
const AMB = {
  meadow: { bed: 'breeze', ev: { bird: 2.6 } },
  savanna: { bed: 'breeze', ev: { cicada: 5, bird: 11 } },
  forest: { bed: 'breeze', ev: { bird: 3.5, owl: 16, rustle: 7 } },
  graveyard: { bed: 'wind', ev: { crow: 10 } },
  crypt: { bed: 'drone', ev: { drip: 3, creak: 14 } },
  beach: { bed: 'waves', ev: { gull: 7 } },
  swamp: { bed: 'swamp', ev: { frog: 3, cricket: 4 } },
  volcanic: { bed: 'rumble', ev: { bubble: 2.5, crackle: 3 } },
  snow: { bed: 'wind', ev: { creak: 15, howl: 30 } },
  cave: { bed: 'drone', ev: { drip: 2.5 } },
  hold: { bed: 'underwater', ev: { drip: 4, bubble: 6 } },
  temple: { bed: 'drone', ev: { drip: 3, splash: 11 } },
  citadel: { bed: 'wind', ev: { crackle: 5 } },
  town_abbey: { bed: 'breeze', ev: { bird: 3, toll: 45 } },
  town_village: { bed: 'breeze', ev: { bird: 3 } },
  town_tents: { bed: 'breeze', ev: { crackle: 2.5 } },
  town_port: { bed: 'waves', ev: { gull: 6, creak: 12 } },
  town_stilts: { bed: 'swamp', ev: { frog: 3.5, cricket: 5 } },
  town_forge: { bed: 'rumble', ev: { anvil: 5, crackle: 3 } },
  town_lodge: { bed: 'wind', ev: { crackle: 2.5 } },
  sky: { bed: 'wind', ev: { howl: 26, bird: 9 } },
  astral: { bed: 'drone', ev: { crackle: 6 } },
  town_skyport: { bed: 'breeze', ev: { bird: 4, creak: 10 } },
  jungle: { bed: 'swamp', ev: { bird: 2.4, frog: 6, rustle: 8, cicada: 7 } },
  town_canopy: { bed: 'breeze', ev: { bird: 2.8, creak: 12 } },
  autumn: { bed: 'breeze', ev: { rustle: 4, crow: 14, toll: 40 } }, // wind in the maples, crows, a bell far off
  town_lantern: { bed: 'breeze', ev: { bird: 4, creak: 12, toll: 50 } },
};

// Abilities whose effect plays no sound of its own (projectiles, heals, charges,
// blinks, summons and shapeshifts already do).
const ABILITY_SFX = {
  w_blow: 'heavy_swing', w_rend: 'rend', w_slam: 'quake', w_finish: 'heavy_swing', w_iron: 'iron',
  p_strike: 'holy_swing', p_consec: 'consecrate', p_ward: 'ward', p_zeal: 'zeal',
  h_volley: 'volley', h_focus: 'focus',
  r_gouge: 'stab', r_gut: 'stab', r_shroud: 'stealth', r_knee: 'thwack', r_whirl: 'whirl', r_blur: 'blur',
  pr_ward: 'ward', pr_blight: 'curse', pr_terrify: 'fear',
  s_bolt: 'zap', s_jolt: 'rockhit', s_static: 'static', s_fork: 'zap_big',
  m_ring: 'frostnova', m_burst: 'arcaneburst',
  wl_curse: 'curse', wl_siphon: 'drain', wl_dread: 'fear', wl_rain: 'firerain',
  d_bloom: 'bloom', d_moon: 'moonbeam', d_vines: 'vines', d_tempest: 'tempest',
};

function audioRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function strHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function degMidi(T, deg, oct) { const sc = MODES[T.mode] || MODES.ionian, o = Math.floor(deg / 7); return T.key + (oct || 0) + o * 12 + sc[deg - o * 7]; }

// The music for a screen: its town, else its theme, else a plain cave.
function sceneMood(sc) {
  if (!sc) return 'meadow';
  if (sc.safe && sc.town && TUNES['town_' + sc.town]) return 'town_' + sc.town;
  if (TUNES[sc.theme]) return sc.theme;
  return sc.cave ? 'cave' : 'meadow';
}

// A melody over an 8-bar progression. Each 4-bar phrase arcs from a low point up
// to a peak and back; strong beats take the chord tone nearest that arc, weak
// beats walk toward it, phrases end on the chord's root or third, and bars 1-2
// make a motif that bars 5-6 bring back.
function composeMelody(T, prog, seed) {
  const R = audioRng(seed), M = T.meter, L = T.lead || {};
  const rh = RHYTHMS[L.rhythm] || RHYTHMS[M === 3 ? 'waltz' : M === 6 ? 'jig' : 'lyrical'];
  const cad = CADENCE[M] || CADENCE[4];
  const lo = L.lo != null ? L.lo : 0, hi = L.hi != null ? L.hi : 11;
  const pick = (a) => a[Math.floor(R() * a.length)];
  const chordNear = (target, tones, cur, maxLeap) => {
    let best = null, bd = 1e9;
    for (let o = -14; o <= 21; o += 7) for (const x of tones) {
      const c = x + o;
      if (c < lo || c > hi) continue;
      const leap = Math.abs(c - cur);
      const score = Math.abs(c - target) + 0.4 * leap + (leap > maxLeap ? 5 : 0) + R() * 0.6;
      if (score < bd) { bd = score; best = c; }
    }
    return best == null ? cur : best;
  };
  const notes = [], motif = [];
  let cur = 2 + Math.floor(R() * 3), base = 0, peak = 0;
  for (let b = 0; b < prog.length; b++) {
    if (b % 4 === 0) { base = lo + 1 + Math.floor(R() * 3); peak = Math.min(hi, base + 4 + Math.floor(R() * 4)); }
    const r0 = prog[b] - 1, ct = [r0, r0 + 2, r0 + 4];
    const src = (b === 4 || b === 5) ? motif[b - 4] : null;
    if (src && src.length) { // the motif returns, moved onto this bar's chord
      const shift = chordNear(src[0].deg, ct, src[0].deg, 2) - src[0].deg;
      for (const n of src) notes.push({ beat: n.beat + 4 * M, dur: n.dur, deg: Math.max(lo, Math.min(hi, n.deg + shift)) });
      cur = notes[notes.length - 1].deg;
      continue;
    }
    const end = b % 4 === 3;
    const rhythm = end ? pick(cad) : pick(rh);
    const barNotes = [];
    let pos = 0;
    rhythm.forEach((d, i) => {
      const strong = i === 0 || (M === 4 && pos === 2) || (M === 6 && pos === 3);
      const final = end && i === rhythm.length - 1;
      const ph = ((b % 4) * M + pos) / (4 * M);
      const goal = base + (peak - base) * Math.sin(Math.PI * Math.min(1, ph * 1.15));
      let deg;
      if (final) deg = chordNear(base, [ct[0], ct[1]], cur, 5);
      else if (strong) deg = chordNear(goal, ct, cur, 5);
      else {
        const dir = goal > cur + 0.5 ? 1 : goal < cur - 0.5 ? -1 : (R() < 0.5 ? 1 : -1), r = R();
        deg = cur + (r < 0.62 ? dir : r < 0.8 ? 2 * dir : r < 0.92 ? -dir : 0);
        deg = Math.max(lo, Math.min(hi, deg));
      }
      if (!final && !strong && R() < (L.rest || 0)) { pos += d; return; }
      const n = { beat: b * M + pos, dur: d, deg };
      barNotes.push(n); notes.push(n);
      cur = deg; pos += d;
    });
    if (b < 2) motif.push(barNotes);
  }
  return notes;
}

// Instruments: (S, time, frequency, duration, velocity, output).
const INST = {
  harp: (S, t, f, d, v, o) => S.ks(t, f, v * 0.55, o, 0.35, 0.997),
  lute: (S, t, f, d, v, o) => S.ks(t, f, v * 0.45, o, 0.75, 0.993, d),
  oud: (S, t, f, d, v, o) => S.ks(t, f, v * 0.5, o, 0.9, 0.99, d),
  pbass: (S, t, f, d, v, o) => S.ks(t, f, v * 0.6, o, 0.25, 0.996, d),
  marimba: (S, t, f, d, v, o) => S.perc(t, 0.55, v * 0.3, o, [['sine', f, 1], ['sine', f * 4, 0.3, 0.08], ['sine', f * 9.8, 0.08, 0.03]]),
  celesta: (S, t, f, d, v, o) => S.fm(t, f, Math.max(1.2, d), v * 0.22, o, 4, 1),
  bell: (S, t, f, d, v, o) => S.fm(t, f, Math.max(2.5, d), v * 0.2, o, 3.5, 2.2),
  flute: (S, t, f, d, v, o) => { S.sus(t, d, v * 0.13, o, [['sine', f, 1], ['triangle', f * 2, 0.08]], 0.07, 0.2, null, { rate: 5, depth: 14, delay: 0.25 }); S.breath(t, f, v, o); },
  reed: (S, t, f, d, v, o) => S.sus(t, d, v * 0.07, o, [['sawtooth', f, 1], ['square', f, 0.3]], 0.05, 0.15, { f0: Math.min(f * 3, 3500), q: 1.2 }, { rate: 5.5, depth: 12, delay: 0.2 }),
  brass: (S, t, f, d, v, o) => S.sus(t, d, v * 0.06, o, [['sawtooth', f, 1, -5], ['sawtooth', f, 1, 6]], 0.05, 0.2, { f0: f * 1.5, f1: Math.min(f * 7, 6000), ft: 0.07, f2: Math.min(f * 3.5, 4000), q: 1 }, { rate: 5, depth: 7, delay: 0.3 }),
  horn: (S, t, f, d, v, o) => S.sus(t, d, v * 0.08, o, [['sawtooth', f, 1, -4], ['triangle', f, 0.6, 4]], 0.08, 0.25, { f0: f * 1.2, f1: Math.min(f * 3.5, 3500), ft: 0.12, f2: Math.min(f * 2.4, 2500), q: 0.8 }, { rate: 4.5, depth: 6, delay: 0.35 }),
  strings: (S, t, f, d, v, o) => S.sus(t, d, v * 0.035, o, [['sawtooth', f, 1, -9], ['sawtooth', f, 1, 0], ['sawtooth', f, 1, 10]], 0.35, 0.8, { f0: Math.min(f * 4, 4500), q: 0.5 }, { rate: 5, depth: 7, delay: 0.5 }),
  stacc: (S, t, f, d, v, o) => S.sus(t, d * 0.8, v * 0.06, o, [['sawtooth', f, 1, -6], ['sawtooth', f, 1, 7]], 0.012, 0.09, { f0: Math.min(f * 5, 5000), q: 0.6 }),
  cello: (S, t, f, d, v, o) => S.sus(t, d, v * 0.07, o, [['sawtooth', f, 1, -4], ['sawtooth', f, 1, 5]], 0.08, 0.3, { f0: Math.min(f * 4, 2500), q: 0.6 }, { rate: 5, depth: 8, delay: 0.3 }),
  choir: (S, t, f, d, v, o) => S.choirVoice(t, f, d, v, o),
  organ: (S, t, f, d, v, o) => S.sus(t, d, v * 0.05, o, [['sine', f, 1], ['sine', f * 2, 0.6], ['sine', f * 3, 0.3], ['sine', f * 4, 0.18]], 0.04, 0.2),
  accordion: (S, t, f, d, v, o) => S.sus(t, d, v * 0.05, o, [['square', f, 1, -10], ['square', f, 1, 10]], 0.03, 0.12, { f0: 2400, q: 0.7 }, { rate: 6, depth: 4, delay: 0.1 }),
  bass: (S, t, f, d, v, o) => S.sus(t, d, v * 0.09, o, [['triangle', f, 1], ['sine', f, 0.8]], 0.015, 0.15, { f0: 700, q: 0.7 }),
};

// Drums: a pitched body (an oscillator per hit) and/or a noise part. The noise
// parts of a bar share one source per drum (see noiseLane), to keep node counts low.
// tone: [type, f0, f1, secs, level] (tuned drums multiply by the chord root),
// noise: [secs, level, freq, q, filter], fm/fm2: [freq, secs, level, ratio, index].
const DRUM = {
  kick: { tone: ['sine', 120, 42, 0.28, 0.55], noise: [0.02, 0.1, 3000, 1, 'bandpass'] },
  taiko: { tone: ['sine', 95, 48, 0.6, 0.55], noise: [0.25, 0.2, 500, 0.7, 'lowpass'] },
  snare: { tone: ['triangle', 210, 160, 0.08, 0.1], noise: [0.17, 0.2, 2000, 0.8, 'bandpass'] },
  shaker: { noise: [0.05, 0.06, 8000, 1, 'highpass'] },
  hand: { tone: ['sine', 160, 110, 0.22, 0.35], noise: [0.03, 0.1, 400, 1, 'bandpass'] },
  tek: { tone: ['sine', 640, 480, 0.05, 0.08], noise: [0.05, 0.15, 2800, 3, 'bandpass'] },
  tamb: { noise: [0.1, 0.07, 7000, 1, 'highpass'], fm: [5200, 0.12, 0.03, 1.41, 2] },
  anvil: { fm: [1310, 1.2, 0.08, 2.76, 3], fm2: [1970, 0.8, 0.04, 2.76, 2] },
  timp: { tuned: true, tone: ['sine', 1.02, 1, 1.0, 0.45], noise: [0.12, 0.12, 250, 0.7, 'lowpass'] },
  crash: { noise: [1.6, 0.08, 4000, 0.6, 'highpass'] },
};

// Pads play a whole chord as one voice: shared filter, envelope and vibrato.
const CHORD = {
  strings: (S, t, fs, d, v, o) => S.sus(t, d, v * 0.042, o, fs.flatMap((f) => [['sawtooth', f, 1, -8], ['sawtooth', f, 1, 9]]), 0.35, 0.8, { f0: Math.min(fs[1] * 4, 4500), q: 0.5 }, { rate: 5, depth: 7, delay: 0.5 }),
  organ: (S, t, fs, d, v, o) => S.sus(t, d, v * 0.05, o, fs.flatMap((f) => [['sine', f, 1], ['sine', f * 2, 0.6], ['sine', f * 3, 0.3], ['sine', f * 4, 0.18]]), 0.04, 0.2),
  choir: (S, t, fs, d, v, o) => S.choirVoice(t, fs, d, v, o),
};

// Occasional sounds of a place.
const AMBIENT = {
  bird: (S) => { const f = 2600 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) S.tone('sine', f * (0.9 + Math.random() * 0.2), f * (1.1 + Math.random() * 0.3), 0.07, 0.045, i * 0.1, S.amb); },
  owl: (S) => { S.tone('sine', 430, 390, 0.32, 0.05, 0, S.amb, 0.06); S.tone('sine', 420, 370, 0.45, 0.05, 0.5, S.amb, 0.06); },
  gull: (S) => { const n = 2 + Math.floor(Math.random() * 2); for (let i = 0; i < n; i++) S.tone('triangle', 1500, 950, 0.32, 0.025, i * 0.42, S.amb, 0.04); },
  frog: (S) => { const n = 3 + Math.floor(Math.random() * 4), f = 90 + Math.random() * 40; for (let i = 0; i < n; i++) S.tone('square', f, f * 0.85, 0.06, 0.02, i * 0.09, S.amb); },
  cricket: (S) => { for (let i = 0; i < 6; i++) S.tone('sine', 4300, 4200, 0.03, 0.012, i * 0.05, S.amb); },
  cicada: (S) => S.noise(1.3, 0.025, 5500, 6, 0, 'bandpass', 0, 0.35, S.amb),
  crow: (S) => { S.tone('sawtooth', 720, 520, 0.22, 0.018, 0, S.amb, 0.02); S.tone('sawtooth', 700, 500, 0.22, 0.018, 0.36, S.amb, 0.02); },
  drip: (S) => { const f = 1400 + Math.random() * 1100; S.tone('sine', f, f * 0.55, 0.09, 0.05, 0, S.amb); },
  bubble: (S) => { S.tone('sine', 90, 260, 0.14, 0.09, 0, S.amb); if (Math.random() < 0.6) S.tone('sine', 110, 300, 0.12, 0.06, 0.18, S.amb); },
  crackle: (S) => { const n = 3 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) S.noise(0.02, 0.04, 2500 + Math.random() * 2500, 1, Math.random() * 0.5, 'highpass', 0, 0, S.amb); },
  anvil: (S) => { S.bell(1250, 1.4, 0.04, 0, 2.76, 2.5, S.amb); S.bell(1260, 1.2, 0.03, 0.38, 2.76, 2.5, S.amb); },
  toll: (S) => S.bell(196, 4.5, 0.05, 0, 3.5, 1.5, S.amb),
  creak: (S) => S.tone('sawtooth', 70, 55, 0.6, 0.012, 0, S.amb, 0.2),
  howl: (S) => { S.tone('sine', 480, 700, 1.0, 0.02, 0, S.amb, 0.4); S.tone('sine', 700, 450, 1.1, 0.02, 1.0, S.amb, 0.1); },
  splash: (S) => S.noise(0.5, 0.05, 1200, 0.8, 0, 'lowpass', 300, 0.01, S.amb),
  rustle: (S) => S.noise(0.35, 0.025, 3000, 0.8, 0, 'bandpass', 2000, 0.05, S.amb),
};

// The Starscar: a slow harmonic-minor reed over a hand-drum ostinato with glassy echoes on the
// dunes, a lilting oud waltz at the Mirrorwell oasis; wind, hissing sand and glass chimes.
Object.assign(DRUMS, {
  dunes: { hand: 'x..x..x...x.x...', tek: '...o.....o...o.o', shaker: '..o...o...o...o.' },
  dunesFight: { taiko: 'x.....x.x.......', hand: 'x..x..x.x.xx.x..', tek: '.o.o.o...o.o.o.o' },
  oasis: { hand: 'x.....o.....', tamb: '....o.....o.' },
});
Object.assign(TUNES, {
  dunes: { key: 62, mode: 'harmonic', bpm: 88, meter: 4, A: [1, 1, 7, 1, 6, 4, 7, 1], B: [6, 6, 4, 4, 1, 7, 5, 5], form: 'AABAR',
    lead: { inst: 'reed', rhythm: 'lyrical', vel: 0.72, rest: 0.14 }, echo: { inst: 'celesta', oct: 12, vel: 0.2 },
    acc: { inst: 'oud', pattern: 'broken', oct: -12, vel: 0.45 }, bass: { inst: 'pbass', pattern: 'drone', oct: -24, vel: 0.55 }, drums: 'dunes', fight: 'dunesFight' },
  town_oasis: { key: 65, mode: 'dorian', bpm: 80, meter: 3, A: [1, 4, 1, 7, 1, 4, 5, 1], B: [4, 7, 1, 1, 4, 2, 5, 5], form: 'AABA',
    lead: { inst: 'flute', rhythm: 'waltz', vel: 0.66, rest: 0.1 }, acc: { inst: 'oud', pattern: 'waltz', oct: -12, vel: 0.42 },
    bass: { inst: 'bass', pattern: 'root', oct: -24, vel: 0.42 }, drums: 'oasis' },
});
Object.assign(TUNE_GAIN, { dunes: 1.1, town_oasis: 1 });
Object.assign(AMBIENT, {
  hiss: (S) => S.noise(1.8, 0.018, 4200, 0.7, 0, 'bandpass', 6500, 0.6, S.amb),
  chime: (S) => { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) S.bell([1568, 1760, 2093, 2349, 2637][Math.floor(Math.random() * 5)], 1.6, 0.012, i * 0.16, 3.5, 1.2, S.amb); },
});
Object.assign(AMB, {
  dunes: { bed: 'wind', ev: { hiss: 6, chime: 16, crow: 20 } },
  town_oasis: { bed: 'breeze', ev: { bird: 3.5, splash: 14, chime: 22 } },
});

// One-shot effects.
const SOUNDS = {
  // ---- weapons and hits
  hit: (S) => { S.tone('sine', 150, 55, 0.14, 0.4); S.noise(0.07, 0.25, 1800, 0.9); S.noise(0.12, 0.15, 700, 0.7, 0, 'lowpass'); },
  crit: (S) => { SOUNDS.hit(S); S.tone('sine', 90, 35, 0.3, 0.35); S.bell(1180, 0.35, 0.07, 0.01, 1.41, 3); S.noise(0.2, 0.12, 3200, 1.2, 0.02); },
  spellhit: (S) => SOUNDS.impact_arcane(S),
  crit_spell: (S) => { S.tone('sine', 90, 35, 0.35, 0.3); S.bell(1568, 0.5, 0.04, 0.01, 2, 2); S.noise(0.3, 0.1, 3000, 1, 0.02, 'bandpass', 6000); },
  impact_physical: (S) => SOUNDS.hit(S),
  impact_fire: (S) => { S.noise(0.45, 0.28, 2200, 0.7, 0, 'lowpass', 260); S.tone('sine', 120, 40, 0.3, 0.3); for (let i = 0; i < 4; i++) S.noise(0.03, 0.06, 3000 + Math.random() * 2000, 1, 0.04 + Math.random() * 0.25, 'highpass'); },
  impact_frost: (S) => { for (let i = 0; i < 5; i++) S.tone('sine', 2200 + Math.random() * 2600, 0, 0.12 + Math.random() * 0.1, 0.05, i * 0.025); S.noise(0.25, 0.12, 5000, 1, 0, 'highpass'); S.tone('sine', 300, 120, 0.1, 0.12); },
  impact_holy: (S) => { [1047, 1319, 1568].forEach((f, i) => S.bell(f, 0.7, 0.05, i * 0.02, 2, 1)); S.noise(0.3, 0.08, 6000, 0.8, 0, 'highpass', 0, 0.05); S.tone('sine', 220, 110, 0.15, 0.18); },
  impact_shadow: (S) => { S.tone('sine', 110, 38, 0.45, 0.4); S.noise(0.4, 0.18, 500, 0.8, 0, 'lowpass', 150); S.tone('sawtooth', 160, 70, 0.35, 0.04, 0, null, 0.05); },
  impact_arcane: (S) => { S.tone('sine', 1900, 500, 0.22, 0.1); S.bell(1568, 0.4, 0.05, 0.02, 2, 1.5); S.noise(0.15, 0.1, 2600, 1.6); },
  impact_nature: (S) => { S.pluck(165, 0.3, 0, 0.3, 0.98); S.noise(0.2, 0.15, 800, 1.2); S.noise(0.3, 0.05, 3200, 0.8, 0.03, 'bandpass', 2000); S.tone('sine', 140, 60, 0.12, 0.2); },
  hurt: (S) => { S.tone('sine', 120, 50, 0.16, 0.35); S.noise(0.1, 0.2, 900, 0.8); S.tone('sawtooth', 230, 130, 0.14, 0.04, 0.01); },
  whiff: (S) => S.noise(0.16, 0.1, 1200, 1.2, 0, 'bandpass', 4200, 0.03),
  swing: (S) => S.noise(0.17, 0.11, 700, 1.4, 0, 'bandpass', 2800, 0.04),
  heavy_swing: (S) => { S.noise(0.24, 0.16, 400, 1.2, 0, 'bandpass', 1800, 0.06); S.tone('sine', 90, 50, 0.2, 0.08, 0.05, null, 0.04); },
  holy_swing: (S) => { SOUNDS.swing(S); S.bell(1319, 0.6, 0.05, 0.06, 2, 1); S.bell(1760, 0.5, 0.035, 0.09, 2, 1); },
  stab: (S) => { S.noise(0.1, 0.13, 1500, 1.5, 0, 'bandpass', 4000, 0.02); S.tone('triangle', 400, 180, 0.07, 0.08, 0.05); },
  thwack: (S) => { S.tone('sine', 220, 90, 0.1, 0.3); S.noise(0.06, 0.25, 1200, 1.5); },
  rend: (S) => { SOUNDS.swing(S); S.noise(0.25, 0.1, 900, 2, 0.08, 'bandpass', 400); },
  whirl: (S) => { for (let i = 0; i < 3; i++) S.noise(0.18, 0.1, 600, 1.3, i * 0.12, 'bandpass', 3000, 0.04); },
  bow: (S) => { S.pluck(98, 0.25, 0, 0.9, 0.97); S.noise(0.22, 0.08, 2500, 1.3, 0.02, 'bandpass', 5000, 0.03); },
  volley: (S) => { for (let i = 0; i < 5; i++) S.noise(0.2, 0.05, 2000 + i * 300, 1.5, i * 0.05, 'bandpass', 5000, 0.03); },
  throw: (S) => { for (let i = 0; i < 3; i++) S.noise(0.1, 0.08, 1200, 1.4, i * 0.08, 'bandpass', 2200, 0.02); },
  // ---- spells leaving the hand
  cast_fire: (S) => { S.noise(0.5, 0.22, 300, 0.8, 0, 'bandpass', 1800, 0.06); S.tone('sawtooth', 70, 110, 0.4, 0.04, 0, null, 0.08); for (let i = 0; i < 5; i++) S.noise(0.025, 0.05, 3500, 1, 0.05 + Math.random() * 0.35, 'highpass'); },
  cast_meteor: (S) => { S.noise(1.0, 0.22, 2500, 0.8, 0, 'lowpass', 300, 0.3); S.tone('sawtooth', 300, 60, 1.0, 0.04, 0, null, 0.3); },
  cast_frost: (S) => { const fs = [2093, 2349, 2637, 3136, 3520]; for (let i = 0; i < 6; i++) S.bell(fs[i % 5] * (Math.random() < 0.5 ? 1 : 0.5), 0.5, 0.03, i * 0.04, 2, 1.2); S.noise(0.35, 0.07, 6000, 0.8, 0, 'highpass', 0, 0.08); },
  cast_holy: (S) => { S.choirHit([523, 659, 784], 0.6, 0.5); S.bell(2093, 0.6, 0.025, 0.08, 2, 1); },
  cast_shadow: (S) => { S.tone('sawtooth', 98, 70, 0.5, 0.05, 0, null, 0.12); S.tone('sawtooth', 104, 72, 0.5, 0.04, 0, null, 0.12); S.noise(0.5, 0.08, 400, 1, 0, 'bandpass', 1400, 0.15); S.noise(0.4, 0.025, 3000, 4, 0.05, 'bandpass', 2600, 0.1); },
  cast_arcane: (S) => { S.tone('sine', 500, 1800, 0.3, 0.08); S.tone('triangle', 750, 2700, 0.3, 0.03, 0.02); S.bell(2637, 0.4, 0.025, 0.15, 2, 1); },
  cast_nature: (S) => { S.noise(0.4, 0.08, 600, 0.7, 0, 'bandpass', 2400, 0.12); [220, 330, 440].forEach((f, i) => S.pluck(f, 0.1, i * 0.03, 0.5, 0.99)); },
  cast_web: (S) => { S.noise(0.25, 0.12, 1500, 3, 0, 'bandpass', 600); S.tone('sine', 300, 160, 0.15, 0.07); },
  // ---- abilities (SFX.ability)
  quake: (S) => { S.tone('sine', 70, 30, 0.9, 0.5); S.noise(0.8, 0.26, 300, 0.7, 0, 'lowpass', 90); for (let i = 0; i < 6; i++) S.noise(0.05, 0.07, 900, 1, 0.1 + Math.random() * 0.5, 'bandpass'); },
  iron: (S) => { S.bell(523, 1.0, 0.08, 0, 1.41, 2.5); S.bell(784, 0.9, 0.05, 0.04, 1.41, 2); S.tone('sawtooth', 110, 0, 0.6, 0.04, 0, null, 0.1); },
  consecrate: (S) => { S.choirHit([392, 494, 587, 784], 1.2, 0.55); S.noise(1.0, 0.07, 800, 0.7, 0.1, 'bandpass', 2500, 0.3); },
  ward: (S) => { S.tone('sine', 400, 900, 0.5, 0.07, 0, null, 0.1); [1047, 1319, 1568, 2093].forEach((f, i) => S.bell(f, 0.8, 0.03, i * 0.06, 2, 1)); },
  zeal: (S) => { S.choirHit([440, 554, 659], 0.8, 0.5); SOUNDS.cast_fire(S); },
  focus: (S) => { S.tone('sine', 1800, 2400, 0.25, 0.035); S.tone('sine', 2400, 1600, 0.3, 0.03, 0.25); S.tone('sine', 110, 0, 0.3, 0.12); },
  stealth: (S) => { S.noise(0.6, 0.08, 2000, 0.8, 0, 'bandpass', 400, 0.2); S.tone('sine', 300, 150, 0.5, 0.035, 0, null, 0.2); },
  blur: (S) => { for (let i = 0; i < 3; i++) S.noise(0.12, 0.07, 1500, 1.4, i * 0.07, 'bandpass', 4500, 0.02); },
  fear: (S) => { S.tone('sawtooth', 500, 300, 1.0, 0.025, 0, null, 0.3); S.tone('sine', 700, 380, 1.1, 0.045, 0.05, null, 0.3); S.noise(0.8, 0.05, 1200, 3, 0, 'bandpass', 500, 0.3); },
  curse: (S) => { S.tone('sawtooth', 140, 90, 0.6, 0.04, 0, null, 0.1); S.tone('sawtooth', 147, 92, 0.6, 0.04, 0, null, 0.1); S.noise(0.5, 0.04, 3000, 5, 0, 'bandpass', 1500, 0.15); },
  drain: (S) => { S.tone('sine', 300, 900, 0.6, 0.05, 0, null, 0.15); S.noise(0.6, 0.05, 900, 2, 0, 'bandpass', 2200, 0.2); },
  firerain: (S) => { for (let i = 0; i < 7; i++) S.noise(0.35, 0.08, 1800, 0.8, i * 0.12, 'lowpass', 300, 0.05); S.tone('sine', 80, 40, 1.0, 0.18, 0.2); },
  zap: (S) => { for (let i = 0; i < 8; i++) S.noise(0.025, 0.16, 3000 + Math.random() * 3000, 1, i * 0.022, 'highpass'); S.tone('square', 1200, 200, 0.12, 0.04); S.noise(1.0, 0.15, 400, 0.7, 0.08, 'lowpass', 80, 0.02); },
  zap_big: (S) => { SOUNDS.zap(S); for (let i = 0; i < 6; i++) S.noise(0.025, 0.12, 4000, 1, 0.18 + i * 0.03, 'highpass'); S.tone('sine', 60, 30, 0.8, 0.25, 0.1); },
  static: (S) => { for (let i = 0; i < 10; i++) S.noise(0.02, 0.07, 4000, 1, i * 0.05 + Math.random() * 0.03, 'highpass'); S.tone('sine', 220, 240, 0.6, 0.035, 0, null, 0.1); },
  rockhit: (S) => { S.tone('sine', 100, 45, 0.3, 0.4); S.noise(0.25, 0.2, 600, 1, 0, 'lowpass', 150); for (let i = 0; i < 4; i++) S.noise(0.04, 0.07, 1400, 1.5, 0.05 + i * 0.05); },
  frostnova: (S) => { S.noise(0.6, 0.18, 7000, 0.8, 0, 'highpass', 2000, 0.02); for (let i = 0; i < 8; i++) S.tone('sine', 1500 + Math.random() * 3000, 0, 0.3, 0.025, i * 0.03); S.tone('sine', 200, 80, 0.4, 0.18); },
  arcaneburst: (S) => { S.tone('sine', 1600, 300, 0.4, 0.1); S.noise(0.45, 0.16, 800, 0.8, 0, 'bandpass', 3000, 0.01); S.bell(1175, 0.8, 0.04, 0.03, 2, 2); },
  bloom: (S) => { [523, 659, 784, 1047].forEach((f, i) => S.pluck(f, 0.1, i * 0.07, 0.4, 0.995)); S.noise(0.5, 0.035, 3000, 0.8, 0, 'bandpass', 5000, 0.2); },
  moonbeam: (S) => { S.tone('sine', 2400, 900, 0.8, 0.05, 0, null, 0.05); S.tone('sine', 1800, 700, 0.8, 0.035, 0.03, null, 0.05); S.bell(1568, 1.2, 0.035, 0.1, 2, 1); },
  vines: (S) => { S.tone('sawtooth', 70, 55, 0.6, 0.025, 0, null, 0.15); S.noise(0.6, 0.07, 1600, 0.8, 0, 'bandpass', 900, 0.1); for (let i = 0; i < 4; i++) S.noise(0.05, 0.05, 900, 2, i * 0.12, 'bandpass'); },
  tempest: (S) => { S.noise(1.0, 0.15, 400, 0.6, 0, 'bandpass', 2500, 0.3); SOUNDS.zap(S); },
  // ---- movement, magic, creatures
  channel: (S) => S.tone('sine', 330, 495, 0.25, 0.035),
  heal: (S) => { [523, 659, 784, 1047, 1319].forEach((f, i) => S.pluck(f, 0.11, i * 0.05, 0.4, 0.996)); S.choirHit([659, 784, 1047], 0.8, 0.3, 0.05); },
  charge: (S) => { S.noise(0.35, 0.2, 300, 0.7, 0, 'bandpass', 1400, 0.05); S.tone('sine', 80, 40, 0.25, 0.35, 0.3); S.noise(0.1, 0.16, 500, 1, 0.3, 'lowpass'); },
  blink: (S) => { S.noise(0.25, 0.08, 6000, 1, 0, 'bandpass', 800, 0.15); S.tone('sine', 300, 2200, 0.18, 0.07, 0.18); S.bell(2637, 0.5, 0.025, 0.3, 2, 1); },
  summon: (S) => { S.choirHit([220, 277, 330], 1.0, 0.45); S.tone('sine', 60, 120, 0.9, 0.18, 0, null, 0.3); S.noise(0.8, 0.05, 800, 1, 0, 'bandpass', 3000, 0.3); },
  shift: (S) => { S.growl(0.6, 0.12); S.noise(0.3, 0.1, 400, 0.7, 0, 'lowpass', 0, 0.1); },
  aggro: (S) => { S.tone('sawtooth', 130, 110, 0.25, 0.03, 0, null, 0.02); S.tone('sine', 90, 60, 0.2, 0.12); },
  slam: (S) => SOUNDS.quake(S),
  nova: (S) => { S.noise(0.8, 0.28, 200, 0.6, 0, 'bandpass', 3000, 0.02); S.tone('sawtooth', 300, 60, 0.7, 0.07); S.tone('sine', 70, 30, 0.8, 0.35); },
  roar: (S) => S.growl(0.9, 0.2),
  die: (S) => { S.tone('sawtooth', 220, 110, 0.3, 0.03, 0, null, 0.02); S.tone('sine', 110, 45, 0.25, 0.25, 0.2); S.noise(0.2, 0.12, 500, 0.8, 0.2, 'lowpass'); },
  bossdie: (S) => { S.growl(1.4, 0.22); S.tone('sine', 60, 25, 2.0, 0.4, 0.3); S.noise(1.8, 0.22, 600, 0.6, 0.3, 'lowpass', 80, 0.05); S.choirHit([147, 175, 220], 2.5, 0.5, 0.6); },
  // ---- interface and rewards
  target: (S) => S.tone('sine', 1600, 1500, 0.04, 0.02),
  jump: (S) => S.noise(0.15, 0.05, 900, 1, 0, 'bandpass', 1800, 0.03),
  potion: (S) => { for (let i = 0; i < 3; i++) S.tone('sine', 260 + i * 60, 520 + i * 80, 0.09, 0.07, i * 0.12); S.bell(1568, 0.5, 0.025, 0.4, 2, 1); },
  equip: (S) => { S.bell(1650, 0.18, 0.04, 0, 1.41, 3); S.bell(2200, 0.15, 0.03, 0.06, 1.41, 3); S.noise(0.15, 0.07, 1500, 1, 0, 'bandpass', 900); },
  coin: (S) => { for (let i = 0; i < 4; i++) S.bell(2600 + Math.random() * 1400, 0.25, 0.03, i * 0.05 + Math.random() * 0.02, 1.41, 2); },
  loot: (S) => { S.bell(1319, 0.3, 0.04, 0, 2, 1); S.bell(1760, 0.35, 0.04, 0.07, 2, 1); S.noise(0.12, 0.04, 2000, 1); },
  levelup: (S) => { S.brassHit([392, 494, 587], 0, 0.25, 0.8); S.brassHit([523, 659, 784], 0.22, 0.9, 0.8); S.tone('sine', 98, 0, 1.4, 0.2, 0.22); [1047, 1319, 1568, 2093].forEach((f, i) => S.bell(f, 1.2, 0.03, 0.3 + i * 0.07, 2, 1)); },
  learn: (S) => { SOUNDS.coin(S); [784, 988, 1175, 1568].forEach((f, i) => S.bell(f, 0.9, 0.04, 0.12 + i * 0.06, 2, 1)); S.tone('sine', 196, 0, 0.8, 0.12, 0.12); },
  questaccept: (S) => { S.brassHit([392], 0, 0.15, 0.7); S.brassHit([587], 0.15, 0.4, 0.7); S.noise(0.2, 0.035, 2500, 1, 0, 'bandpass', 1200); },
  questdone: (S) => { S.brassHit([523, 659], 0, 0.15, 0.7); S.brassHit([587, 698], 0.15, 0.15, 0.7); S.brassHit([659, 784, 1047], 0.3, 0.8, 0.7); [1568, 2093].forEach((f, i) => S.bell(f, 1.0, 0.03, 0.35 + i * 0.06, 2, 1)); },
  quest: (S) => { S.bell(1047, 0.5, 0.035, 0, 2, 1); S.bell(1568, 0.6, 0.035, 0.08, 2, 1); },
  death: (S) => { S.stringsHit([147, 175, 220], 2.2, 0.9); S.tone('sine', 55, 30, 1.5, 0.3); },
  whoosh: (S) => S.noise(0.35, 0.08, 500, 0.8, 0, 'bandpass', 1600, 0.08),
  door: (S) => { S.tone('sawtooth', 75, 60, 0.4, 0.03, 0, null, 0.05); S.noise(0.35, 0.05, 900, 3, 0, 'bandpass', 600, 0.05); S.tone('sine', 90, 50, 0.2, 0.25, 0.38); },
  gather: (S) => { for (let i = 0; i < 4; i++) S.noise(0.07, 0.06, 1800 + Math.random() * 800, 1.5, i * 0.12); },
  talk: (S) => S.tone('sine', 420, 500, 0.12, 0.035),
  click: (S) => { S.tone('sine', 1100, 900, 0.03, 0.025); S.noise(0.02, 0.015, 3000, 2); },
  open: (S) => S.noise(0.12, 0.04, 1200, 1, 0, 'bandpass', 3000, 0.02),
  close: (S) => S.noise(0.12, 0.04, 3000, 1, 0, 'bandpass', 1200, 0.02),
  error: (S) => { S.tone('square', 180, 170, 0.08, 0.02); S.tone('square', 150, 140, 0.1, 0.02, 0.09); },
  // ---- feel: the hero's own killing blow, a landing, the skill wheel, finds by quality, warnings
  kill: (S) => { S.bell(1568, 0.15, 0.05, 0, 2, 1); S.bell(2093, 0.12, 0.035, 0.03, 2, 1); },
  // (measured through a phone speaker's roll-off: the landing sits just under the jump, the tick with the target click)
  land: (S) => { S.tone('sine', 110, 55, 0.09, 0.08); S.noise(0.07, 0.09, 900, 0.8, 0, 'lowpass', 300); }, // soft: every flat jump lands
  tick: (S) => { S.tone('sine', 320, 0, 0.03, 0.02); S.tone('sine', 1280, 0, 0.02, 0.016); },
  ready: (S) => S.bell(1760, 0.35, 0.025, 0, 2, 1),
  drop3: (S) => { S.bell(1319, 0.45, 0.04, 0, 2, 1); S.bell(1760, 0.55, 0.04, 0.08, 2, 1); },
  drop4: (S) => { [1319, 1760, 2093].forEach((f, i) => S.bell(f, 0.7, 0.04, i * 0.08, 2, 1)); S.tone('sine', 110, 70, 0.3, 0.2); },
  drop5: (S) => { S.brassHit([523, 659, 784], 0, 0.6, 0.7); S.tone('sine', 131, 0, 0.9, 0.18); [1568, 2093, 2637, 3136].forEach((f, i) => S.bell(f, 1.0, 0.025, 0.12 + i * 0.07, 2, 1)); },
  warn: (S) => { S.tone('sine', 300, 700, 0.22, 0.1, 0, null, 0.02); S.tone('triangle', 600, 1400, 0.22, 0.03, 0, null, 0.02); },
  warn_big: (S) => { S.tone('sawtooth', 120, 240, 0.5, 0.05, 0, null, 0.06); S.tone('sine', 120, 240, 0.5, 0.12, 0, null, 0.06); S.tone('triangle', 480, 960, 0.5, 0.05, 0, null, 0.06); },
  // ---- what a weapon strikes (SFX.hitOn): bone, stone or bark, ooze
  mat_bone: (S) => S.bell(2200, 0.06, 0.04, 0, 2.76, 2),
  mat_stone: (S) => SOUNDS.rockhit(S),
  mat_slime: (S) => { S.noise(0.12, 0.1, 260, 0.8, 0, 'lowpass'); S.noise(0.12, 0.08, 1100, 1.4, 0, 'bandpass', 350); S.tone('sine', 180, 90, 0.1, 0.12); },
};

// Level trims for effects that came out quiet next to hits and impacts.
const SOUND_GAIN = {
  cast_fire: 2, cast_shadow: 2.2, cast_arcane: 2.2, cast_frost: 1.8, cast_nature: 1.8, cast_web: 1.5,
  curse: 2.2, drain: 2, fear: 2, stealth: 1.8, vines: 2.5, volley: 2.5, rend: 2.2, whirl: 2.5, blur: 2.2,
  stab: 1.6, heavy_swing: 1.8, holy_swing: 1.6, swing: 1.6, whiff: 1.5, coin: 1.6, equip: 1.6, loot: 1.6,
  potion: 1.5, focus: 1.5, iron: 1.8, ward: 1.6, moonbeam: 1.6, bloom: 1.6, static: 1.8, arcaneburst: 1.8,
  spellhit: 2, impact_arcane: 2, blink: 1.6, shift: 1.8, aggro: 1.5, gather: 1.5, mat_stone: 0.5, mat_bone: 2,
};

// How far each play of a sound strays from its pitch, in cents either way, so a long fight never repeats one
// note: the hits, swings and cries of combat, jumps, landings and gathering (fanfares and the interface stay true).
const VARY = {
  hit: 70, crit: 40, hurt: 60, swing: 120, whiff: 120, stab: 80, heavy_swing: 60, thwack: 60, die: 80, jump: 90, gather: 100, land: 80,
  spellhit: 50, impact_physical: 50, impact_fire: 50, impact_frost: 50, impact_holy: 50, impact_shadow: 50, impact_arcane: 50, impact_nature: 50,
  mat_bone: 80, mat_stone: 60, mat_slime: 80,
};
// Pickups heard in a quick run climb a semitone each (up to a fourth), like a ladder; a pause starts it over.
const PICKUP = { loot: 1, coin: 1 };
// Fanfares are written in C: they are moved into the key of the music playing (see SFX.keyShift).
const KEYED = { levelup: 1, questdone: 1, questaccept: 1, quest: 1, drop5: 1 };
// The music (and the ambience) bows out for a moment under these, for this many seconds.
const DUCK = { levelup: 1.5, questdone: 1.1, bossdie: 2.2, death: 2.5, drop5: 1.2 };
// The major key that shares a mode's notes, in semitones from its tonic (D dorian -> C); a harmonic minor
// or phrygian-dominant tune takes its own tonic, whose fifth chord is major.
const MODE_MAJOR = { ionian: 0, dorian: -2, phrygian: -4, lydian: -5, mixolydian: -7, aeolian: -9 };

// ------------------------------------------------------------ recorded themes
// Every theme also exists as a recording (tools/music: the themes written out and played by a sampled
// orchestra), a seamless loop with a drum layer of a few bars that loops beside it and joins in combat.
// They load when wanted, one file per theme (assets/music/<name>.js; the single-page build packs them,
// MUSIC_PACKED), and decode into the few kept at hand. The synthesized band above stands in wherever a
// recording is missing or will not decode.
const FILE_GAIN = 0.84; // a recording's level: the band's loudness (measured: node tests/music.mjs --level)
// A decoded minute and a half of stereo takes some 35 MB, so a small phone keeps fewer at hand.
const MUSIC_KEEP = (() => { const m = typeof navigator !== 'undefined' && navigator.deviceMemory; return m && m <= 2 ? 1 : m && m <= 4 ? 2 : 3; })();
const MusicFiles = {
  st: {}, rec: {}, order: [], packs: {}, KEEP: MUSIC_KEEP,
  // 'ready', 'loading' or 'missing'; asks for it the first time. prefetch: no claim on staying.
  want(c, name, prefetch) {
    const st = this.st[name];
    if (st) return st;
    if (prefetch && Object.values(this.st).includes('loading')) return 'loading';
    this.st[name] = 'loading';
    this.load(name).then((d) => this.decode(c, d)).then((r) => {
      this.rec[name] = r; this.st[name] = 'ready'; this.touch(name, prefetch);
    }).catch(() => { this.st[name] = 'missing'; });
    return 'loading';
  },
  // most recent last; beyond KEEP the oldest is let go (and fetched again if wanted again)
  touch(name, last) {
    const o = this.order.filter((n) => n !== name);
    if (last) o.unshift(name); else o.push(name);
    const playing = SFX.session && SFX.session.name;
    while (o.length > this.KEEP) {
      const i = o.findIndex((n) => n !== playing && n !== name);
      if (i < 0) break;
      const [gone] = o.splice(i, 1);
      delete this.rec[gone]; delete this.st[gone];
    }
    this.order = o;
  },
  load(name) {
    const W = window, take = () => {
      const d = W.MUSIC_DATA && W.MUSIC_DATA[name];
      if (d && typeof MUSIC_PACKED === 'undefined') delete W.MUSIC_DATA[name]; // the script comes again if wanted again
      return d ? Promise.resolve(d) : Promise.reject(new Error('no ' + name));
    };
    if (W.MUSIC_DATA && W.MUSIC_DATA[name]) return take();
    if (typeof MUSIC_PACKED !== 'undefined') {
      const k = MUSIC_PACKED[name];
      if (!k || typeof fetch === 'undefined') return Promise.reject(new Error('no ' + name));
      const url = MUSIC_PACKS[k - 1];
      this.packs[url] = this.packs[url] || fetch(url).then((r) => r.json()).then((j) => { W.MUSIC_DATA = Object.assign(W.MUSIC_DATA || {}, j); });
      return this.packs[url].then(take);
    }
    if (typeof document === 'undefined') return Promise.reject(new Error('no document'));
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'assets/music/' + name + '.js'; s.async = true;
      s.onload = () => { s.remove(); take().then(res, rej); };
      s.onerror = () => { s.remove(); rej(new Error('no ' + name)); };
      document.head.appendChild(s);
    });
  },
  decode(c, d) {
    const one = (b64) => {
      const s = atob(b64), u = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      return new Promise((res, rej) => { const p = c.decodeAudioData(u.buffer, res, rej); if (p && p.then) p.then(res, rej); });
    };
    return Promise.all([one(d.main), d.fight ? one(d.fight) : null]).then(([main, fight]) => {
      if (main.duration < d.loop / d.sr - 0.25) throw new Error('short recording');
      return { main, fight, key: d.key, mode: d.mode, loop: d.loop / d.sr, fightLoop: d.fightLoop ? d.fightLoop / d.sr : 0 };
    });
  },
};

const SFX = {
  ctx: null, enabled: true, musicOn: true, musicLevel: 1, volume: 1, last: {}, noiseBuf: null, mood: 'meadow', ksCache: {},
  session: null, old: [], wantMood: null, wantT: 0, fight: false, beds: [], ambName: null, ambEv: {}, ambNext: {}, tOff: 0,
  det: 0, _pickT: -1e9, _ladder: 0, // det: cents added to every voice built while one sound plays (see play)

  init() {
    const s = Store.get('embervale.settings', {});
    this.enabled = s.sfx !== false; this.musicOn = s.music !== false;
    this.musicLevel = Number.isFinite(s.musicLevel) ? clamp(s.musicLevel, 0, 1) : 1;
    this.volume = typeof s.volume === 'number' ? Math.max(0, Math.min(1, s.volume)) : 1;
  },
  // merged into what is kept there: the comfort switches (Settings in util.js) share the key
  saveSettings() { Store.set('embervale.settings', Object.assign(storedSettings(), { sfx: this.enabled, music: this.musicOn, musicLevel: this.musicLevel, volume: this.volume })); },

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      let c;
      try { c = new AC({ sampleRate: 48000 }); } catch (e) { c = new AC(); } // the recordings' own rate: no resampling
      this.build(c);
      this.loadCombat();
    } catch (e) { this.ctx = null; }
  },

  // The mixing graph: effects and ambience into the master, music into its own
  // bus, both feeding a shared hall reverb, everything through a soft compressor.
  build(c) {
    this.ctx = c; this.ksCache = {}; this.session = null; this.old = []; this.beds = []; this.ambName = null;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.25;
    this.out = c.createGain(); this.out.gain.value = this.volume; // the menu's volume slider
    comp.connect(this.out); this.out.connect(c.destination);
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(2.2);
    const wet = c.createGain(); wet.gain.value = 0.8; this.verb.connect(wet); wet.connect(comp);
    this.master = c.createGain(); this.master.gain.value = this.enabled ? 0.9 : 0; this.master.connect(comp);
    const fxSend = c.createGain(); fxSend.gain.value = 0.16; this.master.connect(fxSend); fxSend.connect(this.verb);
    this.sfxIn = c.createGain(); this.sfxIn.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = 1.2; this.amb.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.musicOn ? MUSIC_VOL * this.musicLevel : 0;
    const dry = c.createGain(); dry.gain.value = 0.8; this.musicBus.connect(dry); dry.connect(comp);
    const mSend = c.createGain(); mSend.gain.value = 0.45; this.musicBus.connect(mSend); mSend.connect(this.verb); this.mSend = mSend;
    const len = c.sampleRate * 4;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  },

  // A hall: decaying stereo noise, a little darker than white.
  impulse(sec) {
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * sec), b = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        lp = lp * 0.55 + (Math.random() * 2 - 1) * 0.45;
        d[i] = i < sr * 0.012 ? 0 : lp * Math.pow(1 - i / n, 3) * (1 - Math.exp(-i / (sr * 0.02)));
      }
    }
    return b;
  },

  now(d) { return this.ctx.currentTime + this.tOff + (d || 0); },

  // ------------------------------------------------------------ building blocks
  // A pitched tone with an attack and an exponential decay; f1 glides the pitch.
  toneAt(type, f0, f1, t, dur, vol, out, att) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), a = att || 0.008;
    o.type = type; o.frequency.setValueAtTime(f0, t); if (this.det) o.detune.value = this.det;
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(a, dur * 0.9)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  },
  tone(type, f0, f1, dur, vol, delay, dest, att) { this.toneAt(type, f0, f1, this.now(delay), dur, vol, dest || this.sfxIn, att); },
  // Filtered noise; f1 sweeps the filter.
  noiseAt(t, dur, vol, freq, q, type, out, f1, att) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), a = att || 0.005;
    s.buffer = this.noiseBuf; s.loop = true;
    f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq || 1000, t); f.Q.value = q || 1; if (this.det) f.detune.value = this.det;
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(a, dur * 0.9)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 3); s.stop(t + dur + 0.05);
  },
  noise(dur, vol, freq, q, delay, type, f1, att, dest) { this.noiseAt(this.now(delay), dur, vol, freq, q, type, dest || this.sfxIn, f1, att); },
  // FM bell or metal: the ratio sets the timbre (3.5 bell, 2 glass, 1.41 or 2.76 metal).
  fm(t, f, dur, vel, out, ratio, index) {
    const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    car.frequency.value = f; mod.frequency.value = f * ratio;
    if (this.det) car.detune.value = mod.detune.value = this.det;
    mg.gain.setValueAtTime(f * index, t); mg.gain.exponentialRampToValueAtTime(Math.max(1, f * index * 0.02), t + dur);
    mod.connect(mg); mg.connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vel), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(g); g.connect(out);
    car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
  },
  bell(f, dur, vol, delay, ratio, index, dest) { this.fm(this.now(delay), f, dur, vol, dest || this.sfxIn, ratio || 3.5, index || 2); },
  // A struck voice: partials [type, freq, level, own decay] under one decaying envelope.
  perc(t, dec, vel, out, partials) {
    const c = this.ctx, g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vel, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    g.connect(out);
    for (const [type, f, lv, d2] of partials) {
      const o = c.createOscillator(), og = c.createGain();
      o.type = type; o.frequency.value = f;
      og.gain.setValueAtTime(lv, t); if (d2) og.gain.exponentialRampToValueAtTime(lv * 0.01, t + d2);
      o.connect(og); og.connect(g); o.start(t); o.stop(t + dec + 0.05);
    }
  },
  // A sustained voice: oscillators [type, freq, level, cents] -> filter -> envelope,
  // with an optional delayed vibrato (depth in cents).
  sus(t, dur, vel, out, oscs, att, rel, filt, vib) {
    const c = this.ctx, g = c.createGain(), end = t + Math.max(dur, att + 0.02), stop = end + rel + 0.05;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + att); g.gain.setValueAtTime(vel, end); g.gain.linearRampToValueAtTime(0, end + rel);
    let inp = g;
    if (filt) {
      const f = c.createBiquadFilter();
      f.type = filt.type || 'lowpass'; f.Q.value = filt.q || 0.7; if (this.det) f.detune.value = this.det;
      f.frequency.setValueAtTime(filt.f0, t);
      if (filt.f1) { f.frequency.linearRampToValueAtTime(filt.f1, t + filt.ft); f.frequency.linearRampToValueAtTime(filt.f2 || filt.f0, t + filt.ft + 0.25); }
      f.connect(g); inp = f;
    }
    g.connect(out);
    let vg = null;
    if (vib) {
      const l = c.createOscillator(); vg = c.createGain();
      l.frequency.value = vib.rate; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(vib.depth, t + vib.delay + 0.2);
      l.connect(vg); l.start(t); l.stop(stop);
    }
    for (const [type, f, lv, cents] of oscs) {
      const o = c.createOscillator();
      o.type = type; o.frequency.value = f; if (cents || this.det) o.detune.value = (cents || 0) + this.det;
      if (vg) vg.connect(o.detune);
      let s = o;
      if (lv !== 1) { const og = c.createGain(); og.gain.value = lv; o.connect(og); s = og; }
      s.connect(inp); o.start(t); o.stop(stop);
    }
  },
  // A breathy puff at the start of a wind note.
  breath(t, f, v, o) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; fl.type = 'bandpass'; fl.frequency.value = Math.min(f * 2, 6000); fl.Q.value = 1.5;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * 0.02), t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    s.connect(fl); fl.connect(g); g.connect(o); s.start(t, Math.random() * 3); s.stop(t + 0.2);
  },
  // A sung "ah": two detuned saws per pitch through three shared vowel formants.
  choirVoice(t, fs, dur, v, o) {
    const c = this.ctx, end = t + Math.max(dur, 0.3), stop = end + 1.0, g = c.createGain(), mix = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.09, t + 0.25); g.gain.setValueAtTime(v * 0.09, end); g.gain.linearRampToValueAtTime(0, end + 0.9);
    g.connect(o);
    for (const [ff, q, lv] of [[700, 6, 1], [1150, 7, 0.6], [2700, 9, 0.25]]) {
      const bp = c.createBiquadFilter(), bg = c.createGain();
      bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; bg.gain.value = lv * 3;
      mix.connect(bp); bp.connect(bg); bg.connect(g);
    }
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = 5.2; lg.gain.value = 9; l.connect(lg); l.start(t); l.stop(stop);
    for (const f of [].concat(fs)) for (const cents of [-7, 6]) {
      const ov = c.createOscillator();
      ov.type = 'sawtooth'; ov.frequency.value = f; ov.detune.value = cents + this.det;
      lg.connect(ov.detune); ov.connect(mix); ov.start(t); ov.stop(stop);
    }
  },
  // A plucked string (Karplus-Strong), rendered once per pitch and cached.
  // dur, when given, damps the string after that long (strums, bass).
  ks(t, f, vel, out, bright, decay, dur) {
    const k = this.ksBuf(f, bright, decay), c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = k.b; s.playbackRate.value = this.det ? k.rate * Math.pow(2, this.det / 1200) : k.rate;
    g.gain.setValueAtTime(vel, t);
    if (dur) { g.gain.setValueAtTime(vel, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.25); }
    s.connect(g); g.connect(out); s.start(t);
    if (dur) s.stop(t + dur + 0.3);
  },
  ksBuf(f, bright, decay) {
    const key = f.toFixed(1) + '|' + bright + '|' + decay;
    if (this.ksCache[key]) return this.ksCache[key];
    const c = this.ctx, sr = c.sampleRate, N = Math.max(4, Math.round(sr / f - 0.5)), len = Math.floor(sr * Math.min(2.4, 1.0 + 150 / f));
    const b = c.createBuffer(1, len, sr), d = b.getChannelData(0);
    let lp = 0, peak = 0;
    for (let i = 0; i < N; i++) { lp += ((Math.random() * 2 - 1) - lp) * bright; d[i] = lp; peak = Math.max(peak, Math.abs(lp)); }
    for (let i = 0; i < N; i++) d[i] *= 0.8 / (peak || 1);
    for (let i = N; i < len; i++) d[i] = decay * 0.5 * (d[i - N] + (i - N - 1 >= 0 ? d[i - N - 1] : 0));
    const fade = Math.floor(sr * 0.05);
    for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    const r = { b, rate: f / (sr / (N + 0.5)) };
    this.ksCache[key] = r;
    return r;
  },
  pluck(f, vol, delay, bright, decay, dest) { this.ks(this.now(delay), f, vol, dest || this.sfxIn, bright == null ? 0.5 : bright, decay || 0.996); },
  choirHit(freqs, dur, vol, delay) { this.choirVoice(this.now(delay), freqs, dur, vol, this.sfxIn); },
  brassHit(freqs, delay, dur, vol) { for (const f of freqs) INST.brass(this, this.now(delay), f, dur, vol, this.sfxIn); },
  stringsHit(freqs, dur, vol) { for (const f of freqs) INST.strings(this, this.now(), f, dur, vol, this.sfxIn); },
  // A creature's growl: a falling saw, tremolo, through a throaty band.
  growl(dur, vol) {
    const c = this.ctx, t = this.now(), o = c.createOscillator(), am = c.createGain(), l = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(130, t + dur * 0.3); o.frequency.exponentialRampToValueAtTime(60, t + dur);
    l.frequency.value = 27; lg.gain.value = 0.5; am.gain.value = 0.5; l.connect(lg); lg.connect(am.gain);
    f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 1.2; if (this.det) o.detune.value = f.detune.value = this.det;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.08); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(am); am.connect(f); f.connect(g); g.connect(this.sfxIn);
    o.start(t); l.start(t); o.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
    this.noise(dur, vol * 0.4, 400, 0.8, 0, 'lowpass', 0, 0.05);
  },

  // ------------------------------------------------------------ effects
  // An audio sprite avoids opening a decoder on every strike. All offsets are
  // in source frames so resampling by the browser leaves the cut points intact.
  loadCombat() {
    if (typeof document === 'undefined' || this.combatLoading || this.combatBank) return;
    const script = document.createElement('script'), ctx = this.ctx;
    this.combatLoading = true;
    script.src = typeof MUSIC_PACKED === 'undefined' ? 'assets/combat.js' : 'combat.js';
    script.onerror = () => { script.remove(); this.combatLoading = false; };
    script.onload = async () => {
      script.remove();
      const data = window.EMBER_COMBAT;
      delete window.EMBER_COMBAT;
      try {
        const raw = atob(data.opus), bytes = new Uint8Array(raw.length);
        for (let i=0; i<raw.length; i++) bytes[i] = raw.charCodeAt(i);
        const buffer = await ctx.decodeAudioData(bytes.buffer);
        if (Object.values(data.index).every(([start,n]) => (start+n)/data.rate <= buffer.duration))
          this.combatBank = { buffer, index:data.index, rate:data.rate, turns:{} };
      } catch (_) { /* The synthesized effects remain available without Opus. */ }
      finally { this.combatLoading = false; }
    };
    document.head.appendChild(script);
  },
  combatCue(key, cents = 0) {
    const bank = this.combatBank;
    if (!bank || !bank.index[key]) return false;
    if (!this.enabled || this.ctx.state !== 'running') return true;
    const variants = key === 'hit' ? 3 : key === 'swing' || key === 'hurt' ? 2 : 1;
    const turn = bank.turns[key] || 0;
    bank.turns[key] = (turn+1) % variants;
    const [start,len] = bank.index[turn ? key+(turn+1) : key];
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    src.buffer = bank.buffer;
    src.playbackRate.value = 2 ** (cents / 1200);
    gain.gain.value = key.startsWith('mat_') ? .24 : key === 'crit' ? .94 :
      key === 'crit_spell' || key === 'kill' ? .45 : key === 'swing' || key === 'whiff' ? .52 : .75;
    src.connect(gain); gain.connect(this.sfxIn);
    src.start(this.now(), start/bank.rate, len/bank.rate);
    return true;
  },
  play(name) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < 45) return;
    this.last[name] = now;
    // An ability owns its release. Impacts still fire when the projectile lands.
    if (this.combatBank && typeof AB_CTX !== 'undefined' && this.combatBank.index[AB_CTX] &&
        /^(cast_|bow$|throw$|summon$|blink$|charge$|shift$|heal$)/.test(name)) return;
    if (this.combatBank && this.combatBank.index[name] && this.combatCue(name, (VARY[name] || 28)*(2*Math.random()-1))) return;
    const r = SOUNDS[name];
    if (!r) return; // a name no sound has yet is quiet
    let det = (VARY[name] || 0) * (2 * Math.random() - 1);
    if (PICKUP[name]) { this._ladder = now - this._pickT < 1200 ? Math.min(500, this._ladder + 100) : 0; this._pickT = now; det += this._ladder; }
    if (KEYED[name]) det += this.keyShift();
    const g = SOUND_GAIN[name];
    this.det = det;
    if (!g) { try { r(this); } finally { this.det = 0; } }
    else {
      const trim = this.ctx.createGain(), keep = this.sfxIn;
      trim.gain.value = g; trim.connect(keep);
      this.sfxIn = trim;
      try { r(this); } finally { this.sfxIn = keep; this.det = 0; }
    }
    if (DUCK[name]) this.duck(DUCK[name]);
  },
  // A weapon's blow on a creature: the hit, and over it the sound of what it struck (bone, stone or bark,
  // ooze), told apart like the colour of what it bleeds.
  hitOn(tgt, crit) {
    this.play(crit ? 'crit' : 'hit');
    const T = tgt && tgt.tpl;
    if (!T || tgt.kind !== 'mob') return;
    const m = T.arch === 'elemental' || T.arch === 'treant' ? 'mat_stone' : T.arch === 'slime' ? 'mat_slime' : T.look && T.look.headType === 'skull' ? 'mat_bone' : null;
    if (m) this.play(m);
  },
  // Cents that move a fanfare written in C into the key of the music playing: to the major key that shares
  // the tune's notes, by the shortest way (at most six semitones down or five up). None without music.
  keyShift() {
    const T = this.session && this.session.T;
    if (!T) return 0;
    const pc = (((T.key + (MODE_MAJOR[T.mode] || 0)) % 12) + 12) % 12;
    return 100 * (pc > 5 ? pc - 12 : pc);
  },
  // The music dips under a fanfare and comes back after hold seconds; the ambience halves with it.
  duck(hold) {
    if (!this.ctx || !this.musicOn || !this.musicBus) return;
    const t = this.ctx.currentTime;
    for (const [p, v] of [[this.musicBus.gain, MUSIC_VOL * this.musicLevel], [this.amb.gain, 1.2]]) {
      p.cancelScheduledValues(t); p.setValueAtTime(p.value, t);
      p.setTargetAtTime(v * (p === this.amb.gain ? 0.5 : 0.35), t, 0.02); p.setTargetAtTime(v, t + hold, 0.25);
    }
  },
  ability(ab) {
    if (this.combatCue(ab.id, (Math.random() - .5) * 46)) return;
    const s = ABILITY_SFX[ab.id];
    if (s) this.play(s);
  },
  // A swell while a spell is being cast, in the colour of its school.
  castStart(school, secs) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const d = Math.min(2.2, Math.max(0.5, secs || 1)), t = this.now(), o = this.sfxIn;
    switch (school) {
      case 'fire':
        this.noiseAt(t, d, 0.06, 400, 0.8, 'bandpass', o, 1400, d * 0.8);
        for (let i = 0; i < 6; i++) this.noiseAt(t + Math.random() * d, 0.02, 0.03, 3500, 1, 'highpass', o);
        break;
      case 'frost':
        for (let i = 0; i < 6; i++) this.fm(t + (i * d) / 6, 1800 + Math.random() * 2400, 0.4, 0.016, o, 2, 1);
        this.noiseAt(t, d, 0.025, 6000, 0.8, 'highpass', o, 0, d * 0.7);
        break;
      case 'holy': this.choirVoice(t, [523, 659, 784], d * 0.8, 0.35, o); break;
      case 'shadow':
        this.toneAt('sawtooth', 82, 98, t, d, 0.03, o, d * 0.7);
        this.noiseAt(t, d, 0.035, 600, 1, 'bandpass', o, 1600, d * 0.7);
        break;
      case 'arcane':
        this.toneAt('sine', 300, 1200, t, d, 0.045, o, d * 0.6);
        this.toneAt('triangle', 450, 1800, t, d, 0.018, o, d * 0.6);
        break;
      default:
        this.noiseAt(t, d, 0.04, 500, 0.7, 'bandpass', o, 2200, d * 0.6);
        this.toneAt('sine', 220, 440, t, d, 0.025, o, d * 0.6);
    }
  },

  // ------------------------------------------------------------ soundtrack
  setMood(mood) { this.mood = mood; },
  setMusic(on) {
    this.musicOn = on;
    if (this.musicBus) { // a dip under a fanfare still on its way back must not undo this
      const g = this.musicBus.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(on ? MUSIC_VOL * this.musicLevel : 0, t, 0.2);
      if (!on) { this.amb.gain.cancelScheduledValues(t); this.amb.gain.setValueAtTime(this.amb.gain.value, t); this.amb.gain.setTargetAtTime(1.2, t, 0.2); }
    }
    this.saveSettings();
  },
  setMusicLevel(v) {
    this.musicLevel = clamp(v, 0, 1);
    if (this.musicBus) {
      const g = this.musicBus.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(this.musicOn ? MUSIC_VOL * this.musicLevel : 0, t, 0.04);
    }
    this.saveSettings();
  },
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.out) this.out.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    this.saveSettings();
  },
  setSfx(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05);
    this.saveSettings();
  },
  updateMusic() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const now = c.currentTime;
    const G = typeof Game !== 'undefined' ? Game : null;
    const playing = !!(G && G.mode === 'play');
    if (playing && G.screen) this.mood = sceneMood(G.screen);
    let mood = playing ? this.mood : 'title';
    if (playing && G.units && G.units.some((u) => u.kind === 'mob' && u.alive && u.rank === 'boss' && u.state === 'chase')) mood = 'boss';
    this.fight = !!(playing && G.player && typeof inCombat === 'function' && inCombat(G.player));
    const place = playing ? this.mood : 'title';
    if (place !== this.ambName) this.startAmbience(place);
    if (this.enabled) this.updateAmbience(now);
    this.old = this.old.filter((o) => { if (now > o.t) { o.g.disconnect(); return false; } return true; });
    if (!this.musicOn) { if (this.session) this.endSession(); return; }
    if (this.wantMood !== mood) { this.wantMood = mood; this.wantT = now; }
    // the recording when it is ready; the synthesized band where there is none, or one is slow to come
    const st = this.noFiles ? 'missing' : MusicFiles.want(c, mood);
    const use = st === 'ready' ? 'file' : st === 'missing' || now - this.wantT > 8 ? 'synth' : null;
    const cur = this.session;
    if (use && !(cur && cur.name === mood && (cur.file || use === 'synth'))) {
      // switch only once the wanted theme has held for a moment (at once from its own stand-in)
      if (!cur || cur.name === mood || now - this.wantT > (mood === 'boss' ? 0.3 : 1)) {
        if (use === 'file') this.startFileSession(mood); else this.startSession(mood);
      }
    }
    const S = this.session;
    if (!S) return;
    if (S.file) {
      const on = this.fight && !!S.fg;
      if (on !== S.fightOn) { S.fightOn = on; S.fg.gain.setTargetAtTime(on ? 1 : 0, now, on ? 0.12 : 0.9); }
      if (st === 'ready' && mood !== 'boss' && playing) MusicFiles.want(c, 'boss', true); // ready for the next boss
      return;
    }
    if (S.t < now) S.t = now + 0.05; // after a pause, pick up from here
    while (S.t < now + 0.7) this.scheduleBar(S);
  },
  startSession(name) {
    const c = this.ctx, now = c.currentTime, T = TUNES[name] || TUNES.meadow, had = !!this.session;
    if (had) this.endSession();
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(TUNE_GAIN[name] || 1, now + (had ? 3 : 1.5));
    g.connect(this.musicBus);
    this.musicVerb(0.45);
    const seed = strHash(name);
    this.session = { name, T, g, t: now + (had ? 1 : 0.1), si: 0, bi: 0, cycle: 0, form: T.form.split(''),
      mel: { A: composeMelody(T, T.A, seed), B: T.B ? composeMelody(T, T.B, seed + 101) : null } };
  },
  // A recorded theme: the loop, and its fight drums looping in time beside it, silent until a fight.
  startFileSession(name) {
    const c = this.ctx, now = c.currentTime, R = MusicFiles.rec[name], had = !!this.session;
    if (had) this.endSession();
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(FILE_GAIN, now + (had ? 2.5 : 1.2));
    g.connect(this.musicBus);
    this.musicVerb(0.04); // the recording has its own hall
    const t0 = now + (had ? 0.5 : 0.05);
    const loop = (buf, len, out) => {
      const s = c.createBufferSource();
      s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = Math.min(len, buf.duration);
      s.connect(out); s.start(t0);
      return s;
    };
    const src = loop(R.main, R.loop, g);
    let fsrc = null, fg = null;
    if (R.fight) { fg = c.createGain(); fg.gain.value = 0; fg.connect(g); fsrc = loop(R.fight, R.fightLoop, fg); }
    this.session = { name, T: R.mode ? R : TUNES[name] || TUNES.meadow, g, file: true, src, fsrc, fg, fightOn: false };
    MusicFiles.touch(name);
  },
  // the hall reverb's share of the music: the synthesized band's, or a trace under a recording
  musicVerb(v) { if (this.mSend) this.mSend.gain.setTargetAtTime(v, this.ctx.currentTime, 0.8); },
  endSession() {
    const S = this.session, now = this.ctx.currentTime;
    if (!S) return;
    S.g.gain.cancelScheduledValues(now); S.g.gain.setValueAtTime(S.g.gain.value, now); S.g.gain.linearRampToValueAtTime(0, now + 2);
    if (S.file) for (const s of [S.src, S.fsrc]) if (s) try { s.stop(now + 2.1); } catch (e) { /* already stopped */ }
    this.old.push({ g: S.g, t: now + 6 });
    this.session = null;
  },
  scheduleBar(S) {
    const T = S.T, M = T.meter, beat = 60 / T.bpm, t0 = S.t, bar = M * beat, out = S.g;
    const sec = S.form[S.si] || 'A';
    const prog = sec === 'R' ? (T.R || [1, 1, 4, 4]) : sec === 'B' && T.B ? T.B : T.A;
    const bi = S.bi, root = prog[bi % prog.length] - 1;
    if (sec !== 'R') {
      const mel = sec === 'B' && S.mel.B ? S.mel.B : S.mel.A, L = T.lead;
      for (const n of mel) {
        if (n.beat < bi * M || n.beat >= (bi + 1) * M) continue;
        const at = t0 + (n.beat - bi * M) * beat + (Math.random() - 0.5) * 0.012;
        const v = (L.vel || 0.7) * (0.88 + Math.random() * 0.2);
        INST[L.inst](this, at, mtof(degMidi(T, n.deg, L.oct || 0)), n.dur * beat * 0.96, v, out);
        // the echo joins on repeats of the main tune
        if (T.echo && sec === 'A' && S.si > 0) INST[T.echo.inst](this, at, mtof(degMidi(T, n.deg, (L.oct || 0) + (T.echo.oct || 0))), n.dur * beat * 0.9, T.echo.vel || 0.3, out);
      }
    }
    if (T.pad) this.playPad(S, T.pad, t0, root, bar);
    if (T.acc) this.playAcc(S, T.acc, t0, root, beat);
    if (T.bass) this.playBass(S, T.bass, t0, root, beat);
    const rootHz = mtof(degMidi(T, root, -24));
    if (T.drums && sec !== 'R') this.playDrums(T.drums, t0, bar, 0.8, out, rootHz);
    if (this.fight && T.fight && T.fight !== T.drums) this.playDrums(T.fight, t0, bar, 0.75, out, rootHz);
    S.t += bar; S.bi++;
    if (S.bi >= prog.length) {
      S.bi = 0; S.si++;
      if (S.si >= S.form.length) {
        S.si = 0; S.cycle++;
        if (T.B) S.mel.B = composeMelody(T, T.B, strHash(S.name) + 101 + S.cycle * 7);
      }
    }
  },
  playPad(S, P, t0, root, bar) {
    const T = S.T, base = T.key + (P.oct || 0), fs = [];
    for (const x of [root, root + 2, root + 4]) {
      let m = degMidi(T, x, P.oct || 0);
      while (m < base - 4) m += 12;
      while (m >= base + 8) m -= 12;
      fs.push(mtof(m));
    }
    if (CHORD[P.inst]) CHORD[P.inst](this, t0, fs, bar * 0.98, P.vel || 0.4, S.g);
    else for (const f of fs) INST[P.inst](this, t0, f, bar * 0.98, P.vel || 0.4, S.g);
  },
  playAcc(S, A, t0, root, beat) {
    const T = S.T, M = T.meter, I = INST[A.inst], v = A.vel || 0.5, out = S.g;
    const tone = (k) => mtof(degMidi(T, root + [0, 2, 4, 7][k], A.oct || 0));
    switch (A.pattern) {
      case 'arp': {
        const step = M === 6 ? 1 : 0.5, seq = [0, 1, 2, 3, 2, 1];
        for (let i = 0; i * step < M; i++) I(this, t0 + i * step * beat, tone(seq[i % 6]), step * beat * 1.8, v * (i === 0 ? 1 : 0.75), out);
        break;
      }
      case 'strum': {
        const hits = M === 3 ? [0] : M === 6 ? [0, 3] : [0, 2];
        for (const h of hits) for (let k = 0; k < 4; k++) I(this, t0 + h * beat + k * 0.022, tone(k), beat * 1.6, v * (h === 0 ? 0.9 : 0.7), out);
        break;
      }
      case 'waltz':
        I(this, t0, tone(0) / 2, beat * 1.5, v, out);
        for (const h of [1, 2]) for (let k = 0; k < 3; k++) I(this, t0 + h * beat + k * 0.012, tone(k), beat * 0.9, v * 0.6, out);
        break;
      case 'ostinato': {
        const seq = [tone(0), tone(0) * 2, tone(2), tone(0) * 2], notes = [];
        for (let i = 0; i < M * 2; i++) notes.push({ dt: (i * beat) / 2, f: seq[i % 4], v: i % 2 ? 0.7 : 1 });
        if (A.inst === 'stacc') this.pulseVoice(t0, notes, beat * 0.42, v * 0.06, out, 'stacc');
        else for (const n of notes) I(this, t0 + n.dt, n.f, beat * 0.45, v * n.v, out);
        break;
      }
      case 'broken': {
        const seq = [0, 2, 3, 2];
        for (let i = 0; i < M; i++) I(this, t0 + i * beat, tone(seq[i % 4]), beat * 0.9, v * (i === 0 ? 1 : 0.75), out);
        break;
      }
      case 'toll': I(this, t0, tone(0), M * beat, v, out); break;
    }
  },
  playBass(S, B, t0, root, beat) {
    const T = S.T, M = T.meter, I = INST[B.inst], v = B.vel || 0.5, out = S.g;
    const r = mtof(degMidi(T, root, B.oct || 0)), f5 = mtof(degMidi(T, root + 4, B.oct || 0));
    switch (B.pattern) {
      case 'half':
        if (M === 4) { I(this, t0, r, beat * 1.9, v, out); I(this, t0 + 2 * beat, f5, beat * 1.9, v * 0.8, out); } else I(this, t0, r, M * beat * 0.95, v, out);
        break;
      case 'drone': if (S.bi % 2 === 0) I(this, t0, mtof(degMidi(T, 0, B.oct || 0)), 2 * M * beat, v, out); break;
      case 'pulse': {
        const notes = [];
        for (let i = 0; i < M * 2; i++) notes.push({ dt: (i * beat) / 2, f: r, v: i % 2 ? 0.6 : 1 });
        if (B.inst === 'bass') this.pulseVoice(t0, notes, beat * 0.42, v * 0.09, out, 'bass');
        else for (const n of notes) I(this, t0 + n.dt, n.f, beat * 0.42, v * n.v, out);
        break;
      }
      case 'dotted': I(this, t0, r, beat * 2.6, v, out); I(this, t0 + 3 * beat, f5, beat * 2.6, v * 0.8, out); break;
      default: I(this, t0, r, M * beat * 0.95, v, out);
    }
  },
  playDrums(name, t0, bar, vol, out, rootHz) {
    const P = DRUMS[name];
    if (!P) return;
    for (const k in P) {
      const D = DRUM[k], s = P[k], step = bar / s.length, hits = [];
      for (let i = 0; i < s.length; i++) if (s[i] !== '.') hits.push({ t: t0 + i * step, v: (s[i] === 'x' ? 1 : 0.55) * vol });
      if (!D || !hits.length) continue;
      for (const h of hits) {
        if (D.tone) { const [type, f0, f1, dur, lv] = D.tone, m = D.tuned ? rootHz || 73.4 : 1; this.toneAt(type, f0 * m, f1 * m, h.t, dur, h.v * lv, out); }
        if (D.fm) this.fm(h.t, D.fm[0], D.fm[1], h.v * D.fm[2], out, D.fm[3], D.fm[4]);
        if (D.fm2) this.fm(h.t, D.fm2[0], D.fm2[1], h.v * D.fm2[2], out, D.fm2[3], D.fm2[4]);
      }
      if (D.noise) this.noiseLane(hits, D.noise, out);
    }
  },
  // The noise part of every hit of one drum in a bar: one source and filter,
  // with an envelope per hit on a shared gain.
  noiseLane(hits, [dur, lv, freq, q, type], out) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, hits[0].t);
    hits.forEach((h, i) => {
      const end = Math.min(h.t + dur, i + 1 < hits.length ? hits[i + 1].t - 0.004 : Infinity);
      g.gain.setValueAtTime(0.0001, h.t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, h.v * lv), h.t + Math.min(0.004, (end - h.t) * 0.5));
      g.gain.exponentialRampToValueAtTime(0.0001, end);
    });
    s.connect(f); f.connect(g); g.connect(out);
    s.start(hits[0].t, Math.random() * 3); s.stop(hits[hits.length - 1].t + dur + 0.05);
  },
  // One voice for a run of short notes (a pulsing bass, a string ostinato): the
  // oscillators step through the pitches while the envelope pulses.
  pulseVoice(t0, notes, len, vel, out, kind) {
    const c = this.ctx, g = c.createGain(), fl = c.createBiquadFilter(), oscs = [];
    const bass = kind === 'bass', spec = bass ? [['triangle', 1, 0], ['sine', 0.8, 0]] : [['sawtooth', 1, -6], ['sawtooth', 1, 7]];
    fl.type = 'lowpass'; fl.Q.value = bass ? 0.7 : 0.6; fl.frequency.value = bass ? 700 : Math.min(notes[0].f * 5, 5000);
    for (const [type, lv, cents] of spec) {
      const o = c.createOscillator();
      o.type = type; if (cents) o.detune.value = cents;
      for (const n of notes) o.frequency.setValueAtTime(n.f, t0 + n.dt);
      let src = o;
      if (lv !== 1) { const og = c.createGain(); og.gain.value = lv; o.connect(og); src = og; }
      src.connect(fl); oscs.push(o);
    }
    g.gain.setValueAtTime(0, t0);
    for (const n of notes) {
      const a = t0 + n.dt;
      g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(vel * n.v, a + 0.012); g.gain.setValueAtTime(vel * n.v, a + len * 0.7); g.gain.linearRampToValueAtTime(0, a + len);
    }
    fl.connect(g); g.connect(out);
    const end = t0 + notes[notes.length - 1].dt + len + 0.05;
    for (const o of oscs) { o.start(t0); o.stop(end); }
  },

  // ------------------------------------------------------------ ambience
  startAmbience(name) {
    const c = this.ctx, now = c.currentTime;
    for (const b of this.beds) {
      b.g.gain.cancelScheduledValues(now); b.g.gain.setValueAtTime(b.g.gain.value, now); b.g.gain.linearRampToValueAtTime(0, now + 2);
      b.src.stop(now + 2.2); b.lfo.stop(now + 2.2);
    }
    this.beds = [];
    this.ambName = name;
    const A = AMB[name] || {};
    this.ambEv = A.ev || {}; this.ambNext = {};
    if (A.bed) this.beds.push(this.bed(A.bed));
  },
  updateAmbience(now) {
    for (const k in this.ambEv) {
      const mean = this.ambEv[k];
      if (this.ambNext[k] == null) this.ambNext[k] = now + mean * (0.3 + Math.random());
      else if (now >= this.ambNext[k]) { if (AMBIENT[k]) AMBIENT[k](this); this.ambNext[k] = now + mean * (0.5 + Math.random()); }
    }
  },
  // A continuous bed: looping noise through a filter, slowly moved by an LFO
  // (on the filter for wind, on the volume for waves and rumbles).
  bed(kind) {
    const c = this.ctx, now = c.currentTime;
    const B = {
      wind: ['bandpass', 450, 0.9, 0.11, 0.08, 'f', 300], breeze: ['bandpass', 1100, 0.5, 0.035, 0.12, 'f', 400],
      waves: ['lowpass', 650, 0.6, 0.12, 0.1, 'g', 0.1], rumble: ['lowpass', 130, 0.8, 0.2, 0.06, 'g', 0.08],
      drone: ['bandpass', 210, 2.5, 0.07, 0.05, 'f', 60], swamp: ['lowpass', 380, 0.7, 0.06, 0.07, 'f', 120],
      underwater: ['lowpass', 240, 1.2, 0.13, 0.09, 'g', 0.07],
    }[kind];
    const [type, freq, q, vol, rate, what, depth] = B;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    src.buffer = this.noiseBuf; src.loop = true;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(vol, now + 3);
    lfo.frequency.value = rate; lg.gain.value = depth;
    lfo.connect(lg); lg.connect(what === 'f' ? f.frequency : g.gain);
    src.connect(f); f.connect(g); g.connect(this.amb);
    src.start(now, Math.random() * 3); lfo.start(now);
    return { src, lfo, g };
  },
};
