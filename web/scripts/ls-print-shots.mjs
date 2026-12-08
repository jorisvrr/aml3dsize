// Long-sleeve print views (8 Dec 2026): front, back, both sides and close-ups of chest and sleeves, idle held at 0.
//   node --env-file=../.env scripts/ls-print-shots.mjs <outdir> [product ...]        (prints as in products.json)
//   SIZES=XS,XXL ... → also each of those sizes (clicked in the size list, as a visitor), VIEWS=front,chest ... → only those views
//   PRINTS='[...]' ... → those prints instead (placement tests, through the ?debug hook, nothing saved)
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, ...ids0] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); const ids = ids0.length ? ids0 : ["white-longsleeve", "black-longsleeve"];
const SIZES = (process.env.SIZES || "").split(",").filter(Boolean), VIEWS = process.env.VIEWS ? process.env.VIEWS.split(",") : null;
const BASE = process.env.BASE || `http://127.0.0.1:${process.env.PORT || 4175}`, test = process.env.PRINTS ? JSON.parse(process.env.PRINTS) : null;
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const c = await b.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 1 }), p = await c.newPage();
const warn = new Set(); p.on("console", (m) => { if (/texture units|GL_INVALID|WebGL: |error|404/i.test(m.text())) warn.add(m.text().slice(0, 160)); }); p.on("pageerror", (e) => warn.add("ERR " + String(e).slice(0, 160)));
p.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) warn.add(`${r.status()} ${r.url()}`); });
const V = { front: [0, 0.05, 2.6, 1.1], back: [3.14, 0.05, 2.6, 1.1], left: [1.57, 0.05, 2.6, 1.1], right: [-1.57, 0.05, 2.6, 1.1],
  chest: [0, 0.02, 0.8, 1.3, 0.12], torso: [0, 0.0, 3.2, 1.3], frontclose: [0, 0.0, 1.9, 1.1], backclose: [3.14, 0.0, 1.9, 1.1],
  sleeveA_front: [0.45, 0.0, 1.1, 1.1, 0.27], sleeveA_out: [1.57, 0.0, 1.1, 1.1, 0.27], sleeveA_back: [2.7, 0.0, 1.1, 1.1, 0.27],
  sleeveB_front: [-0.45, 0.0, 1.1, 1.1, -0.27], sleeveB_out: [-1.57, 0.0, 1.1, 1.1, -0.27], sleeveB_back: [-2.7, 0.0, 1.1, 1.1, -0.27] };
let first = true;
for (const id of ids) {
  await p.goto(`${BASE}/${id}?debug&noadapt`); if (first && await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); } first = false;
  await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on")); await p.waitForTimeout(2500);
  if (test) { const ok = await p.evaluate(async ([id, pr]) => { const look = id.startsWith("black") ? "jetBlack" : "opticWhite"; return window.live.setProduct({ id: id + "-t", garment: "longsleeve", look, prints: pr }); }, [id, test]); if (!ok) warn.add("setProduct failed " + id); await p.waitForTimeout(1500); }
  await p.evaluate(() => { const a = window.app.character.action; a.paused = false; a.time = 0; window.app.character.mixer.update(0); a.paused = true; });
  const shoot = async (tag) => { for (const [k, [yaw, pitch, dist, ty, tx = 0]] of Object.entries(V)) { if (VIEWS && !VIEWS.includes(k)) continue;
    await p.evaluate(([yaw, pitch, dist, ty, tx]) => window.live.setView({ yaw, pitch, dist, target: [tx, ty, 0] }), [yaw, pitch, dist, ty, tx]); await p.waitForTimeout(900); await p.locator("#stage").screenshot({ path: `${out}/${id}${tag}_${k}.png` }); } };
  await shoot("");
  for (const sz of SIZES) {
    await p.evaluate((s) => document.querySelector(`#sizeList li[data-size="${s}"]`).click(), sz); await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.evaluate(() => { const a = window.app.character.action; a.paused = false; a.time = 0; window.app.character.mixer.update(0); a.paused = true; });
    console.log(id, sz, "| label:", await p.evaluate(() => document.getElementById("sizeLabel")?.textContent), "| fit:", await p.evaluate(() => JSON.stringify(window.live.fitFor?.("longsleeve")?.state ?? null)));
    await shoot("_" + sz);
  }
}
console.log("console:", [...warn].join(" | ") || "clean"); await b.close();
