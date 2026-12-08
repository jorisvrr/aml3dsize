// Sweatpants size switching on a site (8 Dec 2026): for each size clicked as a visitor, on the demo model, with the companion hoodie at M:
// the size label, the fit the trousers report (bottoms state / missing / worn), the files the page fetched for it (status, size, cache),
// and the mesh actually on show: its standing drape compared with the size's own .bin fetched separately (largest difference, mm) and
// with every other size's file (which file it matches), plus a hash of the GPU position buffer. Then the same camera and animation frame
// per size (front, side, back; waist and crotch close-up with the hoodie hidden for that shot only), and one unavailable combination.
//   node --env-file=../.env scripts/sweat-sizes.mjs <outdir> [base]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, base = "https://amainleveemember3d.vercel.app"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 })).newPage(), errs = [], net = [];
p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
p.on("response", (r) => { if (/\/live\/trousers\//.test(r.url())) net.push({ url: r.url().replace(/^https?:\/\/[^/]+/, ""), st: r.status(), len: r.headers()["content-length"], cache: r.headers()["x-vercel-cache"] || "", cc: r.headers()["cache-control"] || "" }); });
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1500); };
const freeze = () => p.evaluate(() => { const a = window.app.character.action; a.paused = false; a.time = 0; window.app.character.mixer.update(0); a.paused = true; });
await p.goto(`${base}/black-sweatpants?debug&noadapt`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); }
await p.waitForSelector('body[data-ready="true"]', { timeout: 180000 }); await settle();
const SIZES = ["M", "L", "XL", "XXL", "S", "M"];
const V = { front: [0, 0.02, 2.75, 0.62], side: [1.57, 0.02, 2.75, 0.62], back: [3.14, 0.02, 2.75, 0.62], waist_nohood: [0, 0.0, 1.25, 0.98], waist_nohood_side: [1.57, 0.0, 1.25, 0.98], footL: [0.5, 0.15, 0.75, 0.08, 0.14] };
const rows = [];
const state = () => p.evaluate(async () => {
  const B = window.live.bottoms, it = B.done.sweat, g = window.app.garment, hood = g.slots?.[g.kind]?.mesh;
  // the mesh on show against each size's own file, fetched here (same session), decoded as bottoms.place() does
  const cmp = {};
  for (const s of ["S", "M", "L", "XL", "XXL"]) {
    const r = await fetch(`${B.base}/sweat/orig_${s}.bin`, { cache: "no-store" }); if (!r.ok) { cmp[s] = `HTTP ${r.status}`; continue; }
    const d = new Int16Array(await r.arrayBuffer()); let mx = 0; for (let i = 0; i < d.length; i++) mx = Math.max(mx, Math.abs(it.X0[i] + d[i] * it.H.q - it.Xs[i]));
    cmp[s] = +(1000 * mx).toFixed(2);
  }
  const P = it.mesh.geometry.attributes.position.array; let h = 0; for (let i = 0; i < P.length; i += 7) h = (h * 31 + Math.round(P[i] * 1e5)) >>> 0;
  let top = -9, bot = 9; for (let i = 1; i < it.Xs.length; i += 3) { top = Math.max(top, it.Xs[i]); bot = Math.min(bot, it.Xs[i]); }
  return { label: document.getElementById("sizeLabel")?.textContent, note: document.getElementById("fitState")?.textContent?.slice(0, 80), noPreview: !document.getElementById("noPreview").hidden,
    state: it.state, missing: !!it.missing, worn: B.worn("sweat"), cacheKeys: [...B.cache.keys()].filter((k) => k.startsWith("sweat/")), cmp, posHash: h.toString(16), top: +top.toFixed(3), lowest: +bot.toFixed(3),
    hoodie: { kind: g.kind, fit: window.app.fit?.state ? { ...window.app.fit.state } : null, shown: !!hood?.visible } };
});
const shoot = async (tag) => { for (const [k, [yaw, pitch, dist, ty, tx = 0]] of Object.entries(V)) {
  const hide = k.includes("nohood"); await p.evaluate((hide) => { const g = window.app.garment, m = g.slots?.[g.kind]?.mesh; if (m) m.visible = !hide; }, hide);
  await p.evaluate(([yaw, pitch, dist, ty, tx]) => window.live.setView({ yaw, pitch, dist, target: [tx, ty, 0] }), [yaw, pitch, dist, ty, tx]); await p.waitForTimeout(700);
  await p.locator("#stage").screenshot({ path: `${out}/${tag}_${k}.png` });
  await p.evaluate(() => { const g = window.app.garment, m = g.slots?.[g.kind]?.mesh; if (m) m.visible = true; });
} };
let i = 0;
for (const s of SIZES) {
  const n0 = net.length; await p.evaluate((s) => document.querySelector(`#sizeList li[data-size="${s}"]`).click(), s); await settle(); await freeze();
  const st = await state(); st.fetched = net.slice(n0); st.clicked = s; rows.push(st); console.log(JSON.stringify(st));
  if (i < 4 || i === 5) await shoot(`${String(i).padStart(2, "0")}_${s}`); i++;
}
// an unavailable combination: 170 cm slim in L (not solved): the page must say so, not keep another size on show silently
await p.evaluate(() => { if (document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); const r = document.getElementById("fitH"); r.value = "170"; r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector('#fitB button[data-build="slim"]').click(); document.getElementById("modelBtn").click(); });
await settle(); for (const s of ["M", "L"]) { await p.evaluate((s) => document.querySelector(`#sizeList li[data-size="${s}"]`).click(), s); await settle(); await freeze(); const st = await state(); st.clicked = `${s} on 170 slim`; console.log(JSON.stringify(st)); await p.evaluate(() => window.live.setView({ yaw: 0, pitch: 0.02, dist: 2.75, target: [0, 0.62, 0] })); await p.waitForTimeout(600); await p.screenshot({ path: `${out}/170slim_${s}_page.png` }); }
console.log("network:", JSON.stringify(net)); console.log(errs.length ? "page errors " + JSON.stringify(errs) : "no page errors"); await b.close();
