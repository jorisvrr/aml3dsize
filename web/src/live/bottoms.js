// AML trousers (washed black denim, black straight-leg sweatpants) in place of the blue jeans. Each is the cloth of its own simulation
// (work/collection/trousers: pattern from the AML chart → drape on the body → texport.py), shown as it was solved for this body and size:
//   mesh.bin   the welded cloth, texture layout, print space, skin weights (the 8 nearest body points, smoothed)
//   <key>.bin  the solved drape of one body x size (int16 offsets from the base drape), in the standing pose of work/sizing/figs.json
// A drape is turned into bind space with the very standing matrices the hoodie uses (fit.js standing / blend), so trousers, body and top
// always agree, also between two solved heights (the two drapes and the two figures blended, as for the hoodie). Not simulated live: the
// trousers follow the idle with their skin; hems and openings keep their solved shape.
import * as THREE from "three";
import { vfetch } from "./asset.js";
import { cottonMaterial, denimMaterial, setLook, setPrints, texturesReady, uploadTextures } from "./textile.js";
import { addInterior } from "./interior.js";
import { Construction } from "./construction.js";

const KEY = (h, b, s) => (h === null ? `orig_${s}` : `${h}_${b}_${s}`);

// per trouser: material, prints (placed by texport.py in pattern metres from the AML measuring-diagram photos), inside colours
const LOOK = {
  denim: { name: "denim_r2", inside: { inner: 0x26272a, fold: 0x1e1f22 } },
  sweat: { name: "sweat_r1", look: "sweatBlack", inside: { inner: 0x1b1b1d, fold: 0x161618 } },
};

// ?trousers=fine: the fine-mesh test of the denim (lower leg meshed at 5 mm, 7 Dec 2026; trousers/denim_fine, W28 at 188 and 170 only);
// without it the shown denim. Same material, maps and construction; only the mesh and its drapes differ.
// ?trousers=regress: the shoe-contact regression fixture (trousers/sweat_regress: the rejected 7 Dec drape with its front hems behind the
// tongues, sweatpants M at 188 only), the negative control of scripts/shoe-check.mjs; never on the product page itself
const DIR = (kind) => { const v = new URLSearchParams(location.search).get("trousers"); return kind === "denim" && v === "fine" ? "denim_fine" : kind === "sweat" && v === "regress" ? "sweat_regress" : kind; };

export class Bottoms {
  constructor(app, base, scene) { this.app = app; this.scene = scene; this.base = `${base}/trousers`; this.items = {}; this.done = {}; this.kind = null; this.want = 0; this.cache = new Map(); }

  async load(kind) {
    if (this.items[kind]) return this.items[kind];
    return (this.items[kind] = (async () => {
      const buf = await vfetch(`${this.base}/${DIR(kind)}/mesh.bin`).then((r) => { if (!r.ok) throw new Error(`trousers ${kind} ${r.status}`); return r.arrayBuffer(); });
      const hl = new Uint32Array(buf, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), o = 4 + hl, B = (k, T) => new T(buf, o + H.blobs[k][0], H.blobs[k][1]);
      const n = H.n, m = H.m, X0 = B("X0", Float32Array), inv = B("inv", H.big ? Uint32Array : Uint16Array), F = B("F", H.bigm ? Uint32Array : Uint16Array), uv = B("uv", Float32Array), pr = B("pr", Float32Array), si = B("si", Uint8Array), sw = B("sw", Uint8Array), col = B("col", Uint8Array);
      const g0 = this.app.garment, sk = g0.tmpl.skeleton, names = sk.bones.map((b) => b.name), map = H.bones.map((b) => names.indexOf(b));
      // welded skin (n) on the shared skeleton's numbering; render points (m) take their welded point's skin
      const wsi = new Uint16Array(n * 4); for (let i = 0; i < n * 4; i++) { const b = map[si[i]]; if (b < 0 && sw[i]) throw new Error(`trousers: bone ${H.bones[si[i]]} missing`); wsi[i] = Math.max(0, b); }
      const g = new THREE.BufferGeometry(), RS = new Uint16Array(m * 4), RW = new Uint8Array(m * 4);
      for (let j = 0; j < m; j++) for (let k = 0; k < 4; k++) { RS[j * 4 + k] = wsi[inv[j] * 4 + k]; RW[j * 4 + k] = sw[inv[j] * 4 + k]; }
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(m * 3), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(m * 3), 3));
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("uv1", new THREE.BufferAttribute(pr, 2));
      g.setAttribute("color", new THREE.BufferAttribute(col, 4, true));
      g.setAttribute("skinIndex", new THREE.BufferAttribute(RS, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(RW, 4, true));
      g.setIndex(new THREE.BufferAttribute(F, 1));
      const L = LOOK[kind], R = this.app.renderer, mat = kind === "denim"
        ? denimMaterial(R, g0.base, H.atlas_m, { name: L.name, prints: true, blue: [0.3, 0.3, 0.3], paleC: [0.11, 0.11, 0.115], pale: 0.05, thread: [0.2, 0.2, 0.2], ink: [0.8, 0.79, 0.76], detail: "detail_denim6", detailM: 0.254 })
        : cottonMaterial(R, g0.base, H.atlas_m, L.name);
      // AML denim: the wash is in its own base map (denim_r1_base, tmaps.py); the shared photo detail only adds the weave, not its
      // larger cloudy tone (which read as a grey haze over the whole leg)
      if (kind === "denim") { const u = mat.userData.u; u.uFr.value = 0.02; u.uDet.value = 0.8; }
      if (L.look) setLook(mat, L.look);
      setPrints(mat, H.prints || []);
      mat.shadowSide = THREE.FrontSide;
      const mesh = new THREE.SkinnedMesh(g, mat); mesh.name = `Trousers_${kind}`;
      mesh.position.copy(g0.tmpl.position); mesh.quaternion.copy(g0.tmpl.quaternion); mesh.scale.copy(g0.tmpl.scale);
      mesh.bind(sk, g0.tmpl.bindMatrix); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      // welded neighbours for normals
      const it = { kind, H, n, m, X0, inv, F, wsi, sw, mesh, state: null };
      it.FW = new Uint32Array(F.length); for (let i = 0; i < F.length; i++) it.FW[i] = inv[F[i]];
      await this.place(it, null, H.base.slice(5), null);              // the base drape on the demo body, so the mesh exists before any choice
      it.inside = addInterior(mesh, { maxY: 0.3, hemY: 0.2, band: kind === "denim" ? 0.032 : 0.04, ...L.inside, name: "inside" });
      it.con = new Construction(it);                                  // waistband / hem thickness, belt loops, button as geometry
      await texturesReady(mat);
      if (!new URLSearchParams(location.search).has("texonce")) await uploadTextures(R, mesh);
      await R.compileAsync?.(mesh, this.app.camera, this.app.scene).catch(() => {});
      this.done[kind] = it; return it;
    })().catch((e) => { delete this.items[kind]; throw e; }));
  }

  drape(kind, key) {
    const id = `${DIR(kind)}/${key}`;
    if (!this.cache.has(id)) { const p = vfetch(`${this.base}/${id}.bin`).then((r) => { if (!r.ok) throw new Error(`${id}.bin ${r.status}`); return r.arrayBuffer(); }).then((b) => new Int16Array(b)); p.catch(() => this.cache.delete(id)); this.cache.set(id, p); if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value); }
    return this.cache.get(id);
  }

  // the Fit of the top on show: same figures and standing matrices for every garment
  fitter() { return this.app.fit || this.scene.fitFor(this.app.garment.kind) || this.scene.fitFor("hoodie"); }

  // which drapes exist for this body / size (exported ones; between two heights both must exist)
  keys(it, h, build, size, fig) {
    if (h === null) return [KEY(null, build, size)];
    return fig.f < 1e-6 ? [KEY(fig.lo, build, size)] : fig.f > 1 - 1e-6 ? [KEY(fig.hi, build, size)] : [KEY(fig.lo, build, size), KEY(fig.hi, build, size)];
  }
  has(kind, h, build, size) {
    const it = this.done[kind]; if (!it) return true; const Q = it.H.quality, f = this.fitter();
    if (h === null) return !!Q[KEY(null, build, size)];
    const J = f?.J; if (!J) return true; const fig = f.figure(h, build); return this.keys(it, h, build, size, fig).every((k) => Q[k]);
  }

  async place(it, h, size, build) {
    const f = this.fitter(); await f.load();
    const fig = h === null ? null : f.figure(h, build), keys = this.keys(it, h, build, size, fig);
    const D = await Promise.all(keys.map((k) => this.drape(it.kind, k)));
    const { n, m, X0, inv, FW, wsi, sw } = it, q = it.H.q, a = D[0], b = D[1] || D[0], t = keys.length > 1 ? fig.f : 0, X = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) X[i] = X0[i] + (a[i] + (b[i] - a[i]) * t) * q;
    const M = f.standing(fig); it.clear = this.clear(it, X, f, M);
    // normals of the drape (welded: no lines at the seams)
    const N = new Float32Array(n * 3);
    for (let k = 0; k < FW.length; k += 3) { const A = FW[k] * 3, Bq = FW[k + 1] * 3, C = FW[k + 2] * 3, ux = X[Bq] - X[A], uy = X[Bq + 1] - X[A + 1], uz = X[Bq + 2] - X[A + 2], vx = X[C] - X[A], vy = X[C + 1] - X[A + 1], vz = X[C + 2] - X[A + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const v of [A, Bq, C]) { N[v] += nx; N[v + 1] += ny; N[v + 2] += nz; } }
    // standing → bind space (inverse of the blended skinning matrix of every point), as fit.js does for the hoodie
    const e = new Float64Array(12), P = new Float32Array(n * 3), NB = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      f.blend(M, wsi, sw, i, e);
      const x = X[i * 3] - e[9], y = X[i * 3 + 1] - e[10], z = X[i * 3 + 2] - e[11], c0 = e[4] * e[8] - e[7] * e[5], c1 = e[7] * e[2] - e[1] * e[8], c2 = e[1] * e[5] - e[4] * e[2], d = 1 / (e[0] * c0 + e[3] * c1 + e[6] * c2);
      const i00 = c0 * d, i01 = (e[6] * e[5] - e[3] * e[8]) * d, i02 = (e[3] * e[7] - e[6] * e[4]) * d, i10 = c1 * d, i11 = (e[0] * e[8] - e[6] * e[2]) * d, i12 = (e[6] * e[1] - e[0] * e[7]) * d, i20 = c2 * d, i21 = (e[3] * e[2] - e[0] * e[5]) * d, i22 = (e[0] * e[4] - e[3] * e[1]) * d;
      P[i * 3] = i00 * x + i01 * y + i02 * z; P[i * 3 + 1] = i10 * x + i11 * y + i12 * z; P[i * 3 + 2] = i20 * x + i21 * y + i22 * z;
      const u = N[i * 3], v = N[i * 3 + 1], w = N[i * 3 + 2], nx = i00 * u + i01 * v + i02 * w, ny = i10 * u + i11 * v + i12 * w, nz = i20 * u + i21 * v + i22 * w, l = Math.hypot(nx, ny, nz) || 1;
      NB[i * 3] = nx / l; NB[i * 3 + 1] = ny / l; NB[i * 3 + 2] = nz / l;
    }
    const at = it.mesh.geometry.attributes, PO = at.position.array, NO = at.normal.array;
    for (let j = 0; j < m; j++) { const w = inv[j] * 3; PO[j * 3] = P[w]; PO[j * 3 + 1] = P[w + 1]; PO[j * 3 + 2] = P[w + 2]; NO[j * 3] = NB[w]; NO[j * 3 + 1] = NB[w + 1]; NO[j * 3 + 2] = NB[w + 2]; }
    at.position.needsUpdate = at.normal.needsUpdate = true; it.mesh.geometry.computeBoundingSphere();
    // standing positions / normals of the drape, and standing -> bind for one point with the skin of welded point w (construction.js:
    // the cords hang under gravity in the standing pose, then go into bind space like the cloth point they lie on)
    it.Xs = X; it.Ns = N;
    it.toBind = (p, w, dir = false) => {
      f.blend(M, wsi, sw, w, e); const x = p[0] - (dir ? 0 : e[9]), y = p[1] - (dir ? 0 : e[10]), z = p[2] - (dir ? 0 : e[11]), c0 = e[4] * e[8] - e[7] * e[5], c1 = e[7] * e[2] - e[1] * e[8], c2 = e[1] * e[5] - e[4] * e[2], d = 1 / (e[0] * c0 + e[3] * c1 + e[6] * c2);
      const r = [c0 * d * x + (e[6] * e[5] - e[3] * e[8]) * d * y + (e[3] * e[7] - e[6] * e[4]) * d * z, c1 * d * x + (e[0] * e[8] - e[6] * e[2]) * d * y + (e[6] * e[1] - e[0] * e[7]) * d * z, c2 * d * x + (e[3] * e[2] - e[0] * e[5]) * d * y + (e[0] * e[4] - e[3] * e[1]) * d * z];
      if (!dir) return r; const l = Math.hypot(r[0], r[1], r[2]) || 1; return [r[0] / l, r[1] / l, r[2] / l];
    };
    it.P = P; it.N = NB; it.con?.update();
    it.state = { h, size, build }; return true;
  }

  // Clearance from the body on show. The drapes were solved against the collision skin (the mannequin voxel-remeshed at 6 mm), which lies
  // up to a millimetre or two inside the mannequin in places; where a tight band sits 1.5 mm off that skin, the mannequin's own (coarser)
  // faces came out through the cloth between cloth points (W28 at the hip, 7 Dec 2026). As Fit.touch() does for the tops: in the standing
  // pose, every cloth point is kept at least CLEAR off the nearest skin point under the trousers (torso and legs, not the arms or hands),
  // measured along that point's normal; only shallow corrections (under 1 cm, deeper means the match is across a fold), spread over the
  // neighbours so no dent or ridge appears. The cloth is moved out, never the body hidden; the shift is reported (it.clear) and small.
  clear(it, X, f, M) {
    const c = f.c, CLEAR = 0.0025, t0 = performance.now(); if (!c) return null;
    const { n, FW } = it, e = new Float64Array(12), cell = 0.02, key = (x, y, z) => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
    const NB = (it.nbW ||= (() => { const s = Array.from({ length: n }, () => new Set()); for (let t = 0; t < FW.length; t += 3) for (const [u, v] of [[0, 1], [1, 2], [2, 0]]) { s[FW[t + u]].add(FW[t + v]); s[FW[t + v]].add(FW[t + u]); } return s.map((x) => [...x]); })());
    const P = [], D = [], H = new Map();
    for (let o = 0; o < c.n; o++) {
      if (c.kind[o] !== 1 && c.kind[o] !== 9) continue;                     // torso and legs (kind 0 = the blue jeans, 2 / 3 = arms and hands)
      f.blend(M, c.i, c.w, o, e); const p = [0, 1, 2].map((r) => e[r] * c.p[o * 3] + e[3 + r] * c.p[o * 3 + 1] + e[6 + r] * c.p[o * 3 + 2] + e[9 + r]); if (p[1] < 0.3) continue;     // not the lower legs: the hems rest on the shoes, which the drape solved (shoe contact is not redone here)
      const d = [0, 1, 2].map((r) => e[r] * c.d[o * 3] + e[3 + r] * c.d[o * 3 + 1] + e[6 + r] * c.d[o * 3 + 2]), l = Math.hypot(...d) || 1, k = P.length;
      P.push(p); D.push(d.map((x) => x / l)); const h = key(...p), a = H.get(h); if (a) a.push(k); else H.set(h, [k]);
    }
    const X1 = X.slice();
    for (let round = 0; round < 3; round++) {
      const U = new Float32Array(n * 3); let any = 0;
      for (let i = 0; i < n; i++) {
        const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2]; let b = 0.03 * 0.03, o = -1;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const a = H.get(key(x + dx * cell, y + dy * cell, z + dz * cell)); if (a) for (const k of a) { const p = P[k], dd = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2; if (dd < b) { b = dd; o = k; } } }
        if (o < 0) continue; const p = P[o], d = D[o], h = (x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2], q = CLEAR - h;
        if (q > 0 && q < 0.01) { any = Math.max(any, q); for (let r = 0; r < 3; r++) U[i * 3 + r] = d[r] * q; }
      }
      if (any < 2e-4) break;
      let S = U; for (let k = 0; k < 4; k++) { const T = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = NB[i]; let x = 0, y = 0, z = 0; for (const j of a) { x += S[j * 3]; y += S[j * 3 + 1]; z += S[j * 3 + 2]; } const l = a.length || 1; T[i * 3] = x / l; T[i * 3 + 1] = y / l; T[i * 3 + 2] = z / l; } S = T; for (let i = 0; i < n * 3; i++) if (Math.abs(U[i]) > Math.abs(S[i])) S[i] = U[i]; }
      for (let i = 0; i < n * 3; i++) X[i] += S[i];
    }
    const L = Array.from({ length: n }, (_, i) => Math.hypot(X[i * 3] - X1[i * 3], X[i * 3 + 1] - X1[i * 3 + 1], X[i * 3 + 2] - X1[i * 3 + 2]));
    const big = L.map((l, i) => [l, i]).filter(([l]) => l > 0.003).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([l, i]) => [+(l * 1000).toFixed(1), ...[0, 1, 2].map((r) => +X1[i * 3 + r].toFixed(3))]);
    return { of: n, moved: L.filter((l) => l > 1e-5).length, over1mm: L.filter((l) => l > 0.001).length, over3mm: L.filter((l) => l > 0.003).length, mostMm: +(Math.max(...L) * 1000).toFixed(2), big, ms: Math.round(performance.now() - t0) };
  }

  // show these trousers (null: the blue jeans) on this body and size. A newer call wins; returns false if overtaken.
  async set(kind, fit) {
    const id = ++this.want, jeans = this.app.garment.meshes.Jeans;
    if (!kind) { this.done[this.kind]?.mesh.removeFromParent(); this.kind = null; if (jeans) jeans.visible = true; return true; }
    const it = await this.load(kind); if (id !== this.want) return false;
    const s = it.state; it.missing = !this.has(kind, fit.h, fit.build, fit.size);     // not solved (yet): keep the drape on show and say so
    if (!it.missing && (!s || s.h !== fit.h || s.size !== fit.size || (fit.h !== null && s.build !== fit.build))) { await this.place(it, fit.h, fit.size, fit.build); if (id !== this.want) return false; }
    if (this.kind !== kind) {
      this.done[this.kind]?.mesh.removeFromParent();
      this.app.garment.parent.add(it.mesh); this.kind = kind; if (jeans) jeans.visible = false;
    }
    return true;
  }

  // what the solver reported for this body and size (texport.py quality): the worse of two blended heights
  // the fit on show when the asked one is not solved (null when it is the asked one): the page names it next to the size
  worn(kind) { const it = this.done[kind]; return it?.missing && it.state ? { ...it.state } : null; }
  note(kind, fit) {
    const it = this.done[kind], f = this.fitter(); if (!it || !f?.J && fit.h !== null) return "";
    if (it.missing) return "No 3D preview for this size and body yet.";
    const fig = fit.h === null ? null : f.figure(fit.h, fit.build), ks = this.keys(it, fit.h, fit.build, fit.size, fig), rank = { ok: 0, tight: 1, limit: 2, unreliable: 3 };
    const worst = ks.map((k) => it.H.quality[k]?.s || "unreliable").sort((a, b) => rank[b] - rank[a])[0], T = "May fit tightly — based on estimated body measurements";
    return { ok: "", tight: T + ".", limit: T + ". The preview can't show this combination reliably.", unreliable: "The preview can't show this combination reliably." }[worst] || "";
  }
}
