// Sneakers in the standing pose (idle at 0 s, the pose of the body model rig.json "pos"), for the trouser solver's collision skin.
//   node --env-file=../.env shoe-dump.mjs <out.json>      points (world, m), triangles, skin bones and weights; plus a body check
import fs from "node:fs"; import { browser, fresh } from "./hand-lib.mjs"; const b = await browser(), p = await fresh(b, "garment=old&idle=standing&nocloth&noface", [600, 600]);
const r = await p.evaluate(() => { const { a, T, sk, at, run } = window.H; at(0); run(30); const V = new T.Vector3(), e = (x) => { const u = new Uint8Array(x.buffer); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  a.character.root.updateMatrixWorld(true); const out = {};
  const get = (j) => { const n = j.geometry.attributes.position.count, P = new Float32Array(n * 3); j.skeleton.update(); for (let i = 0; i < n; i++) { j.getVertexPosition(i, V); V.applyMatrix4(j.matrixWorld); P.set([V.x, V.y, V.z], i * 3); } return P; };
  for (const [n, m] of Object.entries(a.garment.meshes)) { if (!/^(mesh_[23]|shoe37_)/.test(n)) continue; const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, S = new Uint16Array(si.count * 4), W = new Float32Array(sw.count * 4); for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) { S[i * 4 + k] = si.getComponent(i, k); W[i * 4 + k] = sw.getComponent(i, k); }
    out[n] = { P: e(get(m)), idx: e(new Uint32Array(g.index.array)), si: e(S), sw: e(W), bones: m.skeleton.bones.map((x) => x.name) }; }
  const B = get(sk); return { shoes: out, body: e(B.slice(0, 30)) }; });
fs.writeFileSync(process.argv[2], JSON.stringify(r)); await b.close(); console.log("ok", Object.keys(r.shoes).join(" "));
