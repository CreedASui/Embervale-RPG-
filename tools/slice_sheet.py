"""Cut a generated sprite sheet (a regular grid of transparent sprites) into
individual images. Every opaque pixel is assigned to the grid cell its connected
region's centre falls in, so detached bits (embers, sparkles) stay with their
creature, and a neighbour that reaches into the crop is masked out. Each cut then
goes through tools/clean_cut.py (set SOLO=1 for single objects such as weapons). Each sprite is trimmed, scaled so its longest side is at most MAX px,
and saved as WebP.

Usage: python3 tools/slice_sheet.py SHEET.png COLS ROWS OUTDIR name1 name2 ...
Names are given in reading order (row by row); use '-' to skip a cell.
Set MAX (env) to change the longest side, e.g. MAX=128 for item icons.
"""
import os
import sys
from collections import deque
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clean_cut import clean

MAX = int(os.environ.get('MAX', 360))  # MAX=128 for item icons
ALPHA = 24


def main():
    src, cols, rows, outdir, *names = sys.argv[1:]
    cols, rows = int(cols), int(rows)
    im = Image.open(src).convert('RGBA')
    W, H = im.size
    # work on a downscaled alpha mask for speed, then map back
    s = 4
    small = im.resize((W // s, H // s), Image.NEAREST)
    a = small.getchannel('A').load()
    w, h = small.size
    seen = [[False] * w for _ in range(h)]
    cells = {}
    owner = Image.new('L', (w, h), 0)  # which cell each region belongs to (1 + row * cols + col)
    own = owner.load()
    for y in range(h):
        for x in range(w):
            if seen[y][x] or a[x, y] < ALPHA:
                continue
            # flood fill one connected region
            q = deque([(x, y)]); seen[y][x] = True
            pts = []
            while q:
                cx, cy = q.popleft(); pts.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and a[nx, ny] >= ALPHA:
                        seen[ny][nx] = True; q.append((nx, ny))
            if len(pts) < 6:
                continue
            mx = sum(p[0] for p in pts) / len(pts); my = sum(p[1] for p in pts) / len(pts)
            col = min(cols - 1, int(mx / (w / cols))); row = min(rows - 1, int(my / (h / rows)))
            box = cells.setdefault((row, col), [w, h, 0, 0])
            for px, py in pts:
                own[px, py] = 1 + row * cols + col
            xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
            box[0] = min(box[0], min(xs)); box[1] = min(box[1], min(ys))
            box[2] = max(box[2], max(xs)); box[3] = max(box[3], max(ys))
    for i, name in enumerate(names):
        if name == '-':
            continue
        r, c = divmod(i, cols)
        if (r, c) not in cells:
            print('EMPTY CELL for', name); continue
        x0, y0, x1, y1 = cells[(r, c)]
        pad = 2
        rect = (max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + 1 + pad), min(h, y1 + 1 + pad))
        crop = im.crop(tuple(v * s for v in rect))
        # keep this cell's own regions only: a neighbour's limb or glow inside the box is cut away
        mine = owner.crop(rect).point(lambda v, k=1 + r * cols + c: 255 if v == k else 0).filter(ImageFilter.MaxFilter(3)).resize(crop.size, Image.NEAREST)
        alpha = crop.getchannel('A')
        crop.putalpha(Image.composite(alpha, Image.new('L', crop.size, 0), mine))
        crop, _ = clean(crop, solo=os.environ.get('SOLO') == '1')
        bbox = crop.getbbox()
        if bbox:
            crop = crop.crop(bbox)
        k = min(1.0, MAX / max(crop.size))
        if k < 1:
            crop = crop.resize((max(1, round(crop.width * k)), max(1, round(crop.height * k))), Image.LANCZOS)
        crop.save(f'{outdir}/{name}.webp', 'WEBP', quality=88, method=6)
        print(name, crop.size)


if __name__ == '__main__':
    main()
