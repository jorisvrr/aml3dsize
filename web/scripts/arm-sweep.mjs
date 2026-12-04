// Both arms dragged in six directions (out, forward, up, back, across, down) well past their limits, held, then released.
// Per frame: elbow bend direction (flip check), hand and elbow distance to the torso (inside = negative), hand speed and its jumps.
//   node arm-sweep.mjs <out dir> "<query>" "<h:build:size,...|demo>" [video views e.g. front,side,back]
import fs from "node:fs"; import { browser, fresh } from "./hand-lib.mjs";
const [out, query = "", bodies = "demo", views = ""] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await browser(), p = await fresh(b, query, [640, 800]); const res = []; if (views) await p.evaluate(() => { window.__shoot = true; });
for (const body of bodies.split(",")) {
  if (body !== "demo") { const [h, build, size] = body.split(":"); await p.evaluate(async ([h, build, size]) => { await window.H.L.setFit({ h: +h, build, size }); window.H.run(30); }, [h, build, size]); }
  for (const view of views ? views.split(",") : [""]) {
    let shot = 0;
    for (const side of (process.env.SIDES || "L,R").split(",")) for (const dir of (process.env.DIRS || "out,fwd,up,back,across,down").split(",")) {
      const r = await p.evaluate(async ([side, dir, view]) => {
        const { a, T, L, run, body: bf } = window.H, W = (bn) => new T.Vector3().setFromMatrixPosition(a.character.bones[bn].matrixWorld), P = side === "L" ? "Left" : "Right";
        const yaw = { front: 0, side: side === "L" ? Math.PI / 2 : -Math.PI / 2, back: Math.PI, "": 0 }[view], o = a.orbit; o.yaw = o.goal.yaw = yaw; o.pitch = o.goal.pitch = 0.02; o.dist = o.goal.dist = 2.9; o.target.set(0, 1.25, 0); o.goalTarget.set(0, 1.25, 0);
        const [lat, fw] = bf(), outv = lat.clone().multiplyScalar(side === "L" ? 1 : -1), D = { out: outv, fwd: fw, up: new T.Vector3(0, 1, 0), back: fw.clone().negate(), across: outv.clone().negate(), down: new T.Vector3(0, -1, 0) }[dir];
        const h0 = W(P + "Hand"), g = a.ik.grab({ side, point: h0.clone() }), caps = a.garment.capsules.filter((c) => /^(chest|hips)/.test(c.name)), seg = (q, c) => { const ab = c.b.clone().sub(c.a), t = Math.min(1, Math.max(0, q.clone().sub(c.a).dot(ab) / ab.lengthSq())); return q.distanceTo(c.a.clone().addScaledVector(ab, t)) - c.r; };
        const f = []; let prevN = null, prevH = null, prevV = null; const frames = [];
        for (let i = 0; i < 140; i++) {
          if (i < 60) g.moveTo(h0.clone().addScaledVector(D, 0.75 * (i + 1) / 60)); if (i === 90) g.release();
          run(1); const s = W(P + "Arm"), e = W(P + "ForeArm"), h = W(P + "Hand"), ax = h.clone().sub(s).normalize(), n = e.clone().sub(s).addScaledVector(ax, -e.clone().sub(s).dot(ax)), bent = n.length() > 0.04; n.normalize();   // bend direction, only counted when the elbow is >= 4 cm off the shoulder-hand line
          const flip = prevN && bent ? prevN.angleTo(n) * 57.3 : 0; prevN = bent ? n.clone() : null;
          const v = prevH ? h.distanceTo(prevH) * 60 : 0, jump = prevV !== null ? Math.abs(v - prevV) : 0; prevH = h; prevV = v;
          f.push({ flip, inH: Math.min(...caps.map((c) => seg(h, c))), inE: Math.min(...caps.map((c) => seg(e, c))), v, jump, w: a.ik.arms[side].weight });
          if (window.__shoot && i % 4 === 0) { L.render(); frames.push(a.renderer.domElement.toDataURL("image/png")); }
        }
        const mx = (k) => Math.max(...f.map((x) => x[k])), mn = (k) => Math.min(...f.map((x) => x[k]));
        return { side, dir, maxBendTurnPerFrame: +mx("flip").toFixed(1), handToTorsoMin: +mn("inH").toFixed(3), elbowToTorsoMin: +mn("inE").toFixed(3), maxSpeed: +mx("v").toFixed(2), maxSpeedJump: +mx("jump").toFixed(2), restWeight: +f[f.length - 1].w.toFixed(3), atJump: f.findIndex((x) => x.jump === mx("jump")), atTurn: f.findIndex((x) => x.flip === mx("flip")), frames };
      }, [side, dir, view]);
      for (const u of r.frames) fs.writeFileSync(`${out}/${view}_${String(shot++).padStart(4, "0")}.png`, Buffer.from(u.split(",")[1], "base64")); delete r.frames;
      if (!view || view === views.split(",")[0]) res.push({ body, ...r });
    }
    if (views === "" ) break;
    await p.evaluate(() => {});
  }
  if (views) await p.evaluate(() => { window.__shoot = false; });
}
fs.writeFileSync(`${out}/sweep.json`, JSON.stringify(res, null, 1));
for (const r of res) console.log(r.body, r.side, r.dir.padEnd(6), "bend turn/frame", r.maxBendTurnPerFrame, "hand-torso", r.handToTorsoMin, "elbow-torso", r.elbowToTorsoMin, "speed jump", r.maxSpeedJump, "rest", r.restWeight, "frames", r.atJump, r.atTurn);
await b.close();
