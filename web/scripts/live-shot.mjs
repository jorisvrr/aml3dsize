// The live site in a real browser (8 Dec 2026): sign in, open each page, wait until the model is ready, screenshot, report page errors,
// failed requests and whether the "No 3D preview" cover is shown.   node --env-file=../.env scripts/live-shot.mjs <outdir> [base]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, base = "https://amainleveemember3d.vercel.app"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage(), errs = [];
p.on("pageerror", (e) => errs.push(String(e))); p.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("favicon.ico")) errs.push(`${r.status()} ${new URL(r.url()).pathname}`); });
for (const id of ["washed-black-denim", "black-sweatpants", "black-hoodie", "blue-tshirt"]) {
  await p.goto(`${base}/${id}`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); }
  const t0 = Date.now(); await p.waitForSelector('body[data-ready="true"]', { timeout: 180000 }); await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 180000 }); await p.waitForTimeout(2500);
  const st = await p.evaluate(() => ({ size: document.getElementById("sizeLabel")?.textContent, cover: !document.getElementById("noPreview").hidden, title: document.querySelector("h1")?.textContent?.trim().slice(0, 60) }));
  await p.screenshot({ path: `${out}/live_${id}.png` }); console.log(id, `${((Date.now() - t0) / 1000).toFixed(1)} s`, JSON.stringify(st));
}
console.log(errs.length ? "errors: " + JSON.stringify(errs.slice(0, 10)) : "no errors"); await b.close();
