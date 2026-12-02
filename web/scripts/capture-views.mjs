// Controlled browser captures for the quality comparison (same camera presets every run).
//   node scripts/capture-views.mjs <outdir> [extra query]
import fs from "node:fs";
import { chromium } from "playwright-core";
// gate password from the environment (run with: node --env-file=../.env scripts/...)
const PW = process.env.DEMO_PASSWORD || "";
if (!PW) throw new Error("DEMO_PASSWORD not set (node --env-file=../.env ...)");
const out = process.argv[2]; const q = process.argv[3] || "";
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto("http://127.0.0.1:4173/" + (q ? q + "&debug" : "?debug")); await p.fill("#pw", PW);
await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]);
await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
const views = {
  full_tq: { yaw: 0.49, pitch: 0.03, dist: 4.4, t: [0, 0.98, 0] },
  full_back: { yaw: Math.PI + 0.3, pitch: 0.03, dist: 4.4, t: [0, 0.98, 0] },
  close_back_print: { yaw: Math.PI + 0.12, pitch: 0.05, dist: 1.25, t: [0, 1.33, 0] },
  close_chest: { yaw: 0.25, pitch: 0.02, dist: 1.0, t: [0.05, 1.33, 0] },
  close_hood: { yaw: Math.PI * 0.8, pitch: 0.12, dist: 1.0, t: [0, 1.55, 0] },
  close_cuff: { yaw: 0.9, pitch: 0.0, dist: 0.9, t: [0.25, 1.0, 0] },
  close_denim: { yaw: 0.35, pitch: -0.05, dist: 1.1, t: [0.05, 0.65, 0] },
};
for (const [name, v] of Object.entries(views)) {
  await p.evaluate((v) => { const o = window.app.orbit; Object.assign(o.goal, { yaw: v.yaw, pitch: v.pitch, dist: v.dist }); o.vel.yaw = o.vel.pitch = 0; o.goalTarget.set(...v.t); window.app.character.action.time = 3.33; }, v);
  await new Promise((r) => setTimeout(r, 2600));
  const el = await p.$("#stage");
  await el.screenshot({ path: `${out}/${name}.png` });
}
console.log(JSON.stringify(await p.evaluate(() => ({ fps: window.app.fps.toFixed(1), dpr: window.live.renderer.getPixelRatio(), ao: !!window.live.composer }))));
await b.close();
