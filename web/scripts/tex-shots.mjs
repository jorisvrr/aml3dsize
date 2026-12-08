// Fixed close-ups of the tops for texture regressions (7 Dec 2026): chest print, rib cuff + hem, back print, knit close-up; idle held at 0,
// the same camera every time, so two runs can be compared pixel by pixel (scripts/tex-compare.py).
//   [MOBILE=1] node --env-file=../.env scripts/tex-shots.mjs <outdir> [product ...]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, ...ids0] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); const ids = ids0.length ? ids0 : ["black-hoodie", "green-hoodie", "blue-tshirt", "white-longsleeve", "black-sweatpants"];
const mob = !!process.env.MOBILE, b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const c = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 900 }, deviceScaleFactor: 1 }), p = await c.newPage();
const warn = new Set(); p.on("console", (m) => { if (/texture units|GL_INVALID|WebGL: |error/i.test(m.text())) warn.add(m.text().slice(0, 160)); }); p.on("pageerror", (e) => warn.add("ERR " + String(e).slice(0, 160)));
const V = { chest: [0, 0.02, 0.75, 1.32], cuff: [0.5, 0.0, 0.6, 0.95], back: [3.14, 0.02, 0.9, 1.3], knit: [0.3, 0.05, 0.28, 1.2] };
let first = true;
for (const id of ids) {
  await p.goto(`http://127.0.0.1:${process.env.PORT || 4175}/${id}?debug&noadapt${mob ? "" : ""}`); if (first && await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); } first = false;
  await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on")); await p.waitForTimeout(2500);
  await p.evaluate(() => { const a = window.app.character.action; a.paused = false; a.time = 0; window.app.character.mixer.update(0); a.paused = true; });
  for (const [k, [yaw, pitch, dist, ty]] of Object.entries(V)) { await p.evaluate(([yaw, pitch, dist, ty]) => window.live.setView({ yaw, pitch, dist, target: [0, ty, 0] }), [yaw, pitch, dist, ty]); await p.waitForTimeout(1200); await p.locator("#stage").screenshot({ path: `${out}/${id}_${k}.png` }); }
}
console.log("console:", [...warn].join(" | ") || "clean"); await b.close();
