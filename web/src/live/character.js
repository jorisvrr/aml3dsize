// The animated person: skinned MB-Lab body on AML_Rig, playing the retargeted 'catwalk_idle' clip forever.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export function loader() {
  const l = new GLTFLoader();
  l.setMeshoptDecoder(MeshoptDecoder);
  return l;
}

export async function loadCharacter(url, scene) {
  const gltf = await loader().loadAsync(url);
  const root = gltf.scene;
  let body = null;
  root.traverse((o) => {
    // the body: skinned mesh under the AML_Body node (mesh names may be stripped by the glTF compressor)
    if (o.isSkinnedMesh) {
      let a = o, under = false;
      while (a) { if (a.name && a.name.startsWith("AML_Body")) under = true; a = a.parent; }
      if (under && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o;
    }
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false; // skinned bounds are bind-pose bounds; the idle stays close to them anyway
      const m = o.material;
      // premium matte mannequin (as in the studio renders): one neutral finish, eye shapes kept, lash cards hidden
      if (m && ["Eyelash", "Cornea"].includes(m.name)) { o.visible = false; return; }
      if (m) {
        o.material = new THREE.MeshPhysicalMaterial({ name: "Mannequin", color: new THREE.Color("#e6e3de"), roughness: 0.62, metalness: 0, sheen: 0.15, sheenRoughness: 0.9, sheenColor: new THREE.Color("#ffffff"), envMapIntensity: 0.6 });
        return;
      }
      if (m && m.name === "Skin") {
        m.envMapIntensity = 0.8;
        m.normalScale?.set(0.6, 0.6);
      }
      if (m && (m.name === "Cornea" || m.name === "Eyelash")) {
        o.castShadow = false;
        m.depthWrite = false;
      }
    }
  });
  scene.add(root);
  const bones = {};
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
  });
  const mixer = new THREE.AnimationMixer(root);
  const clip = gltf.animations.find((a) => a.name.includes("catwalk")) || gltf.animations[0];
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopRepeat, Infinity);
  action.play();
  return { root, body, bones, mixer, clip, action, skeleton: body?.skeleton };
}
