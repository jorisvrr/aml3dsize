// Clipping between the layers on the AML trouser pages (7 Dec 2026, integration pass), on what the page shows (CPU skinning of every mesh,
// world space), at rest and through the idle:
//   hoodie   no trouser part (cloth, waistband, belt loops, button, gathered band, drawstring openings, cords) pokes out through the hoodie:
//            per height (4 mm) and angle round the hips (2 deg), the hoodie body's outer radius (sleeves left out by their arm-bone weights);
//            a trouser point more than TOL outside it, at a height and angle the hoodie covers (hoodie below and above it), is a poke-through
//   cords    sweatpants cords and openings not inside the trouser cloth: above the crotch the cloth is one tube, its outer radius per
//            height and angle; a cord point more than 6 mm inside it (more than the cord's radius, 4.5 mm) is in the cloth
// Plus close-ups of the waist and hip (front, side, back) per case.   node --env-file=../.env scripts/clip-check.mjs [shotsdir]
import fs from "node:fs"; import { chromium } from "playwright-core";
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const B = `http://127.0.0.1:${process.env.PORT || 4175}`, TIMES = [0, 1.3, 2.7], TOL = +(process.env.TOL || 0.002);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 1.5 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1500); };
const open = async (id) => { await p.goto(`${B}/${id}?debug&noadapt`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); } await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await settle(); };
const click = async (id) => { if (await p.evaluate((id) => location.pathname.endsWith("/" + id), id)) return; await p.evaluate((id) => document.querySelector(`#cards a[data-id="${id}"]`).click(), id); await settle(); };
const size = async (s) => { await p.evaluate((s) => document.querySelector(`#sizeList li[data-size="${s}"]`)?.click(), s); await settle(); };
const body = async (h, build) => { await p.evaluate(([h, build]) => { if (document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); const r = document.getElementById("fitH"); r.value = String(h); r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(`#fitB button[data-build="${build}"]`).click(); if (!document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); }, [h, build]); await settle(); };
const hold = (t) => p.evaluate((tm) => { const a = window.app.character.action; a.paused = false; a.time = tm; window.app.character.mixer.update(0); a.paused = true; }, t);

const measure = (TOL) => p.evaluate((TOL) => {
  const a = window.app, T = a.THREE, V = new T.Vector3(), B_ = window.live.bottoms, it = B_.kind && B_.done[B_.kind];
  if (!document.getElementById("noPreview").hidden) return { skip: document.getElementById("noPreviewText").textContent };
  if (!it || !it.mesh.visible) return { err: "no AML trousers shown", warn: document.getElementById("fitWarn")?.textContent };
  const H = a.character.bones.Hips; H.updateWorldMatrix(true, false); const hx = H.matrixWorld.elements[12], hz = H.matrixWorld.elements[14];
  const pts = (m, keep) => { m.updateMatrixWorld(true); m.skeleton?.update(); const n = m.geometry.attributes.position.count, out = []; for (let i = 0; i < n; i++) { if (keep && !keep(i)) continue; m.getVertexPosition(i, V); V.applyMatrix4(m.matrixWorld); out.push([V.x, V.y, V.z]); } return out; };
  const DA = 2, DY = 0.004, NA = 180, cell = (q) => [Math.floor(((Math.atan2(q[0] - hx, q[2] - hz) * 180 / Math.PI + 360) % 360) / DA), Math.floor(q[1] / DY)], rad = (q) => Math.hypot(q[0] - hx, q[2] - hz);
  const map = (P) => { const M = new Map(); for (const q of P) { const [i, j] = cell(q), k = j * NA + i, r = rad(q); if (!(M.get(k) >= r)) M.set(k, r); } return M; };
  const near = (M, i, j) => { let r = -1; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const v = M.get((j + dj) * NA + ((i + di + NA) % NA)); if (v !== undefined && v > r) r = v; } return r; };
  // hoodie body: vertices whose largest skin weight is not on an arm / hand bone
  const hood = a.garment.meshes.Hoodie, res = { kind: B_.kind, size: it.state?.size, label: document.getElementById("sizeLabel")?.textContent, model: document.getElementById("modelBtn")?.textContent?.trim(), parts: {} };
  if (hood?.visible) {
    const si = hood.geometry.attributes.skinIndex, sw = hood.geometry.attributes.skinWeight, bn = hood.skeleton.bones.map((x) => /Shoulder|Arm|Hand|Thumb|Index|Middle|Ring|Pinky/.test(x.name));
    const torso = (i) => { let k = 0, w = -1; for (let c = 0; c < 4; c++) { const ww = sw.getComponent(i, c); if (ww > w) { w = ww; k = si.getComponent(i, c); } } return !bn[k]; };
    const HP = pts(hood, torso), HM = map(HP), lowest = new Map(); for (const q of HP) { const [i] = cell(q); if (!(lowest.get(i) <= q[1])) lowest.set(i, q[1]); }
    res.hoodieHem = +Math.min(...lowest.values()).toFixed(3);
    it.mesh.traverse((o) => {
      if (!o.isMesh || !o.visible || /inside/.test(o.name)) return;
      const P = pts(o), nm = o.name.replace(/^Trousers_(denim|sweat)_?/, "") || "cloth"; let n = 0, worst = 0, at = null, cov = 0;
      for (const q of P) { const [i, j] = cell(q); if (q[1] < (lowest.get(i) ?? 9) + 0.01) continue;     // below the hoodie's hem at that angle (1 cm margin at the rib edge)
        const r = near(HM, i, j); if (r < 0) continue; cov++; const d = rad(q) - r; if (d > TOL) { n++; if (d > worst) { worst = d; at = q.map((x) => +x.toFixed(3)); } } }
      const e = res.parts[nm] || (res.parts[nm] = { pts: 0, covered: 0, out: 0, worstMm: 0, at: null }); e.pts += P.length; e.covered += cov; e.out += n; if (worst * 1000 > e.worstMm) { e.worstMm = +(worst * 1000).toFixed(1); e.at = at; }
    });
  } else res.err = "hoodie not shown";
  // cords and openings against the trouser cloth (above the crotch: one tube)
  const cl = pts(it.mesh), crotch = (() => { const q = cl.filter((v) => Math.abs(v[0] - hx) < 0.015 && v[1] > 0.6 && v[1] < 1.05); return q.length ? Math.max(...q.map((v) => v[1])) : 0.9; })(), CM = map(cl.filter((v) => v[1] > crotch + 0.02));
  res.cords = { pts: 0, inside: 0, worstMm: 0 };
  it.mesh.traverse((o) => { if (!o.isMesh || !o.visible || !/cord|opening/.test(o.name)) return; for (const q of pts(o)) { if (q[1] < crotch + 0.03) continue; const [i, j] = cell(q), r = near(CM, i, j); if (r < 0) continue; res.cords.pts++; const d = r - rad(q); if (d > 0.006) { res.cords.inside++; res.cords.worstMm = Math.max(res.cords.worstMm, +(d * 1000).toFixed(1)); } } });
  return res;
}, TOL);

let fails = 0;
const run = async (label) => {
  for (const t of TIMES) {
    await hold(t); await p.waitForTimeout(500); const r = await measure(TOL);
    if (r.skip) { console.log("skip", label, "-", r.skip); break; }
    if (r.err) { console.log("FAIL", label, t, r.err, r.warn || ""); fails++; continue; }
    const out = Object.values(r.parts).reduce((s, e) => s + e.out, 0), ok = !out && !r.cords.inside; if (!ok) fails++;
    console.log(ok ? "ok  " : "FAIL", `${label} t${t}`.padEnd(30), `${r.kind} ${r.size} [${r.label}] ${r.model} hoodie hem ${r.hoodieHem}`.padEnd(62),
      Object.entries(r.parts).map(([k, e]) => `${k} ${e.out}/${e.covered}${e.out ? ` worst ${e.worstMm} mm at ${JSON.stringify(e.at)}` : ""}`).join(" | "), `| cords in cloth ${r.cords.inside}/${r.cords.pts}${r.cords.inside ? ` worst ${r.cords.worstMm} mm` : ""}`);
    if (shots && t === 0) for (const [k, yaw] of [["front", 0], ["side", 1.4], ["back", 3.14], ["three", -0.7]]) {
      await p.evaluate((yaw) => window.live.setView({ yaw, pitch: 0.05, dist: 1.25, target: [0, 0.98, 0] }), yaw); await p.waitForTimeout(400);
      await p.locator("#stage").screenshot({ path: `${shots}/${label.replace(/[^a-z0-9]+/gi, "_")}_${k}.png` });
    }
  }
  await hold(0); await p.evaluate(() => window.live.setView({ yaw: 0, pitch: 0.05, dist: 3.2, target: [0, 0.95, 0] }));
};
if (process.env.PROBE) {      // diagnosis: the layer report, then the layer pass run again on the same state
  await open("washed-black-denim"); await body(170, "average");
  const r0 = await measure(TOL); console.log("before", JSON.stringify(await p.evaluate(() => window.app.layer)), JSON.stringify(r0.parts));
  console.log(JSON.stringify(await p.evaluate(async () => { const B = window.live.bottoms, s = B.done[B.kind].state; await window.live.setBottom(B.kind, { ...s }); return { s, layer: window.app.layer }; })));
  const r1 = await measure(TOL); console.log("after", JSON.stringify(r1.parts)); await b.close(); process.exit(0);
}
const SIZES = { "washed-black-denim": (process.env.DSIZES || "26–28,30–32,36±").split(","), "black-sweatpants": (process.env.SSIZES || "S,M,XXL").split(",") };
for (const [h, build] of [[null], [170, "average"]]) {
  await open("washed-black-denim"); if (h) await body(h, build);
  for (const id of ["washed-black-denim", "black-sweatpants"]) { await click(id); for (const s of SIZES[id]) { await size(s); await run(`${id.split("-").pop()} ${s} ${h ? h + " " + build : "188"}`); } }
}
console.log(fails ? `${fails} FAILED` : "all ok"); await b.close(); process.exit(fails ? 1 : 0);
