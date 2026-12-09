// Live AML demo: end-to-end checks in the installed Chrome, through the real password gate.
//   node scripts/verify-live.mjs            (server: node --env-file=.env server/serve.mjs on :4173)
// Writes renders/browser/live/*.png, live_demo.webm and results.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
// gate password from the environment (run with: node --env-file=../.env scripts/...)
const PW = process.env.DEMO_PASSWORD || "";
if (!PW) throw new Error("DEMO_PASSWORD not set (node --env-file=../.env ...)");

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, "..", "..", "renders", "browser", "live");
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || "http://127.0.0.1:4173";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const results = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(ctxOpts, tag) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  const net = { bytes: 0, requests: 0, byType: {} };
  page.on("requestfinished", async (rq) => {
    try {
      const z = await rq.sizes();
      const b = z.responseBodySize + z.responseHeadersSize;
      net.bytes += b; net.requests++;
      const ext = (new URL(rq.url()).pathname.split(".").pop() || "html").slice(0, 5);
      net.byType[ext] = (net.byType[ext] || 0) + b;
    } catch {}
  });
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + "/black-hoodie?debug");
  await page.fill("#pw", PW);
  const t0 = Date.now();
  await Promise.all([page.waitForNavigation(), page.keyboard.press("Enter")]);
  await page.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
  const loadMs = Date.now() - t0;
  await sleep(1500);
  return { ctx, page, errors, loadMs, tag, net };
}

// screen position of a world point / bone / cloth particle
const proj = (page, what) => page.evaluate((w) => {
  const app = window.app, cam = app.camera, cv = window.live.canvas, r = cv.getBoundingClientRect();
  let v;
  if (w.bone) { v = app.character.bones[w.bone].getWorldPosition(new cam.position.constructor()); }
  else if (w.region) {
    const c = app.garment.cloth, cand = [];
    for (let i = 0; i < c.n; i++) if (c.region[i] === w.region) cand.push(i);
    const camPos = cam.position;
    // particle facing the camera: nearest to the camera among the region, at the requested height band
    let best = null, bd = 1e9;
    for (const i of cand) {
      const y = c.x[i * 3 + 1];
      if (w.ymin !== undefined && (y < w.ymin || y > w.ymax)) continue;
      const d = Math.hypot(c.x[i * 3] - camPos.x, y - camPos.y, c.x[i * 3 + 2] - camPos.z);
      if (d < bd) { bd = d; best = i; }
    }
    v = new cam.position.constructor(c.x[best * 3], c.x[best * 3 + 1], c.x[best * 3 + 2]);
  }
  const p = v.clone().project(cam);
  return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
}, what);

const stats = (page) => page.evaluate(() => {
  const a = window.app, f = a.frameMs.slice(-90);
  const avg = f.reduce((s, v) => s + v, 0) / f.length;
  return { fps: +(1000 / avg).toFixed(1), p95ms: +[...f].sort((x, y) => x - y)[Math.floor(f.length * 0.95)].toFixed(1),
           clothMaxOffsetMm: +(a.garment.cloth ? a.garment.cloth.stats.maxOffset * 1000 : 0).toFixed(1),
           clothSimMs: +(a.garment.cloth ? a.garment.cloth.stats.simMs : 0).toFixed(2),
           ikL: +a.ik.arms.L.weight.toFixed(2), ikR: +a.ik.arms.R.weight.toFixed(2), mode: a.input.mode,
           clipTime: +a.character.action.time.toFixed(2) };
});

async function drag(page, from, to, steps = 24, holdMs = 400) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps);
    await sleep(16);
  }
  await sleep(holdMs);
}

async function desktop() {
  const s = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, "desktop");
  const { page } = s;
  const r = { loadMs: s.loadMs };
  r.transferMB = +(s.net.bytes / 1e6).toFixed(1);
  r.transferByType = Object.fromEntries(Object.entries(s.net.byType).map(([k, v]) => [k, +(v / 1e6).toFixed(2)]));
  // screen recording (CDP screencast -> ffmpeg), as the other site tests do
  const vdir = path.join(OUT, "video_tmp");
  fs.rmSync(vdir, { recursive: true, force: true });
  fs.mkdirSync(vdir, { recursive: true });
  const cdpv = await s.ctx.newCDPSession(page);
  const frames = [];
  cdpv.on("Page.screencastFrame", async (f) => {
    const file = path.join(vdir, `f${String(frames.length).padStart(5, "0")}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, t: f.metadata.timestamp });
    await cdpv.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdpv.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 1440, maxHeight: 900, everyNthFrame: 1 });
  await page.screenshot({ path: path.join(OUT, "desktop_01_loaded.png") });
  await sleep(3000);
  r.idle = await stats(page);
  // arm
  const hand = await proj(page, { bone: "LeftHand" });
  await drag(page, hand, { x: hand.x + 70, y: hand.y - 190 }, 30, 600);
  r.armDuring = await stats(page);
  await page.screenshot({ path: path.join(OUT, "desktop_02_arm.png") });
  await page.mouse.up();
  await sleep(1600);
  r.armAfter = await stats(page);
  // fabric: chest
  const chest = await proj(page, { region: "torso", ymin: 1.25, ymax: 1.4 });
  await drag(page, chest, { x: chest.x + 60, y: chest.y + 30 }, 20, 500);
  r.chestDuring = await stats(page);
  await page.screenshot({ path: path.join(OUT, "desktop_03_pull_chest.png") });
  await page.mouse.up();
  await sleep(2500);
  r.chestAfter = await stats(page);
  // orbit to the back by dragging the empty background
  await drag(page, { x: 180, y: 450 }, { x: 180 + 520, y: 450 }, 40, 100);
  await page.mouse.up();
  await sleep(1800);
  await page.screenshot({ path: path.join(OUT, "desktop_04_back.png") });
  // pull the back (print) and the hood
  const back = await proj(page, { region: "torso", ymin: 1.2, ymax: 1.35 });
  await drag(page, back, { x: back.x - 50, y: back.y + 40 }, 20, 500);
  r.backDuring = await stats(page);
  await page.screenshot({ path: path.join(OUT, "desktop_05_pull_back_print.png") });
  await page.mouse.up();
  await sleep(1500);
  const hood = await proj(page, { region: "hood" });
  await drag(page, hood, { x: hood.x + 40, y: hood.y - 50 }, 20, 400);
  r.hoodDuring = await stats(page);
  await page.screenshot({ path: path.join(OUT, "desktop_06_pull_hood.png") });
  await page.mouse.up();
  await sleep(2000);
  // zoom
  await page.mouse.move(720, 380);
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -120); await sleep(60); }
  await sleep(1200);
  await page.screenshot({ path: path.join(OUT, "desktop_07_zoom.png") });
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 120); await sleep(60); }
  await sleep(1000);
  // extreme arm drags: behind, overhead, across the torso -> limits must hold
  const limits = async () => page.evaluate(() => {
    const B = window.app.character.bones, P = (n) => B[n].getWorldPosition(window.app.camera.position.clone());
    const L = P("LeftArm"), R = P("RightArm"), H = P("LeftHand"), lat = L.clone().sub(R).normalize();
    const up = new L.constructor(0, 1, 0), fwd = lat.clone().cross(up).normalize(), rel = H.clone().sub(L);
    return { out: +rel.dot(lat).toFixed(3), up: +rel.dot(up).toFixed(3), fwd: +rel.dot(fwd).toFixed(3) };
  });
  r.extremeArm = {};
  for (const [name, dx, dy] of [["overhead", 40, -420], ["across", -380, -60], ["behind_far", 260, 80]]) {
    const h0 = await proj(page, { bone: "LeftHand" });
    await drag(page, h0, { x: h0.x + dx, y: h0.y + dy }, 24, 500);
    r.extremeArm[name] = await limits();
    await page.screenshot({ path: path.join(OUT, `desktop_arm_extreme_${name}.png`) });
    await page.mouse.up();
    await sleep(1300);
  }
  // Explore the fit: S -> M -> L -> XL (illustrative)
  r.sizes = {};
  await page.evaluate(() => { const o = window.app.orbit; Object.assign(o.goal, { yaw: 0.45, pitch: 0.03, dist: 4.2 }); o.goalTarget.set(0, 0.98, 0); });
  await sleep(1500);
  for (const sz of ["S", "L", "XL", "M"]) {
    await page.click(`.fit-explore [data-size="${sz}"]`);
    await sleep(1400);
    r.sizes[sz] = await page.evaluate(() => ({ inflate: +window.app.garment.size.cur.inflate.toFixed(4), checked: document.querySelector('.fit-explore [aria-checked="true"]').dataset.size }));
    await page.screenshot({ path: path.join(OUT, `desktop_size_${sz}.png`) });
  }
  // repeated mixed interactions
  for (let k = 0; k < 6; k++) {
    const h = await proj(page, { bone: k % 2 ? "RightHand" : "LeftHand" });
    await drag(page, h, { x: h.x + (k % 2 ? -60 : 60), y: h.y - 120 }, 8, 60);
    await page.mouse.up();
    const c = await proj(page, { region: "torso", ymin: 1.1, ymax: 1.3 });
    await drag(page, c, { x: c.x + 30, y: c.y + 30 }, 8, 60);
    await page.mouse.up();
  }
  await sleep(2500);
  r.afterRepeated = await stats(page);
  r.nanCheck = await page.evaluate(() => { const x = window.app.garment.cloth.x; for (let i = 0; i < x.length; i++) if (!Number.isFinite(x[i])) return "NaN"; return "ok"; });
  await page.screenshot({ path: path.join(OUT, "desktop_08_after_repeated.png") });
  r.page = await page.evaluate(() => ({ gestureText: document.querySelector(".gesture")?.textContent, buttonsInStage: document.querySelectorAll("#stage button").length }));
  r.errors = s.errors;
  await cdpv.send("Page.stopScreencast");
  await s.ctx.close();
  const lines = [];
  for (let k = 0; k < frames.length; k++) {
    const dur = k + 1 < frames.length ? Math.max(0.001, frames[k + 1].t - frames[k].t) : 0.6;
    lines.push(`file '${frames[k].file.replace(/'/g, "'\\''")}'`, `duration ${dur.toFixed(4)}`);
  }
  lines.push(`file '${frames[frames.length - 1].file.replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(path.join(vdir, "list.txt"), lines.join("\n"));
  const { execFileSync } = await import("node:child_process");
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.join(vdir, "list.txt"), "-vf", "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", path.join(OUT, "live_demo_desktop.mp4")]);
  fs.rmSync(vdir, { recursive: true, force: true });
  r.video = { file: "renders/browser/live/live_demo_desktop.mp4", seconds: +(frames.at(-1).t - frames[0].t).toFixed(1), frames: frames.length };
  return r;
}

async function mobile() {
  const s = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" }, "mobile");
  const { page } = s;
  const r = { loadMs: s.loadMs, transferMB: +(s.net.bytes / 1e6).toFixed(1) };
  await page.screenshot({ path: path.join(OUT, "mobile_01_loaded.png"), fullPage: true });
  await sleep(2500);
  r.idle = await stats(page);
  r.quality = await page.evaluate(() => window.app.quality.name);
  const cdp = await s.ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
  // one-finger: pull the hoodie
  const c = await proj(page, { region: "torso", ymin: 1.2, ymax: 1.35 });
  await touch("touchStart", [c]);
  for (let i = 1; i <= 12; i++) { await touch("touchMove", [{ x: c.x + i * 4, y: c.y + i * 2 }]); await sleep(16); }
  await sleep(300);
  r.pullDuring = await stats(page);
  await page.screenshot({ path: path.join(OUT, "mobile_02_pull.png") });
  await touch("touchEnd", []);
  await sleep(1500);
  // one-finger: arm
  const h = await proj(page, { bone: "RightHand" });
  await touch("touchStart", [h]);
  for (let i = 1; i <= 12; i++) { await touch("touchMove", [{ x: h.x - i * 4, y: h.y - i * 9 }]); await sleep(16); }
  await sleep(300);
  r.armDuring = await stats(page);
  await page.screenshot({ path: path.join(OUT, "mobile_03_arm.png") });
  await touch("touchEnd", []);
  await sleep(1500);
  // two-finger pinch (zoom in)
  const before = await page.evaluate(() => window.app.orbit.goal.dist);
  await touch("touchStart", [{ x: 170, y: 330 }, { x: 220, y: 380 }]);
  for (let i = 1; i <= 10; i++) { await touch("touchMove", [{ x: 170 - i * 8, y: 330 - i * 8 }, { x: 220 + i * 8, y: 380 + i * 8 }]); await sleep(16); }
  await touch("touchEnd", []);
  await sleep(900);
  r.pinch = { distBefore: +before.toFixed(2), distAfter: +(await page.evaluate(() => window.app.orbit.goal.dist)).toFixed(2) };
  await page.screenshot({ path: path.join(OUT, "mobile_04_pinch.png") });
  r.errors = s.errors;
  await s.ctx.close();
  return r;
}

results.desktop = await desktop();
results.mobile = await mobile();
await browser.close();
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 1));
