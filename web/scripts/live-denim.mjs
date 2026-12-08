// Denim availability on a site (8 Dec 2026): every size x the demo model and heights 160-200 (step 10) x slim / average / broad. Per
// combination: is the model covered ("No 3D preview"), which size label / fit the page wears, the page note, and the trouser drape actually
// loaded (bottoms state). Screenshots of every combination that shows a 3D preview.   node --env-file=../.env scripts/live-denim.mjs <outdir> [base]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, base = "https://amainleveemember3d.vercel.app"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage(), errs = [];
p.on("pageerror", (e) => errs.push(String(e)));
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1200); };
await p.goto(`${base}/washed-black-denim`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); }
await p.waitForSelector('body[data-ready="true"]', { timeout: 180000 }); await settle();
const sizes = await p.evaluate(() => [...document.querySelectorAll("#sizeList li[data-size]")].map((l) => l.dataset.size));
const setBody = (h, build) => p.evaluate(([h, build]) => { if (document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click();
  if (h === null) document.getElementById("fitReset").click(); else { const r = document.getElementById("fitH"); r.value = String(h); r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(`#fitB button[data-build="${build}"]`).click(); }
  if (!document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); }, [h, build]);
const bodies = [[null, "average"], ...[160, 170, 180, 190, 200].flatMap((h) => ["slim", "average", "broad"].map((bd) => [h, bd]))];
const rows = []; let shown = 0;
for (const s of sizes) for (const [h, bd] of bodies) {
  await setBody(h, bd); await p.evaluate((s) => document.querySelector(`#sizeList li[data-size="${s}"]`)?.click(), s); await settle();
  const st = await p.evaluate(() => { const B = window.live?.bottoms, it = B?.done?.[B.kind]; return { cover: !document.getElementById("noPreview").hidden, label: document.getElementById("sizeLabel")?.textContent, model: document.getElementById("modelSum")?.textContent, note: document.getElementById("fitState")?.textContent?.slice(0, 90), worn: it?.state ? `${it.state.h ?? "demo"} ${it.state.build ?? ""} ${it.state.size}` : null }; });
  const tag = `${s} ${h ?? "demo"} ${h ? bd : ""}`.trim(); rows.push({ tag, ...st });
  if (!st.cover) { shown++; await p.locator("#stage").screenshot({ path: `${out}/denim_${s.replace(/[^0-9a-z]+/gi, "")}_${h ?? "demo"}_${h ? bd : ""}.png` }); }
}
for (const r of rows) console.log(r.cover ? "no preview" : "3D        ", r.tag.padEnd(22), "| worn:", r.worn, "|", r.model, "|", r.note);
console.log(`${shown} of ${rows.length} combinations show 3D`, errs.length ? "errors " + JSON.stringify(errs.slice(0, 5)) : "no page errors"); await b.close();
