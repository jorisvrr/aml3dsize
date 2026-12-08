// Mannequin + sneakers in the standing pose (idle at 0 s), with skin weights and bone positions, for the trouser solver's collision skin.
//   node --env-file=../.env trouser-body-dump.mjs <out.json>
import fs from "node:fs"; import { browser, fresh } from "./hand-lib.mjs"; const b = await browser(), p = await fresh(b, "garment=old&idle=standing&nocloth&noface", [600, 600]);
const r = await p.evaluate(() => { const { a, T, sk, at, run } = window.H; at(0); run(30); const V = new T.Vector3(), e = (x) => { const u = new Uint8Array(x.buffer); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  a.character.root.updateMatrixWorld(true);
  const dump = (m) => { const g = m.geometry, n = g.attributes.position.count, P = new Float32Array(n * 3), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, S = new Uint16Array(n * 4), W = new Float32Array(n * 4); m.skeleton.update();
    for (let i = 0; i < n; i++) { m.getVertexPosition(i, V); V.applyMatrix4(m.matrixWorld); P.set([V.x, V.y, V.z], i * 3); for (let k = 0; k < 4; k++) { S[i * 4 + k] = si.getComponent(i, k); W[i * 4 + k] = sw.getComponent(i, k); } }
    return { P: e(P), idx: e(new Uint32Array(g.index.array)), si: e(S), sw: e(W), bones: m.skeleton.bones.map((x) => x.name) }; };
  const out = { body: dump(sk), shoes: {} }; for (const [n, m] of Object.entries(a.garment.meshes)) if (/^(mesh_[23]|shoe37_)/.test(n)) out.shoes[n] = dump(m);
  out.joints = Object.fromEntries(sk.skeleton.bones.map((x) => [x.name, x.getWorldPosition(new T.Vector3()).toArray()])); return out; });
fs.writeFileSync(process.argv[2], JSON.stringify(r)); await b.close(); console.log("ok", Object.keys(r.shoes).join(" "));
