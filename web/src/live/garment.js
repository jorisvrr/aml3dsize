// Outfit (hoodie + jeans + sneakers) skinned to the character's skeleton; the hoodie carries the cloth proxy.
import * as THREE from "three";
import { loader } from "./character.js";
import { ClothProxy, injectOffsets } from "./cloth.js";
import { buildCapsules } from "./picker.js";
import { addPatch, cottonMaterial, denimMaterial, maxAnisotropy } from "./textile.js";
import { GarmentSize } from "./size.js";
import { ArmClearance } from "./clear.js";
import { loadArmShape } from "./armshape.js";
import { occludable } from "./contact.js";

// Hoodie version. k2 = the rebuilt hoodie (own mesh, own weights, own room values, own maps: none of the files made for the earlier
// mesh apply to it). ?garment=old shows the earlier hoodie with its own corrections (cuffs.bin, room.bin).
// r1 = k2 re-draped in Standing Idle (longer, softer sleeves, larger hood, straighter hem); ?garment=k2 shows the version before.
const G_ = new URLSearchParams(location.search).get("garment");
export const HOODIE = G_ === "old" ? null : G_ === "k2" ? "hoodie_k2" : "hoodie_r1";
async function newHoodie(mesh, base, name) {
  const buf = await fetch(`${base}/${name}.bin`).then((r) => { if (!r.ok) throw new Error(`${name}.bin ${r.status}`); return r.arrayBuffer(); });
  const n = new Uint32Array(buf, 0, 1)[0], man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = (k, T) => new T(buf, 4 + n + man[k][0], man[k][1]);
  const g = new THREE.BufferGeometry(), A = (k, T, w, norm = false) => new THREE.BufferAttribute(at(k, T), w, norm);
  const slot = man.bones.map((b) => mesh.skeleton.bones.findIndex((x) => x.name === b)), si = at("si", Uint8Array).map((i) => slot[i]);
  g.setAttribute("position", A("pos", Float32Array, 3)); g.setAttribute("normal", A("nor", Float32Array, 3)); g.setAttribute("uv", A("uv", Float32Array, 2)); g.setAttribute("uv1", A("uv1", Float32Array, 2));
  g.setAttribute("color", A("col", Uint8Array, 4, true)); g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", A("sw", Uint8Array, 4, true));
  g.setAttribute("szS", A("szS", Int16Array, 3, true)); g.setAttribute("szX", A("szX", Int16Array, 3, true)); g.userData.szScale = man.szScale;
  if (man.anc) { g.setAttribute("anc", A("anc", Float32Array, 4)); g.setAttribute("ancN", A("ancN", Int8Array, 4, true)); g.setAttribute("ancI", new THREE.BufferAttribute(at("ancI", Uint8Array).map((i) => slot[i]), 4)); g.setAttribute("ancW", A("ancW", Uint8Array, 4, true)); }   // its own size shapes (S and XL)
  g.setIndex(A("idx", Uint32Array, 1)); mesh.geometry = g; mesh.boundingBox = null; mesh.boundingSphere = null; return man.mpu;
}

// Jeans: three broad bumps flattened (front bulge under the hem, ledge on the back thigh, dent at the hip); ?jeans=before shows them.
async function flattenJeans(mesh, base) {
  if (new URLSearchParams(location.search).get("jeans") === "before") return;
  const buf = await fetch(`${base}/jeans_r2.bin`).then((r) => { if (!r.ok) throw new Error(`jeans_r2.bin ${r.status}`); return r.arrayBuffer(); });
  const h = new Uint32Array(buf, 0, 1)[0], man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, h))), g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, o = 4 + h;
  if (P.count !== man.n) throw new Error("jeans_r2.bin does not belong to these jeans");
  const f = (A) => { const x = new Float32Array(A.count * 3); for (let i = 0; i < A.count; i++) { x[3 * i] = A.getX(i); x[3 * i + 1] = A.getY(i); x[3 * i + 2] = A.getZ(i); } return x; }, p = f(P), n = f(N);
  const ids = new Uint32Array(buf, o, man.m), dp = new Int16Array(buf, o + 4 * man.m, man.m * 3), dn = new Int16Array(buf, o + 10 * man.m, man.m * 3), s = man.scale / 32767;
  for (let i = 0; i < man.m; i++) for (let k = 0; k < 3; k++) { p[3 * ids[i] + k] += dp[3 * i + k] * s; n[3 * ids[i] + k] = dn[3 * i + k] / 32767; }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
}

// Tie to the body: each hoodie point knows its nearest spot on the body (with that spot's own skinning). If a pose would take the
// cloth below that skin, it is moved back out to the distance it has when standing (at most 4.5 mm). Standing still: no change.
const TIE = (new URLSearchParams(location.search).get("tie") || (HOODIE === "hoodie_r1" ? "0.03,0.03,0.06,0" : "0.09,0.08,0.14,0.09")).split(",").map((v) => (+v).toFixed(4));
function tieToBody(mesh) {
  const patch = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
attribute vec4 anc; attribute vec4 ancN; attribute vec4 ancI; attribute vec4 ancW;`)
      .replace("#include <skinning_vertex>", `#include <skinning_vertex>
  if ( anc.w > -0.5 ) {
    mat4 ab = ancW.x * getBoneMatrix( ancI.x ) + ancW.y * getBoneMatrix( ancI.y ) + ancW.z * getBoneMatrix( ancI.z ) + ancW.w * getBoneMatrix( ancI.w );
    vec3 ap = ( bindMatrixInverse * ab * bindMatrix * vec4( anc.xyz, 1.0 ) ).xyz, an = normalize( mat3( bindMatrixInverse ) * mat3( ab ) * mat3( bindMatrix ) * ancN.xyz );
    vec3 ad = transformed - ap; float ah = dot( ad, an ), al = length( ad - an * ah ), need = anc.w - ah - ${HOODIE === "hoodie_r1" ? "max( 0.0, - uInflate ) * 0.8" : "0.0"};
    if ( need > 0.0 ) transformed += an * min( need + 0.004 * smoothstep( 0.0, 0.003, need ), mix( ${TIE[0]}, ${TIE[3]}, max( ancN.w, 0.0 ) ) ) * ( 1.0 - smoothstep( ${TIE[1]}, ${TIE[2]}, al ) );
  }`);
  };
  for (const m of [mesh.material, mesh.customDepthMaterial]) if (m) { addPatch(m, "tie", patch); m.needsUpdate = true; }
}

export async function loadGarment(app, _name, quality, url = "/live/outfit.glb") {
  const base = url.slice(0, url.lastIndexOf("/"));
  const [gltf, meta] = await Promise.all([loader().loadAsync(url), fetch(`${base}/outfit.json`).then((r) => r.json()).catch(() => ({}))]);
  const mpu = meta.m_per_uv || { hoodie: 1.0, jeans: 1.44 };
  const root = gltf.scene;
  const bones = app.character.bones;
  const meshes = {};
  const old = []; root.traverse((o) => { if (o.isSkinnedMesh && o.name.startsWith("Hoodie")) old.push(o); });
  if (HOODIE) mpu.hoodie = await newHoodie(old[0], base, HOODIE);
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const sk = new THREE.Skeleton(o.skeleton.bones.map((b) => bones[b.name] || b), o.skeleton.boneInverses);
    o.bind(sk, o.bindMatrix);
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    if (o.name.startsWith("Hoodie")) { o.material = cottonMaterial(app.renderer, base, mpu.hoodie, HOODIE || "hoodie"); o.material.shadowSide = THREE.FrontSide; }   // only the outside casts: the lining must not shade the outside where the two lie close together
    else if (o.name.startsWith("Jeans")) o.material = denimMaterial(app.renderer, base, mpu.jeans);
    else if (o.material) { o.material.vertexColors = false; o.material.roughness = 0.8; o.material.envMapIntensity = 0.8; occludable(o.material, addPatch); }
    meshes[o.name] = o;
  });
  if (HOODIE === "hoodie_r1" && meshes.Jeans) await flattenJeans(meshes.Jeans, base);
  app.scene.add(root);
  maxAnisotropy(root, app.renderer);
  const hoodie = Object.values(meshes).find((m) => m.name.startsWith("Hoodie"));
  const capsules = buildCapsules(app.character);
  let cloth = null;
  if (hoodie && quality.cloth !== false) {
    cloth = new ClothProxy(hoodie, capsules, { iterations: (quality.clothIterations ?? 4) + 1, substeps: 1 });
    injectOffsets(hoodie.material, cloth.uniforms);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    injectOffsets(depth, cloth.uniforms);
    hoodie.customDepthMaterial = depth;
    hoodie.material.needsUpdate = true;
  }
  const size = hoodie ? new GarmentSize(hoodie) : null;
  // ArmClearance was tuned to the earlier hoodie; on this one it pushed the sleeve off the arm and opened the armpit, so it stays with the old mesh
  const clear = hoodie && !HOODIE && !new URLSearchParams(location.search).has("noclear") ? new ArmClearance(app, hoodie) : null;
  // r1: the body tie stays only where the hem rests on the jeans; arm positions have their own corrections
  const arms = hoodie && HOODIE === "hoodie_r1" && !new URLSearchParams(location.search).has("noarms") ? await loadArmShape(app, hoodie, `${base}/hoodie_r1_arms.bin`) : null;
  if (hoodie?.geometry.attributes.anc && !new URLSearchParams(location.search).has("notie")) tieToBody(hoodie);
  return {
    root, meshes, hoodie, cloth, capsules, size, clear, arms,
    update(dt) {
      for (const c of capsules) c.update();
      size?.update(dt);
      cloth?.update(dt);
      clear?.update();
      arms?.update();
    },
  };
}
