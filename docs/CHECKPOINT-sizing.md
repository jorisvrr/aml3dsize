# Checkpoint: sizing phase (updated 3 Dec 2026, 22:50)

STATUS 2026-12-04 02:00: FINISHED and committed locally (9ef75ff). PUSHED to aml3dsize main (364c48d). NOT LIVE: Vercel still serves the 2 Dec version, which is open without a password. See docs/SIZING.md for limits. Next: look at the Vercel deployments page (build failed, blocked author, or not connected to GitHub).

## Rules that still hold
Branch `develop` in the project's own local git (no remote; the git in the home folder belongs to someone else: never commit there).
4173 = approved version, keep as is until checks pass. 4196 = test copy of the sizing version. Never commit `.env`, never print the password.
Keep page design, empty recommendation cards, inactive shop actions, Standing Idle, relaxed hands, approved mannequin + M as reset.
Label: "approximate visual fit preview". No accuracy or fewer-returns claims. Plain-language replies with tables.

## Done
- Checkpoint commit `a891acb` (realism pass) on `main`; `develop` created from it.
- Size chart: source picture says only "Chest" and "Length". 57-73 cm cannot be a body or full garment circumference, so chest = flat width (one layer). Length = high shoulder point to bottom of rib (assumed).
- `visual-match/work/sizing/`: `body.py` (per-bone figure, 160-200 cm x slim/average/broad, tapes solved), `figs.py` -> `figs.json`, `grade.py` (pattern per size, chart exact, rest estimated), `shell.py`, `fit.py` (cloth solver per size x figure), `grid.py` (all 95 drapes -> `fits/`), `export.py` + `contact.py` (-> `web_fit/`), `site.sh` (copies web_fit to `web/public/live/fit`, builds the test copy served on 4196).
- Website: new `web/src/live/fit.js`; small edits in `scene.js` (fit hooks, `setFit`), `cloth.js` (`reshape`). `?sizes=before` = earlier illustrative sizes.
- First pictures 170/180 x S/M front/side/back looked good (clean hem, tiger undistorted). Fixes made since: hood and cuffs keep their approved shape (dark spots on the hood).

## Still to do
1. Wait for `grid.py` (restart with `python3 grid.py` in the sizing folder; it skips finished files). Delete old `web_fit/*_*.bin` made before the hood fix, then run export in 8 parts: `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P export.py -- K 8` (K=0..7), then `./site.sh`.
2. Page controls in the Sizing section (`web/index.html`, `web/src/main.ts`, `style.css`): height 160-200 cm, build slim/average/broad, reset to demo model, short "approximate" note; XS and XXL selectable (`product.json` sizes3d); replace the old line "3D sizes ... simulated from one garment"; label on the picture only if it stays small.
3. Checks: 170/180 x S/M front/side/back labelled sheet; garment measurements equal between heights; all sizes and range; idle, arm drag, fabric drag, release, rotation, zoom; desktop and simulated phone; `scripts/page-check.mjs`, `scripts/gate-check.mjs`.
4. `docs/SIZING.md` (chart convention, estimates, limits). Commit on develop.
5. Deploy (below), verify, report, update memory `project_aml_fitting_room.md`.

## Deployment
- Target: https://amainleveemember3d.vercel.app/ . It was deployed 5 minutes after the push of `63e1130` to the PRIVATE repo github.com/jorisvrr/aml3dsize (main), so that repo is almost certainly connected (Root Directory `web`). git over https works from this Mac; gh and the Vercel CLI are NOT logged in.
- CHECKED 3 Dec 22:46: the live site is OPEN, no password (page 200, character_fashion.glb 200). The gate lives in `server/serve.mjs`, which Vercel does not run. A Vercel routing middleware (`web/middleware.js`, runs before every file) must carry the same gate and refuse everything when `DEMO_PASSWORD` is missing.
- `DEMO_PASSWORD` must exist in the Vercel project's Environment Variables. That cannot be set from here (not logged in): only Joris can. Do not put the password in the code.
- Push route: scratch clone of aml3dsize, rsync the project's web/server/docs, commit, push main. Test the middleware locally first.
