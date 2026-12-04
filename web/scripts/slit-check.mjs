// Dark slits at a wrist: what makes them? The same close-ups with one light or shade source switched off at a time, plus a normals
// render (pure geometry, no light) and a view of the cloth's inside layer in red (shows real openings through the outer layer).
//   node --env-file=../.env slit-check.mjs <outdir> [query] [side Left|Right] [js before render]
import fs from "node:fs"; import { browser, fresh } from "./hand-lib.mjs";
const [out, query = "garment=ls", side = "Left", js = ""] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await browser(), p = await fresh(b, query, [600, 600]);
const r = await p.evaluate(async ([side, js]) => { const { a, T, L, B, run } = window.H; const act = a.character.action; act.paused = false; act.timeScale = .001; act.time = 0; run(90); if (js) await eval(`(async () => { ${js} })()`); L.setPR(1);
  const o = {}, P = (n) => new T.Vector3().setFromMatrixPosition(B[n].matrixWorld), g = a.garment.hoodie, mats = new Map();
  const h = P(side + "Hand"), f = P(side + "ForeArm"), c = h.clone().lerp(f, .32), sg = side === "Left" ? 1 : -1;
  const views = { out: [sg * Math.PI / 2, 0], front: [0, 0], back: [Math.PI, 0], q45: [sg * Math.PI / 4, 0], below: [sg * Math.PI / 2, -.6], above: [sg * Math.PI / 2, .5] };
  const shot = (name, yaw, pitch) => { const w = 600, fov = 18, H = .2, dist = H / 2 / Math.tan(fov * Math.PI / 360); L.renderer.setSize(w, w, false); const cam = new T.PerspectiveCamera(fov, 1, .05, 40); cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * dist, c.y + Math.sin(pitch) * dist, c.z + Math.cos(yaw) * Math.cos(pitch) * dist); cam.lookAt(c); const ax = new T.Vector3(0, 1, 0); a.studio.key.position.copy(L.keyBase).applyAxisAngle(ax, yaw); a.studio.rim.position.copy(L.rimBase).applyAxisAngle(ax, yaw); a.studio.sync?.(yaw); L.scene.environmentRotation.y = L.envBase - yaw; L.renderer.render(L.scene, cam); L.renderer.render(L.scene, cam); const cv = document.createElement("canvas"); cv.width = w; cv.height = w; const x = cv.getContext("2d"); x.fillStyle = "#f8f8f8"; x.fillRect(0, 0, w, w); x.drawImage(L.canvas, 0, 0); o[name] = cv.toDataURL("image/jpeg", .92); };
  const col = g.geometry.attributes.color, ao0 = col.array.slice();
  const set = (cfg) => {
    L.renderer.shadowMap.enabled = !cfg.noShadow; L.scene.traverse((m) => { if (m.material) [].concat(m.material).forEach((q) => (q.needsUpdate = true)); });
    if (a.contact) a.contact.enabled = !cfg.noContact;
    for (let i = 0; i < col.count; i++) col.array[i * 4 + 2] = cfg.noAO ? 255 : ao0[i * 4 + 2]; col.needsUpdate = true;
    if (cfg.normals) { if (!mats.has(g)) mats.set(g, g.material); g.material = new T.MeshNormalMaterial({ side: T.DoubleSide }); }
    else if (cfg.inside) { if (!mats.has(g)) mats.set(g, g.material); g.material = new T.MeshBasicMaterial({ color: 0xbbbbbb, side: T.FrontSide }); g.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n if (!gl_FrontFacing) gl_FragColor = vec4(1.,0.,0.,1.);"); }; g.material.side = T.DoubleSide; }
    else if (mats.has(g)) g.material = mats.get(g);
  };
  const cfgs = { all: {}, noShadow: { noShadow: true }, noAO: { noAO: true }, noContact: { noContact: true }, none: { noShadow: true, noAO: true, noContact: true }, normals: { normals: true }, inside: { inside: true } };
  for (const [k, cfg] of Object.entries(cfgs)) { set(cfg); for (const [v, [yaw, pitch]] of Object.entries(views)) if (k === "all" || k === "normals" || k === "inside" || ["out", "front", "back"].includes(v)) shot(`${k}_${v}`, yaw, pitch); }
  set({}); return o; }, [side, js]);
for (const [k, u] of Object.entries(r)) fs.writeFileSync(`${out}/${k}.jpg`, Buffer.from(u.split(",")[1], "base64")); await b.close(); console.log("ok", Object.keys(r).length);
