// Approximate visual fit preview: the visitor's height and build, and any size of the garment on show (hoodie, T-shirt, long sleeve), on that body.
//   body     every bone has its own scale in the T-pose (legs, arms, torso, head, girth differ), so anatomy stays believable; the rig,
//            the idle and the relaxed hands are untouched. Nothing is scaled as a whole.
//   hoodie   every size is the same sewing pattern redrawn to that size's own measurements, hung on each body with a cloth solver
//            outside the browser (work/sizing). Its measurements never depend on the body. Between two solved heights the two drapes
//            are blended.
//   reset    the approved mannequin with the approved size M comes back exactly (original data, not a recomputation).
import * as THREE from "three";

const KEY = (h, b, s) => (h === null ? `orig_${s}` : `${h}_${b}_${s}`);

export class Fit {
  // one Fit per garment (its own mesh and drapes); the body (bone scales, hips and arms) is one for all of them, so a garment switch keeps it
  constructor(app, base, dir = "fit", mesh = null) {
    this.app = app; this.base = `${base}/${dir}`; this.mesh = mesh; this.cache = new Map(); this.state = { h: null, build: "average", size: "M" }; this.want = 0;
    this.B = app.fitBody ||= { fig: null, raw: { hips: new THREE.Vector3(), L: new THREE.Quaternion(), R: new THREE.Quaternion(), on: false } };
  }

  get hoodie() { return this.mesh || this.app.garment.hoodie; }
  get fig() { return this.B.fig; }
  set fig(v) { this.B.fig = v; }
  get raw() { return this.B.raw; }

  async load() {
    if (this.ready) return this.ready;
    return (this.ready = (async () => {
      const bin = (f) => fetch(`${this.base}/${f}.bin`).then((r) => { if (!r.ok) throw new Error(`${f}.bin ${r.status}`); return r.arrayBuffer(); });
      this.Q = await fetch(`${this.base}/quality.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
      const [j, buf, cb] = await Promise.all([fetch(`${this.base}/figs.json`).then((r) => { if (!r.ok) throw new Error(`figs.json ${r.status}`); return r.json(); }), bin("map"), bin("contact")]);
      const n = new Uint32Array(buf, 0, 1)[0], man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = (k, T) => new T(buf, 4 + n + man[k][0], man[k][1]);
      this.J = j; this.map = { n: man.n, m: man.m, XA: at("XA", Float32Array), F: at("F", Uint16Array), LT: at("LT", Uint16Array), LW: at("LW", Uint16Array), grp: at("grp", Uint32Array), rep: at("rep", Uint32Array), sb: at("sb", Uint8Array) };
      const g = this.hoodie.geometry; if (g.attributes.position.count !== man.m) throw new Error("fit data does not belong to this garment mesh");
      this.o = { pos: g.attributes.position.array.slice(), nor: g.attributes.normal.array.slice(), col: g.attributes.color.array.slice() }; for (const k of ["anc", "ancN", "ancI", "ancW"]) if (g.attributes[k]) this.o[k] = g.attributes[k].array.slice(); this.o.si = g.attributes.skinIndex.array.slice(); this.o.sw = g.attributes.skinWeight.array.slice();
      const cn = new Uint32Array(cb, 0, 1)[0], cm = JSON.parse(new TextDecoder().decode(new Uint8Array(cb, 4, cn))), ca = (k, T) => new T(cb, 4 + cn + cm[k][0], cm[k][1]);
      this.con = { ids: ca("ids", Uint32Array), nor: ca("nor", Int8Array), piece: ca("piece", Uint8Array), order: cm.order }; if (this.app.garment.meshes.Jeans.geometry.attributes.position.count !== cm.n) throw new Error("contact data does not belong to these jeans");
      this.prepareBody(); this.prepareContact(); this.prepareMap();
    })());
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

  // skinning matrices (column major 3x4) of the standing pose the drapes were made in
  standing(fig) {
    const { O, A0, W0, par, bones } = this.J, n = bones.length, A = new Array(n), w = new Array(n), out = new Float64Array(n * 12), mul = (M, v) => M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), sc = (S, v) => [S[0] * v[0], S[1] * v[1], S[2] * v[2]], one = [1, 1, 1], S = fig ? fig.S : bones.map(() => one), done = new Array(n).fill(false);
    const Q = (g) => { const a = THREE.MathUtils.degToRad(fig ? fig.deg : 0) * g, c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; }, QL = Q(1), QR = Q(-1), mm = (X, Y) => X.map((r) => [0, 1, 2].map((k) => r[0] * Y[0][k] + r[1] * Y[1][k] + r[2] * Y[2][k]));
    const go = (i) => { if (done[i]) return; const p = par[i], m = bones[i].match(/^(Left|Right)(Arm|ForeArm|Hand)/); A[i] = m ? mm(m[1] === "Left" ? QL : QR, A0[i]) : A0[i]; if (p < 0) w[i] = fig ? [W0[i][0] * fig.sl, W0[i][1] * fig.sl + fig.c, W0[i][2] * fig.sl] : W0[i]; else { go(p); const d = mul(A[p], sc(S[p], [0, 1, 2].map((k) => O[i][k] - O[p][k]))); w[i] = w[p].map((v, k) => v + d[k]); } done[i] = true; };
    for (let i = 0; i < n; i++) { go(i); const a = A[i].map((r) => sc(S[i], r)), t = mul(a, O[i]); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[i * 12 + c * 3 + r] = a[r][c]; for (let r = 0; r < 3; r++) out[i * 12 + 9 + r] = w[i][r] - t[r]; }
    const slot = this.hoodie.skeleton.bones.map((b) => this.ix[b.name] ?? 0); return { out, slot, w };
  }

  blend(M, si, sw, i, e) { e.fill(0); for (let k = 0; k < 4; k++) { const w = sw[i * 4 + k] / 255; if (!w) continue; const o = M.slot[si[i * 4 + k]] * 12; for (let c = 0; c < 12; c++) e[c] += w * M.out[o + c]; } }

  // ---- hoodie ----------------------------------------------------------------------------------------------------------------
  normals(X) {
    const { F, n } = this.map, N = new Float32Array(n * 3);
    for (let t = 0; t < F.length; t += 3) { const a = F[t] * 3, b = F[t + 1] * 3, c = F[t + 2] * 3, ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c]) { N[i] += x; N[i + 1] += y; N[i + 2] += z; } }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N;
  }

  // place on the cloth: the flat triangle, rounded by its corner directions (so folds stay round between the cloth points)
  on(X, N, i, o) {
    const { LT, LW } = this.map, A = LT[i * 3] * 3, B = LT[i * 3 + 1] * 3, K = LT[i * 3 + 2] * 3, w0 = LW[i * 2] / 65535, w1 = LW[i * 2 + 1] / 65535, w2 = 1 - w0 - w1, x = w0 * X[A] + w1 * X[B] + w2 * X[K], y = w0 * X[A + 1] + w1 * X[B + 1] + w2 * X[K + 1], z = w0 * X[A + 2] + w1 * X[B + 2] + w2 * X[K + 2];
    let cx = 0, cy = 0, cz = 0; const f = (V, w) => { const d = w * ((x - X[V]) * N[V] + (y - X[V + 1]) * N[V + 1] + (z - X[V + 2]) * N[V + 2]); cx -= d * N[V]; cy -= d * N[V + 1]; cz -= d * N[V + 2]; }; f(A, w0); f(B, w1); f(K, w2);
    o[0] = x + 0.7 * cx; o[1] = y + 0.7 * cy; o[2] = z + 0.7 * cz;
    let nx = w0 * N[A] + w1 * N[B] + w2 * N[K], ny = w0 * N[A + 1] + w1 * N[B + 1] + w2 * N[K + 1], nz = w0 * N[A + 2] + w1 * N[B + 2] + w2 * N[K + 2]; const l = Math.hypot(nx, ny, nz) || 1; o[3] = nx / l; o[4] = ny / l; o[5] = nz / l;
  }

  prepareMap() {         // the approved mesh in the standing pose, and how every point sits on the draped cloth
    const { m, n, F, LT, LW, XA } = this.map, M = this.standing(null), g = this.hoodie.geometry, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, e = new Float64Array(12), P = this.o.pos, NB = this.o.nor, o = new Float64Array(6);
    const NA = (this.NA = this.normals(XA)), off = (this.off = new Float32Array(m * 3)), nw = (this.nw = new Float32Array(m * 3));
    // sharp: 1 where the approved drape has a sharp fold; what was shaped or shaded there belongs to that fold, not to the cloth
    const sh = new Float32Array(n); for (let t = 0; t < F.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const A = F[t + a] * 3, B = F[t + b] * 3, d = 1 - (NA[A] * NA[B] + NA[A + 1] * NA[B + 1] + NA[A + 2] * NA[B + 2]); sh[F[t + a]] = Math.max(sh[F[t + a]], d); sh[F[t + b]] = Math.max(sh[F[t + b]], d); }
    for (let k = 0; k < 2; k++) { const c = sh.slice(); for (let i = 0; i < n; i++) for (const j of this.nb[i]) sh[i] = Math.max(sh[i], c[j] * 0.8); }
    this.sharp = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      this.blend(M, si, sw, i, e); this.on(XA, NA, i, o); const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      for (let r = 0; r < 3; r++) { off[i * 3 + r] = e[r] * x + e[3 + r] * y + e[6 + r] * z + e[9 + r] - o[r]; nw[i * 3 + r] = e[r] * NB[i * 3] + e[3 + r] * NB[i * 3 + 1] + e[6 + r] * NB[i * 3 + 2]; }
      const s = Math.max(sh[LT[i * 3]], sh[LT[i * 3 + 1]], sh[LT[i * 3 + 2]]), t = Math.min(1, Math.max(0, (s - 0.12) / 0.25)); this.sharp[i] = t * t * (3 - 2 * t);
      const h = off[i * 3] * o[3] + off[i * 3 + 1] * o[4] + off[i * 3 + 2] * o[5], q = [0, 1, 2].map((r) => off[i * 3 + r] - h * o[3 + r]), l = Math.hypot(...q), lim = 0.0022, kp = l > lim ? lim / l : 1, hh = this.sharp[i] > 0.5 ? Math.max(-0.0032, Math.min(0.0008, h)) : h;      // in a sharp fold only the cloth's own thickness is kept
      if (this.sharp[i] > 0) for (let r = 0; r < 3; r++) off[i * 3 + r] = off[i * 3 + r] * (1 - this.sharp[i]) + (hh * o[3 + r] + q[r] * kp) * this.sharp[i];
    }
  }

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
    const { F } = this.map, nb = Array.from({ length: this.map.n }, () => new Set()); for (let t = 0; t < F.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { nb[F[t + a]].add(F[t + b]); nb[F[t + b]].add(F[t + a]); } this.nb = nb.map((s) => [...s]);
  }

  // nearest contact point of every cloth point in the standing pose; cloth that lies too deep is lifted to 5 mm (spread evenly)
  touch(X, M) {
    const c = this.c, n = this.map.n, e = new Float64Array(12), P = (c.P ||= new Float32Array(c.n * 3)), D = (c.D ||= new Float32Array(c.n * 3)), cell = 0.02, H = [new Map(), new Map(), new Map()], key = (x, y, z) => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
    const m = { out: M.out, slot: M.slot };
    for (let o = 0; o < c.n; o++) { if (c.kind[o] === 9) continue; this.blend(m, c.i, c.w, o, e); for (let r = 0; r < 3; r++) { P[o * 3 + r] = e[r] * c.p[o * 3] + e[3 + r] * c.p[o * 3 + 1] + e[6 + r] * c.p[o * 3 + 2] + e[9 + r]; D[o * 3 + r] = e[r] * c.d[o * 3] + e[3 + r] * c.d[o * 3 + 1] + e[6 + r] * c.d[o * 3 + 2]; } const l = Math.hypot(D[o * 3], D[o * 3 + 1], D[o * 3 + 2]) || 1; D[o * 3] /= l; D[o * 3 + 1] /= l; D[o * 3 + 2] /= l;
      const h = H[c.kind[o] < 2 ? 0 : c.kind[o] - 1], k = key(P[o * 3], P[o * 3 + 1], P[o * 3 + 2]), a = h.get(k); if (a) a.push(o); else h.set(k, [o]); }
    const near = (this.near ||= new Int32Array(n));
    const find = () => { for (let i = 0; i < n; i++) { const g = this.pk[i]; near[i] = -1; if (!g) continue; const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2]; let b = g > 1 ? 0.07 * 0.07 : 0.04 * 0.04; for (let R = 0; R < 2; R++) { for (let dx = -R - 1; dx <= R + 1; dx++) for (let dy = -R - 1; dy <= R + 1; dy++) for (let dz = -R - 1; dz <= R + 1; dz++) { const a = H[g - 1].get(key(x + dx * cell, y + dy * cell, z + dz * cell)); if (a) for (const o of a) { const d = (P[o * 3] - x) ** 2 + (P[o * 3 + 1] - y) ** 2 + (P[o * 3 + 2] - z) ** 2; if (d < b) { b = d; near[i] = o; } } } if (near[i] >= 0) break; } } };
    find();
    for (let round = 0; round < 3; round++) {
      let any = 0; const U = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const o = near[i]; if (o < 0) continue; const h = (X[i * 3] - P[o * 3]) * D[o * 3] + (X[i * 3 + 1] - P[o * 3 + 1]) * D[o * 3 + 1] + (X[i * 3 + 2] - P[o * 3 + 2]) * D[o * 3 + 2], want = c.kind[o] ? 0.0035 : 0.0055, q = want - h; if (q > 0 && q < 0.03) { any = Math.max(any, q); for (let r = 0; r < 3; r++) U[i * 3 + r] = D[o * 3 + r] * q; } }
      if (any < 4e-4) break;
      let S = U; for (let it = 0; it < 5; it++) { const T = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = this.nb[i]; let x = 0, y = 0, z = 0; for (const j of a) { x += S[j * 3]; y += S[j * 3 + 1]; z += S[j * 3 + 2]; } const l = a.length || 1; T[i * 3] = x / l; T[i * 3 + 1] = y / l; T[i * 3 + 2] = z / l; } S = T; for (let i = 0; i < n * 3; i++) if (Math.abs(U[i]) > Math.abs(S[i])) S[i] = U[i]; }
      for (let i = 0; i < n * 3; i++) X[i] += S[i]; this.lift = any;
    }
    find();
  }

  drape(key) {
    if (!this.cache.has(key)) { const p = fetch(`${this.base}/${key}.bin`).then((r) => { if (!r.ok) throw new Error(`${key}.bin ${r.status}`); return r.arrayBuffer(); }).then((b) => ({ d: new Int16Array(b, 0, this.map.n * 3), ao: new Uint8Array(b, this.map.n * 6, this.map.n) })); p.catch(() => this.cache.delete(key)); this.cache.set(key, p); if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value); }
    return this.cache.get(key);
  }

  async set(next) {
    this.app.input?.cancel?.();                                  // a new body or size: any drag in progress is let go first
    Object.assign(this.state, next); const { h, build, size } = this.state, id = ++this.want;
    if (h === null && size === "M" && !this.ready && !this.B.fig) return true;           // the approved version, nothing to load
    await this.load();
    const fig = h === null ? null : this.figure(h, build), keys = h === null ? (size === "M" ? [] : [KEY(null, build, size)]) : fig.f < 1e-6 ? [KEY(fig.lo, build, size)] : fig.f > 1 - 1e-6 ? [KEY(fig.hi, build, size)] : [KEY(fig.lo, build, size), KEY(fig.hi, build, size)];
    const D = await Promise.all(keys.map((k) => this.drape(k))); if (id !== this.want) return false;      // a newer choice was made meanwhile
    this.setBody(fig); if (!D.length) this.original(); else this.apply(D, fig, keys.length > 1 ? fig.f : 0);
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

  apply(D, fig, f) {
    const { n, m, XA, LT, LW, sb } = this.map, oA = new Float64Array(6), oB = new Float64Array(6), q = 0.5 / 32767, X = new Float32Array(n * 3), ao = new Float32Array(n), [a, b] = [D[0], D[1] || D[0]];
    for (let i = 0; i < n * 3; i++) X[i] = XA[i] + (a.d[i] + (b.d[i] - a.d[i]) * f) * q; for (let i = 0; i < n; i++) ao[i] = (a.ao[i] + (b.ao[i] - a.ao[i]) * f - 128) / 127;
    const M = this.standing(fig); this.touch(X, M);
    this.X = X; const N = this.normals(X), NA = this.NA, g = this.hoodie.geometry, at = g.attributes, si = at.skinIndex.array, sw = at.skinWeight.array, P = at.position.array, NO = at.normal.array, C = at.color.array, e = new Float64Array(12);
    const W = (this.W ||= new Float32Array(m * 3)), NW = (this.NW ||= new Float32Array(m * 3)), c = this.c, anc = at.anc?.array, aN = at.ancN?.array, aI = at.ancI?.array, aW = at.ancW?.array;
    for (let i = 0; i < m; i++) {
      this.on(XA, NA, i, oA); this.on(X, N, i, oB);
      // the smallest turn that carries the old cloth direction onto the new one, for thickness, seams and shading
      const ax = oA[3], ay = oA[4], az = oA[5], bx = oB[3], by = oB[4], bz = oB[5];
      const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, dt = ax * bx + ay * by + az * bz, k = dt > -0.95 ? 1 / (1 + dt) : 0;
      const turn = (S, O) => { const x = S[i * 3], y = S[i * 3 + 1], z = S[i * 3 + 2], c = (cx * x + cy * y + cz * z) * k; O[i * 3] = dt * x + cy * z - cz * y + cx * c; O[i * 3 + 1] = dt * y + cz * x - cx * z + cy * c; O[i * 3 + 2] = dt * z + cx * y - cy * x + cz * c; };
      turn(this.off, W); turn(this.nw, NW); const sp = this.sharp[i];
      for (let r = 0; r < 3; r++) W[i * 3 + r] += oB[r];
      if (sp > 0) { const sg = NW[i * 3] * bx + NW[i * 3 + 1] * by + NW[i * 3 + 2] * bz < 0 ? -1 : 1; NW[i * 3] += (sg * bx - NW[i * 3]) * sp; NW[i * 3 + 1] += (sg * by - NW[i * 3 + 1]) * sp; NW[i * 3 + 2] += (sg * bz - NW[i * 3 + 2]) * sp; }
      const w0 = LW[i * 2] / 65535, w1 = LW[i * 2 + 1] / 65535, w2 = 1 - w0 - w1, ad = w0 * ao[LT[i * 3]] + w1 * ao[LT[i * 3 + 1]] + w2 * ao[LT[i * 3 + 2]], a0 = (w0 * sb[LT[i * 3]] + w1 * sb[LT[i * 3 + 1]] + w2 * sb[LT[i * 3 + 2]]) / 255, v0 = this.o.col[i * 4 + 2] / 255 + ad, tt = Math.max(sp, Math.min(1, Math.abs(ad) * 3));
      C[i * 4 + 2] = Math.max(0, Math.min(255, 255 * (v0 + (a0 + ad - v0) * tt)));
    }
    this.join(W, NW); this.sleeves(W, M); at.skinIndex.needsUpdate = at.skinWeight.needsUpdate = true;
    for (let i = 0; i < m; i++) {
      this.blend(M, si, sw, i, e);
      const x = W[i * 3] - e[9], y = W[i * 3 + 1] - e[10], z = W[i * 3 + 2] - e[11], c0 = e[4] * e[8] - e[7] * e[5], c1 = e[7] * e[2] - e[1] * e[8], c2 = e[1] * e[5] - e[4] * e[2], d = 1 / (e[0] * c0 + e[3] * c1 + e[6] * c2);
      const i00 = c0 * d, i01 = (e[6] * e[5] - e[3] * e[8]) * d, i02 = (e[3] * e[7] - e[6] * e[4]) * d, i10 = c1 * d, i11 = (e[0] * e[8] - e[6] * e[2]) * d, i12 = (e[6] * e[1] - e[0] * e[7]) * d, i20 = c2 * d, i21 = (e[3] * e[2] - e[0] * e[5]) * d, i22 = (e[0] * e[4] - e[3] * e[1]) * d;
      P[i * 3] = i00 * x + i01 * y + i02 * z; P[i * 3 + 1] = i10 * x + i11 * y + i12 * z; P[i * 3 + 2] = i20 * x + i21 * y + i22 * z;
      const u = NW[i * 3], v = NW[i * 3 + 1], w = NW[i * 3 + 2], nx = i00 * u + i01 * v + i02 * w, ny = i10 * u + i11 * v + i12 * w, nz = i20 * u + i21 * v + i22 * w, l = Math.hypot(nx, ny, nz) || 1; NO[i * 3] = nx / l; NO[i * 3 + 1] = ny / l; NO[i * 3 + 2] = nz / l;
      // the tie to the body never asks for more room than this drape has when standing
      if (anc) {
        const w0 = LW[i * 2], w1 = LW[i * 2 + 1], w2 = 65535 - w0 - w1, v = LT[i * 3 + (w0 >= w1 && w0 >= w2 ? 0 : w1 >= w2 ? 1 : 2)], o = this.near[v], t = i * 4;
        if (o < 0) { anc[t + 3] = -1; continue; }
        aN[t + 3] = this.o.ancN[t + 3]; if (c.kind[o] === 2 || c.kind[o] === 3) { let fs = 0; for (let r = 0; r < 4; r++) if (this.fore[si[t + r]]) fs += sw[t + r]; aN[t + 3] = Math.round(this.o.ancN[t + 3] * (1 - Math.min(1, fs / 255 / 0.5))); }      // dragged arm: on the forearm the cloth stays outside the skin
        const h = (W[i * 3] - c.P[o * 3]) * c.D[o * 3] + (W[i * 3 + 1] - c.P[o * 3 + 1]) * c.D[o * 3 + 1] + (W[i * 3 + 2] - c.P[o * 3 + 2]) * c.D[o * 3 + 2];
        anc[t + 3] = Math.max(-0.02, Math.min(0.0045, h)); for (let r = 0; r < 3; r++) { anc[t + r] = c.p[o * 3 + r]; aN[t + r] = Math.round(c.d[o * 3 + r] * 127); } for (let r = 0; r < 4; r++) { aI[t + r] = c.i[o * 4 + r]; aW[t + r] = c.w[o * 4 + r]; }
      }
    }
    for (const k of ["position", "normal", "color", "anc", "ancN", "ancI", "ancW"]) if (at[k]) at[k].needsUpdate = true;
  }

  // The sleeve bends where it lies on this arm: cloth that hangs elsewhere along the arm than in the approved drape gets the share of
  // upper arm, forearm and hand that belongs to its new place (what it had there, plus the change along the arm).
  sleeves(W, M) {
    const { m } = this.map, g = this.hoodie.geometry.attributes, si = g.skinIndex.array, sw = g.skinWeight.array, { si: oi, sw: ow } = this.o, nm = this.hoodie.skeleton.bones.map((b) => b.name), e = new Float64Array(12), J = (T, n) => T.w[this.ix[n]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], uni = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, add = (a, b) => a.map((v, k) => v + b[k]);
    const axes = (T) => ["Left", "Right"].map((s) => { const A = J(T, s + "Arm"), E = J(T, s + "ForeArm"), H = J(T, s + "Hand"), u = uni(sub(E, A)), f = uni(sub(H, E)); return [[E, uni(add(u, f))], [H, f]]; });
    const along = (ax, x, y, z) => (x - ax[0][0]) * ax[1][0] + (y - ax[0][1]) * ax[1][1] + (z - ax[0][2]) * ax[1][2];
    this.fore ||= nm.map((n) => /^(Left|Right)(ForeArm|Hand)/.test(n)); if (!this.sl) {      // learned once from the approved hoodie: share as a function of the distance past the elbow / the wrist
      const side = nm.map((n) => /^Left(Arm|ForeArm|Hand)/.test(n) ? 0 : /^Right(Arm|ForeArm|Hand)/.test(n) ? 1 : -1), seg = nm.map((n) => /^(Left|Right)Arm/.test(n) ? 0 : /^(Left|Right)ForeArm/.test(n) ? 1 : 2), M0 = this.standing(null), ax = axes(M0), P = this.o.pos, ids = [], s0 = [], sh = [], BN = 161, st = 0.005, acc = [0, 1].map(() => [new Float64Array(BN), new Float64Array(BN)]);
      for (let i = 0; i < m; i++) {
        let t = [0, 0, 0], sd = -1, best = 0, all = 0; for (let k = 0; k < 4; k++) { const b = oi[i * 4 + k], w = ow[i * 4 + k]; all += w; if (side[b] >= 0 && w) { t[seg[b]] += w; if (w > best) { best = w; sd = side[b]; } } } const tot = t[0] + t[1] + t[2]; if (sd < 0 || tot < 0.15 * all) continue;
        this.blend(M0, oi, ow, i, e); const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], p = [0, 1, 2].map((r) => e[r] * x + e[3 + r] * y + e[6 + r] * z + e[9 + r]), a = along(ax[sd][0], ...p), b = along(ax[sd][1], ...p), f = (t[1] + t[2]) / tot, h = t[1] + t[2] > 0 ? t[2] / (t[1] + t[2]) : 0;
        ids.push(i, sd); s0.push(a, b); sh.push(f, h); for (const [q, v, u] of [[0, a, f], [1, b, h]]) { if (q === 1 && t[1] + t[2] < 0.3 * tot) continue; const j = Math.round(v / st) + 80; if (j >= 0 && j < BN) { acc[q][0][j] += u; acc[q][1][j]++; } }
      }
      const curve = acc.map(([a, n]) => { const c = new Float64Array(BN); let last = 0; for (let j = 0; j < BN; j++) { last = n[j] > 5 ? Math.max(last, a[j] / n[j]) : last; c[j] = last; } for (let r = 0; r < 4; r++) { const d = c.slice(); for (let j = 1; j < BN - 1; j++) c[j] = (d[j - 1] + 2 * d[j] + d[j + 1]) / 4; } return c; });
      const LB = ["Left", "Right"].map((s) => ["Arm", "ForeArm", "Hand"].map((n) => nm.indexOf(s + n)));
      this.sl = { ids, s0, sh, curve, side, seg, LB, at: (q, v) => { const u = Math.min(BN - 1.001, Math.max(0, v / st + 80)), j = Math.floor(u); return curve[q][j] + (curve[q][j + 1] - curve[q][j]) * (u - j); } };
    }
    si.set(oi); sw.set(ow); const { ids, s0, sh, side, seg, LB } = this.sl, ax = axes(M);
    for (let q = 0; q < ids.length; q += 2) {
      const i = ids[q], sd = ids[q + 1], f0 = sh[q], h0 = sh[q + 1], x = W[i * 3], y = W[i * 3 + 1], z = W[i * 3 + 2], f = Math.min(1, Math.max(0, f0 + this.sl.at(0, along(ax[sd][0], x, y, z)) - this.sl.at(0, s0[q]))), h = Math.min(1, Math.max(0, h0 + this.sl.at(1, along(ax[sd][1], x, y, z)) - this.sl.at(1, s0[q + 1])));
      if (Math.abs(f - f0) < 0.004 && Math.abs(h - h0) < 0.004) continue;
      const G = new Map(), t = [0, 0, 0]; let all = 0, tot = 0; for (let k = 0; k < 4; k++) { const b = oi[i * 4 + k], w = ow[i * 4 + k]; if (!w) continue; all += w; if (side[b] === sd) { t[seg[b]] += w; tot += w; } else G.set(b, w); }
      const want = [tot * (1 - f), tot * f * (1 - h), tot * f * h]; for (let k = 0; k < 4; k++) { const b = oi[i * 4 + k], w = ow[i * 4 + k]; if (w && side[b] === sd) G.set(b, (G.get(b) || 0) + w * (t[seg[b]] ? want[seg[b]] / t[seg[b]] : 0)); } for (let c = 0; c < 3; c++) if (!t[c] && want[c] > 0) G.set(LB[sd][c], (G.get(LB[sd][c]) || 0) + want[c]);
      const L = [...G].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = L.reduce((a, v) => a + v[1], 0); let left = 255; for (let k = 3; k >= 0; k--) { const w = k < L.length ? k === 0 ? left : Math.round((255 * L[k][1]) / sum) : 0; si[i * 4 + k] = k < L.length ? L[k][0] : 0; sw[i * 4 + k] = w; left -= w; }
    }
  }

  join(W, NW) {        // points sharing one place (seams) stay together
    const { grp, rep } = this.map, s = (this.js ||= new Map()); s.clear();
    for (let k = 0; k < grp.length; k++) { const r = rep[k], i = grp[k]; let c = s.get(r); if (!c) s.set(r, (c = [0, 0, 0, 0])); c[0] += W[i * 3]; c[1] += W[i * 3 + 1]; c[2] += W[i * 3 + 2]; c[3]++; }
    for (let k = 0; k < grp.length; k++) { const c = s.get(rep[k]), i = grp[k]; W[i * 3] = c[0] / c[3]; W[i * 3 + 1] = c[1] / c[3]; W[i * 3 + 2] = c[2] / c[3]; }
  }

  afterShape() { (this.cloth || this.app.garment.cloth)?.reshape?.(); }
}
