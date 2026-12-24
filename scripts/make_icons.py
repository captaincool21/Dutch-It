"""Draw every app icon from one shape: a receipt split in two.

Usage: python scripts/make_icons.py   (needs Pillow)
"""
from PIL import Image, ImageDraw

FOREST, DEEP = (22, 56, 50), (5, 31, 32)
PAPER, MINT = (242, 249, 244), (155, 208, 172)
INK_L, INK_R = (44, 107, 87), (22, 56, 50)
BIG = 2048  # draw large, then shrink, for smooth edges


def halves(size, scale):
    """Outlines and print lines of both halves, centred, `scale` = height as a part of the picture."""
    h = size * scale
    w = h * 0.86
    gap, drop = h * 0.055, h * 0.10
    top, left = (size - h) / 2, (size - w) / 2
    body = h - drop
    half = (w - gap) / 2
    tooth = half / 3
    out = []
    for k in range(2):
        x0, y0 = left + k * (half + gap), top + k * drop
        x1, y1 = x0 + half, y0 + body
        r = h * 0.075
        # Rounded only on the outer top corner; torn along the bottom.
        zig = []
        for i in range(3):
            zig += [(x1 - i * tooth - tooth / 2, y1 - tooth * 0.55), (x1 - (i + 1) * tooth, y1)]
        shape = [(x0, y0 + (r if k == 0 else 0)), (x1, y0 + (r if k else 0)), (x1, y1), *zig]
        pad, th = half * 0.24, h * 0.058
        wide = half - 2 * pad
        lines = [(x0 + pad, y0 + body * f, x0 + pad + wide * p, y0 + body * f + th) for f, p in ((0.22, 1), (0.40, 0.62 if k == 0 else 1), (0.58, 1 if k == 0 else 0.62))]
        out.append((x0, y0, x1, r, shape, lines, th, k))
    return out


def logo(size, scale, mono=False):
    im = Image.new("RGBA", (BIG, BIG), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for x0, y0, x1, r, shape, lines, th, k in halves(BIG, scale):
        paper = (255, 255, 255) if mono else (MINT if k else PAPER)
        ink = (0, 0, 0, 0) if mono else (INK_R if k else INK_L)
        d.polygon(shape, fill=paper)
        d.rounded_rectangle((x0, y0, x1, y0 + 2 * r), r, fill=paper, corners=(k == 0, k == 1, False, False))
        for box in lines:
            d.rounded_rectangle(box, th / 2, fill=ink)
    return im.resize((size, size), Image.LANCZOS)


def on(colour, size, scale):
    im = Image.new("RGBA", (size, size), (*colour, 255))
    im.alpha_composite(logo(size, scale))
    return im


A = "assets/images/"
on(FOREST, 1024, 0.60).convert("RGB").save(A + "icon.png")
on(FOREST, 512, 0.60).convert("RGB").save("docs/play-store-icon.png")
# Android may crop to a circle: only the middle 61% is always visible.
logo(1024, 0.42).save(A + "android-icon-foreground.png")
logo(1024, 0.42, mono=True).save(A + "android-icon-monochrome.png")
logo(1024, 0.92).save(A + "splash-icon.png")
fav = Image.new("RGBA", (384, 384), (0, 0, 0, 0))
ImageDraw.Draw(fav).rounded_rectangle((0, 0, 383, 383), 84, fill=FOREST)
fav.alpha_composite(logo(384, 0.68))
fav.resize((48, 48), Image.LANCZOS).save(A + "favicon.png")
