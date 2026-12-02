// Illustrative size variation (S / M / L / XL) of the one garment, the body unchanged.
// A controlled deformation in the garment's rest (bind) space, applied before skinning, so the sized garment animates,
// the print stays attached and the cloth offsets still apply:
//   volume  radial offset from the skeleton's axes (torso: vertical body axis; sleeves: the T-pose arm axis), so
//           both fabric layers move together (no normals involved)
//   length  body hem drops / rises below the chest; sleeves extend / shorten along the arm
// The values are ILLUSTRATIVE ONLY (not AML's size chart): M is the fitted garment, S slightly closer and shorter,
// L and XL progressively roomier and longer.
import * as THREE from "three";
import { addPatch } from "./textile.js";

export const SIZES = {
  S: { inflate: -0.006, drop: -0.015, sleeve: -0.012 },
  M: { inflate: 0, drop: 0, sleeve: 0 },
  L: { inflate: 0.012, drop: 0.02, sleeve: 0.015 },
  XL: { inflate: 0.024, drop: 0.04, sleeve: 0.03 },
};

export class GarmentSize {
  constructor(mesh) {
    this.mesh = mesh;
    const sk = mesh.skeleton, binv = new THREE.Matrix4().copy(mesh.bindMatrix).invert();
    const rest = (n) => {
      const i = sk.bones.findIndex((b) => b.name === n);
      return new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()).applyMatrix4(binv);
    };
    const armL = rest("LeftArm"), armR = rest("RightArm"), neck = rest("Neck"), chest = rest("Spine2");
    mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    this.u = {
      uInflate: { value: 0 }, uDrop: { value: 0 }, uSleeve: { value: 0 },
      uYArm: { value: (armL.y + armR.y) / 2 }, uZArm: { value: (armL.z + armR.z) / 2 },
      uXSh: { value: Math.abs(armL.x - armR.x) / 2 + 0.02 }, uZc: { value: chest.z },
      uYNeck: { value: neck.y }, uYChest: { value: chest.y - 0.05 }, uYHem: { value: bb.min.y },
    };
    this.goal = { ...SIZES.M };
    this.cur = { ...SIZES.M };
    this.size = "M";
    const patch = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
uniform float uInflate; uniform float uDrop; uniform float uSleeve; uniform float uYArm; uniform float uZArm;
uniform float uXSh; uniform float uZc; uniform float uYNeck; uniform float uYChest; uniform float uYHem;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
	{
	  vec3 p = transformed;
	  float sl = smoothstep( uXSh - 0.05, uXSh + 0.05, abs( p.x ) );
	  vec3 dT = normalize( vec3( p.x, 0.0, p.z - uZc ) + vec3( 1e-5 ) );
	  vec3 dS = normalize( vec3( 0.0, p.y - uYArm, p.z - uZArm ) + vec3( 0.0, 1e-5, 0.0 ) );
	  vec3 dir = normalize( mix( dT, dS, sl ) );
	  float hood = smoothstep( uYNeck - 0.02, uYNeck + 0.06, p.y ) * ( 1.0 - sl );
	  transformed += dir * uInflate * ( 1.0 - 0.7 * hood );
	  transformed.y -= uDrop * smoothstep( uYChest, uYHem, p.y ) * ( 1.0 - sl );
	  transformed.x += sign( p.x ) * uSleeve * smoothstep( uXSh, uXSh + 0.45, abs( p.x ) );
	}`);
    };
    addPatch(mesh.material, "size", patch);
    if (mesh.customDepthMaterial) addPatch(mesh.customDepthMaterial, "size", patch);
  }

  set(size) {
    if (!SIZES[size]) return;
    this.size = size;
    this.goal = { ...SIZES[size] };
  }

  update(dt) {
    const k = 1 - Math.exp(-7 * dt);                 // ~0.6 s ease to the new size
    for (const key of ["inflate", "drop", "sleeve"]) this.cur[key] += (this.goal[key] - this.cur[key]) * k;
    this.u.uInflate.value = this.cur.inflate;
    this.u.uDrop.value = this.cur.drop;
    this.u.uSleeve.value = this.cur.sleeve;
  }
}
