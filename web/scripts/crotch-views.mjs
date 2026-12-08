// Crotch placement in the page (7 Dec 2026): AML denim and sweatpants with the black hoodie and with it hidden, front and side, on the
// demo model and 170 cm average, same sizes. Rings: green = the body's crotch, red = the band top at centre front. Also prints which hoodie size and fit the page uses for the top.
//   [CASES=json] node --env-file=../.env scripts/crotch-views.mjs <outdir> <prefix>
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, pre = "c"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const B = `http://127.0.0.1:${process.env.PORT || 4175}`;
const CASES = process.env.CASES ? JSON.parse(process.env.CASES) : [["washed-black-denim", "30–32", null], ["black-sweatpants", "M", null], ["washed-black-denim", "30–32", 170], ["black-sweatpants", "M", 170]];
const CROTCH = { 188: 0.904, 170: 0.804 };          // the body's crotch (diag/wear.py on the fits' collision skin)
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: 1.5 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1500); };
const open = async (id) => { await p.goto(`${B}/${id}?debug&noadapt`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); } await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await settle(); };
const size = async (s) => { await p.evaluate((s) => document.querySelector(`#sizeList li[data-size="${s}"]`)?.click(), s); await settle(); };
const body = async (h) => { await p.evaluate((h) => { if (document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); const r = document.getElementById("fitH"); r.value = String(h); r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector('#fitB button[data-build="average"]').click(); if (!document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); }, h); await settle(); };
for (const [id, s, h] of CASES) {
  await open(id); if (h) await body(h); await size(s);
  await p.evaluate(() => { const a = window.app.character.action; a.paused = false; a.time = 0; window.app.character.mixer.update(0); a.paused = true; });
  const info = await p.evaluate((bc) => {
    const a = window.app, T = a.THREE, V = new T.Vector3(), L = window.live, it = L.bottoms.done[L.bottoms.kind], m = it.mesh; m.updateMatrixWorld(true); m.skeleton.update();
    // garment crotch: lowest cloth point near the centre line between the legs, above the knees
    let cy = -1, top = -1; const n = m.geometry.attributes.position.count;
    const P = []; for (let i = 0; i < n; i++) { m.getVertexPosition(i, V); V.applyMatrix4(m.matrixWorld); P.push([V.x, V.y, V.z]); top = Math.max(top, V.y); }
    // the fork: going down from the band, the first height with no cloth on the centre line (|x| < 1.5 cm)
    for (let y = top - 0.05; y > 0.4; y -= 0.003) { if (!P.some((q) => Math.abs(q[0]) < 0.015 && Math.abs(q[1] - y) < 0.0015)) { cy = y + 0.003; break; } }
    const g = a.garment, hood = g.slots?.[g.kind];
    const rings = { crotch: [bc, 0x10a040], band: [top, 0xe02020] }; a.__rings?.forEach((l) => l.parent.remove(l)); a.__rings = [];
    for (const [, [y, col]] of Object.entries(rings)) { const pts = Array.from({ length: 97 }, (_, i) => new T.Vector3(0.24 * Math.cos(i / 96 * 2 * Math.PI), y, 0.24 * Math.sin(i / 96 * 2 * Math.PI))); const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: col, depthTest: false })); l.renderOrder = 999; L.scene.add(l); a.__rings.push(l); }
    return { top: g.kind, topProduct: document.querySelector("#modelSum")?.textContent, label: document.getElementById("sizeLabel")?.textContent, trousers: it.state, hoodieFit: a.fit?.state ? { ...a.fit.state } : null, hoodieScale: hood?.mesh ? (() => { hood.mesh.updateMatrixWorld(true); const s_ = new T.Vector3(); hood.mesh.matrixWorld.decompose(new T.Vector3(), new T.Quaternion(), s_); return s_.toArray().map((x) => +x.toFixed(4)); })() : null, bodyScale: (() => { const s_ = new T.Vector3(); a.character.body.matrixWorld.decompose(new T.Vector3(), new T.Quaternion(), s_); return s_.toArray().map((x) => +x.toFixed(4)); })(), bandTop: +top.toFixed(3), bodyCrotch: bc, hoodieShown: !!hood?.mesh?.visible };
  }, CROTCH[h || 188]);
  console.log(JSON.stringify({ id, size: s, h: h || 188, ...info }));
  const tag = `${pre}_${id.split("-").pop()}_${h || 188}`;
  for (const hide of [false, true]) {
    await p.evaluate((hide) => { const g = window.app.garment, m = g.slots?.[g.kind]?.mesh; if (m) m.visible = !hide; }, hide);
    for (const [k, yaw] of [["front", 0], ["side", 1.57]]) {
      await p.evaluate(([yaw, y]) => window.live.setView({ yaw, pitch: 0.02, dist: 1.7, target: [0, y, 0] }), [yaw, h === 170 ? 0.86 : 0.93]); await p.waitForTimeout(500);
      await p.locator("#stage").screenshot({ path: `${out}/${tag}_${hide ? "nohood" : "hood"}_${k}.png` });
    }
  }
  await p.evaluate(() => { const g = window.app.garment, m = g.slots?.[g.kind]?.mesh; if (m) m.visible = true; window.app.__rings?.forEach((l) => l.parent.remove(l)); window.app.__rings = []; });
}
await b.close();
