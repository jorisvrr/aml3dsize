// The cloth proxy's arithmetic without three.js, so it can run in a Web Worker (cloth-worker.js) or, where workers are not
// available, on the page itself (cloth.js). A line-for-line port of the earlier ClothProxy: the same operations in the same
// order on the same double / float32 values, so both give bit-identical particles, offsets and spread weights
// (scripts/perf/cloth-equal.mjs and the pixel comparisons check this). See cloth.js for what each part does.
//
// Inputs that came from three.js objects arrive as plain numbers: matrices as their 16 elements (Matrix4.elements, doubles),
// vectors as x, y, z. Normalized attributes are denormalized exactly as BufferAttribute.getComponent does.

const SCALE = (a) => (a instanceof Uint8Array || a instanceof Uint8ClampedArray ? 255.0 : a instanceof Uint16Array ? 65535.0 : a instanceof Int8Array ? 127.0 : a instanceof Int16Array ? 32767.0 : a instanceof Uint32Array ? 4294967295.0 : a instanceof Int32Array ? 2147483647.0 : undefined);
export function component(arr, normalized, itemSize) {
  if (!normalized || arr instanceof Float32Array) return (i, k) => arr[i * itemSize + k];
  const s = SCALE(arr); return (i, k) => Math.max(arr[i * itemSize + k] / s, -1.0);
}
// Vector3.applyMatrix4 (with the perspective divide)
const apply4 = (e, x, y, z, out, o) => { const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]); out[o] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; out[o + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; out[o + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w; };

// ---------------------------------------------------------------------------------------------------------------- construction
// input: { pos Float32Array, si, siNorm, sw, swNorm (skin index / weight arrays, itemSize 4), idx (triangles), bind (16), h,
//          boneNames [], neckY (number | null), smooth }
export function buildProxy(I) {
  const n = I.pos.length / 3, h = I.h, bind = I.bind, P = I.pos, swc = component(I.sw, I.swNorm, 4), sic = component(I.si, I.siNorm, 4);
  const q = new Float32Array(n * 3), tmp = new Float64Array(3);
  for (let i = 0; i < n; i++) { apply4(bind, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], tmp, 0); q[i * 3] = tmp[0]; q[i * 3 + 1] = tmp[1]; q[i * 3 + 2] = tmp[2]; }
  const key = new Map(), cl = new Int32Array(n); let np = 0;
  for (let i = 0; i < n; i++) {
    const k = ((Math.floor(q[i * 3] / h) + 4096) * 8192 + Math.floor(q[i * 3 + 1] / h) + 4096) * 8192 + Math.floor(q[i * 3 + 2] / h) + 4096;
    let c = key.get(k); if (c === undefined) { c = np++; key.set(k, c); } cl[i] = c;
  }
  const rest = new Float64Array(np * 3), cnt = new Float64Array(np), wacc = Array.from({ length: np }, () => new Map());
  for (let i = 0; i < n; i++) {
    const c = cl[i]; rest[c * 3] += q[i * 3]; rest[c * 3 + 1] += q[i * 3 + 1]; rest[c * 3 + 2] += q[i * 3 + 2]; cnt[c]++;
    for (let k = 0; k < 4; k++) { const w = swc(i, k); if (w > 0) { const b = sic(i, k); wacc[c].set(b, (wacc[c].get(b) || 0) + w); } }
  }
  for (let c = 0; c < np; c++) for (let k = 0; k < 3; k++) rest[c * 3 + k] /= cnt[c];
  const bi = new Int32Array(np * 4), bw = new Float32Array(np * 4);
  for (let c = 0; c < np; c++) { const top = [...wacc[c].entries()].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, e) => a + e[1], 0) || 1; top.forEach(([b, w], k) => { bi[c * 4 + k] = b; bw[c * 4 + k] = w / s; }); }
  const idx = I.idx, adj = Array.from({ length: np }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) {
    const a = cl[idx[t]], b = cl[idx[t + 1]], c = cl[idx[t + 2]];
    if (a !== b) { adj[a].add(b); adj[b].add(a); } if (b !== c) { adj[b].add(c); adj[c].add(b); } if (a !== c) { adj[a].add(c); adj[c].add(a); }
  }
  const E = [], E2 = [];
  for (let a = 0; a < np; a++) for (const b of adj[a]) if (b > a) E.push(a, b);
  for (let a = 0; a < np; a++) { const seen = new Set(adj[a]); for (const b of adj[a]) for (const c of adj[b]) if (c > a && !seen.has(c)) { seen.add(c); E2.push(a, c); } }
  const mk = (arr) => { const e = new Int32Array(arr), L = new Float32Array(arr.length / 2); for (let k = 0; k < L.length; k++) { const a = e[k * 2] * 3, b = e[k * 2 + 1] * 3; L[k] = Math.hypot(rest[a] - rest[b], rest[a + 1] - rest[b + 1], rest[a + 2] - rest[b + 2]); } return { e, L }; };
  const stretch = mk(E), bend = mk(E2);
  const name = (c) => I.boneNames[bi[c * 4]] || "";
  let ymin = Infinity, ymax = -Infinity; for (let c = 0; c < np; c++) { ymin = Math.min(ymin, rest[c * 3 + 1]); ymax = Math.max(ymax, rest[c * 3 + 1]); }
  const neckY = I.neckY ?? ymax - 0.25;
  const region = new Array(np), alpha = new Float32Array(np), lim = new Float32Array(np), slide = new Float32Array(np);
  for (let c = 0; c < np; c++) {
    const nm = name(c), y = rest[c * 3 + 1]; let r = "torso", a = 4e-5;
    if (/ForeArm|Hand/.test(nm)) { r = nm.startsWith("Left") ? "forearm_L" : "forearm_R"; a = 1.5e-5; }
    else if (/Arm/.test(nm)) { r = nm.startsWith("Left") ? "upper_L" : "upper_R"; a = 4e-5; }
    else if (y > neckY - 0.02 && rest[c * 3 + 2] < 0.05) { r = "hood"; a = 2.5e-4; }
    if (r === "torso" && y < ymin + 0.08) { r = "hem"; a = 2.5e-4; }
    if (r === "torso" && y > neckY - 0.08) a = 6e-6;
    region[c] = r; alpha[c] = a; lim[c] = a <= 6e-6 ? 0.018 : r === "hood" ? 0.045 : 0.055; slide[c] = a <= 6e-6 ? 0.006 : r === "torso" || r === "hem" ? 0.012 : 0.03;
  }
  // adjacency as flat lists in the sets' own order (the offset smoothing walks them in that order)
  const adjStart = new Int32Array(np + 1); for (let c = 0; c < np; c++) adjStart[c + 1] = adjStart[c] + adj[c].size;
  const adjList = new Int32Array(adjStart[np]); for (let c = 0, o = 0; c < np; c++) for (const x of adj[c]) adjList[o++] = x;
  const out = { n: np, cl, cnt, rest, bi, bw, stretch, bend, region, alpha, lim, slide, adjStart, adjList };
  if (I.smooth) Object.assign(out, spread(q, rest, cl, adj, n));
  else Object.assign(out, stepped(q, rest, cl, adj, n, h));
  return out;
}

function spread(q, rest, cl, adj, n) {
  const K = 8, W = 2048, H = Math.ceil((n * K) / 2 / W), t = new Float32Array(W * H * 4), two = [];
  const A = new Float64Array(6), b = new Float64Array(3);
  const sp = new Int32Array(K + 1), sd = new Float64Array(K + 1), w = new Float64Array(K), f = new Float64Array(K);
  for (let i = 0; i < n; i++) {
    const c = cl[i], nb = (two[c] ||= [...new Set([c, ...adj[c], ...[...adj[c]].flatMap((x) => [...adj[x]])])]);
    const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2], L = nb.length;
    let cnt = 0, dmax = -Infinity;
    for (let j = 0; j < L; j++) {
      const p = nb[j], dd = (rest[p * 3] - x) ** 2 + (rest[p * 3 + 1] - y) ** 2 + (rest[p * 3 + 2] - z) ** 2;
      if (dd > dmax) dmax = dd;
      if (cnt === K + 1 && !(dd < sd[K])) continue;
      let at = cnt < K + 1 ? cnt++ : K; while (at > 0 && sd[at - 1] > dd) { if (at < K + 1) { sd[at] = sd[at - 1]; sp[at] = sp[at - 1]; } at--; }
      sd[at] = dd; sp[at] = p;
    }
    const R2 = (L > K ? sd[K] : (dmax + 1e-6) * 1.2) * 1.0001, m = Math.min(K, L);
    let s = 0; for (let k = 0; k < m; k++) { w[k] = Math.max(1e-6, 1 - sd[k] / R2) ** 2; s += w[k]; }
    let mx = 0, my = 0, mz = 0; A.fill(0);
    for (let k = 0; k < m; k++) { w[k] /= s; const p = sp[k], X = rest[p * 3] - x, Y = rest[p * 3 + 1] - y, Z = rest[p * 3 + 2] - z; mx += w[k] * X; my += w[k] * Y; mz += w[k] * Z; }
    for (let k = 0; k < m; k++) { const p = sp[k], X = rest[p * 3] - x - mx, Y = rest[p * 3 + 1] - y - my, Z = rest[p * 3 + 2] - z - mz; A[0] += w[k] * X * X; A[1] += w[k] * X * Y; A[2] += w[k] * X * Z; A[3] += w[k] * Y * Y; A[4] += w[k] * Y * Z; A[5] += w[k] * Z * Z; }
    const e = 4e-5; A[0] += e; A[3] += e; A[5] += e;
    const c0 = A[3] * A[5] - A[4] * A[4], c1 = A[2] * A[4] - A[1] * A[5], c2 = A[1] * A[4] - A[2] * A[3], det = A[0] * c0 + A[1] * c1 + A[2] * c2;
    b[0] = -(c0 * mx + c1 * my + c2 * mz) / det; b[1] = -(c1 * mx + (A[0] * A[5] - A[2] * A[2]) * my + (A[1] * A[2] - A[0] * A[4]) * mz) / det; b[2] = -(c2 * mx + (A[1] * A[2] - A[0] * A[4]) * my + (A[0] * A[3] - A[1] * A[1]) * mz) / det;
    let sw = 0; for (let k = 0; k < m; k++) { const p = sp[k]; f[k] = w[k] * Math.min(1.6, Math.max(0.4, 1 + b[0] * (rest[p * 3] - x - mx) + b[1] * (rest[p * 3 + 1] - y - my) + b[2] * (rest[p * 3 + 2] - z - mz))); sw += f[k]; }
    for (let k = 0; k < K; k++) { const o = (i * K + k) * 2; if (k < m) { t[o] = sp[k]; t[o + 1] = f[k] / sw; } else { t[o] = c; t[o + 1] = 0; } }
  }
  return { map: t, mapW: W, mapH: H };
}

// ?pull=before only: each vertex follows up to 4 nearby particles (aPIdx / aPW)
function stepped(q, rest, cl, adj, n, h) {
  const pi = new Float32Array(n * 4), pw = new Float32Array(n * 4), cand = [];
  for (let i = 0; i < n; i++) {
    const c = cl[i]; cand.length = 0; cand.push(c, ...adj[c]);
    const ds = cand.map((p) => { const dx = q[i * 3] - rest[p * 3], dy = q[i * 3 + 1] - rest[p * 3 + 1], dz = q[i * 3 + 2] - rest[p * 3 + 2]; return [p, Math.sqrt(dx * dx + dy * dy + dz * dz)]; }).sort((a, b) => a[1] - b[1]);
    const far = 2.2 * h; ds.length = Math.min(4, ds.length);
    let s = 0; const ws = ds.map(([, d]) => { const w = Math.max(1e-4, 1 - d / far) ** 2; s += w; return w; });
    for (let k = 0; k < 4; k++) { pi[i * 4 + k] = ds[k] ? ds[k][0] : c; pw[i * 4 + k] = ds[k] ? ws[k] / s : 0; }
  }
  return { pi, pw };
}

// ---------------------------------------------------------------------------------------------------------------- simulation
// init: the construction result plus { iters, substeps, smooth, garment: { pos, si, siNorm, sw, swNorm, bind, bindInv } }
export class ClothSim {
  constructor(B, init) {
    Object.assign(this, { n: B.n, cl: B.cl, cnt: B.cnt, rest: B.rest, bi: B.bi, bw: B.bw, stretch: B.stretch, bend: B.bend, alpha: B.alpha, lim: B.lim, slide: B.slide, adjStart: B.adjStart, adjList: B.adjList });
    this.iters = init.iters; this.substeps = init.substeps; this.smooth = init.smooth; this.G = init.garment;
    const np = this.n; this.x = new Float64Array(np * 3); this.p = new Float64Array(np * 3); this.v = new Float64Array(np * 3); this.a = new Float64Array(np * 3);
    this.off = new Float32Array(Math.ceil(np / 64) * 64 * 4); this.grabs = []; this.started = false; this.stats = { maxOffset: 0, simMs: 0 }; this.body = null; this.roomDirty = false;
    this.eff = new Float64Array(3);
  }

  // the garment got another shape (size, body, trousers under it): rest shape and skin weights again from the vertices
  // g: the vertex arrays that changed { pos, si, siNorm, sw, swNorm } (or null)
  reshape(g) {
    const G = this.G; if (g) Object.assign(G, g); const P = G.pos, r = this.rest, tmp = new Float64Array(3); r.fill(0);
    for (let i = 0, n = P.length / 3; i < n; i++) { const c = this.cl[i] * 3; apply4(G.bind, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], tmp, 0); r[c] += tmp[0]; r[c + 1] += tmp[1]; r[c + 2] += tmp[2]; }
    for (let c = 0; c < this.n; c++) for (let k = 0; k < 3; k++) r[c * 3 + k] /= this.cnt[c];
    const sic = component(G.si, G.siNorm, 4), swc = component(G.sw, G.swNorm, 4), acc = Array.from({ length: this.n }, () => new Map());
    for (let i = 0, n = P.length / 3; i < n; i++) { const m = acc[this.cl[i]]; for (let k = 0; k < 4; k++) { const w = swc(i, k); if (w > 0) { const b = sic(i, k); m.set(b, (m.get(b) || 0) + w); } } }
    this.bi.fill(0); this.bw.fill(0); for (let c = 0; c < this.n; c++) { const top = [...acc[c].entries()].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, e) => a + e[1], 0) || 1; top.forEach(([b, w], k) => { this.bi[c * 4 + k] = b; this.bw[c * 4 + k] = w / s; }); }
    this.grabs.length = 0; this.v.fill(0); this.started = false; this.roomDirty = true;
  }

  // body: { parts: [{ start, end }], m, p0, n0, bi, bw }
  useBody(b) { const m = b.m; this.roomDirty = true; this.body = { parts: b.parts, m, p0: b.p0, n0: b.n0, bi: b.bi, bw: b.bw, p: new Float32Array(m * 3), n: new Float32Array(m * 3), grid: new Map(), near: new Int32Array(this.n) }; }

  // grab: { id, members: [[c, w]...], start: [x, y, z] }
  grab(g) { this.grabs.push({ id: g.id, members: g.members, start: g.start, target: g.start.slice(), active: true, strength: 0, eff: null }); }

  computeAnchors(M) {
    const r = this.rest, a = this.a;
    for (let c = 0; c < this.n; c++) {
      let x = 0, y = 0, z = 0; const px = r[c * 3], py = r[c * 3 + 1], pz = r[c * 3 + 2];
      for (let k = 0; k < 4; k++) { const w = this.bw[c * 4 + k]; if (!w) continue; const o = this.bi[c * 4 + k] * 16; x += w * (M[o] * px + M[o + 4] * py + M[o + 8] * pz + M[o + 12]); y += w * (M[o + 1] * px + M[o + 5] * py + M[o + 9] * pz + M[o + 13]); z += w * (M[o + 2] * px + M[o + 6] * py + M[o + 10] * pz + M[o + 14]); }
      a[c * 3] = x; a[c * 3 + 1] = y; a[c * 3 + 2] = z;
    }
  }

  // frame: { dt, M (garment bones: bone.matrixWorld x boneInverse, 16 each), bodyM: [per part, same], caps (8 per capsule: a, b, r, cloth),
  //          grabs: [[id, active, tx, ty, tz]], mw (mesh.matrixWorld) }
  update(F, now = () => performance.now()) {
    // pull targets and releases first (on the page they were set at once, whether or not this frame steps)
    if (F.garment) Object.assign(this.G, F.garment);   // the garment's vertices changed since (read by the room measurement, as on the page)
    for (const [id, active, tx, ty, tz] of F.grabs || []) { const g = this.grabs.find((x) => x.id === id); if (!g) continue; if (!active) g.active = false; else { g.target[0] = tx; g.target[1] = ty; g.target[2] = tz; } }
    const dt = F.dt; if (!(dt > 1e-4)) return false;
    const t0 = now();
    this.computeAnchors(F.M);
    const busy = this.grabs.length > 0 || (this.stats.maxOffset || 0) > 4e-4; this.bodyOn = !!this.body && (busy || this.roomDirty);
    if (this.bodyOn) { this.skinBody(F.bodyM); if (this.roomDirty) this.measureRoom(F.M, F.mw); }
    const n = this.n, x = this.x, p = this.p, v = this.v, a = this.a;
    if (!this.started) { x.set(a); p.set(a); this.started = true; }
    const S = this.substeps, h = dt / S, maxPull = 0.06;
    const damp = Math.exp(-6.0 * h);
    for (const gr of this.grabs) {
      gr.strength += ((gr.active ? 1 : 0) - gr.strength) * (1 - Math.exp(-(gr.active ? 14 : 8) * dt));
      let vx = gr.target[0] - gr.start[0], vy = gr.target[1] - gr.start[1], vz = gr.target[2] - gr.start[2];      // Vector3.subVectors
      const L = Math.sqrt(vx * vx + vy * vy + vz * vz);                                                          // .length()
      if (L > 1e-6) { const s = (maxPull * Math.tanh(L / maxPull)) / L; vx *= s; vy *= s; vz *= s; } else { vx = 0; vy = 0; vz = 0; }   // .multiplyScalar / .set
      if (!gr.eff) gr.eff = [0, 0, 0]; const al = 1 - Math.exp(-14 * dt);
      gr.eff[0] += (vx - gr.eff[0]) * al; gr.eff[1] += (vy - gr.eff[1]) * al; gr.eff[2] += (vz - gr.eff[2]) * al;                     // .lerp
    }
    this.grabs = this.grabs.filter((gr) => gr.active || gr.strength > 0.01);
    for (const set of [this.stretch, this.bend]) {
      if (!set.La) set.La = new Float32Array(set.L.length);
      const e = set.e; for (let k = 0; k < set.L.length; k++) { const i = e[k * 2] * 3, j = e[k * 2 + 1] * 3; set.La[k] = Math.hypot(a[i] - a[j], a[i + 1] - a[j + 1], a[i + 2] - a[j + 2]); }
    }
    for (let s = 0; s < S; s++) {
      for (let i = 0; i < n * 3; i++) p[i] = x[i] + v[i] * h;
      for (let it = 0; it < this.iters; it++) {
        this.solveDistances(this.stretch, 2e-7, h);
        this.solveDistances(this.bend, 4e-5, h);
        const ih2 = 1 / (h * h);
        for (let c = 0; c < n; c++) { const k = 1 / (1 + this.alpha[c] * ih2); for (let j = 0; j < 3; j++) p[c * 3 + j] += (a[c * 3 + j] - p[c * 3 + j]) * k * 0.5; }
        for (const gr of this.grabs) {
          for (const [c, w] of gr.members) {
            const f = w * gr.strength * 0.85;
            const tx = x[c * 3] * 0 + a[c * 3] + gr.eff[0], ty = a[c * 3 + 1] + gr.eff[1], tz = a[c * 3 + 2] + gr.eff[2];
            p[c * 3] += (tx - p[c * 3]) * f; p[c * 3 + 1] += (ty - p[c * 3 + 1]) * f; p[c * 3 + 2] += (tz - p[c * 3 + 2]) * f;
          }
        }
        this.collide(F.caps);
        if (this.bodyOn) { if (it === 0) this.findBody(p); this.collideBody(); }
      }
      this.limit(); if (this.bodyOn) this.collideBody();
      for (let i = 0; i < n * 3; i++) { v[i] = ((p[i] - x[i]) / h) * damp; x[i] = p[i]; }
    }
    let mo = 0; const o = this.off;
    for (let c = 0; c < n; c++) { const dx = x[c * 3] - a[c * 3], dy = x[c * 3 + 1] - a[c * 3 + 1], dz = x[c * 3 + 2] - a[c * 3 + 2]; o[c * 4] = dx; o[c * 4 + 1] = dy; o[c * 4 + 2] = dz; mo = Math.max(mo, dx * dx + dy * dy + dz * dz); }
    if (this.smooth && mo > 1e-6) {
      const t = (this.tmp ||= new Float32Array(o.length)), S0 = this.adjStart, AL = this.adjList;
      for (let pass = 0; pass < 2; pass++) { t.set(o); for (let c = 0; c < n; c++) { const b0 = S0[c], b1 = S0[c + 1]; if (b1 === b0) continue; let X = 0, Y = 0, Z = 0; for (let q = b0; q < b1; q++) { const j = AL[q]; X += t[j * 4]; Y += t[j * 4 + 1]; Z += t[j * 4 + 2]; } const k = 0.5 / (b1 - b0); o[c * 4] = t[c * 4] * 0.5 + X * k; o[c * 4 + 1] = t[c * 4 + 1] * 0.5 + Y * k; o[c * 4 + 2] = t[c * 4 + 2] * 0.5 + Z * k; } }
    }
    this.stats.maxOffset = Math.sqrt(mo); this.stats.simMs = now() - t0;
    return true;
  }

  solveDistances({ e, La: L }, alpha, h) {
    const p = this.p, at = alpha / (h * h);
    for (let k = 0; k < L.length; k++) {
      const i = e[k * 2] * 3, j = e[k * 2 + 1] * 3, dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], dz = p[i + 2] - p[j + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) continue;
      const C = d - L[k], s = (C / (2 + at)) * (C < 0 ? 0.3 : 1) / d;
      p[i] -= dx * s; p[i + 1] -= dy * s; p[i + 2] -= dz * s; p[j] += dx * s; p[j + 1] += dy * s; p[j + 2] += dz * s;
    }
  }

  measureRoom(M, we) {
    const B = this.body; if (!B) return; const G = this.G, P = G.pos, sic = component(G.si, G.siNorm, 4), swc = component(G.sw, G.swNorm, 4), be = G.bind, ie = G.bindInv, cell = 0.03, room = new Float32Array(this.n).fill(1);
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (const k of B.grid.keys()) { const gx = Math.floor(k / 1048576), gy = Math.floor(k / 1024) % 1024, gz = k % 1024; x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); y0 = Math.min(y0, gy); y1 = Math.max(y1, gy); z0 = Math.min(z0, gz); z1 = Math.max(z1, gz); }
    const NX = x1 - x0 + 1, NY = y1 - y0 + 1, NZ = z1 - z0 + 1, T = new Array(Math.max(0, NX * NY * NZ));
    for (const [k, arr] of B.grid) T[((Math.floor(k / 1048576) - x0) * NY + (Math.floor(k / 1024) % 1024 - y0)) * NZ + (k % 1024 - z0)] = arr;
    const cellAt = (gx, gy, gz) => (gx < x0 || gx > x1 || gy < y0 || gy > y1 || gz < z0 || gz > z1 ? undefined : T[((gx - x0) * NY + (gy - y0)) * NZ + (gz - z0)]);
    for (let i = 0, nv = P.length / 3; i < nv; i += 1) {
      const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
      const bx = be[0] * px + be[4] * py + be[8] * pz + be[12] * 1, by = be[1] * px + be[5] * py + be[9] * pz + be[13] * 1, bz = be[2] * px + be[6] * py + be[10] * pz + be[14] * 1, bw = be[3] * px + be[7] * py + be[11] * pz + be[15] * 1;
      let tx = 0, ty = 0, tz = 0;
      for (let k = 0; k < 4; k++) { const w = swc(i, k); if (w !== 0) { const o = sic(i, k) * 16; tx += (M[o] * bx + M[o + 4] * by + M[o + 8] * bz + M[o + 12] * bw) * w; ty += (M[o + 1] * bx + M[o + 5] * by + M[o + 9] * bz + M[o + 13] * bw) * w; tz += (M[o + 2] * bx + M[o + 6] * by + M[o + 10] * bz + M[o + 14] * bw) * w; } }
      let d = 1 / (ie[3] * tx + ie[7] * ty + ie[11] * tz + ie[15]); const ux = (ie[0] * tx + ie[4] * ty + ie[8] * tz + ie[12]) * d, uy = (ie[1] * tx + ie[5] * ty + ie[9] * tz + ie[13]) * d, uz = (ie[2] * tx + ie[6] * ty + ie[10] * tz + ie[14]) * d;
      d = 1 / (we[3] * ux + we[7] * uy + we[11] * uz + we[15]); const vx = (we[0] * ux + we[4] * uy + we[8] * uz + we[12]) * d, vy = (we[1] * ux + we[5] * uy + we[9] * uz + we[13]) * d, vz = (we[2] * ux + we[6] * uy + we[10] * uz + we[14]) * d;
      const cx = Math.floor(vx / cell), cy = Math.floor(vy / cell), cz = Math.floor(vz / cell); let best = -1, bd = 0.04 * 0.04;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const arr = cellAt(cx + dx + 512, cy + dy + 512, cz + dz + 512); if (arr) for (const j of arr) { const dd = (B.p[j * 3] - vx) ** 2 + (B.p[j * 3 + 1] - vy) ** 2 + (B.p[j * 3 + 2] - vz) ** 2; if (dd < bd) { bd = dd; best = j; } } }
      if (best < 0) continue; const hh = (vx - B.p[best * 3]) * B.n[best * 3] + (vy - B.p[best * 3 + 1]) * B.n[best * 3 + 1] + (vz - B.p[best * 3 + 2]) * B.n[best * 3 + 2], c = this.cl[i]; room[c] = Math.min(room[c], Math.max(0, hh));
    }
    for (let c = 0; c < this.n; c++) this.slide[c] = this.alpha[c] <= 6e-6 ? 0.006 : Math.min(0.03, 0.008 + 0.4 * room[c]);
    this.roomDirty = false; this.stats.room = room;
  }

  skinBody(bodyM) {
    const B = this.body; if (!B) return; const g = B.grid, cell = 0.03; g.clear();
    B.parts.forEach((part, pi) => {
      const M = bodyM[pi];
      for (let i = part.start; i < part.end; i++) {
        let x = 0, y = 0, z = 0, a = 0, c = 0, d = 0; const px = B.p0[i * 3], py = B.p0[i * 3 + 1], pz = B.p0[i * 3 + 2], qx = B.n0[i * 3], qy = B.n0[i * 3 + 1], qz = B.n0[i * 3 + 2];
        for (let k = 0; k < 4; k++) { const w = B.bw[i * 4 + k]; if (!w) continue; const o = B.bi[i * 4 + k] * 16; x += w * (M[o] * px + M[o + 4] * py + M[o + 8] * pz + M[o + 12]); y += w * (M[o + 1] * px + M[o + 5] * py + M[o + 9] * pz + M[o + 13]); z += w * (M[o + 2] * px + M[o + 6] * py + M[o + 10] * pz + M[o + 14]); a += w * (M[o] * qx + M[o + 4] * qy + M[o + 8] * qz); c += w * (M[o + 1] * qx + M[o + 5] * qy + M[o + 9] * qz); d += w * (M[o + 2] * qx + M[o + 6] * qy + M[o + 10] * qz); }
        const l = Math.hypot(a, c, d) || 1; B.p[i * 3] = x; B.p[i * 3 + 1] = y; B.p[i * 3 + 2] = z; B.n[i * 3] = a / l; B.n[i * 3 + 1] = c / l; B.n[i * 3 + 2] = d / l;
        const key = (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512; const arr = g.get(key); if (arr) arr.push(i); else g.set(key, [i]);
      }
    });
  }

  findBody(x) {
    const B = this.body, cell = 0.03, a = this.a; if (!B) return; (B.clear ||= new Float32Array(this.n));
    for (let c = 0; c < this.n; c++) {
      const px = x[c * 3], py = x[c * 3 + 1], pz = x[c * 3 + 2], cx = Math.floor(px / cell), cy = Math.floor(py / cell), cz = Math.floor(pz / cell); let best = -1, bd = 0.045 * 0.045;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const arr = B.grid.get((cx + dx + 512) * 1048576 + (cy + dy + 512) * 1024 + cz + dz + 512); if (arr) for (const i of arr) { const d = (B.p[i * 3] - px) ** 2 + (B.p[i * 3 + 1] - py) ** 2 + (B.p[i * 3 + 2] - pz) ** 2; if (d < bd) { bd = d; best = i; } } }
      B.near[c] = best; if (best < 0) continue;
      const ra = (a[c * 3] - B.p[best * 3]) * B.n[best * 3] + (a[c * 3 + 1] - B.p[best * 3 + 1]) * B.n[best * 3 + 1] + (a[c * 3 + 2] - B.p[best * 3 + 2]) * B.n[best * 3 + 2];
      B.clear[c] = ra - 0.001;
    }
  }

  collideBody() {
    const B = this.body, p = this.p; if (!B) return;
    for (let c = 0; c < this.n; c++) {
      const i = B.near[c]; if (i < 0) continue;
      const nx = B.n[i * 3], ny = B.n[i * 3 + 1], nz = B.n[i * 3 + 2], d = (p[c * 3] - B.p[i * 3]) * nx + (p[c * 3 + 1] - B.p[i * 3 + 1]) * ny + (p[c * 3 + 2] - B.p[i * 3 + 2]) * nz, need = B.clear[c] - d;
      if (need > 0 && d > -0.06) { p[c * 3] += nx * need; p[c * 3 + 1] += ny * need; p[c * 3 + 2] += nz * need; }
      const a = this.a, ux = p[c * 3] - a[c * 3], uy = p[c * 3 + 1] - a[c * 3 + 1], uz = p[c * 3 + 2] - a[c * 3 + 2], un = ux * nx + uy * ny + uz * nz, tx = ux - un * nx, ty = uy - un * ny, tz = uz - un * nz, tl = Math.sqrt(tx * tx + ty * ty + tz * tz), S = this.slide[c];
      if (tl > S) { const k = S / tl - 1; p[c * 3] += tx * k; p[c * 3 + 1] += ty * k; p[c * 3 + 2] += tz * k; }
    }
  }

  limit() {
    const p = this.p, a = this.a, L = this.lim;
    for (let c = 0; c < this.n; c++) { const dx = p[c * 3] - a[c * 3], dy = p[c * 3 + 1] - a[c * 3 + 1], dz = p[c * 3 + 2] - a[c * 3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > L[c]) { const k = L[c] / d; p[c * 3] = a[c * 3] + dx * k; p[c * 3 + 1] = a[c * 3 + 1] + dy * k; p[c * 3 + 2] = a[c * 3 + 2] + dz * k; } }
  }

  collide(caps) {
    const p = this.p, an = this.a;
    for (let q = 0; q < caps.length; q += 8) {
      if (!caps[q + 7]) continue;
      const Ax = caps[q], Ay = caps[q + 1], Az = caps[q + 2], Bx = caps[q + 3], By = caps[q + 4], Bz = caps[q + 5], r = caps[q + 6] + 0.004;
      const abx = Bx - Ax, aby = By - Ay, abz = Bz - Az, ab2 = abx * abx + aby * aby + abz * abz || 1e-9;
      for (let c = 0; c < this.n; c++) {
        const px = p[c * 3] - Ax, py = p[c * 3 + 1] - Ay, pz = p[c * 3 + 2] - Az;
        let t = (px * abx + py * aby + pz * abz) / ab2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = px - abx * t, dy = py - aby * t, dz = pz - abz * t, d2 = dx * dx + dy * dy + dz * dz;
        const qx = an[c * 3] - Ax, qy = an[c * 3 + 1] - Ay, qz = an[c * 3 + 2] - Az;
        let ta = (qx * abx + qy * aby + qz * abz) / ab2; ta = ta < 0 ? 0 : ta > 1 ? 1 : ta;
        const ex = qx - abx * ta, ey = qy - aby * ta, ez = qz - abz * ta, ra = Math.sqrt(ex * ex + ey * ey + ez * ez) - 0.002, rr = Math.min(ra, r + 0.05);
        if (rr > 0 && d2 < rr * rr && d2 > 1e-12) { const d = Math.sqrt(d2), k = (rr - d) / d; p[c * 3] += dx * k; p[c * 3 + 1] += dy * k; p[c * 3 + 2] += dz * k; }
      }
    }
  }
}
