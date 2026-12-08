// Close-ups of the trouser leg openings (interior visibility): front, low front, side, rear, 3/4. ?debug needed.
//   node --env-file=../.env scripts/hem-shots.mjs <outdir> <prefix> [product] [query]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, pre = "hem", id = "black-hoodie", q = ""] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1.5 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
await p.goto(`http://127.0.0.1:${process.env.PORT || 4175}/${id}?debug&noadapt${q}`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
if (process.env.DS) await p.evaluate(() => window.app.scene.traverse((o) => { if (o.name === "Jeans") { o.material.side = 2; o.material.needsUpdate = true; } }));
await p.waitForTimeout(1500);
const V = { front: [0, 0.06, 1.0, 0.16], low: [0, -0.3, 0.85, 0.2], under: [0.2, -0.35, 0.55, 0.12], side: [1.57, 0.02, 1.0, 0.16], rear: [3.14, 0.04, 1.0, 0.16], q: [0.75, -0.12, 0.95, 0.16], wide: [0.35, 0.02, 2.0, 0.55] };
if (process.env.CLOSE) { for (const k of Object.keys(V)) delete V[k]; Object.assign(V, { c_front: [0, -0.2, 0.5, 0.09, 0.1], c_low: [-0.3, -0.35, 0.42, 0.08, 0.1], c_side: [1.2, -0.3, 0.45, 0.08, 0.1], c_rear: [2.8, -0.25, 0.5, 0.09, 0.1] }); }
for (const [k, [yaw, pitch, dist, ty, tx = 0]] of Object.entries(V)) {
  await p.evaluate((v) => window.live.setView(v), { yaw, pitch, dist, target: [tx, ty, 0] }); await p.waitForTimeout(500);
  await p.locator("#stage").screenshot({ path: `${out}/${pre}_${k}.png` });
}
await b.close();
