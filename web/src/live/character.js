// The animated person: skinned MB-Lab body on AML_Rig, playing the retargeted 'catwalk_idle' clip forever.
import * as THREE from "three";
import { vfetch } from "./asset.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FACE, on as faceOn, mannequinShader } from "./face.js";
import { on as liveShadow } from "./contact.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export const IDLE = "standing";   // the idle the site starts with
export function loader() {
  const l = new GLTFLoader();
  l.setMeshoptDecoder(MeshoptDecoder);
  return l;
}

// The blurred shadow map decides "lit" with one hard step, which draws a sharp line along something as narrow as a hand. On the
// mannequin only, the shadow is averaged over a 3 cm disc, so its edge is as soft as the large studio light.
export function softShadow(mat) {
  const q = new URLSearchParams(location.search); if (q.has("nohands") || q.has("hardshadow")) return;
  if (liveShadow() && faceOn()) return mannequinShader(mat, null);   // the new key shadow is soft by itself
  const R = +(q.get("sr") || 0.015);
  const sum0 = (scale) => {
    const call = "getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )";
    const src = THREE.ShaderChunk.lights_fragment_begin; if (!src.includes(call)) return src;
    let sum = ""; const N = 16, S = scale ? `* ( ${scale} )` : ""; for (let k = 0; k < N; k++) { const r = R * Math.sqrt((k + 0.5) / N), t = k * 2.399963; sum += ` + ${call.replace("vDirectionalShadowCoord[ i ]", `vDirectionalShadowCoord[ i ] + vec4( ${(r * Math.cos(t)).toFixed(5)}, ${(r * Math.sin(t)).toFixed(5)}, 0.0, 0.0 ) ${S}`)}`; }
    return src.replace(call, `( ( 0.0${sum} ) / ${N}.0 )`);
  };
  if (faceOn()) return mannequinShader(mat, sum0);
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_begin>", sum0()); };
  mat.customProgramCacheKey = () => "mannequin-shadow";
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
        o.userData.part = m.name;
        o.material = faceOn() ? new THREE.MeshPhysicalMaterial({ name: "Mannequin", color: new THREE.Color(FACE.color), roughness: FACE.roughness, metalness: 0, specularIntensity: FACE.specular, envMapIntensity: FACE.env }) : new THREE.MeshPhysicalMaterial({ name: "Mannequin", color: new THREE.Color("#9a9188"), roughness: 0.74, metalness: 0, specularIntensity: 0.35, envMapIntensity: 0.85 });
        softShadow(o.material);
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
  const c = { root, body, bones, mixer, clip, action, skeleton: body?.skeleton, idle: "catwalk", clips: { catwalk: clip } };
  // second idle ("Standing Idle", same skeleton, retargeted in work/garment/idle). ?idle=standing starts with it; ?idle=catwalk is the one before.
  const j = await vfetch(url.replace(/[^/]*$/, "idle_standing.json")).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (j) {
    const t = Float32Array.from({ length: j.n }, (_, i) => (j.dur * i) / (j.n - 1));
    c.clips.standing = new THREE.AnimationClip("standing_idle", j.dur, [new THREE.VectorKeyframeTrack("Hips.position", t, j.hips), ...Object.entries(j.q).filter(([n]) => bones[n]).map(([n, q]) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, t, q))]);
  }
  c.setIdle = (name) => {
    if (!c.clips[name] || name === c.idle) return false;
    c.action.stop(); c.idle = name; c.clip = c.clips[name]; c.action = mixer.clipAction(c.clip).setLoop(THREE.LoopRepeat, Infinity).reset().play(); return true;
  };
  c.setIdle(new URLSearchParams(location.search).get("idle") || IDLE);
  return c;
}
