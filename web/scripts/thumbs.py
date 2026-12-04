"""Flat-lay cards for "You may also like" (web/public/page/thumbs/<product id>.webp): the front view cut from each product picture,
   background made plain white, all in one frame (800 x 1000, garment inside 660 x 720, centred).  python3 web/scripts/thumbs.py <sheet.png>
   T-shirts and long sleeves: the original AML product pictures in source/collection/references (not in git).
   Hoodies: no original flat lay of either hoodie exists here; their cards come from the six-product presentation sheet (a generated
   draft, given as argument), until original flat lays are supplied. Green hoodie, washed black denim and black sweatpants: the original
   three-product picture (source/collection/references/three_products_front.png). Without the sheet argument the hoodies are skipped.
   python3 web/scripts/thumbs.py [sheet.png] [id,id,...]"""
import sys
from PIL import Image, ImageFilter
import numpy as np
R = "source/collection/references/"; SHEET = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].endswith(".png") else None; ONLY = sys.argv[-1].split(",") if len(sys.argv) > 1 and not sys.argv[-1].endswith(".png") else None
src = {"blue-tshirt": (R + "nolita_tiger_tee_washed_frost.png", (0, 150, 1054, 545)),
       "taupe-tshirt": (R + "chateau_levee_boxy_tee_washed_portabella.png", (0, 190, 898, 550)),
       "white-longsleeve": (R + "skeleton_ls_optic_white.png", (0, 200, 1014, 590)),
       "black-longsleeve": (R + "skeleton_ls_jet_black.png", (0, 215, 1010, 612)),
       "black-hoodie": (SHEET, (0, 0, 512, 512)), "grey-hoodie": (SHEET, (512, 0, 1024, 512)),
       "green-hoodie": (R + "three_products_front.png", (0, 0, 724, 724)), "washed-black-denim": (R + "three_products_front.png", (724, 0, 1448, 724)),
       "black-sweatpants": (R + "three_products_front.png", (1448, 0, 2172, 724))}
W, H = 800, 1000; BOX = (660, 720)
for k, (f, box) in src.items():
    if f is None or (ONLY and k not in ONLY): continue
    im = Image.open(f).convert("RGB").crop(box); a = np.asarray(im).astype(float)
    bg = (a.min(2) > (249 if "white" in k else 236)) & (a.max(2) - a.min(2) < 12)
    g = np.asarray(Image.fromarray((~bg * 255).astype("u1")).filter(ImageFilter.MedianFilter(5))) > 127
    ys, xs = np.where(g); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    c = im.crop((x0, y0, x1 + 1, y1 + 1)); m = Image.fromarray((g[y0:y1 + 1, x0:x1 + 1] * 255).astype("u1")).filter(ImageFilter.GaussianBlur(1.2))
    s = min(BOX[0] / c.width, BOX[1] / c.height); c = c.resize((round(c.width * s), round(c.height * s)), Image.LANCZOS); m = m.resize(c.size, Image.LANCZOS)
    out = Image.new("RGB", (W, H), "white"); out.paste(c, ((W - c.width) // 2, (H - c.height) // 2), m)
    out.save(f"web/public/page/thumbs/{k}.webp", quality=88, method=6); print(k, c.size)
