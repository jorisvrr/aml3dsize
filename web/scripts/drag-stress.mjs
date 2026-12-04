// Interaction stress test with REAL mouse input (Chrome): fabric and arm drags, abrupt direction changes, across/behind the body,
// release outside the viewer, settings changed after a drag. Screenshot mid-drag (held) and 1.5 s after release; one video per body.
//   PORT=4173 node --env-file=../../.env drag-stress.mjs <out> "h:build:size,..." [gestures]     h "-" = approved demo model
import { chromium } from "playwright-core"; import fs from "node:fs"; import { execFileSync } from "node:child_process";
const [out, list, only = ""] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); const U = `http://127.0.0.1:${process.env.PORT || 4173}/`, wait = (m) => new Promise((r) => setTimeout(r, m));
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }); const R = [];
for (const it of list.split(",")) {
  const [h, bl, z] = it.split(":"), tag = it.replace(/:/g, "_"), c = await b.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.on("pageerror", (e) => console.log("ERR", String(e)));
  await p.goto(U + "?debug"); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await wait(800);
  await p.evaluate(async ([h, bl, z]) => { await live.setFit({ h: h === "-" ? null : +h, build: bl, size: z }); }, [h, bl, z]); await wait(1200);
  // video: Chrome's screencast frames with their own timestamps, joined by ffmpeg
  const vd = `${out}/frames_${tag}`; fs.rmSync(vd, { recursive: true, force: true }); fs.mkdirSync(vd); const cdp = await c.newCDPSession(p), F = []; cdp.on("Page.screencastFrame", (f) => { F.push(f.metadata.timestamp); fs.writeFileSync(`${vd}/${String(F.length).padStart(5, "0")}.jpg`, Buffer.from(f.data, "base64")); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); }); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80, maxWidth: 1280, maxHeight: 860, everyNthFrame: 1 });
  const label = (t) => p.evaluate((t) => { let d = document.getElementById("_lab"); if (!d) { d = document.createElement("div"); d.id = "_lab"; d.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:99;font:600 15px system-ui;background:#fffd;padding:4px 8px;pointer-events:none"; document.body.appendChild(d); } d.textContent = t; }, t);
  const box = await p.evaluate(() => { const r = live.canvas.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  const scr = (wpt) => p.evaluate((w) => { const a = app, v = new a.THREE.Vector3(...w).project(a.camera), r = live.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, wpt);
  const pt = (what) => p.evaluate((what) => { const a = app, T = a.THREE, B = a.character.bones, P = (n) => new T.Vector3().setFromMatrixPosition(B[n].matrixWorld), lat = P("LeftArm").sub(P("RightArm")).normalize(), fwd = new T.Vector3().crossVectors(lat, new T.Vector3(0, 1, 0)).normalize(), cam = a.camera.position.clone().sub(P("Spine2")).normalize(), face = Math.sign(cam.dot(fwd)) || 1;
    const q = { chest: P("Spine2").addScaledVector(fwd, 0.13 * face).add(new T.Vector3(0, 0.02, 0)), belly: P("Spine").addScaledVector(fwd, 0.15 * face), shoulderL: P("LeftArm").addScaledVector(fwd, 0.05 * face).add(new T.Vector3(0, 0.06, 0)).addScaledVector(lat, -0.02), hem: P("Hips").addScaledVector(fwd, 0.14 * face).add(new T.Vector3(0, 0.02, 0)), handL: P("LeftHand").lerp(P("LeftForeArm"), 0.12), handR: P("RightHand").lerp(P("RightForeArm"), 0.12), sleeveL: P("LeftForeArm").lerp(P("LeftArm"), 0.3).addScaledVector(fwd, 0.04 * face) }[what]; return q.toArray(); }, what);
  const cam = (yaw) => p.evaluate((y) => { const o = app.orbit; o.yaw = o.goal.yaw = y; o.vel.yaw = 0; }, yaw);
  // a path in screen pixels relative to the start; "out" ends outside the viewer
  const G = {
    chest_down: ["chest", 0, [[0, 260]]], chest_up: ["chest", 0, [[0, -220]]], chest_side: ["chest", 0, [[-260, 0]]], chest_zigzag: ["chest", 0, [[200, 120], [-200, 160], [220, -140], [-60, 260], [0, -200]]],
    shoulder_out: ["shoulderL", 0, [[260, -120]]], belly_down: ["belly", 0, [[40, 300]]], hem_down_out: ["hem", 0, [[0, 2000]]],
    back_down: ["chest", Math.PI, [[0, 260]]], back_up: ["chest", Math.PI, [[30, -240]]], back_zigzag: ["chest", Math.PI, [[-220, 160], [220, -120], [-100, 260]]],
    side_shoulder: ["shoulderL", Math.PI / 2, [[-220, 60]]],
    repeat_fast: ["chest", 0, [[160, 90], [-260, -40], [200, 200], [-120, -260], [240, 30], [-200, 120]], 0],
    change_mid: ["belly", 0, [[120, 160]], "change"],
    arm_change_mid: ["handL", 0, [[-80, -260]], "change"],
    arm_up: ["handL", 0, [[60, -420]]], arm_across: ["handL", 0, [[-520, -120]]], arm_behind: ["handL", Math.PI / 2, [[-380, -60]]], arm_zigzag: ["handL", 0, [[-300, -300], [300, -100], [-350, 150], [200, -350]]], arm_out_release: ["handR", 0, [[-2000, -300]]], sleeve_pull: ["sleeveL", 0, [[220, -200]]],
  };
  for (const [g, [what, yaw, path, extra]] of Object.entries(G)) {
    if (only && !only.split(",").includes(g)) continue;
    await label(`${h === "-" ? "demo model (188 cm)" : h + " cm"}, ${h === "-" ? "" : bl + ", "}size ${z} - ${g.replace(/_/g, " ")}`); await cam(yaw); await wait(700); const s = await scr(await pt(what)); await p.mouse.move(s[0], s[1]); await p.mouse.down(); const mode = await p.evaluate(() => app.input.mode);
    let x = s[0], y = s[1]; for (const [dx, dy] of path) { const n = Math.max(6, Math.round(Math.hypot(dx, dy) / (extra === 0 ? 60 : 25))); for (let i = 1; i <= n; i++) await p.mouse.move(x + dx * i / n, y + dy * i / n); x += dx; y += dy; await wait(extra === 0 ? 0 : 60); }
    if (extra === "change") { await wait(300); const other = h === "-" ? [180, "average", "S"] : [h === "200" ? 170 : 200, bl === "broad" ? "slim" : "broad", z === "XS" ? "XL" : "XS"]; await p.evaluate(async (f) => { await live.setFit({ h: f[0], build: f[1], size: f[2] }); }, other); for (let i = 1; i <= 8; i++) await p.mouse.move(x + 15 * i, y - 10 * i); await wait(300); }
    await wait(500); await p.screenshot({ path: `${out}/${tag}_${g}_held.png` }); const held = await p.evaluate(() => ({ off: +(app.garment.cloth.stats.maxOffset || 0).toFixed(3), arm: [app.ik.arms.L.weight, app.ik.arms.R.weight].map((v) => +v.toFixed(2)) }));
    await p.mouse.up(); await wait(1500); await p.screenshot({ path: `${out}/${tag}_${g}_after.png` }); const after = await p.evaluate(() => ({ off: +(app.garment.cloth.stats.maxOffset || 0).toFixed(4), grabs: app.garment.cloth.grabs.length, arm: [app.ik.arms.L.weight, app.ik.arms.R.weight].map((v) => +v.toFixed(3)), mode: app.input.mode }));
    if (extra === "change") { after.changed = await p.evaluate(() => [app.input.mode, app.garment.cloth.grabs.length, app.ik.arms.L.goal, app.ik.arms.R.goal]); await p.evaluate(async ([h, bl, z]) => { await live.setFit({ h: h === "-" ? null : +h, build: bl, size: z }); }, [h, bl, z]); await wait(800); }
    R.push({ body: it, g, mode, held, after }); console.log(it, g, mode, JSON.stringify(held), JSON.stringify(after));
  }
  await cam(0.06); await wait(300); await cdp.send("Page.stopScreencast"); await wait(300);
  const list = F.map((t, i) => `file '${vd}/${String(i + 1).padStart(5, "0")}.jpg'\nduration ${Math.max(0.005, (F[i + 1] ?? t + 0.04) - t).toFixed(4)}`).join("\n"); fs.writeFileSync(`${vd}/list.txt`, list);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${vd}/list.txt`, "-vf", "fps=30,scale=1280:-2,format=yuv420p", "-c:v", "libx264", "-crf", "26", `${out}/${tag}.mp4`]); fs.rmSync(vd, { recursive: true, force: true });
  await c.close();
}
fs.writeFileSync(`${out}/result.json`, JSON.stringify(R, null, 1)); await b.close();
