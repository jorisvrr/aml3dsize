// Paused-pose diagnosis: same pose and cameras, hoodie shown channel by channel.
//   node --env-file=../.env scripts/diagnose.mjs <outdir> [modes,comma] [views,comma]
import fs from "node:fs";
import { chromium } from "playwright-core";
const PW = process.env.DEMO_PASSWORD, out = process.argv[2];
const MODES = (process.argv[3] || "beauty").split(","), VIEWS = (process.argv[4] || "front,side,back,shoulder").split(",");
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto("http://127.0.0.1:4173/?debug&noadapt&nocloth".replace(MODES.includes("ao") ? "&noao" : "~", "")); await p.fill("#pw", PW);
await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]);
await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
const V = { front: [0, 0.03, 2.6, 0, 1.2, 0], side: [Math.PI / 2, 0.03, 2.6, 0, 1.2, 0], sideL: [-Math.PI / 2, 0.03, 2.6, 0, 1.2, 0], back: [Math.PI, 0.03, 2.6, 0, 1.2, 0],
  shoulder: [Math.PI * 0.8, 0.12, 1.0, 0, 1.5, 0], shoulderR: [-Math.PI * 0.8, 0.12, 1.0, 0, 1.5, 0], cuff: [0.5, 0, 0.75, 0.25, 1.0, 0], pocket: [0.15, 0, 0.8, 0, 1.15, 0.1], under: [0.1, -0.5, 0.62, 0, 1.07, 0.12], hem: [0.05, 0.02, 0.5, 0, 1.06, 0.12], jcL: [0.45, 0.02, 0.42, 0.12, 1.0, 0.1], jcR: [-0.45, 0.02, 0.42, -0.12, 1.0, 0.1], jside: [1.5, 0.02, 0.55, 0, 1.0, 0], jback: [3.14, 0.02, 0.75, 0, 0.98, 0], jhipL: [0.95, 0.02, 0.5, 0.1, 0.98, 0.05], jhipR: [-0.95, 0.02, 0.5, -0.1, 0.98, 0.05], crotch: [0.05, 0, 0.42, 0, 0.84, 0.05], macro: [0.1, 0.02, 0.33, -0.04, 1.3, 0.1], cuffm: [0.6, 0, 0.42, 0.27, 1.0, 0.02], chest: [0.1, 0.02, 0.45, 0.1, 1.36, 0.12], backp: [3.14, 0.04, 0.95, 0, 1.33, 0], face: [0.35, 0, 0.7, 0, 1.7, 0], denim: [0.2, 0, 0.9, 0, 0.85, 0] };
await p.evaluate(() => { const a = window.app; a.orbit.limits.distMin = 0.3; a.orbit.limits.pitchMin = -2; a.character.action.time = 0; a.character.action.paused = true; });
for (const m of MODES) {
  await p.evaluate((m) => {
    const { app } = window, T = app.THREE, h = app.garment.hoodie, J = app.garment.meshes.Jeans;
    if (!window.__j) window.__j = J.material;
    const BB = { b1: [0.0185, 0.0182, 0.0185], b2: [0.0145, 0.0143, 0.0146], b3: [0.0112, 0.011, 0.0113] }[m]; if (BB) (window.__orig || h.material).userData.u.uBase.value.setRGB(...BB);
    const KK = { k1: 0.75, k2: 1.6, k3: 2.6 }[m]; if (KK) (window.__orig || h.material).userData.u.uKnit.value = KK;
    const ao = m === 'noAO' ? 0 : 1; (window.__orig || h.material).userData.u.uAo.value = ao; window.__j.userData.u.uAo.value = ao; app.studio.key.castShadow = m !== "noAO"; app.orbit.limits.distMin = 0.2;
    J.material = m === 'matte' ? new T.MeshStandardMaterial({ color: 0x6d8199, roughness: 1 }) : m === 'wire' ? new T.MeshBasicMaterial({ color: 0x223344, wireframe: true }) : m === 'faceNormals' || m === 'normals' ? new T.MeshNormalMaterial({ flatShading: m === 'faceNormals' }) : window.__j;
    if (!window.__orig) window.__orig = h.material;
    const o = window.__orig;
    h.material = { beauty: o, k1: o, k2: o, k3: o, b1: o, b2: o, b3: o, ao: o, noAO: o, wire: o,
      matte: new T.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 1 }),
      base: new T.MeshBasicMaterial({ map: o.map, color: 0xffffff }),
      baseGain: new T.MeshBasicMaterial({ map: o.map, color: new T.Color(6, 6, 6) }),
      normals: new T.MeshNormalMaterial(), faceNormals: new T.MeshNormalMaterial({ flatShading: true }),
      noNormalMap: (() => { const c = o.clone(); c.normalMap = null; return c; })(),
      uv: new T.ShaderMaterial() }[m] || o;
  }, m);
  for (const v of VIEWS) {
    await p.evaluate((v) => { const o = window.app.orbit; Object.assign(o.goal, { yaw: v[0], pitch: v[1], dist: v[2] }); o.yaw = v[0]; o.pitch = v[1]; o.dist = v[2]; o.vel.yaw = o.vel.pitch = 0; o.goalTarget.set(v[3], v[4], v[5]); o.target.set(v[3], v[4], v[5]); }, V[v]);
    await new Promise((r) => setTimeout(r, 700));
    await (await p.$("#stage")).screenshot({ path: `${out}/${m}_${v}.png` });
  }
}
await b.close();
