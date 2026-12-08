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

# ---- denim and sweatpants (8 Dec 2026, revised): FRONT = AML's own product photo (the file the pages used before, kept unchanged in
# source/collection/references/flat_previous_2026-12-08/: white, garment 41 px from every edge); BACK = the supplied four-up sheet
# (trousers_flatlays_front_back_2026-12-08.png: jeans front, jeans back, sweatpants front, sweatpants back), a generated illustration, labelled
# as a mockup on the page (products.json flatNotes.back). The sheet's fronts are not used: they differ from AML's photos (print places, cords).
# Each back is cut at its outline box (ink = more than 12 levels under white), scaled DOWN (Lanczos) so the garment is exactly as tall as on
# its front, and placed on a canvas the size of its front, white, at the front's top margin and centred across: front and back of one
# garment share canvas, scale and framing. Lossless WebP (lossy smeared the print edges).
def boxes4(f):
    im = Image.open(f).convert("RGB"); a = np.asarray(im).astype(int); ink = (255 - a.min(2)) > 12
    cols = ink.any(0); runs = []; i = 0
    while i < len(cols):
        if cols[i]:
            j = i
            while j < len(cols) and cols[j]: j += 1
            if j - i > 50: runs.append((i, j))
            i = j
        else: i += 1
    assert len(runs) == 4, runs
    return im, [(x0, int(np.where(ink[:, x0:x1].any(1))[0].min()), x1, int(np.where(ink[:, x0:x1].any(1))[0].max()) + 1) for x0, x1 in runs]
def inkbox(im):
    a = np.asarray(im.convert("RGB")).astype(int); ys, xs = np.where((255 - a.min(2)) > 12); return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
import shutil
PREV = R + "flat_previous_2026-12-08/"
sheet, bx = boxes4(R + "trousers_flatlays_front_back_2026-12-08.png")
for k, back in (("washed-black-denim", bx[1]), ("black-sweatpants", bx[3])):
    shutil.copyfile(PREV + f"{k}-front.webp", f"{O}{k}-front.webp")                      # AML's photo, byte for byte
    fr = Image.open(PREV + f"{k}-front.webp"); fx0, fy0, fx1, fy1 = inkbox(fr)
    g = sheet.crop(back); s_ = (fy1 - fy0) / g.size[1]; assert s_ <= 1, "would upscale"
    g = g.resize((round(g.size[0] * s_), fy1 - fy0), Image.LANCZOS)
    out = Image.new("RGB", fr.size, (255, 255, 255)); out.paste(g, ((fr.size[0] - g.size[0]) // 2, fy0))
    out.save(f"{O}{k}-back.webp", lossless=True, quality=100, method=6)
    print(k, "front", fr.size, "garment", (fx1 - fx0, fy1 - fy0), "| back", out.size, "garment", g.size, "scale %.3f" % s_)
