// Small cloth corrections for dragged arms. For five positions of each arm the hoodie was relaxed as cloth outside the browser
// (no tearing, no skin showing); here those five shapes are blended by the direction of the upper arm. At rest: no change at all.
import * as THREE from "three";
import { vfetch } from "./asset.js";
import { addPatch } from "./textile.js";

export async function loadArmShape(app, mesh, url) {
  const buf = await vfetch(url).then((r) => { if (!r.ok) throw new Error(`${url} ${r.status}`); return r.arrayBuffer(); });
  const n = new Uint32Array(buf, 0, 1)[0], man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, K = man.poses.length;
  const use = new Uint32Array(buf, o, man.m), q = new Int16Array(buf, o + 4 * man.m, man.m * K * 3);
  // rows of 2048 texels; a point's block number is a vertex attribute (0 = no correction). It was a second texture: with the bones,
  // cloth, occlusion, knit and print maps the hoodie's shader then asked for 20 texture units where phones and this GPU give 16
  const W = 2048, ix = new Float32Array(man.n), H = Math.ceil(((man.m + 1) * K) / W), px = new Int16Array(W * H * 4);
  for (let i = 0; i < man.m; i++) { ix[use[i]] = i + 1; for (let k = 0; k < K; k++) { const s = (i * K + k) * 3, d = ((i + 1) * K + k) * 4; px[d] = q[s]; px[d + 1] = q[s + 1]; px[d + 2] = q[s + 2]; } }
  const half = new Uint16Array(px.length); for (let i = 0; i < px.length; i++) half[i] = THREE.DataUtils.toHalfFloat(px[i] / 32767 * man.scale);
  if (mesh.geometry.attributes.position.count !== man.n) throw new Error(`${url}: ${man.n} points, the hoodie has ${mesh.geometry.attributes.position.count}`);
  mesh.geometry.setAttribute("aArmId", new THREE.BufferAttribute(ix, 1));
  const tD = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  tD.minFilter = tD.magFilter = THREE.NearestFilter; tD.generateMipmaps = false; tD.needsUpdate = true;
  const u = { uArmTx: { value: tD }, uArmL: { value: new Float32Array(K) }, uArmR: { value: new Float32Array(K) } };
  const patch = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
attribute float aArmId; uniform highp sampler2D uArmTx; uniform float uArmL[${K}]; uniform float uArmR[${K}];`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  { int id = int( aArmId + 0.5 );
    if ( id > 0 ) for ( int k = 0; k < ${K}; k ++ ) { float w = position.x > 0.0 ? uArmL[ k ] : uArmR[ k ]; if ( w > 0.001 ) { int t = id * ${K} + k; transformed += w * texelFetch( uArmTx, ivec2( t % ${W}, t / ${W} ), 0 ).xyz; } } }`);
  };
  for (const m of [mesh.material, mesh.customDepthMaterial]) if (m) { addPatch(m, "armshape", patch); m.needsUpdate = true; }
  // blend weights: exactly 1 in a solved position, 0 at rest and in the other positions, smooth in between
  const B = app.character.bones, names = ["idle", ...man.poses], S2 = (1.1 * 0.6) ** 2 * 2, phi = (a, b) => Math.exp(-(Math.acos(Math.min(1, Math.max(-1, a.dot(b)))) ** 2) / S2), sides = {};
  for (const s of ["L", "R"]) {
    const X = names.map((k) => new THREE.Vector3().fromArray(man.dirs[s][k])), N = X.length, A = X.map((a, i) => [...X.map((b) => phi(a, b)), ...X.map((_, j) => +(i === j))]);
    for (let c = 0; c < N; c++) { let p = c; for (let r = c + 1; r < N; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; const d = A[c][c]; for (let j = 0; j < 2 * N; j++) A[c][j] /= d; for (let r = 0; r < N; r++) if (r !== c) { const f = A[r][c]; for (let j = 0; j < 2 * N; j++) A[r][j] -= f * A[c][j]; } }
    sides[s] = { X, inv: A.map((r) => r.slice(N)) };
  }
  // the spine's turn since the bind pose (the same frame the directions were written in)
  const sk = mesh.skeleton, i2 = sk.bones.indexOf(B.Spine2), mB = new THREE.Matrix4(), m3 = new THREE.Matrix3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    u,
    update() {
      mB.multiplyMatrices(B.Spine2.matrixWorld, sk.boneInverses[i2]); m3.setFromMatrix4(mB).transpose();
      for (const [s, S] of [["L", "Left"], ["R", "Right"]]) {
        a.setFromMatrixPosition(B[S + "Arm"].matrixWorld); b.setFromMatrixPosition(B[S + "ForeArm"].matrixWorld).sub(a).applyMatrix3(m3).normalize();
        const { X, inv } = sides[s], f = X.map((x) => phi(b, x)), out = s === "L" ? u.uArmL.value : u.uArmR.value;
        for (let k = 0; k < K; k++) { let w = 0; for (let j = 0; j < f.length; j++) w += inv[k + 1][j] * f[j]; out[k] = Math.min(1, Math.max(0, w)); }
      }
    },
  };
}
