"""Flat lays for the viewer's image views (web/public/page/flat/<product id>-front.webp / -back.webp): the product pictures AML supplied,
   cut out, background made plain white, trimmed with a margin (no fixed frame: the viewer shows them whole, contained).
   Only verified pictures: T-shirts and long sleeves front + back (the AML email pictures, back below front); green hoodie front (the
   three-product picture) + back (green_hoodie_back.png). Denim and sweatpants front + back (8 Dec 2026): the four-up flat lay sheet the user
   supplied (trousers_flatlays_front_back_2026-12-08.png: jeans front, jeans back, sweatpants front, sweatpants back), see split4() below;
   their earlier fronts (cut from the three-product picture) are kept in references/flat_previous_2026-12-08/. The black and grey hoodies
   have no original flat lay (their cards come from a generated draft sheet), so they get none.
   python3 web/scripts/flats.py      (from the repo root; sources in source/collection/references, not in git)"""
import numpy as np, os
from PIL import Image, ImageFilter
R = "source/collection/references/"; O = "web/public/page/flat/"; os.makedirs(O, exist_ok=True)
T3 = R + "three_products_front.png"
src = {"taupe-tshirt": (R + "chateau_levee_boxy_tee_washed_portabella.png", (0, 190, 898, 550), (0, 550, 898, 910)),
       "blue-tshirt": (R + "nolita_tiger_tee_washed_frost.png", (0, 150, 1054, 545), (0, 545, 1054, 940)),
       "black-longsleeve": (R + "skeleton_ls_jet_black.png", (0, 215, 1010, 612), (0, 612, 1010, 1009)),
       "white-longsleeve": (R + "skeleton_ls_optic_white.png", (0, 200, 1014, 590), (0, 590, 1014, 980)),
       "green-hoodie": (T3, (0, 0, 724, 724), (R + "green_hoodie_back.png", None)),
       }
def cut(f, box, k, side):
    im = Image.open(f).convert("RGB"); im = im.crop(box) if box else im; a = np.asarray(im).astype(float)
    bgc = np.median(np.concatenate([a[:4].reshape(-1, 3), a[-4:].reshape(-1, 3), a[:, :4].reshape(-1, 3), a[:, -4:].reshape(-1, 3)]), 0)      # the picture's own background
    bg = (np.abs(a - bgc).max(2) < (6 if "white" in k else 14))
    g = np.asarray(Image.fromarray((~bg * 255).astype("u1")).filter(ImageFilter.MedianFilter(5))) > 127
    ys, xs = np.where(g); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    c = im.crop((x0, y0, x1 + 1, y1 + 1)); m = Image.fromarray((g[y0:y1 + 1, x0:x1 + 1] * 255).astype("u1")).filter(ImageFilter.GaussianBlur(1.0))
    mg = round(0.06 * max(c.size)); out = Image.new("RGB", (c.width + 2 * mg, c.height + 2 * mg), "white"); out.paste(c, (mg, mg), m)
    out.save(f"{O}{k}-{side}.webp", quality=90, method=6); print(k, side, out.size)
for k, (f, fb, bb) in src.items():
    cut(f, fb, k, "front")
    if bb: cut(bb[0], bb[1], k, "back") if isinstance(bb[0], str) and not isinstance(bb[0], int) else cut(f, bb, k, "back")

# ---- denim and sweatpants, front + back (8 Dec 2026): the supplied sheet already has a plain near-white background (252-255) and clean gaps
# between the four garments. Nothing is redrawn, scaled or resampled: each garment is cut at its own outline box (ink = more than 12 levels
# under white) and placed on one common canvas (the largest box + the same 6 % margin as above, filled with the sheet's own background
# colour), centred across and at its own height in the sheet, so front and back of a garment, and the two garments, share scale and framing.
def split4(f, names):
    im = Image.open(f).convert("RGB"); a = np.asarray(im).astype(int); ink = (255 - a.min(2)) > 12
    bgc = tuple(int(v) for v in np.median(np.concatenate([a[:3].reshape(-1, 3), a[-3:].reshape(-1, 3), a[:, :3].reshape(-1, 3)]), 0))
    cols = ink.any(0); runs = []; i = 0
    while i < len(cols):
        if cols[i]:
            j = i
            while j < len(cols) and cols[j]: j += 1
            if j - i > 50: runs.append((i, j))
            i = j
        else: i += 1
    assert len(runs) == len(names), runs
    boxes = []
    for x0, x1 in runs: ys = np.where(ink[:, x0:x1].any(1))[0]; boxes.append((x0, int(ys.min()), x1, int(ys.max()) + 1))
    W = max(b[2] - b[0] for b in boxes); Hh = max(b[3] for b in boxes) - min(b[1] for b in boxes); mg = round(0.06 * max(W, Hh)); ytop = min(b[1] for b in boxes)
    for (x0, y0, x1, y1), (k, side) in zip(boxes, names):
        out = Image.new("RGB", (W + 2 * mg, Hh + 2 * mg), bgc); out.paste(im.crop((x0, y0, x1, y1)), (mg + (W - (x1 - x0)) // 2, mg + y0 - ytop))
        out.save(f"{O}{k}-{side}.webp", lossless=True, quality=100, method=6); print(k, side, out.size, "garment", (x1 - x0, y1 - y0), "background", bgc)   # lossless: lossy WebP halves the colour resolution and smeared the sweatpants' orange print edges
split4(R + "trousers_flatlays_front_back_2026-12-08.png", [("washed-black-denim", "front"), ("washed-black-denim", "back"), ("black-sweatpants", "front"), ("black-sweatpants", "back")])
