// Approximate visual fit preview: the visitor's height and build, and any size of the garment on show (hoodie, T-shirt, long sleeve), on that body.
//   body     every bone has its own scale in the T-pose (legs, arms, torso, head, girth differ), so anatomy stays believable; the rig,
//            the idle and the relaxed hands are untouched. Nothing is scaled as a whole.
//   hoodie   every size is the same sewing pattern redrawn to that size's own measurements, hung on each body with a cloth solver
//            outside the browser (work/sizing). Its measurements never depend on the body. Between two solved heights the two drapes
//            are blended.
//   reset    the approved mannequin with the approved size M comes back exactly (original data, not a recomputation).
//   where    (8 Dec 2026, performance phase 2.4) the arithmetic of a refit (fit-core.js, unchanged) runs in a Web Worker (fit-worker.js):
//            the page keeps drawing and answering meanwhile, and the new body and the new garment shape are put on together in one frame.
//            Without workers (or ?fitworker=0, or if it fails) the same code runs on the page.
import * as THREE from "three";
import { vfetch } from "./asset.js";
import { FitCore } from "./fit-core.js";

const KEY = (h, b, s) => (h === null ? `orig_${s}` : `${h}_${b}_${s}`);
const Q = new URLSearchParams(location.search);

let workerP = null; const routes = new Map(); let nextId = 1;
function fitWorker() {
  if (workerP) return workerP;
  if (Q.get("fitworker") === "0" || typeof Worker === "undefined") return (workerP = Promise.resolve(null));
  return (workerP = new Promise((res) => {
    let w; try { w = new Worker(new URL("./fit-worker.js", import.meta.url), { type: "module" }); } catch { res(null); return; }
    const t = setTimeout(() => { w.terminate(); res(null); }, 5000);                 // no answer: the page computes it itself
    w.onmessage = (e) => {
      if (e.data?.type !== "ready" || e.data.id) return; clearTimeout(t); w.onmessage = (ev) => routes.get(ev.data?.id)?.(ev.data);
      w.onerror = (ev) => { ev.preventDefault?.(); for (const r of [...routes.values()]) r({ type: "error", message: String(ev.message || "worker error") }); };
      res(w);
    };
    w.onerror = (e) => { e.preventDefault?.(); clearTimeout(t); res(null); };
  }));
}

export class Fit {
  // one Fit per garment (its own mesh and drapes); the body (bone scales, hips and arms) is one for all of them, so a garment switch keeps it
  constructor(app, base, dir = "fit", mesh = null) {
    this.app = app; this.base = `${base}/${dir}`; this.mesh = mesh; this.cache = new Map(); this.state = { h: null, build: "average", size: "M" }; this.want = 0;
    this.id = nextId++; this.seq = 0; this.waiting = new Map(); this.stats = { applies: 0, ms: 0, rt: 0, where: null };
    this.B = app.fitBody ||= { fig: null, raw: { hips: new THREE.Vector3(), L: new THREE.Quaternion(), R: new THREE.Quaternion(), on: false } };
  }

  get hoodie() { return this.mesh || this.app.garment.hoodie; }
  get fig() { return this.B.fig; }
  set fig(v) { this.B.fig = v; }
  get raw() { return this.B.raw; }

  async load() {
    if (this.ready) return this.ready;
    return (this.ready = (async () => {
      const bin = (f) => vfetch(`${this.base}/${f}.bin`).then((r) => { if (!r.ok) throw new Error(`${f}.bin ${r.status}`); return r.arrayBuffer(); });
      this.Q = await vfetch(`${this.base}/quality.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
      const [j, buf, cb] = await Promise.all([vfetch(`${this.base}/figs.json`).then((r) => { if (!r.ok) throw new Error(`figs.json ${r.status}`); return r.json(); }), bin("map"), bin("contact")]);
      const n = new Uint32Array(buf, 0, 1)[0], man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = (k, T) => new T(buf, 4 + n + man[k][0], man[k][1]);
      this.J = j; this.map = { n: man.n, m: man.m, XA: at("XA", Float32Array), F: at("F", Uint16Array), LT: at("LT", Uint16Array), LW: at("LW", Uint16Array), grp: at("grp", Uint32Array), rep: at("rep", Uint32Array), sb: at("sb", Uint8Array) };
      const g = this.hoodie.geometry; if (g.attributes.position.count !== man.m) throw new Error("fit data does not belong to this garment mesh");
      this.o = { pos: g.attributes.position.array.slice(), nor: g.attributes.normal.array.slice(), col: g.attributes.color.array.slice() }; for (const k of ["anc", "ancN", "ancI", "ancW"]) if (g.attributes[k]) this.o[k] = g.attributes[k].array.slice(); this.o.si = g.attributes.skinIndex.array.slice(); this.o.sw = g.attributes.skinWeight.array.slice();
      const cn = new Uint32Array(cb, 0, 1)[0], cm = JSON.parse(new TextDecoder().decode(new Uint8Array(cb, 4, cn))), ca = (k, T) => new T(cb, 4 + cn + cm[k][0], cm[k][1]);
      this.con = { ids: ca("ids", Uint32Array), nor: ca("nor", Int8Array), piece: ca("piece", Uint8Array), order: cm.order }; if (this.app.garment.meshes.Jeans.geometry.attributes.position.count !== cm.n) throw new Error("contact data does not belong to these jeans");
      this.prepareBody(); this.prepareContact(); await this.prepareCore();
    })());
  }

  // the arithmetic (fit-core.js): in the worker, or here. The page always keeps a copy for standing() and blend() (trousers, layer.js).
  async prepareCore() {
    const g = this.hoodie.geometry, a = g.attributes, c = this.c;
    const data = { J: this.J, slot: this.hoodie.skeleton.bones.map((b) => this.ix[b.name] ?? 0), nm: this.hoodie.skeleton.bones.map((b) => b.name), map: this.map, o: this.o, c: { n: c.n, p: c.p, d: c.d, i: c.i, w: c.w, kind: c.kind }, pk: this.pk };
    this.core0 = new FitCore(data);
    const w = await fitWorker();
    if (w) {
      const types = { si: a.skinIndex.array.constructor.name, sw: a.skinWeight.array.constructor.name, P: a.position.array.constructor.name, NO: a.normal.array.constructor.name };
      const ok = await new Promise((res) => { routes.set(this.id, (m) => this.onWorker(m, res)); w.postMessage({ type: "init", id: this.id, data, types, slow: +Q.get("fitslow") || 1 }); });
      if (ok) { this.worker = w; this.stats.where = "worker"; routes.set(this.id, (m) => this.onWorker(m)); return; }
      routes.delete(this.id);
    }
    this.local();
  }
  local() { this.worker = null; routes.delete(this.id); if (!this.core0.NA) this.core0.prepareMap(); this.core = this.core0; this.stats.where = "page"; }
  onWorker(m, ready) {
    if (m.type === "ready") return ready?.(true);
    if (m.type === "error") { console.warn("fit worker:", m.message); if (ready) return ready(false); this.local(); for (const [, r] of this.waiting) r(null); this.waiting.clear(); return; }
    if (m.type === "applied") { const r = this.waiting.get(m.seq); this.waiting.delete(m.seq); r?.(m); }
  }

  // ---- body ------------------------------------------------------------------------------------------------------------------
  prepareBody() {
    if (this.B.sk) { Object.assign(this, { ix: this.B.ix, sk: this.B.sk, bones: this.B.bones, caps: this.B.caps }); return; }   // made by the garment shown first (figs.json is the same for all)
    const j = this.J, sks = new Set(); this.app.scene.traverse((o) => { if (o.isSkinnedMesh) sks.add(o.skeleton); });
    this.ix = Object.fromEntries(j.bones.map((b, i) => [b, i])); this.sk = [...sks].map((s) => ({ s, inv: s.boneInverses.map((m) => m.clone()) }));
    for (const k of this.sk) { k.s.boneInverses = k.s.boneInverses.map((m) => m.clone()); k.R = k.inv.map((m) => new THREE.Matrix4().extractRotation(m.clone().invert())); }
    const B = this.app.character.bones, main = this.sk.find((k) => k.s === this.app.character.skeleton);
    this.bones = j.bones.filter((b) => B[b]).map((name) => { const i = main.s.bones.findIndex((x) => x.name === name), p = B[name].parent, pi = p?.isBone ? main.s.bones.findIndex((x) => x.name === p.name) : -1; return { name, b: B[name], t0: B[name].position.clone(), pn: pi >= 0 ? p.name : null, pR: pi >= 0 ? main.R[pi] : null, R: i >= 0 ? main.R[i] : null }; });
    this.caps = this.app.garment.capsules.map((c) => ({ c, r: c.r }));
    Object.assign(this.B, { ix: this.ix, sk: this.sk, bones: this.bones, caps: this.caps });
  }

  scaleOf(name) { const i = this.ix[name]; return i === undefined || !this.fig ? null : this.fig.S[i]; }

  figure(h, build) {     // between two solved heights: the two tables blended
    const H = this.J.heights, k = Math.min(H.length - 2, Math.max(0, Math.floor((h - H[0]) / (H[1] - H[0])))), f = (h - H[k]) / (H[1] - H[0]), a = this.J.figs[`${H[k]}_${build}`], b = this.J.figs[`${H[k + 1]}_${build}`], mix = (x, y) => x + (y - x) * f;
    return { S: a.S.map((s, i) => s.map((v, c) => mix(v, b.S[i][c]))), sl: mix(a.sl, b.sl), c: mix(a.c, b.c), deg: mix(a.deg, b.deg), g: Object.fromEntries(Object.keys(a.g).map((q) => [q, mix(a.g[q], b.g[q])])), lo: H[k], hi: H[k + 1], f };
  }

  setBody(fig) {
    this.fig = fig; const m = new THREE.Matrix4(), s = new THREE.Matrix4();
    for (const k of this.sk) k.s.bones.forEach((b, i) => {
      const v = this.scaleOf(b.name); k.s.boneInverses[i].copy(k.inv[i]); if (!v) return;
      m.copy(k.R[i]).transpose().multiply(s.makeScale(v[0], v[1], v[2])).multiply(k.R[i]); k.s.boneInverses[i].premultiply(m);
    });
    for (const x of this.bones) { if (x.name === "Hips") continue; x.b.position.copy(x.t0); const v = x.pn && this.scaleOf(x.pn); if (v) { x.b.position.applyMatrix4(m.copy(x.pR)); x.b.position.set(x.b.position.x * v[0], x.b.position.y * v[1], x.b.position.z * v[2]).applyMatrix4(m.transpose()); } }
    for (const { c, r } of this.caps) { const bone = { shoulder_L: "LeftShoulder", shoulder_R: "RightShoulder", hips: "Spine", chest: "Spine2", neck: "Neck", head: "Head", hand_L: "LeftHand", hand_R: "RightHand", upper_L: "LeftArm", upper_R: "RightArm", fore_L: "LeftForeArm", fore_R: "RightForeArm", thigh_L: "LeftUpLeg", thigh_R: "RightUpLeg", shin_L: "LeftLeg", shin_R: "RightLeg" }[c.name], v = bone && this.scaleOf(bone); c.r = v ? r * (/upper|fore/.test(c.name) ? (v[1] + v[2]) / 2 : (v[0] + v[2]) / 2) : r; }
    if (!fig && this.raw.on) { this.restore(); this.raw.on = false; }
  }

  // the clip writes the hips and the arms only when they change: what it wrote is put back before it runs
  restore() { if (!this.raw.on) return; const B = this.app.character.bones; B.Hips.position.copy(this.raw.hips); B.LeftArm.quaternion.copy(this.raw.L); B.RightArm.quaternion.copy(this.raw.R); }

  // after the clip: hips at the height of these legs (the feet stay on the floor), arms opened just enough to pass the hips
  pose() {
    if (!this.fig) return;
    const B = this.app.character.bones, { sl, c, deg } = this.fig, q = new THREE.Quaternion(), w = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1);
    this.raw.hips.copy(B.Hips.position); this.raw.L.copy(B.LeftArm.quaternion); this.raw.R.copy(B.RightArm.quaternion); this.raw.on = true;
    B.Hips.position.set(B.Hips.position.x * sl, B.Hips.position.y * sl + c, B.Hips.position.z * sl);
    if (deg) for (const [n, g] of [["LeftArm", 1], ["RightArm", -1]]) { B[n].parent.updateWorldMatrix(true, false); B[n].parent.getWorldQuaternion(w); q.setFromAxisAngle(z, THREE.MathUtils.degToRad(deg) * g).multiply(w); B[n].quaternion.premultiply(w.invert().multiply(q)); }
  }

  // skinning matrices of the standing pose the drapes were made in, and one point's blended matrix (fit-core.js)
  standing(fig) { return this.core0.standing(fig); }
  blend(M, si, sw, i, e) { this.core0.blend(M, si, sw, i, e); }

  // ---- hoodie ----------------------------------------------------------------------------------------------------------------
  // everything the cloth can rest on, as points with a direction and their own skinning: the jeans' outside and the body
  prepareContact() {
    const { ids, nor } = this.con, jg = this.app.garment.meshes.Jeans.geometry.attributes, jb = this.app.garment.meshes.Jeans.skeleton.bones, body = this.app.character.body, bg = body.geometry.attributes, bb = body.skeleton.bones, hs = this.hoodie.skeleton.bones.map((b) => b.name), slot = (bs) => bs.map((b) => Math.max(0, hs.indexOf(b.name))), js = slot(jb), bs = slot(bb), N = ids.length + bg.position.count;
    const c = { n: N, p: new Float32Array(N * 3), d: new Float32Array(N * 3), i: new Uint8Array(N * 4), w: new Uint8Array(N * 4), kind: new Uint8Array(N) };   // kind: 0 jeans, 1 torso/neck, 2 left arm, 3 right arm, 4 leg skin under the jeans, 9 not used
    const V = new THREE.Vector3(), jm = this.app.garment.meshes.Jeans.bindMatrix, bm = body.bindMatrix;
    const put = (o, at, k, map, v) => { V.fromBufferAttribute(at.position, k).applyMatrix4(v ? jm : bm).toArray(c.p, o * 3); if (v) V.fromArray(v); else V.fromBufferAttribute(at.normal, k).transformDirection(bm); V.toArray(c.d, o * 3); let q = 255, best = 0; for (let r = 0; r < 4; r++) { const w = Math.round(at.skinWeight.getComponent(k, r) * 255); c.i[o * 4 + r] = map[at.skinIndex.getComponent(k, r)]; c.w[o * 4 + r] = w; q -= w; if (w > c.w[o * 4 + best]) best = r; } c.w[o * 4 + best] += q; return hs[c.i[o * 4 + best]]; };
    for (let k = 0; k < ids.length; k++) { put(k, jg, ids[k], js, [nor[k * 3] / 127, nor[k * 3 + 1] / 127, nor[k * 3 + 2] / 127]); }
    for (let k = 0; k < bg.position.count; k++) { const o = ids.length + k, nm = put(o, bg, k, bs); c.kind[o] = /^Left(Arm|ForeArm)|^LeftHand$/.test(nm) ? 2 : /^Right(Arm|ForeArm)|^RightHand$/.test(nm) ? 3 : /UpLeg|Leg|Foot|Toe/.test(nm) ? 9 : /^(Hips|Spine|Neck|LeftShoulder|RightShoulder)/.test(nm) ? 1 : 9; }
    this.c = c; const K = this.con.piece, O = this.con.order; this.pk = Uint8Array.from(K, (k) => ({ F: 1, B: 1, RF: 1, RB: 1, SL: 2, CL: 2, SR: 3, CR: 3 }[O[k]] || 0));
    // sewing-pattern left/right is not the wearer's: which sleeve hangs on which arm is read from the cloth itself
    const XA = this.map.XA; let l = 0, n = 0; for (let i = 0; i < K.length; i++) if (this.pk[i] === 2) { l += XA[i * 3]; n++; } if (l / n < 0) for (let i = 0; i < K.length; i++) if (this.pk[i] > 1) this.pk[i] = 5 - this.pk[i];
  }

  drape(key) {
    if (!this.cache.has(key)) { const p = vfetch(`${this.base}/${key}.bin`).then((r) => { if (!r.ok) throw new Error(`${key}.bin ${r.status}`); return r.arrayBuffer(); }).then((b) => ({ d: new Int16Array(b, 0, this.map.n * 3), ao: new Uint8Array(b, this.map.n * 6, this.map.n) })); p.catch(() => this.cache.delete(key)); this.cache.set(key, p); if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value); }
    return this.cache.get(key);
  }

  async set(next) {
    this.app.input?.cancel?.();                                  // a new body or size: any drag in progress is let go first
    Object.assign(this.state, next); const { h, build, size } = this.state, id = ++this.want;
    if (h === null && size === "M" && !this.ready && !this.B.fig) return true;           // the approved version, nothing to load
    await this.load();
    const fig = h === null ? null : this.figure(h, build), keys = h === null ? (size === "M" ? [] : [KEY(null, build, size)]) : fig.f < 1e-6 ? [KEY(fig.lo, build, size)] : fig.f > 1 - 1e-6 ? [KEY(fig.hi, build, size)] : [KEY(fig.lo, build, size), KEY(fig.hi, build, size)];
    const D = await Promise.all(keys.map((k) => this.drape(k))); if (id !== this.want) return false;      // a newer choice was made meanwhile
    const r = D.length ? await this.compute(D, fig, keys.length > 1 ? fig.f : 0, id) : null; if (id !== this.want && !r?.written) return false;   // (computed on the page: already written, so finished)
    // the body and the garment change together, in one frame
    this.setBody(fig); if (!D.length) this.original(); else this.apply(r);
    this.afterShape(); return true;
  }

  // what the solver reported for this body and size (quality.json, see work/sizing/quality.py); between two solved heights the worse one
  note() {
    const { h, build, size } = this.state; if (!this.Q || (h === null && size === "M")) return "";
    const H = this.J?.heights || [], k = h === null ? -1 : Math.min(H.length - 2, Math.max(0, Math.floor((h - H[0]) / (H[1] - H[0])))), keys = h === null ? [KEY(null, build, size)] : [KEY(H[k], build, size), KEY(H[k + 1], build, size)].filter((x, i) => { const f = (h - H[k]) / (H[1] - H[0]); return i === 0 ? f < 1 - 1e-6 : f > 1e-6; });
    const rank = { ok: 0, tight: 1, limit: 2, unreliable: 3 }, worst = keys.map((x) => this.Q[x]?.s || "ok").sort((x, y) => rank[y] - rank[x])[0];
    // Body girths, sleeve, shoulder and rib sizes are estimates, so the page never says a size is too small; it only warns.
    const T = "May fit tightly — based on estimated body measurements";
    return { ok: "", tight: T + ".", limit: T + ". The preview can't show this combination reliably.", unreliable: T + ". The preview can't show this combination reliably." }[worst] || "";
  }

  original() { const g = this.hoodie.geometry, a = g.attributes; a.skinIndex.array.set(this.o.si); a.skinWeight.array.set(this.o.sw); a.skinIndex.needsUpdate = a.skinWeight.needsUpdate = true; a.position.array.set(this.o.pos); a.normal.array.set(this.o.nor); a.color.array.set(this.o.col); for (const k of ["anc", "ancN", "ancI", "ancW"]) if (a[k]) a[k].array.set(this.o[k]); for (const k of ["position", "normal", "color", "anc", "ancN", "ancI", "ancW"]) if (a[k]) a[k].needsUpdate = true; this.X = null; }

  // the new garment shape for these drapes and this body: worked out in the worker (a result to put on), or here (written at once)
  async compute(D, fig, f, id) {
    const t0 = performance.now();
    if (this.worker) {
      const a = this.hoodie.geometry.attributes, tie = {}, seq = ++this.seq;
      for (const [k, n] of [["anc", "anc"], ["aN", "ancN"], ["aI", "ancI"], ["aW", "ancW"]]) if (a[n]) tie[k] = a[n].array.slice();
      const DD = D.map((x) => ({ d: x.d.slice(), ao: x.ao.slice() })), bufs = [...Object.values(tie).map((x) => x.buffer), ...DD.flatMap((x) => [x.d.buffer, x.ao.buffer])];
      // no answer within 15 s (a worker that stopped without an error): from now on computed here
      const m = await new Promise((res) => { this.waiting.set(seq, res); this.worker.postMessage({ type: "apply", id: this.id, seq, D: DD, fig, f, tie }, bufs);
        setTimeout(() => { if (this.waiting.has(seq)) { console.warn("fit worker: no answer"); this.local(); for (const [, r] of this.waiting) r(null); this.waiting.clear(); } }, 15000 * (+Q.get("fitslow") || 1)); });
      if (m) { this.stats.applies++; this.stats.ms = m.ms; this.stats.rt = performance.now() - t0; return m; }
      // the worker failed: computed here instead (local() has switched over)
    }
    // on the page: the click or slider is answered (a frame drawn) first; a choice made meanwhile replaces this one
    await new Promise((res) => { const t = setTimeout(res, 100); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); res(); }, 0)); });
    if (id !== this.want) return null;
    const g = this.hoodie.geometry, at = g.attributes, t1 = performance.now();
    this.core.apply(D, fig, f, { si: at.skinIndex.array, sw: at.skinWeight.array, P: at.position.array, NO: at.normal.array, C: at.color.array, anc: at.anc?.array, aN: at.ancN?.array, aI: at.ancI?.array, aW: at.ancW?.array });
    this.stats.applies++; this.stats.ms = performance.now() - t1; this.stats.rt = performance.now() - t0;
    return { written: true, X: this.core.X, W: this.core.W, near: this.core.near, lift: this.core.lift };
  }

  // put the computed shape on the garment (from the worker: its arrays copied in; computed here: already written)
  apply(r) {
    const at = this.hoodie.geometry.attributes, G = r.G;
    if (G) {
      at.skinIndex.array.set(G.si); at.skinWeight.array.set(G.sw); at.position.array.set(G.P); at.normal.array.set(G.NO);
      const C = at.color.array, m = at.position.count; for (let i = 0; i < m; i++) C[i * 4 + 2] = G.C[i * 4 + 2];
      for (const [k, n] of [["anc", "anc"], ["aN", "ancN"], ["aI", "ancI"], ["aW", "ancW"]]) if (G[k] && at[n]) at[n].array.set(G[k]);
    }
    this.X = r.X; this.W = r.W; this.near = r.near; this.lift = r.lift;
    at.skinIndex.needsUpdate = at.skinWeight.needsUpdate = true;
    for (const k of ["position", "normal", "color", "anc", "ancN", "ancI", "ancW"]) if (at[k]) at[k].needsUpdate = true;
  }

  afterShape() { (this.cloth || this.app.garment.cloth)?.reshape?.(); }
}
