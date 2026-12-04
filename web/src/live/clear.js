// Arm clearance: while an arm is dragged forward, cloth that would end up inside the upper arm is moved back outside it.
// The cloth at the front of the shoulder follows chest and arm together and cannot follow the muscle exactly; this is the
// missing correction. It is zero at rest and without a drag, so the approved standing shape never changes. Inner and outer
// layer keep their order (the push only compresses the distance to the arm, it never flattens it to one value).
import * as THREE from "three";
import { addPatch } from "./textile.js";

export class ArmClearance {
  constructor(app, mesh) {
    this.app = app;
    this.u = { uArmA: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uArmB: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uArmW: { value: new THREE.Vector2() } };
    const patch = (sh) => {
      Object.assign(sh.uniforms, this.u);
      if (!sh.uniforms.uToLocal) sh.uniforms.uToLocal = { value: new THREE.Matrix3() };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
uniform vec3 uArmA[2]; uniform vec3 uArmB[2]; uniform vec2 uArmW;
vec3 armPush(vec3 w) {
  vec3 o = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float g = k == 0 ? uArmW.x : uArmW.y;
    if (g < 0.001) continue;
    vec3 ab = uArmB[k] - uArmA[k];
    float t = dot(w - uArmA[k], ab) / dot(ab, ab);
    vec3 d = w - (uArmA[k] + clamp(t, -0.1, 1.0) * ab);
    float l = length(d), r = mix(0.094, 0.084, clamp(t, 0.0, 1.0));
    float want = r - 0.15 * (r - l);
    float fade = smoothstep(-0.25, -0.05, t) * (1.0 - smoothstep(0.55, 0.85, t));
    if (l < r && l > 0.004) o += d / l * min(want - l, 0.04) * fade * g;
  }
  return o;
}`)
        .replace("#include <project_vertex>", `{ vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz; transformed += (inverse(mat3(modelMatrix)) * armPush(wp)); }
#include <project_vertex>`);
    };
    for (const m of [mesh.material, mesh.customDepthMaterial]) if (m) { addPatch(m, "armclear", patch); m.needsUpdate = true; }
  }

  update() {
    const a = this.app, b = a.character.bones, ik = a.ik;
    if (!ik) return;
    const P = (n) => new THREE.Vector3().setFromMatrixPosition(b[n].matrixWorld);
    const lat = P("LeftArm").sub(P("RightArm")).normalize(), fwd = new THREE.Vector3().crossVectors(lat, new THREE.Vector3(0, 1, 0)).normalize();
    for (const [k, s, n] of [[0, "L", "Left"], [1, "R", "Right"]]) {
      const A = P(n + "Arm"), B = P(n + "ForeArm");
      this.u.uArmA.value[k].copy(A); this.u.uArmB.value[k].copy(B);
      const f = B.clone().sub(A).normalize().dot(fwd);
      this.u.uArmW.value.setComponent(k, ik.arms[s].weight * THREE.MathUtils.smoothstep(f, 0.12, 0.5));
    }
  }
}
