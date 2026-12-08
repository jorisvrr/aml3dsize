// Short idle clips of the trouser hems with both feet in view (7 Dec 2026, integration pass): AML denim, AML sweatpants, the standard
// blue jeans (under a tee), on the demo model and at 170 cm average. Idle plays at its normal speed; nothing is held or edited.
// One clip per case: a front view for IDLE_S seconds, then a three-quarter view, so both feet, tongues and hems are seen from two sides.
//   node --env-file=../.env scripts/record-feet.mjs <outdir>        -> <outdir>/<case>.mp4 (+ frames)
import fs from "node:fs"; import { execFileSync } from "node:child_process"; import { chromium } from "playwright-core";
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const B = `http://127.0.0.1:${process.env.PORT || 4175}`, IDLE = +(process.env.IDLE_S || 4), V = { width: 1280, height: 1000 };
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const c = await b.newContext({ viewport: V }), p = await c.newPage(), errs = []; p.on("pageerror", (e) => errs.push(String(e)));
p.on("response", (r) => { if (r.status() >= 400) errs.push(`${r.status()} ${new URL(r.url()).pathname}`); });
p.on("console", (m) => { if (m.type() === "warning" || m.type() === "error") errs.push(`${m.text()} @ ${m.location()?.url || ""}`); });
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1500); };
const open = async (id) => { await p.goto(`${B}/${id}?debug&noadapt`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); } await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await settle(); };
const click = async (id) => { await p.evaluate((id) => document.querySelector(`#cards a[data-id="${id}"]`).click(), id); await settle(); };
const size = async (s) => { await p.evaluate((s) => document.querySelector(`#sizeList li[data-size="${s}"]`)?.click(), s); await settle(); };
const body = async (h, build) => { await p.evaluate(([h, build]) => { if (document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); const r = document.getElementById("fitH"); r.value = String(h); r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(`#fitB button[data-build="${build}"]`).click(); if (!document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); }, [h, build]); await settle(); };
const cdp = await c.newCDPSession(p);
const record = async (name) => {
  const st = await p.evaluate(() => ({ label: document.getElementById("sizeLabel")?.textContent, model: document.getElementById("modelBtn")?.textContent?.trim(), nopreview: !document.getElementById("noPreview").hidden, paused: window.live.paused }));
  const dir = `${out}/${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const T = [];
  const on = (f) => { T.push(f.metadata.timestamp); fs.writeFileSync(`${dir}/${String(T.length).padStart(5, "0")}.jpg`, Buffer.from(f.data, "base64")); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); };
  cdp.on("Page.screencastFrame", on);
  await p.evaluate(() => window.live.setView({ yaw: 0, pitch: 0.1, dist: 1.9, target: [0, 0.3, 0.03] })); await p.waitForTimeout(900);
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: V.width, maxHeight: V.height });
  await p.waitForTimeout(IDLE * 1000);
  await p.evaluate(() => window.live.setView({ yaw: 0.75, pitch: 0.1, dist: 1.9, target: [0, 0.3, 0.03] })); await p.waitForTimeout(IDLE * 1000);
  await cdp.send("Page.stopScreencast"); cdp.off("Page.screencastFrame", on);
  fs.writeFileSync(`${dir}/list.txt`, T.map((t, i) => `file '${String(i + 1).padStart(5, "0")}.jpg'\nduration ${Math.max(0.001, (T[i + 1] ?? t + 0.04) - t).toFixed(4)}`).join("\n"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`, "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "20", `${out}/${name}.mp4`]);
  console.log(JSON.stringify({ name, frames: T.length, seconds: +(T.at(-1) - T[0]).toFixed(1), ...st }));
  await p.evaluate(() => window.live.setView({ yaw: 0, pitch: 0.05, dist: 3.2, target: [0, 0.95, 0] }));
};
await open("washed-black-denim"); await record("denim_default");
await open("black-sweatpants"); await record("sweat_default");
await open("blue-tshirt"); await record("bluejeans_tee");
await body(170, "average"); await record("bluejeans_tee_170");
await click("washed-black-denim"); await record("denim_170");
await click("black-sweatpants"); await record("sweat_170");
await size("XXL"); await record("sweat_XXL_170");
await b.close(); console.log(errs.length ? "console: " + JSON.stringify(errs.slice(0, 8)) : "console clean");
