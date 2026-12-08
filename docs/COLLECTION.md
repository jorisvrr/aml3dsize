# Garment collection (branch develop/garment-collection)

Status 4 Dec 2026. Not merged, not deployed.

## Products

| Product (URL) | Price | Sizes (3D) | Chart | Prints in 3D |
|---|---|---|---|---|
| Washed Black Hoodie `/black-hoodie` (approved, unchanged) | $160 | XS–XXL | AML hoodie guide | chest + back (original artwork) |
| Heather Grey Hoodie `/grey-hoodie` | $160 | XS–XXL | same as the black hoodie (same cut assumed) | chest + back |
| Nolita Tiger ‘Green’ Hoodie `/green-hoodie` | not supplied (none shown) | XS–XXL | same as the black hoodie (assumed: no own chart supplied) | chest + back, tiger in golden orange |
| Nolita Tiger ‘Washed Frost’ Oversized T-Shirt `/blue-tshirt` | $90 | XS–XXL (3D S–XXL) | Oversized T-Shirt | chest + back (original artwork) |
| Château Levée ‘Washed Portabella’ Boxy T-Shirt `/taupe-tshirt` | $90 | XS–XXL (3D S–XXL) | none supplied, uses the Oversized T-Shirt | front: Château À Main Levée lettering lifted from the sharpest product photo (no original file; `web/scripts/print_art.py`) |
| Nolita Tiger Skeleton ‘Optic White’ Long Sleeve `/white-longsleeve` | $110 | XS–XXL | Oversized Cropped Long Sleeve | chest + both sleeves, from the skeleton-tiger artwork the user supplied on 8 Dec (`web/scripts/print_skel_art.py`; see "Skeleton long-sleeve prints" below). The outline of the regular tiger (7 Dec) stays withdrawn |
| Nolita Tiger Skeleton ‘Jet Black’ Long Sleeve `/black-longsleeve` | $110 | XS–XXL | Oversized Cropped Long Sleeve | chest + both sleeves, from the skeleton-tiger artwork the user supplied on 8 Dec (`web/scripts/print_skel_art.py`; see "Skeleton long-sleeve prints" below). The outline of the regular tiger (7 Dec) stays withdrawn |

- **Names and prices.** Names and prices of the T-shirts and long sleeves come from the original AML product pages (supplied 4 Dec 2026, kept in the git-ignored `source/collection/references/`); these override the earlier working names. Hoodie prices from the client brief.
- **Data.** Everything is in `web/src/products.json`.
- **Fit note.** Under the size selector and in the fit panel every product page says: "Fit preview is a calculated estimate based on the size chart and approximate body measurements. Actual fit and fabric drape may differ." It shows for every size and body, next to any tight-fit warning. Above the size chart: the chart is AML's reference data; the 3D fit is calculated from it.
- **Prices.** A product without a supplied price shows no price (no invented values).

## Size charts, as supplied (cm, flat)

**Oversized Cropped Long Sleeve** (AML chart image). The chart says: "An oversized jersey, made from 100% organic cotton, designed to run large. We recommend sizing down for a more true to size look."

| | XS | S | M | L | XL | XXL |
|---|---|---|---|---|---|---|
| Chest | 53.5 | 57 | 61 | 65 | 68.5 | 72.5 |
| Length | 63.5 | 66 | 68.5 | 71 | 73.5 | 76 |
| Sleeve L | 58.5 | 58.5 | 59 | 59 | 59 | 60 |

**Oversized T-Shirt** (AML chart image; no fabric text on it).

| | S | M | L | XL | XXL |
|---|---|---|---|---|---|
| 1. Chest | 57 | 61 | 65 | 68.5 | 71 |
| 2. Length | 75 | 77.5 | 78.5 | 80 | 81 |

**Notes on the charts.**
- **T-shirt diagram labels are swapped.** On the measuring drawing, "1." stands next to the vertical line (length) and "2." next to the horizontal line (chest). The table says 1 = chest, 2 = length. We follow the table, because the values only make sense that way: 57–71 cm is a flat chest and 75–81 cm a body length.
- **The T-shirt drawing shows a different T-shirt** (a crest print). It is only a measuring drawing.
- **Long-sleeve sleeve length.** The chart does not say where "Sleeve L" is measured from (shoulder seam or centre back). This is still open; see the estimates below.
- **Grey hoodie.** No chart was supplied. The product photos show the same cut as the black hoodie (dropped shoulder, kangaroo pocket, ribbed cuffs and hem), so it uses the black hoodie chart. This is an assumption.

## What the original product pages show (authoritative)

| Product | Colour | Front | Back | Sleeves |
|---|---|---|---|---|
| Nolita Tiger T-Shirt | Washed Frost, light blue | small burgundy Nolita Tiger outline, wearer's left chest | large matching artwork | plain |
| Château Levée T-Shirt | Washed Portabella, muted pinkish taupe; 300 gsm, boxy | "Château / À Main Levée / New York", burgundy, arched across the chest | plain | plain |
| Skeleton Long Sleeve, Optic White | white; 260 gsm, rib cuffs | small skeleton tiger, wearer's left chest | plain | skeleton tiger down each sleeve, with "MAIN LEVÉE" lettering |
| Skeleton Long Sleeve, Jet Black | deep black (not charcoal) | the same | plain | the same |

- **Missing artwork (needed as original files, not redrawn):**
  - the skeleton-tiger chest print and the sleeve print (with its lettering) of the long sleeves;
  - the Château Levée lettering.
  The product pages show them at about 60–70 px wide: too small to extract faithfully. Until the files exist those products are shown plain in 3D (the flat-lay thumbnails do show them, cut from the product pages).
- **Missing charts:** no own chart for the Château Boxy T-Shirt (it uses the approved T-shirt geometry and chart; the reference looks boxier and shorter); no XS column in the T-shirt chart (XS is offered, its chart column shows "—" and 3D stops at S).
- **Hoodie flat-lays** come from the generated six-product sheet (a draft), because no original hoodie flat-lays were supplied.

## How the hoodie was made (the workflow the other garments reuse)

All under `visual-match/work/`.

1. **Pattern** (`quality/sim_standing/pattern.py`, Blender). The panels are drawn from measurements: chest and length from the chart, everything else estimated. The script defines the seams and the starting positions around the mannequin.
2. **Drape** (`quality/sim_standing/solve.py`, XPBD cloth solver `sizing/cloth.c`). It sews the panels and drapes them on the mannequin in Standing Idle, against a collision skin of body and jeans (`shell.py`).
3. **Clean-up**:
   - `hood.py` re-drapes only the hood;
   - `post.py` evens out the edge lines.
4. **Construction maps** (`garment/build_r/maps_web.py`). Seams, stitches, rib and wash, in pattern space → `tex/hoodie_r1_{base,relief,stitch}.webp`.
5. **Mesh** (`garment/build_r/build_web.py`, Blender). Adds thickness and seams; the pocket is stitched on.
6. **Rig** (`garment/build_r/rig.py`). Weights made for this mesh, the tie to the body and jeans, and the size shapes → `web/public/live/hoodie_r1.bin`.
7. **Arm positions** (`garment/build_r/correct.py`, `armvar*.py`). Pose corrections for five positions of each arm → `hoodie_r1_arms.bin`.
8. **Sizes on every body** (`sizing/`):
   - `grade.py`: graded pattern per size;
   - `fit.py` and `grid.py`: 95 drapes (5 heights × 3 builds × 6 sizes, plus the demo model);
   - `hoodpost.py`, then `export.py` → `web/public/live/fit/*.bin`;
   - `quality.py` → `quality.json`;
   - `measure.py` and `capcheck.py` for checks.
9. **Website**:
   - `garment.js` loads mesh, rig and corrections;
   - `textile.js` draws the cotton (knit, wash, prints);
   - `fit.js` shows any size on any body.

**Order for `all.sh`.** maps → mesh → rig → copy to the website → build.

**Per new garment, the same steps** with:
- its own pattern (no hood or pocket; crew-neck rib; T-shirt: short dropped sleeve; long sleeve: cropped body and long sleeve with cuff);
- its own maps, rig, arm corrections and size grid;
- its own prints.

The hoodie's shape is not reused.

## Done on this branch

- **Product data and switching** (`web/src/products.json`, `main.ts`, `scene.setProduct`).
- **"You may also like"**:
  - 8 slots, layout and spacing unchanged;
  - always the 5 other products, 3 slots empty;
  - the black hoodie appears there when another product is shown, so it stays reachable.
- **Choosing a card**:
  - the garment changes on the model without leaving the page;
  - name, price, size list, chart title, description and chart change with it;
  - height and build stay;
  - the size stays when the product has it, otherwise the default;
  - a drag in progress is let go first;
  - when several choices come quickly, the newest wins.
- **Products not yet in 3D.** The card is shown with name and price, but it cannot be chosen.
- **Heather Grey Hoodie.** The same mesh, fit data and prints as the black hoodie, with its own colours (`LOOKS` in `textile.js`): heather grey, white print, light wash. Colours were matched by eye to the product photo, not measured. The fit does not change: only material colours are switched.
- **Card text.** Until flat lays exist, the cards show the product name and price in grey text.

**Checks.**
- `web/scripts/product-switch.mjs` (desktop 1440×900 and phone 390×844) covers:
  - card choice;
  - size and body kept across a switch;
  - five quick choices;
  - a choice during a fabric drag (the grab is let go);
  - an inert card.
- `web/scripts/look-views.mjs` gives front, back and close-ups per product.

**Checkpoint.** `checkpoints/before_collection_2026-12-04` (page and live code before this work).

## T-shirt and long sleeve r1 (4 Dec 2026, dev preview `?garment=tee` / `?garment=ls`)

**Drape choice.** Four tests on the fine pattern (9 mm), soft bending (B 2.5e-5, rib 1e-4, hem 1.2e-4, shear 150), with less resistance
to compression so the knit can buckle instead of pushing back (`solve.py comp=`):

| Test | Comp | Tee | Long sleeve |
|---|---|---|---|
| C | 1 | stiff planes, straight hem | thick rolled tube above the cuff (not believable) |
| E | 20 | soft shoulders, a natural centre-back fold | a ring-shaped roll above the cuff |
| **F (chosen)** | 100 | the same as E, a small extra back fold | the sleeve settles softly onto the cuff; cuff round the wrist |

F for both: the same jersey behaves the same in both garments, and more folds were not the aim. Images: `docs/collection/drape_*`.

**Long-sleeve cuff.** The cuff hung beside the hand because the start shape put it on the palm (rest shape, not the rig).
The cuff is now placed round the wrist axis (`pattern.py`, xc .655). In the browser both wrists pass through the opening at rest,
in the idle and during drags; `hand-check.mjs garment=ls`: the wrist reaches at most 1.5-2.2 mm into the cuff in the idle (approved hoodie 5.3 mm).
Sleeve L (59 cm, M) is read as shoulder seam to cuff end; the sleeve is about 10 cm longer than the mannequin's arm and that length stacks above the cuff.

**Mesh, maps, rig.** `collection-tools/` (copies of the work scripts): maps at 2275.6 px/m (4096 px = 1.80 m, as the rig expects; 2800 put the seams in
the wrong place), build (two layers, seams, rib), rig (93 % / 91 % of points tied to the body; S and XL deformations). Plain colour, no prints yet.

**Checked in the browser** (demo body): front, side, back, wrists; arm sweep in six directions per arm with release
(`arm-sweep.mjs`, videos `docs/collection/*_arm_sweep.mp4`); sizes S, M and XL.

**Not yet:** other bodies (height, build) for the tee and long sleeve. The hoodie uses 95 solver drapes (height x build x size, graded
from the chart) plus a map to the web mesh (`visual-match/sizing-tools`); the same chain still has to be run for both garments,
with their own charts (above). Until then height and build stay off for them, and S/XL are the rig deformations, not chart-graded drapes.

## T-shirt and long sleeve r2 (4 Dec 2026, dev preview `?garment=tee` / `?garment=ls`; r1 stays as `&rev=r1`)

Fixed before sizing, each at its source.

| Issue (r1) | Cause found | Fix (r2) |
|---|---|---|
| Notch in the neck rib at centre front | The rib was two halves joined at centre front and centre back | One rib strip, joined once at centre back (`pattern.py`, `neck=one`; `neck=two` rebuilds r1). The tee chart photo shows no join at the front; centre back is an assumption, the photo does not show the back. |
| Dark sharp slits in the folds above the long-sleeve cuffs | Not shadow: they stay with the shadow map, contact shading and baked AO switched off (`web/scripts/slit-check.mjs`). Rendering the back side of the cloth in red shows red exactly there: you look through a fold that passes through the sleeve itself. The crossings were already in the drape (sleeve through sleeve; 0 in the start shape, 645 after 0.5 s, 856 at the end). | Self-contact distance 8 mm instead of 5.5 mm (with 9 mm triangles the cloth could pass between the points), and the start shape spreads the extra sleeve length evenly along the arm instead of compressing it near the cuff (`slc=1`). Crossings at the wrists: 0 (from 856). In the browser no back side is visible at either wrist from 6 angles. The cuffs still run round the wrists. |
| Tee looks stiff at the hem and sleeve openings | Not mainly the fabric settings: four bending stiffnesses, with and without plastic fold memory, give the same opening (about 15.8 x 10 cm, tilted 16-23 degrees) and hem (3.1-3.4 cm height range). The sleeve hangs open on the arm. What looked stiff was the build: every layer had the fleece hoodie's 2.1 mm thickness, so edges looked like card. | Thickness per garment (assumed): single jersey 1.1 mm (tee) / 1.0 mm (long sleeve), turned hems 1.6-1.7 mm (two layers), neck rib 1.9 mm, long-sleeve cuffs 2.1 mm (`build_web.py`; `thick=fleece` gives r1). No folds were added. |

**Fabric per garment** (each value an assumption; `visual-match/collection-tools/sizing/garments.json`). r1 used the same settings for both.

| | T-shirt | Long sleeve |
|---|---|---|
| Fabric (known) | none on the chart | 100 % organic cotton jersey, runs large |
| Weight (assumed) | 260 g/m2 | 280 g/m2 |
| Bending body / hem / rib | 5e-6 / 2e-5 / 5e-5 | 6e-6 / 2e-5 / 8e-5 (firmer 1x1 rib cuffs that hold the stack) |
| Shear | 100 | 120 |
| Chosen from | R (r1 values), G, H: all alike, H the softest jersey | R: thick roll above the cuff; G: a ring-shaped roll; H: soft stacking |

Both: knit gives way when pushed together (`comp=100`), self-contact 8 mm. Long-sleeve bending was raised from the tee's value only where the stacking above the cuff needed it.

**Images.**
- Older simulation comparisons (clay, simulation body with the earlier head, not r4): `docs/collection/sim_r2_*_clay_oldhead.jpg`, `drape_*_r0_*.jpg`.
- Browser (r4 head): `browser_tee_r1_r2_neck_sleeve.jpg`, `browser_ls_wrist_slits_diagnosis.jpg` (r2 before the self-contact fix; rows: all, no shadow, no AO, no contact, none, normals, back side in red), `browser_ls_r2_wrists_fixed.jpg`.

**Still in the drape:** the cloth under the left arm is pinched between arm and chest (about 110 crossing triangle pairs at the left armpit, a few at the right). It is hidden under the arm; those points keep moving a few mm.

## Product pages, prints, colours, loading veil and reset (4 Dec 2026)

**Routing** (`server/gate.mjs`, `server/serve.mjs`, `web/middleware.js`, `web/vercel.json`):
- `/` → `/password` when signed out, `/black-hoodie` when signed in; `/password` is the entry page (server-side `DEMO_PASSWORD`); after login back to the protected product URL (`?next=`, product paths only).
- Every product has its own URL; unknown paths give 404 when signed in and `/password` when signed out.
- Recommendation cards are real links (new tab works) to the other products, in a fixed order; height, build and size carry over (size falls back to one that exists).
- Back/forward loads the product again; refresh and direct links work on Vercel through the rewrites.

**Loading veil.** A white veil with the small black Nolita tiger (recoloured from the original chest print, `web/public/page/nolita-tiger-black.webp`) covers the 3D view while the garment, its materials and prints load and compile. Product text and cards change under the veil; at least 600 ms. The last click wins; on an error "Try again" loads it again (a failed texture is re-requested under a new address). Reduced motion: no pulse, short fades.

**Reset** (the round button bottom right, "Reset 3D view"): camera, body (188 cm, average, the product's default size), arms, cloth drags and the idle return to the first-load state; product, URL and scroll stay.

**Prints** (`print_uv.py` writes print coordinates into the meshes; placement per product in `products.json`, metres of the size-M pattern):
- Measured on the Nolita reference: chest print 0.32 × body width, centred at 0.254 × body width on the wearer's left; back print 0.82 × body width. On the 58 cm panel: chest 18.5 cm wide at +14.7 cm, back 47.5 cm wide.
- Washed Frost chest (7 Dec, user correction): 15 cm wide × 10 cm high (the user's estimate of the real print, 10 × 15 cm), centred 12.5 cm from the centre front on the wearer's left, top 22.2 cm under the panel top. The photo ratio above (0.32 × body width → 18.6 cm) is read from a small picture (print ~60 px) of a shirt cut longer than the chart (length/width 1.62 vs 1.27), so it is not a reliable size; the 19 cm of 7 Dec (c7f11c1) followed that ratio and went against the earlier request to make it smaller than 18.5 cm. In 3D the drop-shoulder sleeve covers the front beyond about 20–21 cm from the centre at chest height, so the print centre moved in from 14.7 to 12.5 cm to stay whole (print / front width 15 / 58 = 0.26).
- The reference photo shows a longer T-shirt (length/width 1.62) than the chart (1.27), so the height of the prints is a compromise (chest top 21 cm, back top 13 cm under the panel top).
- The prints reach beyond the fixed print zones of the grading (front ±13.5 cm, back ±15 cm), so they can stretch slightly between sizes.

**Colours.** Median of a flat front patch in the page's own light against the same patch in the product photos, divided by the factor of the approved black hoodie (render/photo 1.227 in linear light). Result per channel against that factor: Washed Frost within 1.3 %, Portabella within 0.5 %, Jet Black within 1 %, Optic White 3–4 % darker (the tone mapping compresses the top end). Burgundy ink: the thin lines mix with the fabric in the measurement; judged by eye. Script: `web/scripts/colour-match.mjs` + `.py`.

**Black dot fix.** On light cloth single pixels came out black: on this GPU one channel of the environment reflection came out NaN/negative for one reflection direction, and the tone mapping turned the whole pixel black. The environment reflection is now clamped to 0–64 (`textile.js`, AO block). 3 dots in 10 views before, 0 after.

**Sizing.** The sizing grid ran for the T-shirt (S–XXL) and the long sleeve (XS–XXL) on 4 heights × 2 builds (exports in `web/public/live/dev/fit_tee`, `fit_ls`). The "moving" threshold of `cquality.py` went from 400 to 1000 crossing changes, because the jersey moves more than the hoodie fleece. T-shirt: 77 good, 1 tight, 1 at the limit. Long sleeve: 85 good, 5 tight, 4 unreliable (e.g. 200 cm broad XS: 28.6 % too tight), 1 at the limit.

**Checks** (scripts in `web/scripts/`): `routes-check.mjs` (password, routes, cards, back/forward, veil 1036 ms on a new mesh and 583 ms on a cached one, nothing wrong visible, text only under the veil) and `reset-check.mjs` (three resets in a row after rotate, zoom, cloth pulled, both arms, body and size changed; one animation loop) all pass. `product-pages.mjs` takes page and slider screenshots of every product.

## Sneakers: “37 Shoe model” replaces the scans (4 Dec 2026)

- **Why the scans went.** The old sneakers (scan in `outfit.glb`, `Shoe_L`/`Shoe_R`, ~30k points each) could not be improved in place:
  laces fused into the upper, frayed sole edge, light baked into an unlit material (so roughness and lighting had no effect),
  bits of the scan background (striped fabric, floor) inside the 1024² textures, and no separate parts to give their own materials.
- **The source.** `37 Shoe model.blend` (project root, gitignored; never saved over): one canvas low-top: upper and tongue,
  rubber cupsole with toe cap, foxing and two sole stripes, 9 lace strips, eyelets. The file has **no materials** (objects are
  only named `Material.00x`; the 4 reference images point to a missing `D:/` folder). Author and licence are not in the file;
  they were found on 7 Dec 2026 from the download itself: `~/Downloads/shoe-model-realistic-3d-sneaker.zip` (contains
  `source/37 Shoe model.blend`, byte-identical size) was downloaded from Sketchfab model `9a0bbbb955384ac68486c6cb3768ccb3`
  (macOS "where from"). Sketchfab's public API for that model: **“Shoe Model | Realistic 3D Sneaker” by Taohid Animation
  (sketchfab.com/taohidanimation), licence CC Attribution 4.0** (author must be credited, commercial use allowed), published
  19 Jul 2025, https://sketchfab.com/3d-models/shoe-model-realistic-3d-sneaker-9a0bbbb955384ac68486c6cb3768ccb3. The page credit
  names it, with "changed" (refitted, re-meshed, own materials).
- **For the browser.** Subdivision 3–4 → 2 (laces 4 → 2, sole stripes and eyelets lighter): ~90k points → 15.6k per shoe
  (31k for the pair, the scans were 59k). One file, `web/public/live/shoes_37.bin` (1.5 MB, behind the gate like the other assets).
  Measured on the mobile setting: same draw time as the scans (~10–11 ms incl. GPU, 60 fps cap).
- **Fit.** Scaled to 31.5 cm long (the scans were 31.6 cm), 12 % wider than drawn (the mannequin's foot is 10.7 cm wide; the
  model is a slim shoe), sole on the floor, medial side (with the vents) inwards; right shoe mirrored. The model is an *empty*
  shoe: its tongue hangs deep in the throat and the instep is low, so the foot came out through it. The upper, tongue and laces
  are lifted onto the foot (as a worn shoe) with a smooth push field until no skin is left outside (exact inside test, 3 mm clearance);
  the rubber only rises at the toe cap (≤ 1 cm). Body, skeleton, foot placement and idle are unchanged; the shoe is skinned to the
  foot and toe bones with the foot's own weights. Ground contact (standing pose): lowest point 0.1 / 1.2 mm (L/R) above the floor,
  heel 1.5 mm, toe spring 5–7 mm as modelled; nothing below the floor.
- **Materials (made for it, one colourway):** natural canvas with a woven normal map (plain weave, ~1.1 mm), off-white rubber,
  black sole stripe, white cotton laces, metal eyelets; all lit (the scans were unlit).
- **Trouser collision.** `tshell.py` now uses the upper and sole only (laces, eyelets and stripes lie on them) and takes the sole
  edge straight into the floor; `tsolve.py` / `tfit.py` hold the cloth above a floor plane. Re-draped: denim W32 and sweat M
  have **0** points inside body or shoes (before: 20 and 5, up to 19.5 mm) and none below the floor; the hems now rest on
  the shoes (denim left hem up to ~11 cm on the vamp, a normal break) instead of lying flat around them.
- **Backup.** `visual-match/work/collection/shoes/backup_2026-12-04_scan_sneakers/` (outfit.glb with the scans, their textures,
  collision skins, drapes, size-grid fits, before pictures). `?shoes=scan` still shows the scans.
- Tools: `work/collection/shoes` + `web/scripts/shoe-bind-dump.mjs`, `shoe-shots.mjs` (close-ups and trouser framing).

## Still to do

1. **Artwork files**: skeleton-tiger chest and sleeve prints, Château lettering (see above).
2. **Château chart** (and a check whether it needs its own, boxier pattern) and the T-shirt XS column.
3. **Original hoodie flat-lays.**
4. Long sleeve: the 4 unreliable size/body combinations.
5. ~~Sneakers “37 Shoe model”: author and licence.~~ Done 7 Dec: Taohid Animation, CC BY 4.0 (see the sneaker section).

## Skeleton long-sleeve prints (8 Dec 2026)

**The artwork is a generated reconstruction, not AML's original print file.** The user supplied five generated reconstructions on 8 Dec (kept unchanged in the git-ignored `source/collection/references/skeleton_supplied_2026-12-08/`). Chosen by comparing them with the AML product pictures (`skeleton_ls_optic_white.png`, `skeleton_ls_jet_black.png`):

| Use | File | Why |
|---|---|---|
| Chest | Leaping tiger black ink chest print-2.png | "À MAIN LEVÉE" arched over the tiger, tail curled up left, "NOLITA' NEW YORK" below: the layout in the pictures |
| Sleeves | À main levée leaping tiger stencil-4.png | tiger down the sleeve (tail up, head to the cuff) with the lettering turned along it |
| not used | #1 (same shapes with a glow), #3 (upright stacked letters), #5 (straight lettering) | do not match the pictures |

Used as a **demo version**. Known differences with the AML pictures (recorded, not corrected):
- sleeve lettering: solid serif, about half as long relative to the tiger; pictures: larger outlined letters over ~2/3 of the print length;
- wearer's right sleeve: lettering readable in the demo, mirrored in the pictures (unconfirmed which is the real garment, see below);
- chest: centre 10 cm from the centre front against ~12 cm in the pictures (kept clear of the dropped sleeve in 3D); width 14 cm and height from the pictures' proportions, not from an official size;
- line detail (stroke widths, tiger stripes) cannot be compared: the prints are ~60 px wide in the pictures;
- chest lettering arc and "NOLITA' NEW YORK" block: layout as in the pictures, letterforms not verifiable at that size.

`web/scripts/print_skel_art.py` takes only the alpha channel (white on black, cropped; nothing redrawn, turned or retyped) → `print_skel_chest.webp` (1495 × 885), `print_skel_sleeve.webp` (670 × 2086).

**Chest size, from the long sleeves' own pictures** (not the Frost tee). The pictures are ghost-mannequin shots: the visible body width is the diameter of the body, not the flat chest (61 cm), so the scale is taken from the length (back neck → hem = chart length 68.5 cm, M). As shares of that length, Optic White / Jet Black: print width 0.198 / 0.206 → **~14 cm**; left edge 0.057 / 0.074 from the centre; top 0.20 / 0.23 under the back neck. The browser render at 15 cm measured 0.22 / 0.066 / 0.25 the same way, so the print is now 14 cm wide and 2 cm higher (top −0.18). Centre 10 cm from the centre front (the pictures give ~12): in 3D, with the arms down, the dropped sleeve covers the front from about 17 cm out at chest height, and at 12 cm the tiger's head disappeared under the sleeve at XS and M (whole at 10 cm in XS, M, XXL).

**Sleeves: tiger and lettering placed separately.** `setPrints` takes a `crop` (part of the artwork) per print, so the tiger and the lettering of one artwork can be placed apart (still two print textures, four slots). Wearer's left (SL): the whole artwork, `mirror`, gap between tiger and lettering on the sleeve's top line → tiger on the front, "À MAIN LEVÉE" readable on the back. Wearer's right (SR): tiger (crop u 0–0.761) mirrored, as the pictures show it (the two sleeves' tigers mirror each other), and the lettering (crop u 0.761–1) placed on its own, **not mirrored, readable** on the back. The AML pictures show the right sleeve's lettering mirrored. **Not confirmed** whether AML prints it that way or the picture is a mirrored mock-up; the demo keeps the lettering readable on both sleeves as a demo choice, not as a statement about the real garment. Placement 7.2 cm × 22.4 cm, top 13 cm under the sleeve top. Side-by-side check: picture vs browser per sleeve, front and back.
- Ink colours unchanged (opticWhite grey ink, jetBlack light-grey ink, as in the pictures). Other garments' prints pixel-identical after the shader change (tex-shots hoodie, tees, denim: max difference 0).
- Browser check: `web/scripts/ls-print-shots.mjs` (front, back, sides, chest, torso, both sleeves front and back; `SIZES=XS,XXL` clicks the sizes as a visitor).
