// Reset button = CAMERA ONLY. After turning, zooming, pulling the fabric, moving both arms, another body and another size:
//   - the camera glides (~0.8 s, ease in-out, no jump at the start or snap at the end) back to the product's start view;
//   - product, size, height, build, the controls, held arms / fabric and the running idle are left exactly as they were;
//   - a second click halfway restarts from where the camera is; a drag halfway stops the glide; reduced motion = at once;
//   - one animation loop. Also: "Model settings" summary and the height label in the viewer follow the body.
//   The disturbed body and size must be one the product can show (8 Dec 2026): 165 cm broad XL for the tops (every body is solved); on a
//   trouser page the first combination that shows the 3D fit (the stage not covered by "No 3D preview"), and the fit followed is the
//   trousers' own (the hoodie stays at M there). A covered stage is a FAIL, not a skip.
//   node --env-file=../.env scripts/reset-check.mjs <outdir> [product id]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out = "/tmp/reset", id = "blue-tshirt"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); let fails = 0;
const ok = (n, v, d = "") => { if (!v) fails++; console.log(v ? "PASS" : "FAIL", n, typeof d === "string" ? d : JSON.stringify(d)); };
const near = (x, y, e) => Math.abs(x - y) < e;
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 1280, height: 950 } }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/${id}?debug&noadapt`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
await p.evaluate(() => { const L = window.live, f = L.loop; window.__steps = 0; L.loop = function () { window.__steps++; return f.call(this); }; });   // counts loop calls (one per frame expected)
const cam = () => p.evaluate(() => { const o = window.app.orbit; return { yaw: o.yaw, pitch: o.pitch, dist: o.dist, target: o.target.toArray(), tween: !!o.tween }; });
const snap = () => p.evaluate(() => { const a = window.app, o = a.orbit, cl = a.garment.cloth;
  return { yaw: +o.yaw.toFixed(3), pitch: +o.pitch.toFixed(3), dist: +o.dist.toFixed(3), target: o.target.toArray().map((v) => +v.toFixed(3)), arms: Object.values(a.ik.arms).map((x) => +x.weight.toFixed(3)), held: Object.values(a.ik.arms).map((x) => !!x.held), grabs: cl?.grabs.length ?? 0, fit: (() => { const B = window.live.bottoms, it = B?.kind && B.done[B.kind]; return it ? { ...it.state } : a.fit ? { ...a.fit.state } : null; })(), cover: !document.getElementById("noPreview").hidden, idle: +a.character.action.time.toFixed(2), product: a.product,
    h: document.getElementById("fitH").value, hOut: document.getElementById("fitHOut").textContent, builds: [...document.querySelectorAll("#fitB button")].map((x) => x.getAttribute("aria-checked")).join(), sizeLabel: document.getElementById("sizeLabel").textContent, state: document.getElementById("fitState").textContent,
    sum: document.getElementById("modelSum").textContent, label: document.getElementById("modelH").textContent, path: location.pathname, scroll: scrollY }; });
const camOf = (s) => ({ yaw: s.yaw, pitch: s.pitch, dist: s.dist, target: s.target });
const same = (a, b, e = 0.002) => near(a.yaw, b.yaw, e) && near(a.pitch, b.pitch, e) && near(a.dist, b.dist, e) && a.target.every((v, i) => near(v, b.target[i], e));
await p.waitForTimeout(2500); const s0 = await snap(); console.log("first load", JSON.stringify(s0));
ok("first load: summary and viewer label say the demo model", s0.sum === "Model: 188 cm · Demo model" && s0.label === "Model · 188 cm", { sum: s0.sum, label: s0.label });
const box = await p.locator("#stage canvas").boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
const turn = async () => { await p.mouse.move(box.x + 30, cy); await p.mouse.down(); await p.mouse.move(box.x + 250, cy - 60, { steps: 12 }); await p.mouse.up(); await p.mouse.move(cx, cy - 40); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(30); } await p.waitForTimeout(1200); };
// disturb: camera, body, size, fabric pulled and held, both arms held up
if (await p.evaluate(() => document.getElementById("modelPanel").hidden)) await p.click("#modelBtn");
const bottom = await p.evaluate(() => !!window.live.bottoms?.kind);
const CAND = bottom ? [[180, "slim", "L"], [170, "slim", "M"], [190, "average", "XL"], [180, "average", "XXL"]] : [[165, "broad", "XL"]];
let DH, DB, DS;
for (const [h, bd, sz] of CAND) {
  await p.evaluate((h) => { const r = document.getElementById("fitH"); r.value = String(h); r.dispatchEvent(new Event("input")); }, h); await p.click(`#fitB [data-build="${bd}"]`);
  if (!(await p.$(`#sizeList li[data-size='${sz}']`))) continue;
  await p.click("#sizeBtn"); await p.click(`#sizeList li[data-size='${sz}']`); await p.waitForTimeout(3000);
  [DH, DB, DS] = [h, bd, sz]; if (await p.evaluate(() => document.getElementById("noPreview").hidden)) break;
}
console.log("disturbed body / size:", DH, DB, DS, bottom ? "(trouser page)" : "");
const BL = DB[0].toUpperCase() + DB.slice(1);
// the product's start view for the body on show: a trouser page frames the lower body scaled with the body's height (main.ts viewOf);
// the tops' view does not depend on the body
const home = () => { const k = bottom ? DH / 188 : 1, v = camOf(s0); return { ...v, dist: v.dist * k, target: [v.target[0], v.target[1] * k, v.target[2]] }; };
await p.evaluate(() => { const a = window.app, T = a.THREE, cl = a.garment.cloth, i = Math.floor(cl.n * 0.3), pt = new T.Vector3(cl.x[i * 3], cl.x[i * 3 + 1], cl.x[i * 3 + 2]); const g = cl.grab({ particle: i, point: pt.clone(), kind: "cloth", region: cl.region[i] }); g.moveTo?.(pt.clone().add(new T.Vector3(0, 0.05, 0.12))); });
await p.evaluate(() => { const a = window.app, T = a.THREE; for (const s of ["L", "R"]) { const h = new T.Vector3().setFromMatrixPosition(a.ik.arms[s].hand.matrixWorld), q = a.ik.grab({ side: s, point: h.clone() }); q.moveTo(h.clone().add(new T.Vector3(s === "L" ? 0.25 : -0.25, 0.45, 0.2))); } });
await turn();
const s1 = await snap(); console.log("disturbed", JSON.stringify(s1));
ok("disturbed state differs (test is real)", !same(camOf(s1), camOf(s0), 0.05) && s1.arms.some((w) => w > 0.5) && s1.grabs > 0 && s1.fit?.h === DH && s1.fit?.size === DS && !s1.cover, s1);
ok("summary and viewer label follow the body", s1.sum === `Model: ${DH} cm · ${BL}` && s1.label === `Model · ${DH} cm`, { sum: s1.sum, label: s1.label });

// 1) one click: a glide, sampled every frame
const glide = await p.evaluate(async () => { const o = window.app.orbit, rows = [], t0 = performance.now(); document.getElementById("reset3d").click();
  await new Promise((r) => { const f = () => { rows.push({ t: performance.now() - t0, yaw: o.yaw, pitch: o.pitch, dist: o.dist, ty: o.target.y, tw: !!o.tween }); performance.now() - t0 < 1400 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); }); return rows; });
const end = glide.findIndex((r) => !r.tw), endMs = end > 0 ? glide[end].t : -1;
const prog = glide.map((r) => Math.abs(r.dist - home().dist) + Math.abs(r.pitch - s0.pitch) + Math.abs(Math.atan2(Math.sin(r.yaw - s0.yaw), Math.cos(r.yaw - s0.yaw))) + Math.abs(r.ty - home().target[1]));
// steps per 60 Hz frame (16.7 ms), so the test means the same at any frame rate (8 Dec 2026: headless Chrome at 30 fps doubled every step)
const steps = prog.slice(1).map((v, i) => (prog[i] - v) * 16.7 / Math.max(1, glide[i + 1].t - glide[i].t)), maxStep = Math.max(...steps.slice(0, Math.max(1, end))), total = prog[0];
ok("glide lasts ~0.7-0.9 s", endMs > 650 && endMs < 1000, { endMs: Math.round(endMs) });
ok("glide is monotonic and gentle (no jump: largest step per 16.7 ms < 8% of the way; first and last steps small)", steps.every((d) => d > -1e-4) && maxStep < total * 0.08 && steps[0] < total * 0.02 && steps[Math.max(0, end - 1)] < total * 0.03, { total: +total.toFixed(3), maxStep: +maxStep.toFixed(4), first: +steps[0].toFixed(4), last: +steps[Math.max(0, end - 1)].toFixed(4) });
const s2 = await snap();
ok("camera = the product's start view", same(camOf(s2), home()), camOf(s2));
ok("fit kept: body, size, controls, summary", s2.fit?.h === DH && s2.fit?.build === DB && s2.fit?.size === DS && s2.h === String(DH) && s2.hOut === `${DH} cm` && s2.sizeLabel === DS && !s2.cover && s2.builds === s1.builds && s2.sum === s1.sum && s2.label === s1.label, s2);
ok("pose and cloth kept: arms still held up, fabric still held", s2.arms.every((w, i) => w > 0.5 === s1.arms[i] > 0.5) && s2.held.join() === s1.held.join() && s2.grabs === s1.grabs, { arms: s2.arms, held: s2.held, grabs: s2.grabs });
ok("idle kept running (not restarted), same page and scroll", s2.idle !== s1.idle && s2.product === s1.product && s2.path === s1.path && near(s2.scroll, s1.scroll, 2), { idle: [s1.idle, s2.idle] });
await p.screenshot({ path: `${out}/reset_glide_end.jpg`, quality: 80 });

// 2) second click halfway: starts from where the camera is (no jump back), one glide, ends at the start view
await turn();
const twice = await p.evaluate(async () => { const o = window.app.orbit, rows = [], t0 = performance.now(), btn = document.getElementById("reset3d"); btn.click(); let again = false;
  await new Promise((r) => { const f = () => { const t = performance.now() - t0; if (!again && t > 380) { again = true; rows.push({ mark: true, yaw: o.yaw, pitch: o.pitch, dist: o.dist }); btn.click(); btn.click(); } rows.push({ t, yaw: o.yaw, pitch: o.pitch, dist: o.dist, tw: !!o.tween }); t < 1800 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); }); return rows; });
const mi = twice.findIndex((r) => r.mark), jump = Math.abs(twice[mi + 1].dist - twice[mi].dist) + Math.abs(twice[mi + 1].pitch - twice[mi].pitch) + Math.abs(twice[mi + 1].yaw - twice[mi].yaw);
ok("second (and third) click halfway: continues from the current view, no jump", jump < 0.02, { jump: +jump.toFixed(4) });
const s3 = await snap(); ok("…and ends at the start view, fit untouched", same(camOf(s3), home()) && s3.fit?.size === DS && s3.fit?.h === DH, camOf(s3));

// 3) a drag halfway stops the glide where it is; the camera follows the hand from there
await turn();
await p.click("#reset3d"); await p.waitForTimeout(300);
const mid = await cam(); await p.mouse.move(box.x + 40, cy); await p.mouse.down(); const atDown = await cam(); await p.mouse.move(box.x + 140, cy, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(1500);
const after = await cam();
ok("drag halfway: the glide stops (no fight), camera not pulled to the start view", mid.tween && !atDown.tween && !after.tween && !same(after, home(), 0.02), { mid: mid.tween, atDown: atDown.tween, yaw: [s0.yaw, after.yaw] });

// 4) reduced motion: at once
await p.emulateMedia({ reducedMotion: "reduce" });
await turn();
const rm = await p.evaluate(async () => { document.getElementById("reset3d").click(); await new Promise((r) => requestAnimationFrame(() => r())); const o = window.app.orbit; return { yaw: o.yaw, pitch: o.pitch, dist: o.dist, target: o.target.toArray(), tween: !!o.tween }; });
ok("reduced motion: start view at once", !rm.tween && same(rm, home()), rm);
await p.emulateMedia({ reducedMotion: "no-preference" });

// 5) one animation loop, button label
const fps = await p.evaluate(async () => { window.__steps = 0; const t0 = performance.now(); let f = 0; await new Promise((r) => { const g = () => { f++; performance.now() - t0 < 1000 ? requestAnimationFrame(g) : r(); }; requestAnimationFrame(g); }); return { loops: window.__steps, frames: f }; });
ok("one animation loop", Math.abs(fps.loops - fps.frames) <= 3, fps);
const lab = await p.evaluate(() => { const r = document.getElementById("reset3d"); return [r.getAttribute("aria-label"), r.title]; });
ok("button says Reset camera", lab[0] === "Reset camera" && lab[1] === "Reset camera", lab);
// the height label must not take gestures, and must not sit under the reset button
const hit = await p.evaluate(() => { const l = document.getElementById("modelH").getBoundingClientRect(), r = document.getElementById("reset3d").getBoundingClientRect(), el = document.elementFromPoint(l.x + l.width / 2, l.y + l.height / 2); return { through: el?.tagName, overlap: !(l.right < r.left || l.left > r.right || l.bottom < r.top || l.top > r.bottom) }; });
ok("height label lets gestures through and keeps clear of the reset button", hit.through === "CANVAS" && !hit.overlap, hit);
await p.screenshot({ path: `${out}/reset_final.jpg`, quality: 80 });
await b.close(); console.log(fails ? `${fails} FAILED` : "ALL PASSED");
