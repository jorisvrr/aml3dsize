// Do the trouser meshes face outward? For each (sampled) triangle in bind space: its normal against the direction away from the nearest
// body point. FrontSide materials drop triangles that face in, so a panel wound inward is invisible from outside.
//   node --env-file=../.env scripts/winding-check.mjs
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await (await b.newContext({ viewport: { width: 900, height: 700 } })).newPage();
await p.goto(`http://127.0.0.1:${process.env.PORT || 4175}/black-hoodie?debug&noadapt`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
await p.evaluate(() => Promise.all(["denim", "sweat"].map((k) => window.live.bottoms.load(k))));
console.log(await p.evaluate(() => {
  const app = window.app, out = [], V = new app.THREE.Vector3();
  let body = null; app.character.root.traverse((o) => { if (o.isSkinnedMesh && /Mannequin/.test(o.material?.name || "") && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o; });
  const BP = body.geometry.attributes.position, nb = BP.count, step = Math.max(1, Math.floor(nb / 6000)), bp = [];
  for (let i = 0; i < nb; i += step) bp.push([BP.getX(i), BP.getY(i), BP.getZ(i)]);
  const test = (name, mesh) => {
    const P = mesh.geometry.attributes.position, I = mesh.geometry.index.array, nt = I.length / 3, s = Math.max(1, Math.floor(nt / 4000)); let out_ = 0, n = 0, flipped = mesh.matrixWorld.determinant() < 0;
    for (let t = 0; t < nt; t += s) {
      const a = I[t * 3], b2 = I[t * 3 + 1], c = I[t * 3 + 2], A = [P.getX(a), P.getY(a), P.getZ(a)], B = [P.getX(b2), P.getY(b2), P.getZ(b2)], C = [P.getX(c), P.getY(c), P.getZ(c)];
      const u = B.map((v, k) => v - A[k]), w = C.map((v, k) => v - A[k]), N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], M = A.map((v, k) => (v + B[k] + C[k]) / 3);
      let best = 1e9, q = null; for (const x of bp) { const d = (x[0] - M[0]) ** 2 + (x[1] - M[1]) ** 2 + (x[2] - M[2]) ** 2; if (d < best) { best = d; q = x; } }
      const dot = N[0] * (M[0] - q[0]) + N[1] * (M[1] - q[1]) + N[2] * (M[2] - q[2]); n++; if ((dot > 0) !== flipped) out_++;
    }
    out.push(`${name}: ${(100 * out_ / n).toFixed(1)} % of ${n} sampled triangles face outward (mirrored transform: ${flipped}), side ${mesh.material.side === 0 ? "Front" : mesh.material.side === 1 ? "Back" : "Double"}`);
  };
  test("blue jeans (Jeans)", app.garment.meshes.Jeans);
  for (const k of ["denim", "sweat"]) test(`AML ${k}`, window.live.bottoms.done[k].mesh);
  return out.join("\n");
}));
await b.close();
