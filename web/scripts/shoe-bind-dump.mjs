// Sneakers as stored (bind space) and as worn in the standing pose (idle at 0 s): for fitting a replacement shoe onto the same bones.
//   PORT=… node --env-file=../.env scripts/shoe-bind-dump.mjs <out.json> [query]
import fs from "node:fs"; import { browser, fresh } from "./hand-lib.mjs"; const b = await browser(), p = await fresh(b, process.argv[3] || "idle=standing&nocloth&noface", [600, 600]);
const r = await p.evaluate(() => { const { a, T, sk, at, run } = window.H; at(0); run(30); const V = new T.Vector3();
  const A = (x) => Array.from(x, (v) => Math.round(v * 1e6) / 1e6);
  a.character.root.updateMatrixWorld(true); const out = {};
  const world = (j) => { const n = j.geometry.attributes.position.count, P = new Float32Array(n * 3); j.skeleton.update(); for (let i = 0; i < n; i++) { j.getVertexPosition(i, V); V.applyMatrix4(j.matrixWorld); P.set([V.x, V.y, V.z], i * 3); } return P; };
  for (const [n, m] of Object.entries(a.garment.meshes)) { if (!/^(mesh_[23]|Shoe|shoe37_)/.test(n)) continue; const g = m.geometry, at_ = g.attributes;
    out[n] = { parent: m.parent?.name, P: A(at_.position.array), N: at_.normal ? A(at_.normal.array) : null, W: A(world(m)), idx: Array.from(g.index.array), si: Array.from({ length: at_.skinIndex.count * 4 }, (_, i) => at_.skinIndex.getComponent(i >> 2, i & 3)), sw: A(Array.from({ length: at_.skinWeight.count * 4 }, (_, i) => at_.skinWeight.getComponent(i >> 2, i & 3))),
      bones: m.skeleton.bones.map((x) => x.name), boneInverses: m.skeleton.boneInverses.map((x) => A(x.elements)), boneWorld: m.skeleton.bones.map((x) => A(x.matrixWorld.elements)), bindMatrix: A(m.bindMatrix.elements), matrixWorld: A(m.matrixWorld.elements),
      mat: { type: m.material.type, name: m.material.name, map: !!m.material.map } }; }
  // the body's feet (world, standing) to check they stay inside the shoe
  const n = sk.geometry.attributes.position.count, feet = []; sk.skeleton.update(); for (let i = 0; i < n; i++) { sk.getVertexPosition(i, V); V.applyMatrix4(sk.matrixWorld); if (V.y < 0.16) feet.push(i, ...A([V.x, V.y, V.z])); }
  const joints = {}; for (const k of ["LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase", "LeftToe_End", "RightToe_End", "LeftLeg", "RightLeg"]) if (a.character.bones[k]) joints[k] = A(new T.Vector3().setFromMatrixPosition(a.character.bones[k].matrixWorld).toArray());
  return { shoes: out, feet, joints }; });
fs.writeFileSync(process.argv[2], JSON.stringify(r)); await b.close(); console.log("ok", Object.keys(r.shoes).join(" "), Object.keys(r.joints).join(" "), r.feet.length / 4);
