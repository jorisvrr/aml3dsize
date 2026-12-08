# À Main Levée: 3D fitting room (private concept demo)

Product pages for nine pieces of the AML collection (hoodies, T-shirts, long sleeves, Washed Black denim, sweatpants), each with a live 3D model:
- the model wears the piece in the chosen size, made from AML's size charts;
- height (160–200 cm) and build (slim / average / broad) of the model can be changed;
- turn, zoom, pull the fabric or move an arm; the reset button returns the camera;
- front / back flat lays next to the 3D view where pictures exist.

The fit shown is a calculated estimate, not a size recommendation. Trouser sizes or bodies without a checked 3D fit are marked in the size list ("No 3D for this model") and the model is covered with a note instead of showing another fit.

It is a private concept demo: not an official AML page, and not commissioned or endorsed by AML. The pages sit behind a password gate.

## Run locally

```sh
cp .env.example .env          # set DEMO_PASSWORD (the private gate password)
cd web && npm ci && npm run build
cd .. && node --env-file=.env server/serve.mjs     # http://127.0.0.1:4173
```

The project path may contain `::`, which breaks `npm run` binary lookup, so the scripts call `node ./node_modules/...` directly. Deployed on Vercel from `web/` (`web/vercel.json`, `web/middleware.js` for the gate).

## Checks

Run from `web/` against a running server (`PORT=4173`, or a live base URL as the last argument where supported); they sign in with `DEMO_PASSWORD` from `.env` and never print it. Most take an output folder for screenshots.

- `deploy-check.mjs`: is the built version live.
- `gate-check.mjs`, `routes-check.mjs`, `serve-check.mjs`, `net-404.mjs`: password gate, routes, what the browser loads, failed requests.
- `coverage-check.mjs`: every product opens with a working 3D preview; unsupported trouser combinations marked and covered.
- `views-check.mjs`, `trouser-views.mjs`: flat lays and the way back to 3D (desktop and phone).
- `reset-check.mjs`: camera reset.
- `sweat-sizes.mjs`, `live-denim.mjs`: trouser sizes and bodies.
- `shoe-check.mjs`, `clip-check.mjs`, `outfit-check.mjs`, `product-switch.mjs`: hems and shoes, clipping between layers, outfits, product switching.
- `verify-live.mjs`: older end-to-end check of the hoodie page.
- `flats.py`, `thumbs.py`: how the flat-lay and card pictures were cut (their source pictures are kept outside this repository).

## Structure

- `web/`: the pages (Vite + three.js): `src/main.ts` page logic, `src/live/` the 3D scene, `src/products.json` products and size charts, `public/live/` 3D assets and solved fits, `public/page/` page pictures.
- `server/`: password gate and static server for local use.
- `web/archive/live/` (local only, not in this repository and not in the build): earlier asset versions behind debug switches (`?glb=full`, `?mesh=full`, `?garment=old`, `?light=before`, …) and the shoe-check control fixture. The Vite dev server serves them, and `server/serve.mjs` with `ARCHIVE=1`.
- `source/character/`: editable source of the AGPL figure (required by its licence, see below).
- Earlier versions behind debug switches (`?face=…`, `?garment=k2|old`, `?rev=r1`, `?jeans=r2`, `?trousers=fine`) are not in this repository; their files are kept locally.
- `docs/`: notes on assets, sizing, collection and the hand-off log. Their screenshots and videos are kept locally, not in this repository.
- `licenses/`, `ATTRIBUTION.md`: licences and credits. **Read before any public deployment.**

**Keep this repository private.** It contains AML's artwork and product information, used without public permission. See ATTRIBUTION.md.
