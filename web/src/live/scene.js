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
import { loadGarment, HOODIE } from "./garment.js";
import { ArmIK } from "./ik.js";
import { HandPose, POSE, shapeHands, loadCuffs, bakeCuffs } from "./hands.js";
import { shapeFace, on as faceOn } from "./face.js";
import { loadRoom } from "./size.js";
import { Contact } from "./contact.js";
import { Picker } from "./picker.js";
import { Fit } from "./fit.js";

export function detectQuality() {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia("(pointer: coarse)").matches;
  const mobile = params.has("mobile") || (coarse && Math.min(screen.width, screen.height) < 820);
  const cloth = !params.has("nocloth");
  return mobile
    ? { name: "mobile", pixelRatio: 3, minRatio: 2, msaa: true, shadowSize: 1024, cloth, clothIterations: 3 }
    : { name: "desktop", pixelRatio: 2, minRatio: 1.5, msaa: true, shadowSize: 2048, cloth, clothIterations: 4 };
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
    this.app = { THREE, quality: this.quality, scene: this.scene, camera: this.camera, renderer: this.renderer, orbit: this.orbit, ready: false, fps: 0, frameMs: [], t: 0 };
    this.last = performance.now();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.loop = this.loop.bind(this);
  }

  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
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
    if (faceOn()) app.face = await shapeFace(app.character, this.base);   // ?noface: the head before, for comparison
    track(0.45);
    app.garment = await loadGarment(app, "aml_hoodie", this.quality, `${this.base}/outfit.glb`);
    if (!HOODIE) await loadRoom(app.garment.hoodie, this.base);   // room.bin and cuffs.bin belong to the earlier hoodie mesh only
    app.contact = new Contact(app);
    app.fit = HOODIE === "hoodie_r1" && new URLSearchParams(location.search).get("sizes") !== "before" ? new Fit(app, this.base) : null;   // ?sizes=before: the earlier illustrative sizes
    track(0.9);
    app.hands = new URLSearchParams(location.search).has("nohands") ? null : new HandPose(app.character);   // ?nohands: the version before, for comparison only
    app.handPose = POSE;
    app.ik = new ArmIK(app.character);
    app.ik.capsules = app.garment.capsules;
    app.picker = new Picker(app, this.canvas);
    app.input = new Input(app, this.canvas);
    // framing: whole figure, three-quarter, slightly above the waist
    this.orbit.yaw = this.orbit.goal.yaw = 0.3;
    this.orbit.pitch = this.orbit.goal.pitch = 0.03;
    this.orbit.dist = this.orbit.goal.dist = 2.35;                 // head to upper thigh; zoom out for the full figure
    this.orbit.target.set(0, 1.36, 0);
    this.orbit.goalTarget.set(0, 1.36, 0);
    this.orbit.limits.distMax = 5.2;
    if (app.hands) { this.step(1 / 60); if (!new URLSearchParams(location.search).has("noshape")) app.handShape = await shapeHands(app.character, this.base); app.cuffs = new URLSearchParams(location.search).has("nocuffs") || HOODIE ? null : await loadCuffs(app.garment.hoodie, this.base); app.bakeCuffs = bakeCuffs; }
    app.setIdle = (n) => { if (app.character.setIdle(n) && app.hands) app.hands = new HandPose(app.character); return app.character.idle; };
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
    app.fit?.restore();
    app.character.mixer.update(dt);
    app.hands?.update();
    app.fit?.pose();
    app.ik.update(dt);
    app.character.root.updateMatrixWorld(true);
    app.garment.update(dt);
    app.cuffs?.set(app.garment.size.cur.inflate);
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

  // any size on any body: { size, h (cm, or null for the approved mannequin), build }
  async setFit(next) { if (this.app.fit) return this.app.fit.set(next); if (next.size) this.app.garment?.size?.set(next.size); return true; }

  setSize(size) { return this.setFit({ size }); }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // adaptive sharpness: lower the pixel ratio only if that really makes frames faster. A fixed cap (iPhone Low Power
  // Mode = 30 fps) does not get faster, so the full ratio comes straight back and stays.
  adapt(dt) {
    const a = this.app, pr = this.renderer.getPixelRatio(), min = Math.min(window.devicePixelRatio, this.quality.minRatio);
    if (a.t < 3 || this.locked || new URLSearchParams(location.search).has("noadapt")) return;
    if (this.trial) {
      if ((this.trial.t += dt) < 1.2) return;
      if (a.fps < this.trial.fps * 1.12) { this.setPR(this.trial.pr); this.locked = true; }
      this.trial = null; this.slow = 0; return;
    }
    this.slow = a.fps < 45 ? (this.slow || 0) + dt : 0;
    if (this.slow > 1.5 && pr > min) { this.trial = { fps: a.fps, pr, t: 0 }; this.setPR(Math.max(min, pr - 0.5)); a.frameMs.length = 0; }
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
