// Pictures of size/body choices at one fixed camera.  node fit-views.mjs <out dir> "h:build:size,..." [views]   h = "-" for the approved mannequin
import { browser, fresh } from "./hand-lib.mjs"; import fs from "node:fs";
const [out, list, views = "front,side,back", dist = "5.1", ty = "0.98"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await browser(), p = await fresh(b, "", [620, 900]); await p.waitForTimeout(300);
for (const it of list.split(",")) {
  const [h, build, size] = it.split(":");
  const r = await p.evaluate(async ([h, build, size]) => { const { L, at, a } = window.H, t = performance.now(); await L.setFit({ h: h === "-" ? null : +h, build, size }); const ms = performance.now() - t; at(0.5); window.H.run(30); const B = a.character.bones, y = (n) => B[n].matrixWorld.elements[13]; return { bind: [a.character.body, a.garment.meshes.Jeans, a.garment.hoodie].map((m) => m.bindMatrix.elements.map((v) => +v.toFixed(3)).join()).join(' | ').slice(0, 260), lift: a.fit?.lift, ms: Math.round(ms), head: y("Head").toFixed(3), toe: [y("LeftToe_End"), y("RightToe_End")].map((v) => v.toFixed(3)) }; }, [h, build, size]);
  console.log(it, JSON.stringify(r));
  for (const v of views.split(",")) { const yaw = { front: 0, side: Math.PI / 2, back: Math.PI, q: 0.6, side2: -Math.PI / 2 }[v];
    await p.evaluate(([yaw, d, ty]) => { const { L, a } = window.H, o = a.orbit; o.limits.distMax = 9; o.yaw = o.goal.yaw = yaw; o.pitch = o.goal.pitch = 0; o.dist = o.goal.dist = d; o.target.set(0, ty, 0); o.goalTarget.set(0, ty, 0); window.H.run(1); L.render(); L.render(); }, [yaw, +dist, +ty]);
    if (!fs.existsSync(`${out}/ruler_${v}.json`)) fs.writeFileSync(`${out}/ruler_${v}.json`, JSON.stringify(await p.evaluate(() => { const { a, T } = window.H, c = a.camera, r = a.renderer.domElement.getBoundingClientRect(); c.updateMatrixWorld(); return Array.from({ length: 22 }, (_, k) => { const q = new T.Vector3(0, k / 10, 0).project(c); return { cm: k * 10, x: (q.x + 1) / 2 * r.width, y: (1 - q.y) / 2 * r.height }; }); })));
    await p.screenshot({ path: `${out}/${it.replace(/:/g, "_")}_${v}.png`, clip: await p.evaluate(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) }); }
}
await b.close();
