// Idle loop + arm raise from front / side / back, desktop and phone; print, holes and sharpness.
//   node --env-file=../.env scripts/motion-check.mjs <outdir>
import fs from "node:fs";
import { chromium } from "playwright-core";
const PW = process.env.DEMO_PASSWORD, out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), res = {};
async function open(o, q, cap) {
  const c = await b.newContext(o), p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e))); p.on("console", (m) => m.type() === "error" && !/401/.test(m.text()) && p.errs.push(m.text()));
  if (cap) await p.addInitScript(() => { const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => r(() => r(f)); });
  let bytes = 0; p.on("requestfinished", async (r) => { try { const z = await r.sizes(); bytes += z.responseBodySize; } catch {} }); p.bytes = () => bytes;
  await p.goto("http://127.0.0.1:4173/" + q); await p.fill("#pw", PW); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]);
  await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await wait(1500); return p;
}
const cam = (p, v) => p.evaluate((v) => { const o = window.app.orbit; o.limits.distMin = 0.2; Object.assign(o.goal, { yaw: v[0], pitch: v[1], dist: v[2] }); o.yaw = v[0]; o.pitch = v[1]; o.dist = v[2]; o.vel.yaw = o.vel.pitch = 0; o.goalTarget.set(v[3], v[4], v[5]); o.target.set(v[3], v[4], v[5]); }, v);
const V = { front: [0, .03, 2.6, 0, 1.25, 0], side: [1.571, .03, 2.6, 0, 1.25, 0], back: [3.1416, .03, 2.6, 0, 1.25, 0] };
const C = { hem: [.05, .02, .5, 0, 1.06, .12], jL: [.95, .02, .5, .1, .98, .05], jR: [-.95, .02, .5, -.1, .98, .05] };
const shot = async (p, n) => (await p.$("#stage")).screenshot({ path: `${out}/${n}.png` });
const raise = (p, on) => p.evaluate((on) => { const a = window.app, T = a.THREE; for (const s of ["L", "R"]) { const m = a.ik.arms[s]; if (on) { const h = new T.Vector3().setFromMatrixPosition(m.hand.matrixWorld); m.target.copy(h).add(new T.Vector3(s === "L" ? .2 : -.2, .42, .22)); m.goal = 1; } else m.goal = 0; } }, on);
for (const [tag, o, q] of [["desktop", { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 }, "?debug"], ["phone", { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, "?debug"]]) {
  const p = await open(o, q); await shot(p, `${tag}_default`); const r = res[tag] = { transferMB: +(p.bytes() / 1e6).toFixed(1) };
  r.buffer = await p.evaluate(() => { const c = window.live.canvas, s = c.getBoundingClientRect(); return { css: [s.width, s.height], buffer: [c.width, c.height], perScreenPixel: +(c.width / (s.width * devicePixelRatio)).toFixed(2) }; });
  await p.evaluate(() => { const r = window.live; r.locked = true; });
  for (const t of [0.5, 3, 5.5, 8]) {
    await p.evaluate((t) => { const a = window.app.character.action; a.timeScale = 0.01; a.time = t; }, t); await wait(350);
    for (const [n, v] of Object.entries({ ...V, ...(tag === "desktop" ? C : { hem: C.hem }) })) { await cam(p, v); await wait(260); await shot(p, `${tag}_idle${t}_${n}`); }
  }
  await p.evaluate(() => { window.app.character.action.timeScale = 1; }); await raise(p, true); await wait(1600);
  for (const [n, v] of Object.entries({ ...V, ...C })) { await cam(p, v); await wait(300); await shot(p, `${tag}_raise_${n}`); }
  r.ik = await p.evaluate(() => [window.app.ik.arms.L.weight, window.app.ik.arms.R.weight].map((x) => +x.toFixed(2))); r.cloth = await p.evaluate(() => +(window.app.garment.cloth.stats.maxOffset * 1000).toFixed(1));
  await raise(p, false); await wait(2500); r.after = await p.evaluate(() => ({ ik: +window.app.ik.arms.L.weight.toFixed(3), clothMm: +(window.app.garment.cloth.stats.maxOffset * 1000).toFixed(1), fps: +window.app.fps.toFixed(0) })); r.errors = p.errs; await p.context().close();
}
{ const p = await open({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, "?debug", true); await wait(9000);
  res.lowPower30fps = await p.evaluate(() => ({ fps: +window.app.fps.toFixed(0), ratio: window.live.renderer.getPixelRatio() })); await p.context().close(); }
{ const p = await open({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 }, "?debug&noadapt"); await p.evaluate(() => { const a = window.app.character.action; a.time = 3.3; }); await p.evaluate(() => { window.live.locked = true; window.live.setPR(4); }); await wait(900); const u = await p.evaluate(() => { window.live.render(); return window.live.canvas.toDataURL("image/png"); }); fs.writeFileSync(`${out}/hero_head_to_thigh.png`, Buffer.from(u.split(",")[1], "base64")); res.hero = await p.evaluate(() => [window.live.canvas.width, window.live.canvas.height]); await p.context().close(); }
await b.close(); fs.writeFileSync(`${out}/results.json`, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res));
