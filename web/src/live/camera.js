// Camera that is moved by the hands, not by widgets: drag the empty background to walk around the model,
// wheel / pinch to move closer (towards the point under the pointer), all with inertia and soft limits.
import * as THREE from "three";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class OrbitRig {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3(0, 1.05, 0);
    this.goalTarget = this.target.clone();
    this.yaw = 0.18; // radians around the model (0 = front)
    this.pitch = 0.04;
    this.dist = 3.2;
    this.goal = { yaw: this.yaw, pitch: this.pitch, dist: this.dist };
    this.vel = { yaw: 0, pitch: 0 };
    this.limits = { distMin: 0.55, distMax: 4.2, pitchMin: -0.35, pitchMax: 0.75 };
    this.dragging = false;
    this.idleTime = 0;
    this.update(0);
  }

  // glide to a view ({ yaw, pitch, dist, target }) over ms, ease-in-out, from wherever the camera is now (also halfway through an
  // earlier glide). Only the camera moves. Any new camera input (drag, wheel, pinch) stops it where it is.
  glideTo(v, ms = 800) {
    const from = { yaw: this.yaw, pitch: this.pitch, dist: this.dist, target: this.target.clone() };
    const dy = Math.atan2(Math.sin(v.yaw - from.yaw), Math.cos(v.yaw - from.yaw));   // the short way round
    this.tween = { from, to: { yaw: from.yaw + dy, pitch: v.pitch, dist: v.dist, target: new THREE.Vector3(...v.target) }, t: 0, ms };
    this.vel.yaw = this.vel.pitch = 0;
    this.dragging = false;
  }

  stopGlide() {
    if (!this.tween) return;
    this.tween = null;
    Object.assign(this.goal, { yaw: this.yaw, pitch: this.pitch, dist: this.dist });
    this.goalTarget.copy(this.target);
  }

  // background drag (pixels)
  rotateBy(dx, dy, dtMs = 16) {
    this.stopGlide();
    const k = 0.0052;
    this.goal.yaw -= dx * k;
    this.goal.pitch = clamp(this.goal.pitch + dy * k * 0.7, this.limits.pitchMin, this.limits.pitchMax);
    this.vel.yaw = (-dx * k) / Math.max(dtMs, 8) * 16;
    this.vel.pitch = (dy * k * 0.7) / Math.max(dtMs, 8) * 16;
    this.idleTime = 0;
  }

  release() {
    this.dragging = false;
  }

  // zoom towards a world point (the surface under the pointer), factor < 1 moves closer
  zoom(factor, focus) {
    this.stopGlide();
    const before = this.goal.dist;
    this.goal.dist = clamp(this.goal.dist * factor, this.limits.distMin, this.limits.distMax);
    const t = before > 0 ? 1 - this.goal.dist / before : 0;
    if (focus) {
      // move the orbit centre part of the way towards the focus point (closer = more), bounded to the body
      const f = focus.clone();
      f.y = clamp(f.y, 0.35, 1.75);
      f.x = clamp(f.x, -0.5, 0.5);
      f.z = clamp(f.z, -0.3, 0.3);
      this.goalTarget.lerp(f, clamp(t * 1.6, -1, 1));
    }
    if (this.goal.dist > 2.9) this.goalTarget.lerp(new THREE.Vector3(0, 0.98, 0), 0.25);
    this.idleTime = 0;
  }

  update(dt) {
    const g = this.goal, tw = this.tween;
    if (tw) {
      tw.t += dt * 1000;
      const u = Math.min(1, tw.t / tw.ms), k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // ease in-out (cubic)
      this.yaw = g.yaw = tw.from.yaw + (tw.to.yaw - tw.from.yaw) * k;
      this.pitch = g.pitch = tw.from.pitch + (tw.to.pitch - tw.from.pitch) * k;
      this.dist = g.dist = tw.from.dist + (tw.to.dist - tw.from.dist) * k;
      this.target.lerpVectors(tw.from.target, tw.to.target, k); this.goalTarget.copy(this.target);
      if (u >= 1) this.tween = null;
      this.place();
      return;
    }
    if (!this.dragging) {
      // inertia after a flick
      g.yaw += this.vel.yaw;
      g.pitch = clamp(g.pitch + this.vel.pitch, this.limits.pitchMin, this.limits.pitchMax);
      const damp = Math.pow(0.0025, dt);
      this.vel.yaw *= damp;
      this.vel.pitch *= damp;
    }
    const a = 1 - Math.pow(0.0008, dt); // critically damped follow
    this.yaw += (g.yaw - this.yaw) * a;
    this.pitch += (g.pitch - this.pitch) * a;
    this.dist += (g.dist - this.dist) * a;
    this.target.lerp(this.goalTarget, a);
    this.place();
  }

  place() {
    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * cp * this.dist,
    );
    this.camera.lookAt(this.target);
  }
}
