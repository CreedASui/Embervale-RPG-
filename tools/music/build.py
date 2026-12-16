"""Builds the soundtrack: python3 tools/music/build.py [names...] [--lint] [--preview DIR].
Writes assets/music/<name>.js (Opus, base64) and assets/music/index.json."""
import sys, os, json, time
sys.path.insert(0, os.path.dirname(__file__))
from engine import make, parse_chord, chord_at
from themes import THEMES, BY_NAME

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'music')


def lint(T):
    """Melody notes on strong beats that are not in the chord under them."""
    bad = []
    for key, (notes, length) in T.mel.items():
        prog = T.chords[key].split()
        for (t, d, deg, octv, acc, _) in notes:
            if deg is None: continue
            bar = int(t // T.meter); pos = t - bar * T.meter
            strong = abs(pos) < 1e-6 or (T.meter == 4 and abs(pos - 2) < 1e-6) or (T.meter == 3 and T.bpm > 150 and abs(pos - 1.5) < 1e-6)
            if not strong or d < 0.5: continue
            tok = chord_at((0, 0, 0, 0, prog[bar % len(prog)]), pos, T.meter)
            root, iv = T.chord_pcs(tok)
            pc = (T.deg_midi(deg, octv, acc) - T.key) % 12
            if pc not in [(root + x) % 12 for x in iv]:
                bad.append(f'{T.name}.{key} bar {bar + 1} beat {pos + 1:g}: degree {deg} over {tok}')
    return bad


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    prev = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    if prev and prev in args: args.remove(prev)
    names = args or [t.name for t in THEMES]
    if '--lint' in sys.argv:
        for n in names:
            for b in lint(BY_NAME[n]): print(b)
        sys.exit(0)
    work = os.environ.get('MUSIC_WORK', '/tmp/music-work')
    for n in names:
        t0 = time.time()
        r = make(BY_NAME[n], OUT, work, preview=os.path.join(prev, n + '.ogg') if prev else None)
        print(json.dumps(r), f'{time.time() - t0:.0f}s', flush=True)
    idx = sorted(f[:-3] for f in os.listdir(OUT) if f.endswith('.js'))
    json.dump(idx, open(os.path.join(OUT, 'index.json'), 'w'))
