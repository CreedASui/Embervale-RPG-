"""Every theme of the soundtrack: key, mode, tempo, form, chords, melodies and the band that plays them.
See engine.py for the notation. Section tags: I intro; A1, A2 ... plays of the A section; B1 ... of B.
A part's 'on' names the tags (or whole sections, 'A') it plays in."""
from engine import Theme, parse_mel

# ------------------------------------------------------------ grooves (one bar each)
ROCK = {'kick': 'x.....x.x.......', 'snare': '....x.......x...', 'tamb': 'o.x.o.x.o.x.o.x.'}
ROCK2 = {'kick': 'x.....x.x..x....', 'snare': '....x.......x..g', 'tamb': 'oxo.oxo.oxo.oxo.', 'tomlo': '..........g...g.'}
LIGHT4 = {'kick': 'x.......x.......', 'tamb': '..o...o...o...o.', 'tomlo': '......g.......g.'}
FILL4 = {'tommid': '........x.x.....', 'tomlo': '............x.x.', 'snare': '....x...........', 'tamb': 'o.x.o.x.........'}
EPIC = {'kick': 'x.......x.x.....', 'tomlo': 'x..x..x...x..x..', 'snare': '....x.......x...'}
EPIC2 = {'kick': 'x..x..x.x..x..x.', 'tomlo': 'x..x..x...x..x..', 'snare': '....x.......x..o', 'tomlo2': '..g...g...g...g.'}
EFILL = {'tomlo': 'x.x.x.x.x.x.xxxx', 'tommid': '........x.x.x.x.', 'snare': '............xxxx'}
MARCH = {'kick': 'x.......x.......', 'snare': 'x..gx.g.x..gx.gg', 'tomlo': '..........x.....'}
MAQSUM = {'kick': 'x.......x.......', 'congalo': 'x.......x.......', 'bongohi': '..x...x.....x...', 'rim': '.g..g.g..g..g.g.', 'tamb': 'o.o.o.o.o.o.o.o.'}
MAQSUM2 = {'kick': 'x.......x..x....', 'congalo': 'x.......x..x....', 'bongohi': '..x.x.x...x.x.x.', 'congahi': '.g.g...g.g...g..', 'tamb': 'oxoooxoooxoooxoo'}
DFILL = {'bongohi': 'x.x.x.x.xxxxxxxx', 'congalo': 'x.....x.....x...'}
JUNG = {'kick': 'x.......x.......', 'congalo': 'x..x......x..x..', 'congahi': '..x...x.x...x..x', 'bongohi': '.g..g.....g..g..', 'shaker': 'o.x.o.x.o.x.o.x.'}
JUNG2 = {'kick': 'x.....x.x.......', 'congalo': 'x..x..x...x..x..', 'congahi': '..x.x..x..x.x..x', 'bongohi': 'g.gg.g.gg.gg.g.g', 'shaker': 'oxoxoxoxoxoxoxox', 'snare': '....o.......o...'}
SWAMP = {'kick': 'x.......x.......', 'congalo': 'x.....o...x.....', 'bongolo': '....o.......o.o.', 'shaker': '..o...o...o...o.'}
TRIBAL = {'kick': 'x.......x.......', 'tomlo': 'x.......x.....o.', 'tomlo2': '....x..o....x...'}
HEART = {'kick': 'x..o............', 'tomlo2': '........o.......'}
# 6/8 (meter 3, twelve sixteenths) and 3/4
JIG = {'kick': 'x.....x.....', 'clap': '......x.....', 'tamb': 'o.x.x.o.x.x.', 'tomlo': '..g.g...g.g.'}
JIG2 = {'kick': 'x...x.x.....', 'clap': '......x.....', 'snare': '......o.....', 'tamb': 'oxxxxxoxxxxx', 'tomlo': 'x.g.g.x.g.g.'}
JFILL = {'tommid': 'x.x.x.......', 'tomlo': '......x.x.x.', 'clap': '............'}
WALTZ = {'kick': 'x...........', 'tamb': '....o...o...', 'tomlo': 'x.......g...'}
WALTZ2 = {'kick': 'x.......x...', 'tamb': 'o.x.o.x.o.x.', 'tomlo': 'x...g...g...', 'clap': '....x...x...'}
WFILL = {'tommid': '....x.x.....', 'tomlo': '........x.x.'}

A, B, I = ['A'], ['B'], ['I']
ALL = None


def T(name, key, mode, bpm, meter, form, chords, mel, parts, **kw):
    m = {k: parse_mel(v, meter, f'{name}.{k}') for k, v in mel.items()}
    lines = {k: {kk: parse_mel(vv, meter, f'{name}.{k}.{kk}') for kk, vv in v.items()} for k, v in kw.pop('lines', {}).items()}
    return Theme(name, key, mode, bpm, meter, form, chords, parts, mel=m, lines=lines, **kw)


THEMES = []

# ------------------------------------------------------------ title: the main theme, horns then the full orchestra
THEMES.append(T('title', 62, 'mixolydian', 84, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '6 4 1 5M', 'A': '1 7 4 1 6 4 5M 5M', 'B': '4 5 6 6 4 5 7 5M', 'F': '1'},
    {'A': "5,q. 1e 2q 3q | 4h 2q 7,q | 1q 4q 6q. 5e | 3h. rq | 6q. 5e 6q 1'q | 1'h 6q 4q | 5q. 6e #7q 2'q | 5h. rq",
     'B': "1'h 2'q 3'q | 2'h 1'q 7q | 6h. 1'q | 3'h 2'q 1'q | 1'q. 7e 6q 4q | 5q. 6e 7q 2'q | 4'h 2'q 7q | #7h 5h"},
    [dict(type='mel', inst='horns', on=['A1'], vel=96),
     dict(type='mel', inst='brass', on=['A2', 'A3'], vel=104),
     dict(type='mel', inst='trumpet', on=['A3'], oct=1, vel=70),
     dict(type='mel', inst='violins', on=B, oct=0, vel=100),
     dict(type='mel', inst='choir', on=B, oct=0, vel=88),
     dict(type='mel', inst='horns', on=['B1'], oct=-1, harm=-2, vel=70),
     dict(type='pad', inst='stringsSlow', range=(50, 69), vel=70, on=['I', 'A1']),
     dict(type='pad', inst='choir', range=(55, 72), vel=70, on=['A2', 'A3']),
     dict(type='arp', inst='harp', grid='0.1.2.3.4.3.2.1.', low=50, vel=80, on=['I', 'A1', 'B1']),
     dict(type='arp', inst='violas', grid='0101202101012021', low=57, vel=72, ring=1.0, on=['A2', 'A3']),
     dict(type='bass', inst='celli', grid='R..R..R.R..R..R.', low=38, vel=96, stacc=0.6, on=['A2', 'B1', 'A3']),
     dict(type='bass', inst='celliSlow', grid='R...............', low=38, vel=80, on=['I', 'A1']),
     dict(type='bass', inst='basses', grid='R.......R.......', low=26, vel=90, on=ALL),
     dict(type='perc', inst='timpani', grid={'I': 'x...............', 'A1': 'x.......x.......', '*': 'x..x..x.x.......'}, low=38, vel=100),
     dict(type='roll', inst='timpani', low=38, before=['A1', 'A2', 'A3']),
     dict(type='perc', inst='taiko', grid='x..x..x...x.....', low=36, vel=90, on=['A2', 'B1', 'A3']),
     dict(type='drums', groove={'A2': EPIC, 'B1': EPIC, 'A3': EPIC2}, fill=EFILL, crash=['A2', 'B1', 'A3'], vel=90)],
    gain=0))

# ------------------------------------------------------------ meadow: a folk dance with a beat
THEMES.append(T('meadow', 67, 'ionian', 116, 4, ['I', 'A1', 'A2', 'B1', 'B2', 'A3'],
    {'I': '1 4 1 5', 'A': '1 5 6 4 1 5 4/5 1', 'B': '4 1 5 6 4 1 2/5 5', 'F': '1 4 1 5'},
    {'A': "1e 2e 3q 5q 3e 2e | 2q. 3e 2q 7,q | 1q 3q 6q 5e 3e | 4q. 3e 1h | 1e 2e 3q 5q 1'q | 7q. 6e 5q 2q | 4e 3e 4e 6e 5q 2q | 1h. rq",
     'B': "6q 1'e 2'e 1'q 6q | 5e 6e 5e 3e 1q 3q | 2q 5q 7q. 6e | 6h 3'q 2'q | 1'e 2'e 1'q 6q 4q | 5e 6e 5e 3e 1q 2q | 2q 4q 5q 7,q | 2h 5,h"},
    [dict(type='mel', inst='recorder', on=['A1', 'A3'], vel=96),
     dict(type='mel', inst='whistle', on=['A3'], oct=1, vel=60),
     dict(type='mel', inst='fiddle', on=['A2', 'B1', 'B2'], vel=92),
     dict(type='mel', inst='recorder', on=['B2'], harm=-2, vel=70),
     dict(type='comp', inst='lute', grid='x..x..x.x..x..x.', range=(50, 66), vel=88, on=ALL),
     dict(type='comp', inst='mandolin', grid='..x...x...x...x.', range=(62, 76), vel=70, len=0.3, on=['A2', 'B1', 'B2', 'A3']),
     dict(type='bass', inst='bassesPizz', grid='R..R..F.R..R..A.', low=36, vel=100, on=['A1', 'A2', 'B1', 'B2', 'A3']),
     dict(type='bass', inst='bassesPizz', grid='R.......R.......', low=36, vel=90, on=I),
     dict(type='pad', inst='stringsSlow', range=(55, 72), vel=55, on=B),
     dict(type='pad', inst='accordion', range=(55, 69), vel=45, rhythm='x.......x.......', on=['A3']),
     dict(type='drums', groove={'I': LIGHT4, 'A1': ROCK, 'A2': ROCK, 'B1': ROCK2, 'B2': ROCK2, 'A3': ROCK2}, fill=FILL4, crash=['B1', 'A3'], vel=92)],
    fight=[dict(type='drums', groove={'*': {'tomlo': 'x..x..x...x..x..', 'snare': '....x.......x.xx', 'kick': 'x.....x.x.......'}}, fill={'tommid': '........x.x.x.x.'}, vel=95)]))

# ------------------------------------------------------------ forest: flute and harp over a soft hand-drum groove
THEMES.append(T('forest', 62, 'dorian', 96, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 4 1 4', 'A': '1 4 7 1 1 4 3 5', 'B': '3 7 4 1 3 7 4 4', 'F': '1 4 1 4'},
    {'A': "5q. 4e 3q 1q | 1q 4q 6h | 4q. 5e 4q 2q | 1h. rq | 5q. 4e 3q 5q | 6q 1'q 6q 4q | 5h 3q 4e 5e | 5h. rq",
     'B': "7q. 6e 5q 3q | 4h 2q 7,q | 1q 2q 4q 6q | 5h 3h | 3'q. 2'e 7q 5q | 4q 5q 7q 5q | 6q. 5e 4q 2q | 4h. rq"},
    [dict(type='mel', inst='flute', oct=1, on=['A1', 'A3'], vel=92),
     dict(type='mel', inst='oboe', oct=0, on=['A2'], vel=90),
     dict(type='mel', inst='violin', oct=1, on=B, vel=90),
     dict(type='mel', inst='flute', oct=1, harm=-2, on=['A3'], vel=60),
     dict(type='arp', inst='harp', grid='0.2.4.2.1.3.5.3.', low=50, vel=78, on=ALL),
     dict(type='arp', inst='pizz', grid='0...2...1...2...', low=50, vel=80, ring=0.6, on=['A2', 'B1', 'A3']),
     dict(type='pad', inst='stringsSlow', range=(50, 67), vel=55, on=['B1', 'A3']),
     dict(type='bass', inst='celliPizz', grid='R.....R...R.....', low=36, vel=95, on=ALL),
     dict(type='drums', groove={'I': {'shaker': '..o...o...o...o.'}, 'A1': SWAMP, '*': {'kick': 'x.....x.........', 'congalo': 'x..x......x.....', 'congahi': '..x...x.x...x...', 'shaker': 'o.x.o.x.o.x.o.x.'}}, fill={'congahi': '........x.x.x.x.'}, vel=85)],
    fight=[dict(type='drums', groove={'*': TRIBAL}, vel=100), dict(type='perc', inst='taiko', grid='x.......x..x....', low=36, vel=90)]))

# ------------------------------------------------------------ savanna: phrygian-dominant reed over a maqsum
THEMES.append(T('savanna', 64, 'phrygdom', 100, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 2 1 2', 'A': '1 1 2 1 1 7 2 1', 'B': '4 4 7 1 6 2 1 1', 'F': '1 2 1 2'},
    {'A': "1e 2e 3e 4e 3q 2e 1e | 5q. 4e 3e 2e 1q | 2q 4q 6q 4q | 3e 2e 1h. | 5e 6e 5e 4e 3q 5q | 4q. 2e 7,q 2q | 2e 3e 2e 1e 2q 4q | 1h. rq",
     'B': "4q 6q 1'q 6e 5e | 4h. rq | 4e 4e 2q 7,q 2q | 3h 1h | 6q. 5e 6q 1'q | 2'q. 1'e 6q 4q | 3q 2e 1e 3q 5q | 1w"},
    [dict(type='mel', inst='shenai', on=['A1', 'A3'], vel=92),
     dict(type='mel', inst='violin', on=['A2'], oct=1, vel=88),
     dict(type='mel', inst='shenai', on=['A2'], oct=0, vel=60),
     dict(type='mel', inst='strings', on=B, oct=1, vel=95),
     dict(type='mel', inst='shenai', on=B, oct=0, vel=70),
     dict(type='comp', inst='sitar', grid='x..x..x...x..x..', range=(52, 64), vel=80, spread=0.03, on=ALL),
     dict(type='arp', inst='dulcimer', grid='0102010201020102', low=52, vel=62, ring=1.2, on=['A2', 'B1', 'A3']),
     dict(type='drone', inst='celliSlow', low=40, iv=[0, 7], every=4, vel=70, on=ALL),
     dict(type='bass', inst='basses', grid='R..R..R.R..R.F..', low=28, stacc=0.7, vel=95, on=['A1', 'A2', 'B1', 'A3']),
     dict(type='drums', groove={'I': {'congalo': 'x.......x.......', 'rim': '..o...o.....o...'}, 'A1': MAQSUM, 'A2': MAQSUM, 'B1': MAQSUM2, 'A3': MAQSUM2}, fill=DFILL, vel=95),
     dict(type='perc', inst='taiko', grid='x.......x.......', low=36, vel=70, on=['B1', 'A3'])],
    fight=[dict(type='drums', groove={'*': {'tomlo': 'x..x..x.x..x..x.', 'congahi': '..x...x...x...x.', 'snare': '....x.......x...'}}, fill={'bongohi': 'xxxxxxxxxxxxxxxx'}, vel=96),
           dict(type='perc', inst='taiko', grid='x..x..x.x.......', low=36, vel=95)]))

# ------------------------------------------------------------ dunes: a slow caravan in A hijaz
THEMES.append(T('dunes', 69, 'harmonic', 90, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 1 1 5', 'A': '1 1 6 5 1 1 4 5', 'B': '6 6 4 5 6 4 5 5', 'F': '1 1 1 5'},
    {'A': "1q. 7,e 1q 3q | 5q 4e 3e 2e 1e 7,q | 6q. 5e 6q 1'q | 7q. 6e 5h | 3q. 2e 3q 5q | 5e 6e 5e 4e 3q 1q | 4q 6q 1'q 6q | 7q. 6e 7h",
     'B': "1'q. 6e 1'q 3'q | 3'e 2'e 1'e 7e 6q 5q | 4q. 5e 6q 4q | 5h 7,h | 6q 1'q 3'q 2'e 1'e | 1'q. 6e 4q 6q | 5q 7q 2'q 7q | 5w"},
    [dict(type='mel', inst='shakuhachi', oct=-1, on=['A1', 'A3'], vel=95),
     dict(type='mel', inst='oboe', oct=-1, on=['A2'], vel=90),
     dict(type='mel', inst='violinsSlow', oct=-1, on=B, vel=95),
     dict(type='mel', inst='shakuhachi', oct=-1, on=['B1'], harm=-2, vel=60),
     dict(type='comp', inst='lute', grid='x...x.x...x.x...', range=(45, 60), vel=85, on=ALL),
     dict(type='arp', inst='koto', grid='0.....2...1.....', low=57, vel=72, on=['A2', 'B1', 'A3']),
     dict(type='drone', inst='bassesSlow', low=33, iv=[0, 7], every=4, vel=70, on=ALL),
     dict(type='bass', inst='celliPizz', grid='R..R....R..R..F.', low=33, vel=95, on=['A1', 'A2', 'B1', 'A3']),
     dict(type='drums', groove={'I': {'congalo': 'x.......x.......'}, '*': {'congalo': 'x..x....x.......', 'bongohi': '......x.....x.x.', 'rim': '..g.......g.....', 'tamb': '....o.......o...', 'kick': 'x.......x.......'}}, fill={'bongohi': '........x.x.xxxx'}, vel=90)],
    fight=[dict(type='drums', groove={'*': {'tomlo': 'x..x..x...x.x...', 'congahi': '..x...x...x...x.', 'kick': 'x.......x.......'}}, vel=96),
           dict(type='perc', inst='taiko', grid='x.....x.x.......', low=36, vel=92)]))

# ------------------------------------------------------------ beach: a shanty in 6/8
THEMES.append(T('beach', 65, 'mixolydian', 168, 3, ['I', 'A1', 'A2', 'B1', 'A3', 'B2', 'A4', 'B3', 'A5'],
    {'I': '1 4 1 7', 'A': '1 4 1 7 1 4 7 1', 'B': '4 4 1 1 7 7 4/5 1', 'F': '1 4 1 7'},
    {'A': "1q 1e 3q 5e | 4q 6e 4q 1e | 3q 2e 1q 3e | 7,q. 2q. | 1q 1e 3q 5e | 6q 5e 4q 6e | 4q 2e 7,q. | 1h.",
     'B': "4q 6e 1'q 6e | 1'q 6e 4q. | 5q 3e 1q 3e | 5q 6e 5q 3e | 7q 5e 2q. | 4q 2e 7,q. | 4q 6e 5q 5e | 1h."},
    [dict(type='mel', inst='accordion', on=['A1', 'A3', 'A5'], vel=92),
     dict(type='mel', inst='fiddle', on=['A2', 'A4', 'B2', 'B3'], vel=92),
     dict(type='mel', inst='whistle', oct=1, on=['B1', 'A4', 'B3'], vel=70),
     dict(type='mel', inst='accordion', harm=-2, on=['B2', 'A4', 'A5'], vel=60),
     dict(type='comp', inst='guitar', grid='x...u.x...u.', range=(52, 67), vel=82, on=ALL),
     dict(type='bass', inst='acbass', grid='R.....F.....', low=33, vel=100, on=ALL),
     dict(type='drums', groove={'I': {'kick': 'x.....x.....', 'clap': '......x.....'}, 'A1': JIG, 'A2': JIG, 'B1': JIG2, 'A3': JIG, 'B2': JIG2, 'A4': JIG2, 'B3': JIG2, 'A5': JIG}, fill=JFILL, crash=['B1', 'A4'], vel=92)],
    fight=[dict(type='drums', groove={'*': {'tomlo': 'x.x.x.x.x.x.', 'snare': '......x.....', 'kick': 'x.....x.....'}}, vel=96)]))

# ------------------------------------------------------------ swamp: a lazy, swung bayou groove
THEMES.append(T('swamp', 60, 'aeolian', 84, 4, ['I', 'A1', 'B1', 'A2'],
    {'I': '1 6 1 5M', 'A': '1 6 7 1 1 6 4 5M', 'B': '6 7 3 1 6 7 4 5M', 'F': '1 6 1 5M'},
    {'A': "5q. 3e 1q 3q | 6h 1'q 6q | 7q 2'q 4q 2'q | 1'h. rq | 5e 6e 5e 4e 3q 1q | 3q. 1e 6,h | 4q 6q 1'q 6q | #7q. 6e 5h",
     'B': "1'q. 7e 6q 3q | 4q 2q 7,h | 3q 5q 7q 5q | 1h 5,h | 3'q. 2'e 1'q 6q | 2'q 7q 4q 2q | 1'q 6q 4q 3q | 2q #7,q 5,h"},
    [dict(type='mel', inst='clarinet', on=['A1', 'A2'], vel=95),
     dict(type='mel', inst='bassoon', oct=-1, on=['A2'], vel=70),
     dict(type='mel', inst='harmonica', on=['B1'], vel=88),
     dict(type='arp', inst='dulcimer', grid='0.2.1.2.0.2.1.2.', low=55, vel=65, on=ALL),
     dict(type='comp', inst='banjo', grid='..x...x...x...x.', range=(55, 67), vel=60, len=0.3, on=['B1', 'A2']),
     dict(type='pad', inst='stringsSlow', range=(48, 64), vel=45, on=B),
     dict(type='bass', inst='celliPizz', grid='R..r..R.F.....A.', low=36, vel=100, on=ALL),
     dict(type='drums', groove={'I': {'shaker': '..o...o...o...o.'}, '*': SWAMP}, fill={'congahi': '........x.x.x...'}, vel=88)],
    fight=[dict(type='drums', groove={'*': TRIBAL}, vel=100), dict(type='perc', inst='taiko', grid='x.....x.x.......', low=36, vel=85)],
    swing=0.33))

# ------------------------------------------------------------ volcanic: a war march in C minor
THEMES.append(T('volcanic', 60, 'harmonic', 128, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 1 6 5', 'A': '1 6 b7 1 1 6 4 5', 'B': '6 b7 1 1 6 b7 5 5', 'F': '1 1 6 5'},
    {'A': "1q 1e 1e 3q 5q | 6q. 5e 3q 1q | 2q. 4e b7,q 2q | 1h. rq | 5q 5e 6e 5q 3q | 1'q. b7e 6q 3q | 4q 6q 1'q 6q | 7,q 2q 5h",
     'B': "3'h 1'h | 2'h b7h | 1'q. 2'e 3'q 5'q | 3'h. rq | 3'q. 2'e 1'q 6q | 4q. 5e 6q b7q | 7q. 1'e 2'q 7q | 5h. rq"},
    [dict(type='mel', inst='brass', on=['A1', 'A2', 'A3'], vel=104),
     dict(type='mel', inst='horns', oct=-1, on=['A2', 'A3'], vel=80),
     dict(type='mel', inst='choir', on=B, vel=95),
     dict(type='mel', inst='violins', on=B, vel=90),
     dict(type='arp', inst='strings', grid='0011001100110011', low=48, vel=80, ring=0.9, on=ALL),
     dict(type='pad', inst='choir', range=(52, 67), vel=60, on=['A2', 'A3']),
     dict(type='bass', inst='celli', grid='R.RR.RR.R.RR.RR.', low=36, stacc=0.5, vel=96, on=ALL),
     dict(type='bass', inst='basses', grid='R.......R.......', low=24, vel=90, on=ALL),
     dict(type='perc', inst='taiko', grid={'I': 'x.......x.......', '*': 'x..x..x...x..x..'}, low=36, vel=100),
     dict(type='perc', inst='timpani', grid='x.......x.x.....', low=36, vel=95, on=['A2', 'B1', 'A3']),
     dict(type='hit', inst='brass', grid='x.....x.....x...', range=(48, 60), vel=80, on=['B1']),
     dict(type='drums', groove={'I': {'tomlo': 'x.......x.......'}, '*': EPIC2}, fill=EFILL, crash=['A1', 'B1', 'A3'], vel=92)],
    fight=[dict(type='drums', groove={'*': {'snare': '..x...x...x...xx', 'tomlo2': 'x.x.x.x.x.x.x.x.', 'crash': 'x...............'}}, vel=92)]))

# ------------------------------------------------------------ snow: a glittering waltz
THEMES.append(T('snow', 71, 'aeolian', 138, 3, ['I', 'A1', 'A2', 'B1', 'B2', 'A3', 'A4'],
    {'I': '1 6 1 6', 'A': '1 6 3 7 1 6 4 5M', 'B': '4 5 1 6 4 5M 1 1', 'F': '1 6 1 6'},
    {'A': "5h 4e 3e | 3h 1q | 3q 5q 7q | 4h 7,q | 5h 4e 3e | 3q 6q 1'q | 1'q. 7e 6q | 5h 2q",
     'B': "4q 6q 1'q | 2'h 1'e 7e | 1'h 5q | 6h 5e 4e | 4q 6q 1'q | 2'q 1'q #7q | 1'h. | rh."},
    [dict(type='mel', inst='celesta', on=['A1', 'A3'], vel=95),
     dict(type='mel', inst='flute', on=['A2', 'A4'], vel=88),
     dict(type='mel', inst='glock', oct=1, on=['A4'], vel=55),
     dict(type='mel', inst='violinsSlow', on=B, vel=92),
     dict(type='mel', inst='flute', on=['B2'], harm=-2, vel=60),
     dict(type='comp', inst='harp', grid='x...o...o...', range=(52, 67), vel=78, on=ALL),
     dict(type='pad', inst='choir', range=(54, 69), vel=55, on=['B1', 'B2', 'A4']),
     dict(type='pad', inst='stringsSlow', range=(50, 66), vel=55, on=['A2', 'A3', 'A4']),
     dict(type='bass', inst='celliPizz', grid='R...........', low=35, vel=95, on=ALL),
     dict(type='drums', groove={'I': {'triangle': 'x...........'}, '*': {'kick': 'x...........', 'triangle': 'x...o...o...', 'tamb': '....o...o...'}}, vel=80)],
    fight=[dict(type='drums', groove={'*': {'tomlo': 'x.....x.....', 'snare': '....x...x...', 'kick': 'x...........'}}, vel=95), dict(type='perc', inst='timpani', grid='x.....x.....', low=35, vel=90)]))

# ------------------------------------------------------------ graveyard: a crooked music-box waltz
THEMES.append(T('graveyard', 69, 'harmonic', 96, 3, ['I', 'A1', 'B1', 'A2', 'B2'],
    {'I': '1 1 4 5', 'A': '1 4 5 1 6 4 5 5', 'B': '4 1 6 5 4 1 5 1', 'F': '1 1 4 5'},
    {'A': "5h 3q | 4h 6q | 5q 7,q 2q | 1h. | 6h 1'q | 6q. 5e 4q | 7,h 2q | 5h.",
     'B': "1'h 6q | 5h 3q | 1'q 7q 6q | 5h. | 1'q 6q 4q | 3q 5q 1'q | 7q. 6e 7q | 1'h."},
    [dict(type='mel', inst='musicbox', on=['A1'], oct=0, vel=95),
     dict(type='mel', inst='celesta', on=['A2'], vel=90),
     dict(type='mel', inst='violinsSlow', oct=-1, on=['A2'], vel=70),
     dict(type='mel', inst='choir', oct=-1, on=B, vel=90),
     dict(type='pad', inst='organ', range=(50, 64), vel=55, on=ALL),
     dict(type='bass', inst='celliPizz', grid='R...F...F...', low=33, vel=95, on=ALL),
     dict(type='toll', inst='churchbell', every=4, notes=[-24], vel=70, on=ALL),
     dict(type='drums', groove={'*': {'kick': 'x...........', 'blocklo': '....o...o...'}}, vel=80, on=['A2', 'B2'])],
    fight=[dict(type='perc', inst='timpani', grid='x.....x.....', low=33, vel=100), dict(type='drums', groove={'*': {'tomlo': 'x...x...x...', 'snare': '........xx..'}}, vel=90)]))

# ------------------------------------------------------------ crypt: a chant under the stones
THEMES.append(T('crypt', 62, 'phrygian', 66, 4, ['I', 'A1', 'B1', 'A2'],
    {'I': '1 2 1 1', 'A': '1 2 1 7 1 6 2 1', 'B': '6 7 1 1 6 2 1 1', 'F': '1 2 1 1'},
    {'A': "1h 2q 3q | 2h. 1q | 3q. 2e 1h | 7,w | 5h 4q 3q | 6h 3h | 2h 4h | 1w",
     'B': "3h 4q 6q | 4h 3q 2q | 1h. 2q | 3w | 1'h 6h | 6h 4h | 3h 2q 1q | 1w"},
    [dict(type='mel', inst='choir', oct=-1, on=['A1', 'A2'], vel=95),
     dict(type='mel', inst='celliSlow', oct=-1, on=['A2'], vel=80),
     dict(type='mel', inst='oohs', oct=0, on=B, vel=90),
     dict(type='pad', inst='organ', range=(45, 60), vel=55, on=ALL),
     dict(type='pad', inst='stringsSlow', range=(50, 65), vel=50, on=['B1', 'A2']),
     dict(type='drone', inst='bassesSlow', low=26, iv=[0, 7], every=4, vel=80, on=ALL),
     dict(type='toll', inst='churchbell', every=2, notes=[-24], vel=60, on=ALL),
     dict(type='drums', groove={'*': HEART}, vel=90),
     dict(type='perc', inst='taiko', grid='x...............', low=36, vel=70, on=['B1', 'A2'])],
    fight=[dict(type='drums', groove={'*': TRIBAL}, vel=100), dict(type='perc', inst='timpani', grid='x..x..x.........', low=38, vel=90)]))

# ------------------------------------------------------------ cave: drips, a drone and a slow pulse
THEMES.append(T('cave', 69, 'aeolian', 84, 4, ['I', 'A1', 'B1', 'A2'],
    {'I': '1 1 6 6', 'A': '1 6 4 5 1 6 4 5M', 'B': '6 7 1 1 6 7 5M 5M', 'F': '1 1 6 5'},
    {'A': "5h. 3q | 1h 6,h | 4q. 3e 4q 6q | 5h. rq | 1'h 7q 5q | 6h 1'h | 1'q. 6e 4h | 5h. rq",
     'B': "6q 1'q 3'h | 2'h 7q 5q | 1'h. rq | 5h 3h | 6q. 5e 6q 1'q | 7h 2'h | #7h 2'h | 5w"},
    [dict(type='mel', inst='panflute', oct=0, on=['A1'], vel=88),
     dict(type='mel', inst='shakuhachi', oct=0, on=['A2'], vel=88),
     dict(type='mel', inst='violinsSlow', oct=0, on=B, vel=85),
     dict(type='arp', inst='kalimba', grid='0..2..4...2..3..', low=57, vel=80, ring=3.0, on=ALL),
     dict(type='arp', inst='harp', grid='4.......2.......', low=57, vel=60, on=['B1', 'A2']),
     dict(type='pad', inst='stringsSlow', range=(45, 62), vel=50, on=ALL),
     dict(type='drone', inst='bassesSlow', low=28, iv=[0], every=4, vel=80, on=ALL),
     dict(type='drums', groove={'I': HEART, '*': {'kick': 'x.....x.........', 'tomlo2': '........o.....g.', 'shaker': '..g...g...g...g.'}}, vel=85)],
    fight=[dict(type='drums', groove={'*': TRIBAL}, vel=100), dict(type='perc', inst='taiko', grid='x.......x..x....', low=36, vel=90)]))

# ------------------------------------------------------------ hold: a dwarven hall, horns and anvils
THEMES.append(T('hold', 63, 'dorian', 92, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 1 4 1', 'A': '1 4 7 1 1 4 3 5M', 'B': '3 7 4 1 3 7 4 5M', 'F': '1 4 1 4'},
    {'A': "1q. 1e 3q 5q | 4h 6q 1'q | 7q. 6e 4q 2q | 1h. rq | 5q. 4e 3q 1q | 6q 4q 6q 1'q | 3q. 5e 7q 5q | 5q #7q 2'h",
     'B': "3h 5q 7q | 7h 4h | 4q. 6e 1'h | 5h 3h | 3q. 5e 7h | 2'h 7h | 1'q 6q 4q 6q | #7h 5h"},
    [dict(type='mel', inst='horns', on=['A1', 'A3'], vel=100),
     dict(type='mel', inst='trombone', oct=-1, on=['A2', 'A3'], vel=85),
     dict(type='mel', inst='oohs', oct=0, on=B, vel=95),
     dict(type='mel', inst='celli', oct=-1, on=B, vel=80),
     dict(type='pad', inst='oohs', range=(48, 62), vel=60, on=['A2', 'A3']),
     dict(type='comp', inst='mandolin', grid='x.x.x.x.x.x.x.x.', range=(55, 67), vel=60, len=0.25, on=['A2', 'B1', 'A3']),
     dict(type='bass', inst='tuba', grid='R.......F.......', low=27, vel=100, on=ALL),
     dict(type='perc', inst='agogo', grid='x.......o.....o.', note=72, vel=70, on=['A1', 'A2', 'B1', 'A3']),
     dict(type='drums', groove={'I': {'kick': 'x.......x.......'}, '*': {'kick': 'x.....x.x.......', 'tomlo': '....x.......x...', 'triangle': '....x.......x...'}}, fill=FILL4, crash=['B1'], vel=90)],
    fight=[dict(type='drums', groove={'*': {'tomlo': 'x..x..x...x..x..', 'snare': '....x.......x...', 'kick': 'x.......x.......'}}, vel=98)]))

# ------------------------------------------------------------ temple: an ancient rite
THEMES.append(T('temple', 65, 'phrygian', 72, 4, ['I', 'A1', 'B1', 'A2'],
    {'I': '1 2 1 1', 'A': '1 2 1 7 1 6 2 1', 'B': '6 7 1 1 6 2 1 1', 'F': '1 2 1 1'},
    {'A': "5q. 3e 1h | 2h 4q 6q | 5h 3q 2q | 7,w | 1q 3q 5q 1'q | 1'h 6q 5q | 4h. 2q | 1w",
     'B': "6h 1'q 3'q | 2'h 7q 4q | 1'h 5h | 3w | 3'q. 2'e 1'q 6q | 6h 4h | 5q 3q 2q 3q | 1w"},
    [dict(type='mel', inst='shakuhachi', oct=0, on=['A1'], vel=92),
     dict(type='mel', inst='choir', oct=-1, on=['A2'], vel=95),
     dict(type='mel', inst='sitar', oct=0, on=B, vel=85),
     dict(type='mel', inst='choir', oct=-1, on=B, vel=80),
     dict(type='pad', inst='organ', range=(48, 62), vel=45, on=ALL),
     dict(type='drone', inst='bassesSlow', low=29, iv=[0, 7], every=4, vel=80, on=ALL),
     dict(type='toll', inst='tubular', every=4, notes=[0, 7], vel=60, on=ALL),
     dict(type='perc', inst='taiko', grid='x.......x.....x.', low=36, vel=85, on=['A1', 'B1', 'A2']),
     dict(type='drums', groove={'*': {'kick': 'x...............', 'china': 'x...............', 'tomlo2': '........o.......'}}, vel=60, on=['B1'])],
    fight=[dict(type='drums', groove={'*': TRIBAL}, vel=100), dict(type='perc', inst='taiko', grid='x..x..x...x.....', low=36, vel=95)]))

# ------------------------------------------------------------ citadel: brass, march and the Andalusian fall
THEMES.append(T('citadel', 62, 'harmonic', 112, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 b7 6 5', 'A': '1 b7 6 5 1 b7 6 5', 'B': '4 1 6 5 4 1 5 5', 'F': '1 b7 6 5'},
    {'A': "5q 5e 5e 1'q 5q | 4q. 3e 2q b7,q | 1q 3q 6q. 5e | 5h 7,h | 5q 5e 5e 1'q 3'q | 2'q. 1'e b7q 4q | 6q. 5e 4q 3q | 5h. rq",
     'B': "4h 6q 1'q | 3'h 2'q 1'q | 6q. 5e 6q 1'q | 7h 5h | 4h 6q 1'q | 3'q. 4'e 3'q 1'q | 7q 1'q 2'q 7q | 5w"},
    [dict(type='mel', inst='trumpet', on=['A1'], vel=96),
     dict(type='mel', inst='brass', on=['A2', 'A3'], vel=104),
     dict(type='mel', inst='horns', oct=-1, on=['A3'], vel=80),
     dict(type='mel', inst='violins', on=B, vel=95),
     dict(type='mel', inst='choir', on=B, vel=85),
     dict(type='arp', inst='strings', grid='0.0.1.0.2.0.1.0.', low=50, vel=80, ring=0.9, on=['A2', 'B1', 'A3']),
     dict(type='pad', inst='stringsSlow', range=(50, 66), vel=60, on=['I', 'A1']),
     dict(type='bass', inst='celli', grid='R..R..R.R...R...', low=38, stacc=0.6, vel=95, on=ALL),
     dict(type='bass', inst='basses', grid='R.......R.......', low=26, vel=90, on=ALL),
     dict(type='perc', inst='timpani', grid='x.......x.......', low=38, vel=95),
     dict(type='roll', inst='timpani', low=38, before=['A1']),
     dict(type='drums', groove={'I': {'snare': 'x..gx.g.x..gx.gg'}, '*': MARCH}, fill={'snare': 'x.x.x.x.xxxxxxxx'}, crash=['A2', 'B1', 'A3'], vel=88)],
    fight=[dict(type='drums', groove={'*': {'tomlo': 'x..x..x...x..x..', 'kick': 'x.......x.......', 'snare': '....x.......x.xx'}}, vel=96),
           dict(type='perc', inst='taiko', grid='x..x..x.........', low=36, vel=95)]))

# ------------------------------------------------------------ boss: everything, fast
THEMES.append(T('boss', 62, 'harmonic', 150, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 1 1 5', 'A': '1 1 6 5 1 1 b7 5', 'B': '6 b7 1 1 6 b7 5 5'},
    {'A': "1q. 1e 3q 1q | 5q. 4e 3q 2q | 1q. 6,e 1q 3q | 7,h. rq | 1q. 1e 5q 1'q | 3'q. 2'e 1'q 5q | 4q. 3e 2q b7,q | 7,q 2q 5h",
     'B': "3'h 1'h | 2'h b7h | 1'q. 2'e 3'q 5'q | 3'h. rq | 3'h 6h | 4'h 2'h | 2'q. 1'e 7q 5q | 7w"},
    [dict(type='mel', inst='brass', on=A, vel=110),
     dict(type='mel', inst='horns', oct=-1, on=['A2', 'A3'], vel=90),
     dict(type='mel', inst='choir', on=B, vel=100),
     dict(type='mel', inst='violins', on=B, vel=95),
     dict(type='arp', inst='strings', grid='0101010101010101', low=50, vel=85, ring=0.8, on=ALL),
     dict(type='pad', inst='choir', range=(50, 65), vel=70, on=['A2', 'A3']),
     dict(type='bass', inst='celli', grid='RRRRRRRRRRRRRRRR', low=38, stacc=0.5, vel=95, on=ALL),
     dict(type='bass', inst='basses', grid='R.......R.......', low=26, vel=95, on=ALL),
     dict(type='perc', inst='taiko', grid='x..x..x.x..x..x.', low=36, vel=105),
     dict(type='perc', inst='timpani', grid='x.......x.......', low=38, vel=100),
     dict(type='hit', inst='brass', grid='x..x..x.........', range=(46, 58), vel=90, on=['I']),
     dict(type='drums', groove={'I': {'tomlo': 'x..x..x.x..x..x.', 'snare': '....x.......x...'}, '*': {'kick': 'x..x..x.x..x..x.', 'snare': '....x.......x...', 'tomlo': '..x...x...x...x.', 'tomlo2': 'x...x...x...x...', 'ride': 'x.x.x.x.x.x.x.x.'}}, fill=EFILL, crash=['A1', 'A2', 'B1', 'A3'], vel=95)],
    gain=1.0))

# ------------------------------------------------------------ towns
THEMES.append(T('town_abbey', 65, 'ionian', 80, 3, ['I', 'A1', 'B1', 'A2', 'B2'],
    {'I': '1 4 1 5', 'A': '1 4 1 5 1 4 5 1', 'B': '6 4 1 5 6 2 5 1'},
    {'A': "3h 2q | 1h 4q | 3q 5q 3q | 2h. | 3h 4q | 6q. 5e 4q | 2h 7,q | 1h.",
     'B': "6h 5q | 4h 6q | 5h 3q | 2h. | 6q 1'q 6q | 4q. 6e 2q | 5q 2q 7,q | 1h."},
    [dict(type='mel', inst='recorder', oct=1, on=['A1'], vel=88),
     dict(type='mel', inst='oohs', oct=0, on=B, vel=90),
     dict(type='mel', inst='flute', oct=1, on=['A2'], vel=85),
     dict(type='mel', inst='recorder', oct=1, harm=-2, on=['A2'], vel=55),
     dict(type='pad', inst='organ', range=(50, 65), vel=55, on=ALL),
     dict(type='arp', inst='harp', grid='0.2.4.3.2.1.', low=53, vel=72, on=ALL),
     dict(type='bass', inst='celliSlow', grid='R...........', low=36, vel=85, on=ALL),
     dict(type='toll', inst='bells', every=8, notes=[12, 19], vel=55, on=['A1', 'A2'])]))

THEMES.append(T('town_village', 67, 'ionian', 168, 3, ['I', 'A1', 'A2', 'B1', 'A3', 'B2', 'A4'],
    {'I': '1 4 1 5', 'A': '1 1 4 5 1 1 4/5 1', 'B': '4 1 4 5 4 1 2/5 1'},
    {'A': "1e 2e 3e 5q 3e | 1'q 7e 5q 3e | 4q 6e 1'q 6e | 5q 2e 7,q 2e | 1e 2e 3e 5q 3e | 5q 3e 5q 1'e | 4q 3e 2q 7,e | 1q. 5,q.",
     'B': "6q 5e 6q 1'e | 1'q 7e 1'q 5e | 6q 5e 6q 1'e | 2'q. 7q. | 1'q 6e 4q 6e | 5q 3e 1q 3e | 2q 4e 5q 7,e | 1h."},
    [dict(type='mel', inst='fiddle', on=['A1', 'A3', 'B1'], vel=95),
     dict(type='mel', inst='whistle', oct=1, on=['A2', 'A4'], vel=80),
     dict(type='mel', inst='fiddle', harm=-2, on=['A4', 'B2'], vel=70),
     dict(type='mel', inst='recorder', oct=1, on=['B2'], vel=80),
     dict(type='comp', inst='lute', grid='x...u.x...u.', range=(50, 66), vel=88, on=ALL),
     dict(type='comp', inst='mandolin', grid='o.o.o.o.o.o.', range=(62, 74), vel=55, len=0.22, on=['A2', 'B1', 'A3', 'B2', 'A4']),
     dict(type='bass', inst='acbass', grid='R.....F.....', low=33, vel=100, on=ALL),
     dict(type='drums', groove={'I': {'kick': 'x.....x.....'}, 'A1': JIG, 'A2': JIG, 'B1': JIG2, 'A3': JIG, 'B2': JIG2, 'A4': JIG2}, fill=JFILL, crash=['B1', 'A4'], vel=92)]))

THEMES.append(T('town_tents', 64, 'phrygian', 96, 4, ['I', 'A1', 'B1', 'A2'],
    {'I': '1 2 1 7', 'A': '1 2 1 7 1 2 7 1', 'B': '6 7 1 1 6 7 2 2'},
    {'A': "1q. 3e 5q 3q | 2q. 4e 6q 4q | 5q 3q 1e 2e 3q | 7,h 2h | 1q. 3e 5q 1'q | 6q. 5e 4q 2q | 4q. 2e 7,q 2q | 1h. rq",
     'B': "3q 5q 1'h | 7q. 6e 4h | 5q. 4e 3q 5q | 1'h. rq | 3'q. 2'e 1'q 6q | 7q 6q 4q 2q | 2q 4q 6q 4q | 2h. rq"},
    [dict(type='mel', inst='horns', on=['A1', 'A2'], vel=100),
     dict(type='mel', inst='shenai', oct=0, on=['A2'], vel=65),
     dict(type='mel', inst='violins', oct=0, on=B, vel=92),
     dict(type='comp', inst='sitar', grid='x..x..x...x.....', range=(52, 64), vel=78, on=ALL),
     dict(type='drone', inst='celliSlow', low=40, iv=[0, 7], every=4, vel=75, on=ALL),
     dict(type='bass', inst='basses', grid='R..R..R.R.......', low=28, stacc=0.7, vel=95, on=ALL),
     dict(type='perc', inst='taiko', grid='x.....x.x.......', low=36, vel=90, on=ALL),
     dict(type='drums', groove={'I': {'tomlo': 'x.......x.......'}, '*': {'kick': 'x.....x.x.......', 'tomlo': 'x..x..x...x..x..', 'snare': '....x.......x...', 'tamb': 'o.o.o.o.o.o.o.o.'}}, fill=EFILL, crash=['B1'], vel=88)]))

THEMES.append(T('town_port', 69, 'dorian', 156, 3, ['I', 'A1', 'A2', 'B1', 'A3', 'B2', 'A4', 'B3', 'A5'],
    {'I': '1 1 7 7', 'A': '1 1 7 7 1 1 4/5 1', 'B': '3 7 4 1 3 7 5 5'},
    {'A': "1q 2e 3q 5e | 5q 4e 3q 1e | 7,q 2e 4q 2e | 4q 5e 4q 2e | 1q 2e 3q 5e | 1'q 7e 5q 3e | 4q 6e 5q 7e | 1h.",
     'B': "3q 5e 7q 5e | 7q 6e 4q 2e | 4q 6e 1'q 6e | 5q 3e 1q. | 3'q 2'e 7q 5e | 7q 4e 2q 7,e | 5q 7e 2'q 7e | 5h."},
    [dict(type='mel', inst='accordion', oct=-1, on=['A1', 'A3', 'B1', 'A5'], vel=95),
     dict(type='mel', inst='fiddle', oct=0, on=['A2', 'A4', 'B2', 'B3'], vel=92),
     dict(type='mel', inst='accordion', oct=-1, harm=-2, on=['A4', 'B2', 'B3'], vel=65),
     dict(type='comp', inst='guitar', grid='x...u.x...u.', range=(52, 66), vel=85, on=ALL),
     dict(type='bass', inst='acbass', grid='R.....F.....', low=33, vel=100, on=ALL),
     dict(type='drums', groove={'I': {'kick': 'x.....x.....', 'clap': '......x.....'}, 'A1': JIG, 'A2': JIG, 'B1': JIG2, 'A3': JIG, 'B2': JIG2, 'A4': JIG2, 'B3': JIG2, 'A5': JIG}, fill=JFILL, crash=['B1', 'A4'], vel=94)]))

THEMES.append(T('town_stilts', 62, 'dorian', 100, 4, ['I', 'A1', 'B1', 'A2'],
    {'I': '1 4 1 4', 'A': '1 4 1 4 1 4 5 1', 'B': '7 4 1 1 7 4 5 5'},
    {'A': "1e 3e 5e 3e 1q 5,q | 4e 6e 1'e 6e 4q 2q | 5q. 3e 1q 3q | 4h. rq | 1e 3e 5e 1'e 5q 3q | 6q. 4e 1q 4q | 5q 7q 2'q 7q | 1h. rq",
     'B': "7,q. 2e 4q 2q | 1q. 4e 6q 4q | 5e 6e 5e 3e 1q 3q | 1h 5,h | 4q. 2e 7,q 2q | 6q 4q 1q 4q | 5e 7e 2'e 7e 5q 2q | 5h. rq"},
    [dict(type='mel', inst='marimba', oct=1, on=['A1', 'A2'], vel=100),
     dict(type='mel', inst='panflute', oct=1, on=B, vel=88),
     dict(type='mel', inst='kalimba', oct=1, on=['A2'], vel=60),
     dict(type='arp', inst='kalimba', grid='0.2.1.2.0.2.1.2.', low=50, vel=60, on=['B1']),
     dict(type='bass', inst='acbass', grid='R..R..F.R.....A.', low=36, vel=100, on=ALL),
     dict(type='drums', groove={'I': {'congalo': 'x..x......x.....', 'shaker': 'o.x.o.x.o.x.o.x.'}, '*': JUNG}, fill={'congahi': '........x.x.x.x.'}, vel=90)]))

THEMES.append(T('town_forge', 62, 'mixolydian', 108, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 1 7 1', 'A': '1 7 4 1 1 7 4/5 1', 'B': '4 4 1 1 7 7 5M 5M'},
    {'A': "1q. 2e 3q 5q | 4q. 2e 7,h | 1q 4q 6q 4q | 3h 1h | 5q. 6e 5q 3q | 4q 2q 7,q 2q | 1q 6,q 5q 2q | 1h. rq",
     'B': "6q. 5e 4q 2q | 1h 4h | 3q. 4e 5q 1'q | 1'h. rq | 7q. 1'e 2'q 7q | 4h 2h | 5q #7q 2'q #7q | 5h. rq"},
    [dict(type='mel', inst='horns', on=['A1'], vel=100),
     dict(type='mel', inst='bagpipe', oct=0, on=['A2', 'A3'], vel=80),
     dict(type='mel', inst='brass', oct=0, on=B, vel=100),
     dict(type='mel', inst='horns', oct=-1, on=['A3'], vel=80),
     dict(type='comp', inst='mandolin', grid='x.x.x.x.x.x.x.x.', range=(57, 69), vel=65, len=0.25, on=ALL),
     dict(type='drone', inst='celliSlow', low=38, iv=[0, 7], every=4, vel=65, on=['A2', 'A3']),
     dict(type='bass', inst='tuba', grid='R.....F.R.......', low=26, vel=100, on=ALL),
     dict(type='perc', inst='agogo', grid='x...x...x...x.x.', note=74, vel=70, on=['A1', 'A2', 'B1', 'A3']),
     dict(type='drums', groove={'I': {'kick': 'x.....x.x.......', 'cowbell': 'x...x...x...x...'}, '*': {'kick': 'x.....x.x.......', 'snare': '....x.......x...', 'tomlo': '..........g.g...', 'cowbell': 'o.......o.......'}}, fill=FILL4, crash=['A2', 'B1', 'A3'], vel=94)]))

THEMES.append(T('town_lodge', 64, 'ionian', 144, 3, ['I', 'A1', 'B1', 'A2', 'B2', 'A3', 'B3'],
    {'I': '1 4 1 5', 'A': '1 4 6 5 1 4 5 1', 'B': '4 5 3 6 4 5 1 1'},
    {'A': "5h 3q | 4h 6q | 6q. 5e 3q | 5h. | 5q 1'q 7q | 6h 4q | 2q 5q 7,q | 1h.",
     'B': "1'h 6q | 7q. 6e 5q | 3h 5q | 6h. | 4q 6q 1'q | 2'q. 1'e 7q | 1'h 5q | 1'h."},
    [dict(type='mel', inst='fiddle', oct=1, on=['A1', 'B2', 'A3'], vel=92),
     dict(type='mel', inst='accordion', oct=1, on=['B1', 'A2', 'B3'], vel=88),
     dict(type='mel', inst='fiddle', oct=1, harm=-2, on=['A2'], vel=65),
     dict(type='comp', inst='guitar', grid='x...o...o...', range=(52, 66), vel=82, on=ALL),
     dict(type='bass', inst='acbass', grid='R.......F...', low=36, vel=95, on=ALL),
     dict(type='drums', groove={'*': {'kick': 'x...........', 'tamb': '....o...o...'}}, vel=78, on=['B1', 'A2', 'B2', 'A3', 'B3'])]))

THEMES.append(T('town_oasis', 62, 'phrygdom', 92, 4, ['I', 'A1', 'B1', 'A2'],
    {'I': '1 2 1 1', 'A': '1 2 1 1 4 2 1 1', 'B': '4 4 7 1 7 2 1 1'},
    {'A': "5q. 4e 3q 2e 1e | 2h 4q 6q | 3q. 2e 3q 5q | 1h. rq | 4q. 5e 6q 5q | 6q 4q 2q 4q | 3q 2e 1e 3q 5q | 1w",
     'B': "1'q. 6e 4q 6q | 6q 5q 4h | 7q. 6e 4q 2q | 3h 1h | 7q. 1'e 2'q 7q | 2'h 6h | 5q. 4e 3q 2q | 1w"},
    [dict(type='mel', inst='shakuhachi', oct=0, on=['A1'], vel=92),
     dict(type='mel', inst='oboe', oct=0, on=['A2'], vel=88),
     dict(type='mel', inst='violinsSlow', oct=1, on=B, vel=88),
     dict(type='arp', inst='koto', grid='0.1.2.1.0.1.2.1.', low=50, vel=70, on=ALL),
     dict(type='comp', inst='lute', grid='x..x..x...x.....', range=(50, 62), vel=78, on=['B1', 'A2']),
     dict(type='drone', inst='celliSlow', low=38, iv=[0, 7], every=4, vel=65, on=ALL),
     dict(type='drums', groove={'I': {'congalo': 'x.......x.......'}, '*': MAQSUM}, fill=DFILL, vel=80)]))

# ------------------------------------------------------------ Starfall Reach
THEMES.append(T('sky', 66, 'lydian', 120, 3, ['I', 'A1', 'A2', 'B1', 'B2', 'A3'],
    {'I': '1 2 1 2', 'A': '1 2 1 6 1 2 5 5', 'B': '6 2 1 5 6 2 5 1', 'F': '1 2 1 2'},
    {'A': "5h 3q | 4h 6q | 3q 5q 1'q | 6h. | 5h 1'q | 2'q. 1'e 6q | 5q 7q 2'q | 5h.",
     'B': "3'h 1'q | 2'h 6q | 1'q. 7e 5q | 7h. | 6q 1'q 3'q | 2'q. 3'e 2'q | 7h 5q | 1'h."},
    [dict(type='mel', inst='celesta', oct=0, on=['A1'], vel=95),
     dict(type='mel', inst='flute', oct=0, on=['A2', 'A3'], vel=90),
     dict(type='mel', inst='celesta', oct=1, on=['A3'], vel=60),
     dict(type='mel', inst='violinsSlow', oct=0, on=B, vel=92),
     dict(type='mel', inst='oohs', oct=-1, on=['B2'], vel=75),
     dict(type='arp', inst='harp', grid='0.2.4.5.4.2.', low=54, vel=78, on=ALL),
     dict(type='pad', inst='choir', range=(54, 68), vel=55, on=['A2', 'B1', 'B2', 'A3']),
     dict(type='bass', inst='celliPizz', grid='R...F...F...', low=35, vel=90, on=ALL),
     dict(type='drums', groove={'*': {'triangle': 'x...........', 'kick': 'x...........', 'tamb': '....o...o...'}}, vel=70, on=['B1', 'B2', 'A3'])],
    fight=[dict(type='drums', groove={'*': {'tomlo': 'x.....x.....', 'snare': '....x...x...', 'kick': 'x...........'}}, vel=95), dict(type='perc', inst='timpani', grid='x.....x.....', low=35, vel=90)]))

THEMES.append(T('astral', 59, 'harmonic', 116, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 1 6 5', 'A': '1 6 4 5 1 b7 6 5', 'B': '6 4 1 5 6 b7 5 5', 'F': '1 1 6 5'},
    {'A': "1q. 2e 3q 5q | 3h 1q 6,q | 4q. 3e 1q 6,q | 7,h. rq | 1q. 2e 3q 5q | b7q 2q 4q 2q | 3q. 4e 3q 1q | 5h 7,h",
     'B': "1'h 3'h | 1'h 6q 4q | 5q. 6e 1'q 3'q | 2'h. rq | 3'q. 2'e 1'q 6q | 2'q. 1'e b7q 4q | 7q 2'q 7q 5q | 5w"},
    [dict(type='mel', inst='horns', oct=1, on=['A1'], vel=100),
     dict(type='mel', inst='brass', oct=1, on=['A2', 'A3'], vel=105),
     dict(type='mel', inst='choir', oct=1, on=B, vel=98),
     dict(type='mel', inst='violins', oct=1, on=B, vel=90),
     dict(type='arp', inst='strings', grid='0.1.2.1.0.1.2.1.', low=52, vel=78, ring=0.9, on=ALL),
     dict(type='arp', inst='celesta', grid='4.2.5.2.4.2.5.2.', low=62, vel=55, on=['A1', 'B1']),
     dict(type='pad', inst='choir', range=(54, 69), vel=60, on=['A2', 'A3']),
     dict(type='bass', inst='celli', grid='R..R..R.R..R..R.', low=35, stacc=0.6, vel=95, on=ALL),
     dict(type='bass', inst='basses', grid='R.......R.......', low=23, vel=90, on=ALL),
     dict(type='perc', inst='taiko', grid='x..x..x...x.....', low=36, vel=95, on=['A2', 'B1', 'A3']),
     dict(type='perc', inst='timpani', grid='x.......x.......', low=35, vel=90),
     dict(type='drums', groove={'*': EPIC}, fill=EFILL, crash=['A2', 'B1', 'A3'], vel=88, on=['A2', 'B1', 'A3'])],
    fight=[dict(type='drums', groove={'*': {'snare': '..x...x...x...xx', 'tomlo2': 'x.x.x.x.x.x.x.x.', 'kick': 'x.......x.......'}}, vel=92)]))

THEMES.append(T('town_skyport', 69, 'lydian', 108, 3, ['I', 'A1', 'B1', 'A2', 'B2'],
    {'I': '1 2 1 5', 'A': '1 2 1 5 6 2 5 1', 'B': '6 2 1 6 6 2 5 5'},
    {'A': "1h 3q | 4h 2q | 5q 3q 1q | 5h. | 6h 1'q | 2'q. 1'e 6q | 7q 5q 2q | 1h.",
     'B': "3'h 1'q | 2'h 4q | 1'q 7q 5q | 6h. | 6q 1'q 3'q | 2'q. 4'e 2'q | 7h 5q | 5h."},
    [dict(type='mel', inst='flute', oct=0, on=['A1', 'A2'], vel=92),
     dict(type='mel', inst='glock', oct=1, on=['A2'], vel=55),
     dict(type='mel', inst='violins', oct=0, on=B, vel=90),
     dict(type='arp', inst='harp', grid='0.2.4.5.4.2.', low=57, vel=76, on=ALL),
     dict(type='pad', inst='stringsSlow', range=(54, 69), vel=50, on=B),
     dict(type='bass', inst='celliPizz', grid='R...F...F...', low=33, vel=92, on=ALL),
     dict(type='drums', groove={'*': {'kick': 'x...........', 'tamb': '....o...o...', 'triangle': 'x...........'}}, vel=72, on=['B1', 'A2', 'B2'])]))

# ------------------------------------------------------------ Thunderfern Basin
THEMES.append(T('jungle', 64, 'mixolydian', 108, 4, ['I', 'A1', 'A2', 'B1', 'A3'],
    {'I': '1 7 1 7', 'A': '1 7 1 4 1 7 4 1', 'B': '4 1 7 1 4 5 7 7', 'F': '1 7 1 4'},
    {'A': "1e 1e 3e 5e 3q 1q | 7,e 7,e 2e 4e 2q 7,q | 5q. 3e 1q 3q | 4q 6q 1'q 6q | 1e 1e 3e 5e 1'q 5q | 4q. 2e 7,q 2q | 6q 4q 1q 4q | 1h. rq",
     'B': "1'q. 6e 4q 6q | 5q. 3e 1q 5q | 4q 2q 7,q 2q | 3h 1h | 6e 4e 6e 1'e 6q 4q | 5q 7q 2'q 7q | 7,q. 2e 4q 2q | 7,h. rq"},
    [dict(type='mel', inst='marimba', oct=1, on=['A1', 'A3'], vel=105),
     dict(type='mel', inst='panflute', oct=1, on=['A2', 'B1'], vel=92),
     dict(type='mel', inst='kalimba', oct=1, on=['A3'], vel=65),
     dict(type='mel', inst='marimba', oct=0, harm=-2, on=['B1'], vel=70),
     dict(type='arp', inst='kalimba', grid='0.2.1.2.0.2.1.2.', low=52, vel=58, on=['A2']),
     dict(type='comp', inst='guitar', grid='..x...x...x...x.', range=(55, 67), vel=60, len=0.3, on=['A2', 'B1', 'A3']),
     dict(type='bass', inst='acbass', grid='R..R..F.R..R..A.', low=33, vel=100, on=ALL),
     dict(type='drums', groove={'I': {'congalo': 'x..x......x..x..', 'shaker': 'o.x.o.x.o.x.o.x.'}, 'A1': JUNG, 'A2': JUNG, 'B1': JUNG2, 'A3': JUNG2}, fill={'congahi': '........x.x.x.x.', 'congalo': '............x.x.'}, crash=['B1'], vel=95)],
    fight=[dict(type='drums', groove={'*': {'tomlo2': 'x..x..x.x..x..x.', 'tomlo': 'x..x..x.x..x..x.', 'congahi': 'x.xx.ox.x.xx.ox.'}}, vel=96)]))

THEMES.append(T('town_canopy', 67, 'mixolydian', 96, 4, ['I', 'A1', 'B1', 'A2'],
    {'I': '1 4 1 7', 'A': '1 4 1 7 1 4 5 1', 'B': '4 1 7 4 4 1 5 5'},
    {'A': "3q. 2e 1q 5,q | 4q 6q 1'h | 5q. 6e 5q 3q | 7h 4h | 3q. 2e 1q 3q | 6q. 5e 4q 6q | 5q 7q 2'q 7q | 1h. rq",
     'B': "1'q. 6e 4q 6q | 5h 3h | 7q. 1'e 2'q 7q | 1'h 6h | 1'q. 2'e 1'q 6q | 5q. 6e 5q 3q | 2q 5q 7q 5q | 5h. rq"},
    [dict(type='mel', inst='flute', oct=0, on=['A1', 'A2'], vel=92),
     dict(type='mel', inst='marimba', oct=1, on=B, vel=95),
     dict(type='mel', inst='flute', harm=-2, on=['A2'], vel=60),
     dict(type='arp', inst='marimba', grid='0.2.1.2.0.2.1.2.', low=50, vel=62, on=['A1', 'A2']),
     dict(type='bass', inst='acbass', grid='R.....F.R.......', low=36, vel=95, on=ALL),
     dict(type='drums', groove={'*': {'kick': 'x.......x.......', 'congalo': 'x.....o...x.....', 'congahi': '...o......o..o..', 'shaker': 'o.o.o.o.o.o.o.o.'}}, vel=82)]))

# ------------------------------------------------------------ Amberfall Wolds
THEMES.append(T('autumn', 62, 'dorian', 150, 3, ['I', 'A1', 'A2', 'B1', 'B2', 'A3', 'A4', 'B3'],
    {'I': '1 7 1 7', 'A': '1 7 4 1 1 7 4 5', 'B': '3 7 4 1 3 7 5 1', 'F': '1 7 4 1'},
    {'A': "1q 3q 5q | 4h 2q | 1q 6,q 4,q | 5,h. | 5q 3q 1q | 2q 4q 7q | 6q. 5e 4q | 5h.",
     'B': "3'h 7q | 2'h 7q | 1'q 6q 4q | 5h 3q | 7q 3'q 2'q | 2'q. 1'e 7q | 5h 7q | 1'h."},
    [dict(type='mel', inst='fiddle', oct=1, on=['A1', 'A3', 'B2'], vel=95),
     dict(type='mel', inst='recorder', oct=1, on=['A2', 'A4', 'B1'], vel=90),
     dict(type='mel', inst='fiddle', oct=1, harm=-2, on=['A4', 'B3'], vel=65),
     dict(type='mel', inst='accordion', oct=1, on=['B3'], vel=85),
     dict(type='comp', inst='mandolin', grid='x...o...o...', range=(55, 69), vel=80, on=ALL),
     dict(type='pad', inst='accordion', range=(55, 67), vel=40, rhythm='x...........', on=['A2', 'B1', 'A4']),
     dict(type='bass', inst='acbass', grid='R.......F...', low=33, vel=98, on=ALL),
     dict(type='drums', groove={'I': {'kick': 'x...........'}, 'A1': WALTZ, 'A2': WALTZ, 'B1': WALTZ2, 'B2': WALTZ2, 'A3': WALTZ, 'A4': WALTZ2, 'B3': WALTZ2}, fill=WFILL, crash=['B1', 'A4'], vel=88)],
    fight=[dict(type='drums', groove={'*': {'tomlo': 'x...x...x...', 'snare': '....x...x...', 'kick': 'x...........'}}, vel=96)]))

THEMES.append(T('town_lantern', 65, 'ionian', 120, 3, ['I', 'A1', 'B1', 'A2', 'B2'],
    {'I': '1 4 1 5', 'A': '1 4 5 1 1 4 2 5', 'B': '6 4 1 5 6 2 5 1'},
    {'A': "1q 3q 5q | 6h 4q | 5q. 4e 2q | 3h. | 5q 1'q 7q | 6q 4q 6q | 6q 4q 2q | 5h 7,q",
     'B': "6h 1'q | 1'q. 7e 6q | 5h 3q | 2h. | 3'q 2'q 1'q | 6q 4q 2q | 5q 7q 2'q | 1'h."},
    [dict(type='mel', inst='recorder', oct=1, on=['A1', 'A2'], vel=92),
     dict(type='mel', inst='violin', oct=1, on=B, vel=88),
     dict(type='mel', inst='recorder', oct=1, harm=-2, on=['A2'], vel=60),
     dict(type='comp', inst='lute', grid='x...o...o...', range=(52, 67), vel=82, on=ALL),
     dict(type='pad', inst='accordion', range=(55, 67), vel=40, on=['B1', 'A2', 'B2']),
     dict(type='bass', inst='acbass', grid='R.......F...', low=36, vel=95, on=ALL),
     dict(type='drums', groove={'*': {'kick': 'x...........', 'tamb': '....o...o...'}}, vel=75, on=['B1', 'A2', 'B2'])]))

# How hard each theme hits: its drums' level under the lead, in LU (the band dances in the
# dance themes, keeps time in the marches, and stays out of the way where it should be quiet).
BEAT = {'title': -4, 'meadow': -3, 'forest': -6, 'savanna': -3, 'dunes': -5, 'beach': -3, 'swamp': -5, 'volcanic': -3,
        'snow': -9, 'graveyard': -9, 'crypt': -7, 'cave': -7, 'hold': -4, 'temple': -7, 'citadel': -3, 'boss': -2,
        'town_village': -3, 'town_tents': -3, 'town_port': -3, 'town_stilts': -4, 'town_forge': -3, 'town_lodge': -8,
        'town_oasis': -6, 'sky': -9, 'astral': -4, 'town_skyport': -9, 'jungle': -3, 'town_canopy': -6, 'autumn': -4,
        'town_lantern': -8}
for _t in THEMES: _t.beat = BEAT.get(_t.name, -5)

BY_NAME = {t.name: t for t in THEMES}
