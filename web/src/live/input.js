// One input arbiter for mouse, pen and touch. Priority is decided once, at pointer-down, from what is under the
// finger: a hand / forearm / cuff grabs the arm (IK), any other point of the hoodie grabs the fabric, anything else
// (background, floor, bare legs) moves the camera. Two fingers always pinch-zoom. The only feedback is the cursor.
import * as THREE from "three";

export class Input {
  constructor(app, el) {
    this.app = app;
    this.el = el;
    this.pointers = new Map();
    this.mode = null; // 'camera' | 'arm' | 'cloth' | 'pinch'
    this.grab = null;
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.plane = new THREE.Plane();
    this.hoverAt = 0;
    this.lastHover = null;
    this.stats = { grabs: { arm: 0, cloth: 0, camera: 0 }, lastHit: null };
    el.addEventListener("pointerdown", (e) => this.down(e));
    el.addEventListener("pointermove", (e) => this.move(e));
    el.addEventListener("pointerup", (e) => this.up(e));
    el.addEventListener("pointercancel", (e) => this.up(e));
    el.addEventListener("lostpointercapture", (e) => this.up(e));
    el.addEventListener("wheel", (e) => this.wheel(e), { passive: false });
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    // the page loses the pointer (window switch, tab hidden, touch taken over by the browser): let go of everything
    window.addEventListener("blur", () => this.cancel());
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.cancel(); });
  }

  toNdc(e) {
    const r = this.el.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    return this.ndc;
  }

  pick(e) {
    return this.app.picker ? this.app.picker.pick(e.clientX, e.clientY) : null;
  }

  worldOnPlane(e) {
    this.ray.setFromCamera(this.toNdc(e), this.app.camera);
    const p = new THREE.Vector3();
    return this.ray.ray.intersectPlane(this.plane, p) ? p : null;
  }

  down(e) {
    this.el.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    if (this.pointers.size === 2) {
      this.releaseGrab();
      this.mode = "pinch";
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      this.pinch.at = this.app.picker?.pick(this.pinch.cx, this.pinch.cy)?.point || null;   // zoom towards what was under the fingers when the pinch began (picked once, not on every move)
      return;
    }
    if (this.pointers.size > 2) return;
    const hit = this.pick(e);
    this.stats.lastHit = hit && { kind: hit.kind, region: hit.region, point: hit.point?.toArray().map((v) => +v.toFixed(3)) };
    if (hit && hit.kind === "arm" && this.app.ik) {
      this.mode = "arm";
      this.startPlane(hit.point);
      this.grab = this.app.ik.grab(hit);
    } else if (hit && hit.kind === "cloth" && this.app.garment?.cloth) {
      this.mode = "cloth";
      this.startPlane(hit.point);
      this.grab = this.app.garment.cloth.grab(hit);
    } else {
      this.mode = "camera";
      this.app.orbit.stopGlide?.();
      this.app.orbit.dragging = true;
    }
    this.stats.grabs[this.mode === "pinch" ? "camera" : this.mode]++;
    this.el.style.cursor = this.mode === "camera" ? "default" : "grabbing";
  }

  startPlane(point) {
    const n = new THREE.Vector3();
    this.app.camera.getWorldDirection(n);
    this.plane.setFromNormalAndCoplanarPoint(n.negate(), point);
  }

  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      this.hover(e);
      return;
    }
    const now = performance.now();
    const dx = e.clientX - p.x, dy = e.clientY - p.y, dtMs = now - p.t;
    p.x = e.clientX;
    p.y = e.clientY;
    p.t = now;
    if (this.mode === "pinch" && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      this.app.orbit.zoom(this.pinch.d / Math.max(d, 1), this.pinch.at);
      this.app.orbit.rotateBy(cx - this.pinch.cx, cy - this.pinch.cy, dtMs);
      Object.assign(this.pinch, { d, cx, cy });
    } else if (this.mode === "camera") {
      this.app.orbit.rotateBy(dx, dy, dtMs);
    } else if ((this.mode === "arm" || this.mode === "cloth") && this.grab) {
      const w = this.worldOnPlane(e);
      if (w) this.grab.moveTo(w);
    }
  }

  up(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.mode === "pinch") {
      if (this.pointers.size < 2) this.mode = this.pointers.size ? "camera" : null;
      return;
    }
    if (this.pointers.size === 0) {
      this.releaseGrab();
      this.app.orbit.release();
      this.mode = null;
      this.hover(e);
    }
  }

  cancel() {
    for (const id of this.pointers.keys()) { try { this.el.releasePointerCapture(id); } catch {} }
    this.pointers.clear(); this.releaseGrab(); this.app.ik?.releaseAll?.(); this.app.orbit.release(); this.mode = null; this.el.style.cursor = "default";
  }

  releaseGrab() {
    this.grab?.release();
    this.grab = null;
  }

  hover(e) {
    if (e.pointerType !== "mouse") return;
    const now = performance.now();
    if (now - this.hoverAt < 60) return; // picking is cheap but not free
    this.hoverAt = now;
    const hit = this.pick(e);
    const kind = hit?.kind;
    const cur = kind === "arm" || kind === "cloth" ? "grab" : "default";
    if (cur !== this.lastHover) {
      this.el.style.cursor = cur;
      this.lastHover = cur;
    }
  }

  wheel(e) {
    e.preventDefault();
    const hit = this.pick(e);
    const f = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022);
    this.app.orbit.zoom(f, hit?.point);
  }

  update() {}
}
