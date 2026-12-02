// Arm manipulation: two-bone IK layered over the playing Catwalk Idle, with anatomical limits.
// All limits live in the body's own frame (lateral / up / forward from the shoulders), so they hold while the idle sways:
//   reach     hand stays beside or in front of the body (not behind it, not across the midline, not above shoulder+10 cm)
//   body      hand target keeps 5 cm clear of the torso, hip and thigh capsules (no hands through the torso or jeans)
//   swing     the arm may move at most 60 deg away from where the idle puts it (no extreme shoulder motion)
//   elbow     flexion between nearly straight (175 deg) and 75 deg interior; pole = the animated elbow, pushed
//             back/down, so the elbow always bends the natural way
//   blend     soft critically damped springs in and out (no snap at grab or release); the idle keeps playing underneath
import * as THREE from "three";

const V = () => new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const D2R = Math.PI / 180;

function wp(b, out = V()) { return out.setFromMatrixPosition(b.matrixWorld); }

function rotateBoneWorld(bone, qWorld) {
  const parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const boneQ = bone.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parentQ.invert().multiply(qWorld.clone().multiply(boneQ)));
  bone.updateMatrixWorld(true);
}

function closestOnSeg(p, a, b, out) {
  const ab = V().subVectors(b, a);
  const t = THREE.MathUtils.clamp(V().subVectors(p, a).dot(ab) / Math.max(ab.lengthSq(), 1e-9), 0, 1);
  return out.copy(a).addScaledVector(ab, t);
}

class Arm {
  constructor(bones, side) {
    const p = side === "L" ? "Left" : "Right";
    this.side = side;
    this.up = bones[`${p}Arm`];
    this.lo = bones[`${p}ForeArm`];
    this.hand = bones[`${p}Hand`];
    this.shL = bones.LeftArm;
    this.shR = bones.RightArm;
    this.weight = 0; this.vel = 0; this.goal = 0;
    this.target = V(); this.smooth = V(); this.has = false;
    this.ikUp = new THREE.Quaternion(); this.ikLo = new THREE.Quaternion();
    this.capsules = [];
  }

  constrain(t, s, l1, l2, hAnim) {
    // body frame
    const lat = V().subVectors(wp(this.shL), wp(this.shR)).normalize();         // towards the character's left
    const out = lat.clone().multiplyScalar(this.side === "L" ? 1 : -1);          // outward for this arm
    const fwd = V().crossVectors(lat, UP).normalize();
    const rel = V().subVectors(t, s);
    let o = rel.dot(out), u = rel.dot(UP), f = rel.dot(fwd);
    o = Math.max(o, -0.02);                         // not across the midline
    f = THREE.MathUtils.clamp(f, -0.12, 0.55);      // not behind the body
    u = Math.min(u, 0.10);                          // not above the shoulder
    t.copy(s).addScaledVector(out, o).addScaledVector(UP, u).addScaledVector(fwd, f);
    // swing limit around the idle's own hand direction
    const dA = V().subVectors(hAnim, s).normalize(), dT = V().subVectors(t, s);
    const len = dT.length();
    dT.normalize();
    const ang = dA.angleTo(dT), max = 60 * D2R;
    if (ang > max) {
      const axis = V().crossVectors(dA, dT).normalize();
      dT.copy(dA).applyAxisAngle(axis, max);
      t.copy(s).addScaledVector(dT, len);
    }
    // keep the hand target clear of the body (torso, hips, thighs)
    const c = V();
    for (const cap of this.capsules) {
      if (!/^(chest|hips|thigh_)/.test(cap.name)) continue;
      closestOnSeg(t, cap.a, cap.b, c);
      const d = V().subVectors(t, c), dl = d.length(), need = cap.r + 0.05;
      if (dl < need) t.copy(c).addScaledVector(dl > 1e-6 ? d.divideScalar(dl) : out, need);
    }
    // elbow range via reach distance: interior angle 75..175 deg
    const dmin = Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(75 * D2R));
    const dmax = Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(175 * D2R));
    const r = V().subVectors(t, s), d = THREE.MathUtils.clamp(r.length(), dmin, dmax);
    t.copy(s).addScaledVector(r.normalize(), d);
    return { fwd };
  }

  solve(dt) {
    const w = this.goal > 0 ? 7 : 5;                // critically damped blend, softer on release
    this.vel += (w * w * (this.goal - this.weight) - 2 * w * this.vel) * dt;
    this.weight = THREE.MathUtils.clamp(this.weight + this.vel * dt, 0, 1);
    if (this.weight < 1e-3 && this.goal === 0) { this.has = false; return; }
    const animUp = this.up.quaternion.clone(), animLo = this.lo.quaternion.clone();
    const s = wp(this.up), e = wp(this.lo), h = wp(this.hand);
    const l1 = s.distanceTo(e), l2 = e.distanceTo(h);
    if (!this.has) { this.smooth.copy(h); this.has = true; }
    this.smooth.lerp(this.goal > 0 ? this.target : h, 1 - Math.exp(-(this.goal > 0 ? 12 : 6) * dt));
    const t = this.smooth.clone();
    const { fwd } = this.constrain(t, s, l1, l2, h);
    const dir = V().subVectors(t, s);
    const d = dir.length();
    dir.normalize();
    const pole = e.clone().addScaledVector(UP, -0.06).addScaledVector(fwd, -0.06);
    const cosA = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    const pv = V().subVectors(pole, s);
    pv.addScaledVector(dir, -pv.dot(dir)).normalize();
    const eNew = s.clone().addScaledVector(dir, cosA * l1).addScaledVector(pv, sinA * l1);
    _q.setFromUnitVectors(V().subVectors(e, s).normalize(), V().subVectors(eNew, s).normalize());
    rotateBoneWorld(this.up, _q);
    const e2 = wp(this.lo), h2 = wp(this.hand);
    _q2.setFromUnitVectors(V().subVectors(h2, e2).normalize(), V().subVectors(t, e2).normalize());
    rotateBoneWorld(this.lo, _q2);
    this.ikUp.copy(this.up.quaternion); this.ikLo.copy(this.lo.quaternion);
    this.up.quaternion.copy(animUp).slerp(this.ikUp, this.weight);
    this.lo.quaternion.copy(animLo).slerp(this.ikLo, this.weight);
    this.up.updateMatrixWorld(true);
  }
}

export class ArmIK {
  constructor(character) {
    this.character = character;
    this.arms = { L: new Arm(character.bones, "L"), R: new Arm(character.bones, "R") };
    this.stats = { grabs: 0 };
  }

  set capsules(c) { this.arms.L.capsules = c; this.arms.R.capsules = c; }

  grab(hit) {
    let side = hit.side;
    if (!side) {
      const l = wp(this.arms.L.hand).distanceTo(hit.point), r = wp(this.arms.R.hand).distanceTo(hit.point);
      side = l < r ? "L" : "R";
    }
    const arm = this.arms[side];
    const hand = wp(arm.hand);
    const off = hand.clone().sub(hit.point);
    arm.goal = 1;
    arm.target.copy(hand);
    this.stats.grabs++;
    return { side, moveTo: (w) => arm.target.copy(w).add(off), release: () => { arm.goal = 0; } };
  }

  update(dt) {
    this.character.root.updateMatrixWorld(true);
    this.arms.L.solve(dt);
    this.arms.R.solve(dt);
  }
}
