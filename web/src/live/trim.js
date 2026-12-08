// GPU memory over a long visit: every garment, colour and print that was ever shown used to stay on the GPU (about 2.4 GB for the
// Chrome GPU process after all nine products, measured 8 Dec 2026; phones have far less). After each product change only what the
// current and the previous product show stays uploaded; everything else is released from the GPU. Nothing is thrown away: geometry
// arrays and pictures stay in memory and three.js uploads them again the moment they are drawn (behind the product veil).
import { knownTextures } from "./textile.js";

const texOf = (m, out) => {
  if (!m) return;
  for (const k in m) { const v = m[k]; if (v?.isTexture) out.add(v); }
  for (const src of [m.uniforms, m.userData?.u]) if (src) for (const k in src) { const v = src[k]?.value; if (v?.isTexture) out.add(v); else if (Array.isArray(v)) for (const x of v) if (x?.isTexture) out.add(x); }
};
const matsOf = (o) => [...(Array.isArray(o.material) ? o.material : [o.material]), o.customDepthMaterial, o.customDistanceMaterial].filter(Boolean);

export class GpuTrim {
  constructor(app, bottoms) { this.app = app; this.bottoms = bottoms; this.keep = []; this.stats = { released: { textures: 0, geometries: 0 } }; }
  // what is drawn now: every visible mesh's geometry and textures, and the cloth data of the garment on show
  drawn() {
    const tex = new Set(), geo = new Set(), a = this.app;
    a.scene.traverseVisible((o) => { if (!o.isMesh) return; geo.add(o.geometry); for (const m of matsOf(o)) texOf(m, tex); });
    for (const u of Object.values(a.garment?.cloth?.uniforms || {})) if (u?.value?.isTexture) tex.add(u.value);
    if (a.scene.environment) tex.add(a.scene.environment);
    return { tex, geo };
  }
  // everything this page may have uploaded: garments (all slots with their cloth), trousers, the shared texture cache
  known() {
    const tex = new Set(knownTextures()), geo = new Set(), meshes = [], a = this.app;
    for (const s of Object.values(a.garment?.slots || {})) { if (!s?.mesh) continue; meshes.push(s.mesh); for (const u of Object.values(s.cloth?.uniforms || {})) if (u?.value?.isTexture) tex.add(u.value); }
    for (const it of Object.values(this.bottoms?.done || {})) if (it?.mesh) meshes.push(it.mesh);
    if (a.garment?.meshes) meshes.push(...Object.values(a.garment.meshes));
    for (const m of meshes) m.traverse((o) => { if (!o.isMesh) return; geo.add(o.geometry); for (const mt of matsOf(o)) texOf(mt, tex); });
    return { tex, geo };
  }
  run() {
    const now = this.drawn(); this.keep.unshift(now); this.keep.length = Math.min(this.keep.length, 2);
    const keepTex = new Set(this.keep.flatMap((k) => [...k.tex])), keepGeo = new Set(this.keep.flatMap((k) => [...k.geo])), all = this.known(), r = this.app.renderer, props = r.properties, mem = r.info.memory, before = { ...mem };
    // a geometry that shares buffers with one still shown (the trousers' inside uses the trousers' own buffers) is left alone
    const shared = new Set(); for (const gm of keepGeo) { if (gm.index) shared.add(gm.index); for (const k in gm.attributes) shared.add(gm.attributes[k]); }
    for (const x of all.tex) if (!keepTex.has(x) && props.get(x).__webglInit) x.dispose();
    for (const x of all.geo) if (!keepGeo.has(x) && !(x.index && shared.has(x.index)) && !Object.values(x.attributes).some((a) => shared.has(a))) x.dispose();
    const out = { textures: before.textures - mem.textures, geometries: before.geometries - mem.geometries };
    this.stats.released.textures += out.textures; this.stats.released.geometries += out.geometries; return out;
  }
}

// After a lost WebGL context comes back (performance phase 3, 8 Dec 2026, scripts/perf/context-probe.mjs): three.js builds a new internal
// bookkeeping and uploads everything again, but the "dispose" listeners its old bookkeeping put on every texture, geometry, material and
// render target stay attached. A later dispose (the GPU trim after a product change, a render target resize, the key light's shadow map
// that three.js itself replaces on the first frame) then also runs the old listener, which deletes handles of the lost context through the
// new one ("delete: object does not belong to this context", 27 per loss), and every old listener keeps the whole old bookkeeping alive
// (+35 textures, +106 buffers, +26 programs ... per loss; among others through three.js's own shared DFG lookup texture, which only the
// renderer's internal uniforms reach). So: on webglcontextlost, while the old bookkeeping can still be read, every object it may have
// registered is collected (lostContextObjects); on webglcontextrestored, before anything is drawn or uploaded, their dispose listeners
// are taken off (forgetLostContext). At that moment each of them belongs to the lost context (the page adds no dispose listeners of its
// own); three.js adds its new ones at the next upload.
export function lostContextObjects(app, bottoms) {
  const t = new GpuTrim(app, bottoms), k = t.known(), d = t.drawn(), objs = new Set([...k.tex, ...k.geo, ...d.tex, ...d.geo]), props = app.renderer.properties;
  const addRT = (rt) => { if (!rt?.isRenderTarget) return; objs.add(rt); for (const x of rt.textures || [rt.texture]) if (x) objs.add(x); if (rt.depthTexture) objs.add(rt.depthTexture); };
  const addMat = (m) => { objs.add(m); texOf(m, objs); const u = props.get(m)?.uniforms; if (u) for (const key in u) { const v = u[key]?.value; if (v?.isTexture) objs.add(v); else if (Array.isArray(v)) for (const x of v) if (x?.isTexture) objs.add(x); } };
  const roots = [app.scene]; for (const s of Object.values(app.garment?.slots || {})) if (s?.mesh) roots.push(s.mesh);
  for (const it of Object.values(bottoms?.done || {})) if (it?.mesh) roots.push(it.mesh);
  if (app.garment?.meshes) roots.push(...Object.values(app.garment.meshes));
  const visit = (o) => { if (o.geometry) objs.add(o.geometry); for (const m of matsOf(o)) addMat(m); addRT(o.shadow?.map); if (o.skeleton?.boneTexture) objs.add(o.skeleton.boneTexture); };
  for (const root of roots) root.traverse(visit);
  for (const v of Object.values(app.contact || {})) { addRT(v); if (v?.isMaterial) addMat(v); if (v?.isObject3D) v.traverse(visit); if (Array.isArray(v)) for (const x of v) { if (x?.isMaterial) addMat(x); else if (x?.isObject3D) x.traverse(visit); } }
  if (app.scene.environment) objs.add(app.scene.environment);
  return objs;
}
export function forgetLostContext(objs) {
  let n = 0; for (const o of objs || []) { const L = o?._listeners?.dispose; if (L?.length) { n += L.length; L.length = 0; } }
  return n;
}
