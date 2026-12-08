"""Flat lays for the viewer's image views (web/public/page/flat/<product id>-front.webp / -back.webp): the product pictures AML supplied,
   cut out, background made plain white, trimmed with a margin (no fixed frame: the viewer shows them whole, contained).
   Only verified pictures: T-shirts and long sleeves front + back (the AML email pictures, back below front); green hoodie front (the
   three-product picture) + back (green_hoodie_back.png); denim and sweatpants front (three-product picture), no back supplied. The black
   and grey hoodies have no original flat lay (their cards come from a generated draft sheet), so they get none.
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
       "washed-black-denim": (T3, (724, 0, 1448, 724), None), "black-sweatpants": (T3, (1448, 0, 2172, 724), None)}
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
