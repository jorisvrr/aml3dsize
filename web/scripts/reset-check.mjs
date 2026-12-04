// Reset button: after turning, zooming, pulling the fabric, moving both arms, another body and another size, the viewer must be back in its
// first-load state (camera, arms, cloth, idle, body, size and the controls), repeatable, with one animation loop.
//   node --env-file=../.env scripts/reset-check.mjs <outdir> [product id]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out = "/tmp/reset", id = "blue-tshirt"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); let fails = 0;
const ok = (n, v, d = "") => { if (!v) fails++; console.log(v ? "PASS" : "FAIL", n, typeof d === "string" ? d : JSON.stringify(d)); };
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 1280, height: 950 } }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/${id}?debug&noadapt`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
await p.evaluate(() => { const L = window.live, f = L.loop; window.__steps = 0; L.loop = function () { window.__steps++; return f.call(this); }; });   // counts loop calls (one per frame expected)
const snap = () => p.evaluate(() => { const a = window.app, o = a.orbit, cl = a.garment.cloth; if (cl) cl.computeAnchors(); let off = 0, vel = 0; if (cl) for (let i = 0; i < cl.n; i++) { off = Math.max(off, Math.hypot(cl.x[i * 3] - cl.a[i * 3], cl.x[i * 3 + 1] - cl.a[i * 3 + 1], cl.x[i * 3 + 2] - cl.a[i * 3 + 2])); vel = Math.max(vel, Math.hypot(cl.v[i * 3], cl.v[i * 3 + 1], cl.v[i * 3 + 2])); }
  return { yaw: +o.yaw.toFixed(3), pitch: +o.pitch.toFixed(3), dist: +o.dist.toFixed(3), target: o.target.toArray().map((v) => +v.toFixed(3)), arms: Object.values(a.ik.arms).map((x) => +x.weight.toFixed(3)), grabs: cl?.grabs.length ?? 0, clothOffMM: +(off * 1000).toFixed(1), clothVel: +vel.toFixed(4), fit: a.fit ? { ...a.fit.state } : null, idle: +a.character.action.time.toFixed(2),
    h: document.getElementById("fitH").value, hOut: document.getElementById("fitHOut").textContent, builds: [...document.querySelectorAll("#fitB button")].map((x) => x.getAttribute("aria-checked")).join(), sizeLabel: document.getElementById("sizeLabel").textContent, state: document.getElementById("fitState").textContent, path: location.pathname, scroll: scrollY }; });
await p.waitForTimeout(2500); const s0 = await snap(); console.log("first load", JSON.stringify(s0));
const disturb = async () => {
  const box = await p.locator("#stage canvas").boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await p.mouse.move(box.x + 30, cy); await p.mouse.down(); await p.mouse.move(box.x + 250, cy - 60, { steps: 12 }); await p.mouse.up();                    // turn (background)
  await p.mouse.move(cx, cy - 40); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(30); }                          // zoom
  if (await p.evaluate(() => document.getElementById("sizing").hidden)) await p.click("#sizingBtn");
  await p.evaluate(() => { const r = document.getElementById("fitH"); r.value = "165"; r.dispatchEvent(new Event("input")); }); await p.click('#fitB [data-build="broad"]');
  await p.click("#sizeBtn"); await p.click("#sizeList li[data-size='XL']"); await p.waitForTimeout(3000);
  await p.evaluate(() => { const a = window.app, T = a.THREE, cl = a.garment.cloth, i = Math.floor(cl.n * 0.3), pt = new T.Vector3(cl.x[i * 3], cl.x[i * 3 + 1], cl.x[i * 3 + 2]); const g = cl.grab({ particle: i, point: pt.clone(), kind: "cloth", region: cl.region[i] }); g.moveTo?.(pt.clone().add(new T.Vector3(0, 0.05, 0.12))); });   // pull fabric (held)
  await p.evaluate(() => { const a = window.app, T = a.THREE; for (const s of ["L", "R"]) { const h = new T.Vector3().setFromMatrixPosition(a.ik.arms[s].hand.matrixWorld), q = a.ik.grab({ side: s, point: h.clone() }); q.moveTo(h.clone().add(new T.Vector3(s === "L" ? 0.25 : -0.25, 0.45, 0.2))); } });   // both arms
  await p.waitForTimeout(900);
};
await disturb(); const s1 = await snap(); console.log("disturbed", JSON.stringify(s1));
ok("disturbed state differs (test is real)", s1.yaw !== s0.yaw && s1.dist !== s0.dist && s1.arms.some((w) => w > 0.5) && s1.fit?.h === 165 && s1.fit?.size === "XL", s1);
const scrollBefore = await p.evaluate(() => scrollY);
for (let r = 1; r <= 3; r++) {
  await p.evaluate(() => (window.__steps = 0)); await p.click("#reset3d"); await p.waitForTimeout(3000); const s = await snap();
  const near = (x, y, e) => Math.abs(x - y) < e;
  ok(`reset ${r}: camera = start view`, near(s.yaw, s0.yaw, .002) && near(s.pitch, s0.pitch, .002) && near(s.dist, s0.dist, .002) && s.target.every((v, i) => near(v, s0.target[i], .002)), s);
  ok(`reset ${r}: arms let go, no grab, cloth back on the garment`, s.arms.every((w) => w === 0) && s.grabs === 0 && s.clothOffMM <= s0.clothOffMM + 3 && s.clothVel < 0.12, { arms: s.arms, off: s.clothOffMM, first: s0.clothOffMM, vel: s.clothVel });
  ok(`reset ${r}: body, size and the controls back`, s.fit?.h === null && s.fit?.build === "average" && s.fit?.size === "M" && s.h === "188" && s.hOut === "188 cm" && s.sizeLabel === "Select Size" && s.state.startsWith("Demo model, 188 cm, size M"), s);
  ok(`reset ${r}: same page, same scroll, idle running from its start`, s.path === s0.path && near(s.scroll, scrollBefore, 2) && s.idle > 0 && s.idle < 4, { idle: s.idle });
  const fps = await p.evaluate(async () => { const n0 = window.__steps, t0 = performance.now(); let f = 0; await new Promise((r) => { const g = () => { f++; performance.now() - t0 < 1000 ? requestAnimationFrame(g) : r(); }; requestAnimationFrame(g); }); return { loops: window.__steps - n0, frames: f }; });
  ok(`reset ${r}: one animation loop`, Math.abs(fps.loops - fps.frames) <= 3, fps);
  await p.screenshot({ path: `${out}/reset_${r}.jpg`, quality: 80 });
  if (r < 3) { await disturb(); }
}
await b.close(); console.log(fails ? `${fails} FAILED` : "ALL PASSED");
