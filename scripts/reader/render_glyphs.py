"""Draw every character in many fonts, roughed up the way a bill photo is.

Usage: python render_glyphs.py OUT_DIR
Writes glyphs.bin (uint8, N x 42 x 56) and labels.json. Only used to rebuild
src/lib/vision/model.ts; fonts themselves are never shipped.
"""
import json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,-/:()&%@*'#+=!\u20b9"
FONTS = """arial arialbd ariali cour courbd lucon lucon l_10646 micross tahoma tahomabd calibri calibrib segoeui
segoeuib trebuc trebucbd times timesbd georgia bahnschrift framd corbel Candara cambriab LTYPE LTYPEB LTYPE OCRAEXT
OCRAEXT GOTHIC GOTHICB FRABK FRAMDCN ARIALN ARIALNB GIL_____ LSANS LSANSD simsunb ebrima CascadiaCode REFSAN ROCK
SCHLBKB CENTURY malgun BKANT TCM_____ cour courbd lucon""".split()
# Never used here, so the accuracy test can use them: see make_receipts.py
HELD_OUT = ["consola", "consolab", "CascadiaMono", "verdana", "FRADMCN", "leelawui"]
CAP, TOP, ROWS, COLS, PER = 24, 9, 42, 56, 9
BIG = 60


def path(name):
    for ext in (".ttf", ".TTF", ".ttc"):
        p = "C:/Windows/Fonts/" + name + ext
        if os.path.exists(p):
            return p
    raise SystemExit("missing font " + name)


def work(job):
    index, name = job
    rng = np.random.default_rng(1000 + index)
    probe = ImageFont.truetype(path(name), 200)
    b = probe.getbbox("H", anchor="ls")
    font = ImageFont.truetype(path(name), round(200 * BIG / -b[1]))
    out, labels = [], []
    blank = bytes(font.getmask("\uffff"))
    for ci, ch in enumerate(CHARS):
        if ord(ch) > 127 and bytes(font.getmask(ch)) == blank:
            continue  # this font has no rupee sign
        x0, y0, x1, y1 = font.getbbox(ch, anchor="ls")
        w, h = x1 - x0 + 40, BIG * 2
        big = Image.new("L", (w, h), 0)
        ImageDraw.Draw(big).text((20 - x0, BIG + 30), ch, font=font, fill=255, anchor="ls")
        for _ in range(PER):
            sx = rng.uniform(0.68, 1.15)
            im = big
            if ch == "0" and rng.random() < 0.4:  # some printers slash or dot their zeros
                im = big.copy()
                d = ImageDraw.Draw(im)
                mx, my, t = w / 2, BIG + 30 - BIG / 2, int(rng.integers(5, 10))
                if rng.random() < 0.7:
                    dx, dy = (x1 - x0) * rng.uniform(0.22, 0.42), BIG * rng.uniform(0.2, 0.4)
                    d.line((mx - dx, my + dy, mx + dx, my - dy), fill=255, width=t)
                else:
                    d.ellipse((mx - t * 0.8, my - t * 1.2, mx + t * 0.8, my + t * 1.2), fill=255)
            if rng.random() < 0.55:  # thermal printer: a coarse grid of dots
                cap = rng.uniform(15, 22)
                im = im.resize((max(3, round(w * sx * cap / BIG)), round(h * cap / BIG)), Image.BOX)
                t = rng.uniform(70, 150)
                im = im.point(lambda v: 255 if v > t else 0)
            elif rng.random() < 0.4:
                im = im.filter(ImageFilter.MaxFilter(3) if rng.random() < 0.6 else ImageFilter.MinFilter(3))
            cap = rng.uniform(8.5, 30)  # size of a capital in the photo
            pw, ph = max(3, round(w * sx * cap / BIG)), round(h * cap / BIG)
            im = im.resize((pw, ph), Image.BILINEAR if im.width < pw else Image.BOX)
            im = im.filter(ImageFilter.GaussianBlur(rng.uniform(0.25, 0.4 + cap * 0.035)))
            a = np.asarray(im, np.float32) * rng.uniform(0.5, 1)
            a = np.clip(a + rng.normal(0, rng.uniform(1, 13), a.shape), 0, 255)
            im = Image.fromarray(a.astype(np.uint8))
            # Redraw at the standard line size, with the errors a real line fit makes.
            s = CAP / cap * rng.uniform(0.93, 1.07)
            base = (BIG + 30) * cap / BIG
            shear = rng.normal(0, 0.025)
            slant = rng.normal(0, 0.03)
            dy = rng.normal(0, 0.8)
            cx, ox = pw / 2, COLS / 2
            im = im.transform((COLS, ROWS), Image.AFFINE,
                              (1 / s, slant / s, cx - ox / s - slant * (TOP + CAP) / s,
                               shear / s, 1 / s, base - (TOP + CAP + dy) / s - shear * ox / s), Image.BILINEAR)
            a = np.asarray(im, np.float32)
            peak = max(30.0, float(np.quantile(a[a > 0.35 * a.max()], 0.8)) if a.max() > 0 else 255)
            out.append(np.clip(a * 255 / peak, 0, 255).astype(np.uint8))
            labels.append(ci)
    return np.stack(out), labels


if __name__ == "__main__":
    dest = sys.argv[1]
    os.makedirs(dest, exist_ok=True)
    with Pool(max(2, os.cpu_count() // 2)) as pool:
        parts = pool.map(work, list(enumerate(FONTS)))
    np.concatenate([p[0] for p in parts]).tofile(dest + "/glyphs.bin")
    json.dump({"chars": CHARS, "labels": sum((p[1] for p in parts), [])}, open(dest + "/labels.json", "w"))
    print(sum(len(p[1]) for p in parts), "glyphs")
