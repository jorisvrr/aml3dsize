// Outfit (hoodie + jeans + sneakers) skinned to the character's skeleton; the hoodie carries the cloth proxy.
import * as THREE from "three";
import { vfetch, hasAsset } from "./asset.js";
import { loader } from "./character.js";
import { ClothProxy, injectOffsets } from "./cloth.js";
import { buildCapsules } from "./picker.js";
import { addPatch, cottonMaterial, denimMaterial, maxAnisotropy } from "./textile.js";
import { GarmentSize } from "./size.js";
import { ArmClearance } from "./clear.js";
import { loadArmShape } from "./armshape.js";
import { occludable } from "./contact.js";
import { replaceShoes, shoeChoice } from "./shoes.js";
import { addInterior } from "./interior.js";
import { shadowProxy } from "./shadowproxy.js";

// Hoodie version. k2 = the rebuilt hoodie (own mesh, own weights, own room values, own maps: none of the files made for the earlier
// mesh apply to it). ?garment=old shows the earlier hoodie with its own corrections (cuffs.bin, room.bin).
// r1 = k2 re-draped in Standing Idle (longer, softer sleeves, larger hood, straighter hem); ?garment=k2 shows the version before.
const G_ = new URLSearchParams(location.search).get("garment");
// Development preview: ?garment=tee | ls starts with the T-shirt / long sleeve. Every product page can switch between all three garments live.
export const KIND = G_ === "tee" ? "tee" : G_ === "ls" ? "longsleeve" : "hoodie";
// r2 (default): one neck rib joined at centre back, jersey thickness, own fabric per garment, sizes on every body (fit_tee / fit_ls); &rev=r1 the first version.
const R1 = new URLSearchParams(location.search).get("rev") === "r1";
// mesh of each garment (null = the earliest hoodie, ?garment=old); HOODIE is the hoodie's own
export const MESH = { hoodie: G_ === "old" ? null : G_ === "k2" ? "hoodie_k2" : "hoodie_r1", tee: R1 ? "tee_r1" : "tee_r2", longsleeve: R1 ? "ls_r1" : "ls_r2" };
export const HOODIE = MESH.hoodie;
const FITDIRS = { hoodie_r1: "fit", tee_r2: "dev/fit_tee", ls_r2: "dev/fit_ls" };
export const fitDir = (kind) => FITDIRS[MESH[kind]] || null;
export const FITDIR = fitDir(KIND);
const isNew = (name) => name === "hoodie_r1" || /^(tee|ls)_r/.test(name || "");   // meshes made by the build_r workflow (own weights, tie, maps)
const NEWMESH = isNew(MESH[KIND]);
// <name>q.bin (scripts/perf/quantize-garment.mjs): the same arrays, positions / normals / uv / anchors in 16-bit steps over their own
// range (at most 0.012 mm off), the triangle list as deltas, all byte-planar; decoded here to the arrays the original file holds
function decodeGarment(buf, man, o) {
  const D = {}, T = { Uint8Array, Int8Array, Int16Array, Uint16Array, Uint32Array, Float32Array };
  for (const [k, e] of Object.entries(man.q)) {
    const [off, cnt] = man[k], B = e.t === "q16" ? 2 : e.t === "zigzag32" ? 4 : e.b, src = new Uint8Array(buf, o + off, cnt * B), raw = new Uint8Array(cnt * B);
    for (let b = 0; b < B; b++) for (let i = 0; i < cnt; i++) raw[i * B + b] = src[b * cnt + i];
    if (e.t === "q16") { const q = new Uint16Array(raw.buffer), f = new Float32Array(cnt); for (let i = 0; i < cnt; i++) { const c = i % e.w; f[i] = e.lo[c] + q[i] * e.sc[c]; } D[k] = f; }
    else if (e.t === "zigzag32") { const z = new Uint32Array(raw.buffer), f = new Uint32Array(cnt); let p = 0; for (let i = 0; i < cnt; i++) { p += (z[i] >>> 1) ^ -(z[i] & 1); f[i] = p; } D[k] = f; }
    else D[k] = new T[e.ty](raw.buffer);
  }
  return D;
}
async function newHoodie(mesh, base, name) {
  const dir = `${base}/${name.startsWith("hoodie") ? "" : "dev/"}`, file = hasAsset(`${dir}${name}q.bin`) && new URLSearchParams(location.search).get("mesh") !== "full" ? `${name}q.bin` : `${name}.bin`;   // ?mesh=full: the original file
  const buf = await vfetch(`${dir}${file}`).then((r) => { if (!r.ok) throw new Error(`${file} ${r.status}`); return r.arrayBuffer(); });
  const n = new Uint32Array(buf, 0, 1)[0], man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), D = man.q ? decodeGarment(buf, man, 4 + n) : null, at = (k, T) => (D ? D[k] : new T(buf, 4 + n + man[k][0], man[k][1]));
  const g = new THREE.BufferGeometry(), A = (k, T, w, norm = false) => new THREE.BufferAttribute(at(k, T), w, norm);
  const slot = man.bones.map((b) => mesh.skeleton.bones.findIndex((x) => x.name === b)), si = at("si", Uint8Array).map((i) => slot[i]);
  g.setAttribute("position", A("pos", Float32Array, 3)); g.setAttribute("normal", A("nor", Float32Array, 3)); g.setAttribute("uv", A("uv", Float32Array, 2)); g.setAttribute("uv1", A("uv1", Float32Array, 2));
  g.setAttribute("color", A("col", Uint8Array, 4, true)); g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", A("sw", Uint8Array, 4, true));
  g.setAttribute("szS", A("szS", Int16Array, 3, true)); g.setAttribute("szX", A("szX", Int16Array, 3, true)); g.userData.szScale = man.szScale;
  if (man.anc) { g.setAttribute("anc", A("anc", Float32Array, 4)); g.setAttribute("ancN", A("ancN", Int8Array, 4, true)); g.setAttribute("ancI", new THREE.BufferAttribute(at("ancI", Uint8Array).map((i) => slot[i]), 4)); g.setAttribute("ancW", A("ancW", Uint8Array, 4, true)); }   // its own size shapes (S and XL)
  g.setIndex(A("idx", Uint32Array, 1)); mesh.geometry = g; mesh.boundingBox = null; mesh.boundingSphere = null; return man.mpu;
}

// Jeans: three broad bumps flattened (front bulge under the hem, ledge on the back thigh, dent at the hip); ?jeans=before shows them.
// r3 (default): r2 + the lower legs dropped again onto the sneakers (visual-match/work/collection/trousers/jfix.py), so the front hem lies
// outside the shoe over the tongue and laces instead of behind the tongue; ?jeans=r2 shows the version before.
async function flattenJeans(mesh, base) {
  const q = new URLSearchParams(location.search).get("jeans"); if (q === "before") return;
  const file = q === "r2" ? "jeans_r2.bin" : "jeans_r3.bin";
  const buf = await vfetch(`${base}/${file}`).then((r) => { if (!r.ok) throw new Error(`${file} ${r.status}`); return r.arrayBuffer(); });
  const h = new Uint32Array(buf, 0, 1)[0], man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, h))), g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, o = 4 + h;
  if (P.count !== man.n) throw new Error(`${file} does not belong to these jeans`);
  const f = (A) => { const x = new Float32Array(A.count * 3); for (let i = 0; i < A.count; i++) { x[3 * i] = A.getX(i); x[3 * i + 1] = A.getY(i); x[3 * i + 2] = A.getZ(i); } return x; }, p = f(P), n = f(N);
  const ids = new Uint32Array(buf, o, man.m), dp = new Int16Array(buf, o + 4 * man.m, man.m * 3), dn = new Int16Array(buf, o + 10 * man.m, man.m * 3), s = man.scale / 32767;
  for (let i = 0; i < man.m; i++) for (let k = 0; k < 3; k++) { p[3 * ids[i] + k] += dp[3 * i + k] * s; n[3 * ids[i] + k] = dn[3 * i + k] / 32767; }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
}

// Tie to the body: each hoodie point knows its nearest spot on the body (with that spot's own skinning). If a pose would take the
// cloth below that skin, it is moved back out to the distance it has when standing (at most 4.5 mm). Standing still: no change.
const tieOf = (nm) => (new URLSearchParams(location.search).get("tie") || (nm ? "0.03,0.03,0.06,0" : "0.09,0.08,0.14,0.09")).split(",").map((v) => (+v).toFixed(4));
function tieToBody(mesh, NEWMESH = true) {
  const TIE = tieOf(NEWMESH);
  const patch = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
attribute vec4 anc; attribute vec4 ancN; attribute vec4 ancI; attribute vec4 ancW;`)
      .replace("#include <skinning_vertex>", `#include <skinning_vertex>
  if ( anc.w > -0.5 ) {
    mat4 ab = ancW.x * getBoneMatrix( ancI.x ) + ancW.y * getBoneMatrix( ancI.y ) + ancW.z * getBoneMatrix( ancI.z ) + ancW.w * getBoneMatrix( ancI.w );
    vec3 ap = ( bindMatrixInverse * ab * bindMatrix * vec4( anc.xyz, 1.0 ) ).xyz, an = normalize( mat3( bindMatrixInverse ) * mat3( ab ) * mat3( bindMatrix ) * ancN.xyz );
    vec3 ad = transformed - ap; float ah = dot( ad, an ), al = length( ad - an * ah ), need = anc.w - ah - ${NEWMESH ? "max( 0.0, - uInflate ) * 0.8" : "0.0"};
    if ( need > 0.0 ) transformed += an * min( need + 0.004 * smoothstep( 0.0, 0.003, need ), mix( ${TIE[0]}, ${TIE[3]}, max( ancN.w, 0.0 ) ) ) * ( 1.0 - smoothstep( ${TIE[1]}, ${TIE[2]}, al ) );
  }`);
  };
  for (const m of [mesh.material, mesh.customDepthMaterial]) if (m) { addPatch(m, "tie", patch); m.needsUpdate = true; }
}

export async function loadGarment(app, _name, quality, url = "/live/outfit.glb", kind = KIND) {
  const base = url.slice(0, url.lastIndexOf("/"));
  const [gltf, meta] = await Promise.all([loader().loadAsync(url), vfetch(`${base}/outfit.json`).then((r) => r.json()).catch(() => ({}))]);
  const mpu = meta.m_per_uv || { hoodie: 1.0, jeans: 1.44 };
  const root = gltf.scene;
  const bones = app.character.bones;
  const meshes = {};
  const old = []; root.traverse((o) => { if (o.isSkinnedMesh && o.name.startsWith("Hoodie")) old.push(o); });
  const tmpl = old[0], glbGeo = tmpl.geometry;     // the glb's hoodie: its skeleton is shared by every garment (so the body sizes reach all of them)
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const sk = new THREE.Skeleton(o.skeleton.bones.map((b) => bones[b.name] || b), o.skeleton.boneInverses);
    o.bind(sk, o.bindMatrix);
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    if (o.name.startsWith("Jeans")) o.material = denimMaterial(app.renderer, base, mpu.jeans);
    else if (!o.name.startsWith("Hoodie") && o.material) { o.material.vertexColors = false; o.material.roughness = 0.8; o.material.envMapIntensity = 0.8; occludable(o.material, addPatch); }
    meshes[o.name] = o;
  });
  if (NEWMESH && meshes.Jeans) await flattenJeans(meshes.Jeans, base);
  if (meshes.Jeans && new URLSearchParams(location.search).get("interior") !== "off") addInterior(meshes.Jeans);   // the inside of the leg openings (?interior=off: before)
  if (shoeChoice() !== "scan") {             // the fitted canvas sneakers in place of the scans (kept in outfit.glb: ?shoes=scan)
    const made = await replaceShoes(app, base, root);
    if (made) { for (const k of Object.keys(meshes)) if (!meshes[k].parent) delete meshes[k]; for (const m of [...made.L, ...made.R]) meshes[m.name] = m; }
  }
  const parent = tmpl.parent;
  const capsules = buildCapsules(app.character);

  // one slot per garment: its own mesh (same skeleton), material, cloth, size and arm corrections. Made once, kept for coming back.
  const slots = {};
  async function make(k) {
    const name = MESH[k];
    let mesh;
    if (k === "hoodie") { mesh = tmpl; if (name) mpu.hoodie = await newHoodie(mesh, base, name); else mesh.geometry = glbGeo; }
    else {
      mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), undefined); mesh.name = `Hoodie_${k}`;
      mesh.bind(tmpl.skeleton, tmpl.bindMatrix); mesh.position.copy(tmpl.position); mesh.quaternion.copy(tmpl.quaternion); mesh.scale.copy(tmpl.scale);
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      mpu[k] = await newHoodie(mesh, base, name);
    }
    mesh.material = cottonMaterial(app.renderer, base, k === "hoodie" ? mpu.hoodie : mpu[k], name || "hoodie"); mesh.material.shadowSide = THREE.FrontSide;   // only the outside casts: the lining must not shade the outside where the two lie close together
    let cloth = null;
    if (quality.cloth !== false) {
      cloth = await ClothProxy.create(mesh, capsules, { iterations: (quality.clothIterations ?? 4) + 1, substeps: 1 });
      if (app.character?.body && !new URLSearchParams(location.search).has("nobodycollide")) cloth.useBody(app.character.body, meshes.Jeans);
      injectOffsets(mesh.material, cloth.uniforms);
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      injectOffsets(depth, cloth.uniforms);
      mesh.customDepthMaterial = depth;
      mesh.material.needsUpdate = true;
      // lighter geometry for the shadow map and the room-light depth picture, when the garment has one (shadowproxy.js)
      if (name) await shadowProxy(mesh, `${base}/${name.startsWith("hoodie") ? "" : "dev/"}${name}_shadow.bin`);
    }
    const size = new GarmentSize(mesh);
    // ArmClearance was tuned to the earlier hoodie; on the newer meshes it pushed the sleeve off the arm and opened the armpit, so it stays with the old mesh
    const clear = k === "hoodie" && !name && !new URLSearchParams(location.search).has("noclear") ? new ArmClearance(app, mesh) : null;
    // r1: the body tie stays only where the hem rests on the jeans; arm positions have their own corrections
    const arms = name === "hoodie_r1" && !new URLSearchParams(location.search).has("noarms") ? await loadArmShape(app, mesh, `${base}/hoodie_r1_arms.bin`) : null;
    if (mesh.geometry.attributes.anc && !new URLSearchParams(location.search).has("notie")) tieToBody(mesh, isNew(name));
    return { kind: k, name, mesh, cloth, size, clear, arms };
  }
  const want = new Map();
  const slot = (k) => { if (!want.has(k)) { const p = make(k).then((s) => (slots[k] = s)); p.catch(() => want.delete(k)); want.set(k, p); } return want.get(k); };

  const g = {
    root, meshes, capsules, kind: null, hoodie: null, cloth: null, size: null, clear: null, arms: null, slots, tmpl, parent, base,   // tmpl / parent: the shared skeleton and its place (trousers bind to it too)
    prepare: slot,                                   // load a garment without showing it
    // show this garment: the one before is taken off the figure, its drag let go and its cloth stopped (kept loaded for coming back)
    async use(k) {
      const s = await slot(k);
      if (g.kind === k) return s;
      const prev = g.kind && slots[g.kind];
      if (prev) { prev.cloth?.dropGrabs(); prev.mesh.removeFromParent(); }
      if (!s.mesh.parent) parent.add(s.mesh);
      Object.assign(g, { kind: k, hoodie: s.mesh, cloth: s.cloth, size: s.size, clear: s.clear, arms: s.arms });
      s.cloth?.reshape?.();
      maxAnisotropy(s.mesh, app.renderer);
      return s;
    },
    update(dt) {
      for (const c of capsules) c.update();
      g.size?.update(dt);
      g.cloth?.update(dt);
      g.clear?.update();
      g.arms?.update();
    },
  };
  tmpl.removeFromParent();
  app.scene.add(root);
  await g.use(kind);
  maxAnisotropy(root, app.renderer);
  return g;
}
