// Performance measurement, only with ?perf (nothing of this runs otherwise). A small panel on the viewer shows, per second:
//   frame   time between frames (what you feel), median and 95th percentile, and frames per second
//   js      animation, arms, cloth and camera (LiveScene.step)       cloth  of which the cloth solver
//   draw    time to hand the frame to the GPU (render call, incl. the extra shadow passes)   occ  of which the room-light pass
//   gpu     GPU time of a frame, where the browser can measure it (desktop Chrome; not iOS Safari)
//   calls / tris / px   draw calls and triangles per frame, drawing size in pixels and the pixel ratio
//   mem     geometries, textures and shader programs alive (should not grow when switching products back and forth)
// "Bench" runs a fixed script (idle, turning, zoom, fabric pull, product switches) and shows a table to read off or copy.
// Buttons try settings live on the device (pixel ratio, shadows, room light, cloth), to see what a frame really costs there.
import * as THREE from "three";

const Q = new URLSearchParams(location.search);
export const perfOn = () => Q.has("perf");
const FINISH = Q.has("finish");

const pct = (a, q) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

export class Perf {
  constructor(scene) {
    this.scene = scene; this.app = scene.app; this.r = scene.renderer;
    this.win = { frame: [], js: [], cloth: [], draw: [], occ: [], gpu: [] }; this.cur = {}; this.marks = [];
    const gl = this.r.getContext(); this.gl = gl; this.ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"); this.queries = [];
    // wrap the scene's own steps (no change to what they do)
    const s = scene, step = s.step.bind(s), render = s.render.bind(s);
    s.step = (dt) => { const t = performance.now(); step(dt); this.cur.js = performance.now() - t; this.cur.cloth = this.app.garment?.cloth?.stats?.simMs || 0; };
    s.render = () => {
      const c = this.app.contact; if (c && !c.__perf) { const u = c.update.bind(c); c.update = (r, cam) => { const t = performance.now(); u(r, cam); this.cur.occ = performance.now() - t; }; c.__perf = true; }
      this.cur.occ = 0; let q = null; if (this.ext && this.queries.length < 4) { q = this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); }
      const t = performance.now(); render(); if (FINISH) this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, this.px1 ||= new Uint8Array(4)); this.cur.draw = performance.now() - t;   // &finish: wait for the GPU, so draw = CPU + GPU time of the frame (tests)
      if (q) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.queries.push(q); }
      this.poll(); this.tick();
    };
    // the same switches as the buttons, from the address (tests): &pr=2 &noshadow &noroom &nocloth2 &msaa=0 (msaa only at load)
    if (Q.get("pr")) { scene.locked = true; scene.setPR(Math.min(+Q.get("pr"), devicePixelRatio)); }
    if (Q.has("noshadow")) this.app.studio.key.castShadow = false;
    if (Q.has("noroom") && this.app.contact) this.app.contact.enabled = false;
    this.last = performance.now(); this.panel(); setInterval(() => this.show(), 1000);
  }

  poll() {
    const gl = this.gl;
    while (this.queries.length && gl.getQueryParameter(this.queries[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.queries.shift(); if (!gl.getParameter(this.ext.GPU_DISJOINT_EXT)) this.win.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q);
    }
  }

  tick() {
    const now = performance.now(), w = this.win; w.frame.push(now - this.last); this.last = now;
    for (const k of ["js", "cloth", "draw", "occ"]) w[k].push(this.cur[k] || 0);
    for (const k in w) if (w[k].length > 600) w[k].splice(0, w[k].length - 600);
    if (this.rec) for (const k in w) this.rec[k].push(k === "frame" ? w.frame.at(-1) : k === "gpu" ? null : w[k].at(-1));
  }

  stats(src = this.win, n = 90) {
    const g = (k) => (src[k] || []).filter((x) => x != null).slice(-n), f = g("frame");
    return { fps: f.length ? 1000 / (f.reduce((a, b) => a + b, 0) / f.length) : 0, p50: pct(f, 0.5), p95: pct(f, 0.95), js: pct(g("js"), 0.5), cloth: pct(g("cloth"), 0.5), draw: pct(g("draw"), 0.5), occ: pct(g("occ"), 0.5), gpu: pct(g("gpu"), 0.5) };
  }

  info() {
    const r = this.r, i = r.info, sz = r.getDrawingBufferSize(new THREE.Vector2());
    return { calls: i.render.calls, tris: i.render.triangles, px: `${sz.x}x${sz.y}`, pr: r.getPixelRatio(), geo: i.memory.geometries, tex: i.memory.textures, prog: i.programs?.length || 0 };
  }

  panel() {
    const d = (this.el = document.createElement("div"));
    d.style.cssText = "position:fixed;left:6px;top:6px;z-index:9999;font:11px/1.35 ui-monospace,Menlo,monospace;background:rgba(255,255,255,.92);color:#111;padding:6px 8px;border:1px solid #bbb;max-width:min(360px,94vw);white-space:pre-wrap;pointer-events:auto";
    this.txt = document.createElement("div"); d.appendChild(this.txt);
    const bar = document.createElement("div"); bar.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;margin-top:4px"; d.appendChild(bar);
    const btn = (label, fn) => { const b = document.createElement("button"); b.textContent = label; b.style.cssText = "font:11px ui-monospace,monospace;padding:3px 6px"; b.onclick = (e) => { e.stopPropagation(); fn(b); }; bar.appendChild(b); return b; };
    btn("Bench", () => this.bench());
    for (const pr of [1, 1.5, 2, 3]) btn(`pr ${pr}`, () => { this.scene.locked = true; this.scene.setPR(Math.min(pr, devicePixelRatio)); });
    btn("shadow", (b) => { const k = this.app.studio.key; k.castShadow = !k.castShadow; b.textContent = k.castShadow ? "shadow" : "shadow off"; });
    btn("room", (b) => { const c = this.app.contact; c.enabled = !c.enabled; b.textContent = c.enabled ? "room" : "room off"; });
    btn("cloth", (b) => { const g = this.app.garment; g.__noCloth = !g.__noCloth; const c = g.cloth; if (c && !c.__u) { c.__u = c.update.bind(c); c.update = (dt) => { if (!g.__noCloth) c.__u(dt); else c.stats.simMs = 0; }; } b.textContent = g.__noCloth ? "cloth off" : "cloth"; });
    btn("copy", () => navigator.clipboard?.writeText(this.report || this.txt.textContent));
    btn("×", () => d.remove());
    document.body.appendChild(d);
  }

  show() {
    const s = this.stats(), i = this.info(), f = (x) => x.toFixed(1);
    this.txt.textContent = `${navigator.userAgent.match(/(iPhone|iPad|Android|Mac OS X|Windows)[^;)]*/)?.[0] || ""}\n` +
      `frame ${f(s.p50)} / ${f(s.p95)} ms   ${f(s.fps)} fps\njs ${f(s.js)} (cloth ${f(s.cloth)})  draw ${f(s.draw)} (occ ${f(s.occ)})  gpu ${this.ext ? f(s.gpu) : "n/a"}\n` +
      `calls ${i.calls}  tris ${(i.tris / 1000).toFixed(0)}k  ${i.px} @${i.pr}\nmem geo ${i.geo} tex ${i.tex} prog ${i.prog}` + (this.report ? `\n\n${this.report}` : "");
  }

  // ---- the fixed script
  async bench() {
    if (this.running) return; this.running = true; this.report = "running…"; const app = this.app, o = this.scene.orbit, wait = (ms) => new Promise((r) => setTimeout(r, ms)), rows = [];
    const phase = async (name, ms, during) => { this.rec = { frame: [], js: [], cloth: [], draw: [], occ: [], gpu: [] }; const t0 = performance.now(); while (performance.now() - t0 < ms) { during?.((performance.now() - t0) / ms); await new Promise((r) => requestAnimationFrame(r)); } const s = this.stats(this.rec, 1e9); this.rec = null; rows.push([name, s]); this.report = this.table(rows); this.show(); };
    const v0 = { yaw: o.goal.yaw, dist: o.goal.dist };
    await phase("idle", 4000);
    await phase("rotate", 4000, (u) => { o.goal.yaw = v0.yaw + u * Math.PI * 1.2; });
    await phase("zoom", 3000, (u) => { o.goal.dist = v0.dist * (1 - 0.35 * Math.sin(u * Math.PI)); });
    o.goal.yaw = v0.yaw; o.goal.dist = v0.dist; await wait(600);
    // fabric pull: a grab on the garment in the middle of the screen, moved in a small circle
    const c = app.garment?.cloth, rect = this.scene.canvas.getBoundingClientRect(), hit = app.picker?.pick(rect.left + rect.width * 0.5, rect.top + rect.height * 0.45);
    if (c && hit?.kind === "cloth") { const g = c.grab(hit), p0 = hit.point.clone(); await phase("fabric pull", 4000, (u) => g.moveTo(p0.clone().add(new THREE.Vector3(Math.cos(u * 12) * 0.05, Math.sin(u * 12) * 0.05, 0.02)))); g.release(); }
    else rows.push(["fabric pull", null]);
    // product switches: the page's own cards, there and back, 3 times
    const cards = () => [...document.querySelectorAll("#cards a[data-id]")], here = location.pathname.slice(1), m0 = this.info();
    for (let k = 0; k < 3; k++) for (const id of [cards()[k % Math.max(1, cards().length)]?.dataset.id, here]) {
      if (!id) continue; const a = document.querySelector(`#cards a[data-id="${id}"]`) || null;
      if (a) a.click(); else history.back();
      const t0 = performance.now(); await wait(300); while (document.getElementById("veil")?.classList.contains("on") && performance.now() - t0 < 20000) await wait(50);
      rows.push([`switch → ${id}`, { ms: performance.now() - t0 }]);
    }
    await phase("idle after", 3000); const m1 = this.info();
    rows.push(["memory", { txt: `geo ${m0.geo}→${m1.geo}  tex ${m0.tex}→${m1.tex}  prog ${m0.prog}→${m1.prog}` }]);
    this.report = this.table(rows) + `\n${this.info().px} @${this.r.getPixelRatio()}  ${navigator.userAgent}`; this.running = false; this.show();
    console.log("[perf]\n" + this.report);
  }

  table(rows) {
    const f = (x) => (x == null ? "-" : x.toFixed(1));
    return "phase        fps  p50   p95   js  cloth draw gpu\n" + rows.map(([n, s]) => s == null ? `${n.padEnd(12)} (not run)` : s.txt ? `${n}: ${s.txt}` : s.ms != null ? `${n.padEnd(12)} ${f(s.ms)} ms` :
      `${n.padEnd(12)} ${f(s.fps).padStart(4)} ${f(s.p50).padStart(5)} ${f(s.p95).padStart(5)} ${f(s.js).padStart(4)} ${f(s.cloth).padStart(5)} ${f(s.draw).padStart(4)} ${s.gpu ? f(s.gpu) : "-"}`).join("\n");
  }
}
