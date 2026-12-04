// One product's look from fixed cameras (front, back, chest close-up), loop stopped, same light.  node look-views.mjs <out dir> <product id> [black|grey]
import { browser, fresh } from "./hand-lib.mjs"; import fs from "node:fs";
const [out, id] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); const b = await browser(), p = await fresh(b, "", [800, 1000]);
await p.evaluate(async (id) => { const P = (await import("/src/products.json")).default; }, id).catch(() => {});
for (const [name, yaw, pitch, dist, ty] of [["front", 0.0, 0.02, 2.6, 1.30], ["back", Math.PI, 0.02, 2.6, 1.30], ["chest", 0.0, 0.0, 0.85, 1.42], ["backprint", Math.PI, 0.0, 1.2, 1.38]]) {
  await p.evaluate(async ([id, yaw, pitch, dist, ty]) => { const { a, L, run } = window.H; await L.setProduct({ id, garment: "hoodie", look: id.startsWith("grey") ? "grey" : "black" }); const o = a.orbit; o.yaw = o.goal.yaw = yaw; o.pitch = o.goal.pitch = pitch; o.dist = o.goal.dist = dist; o.target.set(0, ty, 0); o.goalTarget.set(0, ty, 0); run(30); L.render(); }, [id, yaw, pitch, dist, ty]);
  await p.locator("canvas").screenshot({ path: `${out}/${id}_${name}.png` });
}
await b.close();
