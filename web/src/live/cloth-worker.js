// Web Worker for the cloth proxies (cloth-core.js): construction and the per-frame simulation run here, off the page's main thread.
// Messages (one per garment id):
//   build  { id, input }                 -> { id, type: "built", result }   (typed arrays transferred)
//   init   { id, init }                  makes the simulation from the last build result (the page sends back what it keeps)
//   body   { id, body }                  the skin points to slide on
//   reshape{ id, garment }               the garment's new shape (the vertex arrays that changed)
//   grab   { id, grab }                  a pull starts (members, start point)
//   frame  { id, seq, frame, off, x }    one step; off / x are the page's spare buffers, filled and transferred back:
//                                        -> { id, type: "frame", seq, off, x, maxOffset, simMs, stepped }
import { buildProxy, ClothSim } from "./cloth-core.js";

const sims = new Map(), built = new Map(); let slow = 1;
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === "build") {
      const r = buildProxy(m.input); built.set(m.id, { r, I: m.input });
      // the page gets what it draws and picks with (the spread map for the shader, regions); the simulation's own arrays stay here
      const out = { n: r.n, region: r.region, map: r.map, mapW: r.mapW, mapH: r.mapH, pi: r.pi, pw: r.pw };
      self.postMessage({ id: m.id, type: "built", result: out }, [r.map?.buffer, r.pi?.buffer, r.pw?.buffer].filter(Boolean));
    } else if (m.type === "init") { slow = m.init.slow || 1; const { r, I } = built.get(m.id); built.delete(m.id); sims.set(m.id, new ClothSim(r, { ...m.init, garment: { pos: I.pos, si: I.si, siNorm: I.siNorm, sw: I.sw, swNorm: I.swNorm, bind: I.bind, bindInv: m.init.bindInv } })); }
    else if (m.type === "dropGrabs") { const s = sims.get(m.id); if (s) s.grabs.length = 0; }
    else if (m.type === "body") sims.get(m.id)?.useBody(m.body);
    else if (m.type === "reshape") sims.get(m.id)?.reshape(m.garment);
    else if (m.type === "grab") sims.get(m.id)?.grab(m.grab);
    else if (m.type === "frame") { const tw = performance.now();
      const s = sims.get(m.id); if (!s) { self.postMessage({ id: m.id, type: "frame", seq: m.seq, off: m.off, x: m.x, stepped: false }, [m.off.buffer, m.x.buffer]); return; }
      const stepped = s.update(m.frame);
      // tests only (?clothslow=N): the step takes N times as long, as on a slower processor (Chrome's CPU throttling leaves workers alone)
      if (stepped && slow > 1) { const t = performance.now(), w = s.stats.simMs * (slow - 1); while (performance.now() - t < w); s.stats.simMs *= slow; }
      m.off.set(s.off); m.x.set(s.x);
      self.postMessage({ id: m.id, type: "frame", seq: m.seq, off: m.off, x: m.x, maxOffset: s.stats.maxOffset, simMs: s.stats.simMs, wMs: performance.now() - tw, stepped }, [m.off.buffer, m.x.buffer]);
    } else if (m.type === "drop") sims.delete(m.id);
  } catch (err) {
    // the page then computes this garment itself (a step's buffers are handed back so nothing is lost)
    const bufs = m.type === "frame" && m.off?.buffer?.byteLength ? { off: m.off, x: m.x } : {};
    self.postMessage({ id: m.id, type: "error", message: String(err?.stack || err), ...bufs }, bufs.off ? [bufs.off.buffer, bufs.x.buffer] : []);
  }
};
self.postMessage({ type: "ready" });
