#!/usr/bin/env python3
"""The armour fitting sheet: the hero's body parts, taken apart, as flat magenta shapes at the exact
proportions js/render/hero.js draws them (side view, facing right). A painter (SpriteCook) paints a
matched set of armour onto the parts; tools/build_kit.py then keys the magenta out and cuts the
pieces, with the joints as anchors.  Usage: python3 tools/kit_template.py OUT_DIR
Writes template_A.png (plate, mail, leather), template_B.png (cloth: a shorter bodice and a robe skirt)."""
import math, sys
from PIL import Image, ImageDraw

S = 20.0                                                 # px per body unit (the hero is 62 units tall): a 2048 px sheet
SS = 4                                                   # supersample
H = 62.0
R = H * 0.101                                            # head radius
TW, TH = 16.3, H * 0.325                                 # torso width and shoulder-to-hip height
ARMW, LEGW = H * 0.088, H * 0.118
ARM, LEG = H * 0.36 / 2, H * 0.47 / 2
FW = LEGW * 1.04
SIZE = 102.4                                             # sheet side in units
FILL, LINE = (255, 0, 255, 255), (150, 0, 150, 255)

# where each part sits on the sheet (units): the part's own origin
POS = {
    'helm': (19, 24), 'pauldron': (50, 22), 'torso': (82, 9),
    'uarm': (10, 46), 'fore': (28, 46), 'thigh': (47, 45), 'shin': (66, 46), 'foot': (86, 56),
    'skirt': (30, 67),
}
# the cut boxes (units): everything painted inside a box belongs to its part
BOX = {
    'helm': (1, 1, 37, 41), 'pauldron': (38, 4, 63, 41), 'torso': (64, 1, 101.4, 41),
    'uarm': (1, 41.6, 19, 65), 'fore': (19.6, 41.6, 37, 65), 'thigh': (37.6, 41.6, 56.4, 65), 'shin': (57, 41.6, 75.4, 65), 'foot': (76, 41.6, 101.4, 65),
    'skirt': (4, 65.6, 56, 101.4),
}


def quad(p0, p1, p2, n=16):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in [i / n for i in range(1, n + 1)]]


def cubic(p0, p1, p2, p3, n=20):
    out = []
    for i in range(1, n + 1):
        t = i / n; a = (1 - t) ** 3; b = 3 * (1 - t) ** 2 * t; c = 3 * (1 - t) * t * t; d = t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out


def arc(cx, cy, r, a0, a1, n=28):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cy + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def limb(length, w1, wm, w2):
    """hero.js muscle(): from (0,0) down to (0,length), swelling to wm before the middle."""
    my = length * 0.42; c = max(wm - (w1 + w2) / 4, wm * 0.5)
    pts = [(-w1 / 2, 0)] + quad((-w1 / 2, 0), (-c, my), (-w2 / 2, length))
    pts += arc(0, length, w2 / 2, math.pi, 0)
    pts += quad((w2 / 2, length), (c, my), (w1 / 2, 0))
    pts += arc(0, 0, w1 / 2, 0, -math.pi)
    return pts


def head():
    r = R
    pts = arc(0, 0, r, -0.12, -0.12 - (2 * math.pi - 2.57), 40)           # brow, crown, nape
    pts += quad(pts[-1], (-r * 0.25, r * 0.9), (r * 0.35, r))
    pts += quad(pts[-1], (r * 0.75, r * 1.02), (r * 0.88, r * 0.7))
    pts += [(r * 0.93, r * 0.42)]
    pts += quad(pts[-1], (r * 1.24, r * 0.36), (r * 1.06, r * 0.02))
    pts += [(r * 0.99, -r * 0.14)]
    return pts


def torso(robe):
    tw, th = TW, TH; bx, fx = -tw * 0.47, tw * 0.465
    p = [(bx + tw * 0.03, 4)]
    p += quad(p[-1], (-tw * 0.22, -3.5), (tw * 0.1, -2.5))
    p += quad(p[-1], (fx + tw * 0.03, -0.5), (fx, th * 0.3))
    p += quad(p[-1], (fx - tw * 0.03, th * 0.64), (tw * 0.37, th * 0.84))
    if robe:
        p += quad(p[-1], (tw * 0.4, th - 3), (tw * 0.4, th + 1.8)); p += [(-tw * 0.41, th + 1.8)]
    else:
        p += quad(p[-1], (tw * 0.43, th - 1), (tw * 0.45, th + 6)); p += [(-tw * 0.45, th + 6)]
    p += quad(p[-1], (-tw * 0.41, th * 0.84), (-tw * 0.39, th * 0.66))
    p += quad(p[-1], (bx - tw * 0.02, th * 0.3), (bx + tw * 0.03, 4))
    return p


def foot():
    f = FW
    p = [(-f * 0.34, -f * 0.36)]
    p += cubic(p[-1], (-f * 0.52, -f * 0.12), (-f * 0.56, f * 0.3), (-f * 0.4, f * 0.45))
    p += [(f * 0.76, f * 0.45)]
    p += cubic(p[-1], (f * 1.08, f * 0.45), (f * 1.12, f * 0.1), (f * 0.84, f * 0.02))
    p += cubic(p[-1], (f * 0.58, -f * 0.05), (f * 0.36, -f * 0.15), (f * 0.26, -f * 0.38))
    return p


def skirt():
    tw = TW; L = 28.2
    p = [(-tw * 0.41, 0), (tw * 0.4, 0)]
    p += quad(p[-1], (tw * 0.62, L * 0.55), (tw * 0.74, L))
    p += quad(p[-1], (0, L + 1.6), (-tw * 0.78, L))
    p += quad(p[-1], (-tw * 0.6, L * 0.55), (-tw * 0.41, 0))
    return p


def build(cloth):
    px = int(SIZE * S)
    im = Image.new('RGBA', (px * SS, px * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    k = S * SS

    def poly(name, pts, line=True):
        ox, oy = POS[name]
        q = [((ox + x) * k, (oy + y) * k) for x, y in pts]
        d.polygon(q, fill=FILL)
        if line: d.line(q + [q[0]], fill=LINE, width=int(0.22 * k), joint='curve')

    def stroke(name, pts, w=0.2):
        ox, oy = POS[name]
        d.line([((ox + x) * k, (oy + y) * k) for x, y in pts], fill=LINE, width=int(w * k), joint='curve')

    def dot(name, x, y, r):
        ox, oy = POS[name]
        d.ellipse([(ox + x - r) * k, (oy + y - r) * k, (ox + x + r) * k, (oy + y + r) * k], fill=LINE)

    r = R
    # head: a neck stub, then the profile with an eye, a brow, a mouth and an ear so it reads as facing right
    poly('helm', [(-0.6 - 2.3, 3.2), (-0.6 + 2.2, 3.2), (-0.4 + 2.3, 10.5), (-0.8 - 2.3, 10.5)])
    poly('helm', head())
    dot('helm', r * 0.6, -r * 0.05, r * 0.13)
    stroke('helm', [(r * 0.34, -r * 0.3)] + quad((r * 0.34, -r * 0.3), (r * 0.58, -r * 0.42), (r * 0.84, -r * 0.28)), 0.3)
    stroke('helm', [(r * 0.6, r * 0.66)] + quad((r * 0.6, r * 0.66), (r * 0.74, r * 0.7), (r * 0.86, r * 0.63)))
    stroke('helm', arc(-r * 0.12, r * 0.14, r * 0.2, -1.2, 1.6))
    # shoulder: the ball of the joint and the top of the arm below it
    poly('pauldron', [(-2.9, 0), (2.9, 0), (2.7, 8.5), (-2.7, 8.5)])
    poly('pauldron', arc(0, 0, 2.95, 0, 2 * math.pi), line=False)
    stroke('pauldron', arc(0, 0, 2.95, math.pi, 2 * math.pi))
    poly('torso', torso(cloth))
    # where the near arm hangs: the painter puts the arm hole here, and the arm and pauldron cover it
    ox, oy = POS['torso']; sx, sy, sr = TW * 0.05, 3.0, 3.1
    d.ellipse([(ox + sx - sr) * k, (oy + sy - sr) * k, (ox + sx + sr) * k, (oy + sy + sr) * k], outline=LINE, width=int(0.5 * k))
    poly('uarm', limb(ARM, ARMW * 1.06, ARMW * 1.14, ARMW * 0.84))
    poly('fore', limb(ARM, ARMW * 0.88, ARMW * 0.98, ARMW * 0.7))
    u = ARMW
    ox, oy = POS['fore']
    d.ellipse([(ox - u * 0.44) * k, (oy + ARM + u * 0.12 - u * 0.5) * k, (ox + u * 0.44) * k, (oy + ARM + u * 0.12 + u * 0.5) * k], fill=FILL, outline=LINE, width=int(0.22 * k))
    d.ellipse([(ox + u * 0.36 - u * 0.15) * k, (oy + ARM + u * 0.02 - u * 0.27) * k, (ox + u * 0.36 + u * 0.15) * k, (oy + ARM + u * 0.02 + u * 0.27) * k], fill=FILL, outline=LINE, width=int(0.18 * k))
    poly('thigh', limb(LEG, LEGW * 1.04, LEGW * 1.08, LEGW * 0.8))
    poly('shin', limb(LEG * 0.82, LEGW * 0.8, LEGW * 0.9, LEGW * 0.64))
    poly('foot', [(-FW * 0.3, -6.4), (FW * 0.22, -6.4), (FW * 0.26, -FW * 0.3), (-FW * 0.34, -FW * 0.3)])
    poly('foot', foot())
    if cloth: poly('skirt', skirt())
    im = im.resize((px, px), Image.LANCZOS)
    # hard magenta: no soft edge for the painter to smear
    a = im.split()[3].point(lambda v: 255 if v > 127 else 0); im.putalpha(a)
    return im


if __name__ == '__main__':
    out = sys.argv[1]
    for cloth in (False, True):
        im = build(cloth)
        bg = Image.new('RGBA', im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
        bg.convert('RGB').save(f"{out}/template_{'B' if cloth else 'A'}.png")
    print('ok', im.size)
