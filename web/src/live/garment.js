// Outfit (hoodie + jeans + sneakers) skinned to the character's skeleton; the hoodie carries the cloth proxy.
import * as THREE from "three";
import { loader } from "./character.js";
import { ClothProxy, injectOffsets } from "./cloth.js";
import { buildCapsules } from "./picker.js";
import { addTextileDetail, maxAnisotropy } from "./textile.js";
import { GarmentSize } from "./size.js";

export async function loadGarment(app, _name, quality, url = "/live/outfit.glb") {
  const base = url.slice(0, url.lastIndexOf("/"));
  const [gltf, meta] = await Promise.all([loader().loadAsync(url), fetch(`${base}/outfit.json`).then((r) => r.json()).catch(() => ({}))]);
  const mpu = meta.m_per_uv || { hoodie: 1.0, jeans: 1.44 };
  const root = gltf.scene;
  const bones = app.character.bones;
  const meshes = {};
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const sk = new THREE.Skeleton(o.skeleton.bones.map((b) => bones[b.name] || b), o.skeleton.boneInverses);
    o.bind(sk, o.bindMatrix);
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    const m = o.material;
    if (m) {
      m.envMapIntensity = 0.7;
      if (o.name.startsWith("Hoodie") || o.name.startsWith("Jeans")) {
        // matte textiles: the baked colour + normal carry the detail; roughness and sheen set here
        const hood = o.name.startsWith("Hoodie");
        m.roughnessMap = null;
        m.metalnessMap = null;
        m.metalness = 0;
        m.roughness = hood ? 0.92 : 0.86;
        m.sheen = hood ? 0.35 : 0.12;
        m.sheenRoughness = 0.85;
        m.sheenColor?.setRGB(hood ? 0.22 : 0.35, hood ? 0.22 : 0.4, hood ? 0.23 : 0.48);
        m.specularIntensity = 0.35;
        // the garments are double-layer: back-face rendering made the inner layer z-fight with the outer one
        m.side = THREE.FrontSide;
        if (!hood) m.color.setScalar(1.32);   // match the approved light vintage wash of the Cycles master
        m.envMapIntensity = hood ? 0.55 : 0.6;
        if (m.normalMap) m.normalScale.set(1, 1);
        addTextileDetail(m, app.renderer, hood
          ? { base, kind: "cotton", repeat: mpu.hoodie / 0.271, normalScale: 0.75, roughAmp: 0.07, toneAmp: 0.14 }
          : { base, kind: "denim", repeat: mpu.jeans / 0.271, normalScale: 0.8, roughAmp: 0.08, toneAmp: 0.12 });
        m.needsUpdate = true;
      }
    }
    meshes[o.name] = o;
  });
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
  return {
    root, meshes, hoodie, cloth, capsules, size,
    update(dt) {
      for (const c of capsules) c.update();
      size?.update(dt);
      cloth?.update(dt);
    },
  };
}
