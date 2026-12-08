// Garment construction that must have thickness or a silhouette, not only a drawing in the texture (AML trousers):
//   rims     the cut edges are one cloth layer in the simulation; the waistband top (band folded over, about 3 mm) and the turned hems
//            (three layers, about 2.5 mm) get a narrow strip turned inward along the edge, so the edge reads as thick cloth
//   loops    denim belt loops: 12 mm strips standing 1.5 mm off the waistband, a little longer than the band (bar-tacked above and below)
//   button   the shank button at the wearer's left end of the waistband (gunmetal)
// All are skinned with the trouser points they sit on (same skeleton, same bind matrix), so they follow the idle and every body / size
// drape: update() rebuilds them from the drape that Bottoms.place() has just put in (bind space). Positions come from texport.py
// (head.construction, WB pattern metres) and the mesh's own open edges. Small: a few thousand triangles in all.
import * as THREE from "three";
import { occludable } from "./contact.js";
import { addPatch } from "./textile.js";
import { SweatParts, patternLocator } from "./sweatparts.js";

const MM = 0.001;

// open edges of the welded cloth as closed loops of welded points
function loopsOf(FW) {
  const E = new Map();
  for (let t = 0; t < FW.length; t += 3) for (let k = 0; k < 3; k++) { const a = FW[t + k], b = FW[t + (k + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`; const e = E.get(key); if (e) e.n++; else E.set(key, { a, b, n: 1 }); }
  const next = new Map();
  for (const e of E.values()) if (e.n === 1) { (next.get(e.a) || next.set(e.a, []).get(e.a)).push(e.b); (next.get(e.b) || next.set(e.b, []).get(e.b)).push(e.a); }
  const seen = new Set(), out = [];
  for (const s of next.keys()) {
    if (seen.has(s)) continue;
    const L = [s]; seen.add(s); let prev = -1, cur = s;
    for (;;) { const nx = (next.get(cur) || []).find((q) => q !== prev && !seen.has(q)); if (nx === undefined) break; L.push(nx); seen.add(nx); prev = cur; cur = nx; }
    if (L.length > 8) out.push(L);
  }
  return out;
}

export class Construction {
  constructor(it) {
    this.it = it; const { H, m, inv, mesh } = it, g = mesh.geometry;
    this.first = new Int32Array(it.n).fill(-1); for (let j = 0; j < m; j++) if (this.first[inv[j]] < 0) this.first[inv[j]] = j;
    const P = it.P, L = loopsOf(it.FW), my = (l) => l.reduce((s, i) => s + P[i * 3 + 1], 0) / l.length;
    L.sort((a, b) => my(b) - my(a));
    this.rings = [];
    const sweat = it.kind === "sweat", T_ = sweat ? [0.016, 0.02] : [0.022, 0.045];                       // black fleece: no worn fold
    if (L.length) this.rings.push({ loop: L[0], t: 3 * MM, tone: T_[0] });                                  // waistband top
    for (const l of L.slice(1)) if (my(l) < 0.25) this.rings.push({ loop: l, t: 2.5 * MM, tone: T_[1] });   // hems (worn lighter at the fold)
    const C = H.construction || {}, pr = g.attributes.uv1.array, base = H.panel?.WB ?? 100;
    const near = (x, y) => { let best = 1e9, b = 0; for (let j = 0; j < m; j++) { const dx = pr[j * 2] - (base + x), dy = pr[j * 2 + 1] - y; if (Math.abs(dx) > 0.5) continue; const d = dx * dx + dy * dy; if (d < best) { best = d; b = j; } } return inv[b]; };
    this.pins = []; const loc = (this.loc = patternLocator(it)), L_ = (x, y) => loc.locate("WB", x, y);
    // each pin: the exact pattern point (triangle + barycentric weights) and two points 8 mm either side of it along the band, so a loop
    // stands square to the band (as in the product photo) wherever the band curves or shears; the old frame took the nearest render point
    // and its neighbour, which on the band's coarse triangles tilted the loops by up to about 30 degrees
    const pin = (kind, x, y) => ({ kind, q: L_(x, y), ql: L_(x - 0.008, y), qr: L_(x + 0.008, y), h: C.wh });
    if (C.loops) for (const x of C.loops) this.pins.push(pin("loop", x, C.wh / 2));
    if (C.button) this.pins.push(pin("button", C.button[0], C.button[1]));
    // materials: plain matte denim for the cloth parts (the colour of the washed-black base at that place), gunmetal for the button
    const cloth = (c) => { const m_ = new THREE.MeshStandardMaterial({ color: new THREE.Color(c, c, c * 1.04), roughness: 0.95, metalness: 0, side: THREE.DoubleSide, name: "AML_Denim_edge" }); m_.envMapIntensity = 0.8; occludable(m_, addPatch); return m_; };
    this.parts = [];
    for (const r of this.rings) this.parts.push(this.part(cloth(r.tone), 2 * r.loop.length, r.loop.length * 6));
    const nl = this.pins.filter((p) => p.kind === "loop").length;
    if (nl) this.parts.push(this.part(cloth(0.03), nl * 24, nl * 36));
    if (this.pins.some((p) => p.kind === "button")) { const bm = new THREE.MeshStandardMaterial({ color: 0x5a5a5e, roughness: 0.38, metalness: 0.85, side: THREE.DoubleSide, name: "AML_Denim_button" }); occludable(bm, addPatch); this.parts.push(this.part(bm, 2 * 24 + 2, 24 * 12)); }
    // sweatpants: gathered band, drawstring openings, cords with knots, pocket openings (sweatparts.js)
    if (C.eyelets) this.sweat = new SweatParts(it, C, (g_, k, p, n, w) => this.put(g_, k, p, n, w), (mt, nv, ni) => this.part(mt, nv, ni), cloth(0.017));
    this.update();
  }

  part(mat, nv, ni) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array(nv * 4), 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(ni), 1));
    const sm = new THREE.SkinnedMesh(g, mat); sm.name = `${this.it.mesh.name}_${mat.name}`; sm.bind(this.it.mesh.skeleton, this.it.mesh.bindMatrix); sm.frustumCulled = false; sm.castShadow = true; sm.receiveShadow = true;
    this.it.mesh.add(sm); return sm;
  }

  // one vertex: position, normal and the skin of welded point w
  put(g, k, p, n, w) {
    const A = g.attributes; A.position.array.set(p, k * 3); A.normal.array.set(n, k * 3);
    for (let q = 0; q < 4; q++) { A.skinIndex.array[k * 4 + q] = this.it.wsi[w * 4 + q]; A.skinWeight.array[k * 4 + q] = this.it.sw[w * 4 + q]; }
  }

  update() {
    const P = this.it.P, N = this.it.N, v = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
    const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nrm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let pi = 0;
    // rims: edge point and the same point moved inward by the thickness; quads between neighbours
    for (const r of this.rings) {
      const g = this.parts[pi++].geometry, L = r.loop, n = L.length, I = g.index.array;
      for (let i = 0; i < n; i++) {
        const w = L[i], p = v(P, w), nn = v(N, w), a = v(P, L[(i + 1) % n]), b = v(P, L[(i + n - 1) % n]), along = nrm(sub(a, b)), face = nrm(cross(along, nn));
        this.put(g, 2 * i, p, face, w); this.put(g, 2 * i + 1, add(p, nn, -r.t), face, w);
        const j = (i + 1) % n, o = i * 6; I[o] = 2 * i; I[o + 1] = 2 * j; I[o + 2] = 2 * i + 1; I[o + 3] = 2 * j; I[o + 4] = 2 * j + 1; I[o + 5] = 2 * i + 1;
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.skinIndex.needsUpdate = g.attributes.skinWeight.needsUpdate = g.index.needsUpdate = true; g.computeBoundingSphere();
    }
    const frame = (pin) => { const A = this.loc.at(pin.q), p = A.p, n = A.n; let u = nrm(cross(n, sub(this.loc.at(pin.qr).p, this.loc.at(pin.ql).p))); if (u[1] < 0) u = u.map((c) => -c); return { p, n, t: nrm(cross(u, n)), u, w: A.w }; };      // u: in the cloth, square to the band
    // belt loops: boxes 12 mm wide x 2.5 mm thick, 1.5 mm off the band; top flush with the band's top edge (sewn into it), bottom 8 mm below
    // the band seam (the bar tack)
    const loops = this.pins.filter((q) => q.kind === "loop");
    if (loops.length) {
      const g = this.parts[pi++].geometry, I = g.index.array; let k = 0, o = 0;
      for (const pin of loops) {
        const F = frame(pin), top = pin.h / 2 - 0.5 * MM, bot = -pin.h / 2 - 8 * MM, c = add(add(F.p, F.n, 1.5 * MM + 1.25 * MM), F.u, (top + bot) / 2), ax = [[F.n, 1.25 * MM], [F.t, 6 * MM], [F.u, (top - bot) / 2]];
        for (let a = 0; a < 3; a++) for (const sg of [1, -1]) {            // the six faces: normal axis a, sign sg; the other two axes span it
          const [d, sd] = ax[a], [e1, s1] = ax[(a + 1) % 3], [e2, s2] = ax[(a + 2) % 3], dn = d.map((x) => x * sg), ctr = add(c, d, sg * sd);
          const q = [add(add(ctr, e1, -s1), e2, -s2), add(add(ctr, e1, s1), e2, -s2), add(add(ctr, e1, s1), e2, s2), add(add(ctr, e1, -s1), e2, s2)];
          q.forEach((x, i) => this.put(g, k + i, x, dn, F.w));
          for (const t of sg > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) I[o++] = k + t; k += 4;
        }
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.skinIndex.needsUpdate = g.attributes.skinWeight.needsUpdate = g.index.needsUpdate = true; g.computeBoundingSphere();
    }
    // button: a flat cylinder, 17 mm across, 3 mm high, on the band
    const bt = this.pins.find((q) => q.kind === "button");
    if (bt) {
      const g = this.parts[pi++].geometry, I = g.index.array, F = frame(bt), R = 8.5 * MM, n = 24, top = add(F.p, F.n, 3.5 * MM), bot = add(F.p, F.n, 0.5 * MM); let o = 0;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, r = add(F.t.map((x) => x * Math.cos(a)), F.u.map((x) => x * Math.sin(a))), rim = nrm(add(r, F.n, 0.25));
        this.put(g, i, add(top, r, R * 0.97), nrm(add(F.n, r, 0.35)), F.w); this.put(g, n + i, add(bot, r, R), rim, F.w);
      }
      this.put(g, 2 * n, add(top, F.n, 0.6 * MM), F.n, F.w); this.put(g, 2 * n + 1, bot, F.n.map((x) => -x), F.w);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.set([2 * n, i, j, i, n + i, n + j, i, n + j, j], o); o += 9; }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.skinIndex.needsUpdate = g.attributes.skinWeight.needsUpdate = g.index.needsUpdate = true; g.computeBoundingSphere();
    }
    this.sweat?.update();
  }
}
