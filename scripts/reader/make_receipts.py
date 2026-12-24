"""Draw test bills and 'photograph' them: tilt, perspective, creases, shadow, blur, noise, JPEG.

Usage: python make_receipts.py OUT_DIR COUNT [SEED]
Uses fonts that render_glyphs.py never sees, so results are not flattered.
"""
import json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from render_glyphs import HELD_OUT, path

DISHES = """Paneer Tikka|Butter Chicken|Dal Makhani|Butter Naan|Garlic Naan|Jeera Rice|Veg Biryani|Chicken Biryani|Fresh Lime Soda
Kingfisher Premium|Masala Papad|Tomato Soup|Hakka Noodles|Chilli Chicken|Gulab Jamun|Cold Coffee|Mutton Rogan Josh|Tandoori Roti
Old Monk Rum 60ml|Masala Dosa|Filter Coffee|Fish Fry|Peri Peri Fries|Margherita Pizza|Virgin Mojito|Water Bottle|Aloo Gobi
Zucchini Fritters|Lotus Stem Honey|Kung Pao Tofu|Thukpa Bowl|Bao Buns|Quesadilla|Ramen Egg""".replace("\n", "|").split("|")
PLACES = ["The Copper Pot", "Spice Garden", "Cafe Mondegar", "Punjab Grill", "Highway Dhaba", "Blue Tokai"]


def one(job):
    i, out, seed = job
    g = np.random.default_rng(seed * 1000 + i)
    name = HELD_OUT[i % len(HELD_OUT)]
    mono = "consola" in name or "Mono" in name
    cap = 19
    probe = ImageFont.truetype(path(name), 100)
    font = ImageFont.truetype(path(name), round(100 * cap / -probe.getbbox("H", anchor="ls")[1]))
    caps = g.random() < 0.4
    W = 640
    n = int(g.integers(3, 11))
    items, total = [], 0
    for d in g.choice(len(DISHES), n, replace=False):
        q = int(g.choice([1, 1, 1, 2, 3])); r = int(g.integers(4, 120)) * 5
        items.append([DISHES[d].upper() if caps else DISHES[d], q, r * q * 100]); total += r * q
    tax = round(total * 0.025, 2)
    grand = round(total + 2 * tax)
    rows = [("c", PLACES[i % len(PLACES)].upper()), ("c", "12th Main Road, Bangalore"), ("c", "GSTIN: 29ABCDE1234F1Z5"), ("-",),
            ("2", "Bill No: %d" % g.integers(100, 9999), "Table: %d" % g.integers(1, 30)), ("-",),
            ("r", "Item", "Qty", "Rate", "Amount"), ("-",)]
    rows += [("r", a, str(q), "%.2f" % (t / q / 100), "%.2f" % (t / 100)) for a, q, t in items]
    rows += [("-",), ("a", "Sub Total", "%.2f" % total), ("a", "CGST @ 2.5%", "%.2f" % tax), ("a", "SGST @ 2.5%", "%.2f" % tax),
             ("-",), ("a", "Grand Total", "%.2f" % grand), ("c", "Thank you! Visit again")]
    pitch = 34
    H = pitch * (len(rows) + 3)
    im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    d.fontmode = "1" if g.random() < 0.5 else "L"
    y = pitch * 1.7
    for r in rows:
        if r[0] == "c": d.text((W / 2, y), r[1], font=font, fill=255, anchor="ms")
        elif r[0] == "-": d.text((20, y), "-" * int(600 / font.getlength("-")), font=font, fill=255, anchor="ls")
        elif r[0] == "2": d.text((20, y), r[1], font=font, fill=255, anchor="ls"); d.text((390, y), r[2], font=font, fill=255, anchor="ls")
        elif r[0] == "a": d.text((220, y), r[1], font=font, fill=255, anchor="ls"); d.text((620, y), r[2], font=font, fill=255, anchor="rs")
        else:
            d.text((20, y), r[1], font=font, fill=255, anchor="ls"); d.text((370, y), r[2], font=font, fill=255, anchor="rs")
            d.text((495, y), r[3], font=font, fill=255, anchor="rs"); d.text((620, y), r[4], font=font, fill=255, anchor="rs")
        y += pitch
    a = np.asarray(im, np.float32) / 255
    if g.random() < 0.5:  # worn print head: faint patches
        fade = np.asarray(Image.fromarray((g.random((9, 6)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
        a = a * (0.55 + 0.45 * fade)
    paper = 232 - a * g.uniform(120, 190)
    # Creases.
    yy, xx = np.mgrid[0:H, 0:W]
    for _ in range(int(g.integers(0, 4))):
        t = g.uniform(-0.3, 0.3); c = g.uniform(0, H)
        paper -= g.uniform(5, 22) * np.exp(-((yy - c - t * xx) / g.uniform(3, 14)) ** 2)
    # Photo: receipt on a table, seen at an angle.
    s = g.uniform(1.15, 1.7)  # pixels per printed dot; a capital is 22-32 px
    PW, PH = int(W * s * 1.2), int(H * s * 1.15)
    ang = np.radians(g.uniform(-5, 5)); per = g.uniform(-0.06, 0.06, 4)
    cor = np.array([[0, 0], [W, 0], [W, H], [0, H]], float) - [W / 2, H / 2]
    R = np.array([[np.cos(ang), -np.sin(ang)], [np.sin(ang), np.cos(ang)]])
    dst = (cor * (1 + per[:, None])) @ R.T * s + [PW / 2, PH / 2]
    A = []; B = []
    for (X, Y), (u, v) in zip(dst, cor + [W / 2, H / 2]):
        A += [[X, Y, 1, 0, 0, 0, -u * X, -u * Y], [0, 0, 0, X, Y, 1, -v * X, -v * Y]]; B += [u, v]
    k = np.linalg.solve(np.array(A), np.array(B))
    p = Image.fromarray(np.clip(paper, 1, 255).astype(np.uint8)).transform((PW, PH), Image.PERSPECTIVE, k, Image.BICUBIC, fillcolor=0)
    p = np.asarray(p, np.float32)
    tex = np.asarray(Image.fromarray((g.random((PH // 6, PW // 6)) * 255).astype(np.uint8)).resize((PW, PH), Image.BICUBIC), np.float32)
    p = np.where(p == 0, 70 + tex * 0.2, p)
    gy, gx = np.mgrid[0:PH, 0:PW]
    p *= 1 - g.uniform(0, 0.45) * (gx * g.uniform(-1, 1) / PW + gy * g.uniform(0, 1) / PH).clip(0, 1)
    p = Image.fromarray(np.clip(p, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(g.uniform(0.5, 1.5)))
    p = np.asarray(p, np.float32) + g.normal(0, g.uniform(2, 8), (PH, PW))
    f = "%s/bill%02d" % (out, i)
    Image.fromarray(np.clip(p, 0, 255).astype(np.uint8)).save(f + ".jpg", quality=int(g.integers(60, 90)))
    json.dump({"font": name, "items": items, "total": grand * 100, "charges": [round(tax * 100)] * 2}, open(f + ".json", "w"))


if __name__ == "__main__":
    os.makedirs(sys.argv[1], exist_ok=True)
    with Pool(max(2, os.cpu_count() // 2)) as pool:
        pool.map(one, [(i, sys.argv[1], int((sys.argv + [1])[3])) for i in range(int(sys.argv[2]))])
