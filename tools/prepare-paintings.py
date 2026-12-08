"""Decode the painting scans into raw RGB for paint-by-number.mjs: softened (a median filter takes out brush and canvas
grain), trimmed of any frame, and scaled to `width` pixels across.

    python -I tools/prepare-paintings.py <folder of jpgs> <out folder> [width]

Each <name>.jpg becomes <name>.rgb (bytes, row by row) and <name>.json ({ "w", "h" })."""
import json, os, sys
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
width = int(sys.argv[3]) if len(sys.argv) > 3 else 320
os.makedirs(out, exist_ok=True)
ASPECT = 1.4  # the drawing pane's width over its height (settings.js PANEL.width / height)
TOP = {'pearl': 0.22, 'sunflowers': 0.12}  # how far down a tall painting the crop starts, of the room there is
for f in sorted(os.listdir(src)):
    if not f.lower().endswith('.jpg'):
        continue
    im = Image.open(os.path.join(src, f)).convert('RGB')
    m = round(min(im.size) * 0.02)  # a frame or the canvas's torn edge, if the scan has one
    im = im.crop((m, m, im.width - m, im.height - m))
    # Taller than the drawing pane (7:5): cropped to it, from where the subject is.
    if im.height > im.width / ASPECT:
        h = round(im.width / ASPECT)
        top = round((im.height - h) * TOP.get(os.path.splitext(f)[0], 0.5))
        im = im.crop((0, top, im.width, top + h))
    big = im.resize((width * 2, round(im.height * width * 2 / im.width)), Image.LANCZOS).filter(ImageFilter.MedianFilter(5))
    small = big.resize((width, round(im.height * width / im.width)), Image.BOX).filter(ImageFilter.MedianFilter(3))
    name = os.path.splitext(f)[0]
    with open(os.path.join(out, name + '.rgb'), 'wb') as fh:
        fh.write(small.tobytes())
    with open(os.path.join(out, name + '.json'), 'w') as fh:
        json.dump({'w': small.width, 'h': small.height}, fh)
    print(name, small.size)
