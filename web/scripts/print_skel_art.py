"""Skeleton-tiger print artwork for the Nolita Tiger Skeleton long sleeves (Optic White, Jet Black), from the artwork the user supplied on
8 Dec 2026 (five PNGs, kept unchanged in the git-ignored source/collection/references/skeleton_supplied_2026-12-08/).
THIS IS A GENERATED RECONSTRUCTION, NOT AML'S ORIGINAL PRINT FILE: the user supplied it as a generated reconstruction of the print seen in
the AML product pictures. Visible differences with those pictures: the sleeve lettering is a solid serif and about half as long relative to
the tiger as in the pictures (there: larger outlined letters, ~2/3 of the print length); line detail cannot be compared (prints ~60 px).
   python3 web/scripts/print_skel_art.py            (from the repo root)

Which file is used (compared with the AML product picture, source/collection/references/skeleton_ls_optic_white.png):
   chest   "Leaping tiger black ink chest print-2.png"  - "À MAIN LEVÉE" arched over the leaping tiger, tail curled up on the left,
                                                          "NOLITA' NEW YORK" under it: the layout of the chest print in the picture.
           (#1 "Vintage Nolita Tiger Outline Emblem" has the same shapes with a glow in its colour; #5 "chest emblem" has the lettering
           straight, not as in the picture: neither is used.)
   sleeves "À main levée leaping tiger stencil-4.png"   - tiger running down the sleeve (tail up, head toward the cuff) with "À MAIN LEVÉE"
                                                          turned along it: in the picture the tiger shows from the front, the lettering
                                                          from the back. (#3 has upright stacked letters, not as in the picture: not used.)
Only the alpha channel is used (the shape of the ink): white artwork on black as the other print files (textile.js thresholds at 0.5), cropped
to the artwork with a small margin. Nothing drawn, retyped, mirrored or turned; the artwork's own size in pixels is kept.
The earlier stand-ins print_chest_skel / print_sleeve_skel / print_back_skel (outline of the regular tiger, withdrawn 7 Dec) are kept, unused."""
import numpy as np
from PIL import Image
R = "source/collection/references/skeleton_supplied_2026-12-08/"; T = "web/public/live/tex/"
for src, out in (("Leaping tiger black ink chest print-2.png", "print_skel_chest.webp"),
                 ("À main levée leaping tiger stencil-4.png", "print_skel_sleeve.webp")):
    a = np.asarray(Image.open(R + src).convert("RGBA"))[:, :, 3]
    ys, xs = np.where(a > 127); m = 16
    a = a[max(ys.min() - m, 0):ys.max() + m + 1, max(xs.min() - m, 0):xs.max() + m + 1]
    Image.fromarray(a).convert("RGB").save(T + out, quality=95)
    print(out, a.shape[1], "x", a.shape[0], "aspect h/w %.4f" % (a.shape[0] / a.shape[1]))
