// Top over AML trousers (7 Dec 2026). Every top was fitted over the blue jeans (Fit.touch, the body tie and the live cloth all rest on
// the jeans' outside). With the AML denim or sweatpants on instead, their waistband, cords, loops, button and hips lie elsewhere and came
// through the hoodie. This pass puts the top over the trousers actually shown: in the standing pose (same matrices as both drapes), every
// point of the top that lies less than CLEAR outside the trousers' surface (cloth and construction parts) is moved out, level and away
// from the hips' axis, to CLEAR outside the trousers' outer radius at that height and angle. The push is spread over the top: first the largest push within 1.5 cm (so outer shell, lining and hem rib move as
// one layer and never cross), then evened out over 3 cm keeping the larger value, so no dent or ridge appears. Only local; nothing is
// scaled. With the blue jeans the top's own positions come back exactly (kept before the first change, and re-read whenever the fit
// writes new ones). Reported as app.layer (points moved, largest push).
// Sweatpants cords are first pressed onto the cloth under the top's hem rib (sweatparts.js cover), then the top is put over them.
const CLEAR = 0.004, DEEP = 0.05;

export function layerTop(app, bottoms) {
  const g = app.garment, mesh = g.hoodie; if (!mesh) return null;
  const geo = mesh.geometry, at = geo.attributes, P = at.position.array, NO = at.normal.array, L = geo.userData.layer;
  // the fit has not rewritten the top since the last pass: start again from the positions kept then
  if (L && L.ver === at.position.version) { P.set(L.pos); NO.set(L.nor); }
  const it = bottoms.kind ? bottoms.done[bottoms.kind] : null, f = bottoms.fitter();
  if (!it || !f?.J) { if (L) { geo.userData.layer = null; at.position.needsUpdate = at.normal.needsUpdate = true; g.cloth?.reshape?.(); } return (app.layer = null); }
  const t0 = performance.now(), keep = { pos: P.slice(), nor: NO.slice() };
  const s = it.state, fig = s?.h == null ? null : f.figure(s.h, s.build), M = f.standing(fig), e = new Float64Array(12);
  // the top in the standing pose
  const n = at.position.count, si = at.skinIndex.array, sw = at.skinWeight.array, w8 = sw instanceof Uint8Array ? sw : Uint8Array.from(sw, (v) => Math.round(v * 255)), X = new Float32Array(n * 3), E = new Float64Array(n * 9);
  for (let i = 0; i < n; i++) { f.blend(M, si, w8, i, e); const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (let r = 0; r < 3; r++) X[i * 3 + r] = e[r] * x + e[3 + r] * y + e[6 + r] * z + e[9 + r]; for (let c = 0; c < 9; c++) E[i * 9 + c] = e[c]; }
  // sweatpants cords under the top: the hem rib presses them onto the trouser cloth down to its lower edge, so they come out below the
  // rib instead of hanging through it. Per cord: the lowest point of the top within 2 cm to either side of its opening, in front of it
  const sp = it.con?.sweat;
  if (sp?.cords?.length) {
    const Xs = it.Xs, cov = sp.cords.map((_, k) => { const o = sp.ey[k]?.o; if (!o) return 9; const ex = Xs[o.w * 3], ey = Xs[o.w * 3 + 1], ez = Xs[o.w * 3 + 2]; let lo = 9;
      for (let i = 0; i < n; i++) { const y = X[i * 3 + 1]; if (y < lo && y > 0.6 && y < ey && Math.abs(X[i * 3] - ex) < 0.02 && X[i * 3 + 2] > ez - 0.06) lo = y; } return lo < 9 ? lo + 0.006 : 9; });
    if (String(cov) !== String(sp.cover)) { sp.cover = cov; sp.update(); }
  }
  // the trousers' surface in the standing pose: the cloth and every visible construction part (skinned, bind space -> standing)
  const T = [], D = [], G = [];
  let ng = 0; const add = (m) => {
    const a = m.geometry.attributes, p = a.position?.array, n = a.normal?.array, si = a.skinIndex?.array, sw = a.skinWeight?.array; if (!p || !n || !si || !sw) return;
    const w8 = sw instanceof Uint8Array ? sw : Uint8Array.from(sw, (v) => Math.round(v * 255));
    for (let i = 0; i < a.position.count; i++) {
      f.blend(M, si, w8, i, e); const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], u = n[i * 3], v = n[i * 3 + 1], w = n[i * 3 + 2];
      const q = [0, 1, 2].map((r) => e[r] * x + e[3 + r] * y + e[6 + r] * z + e[9 + r]); if (q[1] < 0.6) continue;
      const d = [0, 1, 2].map((r) => e[r] * u + e[3 + r] * v + e[6 + r] * w), l = Math.hypot(...d) || 1;
      T.push(q); D.push(d.map((c) => c / l)); G.push(ng);
    }
    ng++;
  };
  add(it.mesh); it.mesh.traverse((o) => { if (o !== it.mesh && o.isSkinnedMesh && o.visible && !/inside/i.test(o.name)) add(o); });
  // raw push per point of the top, level and away from the hips' axis: per height (4 mm) and angle round the axis (2 deg) the trousers' outer
  // radius over all their parts (cloth, loops, button, band edge, cords); a point of the top less than CLEAR outside it is moved out to
  // CLEAR (the same rule the clipping test uses). Neighbours move the same way, so shell, lining, pocket and rib never cross. (Nearest-point
  // normals were tried first: a belt loop's side face hid the cloth under it, and a creased seat's normals sent the smoothed push sideways.)
  let ax = 0, az = 0, na = 0; for (let k = 0; k < T.length; k++) if (!G[k] && T[k][1] > 0.85) { ax += T[k][0]; az += T[k][2]; na++; } ax /= na || 1; az /= na || 1;
  const NA = 180, DY = 0.004, cA = (x, z) => Math.floor(((Math.atan2(x - ax, z - az) * 180 / Math.PI + 360) % 360) / 2), RM = new Map();
  for (const q of T) { const k = Math.floor(q[1] / DY) * NA + cA(q[0], q[2]), r = Math.hypot(q[0] - ax, q[2] - az); if (!(RM.get(k) >= r)) RM.set(k, r); }
  const U = new Float32Array(n * 3), q0 = new Float32Array(n); let raw = 0;
  for (let i = 0; i < n; i++) {
    const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2]; if (y < 0.6) continue;
    const ia = cA(x, z), j = Math.floor(y / DY); let rt = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const v = RM.get((j + dj) * NA + ((ia + di + NA) % NA)); if (v !== undefined && v > rt) rt = v; }
    if (rt < 0) continue; const rx = x - ax, rz = z - az, r = Math.hypot(rx, rz) || 1, need = rt + CLEAR - r;
    if (need > 0 && need < DEEP) { q0[i] = need; raw++; U[i * 3] = rx / r * need; U[i * 3 + 2] = rz / r * need; }
  }
  const big = []; for (let i = 0; i < n; i++) if (q0[i] > 0.015) big.push(i);
  big.sort((a, b) => q0[b] - q0[a]);
  const where = big.filter((_, k) => k % Math.max(1, Math.floor(big.length / 12)) === 0).slice(0, 12).map((i) => [+(q0[i] * 1000).toFixed(0), +X[i * 3].toFixed(3), +X[i * 3 + 1].toFixed(3), +X[i * 3 + 2].toFixed(3)]);
  if (!raw) { geo.userData.layer = { ver: at.position.version, pos: keep.pos, nor: keep.nor }; g.cloth?.reshape?.(); return (app.layer = { moved: 0, ms: Math.round(performance.now() - t0) }); }
  // spread on a 1 cm field in the standing pose: the largest push within one cell around (outer shell, lining and rib move as one), then
  // a 5-cell box blur keeping the larger value (no dent or ridge); every point of the top takes the field where it is (trilinear)
  let x0 = 9, y0 = 9, z0 = 9, x1 = -9, y1 = -9, z1 = -9;
  for (let i = 0; i < n; i++) if (q0[i]) { x0 = Math.min(x0, X[i * 3]); y0 = Math.min(y0, X[i * 3 + 1]); z0 = Math.min(z0, X[i * 3 + 2]); x1 = Math.max(x1, X[i * 3]); y1 = Math.max(y1, X[i * 3 + 1]); z1 = Math.max(z1, X[i * 3 + 2]); }
  const s_ = 0.01, pad = 4 * s_; x0 -= pad; y0 -= pad; z0 -= pad; const nx = Math.ceil((x1 + pad - x0) / s_) + 1, ny = Math.ceil((y1 + pad - y0) / s_) + 1, nz = Math.ceil((z1 + pad - z0) / s_) + 1, NC = nx * ny * nz, id = (a, b, c) => (c * ny + b) * nx + a;
  const A = new Float32Array(NC * 3), M2 = new Float32Array(NC);
  for (let i = 0; i < n; i++) if (q0[i]) { const c = id(Math.round((X[i * 3] - x0) / s_), Math.round((X[i * 3 + 1] - y0) / s_), Math.round((X[i * 3 + 2] - z0) / s_)); if (q0[i] > M2[c]) { M2[c] = q0[i]; A[c * 3] = U[i * 3]; A[c * 3 + 1] = U[i * 3 + 1]; A[c * 3 + 2] = U[i * 3 + 2]; } }
  const Dl = new Float32Array(NC * 3), DM = new Float32Array(NC);          // largest within one cell (3 x 3 x 3)
  for (let c_ = 1; c_ < nz - 1; c_++) for (let b = 1; b < ny - 1; b++) for (let a = 1; a < nx - 1; a++) { const o = id(a, b, c_); let best = 0, bj = -1; for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = id(a + dx, b + dy, c_ + dz); if (M2[j] > best) { best = M2[j]; bj = j; } } if (bj >= 0) { DM[o] = best; Dl[o * 3] = A[bj * 3]; Dl[o * 3 + 1] = A[bj * 3 + 1]; Dl[o * 3 + 2] = A[bj * 3 + 2]; } }
  let B_ = Dl.slice(), tmp = new Float32Array(NC * 3); const R = 2;          // box blur, separable, +-2 cells
  for (const ax of [0, 1, 2]) {
    tmp.fill(0);
    for (let c_ = 0; c_ < nz; c_++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { const o = id(a, b, c_); for (let k = -R; k <= R; k++) { const aa = a + (ax === 0 ? k : 0), bb = b + (ax === 1 ? k : 0), cc = c_ + (ax === 2 ? k : 0); if (aa < 0 || bb < 0 || cc < 0 || aa >= nx || bb >= ny || cc >= nz) continue; const j = id(aa, bb, cc); tmp[o * 3] += B_[j * 3]; tmp[o * 3 + 1] += B_[j * 3 + 1]; tmp[o * 3 + 2] += B_[j * 3 + 2]; } tmp[o * 3] /= 2 * R + 1; tmp[o * 3 + 1] /= 2 * R + 1; tmp[o * 3 + 2] /= 2 * R + 1; }
    [B_, tmp] = [tmp, B_];
  }
  for (let o = 0; o < NC; o++) if (DM[o] > Math.hypot(B_[o * 3], B_[o * 3 + 1], B_[o * 3 + 2])) { B_[o * 3] = Dl[o * 3]; B_[o * 3 + 1] = Dl[o * 3 + 1]; B_[o * 3 + 2] = Dl[o * 3 + 2]; }
  const S = new Float32Array(n * 3), act = [];
  for (let i = 0; i < n; i++) {
    const fx = (X[i * 3] - x0) / s_, fy = (X[i * 3 + 1] - y0) / s_, fz = (X[i * 3 + 2] - z0) / s_; if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) continue;
    const a = Math.floor(fx), b = Math.floor(fy), c_ = Math.floor(fz), u = fx - a, v = fy - b, w = fz - c_; let x = 0, y = 0, z = 0;
    for (let k = 0; k < 8; k++) { const da = k & 1, db = (k >> 1) & 1, dc = k >> 2, wt = (da ? u : 1 - u) * (db ? v : 1 - v) * (dc ? w : 1 - w); if (!wt) continue; const j = id(a + da, b + db, c_ + dc); x += B_[j * 3] * wt; y += B_[j * 3 + 1] * wt; z += B_[j * 3 + 2] * wt; }
    if (x || y || z) { S[i * 3] = x; S[i * 3 + 1] = y; S[i * 3 + 2] = z; act.push(i); }
  }
  // standing push -> bind space (inverse of each point's blended linear part)
  let moved = 0, most = 0;
  for (const i of act) {
    const ux = S[i * 3], uy = S[i * 3 + 1], uz = S[i * 3 + 2], l = Math.hypot(ux, uy, uz); if (l < 1e-5) continue; moved++; most = Math.max(most, l);
    const m = E.subarray(i * 9, i * 9 + 9), c0 = m[4] * m[8] - m[7] * m[5], c1 = m[7] * m[2] - m[1] * m[8], c2_ = m[1] * m[5] - m[4] * m[2], d = 1 / (m[0] * c0 + m[3] * c1 + m[6] * c2_);
    P[i * 3] += (c0 * ux + (m[6] * m[5] - m[3] * m[8]) * uy + (m[3] * m[7] - m[6] * m[4]) * uz) * d;
    P[i * 3 + 1] += (c1 * ux + (m[0] * m[8] - m[6] * m[2]) * uy + (m[6] * m[1] - m[0] * m[7]) * uz) * d;
    P[i * 3 + 2] += (c2_ * ux + (m[3] * m[2] - m[0] * m[5]) * uy + (m[0] * m[4] - m[3] * m[1]) * uz) * d;
  }
  at.position.needsUpdate = true; geo.computeBoundingSphere();
  geo.userData.layer = { ver: at.position.version, pos: keep.pos, nor: keep.nor };
  g.cloth?.reshape?.();
  return (app.layer = { moved, raw, most: +(most * 1000).toFixed(1), contacts: T.length, over15: big.length, where, cover: sp?.cover?.map((y) => +y.toFixed(3)), ms: Math.round(performance.now() - t0) });
}
