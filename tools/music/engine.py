"""The soundtrack's engine: written themes (tools/music/themes.py) become MIDI, the MIDI is played
by a sampled orchestra (MuseScore General, MIT/CC0, through FluidSynth) and the result is cut into a
seamless loop and encoded as Opus for the game (assets/music/<name>.js).

A theme is a set of sections (intro, A, B ...) played in a form. Each part (a melody, a lute strum, a
string ostinato, a drum groove ...) says which sections it plays in, so a theme builds and breathes
like a song. A fight layer (extra drums, a few bars long) loops in time over it while in combat.

Notation, by bar ('|' between bars, checked against the meter):
  melody tokens   5e  1'q.  7,h  #4s  b7e  rq   degree (1-7 of the mode), ' up / , down an octave,
                  # or b, then the length: w 4, h 2, q 1, e 1/2, s 1/4, t 1/3 (a triplet eighth);
                  '.' adds half. A '~' after a token ties it into the next (same pitch).
  chord tokens    1  4  5M  b7  6m  1s4  5M7  1/5 (two chords in the bar, half each)
  grids           one bar of steps, any length: drum 'x' hit, 'o' soft, 'g' ghost, '>' accent, '.' rest;
                  bass 'R' root 'F' fifth 'O' octave 'T' third 'A' approach to the next chord, lower case soft;
                  comp 'x' full strum, 'u' up-strum, 'o' soft; arp digits = chord tones counted up from the root.
"""
import math, os, random, subprocess, struct, json, base64, tempfile
import mido
import numpy as np

PPQ = 480
SR = 48000
SF = os.environ.get('EMBER_SF', '/usr/share/sounds/sf2/MuseScore_General_Full.sf2')

MODES = {
    'ionian': [0, 2, 4, 5, 7, 9, 11], 'dorian': [0, 2, 3, 5, 7, 9, 10], 'phrygian': [0, 1, 3, 5, 7, 8, 10],
    'lydian': [0, 2, 4, 6, 7, 9, 11], 'mixolydian': [0, 2, 4, 5, 7, 9, 10], 'aeolian': [0, 2, 3, 5, 7, 8, 10],
    'harmonic': [0, 2, 3, 5, 7, 8, 11], 'phrygdom': [0, 1, 4, 5, 7, 8, 10],
}

# name: (bank, program, volume, pan -64..63, reverb send, attack-ish lead time in beats is not modelled)
INST = {
    'recorder': (0, 74, 100, 8, 50), 'flute': (0, 73, 100, 10, 55), 'whistle': (0, 78, 92, 12, 45), 'piccolo': (0, 72, 85, 14, 50),
    'panflute': (0, 75, 100, 6, 60), 'ocarina': (0, 79, 100, 6, 55), 'fiddle': (0, 110, 100, -10, 45), 'violin': (0, 40, 100, -12, 55),
    'bagpipe': (0, 109, 88, 0, 45), 'shenai': (0, 111, 95, 0, 50), 'oboe': (0, 68, 100, 6, 55), 'clarinet': (0, 71, 100, -6, 55),
    'bassoon': (0, 70, 100, -8, 50), 'horns': (0, 60, 100, -14, 65), 'trumpet': (0, 56, 95, 10, 60), 'brass': (0, 61, 100, 0, 60),
    'trombone': (0, 57, 100, -8, 60), 'tuba': (0, 58, 100, 0, 45), 'choir': (0, 52, 100, 0, 80), 'oohs': (0, 53, 100, 0, 80),
    'celesta': (0, 8, 100, 16, 70), 'glock': (0, 9, 90, 18, 65), 'musicbox': (0, 10, 95, 16, 70), 'marimba': (0, 12, 105, -16, 45),
    'xylo': (0, 13, 90, 18, 45), 'kalimba': (0, 108, 105, -12, 50), 'dulcimer': (0, 15, 100, 22, 50), 'harp': (0, 46, 105, 24, 65),
    'lute': (0, 24, 105, -22, 40), 'mandolin': (16, 25, 100, 20, 40), 'harpsichord': (0, 6, 90, 18, 45), 'accordion': (0, 21, 95, 14, 40),
    'organ': (0, 19, 90, 0, 75), 'reedorgan': (0, 20, 90, 0, 60), 'strings': (0, 48, 100, -4, 65), 'stringsSlow': (0, 49, 100, 0, 70),
    'trem': (0, 44, 95, 0, 65), 'pizz': (0, 45, 105, 10, 55), 'violins': (20, 48, 100, -22, 60), 'violinsSlow': (20, 49, 100, -22, 65),
    'violas': (30, 48, 95, 8, 60), 'celli': (40, 48, 105, 18, 55), 'celliSlow': (40, 49, 100, 18, 60), 'celliPizz': (40, 45, 105, 18, 50),
    'basses': (50, 48, 105, 10, 50), 'bassesSlow': (50, 49, 100, 10, 55), 'bassesPizz': (50, 45, 105, 10, 45), 'contrabass': (0, 43, 100, 8, 45),
    'timpani': (0, 47, 105, 0, 55), 'taiko': (0, 116, 110, 0, 45), 'bells': (0, 14, 85, 12, 70), 'churchbell': (8, 14, 80, 0, 80),
    'sitar': (0, 104, 95, -14, 45), 'koto': (0, 107, 95, 16, 50), 'banjo': (0, 105, 90, 14, 35), 'guitar': (0, 25, 95, -20, 40),
    'shakuhachi': (0, 77, 100, 0, 60), 'acbass': (0, 32, 100, 0, 30), 'vibes': (0, 11, 90, 14, 60), 'melotom': (0, 117, 100, 0, 40),
    'woodblock': (0, 115, 90, 10, 30), 'agogo': (0, 113, 85, -10, 35), 'tubular': (0, 14, 85, 12, 70), 'brass2': (8, 61, 100, 0, 60),
    'slowviolin': (8, 40, 100, -12, 60), 'orchhit': (0, 55, 90, 0, 60), 'steeldrum': (0, 114, 90, 0, 45), 'castanets': (8, 115, 90, 12, 30),
    'bassdrum': (8, 116, 110, 0, 50), 'harmonica': (0, 22, 90, 0, 40), 'piano': (0, 0, 90, 0, 50),
}

DRUM_VEL = {'x': 108, 'o': 72, 'g': 44, '>': 127, 'X': 120}
# GM drum names for readable grooves
DK = {'kick': 36, 'kick2': 35, 'snare': 38, 'snare2': 40, 'rim': 37, 'clap': 39, 'tomlo': 41, 'tomlo2': 43, 'tommid': 45, 'tommid2': 47,
      'tomhi': 48, 'tomhi2': 50, 'hat': 42, 'hatp': 44, 'hato': 46, 'crash': 49, 'crash2': 57, 'ride': 51, 'bell': 53, 'china': 52,
      'splash': 55, 'tamb': 54, 'cowbell': 56, 'bongohi': 60, 'bongolo': 61, 'congamute': 62, 'congahi': 63, 'congalo': 64,
      'timbhi': 65, 'timblo': 66, 'agogohi': 67, 'agogolo': 68, 'cabasa': 69, 'maracas': 70, 'claves': 75, 'blockhi': 76,
      'blocklo': 77, 'triangle': 81, 'tri': 81, 'trimute': 80, 'shaker': 82, 'jingle': 83, 'chimes': 84, 'castanet': 85,
      'surdo': 86, 'surdo2': 87}

DUR = {'w': 4, 'h': 2, 'q': 1, 'e': 0.5, 's': 0.25, 't': 1 / 3}


def parse_mel(text, meter, label=''):
    """[(beat, dur, degree, octave, accidental)] or None degree for rests; bars checked."""
    out, t = [], 0.0
    bars = [b for b in text.split('|')]
    for bi, bar in enumerate(bars):
        start = t
        for tok in bar.split():
            tie = tok.endswith('~')
            if tie: tok = tok[:-1]
            dots = 0
            while tok.endswith('.'): dots += 1; tok = tok[:-1]
            ln = tok[-1]
            if ln not in DUR: raise ValueError(f'{label}: bad length in {tok!r}')
            d = DUR[ln] * (1.5 if dots == 1 else 1.75 if dots == 2 else 1)
            body = tok[:-1]
            if body == 'r':
                out.append([t, d, None, 0, 0, False])
            else:
                acc = 0
                while body and body[0] in '#b': acc += 1 if body[0] == '#' else -1; body = body[1:]
                deg = int(body[0]); octv = body.count("'") - body.count(',')
                out.append([t, d, deg, octv, acc, tie])
            t += d
        if abs((t - start) - meter) > 1e-6 and bar.strip():
            raise ValueError(f'{label}: bar {bi + 1} has {t - start:g} beats, not {meter}: {bar.strip()!r}')
    # merge ties
    merged = []
    for n in out:
        if merged and merged[-1][5] and n[2] == merged[-1][2] and n[3] == merged[-1][3]:
            merged[-1][1] += n[1]; merged[-1][5] = n[5]
        else: merged.append(n)
    return merged, t


def parse_chord(tok):
    """'5M7' -> (accidental, degree, quality, seventh)"""
    acc = 0
    while tok[0] in '#b': acc += 1 if tok[0] == '#' else -1; tok = tok[1:]
    deg = int(tok[0]); rest = tok[1:]
    sev = rest.endswith('7')
    if sev: rest = rest[:-1]
    return acc, deg, rest, sev


class Theme:
    def __init__(self, name, key, mode, bpm, meter, form, chords, parts, mel=None, lines=None, fight=None,
                 swing=0.0, kit=0, fight_bars=4, gain=0.0, tail=4.0, beat=-5.0, fight_lu=-4.0):
        self.name, self.key, self.mode, self.bpm, self.meter = name, key, mode, bpm, meter
        self.form, self.chords, self.parts = form, chords, parts
        self.mel, self.lines, self.fight = mel or {}, lines or {}, fight
        self.swing, self.kit, self.fight_bars, self.gain, self.tail = swing, kit, fight_bars, gain, tail
        self.beat, self.fight_lu = beat, fight_lu  # the drums' level under the lead, and the fight layer's
        self.scale = MODES[mode]

    # ------------------------------------------------------------ pitch
    def deg_midi(self, deg, octv=0, acc=0, base=None):
        d = deg - 1
        o, i = divmod(d, 7)
        return (self.key if base is None else base) + 12 * (octv + o) + self.scale[i] + acc

    def chord_pcs(self, tok):
        acc, deg, q, sev = parse_chord(tok)
        root = self.deg_midi(deg, 0, acc) - self.key
        if q == '' and acc == 0:
            third = self.deg_midi(deg + 2) - self.key - root
            fifth = self.deg_midi(deg + 4) - self.key - root
            seventh = self.deg_midi(deg + 6) - self.key - root
        else:
            third = {'M': 4, 'm': 3, 'd': 3, 's4': 5, 's2': 2, '5': 7, '': 4}[q]
            fifth = 6 if q == 'd' else 7
            seventh = 10 if q != 'M' or not sev else 10
            if q == '' and acc != 0: third = 4
        iv = [0, third % 12 if third % 12 else 12, fifth % 12]
        if sev: iv.append(seventh % 12)
        return (self.key + root) % 12, iv

    # ------------------------------------------------------------ build
    def bar_list(self):
        """[(section tag, section key, bar index in section, chord tokens)] for the whole loop."""
        bars = []
        for tag in self.form:
            key = tag.rstrip('0123456789')
            prog = self.chords[key].split('|') if '|' in self.chords[key] else self.chords[key].split()
            for i, c in enumerate(prog):
                bars.append((tag, key, i, len(prog), c.strip()))
        return bars


class Song:
    """MIDI events by channel."""
    def __init__(self, theme):
        self.T = theme
        self.ev = []  # (tick, order, channel, msg)
        self.chan = {}
        self.roles = {}  # instrument -> the most important role it plays (see ROLE_LEVEL)
        self.rng = random.Random(sum(map(ord, theme.name)))

    def ch(self, inst):
        if inst == 'drums': return 9
        if inst not in self.chan:
            free = [c for c in range(16) if c != 9 and c not in self.chan.values()]
            if not free: raise ValueError(f'{self.T.name}: too many instruments')
            c = free[0]; self.chan[inst] = c
            bank, prog, vol, pan, rev = INST[inst]
            self.ev += [(0, 0, c, mido.Message('control_change', channel=c, control=0, value=bank)),
                        (0, 1, c, mido.Message('program_change', channel=c, program=prog)),
                        (0, 2, c, mido.Message('control_change', channel=c, control=7, value=vol)),
                        (0, 2, c, mido.Message('control_change', channel=c, control=10, value=max(0, min(127, 64 + pan)))),
                        (0, 2, c, mido.Message('control_change', channel=c, control=91, value=rev)),
                        (0, 2, c, mido.Message('control_change', channel=c, control=93, value=8))]
        return self.chan[inst]

    def note(self, inst, beat, dur, midi, vel, human=True):
        c = self.ch(inst)
        if midi is None: return
        while midi < 12: midi += 12
        while midi > 115: midi -= 12
        jit = self.rng.uniform(-0.012, 0.012) if human and inst != 'drums' else (self.rng.uniform(-0.004, 0.004) if human else 0)
        b = beat + jit
        sw = self.T.swing
        if sw:
            frac = (beat % 1)
            if abs(frac - 0.5) < 1e-6: b += sw * 0.5
            elif abs(frac - 0.75) < 1e-6 or abs(frac - 0.25) < 1e-6: b += sw * 0.25
        t0 = max(0, int(round(b * PPQ)))
        t1 = max(t0 + 10, int(round((b + dur) * PPQ)))
        v = int(max(1, min(127, vel + (self.rng.randint(-6, 6) if human else 0))))
        self.ev.append((t0, 5, c, mido.Message('note_on', channel=c, note=int(midi), velocity=v)))
        self.ev.append((t1, 3, c, mido.Message('note_off', channel=c, note=int(midi), velocity=0)))

    def cc(self, inst, beat, control, value):
        c = self.ch(inst)
        self.ev.append((int(round(beat * PPQ)), 4, c, mido.Message('control_change', channel=c, control=control, value=int(value))))

    def role(self, inst, r):
        cur = self.roles.get(inst)
        if cur is None or ROLES.index(r) < ROLES.index(cur): self.roles[inst] = r

    def save(self, path, end_beat, only=None):
        """The MIDI file; only: just this instrument's channel (a stem)."""
        mf = mido.MidiFile(ticks_per_beat=PPQ)
        tr = mido.MidiTrack(); mf.tracks.append(tr)
        tr.append(mido.MetaMessage('set_tempo', tempo=int(60e6 / self.T.bpm), time=0))
        if self.T.kit: tr.append(mido.Message('program_change', channel=9, program=self.T.kit, time=0))
        ev = sorted(self.ev, key=lambda e: (e[0], e[1]))
        if only is not None:
            c = 9 if only == 'drums' else self.chan[only]
            ev = [e for e in ev if e[2] == c]
            if only != 'drums' and self.T.kit: tr.pop()
        last = 0
        for t, _, _, m in ev:
            tr.append(m.copy(time=t - last)); last = t
        endt = int(round(end_beat * PPQ))
        tr.append(mido.Message('control_change', channel=15, control=110, value=0, time=max(0, endt - last)))
        mf.save(path)


# ------------------------------------------------------------ voicing helpers
def chord_notes(T, tok, lo, hi):
    root, iv = T.chord_pcs(tok)
    pcs = [(root + i) % 12 for i in iv]
    return [m for m in range(lo, hi + 1) if m % 12 in pcs]


def voice_lead(prev, cands_pc, lo, hi, n=4):
    """n notes from the chord's pitch classes between lo and hi, nearest the previous voicing."""
    best, bestc = None, 1e9
    pool = [m for m in range(lo, hi + 1) if m % 12 in cands_pc]
    import itertools
    for combo in itertools.combinations(pool, n):
        if set(m % 12 for m in combo) != set(cands_pc) and len(cands_pc) <= n: continue
        if combo[-1] - combo[0] > 19: continue
        c = sum(min(abs(a - b) for b in prev) for a in combo) if prev else abs(sum(combo) / n - (lo + hi) / 2) * n
        if c < bestc: best, bestc = combo, c
    return list(best) if best else [pool[0]]


def chord_at(bar, pos, meter):
    toks = bar[4].split('/')
    return toks[min(len(toks) - 1, int(pos / (meter / len(toks))))]


# ------------------------------------------------------------ parts
def render_part(S, P, bars, start_bar=0):
    T, M = S.T, S.T.meter
    kind = P['type']
    on = P.get('on')
    prev_voicing = None
    dyn = P.get('dyn', {})
    for bi, bar in enumerate(bars):
        tag, key, i, n, _ = bar
        if on is not None and tag not in on and key not in on: continue
        if P.get('skip') and tag in P['skip']: continue
        b0 = (start_bar + bi) * M
        vs = dyn.get(tag, dyn.get(key, 1.0))
        inst = P.get('inst', 'drums')
        S.role(inst, part_role(P))
        V = P.get('vel', 90) * vs
        last = i == n - 1
        if kind in ('mel', 'line'):
            src = (T.mel if kind == 'mel' else T.lines[P['line']])
            mk = P.get('map', {}).get(tag, P.get('map', {}).get(key, key))
            if mk not in src: continue
            notes, length = src[mk]
            nb = int(round(length / M))
            sub = i % nb if nb else 0
            for (t, d, deg, octv, acc, _) in notes:
                if not (sub * M - 1e-6 <= t < (sub + 1) * M - 1e-6): continue
                if deg is None: continue
                o = octv + P.get('oct', 0) + P.get('octs', {}).get(tag, 0)
                m = T.deg_midi(deg, o, acc)
                if P.get('harm'):
                    hd = P['harm']
                    m = T.deg_midi(deg + hd, o, acc if hd == 0 else 0)
                accent = 1.0 + (0.08 if (t % 1) < 1e-6 else 0) + (0.07 if (t % M) < 1e-6 else 0)
                S.note(inst, b0 + t - sub * M, d * P.get('legato', 0.95), m, V * accent)
                if P.get('double'): S.note(inst, b0 + t - sub * M, d * P.get('legato', 0.95), m + P['double'], V * 0.7)
        elif kind == 'pad':
            lo, hi = P.get('range', (52, 72))
            toks = bar[4].split('/')
            seg = M / len(toks)
            for k, tok in enumerate(toks):
                root, iv = T.chord_pcs(tok)
                pcs = [(root + x) % 12 for x in iv]
                v = voice_lead(prev_voicing, pcs, lo, hi, P.get('n', 4 if len(pcs) >= 3 else 3))
                prev_voicing = v
                rh = P.get('rhythm')
                if rh:
                    step = M / len(rh)
                    hits = [j for j, ch in enumerate(rh) if ch != '.']
                    for j in hits:
                        if not (k * seg <= j * step < (k + 1) * seg): continue
                        nxt = next((h for h in hits if h > j), len(rh))
                        for m in v: S.note(inst, b0 + j * step, (nxt - j) * step * P.get('legato', 0.9), m, V * (1 if rh[j] in 'xX>' else 0.7))
                else:
                    for m in v: S.note(inst, b0 + k * seg, seg * 1.0, m, V)
            if P.get('bass'):
                root, _ = T.chord_pcs(toks[0])
                bl, bh = P['bass']
                m = next(x for x in range(bl, bh + 1) if x % 12 == root)
                S.note(inst, b0, M, m, V)
        elif kind == 'comp':
            pat = P['grid'] if isinstance(P['grid'], str) else P['grid'].get(tag, P['grid'].get(key, P['grid'].get('*')))
            if not pat: continue
            lo, hi = P.get('range', (52, 67))
            step = M / len(pat)
            for j, ch in enumerate(pat):
                if ch == '.': continue
                pos = j * step
                tok = chord_at(bar, pos, M)
                root, iv = T.chord_pcs(tok)
                pcs = [(root + x) % 12 for x in iv[:3]]
                notes = [m for m in range(lo, hi + 1) if m % 12 in pcs][:6]
                if ch == 'u': notes = list(reversed(notes[-4:]))
                spread = P.get('spread', 0.02)
                v = V * {'x': 1, 'X': 1.15, '>': 1.15, 'u': 0.7, 'o': 0.6}.get(ch, 0.8)
                ln = P.get('len', step * 1.8)
                for k, m in enumerate(notes):
                    S.note(inst, b0 + pos + k * spread, ln, m, v * (0.9 + 0.1 * (k == 0)))
        elif kind == 'arp':
            pat = P['grid'] if isinstance(P['grid'], str) else P['grid'].get(tag, P['grid'].get(key, P['grid'].get('*')))
            if not pat: continue
            lo = P.get('low', 48)
            step = M / len(pat)
            for j, ch in enumerate(pat):
                if ch == '.' or ch == '-': continue
                pos = j * step
                tok = chord_at(bar, pos, M)
                root, iv = T.chord_pcs(tok)
                tones = []
                base = lo + ((root - lo) % 12)
                for octv in range(4):
                    for x in iv[:3] if not P.get('seventh') else iv: tones.append(base + 12 * octv + x)
                tones = sorted(set(tones))
                idx = int(ch, 36) if ch.isalnum() else 0
                m = tones[min(idx, len(tones) - 1)]
                ln = step * P.get('ring', 2.0)
                k = j + 1
                while P.get('hold') and k < len(pat) and pat[k] == '-': k += 1
                if P.get('hold'): ln = (k - j) * step * 0.95
                acc = 1.0 if j == 0 else (0.85 if (pos % 1) < 1e-6 else 0.7)
                S.note(inst, b0 + pos, ln, m, V * acc)
        elif kind == 'bass':
            pat = P['grid'] if isinstance(P['grid'], str) else P['grid'].get(tag, P['grid'].get(key, P['grid'].get('*')))
            if not pat: continue
            lo = P.get('low', 36)
            step = M / len(pat)
            hits = [j for j, ch in enumerate(pat) if ch != '.' and ch != '-']
            for j in hits:
                ch = pat[j]; pos = j * step
                tok = chord_at(bar, pos, M)
                root, iv = T.chord_pcs(tok)
                r = lo + ((root - lo) % 12)
                up = ch.upper()
                if up == 'R': m = r
                elif up == 'F': m = r + iv[2] if r + iv[2] - 12 < lo else r + iv[2] - 12
                elif up == 'O': m = r + 12
                elif up == 'T': m = r + iv[1]
                elif up == 'A':
                    nb = bars[(bi + 1) % len(bars)]
                    nroot, _ = T.chord_pcs(nb[4].split('/')[0])
                    nr = lo + ((nroot - lo) % 12)
                    m = nr - 1 if self_scale(T, nr - 1) else nr - 2
                    if m < lo - 2: m += 12
                else: m = r
                nxt = next((h for h in hits if h > j), len(pat))
                ln = (nxt - j) * step * P.get('legato', 0.92)
                if P.get('stacc'): ln = min(ln, step * P['stacc'])
                S.note(inst, b0 + pos, ln, m, V * (1 if ch.isupper() else 0.7))
        elif kind == 'drone':
            if i % P.get('every', 2) != 0: continue
            ln = min(P.get('every', 2), n - i) * M
            base = P.get('low', 38)
            r = base + ((T.key - base) % 12)
            for x in P.get('iv', [0, 7]):
                S.note(inst, b0, ln * 0.99, r + x, V)
        elif kind == 'drums':
            grooves = P['groove']
            g = grooves.get(tag, grooves.get(key, grooves.get('*')))
            if g is None: continue
            if last and P.get('fill') and (P.get('fill_on') is None or tag in P['fill_on'] or key in P['fill_on']):
                g = dict(g); g.update(P['fill'])
            if i == 0 and P.get('crash') and (tag in P['crash'] or key in P['crash']):
                S.note('drums', b0, 1.5, DK['crash'], 105 * vs)
            for drum, pat in g.items():
                note = DK.get(drum, drum) if isinstance(drum, str) else drum
                step = M / len(pat)
                for j, ch in enumerate(pat):
                    if ch == '.': continue
                    S.note('drums', b0 + j * step, step * 0.9, note, DRUM_VEL[ch] * vs * P.get('vel', 100) / 100)
        elif kind == 'perc':  # pitched drums (taiko, timpani) on the chord root or a fixed note
            pat = P['grid'] if isinstance(P['grid'], str) else P['grid'].get(tag, P['grid'].get(key, P['grid'].get('*')))
            if not pat: continue
            if last and P.get('fill'): pat = P['fill']
            step = M / len(pat)
            lo = P.get('low', 36)
            for j, ch in enumerate(pat):
                if ch == '.': continue
                tok = chord_at(bar, j * step, M)
                root, iv = T.chord_pcs(tok)
                m = P.get('note') or (lo + ((root - lo) % 12))
                if ch in 'fF': m = lo + ((root + iv[2] - lo) % 12)
                S.note(inst, b0 + j * step, step * 2, m, DRUM_VEL.get(ch.lower() if ch in 'fF' else ch, 100) * vs * P.get('vel', 100) / 100)
        elif kind == 'roll':  # a timpani or snare roll swelling into the next section
            if not last: continue
            if P.get('before') and bars[(bi + 1) % len(bars)][0] not in P['before']: continue
            beats = P.get('beats', M)
            k, steps = 0, int(beats / 0.125)
            nb = bars[(bi + 1) % len(bars)]
            root, _ = T.chord_pcs(nb[4].split('/')[0])
            lo = P.get('low', 36)
            m = P.get('note') or (lo + ((root - lo) % 12))
            for k in range(steps):
                S.note(inst, b0 + M - beats + k * 0.125, 0.12, m, 30 + 80 * (k / steps) ** 1.5)
        elif kind == 'hit':  # chord stabs on the first beat of chosen bars
            pat = P.get('grid', 'x')
            lo, hi = P.get('range', (48, 72))
            step = M / len(pat)
            for j, ch in enumerate(pat):
                if ch == '.': continue
                tok = chord_at(bar, j * step, M)
                for m in chord_notes(T, tok, lo, hi): S.note(inst, b0 + j * step, P.get('len', step * 0.9), m, V * (1.1 if ch in 'X>' else 1))
        elif kind == 'toll':
            if i % P.get('every', 2): continue
            for x in P.get('notes', [0]):
                S.note(inst, b0 + P.get('at', 0), P.get('len', M * 2), T.key + P.get('oct', 0) + x, V)
        else:
            raise ValueError(kind)


ROLES = ['lead', 'counter', 'drums', 'bass', 'comp', 'pad', 'fx']


def part_role(P):
    if P.get('role'): return P['role']
    k = P['type']
    if k == 'mel': return 'lead' if not P.get('harm') and P.get('vel', 90) >= 85 else 'counter'
    if k == 'line': return 'counter'
    if k in ('comp', 'arp'): return 'comp'
    if k in ('bass', 'drone'): return 'bass'
    if k in ('drums', 'perc', 'roll'): return 'drums'
    if k == 'pad': return 'pad'
    return 'fx'


def self_scale(T, m):
    return (m - T.key) % 12 in T.scale


def build(T, fight=False):
    S = Song(T)
    if fight:
        bars = [('F', 'F', i, T.fight_bars, T.chords.get('F', '1').split()[i % len(T.chords.get('F', '1').split())]) for i in range(T.fight_bars)]
        for P in T.fight: render_part(S, P, bars)
    else:
        bars = T.bar_list()
        for P in T.parts: render_part(S, P, bars)
    return S, len(bars)


# ------------------------------------------------------------ audio
def render_wav(midi_path, wav_path):
    subprocess.run(['fluidsynth', '-ni', '-q', '-r', str(SR), '-g', '0.35', '-F', wav_path,
                    '-o', 'synth.dynamic-sample-loading=1', '-o', 'synth.polyphony=768', '-o', 'synth.reverb.room-size=0.72', '-o', 'synth.reverb.damp=0.35',
                    '-o', 'synth.reverb.width=1.0', '-o', 'synth.reverb.level=0.55', '-o', 'synth.chorus.active=0',
                    SF, midi_path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    import wave
    w = wave.open(wav_path, 'rb')
    n, ch, sw = w.getnframes(), w.getnchannels(), w.getsampwidth()
    raw = w.readframes(n)
    a = np.frombuffer(raw, dtype=np.int16 if sw == 2 else np.int32).astype(np.float32) / (32768.0 if sw == 2 else 2147483648.0)
    return a.reshape(-1, ch)


def loopify(a, L):
    """Wrap everything after L samples (the release and reverb of the last bars) onto the start."""
    if len(a) < L: a = np.concatenate([a, np.zeros((L - len(a), a.shape[1]), np.float32)])
    out = a[:L].copy()
    tail = a[L:]
    k = min(len(tail), L)
    out[:k] += tail[:k]
    return out


def lufs(a):
    """Integrated loudness (BS.1770, gated), good enough to level the themes."""
    from scipy.signal import lfilter
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585]
    b2, a2 = [1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621]
    y = lfilter(b2, a2, lfilter(b1, a1, a, axis=0), axis=0)
    blk, hop = int(0.4 * SR), int(0.1 * SR)
    power = np.cumsum(np.r_[0., np.einsum('ij,ij->i', y, y)])
    starts = np.arange(0, max(1, len(y) - blk), hop)
    ms = (power[np.minimum(len(y), starts + blk)] - power[starts]) / blk
    ms = ms[ms > 0]
    if not len(ms): return -70
    l = -0.691 + 10 * np.log10(ms)
    g = ms[l > -70]
    rel = -0.691 + 10 * np.log10(np.mean(g)) - 10
    g = ms[(-0.691 + 10 * np.log10(ms)) > rel]
    return -0.691 + 10 * np.log10(np.mean(g))


def soft_limit(a, ceil=0.92):
    x = np.abs(a)
    over = x > ceil * 0.8
    k = ceil * 0.8
    y = np.where(over, np.sign(a) * (k + (ceil - k) * np.tanh((x - k) / (ceil - k))), a)
    return y.astype(np.float32)


def encode(a, path, kbps):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(a.shape[1]), '-i', '-',
                        '-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-application', 'audio', '-f', 'ogg', path],
                       input=a.astype('<f4').tobytes(), check=True)
    return path


TARGET_LUFS = -17.0
# Each instrument's stem is set this many LU under the lead (drums by the theme's 'beat').
ROLE_LEVEL = {'lead': 0.0, 'counter': -6.0, 'comp': -8.0, 'pad': -9.0, 'bass': -9.0, 'fx': -9.0}


def highpass(a, hz):
    from scipy.signal import butter, sosfilt
    return sosfilt(butter(2, hz, 'highpass', fs=SR, output='sos'), a, axis=0).astype(np.float32)


def render_stems(S, work, base, end_beat):
    """Every instrument of the song rendered alone, in parallel: {instrument: samples}."""
    from concurrent.futures import ThreadPoolExecutor
    insts = list(S.chan) + (['drums'] if any(e[2] == 9 for e in S.ev) else [])
    def one(inst):
        mid = os.path.join(work, f'{base}--{inst}.mid')
        S.save(mid, end_beat, only=inst)
        return inst, render_wav(mid, os.path.join(work, f'{base}--{inst}.wav'))
    with ThreadPoolExecutor(4) as ex:
        return dict(ex.map(one, insts))


def mix(S, stems, beat_lu, L):
    """The stems summed at their roles' levels: each stem first, then each role as a whole (two drums,
    or three bass lines, together at the drums' or the bass's level). Returns (mix, lead loudness, report)."""
    lv = {k: lufs(loopify(v, L)) for k, v in stems.items()}
    role = {k: ('drums' if k == 'drums' else S.roles.get(k, 'fx')) for k in stems}
    live = [k for k in stems if lv[k] > -60]
    gain = {k: 1.0 for k in live}
    lead = [k for k in live if role[k] == 'lead'] or live
    lead_sum = sum(loopify(stems[k], L) for k in lead)
    ref = lufs(lead_sum)
    target = lambda r: ref + (beat_lu if r == 'drums' else ROLE_LEVEL[r])
    for k in live: gain[k] = 10 ** ((target(role[k]) - lv[k]) / 20)
    for r in set(role[k] for k in live):
        ks = [k for k in live if role[k] == r]
        if len(ks) < 2 or r == 'lead': continue
        grp = sum(loopify(stems[k], L) * gain[k] for k in ks)
        fix = 10 ** ((target(r) - lufs(grp)) / 20)
        for k in ks: gain[k] *= fix
    n = max(len(v) for v in stems.values())
    out = np.zeros((n, 2), np.float32)
    rep = {}
    for k in live:
        x = stems[k] if role[k] in ('bass', 'drums') else highpass(stems[k], 90)
        out[:len(x)] += x * gain[k]
        rep[k] = (role[k], round(lv[k] + 20 * math.log10(gain[k]) - ref, 1))
    return out, ref, rep


def make(T, outdir, work, kbps=128, fight_kbps=80, preview=None):
    os.makedirs(work, exist_ok=True)
    beat = 60.0 / T.bpm
    S, nbars = build(T)
    L = int(round(nbars * T.meter * beat * SR))
    end = nbars * T.meter + T.tail / beat
    stems = render_stems(S, work, T.name, end)
    a, ref, rep = mix(S, stems, T.beat, L)
    a = loopify(a, L)
    g = 10 ** ((TARGET_LUFS + T.gain - lufs(a)) / 20)
    main = soft_limit(a * g)
    ogg = encode(main, os.path.join(work, T.name + '.ogg'), kbps)
    entry = {'sr': SR, 'loop': L, 'bpm': T.bpm, 'meter': T.meter, 'bars': nbars, 'key': T.key, 'mode': T.mode}
    data = {'main': base64.b64encode(open(ogg, 'rb').read()).decode()}
    if T.fight:
        F, fb = build(T, fight=True)
        FL = int(round(fb * T.meter * beat * SR))
        fm = os.path.join(work, T.name + '-fight.mid')
        F.save(fm, fb * T.meter + 3 / beat)
        fa = loopify(render_wav(fm, os.path.join(work, T.name + '-fight.wav')), FL)
        # the fight layer: a little under the theme's own drums would be, so together they hit hard
        fg = 10 ** ((ref + T.fight_lu - lufs(fa)) / 20) * g
        fogg = encode(soft_limit(fa * fg), os.path.join(work, T.name + '-fight.ogg'), fight_kbps)
        entry['fightLoop'] = FL
        data['fight'] = base64.b64encode(open(fogg, 'rb').read()).decode()
        if preview:  # the loop twice with the fight layer over the second pass, for listening
            reps = int(math.ceil(L / FL))
            ff = np.tile(fa * fg, (reps, 1))[:L]
            encode(np.concatenate([main, soft_limit(main + ff)]), preview, 96)
    elif preview:
        encode(np.concatenate([main, main[: L // 3]]), preview, 96)
    entry.update(data)
    os.makedirs(outdir, exist_ok=True)
    js = os.path.join(outdir, T.name + '.js')
    with open(js, 'w') as f:
        f.write("(window.MUSIC_DATA = window.MUSIC_DATA || {})[%s] = %s;\n" % (json.dumps(T.name), json.dumps(entry, separators=(',', ':'))))
    for k in os.listdir(work):
        if k.startswith(T.name + '--') and k.endswith('.wav'): os.remove(os.path.join(work, k))
    return {'name': T.name, 'secs': round(L / SR, 1), 'kb': round(os.path.getsize(js) / 1024), 'peak': round(float(np.max(np.abs(main))), 2), 'mix': rep}
