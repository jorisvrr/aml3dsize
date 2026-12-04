// Matched hand close-ups. Fresh page per state and variant; cameras come from the uncorrected hand, so both variants share them.
//   node --env-file=../.env scripts/hand-views.mjs <outdir> [states] [variants]      variants: before,after   states: bind,idle,idle7,d_front,d_side,d_up,d_back,release,full
import fs from "node:fs"; import { browser, fresh } from "./hand-lib.mjs";
const [out, states = "bind,idle,d_front,d_side", variants = "before,after"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); const b = await browser();
const Q = { before: "nohands", after: "hands" }, cams = {}; const DR = { d_front: [.12, -.2, .38], d_side: [.42, -.2, .1], d_up: [.2, .05, .36], d_back: [.1, -.5, -.1], d_low: [.15, -.45, .2] };
for (const st of states.split(",")) for (const va of ["before", ...variants.split(",").filter((x) => x !== "before")]) {
  const p = await fresh(b, Q[va]); const full = st === "full";
  const r = await p.evaluate(async ([st, dr, cam0, full]) => { const { a, T, L, B, W, fNow, run, at, drag } = window.H; L.setPR(1); L.renderer.setSize(full ? 1100 : 640, full ? 800 : 640, false);
    const gar = []; a.garment.root.traverse((o) => { if (o.isMesh) gar.push([o, o.visible]); }); const show = (on) => gar.forEach(([o, v]) => (o.visible = on && v));
    at(st === "idle7" ? 7 : 3); run(20); let rel = null; if (dr) rel = drag(["L", "R"], dr); if (st === "release") { drag(["L", "R"], [.12, -.2, .38], 120)(); run(200); at(3); run(5); }
    if (st === "bind") { a.character.root.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.pose(); }); a.character.root.updateMatrixWorld(true); }
    const imgs = {}, cams = {}; const shot = (cam, name, yaw) => { const ax = new T.Vector3(0, 1, 0); if (L.keyBase) { a.studio.key.position.copy(L.keyBase).applyAxisAngle(ax, yaw); a.studio.rim.position.copy(L.rimBase).applyAxisAngle(ax, yaw); L.scene.environmentRotation.y = L.envBase - yaw; } L.renderer.render(L.scene, cam); imgs[name] = L.canvas.toDataURL("image/png"); };
    if (full) { show(true); for (const [n, yaw, d, y] of [["rear", Math.PI, 2.6, 1.22], ["rear_low", Math.PI, 1.45, .95], ["front", 0, 2.6, 1.22], ["tq", .6, 2.6, 1.22]]) { const c = new T.PerspectiveCamera(27, 1100 / 800, .05, 40); c.position.set(Math.sin(yaw) * d, y + .03 * d, Math.cos(yaw) * d); c.lookAt(0, y, 0); shot(c, n, yaw); } return { imgs, cams }; }
    for (const s of ["Left", "Right"]) { const f = fNow(s), c = f.h.clone().addScaledVector(f.al, .055); 
      // palm, back of the hand, thumb side, little-finger side, plus world rear; tilted slightly towards the wrist so the cuff shows
      const V = { dorsal: f.pm.clone().negate(), palm: f.pm.clone(), thumb: f.sd.clone(), little: f.sd.clone().negate() };
      for (const [k, d] of Object.entries(V)) { const key = `${s}_${k}`; cams[key] = cam0 ? cam0[key] : { pos: c.clone().addScaledVector(d, .62).addScaledVector(f.al, -.05).toArray(), at: c.toArray(), up: f.al.clone().negate().toArray() };
        const q = cams[key], cam = new T.PerspectiveCamera(26, 1, k === "palm" ? .62 - .072 : k === "dorsal" ? .05 : .62 - .10, 10); cam.up.fromArray(q.up); cam.position.fromArray(q.pos); cam.lookAt(new T.Vector3().fromArray(q.at)); cam.updateMatrixWorld(); const yaw = Math.atan2(q.pos[0] - q.at[0], q.pos[2] - q.at[2]);
        for (const cl of [true, false]) { show(cl); if (!cl && st === "bind" && false) continue; shot(cam, `${key}_${cl ? "cuff" : "bare"}`, yaw); } } }
    return { imgs, cams }; }, [st, DR[st] || null, va === "before" ? null : cams[st], full]);
  if (va === "before") cams[st] = r.cams; if (variants.includes(va)) for (const [k, v] of Object.entries(r.imgs)) fs.writeFileSync(`${out}/${va}_${st}_${k}.png`, Buffer.from(v.split(",")[1], "base64")); await p.context().close(); }
await b.close();
