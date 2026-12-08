// Trousers in the browser: the page's start view (the stage as a visitor sees it) and orbit views around the lower body. ?debug needed.
//   [TIME=s] [VIEWS='{json}'] node --env-file=../.env scripts/bottom-shots.mjs <outdir> <prefix> [product] [query] [w] [h]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, pre = "b", id = "washed-black-denim", q = "", W = "1280", H = "860"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1.5 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e))); p.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); }); p.on("console", (m) => { if (m.type() === "warning" || m.type() === "error") console.log(m.type(), m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:${process.env.PORT || 4175}/${id}?debug&noadapt${q}`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(() => ({ path: location.pathname, title: document.getElementById("pTitle").textContent, price: document.getElementById("pPrice").textContent, size: document.getElementById("sizeLabel").textContent, state: document.getElementById("fitState").textContent, top: window.app.product, bottom: window.live.bottoms.kind, jeans: window.app.garment.meshes.Jeans?.visible, cards: [...document.querySelectorAll("#cards a")].map((a) => a.dataset.id).join(",") }))));
await p.locator("#stage").screenshot({ path: `${out}/${pre}_start.png` });
if (process.env.TIME) { await p.evaluate((tm) => { const a = window.app.character.action; a.paused = false; a.time = tm; window.app.character.mixer.update(0); a.paused = true; }, +process.env.TIME); await p.waitForTimeout(1800); }   // TIME=s: the idle held at that moment (0 = rest)
if (!process.env.START) {
  // nt_*: inspection only, the top hidden so waistband, fly and pockets can be compared with the flat product photo
  const V = { front: [0.0, 0.04, 2.3, 0.56], side: [1.57, 0.04, 2.3, 0.56], back: [3.14, 0.04, 2.3, 0.56], q: [0.7, 0.0, 2.3, 0.56], hem: [0.3, -0.15, 1.0, 0.14], hemside: [1.4, -0.12, 1.0, 0.14], hemback: [2.9, -0.1, 1.0, 0.16], waist: [0.2, 0.02, 1.0, 0.95], seat: [3.0, 0.02, 1.1, 0.85],
    wash: [0.15, 0.02, 0.75, 0.62], nt_front: [0.0, 0.02, 2.5, 0.55], nt_pocket: [0.25, 0.0, 0.8, 0.9], nt_back: [3.14, 0.02, 0.95, 0.88], nt_hem: [0.1, -0.05, 0.75, 0.12] };
  const VV = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : V;      // VIEWS='{"nt_pocketL":[yaw,pitch,dist,ty,tx]}': other views (nt_ = top hidden)
  for (const [k, [yaw, pitch, dist, ty, tx = 0]] of Object.entries(VV)) {
    if (k.startsWith("nt_")) await p.evaluate(() => { const h = window.app.garment.slots?.[window.app.garment.kind]?.mesh; if (h) h.visible = false; });
    await p.evaluate(([yaw, pitch, dist, ty, tx]) => window.live.setView({ yaw, pitch, dist, target: [tx, ty, 0] }), [yaw, pitch, dist, ty, tx]); await p.waitForTimeout(500);
    await p.locator("#stage").screenshot({ path: `${out}/${pre}_${k}.png` });
  }
}
await b.close();
