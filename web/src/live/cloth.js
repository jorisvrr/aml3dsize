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
//
// Where it runs (8 Dec 2026): the construction and every simulation step run in a Web Worker (cloth-worker.js, the arithmetic in
// cloth-core.js), so the page's main thread only gathers the bone matrices, capsules and pull targets and uploads the offsets.
// Double buffering: the page draws the offsets of the step before while the worker computes the next one (one frame, ~16 ms,
// behind the skeleton; the offsets are small displacements on top of the skinned garment, so this does not show). Two offset and
// particle buffers are transferred back and forth (no copies of the large arrays per frame). At most one step is in flight; if the
// worker is ever slower than the page, the waiting frames' time is added to the next step (as a dropped frame would).
// Without module workers (old browsers), or with ?clothworker=0, the same code runs on the page, synchronously.
import * as THREE from "three";
import { buildProxy, ClothSim } from "./cloth-core.js";

const Q = new URLSearchParams(location.search);
const SMOOTH = Q.get("pull") !== "before";   // a pull spreads smoothly (same reach); ?pull=before: the stepped version

let workerP = null; const routes = new Map(); let nextId = 1;
function clothWorker() {
  if (workerP) return workerP;
  if (Q.get("clothworker") === "0" || typeof Worker === "undefined") return (workerP = Promise.resolve(null));
  return (workerP = new Promise((res) => {
    let w; try { w = new Worker(new URL("./cloth-worker.js", import.meta.url), { type: "module" }); } catch { res(null); return; }
    const t = setTimeout(() => { w.terminate(); res(null); }, 5000);                 // no answer: the page computes it itself
    w.onmessage = (e) => {
      if (e.data?.type !== "ready") return; clearTimeout(t); w.onmessage = (ev) => routes.get(ev.data?.id)?.onWorker(ev.data);
      // the worker failing later (it should not): every garment it ran continues on the page
      w.onerror = (ev) => { ev.preventDefault?.(); for (const c of [...routes.values()]) c.onWorker({ type: "error", message: String(ev.message || "worker error") }); };
      res(w);
    };
    w.onerror = (e) => { e.preventDefault?.(); clearTimeout(t); res(null); };
  }));
}
// an attribute as one flat array of its own item size (a copy only when it is interleaved or of another layout)
function flat(attr, size) {
  if (!attr.isInterleavedBufferAttribute && attr.itemSize === size) return { arr: attr.array, norm: attr.normalized };
  const f = new Float32Array(attr.count * size); for (let i = 0; i < attr.count; i++) for (let k = 0; k < size; k++) f[i * size + k] = attr.getComponent(i, k); return { arr: f, norm: false };
}

export class ClothProxy {
  // the proxy is ready once constructed (in the worker, or here); garments await this before their shaders are made
  static async create(mesh, capsules, opts = {}) { const c = new ClothProxy(mesh, capsules, opts); await c.init(); return c; }
  constructor(mesh, capsules, opts = {}) {
    this.mesh = mesh; this.capsules = capsules; this.h = opts.cell ?? 0.03; this.iters = opts.iterations ?? 4; this.substeps = opts.substeps ?? 2; this.local0 = !!opts.onPage;
    this.grabList = []; this.stats = { maxOffset: 0, simMs: 0 }; this.id = nextId++; this.seq = 0; this.inflight = false; this.pendingDt = 0; this.waiters = []; this.gid = 0;
  }

  input() {
    const g = this.mesh.geometry, P = flat(g.attributes.position, 3), si = flat(g.attributes.skinIndex, 4), sw = flat(g.attributes.skinWeight, 4), bones = this.mesh.skeleton.bones;
    const neck = bones.find((b) => b.name === "Neck"), neckY = neck ? new THREE.Matrix4().copy(this.mesh.skeleton.boneInverses[bones.indexOf(neck)]).invert().elements[13] : null;
    return { pos: P.arr, si: si.arr, siNorm: si.norm, sw: sw.arr, swNorm: sw.norm, idx: g.index.array, bind: [...this.mesh.bindMatrix.elements], h: this.h, boneNames: bones.map((b) => b.name), neckY, smooth: SMOOTH };
  }

  async init() {
    const A = this.mesh.geometry.attributes; this.sent = { pos: [A.position, A.position.version], si: [A.skinIndex, A.skinIndex.version], sw: [A.skinWeight, A.skinWeight.version], bind: [...this.mesh.bindMatrix.elements], bindInv: [...this.mesh.bindMatrixInverse.elements] };
    const I = this.input(), w = this.local0 ? null : await clothWorker(), init = { iters: this.iters, substeps: this.substeps, smooth: SMOOTH, bindInv: [...this.mesh.bindMatrixInverse.elements], slow: +Q.get("clothslow") || 1 };
    let r = null;
    if (w) {
      routes.set(this.id, this);
      r = await new Promise((res) => { this._built = res; w.postMessage({ type: "build", id: this.id, input: I }); });
      if (r) { this.worker = w; w.postMessage({ type: "init", id: this.id, init }); }
      else routes.delete(this.id);
    }
    if (!r) { r = buildProxy(I); this.sim = new ClothSim(r, { ...init, garment: { pos: I.pos, si: I.si, siNorm: I.siNorm, sw: I.sw, swNorm: I.swNorm, bind: I.bind, bindInv: init.bindInv } }); }
    this.n = r.n; this.region = r.region;
    const g = this.mesh.geometry;
    if (r.map) { this.mapTex = new THREE.DataTexture(r.map, r.mapW, r.mapH, THREE.RGBAFormat, THREE.FloatType); this.mapTex.needsUpdate = true; }
    else { g.setAttribute("aPIdx", new THREE.BufferAttribute(r.pi, 4)); g.setAttribute("aPW", new THREE.BufferAttribute(r.pw, 4)); }
    this.texW = 64; const th = Math.ceil(this.n / this.texW);
    // two sets of offsets / particle positions: one drawn and picked with here, one being filled by the worker
    if (this.sim) { this.x = this.sim.x; this.offData = this.sim.off; }
    else { this.x = new Float64Array(this.n * 3); this.offData = new Float32Array(this.texW * th * 4); this.spare = { off: new Float32Array(this.texW * th * 4), x: new Float64Array(this.n * 3) }; }
    this.offTex = new THREE.DataTexture(this.offData, this.texW, th, THREE.RGBAFormat, THREE.FloatType);
    this.offTex.needsUpdate = true;
    this.uniforms = { uDisp: { value: this.offTex }, uDispW: { value: this.texW }, uPMap: { value: this.mapTex || null }, uToLocal: { value: new THREE.Matrix3() } };
  }

  onWorker(m) {
    if (m.type === "built") { this._built?.(m.result); this._built = null; return; }
    if (m.type === "error") { console.warn("cloth worker:", m.message); if (this._built) { this._built(null); this._built = null; } else this.local(); return; }
    if (m.type !== "frame") return;
    this.spare = { off: this.offData, x: this.x }; this.offData = m.off; this.x = m.x; this.offTex.image.data = m.off;
    if (m.stepped) { this.stats.steps = (this.stats.steps || 0) + 1; this.offTex.needsUpdate = true; this.stats.maxOffset = m.maxOffset; this.stats.simMs = m.simMs; }
    const rt = performance.now() - this.tPost; this.stats.rt = rt; this.stats.wMs = m.wMs; this.stats.rtMax = Math.max(this.stats.rtMax || 0, rt);
    this.inflight = false; if (!this.inflight) { const w = this.waiters; this.waiters = []; w.forEach((f) => f()); }
  }

  // from now on on the page (after a worker failure): built again from the garment's current shape, the same result as in the worker
  local() {
    if (this.sim || !this.worker) return;
    routes.delete(this.id); this.worker = null; const I = this.input();
    this.sim = new ClothSim(buildProxy(I), { iters: this.iters, substeps: this.substeps, smooth: SMOOTH, garment: { pos: I.pos, si: I.si, siNorm: I.siNorm, sw: I.sw, swNorm: I.swNorm, bind: I.bind, bindInv: [...this.mesh.bindMatrixInverse.elements] } });
    if (this._body) this.sim.useBody(this._body);
    this.x = this.sim.x; this.offData = this.sim.off; this.offTex.image.data = this.sim.off; this.offTex.needsUpdate = true; this.grabList.length = 0; this.spare = null; this.pendingDt = 0;
    this.inflight = false; const w = this.waiters; this.waiters = []; w.forEach((f) => f());
  }

  // for tests: resolves once the step sent last has come back and is shown (immediately when computed on the page)
  flush() { return this.inflight ? new Promise((r) => this.waiters.push(r)) : Promise.resolve(); }

  // the garment got another shape (other size or body): the cloth points move with it, whatever was pulled is let go
  reshape() {
    const g = this.changed(true); this.grabList.length = 0;
    if (this.sim) this.sim.reshape(g); else this.worker.postMessage({ type: "reshape", id: this.id, garment: g });
  }
  // the garment's data the simulation reads (positions, skin indices and weights, bind matrices), when they changed since they were last sent:
  // another array (a new attribute) or the same one written again (its version). The page's own simulation reads them where they are.
  changed(all) {
    const A = this.mesh.geometry.attributes, out = {}; let any = false;
    for (const [k, name, size] of [["pos", "position", 3], ["si", "skinIndex", 4], ["sw", "skinWeight", 4]]) {
      const at = A[name], s = this.sent[k]; if (!all && s[0] === at && s[1] === at.version) continue;
      const f = flat(at, size); out[k] = f.arr !== at.array || this.sim ? f.arr : f.arr.slice(); if (k !== "pos") out[k + "Norm"] = f.norm;
      this.sent[k] = [at, at.version]; any = true;
    }
    // the bind matrices (a garment can be bound again when it is put on)
    const be = this.mesh.bindMatrix.elements, ie = this.mesh.bindMatrixInverse.elements;
    if (all || be.some((v, i) => !Object.is(v, this.sent.bind[i])) || ie.some((v, i) => !Object.is(v, this.sent.bindInv[i]))) { out.bind = [...be]; out.bindInv = [...ie]; this.sent.bind = out.bind; this.sent.bindInv = out.bindInv; any = true; }
    if (any) this.stats.sends = (this.stats.sends || 0) + 1; return any ? out : null;
  }
  dropGrabs() { this.grabList.length = 0; if (this.sim) this.sim.grabs.length = 0; else this.worker.postMessage({ type: "dropGrabs", id: this.id }); }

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
      parts.push({ mesh, start, end: pos.length / 3 });
    }
    this.bodyParts = parts;
    const B = { parts: parts.map(({ start, end }) => ({ start, end })), m: pos.length / 3, p0: new Float32Array(pos), n0: new Float32Array(nor), bi: new Uint16Array(bi), bw: new Float32Array(bw) };
    this._body = B; if (this.sim) this.sim.useBody(B); else this.worker.postMessage({ type: "body", id: this.id, body: B });
  }

  // the pulls held now (the test scripts read cloth.grabs, as on the page-side proxy before phase 2.1; the simulation's own list is in the worker)
  get grabs() { return this.sim ? this.sim.grabs : this.grabList.filter((h) => h.active); }

  grab(hit) {
    const c0 = hit.particle, R = SMOOTH ? 0.17 : 0.075, members = [], x0 = this.x;
    for (let c = 0; c < this.n; c++) {
      const d = Math.hypot(x0[c * 3] - x0[c0 * 3], x0[c * 3 + 1] - x0[c0 * 3 + 1], x0[c * 3 + 2] - x0[c0 * 3 + 2]);
      if (d < R) members.push([c, SMOOTH ? (1 - (d / R) ** 2) ** 3 : (1 - d / R) ** 2]);
    }
    const g = { id: ++this.gid, members, start: [hit.point.x, hit.point.y, hit.point.z] }, h = { id: g.id, active: true, target: g.start.slice() };
    this.grabList.push(h);
    if (this.sim) this.sim.grab(g); else this.worker.postMessage({ type: "grab", id: this.id, grab: g });
    return { moveTo: (w) => { h.target[0] = w.x; h.target[1] = w.y; h.target[2] = w.z; }, release: () => { h.active = false; }, region: this.region[c0] };
  }

  // this frame's inputs: bone matrices (as SkinnedMesh / the earlier proxy made them), body bones, capsules, pull targets
  frame(dt) {
    const sk = this.mesh.skeleton, B = sk.bones, inv = sk.boneInverses, M = new Float64Array(B.length * 16), _m = (this._m ||= new THREE.Matrix4());
    for (let b = 0; b < B.length; b++) M.set(_m.multiplyMatrices(B[b].matrixWorld, inv[b]).elements, b * 16);
    const bodyM = (this.bodyParts || []).map(({ mesh }) => { const s = mesh.skeleton, A = new Float64Array(s.bones.length * 16); for (let b = 0; b < s.bones.length; b++) A.set(_m.multiplyMatrices(s.bones[b].matrixWorld, s.boneInverses[b]).elements, b * 16); return A; });
    const caps = new Float64Array(this.capsules.length * 8); this.capsules.forEach((c, k) => caps.set([c.a.x, c.a.y, c.a.z, c.b.x, c.b.y, c.b.z, c.r, c.cloth ? 1 : 0], k * 8));
    const grabs = this.grabList.map((h) => [h.id, h.active, h.target[0], h.target[1], h.target[2]]); this.grabList = this.grabList.filter((h) => h.active);
    return { dt, M, bodyM, caps, grabs, mw: [...this.mesh.matrixWorld.elements], garment: this.changed(false) };
  }

  update(dt) {
    this.uniforms.uToLocal.value.setFromMatrix4(this.mesh.matrixWorld).invert();
    if (this.sim) { if (this.sim.update(this.frame(dt))) { this.offTex.needsUpdate = true; this.stats.maxOffset = this.sim.stats.maxOffset; this.stats.simMs = this.sim.stats.simMs; } return; }
    if (!(dt > 1e-4) && !this.pendingDt) return;
    this.pendingDt += dt; if (this.inflight) { this.stats.waits = (this.stats.waits || 0) + 1; return; }                 // still computing the step before: this frame's time goes into the next one
    const F = this.frame(Math.min(this.pendingDt, 1 / 20)); this.pendingDt = 0;
    const s = this.spare; this.spare = null; this.inflight = true; this.tPost = performance.now();
    this.worker.postMessage({ type: "frame", id: this.id, seq: ++this.seq, frame: F, off: s.off, x: s.x }, [s.off.buffer, s.x.buffer]);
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
// for the exactness tests (scripts/perf/cloth-equal.mjs)
ClothProxy.core = { buildProxy, ClothSim };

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
