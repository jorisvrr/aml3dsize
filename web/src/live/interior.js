// The inside of open trouser legs. A trouser mesh is one layer of cloth with FrontSide shading: looking into a leg opening (from the
// front at shoe height, from low or from the side) you see the back of the leg panel from inside, which is a back face and was culled,
// so the shoe and the floor showed through the trousers ("empty / transparent" legs).
// Fix, local and light: a second skinned mesh over the SAME vertex buffers (no copy, same skinning, same body shapes) with only the
// triangles of the lower legs, drawn BackSide, so only the inside of the cloth is drawn by it and the outside stays exactly as it was.
// Its look is its own (not the outside wash or print): the turned-up hem band (outer fabric folded in) along the opening, then the
// plain unprinted reverse of the cloth, shaded darker the further it is from the opening. The leg opening itself stays open.
import * as THREE from "three";
import { occludable } from "./contact.js";
import { addPatch } from "./textile.js";

// mesh: the trouser SkinnedMesh. opts: maxY (bind-space height up to which the inside is drawn), hemY (open edges below this are hems),
// band (hem fold depth, m), inner / fold (colours), rough
export function addInterior(mesh, { maxY = 0.28, hemY = 0.2, band = 0.032, inner = 0x6c7888, fold = 0x2a3c55, rough = 0.95, name = "inside" } = {}) {
  const g = mesh.geometry, P = g.attributes.position, idx = g.index.array, n = P.count;
  // weld by position (UV seams split vertices) to find the open edges
  const key = (i) => `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`, ids = new Map(), w = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = key(i); if (!ids.has(k)) ids.set(k, ids.size); w[i] = ids.get(k); }
  const E = new Map(), first = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = w[idx[t + k]], b = w[idx[t + (k + 1) % 3]]; if (a === b) continue; const e = a < b ? a * 4194304 + b : b * 4194304 + a; E.set(e, (E.get(e) || 0) + 1); if (!first.has(a)) first.set(a, idx[t + k]); if (!first.has(b)) first.set(b, idx[t + (k + 1) % 3]); }
  const ring = [];
  for (const [e, c] of E) if (c === 1) for (const v of [Math.floor(e / 4194304), e % 4194304]) { const i = first.get(v); if (P.getY(i) < hemY) ring.push(P.getX(i), P.getY(i), P.getZ(i)); }
  if (!ring.length) return null;
  // the lower-leg triangles, and each of their points' distance to the nearest hem edge
  const tris = [], used = new Uint8Array(n);
  for (let t = 0; t < idx.length; t += 3) if (P.getY(idx[t]) < maxY && P.getY(idx[t + 1]) < maxY && P.getY(idx[t + 2]) < maxY) { tris.push(idx[t], idx[t + 1], idx[t + 2]); used[idx[t]] = used[idx[t + 1]] = used[idx[t + 2]] = 1; }
  const hemD = new Float32Array(n).fill(1);
  // the nearest hem point through a k-d tree of the hem points: the same minimum with the same arithmetic as comparing every hem point
  // (a branch is skipped only when its splitting plane is already at least as far as the best so far, so no nearer point can be in it)
  const R = ring.length / 3, ord = Int32Array.from({ length: R }, (_, k) => k * 3), node = new Int32Array(R), ax = new Int8Array(R);
  const build = (lo, hi, dep, at) => { if (lo >= hi) return; const a = dep % 3, mid = (lo + hi) >> 1, part = Array.from(ord.subarray(lo, hi)).sort((u, v) => ring[u + a] - ring[v + a]); ord.set(part, lo); node[mid] = ord[mid]; ax[mid] = a; build(lo, mid, dep + 1); build(mid + 1, hi, dep + 1); };
  build(0, R, 0);
  let x = 0, y = 0, z = 0, d = 1e9;
  const near = (lo, hi) => { if (lo >= hi) return; const mid = (lo + hi) >> 1, r = node[mid], dx = x - ring[r], dy = y - ring[r + 1], dz = z - ring[r + 2], q = dx * dx + dy * dy + dz * dz; if (q < d) d = q;
    const a = ax[mid], g = a === 0 ? dx : a === 1 ? dy : dz; if (g < 0) { near(lo, mid); if (g * g < d) near(mid + 1, hi); } else { near(mid + 1, hi); if (g * g < d) near(lo, mid); } };
  for (let i = 0; i < n; i++) if (used[i]) { x = P.getX(i); y = P.getY(i); z = P.getZ(i); d = 1e9; near(0, R); hemD[i] = Math.sqrt(d); }
  const ig = new THREE.BufferGeometry();
  for (const k of ["position", "normal", "uv", "skinIndex", "skinWeight"]) if (g.attributes[k]) ig.setAttribute(k, g.attributes[k]);
  ig.setAttribute("hemD", new THREE.BufferAttribute(hemD, 1));
  ig.setIndex(new THREE.BufferAttribute(Uint32Array.from(tris), 1));
  ig.boundingSphere = g.boundingSphere?.clone() || null;
  const m = new THREE.MeshStandardMaterial({ name: `${mesh.material?.name || "trousers"}_${name}`, color: 0xffffff, roughness: rough, metalness: 0, side: THREE.BackSide });
  m.envMapIntensity = 0.8;
  const U = { uIn: { value: new THREE.Color(inner) }, uFold: { value: new THREE.Color(fold) }, uBand: { value: band } };
  addPatch(m, "interior", (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float hemD; varying float vHem;").replace("#include <begin_vertex>", "#include <begin_vertex>\n  vHem = hemD;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uIn, uFold; uniform float uBand; varying float vHem;")
      .replace("#include <color_fragment>", `#include <color_fragment>
  // folded hem (outer fabric turned in) with a soft fold line, then the plain reverse; deeper inside the leg = less light reaches it
  float fl = smoothstep( uBand - 0.003, uBand + 0.002, vHem );
  diffuseColor.rgb = mix( uFold, uIn, fl ) * ( 1.0 - 0.28 * exp( - pow( ( vHem - uBand ) / 0.0025, 2.0 ) ) );
  diffuseColor.rgb *= mix( 0.85, 0.35, smoothstep( 0.01, 0.2, vHem ) );`);
  });
  occludable(m, addPatch);
  m.userData.u = U;
  const im = new THREE.SkinnedMesh(ig, m);
  im.name = `${mesh.name}_${name}`;
  im.bind(mesh.skeleton, mesh.bindMatrix);
  im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false;
  mesh.add(im);                                   // a child with no transform of its own: same place, shown and hidden with the trousers
  return im;
}
