// Shoe-contact regression test (7 Dec 2026): in the real page, is any trouser cloth inside a sneaker or behind its tongue?
// Layering wanted: foot -> shoe tongue -> trouser hem, toe visible. Same rules as visual-match/work/collection/trousers/diag/shoecheck.py,
// here on what the page shows: the trousers and sneakers as skinned on the CPU (getVertexPosition: morphs + skinning, plus the AML
// trousers' CPU fit), world space, per foot.
//   inside   cloth in the shoe: shoe surface 5-11 mm above it on both sides across the foot and ahead and behind along it (in the foot /
//            inside the collar; the arch's hollow, a wall beside the cloth or the slope under it lack one of the four), or behind the tongue:
//            leg skin behind it (along the foot) and a shoe flap ahead of it that stands at least 1 cm higher
//   toe      free toe in front of the frontmost cloth over the shoe (cm), must be >= 3
//   floor    no cloth through the floor (y < -1 mm), none under or in the sole (below 3 cm, > 2 mm inside the shoe outline); resting on
//            the floor beside the shoe is natural contact (counted as "rests")
//   SHORT    (reported, not a failure) the front hem stays above the shoe's collar: no contact; a garment that is short on this figure
// Cases: AML denim, AML sweatpants, a top with the standard blue jeans; rest (idle held at 0) and idle moments; after a size change,
// a body change (170 cm average, default sizes) and product switches; sizes without a 3D fit are run too (the page says which fit
// the model wears instead: printed as "page:") (top -> trousers -> top). Exit code 1 on any failure.
//   node --env-file=../.env scripts/shoe-check.mjs [shotsdir]      (shotsdir: front/side close-ups per case and foot)
import fs from "node:fs"; import { chromium } from "playwright-core";
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const B = `http://127.0.0.1:${process.env.PORT || 4175}`, TIMES = (process.env.TIMES || "0,1.3,2.7").split(",").map(Number);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 900, height: 760 }, deviceScaleFactor: 1.5 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1500); };
const open = async (id) => { await p.goto(`${B}/${id}${id.includes("?") ? "&" : "?"}debug&noadapt`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); } await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await settle(); };
const click = async (id) => { await p.evaluate((id) => document.querySelector(`#cards a[data-id="${id}"]`).click(), id); await settle(); };
const hold = (t) => p.evaluate((tm) => { const a = window.app.character.action; a.paused = false; a.time = tm; window.app.character.mixer.update(0); a.paused = true; }, t);

const measure = () => p.evaluate(() => {
  const a = window.app, T = a.THREE, V = new T.Vector3(), B_ = window.live.bottoms, aml = B_.kind && B_.done[B_.kind]?.mesh?.visible;
  const world = (m, keep) => { m.updateMatrixWorld(true); m.skeleton?.update(); const n = m.geometry.attributes.position.count, out = []; for (let i = 0; i < n; i++) { m.getVertexPosition(i, V); V.applyMatrix4(m.matrixWorld); if (keep(V)) out.push([V.x, V.y, V.z]); } return out; };
  const cloth = []; const low = (v) => v.y < 0.3;
  if (aml) { const it = B_.done[B_.kind]; cloth.push(...world(it.mesh, low)); it.mesh.traverse((o) => { if (o !== it.mesh && o.isSkinnedMesh && o.visible && o.name !== "inside") cloth.push(...world(o, low)); }); }
  else for (const [n, m] of Object.entries(a.garment.meshes)) if (/^Jeans/.test(n) && m.visible && m.isSkinnedMesh) cloth.push(...world(m, low));
  const hull = (P) => { const q = [...new Map(P.map((v) => [v[0].toFixed(5) + "," + v[1].toFixed(5), v])).values()].sort((u, v) => u[0] - v[0] || u[1] - v[1]); if (q.length < 3) return q;
    const cr = (o, u, v) => (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]), lo = [], up = [];
    for (const v of q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], v) <= 0) lo.pop(); lo.push(v); }
    for (const v of q.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], v) <= 0) up.pop(); up.push(v); }
    return lo.slice(0, -1).concat(up.slice(0, -1)); };
  const inside = (h, x, z) => { if (h.length < 3) return -1; let m = -9; for (let i = 0; i < h.length; i++) { const u = h[i], v = h[(i + 1) % h.length], ex = v[0] - u[0], ez = v[1] - u[1], l = Math.hypot(ex, ez) || 1e-12; m = Math.max(m, ((x - u[0]) * ez - (z - u[1]) * ex) / l); } return -m; };
  const bone = (n) => { const o = a.character.bones[n]; o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
  const W = document.getElementById("fitWarn"), res = { warn: W && !W.hidden ? W.textContent : "", kind: aml ? B_.kind : "jeans", size: aml ? B_.done[B_.kind].state?.size : null, label: document.getElementById("sizeLabel")?.textContent, model: document.getElementById("modelSum")?.textContent, cloth: cloth.length, feet: {} };
  const bodyAll = world(a.character.body, (v) => v.y < 0.25);
  for (const [s, fn] of [["L", "Left"], ["R", "Right"]]) {
    const S = []; for (const [n, m] of Object.entries(a.garment.meshes)) if (n.startsWith("shoe37_") && n.endsWith("_" + s) && m.visible) S.push(...world(m, () => true));
    if (!S.length) { res.feet[s] = { err: "no shoe" }; continue; }
    const a0 = bone(fn + "Foot"), te = bone(fn + "Toe_End"), d = [te[0] - a0[0], 0, te[2] - a0[2]], dl = Math.hypot(d[0], d[2]); d[0] /= dl; d[2] /= dl; const sd = [d[2], 0, -d[0]];
    const fa = (v) => (v[0] - a0[0]) * d[0] + (v[2] - a0[2]) * d[2], fs = (v) => (v[0] - a0[0]) * sd[0] + (v[2] - a0[2]) * sd[2];
    const lo = [0, 1, 2].map((k) => Math.min(...S.map((v) => v[k])) - 0.03), hi = [0, 1, 2].map((k) => S.reduce((m, v) => Math.max(m, v[k]), -9) + 0.03), ytop = hi[1] - 0.03;
    const inBox = (v) => v[0] > lo[0] && v[0] < hi[0] && v[2] > lo[2] && v[2] < hi[2];
    const C = cloth.filter((v) => v[1] < ytop && inBox(v)), H3 = new Map();
    const sl = (M, k, y0, y1) => { if (!M.has(k)) { const q = S.filter((v) => v[1] >= y0 && v[1] < y1).map((v) => [v[0], v[2]]); M.set(k, q.length >= 3 ? hull(q) : []); } return M.get(k); };
    const Bs = bodyAll.filter((v) => inBox(v) && inside(sl(H3, Math.round(v[1] / 0.003), Math.round(v[1] / 0.003) * 0.003 - 0.003, Math.round(v[1] / 0.003) * 0.003 + 0.003), v[0], v[2]) < 0);
    const sa = S.map(fa), ss = S.map(fs), ba = Bs.map(fa), bs = Bs.map(fs);
    let nOut = 0, nBeh = 0, frontMin = 9, faMax = -9; const bad = [];
    for (const q of C) {
      const f = fa(q), g = fs(q); let sL = false, sR = false, sA = false, sB = false;     // in the shoe: shoe 5-11 mm above on both sides and ahead and behind (a hem on the collar rim is not)
      for (let i = 0; i < S.length; i++) { const y = S[i][1]; if (y < q[1] + 0.005 || y >= q[1] + 0.011) continue;
        if (Math.abs(sa[i] - f) < 0.004) { if (ss[i] < g - 0.002) sL = true; else if (ss[i] > g + 0.002) sR = true; }
        if (Math.abs(ss[i] - g) < 0.004) { if (sa[i] < f - 0.002) sB = true; else if (sa[i] > f + 0.002) sA = true; } }
      const dep = sL && sR && sA && sB && q[1] >= 0.012 ? 1 : 0;      // under 12 mm: the wedge under the sole's rounded edge (closed in the solver's skin, unseen)
      faMax = Math.max(faMax, f); if (f > 0.03) frontMin = Math.min(frontMin, q[1]);
      let beh = false;
      if (f >= 0) { let ahead = false, tall = -9; for (let i = 0; i < S.length; i++) { if (Math.abs(ss[i] - g) >= 0.006 || sa[i] <= f + 0.003 || sa[i] >= f + 0.05) continue; tall = Math.max(tall, S[i][1]); if (S[i][1] >= q[1] - 0.002 && S[i][1] < q[1] + 0.006) ahead = true; }
        if (ahead && tall >= q[1] + 0.01) for (let i = 0; i < Bs.length; i++) if (Math.abs(Bs[i][1] - q[1]) < 0.006 && Math.abs(bs[i] - g) < 0.006 && ba[i] < f && ba[i] > f - 0.06) { beh = true; break; } }
      if (dep) nOut++; if (beh) nBeh++; if ((dep || beh) && bad.length < 3) bad.push(q.map((x) => +x.toFixed(3)));
    }
    // floor (integration pass): no cloth through the floor (y < -1 mm) and none under / inside the sole (below 3 cm, under the upper, more than
    // 2 mm inside the shoe's outline at that height); cloth resting on the floor beside the shoe is natural contact, only counted
    let nFloor = 0, nSole = 0, nRest = 0; const H4 = new Map();
    for (const q of cloth) { if (q[1] >= 0.03 || !inBox(q)) continue; if (q[1] < -0.001) nFloor++; if (q[1] < 0.006) nRest++;
      const k = Math.round(q[1] / 0.003); if (inside(sl(H4, k, k * 0.003 - 0.003, k * 0.003 + 0.003), q[0], q[2]) > 0.002) { nSole++; if (bad.length < 3) bad.push(q.map((x) => +x.toFixed(3))); } }
    const toe = (Math.max(...sa) - faMax) * 100;
    res.feet[s] = { near: C.length, inside: nOut, behindTongue: nBeh, toeFreeCm: C.length ? +toe.toFixed(1) : null, frontLowest: frontMin < 9 ? +frontMin.toFixed(3) : null, collar: +ytop.toFixed(3), reaches: frontMin < ytop - 0.01, floor: nFloor, sole: nSole, rest: nRest, bad, ok: !nOut && !nBeh && !nFloor && !nSole && (!C.length || toe >= 3) };
  }
  return res;
});

let fails = 0;
const run = async (label) => {
  for (const t of TIMES) {
    if (await p.evaluate(() => !document.getElementById("noPreview").hidden)) { console.log("skip", label.padEnd(40), "- the page covers the model: no 3D fit for this size and body"); break; }
    await hold(t); await p.waitForTimeout(600); const r = await measure(); const ok = Object.values(r.feet).every((f) => f.ok);
    if (!ok) fails++;
    const f = (s) => { const x = r.feet[s]; return x.err ? `${s} ${x.err}` : `${s} near ${x.near} in ${x.inside} behind ${x.behindTongue} toe ${x.toeFreeCm} floor ${x.floor}/sole ${x.sole} (rests ${x.rest}) front ${x.frontLowest}${x.reaches ? "" : " SHORT (hem above the shoe)"}${x.bad.length ? " at " + JSON.stringify(x.bad) : ""}`; };
    console.log(ok ? "ok  " : "FAIL", `${label} t${t}`.padEnd(40), `${r.kind} ${r.size ?? ""} [${r.label}] ${r.model}`.padEnd(54), f("L"), "|", f("R"), r.warn ? `\n     (page: ${r.warn})` : "");
    if (shots && (t === 0 || !ok)) for (const foot of ["Left", "Right"]) {
      const P = await p.evaluate((f) => { const o = window.app.character.bones[f + "Foot"]; o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; }, foot);
      for (const [k, yaw] of [["front", 0], ["side", foot === "Left" ? 1.45 : -1.45]]) {
        await p.evaluate(([yaw, P]) => window.live.setView({ yaw, pitch: 0.08, dist: 0.6, target: [P[0], Math.max(0.07, P[1] - 0.06), P[2] + 0.04] }), [yaw, P]); await p.waitForTimeout(350);
        await p.locator("#stage").screenshot({ path: `${shots}/${label.replace(/[^a-z0-9]+/gi, "_")}_t${t}_${foot[0]}_${k}.png` });
      }
      await p.evaluate(() => window.live.setView({ yaw: 0, pitch: 0.05, dist: 3.2, target: [0, 0.95, 0] }));
    }
  }
  await hold(0);
};
const body = async (h, build) => { await p.evaluate(([h, build]) => { const btn = document.getElementById("modelBtn"); if (document.getElementById("modelPanel").hidden) btn.click(); const r = document.getElementById("fitH"); r.value = String(h); r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(`#fitB button[data-build="${build}"]`).click(); }, [h, build]); await settle(); };
const size = async (s) => { await p.evaluate((s) => document.querySelector(`#sizeList li[data-size="${s}"]`)?.click(), s); await settle(); };

// ALL=1 (8 Dec 2026): every AML trouser fit that is exported (the page's own list), on its own body and size, instead of the cases below
if (process.env.ALL) {
  const LBL = { W26: "26–28", W28: "28–30", W30: "30–32", W32: "32–34", W36: "36±" };
  for (const [id, kind] of [["washed-black-denim", "denim"], ["black-sweatpants", "sweat"]]) {
    await open(id); const keys = await p.evaluate((k) => Object.keys(window.live.bottoms.done[k]?.H.quality || {}), kind);
    for (const key of keys) {
      const m = key.match(/^(?:orig|(\d+)_(\w+))_(\w+)$/); const [, h, build, sz] = m;
      if (h) await body(+h, build); else { await p.evaluate(() => { const r = document.getElementById("fitReset"); if (document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); r?.click(); if (!document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); }); await settle(); }
      await size(LBL[sz] || sz); await run(`${kind} ${key}`);
    }
  }
  console.log(fails ? `${fails} FAILED` : "all ok"); await b.close(); process.exit(fails ? 1 : 0);
}
// negative control: the rejected drape (hems behind the tongues, web/archive/live/trousers/sweat_regress: outside the build since phase 3,
// so the dev server or server/serve.mjs with ARCHIVE=1) must fail, or the test proves nothing. Its files must really load: a missing
// fixture would "fail" for the wrong reason and make the control pass.
{ const TT = TIMES.splice(0); TIMES.push(0); const f0 = fails, fx = []; const onr = (r) => { if (r.url().includes("/trousers/sweat_regress/")) fx.push(r.status()); }; p.on("response", onr);
  await open("black-sweatpants?trousers=regress"); await run("CONTROL rejected sweat drape"); TIMES.splice(0, 1, ...TT); p.off("response", onr);
  if (!fx.length || fx.some((s) => s !== 200)) { console.log("FAIL control fixture not loaded (statuses " + JSON.stringify(fx) + "): run against the dev server or serve.mjs with ARCHIVE=1"); fails = f0 + 1; } else {
  const caught = fails > f0; fails = f0 + (caught ? 0 : 1); console.log(caught ? "ok   control: the rejected drape is caught" : "FAIL control: the rejected drape was NOT caught"); } }
await open("washed-black-denim"); await run("denim default");
await open("black-sweatpants"); await run("sweat default");
await open("blue-tshirt"); await run("tee + jeans");
await click("washed-black-denim"); await run("tee -> denim");
await click("black-hoodie"); await run("denim -> hoodie + jeans");
await click("black-sweatpants"); await size("L"); await run("sweat size L");
await click("washed-black-denim"); await size("32–34"); await run("denim size 32-34");
await size("30–32"); await body(170, "average"); await run("denim 30-32 170 average");
await click("black-sweatpants"); await size("M"); await run("sweat M 170 average");
await size("XXL"); await run("sweat XXL 170 average");
await click("washed-black-denim"); await size("36±"); await run("denim 36± 170 average");
await click("taupe-tshirt"); await run("tee + jeans 170 average");
console.log(fails ? `${fails} FAILED` : "all ok"); await b.close(); process.exit(fails ? 1 : 0);
