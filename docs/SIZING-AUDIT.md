# Sizing audit (4 December 2026)

Question: on 200 cm / Broad, XS looked almost as long as XL, with full sleeves and body length. Is that real or a fault in the chain?

Answer: mostly a fault. The cloth solver let the fabric stretch like elastic, so a small size simply stretched over a large body. That is fixed. The sleeves are a different matter: on our *estimated* sleeve lengths, even XS really does reach the wrist on these bodies (see "Sleeves").

The previous results are kept in `checkpoints/sizing_before_stretch_fix_2026-12-04/` (scripts, solver, all drapes, website data).

## 1. The whole chain, stage by stage

| Stage | What it does | Does it enlarge or stretch the garment? |
|---|---|---|
| Pattern (`grade.py`) | Redraws the approved M pattern for each size. | No. Chest and length match the chart exactly (checked on the flat pattern). |
| Cloth solver (`fit.py`, `cloth.c`) | Hangs the pattern on each body. | **Yes, before the fix.** See causes A–C. |
| Hood step (`hoodpost.py`) | Moves the hood along with the back and keeps it off the neck. | No: at most 0.1 mm push left. |
| Export (`export.py`) | Stores each drape as a change against the approved drape. | No: storage error under 0.02 mm. |
| Browser (`fit.js`, tie shader, skinning) | Places the drape on the live body. | No. Lift off the body is 1–4 mm typical (13 mm at single points). The tie pushes at most 4 mm. 99% of edges are within 1.6% of the solved drape. Measured with `web/scripts/fit-measure.mjs`. |
| Body height | Sole to crown as shown, idle pose. | Correct: 169.7 cm at 170, 179.6 at 180, 199.5 at 200, 187.5 for the demo model (labelled 188). |
| Camera | Fixed. Changing height or build never re-frames or zooms. | n/a |

### Causes found in the solver

- **A. No stretch limit.** The fabric could stretch without limit, and collision with the body always won. On 200 cm / Broad, XS: chest 57 → 63 cm, back length 66 → 75 cm, and half of the body fabric was stretched more than 8% across (peaks near 90%).
- **B. Friction while the body changes.** The solver grows the body and shrinks the pattern at the same time. Friction held the hem on the jeans while the shoulders moved up, which pulled the garment longer.
- **C. Cuffs pinned to the wrist.** Every size had its cuff placed at the same spot on the forearm.

### Repairs

- **Stretch cap (`cloth.c` `set_cap`, `fit.py`).** A cap per triangle and pattern direction. It is **not a hard limit**: the body, the fixed hood and the website composition can still push fabric past it (measured in section 5a):
  - body and sleeves: 8% across, 5% along;
  - ribs: 60% across, 10% along (rib knit is meant to stretch);
  - hood: not capped (it is held in its approved shape).
- **Low friction while the body and pattern change.** The cloth can slide to where its own size puts it.
- **Cuffs.** They keep their shape around the forearm and can slide up the arm if the sleeve is too short. They never go past the approved place at the wrist.
- **Solver settings.** 6 solver iterations instead of 1; 4 s settle instead of 2.8 s.

## 2. Measuring method (same definition on the flat pattern and on the cloth)

- **Chest.** Flat width of one layer at the underarm, as in the chart. On the hanging garment it is measured along the cloth across the front and across the back, 1 cm below the underarm, then halved. A worn garment's *visible* width is a different thing and is not compared to the chart.
- **Length.** High shoulder point to the bottom of the rib, measured along the back panel 11.5 cm from the centre.
- **Fabric stretch.** Measured on every triangle of the cloth against the flat pattern of that size, across and along the grain, not only between a few points. "Body fabric >8% stretched" is the share of the front and back panels below the 10 cm neckline band that is stretched more than 8% across.
- **Hem.** Height of the bottom of the rib relative to the crotch (+ = above).
- **Cuff.** Cuff end relative to the wrist joint along the forearm (+ = towards the hand).

## 3. Known and assumed

| Value | Status |
|---|---|
| Chest (flat) 57 / 61 / 65 / 68 / 71 / 73 | AML chart |
| Length 66 / 67.5 / 68.5 / 70 / 71.5 / 72.5 | AML chart (taken as high shoulder point to rib bottom: assumption) |
| Chest = one flat layer | Assumption; 57–73 cm cannot be a circumference |
| Sleeve incl. cuff 67 + k cm (XS 65, XL 69) | **Estimate.** It drives where the cuffs end. |
| Shoulder 64 + ⅔·(chest − 65) | Estimate |
| Armhole depth, bicep, cuff and rib widths | Estimates (see SIZING.md) |
| Hood | Same in every size (estimate) |
| Body girths per height and build | Assumptions (SIZING.md); body height verified in the browser |
| Fabric stretch caps (8% across, 5% along) | Assumption for 470 gsm cotton french terry; not hard limits (section 5a) |

## 4. Results (website drapes; before → after)

<!-- generated from visual-match/work/sizing/measure_site*.json -->
| Body | Size | Body height cm | Chest flat (chart) | Chest on cloth before → after | Length (chart) | Length on cloth before → after | Body fabric >8% stretched before → after | Hem vs crotch cm before → after | Cuff vs wrist cm | Label |
|---|---|---|---|---|---|---|---|---|---|---|
| 170 slim | XS | 169.1 | 57.0 | 56.7 → 56.3 | 66.0 | 69.7 → 66.5 | 2% → 2% | -9.7 → -5.8 | +1.3 | ok |
| 170 slim | M | 169.1 | 65.0 | 64.4 → 64.0 | 68.5 | 72.5 → 69.5 | 2% → 1% | -13.5 → -8.5 | +1.3 | ok |
| 170 slim | XL | 169.1 | 71.0 | 70.1 → 69.4 | 71.5 | 75.8 → 72.3 | 2% → 1% | -17.3 → -11.4 | +1.3 | ok |
| 170 average | XS | 169.1 | 57.0 | 57.2 → 56.4 | 66.0 | 69.5 → 66.6 | 5% → 4% | -8.1 → -5.0 | +1.3 | ok |
| 170 average | M | 169.1 | 65.0 | 64.5 → 64.0 | 68.5 | 72.6 → 69.2 | 1% → 1% | -11.8 → -7.7 | +1.3 | ok |
| 170 average | XL | 169.1 | 71.0 | 70.3 → 69.7 | 71.5 | 75.7 → 72.5 | 2% → 1% | -15.6 → -11.0 | +1.3 | ok |
| 170 broad | XS | 169.2 | 57.0 | 59.7 → 57.8 | 66.0 | 69.6 → 66.6 | 22% → 11% | -6.9 → -3.3 | +1.3 | tight |
| 170 broad | M | 169.2 | 65.0 | 65.4 → 64.4 | 68.5 | 72.5 → 69.3 | 4% → 2% | -9.8 → -6.4 | +1.3 | ok |
| 170 broad | XL | 169.2 | 71.0 | 70.9 → 69.9 | 71.5 | 75.5 → 72.3 | 3% → 1% | -13.2 → -9.3 | +1.3 | ok |
| 180 slim | XS | 179.0 | 57.0 | 57.0 → 56.3 | 66.0 | 69.9 → 66.8 | 4% → 3% | -6.6 → -3.0 | +1.4 | ok |
| 180 slim | M | 179.0 | 65.0 | 64.4 → 64.0 | 68.5 | 72.5 → 69.3 | 1% → 1% | -9.8 → -5.4 | +1.4 | ok |
| 180 slim | XL | 179.0 | 71.0 | 70.2 → 69.6 | 71.5 | 75.7 → 72.4 | 2% → 1% | -13.5 → -8.3 | +1.4 | ok |
| 180 average | XS | 179.1 | 57.0 | 57.9 → 56.6 | 66.0 | 70.4 → 66.9 | 13% → 5% | -6.1 → -2.3 | +1.4 | tight |
| 180 average | M | 179.1 | 65.0 | 64.8 → 64.1 | 68.5 | 72.6 → 69.2 | 2% → 1% | -8.3 → -4.6 | +1.4 | ok |
| 180 average | XL | 179.1 | 71.0 | 70.5 → 69.7 | 71.5 | 75.7 → 72.4 | 2% → 1% | -11.9 → -7.7 | +1.4 | ok |
| 180 broad | XS | 179.1 | 57.0 | 60.9 → 58.2 | 66.0 | 71.3 → 66.8 | 33% → 13% | -5.9 → -0.0 | +1.4 | limit |
| 180 broad | M | 179.1 | 65.0 | 65.9 → 64.7 | 68.5 | 73.0 → 69.4 | 7% → 3% | -7.5 → -3.6 | +1.4 | ok |
| 180 broad | XL | 179.1 | 71.0 | 71.0 → 70.1 | 71.5 | 76.2 → 72.2 | 4% → 2% | -10.7 → -6.1 | +1.4 | ok |
| 190 slim | XS | 188.9 | 57.0 | 57.5 → 56.5 | 66.0 | 70.9 → 66.7 | 11% → 4% | -4.6 → -0.2 | +1.5 | ok |
| 190 slim | M | 188.9 | 65.0 | 64.7 → 64.1 | 68.5 | 72.6 → 69.3 | 2% → 1% | -6.4 → -2.5 | +1.5 | ok |
| 190 slim | XL | 188.9 | 71.0 | 70.4 → 69.7 | 71.5 | 75.6 → 72.4 | 2% → 1% | -9.9 → -5.2 | +1.5 | ok |
| 190 average | XS | 189.0 | 57.0 | 58.3 → 56.8 | 66.0 | 71.7 → 66.6 | 20% → 7% | -4.6 → +1.3 | +1.5 | tight |
| 190 average | M | 189.0 | 65.0 | 65.0 → 64.3 | 68.5 | 73.2 → 69.4 | 4% → 1% | -6.1 → -1.8 | +1.5 | ok |
| 190 average | XL | 189.0 | 71.0 | 70.6 → 69.9 | 71.5 | 75.9 → 72.2 | 2% → 1% | -8.9 → -4.4 | +1.5 | ok |
| 190 broad | XS | 189.0 | 57.0 | 61.9 → 57.9 | 66.0 | 73.1 → 66.8 | 43% → 13% | -4.9 → +5.4 | +1.5 | limit |
| 190 broad | M | 189.0 | 65.0 | 67.0 → 65.1 | 68.5 | 74.3 → 69.3 | 15% → 4% | -6.0 → -0.3 | +1.5 | ok |
| 190 broad | XL | 189.0 | 71.0 | 71.3 → 70.4 | 71.5 | 76.5 → 72.4 | 6% → 2% | -8.1 → -3.1 | +1.5 | ok |
| 200 slim | XS | 198.8 | 57.0 | 58.0 → 56.8 | 66.0 | 72.1 → 66.7 | 18% → 6% | -2.7 → +3.7 | +1.6 | tight |
| 200 slim | M | 198.8 | 65.0 | 64.9 → 64.3 | 68.5 | 73.3 → 69.3 | 4% → 1% | -4.1 → +0.5 | +1.6 | ok |
| 200 slim | XL | 198.8 | 71.0 | 70.4 → 70.1 | 71.5 | 75.8 → 72.2 | 3% → 1% | -7.0 → -2.1 | +1.6 | ok |
| 200 average | XS | 198.9 | 57.0 | 59.2 → 57.0 | 66.0 | 73.1 → 66.2 | 28% → 7% | -2.9 → +6.5 | +1.6 | tight |
| 200 average | M | 198.9 | 65.0 | 65.3 → 64.4 | 68.5 | 73.9 → 69.4 | 8% → 2% | -4.1 → +1.3 | +1.6 | ok |
| 200 average | XL | 198.9 | 71.0 | 70.7 → 70.1 | 71.5 | 76.3 → 72.3 | 4% → 1% | -6.5 → -1.3 | +1.6 | ok |
| 200 broad | XS | 198.9 | 57.0 | 63.0 → 58.3 | 66.0 | 75.1 → 66.9 | 51% → 18% | -3.7 → +10.5 | +1.6 | limit |
| 200 broad | M | 198.9 | 65.0 | 67.9 → 65.9 | 68.5 | 75.5 → 69.1 | 25% → 5% | -4.5 → +3.7 | +1.6 | ok |
| 200 broad | XL | 198.9 | 71.0 | 71.8 → 70.6 | 71.5 | 77.4 → 72.5 | 9% → 3% | -6.1 → -0.2 | +1.6 | ok |
| demo model | M (approved, unchanged) | 186.9 | 65.0 | 64.7 (not re-simulated) | 68.5 | 71.9 (not re-simulated) | 1% | -5.5 | +1.5 | ok |

Reading the table:

- **Before**, XS on 200 / Broad had the same hem height as XL, because it was stretched. **After**, its hem sits 10.5 cm above the crotch, against 3.7 cm for M and 0.2 cm below for XL.
- **Chest and length** now stay within about 1–1.5 cm of the chart on every body (2–5 cm over before).
- **Normal combinations** (170/180, S/M) look almost the same as before, only about 1 cm shorter.
- **The approved demo model is untouched.** It keeps its approved drape, which hangs about 3.4 cm longer than the chart (about 5% sag). So a solved M on another body hangs about 2–3 cm shorter than the demo model.

## 5. A size that may be too small, shown honestly

The page never says a size is "too small". Body girths come from the MB-Lab figures, and sleeve, shoulder, armhole and rib sizes are our estimates (section 3), so a firm verdict would claim more than we measured. A size that may be too small shows up in three ways:

- **Coverage.** On 200 / Broad in XS, a strip of lower back shows between the hem and the jeans. The body is not hidden or shrunk.
- **Tension.** The fabric is pulled to (and in places past) its stretch cap.
- **A line on the page.** It sits under the fit controls (`web_fit/quality.json`, written by `quality.py`). Labels use the share of the body fabric above 8% across. For calibration, the approved M scores 1%, 180 M 1%, and 200 / Broad XL 3%.

| Label | Share above 8% | Line on the page |
|---|---|---|
| ok | under 5% | none |
| tight | 5–12% | "May fit tightly — based on estimated body measurements." |
| limit | 12–25% | "May fit tightly — based on estimated body measurements. The preview can't show this combination reliably." |
| unreliable | 25% or more, or cloth left inside the body by more than 5 mm | same as limit |

Current count over the 95 combinations: 83 ok, 9 tight, 3 limit (XS on 180, 190 and 200 / Broad), 0 unreliable. Between two solved heights, the worse label of the two is shown. No label is a size recommendation.

## 5a. Where the stretch caps are still exceeded, and why

`capcheck.py` measures the drape **as the website shows it** (approved drape + change from the settled base). It compares every triangle with the flat pattern of that size. "Over the cap" means more than 1% (of length) above 8% across or 5% along. Single triangles can be distorted without anything visible, so the table uses the stretch averaged over about ±2 cm of pattern. Per-triangle peaks are listed separately.

![Stretch over the cap, flat pattern (front, back, one sleeve). Grey = within the cap; yellow to red = over it; dark red = 15% or more over.](sizing/audit/capmaps_area.png)

Top row: approved demo M, 180 Average M. Middle: 200 Broad M, 200 Broad XL. Bottom: 190 Broad S, 200 Broad XS.

| Combination | Label | Body area over the cap | Sleeve area over the cap | Of the body area: next to the body / neckline / elsewhere |
|---|---|---|---|---|
| Approved demo M (not re-simulated) | – | 23.4% (almost all along, upper chest and upper back) | 1.7% | 0 / 4.5 / 9.9% |
| 180 Average M | ok | 2.2% | 2.3% | 0.1 / 0.7 / 0.6% |
| 83 "ok" combinations | ok | 1.6–5.9% (median 2.2%) | 2.0–7.6% (median 4.2%) | |
| 200 Broad M | ok | 5.7% | 7.6% | 1.0 / 2.1 / 0.7% |
| 200 Broad XL | ok | 5.5% | 5.5% | 0.5 / 2.2 / 0.9% |
| 9 "tight" combinations | tight | 4.6–10.1% (median 6.1%) | 4.0–8.6% | |
| 170 Broad XS | tight | 10.1% | 6.6% | 4.1 / 0.9 / 1.3% |
| 180 Broad XS | limit | 13.1% | 8.6% | 5.1 / 2.4 / 1.1% |
| 190 Broad XS | limit | 11.3% | 8.7% | 3.9 / 2.7 / 1.0% |
| 200 Broad XS | limit | 17.3% | 10.7% | 5.1 / 4.5 / 1.9% |

The cause columns only cover triangles that are themselves over the cap, so they add up to less than the area column. Full list: `visual-match/work/sizing/capcheck.json`.

**Where.** It happens in five places:

- around the neckline (every combination);
- on top of the sleeve cap and in the underarm, at the shoulder point and armpit of Broad bodies (dark red blobs, about 4–6 cm across, up to 50–60% over the cap there);
- a band at the elbow;
- the sleeve end at the cuff join;
- on XS / Broad, also the side seams, the lower back and the hem corners.

**Why the caps are not hard.**

1. **The body wins.** Collision is applied after the cap in every solver step, so where the body or jeans push, the fabric gives. That is the "next to the body" share: the shoulder point, underarm, side seams and hem on Broad bodies.
2. **The cap is iterative.** It is enforced 6 times per step, not solved exactly. Elsewhere it overshoots slightly ("elsewhere").
3. **The hood is fixed.** The hood is the same in every size and held in its approved shape, so the neckline of a smaller body panel has to stretch to meet it ("neckline").
4. **The website adds the approved drape's detail.** The page shows approved drape + (new drape − settled base). The approved drape was made before the caps existed. On its own it is already more than 5% longer than the pattern on 23% of the body area: the hoodie hangs by its own weight (the 3.4 cm sag in section 2). Part of that comes through in every combination, which is why the sleeves are over the cap on 4–5% of their area even on 180 M. The solver output alone stays lower (for example 200 Broad XS: body 15.9% / 9.1% across / along per triangle, against 18.4% / 10.8% as shown).

**What can be shown reliably.**

| Group | Reliable? |
|---|---|
| "ok" (83) | Yes as a drape picture: chest and length are within about 1.5 cm of the chart, and the excess is small and local (neckline, shoulder point, cuff join). The shoulder point and underarm on Broad bodies are tighter than real cotton would allow. Not proof that the size fits. |
| "tight" (9) | The tension is real in direction, but its amount is exaggerated in the dark-red places. Shown with the "May fit tightly" line. |
| "limit" (3: XS on 180–200 Broad) | No. 11–17% of the body fabric is stretched beyond what cotton jersey does, so the picture underplays how short and tight the garment would sit. Shown with "The preview can't show this combination reliably". |

## 6. Why the cuffs stay at the wrist from 170 to 200 cm

Checked three possible causes: sleeve folds disappearing, the shoulder seam moving, and lengthening by skinning or collision corrections.

- **Fabric** is measured along the sleeve's centre line on the cloth surface, so it follows the folds.
- **Span** is the straight distance from the top of the sleeve seam to the cuff end.
- **Folds** = fabric − span.
- **Arm need** = from the sleeve seam to the elbow joint to the wrist joint.
- **Spare length** = fabric − arm need.

"Old" is the solver before this fix. The demo model rows are the same size on the approved body, before any body change.

| Body | Size | Sleeve flat (estimate) | Fabric along the sleeve surface, old → new | Straight span seam → cuff end | Taken up in folds, old → new | Shoulder seam below the shoulder joint, old → new | Arm needs from seam to wrist | Spare length | Cuff vs wrist |
|---|---|---|---|---|---|---|---|---|---|
| demo model (187) | M | 67.0 | 64.9 → 64.9 | 49.0 | 15.9 → 15.9 | 8.1 → 8.1 | 49.2 | +15.7 | +1.5 |
| demo model (187) | XS | 65.0 | 64.9 → 63.2 | 53.5 | 15.3 → 9.8 | 7.6 → 3.8 | 53.2 | +10.1 | +1.5 |
| demo model (187) | XL | 69.0 | 68.6 → 66.5 | 49.1 | 22.2 → 17.4 | 10.9 → 8.1 | 49.3 | +17.2 | +1.5 |
| 170 broad | XS | 65.0 | 62.5 → 62.2 | 48.5 | 17.6 → 13.7 | 6.7 → 3.2 | 48.5 | +13.8 | +1.3 |
| 170 broad | M | 67.0 | 64.6 → 64.2 | 45.8 | 21.4 → 18.4 | 8.4 → 6.0 | 46.0 | +18.1 | +1.3 |
| 170 broad | XL | 69.0 | 68.2 → 65.7 | 43.8 | 26.8 → 21.9 | 10.2 → 7.9 | 44.3 | +21.4 | +1.3 |
| 180 broad | XS | 65.0 | 63.6 → 63.0 | 52.3 | 16.1 → 10.6 | 7.2 → 2.5 | 52.1 | +10.8 | +1.4 |
| 180 broad | M | 67.0 | 65.7 → 64.6 | 49.5 | 19.4 → 15.1 | 8.6 → 5.2 | 49.5 | +15.1 | +1.4 |
| 180 broad | XL | 69.0 | 68.3 → 65.9 | 47.9 | 23.6 → 18.1 | 10.0 → 6.9 | 48.1 | +17.9 | +1.4 |
| 190 broad | XS | 65.0 | 65.3 → 64.4 | 56.4 | 15.2 → 8.1 | 7.7 → 1.6 | 56.0 | +8.5 | +1.5 |
| 190 broad | M | 67.0 | 66.5 → 65.3 | 53.5 | 17.3 → 11.9 | 8.7 → 4.5 | 53.4 | +12.0 | +1.5 |
| 190 broad | XL | 69.0 | 68.5 → 67.3 | 51.5 | 20.5 → 15.8 | 9.8 → 6.4 | 51.6 | +15.7 | +1.5 |
| 200 broad | XS | 65.0 | 66.8 → 66.2 | 60.2 | 14.0 → 6.0 | 8.2 → 0.8 | 59.6 | +6.5 | +1.6 |
| 200 broad | M | 67.0 | 67.5 → 66.5 | 57.8 | 15.6 → 8.7 | 9.1 → 3.4 | 57.5 | +9.1 | +1.6 |
| 200 broad | XL | 69.0 | 69.3 → 68.3 | 55.4 | 18.3 → 13.0 | 10.0 → 5.7 | 55.3 | +13.1 | +1.6 |

What this shows:

- **No hidden lengthening.**
  - The fabric stays within 2% of the flat sleeve: at most +1.8% on 200 cm Broad XS, against +2.8% before the fix.
  - In the browser, skinning and collision corrections change the total sleeve length by −0.05% to −0.16% (`web/scripts/fit-measure.mjs`, sleeves only).
- **The shoulder seam moves up on broader and taller bodies.** On the demo model the dropped seam hangs 8 cm down the upper arm. On 200 Broad in XS it hangs 0.8 cm, because a 58.7 cm (estimated) shoulder sits on a body 53.5 cm wide over the deltoids.
- **The folds absorb the difference.** They shrink from 16 cm (demo model, M) to 6 cm (200 Broad, XS). That is why every cuff still reaches the wrist: in every tested case the sleeve has 6 cm or more spare length.
- **Whether that is right depends on the sleeve estimate.** The sleeve is 67 cm in M and changes only 1 cm per size; the shoulder changes ⅔ cm per cm of chest. Both are our estimates, not AML values. With a real AML sleeve length this table can be recomputed directly. Nothing is forced: if a sleeve were shorter than the arm needs, the cuff would slide up the forearm (the solver allows that now).

## 6b. The Broad mannequins themselves, and the room in each size

Measured on the shown (standing) body mesh. Girths are taken with a tape around the torso.

| Body | Height (sole–crown) | Chest girth | Waist | Hip | Shoulder joints apart | Width over the deltoids | Neck joint → crotch | Neck → wrist (joints) |
|---|---|---|---|---|---|---|---|---|
| demo model | 186.9 | 95.8 | 75.4 | 93.9 | 34.4 | 47.1 | 59.7 | 75.1 |
| 170 broad | 169.2 | 103.0 | 94.2 | 105.1 | 33.9 | 47.9 | 54.2 | 69.3 |
| 180 broad | 179.1 | 106.2 | 97.8 | 108.8 | 35.4 | 49.9 | 57.2 | 73.1 |
| 190 broad | 189.0 | 109.6 | 101.4 | 112.5 | 36.9 | 51.7 | 60.3 | 77.0 |
| 200 broad | 198.9 | 112.9 | 105.0 | 116.2 | 38.4 | 53.5 | 63.3 | 80.9 |
| 170 average | 169.1 | 91.7 | 80.0 | 96.7 | 31.8 | 44.7 | 54.2 | 68.2 |
| 200 average | 198.9 | 102.2 | 91.4 | 108.3 | 36.1 | 50.0 | 63.3 | 79.8 |
| 170 slim | 169.1 | 85.1 | 70.7 | 90.3 | 30.8 | 42.6 | 54.2 | 67.7 |
| 200 slim | 198.8 | 97.4 | 83.3 | 102.9 | 35.1 | 47.7 | 63.3 | 79.2 |

Room in each size, as garment minus body (cm). Shoulder and hem opening are estimates:

| Body | Size | Chest: garment circumference − body chest | Shoulder (estimate) − deltoid width | Length − neck→crotch | Hem opening (2 × hem join, estimate) − hip | Outcome (hem vs crotch, label) |
|---|---|---|---|---|---|---|
| 170 broad | XS | +11.0 | +10.8 | +11.8 | -5.1 | -3.3, tight |
| 170 broad | M | +27.0 | +16.1 | +14.3 | +10.9 | -6.4, ok |
| 170 broad | XL | +39.0 | +20.1 | +17.3 | +22.9 | -9.3, ok |
| 180 broad | XS | +7.8 | +8.8 | +8.8 | -8.8 | -0.0, limit |
| 180 broad | M | +23.8 | +14.1 | +11.3 | +7.2 | -3.6, ok |
| 180 broad | XL | +35.8 | +18.1 | +14.3 | +19.2 | -6.1, ok |
| 190 broad | XS | +4.4 | +7.0 | +5.7 | -12.5 | +5.4, limit |
| 190 broad | M | +20.4 | +12.3 | +8.2 | +3.5 | -0.3, ok |
| 190 broad | XL | +32.4 | +16.3 | +11.2 | +15.5 | -3.1, ok |
| 200 broad | XS | +1.1 | +5.2 | +2.7 | -16.2 | +10.5, limit |
| 200 broad | M | +17.1 | +10.5 | +5.2 | -0.2 | +3.7, ok |
| 200 broad | XL | +29.1 | +14.5 | +8.2 | +11.8 | -0.2, ok |

The outcome follows these numbers; no rule like "XS does not fit above 190 cm" is used.

- **Chest.** The XS circumference of 114 cm leaves 1 cm of ease on 200 Broad (chest 112.9 cm), against 17 cm in M and 29 cm in XL.
- **Hem.** The XS hem opening is 100 cm, at most 108 cm with the 8% cap. It passes a 105 cm hip (170 Broad: hem 3 cm below the crotch) and just a 109 cm hip (180 Broad: at the crotch). It cannot pass 112–116 cm hips, so it rides up (190: +5.4 cm, 200: +10.5 cm above the crotch).

**What stays fixed per size, on every body:**

- the flat pattern: chest, length, sleeve, shoulder, armhole, rib and cuff widths;
- the hood shape;
- the print size.

**What changes:**

- the drape;
- where the seams fall on the body;
- how much is taken up in folds;
- stretch, which stays within the caps except where the body forces it. That happens on the front and back of XS and S on Broad bodies, and around the neckline under the fixed-size hood.

## 7. Remaining limits

- **Neckline on broad bodies.** The hood is the same in every size, so local stretch remains around the neckline on broad bodies. It is excluded from the labels.
- **Heights between solved ones** (for example 175) show a blend of the two neighbouring drapes.
- **Arm corrective shapes** were made for the approved body; on other bodies they are approximate.
- **Not real fabric physics.** The cap is a simplification: real cotton stiffens gradually.

## 8. Pictures (fixed cameras, the same for before and after)

The pictures illustrate the numbers above; they are not proof of fit on their own.

`docs/sizing/audit/`:

- `world_<build>_<front|side|back>.jpg`: one camera and the same floor for every body, no zoom or re-framing. Red and grey lines are a height ruler every 10 cm on the body's centre plane (0 = floor). Broad: 170–200 cm; Average and Slim: 170 and 200 cm.
- `200_broad_XS_M_XL_front.jpg` and `_side.jpg`: the reported case, before and after.
- `full_figure_200_broad.jpg`: full figure, before and after.
- `grid_<build>_before.jpg` / `_after.jpg`: 170–200 cm × XS / M / XL per build.
- `grid_broad_side_*.jpg`: the same as a side view.
- `normal_cases_front.jpg`: demo model, 170 / 180 M, 180 slim XS, 170 XL, before and after.
- `XS_hem_closeups_after.jpg`: XS on 200 Broad, 190 Broad and 200 Average; front, side, back and three-quarter.
- `page_note_200_broad_XS.png` and `note/`: the line on the page ("May fit tightly — based on estimated body measurements").
- `capmaps_area.png`: where the stretch caps are exceeded (section 5a).

## 9. Rebuild

In `visual-match/work/sizing` (copies of the scripts in `visual-match/sizing-tools`):

1. `clang -O3 -shared -fPIC -o cloth.dylib cloth.c`
2. `python3 grid.py -f` (95 drapes, about 40 min on 10 cores)
3. `Blender -b --factory-startup -P hoodpost.py`
4. `Blender -b --factory-startup -P export.py -- K 8` (K = 0..7)
5. `python3 quality.py`
6. `python3 measure.py site`
7. `rsync web_fit/ ../../../web/public/live/fit/`, then build.

Browser checks:

- `web/scripts/fit-measure.mjs`
- `fit-views.mjs` (fixed camera)
- `fit-note-check.mjs`
- `drag-stress.mjs`
