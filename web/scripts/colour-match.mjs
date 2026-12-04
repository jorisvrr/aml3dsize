// Colour check against the AML product photos: each product straight from the front in the page's own light, idle paused, and the
// screen position of two flat patches (lower front torso, wearer's right; the chest print) for colour-match.py.
//   node --env-file=../.env scripts/colour-match.mjs <outdir> [id,id,...] [look overrides as JSON]
import fs from "node:fs"; import { browser, fresh } from "./hand-lib.mjs";
const [out, ids = "blue-tshirt,taupe-tshirt,white-longsleeve,black-longsleeve,black-hoodie", over = "{}"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await browser(), res = {};
for (const id of ids.split(",")) {
  const p = await fresh(b, `product=${id}`, [900, 1100]);
  const r = await p.evaluate(async ([over]) => {
    const { a, T, L, B, run } = window.H; const ov = JSON.parse(over); const m = a.garment.hoodie.material;
    for (const [k, v] of Object.entries(ov)) { if (k === "color") m.color.setRGB(...v); if (k === "ink") m.userData.u.uInk.value.setRGB(...v); if (k === "sheen") m.sheenColor.setRGB(...v); }
    const act = a.character.action; act.paused = false; act.timeScale = .001; act.time = 0; run(60);
    L.setView({ yaw: 0, pitch: 0.0, dist: 2.2, target: [0, 1.25, 0] }); run(2); L.render();
    const P = (n) => new T.Vector3().setFromMatrixPosition(B[n].matrixWorld), cam = a.camera, el = L.canvas.getBoundingClientRect();
    const scr = (v) => { const q = v.clone().project(cam); return [el.left + (q.x + 1) / 2 * el.width, el.top + (1 - q.y) / 2 * el.height]; };
    const sp = P("Spine"), s2 = P("Spine2"); const belly = sp.clone().lerp(s2, 0.15); belly.x -= 0.07; belly.z += 0.14;
    const chest = s2.clone(); chest.x += 0.10; chest.z += 0.14; chest.y += 0.02;
    return { belly: scr(belly), chest: scr(chest), rect: [el.left, el.top, el.width, el.height] };
  }, [over]);
  await p.screenshot({ path: `${out}/${id}.png` }); res[id] = r; await p.context().close();
}
fs.writeFileSync(`${out}/points.json`, JSON.stringify(res, null, 1)); await b.close(); console.log("ok");
