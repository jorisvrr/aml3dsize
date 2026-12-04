// Matching close-ups of the problem poses: real wrist drags over the idle at 1 % speed (a paused clip would let the IK accumulate), beauty + plain grey (no maps).
//   node --env-file=../.env scripts/problem-poses.mjs <outdir> [outfit.glb]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, alt] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); const wait = (m) => new Promise((r) => setTimeout(r, m));
if (alt) await p.route("**/outfit.glb*", (r) => r.fulfill({ path: alt, contentType: "model/gltf-binary" }));
await p.goto("http://127.0.0.1:4173/?debug&noadapt"); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await wait(1500);
await p.evaluate(() => { const a = window.app.character.action; a.time = 3; a.timeScale = 0.01; window._m = new Map(); window.app.scene.traverse((o) => o.isMesh && window._m.set(o, o.material)); window.app.orbit.limits.distMin = .2; });
const cam = async (yaw, dist = 2.6, t = [0, 1.2, 0], pitch = .03) => { await p.evaluate(([y, d, t, pi]) => { const o = window.app.orbit; Object.assign(o.goal, { yaw: y, pitch: pi, dist: d }); o.yaw = y; o.dist = d; o.pitch = pi; o.vel.yaw = o.vel.pitch = 0; o.goalTarget.set(...t); o.target.set(...t); }, [yaw, dist, t, pitch]); await wait(350); };
const hand = (s) => p.evaluate((s) => { const a = window.app, f = new a.THREE.Vector3().setFromMatrixPosition(a.ik.arms[s].lo.matrixWorld), v = new a.THREE.Vector3().setFromMatrixPosition(a.ik.arms[s].hand.matrixWorld).lerp(f, .12).project(a.camera), r = window.live.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, s);
const plain = (on) => p.evaluate((on) => { const T = window.app.THREE; window.app.scene.traverse((o) => { if (!o.isMesh) return; const m = window._m.get(o); if (!on) { o.material = m; return; } if (/Hood/i.test(o.name)) { o.material = new T.MeshStandardMaterial({ color: "#777", roughness: 1 }); } }); }, on);
const shot = async (n) => (await p.$("#stage")).screenshot({ path: `${out}/${n}.png` });
const CL = { full: [2.6, [0, 1.2, 0]], armpitL: [.85, [.17, 1.34, .02]], armpitR: [.85, [-.17, 1.34, .02]], ribL: [.8, [.18, 1.08, .02]], ribR: [.8, [-.18, 1.08, .02]] };
const D = [["L_forward", "L", 1.35, -260, -320, 1.0], ["R_forward", "R", -1.35, 260, -320, -1.0], ["L_out", "L", 0, 220, -300, 0], ["R_out", "R", 0, -220, -300, 0], ["L_across", "L", 0, -60, -200, 0], ["R_across", "R", 0, 60, -200, 0], ["L_back", "L", 3.1416, -150, -200, 3.1416]];
for (const [n, s, yaw, dx, dy, ey] of D) {
  await p.evaluate(() => { window.app.character.action.time = 3; }); await cam(yaw); const h = await hand(s); await p.mouse.move(...h); await p.mouse.down(); for (let i = 1; i <= 30; i++) { await p.mouse.move(h[0] + dx * i / 30, h[1] + dy * i / 30); await wait(18); if (i === 15 && /out|forward/.test(n)) { await wait(250); await shot(n + "_half"); } } await wait(900);
  const R = s === "L" ? "L" : "R"; for (const [k, y] of [["full", ey], ["armpit" + R, ey], ["rib" + R, ey]]) { await cam(y, ...CL[k]); await shot(`${n}_${k}`); }
  await cam(ey, ...CL["armpit" + R]); await plain(true); await wait(200); await shot(`${n}_plain`); await plain(false); await p.mouse.up(); await wait(1700);
}
for (const [x, y, z, n] of [[.2, .42, .22, "both_up"], [.1, .3, .4, "both_reach"], [.3, .25, 0, "both_wide"]]) {
  await p.evaluate(() => { window.app.character.action.time = 3; }); await p.evaluate(([x, y, z]) => { const a = window.app, T = a.THREE; window._g = ["L", "R"].map((s) => { const h = new T.Vector3().setFromMatrixPosition(a.ik.arms[s].hand.matrixWorld), g = a.ik.grab({ side: s, point: h.clone() }); g.moveTo(h.add(new T.Vector3(s === "L" ? x : -x, y, z))); return g; }); }, [x, y, z]); await wait(1700);
  for (const [k, yaw] of [["full", 0], ["armpitL", 0], ["armpitR", 0], ["ribL", 0.5], ["ribR", -0.5]]) { await cam(yaw, ...CL[k]); await shot(`${n}_${k}`); } await cam(0, ...CL.armpitL); await plain(true); await wait(200); await shot(`${n}_plain`); await plain(false);
  await p.evaluate(() => window._g.forEach((g) => g.release())); await wait(2000);
}
await cam(0); await shot("rest_front"); await cam(1.57); await shot("rest_side"); await cam(3.1416); await shot("rest_back"); await cam(0.2, .5, [0, 1.06, .12]); await shot("rest_hem");
await cam(0.9, .5, [.16, .95, .04]); await shot("jeans_edge_L"); await cam(0, .6, [.15, .92, 0]); await shot("jeans_outline_L"); await cam(0, .6, [-.15, .92, 0]); await shot("jeans_outline_R");
console.log("errors", errs.length, errs[0] || ""); await b.close();
