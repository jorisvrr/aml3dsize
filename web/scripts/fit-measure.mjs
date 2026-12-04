// Browser end of the sizing chain: what the website adds on top of the solved drape.
//   node fit-measure.mjs <out.json> "h:build:size,..."     h = "-" for the approved mannequin
// For every choice: body height sole to crown (as shown, idle pose), how far fit.js lifted the drape off the body (touch),
// how far the body tie pushes the cloth (same sum as the vertex shader), and the fabric stretch the browser adds:
// edge lengths of the shown hoodie (idle pose, tie included) against the same edges of the solved drape (standing).
import { browser, fresh } from "./hand-lib.mjs"; import fs from "node:fs";
const [out, list] = process.argv.slice(2);
const b = await browser(), p = await fresh(b, process.env.QUERY || "", [620, 900]); await p.waitForTimeout(300); const res = [];
for (const it of list.split(",")) {
  const [h, build, size] = it.split(":");
  const r = await p.evaluate(async ([h, build, size]) => {
    const { L, at, a, T } = window.H; await L.setFit({ h: h === "-" ? null : +h, build, size }); at(0.5); window.H.run(30);
    if (a.fit && !a.fit.J) await a.fit.load(); const f = a.fit, hd = a.garment.hoodie, g = hd.geometry, P = g.attributes.position, n = P.count, v = new T.Vector3(), S = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i); hd.applyBoneTransform(i, v); v.toArray(S, i * 3); }
    // body tie, as in garment.js tieToBody (TIE for hoodie_r1: 0.03, 0.03, 0.06, 0)
    const at4 = (k) => g.attributes[k]; const anc = at4("anc"), aN = at4("ancN"), aI = at4("ancI"), aW = at4("ancW"); const Tq = [0.03, 0.03, 0.06, 0];
    const bones = hd.skeleton.bones, binv = hd.skeleton.boneInverses, bm = hd.bindMatrix, bmi = hd.bindMatrixInverse, M = new T.Matrix4(), Mk = new T.Matrix4(), ap = new T.Vector3(), an = new T.Vector3(), tmp = new T.Vector3(), push = new Float32Array(n);
    const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    if (anc) for (let i = 0; i < n; i++) {
      if (anc.getW(i) <= -0.5) continue;
      M.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); const e = M.elements;
      for (let k = 0; k < 4; k++) { const w = aW.getComponent(i, k); if (!w) continue; const bi = aI.getComponent(i, k); Mk.multiplyMatrices(bones[bi].matrixWorld, binv[bi]); for (let c = 0; c < 16; c++) e[c] += w * Mk.elements[c]; }
      Mk.copy(bmi).multiply(M).multiply(bm); ap.set(anc.getX(i), anc.getY(i), anc.getZ(i)).applyMatrix4(Mk); an.set(aN.getX(i), aN.getY(i), aN.getZ(i)).applyMatrix3(new T.Matrix3().setFromMatrix4(Mk)).normalize();
      tmp.fromArray(S, i * 3).sub(ap); const ah = tmp.dot(an), al = tmp.addScaledVector(an, -ah).length(), need = anc.getW(i) - ah;
      if (need > 0) { const d = Math.min(need + 0.004 * ss(0, 0.003, need), Tq[0] + (Tq[3] - Tq[0]) * Math.max(aN.getW(i), 0)) * (1 - ss(Tq[1], Tq[2], al)); push[i] = d; for (let c = 0; c < 3; c++) S[i * 3 + c] += an.getComponent(c) * d; }
    }
    // edge stretch: shown (idle, tie) against the solved drape (standing world positions fit.js placed the mesh from)
    let W = f?.W; if (!W) { W = new Float32Array(n * 3); const Ms = f ? f.standing(null) : null, e = new Float64Array(12), si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array; if (Ms) for (let i = 0; i < n; i++) { f.blend(Ms, si, sw, i, e); const x = P.getX(i), y = P.getY(i), z = P.getZ(i); for (let r = 0; r < 3; r++) W[i * 3 + r] = e[r] * x + e[3 + r] * y + e[6 + r] * z + e[9 + r]; } }
    const idx = g.index.array, R = []; const L3 = (A, i, j) => Math.hypot(A[i * 3] - A[j * 3], A[i * 3 + 1] - A[j * 3 + 1], A[i * 3 + 2] - A[j * 3 + 2]);
    for (let t = 0; t < idx.length; t += 3) for (const [x, y] of [[0, 1], [1, 2], [2, 0]]) { const i = idx[t + x], j = idx[t + y], l0 = L3(W, i, j); if (l0 > 1e-4) R.push(L3(S, i, j) / l0); }
    // sleeves only: points whose skinning is mostly upper arm / forearm / hand; summed edge length shown vs solved = sleeve length change
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, armB = bones.map((x) => /^(Left|Right)(Arm|ForeArm|Hand)/.test(x.name)), isArm = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (armB[si.getComponent(i, k)]) w += sw.getComponent(i, k); return w > 0.6; };
    let s0 = 0, s1 = 0; const RS = []; for (let t = 0; t < idx.length; t += 3) for (const [x, y] of [[0, 1], [1, 2], [2, 0]]) { const i = idx[t + x], j = idx[t + y]; if (!isArm(i) || !isArm(j)) continue; const l0 = L3(W, i, j); if (l0 < 1e-4) continue; const l1 = L3(S, i, j); s0 += l0; s1 += l1; RS.push(l1 / l0); }
    RS.sort((x, y) => x - y); const sleeve = { total_length_change_pct: +(100 * (s1 / s0 - 1)).toFixed(2), p95: +RS[Math.floor(0.95 * (RS.length - 1))].toFixed(3), p99: +RS[Math.floor(0.99 * (RS.length - 1))].toFixed(3) };
    R.sort((x, y) => x - y); const q = (u) => +R[Math.floor(u * (R.length - 1))].toFixed(3), over = (k) => +(100 * R.filter((x) => x > k).length / R.length).toFixed(1);
    const ps = [...push].filter((x) => x > 0).sort((x, y) => x - y), pq = (u) => ps.length ? +(1000 * ps[Math.floor(u * (ps.length - 1))]).toFixed(1) : 0;
    // body height as shown, and hem against the crotch
    const body = a.character.body, bp = body.geometry.attributes.position; let lo = 9, hi = -9; for (let i = 0; i < bp.count; i += 2) { v.fromBufferAttribute(bp, i); body.applyBoneTransform(i, v); v.applyMatrix4(body.matrixWorld); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
    let hem = 9; for (let i = 0; i < n; i++) hem = Math.min(hem, S[i * 3 + 1]);
    return { body_cm: +(100 * (hi - lo)).toFixed(1), sole_y_cm: +(100 * lo).toFixed(1), touch_lift_mm: f?.lift ? +(1000 * f.lift).toFixed(1) : 0, tie_push_mm: { p50: pq(0.5), p99: pq(0.99), max: pq(1), points_pct: +(100 * ps.length / n).toFixed(1) }, browser_edge_stretch: { p50: q(0.5), p95: q(0.95), p99: q(0.99), over5pct: over(1.05), over10pct: over(1.1) }, browser_sleeve_stretch: sleeve };
  }, [h, build, size]);
  console.log(it, JSON.stringify(r)); res.push({ choice: it, ...r });
}
fs.writeFileSync(out, JSON.stringify(res, null, 1)); await b.close();
