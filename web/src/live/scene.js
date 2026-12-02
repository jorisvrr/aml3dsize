// The live model in the page's stage: MB-Lab fashion mannequin playing Catwalk Idle (continuous), wearing the AML
// hoodie (washed black, white tiger back print), jeans and sneakers. The model is the interface:
//   drag the hand / forearm / cuff  -> arm (IK over the idle, springs back on release)
//   drag the hoodie anywhere else   -> fabric pull (cloth proxy, settles back)
//   drag the background             -> walk around the model;  wheel / pinch -> closer
import * as THREE from "three";
import { createRenderer, createStudio } from "./stage.js";
import { OrbitRig } from "./camera.js";
import { loadCharacter } from "./character.js";
import { Input } from "./input.js";
import { loadGarment } from "./garment.js";
import { ArmIK } from "./ik.js";
import { Picker } from "./picker.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export function detectQuality() {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia("(pointer: coarse)").matches;
  const mobile = params.has("mobile") || (coarse && Math.min(screen.width, screen.height) < 820);
  const cloth = !params.has("nocloth");
  return mobile
    ? { name: "mobile", pixelRatio: 1.75, msaa: true, shadowSize: 1024, cloth, clothIterations: 3, ao: false }
    : { name: "desktop", pixelRatio: 2, msaa: true, shadowSize: 4096, cloth, clothIterations: 4, ao: !params.has("noao") };
}

export class LiveScene {
  constructor(host, { base = "/live", onProgress } = {}) {
    this.host = host;
    this.base = base;
    this.onProgress = onProgress;
    this.quality = detectQuality();
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-hidden", "true");
    host.appendChild(this.canvas);
    this.renderer = createRenderer(this.canvas, this.quality);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
    this.orbit = new OrbitRig(this.camera);
    this.app = { quality: this.quality, scene: this.scene, camera: this.camera, renderer: this.renderer, orbit: this.orbit, ready: false, fps: 0, frameMs: [], t: 0 };
    this.last = performance.now();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.loop = this.loop.bind(this);
  }

  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.75 ? 31 : 27;
    this.camera.updateProjectionMatrix();
  }

  async load() {
    const app = this.app;
    const track = (p) => this.onProgress?.(p);
    track(0.05);
    app.studio = await createStudio(this.scene, this.renderer, this.quality, this.base);
    track(0.15);
    app.character = await loadCharacter(`${this.base}/character_fashion.glb`, this.scene);
    track(0.45);
    app.garment = await loadGarment(app, "aml_hoodie", this.quality, `${this.base}/outfit.glb`);
    track(0.9);
    app.ik = new ArmIK(app.character);
    app.ik.capsules = app.garment.capsules;
    app.picker = new Picker(app, this.canvas);
    app.input = new Input(app, this.canvas);
    // framing: whole figure, three-quarter, slightly above the waist
    this.orbit.yaw = this.orbit.goal.yaw = 0.42;
    this.orbit.pitch = this.orbit.goal.pitch = 0.03;
    this.orbit.dist = this.orbit.goal.dist = this.camera.aspect < 0.75 ? 4.6 : 4.2;
    this.orbit.target.set(0, 0.98, 0);
    this.orbit.goalTarget.set(0, 0.98, 0);
    this.orbit.limits.distMax = 5.2;
    // ambient occlusion (GTAO) + MSAA through a half-float composer on desktop; tone mapping in the output pass
    if (this.quality.ao) {
      const w = this.host.clientWidth, h = this.host.clientHeight;
      const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      const ao = new GTAOPass(this.scene, this.camera, w, h);
      ao.output = GTAOPass.OUTPUT.Default;
      ao.blendIntensity = 0.65;
      ao.updateGtaoMaterial({ radius: 0.18, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 8, distanceFallOff: 1.0 });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 8 });
      this.composer.addPass(ao);
      this.ao = ao;
      this.composer.addPass(new OutputPass());
      this.resize();
    }
    // compile shaders and render one frame before revealing
    this.step(1 / 60);
    this.renderer.compile(this.scene, this.camera);
    this.render();
    app.ready = true;
    track(1);
    requestAnimationFrame(this.loop);
    return app;
  }

  step(dt) {
    const app = this.app;
    app.t += dt;
    app.character.mixer.update(dt);
    app.ik.update(dt);
    app.character.root.updateMatrixWorld(true);
    app.garment.update(dt);
    this.orbit.update(dt);
    this.followStudio();
  }

  // studio follows the camera around the model (as the Cycles studio rotates with each view): whichever side is
  // seen keeps the soft key from the camera's front-left, the rim behind, the environment turned along
  followStudio() {
    const st = this.app.studio;
    if (!st?.key) return;
    if (!this.keyBase) {
      this.keyBase = st.key.position.clone();
      this.rimBase = st.rim.position.clone();
      this.envBase = this.scene.environmentRotation.y;
    }
    const yaw = this.orbit.yaw;
    const ax = new THREE.Vector3(0, 1, 0);
    st.key.position.copy(this.keyBase).applyAxisAngle(ax, yaw);
    st.rim.position.copy(this.rimBase).applyAxisAngle(ax, yaw);
    this.scene.environmentRotation.y = this.envBase - yaw;
  }

  setSize(size) { this.app.garment?.size?.set(size); }

  render() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  // adaptive quality: full resolution + AO while looking; if the frame rate drops, lower the pixel ratio first,
  // and while a hand is dragging (arm / fabric / camera) the AO pass rests and returns 0.4 s after release
  adapt(dt) {
    const a = this.app;
    const active = !!a.input?.mode;
    if (this.ao) {
      if (active || this.aoOff) { this.ao.enabled = false; this.aoIdle = 0; }
      else if ((this.aoIdle = (this.aoIdle || 0) + dt) > 0.4) this.ao.enabled = true;
    }
    if (a.t < 3 || new URLSearchParams(location.search).has("noadapt")) return;   // warm-up: shader/texture uploads
    this.slow = a.fps < 50 ? (this.slow || 0) + dt : 0;
    this.fast = a.fps > 58 ? (this.fast || 0) + dt : 0;
    const pr = this.renderer.getPixelRatio(), maxPr = Math.min(window.devicePixelRatio, this.quality.pixelRatio);
    // last resort on slower machines: at the lowest pixel ratio and still slow, the AO pass stays off
    if (this.slow > 1.5 && pr <= 1.25 && this.ao && !this.aoOff) { this.aoOff = true; this.slow = 0; a.frameMs.length = 0; }
    if (this.slow > 1.0 && pr > 1.25) { this.setPR(Math.max(1.25, pr - 0.25)); this.slow = 0; a.frameMs.length = 0; }
    else if (this.fast > 4.0 && pr < maxPr && !active) { this.setPR(Math.min(maxPr, pr + 0.25)); this.fast = 0; a.frameMs.length = 0; }
  }

  setPR(pr) {
    this.renderer.setPixelRatio(pr);
    this.resize();
  }

  loop() {
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 1 / 20);
    this.last = now;
    if (!document.hidden) {
      if (this.app.ready && this.app.frameMs.length > 30) this.adapt(dt);
      this.step(dt);
      this.render();
      const a = this.app;
      a.frameMs.push(dt * 1000);
      if (a.frameMs.length > 240) a.frameMs.shift();
      a.fps = 1000 / (a.frameMs.reduce((s, v) => s + v, 0) / a.frameMs.length);
    }
    requestAnimationFrame(this.loop);
  }
}
