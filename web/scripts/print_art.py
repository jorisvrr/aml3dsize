"""Print artwork for the collection tees and longsleeves (white on black, as print_chest / print_back; textile.js setPrints thresholds at 0.5).
   python3 web/scripts/print_art.py            (from the repo root)

   print_chateau.webp     'Washed Portabella' Château À Main Levée front print. No original artwork file was supplied: lifted from the
                          sharper front picture the user supplied (source/collection/references/chateau_levee_boxy_tee_washed_portabella_front_hr.jpg,
                          print ~406 x 177 px; the email picture has it at ~126 x 51 px; the crop the user sent of the original is the same picture).
                          Edge on the 50 % line between ink and shirt, only specks smaller than the letters cleaned, nothing drawn or retyped.
   print_chest_skel.webp  Nolita Tiger *Skeleton* longsleeves (chest), and
   print_back_skel.webp   (source of print_sleeve_skel, both sleeves): the skeleton artwork itself was not supplied either (the product pictures show it at ~60-110 px).
                          It is the outline of the supplied tiger artwork (print_chest / print_back = AML-Hoodie-Kit chest and back decals):
                          the inner edge of every filled shape, so the tiger, stripes and lettering are the supplied ones, drawn as lines
                          as in the pictures. An approximation of the skeleton print, not AML's file."""
import numpy as np, os
from PIL import Image, ImageFilter
T = "web/public/live/tex/"; R = "source/collection/references/"

# --- Château: from the product picture (the sharpest available: the front picture the user supplied, ~406 x 177 px for the print)
# Edges where the picture is halfway between ink and shirt (the 50 % line: no thickening); only noise smaller than the letters is cleaned:
# light specks inside the ink (the wash) are filled and dark specks outside removed, both under 6 px^2 at source size (accents and i-dots are
# larger and stay); then enlarged on the grey values and the staircase of the pixels smoothed by half a source pixel.
from PIL import ImageDraw
SRC = R + "chateau_levee_boxy_tee_washed_portabella_front_hr.jpg"; x0, y0, x1, y1 = 328, 322, 752, 518
L_ = np.asarray(Image.open(SRC).convert("L").crop((x0, y0, x1, y1)).filter(ImageFilter.MedianFilter(3))).astype(float)
base = np.median(L_); ink = np.median(L_[L_ < np.percentile(L_, 12)]); T_ = (base + ink) / 2
def specks(mask, amax):                       # connected regions of mask smaller than amax px (4-connected), as one boolean image
    m = mask.copy(); out = np.zeros_like(m); h, w = m.shape
    for y in range(h):
        for x in np.where(m[y])[0]:
            if not m[y, x]: continue
            st = [(y, x)]; m[y, x] = False; reg = [(y, x)]
            while st and len(reg) <= amax:
                cy, cx = st.pop()
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < h and 0 <= nx < w and m[ny, nx]: m[ny, nx] = False; st.append((ny, nx)); reg.append((ny, nx))
            while st:                          # region too large: clear the rest of it, keep it
                cy, cx = st.pop()
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < h and 0 <= nx < w and m[ny, nx]: m[ny, nx] = False; st.append((ny, nx))
            if len(reg) <= amax: out[tuple(np.array(reg).T)] = True
    return out
ink0 = L_ < T_
L_[specks(~ink0, 6)] = ink; L_[specks(ink0, 6)] = base
S = 8; up = np.asarray(Image.fromarray(np.clip(L_, 0, 255).astype(np.uint8)).resize(((x1 - x0) * S, (y1 - y0) * S), Image.BICUBIC)).astype(float)
mk = (up < T_).astype(np.uint8) * 255
mk = np.asarray(Image.fromarray(mk).filter(ImageFilter.GaussianBlur(S * 0.5))) > 127          # staircase off, edges stay on the 50 % line
a = np.asarray(Image.fromarray((mk * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(float) / 255
ys, xs = np.where(a > 0.5); m = 3 * S; cy0, cx0 = max(ys.min() - m, 0), max(xs.min() - m, 0)
a = a[cy0:ys.max() + m, cx0:xs.max() + m]
a = np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((2400, round(2400 * a.shape[0] / a.shape[1])), Image.LANCZOS)).astype(float) / 255     # web size
Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).convert("RGB").save(T + "print_chateau.webp", quality=95)
np.savez_compressed("/private/tmp/claude-501/-Users-joris-Documents-Dev-Projects-01---clients-members-fitting-room-demo/c87ed3d6-e750-4c1f-9e3f-898b4f7d0ee7/scratchpad/r5/pr/chateau_check.npz", T=T_, base=base, ink=ink, S=S, crop=np.array([x0, y0, x1, y1, cx0, cy0]), mk=mk) if os.environ.get("CHK") else None
print("print_chateau", a.shape[1], "x", a.shape[0], "aspect h/w %.4f" % (a.shape[0] / a.shape[1]), "| shirt L %.0f ink L %.0f edge at %.0f" % (base, ink, T_))

# --- Skeleton: inner outline of the supplied tiger artwork
def skeleton(src, out, stroke):
    f = np.asarray(Image.open(T + src).convert("L")).astype(float) / 255; m = f > 0.5
    er = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * stroke + 1))) > 127
    line = m & ~er
    o = Image.fromarray((line * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    o.convert("RGB").save(T + out, quality=92); print(out, o.size, "stroke px", stroke, "aspect h/w %.4f" % (o.size[1] / o.size[0]))
skeleton("print_chest.webp", "print_chest_skel.webp", 7)
skeleton("print_back.webp", "print_back_skel.webp", 8)

# --- Sleeves of the skeleton longsleeves: the same outline artwork without the "NOLITA / NEW YORK" block. In both AML pictures the front of
# the sleeves shows only the tiger and the back only "MAIN LEVÉE" (no second text block anywhere on the sleeve), so the sleeve print is read
# as tiger + lettering; the block is masked out (nothing else changed), then cropped to what is left.
f = np.asarray(Image.open(T + "print_back_skel.webp").convert("L")).astype(float)
f[815:1135, 715:1395] = 0
ys, xs = np.where(f > 127); m = 12; f = f[max(ys.min() - m, 0):ys.max() + m, max(xs.min() - m, 0):xs.max() + m]
Image.fromarray(f.astype(np.uint8)).convert("RGB").save(T + "print_sleeve_skel.webp", quality=92); print("print_sleeve_skel", f.shape[1], "x", f.shape[0], "aspect h/w %.4f" % (f.shape[0] / f.shape[1]))

