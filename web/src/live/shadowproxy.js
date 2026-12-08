// Lightweight shadow / depth geometry (Phase 2.3, 8 Dec 2026). A garment can have <name>_shadow.bin (scripts/perf/shadow-proxy.mjs):
// a simplified triangle list over the garment's own vertices (the hoodie: 40% of its triangles; every vertex the body tie can move is
// kept with all its triangles). Only the hoodie has one: on the tee and longsleeve nearly every vertex can be tied, and their proxies
// changed the crease shadows at the cuffs. On the page it becomes a second SkinnedMesh that shares every vertex
// attribute, the skeleton, the depth material (cloth offsets, tie) and the visible material's shadow side with the garment, so it
// follows skinning, cloth, size, body fit and the tie exactly at every vertex it keeps. It is drawn only where depth is needed: the key
// light's shadow map (its own layer, enabled on the shadow camera) and the room-light depth picture (contact.js swaps it in there);
// the visible garment is drawn as before. ?shadowproxy=0: the full garment everywhere, as before.
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { vfetch, hasAsset } from "./asset.js";

export const PROXY_LAYER = 2;
const OFF = new URLSearchParams(location.search).get("shadowproxy") === "0";

export async function shadowProxy(mesh, url) {
  if (OFF || !hasAsset(url) || typeof WebAssembly === "undefined") return null;
  try {
    const buf = await vfetch(url).then((r) => { if (!r.ok) throw new Error(`${url} ${r.status}`); return r.arrayBuffer(); });
    const n = new Uint32Array(buf, 0, 1)[0], man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    if (man.n !== mesh.geometry.attributes.position.count) return null;           // made for another version of the garment
    await MeshoptDecoder.ready; const idx = new Uint32Array(man.count);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), man.count, 4, new Uint8Array(buf, 4 + n));
    const src = mesh.geometry, g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const p = new THREE.SkinnedMesh(g, mesh.material); p.name = `${mesh.name}_depth`; p.frustumCulled = false; p.castShadow = true; p.receiveShadow = false;
    p.bind(mesh.skeleton, mesh.bindMatrix); p.layers.set(PROXY_LAYER); p.userData.depthOf = mesh;
    // the garment's attributes, shared (and taken again whenever the garment gets a new array: size, body, trousers under it)
    p.syncGeometry = () => {
      const A = src.attributes; for (const k in A) if (g.attributes[k] !== A[k]) g.setAttribute(k, A[k]);
      for (const k in g.attributes) if (!A[k]) g.deleteAttribute(k);
      if (g.userData !== src.userData) g.userData = src.userData; p.material = mesh.material; p.customDepthMaterial = mesh.customDepthMaterial;
    };
    p.syncGeometry(); p.onBeforeShadow = p.syncGeometry;
    mesh.add(p); mesh.castShadow = false; mesh.userData.depthProxy = p;
    return p;
  } catch (e) { console.warn("shadow proxy not used:", e.message || e); return null; }
}

// the key light's shadow camera also sees the proxies' layer
export const proxyShadows = (light) => light.shadow.camera.layers.enable(PROXY_LAYER);
