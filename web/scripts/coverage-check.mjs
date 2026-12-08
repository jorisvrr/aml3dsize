// Demo coverage before outreach (8 Dec 2026), as a first-time visitor (fresh browser per product):
//   - every product page opens with a working 3D preview: ready, no "No 3D preview" cover, model running, the canvas drawn (not blank),
//     no page errors, no failed requests;
//   - trousers: the size list marks the sizes without a checked 3D fit for the model as set ("No 3D for this model"), on the demo model and
//     at 170 cm average; picking a marked size shows the cover, picking an unmarked one does not;
//   - every file the pages load is written to <outdir>/requests.txt (what the site really needs).
//   node --env-file=../.env scripts/coverage-check.mjs <outdir> [base]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, base = `http://127.0.0.1:${process.env.PORT || 4175}`] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const IDS = ["black-hoodie", "grey-hoodie", "green-hoodie", "taupe-tshirt", "blue-tshirt", "white-longsleeve", "black-longsleeve", "washed-black-denim", "black-sweatpants"];
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
let fails = 0; const ok = (c, m, d = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", m, d ? JSON.stringify(d) : ""); };
const reqs = new Set();
const open = async (id) => {   // fresh browser context = a first-time visitor (password page, then the product)
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = [];
  p.on("pageerror", (e) => errs.push(String(e).slice(0, 160))); p.on("requestfailed", (r) => errs.push(`failed ${r.url()}`));
  p.on("response", (r) => { const u = new URL(r.url()); if (u.origin === new URL(base).origin) reqs.add(u.pathname); if (r.status() >= 400) errs.push(`${r.status()} ${u.pathname}`); });
  await p.goto(`${base}/${id}?debug`);   // ?debug: exposes window.app / window.live to the check
  if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); }
  try { await p.waitForSelector('body[data-ready="true"]', { timeout: 180000 }); } catch (e) { await p.screenshot({ path: `${out}/notready_${id}.png` }); await ctx.close(); throw new Error(`not ready: ${errs.join(" | ")}`); } await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1500);
  return { ctx, p, errs };
};
const state = (p) => p.evaluate(() => ({ cover: !document.getElementById("noPreview").hidden, warn: !document.getElementById("fitWarn").hidden, paused: !!window.live.paused, t: window.app.character.action.time, size: document.getElementById("sizeLabel").textContent,
    model: document.getElementById("modelSum").textContent, marked: [...document.querySelectorAll("#sizeList li")].filter((o) => { const t = o.querySelector("small.no3d"); return t && !t.hidden; }).map((o) => o.dataset.size) }));
for (const id of IDS) {
  let o; try { o = await open(id); } catch (e) { ok(false, `${id}: page did not become ready`, String(e).split("\n")[0]); continue; }
  const { ctx, p, errs } = o; const s = await state(p);
  // drawn? the stage as the screen shows it (a WebGL canvas reads back blank without preserveDrawingBuffer): spread of brightness over the picture
  const shot = (await p.locator("#stage").screenshot()).toString("base64"); s.range = await p.evaluate(async (b64) => { const im = new Image(); im.src = `data:image/png;base64,${b64}`; await im.decode(); const g = document.createElement("canvas"); g.width = 64; g.height = 64; const x = g.getContext("2d"); x.drawImage(im, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data; let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; lo = Math.min(lo, v); hi = Math.max(hi, v); } return Math.round(hi - lo); }, shot); await p.waitForTimeout(400); const s2 = await state(p);
  ok(!s.cover && !s.warn && !s.paused && s2.t !== s.t && s.range > 40 && !errs.length, `${id}: opens with a working 3D preview (${s.size}, ${s.model})`, { range: s.range, errs });
  await p.locator("#stage").screenshot({ path: `${out}/open_${id}.png` });
  if (/denim|sweatpants/.test(id)) {
    const expect = id === "washed-black-denim" ? { demo: ["26–28", "32–34", "36±"], a170: ["26–28", "28–30", "30–32", "32–34", "36±"] } : { demo: [], a170: ["S", "L", "XL", "XXL"] };
    ok(s.marked.join() === expect.demo.join(), `${id}: demo model, marked without 3D: ${s.marked.join(" ") || "none"}`, s.marked);
    await p.click("#modelBtn"); await p.evaluate(() => { const r = document.getElementById("fitH"); r.value = "170"; r.dispatchEvent(new Event("input", { bubbles: true })); });
    await p.click('#fitB button[data-build="average"]'); await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(2500);
    const a = await state(p); ok(a.marked.join() === expect.a170.join(), `${id}: 170 cm average, marked without 3D: ${a.marked.join(" ") || "none"}`, a.marked);
    for (const [sz, cov] of [[expect.a170[0], true], ...(id === "black-sweatpants" ? [["M", false]] : [])]) {
      await p.click("#sizeBtn"); await p.click(`#sizeList li[data-size="${sz}"]`); await p.waitForTimeout(2500); const c = await state(p);
      ok(c.cover === cov && c.warn === cov, `${id}: 170 average ${sz}: ${cov ? "cover + warning shown" : "3D shown, no cover"}`, { cover: c.cover, warn: c.warn });
      if (cov) await p.locator("#stage").screenshot({ path: `${out}/cover_${id}_170_${sz}.png` });
    }
    await p.click("#sizeBtn"); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/list_${id}_170.png` });
  }
  ok(!errs.length, `${id}: no page errors, no failed requests`, errs); await ctx.close();
}
fs.writeFileSync(`${out}/requests.txt`, [...reqs].sort().join("\n") + "\n");
console.log(fails ? `${fails} FAILED` : "all ok"); await b.close();
