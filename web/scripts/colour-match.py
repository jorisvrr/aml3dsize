"""Measured colours of colour-match.mjs pictures against the AML photos (median of a flat front patch, sRGB 0-255), and the colour
   multipliers that would close the gap (linear light, per channel).   python3 web/scripts/colour-match.py <outdir> [looks as JSON]"""
import sys, json, numpy as np
from PIL import Image
out = sys.argv[1]; P = json.load(open(f"{out}/points.json"))
# reference medians: flat, evenly lit front areas of the original product photos (source/collection/references), measured once
REF = {"green-hoodie": (27, 62, 50), "blue-tshirt": (180, 195, 228), "taupe-tshirt": (145, 125, 121), "white-longsleeve": (235, 237, 238), "black-longsleeve": (34, 33, 33), "black-hoodie": (35, 35, 35)}
INK = {"blue-tshirt": (120, 59, 71), "green-hoodie": (215, 160, 68)}
lin = lambda c: np.where(np.array(c) / 255 <= .04045, np.array(c) / 255 / 12.92, ((np.array(c) / 255 + .055) / 1.055) ** 2.4)
looks = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
for k, v in P.items():
    a = np.asarray(Image.open(f"{out}/{k}.png").convert("RGB")).astype(float); x, y = map(int, v["belly"])
    patch = a[y - 18:y + 18, x - 18:x + 18].reshape(-1, 3); med = np.median(patch, 0)
    line = f"{k:18s} render {med.round()} ref {REF.get(k)}"
    if k in REF: f = lin(REF[k]) / np.maximum(lin(med), 1e-4); line += f"  x{f.round(3)}" + (f" -> {(np.array(looks[k]['color']) * f).round(3).tolist()}" if k in looks else "")
    if k in INK:
        x, y = map(int, v["chest"]); c = a[y - 30:y + 30, x - 45:x + 45].reshape(-1, 3); ink = c[(c[:, 0] - c[:, 2]) > 15]
        if len(ink) > 20: im = np.median(ink, 0); fi = lin(INK[k]) / np.maximum(lin(im), 1e-4); line += f"\n{'':18s} ink {im.round()} ref {INK[k]} n {len(ink)} x{fi.round(3)}" + (f" -> {(np.array(looks[k]['ink']) * fi).round(3).tolist()}" if k in looks else "")
    print(line)
