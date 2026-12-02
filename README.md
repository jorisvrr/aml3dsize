# AML: live 3D Tiger Hoodie (private concept demo)

This is an interactive product page for À Main Levée:
- a mannequin plays a continuous idle animation in the washed-black Tiger Hoodie, with jeans and sneakers;
- you can move its arms and pull the fabric directly on the model;
- the camera turns and zooms with drag, scroll or pinch;
- "Explore the fit" shows an illustrative S/M/L/XL comparison on the same body.

There are no visible controls; the model is the interface. The page sits behind a password gate.

It is a private concept demo: not an official AML page, and not commissioned or endorsed by AML. Size variations are
illustrative, not AML's size chart.

## Run locally

```sh
cp .env.example .env          # set DEMO_PASSWORD (the private gate password)
cd web && npm install && npm run build
cd .. && node --env-file=.env server/serve.mjs     # http://127.0.0.1:4173
```

The project path may contain `::`, which breaks `npm run` binary lookup, so the scripts call `node ./node_modules/...`
directly.

**Keep this repository private.** It contains AML's artwork (`web/public/live/outfit.glb`,
`docs/demo-recording.mp4`), used without public permission. See ATTRIBUTION.md. A screen recording of the demo is in
`docs/demo-recording.mp4`, as an alternative to the live page.

## Verify

`cd web && node --env-file=../.env scripts/verify-live.mjs` runs in installed Chrome, through the gate. It checks:
- load time and transfer size;
- idle animation, arm limits (including extreme drags), fabric pull and recovery;
- orbit, zoom, the four sizes and repeated interactions;
- mobile touch and pinch;
- console errors.

Results go to `renders/browser/live/`.

## Structure

- `web/`: the page (Vite + three.js):
  - `src/live/scene.js`: scene and adaptive quality;
  - `src/live/cloth.js`: XPBD cloth proxy;
  - `src/live/ik.js`: arm IK with anatomical limits;
  - `src/live/size.js`: illustrative sizes;
  - `src/live/textile.js`: tiled fabric detail.
- `server/`: password gate and static server.
- `source/character/`: editable source of the AGPL figure.
- `licenses/`, `ATTRIBUTION.md`: licences and credits. **Read before any public deployment.**
