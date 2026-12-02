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
    this.rest = rest;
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
    }
    // render mapping: each vertex follows up to 4 nearby particles (own cluster + neighbours), smooth falloff
    const pi = new Float32Array(n * 4), pw = new Float32Array(n * 4);
    const cand = [];
    for (let i = 0; i < n; i++) {
      const c = cl[i];
      cand.length = 0;
      cand.push(c, ...adj[c]);
      const ds = cand.map((p) => {
        const dx = q[i * 3] - rest[p * 3], dy = q[i * 3 + 1] - rest[p * 3 + 1], dz = q[i * 3 + 2] - rest[p * 3 + 2];
        return [p, Math.sqrt(dx * dx + dy * dy + dz * dz)];
      }).sort((a, b) => a[1] - b[1]).slice(0, 4);
      let s = 0;
      const ws = ds.map(([, d]) => { const w = Math.max(1e-4, 1 - d / (2.2 * h)) ** 2; s += w; return w; });
      for (let k = 0; k < 4; k++) {
        pi[i * 4 + k] = ds[k] ? ds[k][0] : c;
        pw[i * 4 + k] = ds[k] ? ws[k] / s : 0;
      }
    }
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
    this.uniforms = { uDisp: { value: this.offTex }, uDispW: { value: this.texW }, uToLocal: { value: new THREE.Matrix3() } };
    this.started = false;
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
    const R = 0.075;
    const members = [];
    const x0 = this.x;
    for (let c = 0; c < this.n; c++) {
      const d = Math.hypot(x0[c * 3] - x0[c0 * 3], x0[c * 3 + 1] - x0[c0 * 3 + 1], x0[c * 3 + 2] - x0[c0 * 3 + 2]);
      if (d < R) members.push([c, (1 - d / R) ** 2]);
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
    const n = this.n, x = this.x, p = this.p, v = this.v, a = this.a;
    if (!this.started) { x.set(a); p.set(a); this.started = true; }
    const S = this.substeps, h = dt / S, maxPull = 0.15;
    const damp = Math.exp(-6.0 * h);
    // grab targets: rubber band (soft limit) on the displacement from the grab start
    for (const gr of this.grabs) {
      gr.strength += ((gr.active ? 1 : 0) - gr.strength) * (1 - Math.exp(-(gr.active ? 14 : 8) * dt));
      _v.subVectors(gr.target, gr.start);
      const L = _v.length();
      gr.eff = L > 1e-6 ? _v.multiplyScalar((maxPull * Math.tanh(L / maxPull)) / L).clone() : new THREE.Vector3();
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
      }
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
        const rr = Math.min(r, ra);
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
      .replace("#include <common>", `#include <common>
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
