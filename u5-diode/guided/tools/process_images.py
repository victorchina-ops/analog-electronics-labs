"""Turns the generated PNGs (about 2-4 MB each) into small web images in guided/img/.

What happens to a file is decided by its name:
  hero*.png   the middle band, 1200 px wide WebP (it sits under a dark overlay on the welcome page)
  paper.png   made seamless by mirroring a quarter in both directions, so it repeats with no visible seams
  any other   a vignette: the paper it was drawn on is lifted to pure white, the drawing is trimmed,
              padded to a square and saved as a 360 px WebP. The page lays vignettes over its cards
              with "multiply", and only pure white disappears completely.
The favicon is cut from the vignette named with --favicon (default: the first st-*.png).

usage: python3 guided/tools/process_images.py <folder with the PNGs> [--favicon st-name]
Needs: pip install pillow. The image list and the prompts are in guided/tools/JOBS.md.
"""
import argparse
import sys
from pathlib import Path

from PIL import Image, ImageChops

ap = argparse.ArgumentParser()
ap.add_argument("src", help="folder with the generated PNGs")
ap.add_argument("--favicon", default=None, help="name (without .png) of the vignette to cut the favicon from")
opts = ap.parse_args()
SRC = Path(opts.src)
OUT = Path(__file__).resolve().parent.parent / "img"
WHITE = (255, 255, 255)
fav = opts.favicon


def trim_square(im, size, pad=0.04):
    paper = im.getpixel((3, 3))                 # the flat off-white the vignette was drawn on
    diff = ImageChops.difference(im, Image.new("RGB", im.size, paper)).convert("L").point(lambda v: 255 if v > 18 else 0)
    box = diff.getbbox() or (0, 0, *im.size)
    im = Image.merge("RGB", [ch.point(lambda v, g=255 / max(1, p): min(255, round(v * g))) for ch, p in zip(im.split(), paper)])
    im = im.crop(box)
    side = int(max(im.size) * (1 + 2 * pad))
    sq = Image.new("RGB", (side, side), WHITE)
    sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    return sq.resize((size, size), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
pngs = sorted(SRC.glob("*.png"))
if not pngs:
    sys.exit("no PNG files in " + str(SRC))
for f in pngs:
    im = Image.open(f).convert("RGB")
    if f.stem.startswith("hero"):
        w = 1200
        h = round(im.height * w / im.width)
        im = im.resize((w, h), Image.LANCZOS)
        band = 500
        top = max(0, (h - band) // 2)
        im.crop((0, top, w, min(h, top + band))).save(OUT / f"{f.stem}.webp", quality=66, method=6)
        kind = "hero"
    elif f.stem == "paper":
        q = im.crop((im.width // 4, im.height // 4, im.width // 4 + im.width // 2, im.height // 4 + im.height // 2)).resize((210, 210), Image.LANCZOS)
        tile = Image.new("RGB", (420, 420))
        tile.paste(q, (0, 0))
        tile.paste(q.transpose(Image.FLIP_LEFT_RIGHT), (210, 0))
        tile.paste(q.transpose(Image.FLIP_TOP_BOTTOM), (0, 210))
        tile.paste(q.transpose(Image.ROTATE_180), (210, 210))
        tile.save(OUT / "paper.webp", quality=70, method=6)
        kind = "paper tile"
    else:
        trim_square(im, 360).save(OUT / f"{f.stem}.webp", quality=82, method=6)
        kind = "vignette"
        if fav is None and f.stem.startswith("st-"):
            fav = f.stem
    print(f"{f.name:24s} -> {kind}")

if fav and (SRC / f"{fav}.png").exists():
    trim_square(Image.open(SRC / f"{fav}.png").convert("RGB"), 96).save(OUT / "favicon.png")
    print("favicon from", fav)
print("written to", OUT)
