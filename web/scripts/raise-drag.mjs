// Real mouse drag of both hands (not a forced pose). Optional: swap in another outfit.glb.
//   node --env-file=../.env scripts/raise-drag.mjs <outdir> [outfit.glb]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, alt] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 })).newPage(); const wait = (m) => new Promise((r) => setTimeout(r, m));
if (alt) await p.route("**/outfit.glb*", (r) => r.fulfill({ path: alt, contentType: "model/gltf-binary" }));
await p.goto("http://127.0.0.1:4173/?debug&noadapt"); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]);
await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await wait(1500);
await p.evaluate(() => { const o = window.app.orbit; Object.assign(o.goal, { yaw: 0, pitch: .03, dist: 2.6 }); o.goalTarget.set(0, 1.25, 0); }); await wait(1800);
for (const [s, dx, dy] of [["L", 40, -260], ["L", 150, -120], ["R", -40, -260], ["L", 20, -420]]) {
  const h = await p.evaluate((s) => { const a = window.app, v = new a.THREE.Vector3().setFromMatrixPosition(a.ik.arms[s].hand.matrixWorld).project(a.camera), r = window.live.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, s);
  await p.mouse.move(...h); await p.mouse.down(); for (let i = 1; i <= 24; i++) { await p.mouse.move(h[0] + dx * i / 24, h[1] + dy * i / 24); await wait(16); }
  await wait(900); const w = await p.evaluate((s) => window.app.ik.arms[s].weight, s); await (await p.$("#stage")).screenshot({ path: `${out}/drag_${s}_${dx}_${dy}.png` }); console.log(s, dx, dy, "ik weight", w.toFixed(2)); await p.mouse.up(); await wait(2200);
}
await b.close();
