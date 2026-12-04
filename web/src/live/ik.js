// Arm manipulation: two-bone IK layered over the playing Catwalk Idle, with anatomical limits.
// All limits live in the body's own frame (lateral / up / forward from the shoulders), so they hold while the idle sways:
//   reach     hand stays beside or in front of the body (not behind it, not across the midline, not above shoulder+10 cm)
//   body      hand target keeps 5 cm clear of the torso, hip and thigh capsules (no hands through the torso or jeans)
//   swing     the arm may move at most 60 deg away from where the idle puts it (no extreme shoulder motion)
//   elbow     flexion between nearly straight (175 deg) and 75 deg interior; pole = the animated elbow, pushed
//             back/down, so the elbow always bends the natural way
//   blend     soft critically damped springs in and out (no snap at grab or release); the idle keeps playing underneath
// r2 (4 Dec): limits resist gradually (soft knee) instead of stopping dead; the elbow's bend direction comes from the body frame
// (down, back, a little out) mixed with the idle's elbow, so it cannot flip when the arm is nearly straight; the elbow is kept
// clear of the torso as well as the hand. ?arms=r1 gives the version before.
const R1 = new URLSearchParams(location.search).get("arms") === "r1";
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

// soft limit: unchanged inside [lo+knee, hi-knee]; beyond, it bends smoothly towards the limit and never passes it
function soft(x, lo, hi, knee) {
  if (R1) return THREE.MathUtils.clamp(x, lo, hi);
  knee = Math.min(knee, (hi - lo) / 2);
  if (x > hi - knee) return hi - knee + knee * Math.tanh((x - (hi - knee)) / knee);
  if (x < lo + knee) return lo + knee - knee * Math.tanh((lo + knee - x) / knee);
  return x;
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
    this.target = V(); this.smooth = V(); this.shown = V(); this.tmp = V(); this.from = V(); this.u = 0; this.uv = 0; this.wasBack = false; this.held = false; this.returning = false; this.has = false;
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
    const k = (l1 + l2) / 0.56;                     // the limits grow and shrink with this body's arm
    o = soft(o, 0.02 * k, 0.42 * k, 0.06 * k);      // not across the body, not straight out sideways
    f = soft(f, -0.06 * k, 0.42 * k, 0.06 * k);     // hardly behind the body, not fully stretched forward
    u = soft(u, -2 * k, -0.08 * k, 0.07 * k);       // the hand stays below shoulder height
    t.copy(s).addScaledVector(out, o).addScaledVector(UP, u).addScaledVector(fwd, f);
    // swing limit around the idle's own hand direction
    const dA = V().subVectors(hAnim, s).normalize(), dT = V().subVectors(t, s);
    const len = dT.length();
    dT.normalize();
    const ang0 = dA.angleTo(dT), max = 48 * D2R, ang = R1 ? ang0 : soft(ang0, -1, max, 14 * D2R);
    if (R1 ? ang > max : ang0 > 1e-4 && ang < ang0 - 1e-6) {
      const axis = V().crossVectors(dA, dT).normalize();
      dT.copy(dA).applyAxisAngle(axis, R1 ? max : ang);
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
    const r = V().subVectors(t, s), d = soft(r.length(), dmin, dmax, 0.015 * k);
    t.copy(s).addScaledVector(r.normalize(), d);
    return { fwd, out };
  }

  solve(dt) {
    const w = this.goal > 0 ? 7 : 5;                // critically damped blend, softer on release
    this.vel += (w * w * (this.goal - this.weight) - 2 * w * this.vel) * dt;
    this.weight = THREE.MathUtils.clamp(this.weight + this.vel * dt, 0, 1);
    if (this.weight < 1e-3 && this.goal === 0) { this.has = false; return; }
    const animUp = this.up.quaternion.clone(), animLo = this.lo.quaternion.clone();
    this.aUp = animUp; this.aLo = animLo;           // the idle's own arm, put back before the next frame (see ArmIK.restore)
    const s = wp(this.up), e = wp(this.lo), h = wp(this.hand);
    const l1 = s.distanceTo(e), l2 = e.distanceTo(h);
    if (!this.has) { this.smooth.copy(h); this.has = true; }
    const back = !R1 && this.goal === 0 && (this.held || this.returning); this.returning = back; this.held = this.goal > 0;
    this.smooth.lerp(this.goal > 0 ? this.target : h, 1 - Math.exp(-(this.goal > 0 ? 12 : 6) * dt));
    let t = this.smooth.clone();
    const { fwd, out } = this.constrain(t, s, l1, l2, h);
    // let go: return from where the hand really was (not from the pointer beyond the limit), straight towards the idle's hand
    if (back) {        // an arc around the shoulder (direction and reach blend separately), driven by a critically damped spring from rest:
                       // no speed jump at the moment of letting go, and the path never passes through the shoulder
      if (!this.wasBack) { this.from.subVectors(this.shown, s); this.u = 0; this.uv = 0; }
      this.tmp.copy(h); this.constrain(this.tmp, s, l1, l2, h); const to = this.tmp.sub(s), w = 6;
      this.uv += (w * w * (1 - this.u) - 2 * w * this.uv) * dt; this.u = Math.min(1, this.u + this.uv * dt);
      const qa = new THREE.Quaternion().setFromUnitVectors(this.from.clone().normalize(), to.clone().normalize()), q = new THREE.Quaternion().slerp(qa, this.u);
      t = s.clone().addScaledVector(this.from.clone().normalize().applyQuaternion(q), THREE.MathUtils.lerp(this.from.length(), to.length(), this.u)); this.smooth.copy(h);
    }
    this.wasBack = back;
    this.shown.copy(t);
    // blend in position (target between the idle's hand and the goal), not in rotation: a rotation blend takes the other way round
    // once the two arm rotations are more than 180 deg apart, which made the hand jump for one frame. Only near zero weight are
    // the rotations blended, where both solutions are close.
    if (!R1) t = h.clone().lerp(t, this.weight);
    const dir = V().subVectors(t, s);
    const d = dir.length();
    dir.normalize();
    const pole = R1 ? e.clone().addScaledVector(UP, -0.06).addScaledVector(fwd, -0.06)
      : s.clone().addScaledVector(V().subVectors(e, s).normalize(), 0.5 * l1).addScaledVector(UP, -0.10).addScaledVector(fwd, -0.16).addScaledVector(out, 0.05);
    const cosA = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    const pv = V().subVectors(pole, s);
    pv.addScaledVector(dir, -pv.dot(dir)).normalize();
    let eNew = s.clone().addScaledVector(dir, cosA * l1).addScaledVector(pv, sinA * l1);
    if (!R1) for (const cap of this.capsules) {       // the elbow, too, stays outside the torso: turn the bend outward around the shoulder-hand line
      if (!/^(chest|hips)/.test(cap.name)) continue;
      const c = closestOnSeg(eNew, cap.a, cap.b, V()), need = cap.r + 0.03, dl = eNew.distanceTo(c);
      if (dl < need) { const o2 = out.clone().addScaledVector(dir, -out.dot(dir)).normalize(), m = THREE.MathUtils.smoothstep(need - dl, 0, 0.04); pv.lerp(o2, m).normalize(); eNew = s.clone().addScaledVector(dir, cosA * l1).addScaledVector(pv, sinA * l1); }
    }
    _q.setFromUnitVectors(V().subVectors(e, s).normalize(), V().subVectors(eNew, s).normalize());
    rotateBoneWorld(this.up, _q);
    const e2 = wp(this.lo), h2 = wp(this.hand);
    _q2.setFromUnitVectors(V().subVectors(h2, e2).normalize(), V().subVectors(t, e2).normalize());
    rotateBoneWorld(this.lo, _q2);
    this.ikUp.copy(this.up.quaternion); this.ikLo.copy(this.lo.quaternion);
    const wq = R1 ? this.weight : Math.min(1, this.weight * 5);
    this.up.quaternion.copy(animUp).slerp(this.ikUp, wq);
    this.lo.quaternion.copy(animLo).slerp(this.ikLo, wq);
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

  // The animation mixer leaves a bone alone in a frame where the clip's value did not change; the arm would then keep last
  // frame's IK rotation as if it were the idle, and the hand jumped. So the idle's rotation is put back before the mixer runs.
  restore() { if (R1) return; for (const a of Object.values(this.arms)) if (a.has && a.aUp) { a.up.quaternion.copy(a.aUp); a.lo.quaternion.copy(a.aLo); } }

  releaseAll() { for (const a of Object.values(this.arms)) a.goal = 0; }

  update(dt) {
    this.character.root.updateMatrixWorld(true);
    this.arms.L.solve(dt);
    this.arms.R.solve(dt);
  }
}
