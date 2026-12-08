// Belt-loop frames on the AML denim page (8 Dec 2026): per loop the band point, its outward normal against the direction away from the hips'
// axis, and the loop's long axis against vertical; a loop that leans more than 25 degrees or faces inward is reported. Plus a close-up of each
// side of the band.   node --env-file=../.env scripts/loop-probe.mjs <outdir> [h build size]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, h, build = "average", sz] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const B = `http://127.0.0.1:${process.env.PORT || 4175}`;
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1.5 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1500); };
await p.goto(`${B}/washed-black-denim?debug&noadapt`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); }
await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await settle();
if (h) { await p.evaluate(([h, build]) => { if (document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); const r = document.getElementById("fitH"); r.value = String(h); r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(`#fitB button[data-build="${build}"]`).click(); if (!document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); }, [h, build]); await settle(); }
if (sz) { await p.evaluate((s) => document.querySelector(`#sizeList li[data-size="${s}"]`)?.click(), sz); await settle(); }
await p.evaluate(() => { const a = window.app.character.action; a.paused = false; a.time = 0; window.app.character.mixer.update(0); a.paused = true; const g = window.app.garment, m = g.slots?.[g.kind]?.mesh; if (m) m.visible = false; });
const r = await p.evaluate(() => {
  const L = window.live, it = L.bottoms.done[L.bottoms.kind], con = it.con, T = window.app.THREE;
  const pts = con.pins.filter((q) => q.kind === "loop").map((pin, i) => { const A = con.loc.at(pin.q), Al = con.loc.at(pin.ql), Ar = con.loc.at(pin.qr); return { i, p: A.p.map((x) => +x.toFixed(3)), n: A.n.map((x) => +x.toFixed(2)), along: [Ar.p[0] - Al.p[0], Ar.p[1] - Al.p[1], Ar.p[2] - Al.p[2]].map((x) => +(x * 1000).toFixed(1)) }; });
  return { label: document.getElementById("sizeLabel")?.textContent, pts };
});
console.log(r.label); for (const q of r.pts) { const ax = Math.hypot(q.p[0], q.p[2] - 0.0) || 1, out_ = (q.n[0] * q.p[0] + q.n[2] * q.p[2]) / ax, lean = Math.asin(Math.min(1, Math.abs(q.along[1]) / Math.hypot(...q.along))) * 180 / Math.PI; console.log(JSON.stringify(q), "n.out", out_.toFixed(2), "along tilt deg", lean.toFixed(0), out_ < 0.3 || lean > 25 ? "  <-- BAD" : ""); }
for (const [k, yaw] of [["right", -1.2], ["front", 0], ["left", 1.2], ["back", 3.14]]) { await p.evaluate(([yaw, y]) => window.live.setView({ yaw, pitch: 0.05, dist: 0.9, target: [0, y, 0] }), [yaw, h == 170 ? 1.0 : 1.1]); await p.waitForTimeout(500); await p.locator("#stage").screenshot({ path: `${out}/loops_${h || 188}_${k}.png` }); }
await b.close();
