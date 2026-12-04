// Skeleton poses over the whole supported arm range (every direction, several distances, the way there and the way back,
// one arm and both), for the pose-dependent armpit correction.   node --env-file=../.env scripts/record-range.mjs <out.json>
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: 500, height: 400 }, deviceScaleFactor: 1 })).newPage();
await p.goto("http://127.0.0.1:4173/?debug&noadapt&nocloth"); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForTimeout(1200);
const P = await p.evaluate(async () => {
  const a = window.app, T = a.THREE, L = window.live, out = []; L.loop = () => {}; await new Promise((r) => setTimeout(r, 100));
  const W = (x) => new T.Vector3().setFromMatrixPosition(x.matrixWorld);
  const snap = (name, x = {}) => { const o = {}; for (const [k, v] of Object.entries(a.character.bones)) o[k] = v.matrixWorld.toArray().map((q) => +q.toFixed(6)); out.push({ name, ...x, clip: +a.character.action.time.toFixed(3), w: [a.ik.arms.L.weight, a.ik.arms.R.weight].map((q) => +q.toFixed(3)), bones: o }); };
  const run = (n) => { for (let i = 0; i < n; i++) L.step(1 / 60); };
  const dur = a.character.action.getClip().duration; run(5); a.character.action.time = 1.618; run(1); snap("idle");
  for (let i = 0; i < 16; i++) { a.character.action.time = dur * i / 16; run(1); snap(`idle_${i}`); }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const go = (sides, tgt, name, mids) => { const t0 = rnd() * dur; a.character.action.time = t0; run(2);
    const g = sides.map((s) => { const h = W(a.ik.arms[s].hand), q = a.ik.grab({ side: s, point: h.clone() }); q.moveTo(tgt(s, W(a.ik.arms[s].up), h)); return q; });
    run(9); if (mids) snap(name + "_m1"); run(9); if (mids) snap(name + "_m2"); run(80); snap(name + "_end");
    g.forEach((q) => q.release()); run(12); if (mids) snap(name + "_b1"); run(10); if (mids) snap(name + "_b2"); run(100); if (mids) snap(name + "_b3"); };
  const O = [-0.02, 0.15, 0.3, 0.5], U = [-0.55, -0.4, -0.2, 0, 0.1], F = [-0.12, 0.05, 0.2, 0.35, 0.55]; let k = 0;
  const frame = () => { const lat = W(a.ik.arms.L.up).sub(W(a.ik.arms.R.up)).normalize(); return [lat, new T.Vector3().crossVectors(lat, new T.Vector3(0, 1, 0)).normalize()]; };
  for (const s of ["L", "R"]) for (const o of O) for (const u of U) for (const f of F) { const len = Math.hypot(o, u, f); if (len < 0.25 || len > 0.72) continue;
    go([s], (q, sh) => { const [lat, fw] = frame(); return sh.clone().addScaledVector(lat, q === "L" ? o : -o).addScaledVector(new T.Vector3(0, 1, 0), u).addScaledVector(fw, f); }, `r_${s}_${o}_${u}_${f}`, (k++ % 4) === 0); }
  for (let i = 0; i < 26; i++) { const r = [rnd(), rnd(), rnd(), rnd(), rnd(), rnd()]; go(["L", "R"], (q, sh) => { const [lat, fw] = frame(), j = q === "L" ? 0 : 3; const o = -0.02 + r[j] * 0.5, u = -0.5 + r[j + 1] * 0.6, f = -0.12 + r[j + 2] * 0.6; return sh.clone().addScaledVector(lat, q === "L" ? o : -o).addScaledVector(new T.Vector3(0, 1, 0), u).addScaledVector(fw, f); }, `two_${i}`, i % 3 === 0); }
  return out; });
fs.writeFileSync(out, JSON.stringify(P)); const c = {}; for (const q of P) { const k = q.name.split("_")[0] + "_" + (q.name.split("_").pop()); c[k] = (c[k] || 0) + 1; } console.log(P.length, JSON.stringify(c)); await b.close();
