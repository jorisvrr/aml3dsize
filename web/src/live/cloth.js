// Cloth proxy for the hoodie (gate 6): ~2k particles clustered from the full-resolution garment at load time,
// simulated with XPBD in world space, driving the render mesh through per-vertex offsets in the vertex shader.
//
//   particles   3 cm clusters of the bind shape (inner/outer layer and unwelded seams fall into the same clusters,
//               so they always move together); skin weights = the members' weights (top 4)
//   anchor      every particle is attached to its skinned position (soft XPBD attachment: stiff at the neckline and
//               cuffs, looser at the hem and the hood -> secondary motion; recovery after a pull)
//   structure   distance constraints between neighbouring clusters (stretch) + 2-ring constraints (bending)
//   body        capsules on the bones (torso, neck, head, arms); gravity; velocity damping
//   pulling     a grab moves the particles around the hit point towards the pointer with a smooth falloff and a
//               rubber-band limit (the fabric resists more the further it is pulled)
import * as THREE from "three";

const _v = new THREE.Vector3();
const SMOOTH = new URLSearchParams(location.search).get("pull") !== "before";   // a pull spreads smoothly (same reach); ?pull=before: the stepped version

export class ClothProxy {
  constructor(mesh, capsules, opts = {}) {
    this.mesh = mesh;
    this.capsules = capsules;
    this.h = opts.cell ?? 0.03;
    this.iters = opts.iterations ?? 4;
    this.substeps = opts.substeps ?? 2;
    this.build();
    this.grabs = [];
    this.stats = { maxOffset: 0, simMs: 0 };
  }

  build() {
    const g = this.mesh.geometry;
    const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const n = pos.count, h = this.h;
    const bind = this.mesh.bindMatrix;
    const q = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(bind);
      q[i * 3] = _v.x; q[i * 3 + 1] = _v.y; q[i * 3 + 2] = _v.z;
    }
    // clusters on a grid
    const key = new Map();
    const cl = new Int32Array(n);
    let np = 0;
    for (let i = 0; i < n; i++) {
      const k = `${Math.floor(q[i * 3] / h)},${Math.floor(q[i * 3 + 1] / h)},${Math.floor(q[i * 3 + 2] / h)}`;
      let c = key.get(k);
      if (c === undefined) { c = np++; key.set(k, c); }
      cl[i] = c;
    }
    this.n = np;
    const rest = new Float64Array(np * 3), cnt = new Float64Array(np);
    const wacc = Array.from({ length: np }, () => new Map());
    for (let i = 0; i < n; i++) {
      const c = cl[i];
      rest[c * 3] += q[i * 3]; rest[c * 3 + 1] += q[i * 3 + 1]; rest[c * 3 + 2] += q[i * 3 + 2]; cnt[c]++;
      for (let k = 0; k < 4; k++) {
        const w = sw.getComponent(i, k);
        if (w > 0) { const b = si.getComponent(i, k); wacc[c].set(b, (wacc[c].get(b) || 0) + w); }
      }
    }
    for (let c = 0; c < np; c++) for (let k = 0; k < 3; k++) rest[c * 3 + k] /= cnt[c];
    this.rest = rest; this.cl = cl; this.cnt = cnt;
    this.bi = new Int32Array(np * 4);
    this.bw = new Float32Array(np * 4);
    for (let c = 0; c < np; c++) {
      const top = [...wacc[c].entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const s = top.reduce((a, e) => a + e[1], 0) || 1;
      top.forEach(([b, w], k) => { this.bi[c * 4 + k] = b; this.bw[c * 4 + k] = w / s; });
    }
    // adjacency from triangles
    const idx = g.index.array;
    const adj = Array.from({ length: np }, () => new Set());
    for (let t = 0; t < idx.length; t += 3) {
      const a = cl[idx[t]], b = cl[idx[t + 1]], c = cl[idx[t + 2]];
      if (a !== b) { adj[a].add(b); adj[b].add(a); }
      if (b !== c) { adj[b].add(c); adj[c].add(b); }
      if (a !== c) { adj[a].add(c); adj[c].add(a); }
    }
    const E = [], E2 = [];
    for (let a = 0; a < np; a++) for (const b of adj[a]) if (b > a) E.push(a, b);
    for (let a = 0; a < np; a++) {
      const seen = new Set(adj[a]);
      for (const b of adj[a]) for (const c of adj[b]) if (c > a && !seen.has(c)) { seen.add(c); E2.push(a, c); }
    }
    const mk = (arr) => {
      const e = new Int32Array(arr), L = new Float32Array(arr.length / 2);
      for (let k = 0; k < L.length; k++) {
        const a = e[k * 2] * 3, b = e[k * 2 + 1] * 3;
        L[k] = Math.hypot(rest[a] - rest[b], rest[a + 1] - rest[b + 1], rest[a + 2] - rest[b + 2]);
      }
      return { e, L };
    };
    this.stretch = mk(E);
    this.bend = mk(E2);
    this.adj = adj;
    // regions + attachment compliance (bone names via the skeleton)
    const bones = this.mesh.skeleton.bones;
    const name = (c) => bones[this.bi[c * 4]]?.name || "";
    let ymin = Infinity, ymax = -Infinity;
    for (let c = 0; c < np; c++) { ymin = Math.min(ymin, rest[c * 3 + 1]); ymax = Math.max(ymax, rest[c * 3 + 1]); }
    const neckBone = bones.find((b) => b.name === "Neck");
    const neckY = neckBone ? new THREE.Matrix4().copy(this.mesh.skeleton.boneInverses[bones.indexOf(neckBone)]).invert().elements[13] : ymax - 0.25;
    this.region = new Array(np);
    this.alpha = new Float32Array(np);
    for (let c = 0; c < np; c++) {
      const nm = name(c), y = rest[c * 3 + 1];
      let r = "torso", a = 4e-5;
      if (/ForeArm|Hand/.test(nm)) { r = nm.startsWith("Left") ? "forearm_L" : "forearm_R"; a = 1.5e-5; }
      else if (/Arm/.test(nm)) { r = nm.startsWith("Left") ? "upper_L" : "upper_R"; a = 4e-5; }
      else if (y > neckY - 0.02 && rest[c * 3 + 2] < 0.05) { r = "hood"; a = 2.5e-4; }
      if (r === "torso" && y < ymin + 0.08) { r = "hem"; a = 2.5e-4; }
      if (r === "torso" && y > neckY - 0.08) a = 6e-6; // neckline / shoulders: hold the garment up
      this.region[c] = r;
      this.alpha[c] = a;
      (this.lim ||= new Float32Array(np))[c] = a <= 6e-6 ? 0.018 : r === "hood" ? 0.045 : 0.055;
      // sliding along the body: where the garment rests on the skin it can hardly slide (the skin is uneven under it), loose parts more
      (this.slide ||= new Float32Array(np))[c] = a <= 6e-6 ? 0.006 : r === "torso" || r === "hem" ? 0.012 : 0.03;
    }
    // render mapping: each vertex follows up to 4 nearby particles (own cluster + neighbours), smooth falloff
    const pi = new Float32Array(n * 4), pw = new Float32Array(n * 4);
    const cand = [];
    for (let i = 0; i < n; i++) {
      const c = cl[i];
      cand.length = 0;
      cand.push(c, ...adj[c]);
      if (SMOOTH) { const two = (this.ring2 ||= [])[c] ||= [...new Set([c, ...adj[c], ...[...adj[c]].flatMap((x) => [...adj[x]])])]; cand.length = 0; cand.push(...two); }
      const ds = cand.map((p) => {
        const dx = q[i * 3] - rest[p * 3], dy = q[i * 3 + 1] - rest[p * 3 + 1], dz = q[i * 3 + 2] - rest[p * 3 + 2];
        return [p, Math.sqrt(dx * dx + dy * dy + dz * dz)];
      }).sort((a, b) => a[1] - b[1]);
      const far = SMOOTH ? Math.max(ds[4]?.[1] ?? 2.2 * h, 1e-4) * 1.0001 : 2.2 * h; ds.length = Math.min(4, ds.length);   // influence ends exactly where the next point takes over: no steps
      let s = 0;
      const ws = ds.map(([, d]) => { const w = Math.max(1e-4, 1 - d / far) ** 2; s += w; return w; });
      for (let k = 0; k < 4; k++) {
        pi[i * 4 + k] = ds[k] ? ds[k][0] : c;
        pw[i * 4 + k] = ds[k] ? ws[k] / s : 0;
      }
    }
    if (SMOOTH) this.spread(q, rest, cl, adj, n);
    g.setAttribute("aPIdx", new THREE.BufferAttribute(pi, 4));
    g.setAttribute("aPW", new THREE.BufferAttribute(pw, 4));
    // state
    this.x = new Float64Array(np * 3);
    this.p = new Float64Array(np * 3);
    this.v = new Float64Array(np * 3);
    this.a = new Float64Array(np * 3);
    this.lambdaFree = true;
    // offsets texture (world-space offset per particle, converted to mesh space in the shader)
    this.texW = 64;
    const th = Math.ceil(np / this.texW);
    this.offData = new Float32Array(this.texW * th * 4);
    this.offTex = new THREE.DataTexture(this.offData, this.texW, th, THREE.RGBAFormat, THREE.FloatType);
    this.offTex.needsUpdate = true;
    this.uniforms = { uDisp: { value: this.offTex }, uDispW: { value: this.texW }, uPMap: { value: this.mapTex || null }, uToLocal: { value: new THREE.Matrix3() } };
    this.started = false;
  }

  // smooth spread: every vertex follows 8 points, with weights that carry a tilted pull over exactly (no ripples); kept in a texture
  spread(q, rest, cl, adj, n) {
    const K = 8, W = 2048, H = Math.ceil((n * K) / 2 / W), t = new Float32Array(W * H * 4), two = [];
    const A = new Float64Array(6), b = new Float64Array(3);
    for (let i = 0; i < n; i++) {
      const c = cl[i], nb = (two[c] ||= [...new Set([c, ...adj[c], ...[...adj[c]].flatMap((x) => [...adj[x]])])]);
      const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2], d = nb.map((p) => [p, (rest[p * 3] - x) ** 2 + (rest[p * 3 + 1] - y) ** 2 + (rest[p * 3 + 2] - z) ** 2]).sort((u, v) => u[1] - v[1]);
      const R2 = (d[K]?.[1] ?? (d[d.length - 1][1] + 1e-6) * 1.2) * 1.0001, m = Math.min(K, d.length), w = [];
      let s = 0; for (let k = 0; k < m; k++) { w[k] = Math.max(1e-6, 1 - d[k][1] / R2) ** 2; s += w[k]; }
      let mx = 0, my = 0, mz = 0; A.fill(0);
      for (let k = 0; k < m; k++) { w[k] /= s; const p = d[k][0], X = rest[p * 3] - x, Y = rest[p * 3 + 1] - y, Z = rest[p * 3 + 2] - z; mx += w[k] * X; my += w[k] * Y; mz += w[k] * Z; }
      for (let k = 0; k < m; k++) { const p = d[k][0], X = rest[p * 3] - x - mx, Y = rest[p * 3 + 1] - y - my, Z = rest[p * 3 + 2] - z - mz; A[0] += w[k] * X * X; A[1] += w[k] * X * Y; A[2] += w[k] * X * Z; A[3] += w[k] * Y * Y; A[4] += w[k] * Y * Z; A[5] += w[k] * Z * Z; }
      const e = 4e-5; A[0] += e; A[3] += e; A[5] += e;
      const c0 = A[3] * A[5] - A[4] * A[4], c1 = A[2] * A[4] - A[1] * A[5], c2 = A[1] * A[4] - A[2] * A[3], det = A[0] * c0 + A[1] * c1 + A[2] * c2;
      b[0] = -(c0 * mx + c1 * my + c2 * mz) / det; b[1] = -(c1 * mx + (A[0] * A[5] - A[2] * A[2]) * my + (A[1] * A[2] - A[0] * A[4]) * mz) / det; b[2] = -(c2 * mx + (A[1] * A[2] - A[0] * A[4]) * my + (A[0] * A[3] - A[1] * A[1]) * mz) / det;
      // the tilt term may correct a weight but never turn it round or blow it up: no point is carried past its neighbours (into the body)
      let sw = 0; const f = []; for (let k = 0; k < m; k++) { const p = d[k][0]; f[k] = w[k] * Math.min(1.6, Math.max(0.4, 1 + b[0] * (rest[p * 3] - x - mx) + b[1] * (rest[p * 3 + 1] - y - my) + b[2] * (rest[p * 3 + 2] - z - mz))); sw += f[k]; }
      for (let k = 0; k < K; k++) { const o = (i * K + k) * 2; if (k < m) { t[o] = d[k][0]; t[o + 1] = f[k] / sw; } else { t[o] = c; t[o + 1] = 0; } }
    }
    this.mapTex = new THREE.DataTexture(t, W, H, THREE.RGBAFormat, THREE.FloatType); this.mapTex.needsUpdate = true;
  }

  // the garment got another shape (other size or body): the cloth points move with it, whatever was pulled is let go
  reshape() {
    const pos = this.mesh.geometry.attributes.position, r = this.rest; r.fill(0);
    for (let i = 0; i < pos.count; i++) { const c = this.cl[i] * 3; _v.fromBufferAttribute(pos, i).applyMatrix4(this.mesh.bindMatrix); r[c] += _v.x; r[c + 1] += _v.y; r[c + 2] += _v.z; }
    for (let c = 0; c < this.n; c++) for (let k = 0; k < 3; k++) r[c * 3 + k] /= this.cnt[c];
    const si = this.mesh.geometry.attributes.skinIndex, sw = this.mesh.geometry.attributes.skinWeight, acc = Array.from({ length: this.n }, () => new Map());
    for (let i = 0; i < pos.count; i++) { const m = acc[this.cl[i]]; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > 0) { const b = si.getComponent(i, k); m.set(b, (m.get(b) || 0) + w); } } }
    this.bi.fill(0); this.bw.fill(0); for (let c = 0; c < this.n; c++) { const top = [...acc[c].entries()].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, e) => a + e[1], 0) || 1; top.forEach(([b, w], k) => { this.bi[c * 4 + k] = b; this.bw[c * 4 + k] = w / s; }); }
    this.grabs.length = 0; this.v.fill(0); this.started = false; this.roomDirty = true;
  }

  // skinned anchor positions (world): sum_k w_k * B_k * rest, B_k = bone.matrixWorld * boneInverse
  computeAnchors() {
    const sk = this.mesh.skeleton, B = sk.bones, inv = sk.boneInverses;
    if (!this._M) this._M = B.map(() => new THREE.Matrix4());
    for (let b = 0; b < B.length; b++) this._M[b].multiplyMatrices(B[b].matrixWorld, inv[b]);
    const r = this.rest, a = this.a;
    for (let c = 0; c < this.n; c++) {
      let x = 0, y = 0, z = 0;
      const px = r[c * 3], py = r[c * 3 + 1], pz = r[c * 3 + 2];
      for (let k = 0; k < 4; k++) {
        const w = this.bw[c * 4 + k];
        if (!w) continue;
        const e = this._M[this.bi[c * 4 + k]].elements;
        x += w * (e[0] * px + e[4] * py + e[8] * pz + e[12]);
        y += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]);
        z += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]);
      }
      a[c * 3] = x; a[c * 3 + 1] = y; a[c * 3 + 2] = z;
    }
  }

  grab(hit) {
    const c0 = hit.particle;
    const R = SMOOTH ? 0.17 : 0.075;
    const members = [];
    const x0 = this.x;
    for (let c = 0; c < this.n; c++) {
      const d = Math.hypot(x0[c * 3] - x0[c0 * 3], x0[c * 3 + 1] - x0[c0 * 3 + 1], x0[c * 3 + 2] - x0[c0 * 3 + 2]);
      if (d < R) members.push([c, SMOOTH ? (1 - (d / R) ** 2) ** 3 : (1 - d / R) ** 2]);
    }
    const start = hit.point.clone();
    const g = { members, start, target: start.clone(), active: true, strength: 0 };
    this.grabs.push(g);
    return {
      moveTo: (w) => g.target.copy(w),
      release: () => { g.active = false; },
      region: this.region[c0],
    };
  }

  update(dt) {
    if (!(dt > 1e-4)) return;            // a zero time step would divide velocities by zero
    const t0 = performance.now();
    this.computeAnchors();
    // the skin is only needed while something is pulled or still settling (at rest the cloth sits on the approved drape)
    const busy = this.grabs.length > 0 || (this.stats.maxOffset || 0) > 4e-4; this.bodyOn = !!this.body && (busy || this.roomDirty);
    if (this.bodyOn) { this.skinBody(); if (this.roomDirty) this.measureRoom(); }
    const n = this.n, x = this.x, p = this.p, v = this.v, a = this.a;
    if (!this.started) { x.set(a); p.set(a); this.started = true; }
    const S = this.substeps, h = dt / S, maxPull = 0.06;
    const damp = Math.exp(-6.0 * h);
    // grab targets: rubber band (soft limit) on the displacement from the grab start
    for (const gr of this.grabs) {
      gr.strength += ((gr.active ? 1 : 0) - gr.strength) * (1 - Math.exp(-(gr.active ? 14 : 8) * dt));
      _v.subVectors(gr.target, gr.start);
      const L = _v.length();
      const want = L > 1e-6 ? _v.multiplyScalar((maxPull * Math.tanh(L / maxPull)) / L) : _v.set(0, 0, 0);
      if (!gr.eff) gr.eff = new THREE.Vector3(); gr.eff.lerp(want, 1 - Math.exp(-14 * dt));
    }
    this.grabs = this.grabs.filter((gr) => gr.active || gr.strength > 0.01);
    // target lengths follow the animated (skinned) shape: at rest the cloth matches the garment exactly and only
    // deviates when pulled or carried by inertia (no bind-pose tension, no sag the drape does not have)
    for (const set of [this.stretch, this.bend]) {
      if (!set.La) set.La = new Float32Array(set.L.length);
      const e = set.e;
      for (let k = 0; k < set.L.length; k++) {
        const i = e[k * 2] * 3, j = e[k * 2 + 1] * 3;
        set.La[k] = Math.hypot(a[i] - a[j], a[i + 1] - a[j + 1], a[i + 2] - a[j + 2]);
      }
    }
    for (let s = 0; s < S; s++) {
      for (let i = 0; i < n * 3; i++) {
        p[i] = x[i] + v[i] * h;
      }
      for (let it = 0; it < this.iters; it++) {
        this.solveDistances(this.stretch, 2e-7, h);
        this.solveDistances(this.bend, 4e-5, h);
        // attachments
        const ih2 = 1 / (h * h);
        for (let c = 0; c < n; c++) {
          const k = 1 / (1 + this.alpha[c] * ih2);
          for (let j = 0; j < 3; j++) p[c * 3 + j] += (a[c * 3 + j] - p[c * 3 + j]) * k * 0.5;
        }
        // grabs (soft positional targets around the hit point)
        for (const gr of this.grabs) {
          for (const [c, w] of gr.members) {
            const f = w * gr.strength * 0.85;
            const tx = x[c * 3] * 0 + a[c * 3] + gr.eff.x, ty = a[c * 3 + 1] + gr.eff.y, tz = a[c * 3 + 2] + gr.eff.z;
            p[c * 3] += (tx - p[c * 3]) * f;
            p[c * 3 + 1] += (ty - p[c * 3 + 1]) * f;
            p[c * 3 + 2] += (tz - p[c * 3 + 2]) * f;
          }
        }
        this.collide();
        if (this.bodyOn) { if (it === 0) this.findBody(p); this.collideBody(); }
      }
      this.limit(); if (this.bodyOn) this.collideBody();
      for (let i = 0; i < n * 3; i++) {
        v[i] = ((p[i] - x[i]) / h) * damp;
        x[i] = p[i];
      }
    }
    // offsets for the shader
    let mo = 0;
    const o = this.offData;
    for (let c = 0; c < n; c++) {
      const dx = x[c * 3] - a[c * 3], dy = x[c * 3 + 1] - a[c * 3 + 1], dz = x[c * 3 + 2] - a[c * 3 + 2];
      o[c * 4] = dx; o[c * 4 + 1] = dy; o[c * 4 + 2] = dz;
      mo = Math.max(mo, dx * dx + dy * dy + dz * dz);
    }
    if (SMOOTH && mo > 1e-6) {   // even out differences between neighbouring points (twice); no change while nothing is pulled
      const t = (this.tmp ||= new Float32Array(o.length));
      for (let pass = 0; pass < 2; pass++) { t.set(o); for (let c = 0; c < n; c++) { const nb = (this.nb ||= this.adj.map((s) => [...s]))[c]; if (!nb.length) continue; let X = 0, Y = 0, Z = 0; for (const j of nb) { X += t[j * 4]; Y += t[j * 4 + 1]; Z += t[j * 4 + 2]; } const k = 0.5 / nb.length; o[c * 4] = t[c * 4] * 0.5 + X * k; o[c * 4 + 1] = t[c * 4 + 1] * 0.5 + Y * k; o[c * 4 + 2] = t[c * 4 + 2] * 0.5 + Z * k; } }
    }
    this.offTex.needsUpdate = true;
    this.uniforms.uToLocal.value.setFromMatrix4(this.mesh.matrixWorld).invert();
    this.stats.maxOffset = Math.sqrt(mo);
    this.stats.simMs = performance.now() - t0;
  }

  solveDistances({ e, La: L }, alpha, h) {
    const p = this.p, at = alpha / (h * h);
    for (let k = 0; k < L.length; k++) {
      const i = e[k * 2] * 3, j = e[k * 2 + 1] * 3;
      const dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], dz = p[i + 2] - p[j + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) continue;
      const C = d - L[k];
      // stretch resists strongly, compression weakly (cloth buckles instead of shrinking)
      const s = (C / (2 + at)) * (C < 0 ? 0.3 : 1) / d;
      p[i] -= dx * s; p[i + 1] -= dy * s; p[i + 2] -= dz * s;
      p[j] += dx * s; p[j + 1] += dy * s; p[j + 2] += dz * s;
    }
  }

  // The body itself (not the capsules): points on the skin of torso, shoulders and arms, moved with the skeleton every frame.
  // The cloth may slide over the body but never below its skin (at most as close as the garment sits when standing, and 9 mm).
  useBody(body, jeans) {
    const pos = [], nor = [], bi = [], bw = [], parts = [], cell = 0.014;
    for (const [mesh, re] of [[body, /^(Hips|Spine|Spine1|Spine2|Neck|LeftShoulder|RightShoulder|LeftArm|RightArm|LeftForeArm|RightForeArm)$/], [jeans, /^(Hips|Spine|Spine1)$/]]) {
      if (!mesh) continue; const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = mesh.skeleton.bones;
      const keep = new Set(bones.map((b, i) => (re.test(b.name) ? i : -1)).filter((i) => i >= 0)), v = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.bindMatrix), seen = new Set(), start = pos.length / 3;
      for (let i = 0; i < P.count; i++) {
        let top = 0, tb = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > top) { top = w; tb = si.getComponent(i, k); } }
        if (!keep.has(tb)) continue;
        v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix); const key = `${Math.floor(v.x / cell)},${Math.floor(v.y / cell)},${Math.floor(v.z / cell)}`; if (seen.has(key)) continue; seen.add(key);
        nn.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); pos.push(v.x, v.y, v.z); nor.push(nn.x, nn.y, nn.z); for (let k = 0; k < 4; k++) { bi.push(si.getComponent(i, k)); bw.push(sw.getComponent(i, k)); }
      }
      parts.push({ mesh, start, end: pos.length / 3, M: bones.map(() => new THREE.Matrix4()) });
    }
    this.roomDirty = true; const m = pos.length / 3; this.body = { parts, m, p0: new Float32Array(pos), n0: new Float32Array(nor), bi: new Uint16Array(bi), bw: new Float32Array(bw), p: new Float32Array(m * 3), n: new Float32Array(m * 3), grid: new Map(), near: new Int32Array(this.n) };
  }

  // how much room the visible garment has above the skin, per cloth point (the closest of its own vertices); decides how far it may slide
  measureRoom() {
    const B = this.body; if (!B) return; const pos = this.mesh.geometry.attributes.position, v = new THREE.Vector3(), cell = 0.03, room = new Float32Array(this.n).fill(1);
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i); this.mesh.applyBoneTransform(i, v); v.applyMatrix4(this.mesh.matrixWorld);
      const cx = Math.floor(v.x / cell), cy = Math.floor(v.y / cell), cz = Math.floor(v.z / cell); let best = -1, bd = 0.04 * 0.04;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const arr = B.grid.get((cx + dx + 512) * 1048576 + (cy + dy + 512) * 1024 + cz + dz + 512); if (arr) for (const j of arr) { const d = (B.p[j * 3] - v.x) ** 2 + (B.p[j * 3 + 1] - v.y) ** 2 + (B.p[j * 3 + 2] - v.z) ** 2; if (d < bd) { bd = d; best = j; } } }
      if (best < 0) continue; const h = (v.x - B.p[best * 3]) * B.n[best * 3] + (v.y - B.p[best * 3 + 1]) * B.n[best * 3 + 1] + (v.z - B.p[best * 3 + 2]) * B.n[best * 3 + 2], c = this.cl[i]; room[c] = Math.min(room[c], Math.max(0, h));
    }
    for (let c = 0; c < this.n; c++) this.slide[c] = this.alpha[c] <= 6e-6 ? 0.006 : Math.min(0.03, 0.008 + 0.4 * room[c]);
    this.roomDirty = false; this.stats.room = room;
  }

  skinBody() {
    const B = this.body; if (!B) return; const g = B.grid, cell = 0.03; g.clear();
    for (const part of B.parts) {
      const sk = part.mesh.skeleton, bones = sk.bones, M = part.M; for (let b = 0; b < bones.length; b++) M[b].multiplyMatrices(bones[b].matrixWorld, sk.boneInverses[b]);
      for (let i = part.start; i < part.end; i++) {
        let x = 0, y = 0, z = 0, a = 0, c = 0, d = 0; const px = B.p0[i * 3], py = B.p0[i * 3 + 1], pz = B.p0[i * 3 + 2], qx = B.n0[i * 3], qy = B.n0[i * 3 + 1], qz = B.n0[i * 3 + 2];
        for (let k = 0; k < 4; k++) { const w = B.bw[i * 4 + k]; if (!w) continue; const e = M[B.bi[i * 4 + k]].elements; x += w * (e[0] * px + e[4] * py + e[8] * pz + e[12]); y += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]); z += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]); a += w * (e[0] * qx + e[4] * qy + e[8] * qz); c += w * (e[1] * qx + e[5] * qy + e[9] * qz); d += w * (e[2] * qx + e[6] * qy + e[10] * qz); }
        const l = Math.hypot(a, c, d) || 1; B.p[i * 3] = x; B.p[i * 3 + 1] = y; B.p[i * 3 + 2] = z; B.n[i * 3] = a / l; B.n[i * 3 + 1] = c / l; B.n[i * 3 + 2] = d / l;
        const key = (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512; const arr = g.get(key); if (arr) arr.push(i); else g.set(key, [i]);
      }
    }
  }

  // nearest skin point of every cloth point (once per frame) and how much room the garment has there when standing
  findBody(x) {
    const B = this.body, cell = 0.03, a = this.a; if (!B) return; (B.clear ||= new Float32Array(this.n));
    for (let c = 0; c < this.n; c++) {
      const px = x[c * 3], py = x[c * 3 + 1], pz = x[c * 3 + 2], cx = Math.floor(px / cell), cy = Math.floor(py / cell), cz = Math.floor(pz / cell); let best = -1, bd = 0.045 * 0.045;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const arr = B.grid.get((cx + dx + 512) * 1048576 + (cy + dy + 512) * 1024 + cz + dz + 512); if (arr) for (const i of arr) { const d = (B.p[i * 3] - px) ** 2 + (B.p[i * 3 + 1] - py) ** 2 + (B.p[i * 3 + 2] - pz) ** 2; if (d < bd) { bd = d; best = i; } } }
      B.near[c] = best; if (best < 0) continue;
      const ra = (a[c * 3] - B.p[best * 3]) * B.n[best * 3] + (a[c * 3 + 1] - B.p[best * 3 + 1]) * B.n[best * 3 + 1] + (a[c * 3 + 2] - B.p[best * 3 + 2]) * B.n[best * 3 + 2];
      B.clear[c] = ra - 0.001;       // never closer to the skin than where it rests
    }
  }

  collideBody() {
    const B = this.body, p = this.p; if (!B) return;
    for (let c = 0; c < this.n; c++) {
      const i = B.near[c]; if (i < 0) continue;
      const nx = B.n[i * 3], ny = B.n[i * 3 + 1], nz = B.n[i * 3 + 2], d = (p[c * 3] - B.p[i * 3]) * nx + (p[c * 3 + 1] - B.p[i * 3 + 1]) * ny + (p[c * 3 + 2] - B.p[i * 3 + 2]) * nz, need = B.clear[c] - d;
      if (need > 0 && d > -0.06) { p[c * 3] += nx * need; p[c * 3 + 1] += ny * need; p[c * 3 + 2] += nz * need; }
      // the part of the move along the skin is limited
      const a = this.a, ux = p[c * 3] - a[c * 3], uy = p[c * 3 + 1] - a[c * 3 + 1], uz = p[c * 3 + 2] - a[c * 3 + 2], un = ux * nx + uy * ny + uz * nz, tx = ux - un * nx, ty = uy - un * ny, tz = uz - un * nz, tl = Math.sqrt(tx * tx + ty * ty + tz * tz), S = this.slide[c];
      if (tl > S) { const k = S / tl - 1; p[c * 3] += tx * k; p[c * 3 + 1] += ty * k; p[c * 3 + 2] += tz * k; }
    }
  }

  // no point strays further than its limit from where the garment sits (neckline and shoulders hardly at all)
  limit() {
    const p = this.p, a = this.a, L = this.lim;
    for (let c = 0; c < this.n; c++) { const dx = p[c * 3] - a[c * 3], dy = p[c * 3 + 1] - a[c * 3 + 1], dz = p[c * 3 + 2] - a[c * 3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > L[c]) { const k = L[c] / d; p[c * 3] = a[c * 3] + dx * k; p[c * 3 + 1] = a[c * 3 + 1] + dy * k; p[c * 3 + 2] = a[c * 3 + 2] + dz * k; } }
  }

  collide() {
    const p = this.p;
    for (const cap of this.capsules) {
      if (!cap.cloth) continue;
      const A = cap.a, B = cap.b, r = cap.r + 0.004;
      const abx = B.x - A.x, aby = B.y - A.y, abz = B.z - A.z;
      const ab2 = abx * abx + aby * aby + abz * abz || 1e-9;
      const an = this.a;
      for (let c = 0; c < this.n; c++) {
        const px = p[c * 3] - A.x, py = p[c * 3 + 1] - A.y, pz = p[c * 3 + 2] - A.z;
        let t = (px * abx + py * aby + pz * abz) / ab2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = px - abx * t, dy = py - aby * t, dz = pz - abz * t;
        const d2 = dx * dx + dy * dy + dz * dz;
        // never push beyond where the animated garment itself sits (capsules are approximate)
        const qx = an[c * 3] - A.x, qy = an[c * 3 + 1] - A.y, qz = an[c * 3 + 2] - A.z;
        let ta = (qx * abx + qy * aby + qz * abz) / ab2;
        ta = ta < 0 ? 0 : ta > 1 ? 1 : ta;
        const ex = qx - abx * ta, ey = qy - aby * ta, ez = qz - abz * ta;
        const ra = Math.sqrt(ex * ex + ey * ey + ez * ez) - 0.002;
        const rr = Math.min(ra, r + 0.05);
        if (rr > 0 && d2 < rr * rr && d2 > 1e-12) {
          const d = Math.sqrt(d2), k = (rr - d) / d;
          p[c * 3] += dx * k; p[c * 3 + 1] += dy * k; p[c * 3 + 2] += dz * k;
        }
      }
    }
  }

  // ray vs particle spheres (picking); returns nearest {t, particle}
  raycast(ray, radius = 0.024) {
    let best = null;
    const x = this.x, o = ray.origin, d = ray.direction;
    for (let c = 0; c < this.n; c++) {
      const ox = x[c * 3] - o.x, oy = x[c * 3 + 1] - o.y, oz = x[c * 3 + 2] - o.z;
      const t = ox * d.x + oy * d.y + oz * d.z;
      if (t < 0) continue;
      const qx = ox - d.x * t, qy = oy - d.y * t, qz = oz - d.z * t;
      const q2 = qx * qx + qy * qy + qz * qz;
      if (q2 < radius * radius) {
        const tt = t - Math.sqrt(radius * radius - q2);
        if (!best || tt < best.t) best = { t: tt, particle: c };
      }
    }
    return best;
  }
}

// vertex shader injection: offsets after skinning (render + shadow materials), via the shared patch list
import { addPatch } from "./textile.js";
export function injectOffsets(material, uniforms) {
  addPatch(material, "cloth", (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", uniforms.uPMap.value ? `#include <common>
uniform highp sampler2D uDisp, uPMap; uniform int uDispW; uniform mat3 uToLocal;
vec3 clothOffset() {
  vec3 o = vec3(0.0); int b = gl_VertexID * 4;
  for (int k = 0; k < 4; k++) { vec4 t = texelFetch(uPMap, ivec2((b + k) % 2048, (b + k) / 2048), 0); int i = int(t.x + 0.5), j = int(t.z + 0.5);
    o += t.y * texelFetch(uDisp, ivec2(i % uDispW, i / uDispW), 0).xyz + t.w * texelFetch(uDisp, ivec2(j % uDispW, j / uDispW), 0).xyz; }
  return uToLocal * o;
}` : `#include <common>
uniform sampler2D uDisp; uniform int uDispW; uniform mat3 uToLocal;
attribute vec4 aPIdx; attribute vec4 aPW;
vec3 clothOffset() {
  vec3 o = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    int i = int(aPIdx[k] + 0.5);
    o += aPW[k] * texelFetch(uDisp, ivec2(i % uDispW, i / uDispW), 0).xyz;
  }
  return uToLocal * o;
}`)
      .replace("#include <skinning_vertex>", "#include <skinning_vertex>\n  transformed += clothOffset();");
  });
}
