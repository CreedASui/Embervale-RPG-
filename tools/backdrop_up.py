#!/usr/bin/env python3
"""The sky above a backdrop: assets/bg/<name>_up.webp, a painted continuation of the scene upward.

The view rises on high ledges and looks over the top of a backdrop. What it sees there is outpainted
with SpriteCook from the backdrop itself, in two steps:

  python3 tools/backdrop_up.py canvas <name> <out.png>
      A 2048x1152 canvas: the backdrop's top 600 rows along the bottom, flat grey above. Upload it
      (create_asset_upload) and edit it (edit_asset_id, 2K, 16:9, background included) with a prompt
      that paints the grey as more of the same scene and leaves the lower part as it is.

  python3 tools/backdrop_up.py cut <name> <result.png> [--band 56] [--rows 340] [--lap N] [--out file.webp]
      Cuts the new painting out of the result: `rows` rows above the backdrop's top edge, plus the rows
      that lie over the backdrop's first rows. The result repaints those too, nearly the same; it covers
      the first `lap` of them outright and then fades out across `band` rows (alpha falling to nothing),
      so the game cross-fades the two paintings where they agree best. Without --lap the band with
      the smallest difference is found. The result is lined up with the backdrop first (a whole-pixel
      shift, measured on the rows both share), and the cut is refused when the two differ too much to
      join. It prints the overlap (lap + band) to enter under the backdrop's name in BG_UP
      (js/render/scenery.js).

The image is as wide as the backdrop (1920) and <rows + lap + band> tall. Nothing is stretched: the result
is scaled uniformly from 2048 to 1920 wide, shifted and cropped.
"""
import sys
import numpy as np
from PIL import Image

W, H = 1920, 1080
KEEP = 600            # backdrop rows on the canvas
CW, CH = 2048, 1152   # the canvas, and the size of a 2K 16:9 result
NEW = H - KEEP        # rows of new painting in a result scaled back to 1920 wide
MAXLAP = 160          # the most backdrop rows a result may cover before its cross-fade


def backdrop(name, root='.'):
    im = Image.open(f'{root}/assets/bg/{name}.webp').convert('RGB')
    assert im.size == (W, H), im.size
    return im


def canvas(name, out):
    ctx = backdrop(name).crop((0, 0, W, KEEP)).resize((CW, round(KEEP * CW / W)), Image.LANCZOS)
    cv = Image.new('RGB', (CW, CH), (128, 128, 128))
    cv.paste(ctx, (0, CH - ctx.size[1]))
    cv.save(out)


def shift_between(real, res, span=200, reach=14):
    """Whole-pixel (dx, dy) that lays the result on the backdrop: real row r is result row NEW + r - dy.
    The smallest mean difference over the rows both share, searched down, then across, then down again."""
    a = real[:span].mean(axis=2)
    def score(dx, dy):
        b = res[NEW - dy:NEW - dy + span].mean(axis=2)
        if dx:
            b = np.roll(b, dx, axis=1)
        return float(np.abs(a[:, reach:-reach] - b[:, reach:-reach]).mean())
    dx = dy = 0
    for axis in 'yxy':
        if axis == 'y':
            dy = min(range(-reach, reach + 1), key=lambda v: (score(dx, v), abs(v)))
        else:
            dx = min(range(-reach, reach + 1), key=lambda v: (score(v, dy), abs(v)))
    return dx, dy


def cut(name, result, band=56, rows=340, lap=None, out=None, force=False):
    real = np.asarray(backdrop(name)).astype(np.float32)
    res = Image.open(result).convert('RGB')
    if res.size != (W, H):
        res = res.resize((W, H), Image.LANCZOS)
    res = np.asarray(res).astype(np.float32)
    dx, dy = shift_between(real, res)
    if max(abs(dx), abs(dy)) >= 14:
        if not force:
            sys.exit(f'{name}: the result is {dx},{dy} px or more off the backdrop: not a continuation of it')
        dx = dy = 0
    top = NEW - dy - rows                      # first result row kept
    if top < 0:
        sys.exit(f'{name}: only {NEW - dy} new rows, {rows} wanted')
    if dx:
        res = np.roll(res, dx, axis=1)         # a few columns wrap at one edge: repeat the edge column there
        edge = slice(0, dx) if dx > 0 else slice(dx, None)
        res[:, edge] = res[:, [dx if dx > 0 else dx - 1]]
    # where to cross-fade: the band of rows where the result's own repaint of the backdrop is closest to
    # it. Above the band the result covers the backdrop's first `lap` rows outright (the same scene,
    # repainted), so a banner or a bough the edge cut through is whole, and the fade falls where the two agree.
    rowdiff = np.abs(res[NEW - dy:NEW - dy + MAXLAP + band] - real[:MAXLAP + band]).mean(axis=(1, 2))
    cost = {v: rowdiff[v:v + band].mean() + 0.02 * v for v in range(0, MAXLAP + 1, 4)}
    auto = min(cost, key=cost.get)
    if lap is None:
        lap = auto
    over = lap + band
    ext = res[top:top + rows + over]
    diff = rowdiff[lap:lap + band].mean()
    print(f"{name}: shift {dx},{dy}  lap {lap} (best {auto})  difference in the band {diff:.1f}  (at the edge {rowdiff[:band].mean():.1f})  ->  BG_UP {name}: {over}")
    if diff > 30 and not force:
        sys.exit(f'{name}: the shared rows differ too much ({diff:.1f}) to cross-fade')
    # alpha: solid down to the band, then falling to nothing across it (smoothstep)
    t = (np.arange(band) + 0.5) / band
    a = np.ones(rows + over, np.float32)
    a[rows + lap:] = 1 - t * t * (3 - 2 * t)
    rgba = np.dstack([np.clip(ext, 0, 255), np.repeat(a[:, None] * 255, W, axis=1)]).astype(np.uint8)
    out = out or f'assets/bg/{name}_up.webp'
    Image.fromarray(rgba, 'RGBA').save(out, 'WEBP', quality=86, method=6, exact=True)
    return over


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    opt = {}
    av = sys.argv[1:]
    for i, a in enumerate(av):
        if a.startswith('--') and a != '--force':
            opt[a[2:]] = av[i + 1]
    args = [a for a in args if a not in opt.values()]
    if len(args) == 3 and args[0] == 'canvas':
        canvas(args[1], args[2])
    elif len(args) == 3 and args[0] == 'cut':
        cut(args[1], args[2], int(opt.get('band', 56)), int(opt.get('rows', 340)), int(opt['lap']) if 'lap' in opt else None, opt.get('out'), '--force' in av)
    else:
        sys.exit(__doc__)
