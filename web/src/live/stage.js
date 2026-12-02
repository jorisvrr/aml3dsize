// Studio: renderer, photographic environment light, one soft key with real shadows, shadow-catching floor.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

export const BG = new THREE.Color("#f1f0ee");

export function createRenderer(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.msaa, powerPreference: "high-performance", alpha: true, premultipliedAlpha: true });
  renderer.setClearColor(0x000000, 0);   // transparent: the page's own background shows (not tone-mapped)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  return renderer;
}

export async function createStudio(scene, renderer, quality, base = "/live") {
  scene.background = null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const hdr = await new HDRLoader().loadAsync(`${base}/studio_small_09_1k.hdr`);
  const env = pmrem.fromEquirectangular(hdr).texture;
  hdr.dispose();
  pmrem.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.75;
  scene.environmentRotation.set(0, -0.6, 0);

  // large soft key from the upper left front, as a big softbox would: VSM blur gives a soft penumbra
  const key = new THREE.DirectionalLight("#fff6ec", 1.55);
  key.position.set(-1.1, 6.6, 1.7);   // high softbox: short, soft ground shadow
  key.target.position.set(0, 0.9, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  key.shadow.camera.near = 1.0;
  key.shadow.camera.far = 10;
  const s = 1.15;
  Object.assign(key.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
  key.shadow.radius = 22;
  key.shadow.blurSamples = 24;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);

  const fill = new THREE.HemisphereLight("#f4f1ec", "#b9b2a8", 0.45);   // broad, subtle fill
  scene.add(fill);
  const rim = new THREE.DirectionalLight("#ffffff", 0.45);
  rim.position.set(1.8, 2.6, -2.8);
  scene.add(rim);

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
  return { key, rim, floor, ao, env };
}
