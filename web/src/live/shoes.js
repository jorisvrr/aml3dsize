// Sneakers from "37 Shoe model.blend": a canvas low-top (canvas upper and tongue, rubber cupsole with toe cap and foxing,
// a dark sole stripe, cotton laces, metal eyelets). The source file has no materials, so the ones here are made for it, one per part.
// The geometry is fitted onto the mannequin's feet in the bind pose (worn: the tongue, laces and upper lie on the foot) and skinned
// to the foot and toe bones, so it takes over the scan sneakers' place in outfit.glb exactly. ?shoes=scan shows the old ones.
import * as THREE from "three";
import { vfetch } from "./asset.js";
import { occludable } from "./contact.js";
import { addPatch } from "./textile.js";

export const shoeChoice = () => new URLSearchParams(location.search).get("shoes") || "37";

// plain-weave cotton duck: height of two crossing yarn sets with a little slub, as a tiling normal map (+ roughness in G)
function canvasMaps(n = 128, periods = 8) {
  const h = new Float32Array(n * n), rnd = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
  const slub = Array.from({ length: periods * 2 }, (_, i) => 0.85 + 0.3 * rnd(i + 1)), slubW = Array.from({ length: periods * 2 }, (_, i) => 0.85 + 0.3 * rnd(i + 91));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / n) * periods * 2, v = (y / n) * periods * 2, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv;
    const over = (iu + iv) % 2 === 0;                                  // which yarn lies on top at this crossing
    const warp = Math.sin(Math.PI * fu) * slub[iu % slub.length], weft = Math.sin(Math.PI * fv) * slubW[iv % slubW.length];
    h[y * n + x] = over ? warp * (0.6 + 0.4 * Math.sin(Math.PI * fv)) : weft * (0.6 + 0.4 * Math.sin(Math.PI * fu));
  }
  const nm = new Uint8Array(n * n * 4), s = 1.6;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const H = (a, b) => h[((b + n) % n) * n + ((a + n) % n)], dx = (H(x + 1, y) - H(x - 1, y)) * s, dy = (H(x, y + 1) - H(x, y - 1)) * s, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    nm.set([(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], i);
  }
  const t = new THREE.DataTexture(nm, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// one colourway, picked to sit with the old white scans and the black trousers: natural canvas, off-white rubber, black stripe
const LOOK = {
  canvas: { color: 0xe4dfd3, roughness: 0.92, sheen: 0.4, sheenRoughness: 0.8, sheenColor: 0xffffff, weave: 1.1e-3 },   // weave period ~1.1 mm
  rubber: { color: 0xefede6, roughness: 0.62, clearcoat: 0.08, clearcoatRoughness: 0.6 },
  stripe: { color: 0x1d1d1f, roughness: 0.5 },
  laces: { color: 0xf1efe9, roughness: 0.95, sheen: 0.5, sheenRoughness: 0.7, sheenColor: 0xffffff },
  eyelets: { color: 0x8d8f93, roughness: 0.32, metalness: 1.0 },
};

function material(part, mpu, weave) {
  const { weave: period, ...p } = LOOK[part];
  const m = new THREE.MeshPhysicalMaterial({ ...p, color: new THREE.Color(p.color), ...(p.sheenColor !== undefined ? { sheenColor: new THREE.Color(p.sheenColor) } : {}), side: THREE.FrontSide });
  m.name = `shoe_${part}`;
  if (period && weave) { m.normalMap = weave; const r = mpu / (period * 8); m.normalMap.repeat.set(r, r); m.normalScale.set(0.55, 0.55); }
  m.envMapIntensity = 0.8;
  occludable(m, addPatch);
  return m;
}

// Replace the scan sneakers (children of Shoe_L / Shoe_R in outfit.glb) with the fitted pair. Same parents, transforms and skeleton.
export async function replaceShoes(app, base, root) {
  const groups = {}; root.traverse((o) => { if (/^Shoe_[LR]$/.test(o.name)) groups[o.name.slice(-1)] = o; });
  if (!groups.L || !groups.R) return null;
  const buf = await vfetch(`${base}/shoes_37.bin`).then((r) => { if (!r.ok) throw new Error(`shoes ${r.status}`); return r.arrayBuffer(); });
  const jl = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))), at = 4 + jl;
  const weave = canvasMaps(), mats = {}, made = { L: [], R: [] };
  for (const side of ["L", "R"]) {
    const g = groups[side], old = []; g.traverse((o) => { if (o.isSkinnedMesh) old.push(o); });
    const ref = old[0], bones = ref.skeleton.bones.map((b) => b.name), map = meta.bones[side].map((n) => bones.indexOf(n));
    if (map.some((i) => i < 0)) throw new Error("shoe bones missing");
    for (const p of meta.parts.filter((q) => q.side === side)) {
      const geo = new THREE.BufferGeometry(), n = p.count;
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(buf, at + p.position, n * 3), 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(buf, at + p.normal, n * 3), 3, true));
      geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(buf, at + p.uv, n * 2), 2));
      const si = new Uint8Array(buf, at + p.skinIndex, n * 4).slice(); for (let i = 0; i < si.length; i++) si[i] = map[si[i]] ?? 0;
      geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(Uint16Array.from(si), 4));
      geo.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(buf, at + p.skinWeight, n * 4), 4, true));
      geo.setIndex(new THREE.BufferAttribute(p.index32 ? new Uint32Array(buf, at + p.indices, p.index) : new Uint16Array(buf, at + p.indices, p.index), 1));
      geo.computeBoundingSphere();
      mats[p.part] = mats[p.part] || material(p.part, meta.m_per_uv[p.part], weave);
      const m = new THREE.SkinnedMesh(geo, mats[p.part]); m.name = `shoe37_${p.part}_${side}`;
      m.position.copy(ref.position); m.quaternion.copy(ref.quaternion); m.scale.copy(ref.scale);
      m.bind(ref.skeleton, ref.bindMatrix);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      g.add(m); made[side].push(m);
    }
    for (const o of old) { o.removeFromParent(); o.geometry.dispose(); for (const k of ["map", "normalMap"]) o.material?.[k]?.dispose(); o.material?.dispose?.(); }
  }
  return made;
}
