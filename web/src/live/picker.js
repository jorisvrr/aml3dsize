// What is under the pointer? Rays against the cloth particles (the actual simulated hoodie surface) and against
// capsules on the skeleton (body). Decides the gesture once, at pointer-down:
//   hand / forearm capsule or forearm-and-cuff fabric -> 'arm' (IK)     other hoodie fabric -> 'cloth' (pull)
//   anything else (legs, head, background) -> null (camera)
import * as THREE from "three";

const CAPS = [
  // [name, from bone, to bone, radius scale, collides with cloth, pick kind]
  ["hips", "Hips", "Spine1", 1.0, true, "body"],
  ["chest", "Spine1", "Neck", 1.0, true, "body"],
  ["neck", "Neck", "Head", 1.0, true, "body"],
  ["head", "Head", "HeadTop_End", 1.0, true, "body"],
  ["shoulder_L", "LeftShoulder", "LeftArm", 1.0, true, "body"],
  ["shoulder_R", "RightShoulder", "RightArm", 1.0, true, "body"],
  ["upper_L", "LeftArm", "LeftForeArm", 1.0, true, "arm"],
  ["upper_R", "RightArm", "RightForeArm", 1.0, true, "arm"],
  ["fore_L", "LeftForeArm", "LeftHand", 1.0, true, "arm"],
  ["fore_R", "RightForeArm", "RightHand", 1.0, true, "arm"],
  ["hand_L", "LeftHand", "LeftHandMiddle3", 1.2, false, "arm"],
  ["hand_R", "RightHand", "RightHandMiddle3", 1.2, false, "arm"],
  ["thigh_L", "LeftUpLeg", "LeftLeg", 1.0, false, "body"],
  ["thigh_R", "RightUpLeg", "RightLeg", 1.0, false, "body"],
  ["shin_L", "LeftLeg", "LeftFoot", 1.0, false, "body"],
  ["shin_R", "RightLeg", "RightFoot", 1.0, false, "body"],
];

// radii from the body mesh in its bind pose: 40th percentile distance of the bone's dominant vertices to the segment
export function buildCapsules(character) {
  const body = character.body, g = body.geometry, sk = body.skeleton;
  const restW = (name) => {
    const i = sk.bones.findIndex((b) => b.name === name);
    return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert());
  };
  const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const v = new THREE.Vector3(), q = new THREE.Vector3(), seg = new THREE.Line3();
  const out = [];
  for (const [name, a, b, rs, cloth, kind] of CAPS) {
    const A = restW(a), B = restW(b);
    if (!A || !B) continue;
    const ia = sk.bones.findIndex((x) => x.name === a);
    seg.set(A, B);
    const ds = [];
    for (let i = 0; i < pos.count; i += 2) {
      let best = 0, bw = 0;
      for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > bw) { bw = sw.getComponent(i, k); best = si.getComponent(i, k); }
      if (best !== ia) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(body.bindMatrix);
      seg.closestPointToPoint(v, true, q);
      ds.push(v.distanceTo(q));
    }
    ds.sort((x, y) => x - y);
    const r = (ds.length ? ds[Math.floor(ds.length * 0.4)] : 0.05) * rs;
    const ba = character.bones[a], bb = character.bones[b];
    const cap = {
      name, kind, cloth, r, a: new THREE.Vector3(), b: new THREE.Vector3(),
      update() { cap.a.setFromMatrixPosition(ba.matrixWorld); cap.b.setFromMatrixPosition(bb.matrixWorld); },
    };
    cap.update();
    out.push(cap);
  }
  return out;
}

function rayCapsule(ray, cap) {
  // sample-free: closest approach between the ray and the segment, then sphere test there
  const p = new THREE.Vector3(), s = new THREE.Vector3();
  const dist2 = ray.distanceSqToSegment(cap.a, cap.b, p, s);
  if (dist2 > cap.r * cap.r) return null;
  const t = p.distanceTo(ray.origin) - Math.sqrt(cap.r * cap.r - dist2);
  return { t, point: ray.at(Math.max(t, 0), new THREE.Vector3()) };
}

export class Picker {
  constructor(app, el) {
    this.app = app;
    this.el = el;
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
  }

  pick(x, y) {
    const r = this.el.getBoundingClientRect();
    this.ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.app.camera);
    const ray = this.ray.ray;
    const gar = this.app.garment;
    let best = null;
    const ch = gar?.cloth?.raycast(ray, 0.03);
    if (ch) {
      const region = gar.cloth.region[ch.particle];
      const kind = region.startsWith("forearm") ? "arm" : "cloth";
      best = { t: ch.t, kind, region, particle: ch.particle, side: region.endsWith("_L") ? "L" : region.endsWith("_R") ? "R" : null };
    }
    for (const cap of gar?.capsules || []) {
      const h = rayCapsule(ray, cap);
      if (h && (!best || h.t < best.t - 0.01)) {
        best = { t: h.t, kind: cap.kind === "arm" ? "arm" : "body", region: cap.name, side: cap.name.endsWith("_L") ? "L" : cap.name.endsWith("_R") ? "R" : null };
      }
    }
    if (!best) return null;
    best.point = ray.at(best.t, new THREE.Vector3());
    if (best.kind === "body") return { ...best, kind: "body" };
    return best;
  }
}
