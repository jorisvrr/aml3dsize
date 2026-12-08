// Studio: renderer, photographic environment light, one soft key with real shadows, shadow-catching floor.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { on as liveShadow, installSoftShadow } from "./contact.js";
import { proxyShadows } from "./shadowproxy.js";

export const BG = new THREE.Color("#f1f0ee");

export function createRenderer(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.msaa && new URLSearchParams(location.search).get("msaa") !== "0", powerPreference: "high-performance", alpha: true, premultipliedAlpha: true });
  renderer.setClearColor(0x000000, 0);   // transparent: the page's own background shows (not tone-mapped)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = liveShadow() ? THREE.BasicShadowMap : THREE.VSMShadowMap;
  if (liveShadow()) { quality.shadowSize *= 2; installSoftShadow(quality, 2.3, 9); }   // same area and depth range as the key light below
  return renderer;
}

// Studio light: big soft boxes seen by the environment (no shadows, gives the gradients) + one key with real shadows (gives the contact).
// Every number is deliberate and can be changed live with studio.apply({...}) (?debug). ?light=before: the setup up to 3 Dec 2026.
export const LIGHT = {
  exposure: 0.88, ambient: 0.06, envIntensity: 0.1,
  // soft boxes: [x, y, z, width, height, brightness], all aimed at the chest
  top: [0, 5.0, 0.6, 5, 3.0, 7.0], left: [-4.4, 2.4, 0.2, 1.0, 3.6, 4.0], right: [4.4, 2.4, 0.2, 1.0, 3.6, 2.6], front: null, rimL: [-3, 3, -3, 1, 3, 4], rimR: [3, 3, -3, 1, 3, 4], floor: 0.15,
  key: { pos: [-1.7, 4.6, 2.7], intensity: 2.6, color: "#ffffff", radius: 9, normalBias: 0.02, bias: -0.0003 },
  fill: 1.2, rim: 0.4,
};

function softboxEnv(renderer, L) {
  const sc = new THREE.Scene(), all = [], box = ([x, y, z, w, h, b]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(b, b, b), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 1.2, 0); sc.add(m); all.push(m); };
  const room = new THREE.Mesh(new THREE.SphereGeometry(9, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(L.ambient, L.ambient, L.ambient), side: THREE.BackSide })); sc.add(room); all.push(room);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(8, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(L.floor, L.floor, L.floor), side: THREE.DoubleSide })); fl.rotation.x = -Math.PI / 2; sc.add(fl); all.push(fl);
  for (const k of ["top", "left", "right", "front", "rimL", "rimR"]) if (L[k]) box(L[k]);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(sc, 0.02, 0.1, 30, { position: new THREE.Vector3(0, 1.2, 0) }).texture; pm.dispose(); all.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); return t;
}

// Face light (3 Dec 2026, evening): the same key, lower and more to the front, so it reaches the eyes; a little less fill, a little more edge light. ?noface: the light before.
// Realism pass: part of the flat fill becomes large soft boxes (gradients on folds and face), the key is a little weaker and wider. ?light=face: the setup before.
export const FACE_LIGHT = new URLSearchParams(location.search).get("light") === "face" ? { key: { pos: [-2.3, 3.8, 3.5], intensity: 2.55 }, fill: 0.95, rim: 0.6 }
  : { key: { pos: [-1.9, 4.2, 3.3], intensity: 2.1, radius: 16 }, fill: 0.58, rim: 0.7, envIntensity: 0.42, ambient: 0.10, top: [0, 5.0, 1.2, 5, 3.4, 5.0], left: [-4.4, 2.6, 0.8, 1.6, 3.6, 4.2], right: [4.4, 2.6, 0.8, 1.6, 3.6, 3.2], floor: 0.28 };

// With live shadows (contact.js) the main light carries more and the flat fill less, so shadows read without darkening the whole figure.
// ?balance=key,fill,env,shadow strength (tests only)
const bal = (new URLSearchParams(location.search).get("balance") || "").split(",").map(Number);
export const BALANCE = { key: bal[0] || 2.45, fill: bal[1] || 0.46, env: bal[2] || 0.42, shadow: bal[3] || 0.88 };

export async function createStudio(scene, renderer, quality, base = "/live") {
  scene.background = null;
  const before = new URLSearchParams(location.search).get("light") === "before";
  scene.environmentRotation.set(0, before ? -0.6 : 0, 0);
  if (before) {
    const pmrem = new THREE.PMREMGenerator(renderer), hdr = await new HDRLoader().loadAsync(`${base}/studio_small_09_1k.hdr`);
    scene.environment = pmrem.fromEquirectangular(hdr).texture; hdr.dispose(); pmrem.dispose(); scene.environmentIntensity = 0.4;
  }
  const key = new THREE.DirectionalLight("#fff6ec", 2.5);
  key.position.set(-3.1, 4.3, 2.0);
  key.target.position.set(0, 0.9, 0);
  key.castShadow = true; proxyShadows(key);
  key.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  key.shadow.camera.near = 1.0;
  key.shadow.camera.far = 10;
  const s = 1.15;
  Object.assign(key.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
  key.shadow.radius = 14;
  key.shadow.blurSamples = 24;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.intensity = new URLSearchParams(location.search).get("light") === "face" ? 1 : 0.6;   // readable shadows, no crushed blacks
  scene.add(key, key.target);
  const fill = new THREE.HemisphereLight("#f4f1ec", "#8d867d", 0.34);   // broad, subtle fill
  scene.add(fill);
  const rim = new THREE.DirectionalLight("#ffffff", 0.45);
  rim.position.set(1.8, 2.6, -2.8);
  scene.add(rim);
  let lastCfg = {};
  const apply = (cfg = {}) => {
    lastCfg = cfg;
    const f = new URLSearchParams(location.search).has("noface") ? {} : FACE_LIGHT, L = { ...LIGHT, ...f, ...cfg, key: { ...LIGHT.key, ...f.key, ...cfg.key } };
    scene.environment?.dispose?.(); scene.environment = softboxEnv(renderer, L); scene.environmentIntensity = L.envIntensity; renderer.toneMappingExposure = L.exposure;
    key.position.set(...L.key.pos); key.intensity = L.key.intensity; key.color.set(L.key.color); key.shadow.radius = L.key.radius; key.shadow.normalBias = liveShadow() ? 0.003 : L.key.normalBias; key.shadow.bias = liveShadow() ? 0 : L.key.bias;
    fill.color.set("#ffffff"); fill.groundColor.set("#d8d6d2"); fill.intensity = L.fill; rim.intensity = L.rim; return L;
  };
  if (!before) { apply(liveShadow() ? { key: { intensity: BALANCE.key }, fill: BALANCE.fill, envIntensity: BALANCE.env } : {}); if (liveShadow()) key.shadow.intensity = BALANCE.shadow; }

  // floor: catches the shadow only, so the backdrop stays one continuous tone
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.ShadowMaterial({ color: "#3b342c", opacity: 0.11 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // contact shadow: a soft dark ellipse right under the feet (ambient occlusion of the floor)
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, "rgba(30,26,22,0.42)");
  grd.addColorStop(0.5, "rgba(30,26,22,0.18)");
  grd.addColorStop(1, "rgba(30,26,22,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.75), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = 0.001;
  scene.add(ao);
  // after a lost WebGL context comes back: the environment light is a rendered texture (not kept data), so it is made again
  const restore = () => { if (!before) apply(lastCfg); };
  return { key, rim, fill, floor, ao, apply, before, restore };
}
