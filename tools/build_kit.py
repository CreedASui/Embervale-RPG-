#!/usr/bin/env python3
"""Cut a painted armour fitting sheet into the hero's paper-doll pieces.

A fitting sheet is the hero's body taken apart (tools/kit_template.py: flat magenta parts, side view,
facing right) with one matched set of armour painted over it. This tool finds each part on the sheet,
keys the magenta out (so the hero's own face and skin show where the armour leaves them bare), turns
and scales every piece so its bone stands upright at Q pixels per body unit, cleans the cut, packs
the pieces into one small sheet and writes where each piece and its anchor are.

Usage: python3 tools/build_kit.py ID... [--raw DIR] [--debug DIR]   |   --colours [ID...]   |   --girth [ID...]   |   --check
tools/kits.json lists every set: { "plate4": { "asset": "<SpriteCook asset id of the painted sheet>",
"cloth": false, "parts": { ... } } } ("noglow": true, or a list of pieces, cuts painted haze and sparkles off; "colours": { piece: [main, trim, dark] }
sets the drawn parts' colours by eye where the commonest material of a piece is not what it reads as). The painted sheet is read from DIR/<ID>.png (default: kits_raw).
parts give two points per piece in sheet pixels; whatever is missing is guessed from the shape:
  helm      c: head centre, r: head radius (default: where the fitting sheet has the head)
  pauldron  j: shoulder joint, s: sheet pixels per body unit
  torso     a: middle of the shoulder line, b: middle of the belt
  skirt     a: middle of the waist, b: middle of the hem
  uarm fore thigh shin   a: upper joint, b: lower joint (fore: the wrist is the fist's centre)
  foot      a: back of the heel on the sole, b: tip of the toe on the sole
and any piece may carry "adj": { "move": [dx, dy], "k": scale } to shift the fit by eye, in body units.
A set may carry "arm": [dx, dy]: the shoulder joint moved onto the cuirass's painted arm hole, in body
units (right and down), so a raised arm comes out of the hole and not above it.
Writes assets/kits/<ID>.webp and the set's entry in js/render/kitdata.js (piece rectangles and anchors,
the colours for the drawn parts, which limbs are bare); --debug writes an overlay of the mannequin on
every piece, to check the fit by eye.
Needs Pillow, numpy and scipy.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clean_cut import clean
import kit_template as T

Q = 6.0            # pixels per body unit in the packed sheet
SHEET = 2048       # the painted sheet's side, set when it is read
ROW1 = ['helm', 'pauldron', 'torso']
ROW2 = ['uarm', 'fore', 'thigh', 'shin', 'foot']
PAL_PARTS = ('helm', 'torso', 'thigh', 'shin', 'fore')
ARM, LEG, ANKLE, WRIST = T.ARM, T.LEG, T.LEG * 0.82, 9.2
# how far a piece's own origin (the anchor the game draws it at) is from point a, along the bone
BONE = {'uarm': ARM, 'fore': ARM, 'thigh': LEG, 'shin': ANKLE, 'torso': T.TH - 1.0, 'skirt': 28.2, 'foot': T.FW * 1.68}


def key_magenta(arr):
    """Clear the mannequin's magenta, its darker outline and the pink fringe beside them. Returns what was keyed."""
    r, g, b, a = [arr[:, :, i].astype(np.int32) for i in range(4)]
    mag = (a > 0) & (r > 140) & (b > 140) & (g < 0.6 * np.minimum(r, b)) & (np.abs(r - b) < 90)
    # anything of a magenta hue close to the mannequin goes with it (its outline, blended edges)
    hue = (a > 0) & (r - g > 38) & (b - g > 38) & (np.abs(r - b) < 0.45 * np.maximum(r, b) + 10)
    kill = mag.copy()
    for _ in range(60):  # ... however far the painter shaded it (a cast shadow on the mannequin is still mannequin)
        grown = kill | (ndimage.binary_dilation(kill, iterations=4) & hue)
        if grown.sum() == kill.sum(): break
        kill = grown
    arr[kill] = 0
    # the mannequin's dark outline is left standing where its magenta went: clear lines thinner than
    # a painted edge that hang off the keyed body and are not backed by painting
    solid = ndimage.binary_opening(arr[:, :, 3] > 60, iterations=6)
    thin = (arr[:, :, 3] > 0) & ~ndimage.binary_dilation(solid, iterations=5) & ndimage.binary_dilation(kill, iterations=14)
    arr[thin] = 0
    return kill


def find_parts(arr, cloth):
    """Label the painted shapes and name them by where they sit: rows top to bottom, left to right."""
    a = arr[:, :, 3] > 24
    fat = ndimage.binary_dilation(a, iterations=6)
    lab, n = ndimage.label(fat)
    if n == 0: raise SystemExit('empty sheet')
    idx = range(1, n + 1)
    area = ndimage.sum(a, lab, idx)
    com = ndimage.center_of_mass(a, lab, idx)
    box = ndimage.find_objects(lab)
    big = [i for i in range(n) if area[i] > 0.0012 * a.size]
    want = 8 + (1 if cloth else 0)
    big.sort(key=lambda i: -area[i]); big = big[:want]
    if len(big) < want: raise SystemExit(f'found {len(big)} shapes, wanted {want}')
    big.sort(key=lambda i: com[i][0])
    rows = [sorted(big[:3], key=lambda i: com[i][1]), sorted(big[3:8], key=lambda i: com[i][1])]
    names = dict(zip(rows[0], ROW1)); names.update(zip(rows[1], ROW2))
    if cloth: names[big[8]] = 'skirt'
    parts = {}
    for i, name in names.items():
        m = (lab == i + 1) & a
        # small scraps near a piece (sparks, a strap end) stay with it if they touch its fattened shape
        ys, xs = np.where(m)
        parts[name] = {'mask': m, 'box': (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)}
    return parts


def guess(name, p, mag):
    x0, y0, x1, y1 = p['box']; w, h = x1 - x0, y1 - y0
    m = p['mask']

    def cx_at(fy, band=0.08):
        ya = int(y0 + h * max(0, fy - band)); yb = int(y0 + h * min(1, fy + band)) + 1
        xs = np.where(m[ya:yb].any(axis=0))[0]
        return float((xs.min() + xs.max()) / 2) if len(xs) else (x0 + x1) / 2
    if name in ('uarm', 'thigh', 'shin'):
        L = BONE[name]; wt, wb = {'uarm': (2.9, 2.3), 'thigh': (3.8, 2.9), 'shin': (4.6, 2.3)}[name]
        f = h / (L + wt + wb)
        return {'a': [cx_at(0.12), y0 + f * wt], 'b': [cx_at(0.9), y1 - f * wb]}
    if name == 'fore':
        f = h / (ARM + 2.6 + 3.4)
        return {'a': [cx_at(0.1), y0 + f * 2.6], 'b': [cx_at(0.86), y1 - f * 3.4]}
    if name == 'torso':
        return {'a': [cx_at(0.1, 0.1), y0 + h * 0.14], 'b': [cx_at(0.62, 0.05), y0 + h * 0.64]}
    if name == 'skirt':
        return {'a': [cx_at(0.03, 0.03), y0 + h * 0.03], 'b': [cx_at(0.03, 0.03), y1 - h * 0.03]}
    if name == 'foot':
        return {'a': [x0 + w * 0.04, y1 - h * 0.03], 'b': [x1 - w * 0.02, y1 - h * 0.03]}
    if name == 'pauldron':
        # the arm stub below the cap says where the joint is and how big the painter made the part: the
        # stub is 5.4 units wide bare (a little more with a sleeve painted on it) and ends 8.5 units below the joint
        f = p.get('full', m)
        ys = np.where(f.any(axis=1))[0]; fy0, fy1 = int(ys.min()), int(ys.max())
        ws, cs, bare = [], [], 0
        for y in range(int(fy1 - 0.12 * (fy1 - fy0)), int(fy1 - 0.03 * (fy1 - fy0))):
            xs = np.where(f[y])[0]
            if len(xs): ws.append(xs.max() - xs.min() + 1); cs.append((xs.max() + xs.min()) / 2); bare += int(mag[y, xs.min():xs.max() + 1].sum() > 0.5 * len(xs))
        if bare > 0.5 * len(ws): s = float(np.median(ws)) / 5.6; end = 8.6
        else: s = float(np.median(ws)) / 6.6; end = 8.9
        return {'j': [float(np.median(cs)), float(fy1 - end * s)], 's': s}
    if name == 'helm':  # the painter keeps the head where the fitting sheet has it
        k = SHEET / (T.SIZE * T.S)
        return {'c': [T.POS['helm'][0] * T.S * k, T.POS['helm'][1] * T.S * k], 'r': T.R * T.S * k}
    raise KeyError(name)


def fit_head(full, p, g):
    """The painter may move or grow the head. Its eye and the tip of its nose, where the helmet leaves them
    bare, say where it is: the eye is a dot at (0.6, -0.05) head radii from the centre, 0.13 radii in radius,
    and the nose tip is 0.52 radii in front of the eye. Returns the fit, or the sheet's own if the eye is covered."""
    x0, y0, x1, y1 = p['box']
    r, gr, b, a = [full[y0:y1, x0:x1, i].astype(np.int32) for i in range(4)]
    bright = (a > 0) & (r > 150) & (b > 150) & (gr < 0.5 * np.minimum(r, b))
    face = ndimage.binary_fill_holes(ndimage.binary_closing(bright, iterations=2))
    holes = face & ~bright
    lab, n = ndimage.label(holes)
    best = None
    for i, sl in enumerate(ndimage.find_objects(lab)):
        m = lab[sl] == i + 1; area = int(m.sum()); d = max(m.shape)
        if area < 120 or d > 0.2 * (x1 - x0): continue
        score = area / (math.pi * (d / 2) ** 2)          # 1 for a disc, low for the brow, mouth and ear strokes
        if score > 0.62 and (best is None or score > best[0]):
            cy, cx = ndimage.center_of_mass(m); best = (score, sl[1].start + cx, sl[0].start + cy, math.sqrt(area / math.pi))
    if not best: return g
    _, ex, ey, er = best
    r2 = er / 0.13
    nose = 0
    for yy in range(int(ey + 0.5 * er), min(bright.shape[0], int(ey + 5 * er))):
        x = int(ex + 1.5 * er)
        while x < bright.shape[1] - 1 and (bright[yy, x] or bright[yy, x + 1]): x += 1
        nose = max(nose, x)
    r1 = (nose - ex) / 0.5175
    rr = r1 if 0.8 < r1 / r2 < 1.25 else r2
    print(f'  head: eye ({x0 + ex:.0f},{y0 + ey:.0f}) r by nose {r1:.0f}, by eye {r2:.0f}; sheet {g["r"]:.0f} at ({g["c"][0]:.0f},{g["c"][1]:.0f})')
    return {'c': [x0 + ex - 0.6 * rr, y0 + ey + 0.05 * rr], 'r': rr}


def frame(name, g):
    """The piece's origin on the sheet, its turn (radians, to stand the bone upright) and sheet px per unit."""
    if name == 'helm': return g['c'], 0.0, g['r'] / T.R
    if name == 'pauldron': return g['j'], 0.0, g['s']
    (ax, ay), (bx, by) = g['a'], g['b']
    d = math.hypot(bx - ax, by - ay)
    if name == 'foot':
        s = d / BONE['foot']; rot = math.atan2(by - ay, bx - ax)
        # the boot's origin is 0.56 foot-widths in from the heel and 0.45 above the sole
        ox = ax + (math.cos(rot) * 0.56 + math.sin(rot) * 0.45) * T.FW * s
        oy = ay + (math.sin(rot) * 0.56 - math.cos(rot) * 0.45) * T.FW * s
        return [ox, oy], rot, s
    return [ax, ay], math.atan2(by - ay, bx - ax) - math.pi / 2, d / BONE[name]


def nudge(name, g, adj):
    """Shift a fit by eye, in body units of the piece as fitted: move [dx, dy] (the mannequin moves right
    and down over the painting), k scales the mannequin about its origin (k > 1: the painting gets smaller on the hero)."""
    g = json.loads(json.dumps(g))
    _, rot, s = frame(name, g)
    dx, dy = adj.get('move', [0, 0]); k = adj.get('k', 1.0)
    c, sn = math.cos(rot), math.sin(rot)
    mx, my = (dx * c - dy * sn) * s, (dx * sn + dy * c) * s
    if name == 'helm': g['c'] = [g['c'][0] + mx, g['c'][1] + my]; g['r'] *= k
    elif name == 'pauldron': g['j'] = [g['j'][0] + mx, g['j'][1] + my]; g['s'] *= k
    else:
        ax, ay = g['a'][0] + mx, g['a'][1] + my; bx, by = g['b'][0] + mx, g['b'][1] + my
        if name == 'foot':  # scale about the boot's origin
            o, _, _ = frame(name, {'a': [ax, ay], 'b': [bx, by]})
            ax, ay, bx, by = o[0] + (ax - o[0]) * k, o[1] + (ay - o[1]) * k, o[0] + (bx - o[0]) * k, o[1] + (by - o[1]) * k
        else: bx, by = ax + (bx - ax) * k, ay + (by - ay) * k
        g['a'], g['b'] = [ax, ay], [bx, by]
    return g


def extract(arr, p, origin, rot, s):
    """The piece alone, turned by -rot about its origin and scaled to Q px per unit. Returns (image, anchor)."""
    x0, y0, x1, y1 = p['box']
    sub = arr[y0:y1, x0:x1].copy(); sub[~p['mask'][y0:y1, x0:x1]] = 0
    im = Image.fromarray(sub, 'RGBA')
    k = Q / s
    ox, oy = origin[0] - x0, origin[1] - y0
    # premultiply so the resample does not pull colour from cleared pixels
    a = np.array(im).astype(np.float32); al = a[:, :, 3:4] / 255.0; a[:, :, :3] *= al
    pre = Image.fromarray(a.astype(np.uint8), 'RGBA')
    c, sn = math.cos(rot), math.sin(rot)
    W, H = im.size
    corners = [((x - ox) * c + (y - oy) * sn, -(x - ox) * sn + (y - oy) * c) for x, y in ((0, 0), (W, 0), (0, H), (W, H))]
    minx = min(q[0] for q in corners) * k; miny = min(q[1] for q in corners) * k
    maxx = max(q[0] for q in corners) * k; maxy = max(q[1] for q in corners) * k
    ow, oh = int(math.ceil(maxx - minx)) + 2, int(math.ceil(maxy - miny)) + 2
    # output (u, v) -> source: undo the scale and the turn
    A = (c / k, -sn / k, ox + (minx * c - miny * sn) / k, sn / k, c / k, oy + (minx * sn + miny * c) / k)
    # reduce in steps for a clean downscale: transform at 3x, then LANCZOS
    Z = 3
    A3 = (A[0] / Z, A[1] / Z, A[2], A[3] / Z, A[4] / Z, A[5])
    big = pre.transform((ow * Z, oh * Z), Image.AFFINE, A3, resample=Image.BICUBIC)
    out = np.array(big.resize((ow, oh), Image.LANCZOS)).astype(np.float32)
    al = out[:, :, 3:4]; rgb = np.where(al > 0, out[:, :, :3] * 255.0 / np.maximum(al, 1), 0)
    out = np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8)
    out[out[:, :, 3] < 10] = 0
    return Image.fromarray(out, 'RGBA'), (-minx, -miny)


def tidy(im, noglow=False):
    """A clean cut for one piece: no soft glow or loose sparks beside it, and none of the mannequin's
    magenta left on its edges (cleared where it borders the cut, greyed where the painting encloses it).
    noglow: the painter put sparkles in a haze around the piece; keep only the solid shape."""
    a = np.array(im.convert('RGBA')); al = a[:, :, 3]
    if noglow:
        lab, n = ndimage.label(al >= 170, structure=np.ones((3, 3)))
        size = ndimage.sum(np.ones(lab.shape), lab, range(1, n + 1))
        body = np.isin(lab, [i + 1 for i in range(n) if size[i] >= 0.03 * size.max()])
        a[~ndimage.binary_dilation(body, structure=np.ones((3, 3)), iterations=2)] = 0
        al = a[:, :, 3]
    solid = al >= 128
    a[(al < 48) & ~ndimage.binary_dilation(solid, structure=np.ones((3, 3)))] = 0
    r, g, b = [a[:, :, i].astype(np.int32) for i in range(3)]
    mx, mn = np.maximum(r, b), np.minimum(r, b)
    live = a[:, :, 3] > 0
    strong = live & (r - g > 30) & (b - g > 30) & (g < 0.72 * mn) & (r - b < 0.5 * mx + 10) & (b - r < 0.5 * mx + 10)
    if strong.sum() > 0.02 * live.sum() and strong.sum() > 600: strong[:] = False  # a set painted in purple: leave it be
    weak = live & (r - g > 10) & (b - g > 10) & (g < 0.8 * mn) & (np.abs(r - b) < 0.3 * mx + 8)
    # the mannequin's outline, left dark red where its magenta went (not on a set that is itself dark red)
    maroon = live & (np.maximum(mx, g) < 135) & (r - g > 25) & (b - g >= 6) & (g < 0.87 * b)
    if maroon.sum() > 0.015 * live.sum(): maroon[:] = False
    weak |= maroon
    stain = strong | maroon
    for _ in range(6):
        grown = stain | (ndimage.binary_dilation(stain, structure=np.ones((3, 3))) & weak)
        if grown.sum() == stain.sum(): break
        stain = grown
    lab, n = ndimage.label(stain, structure=np.ones((3, 3)))
    if n:
        edge = ndimage.binary_dilation(~live, structure=np.ones((3, 3)), iterations=2)
        at_edge = ndimage.maximum(edge, lab, range(1, n + 1))
        for i in range(n):
            m = lab == i + 1
            if at_edge[i]: a[m] = 0
            elif strong[m].any():  # enclosed by painting: take the colour out, keep the shade
                v = (a[m][:, :3].astype(np.float32).mean(axis=1) * 0.7).astype(np.uint8)
                a[m, 0] = v; a[m, 1] = v; a[m, 2] = v
    # scraps that hung on by the glow or the stain alone
    lab, n = ndimage.label(a[:, :, 3] > 40, structure=np.ones((3, 3)))
    if n > 1:
        size = ndimage.sum(np.ones(lab.shape), lab, range(1, n + 1))
        small = np.isin(lab, [i + 1 for i in range(n) if size[i] < 40 and size[i] < size.max()])
        a[ndimage.binary_dilation(small, structure=np.ones((3, 3)), iterations=2) & ~np.isin(lab, [i + 1 for i in range(n) if size[i] >= 40 or size[i] == size.max()])] = 0
    a[(a[:, :, 3] <= 40) & ~ndimage.binary_dilation(a[:, :, 3] > 40, structure=np.ones((3, 3)))] = 0  # nor faint crumbs
    return Image.fromarray(a, 'RGBA')


def crop(im, anchor):
    bb = im.getchannel('A').getbbox()
    if not bb: return im, anchor
    return im.crop(bb), (anchor[0] - bb[0], anchor[1] - bb[1])


def palette(im):
    """Main, trim and shade colours of a piece: its commonest material (lit, and in shadow) and the
    brightest other material on it. The drawn parts of the hero are coloured with these."""
    a = np.array(im.convert('RGBA'))
    inside = ndimage.binary_erosion(a[:, :, 3] > 200, iterations=2)       # not the outline
    body = a[inside][:, :3].astype(np.float32)
    if len(body) < 30: return None
    mx, mn = body.max(axis=1), body.min(axis=1); d = mx - mn; sat = d / np.maximum(mx, 1)
    body, mx, mn, d, sat = [x[mx > 22] for x in (body, mx, mn, d, sat)]   # nor the ink lines inside it
    r, g, b = body[:, 0], body[:, 1], body[:, 2]
    hue = np.where(mx == r, ((g - b) / np.maximum(d, 1)) % 6, np.where(mx == g, (b - r) / np.maximum(d, 1) + 2, (r - g) / np.maximum(d, 1) + 4)) / 6
    grey = (sat < 0.25) | (mx < 56)                                       # steel, bone, black leather: no hue to speak of
    hb = np.where(grey, -1, (hue * 24).astype(int) % 24)
    hist = np.bincount(hb[~grey], minlength=24).astype(np.float32)
    win = hist + np.roll(hist, 1) + np.roll(hist, -1)                     # a coloured material spans about three bins of hue
    groups = [(float((grey & (mx < 100)).sum()), grey & (mx < 100)), (float((grey & (mx >= 100)).sum()), grey & (mx >= 100))]
    used = np.zeros(24, bool)
    for _ in range(3):
        w = np.where(used | np.roll(used, 1) | np.roll(used, -1), 0, win); c = int(np.argmax(w))
        if w[c] <= 0: break
        sel = ~grey & ((hb == c) | (hb == (c - 1) % 24) | (hb == (c + 1) % 24)); used[[c, (c - 1) % 24, (c + 1) % 24]] = True
        groups.append((float(sel.sum()), sel))
    groups = sorted([t for t in groups if t[0] > 0], key=lambda t: -t[0])
    def lit(sel, lo, hi):
        vv = mx[sel]; a0, a1 = np.percentile(vv, [lo, hi]); m = sel & (mx >= a0) & (mx <= a1)
        return np.median(body[m], axis=0)
    main_sel = groups[0][1]
    main, dark = lit(main_sel, 40, 90), lit(main_sel, 0, 30)
    trim, best = None, 0
    for n, sel in groups[1:]:
        if n < 0.04 * len(body): continue
        score = (n / len(body)) ** 0.3 * mx[sel].mean() / 255 * (0.6 + sat[sel].mean())
        if score > best: best, trim = score, lit(sel, 50, 95)
    if trim is None or (trim.max() < 110 and trim.max() < main.max()): trim = lit(main_sel, 92, 100)  # no second material: its own highlight
    hx = lambda c: '#%02x%02x%02x' % tuple(int(max(0, min(255, x))) for x in c)
    return [hx(main), hx(trim), hx(dark)]


def repalette(kid):
    """Take the colours again from a sheet that is already cut."""
    d = read_data(); e = d[kid]
    sheet = Image.open(os.path.join(ROOT, 'assets', 'kits', kid + '.webp')).convert('RGBA')
    e['c'] = {n: palette(sheet.crop((e['p'][n][0], e['p'][n][1], e['p'][n][0] + e['p'][n][2], e['p'][n][1] + e['p'][n][3]))) for n in PAL_PARTS if n in e['p']}
    e['c'].update(fixed_colours(kid))
    write_data(d)


def fixed_colours(kid):
    """Colours set by eye in tools/kits.json ("colours": {piece: [main, trim, dark]}) where the commonest
    material of a piece is not what the piece reads as (a tabard on a steel cuirass, gold trim on steel)."""
    return json.load(open(os.path.join(ROOT, 'tools', 'kits.json'))).get(kid, {}).get('colours', {})


def girth(sheet, entry):
    """How thick each piece is painted, in body units, so the game can fit it to the body it is worn on
    (js/render/herokit.js kitFit): how far the cuirass reaches in front of the shoulder line and behind
    it, from the shoulder line to the belly (the furthest rows bar a few), and a robe's skirt at its hem;
    the pauldron across, a limb piece across its middle. A painter adds a little
    thickness to the mannequin; some add a lot, and the hero would look bulky in them."""
    a = np.array(sheet)[:, :, 3] > 100
    out = {}
    for n in ('torso', 'skirt', 'pauldron', 'uarm', 'fore', 'thigh', 'shin'):
        if n not in entry['p']: continue
        x, y, w, h, ax, ay = entry['p'][n]
        m = a[y:y + h, x:x + w]
        if n == 'torso': r0, r1 = int(ay - 0.5 * Q), int(ay + 13 * Q)
        elif n == 'skirt': r0, r1 = int(0.7 * h), h
        elif n == 'pauldron': r0, r1 = 0, h
        else: r0, r1 = int(0.15 * h), int(0.85 * h)
        ws, fr, bk = [], [], []
        for r in range(max(0, r0), min(h, r1)):
            xs = np.where(m[r])[0]
            if len(xs): ws.append(xs.max() - xs.min() + 1); fr.append(xs.max() + 1 - ax); bk.append(ax - xs.min())
        if not ws: continue
        if n in ('torso', 'skirt'): out[n] = [round(float(np.percentile(fr, 85)) / Q, 1), round(float(np.percentile(bk, 85)) / Q, 1)]  # in front of the shoulder line, and behind it
        else: out[n] = round((max(ws) if n == 'pauldron' else float(np.percentile(ws, 85))) / Q, 1)
    return out


def outline(name, cloth):
    """The mannequin part's outline in body units about the piece's origin."""
    if name == 'helm': return [T.head()]
    if name == 'pauldron': return [T.arc(0, 0, 2.95, 0, 2 * math.pi), [(-2.9, 0), (-2.7, 8.5), (2.7, 8.5), (2.9, 0)]]
    if name == 'torso': return [T.torso(cloth)]
    if name == 'skirt': return [T.skirt()]
    if name == 'uarm': return [T.limb(ARM, T.ARMW * 1.06, T.ARMW * 1.14, T.ARMW * 0.84)]
    if name == 'fore': return [T.limb(ARM, T.ARMW * 0.88, T.ARMW * 0.98, T.ARMW * 0.7), T.arc(0, ARM + T.ARMW * 0.12, T.ARMW * 0.47, 0, 2 * math.pi)]
    if name == 'thigh': return [T.limb(LEG, T.LEGW * 1.04, T.LEGW * 1.08, T.LEGW * 0.8)]
    if name == 'shin': return [T.limb(ANKLE, T.LEGW * 0.8, T.LEGW * 0.9, T.LEGW * 0.64)]
    if name == 'foot': return [T.foot()]


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_JS = os.path.join(ROOT, 'js', 'render', 'kitdata.js')
HEAD = "'use strict';\n// Written by tools/build_kit.py: the painted armour sheets in assets/kits/. Per set: p, each piece's\n// [x, y, width, height, anchor x, anchor y] on its sheet (6 px per body unit); c, [main, trim, dark]\n// colours of the helmet, cuirass, cuisse, greave and vambrace for the parts that stay drawn; b, limbs\n// left bare (skin shows); hair, 1 for a band that leaves the crown bare, 2 for a cap the hair shows below;\n// w, how thick the cuirass and skirt (in front, behind), pauldron and limb pieces are painted, in body units (kitFit).\nconst KIT_DATA = "


def read_data():
    if not os.path.exists(DATA_JS): return {}
    src = open(DATA_JS).read()
    return json.loads(src[src.index('const KIT_DATA = ') + 17:src.rindex(';')])


def write_data(d):
    body = '{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(d[k], separators=(",", ":"))}' for k in sorted(d)) + '\n}'
    open(DATA_JS, 'w').write(HEAD + body + ';\n')


def main():
    args = sys.argv[1:]
    dbg, raw = None, os.path.join(ROOT, 'kits_raw')
    if '--debug' in args: i = args.index('--debug'); dbg = args[i + 1]; del args[i:i + 2]
    if '--raw' in args: i = args.index('--raw'); raw = args[i + 1]; del args[i:i + 2]
    specs = json.load(open(os.path.join(ROOT, 'tools', 'kits.json')))
    if '--colours' in args:  # only take the colours again, from the sheets as they are
        for kid in [a for a in args if a != '--colours'] or sorted(read_data()): repalette(kid)
        return
    if '--girth' in args:  # only measure the pieces again, from the sheets as they are
        d = read_data()
        for kid in [a for a in args if a != '--girth'] or sorted(d):
            d[kid]['w'] = girth(Image.open(os.path.join(ROOT, 'assets', 'kits', kid + '.webp')).convert('RGBA'), d[kid])
        write_data(d)
        return
    if '--check' in args:  # every piece of every sheet is one clean cut: nothing loose beside it, nothing outside the pieces
        bad = 0
        for kid, e in sorted(read_data().items()):
            sheet = Image.open(os.path.join(ROOT, 'assets', 'kits', kid + '.webp')).convert('RGBA')
            rest = np.array(sheet)[:, :, 3] > 6
            for n, (x, y, w, h, _, _) in e['p'].items():
                rest[y:y + h, x:x + w] = False
                stray = clean(sheet.crop((x, y, x + w, y + h)))[1]
                if stray: bad += 1; print(f'{kid} {n}: {stray} stray px')
            if rest.any(): bad += 1; print(f'{kid}: {int(rest.sum())} px outside its pieces')
        print(f'{len(read_data())} sheets checked, {bad} with strays')
        sys.exit(1 if bad else 0)
    for kid in args:
        spec = dict(specs[kid]); spec.update(id=kid, raw=os.path.join(raw, kid + '.png'), out=os.path.join(ROOT, 'assets', 'kits'))
        build(spec, dbg)


def build(spec, dbg):
    cloth = bool(spec.get('cloth'))
    arr = np.array(Image.open(spec['raw']).convert('RGBA'))
    global SHEET; SHEET = arr.shape[1]
    full = arr.copy()
    mag = key_magenta(arr)
    parts = find_parts(full, cloth)
    for p in parts.values(): p['full'] = p['mask'].copy(); p['mask'] &= arr[:, :, 3] > 0
    ghosts = {}
    given = spec.get('parts', {})
    pieces, used, bare, hair = {}, {}, {}, 0
    ng = spec.get('noglow')
    for name, p in parts.items():
        g = dict(guess(name, p, mag)); gv = dict(given.get(name, {})); adj = gv.pop('adj', None)
        if name == 'helm' and not gv: g = fit_head(full, p, g)
        g.update(gv)
        if adj: g = nudge(name, g, adj)
        used[name] = {k: ([round(float(c), 1) for c in v] if isinstance(v, list) else round(float(v), 2)) for k, v in g.items()}
        origin, rot, s = frame(name, g)
        x0, y0, x1, y1 = p['box']
        if name in ('uarm', 'fore', 'thigh', 'shin'):  # a limb left mostly bare: the body under it is skin
            k = int(mag[y0:y1, x0:x1].sum()); bare[name] = 1 if k > 0.25 * (k + int(p['mask'].sum())) else 0
        if name == 'helm':  # a crown left bare (a circlet, a band): the hero's hair shows
            yy, xx = np.mgrid[0:arr.shape[0], 0:arr.shape[1]]
            skull = (xx - origin[0]) ** 2 + (yy - origin[1]) ** 2 < (0.95 * g['r']) ** 2
            top = skull & (yy < origin[1] - 0.35 * g['r'])
            nape = skull & (xx < origin[0] - 0.45 * g['r']) & (yy > origin[1] - 0.05 * g['r']) & (yy < origin[1] + 0.6 * g['r'])
            # 1: a circlet or band, the whole head of hair shows; 2: a cap or an open helmet, the hair shows below it
            hair = 1 if mag[top].sum() > 0.4 * top.sum() else 2 if mag[nape].sum() > 0.3 * nape.sum() else 0
        im, anchor = extract(arr, p, origin, rot, s)
        if dbg:  # where the mannequin was, to check the fit against
            body = np.zeros_like(arr); body[mag] = (255, 0, 255, 255)
            fm = p['mask']; p['mask'] = ndimage.binary_dilation(p['full'], iterations=3)
            ghosts[name] = (extract(body, p, origin, rot, s), anchor); p['mask'] = fm
        im, _ = clean(tidy(im, ng is True or (isinstance(ng, list) and name in ng)))
        if name == 'fore':  # the fist is its own piece, drawn over the weapon's grip
            cut = int(round(anchor[1] + WRIST * Q))
            hand = im.crop((0, cut, im.width, im.height))
            fy, fr = (WRIST + T.ARMW * 0.5) * Q + anchor[1] - cut, T.ARMW * 0.4 * Q   # the middle of the fist
            yy, xx = np.mgrid[0:hand.height, 0:hand.width]
            fist = (xx - anchor[0]) ** 2 + (yy - fy) ** 2 < fr * fr
            if fist.any() and (np.array(hand)[:, :, 3][fist] > 128).mean() > 0.5:  # a painted fist; a bare one stays the hero's own hand
                ha = np.array(hand); m = ha[:, :, 3] > 0   # no sliver of the cuff's lower edge left above the fist
                ha[:3][~m[3:6]] = 0
                pieces['hand'] = crop(Image.fromarray(ha, 'RGBA'), (anchor[0], anchor[1] - cut))
                im = im.crop((0, 0, im.width, cut))
        pieces[name] = crop(im, anchor)
    print('fit', json.dumps(used))
    # pack on shelves, tallest first
    order = sorted(pieces, key=lambda n: -pieces[n][0].height)
    pad, maxw = 2, 420
    x = y = pad; shelf = 0; place = {}; W = 0
    for n in order:
        im = pieces[n][0]
        if x + im.width + pad > maxw and x > pad: x = pad; y += shelf + pad; shelf = 0
        place[n] = (x, y); x += im.width + pad; shelf = max(shelf, im.height); W = max(W, x)
    Hh = y + shelf + pad
    sheet = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
    data = {}
    for n in order:
        im, (ax, ay) = pieces[n]; px, py = place[n]
        sheet.paste(im, (px, py))
        data[n] = [px, py, im.width, im.height, round(ax, 1), round(ay, 1)]
    os.makedirs(spec['out'], exist_ok=True)
    out = os.path.join(spec['out'], spec['id'] + '.webp')
    sheet.save(out, 'WEBP', quality=92, method=6)
    pal = {n: palette(pieces[n][0]) for n in PAL_PARTS if n in pieces}
    pal.update(fixed_colours(spec['id']))
    entry = {'p': {n: data[n] for n in sorted(data)}, 'c': pal}
    if any(bare.values()): entry['b'] = {n: 1 for n in sorted(bare) if bare[n]}
    if hair: entry['hair'] = hair
    if spec.get('arm'): entry['arm'] = spec['arm']  # where the cuirass's painted arm hole sits from the drawn shoulder
    entry['w'] = girth(sheet, entry)
    d = read_data(); d[spec['id']] = entry; write_data(d)
    print(f'wrote {out} {sheet.size} {os.path.getsize(out) // 1024} KB')
    if dbg:
        os.makedirs(dbg, exist_ok=True)
        Z = 3
        tiles = []
        for n in order:
            im, (ax, ay) = pieces[n]
            t = Image.new('RGBA', (im.width * Z + 40, im.height * Z + 40), (70, 74, 86, 255))
            nm = 'fore' if n == 'hand' else n
            if n in ghosts:  # the keyed body, faint, lined up by the anchors
                (gim, (gx, gy)), (kx, ky) = ghosts[n]
                gim = gim.resize((gim.width * Z, gim.height * Z), Image.NEAREST); gim.putalpha(gim.getchannel('A').point(lambda v: v // 3))
                t.alpha_composite(gim, (max(0, int(20 + (ax - gx) * Z)), max(0, int(20 + (ay - gy) * Z))))
            t.alpha_composite(im.resize((im.width * Z, im.height * Z), Image.NEAREST), (20, 20))
            d = ImageDraw.Draw(t)
            for poly in outline(nm, cloth):
                pts = [(20 + (ax + x * Q) * Z, 20 + (ay + y * Q) * Z) for x, y in poly]
                d.line(pts + [pts[0]], fill=(255, 255, 255, 255), width=1)
            d.ellipse([20 + ax * Z - 3, 20 + ay * Z - 3, 20 + ax * Z + 3, 20 + ay * Z + 3], outline=(255, 255, 0, 255))
            d.text((4, 2), n, fill=(255, 255, 255, 255))
            tiles.append(t)
        Wd = 1500; x = y = 0; shelf = 0; pos = []
        for t in tiles:
            if x + t.width > Wd: x = 0; y += shelf; shelf = 0
            pos.append((x, y)); x += t.width; shelf = max(shelf, t.height)
        board = Image.new('RGBA', (Wd, y + shelf), (40, 42, 50, 255))
        for t, (px, py) in zip(tiles, pos): board.alpha_composite(t, (px, py))
        board.save(os.path.join(dbg, spec['id'] + '_fit.png'))


if __name__ == '__main__':
    main()
