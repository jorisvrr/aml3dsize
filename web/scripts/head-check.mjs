// Head and neck on different bodies, through the idle clip:  node --env-file=<.env> head-check.mjs <outdir> [query] [bodies h:build,...] [idle times] [views]
// One image per body: rows = idle times, columns = views; head, neck and collar in frame, camera follows the head.
import fs from "node:fs"; import { browser, fresh } from "./hand-lib.mjs";
const [out, query = "", bodies = "160:slim,160:average,160:broad,200:slim,200:average,200:broad", times = "0,0.25,0.5,0.75", views = "front,q,side"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await browser();
for (const bd of bodies.split(",")) {
  const p = await fresh(b, query, [800, 800]); const [h, build] = bd.split(":");
  if (h !== "demo") await p.evaluate(async ([h, build]) => { await window.live.setFit({ h: +h, build, size: "M" }); }, [h, build]);
  const r = await p.evaluate(([times, views]) => { const { a, T, L, B, run, sk } = window.H; const act = a.character.action, dur = act.getClip().duration; const o = [];
    for (const t of times.split(",").map(Number)) { act.paused = false; act.timeScale = .001; act.time = t * dur; run(40); L.setPR(1); sk.skeleton.update();
      const hb = new T.Vector3().setFromMatrixPosition(B.Head.matrixWorld), nk = new T.Vector3().setFromMatrixPosition(B.Neck.matrixWorld), c0 = hb.clone().lerp(nk, .5), fov = 14, H = .42, dist = H / 2 / Math.tan(fov * Math.PI / 360), row = [];
      const d = new T.Vector3(0, 0, 1).applyQuaternion(B.Head.getWorldQuaternion(new T.Quaternion())), off = Math.atan2(d.x, d.z);
      for (const n of views.split(",")) { const yaw = { front: 0, q: -35 * Math.PI / 180, side: Math.PI / 2, back: Math.PI }[n] + 0 * off, w = 600; L.renderer.setSize(w, w, false); const cam = new T.PerspectiveCamera(fov, 1, .1, 40); cam.position.set(c0.x + Math.sin(yaw) * dist, c0.y + .02, c0.z + Math.cos(yaw) * dist); cam.lookAt(c0.x, c0.y + .02, c0.z); const ax = new T.Vector3(0, 1, 0); a.studio.key.position.copy(L.keyBase).applyAxisAngle(ax, yaw); a.studio.rim.position.copy(L.rimBase).applyAxisAngle(ax, yaw); a.studio.sync?.(yaw); L.scene.environmentRotation.y = L.envBase - yaw; L.renderer.render(L.scene, cam); L.renderer.render(L.scene, cam); const cv = document.createElement("canvas"); cv.width = w; cv.height = w; const g = cv.getContext("2d"); g.fillStyle = "#f8f8f8"; g.fillRect(0, 0, w, w); g.drawImage(L.canvas, 0, 0); row.push(cv.toDataURL("image/jpeg", .9)); }
      o.push(row); }
    return o; }, [times, views]);
  r.forEach((row, i) => row.forEach((u, j) => fs.writeFileSync(`${out}/${bd.replace(":", "_")}_t${i}_${j}.jpg`, Buffer.from(u.split(",")[1], "base64"))));
  console.log(bd, "ok"); await p.close();
}
await b.close();
