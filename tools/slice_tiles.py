"""Cut a generated sheet of full-bleed square icons (painted tiles on a black
background, a COLSxROWS grid) into one WebP per tile.

The black gutters are found from columns and rows that are dark across the
whole sheet; if that does not give COLS x ROWS tiles, the sheet is split
evenly. Each tile is trimmed a little at the edges (anti-aliased gutter) and
scaled to SIZE px.

Usage: python3 tools/slice_tiles.py SHEET COLS ROWS OUTDIR name1 name2 ...
Names are given in reading order (row by row); use '-' to skip a cell.
SIZE (env) sets the output size, default 128.
"""
import os
import sys
from PIL import Image

SIZE = int(os.environ.get('SIZE', 128))
DARK = 24       # a pixel this dark (max channel) counts as gutter
GUTTER = 0.96   # a line this dark across the sheet is a gutter
INSET = 0.025   # trim this share of each tile edge


def runs(flags):
    """Spans [a, b) of consecutive False values (content between gutters)."""
    out, start = [], None
    for i, g in enumerate(flags + [True]):
        if not g and start is None:
            start = i
        elif g and start is not None:
            out.append((start, i))
            start = None
    return out


def spans(im, n, axis):
    W, H = im.size
    px = im.load()
    length, across = (W, H) if axis == 0 else (H, W)
    step = max(1, across // 400)
    flags = []
    for i in range(length):
        dark = total = 0
        for j in range(0, across, step):
            r, g, b = px[i, j] if axis == 0 else px[j, i]
            dark += max(r, g, b) < DARK
            total += 1
        flags.append(dark / total >= GUTTER)
    found = [s for s in runs(flags) if s[1] - s[0] > length / n * 0.5]
    if len(found) == n:
        return found, True
    cell = length / n
    return [(round(k * cell), round((k + 1) * cell)) for k in range(n)], False


def main():
    src, cols, rows, outdir, *names = sys.argv[1:]
    cols, rows = int(cols), int(rows)
    im = Image.open(src).convert('RGB')
    xs, okx = spans(im, cols, 0)
    ys, oky = spans(im, rows, 1)
    if not (okx and oky):
        print(f'{os.path.basename(src)}: gutters not found ({okx}, {oky}), split evenly', file=sys.stderr)
    os.makedirs(outdir, exist_ok=True)
    for k, name in enumerate(names):
        if name == '-':
            continue
        (x0, x1), (y0, y1) = xs[k % cols], ys[k // cols]
        side = min(x1 - x0, y1 - y0)  # keep it square, centred
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        half = side * (0.5 - INSET)
        tile = im.crop((round(cx - half), round(cy - half), round(cx + half), round(cy + half)))
        tile = tile.resize((SIZE, SIZE), Image.LANCZOS)
        tile.save(os.path.join(outdir, name + '.webp'), quality=90, method=6)
        print(name, (x0, y0, x1, y1))


if __name__ == '__main__':
    main()
