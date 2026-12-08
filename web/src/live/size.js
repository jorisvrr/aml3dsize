// Illustrative size variation (S / M / L / XL) of the one garment, the body unchanged.
// A controlled deformation in the garment's rest (bind) space, applied before skinning, so the sized garment animates,
// the print stays attached and the cloth offsets still apply:
//   volume  radial offset from the skeleton's axes (torso: vertical body axis; sleeves: the T-pose arm axis), so
//           both fabric layers move together (no normals involved)
//   length  body hem drops / rises below the chest; sleeves extend / shorten along the arm
// The values are ILLUSTRATIVE ONLY (not AML's size chart): M is the fitted garment, S slightly closer and shorter,
// L and XL progressively roomier and longer.
import * as THREE from "three";
import { vfetch } from "./asset.js";
import { addPatch } from "./textile.js";

export const SIZES = {
  S: { inflate: -0.006, drop: -0.015, sleeve: -0.012 },
  M: { inflate: 0, drop: 0, sleeve: 0 },
  L: { inflate: 0.012, drop: 0.02, sleeve: 0.015 },
  XL: { inflate: 0.024, drop: 0.04, sleeve: 0.03 },
};

export async function loadRoom(mesh, base) { const n = mesh.geometry.attributes.position.count, d = new Uint8Array(await vfetch(`${base}/room.bin`).then((r) => r.arrayBuffer())); mesh.geometry.setAttribute("aRoom", new THREE.BufferAttribute(d.length === n ? d : new Uint8Array(n).fill(255), 1, true)); }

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
    // the sleeve's own middle line, measured from its cloth (9 steps from shoulder to cuff, left and right): the shoulder axis does not run
    // through the hanging sleeve, so growing around it tore the cuffs at L and XL
    const N = 9, x0 = this.u.uXSh.value - 0.02, pos = mesh.geometry.attributes.position, xE = Math.max(bb.max.x, -bb.min.x), mid = [];
    for (const s of [1, -1]) { const lo = Array.from({ length: N }, () => [9, 9]), hi = Array.from({ length: N }, () => [-9, -9]); for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) * s; if (x < x0) continue; const k = Math.round((x - x0) / (xE - x0) * (N - 1)); [pos.getY(i), pos.getZ(i)].forEach((v, c) => { lo[k][c] = Math.min(lo[k][c], v); hi[k][c] = Math.max(hi[k][c], v); }); }
      const c = lo.map((l, k) => (hi[k][0] < l[0] ? null : [0, 1].map((j) => (l[j] + hi[k][j]) / 2))), f = c.map((v, k) => v || c[k - 1] || c[k + 1]); for (let k = 0; k < N; k++) { const g = [f[Math.max(0, k - 1)], f[k], f[Math.min(N - 1, k + 1)]]; mid.push(new THREE.Vector2((g[0][0] + 2 * g[1][0] + g[2][0]) / 4, (g[0][1] + 2 * g[1][1] + g[2][1]) / 4)); } }
    Object.assign(this.u, { uMid: { value: mid }, uX0: { value: x0 }, uXE: { value: xE } });
    this.goal = { ...SIZES.M };
    this.cur = { ...SIZES.M };
    this.size = "M";
    // a hoodie that brings its own size shapes (S and XL, fitted to body and jeans when it was made) uses those instead of the rules above
    const sz = mesh.geometry.attributes.szX ? mesh.geometry.userData.szScale : 0;
    this.shaped = !!sz;
    const patch = sz ? (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uInflate; attribute vec3 szS; attribute vec3 szX;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
	transformed += ${sz.toFixed(4)} * ( uInflate < 0.0 ? szS * ( uInflate / ${SIZES.S.inflate.toFixed(4)} ) : szX * ( uInflate / ${SIZES.XL.inflate.toFixed(4)} ) );`);
    } : (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
uniform float uInflate; uniform float uDrop; uniform float uSleeve; uniform float uYArm; uniform float uZArm;
attribute float aRoom; uniform vec2 uMid[18]; uniform float uX0; uniform float uXE;
uniform float uXSh; uniform float uZc; uniform float uYNeck; uniform float uYChest; uniform float uYHem;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
	{
	  vec3 p = transformed;
	  float sl = smoothstep( uXSh - 0.05, uXSh + 0.05, abs( p.x ) );
	  vec3 dT = normalize( vec3( p.x, 0.0, p.z - uZc ) + vec3( 1e-5 ) );
	  float mk = clamp( ( abs( p.x ) - uX0 ) / ( uXE - uX0 ), 0.0, 1.0 ) * 8.0; int mi = int( min( floor( mk ), 7.0 ) ); if ( p.x < 0.0 ) mi += 9;
	  vec2 mc = mix( uMid[ mi ], uMid[ mi + 1 ], clamp( mk - floor( mk ) + step( 8.0, mk ), 0.0, 1.0 ) ); vec2 ra = p.yz - mc; float rl = length( ra );
	  vec3 dS = vec3( 0.0, ra / max( rl, 1e-5 ) );
	  float rib = uInflate < 0.0 ? 1.0 - smoothstep( uXE - 0.22, uXE - 0.14, abs( p.x ) ) : 1.0 - 0.65 * smoothstep( uXE - 0.16, uXE - 0.04, abs( p.x ) );   // knitted cuffs hardly grow, and never shrink into the wrist
	  vec3 dir = normalize( mix( dT, dS, sl ) ) * mix( 1.0, rib * smoothstep( 0.0, 0.03, rl ), sl );
	  float hood = smoothstep( uYNeck - 0.02, uYNeck + 0.06, p.y ) * ( 1.0 - sl );
	  transformed += dir * uInflate * ( 1.0 - 0.7 * hood ) * ( uInflate < 0.0 ? aRoom : 1.0 );   // smaller: only where the cloth has room
	  transformed.y -= uDrop * smoothstep( uYChest, uYHem, p.y ) * ( 1.0 - sl );
	  transformed.x += sign( p.x ) * uSleeve * smoothstep( uXSh, uXSh + 0.45, abs( p.x ) );
	}`);
    };
    addPatch(mesh.material, "size", patch);
    if (mesh.customDepthMaterial) addPatch(mesh.customDepthMaterial, "size", patch);
  }

  // the same offset as the shader, for points handled on the CPU (cuff fitting, tests)
  offset(p, { inflate, drop, sleeve } = this.cur, room = 1) {
    const u = this.u, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, { x, y, z } = p, xs = u.uXSh.value, sl = ss(xs - 0.05, xs + 0.05, Math.abs(x));
    const mk = Math.min(1, Math.max(0, (Math.abs(x) - u.uX0.value) / (u.uXE.value - u.uX0.value))) * 8, mi = Math.min(Math.floor(mk), 7) + (x < 0 ? 9 : 0), f = mk - Math.min(Math.floor(mk), 7), A = u.uMid.value[mi], B = u.uMid.value[mi + 1], ry = y - (A.x + (B.x - A.x) * f), rz = z - (A.y + (B.y - A.y) * f), rl = Math.hypot(ry, rz), rib = inflate < 0 ? 1 - ss(u.uXE.value - 0.22, u.uXE.value - 0.14, Math.abs(x)) : 1 - 0.65 * ss(u.uXE.value - 0.16, u.uXE.value - 0.04, Math.abs(x));
    const dT = new THREE.Vector3(x + 1e-5, 1e-5, z - u.uZc.value + 1e-5).normalize(), dS = new THREE.Vector3(0, ry / Math.max(rl, 1e-5), rz / Math.max(rl, 1e-5)), dir = dT.lerp(dS, sl).normalize().multiplyScalar(1 + (rib * ss(0, 0.03, rl) - 1) * sl), hood = ss(u.uYNeck.value - 0.02, u.uYNeck.value + 0.06, y) * (1 - sl);
    p.addScaledVector(dir, inflate * (1 - 0.7 * hood) * (inflate < 0 ? room : 1)); p.y -= drop * ss(u.uYChest.value, u.uYHem.value, y) * (1 - sl); p.x += Math.sign(x) * sleeve * ss(xs, xs + 0.45, Math.abs(x)); return p;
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
