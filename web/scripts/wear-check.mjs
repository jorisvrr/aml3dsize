// Wearing height in the browser (7 Dec 2026): the trousers as shown (skinned, rest and through the idle) against their solved standing
// drape (bottoms.js it.Xs), and pictures with the top hidden and the figure's natural waist, hip and crotch marked by rings
// (red = narrowest waist, blue = widest hip, green = crotch; heights from diag/wear.py on the same figure).
//   RINGS='{"waist":1.195,"hip":0.954,"crotch":0.904}' [VIEWS=json] [TIMES=0,1.3] node --env-file=../.env scripts/wear-check.mjs <out> <prefix> <product> [query]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, pre, id, q = ""] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 1000, height: 1100 }, deviceScaleFactor: 1.5 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
await p.goto(`http://127.0.0.1:${process.env.PORT || 4175}/${id}?debug&noadapt${q}`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForTimeout(1200);
const TIMES = (process.env.TIMES || "0,1.3,2.7").split(",").map(Number);
const hold = (t) => p.evaluate((tm) => { const a = window.app.character.action; a.paused = false; a.time = tm; window.app.character.mixer.update(0); a.paused = true; }, t);
// shown (skinned, world) against solved standing positions, per height band
const cmp = () => p.evaluate(() => {
  const B = window.live.bottoms, it = B.done[B.kind], m = it.mesh, T = window.app.THREE, v = new T.Vector3(); m.updateMatrixWorld(true); m.skeleton.update();
  const S = it.Xs, inv = it.inv, rows = { band: [], hip: [], crotch: [], knee: [], hem: [] };
  let top = -1, bot = 9; for (let w = 0; w < it.n; w++) { top = Math.max(top, S[w * 3 + 1]); bot = Math.min(bot, S[w * 3 + 1]); }
  for (let j = 0; j < it.m; j += 3) { const w = inv[j], y = S[w * 3 + 1]; m.getVertexPosition(j, v); v.applyMatrix4(m.matrixWorld); const d = [v.x - S[w * 3], v.y - y, v.z - S[w * 3 + 2]];
    const k = y > top - 0.05 ? "band" : y > 0.85 && y < 1.0 ? "hip" : null; if (k) rows[k].push(d); if (y > 0.4 && y < 0.6) rows.knee.push(d); if (y < bot + 0.05) rows.hem.push(d); }
  const st = (a) => { const n = a.length || 1, m_ = [0, 1, 2].map((r) => a.reduce((s, d) => s + d[r], 0) / n); return { n: a.length, dyMm: +(1000 * m_[1]).toFixed(1), maxMm: +(1000 * Math.max(...a.map((d) => Math.hypot(...d)))).toFixed(1) }; };
  return { kind: B.kind, top: +top.toFixed(3), ...Object.fromEntries(Object.entries(rows).map(([k, a]) => [k, st(a)])) };
});
for (const t of TIMES) { await hold(t); await p.waitForTimeout(300); console.log(`t ${t}`, JSON.stringify(await cmp())); }
await hold(0); await p.waitForTimeout(300);
// rings and pictures, top hidden
const R = JSON.parse(process.env.RINGS || "{}");
await p.evaluate((R) => { const a = window.app, T = a.THREE, col = { waist: 0xe02020, hip: 0x2060ff, crotch: 0x10a040 }; a.__rings = [];
  for (const [k, y] of Object.entries(R)) { const pts = Array.from({ length: 97 }, (_, i) => new T.Vector3(0.26 * Math.cos(i / 96 * 2 * Math.PI), y, 0.26 * Math.sin(i / 96 * 2 * Math.PI))); const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: col[k] || 0 })); a.scene.add(l); a.__rings.push(l); }
  const h = a.garment.slots?.[a.garment.kind]?.mesh; if (h) h.visible = false; }, R);
const V = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : { front: [0.0, 0.02, 1.9, 0.95], side: [1.57, 0.02, 1.9, 0.95], back: [3.14, 0.02, 1.9, 0.95], q: [0.7, 0.02, 1.9, 0.95] };
for (const [k, [yaw, pitch, dist, ty]] of Object.entries(V)) { await p.evaluate(([yaw, pitch, dist, ty]) => window.live.setView({ yaw, pitch, dist, target: [0, ty, 0] }), [yaw, pitch, dist, ty]); await p.waitForTimeout(500); await p.locator("#stage").screenshot({ path: `${out}/${pre}_${k}.png` }); }
await b.close();
