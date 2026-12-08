// Texture units per shader program (7 Dec 2026): the GPU allows MAX_TEXTURE_IMAGE_UNITS (16 here and on most phones) samplers in one
// fragment shader; three.js warns "Trying to use N texture units" when a program binds more. Lists every program's samplers.
//   node --env-file=../.env scripts/tex-units.mjs [product ...]
import { chromium } from "playwright-core";
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ["washed-black-denim", "black-sweatpants", "blue-tshirt", "black-hoodie"];
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
const warn = []; p.on("console", (m) => { if (/texture units/.test(m.text())) warn.push(m.text()); });
let first = true, worst = 0;
for (const id of ids) {
  await p.goto(`http://127.0.0.1:${process.env.PORT || 4175}/${id}?debug&noadapt`); if (first && await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); } first = false;
  await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on")); await p.waitForTimeout(2500);
  const r = await p.evaluate(() => { const R = window.app.renderer, gl = R.getContext(), S = { 0x8B5E: "2D", 0x8B60: "Cube", 0x8DC1: "2DArray", 0x8B5F: "3D", 0x8B62: "2DShadow", 0x8DC4: "2DArrayShadow", 0x8DC5: "CubeShadow", 0x8DCA: "i2D", 0x8DD2: "u2D" };
    const mats = new Map(); window.app.scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) if (o.visible) mats.set(m.uuid, `${o.name || o.type}:${m.type}`); });
    const out = []; for (const pr of R.info.programs) { const g = pr.program, n = gl.getProgramParameter(g, gl.ACTIVE_UNIFORMS), smp = []; for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(g, i); if (S[u.type]) smp.push(u.name.replace(/\[0\]$/, "") + (u.size > 1 ? `[${u.size}]` : "")); }
      let cnt = 0; for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(g, i); if (S[u.type]) cnt += u.size; } out.push({ name: pr.name, key: pr.cacheKey.slice(0, 60), n: cnt, smp }); }
    return { max: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), progs: out.sort((a, b) => b.n - a.n).slice(0, 6) }; });
  console.log(`== ${id} (max ${r.max})`); for (const q of r.progs) { console.log(`  ${q.n} ${q.name}  ${q.smp.join(" ")}`); worst = Math.max(worst, q.n); }
}
console.log("warnings:", [...new Set(warn)].join(" | ") || "none", "| most samplers in one program:", worst); await b.close(); process.exit(worst > 16 || warn.length ? 1 : 0);
