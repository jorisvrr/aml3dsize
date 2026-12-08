// Relaxed hands, as of someone standing with the arms at the sides. Finger bends follow a real hanging hand measured from photographs
// (Neff & Seidel, Modeling Relaxed Hand Shape, 2006, table 2: knuckle ~20, middle joint 20-25, tip 1-12 degrees), eased a little.
// None of the clip's own finger movement is kept, so the pose is the same in the idle, every drag and after release. Every angle is
// measured in the hand's own frame (along / towards the thumb / towards the palm): left and right match.
import * as THREE from "three";
import { vfetch } from "./asset.js";

const D = Math.PI / 180, F = ["Index", "Middle", "Ring", "Pinky"];
// wrist, relative to the modelled hand: out = straighten (away from the palm), side = towards the thumb, back = palm turned a little backwards
export const POSE = {
  wrist: { out: 20.5, side: 0, back: 10 },
  // bend below the palm plane at the knuckle, then added per joint; side = fan of the fingers
  Index: { bend: [1.3, 24.6, -24.7], side: 1 }, Middle: { bend: [12.0, 11.4, -16.6], side: 0 }, Ring: { bend: [26.0, 1.7, -17.3], side: -0.5 }, Pinky: { bend: [21.3, -1.0, -19.3], side: 0.5 },
  // thumb segments: [along, towards thumb side, towards palm]
  Thumb: [[0.84, 0.46, 0.28], [0.955, 0.20, 0.22], [0.975, -0.06, -0.10]],
  life: 0,                                               // none of the clip's own finger movement: it would bring the curl back
};

export class HandPose {
  constructor(character, base = POSE) {
    const { bones, body, clip, action } = character; this.action = action; this.items = [];
    const sk = body.skeleton, ix = Object.fromEntries(sk.bones.map((b, i) => [b.name, i]));
    const M = (n) => sk.boneInverses[ix[n]].clone().invert(), P = (n) => new THREE.Vector3().setFromMatrixPosition(M(n));
    const Q = (n) => { const q = new THREE.Quaternion(); M(n).decompose(new THREE.Vector3(), q, new THREE.Vector3()); return q; };
    const track = (n) => { const t = clip.tracks.find((k) => k.name === `${n}.quaternion`); if (!t) return null; const ip = t.createInterpolant(), m = new THREE.Quaternion(0, 0, 0, 0), a = new THREE.Quaternion(); for (let k = 0; k < t.values.length; k += 4) { a.fromArray(t.values, k); const s = k && a.x * t.values[0] + a.y * t.values[1] + a.z * t.values[2] + a.w * t.values[3] < 0 ? -1 : 1; m.set(m.x + s * a.x, m.y + s * a.y, m.z + s * a.z, m.w + s * a.w); } return { ip, mean: m.normalize().invert() }; };
    const min = (a, b) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
    const set = (name, q, life) => this.items.push({ b: bones[name], q, life, t: life ? track(name) : null });
    for (const s of ["Left", "Right"]) {
      const pose = { ...base, ...base[s], wrist: { ...base.wrist, ...base[s]?.wrist } };
      const H = s + "Hand", h = P(H), qh = Q(H), along = P(H + "Middle1").sub(h).normalize(), side = P(H + "Index1").sub(P(H + "Pinky1"));
      side.addScaledVector(along, -side.dot(along)).normalize(); const palm = new THREE.Vector3().crossVectors(along, side).normalize(); if (P(H + "Thumb4").sub(P(H + "Index1")).dot(palm) < 0) palm.negate();
      const rot = (from, to, deg) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().crossVectors(from, to).normalize(), deg * D);
      const w = rot(side, palm, pose.wrist.back).multiply(rot(along, palm, -pose.wrist.out)).multiply(rot(along, side, pose.wrist.side)), qf = Q(s + "ForeArm").invert();
      set(H, qf.clone().multiply(w).multiply(qh), 1);
      const chain = (f, dirs) => { const n = [1, 2, 3].map((i) => `${H}${f}${i}`), p = [1, 2, 3, 4].map((i) => P(`${H}${f}${i}`)); let R = new THREE.Quaternion(), prev = qh.clone();
        n.forEach((k, i) => { const d = p[i + 1].clone().sub(p[i]).applyQuaternion(R); R = min(d, dirs[i]).multiply(R); const q = R.clone().multiply(Q(k)); set(k, prev.clone().invert().multiply(q), i === 0 && f !== "Thumb" ? pose.life : 0); prev = q; }); };
      for (const f of F) { let a = 0; const c = pose[f]; chain(f, c.bend.map((x) => { a += x; return along.clone().applyQuaternion(rot(along, side, c.side)).multiplyScalar(Math.cos(a * D)).addScaledVector(palm, Math.sin(a * D)); })); }
      chain("Thumb", pose.Thumb.map(([x, y, z]) => along.clone().multiplyScalar(x).addScaledVector(side, y).addScaledVector(palm, z).normalize()));
    }
    this._q = new THREE.Quaternion(); this._i = new THREE.Quaternion();
  }

  // after the clip, before the arm solver. Absolute: the fingers never depend on how the arm is dragged.
  update() {
    const time = this.action.time;
    for (const it of this.items) { it.b.quaternion.copy(it.q); if (it.t) { this._q.fromArray(it.t.ip.evaluate(time)); this._q.premultiply(it.t.mean); if (it.life < 1) this._q.slerp(this._i.identity(), 1 - it.life); it.b.quaternion.multiply(this._q); } }
  }
}

// ---- cuffs -------------------------------------------------------------------------------------------------------------------
// The sewn cuffs came out of the cloth simulation with a ragged edge, and the wrist was never fitted per size. Each cuff is read as a
// tube (around x along): a smooth surface is fitted to its own cloth, then nudged until it clears the skin everywhere by `gap`, fading
// out towards the sleeve seam. Nothing is made longer to cover the wrist. Done once per size by scripts/bake-cuffs.mjs -> cuffs.bin.
export function bakeCuffs(hoodie, body, size, { around = 2, gap = 0.002, layer = 0.0012, rounds = 110, ideal = size, level = 0.65, centre = 0.4, ease = 0.85 } = {}) {
  const g = hoodie.geometry, pos = g.attributes.position, col = g.attributes.color, uv = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = hoodie.skeleton.bones.map((b) => b.name), V = THREE.Vector3, rep = {}, ids = [], deltas = []; hoodie.skeleton.update(); body.skeleton.update();
  const inv = (A, n) => { const M = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => +(i === j))]); for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i]; for (let c = 0; c < 2 * n; c++) M[i][c] /= d; for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i]; if (f) for (let c = i; c < 2 * n; c++) M[r][c] -= f * M[i][c]; } } return M.map((r) => r.slice(n)); };
  for (const s of ["Left", "Right"]) { const re = new RegExp(`^${s}(ForeArm|Hand)`), id = [], P = [], tg = []; for (let i = 0; i < pos.count; i++) { if (col.getX(i) < 0.5) continue; let w = 0; for (let k = 0; k < 4; k++) if (re.test(names[si.getComponent(i, k)])) w += sw.getComponent(i, k); if (w < 0.8) continue; const v = new V().fromBufferAttribute(pos, i); size?.(v); hoodie.applyBoneTransform(i, v); id.push(i); P.push(v.applyMatrix4(hoodie.matrixWorld)); const v2 = new V().fromBufferAttribute(pos, i); ideal?.(v2); hoodie.applyBoneTransform(i, v2); tg.push(v2.applyMatrix4(hoodie.matrixWorld)); }
    let [u0, u1, v0, v1] = [9, -9, 9, -9]; for (const i of id) { const x = uv.getX(i), y = uv.getY(i); u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, y); v1 = Math.max(v1, y); }
    const bn = (n) => new V().setFromMatrixPosition(hoodie.skeleton.bones[names.indexOf(n)].matrixWorld), ax = bn(s + "Hand").sub(bn(s + "ForeArm")).normalize(), U = id.map((i) => (uv.getX(i) - u0) / (u1 - u0)), Y = id.map((i) => (uv.getY(i) - v0) / (v1 - v0));
    const N = 40, sum = new Float64Array(N), cnt = new Float64Array(N); P.forEach((p, k) => { const b = Math.min(N - 1, Math.floor(Y[k] * N)); sum[b] += p.dot(ax); cnt[b]++; }); let fold = 0, best = -1e9; for (let b = 1; b < N - 1; b++) { const m = (sum[b - 1] + sum[b] + sum[b + 1]) / (cnt[b - 1] + cnt[b] + cnt[b + 1]); if (m > best) { best = m; fold = (b + 0.5) / N; } }
    const r0 = Y.map((y) => y < fold ? (y - fold) / fold : (y - fold) / (1 - fold)), q = r0.map((r) => Math.sqrt(r * r + 0.0025) - 0.05), F = (u, K) => { const o = [1]; for (let k = 1; k <= K; k++) o.push(Math.cos(2 * Math.PI * k * u), Math.sin(2 * Math.PI * k * u)); return o; };
    const rows = P.map((_, k) => { const a = F(U[k], around + 1), b = F(U[k], around), x = q[k], r = []; for (const t of [1, x, x * x, x * x * x]) for (const f of a) r.push(f * t); for (const t of [r0[k], r0[k] * Math.abs(r0[k])]) for (const f of b) r.push(f * t); return r; });
    const M = rows[0].length, A = Array.from({ length: M }, () => new Array(M).fill(0)); rows.forEach((r) => { for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) A[i][j] += r[i] * r[j]; }); for (let i = 0; i < M; i++) A[i][i] += 1e-3; const Ai = inv(A, M);
    const fit = () => { const B = Array.from({ length: M }, () => [0, 0, 0]); tg.forEach((p, k) => { const r = rows[k]; for (let i = 0; i < M; i++) { B[i][0] += r[i] * p.x; B[i][1] += r[i] * p.y; B[i][2] += r[i] * p.z; } }); const X = Ai.map((a) => { const o = [0, 0, 0]; for (let j = 0; j < M; j++) for (let c = 0; c < 3; c++) o[c] += a[j] * B[j][c]; return o; }); return rows.map((r) => { const o = new V(); for (let i = 0; i < M; i++) { o.x += r[i] * X[i][0]; o.y += r[i] * X[i][1]; o.z += r[i] * X[i][2]; } return o; }); };
    const wt = q.map((x) => { const t = Math.min(1, Math.max(0, (x - 0.4) / 0.5)); return 1 - t * t * (3 - 2 * t); }), skin = skinSurface(body, s), outer = outerLayer(P, r0, skin); { // even opening: every ring of the cuff is eased towards a plain ellipse (no lobe), levelled across the arm and moved towards the wrist's middle.
      // The average length and the ring size stay as they were.
      const E = new Map(), KB = 24, wr = q.map((x) => { const t = Math.min(1, Math.max(0, x / 0.8)); return 1 - t * t * (3 - 2 * t); }); tg.forEach((p, k) => { const b = Math.min(KB - 1, Math.floor(Math.abs(r0[k]) * KB)) * (r0[k] < 0 ? 1 : 1) + (r0[k] < 0 ? 100 : 0); (E.get(b) || E.set(b, []).get(b)).push(k); });
      const ring = (b, k) => { const A = Array.from({ length: 3 }, () => [0, 0, 0]), B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let d = -2; d < 3; d++) { const base = b >= 100 ? 100 : 0, bb = b - base + d; for (const j of E.get(base + bb) || []) { const f = [1, Math.cos(2 * Math.PI * U[j]), Math.sin(2 * Math.PI * U[j])]; for (let x = 0; x < 3; x++) { for (let y = 0; y < 3; y++) A[x][y] += f[x] * f[y]; B[x][0] += f[x] * tg[j].x; B[x][1] += f[x] * tg[j].y; B[x][2] += f[x] * tg[j].z; } } } const I = inv(A, 3); return I.map((r) => new V(...[0, 1, 2].map((c) => r[0] * B[0][c] + r[1] * B[1][c] + r[2] * B[2][c]))); };
      const HW = bn(s + "Hand"), mid = wristMiddle(body, s), out = tg.map((p) => p.clone()); for (const [b, ks] of E) { const [c0, c1, c2] = ring(b); const lv = (v) => v.clone().addScaledVector(ax, -level * v.dot(ax)); const sh = mid(c0.clone().sub(HW).dot(ax)); const off = sh ? sh.sub(c0) : new V(); off.addScaledVector(ax, -off.dot(ax)).multiplyScalar(centre); for (const k of ks) { const f1 = Math.cos(2 * Math.PI * U[k]), f2 = Math.sin(2 * Math.PI * U[k]), e = c0.clone().add(off).addScaledVector(lv(c1), f1).addScaledVector(lv(c2), f2); const flat = c0.clone().addScaledVector(c1, f1).addScaledVector(c2, f2), keep = tg[k].clone().sub(flat).multiplyScalar(1 - ease); out[k].lerp(e.add(keep), wr[k]); } } out.forEach((p, k) => tg[k].copy(p)); }
    const t0 = tg.map((p) => p.clone()); let S = fit(); const free = S;
    const place = () => S.map((o, k) => o.clone().sub(P[k]).multiplyScalar(wt[k]).add(P[k])); let left = 0, worst = 0;
    for (let n = 0; n < rounds; n++) { left = 0; worst = 0; place().forEach((o, k) => { if (wt[k] < 0.35) return; const want = gap + (outer === Math.sign(r0[k]) ? layer * Math.min(1, q[k] * 12) : 0), h = skin(o); if (!h) return; if (h.h < want) { left++; worst = Math.max(worst, want - h.h); if (tg[k].distanceTo(t0[k]) < 0.07) tg[k].addScaledVector(h.n, (want - h.h) * 1.2 + 0.0002); } }); if (!left) break; S = fit(); }
    const E = place().map((o, k) => { const h = q[k] < 0.85 ? skin(o) : null; if (h && h.h < gap * 0.5) o.addScaledVector(h.n, gap * 0.5 - h.h); return o; }), D = E.map((o, k) => o.sub(P[k]));
    const weld = new Map(); id.forEach((i, k) => { const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((x) => x.toFixed(5)).join(); (weld.get(key) || weld.set(key, []).get(key)).push(k); }); for (const ks of weld.values()) if (ks.length > 1) { const m = new V(); ks.forEach((k) => m.add(D[k])); m.divideScalar(ks.length); ks.forEach((k) => D[k].copy(m)); }
    let mx = 0, shift = 0, len = 0, nr = 0; D.forEach((d, k) => { mx = Math.max(mx, d.length()); const v = toRest(hoodie, id[k], d); ids.push(id[k]); deltas.push(v.x, v.y, v.z); if (q[k] < 0.03) { len += d.dot(ax); nr++; } }); S.forEach((o, k) => (shift = Math.max(shift, o.distanceTo(free[k])))); rep[s] = { points: id.length, fold: +fold.toFixed(3), movedMM: +(mx * 1000).toFixed(1), rimLongerMM: +(1000 * len / nr).toFixed(2), pushedClearMM: +(shift * 1000).toFixed(1), stillTight: left, tightMM: +(worst * 1000).toFixed(2) }; }
  return { ids, deltas, rep }; }

// signed distance to the closest point of one forearm + hand
function skinSurface(body, s) { const V = THREE.Vector3, bg = body.geometry, bn = body.skeleton.bones.map((b) => b.name), re = new RegExp(`^${s}(ForeArm|Hand$|HandThumb1|HandIndex1|HandMiddle1|HandRing1|HandPinky1)`), si = bg.attributes.skinIndex, sw = bg.attributes.skinWeight, pt = new Map(), ix = bg.index, T = [], c = 0.008, G = new Map();
  for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (re.test(bn[si.getComponent(i, k)])) w += sw.getComponent(i, k); if (w > 0.5) { const v = new V(); body.getVertexPosition(i, v); pt.set(i, v.applyMatrix4(body.matrixWorld)); } }
  for (let k = 0; k < ix.count; k += 3) { const t = [0, 1, 2].map((j) => pt.get(ix.getX(k + j))); if (t.some((x) => !x)) continue; const tr = new THREE.Triangle(...t), n = tr.getNormal(new V()), ce = t[0].clone().add(t[1]).add(t[2]).divideScalar(3), q = T.push({ tr, n }) - 1; const key = ((Math.floor(ce.x / c) & 1023) << 20) | ((Math.floor(ce.y / c) & 1023) << 10) | (Math.floor(ce.z / c) & 1023); (G.get(key) || G.set(key, []).get(key)).push(q); }
  const a = new V(); return (p) => { const o = [p.x, p.y, p.z].map((x) => Math.floor(x / c)); let bd = 1e9, bt = null; const bp = new V(); for (let x = -3; x < 4; x++) for (let y = -3; y < 4; y++) for (let z = -3; z < 4; z++) for (const i of G.get((((o[0] + x) & 1023) << 20) | (((o[1] + y) & 1023) << 10) | ((o[2] + z) & 1023)) || []) { T[i].tr.closestPointToPoint(p, a); const d = a.distanceToSquared(p); if (d < bd) { bd = d; bt = T[i]; bp.copy(a); } } if (!bt) return null; const h = Math.sqrt(bd) * Math.sign(p.clone().sub(bp).dot(bt.n) || 1); return { h, n: bt.n }; }; }
// middle of the wrist's outline at a distance along the arm
function wristMiddle(body, s) { const V = THREE.Vector3, bn = body.skeleton.bones.map((b) => b.name), si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight, at = (n) => new V().setFromMatrixPosition(body.skeleton.bones[bn.indexOf(n)].matrixWorld), H = at(s + "Hand"), ax = H.clone().sub(at(s + "ForeArm")).normalize(), re = new RegExp(`^${s}(ForeArm|Hand$)`), P = [], e1 = new V(0, 0, 1).addScaledVector(ax, -ax.z).normalize(), e2 = new V().crossVectors(ax, e1);
  for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (re.test(bn[si.getComponent(i, k)])) w += sw.getComponent(i, k); if (w < 0.9) continue; const v = new V(); body.getVertexPosition(i, v); P.push(v.applyMatrix4(body.matrixWorld).sub(H)); }
  return (t) => { const tt = Math.max(-0.12, Math.min(0.005, t)), q = P.filter((p) => Math.abs(p.dot(ax) - tt) < 0.012); if (q.length < 6) return null; const m = (e) => { const x = q.map((p) => p.dot(e)); return (Math.max(...x) + Math.min(...x)) / 2; }; return H.clone().addScaledVector(ax, t).addScaledVector(e1, m(e1)).addScaledVector(e2, m(e2)); }; }
function outerLayer(P, r0, skin) { let a = 0, na = 0, b = 0, nb = 0; P.forEach((p, k) => { if (Math.abs(r0[k]) > 0.5 || Math.abs(r0[k]) < 0.08) return; const h = skin(p); if (!h) return; if (r0[k] < 0) { a += h.h; na++; } else { b += h.h; nb++; } }); return a / na > b / nb ? -1 : 1; }

// a world-space offset of the current pose, taken back through the skinning of one garment point
const _M = new THREE.Matrix4(), _T = new THREE.Matrix4(), _L = new THREE.Matrix3();
function toRest(mesh, i, d) { const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, e = new Float32Array(16); for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; const b = si.getComponent(i, k); _M.multiplyMatrices(mesh.skeleton.bones[b].matrixWorld, mesh.skeleton.boneInverses[b]); for (let z = 0; z < 16; z++) e[z] += _M.elements[z] * w; } _T.fromArray(e).premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix).premultiply(mesh.matrixWorld); return d.clone().applyMatrix3(_L.setFromMatrix4(_T).invert()); }

// new normals for the cuffs after their shape changed (split points at the same place share one)
export function cuffNormals(hoodie) { const g = hoodie.geometry, pos = g.attributes.position, col = g.attributes.color, nor = g.attributes.normal, ix = g.index, acc = new Map(), V = THREE.Vector3, A = new V(), B = new V(), C = new V(), KC = new Array(pos.count), key = (i) => (KC[i] ??= [pos.getX(i), pos.getY(i), pos.getZ(i)].map((x) => x.toFixed(5)).join()), rib = (i) => col.getX(i) > 0.5 && Math.abs(pos.getX(i)) > 0.4; const pts = new Map();
  for (let k = 0; k < ix.count; k += 3) { const t = [ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)]; if (!t.every(rib)) continue; A.fromBufferAttribute(pos, t[0]); B.fromBufferAttribute(pos, t[1]); C.fromBufferAttribute(pos, t[2]); const n = B.sub(A).cross(C.sub(A)); for (const i of t) { const q = key(i); (acc.get(q) || acc.set(q, new V()).get(q)).add(n); pts.set(i, q); } }
  pts.forEach((q, i) => { const n = acc.get(q).clone().normalize(); nor.setXYZ(i, n.x, n.y, n.z); }); nor.needsUpdate = true; return pts.size; }

// baked cuffs: one set of offsets per size, blended while the size changes
export async function loadCuffs(hoodie, base) { const buf = await vfetch(`${base}/cuffs.bin`).then((r) => r.arrayBuffer()), n = new Uint32Array(buf, 0, 1)[0], ids = new Uint32Array(buf, 4, n), d = [0, 1, 2, 3].map((k) => new Float32Array(buf, 4 + n * 4 + k * n * 12, n * 3)), g = hoodie.geometry, p = g.attributes.position, b = new Float32Array(n * 3); ids.forEach((i, k) => { b[k * 3] = p.getX(i); b[k * 3 + 1] = p.getY(i); b[k * 3 + 2] = p.getZ(i); }); const lo = ids.reduce((a, x) => Math.min(a, x), 1e9), hi = ids.reduce((a, x) => Math.max(a, x), 0), K = [-0.006, 0, 0.012, 0.024]; let last = null;
  const set = (x) => { if (last !== null && Math.abs(x - last) < 1e-5) return; const first = last === null; last = x; let a = 0; while (a < 2 && x > K[a + 1]) a++; const t = Math.min(1, Math.max(0, (x - K[a]) / (K[a + 1] - K[a]))), A = d[a], B = d[a + 1]; for (let k = 0; k < n; k++) p.setXYZ(ids[k], b[k * 3] + A[k * 3] + (B[k * 3] - A[k * 3]) * t, b[k * 3 + 1] + A[k * 3 + 1] + (B[k * 3 + 1] - A[k * 3 + 1]) * t, b[k * 3 + 2] + A[k * 3 + 2] + (B[k * 3 + 2] - A[k * 3 + 2]) * t); if (!first) { p.clearUpdateRanges?.(); p.addUpdateRange?.(lo * p.itemSize, (hi - lo + 1) * p.itemSize); } p.needsUpdate = true; };
  set(0); cuffNormals(hoodie); return { set, points: n }; }

// Reshaped wrist and back of the hand (tools/shape_hands.py): the stored offsets are in the posed hand's own frame and are taken
// back through the skinning once, so they hold in every pose. Original mesh file untouched; normals are rebuilt where it moved.
export async function shapeHands(character, base) {
  const buf = await vfetch(`${base}/hands.bin`).then((r) => r.arrayBuffer()), [nl, nr] = new Uint32Array(buf, 0, 2), { body, bones } = character, g = body.geometry, V = THREE.Vector3; let o = 8; body.skeleton.update();
  const full = (a) => { const f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } return new THREE.BufferAttribute(f, 3); };
  const pos = full(g.attributes.position), nor = full(g.attributes.normal), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, sk = body.skeleton, moved = new Map(); const old = pos.clone();
  const rest = (n) => { const q = new THREE.Quaternion(); sk.boneInverses[sk.bones.findIndex((b) => b.name === n)].clone().invert().decompose(new V(), q, new V()); return q; }, at = (n) => new V().setFromMatrixPosition(sk.boneInverses[sk.bones.findIndex((b) => b.name === n)].clone().invert());
  for (const [s, n] of [["Left", nl], ["Right", nr]]) {
    const ids = new Uint32Array(buf, o, n); o += n * 4; const d = new Float32Array(buf, o, n * 3); o += n * 12; const H = s + "Hand", h = at(H), al = at(H + "Middle1").sub(h).normalize(), sd = at(H + "Index1").sub(at(H + "Pinky1")); sd.addScaledVector(al, -sd.dot(al)).normalize(); const pm = new V().crossVectors(al, sd).normalize(); if (at(H + "Thumb4").sub(at(H + "Index1")).dot(pm) < 0) pm.negate();
    const q = bones[H].getWorldQuaternion(new THREE.Quaternion()).multiply(rest(H).invert()); [al, sd, pm].forEach((v) => v.applyQuaternion(q)); const M = new THREE.Matrix4(), T = new THREE.Matrix4();
    for (let k = 0; k < n; k++) { const w = new V().addScaledVector(al, d[k * 3]).addScaledVector(sd, d[k * 3 + 1]).addScaledVector(pm, d[k * 3 + 2]); if (w.lengthSq() < 1e-10) continue; const i = ids[k], e = new Float32Array(16); for (let j = 0; j < 4; j++) { const x = sw.getComponent(i, j); if (!x) continue; const b = si.getComponent(i, j); M.multiplyMatrices(sk.bones[b].matrixWorld, sk.boneInverses[b]); for (let z = 0; z < 16; z++) e[z] += M.elements[z] * x; }
      T.fromArray(e).premultiply(body.bindMatrixInverse).multiply(body.bindMatrix).premultiply(body.matrixWorld); w.applyMatrix3(new THREE.Matrix3().setFromMatrix4(T).invert()); pos.setXYZ(i, pos.getX(i) + w.x, pos.getY(i) + w.y, pos.getZ(i) + w.z); moved.set(i, w.length()); }
  }
  // smooth normals over split points (same rest position) for everything that moved and its neighbours
  const KC = new Array(old.count), key = (i) => (KC[i] ??= `${old.getX(i).toFixed(5)},${old.getY(i).toFixed(5)},${old.getZ(i).toFixed(5)}`), acc = new Map(), ix = g.index, hit = new Set(); const A = new V(), B = new V(), C = new V();
  for (let k = 0; k < ix.count; k += 3) { const t = [0, 1, 2].map((j) => ix.getX(k + j)); if (t.some((i) => moved.has(i))) t.forEach((i) => hit.add(key(i))); }
  const touch = new Map(); for (let k = 0; k < ix.count; k += 3) { const t = [0, 1, 2].map((j) => ix.getX(k + j)), ks = t.map(key); if (!ks.some((x) => hit.has(x))) continue; A.fromBufferAttribute(pos, t[0]); B.fromBufferAttribute(pos, t[1]); C.fromBufferAttribute(pos, t[2]); const fn = B.sub(A).cross(C.sub(A)); t.forEach((i, j) => { if (!hit.has(ks[j])) return; (acc.get(ks[j]) || acc.set(ks[j], new V()).get(ks[j])).add(fn); touch.set(i, ks[j]); }); }
  touch.forEach((k, i) => { const n = acc.get(k).clone().normalize(); nor.setXYZ(i, n.x, n.y, n.z); });
  g.setAttribute("position", pos); g.setAttribute("normal", nor); return { moved: moved.size, restored: () => old };
}
