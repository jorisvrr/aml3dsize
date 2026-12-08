// Web Worker for the size and body fit (fit-core.js, performance phase 2.4, 8 Dec 2026): the arithmetic of a refit runs here, so the
// page keeps drawing and answering while a new size or body is worked out. One FitCore per garment (id).
//   init  { id, data, types, slow }      -> { id, type: "ready" }     the approved arrays, contact points, figs; prepareMap runs here
//   apply { id, seq, D, fig, f, tie }    -> { id, type: "applied", seq, G, X, W, near, lift, ms }
//         tie: copies of the garment's anc / ancN / ancI / ancW as they are now (the fit leaves some of them as they were)
//         G:   every array the page writes back (typed as the garment's own attributes, so each value is stored the same way)
import { FitCore } from "./fit-core.js";

const cores = new Map();
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === "init") { const c = new FitCore(m.data); c.types = m.types; c.slow = m.slow || 1; c.prepareMap(); cores.set(m.id, c); self.postMessage({ id: m.id, type: "ready" }); }
    else if (m.type === "apply") {
      const c = cores.get(m.id), t0 = performance.now(), T = c.types, mk = (k, n) => new self[T[k]](n), { m: nv } = c.map;
      const G = { si: mk("si", nv * 4), sw: mk("sw", nv * 4), P: mk("P", nv * 3), NO: mk("NO", nv * 3), C: c.o.col.slice(), ...m.tie };
      c.apply(m.D, m.fig, m.f, G);
      // tests only (?fitslow=N): the refit takes N times as long, as on a slower processor (Chrome's CPU throttling leaves workers alone)
      if (c.slow > 1) { const w = (performance.now() - t0) * (c.slow - 1), t = performance.now(); while (performance.now() - t < w); }
      const X = c.X, W = c.W.slice(), near = c.near.slice(), bufs = [...Object.values(G).filter(Boolean).map((a) => a.buffer), X.buffer, W.buffer, near.buffer];
      c.X = null;
      self.postMessage({ id: m.id, type: "applied", seq: m.seq, G, X, W, near, lift: c.lift, ms: performance.now() - t0 }, bufs);
    } else if (m.type === "drop") cores.delete(m.id);
  } catch (err) { self.postMessage({ id: m.id, type: "error", seq: m.seq, message: String(err?.stack || err) }); }
};
self.postMessage({ type: "ready" });
