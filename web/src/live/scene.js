// The live model in the page's stage: MB-Lab fashion mannequin playing Catwalk Idle (continuous), wearing the AML
// hoodie (washed black, white tiger back print), jeans and sneakers. The model is the interface:
//   drag the hand / forearm / cuff  -> arm (IK over the idle, springs back on release)
//   drag the hoodie anywhere else   -> fabric pull (cloth proxy, settles back)
//   drag the background             -> walk around the model;  wheel / pinch -> closer
import * as THREE from "three";
import { layerTop } from "./layer.js";
import { createRenderer, createStudio } from "./stage.js";
import { OrbitRig } from "./camera.js";
import { loadCharacter } from "./character.js";
import { Input } from "./input.js";
import { loadGarment, HOODIE, KIND, fitDir } from "./garment.js";
import { Bottoms } from "./bottoms.js";
import { setLook, setPrints, texturesReady, uploadTextures } from "./textile.js";
const Q0 = new URLSearchParams(location.search);   // ?texonce: pictures uploaded inside the first frame, as before phase 2.5 (comparison)
// start files (performance phase 3, scripts/perf/glb-slim.mjs): the figure with its PNG pictures as lossless WebP (same pixels), and the outfit
// without the meshes the page replaces at once (the glb's hoodie mesh, the scanned sneakers). ?glb=full: the original files; the earlier
// hoodie (?garment=old) and the scanned sneakers (?shoes=scan) need the full outfit and get it.
const FULL = Q0.get("glb") === "full", FIGURE = FULL ? "character_fashion.glb" : "character_fashion_w.glb";
const OUTFIT = FULL || Q0.get("garment") === "old" || Q0.get("shoes") === "scan" ? "outfit.glb" : "outfit_lite.glb";
import { ArmIK } from "./ik.js";
import { HandPose, POSE, shapeHands, loadCuffs, bakeCuffs } from "./hands.js";
import { GpuTrim, lostContextObjects, forgetLostContext } from "./trim.js";
import { shapeFace, on as faceOn } from "./face.js";
import { loadRoom } from "./size.js";
import { Contact } from "./contact.js";
import { Picker } from "./picker.js";
import { Fit } from "./fit.js";
import { Perf, perfOn } from "./perf.js";

const UP = new THREE.Vector3(0, 1, 0);   // (read only)

export function detectQuality() {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia("(pointer: coarse)").matches;
  const mobile = params.has("mobile") || (coarse && Math.min(screen.width, screen.height) < 820);
  const cloth = !params.has("nocloth");
  return mobile
    // phones: at most 2 pixels per CSS pixel (measured, 4 Dec 2026: ratio 3 with 4x MSAA cost 2.5x the GPU time of ratio 2, for detail a phone
    // screen hardly shows); the adaptive step may go down to 1.5 when a phone still cannot keep up
    ? { name: "mobile", pixelRatio: 2, minRatio: 1.5, msaa: true, shadowSize: 1024, cloth, clothIterations: 3 }
    : { name: "desktop", pixelRatio: 2, minRatio: 1.5, msaa: true, shadowSize: 2048, cloth, clothIterations: 4 };
}

export class LiveScene {
  constructor(host, { base = "/live", onProgress, kind = KIND, view = null } = {}) {
    this.host = host;
    this.kind = kind;
    this.view0 = view;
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
    // nothing is drawn or simulated while the viewer is scrolled out of sight (the page's text below the model), as for a hidden tab
    this.visible = true;
    this.io = new IntersectionObserver((e) => { this.visible = e.some((x) => x.isIntersecting); if (this.visible) this.last = performance.now(); }, { threshold: 0 });
    this.io.observe(host);
    this.resize();
    this.loop = this.loop.bind(this);
    // WebGL context lost (GPU memory pressure, driver reset, a phone that put the tab aside): three.js keeps every geometry and
    // picture and uploads them again once the context is back; what was only ever rendered (the environment light) is made again here.
    // Meanwhile nothing is stepped or drawn; the page shows its veil (onContextLost / onContextRestored).
    this.lost = false;
    this.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; this.lostObjs = lostContextObjects(this.app, this.bottoms); this.onContextLost?.(); }, false);
    this.canvas.addEventListener("webglcontextrestored", () => {
      forgetLostContext(this.lostObjs); this.lostObjs = null;   // trim.js: the lost context's dispose listeners off, before anything is uploaded again
      this.app.studio?.restore?.(); this.lost = false; this.last = performance.now();
      if (this.app.ready) { try { this.renderer.compile(this.scene, this.camera); this.render(); } catch (err) { console.warn(err); } }
      this.onContextRestored?.();
    }, false);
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
    app.character = await loadCharacter(`${this.base}/${FIGURE}`, this.scene);
    if (faceOn()) app.face = await shapeFace(app.character, this.base);   // ?noface: the head before, for comparison
    track(0.45);
    app.garment = await loadGarment(app, "aml_hoodie", this.quality, `${this.base}/${OUTFIT}`, this.kind);
    if (!HOODIE && app.garment.slots.hoodie) await loadRoom(app.garment.slots.hoodie.mesh, this.base);   // room.bin and cuffs.bin belong to the earlier hoodie mesh only
    app.contact = new Contact(app);
    this.bottoms = new Bottoms(app, this.base, this);
    app.fit = this.fitFor(this.kind);
    track(0.9);
    app.hands = new URLSearchParams(location.search).has("nohands") ? null : new HandPose(app.character);   // ?nohands: the version before, for comparison only
    app.handPose = POSE;
    app.ik = new ArmIK(app.character);
    app.ik.capsules = app.garment.capsules;
    app.picker = new Picker(app, this.canvas);
    app.input = new Input(app, this.canvas);
    // framing: the page's start view for this product (the same values a reset goes back to); without one: whole figure, three-quarter
    this.setView(this.view0 || { yaw: 0.3, pitch: 0.03, dist: 2.35, target: [0, 1.36, 0] });
    this.orbit.limits.distMax = 5.2;
    if (app.hands) { this.step(1 / 60); if (!new URLSearchParams(location.search).has("noshape")) app.handShape = await shapeHands(app.character, this.base); app.cuffs = new URLSearchParams(location.search).has("nocuffs") || HOODIE || this.kind !== "hoodie" ? null : await loadCuffs(app.garment.hoodie, this.base); app.bakeCuffs = bakeCuffs; }
    this.idle0 = app.character.idle;
    app.setIdle = (n) => { if (app.character.setIdle(n) && app.hands) app.hands = new HandPose(app.character); return app.character.idle; };
    // every picture to the GPU, one per task (textile.js uploadTextures); then compile shaders and render one frame before revealing
    if (!Q0.has("texonce")) await uploadTextures(this.renderer, this.scene, true);
    this.step(1 / 60);
    this.renderer.compile(this.scene, this.camera);
    if (!Q0.has("texonce")) await this.skinnedSpheres();
    this.render();
    app.ready = true;
    if (perfOn()) this.perf = new Perf(this);   // ?perf: measurement panel (nothing otherwise)
    track(1);
    requestAnimationFrame(this.loop);
    return app;
  }

  // The first frame sorts the skinned meshes by a bounding sphere of their skinned vertices, which three.js works out on the CPU the first
  // time (every vertex through its bones; ~0.1 s for all of them). Worked out here instead, one mesh per task, in the same pose the first
  // frame draws (nothing moves the bones before it): the same numbers, without one long stop (performance phase 2.5).
  async skinnedSpheres() {
    // the ones that frame draws: what the camera sees, and the depth copies (shadowproxy.js) the room-light depth picture draws (contact.js)
    const list = [], pre = !!this.app.contact?.enabled; this.scene.updateMatrixWorld();
    this.scene.traverseVisible((o) => { if (o.isSkinnedMesh && o.boundingSphere === null && (o.layers.test(this.camera.layers) || (pre && o.userData.depthOf))) list.push(o); });
    for (const o of list) { await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); }); o.skeleton.update(); o.computeBoundingSphere(); }
  }

  step(dt) {
    const app = this.app;
    app.t += dt;
    app.ik?.restore?.();                 // first the idle's arm as the IK found it, then (other bodies) the clip's own values win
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
    const ax = UP;
    st.key.position.copy(this.keyBase).applyAxisAngle(ax, yaw);
    st.rim.position.copy(this.rimBase).applyAxisAngle(ax, yaw);
    this.scene.environmentRotation.y = this.envBase - yaw;
  }

  // any size on any body: { size, h (cm, or null for the approved mannequin), build }
  async setFit(next) { if (this.app.fit) return this.app.fit.set(next); if (next.size) this.app.garment?.size?.set(next.size); return true; }

  setSize(size) { return this.setFit({ size }); }

  // camera straight to a view (no glide, no leftover spin): { yaw, pitch, dist, target: [x, y, z] }
  setView(v) {
    const o = this.orbit; o.tween = null; o.yaw = o.goal.yaw = v.yaw; o.pitch = o.goal.pitch = v.pitch; o.dist = o.goal.dist = v.dist;
    o.target.set(...v.target); o.goalTarget.set(...v.target); o.vel.yaw = o.vel.pitch = 0; o.dragging = false; o.idleTime = 0; o.update(0);
  }

  // the reset button: only the camera goes back to this product's start view (position, target, angle, zoom), in a short glide.
  // Product, size, body, pose, cloth and idle are left exactly as they are. Reduced motion: at once.
  resetCamera(view = this.view0) {
    if (!view) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) this.setView(view);
    else this.orbit.glideTo(view, 800);
  }

  // back to the first-load state of the viewer for this product: camera, arms, cloth, idle from its start. Body and size: the page
  // sets them back to its own defaults (setFit), which also lets the cloth start again from the fitted shape.
  reset(view = this.view0) {
    const a = this.app; a.input?.cancel?.();
    a.ik?.restore?.();                                      // the idle's own arm back before the arm solver lets go
    for (const arm of Object.values(a.ik?.arms || {})) Object.assign(arm, { weight: 0, vel: 0, goal: 0, has: false, held: false, returning: false, wasBack: false, u: 0, uv: 0, aUp: null, aLo: null });
    if (this.idle0 && a.character.idle !== this.idle0) a.setIdle(this.idle0);
    const act = a.character.action; act.reset(); act.paused = false; act.timeScale = 1; act.play();
    a.garment.cloth?.reshape?.();
    if (view) this.setView(view);
  }

  // the size data of one garment (?sizes=before: the earlier illustrative sizes); one per garment, the body is shared between them
  fitFor(kind) {
    const dir = fitDir(kind), s = this.app.garment.slots[kind];
    if (!dir || !s || new URLSearchParams(location.search).get("sizes") === "before") return null;
    this.fits ||= {};
    if (!this.fits[kind]) { this.fits[kind] = new Fit(this.app, this.base, dir, s.mesh); this.fits[kind].cloth = s.cloth; }
    return this.fits[kind];
  }

  // another product, without reloading the page: { garment: "hoodie" | "tee" | "longsleeve", look, prints }, shown on the given body and size.
  // Any drag is let go first. A newer choice made while one is still loading wins (the older one is dropped when it arrives).
  // Another garment is loaded and fitted out of sight, then put on in one frame; the one before is taken off (kept loaded for coming back).
  async setProduct(p, fit = null) {
    const id = ++this.productWant, app = this.app; app.input?.cancel?.();
    const s = await app.garment.prepare(p.garment); if (id !== this.productWant) return false;
    const f = this.fitFor(p.garment);
    if (fit) { if (f) { if (!(await f.set(fit))) return false; } else s.size.set(fit.size); }
    if (id !== this.productWant) return false;
    // colour, prints and every picture in place, and the shader compiled, before the garment is put on (never shown untextured)
    setLook(s.mesh.material, p.look); setPrints(s.mesh.material, p.prints || []);
    await texturesReady(s.mesh.material);
    if (!Q0.has("texonce")) await uploadTextures(this.renderer, s.mesh);
    await this.renderer.compileAsync(s.mesh, this.camera, this.scene).catch(() => {});
    if (id !== this.productWant) return false;
    app.input?.cancel?.();
    if (app.garment.kind !== p.garment) { await app.garment.use(p.garment); app.fit = f; this.kind = p.garment; }
    app.product = p.id; return true;
  }
  productWant = 0;
  // trousers: AML denim / sweatpants ("denim" | "sweat") in place of the blue jeans, or null for the blue jeans; { size, h, build } as for a top.
  // Loaded, fitted and compiled out of sight; a newer call wins (false: overtaken).
  // after the trousers change (or the top under them was fitted again): the top is put over the trousers actually shown (layer.js)
  async setBottom(kind, fit) { const ok = await this.bottoms.set(kind, fit); if (ok) layerTop(this.app, this.bottoms); return ok; }
  bottomNote(kind, fit) { return this.bottoms.note(kind, fit); }
  bottomWorn(kind) { return this.bottoms.worn(kind); }
  bottomHas(kind, fit) { return this.bottoms.has(kind, fit.h, fit.build, fit.size); }   // a solved, checked fit exists for this body x size
  fitNote() { return this.app.fit?.note?.() || ""; }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // after a product change: release from the GPU what neither this product nor the one before shows (trim.js); kept in memory
  trimGpu() { if (!this.app.ready || this.lost) return null; return (this.trim ||= new GpuTrim(this.app, this.bottoms)).run(); }

  // adaptive sharpness: lower the pixel ratio only if that really makes frames faster. A fixed cap (iPhone Low Power
  // Mode = 30 fps) does not get faster, so the full ratio comes straight back and stays.
  adapt(dt) {
    const a = this.app, pr = this.renderer.getPixelRatio(), min = Math.min(window.devicePixelRatio, this.quality.minRatio);
    if (a.t < 3 || new URLSearchParams(location.search).has("noadapt")) return;
    if (this.locked) {   // last step, once: still under 32 fps at the lowest sharpness -> the room-light pass at a lower resolution (same light, softer)
      this.slow2 = a.fps < 32 ? (this.slow2 || 0) + dt : 0;
      if (this.slow2 > 2 && a.contact && a.contact.scale > 0.26) { a.contact.scale = 0.25; this.slow2 = -1e9; }
      return;
    }
    if (this.trial) {
      if ((this.trial.t += dt) < 1.2) return;
      if (a.fps < this.trial.fps * 1.12) { this.setPR(this.trial.pr); this.locked = true; }
      else if (this.renderer.getPixelRatio() <= Math.min(window.devicePixelRatio, this.quality.minRatio)) this.locked = true;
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
    if (!document.hidden && this.visible && !this.paused && !this.lost) {      // paused: a flat lay covers the viewer; the same loop goes on, idle, pose and camera wait where they are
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
