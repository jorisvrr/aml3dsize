// AML sweatpants construction as geometry (not only drawn in the maps), from texport.py head.construction (pattern metres):
//   gather   the elastic waistband gathered: a fine skin over the band (the trousers' own material and texture) with irregular vertical
//            ridges, deepest mid-channel, flattening as the band is stretched by a bigger body; it also makes the band's top edge wavy
//   eyelets  the two drawstring openings 3.2 cm each side of centre front: a stitched ring standing 1 mm off the band, a dark hole
//   cords    (under a top: the top's hem rib presses them onto the cloth down to its lower edge, layer.js sets the height)
//   cords    10 mm round cotton cord out of each opening, lying on the cloth and hanging down (about 29 cm, the AML photo), twisted,
//            an overhand knot and a short tail at the end
//   pockets  the slanted side-pocket openings: the front panel's turned edge as a roll standing off the cloth, and the opening behind it
//            (dark, sloping under the edge), widest mid-way and closed at both bar tacks
// Everything is placed on the drape that Bottoms.place() has just put in (bind space) and skinned with the cloth points it lies on, so it
// follows every body / size drape and the idle. Sizes are estimates from the AML product photo (docs), not AML's own figures.
import * as THREE from "three";
import { occludable } from "./contact.js";
import { addPatch } from "./textile.js";

const MM = 0.001;
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };

function closest(p, a, b, c) {      // closest point on triangle abc to p (Ericson), with barycentric weights
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return { p: a, l: [1, 0, 0] };
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return { p: b, l: [0, 1, 0] };
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return { p: add(a, ab, v), l: [1 - v, v, 0] }; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return { p: c, l: [0, 0, 1] };
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return { p: add(a, ac, w), l: [1 - w, 0, w] }; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return { p: add(b, sub(c, b), w), l: [0, 1 - w, w] }; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return { p: add(add(a, ab, v), ac, w), l: [1 - v - w, v, w] };
}

// a pattern point (panel, x, y in pattern metres) -> render triangle + barycentric weights (pattern space, uv1), or the nearest render point;
// at(): its position / normal / dominant welded point on the current drape (bind space)
export function patternLocator(it) {
  const g = it.mesh.geometry, pr = g.attributes.uv1.array, F = it.F, PB = it.H.panel || { FL: 60, BL: 70, FR: 80, BR: 90, WB: 100 };
  const tris = {}; for (const k of Object.keys(PB)) tris[k] = [];
  for (let t = 0; t < F.length; t += 3) { const x = pr[F[t] * 2]; for (const k of Object.keys(PB)) if (x > PB[k] - 1 && x < PB[k] + 1) { tris[k].push(t); break; } }
  const locate = (pn, x, y) => {
    const X = PB[pn] + x;
    for (const t of tris[pn]) {
      const a = F[t], b = F[t + 1], c = F[t + 2], ax = pr[a * 2], ay = pr[a * 2 + 1], bx = pr[b * 2] - ax, by = pr[b * 2 + 1] - ay, cx = pr[c * 2] - ax, cy = pr[c * 2 + 1] - ay, px = X - ax, py = y - ay;
      const d = bx * cy - by * cx; if (Math.abs(d) < 1e-14) continue; const l1 = (px * cy - py * cx) / d, l2 = (bx * py - by * px) / d;
      if (l1 >= -1e-6 && l2 >= -1e-6 && l1 + l2 <= 1 + 1e-6) return { j: [a, b, c], l: [1 - l1 - l2, l1, l2] };
    }
    let best = 1e9, bj = 0; for (const t of tris[pn]) for (let k = 0; k < 3; k++) { const j = F[t + k], dx = pr[j * 2] - X, dy = pr[j * 2 + 1] - y, dd = dx * dx + dy * dy; if (dd < best) { best = dd; bj = j; } }
    return { j: [bj, bj, bj], l: [1, 0, 0] };
  };
  const at = (q) => {
    const P = it.P, N = it.N, inv = it.inv; let p = [0, 0, 0], n = [0, 0, 0], w = inv[q.j[0]], lw = -1;
    for (let k = 0; k < 3; k++) { const i = inv[q.j[k]], l = q.l[k]; p = add(p, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], l); n = add(n, [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], l); if (l > lw) { lw = l; w = i; } }
    return { p, n: nrm(n), w };
  };
  return { locate, at };
}

export class SweatParts {
  constructor(it, C, put, part, cloth) {
    this.it = it; this.C = C; this.put = put; const { H, m, inv, mesh } = it, g = mesh.geometry, pr = g.attributes.uv1.array, F = it.F;
    const PB = H.panel || { FL: 60, BL: 70, FR: 80, BR: 90, WB: 100 };
    this.pr = pr; this.uv = g.attributes.uv.array; this.col = g.attributes.color.array;
    this.vt = Array.from({ length: it.n }, () => []); for (let t = 0; t < it.FW.length; t += 3) for (let k = 0; k < 3; k++) this.vt[it.FW[t + k]].push(t);
    this.loc = patternLocator(it); this.locate = this.loc.locate;
    // the band's extent in its own pattern metres
    let wbl = 0; for (let j = 0; j < m; j++) if (Math.abs(pr[j * 2] - PB.WB) < 1) wbl = Math.max(wbl, pr[j * 2] - PB.WB);
    this.wbl = wbl; const wh = C.wh;
    // gathered band: grid over the band (2.5 mm across, 6 rows), the trousers' own material
    if (C.gather) {
      const nu = Math.ceil(wbl / 0.0025) + 1, nv = 7; this.gath = { nu, nv, L: [] };
      for (let iv = 0; iv < nv; iv++) for (let iu = 0; iu < nu; iu++) this.gath.L.push(this.locate("WB", (iu / (nu - 1)) * wbl, 0.0006 + (iv / (nv - 1)) * (wh - 0.0012)));
      const gg = new THREE.BufferGeometry(), nvt = nu * nv;
      for (const [k, s] of [["position", 3], ["normal", 3], ["uv", 2], ["uv1", 2]]) gg.setAttribute(k, new THREE.BufferAttribute(new Float32Array(nvt * s), s));
      gg.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(nvt * 4), 4, true));
      gg.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array(nvt * 4), 4)); gg.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(nvt * 4), 4, true));
      const I = []; for (let iv = 0; iv < nv - 1; iv++) for (let iu = 0; iu < nu - 1; iu++) { const a = iv * nu + iu, b = a + 1, c = a + nu, d = c + 1; I.push(a, b, d, a, d, c); }
      gg.setIndex(I);
      // uv / print space / colours are fixed (pattern); interpolate them once
      const U = gg.attributes.uv.array, U1 = gg.attributes.uv1.array, CO = gg.attributes.color.array;
      this.gath.L.forEach((q, k) => { for (let c = 0; c < 2; c++) { U[k * 2 + c] = q.l[0] * this.uv[q.j[0] * 2 + c] + q.l[1] * this.uv[q.j[1] * 2 + c] + q.l[2] * this.uv[q.j[2] * 2 + c]; U1[k * 2 + c] = q.l[0] * pr[q.j[0] * 2 + c] + q.l[1] * pr[q.j[1] * 2 + c] + q.l[2] * pr[q.j[2] * 2 + c]; } for (let c = 0; c < 4; c++) CO[k * 4 + c] = Math.round(q.l[0] * this.col[q.j[0] * 4 + c] + q.l[1] * this.col[q.j[1] * 4 + c] + q.l[2] * this.col[q.j[2] * 4 + c]); });
      const sm = new THREE.SkinnedMesh(gg, mesh.material); sm.name = `${mesh.name}_gather`; sm.bind(mesh.skeleton, mesh.bindMatrix); sm.frustumCulled = false; sm.castShadow = sm.receiveShadow = true; mesh.add(sm); this.gath.mesh = sm;
      // the rest length of the band between columns (pattern): its stretch on the body flattens the gathers
      this.gath.du = wbl / (nu - 1);
    }
    // eyelets + holes, cords, pockets: plain materials (the black fleece / cord colour), skinned like the rims
    const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.004, 0.004, 0.0045), roughness: 1, metalness: 0, side: THREE.DoubleSide, name: "AML_Sweat_opening" }); occludable(dark, addPatch);
    const cordM = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.02, 0.02, 0.021), roughness: 0.78, metalness: 0, name: "AML_Sweat_cord" }); cordM.envMapIntensity = 1.0; occludable(cordM, addPatch);
    this.ey = (C.eyelets || []).map(([x, y]) => ({ q: this.locate("WB", x, y), qu: this.locate("WB", x, Math.min(wh - 0.002, y + 0.01)) }));
    const SEG = 24, RS = 8; this.SEG = SEG; this.RS = RS;
    if (this.ey.length) { this.ring = part(cloth, this.ey.length * SEG * RS, this.ey.length * SEG * RS * 6); this.hole = part(dark, this.ey.length * (SEG + 1), this.ey.length * SEG * 3); }
    // cords: path points every 6 mm, 10 around
    this.CS = 12; this.cords = this.ey.map((e, k) => { const len = (C.cord?.len || [0.29, 0.29])[k] ?? 0.29, ns = Math.round((len + 0.04) / 0.0025) + 1; return { len, ns, mesh: part(cordM, ns * this.CS + 2, (ns - 1) * this.CS * 6 + this.CS * 6) }; });
    this.rc = C.cord?.r || 0.0045;
    // pockets: 24 points each; roll (8 around) + opening strip (3 rows)
    this.pk = Object.entries(C.pockets || {}).map(([pn, pts]) => {
      const sg = pn === "FL" ? 1 : -1, K = pts.length, gapW = 0.005;
      const Q = pts.map((p, k) => {
        const a = pts[Math.max(0, k - 1)], b = pts[Math.min(K - 1, k + 1)], tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1; let nx = -ty / tl, ny = tx / tl; if (nx * sg < 0) { nx = -nx; ny = -ny; }
        const gw = gapW * Math.pow(Math.sin((Math.PI * k) / (K - 1)), 0.8);
        return { gw, a: this.locate(pn, p[0], p[1]), b: this.locate(pn, p[0] + nx * gw * 0.5, p[1] + ny * gw * 0.5), c: this.locate(pn, p[0] + nx * Math.max(gw, 0.0008), p[1] + ny * Math.max(gw, 0.0008)) };
      });
      return { Q, roll: part(cloth, K * 8, (K - 1) * 8 * 6), gap: part(dark, K * 3, (K - 1) * 2 * 6) };
    });
  }

  at(q) { return this.loc.at(q); }

  done(g) { const A = g.attributes; A.position.needsUpdate = A.normal.needsUpdate = A.skinIndex.needsUpdate = A.skinWeight.needsUpdate = true; if (g.index) g.index.needsUpdate = true; g.computeBoundingSphere(); }

  update() {
    const P = this.it.P, N = this.it.N, put = this.put, wh = this.C.wh;
    // ---- gathered band
    if (this.gath) {
      const { nu, nv, L, mesh, du } = this.gath, g = mesh.geometry, A = g.attributes, pos = A.position.array, SI = A.skinIndex.array, SW = A.skinWeight.array;
      const at = L.map((q) => this.at(q));
      for (let iv = 0; iv < nv; iv++) for (let iu = 0; iu < nu; iu++) {
        const k = iv * nu + iu, o = at[k], a = at[iv * nu + Math.max(0, iu - 1)], b = at[iv * nu + Math.min(nu - 1, iu + 1)];
        const stretch = Math.hypot(...sub(b.p, a.p)) / (du * (Math.min(nu - 1, iu + 1) - Math.max(0, iu - 1)));
        const flat = Math.min(1, Math.max(0.15, (1.45 - stretch) / 0.45));                    // relaxed band: full gathers; stretched 1.45x: almost flat
        const u = (iu / (nu - 1)) * this.wbl, v = iv / (nv - 1);
        const ph = u / 0.013 + 3.0 * noise(u / 0.05) + 1.2 * noise(u / 0.017 + 7.3);           // irregular ridges about 1.3 cm apart (8-18 mm)
        const amp = (0.0014 + 0.0012 * noise(u / 0.025 + 3.1)) * flat;
        const env = (0.45 + 0.55 * Math.sin(Math.PI * v)) * (0.55 + 0.45 * Math.abs(Math.sin(Math.PI * 3 * v)));   // pinched at the two channel rows
        const d = 0.0004 + amp * env * (0.5 + 0.5 * Math.sin(2 * Math.PI * ph));
        const p = add(o.p, o.n, d); pos.set(p, k * 3);
        for (let q = 0; q < 4; q++) { SI[k * 4 + q] = this.it.wsi[o.w * 4 + q]; SW[k * 4 + q] = this.it.sw[o.w * 4 + q]; }
      }
      g.computeVertexNormals(); this.done(g);
    }
    // ---- eyelets: stitched ring (torus) and the hole
    const SEG = this.SEG, RS = this.RS;
    this.ey.forEach((e, k) => {
      const o = this.at(e.q), up0 = sub(this.at(e.qu).p, o.p), n = o.n, u = nrm(sub(up0, n.map((c) => c * dot(up0, n)))), t = cross(u, n);
      e.o = o; e.u = u; e.t = t;
      const gr = this.ring.geometry, Ir = gr.index.array, gh = this.hole.geometry, Ih = gh.index.array, R = 4.2 * MM, r = 0.9 * MM;
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * 2 * Math.PI, dir = add(t.map((c) => c * Math.cos(a)), u, Math.sin(a)), c0 = add(add(o.p, n, 0.4 * MM), dir, R);
        for (let j = 0; j < RS; j++) { const b = (j / RS) * 2 * Math.PI, nn = nrm(add(dir.map((c) => c * Math.cos(b)), n, Math.sin(b))); put(gr, (k * SEG + i) * RS + j, add(c0, nn, r), nn, o.w); }
        for (let j = 0; j < RS; j++) { const i2 = (i + 1) % SEG, j2 = (j + 1) % RS, A0 = (k * SEG + i) * RS, B0 = (k * SEG + i2) * RS, f = ((k * SEG + i) * RS + j) * 6; Ir[f] = A0 + j; Ir[f + 1] = B0 + j; Ir[f + 2] = B0 + j2; Ir[f + 3] = A0 + j; Ir[f + 4] = B0 + j2; Ir[f + 5] = A0 + j2; }
        put(gh, k * (SEG + 1) + i, add(add(o.p, n, 0.25 * MM), dir, R * 0.95), n, o.w);
        const f = (k * SEG + i) * 3; Ih[f] = k * (SEG + 1) + SEG; Ih[f + 1] = k * (SEG + 1) + i; Ih[f + 2] = k * (SEG + 1) + ((i + 1) % SEG);
      }
      put(gh, k * (SEG + 1) + SEG, add(o.p, n, 0.25 * MM), n, o.w);
    });
    if (this.ey.length) { this.done(this.ring.geometry); this.done(this.hole.geometry); }
    // ---- cords: built in the standing pose (gravity is -y there), lying on the cloth and hanging free where it falls away; every cord
    // point then goes into bind space with the skin of the cloth point it lies on (it.toBind), as the cloth itself
    const n_ = this.it.n, rc = this.rc, CS = this.CS, X = this.it.Xs, XN = this.it.Ns;
    const xn = (i) => nrm([XN[i * 3], XN[i * 3 + 1], XN[i * 3 + 2]]);
    this.cords.forEach((cd, k) => {
      const e = this.ey[k]; if (!e?.o) return;
      const ow = e.o.w, E0 = [X[ow * 3], X[ow * 3 + 1], X[ow * 3 + 2]], En = xn(ow), cov = this.cover?.[k] ?? 9;   // cover: the top's hem height over this cord (layer.js)
      const near = []; for (let i = 0; i < n_; i++) { const dx = X[i * 3] - E0[0], dy = X[i * 3 + 1] - E0[1], dz = X[i * 3 + 2] - E0[2]; if (Math.abs(dx) < 0.12 && dy < 0.03 && dy > -cd.len - 0.08 && Math.abs(dz) < 0.15) near.push(i); }
      // the cloth surface itself: closest point on the triangles round the nearest cloth point (interpolated normal)
      const surf = (tg) => {
        let bi = ow, bd = 1e9; for (const i of near) { const dx = X[i * 3] - tg[0], dy = X[i * 3 + 1] - tg[1], dz = X[i * 3 + 2] - tg[2], dd = dx * dx + dy * dy + dz * dz; if (dd < bd) { bd = dd; bi = i; } }
        let best = null; for (const t of this.vt[bi] || []) {
          const a = this.it.FW[t], b = this.it.FW[t + 1], c = this.it.FW[t + 2], A = [X[a * 3], X[a * 3 + 1], X[a * 3 + 2]], B = [X[b * 3], X[b * 3 + 1], X[b * 3 + 2]], Cc = [X[c * 3], X[c * 3 + 1], X[c * 3 + 2]];
          const q = closest(tg, A, B, Cc), d = Math.hypot(...sub(tg, q.p)); if (!best || d < best.d) best = { d, p: q.p, n: nrm(add(add(xn(a).map((v) => v * q.l[0]), xn(b), q.l[1]), xn(c), q.l[2])), w: q.l[0] >= q.l[1] && q.l[0] >= q.l[2] ? a : q.l[1] >= q.l[2] ? b : c };
        }
        return best || { p: [X[bi * 3], X[bi * 3 + 1], X[bi * 3 + 2]], n: xn(bi), w: bi };
      };
      const ds = 0.0025, y0 = E0[1], lift = (y) => rc + 0.0012 + 0.002 * Math.min(1, Math.max(0, (y - (y0 - 0.035)) / 0.01));   // over the gathers in the band, easing out below it
      const path = [add(E0, En, -0.002)], ws = [ow]; let c = add(E0, En, rc * 0.7);
      for (let s = 1; s < cd.ns; s++) {
        let tg = add(c, [0, -1, 0], ds); if (s < 6) tg = add(tg, En, 0.001);        // out of the opening, then down
        const S = surf(tg), h = dot(sub(tg, S.p), S.n); if (h < lift(tg[1]) || tg[1] > cov) tg = add(tg, S.n, lift(tg[1]) - h);   // on the cloth; free where it falls away (and under a top: pressed on until its hem)
        c = add(c, nrm(sub(tg, c)), ds); path.push(c); ws.push(S.w);
      }
      for (let it_ = 0; it_ < 6; it_++) for (let s = 2; s < path.length - 1; s++) {     // smooth the steps of the projection, never into the cloth
        const m = path[s - 1].map((x, k2) => (x + path[s + 1][k2]) / 2), q = add(path[s], sub(m, path[s]), 0.5), S = surf(q), h = dot(sub(q, S.p), S.n);
        path[s] = h < lift(q[1]) || q[1] > cov ? add(q, S.n, lift(q[1]) - h) : q; ws[s] = S.w;
      }
      // tube with a parallel-transport frame; radius: cord, knot (overhand: lumpy, 1.8x over 16 mm), tail (0.9x) and a closed end
      const g = cd.mesh.geometry, I = g.index.array, ns = path.length, Ltot = (ns - 1) * ds, knot0 = cd.len - 0.004, knot1 = cd.len + 0.014;
      let T = nrm(sub(path[1], path[0])), B = nrm(cross(T, [0, 0, 1])); if (!isFinite(B[0])) B = [1, 0, 0];
      for (let s = 0; s < ns; s++) {
        if (s > 0) { const T2 = nrm(sub(path[s], path[s - 1])); B = nrm(sub(B, T2.map((x) => x * dot(B, T2)))); T = T2; }
        const Nn = cross(T, B), L = s * ds, inK = L > knot0 && L < knot1, kf = inK ? Math.sin((Math.PI * (L - knot0)) / (knot1 - knot0)) : 0;
        const tail = L >= knot1, endc = L > Ltot - 0.002;
        for (let j = 0; j < CS; j++) {
          const a = (j / CS) * 2 * Math.PI, tw = 1 + 0.06 * Math.sin(3 * a + (2 * Math.PI * L) / 0.009);             // three twisted plies, 9 mm lay
          let r = rc * tw * (tail ? 0.9 : 1); if (inK) r *= 1 + 0.75 * kf * (0.8 + 0.2 * Math.sin(2 * a + (L - knot0) * 420)); if (endc) r *= 0.55;
          const dir = add(B.map((x) => x * Math.cos(a)), Nn, Math.sin(a)); put(g, s * CS + j, this.it.toBind(add(path[s], dir, r), ws[s]), this.it.toBind(dir, ws[s], true), ws[s]);
        }
      }
      put(g, ns * CS, this.it.toBind(path[0], ws[0]), this.it.toBind(T.map((x) => -x), ws[0], true), ws[0]); put(g, ns * CS + 1, this.it.toBind(add(path[ns - 1], T, rc * 0.3), ws[ns - 1]), this.it.toBind(T, ws[ns - 1], true), ws[ns - 1]);
      let f = 0;
      for (let s = 0; s < ns - 1; s++) for (let j = 0; j < CS; j++) { const a = s * CS + j, b = s * CS + ((j + 1) % CS), c2 = a + CS, d = b + CS; I[f++] = a; I[f++] = c2; I[f++] = d; I[f++] = a; I[f++] = d; I[f++] = b; }
      for (let j = 0; j < CS; j++) { I[f++] = ns * CS; I[f++] = (j + 1) % CS; I[f++] = j; I[f++] = ns * CS + 1; I[f++] = (ns - 1) * CS + j; I[f++] = (ns - 1) * CS + ((j + 1) % CS); }
      this.done(g);
    });
    // ---- pockets: the turned front edge (a roll standing off the cloth by up to 1.5 mm) and the opening behind it
    for (const pk of this.pk) {
      const K = pk.Q.length, gr = pk.roll.geometry, Ir = gr.index.array, gg = pk.gap.geometry, Ig = gg.index.array;
      const A = pk.Q.map((q) => this.at(q.a)), Bm = pk.Q.map((q) => this.at(q.b)), Cc = pk.Q.map((q) => this.at(q.c));
      for (let k = 0; k < K; k++) {
        const o = A[k], gw = pk.Q[k].gw, rr = 1.3 * MM, lift = 0.25 * MM + 0.45 * gw, tg = nrm(sub(A[Math.min(K - 1, k + 1)].p, A[Math.max(0, k - 1)].p)), sd = nrm(cross(o.n, tg));
        const c0 = add(o.p, o.n, rr + lift);
        for (let j = 0; j < 8; j++) { const a = (j / 8) * 2 * Math.PI, dir = add(sd.map((x) => x * Math.cos(a)), o.n, Math.sin(a)); put(gr, k * 8 + j, add(c0, dir, rr), dir, o.w); }
        // opening: from under the roll, sloping down to the back side of the pocket flush with the cloth
        put(gg, k * 3, add(o.p, o.n, lift + 0.3 * MM), o.n, o.w); put(gg, k * 3 + 1, add(Bm[k].p, Bm[k].n, 0.25 * MM + 0.15 * gw), Bm[k].n, Bm[k].w); put(gg, k * 3 + 2, add(Cc[k].p, Cc[k].n, 0.3 * MM), Cc[k].n, Cc[k].w);
      }
      let f = 0; for (let k = 0; k < K - 1; k++) for (let j = 0; j < 8; j++) { const a = k * 8 + j, b = k * 8 + ((j + 1) % 8), c2 = a + 8, d = b + 8; Ir[f++] = a; Ir[f++] = c2; Ir[f++] = d; Ir[f++] = a; Ir[f++] = d; Ir[f++] = b; }
      f = 0; for (let k = 0; k < K - 1; k++) for (let j = 0; j < 2; j++) { const a = k * 3 + j, b = a + 1, c2 = a + 3, d = b + 3; Ig[f++] = a; Ig[f++] = c2; Ig[f++] = d; Ig[f++] = a; Ig[f++] = d; Ig[f++] = b; }
      this.done(gr); this.done(gg);
    }
  }
}
