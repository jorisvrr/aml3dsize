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
