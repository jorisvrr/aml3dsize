// Jeans geometry facts: meshes, materials, sides, boundary loops (open edges) and their heights, determinant sign of the world matrix.
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal"] }), p = await (await b.newContext()).newPage();
await p.goto(`http://127.0.0.1:${process.env.PORT || 4175}/${process.argv[2] || "black-hoodie"}?debug&noadapt`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
console.log(JSON.stringify(await p.evaluate(() => { const r = [], app = window.app; app.scene.traverse((o) => { if (!o.isMesh || !/jean|trous|denim|sweat/i.test(o.name + (o.material?.name || ""))) return;
  const g = o.geometry, pos = g.attributes.position, idx = g.index.array, E = new Map(); for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], c = idx[t + (k + 1) % 3], key = a < c ? a + "_" + c : c + "_" + a; E.set(key, (E.get(key) || 0) + 1); }
  // weld by position for the boundary test (UV seams split vertices)
  const P = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 1e4)).join(), id = new Map(), w = new Int32Array(pos.count); for (let i = 0; i < pos.count; i++) { const k = P(i); if (!id.has(k)) id.set(k, id.size); w[i] = id.get(k); }
  const E2 = new Map(); for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = w[idx[t + k]], c = w[idx[t + (k + 1) % 3]]; if (a === c) continue; const key = a < c ? a + "_" + c : c + "_" + a; E2.set(key, (E2.get(key) || 0) + 1); }
  const bnd = [...E2].filter(([, n]) => n === 1).map(([k]) => k.split("_").map(Number)); const ys = new Map(); for (let i = 0; i < pos.count; i++) ys.set(w[i], pos.getY(i));
  const hist = {}; for (const [a] of bnd) { const y = Math.round(ys.get(a) * 10) / 10; hist[y] = (hist[y] || 0) + 1; }
  const m = o.matrixWorld.elements, det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
  const mats = [].concat(o.material).map((x) => ({ name: x.name, side: x.side, transparent: x.transparent, opacity: x.opacity, alphaTest: x.alphaTest, alphaMap: !!x.alphaMap }));
  r.push({ name: o.name, verts: pos.count, welded: id.size, tris: idx.length / 3, boundaryEdges: bnd.length, boundaryByBindY: hist, det: +det.toFixed(4), mats, groups: g.groups.length, bbox: (g.computeBoundingBox(), [g.boundingBox.min.toArray().map((v) => +v.toFixed(3)), g.boundingBox.max.toArray().map((v) => +v.toFixed(3))]) }); }); return r; }), null, 1));
await b.close();
