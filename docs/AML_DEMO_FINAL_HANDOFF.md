# AML 3D demo — final completion handoff

Prepared 4 December 2026. Updated 6 December 2026. Resume when usage becomes available.

## Objective and working agreement

Finish the existing nine-product demo, with accurate artwork, finished trousers and shoes, clear fit controls, reliable interaction and a verified deployment. This is completion work, not a redesign.

Joris confirms all required inputs have already been supplied. Find and use the existing project assets and documentation before requesting them again. If a specific file is genuinely absent, name it precisely and continue independent work.

This document consolidates the latest decisions. Its camera-only reset, model-control placement and nine-product count override older conflicting prompts.

Work on develop/garment-collection with checkpoints and focused commits. The user has authorized bringing tested stable work to main and pushing it; earlier blanket “do not merge/deploy” instructions were superseded. Do not force-push, discard work or publish unfinished products. Complete and verify the existing deployment rather than creating a second project.

## 1. Recover the actual current state

The following is Claude's last reported state, not a fresh verification:
- GitHub repository: https://github.com/jorisvrr/aml3dsize
- Website: https://amainleveemember3d.vercel.app/
- Reported pushed main commit: de8c7d5, containing work transferred from local cc90df8.
- Seven product pages pushed: three hoodies, two tees, two longsleeves.
- New shoe commit b9495b0 remained on development.
- Denim W32 and sweatpants M drapes were complete; body/size simulations were running.
- Trousers had not yet been integrated into the browser.
- The previous deployment check found the old December 2 build, a 404 for /black-hoodie and publicly accessible assets. Recheck; do not assume that is still the live state.
- Mobile measurements were Mac emulation, not an actual iPhone.
- A white-longsleeve-to-hoodie loading hang was not reproduced later, but no root cause was established.

Before changes:
- [x] Inspect working directory, git roots, worktrees, branches, remotes, uncommitted changes and background simulations.
- [ ] Read docs/CHECKPOINT-sizing.md, docs/COLLECTION.md, docs/SIZING-AUDIT.md and relevant current project instructions.
- [ ] Identify the existing deployment checkout. The working and deployment checkouts previously had different histories.
- [ ] Check current local/remote history: the user subsequently added origin and encountered divergent main branches during a fast-forward pull. Do not blindly pull, reset, merge unrelated histories or duplicate earlier transferred commits.
- [ ] Back up all unfinished work and document which checkout supplies deployment.
- [x] Reuse completed valid simulations rather than restarting them.
- [ ] Record a short remaining-work checklist and keep it current.

## 2. Latest UI changes — implement these first

### Model controls alongside garment size
- [x] Keep garment size the prominent control.
- [x] Directly beneath it, add a smaller expandable “Model settings” control.
- [x] Move existing height and build options here; do not duplicate them in another section.
- [x] Collapsed summary: “Model: 180 cm · Average”, using actual current values.
- [x] Keep the size chart in the Sizing accordion.
- [x] Clearly distinguish clothing size from body settings.
- [x] Do not add a new numeric weight input merely because “weight” was used conversationally; use the existing build controls.
- [x] Ensure mobile layout is readable and usable.

### Female model option
- [ ] Add a Male / Female selector inside Model settings, below the primary garment-size control.
- [ ] Reuse the existing female mannequin if available; otherwise create a compatible body with the same matte gray, featureless head style.
- [ ] Support height and build for both models. Recalculate garment drape/collisions for female anatomy rather than scaling the male outfit.
- [ ] Keep the same garment size-chart dimensions; never automatically enlarge clothing to fit a different model.
- [ ] Preserve product, garment size and supported height/build choices when switching models.
- [ ] Use the tiger loading transition, synchronize controls and height label, and prevent mismatched body/garment flashes.
- [ ] Verify all nine products on both models, including chest, shoulders, waist, hips, crotch, wrists, shoes, idle and arm/fabric interaction.
- [ ] Camera reset must preserve the selected model as well as all other fit settings.
- [ ] Finish existing garment/shoe work first, then integrate the female option before final validation and deployment. Include physical-phone performance checks.

### Height indicator
- [x] Show “Model · 180 cm” in understated readable text at the bottom-left of the 3D viewer.
- [x] Use actual model height, including the demo model, never a hard-coded example.
- [x] Update when height or product state changes.
- [x] Do not intercept viewer gestures; keep the bottom-right reset button unobstructed.

### Reset CAMERA ONLY — supersedes whole-scene reset
- [x] Preserve product, garment size, height, build, pose, cloth state and running idle animation.
- [x] Restore camera position, orbit target, viewing angle and zoom to the active product's default.
- [x] If viewing rotation is applied to a model wrapper, restore that view rotation without changing skeletal pose or cloth state.
- [x] Animate over approximately 700–900 ms with gentle ease-in-out, without a final snap.
- [x] Begin from the current view, even after a second click mid-animation.
- [x] Allow new camera input to interrupt cleanly.
- [x] Respect reduced motion with an immediate camera reset.
- [x] Tooltip and accessible label: “Reset camera”. Keep existing icon and placement.
- [ ] Tops return to upper-body framing; trousers return to lower-body framing.
- [x] Test that repeated clicks do not create competing animations or reset user fit selections.

### Fit estimate note
Display near the fit controls on all products:
> Fit preview is a calculated estimate based on the size chart and approximate body measurements. Actual fit and fabric drape may differ.

Keep product-specific tight/unreliable-preview warnings when relevant.

- [x] Shown under the size selector on every product (and the product-specific fit notes stay in the Model settings state line). Supplied chart dimensions are reference data; the simulated fit is the estimate.

## 3. Finish artwork and color early

Audit all existing products immediately. Prepare prints/materials while remaining simulations run. Apply final trouser artwork after their UVs are stable.

Original AML product references and artwork are authoritative. Generated contact sheets/flatlays are presentation drafts and contain inaccuracies. Do not use their invented lettering or generic tiger details as master artwork.

| Product | Required appearance | Price supplied |
| --- | --- | --- |
| Black hoodie | Approved washed black, off-white small left chest and large back tiger | $160 |
| Heather gray hoodie | Light heather gray, white small left chest and large back tiger | $160 |
| Green hoodie | Reference deep green, golden-orange chest/back tiger; approved hoodie cut | Confirm existing supplied price |
| Nolita Tiger Oversized T-Shirt | Washed Frost light blue, 260 gsm organic cotton jersey; burgundy small chest and large back outline tiger | $90 |
| Château Levée Boxy T-Shirt | Washed Portabella pinkish taupe, 300 gsm organic cotton jersey; compact burgundy Château lettering front, plain back | $90 |
| Nolita Tiger Skeleton Long Sleeve — Optic White | 260 gsm organic cotton jersey, rib cuffs, gray skeleton-tiger chest/sleeve artwork, plain back torso | $110 |
| Nolita Tiger Skeleton Long Sleeve — Jet Black | Same construction, reference low-contrast gray skeleton artwork, plain back torso | $110 |
| Washed black denim | Reference wash and patch positions/construction | $200 USD |
| Black straight-leg sweatpants | Matte black, golden-orange tiger on wearer's left thigh | $110 USD |

- [ ] Match colors in the existing browser lighting as well as texture files.
- [ ] Preserve correct spelling, orientation, print scale and placement.
- [ ] Longsleeve prints are skeleton tigers, not regular hoodie tigers; include sleeve lettering/details.
- [ ] Longsleeves are normal-length boxy men's garments, not crop tops.
- [ ] Preserve distinct tee cuts and weights; do not assume they share identical proportions.
- [ ] Prints follow garment UVs and folds without floating, mirroring or arbitrary enlargement when body height changes.
- [ ] Preserve approved geometry, r4 featureless head, cuffs, rig and drape unless a verified defect requires a focused correction.
- [ ] Show front/back/sleeve comparisons against the original references.

## 4. Finish the shoes

Use “37 Shoe model.blend” as requested. The previous report says its materials and external D: reference images were missing; the current canvas/rubber materials were reconstructed, not original.

- [x] Verify asset source/creator and applicable usage terms from available download information; do not fabricate credit. (7 Dec: zip “where from” → Sketchfab 9a0bbbb9…; API: “Shoe Model | Realistic 3D Sneaker” by Taohid Animation, CC BY 4.0. Credited on the page.)
- [ ] Resolve the remaining visible spot near the big toe.
- [ ] Check front, side and three-quarter views, idle and body variants.
- [ ] Reassess the 31.5 cm shoe length, 12% width adjustment and raised instep against the actual feet and source shape. Matching the old shoe is not proof of correct fit.
- [ ] Preserve body proportions, foot placement, skeleton and idle.
- [ ] Keep clean canvas, rubber, laces, tongue and eyelet separation with realistic materials.
- [ ] Keep simplified shoe collision geometry separate from fine lace details.
- [ ] Verify floor contact and both trouser hems in the browser.
- [ ] Preserve the scan backup and existing comparison mechanism if useful.
- [ ] If the source cannot be resolved, report the exact blocker and propose a verified fallback instead of silently substituting shoes.

## 5. Finish denim and sweatpants

Use the successful pattern → cloth simulation → mesh → UV/material → rig → browser workflow. Reuse valid work already completed.

### Denim measurements

From the supplied diagram: 1 outseam, 2 flat waist, 3 inseam, 4 front rise, 5 flat thigh. Values below are cm; waist labels are size labels, not cm measurements.

| Measurement | 26–28 | 28–30 | 30–32 | 32–34 | 36+ |
| --- | --- | --- | --- | --- | --- |
| Outseam | 108 | 109 | 110 | 111 | 112 |
| Flat waist | 36 | 38.5 | 41 | 43.5 | 46 |
| Inseam | 82.5 | 82.5 | 82.5 | 82.5 | 82.5 |
| Front rise | 26 | 27 | 28 | 29 | 30 |
| Flat thigh | 33.5 | 35 | 36.5 | 38 | 39.5 |

Do not silently invent the missing 34–36 label. The source describes seven hand-sewn patches; use existing full references to locate them rather than distributing extra front patches arbitrarily.

### Sweatpants measurements

| Measurement | S | M | L | XL | XXL |
| --- | --- | --- | --- | --- | --- |
| Waist label | 28–30 | 30–32 | 32–34 | 34–36 | 36± |
| Outseam cm | 102.5 | 105 | 107.5 | 110 | 112.5 |
| Flat waist cm | 37.5 | 40 | 42.5 | 45 | 47.5 |
| Flat thigh cm | 37 | 38 | 39 | 40 | 41 |
| Flat hem cm | 23.5 | 24 | 24.5 | 25 | 25.5 |

Retain and flag the source's “36±” ambiguity; determine relaxed versus stretched waist from supplied information. Clearly record any estimated rise/inseam.

### Fit and simulation
- [ ] Inspect results of the body/size batch before generating additional runs.
- [ ] Use each garment's own physical dimensions and fabric behavior.
- [ ] Keep denim waistband low-stretch; elastic sweatpants waist needs different behavior.
- [ ] Confirm waistband settling, closed seams/fly, pelvis collisions and actual circumference.
- [ ] Do not conceal waistband failures with body shrinking, permanent pins or unrestricted cloth stretch.
- [ ] Keep sizes fixed across body changes; validate interpolation between calculated bodies.
- [ ] Check seat, crotch, thighs, knees, waist placement and length.
- [ ] Verify hems over shoes from all directions in idle and interaction. No clipping, stiff floating bridges or excessive collision gaps.
- [ ] Zero penetrating vertices alone is not sufficient visual validation.

### Materials
- [ ] Denim: charcoal/black washed appearance, fine diagonal weave, reference fading at seams, pockets, fly, waistband and hems. Avoid oversized grain and uniform gray recoloring.
- [ ] Sweatpants: black matte smooth outer knit, elastic waist, drawstrings, side pockets and straight open hems—not jogger cuffs.
- [ ] Use the provided texture candidates/assets; select by comparison on the garment.
- [ ] Candidate references: https://polyhaven.com/a/cotton_jersey and https://polyhaven.com/a/knitted_fleece.
- [ ] Avoid towel loops, woolly fleece, shiny nylon and excessive normal/displacement strength.
- [ ] Keep material scale physically consistent and optimize final texture sizes for mobile.

### Blue jeans interior visibility defect — investigate and fix
The user reports that the existing blue jeans look empty or transparent when viewed from the front near the shoes: the inner/back side of the leg fabric appears to disappear. This is an observed symptom, not a confirmed inverted-texture diagnosis.

- [x] Reproduce on the current blue jeans in the browser, especially inside the open hems around the shoes, from front, low-angle, side and rear views. *(blue jeans, 7 Dec)*
- [x] Inspect face winding and normals, negative-scale/mirroring transforms, backface culling, missing inner faces/hem geometry, material assignments, UVs and unintended alpha/transparency settings. *(blue jeans, 7 Dec)*
- [x] Check the exported asset and runtime material, not only the Blender render. Determine whether faces are absent, culled, wrongly oriented or incorrectly shaded/textured. *(blue jeans, 7 Dec)*
- [x] Repair the actual cause. Visible inside fabric must read as opaque cloth with a believable interior finish and hem thickness. *(blue jeans, 7 Dec)*
- [x] Preserve the real leg opening; do not cap it shut, fill it black or hide the issue behind shoes or camera restrictions. *(blue jeans, 7 Dec)*
- [x] Do not apply double-sided rendering indiscriminately to every mesh. Use appropriate local two-sided shading or lightweight inner/hem geometry if needed, with correct interior normals/materials and a mobile-performance check. *(blue jeans, 7 Dec)*
- [x] Do not simply mirror the exterior wash or artwork onto the interior. Match the available references and a plausible unprinted inner surface. *(blue jeans, 7 Dec)*
- [ ] Apply the same inspection and prevention to the new AML washed-black denim AND straight-leg sweatpants.
- [ ] Test all three trouser assets through size/body changes, both model options, idle and fabric interaction. Verify interior visibility, shoe contact and shadows in the browser.
- [ ] Provide before/after close-ups of the affected blue-jeans hems and final interior/hem checks for both AML trousers.
- [ ] Set sweatpants to $110 USD and AML denim to $200 USD consistently in product data, pages, recommendations and any existing price metadata. These prices supersede earlier missing-price placeholders.

## 6. Outfit and camera behavior

- [ ] Entering either trouser page uses the approved black hoodie as the default top.
- [ ] Keep top and bottom sizes independent; the active page's selector controls its product.
- [ ] Trousers replace trousers, tops replace tops; preserve compatible settings where intended.
- [ ] Trouser camera targets downward to the trousers' center with a natural front perspective.
- [ ] Waistband through hems and shoes are visible, with small margins. Trousers fill the existing preview, not browser fullscreen.
- [ ] Avoid wasting space on the head/chest or artificially lifting the hoodie to reveal the waist.
- [ ] Rotation orbits the lower-body focus. Keep zoom and fabric interaction usable.
- [ ] Verify shortest/tallest bodies and mobile aspect ratios without cropping.
- [ ] Switching back to a top restores upper-body framing.
- [ ] Apply category camera changes behind the loading overlay.
- [ ] Camera reset changes only the view; it must never reinitialize outfit or fit selections.

## 7. Nine routes, flatlays and loading

Expected routes:
- /black-hoodie
- /grey-hoodie
- /green-hoodie
- /taupe-tshirt
- /blue-tshirt
- /white-longsleeve
- /black-longsleeve
- /washed-black-denim
- /black-sweatpants

Preserve established equivalent routes or add redirects if names have already changed; do not break working links.

- [ ] Nine products, eight recommendations on each page, excluding the active product.
- [ ] Use front flatlays, no mannequins in cards, consistent white background, complete silhouettes and margins.
- [ ] Correct generated artwork discrepancies using supplied original sources.
- [ ] Keep fixed canonical ordering and slider position where possible.
- [ ] Cards are genuine links, support new tabs and load correct name, price, garment and chart.
- [ ] Refresh, direct links and browser history work.
- [ ] White viewer overlay with small actual black Nolita tiger, subtle opacity pulse.
- [ ] Minimum display about 500–700 ms; remain until the final garment/materials are ready.
- [ ] Fade recommendation changes rather than snapping their positions.
- [ ] Last selection wins; stale asynchronous loads cannot overwrite it.
- [ ] No flashes of untextured/wrong garments or layout/scroll jumps.
- [ ] Failed loading offers retry, never endless animation.
- [ ] Reduced motion uses a static tiger/minimal transition.
- [ ] Specifically retest white longsleeve → hoodie and back; a non-reproduced bug is not a diagnosed fix.

## 8. Mobile performance and interaction

- [ ] Compare the actual production build, not only development mode.
- [ ] Distinguish network loading from sustained render/simulation lag.
- [ ] Mac mobile emulation is not an iPhone performance result.
- [ ] Collect real iPhone measurements using the existing ?perf / Bench / copy flow, confirming the current accessible host/port first.
- [ ] Target stable, responsive interaction; aim for at least 30 FPS on the test phone and report actual frame times/device/browser.
- [ ] Validate mobile pixel-ratio optimization without making prints unreadable.
- [ ] Check memory/resource counts over repeated nine-product switching after initial cache warmup.
- [ ] One animation loop, no leaked listeners, geometries, textures or abandoned loads.
- [ ] Pause unnecessary work when hidden/offscreen and resume safely.
- [ ] Preserve cloth stability; do not trade away solver convergence just to raise FPS.
- [ ] Test orbit, zoom, arm/fabric dragging, release, pointer cancellation and switching during a grab.
- [ ] Keep page scrolling usable outside intentional viewer gestures.
- [ ] Do not report untested physical-device behavior as passed.

## 9. Authentication and deployment

The user authorized completion and pushing stable work to main. Recheck actual current state before changing configuration.

- [ ] / redirects signed-out visitors to /password.
- [ ] Successful login goes to /black-hoodie or the originally requested protected internal route.
- [ ] Use server-side DEMO_PASSWORD; never expose it in frontend bundles, URLs or logs.
- [ ] Protect model/texture assets as well as page routes.
- [ ] Verify wrong passwords, forged/expired cookies and signed-out direct asset requests.
- [ ] Check the existing Vercel project's connected repository, production branch, root directory and build logs. Expected repo is jorisvrr/aml3dsize; verify web is still the correct root.
- [ ] Resolve the existing Git-history/checkout situation safely and document the deployment workflow.
- [ ] Commit and push only tested completed work; preserve anything unfinished on development.
- [ ] Verify the deployed commit actually matches the intended version.
- [ ] Verify all nine routes and authenticated refreshes on the real deployment.
- [ ] Report Git push success separately from deployment success and live verification.
- [ ] If authentication or dashboard access blocks progress, report the exact required action promptly.

## 10. Final demo package

Once the features actually work:
- [ ] Update the existing proposal PDF to match the final demo, preserving its approved AML-style fonts/colors, smaller cover logo/text, concise copy and no unrequested images.
- [ ] Lead with adjustable model height/build and garment-size comparison. Put “Try the demo” and the correct URL at the end.
- [ ] Avoid future-tense “next steps” for features already implemented.
- [ ] Keep the request for feedback/collaboration in the email rather than the PDF.
- [ ] Finalize the email: cautiously reference what Joris thought he heard Adrian say about flat product shots and member-only on-model views; explain the demo, sizing idea and aim of helping customers judge fit.
- [ ] Describe reducing size-related returns as an intended benefit, not a measured result.
- [ ] Include the personal novelty wording: Joris has not personally encountered this combination and would love to develop it with AML. Do not claim a verified fashion-industry first.
- [ ] Use https://amainleveemember3d.vercel.app/ and confirm the intended access instructions before delivery.
- [ ] Prepare drafts only. Do not send email or Discord messages without explicit instruction.

## Definition of done

- [ ] Nine products are complete, with faithful artwork, colors, flatlays and verified supplied product data.
- [ ] Shoes and both trouser models work in the browser, not just simulation renders.
- [ ] Existing blue jeans and both AML trousers have opaque, correctly rendered interior surfaces at visible hems, without closing the leg openings.
- [ ] Sweatpants display $110 USD and denim $200 USD consistently.
- [ ] Male and female model options work across the nine-product collection with their own validated drapes.
- [ ] Model controls are discoverable below garment size, with a live height indicator.
- [ ] Reset animates CAMERA ONLY and preserves every fit selection.
- [ ] Loading, history, product switching and interactions are reliable.
- [ ] Sizing is clearly described as an estimate.
- [ ] Real iPhone testing is completed and limitations honestly documented.
- [ ] The actual live build is current and protected, including assets.
- [ ] PDF/email drafts describe the finished experience.
- [ ] Final handoff lists commit(s), deployment URL, test evidence, remaining limitations and the recovery checkpoint.

Do not reopen approved head, garment geometry or overall page design for optional polish. Fix concrete defects and finish. Keep checkpoints and a concise progress log so another usage interruption does not lose the thread.



---

## Progress log (kept by Claude)

### 7 Dec 2026: state recovered
- Checkout: this project folder is the git repo with `origin` = jorisvrr/aml3dsize (added by Joris). Branches: `develop/garment-collection` (work), local `main` (= cc90df8 + empty commit), `vercel-redeploy` (tracks origin/main, de8c7d5 history). Local main and origin/main have **different histories**: origin/main was built from rsync'd copies (see memory note), so they must not be merged as git histories; changes go to origin/main as new commits on top of origin/main.
- Live: https://amainleveemember3d.vercel.app/ → gate active (/ → 303 /password; product pages and /live/*.glb → 401 signed out). Which commit is live: still to verify after login.
- Simulations: trouser body×size grids finished (80 sweat + 80 denim drapes in `visual-match/work/collection/trousers/fits_*`, logs `grid_*.log`); to be inspected before any new run.
- Female mannequin: none in the project (only 2D pose photos in assets/poses/female). MB-Lab 1.8.1 is installed locally and has its own female base; that is the route for the female model (after trousers/shoes).

### 7 Dec 2026: section 2 UI (commit on develop/garment-collection)
- Reset = camera only: `OrbitRig.glideTo` (800 ms, cubic ease-in-out, short way round, from the current view), stopped by any drag/wheel/pinch; reduced motion = at once. Button label/tooltip “Reset camera”.
- “Model settings” under the size selector (collapsed: “Model: 188 cm · Demo model” / “Model: 176 cm · Slim”); height and build moved there from Sizing. Height label “Model · 188 cm” bottom-left in the viewer (pointer-events none).
- Tests (`web/scripts/reset-check.mjs`, production build on :4175): 19/19 PASS: glide 797 ms, monotonic, no jump; fit, held arms, held fabric and idle untouched; double click mid-glide continues; drag interrupts; reduced motion immediate; one loop; label does not block gestures. `routes-check.mjs`: ALL PASSED.

### 7 Dec 2026: blue jeans interior
- Cause (runtime, verified): `Jeans` is a single cloth layer (256k triangles, AML_Denim FrontSide, opaque, no alpha, det +1 = no mirroring) with open edges at the hems (~195 boundary edges at bind y 0–0.1). Seen through the leg opening, the inside of the back panel is a back face and was culled → shoe and floor showed through. Not inverted textures, not transparency.
- Fix: `web/src/live/interior.js`: a child SkinnedMesh over the same vertex buffers (no copy), only lower-leg triangles (bind y < 0.28 m, 62.8k triangles), BackSide, own material: 3.2 cm folded hem band in the outer colour with a fold line, then the plain reverse, darker deeper in; room-light occlusion like the rest. Leg opening stays open. `?interior=off` shows the before.
- Evidence: docs/collection/interior/blue-jeans-before-after.webp (top before, bottom after; front-low, low, side, rear close-ups).
- Cost: Mac mobile emulation is vsync-bound (60 fps both, memory stable: geo 17→18, prog 21→23 after switches); real phone still to measure.
- Same helper to be applied to the AML denim and sweatpants when they go in.

### 7 Dec — trousers in the browser, denim surface and drape investigation
- Committed 9c36cae (local, not pushed): /washed-black-denim ($200), /black-sweatpants ($110), outfit top+bottom, lower-body camera, charts (source “36±” kept).
- Fixed in the trouser export: back panels were wound inward (invisible from outside) → turned per panel; texture v axis was flipped (maps landed on the empty part of the atlas: grey, pockets at mid-thigh). Winding check in the browser (scripts/winding-check.mjs): blue jeans 97 %, AML denim 89 %, sweat 94 % of triangles face out (rest = folds close to the body).
- Denim map: dark washed-black base matched to the AML photo (thigh sRGB median 69 vs 74, lower leg 44 vs 42, blue-grey cast +3), local fading, lengthwise veins, whiskers, worn seams; weave tile from Poly Haven Denim Fabric 06 (CC0, 25.4 cm, tools/denim6_tile.py; source PNGs in assets/textures/polyhaven, not committed).
- Construction as geometry (web/src/live/construction.js): waistband/hem rims, 7 belt loops, shank button. Open: front loop tilted.
- Drape: controlled tests on the same body/size/pose (visual-match/work/collection/trousers/diag/tv, tv2, mv). Bending/shear/seam stiffness/collision gap do not remove the hip wings: they come from the pattern (estimated garment hip 113 cm makes the back panel 29.25 cm wide at the hip vs 27.8 at the crotch). Candidate hip 104 cm is a pattern ASSUMPTION (no hip on the AML chart), not yet adopted; it also shortens the back outseam by 1.1 cm (to check). Preview subdivision does not remove folds (raw ≈ subdivided). Movement test added to tsolve.py (move=1).
- Blocker: size grading stretches the denim waistband up to 28 % instead of letting it sit higher (strain limit not holding when the band shrinks); size grid not re-run; only the base drape is exported for the denim test variant.

### 7 Dec — blue jeans (default trousers): front hem outside the sneaker
- Cause: collision skin v1 dropped all foot points under 0.12 m, leaving a hole round the ankle behind the tongue; the jeans' front hem fell into it. Skin v2 (tshell2: foot cut at 0.05 m, laces and eyelets kept) closes it.
- Fix: visual-match/work/collection/trousers/jfix.py re-drapes only the lower legs of the fixed jeans mesh on skin v2 (waistband held, same lengths and hem width, no pins) and writes web/public/live/jeans_r3.bin (bind-space offsets, same format as r2). garment.js loads r3 by default; `?jeans=r2` shows the version before, `?jeans=before` none.
- Checked: 0 edges stretched > 2 cm, no points inside the skin; browser close-ups front/side before and after, both feet, rest and idle (scripts/shoe-shots.mjs): the front hem lies over the tongue and first lace row, toe visible.

### 7 Dec — 170 cm test: broken geometry traced (render + start placement), W28 170 vs 188 valid
- The spikes and open faces in the 170 cm clay renders came from the **preview render**, not from the trousers: tview.py drew the fitted body (collision skin v2, 45,210 points) with the faces of skin v1 (46,080 points; 1,966 faces out of range). Fixed: tview takes the faces of the skin the fit used (the fit npz now stores `shellw`).
- Checked separately: 170 body and shoe colliders valid (finite, no flipped faces, longest edge 11 mm); garment raw sim valid (longest edge 16.2 mm, same as 188); export round trip (int16) max 0.008 mm from the sim, same inv, same triangles (whole back panels turned on purpose); winding consistent per panel (no directed edge twice) and outward ≥ 99.8 % near the body, 188 and 170.
- Second fault, in tfit.py start placement: the waistband lift searched up to the cut top edge of the skin (a slice of a few points read as a 60.8 cm "girth"), so on 170 cm the trousers were lifted 9.5 cm above the waist and dropped 6.5 cm (edges stretched up to 13x during the body change). Fixed: the search stops 1.5 cm under the skin top; lift now 3.0 cm to the real waist (79.5 cm girth at y 1.076). End state almost unchanged (band 1.075, crotch 80.8, hem 4.6/4.4). Affected: all earlier 170 cm runs (comp 40/4/1); the 188 cm sizes were not.
- W28, same fabric settings (comp 40), same camera: 188 cm band top 117.0, crotch 90.8, hem 12.1/9.8 cm, inseam 3D 82.4/81.9 (pattern 82.5); 170 cm band top 107.5, crotch 80.8, hem 4.6/4.4 (front min 3.2/3.0), inseam 3D 81.3/79.2. No fabric under the soles (lowest point 2.3 cm, ≥ 4 mm from the shoe).
- Open: on 170 cm the right leg (resting on the shoe) loses 3.3 cm of inseam to compression and shows a smooth bag 6–8 cm above the hem instead of a buckle: the material's compression setting, not geometry. Full size range not recomputed yet.

### 7 Dec — compression test 170 cm (188 cm control), transient stretch
- Setup: W28, same pattern, body, sizes and other fabric settings; only comp 40 vs comp 4 (tfit comp=). Inseam measured along the same seam edges (pattern vs after, diag/comp.py), per section from the hem.
- Inseam right leg 170: comp 40 79.2 (−3.3, mostly the top 40 cm: −1.9); comp 4 81.0 (−1.5). Left 81.3 vs 82.9. 188 control: 82.4/81.9 vs 83.1/82.4 (pattern 82.5).
- Shape: comp 4 does **not** turn the smooth bag into a kink above the shoe. Same horizontal ring-shaped bulge 13–18 cm above the hem, now on both legs, and the hem flares wider (largest deviation from a straight front profile 5.3 cm R at comp 40; 5.6 R and 5.9 L at comp 4; 188: ≤0.3 cm). So the earlier note ("compression setting") was wrong: compression explains the lost length, not the shape of the bulge. Not adopted; comp 40 stays.
- Contact (rest): no cloth under the floor or the sole in any run; on 170 the hem rests on the heel cap (lowest 1.0–2.6 cm) and over the instep (front ~8 cm). Movement check in the browser not done: these fits are not exported (exporting would change the shown denim).
- Transient ×3.4 stretch: the edges directly under the waistband seam (band to first panel row, all round), while the band is carried with the skin during the body change (0.05–1.3 s); released within one frame, ends at max 1.77 as in the normal end state. plast 0 so the rest shape cannot change; band–panel edges return to their start length; a morph twice as slow gives the same peak and an end shape within median 0.5 mm. No change kept (a band-blend start was tried and reverted: no effect).

### 7 Dec — shirt prints
- Frost tee: AML-Hoodie-Kit chest (19 cm wide × ~12.7 cm high, aspect kept) and back; Portabella: Château À Main Levée front only, re-extracted from the sharpest supplied photo on the 50 % ink/shirt line (web/scripts/print_art.py; ink area 99.6 %, IoU 0.983 vs the photo; source ~406 px wide, so contours are reliable to ±1 source px ≈ 0.8 mm). Skeleton longsleeves: chest + both sleeves, an outline of the supplied tiger artwork (no original skeleton file), NOLITA block omitted on the sleeves as in the photos. All sizes and positions are estimated from photos, not official.

### 7 Dec — trousers in the browser: shoe contact, sweatpants details, stretch answer, prints round 2
- Stretch "×1.77 max" vs "returns to start length": ×1.77 is current / pattern length on the front crotch J-curve edges at 170 cm (already ×1.52 in the base drape and at 188); those triangles lie within ~5 mm of the skin, clamped between body and seam where W28 is tight, so the hard cap loses against the collision. "Returns to start length" meant the band–panel edges relative to the fit's own start (the base drape), not the pattern: misleading wording. 170 c40: >×1.5 4 edges (0.9 cm²), >×1.2 172 edges / 147 cm², >×1.1 1026 edges / 841 cm² of 11,973 cm²; 188: 2 / 70 (50 cm²) / 604 (558 cm²). No plasticity (plast 0) only means the shape cannot be kept, not that the end stretch is right (diag/endstrain.py).
- What the browser loads: bottoms.js → `trousers/<kind>/mesh.bin` + `<key>.bin` (orig_<size> on the 188 demo model, `<h>_<build>_<size>` otherwise). Denim re-exported from round 5 (W26–W32 at 188, 170 W28 c40) with maps denim_r2 (denim_r1 kept); sweatpants from the new round-2 grid. Previous web files kept in visual-match/work/collection/trousers/diag/web_prev_denim and web_prev_sweat (not in git; the committed versions are in history).
- Shoe contact: denim 170 W28 and 188 W32 front hem over tongue and laces with a break, toe visible, rest and idle; W26–W30 at 188 end above the shoe (chart inseam 82.5, not lengthened). Blue jeans OK under tee, longsleeve and hoodie. Sweatpants: new base drape on skin v2 with tsolve shoelift (cloth inside the shoe or behind the tongue moved above / in front of it 5× while settling; no pins, same lengths): 0 cloth points inside the shoes in all 80 fits except the base (fixed below). 170 M: hems over tongue and laces, rest and idle. 188 M: hem ends ~4 cm above the shoe collar (105 cm outseam).
- Sweatpants base M on the demo body sat 13 cm under the waist since round 1 (band 1.038 m, crotch 16.7 cm under the body's, stretch up to ×7; the other sizes at 1.17–1.19 m): tfit `liftbase=1` gives it the same waistband placement as every other size → band 1.186, crotch 1.8 cm, max ×1.22. Four fits still moving at the end settled 2 s longer; 160 slim XXL still flutters on the floor (112.5 cm outseam on 160 cm).
- Sweatpants skin: 722 points round the right pocket had up to 100 % weight of the hanging right hand (so they followed the hand). texport now uses only torso and leg body points; 0 arm/hand weights in both trousers.
- Sweatpants construction (web/src/live/sweatparts.js, positions from texport head.construction): gathered elastic band (fine skin over the band in the trouser material, ridges that flatten when the band is stretched), two drawstring eyelets 3.2 cm each side of centre front, two 10 mm cords (28 / 29.5 cm) lying on the cloth with a knot bulge and tail, slanted side-pocket openings (rolled front edge + dark opening, closed at the bar tacks). All skinned with the cloth under them: they follow sizes, bodies and the idle. Open: the knot is a bulge, not a modelled overhand knot.
- Skin showing through the denim band (W28 at the hip): not in the simulation (cloth ≥ 1.5 mm off the collision skin, 0 body points in front of the cloth) but the mannequin's own coarser faces lie up to 0.2 mm in front of the cloth between cloth points. bottoms.js now keeps cloth ≥ 2.5 mm off the shown body (torso and legs above 30 cm, as Fit.touch() does for the tops; spread over neighbours): denim 254 points > 1 mm, 15 > 3 mm (max 5.3 mm, all on the band over the hip bone); sweat max 1.4 mm; 70–100 ms. Body never hidden.
- Denim belt loops: frame from the exact pattern point and the band direction (was the nearest render point and a neighbour: up to ~30° tilt); top flush with the band edge, bottom 8 mm under the band seam. Checked front, quarter, side, back.
- Entering either trouser page starts with the black hoodie as top. Prints: Frost chest 15 × 10 cm (COLLECTION.md); skeleton longsleeves marked unresolved and the outline stand-in withdrawn (files kept); Portabella compared side by side with the photo.

### 7 Dec — fine-mesh test (lower leg), not adopted
- Mesh: tpattern `fine=.005` → pc28lf_pat.npz: same pattern, sizes and fabric as round 5; edges 9 mm above, 5 mm from the knee down, smooth blend over 15 cm (35,920 points, min triangle quality 0.50). Without `fine=` tpattern gives the identical pc28 pattern. Drapes and fits: diag/run9.sh (drapes, 188/170 coarse it7) and diag/run9b.sh (fine fits with `pat=`; the run9 fine fits read the coarse index ranges and are invalid).
- Resolution dependence: hinge stiffness, stretch compliance and mass are per area/edge and consistent; the self-collision radius came from the global median edge (on the fine mesh 2.45 mm everywhere) and is now per point (`radloc`, default; identical 2.75 mm on the uniform mesh, 2.12–2.75 mm on the fine one). Iterations 4 → 7: no change on the coarse mesh (sub 48 converges), small on the fine lower leg. No local bending change.
- Results 170 W28 (188 control): 0 cloth points inside shoe or body, end speed 0 in all. Lower leg max stretch ×1.16 coarse / ×1.21 fine it4 / ×1.18 fine it7 (188: ×1.08 / ×1.12). Inseam loss right −3.3 cm coarse / −1.5 / −1.9; front-profile deviation L/R 1.8/5.3 vs 4.7/4.0 vs 4.7/5.1 cm. Visually (clay and browser, `?trousers=fine` → web/public/live/trousers/denim_fine, rest and idle, both feet): the same ring-shaped bulge above the shoe, now on both legs and slightly sharper; no natural diagonal kinks. comp 40 coarse stays the base; the fine export is a preview only.

### 7 Dec — outfit per product
- The outfit follows the page's product only (web/src/main.ts `outfit()`): every top with the blue jeans, both AML trousers with the black hoodie; nothing carried over from the previous product, on card clicks, direct addresses, refresh and back / forward. Top and trouser sizes are kept apart (a picked top size survives a trouser page in between). web/scripts/outfit-check.mjs: denim → 7 tops → denim, sweat → 7 tops → sweat, denim ↔ sweat, back / forward, refresh, direct address, two rapid click series: all correct, exactly one top on the model, and in every animation frame with the veil not fully opaque the model shows the outfit before or after the change, never a mix.

### 7 Dec — size on load, image views, top over the AML trousers
- Size: every product page opens with a size chosen and the model wears it (no "Select Size"). M for hoodies, T-shirts, long sleeves, sweatpants; AML denim has waist labels only, so its M is defined in main.ts (`M_EQUIV`): the sweatpants chart gives M = waist 30–32, i.e. the denim label "30–32" (3D drape W30). A picked size is kept per product for the tab; otherwise the default. outfit-check.mjs checks the label and the size actually worn.
- Image views (top left of the viewer, web/scripts/flats.py → web/public/page/flat): front / back flat lays from AML's own pictures only. T-shirts and long sleeves front + back (email pictures), green hoodie front + back, denim and sweatpants front only (no back supplied), black and grey hoodie none (their card pictures come from a generated draft sheet, so no thumbnails are shown). The flat lay fades in over the model, contained; the scene loop skips its work while it is shown (one loop: 60 steps/s, idle time frozen) and camera, pose, size and body are unchanged on return. Reset button and height label only in 3D. A product change returns to 3D under the loading veil and redraws the thumbnails there. views-check.mjs (desktop and 390 px): all checks pass.
- Top over AML trousers (web/src/live/layer.js): every top was fitted over the blue jeans (Fit.touch, body tie and live cloth all rest on the jeans), so the AML waistband, loops, button, cords and hips came through the hoodie. When AML trousers are shown, the top is moved out to 4 mm over the trousers actually shown (cloth + construction parts) in the standing pose, the push spread on a 1 cm field (largest within one cell, then a 5-cell blur keeping the larger) so shell, lining and rib move together; with the blue jeans the top's own positions come back exactly. 220 ms. Denim: clipping at hip, back and button gone. Sweatpants: still contact under the hem rib where the gathered panels lie deeper than 5 cm under the rib (being redone with the new wearing height).

### 7 Dec — round 6: wearing height, looser legs, shoe-contact regression test
- Wearing height first (diag/wear.py, web/scripts/wear-check.mjs with rings, top hidden). Old fits sat high: denim W30 band top 1.15–1.17 m (natural waist 1.195), sweatpants M slid to the natural waist; their hems hung above the shoes with the ankle bare at 188 cm (the "folds above an exposed ankle" were that old fit, not deformation). New: denim W30 band top 1.136–1.146 (5.9 cm under the natural waist, band x0.99, crotch point 2.5 cm under the body's), sweatpants M 1.105–1.127 (elastic at the low waist, crotch 8 cm under the body's: a dropped crotch). Inseam as worn vs. the reference: denim W30 82.8 against the chart's 82.5 (an official chart measurement); sweatpants M 75.6 against 75.6 — **correction (7 Dec, integration pass): 75.6 cm is not a chart measurement.** The sweatpants chart gives only outseam, flat waist, flat thigh and flat hem. The 75.6 is the pattern's own inseam, derived in tpattern.py from: chart outseam 105 cm (official) + an assumed waistband of 4.5 cm + an assumed front rise of 32 cm (graded +1 cm per size step), with the hem level solved so that waistband + side seam = the chart outseam. The worn value only shows that the simulation keeps the pattern's length. See the measurement table below. Export, skinning and idle do not pull the trousers up: shown vs solved within 8 mm through the idle, hems within 1.1 mm.
- tfit seat=1: the band is placed where it is worn on that figure (elastic: girth halfway natural waist / hip; rigid: lowest height where the band fits, now over half its 4 cm width — seatw .5; with its top edge only, W30 went 2.9 cm too low and the back panels under it stretched to x3.7). seatmin .015: a drape within 1.5 cm of its seat is not moved (a held band moved 1 cm down went into the skin at the back). Gravity stays on while the band moves (no spring-back).
- Drapes (tsolve drop=.08 holdband=1): started 8 cm higher and lowered onto the shoes with gravity on, the band then fixed in the solver. The rejected try (swMr6_A, started where worn) had its hems inside the shoes and the front hems behind the tongues — the preview the user flagged; it was never exported.
- Looser fit, chart measurements unchanged (waist, rise, thigh, inseam, outseam, sweat hem): denim hip = waist + 22 cm (was 17), knee and hem 0.86 x thigh (was 0.78), fabric softer (B 1.5e-3 / hem 3e-3, was 3.5e-3 / 6e-3: a material assumption); sweatpants knee half-way between thigh and hem. All assumptions, in tgarments.json.
- Shoe contact, both trousers, both feet, rest and idle (t 0 / 1.3 / 2.7), after size, body and product changes: front hem on the instep / laces, outside and over the tongue, toe free (6–14 cm at 188; denim at 170 covers more, toe free 3.6 cm). Back: hem 1–3 cm above the heel collar at 188 (a strip of ankle on the sweatpants); little break over the instep at 188 (the chart inseam leaves little spare length); gathering on the shoes at 170.
- Regression test, three places: visual-match/work/collection/trousers/diag/shoecheck.py (cloth in a shoe: shoe 5–11 mm above it on both sides and ahead and behind; behind the tongue: leg skin behind it and a flap ahead that stands 1 cm higher; toe free >= 3 cm), run by texport.py on the demo-body fits — the export stops on a failure (shoeok=1 overrides); web/scripts/shoe-check.mjs (`npm run check:shoes`) runs the same rules on what the page shows (CPU-skinned trousers and sneakers, world space): AML denim, sweatpants and the blue jeans, both feet, rest + idle, size change, 170 cm average, product switches, and a negative control (?trousers=regress loads the rejected drape from public/live/trousers/sweat_regress and must fail). Result: all ok, control caught (16 points in the shoe, 30 behind the tongues).
- Sizes: only the base sizes are solved in round 6 (denim 30–32 = W30, sweatpants M; 188 demo model and 170 average). Old grid files of the other sizes (previous mesh) are removed from public/ (kept in git). Picking another size or body now shows a visible note under the size ("Size 32–34 is not calculated in 3D yet. The model still wears size 30–32 on the 188 cm demo model."), not only inside the collapsed model panel. Full sizing batch: next.
- Checks: outfit-check, views-check, typecheck, shoe-check all ok.

### 7 Dec — integration pass: measurement sources (official / assumed / simulated)
Three kinds of number, kept apart. Only the first kind comes from AML.

| Kind | Denim (sizes 26–28 … 36±) | Sweatpants (S … XXL) |
|---|---|---|
| **Official chart** (tpattern.py `DENIM`, `SWEAT`) | outseam 108–112, flat waist 36–46, inseam 82.5 (all sizes), front rise 26–30, flat thigh 33.5–39.5 | outseam 102.5–112.5, flat waist 37.5–47.5 (relaxed elastic), flat thigh 37–41, flat hem 23.5–25.5. **No rise, no inseam.** |
| **Pattern assumption** (tpattern.py `EST`, `tgarments.json` patargs) | waistband 4 cm, hip = waist + 22 cm (`hipease`), knee = hem = 0.86 × thigh, crotch extensions, hip drop 16 cm | waistband 4.5 cm, **front rise 32 cm at M, ±1 cm per size step**, hip = 2 × (flat waist + 12), knee halfway thigh–hem, gather 1.22 into the elastic |
| **Derived from the two above** | — (inseam, rise and outseam all on the chart) | **inseam S 73.5 / M 75.6 / L 77.6 / XL 79.6 / XXL 81.5 cm**: hem level solved so that waistband + side seam = chart outseam, with the crotch level set by the assumed rise. Back rise 39.6–44.9 follows from the assumed curve. |
| **Measured on the simulation** (diag/wear.py, as worn on the demo body) | W30: band top 5.9 cm under the natural waist, inseam worn 82.8 | M: band top ~9 cm under the natural waist, inseam worn 75.6 (= the derived pattern value, not a chart check) |

### 7–8 Dec — integration pass: GPU, no-preview cover, layering, floor, hoodie size, crotch investigation
- **Checkpoint**: approved trouser drape and hem-over-shoe contact = tag `checkpoint/drape-approved` (ee997b5). Not changed by anything below.
- **GPU warning fixed** (20 samplers > 16): `AML_Cotton` used 20 (uArmIx … directionalShadowMap). armshape.js: arm ids now a vertex attribute (`aArmId`) instead of a texture; textile.js: jersey / rib / loop / far knit tiles in one `sampler2DArray` (`tKnit`). Now at most 16 in any program, no warnings (scripts/tex-units.mjs). Pixel check before/after, desktop and phone (390×844, DPR 3), five tops: max difference 0–8 / 255 (scripts/tex-shots.mjs, tex-compare.py). shoes.js: no `sheenColor: undefined` (console warning).
- **No 3D preview yet**: a size / body without a fit covers the model with a notice (#noPreview) and pauses rendering; the previous fit is never shown under the new labels.
- **Hoodie over AML trousers (layer.js)**: on 170 cm the denim hip and a belt loop came through the hoodie side and the back rib was crumpled (pushes up to 4.4 cm along creased-seat normals). Now each hoodie point inside the trousers' outer radius (per 4 mm height × 2° round the hips' axis, all trouser parts) is moved level and outward to 4 mm outside it, spread as before. Sweatpants cords hung straight down through the rib: under a top they are now pressed onto the cloth down to the top's hem (sweatparts.js `cover`, set by layer.js) and come out below the rib. scripts/clip-check.mjs (denim 30–32 / sweat M, 188 and 170 average, rest + idle): no trouser part outside the hoodie, no cord in the cloth.
- **Floor / sole**: diag/floorcheck.py (every solved fit) and the browser shoe check: no cloth under y = −1 mm, none under or in the sole (below 3 cm, > 2 mm inside the shoe outline). All fits so far ok; at 170 cm the hems rest on the floor beside the shoes (natural contact, counted, not failed).
- **Hoodie size**: on the trouser pages the black hoodie is always its default M (the approved fit, scale 1, height follows the body); a size picked on the hoodie's own page no longer carries to the trouser pages (scripts/outfit-check.mjs case 7). AML chart: M = length 68.5 cm, chest 65 cm flat, recommended 5'8"–5'10"; on 188 cm its hem is at 0.906 m, i.e. at the body's crotch (0.904) — that is the chart length, not a scale error.
- **Crotch investigation** (diag/crotch.py, scripts/crotch-views.mjs with the hoodie hidden):
  - Demo body, default sizes (the approved fits): denim W30 crotch 2.5 cm under the body's crotch, band top 1.136 (5.9 cm under the natural waist), front rise as worn 25.8 cm vertical (chart 28 along the curve); sweatpants M crotch 8 cm under the body's. Nothing pulls these up. The denim crotch height is fixed by the official chart (rise 28 + inseam 82.5 ≈ outseam 110) and the approved hem; the AML flat lay suggests a longer rise (~30 cm) and shorter inseam (~76.5 cm) than the chart, but the chart is the official source. No pattern change made.
  - **Other denim sizes and bodies: defect found, not yet fixed.** When the band seats lower than the base (bigger sizes) or the figure is shorter, the garment crotch stays on the body's crotch and the front rise folds under the band: orig W32 rise 16.5 cm vertical of 29, W36 14.2 of 30; 170 average W30/W32/W36 crotch at the body's crotch. Small sizes (W26 / W28 on tall figures) are the reverse: rise stretched up to 1.26 (a tight size sitting on the crotch). Sweatpants hang free (4–10 cm under) but their rise is 15–25 % shorter than the pattern's.
  - Tests (diag/run20–22.sh, fits_x): friction 0.15, compression 10, longer settling — no change; softer denim (B 8e-4) drops the W32 crotch 7.6 cm but changes the approved legs and put 13.5 mm of cloth into the body (rejected); leading the crotch down during the change (crotch guide) — it went down, then the legs pressed into the shoes and floor while the band was lowered pushed it back up (rejected, code removed). Cause: the leg tubes stand on the shoes (the approved hem contact) and their bending stiffness carries the crotch.
- Grid round 6 stopped at 76 of 164 fits (fits_r6), not exported until the crotch question is settled.

### 8 Dec — crotch: option A tested and rejected, all 76 fits re-checked, only clean fits shown
- **Reference kept**: `checkpoint/drape-approved` (ee997b5). Approved = hem outside and over the tongue, toe visible, no penetration. Denim 30–32 and sweat M on the demo body are byte-identical to before.
- **Better measure** (diag/crotch.py): the chart's rise is measured along the curved seam, so a short vertical rise alone proves nothing. Now per fit: room to the body's crotch, vertical rise, **rise along the cloth** (band height + 3D length of the sewn front crotch seam), **fold** (how far the seam climbs back up on its way down from the band; 0 = one smooth curve), chord/arc, highest seam point touching the body (where it rests or is caught), leg stacking. Approved denim 30–32 / 188: room +2.5 cm, vertical 25.8, along the cloth 29.9 (chart 28 + band), fold 0, chord 0.89.
- Internal size names next to the official ranges: denim W26 = 26–28, W28 = 28–30, W30 = 30–32, W32 = 32–34, W36 = 36±.
- **Option A — lower leg softer** (tfit.py `lowleg=f`, default 1 = off): bending stiffness of the leg fabric falls off smoothly towards the hem (f × B from the hem to 20 cm above it, back to B at 45 cm, smoothstep; hem fold, stretch, shear, band, pattern, body unchanged; one rule for all sizes). Tested f = 0.5 and 0.3 (diag/run23–24.sh, fits_low):

  | fit | before | lowleg 0.5 / 0.3 |
  |---|---|---|
  | 30–32 (W30), 188 (reference) | fold 0, room +2.5 | unchanged (max 6 mm) |
  | 32–34 (W32), 188 | fold 3.1, room +0.2 | fold 1.6–1.8, room +5.1, **cloth 7.6–11.6 mm into the body at the band** |
  | 36± (W36), 188 | fold 4.0 | 3.7 (no real change) |
  | 36± 170 average / 32–34 170 slim | fold 4.2 / 5.6, 19 mm into the body | unchanged |
  | 30–32, 170 average (crumple under the band) | 18 sharp creases | 23 / 34 (worse) |

  Rejected: not adopted, no fit recomputed with it.
- **Remaining cause** (not the lower-leg material):
  - Oversized rigid bands: the wearing rule (seat=1) lets a band slide to the lowest height where the figure fits inside it; on these figures the girth only grows down to the crotch, so W32 / W36 seat 10–17 cm above the body's crotch while the rise is 29–30 cm. The crotch then has to hang 11–15 cm below the body (legs stacking 13+ cm on the floor) and the solver instead folds the rise and holds the band's lower edge in the soft tissue (19 mm). A real band that large would need a belt; there is no valid fit to show without one.
  - Shorter figures: the crumpled strip under the band at the wearer's right hip on 170 cm average 30–32 (it looked like a belt loop sticking out; the loops themselves are square to the band, scripts/loop-probe.mjs) forms while the body changes (0.3–1.3 s, up to 99 sharp creases) and is locked when the band is held at its seat (18 creases from 1.4 s on; diag/crease.py on snapshots). Longer rest, lower friction, a free band (6–9), no band move (5), a slower change (28), vertical carry per point (17): none clean. A different body-change transport is needed (open).
- **All 76 fits re-checked** (diag/qa.py: crotch fold, sharp creases under the band / in the seat, body penetration > 5 mm, floor / sole, shoes; log diag/qa_r6.log): 28 pass. Of those, denim fits graded "limit" by texport (band stretched 10–11 %: 170 slim 26–28, 180 average 30–32, 180 slim 28–30) are left out as well.
- **Browser shoe check on every exported fit** (scripts/shoe-check.mjs `ALL=1`: each fit on its own body and size, rest and idle): 9 sweat fits that were clean in the solver's standing pose put 1–3 points under the sole or into the shoe in the browser (160 average L, M; 170 average XL, XXL; 170 slim S, XL; 180 average L, XL; 190 average XXL) — left out.
- **Shown now** (web/public/live/trousers): denim 28–30 and 30–32 on the demo model; sweatpants 14 fits: demo model S, M, L, XL, XXL; 170 average M; 170 slim M, XXL; 180 average XXL; 180 slim S, M, L; 190 average XL; 200 average XXL. **Removed: denim 30–32 at 170 cm average** (the crumple; the file stays in git history, the fit in fits_r6). Every other size / body shows "No 3D preview" (between two heights both neighbouring fits must exist, so most in-between heights are covered too).
- Grid not completed (88 fits not computed): with the known causes above it would add the same defects.
- **Pushed and live (8 Dec, 09:03 UTC)**: project 50418da → aml3dsize d8ab528 (main, no force). Vercel deployed it within a minute: https://amainleveemember3d.vercel.app/ serves the same build as local (index-J9Xz8gFF.js, last-modified 8 Dec 09:03:28 GMT); all 9 product routes behind the password (/ 303, pages 401 without it); with it the denim and sweatpants pages, the exported trouser files and the sneakers load (denim 170 cm 30–32 correctly absent), and trouser, sneaker and character files are refused without the session cookie (401). In a real browser (scripts/live-shot.mjs) denim, sweatpants, hoodie and tee render without errors. Checks: scripts/deploy-check.mjs, scripts/live-shot.mjs.

### 8 Dec — live check: denim availability, long-sleeve prints
- **Denim on the live site** (web/scripts/live-denim.mjs: every size × demo model + 160–200 cm × slim / average / broad, 80 combinations, as a visitor): 3D preview in **2 of 80**: 28–30 and 30–32 on the demo model, both render correctly; every other combination shows "No 3D preview". Same as the export manifest (web/public/live/trousers/denim: orig_W28, orig_W30), so nothing was lost in the deployment.
- **Why so few**: only fits that pass every check are shown (diag/qa.py, diag/qa_r6.log). The other denim fits fail on the rise folding under the band (larger sizes / shorter figures), sharp creases under the band (170 cm average 30–32), cloth > 5 mm in the body, or the band stretched more than texport allows for rigid denim (×1.08: small sizes on bigger figures, "limit": 170 slim 26–28, 180 average 30–32, 180 slim 28–30); 88 of the 168 size × body combinations were never simulated in round 6. The browser needs both neighbouring heights, so a single good fit at one height does not cover the heights around it.
- **Test crotchcap** (tfit.py `crotchcap=k`, off by default; diag/run27.sh, fits_cap): band top at most body crotch + 0.92 × front rise. Approved 30–32 on the demo model unchanged (identical drape). It cleans the body contact of 26–28 on the demo model and 170 average, but their bands stay stretched ×1.09 / ×1.195 (too small for those figures: "limit"); the other 6 still fail (creases, body). **Not adopted**, no export changed.
- **Long sleeves had no prints**: missing artwork (products.json `prints: []` since the outline of the regular tiger was withdrawn on 7 Dec), not a material or deployment fault (the print path is the tee's; the withdrawn files were deployed but unused). Fixed with the skeleton artwork the user supplied on 8 Dec: chest = "black ink chest print-2", sleeves = "stencil-4" (matched with the AML picture; details in docs/COLLECTION.md). web/scripts/print_skel_art.py → print_skel_chest.webp, print_skel_sleeve.webp; both long sleeves: chest on the wearer's left (15 cm), tiger on the front of each sleeve and "À MAIN LEVÉE" on the back, the right sleeve mirrored as in the AML picture. Checked in the browser (web/scripts/ls-print-shots.mjs) on Optic White and Jet Black at M, XS, XXL. Ink colours, drapes and shoe contact unchanged.
- Tests: shoe-check (control caught), clip, outfit, views, reset, tex-units (max 16; long sleeves 15), typecheck, build: all pass.
- **Prints revised before the push (user review, 8 Dec)**: the supplied skeleton artwork is documented as a **generated reconstruction**, not AML's file (COLLECTION.md, print_skel_art.py; lettering style and size differ from the pictures). Chest size measured on the long sleeves' own pictures (ghost-mannequin shots, scale from the chart length): 14 cm wide, 2 cm higher; centre 10 cm out (12 cm in the pictures; at 12 cm the dropped sleeve covered the tiger's head at XS and M). Sleeves: textile.js `setPrints` takes a `crop` per print, so tiger and lettering are placed separately; wearer's right sleeve: tiger mirrored as in the pictures, lettering on its own and readable (the pictures show it mirrored; whether that is the real print or a mirrored mock-up is not confirmed — readable text is a demo choice). Other garments' prints pixel-identical after the shader change (tex-shots, max difference 0). The previous version of this entry (15 cm, right sleeve whole-mirrored) is superseded.

### 8 Dec — denim grid classified; crease under the band: three causes ruled out (not fixed)
Of the 80 size × body combinations the page offers (5 sizes × demo model + 160–200 cm × slim / average / broad):

| Class | Rule | Fits |
|---|---|---|
| Shown | all checks pass, band ≤ ×1.08 | 2: 28–30 and 30–32 on the demo model |
| 1. Physically too small | the rigid band has to stretch more than ×1.08 at the lowest height it fits on that figure (texport "limit") | 18: 26–28 on every computed figure; 28–30 on 170 average, 180 average/slim, 190, 200; 30–32 on 180 average, 190, 200; 32–34 on 190, 200 |
| 2. Fails although the band fits | pattern / placement / solver: rise folding under the band (32–34 and 36± on short figures and on the demo model), sharp creases 1–3 cm under the band after a body change (160 average 28–30, 170 average 30–32, 170 slim 28–30, 180 slim 30–32), cloth in the body | 18 |
| 3. Not computed | round 6 stopped (bodies 160 slim/broad, 170/180 broad, 190/200 slim/broad; 180 slim 32–34 / 36±) | 42 |

Representative class-2 case: 170 cm average, 30–32 (band ×1.049). The creases sit in the panels' top rows, 0.6–4.5 cm under the band seam, on the wearer's right side (the same place on 180 slim 30–32, 170 slim and 160 average 28–30); the seam row itself is stretched (×1.05–1.16), not pushed together. Ruled out, each with a run and the qa check (scripts kept in diag/):
- fold memory during the change (run28, `plastchg`): denim already runs with `plast 0`; identical result. Code removed.
- the band frozen in every direction by holdband (run29, `holdy`: hold only its height): more creases (25–43), the base fits moved 7–10 mm. Code removed.
- band and cloth carried down by different amounts (diagnostic `dbgcarry`): the band's own carry differs from the cloth's by −0.2…+0.5 cm only. Code removed.
Still open, not fixed: the cause of the crease under the band after a body change. No checks were relaxed; nothing new exported.

### 8 Dec — outgoing check before the push (aml3dsize, origin/main..HEAD = 4e442f0, 1cf2044)
- 11 files: docs/AML_DEMO_FINAL_HANDOFF.md, docs/COLLECTION.md, web/public/live/tex/print_skel_chest.webp, print_skel_sleeve.webp, web/scripts/deploy-check.mjs, live-denim.mjs, live-shot.mjs, ls-print-shots.mjs, print_skel_art.py, web/src/live/textile.js, web/src/products.json.
- No .env, logs, cookies, browser storage, tokens, keys or temporary files among them; .env is git-ignored in the clone (.env.example, already on origin, holds no value). Scripts read the password only from the environment (process.env.DEMO_PASSWORD) and never print it or a cookie. The password value itself is in none of the files as a word (a check that compares it without printing: the only matches are inside the repo name and a folder name). The two webp files carry no metadata (VP8 only). Nothing had to be removed.
- Prints go as a demo version with the known differences listed in COLLECTION.md.
- **Performance phases 1 and 2 (8 Dec 2026, branch `perf/phase1-2`, local only: not merged, pushed or deployed):** versioned caching behind the gate, quantised hoodie, context-loss recovery, GPU trim, cloth and size/body fit in Web Workers, lighter hoodie depth geometry, spread-out texture upload. Report with baseline vs phase 1 vs phase 2, visual matrix and phase 3 research: `docs/perf/final_2026-12-08/RAPPORT.md`. All figures are Mac measurements or emulation; the physical-phone items in section 8 stay open.
