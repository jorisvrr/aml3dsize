"""Compare two tex-shots.mjs runs: mean and 99th-percentile absolute difference per picture (0-255), and a diff sheet.
   python3 scripts/tex-compare.py <dirA> <dirB> [sheet.jpg]"""
import sys, glob, os
import numpy as np
from PIL import Image
A, B = sys.argv[1], sys.argv[2]; rows = []
for fa in sorted(glob.glob(A + "/*.png")):
    fb = os.path.join(B, os.path.basename(fa))
    if not os.path.exists(fb): print("missing", fb); continue
    a = np.asarray(Image.open(fa).convert("RGB")).astype(float); b = np.asarray(Image.open(fb).convert("RGB")).astype(float)
    if a.shape != b.shape: print("size differs", fa); continue
    d = np.abs(a - b).max(2); print(f"{os.path.basename(fa):40s} mean {d.mean():5.2f}  p99 {np.percentile(d, 99):6.1f}  max {d.max():5.0f}")
    rows.append((a, b, d))
if len(sys.argv) > 3 and rows:
    s = .35; ims = []
    for a, b, d in rows:
        h, w = a.shape[:2]; t = Image.new("RGB", (w * 3, h)); t.paste(Image.fromarray(a.astype(np.uint8)), (0, 0)); t.paste(Image.fromarray(b.astype(np.uint8)), (w, 0)); t.paste(Image.fromarray(np.clip(d * 4, 0, 255).astype(np.uint8)).convert("RGB"), (2 * w, 0)); ims.append(t.resize((int(w * 3 * s), int(h * s))))
    G = Image.new("RGB", (ims[0].width, sum(i.height for i in ims)), "white"); y = 0
    for i in ims: G.paste(i, (0, y)); y += i.height
    G.save(sys.argv[3], quality=85)
