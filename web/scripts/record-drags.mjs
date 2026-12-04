// Real wrist drags in the website; saves the skeleton (bone world matrices) at intermediate points and endpoints.
//   node --env-file=../.env scripts/record-drags.mjs <outdir> [outfit.glb]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, alt] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })).newPage(); const wait = (m) => new Promise((r) => setTimeout(r, m));
if (alt) await p.route("**/outfit.glb*", (r) => r.fulfill({ path: alt, contentType: "model/gltf-binary" }));
await p.goto("http://127.0.0.1:4173/?debug&noadapt"); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await wait(1500);
const cam = async (yaw) => { await p.evaluate((y) => { const o = window.app.orbit; Object.assign(o.goal, { yaw: y, pitch: .03, dist: 2.6 }); o.yaw = y; o.goalTarget.set(0, 1.2, 0); }, yaw); await wait(700); };
const hand = (s) => p.evaluate((s) => { const a = window.app, f = new a.THREE.Vector3().setFromMatrixPosition(a.ik.arms[s].lo.matrixWorld), v = new a.THREE.Vector3().setFromMatrixPosition(a.ik.arms[s].hand.matrixWorld).lerp(f, .12).project(a.camera), r = window.live.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, s);
const snap = (n, extra) => p.evaluate(([n, x]) => { const a = window.app, o = {}; for (const [k, v] of Object.entries(a.character.bones)) o[k] = v.matrixWorld.toArray().map((q) => +q.toFixed(6)); return { name: n, ...x, clip: +a.character.action.time.toFixed(3), w: [a.ik.arms.L.weight, a.ik.arms.R.weight].map((q) => +q.toFixed(2)), target: ["L", "R"].map((s) => { const t = new a.THREE.Vector3().setFromMatrixPosition(a.ik.arms[s].hand.matrixWorld).sub(new a.THREE.Vector3().setFromMatrixPosition(a.ik.arms[s].up.matrixWorld)); return t.toArray().map((q) => +q.toFixed(3)); }), bones: o }; }, [n, extra]);
const P = []; let miss = [];
async function drag(s, yaw, dx, dy, tag, hold = false) {
  await cam(yaw); const h = await hand(s); await p.mouse.move(...h); await p.mouse.down();
  const hit = await p.evaluate(() => window.app.input.mode + ":" + window.app.input.stats.lastHit?.region); const n = `${tag}_${s}_yaw${yaw}_${dx}_${dy}`;
  if (!hit.startsWith("arm") || !hit.endsWith(s)) { miss.push(n + " " + hit); await p.mouse.up(); await wait(400); return; }
  for (let i = 1; i <= 30; i++) { await p.mouse.move(h[0] + dx * i / 30, h[1] + dy * i / 30); await wait(22); if (i % 10 === 0) P.push(await snap(n + "_" + i / 10, { side: s, yaw, dx, dy })); }
  await wait(700); P.push(await snap(n + "_end", { side: s, yaw, dx, dy })); await p.mouse.up(); if (!hold) { await wait(350); P.push(await snap(n + "_back", { side: s, yaw, dx, dy })); await wait(1300); }
}
P.push(await snap("idle", {}));
for (const s of ["L", "R"]) { const q = s === "L" ? 1 : -1;
  for (const [dx, dy] of [[40, -260], [150, -120], [20, -420], [220, -300], [-60, -200]]) await drag(s, 0, q * dx, dy, "front");
  for (const [dx, dy] of [[-220, -160], [-260, -320], [-120, -420], [80, -60]]) await drag(s, q * 1.35, q * dx, dy, "side");
  for (const [dx, dy] of [[-200, -200], [-60, -380]]) await drag(s, q * 0.7, q * dx, dy, "three4");
  for (const [dx, dy] of [[-150, -200], [-60, -380]]) await drag(s, 3.1416, q * dx, dy, "back"); }
for (const [a, c] of [[[220, -300], [-220, -300]], [[40, -260], [-40, -260]]]) { await drag("L", 0, a[0], a[1], "overlap", true); await drag("R", 0, c[0], c[1], "overlap"); }
for (const [x, y, z, t] of [[.2, .42, .22, "up"], [.1, .3, .4, "reach"], [.3, .25, 0, "wide"], [0, .5, .3, "high"]]) {
  await p.evaluate(([x, y, z]) => { const a = window.app, T = a.THREE; window._g = ["L", "R"].map((s) => { const h = new T.Vector3().setFromMatrixPosition(a.ik.arms[s].hand.matrixWorld), g = a.ik.grab({ side: s, point: h.clone() }); g.moveTo(h.add(new T.Vector3(s === "L" ? x : -x, y, z))); return g; }); }, [x, y, z]);
  for (const k of [120, 250, 1500]) { await wait(k); P.push(await snap(`both_${t}_${k}`, {})); } await p.evaluate(() => window._g.forEach((g) => g.release())); await wait(2200); }
P.push(await snap("return_to_idle", {}));
fs.writeFileSync(`${out}/poses.json`, JSON.stringify(P)); console.log("poses", P.length, "missed grabs", miss.length, miss.slice(0, 6));
await b.close();
