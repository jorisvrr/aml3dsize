// Trouser hems on the sneakers in the browser: both feet, front / side (outer) / inner / back, at rest (idle stopped at its first
// frame) and at idle moments (the clip held at given times). Camera aims at each foot's own world position (the Foot bone).
//   [FIT='{json}'] node --env-file=../.env scripts/shoe-shots.mjs <outdir> <prefix> [product] [query] [times=0,1.2,2.6]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, pre = "s", id = "washed-black-denim", q = "", times = "0,1.3,2.7"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 900, height: 760 }, deviceScaleFactor: 1.5 }), p = await c.newPage();
if (process.env.FIT) await c.addInitScript((v) => { try { sessionStorage.setItem("aml-fit", v); } catch {} }, process.env.FIT);     // FIT='{"botSize":"32–34","h":170}': the size / body kept between pages
p.on("pageerror", (e) => console.log("ERR", String(e))); p.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });
await p.goto(`http://127.0.0.1:${process.env.PORT || 4175}/${id}?debug&noadapt${q}`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(() => ({ size: document.getElementById("sizeLabel").textContent, state: document.getElementById("fitState").textContent, note: document.getElementById("fitNote")?.textContent }))));
// yaw 0 looks from +z (the front). Left foot = the wearer's left (+x): its outer side is seen from +x (yaw +pi/2)
const V = { front: [0.0, 0.10, 0.62], side: [1.45, 0.06, 0.62], inner: [-1.35, 0.06, 0.55], back: [3.0, 0.12, 0.62], low: [0.25, -0.12, 0.55] };
for (const tm of times.split(",").map(Number)) {
  await p.evaluate((tm) => { const a = window.app.character.action; a.paused = false; a.time = tm; window.app.character.mixer.update(0); a.paused = true; }, tm);
  await p.waitForTimeout(1800);           // the cloth / contact follow the held pose
  for (const foot of ["Left", "Right"]) {
    const P = await p.evaluate((f) => { const o = window.app.character.bones[f + "Foot"]; o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; }, foot).catch(() => null);
    if (!P) { console.log("no foot bone"); break; }
    for (const [k, [yaw, pitch, dist]] of Object.entries(V)) {
      const s = foot === "Left" ? 1 : -1, y = k === "side" || k === "inner" ? yaw * s : yaw;
      await p.evaluate(([yaw, pitch, dist, P]) => window.live.setView({ yaw, pitch, dist, target: [P[0], Math.max(0.07, P[1] - 0.06), P[2] + 0.04] }), [y, pitch, dist, P]); await p.waitForTimeout(350);
      await p.locator("#stage").screenshot({ path: `${out}/${pre}_t${tm}_${foot[0]}_${k}.png` });
    }
  }
}
await b.close();
