"""Turn a SpriteCook animation spritesheet (N equal frames laid out left to
right) into a compact game sheet: every frame is cropped to the union of all
frames' opaque bounds, so the creature stays registered from frame to frame,
then scaled so the sheet is at most MAXH px tall and saved as WebP.

Usage: python3 tools/anim_sheet.py SHEET FRAMES OUT.webp MAXH [FIRST LAST]
FIRST..LAST (inclusive) keeps only part of the sheet, for generated cycles
whose first frames are a standing start rather than part of the loop.
Prints one line of JSON metadata, used by js/render/anims.js:
  f   frame count
  bh  height of the first kept frame's opaque bounds (the sprite's display
      height is matched to it)
  by  bottom of the first kept frame's opaque bounds (the feet line)
  cx  horizontal centre of the first kept frame's opaque bounds
All are in the output sheet's pixels; each frame is the sheet's width / f.
"""
import json
import sys
from PIL import Image

ALPHA = 40


def bbox(im):
    return im.getchannel('A').point(lambda v: 255 if v >= ALPHA else 0).getbbox()


def main():
    src, frames, out, maxh, *rng = sys.argv[1:]
    frames, maxh = int(frames), int(maxh)
    sheet = Image.open(src).convert('RGBA')
    fw = sheet.width // frames
    fh = sheet.height
    first, last = (int(rng[0]), int(rng[1])) if rng else (0, frames - 1)
    cells = [sheet.crop((i * fw, 0, (i + 1) * fw, fh)) for i in range(first, last + 1)]
    frames = len(cells)
    boxes = [bbox(c) for c in cells]
    x0 = min(b[0] for b in boxes if b); y0 = min(b[1] for b in boxes if b)
    x1 = max(b[2] for b in boxes if b); y1 = max(b[3] for b in boxes if b)
    pad = 2
    x0 = max(0, x0 - pad); y0 = max(0, y0 - pad); x1 = min(fw, x1 + pad); y1 = min(fh, y1 + pad)
    cw, ch = x1 - x0, y1 - y0
    k = min(1.0, maxh / ch)
    ow, oh = max(1, round(cw * k)), max(1, round(ch * k))
    outim = Image.new('RGBA', (ow * frames, oh))
    for i, c in enumerate(cells):
        fr = c.crop((x0, y0, x1, y1))
        if k < 1:
            fr = fr.resize((ow, oh), Image.LANCZOS)
        outim.paste(fr, (i * ow, 0))
    outim.save(out, 'WEBP', quality=82, method=6)
    b = boxes[0]
    meta = {
        'f': frames,
        'bh': round((b[3] - b[1]) * k, 1),
        'by': round((b[3] - y0) * k, 1),
        'cx': round(((b[0] + b[2]) / 2 - x0) * k, 1),
    }
    print(json.dumps(meta))


if __name__ == '__main__':
    main()
