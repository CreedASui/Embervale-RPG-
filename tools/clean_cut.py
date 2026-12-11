"""Clean cut for painted sprites: remove the stray bits that float beside a sprite.

A sliced or background-removed painting often keeps faint specks and small
detached scraps around the object. They are invisible on a flat background and
show as soon as the sprite glows (weapon quality glow) or sits in an icon frame.
This keeps the main shape and every detached part that is a real part of the
object (at least KEEP of the main shape's area), and clears the rest.

Usage: python3 tools/clean_cut.py [--keep 0.03] [--solo] [--check] FILE...
  --keep F   detached parts smaller than F x the largest part are removed (default 0.03)
  --solo     keep only the largest part (single objects: weapons, shields)
  --check    report only, change nothing; exit 1 if any file has strays
Needs Pillow, numpy and scipy.
"""
import sys
from PIL import Image
import numpy as np
from scipy import ndimage

FAINT = 6  # alpha at or below this is treated as empty


def clean(im, keep=0.03, solo=False):
    """Return (cleaned RGBA image, number of stray pixels removed).

    Only detached scraps count as strays; the faint fringe around the shape
    (alpha <= FAINT) is cleared along with them but is not reported.
    """
    arr = np.array(im.convert('RGBA'))
    a = arr[:, :, 3]
    mask = a > FAINT
    removed = 0
    lab, k = ndimage.label(mask, structure=np.ones((3, 3)))
    if k > 1:
        sizes = ndimage.sum(mask, lab, range(1, k + 1))
        big = sizes.max()
        # a part counts by its solid pixels, so a wide faint smudge does not pass for a real piece
        solid = ndimage.sum(a > 96, lab, range(1, k + 1))
        ok = np.zeros(k + 1, bool)
        for i in range(k):
            ok[i + 1] = sizes[i] == big if solo else (sizes[i] == big or (sizes[i] >= keep * big and solid[i] >= 0.5 * sizes[i]))
        drop = mask & ~ok[lab]
        removed += int(drop.sum())
        mask &= ~drop
    arr[~mask] = 0
    return Image.fromarray(arr, 'RGBA'), removed


def trim(im, pad=1):
    box = im.getchannel('A').getbbox()
    if not box:
        return im
    x0, y0, x1, y1 = box
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def main():
    args = sys.argv[1:]
    keep, solo, check = 0.03, False, False
    files = []
    while args:
        x = args.pop(0)
        if x == '--keep': keep = float(args.pop(0))
        elif x == '--solo': solo = True
        elif x == '--check': check = True
        else: files.append(x)
    bad = 0
    for f in files:
        im = Image.open(f)
        out, n = clean(im, keep, solo)
        if not n:
            continue
        bad += 1
        print(f'{f}: {n} stray px' + ('' if check else ' removed'))
        if not check:
            if f.lower().endswith('.webp'): out.save(f, 'WEBP', quality=95, method=6)
            else: out.save(f)
    print(f'{bad} of {len(files)} files had strays')
    sys.exit(1 if check and bad else 0)


if __name__ == '__main__':
    main()
