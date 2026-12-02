// Real-time textile detail on top of the baked garment atlas.
// The atlas (baked from the Cycles materials) carries colour, print, seams, rib and folds, but at ~1 mm per texel it
// cannot hold the fibre/twill detail of the scans. The original CC0 scans are therefore added as tiled micro detail
// at their true physical size (27.1 cm tiles; repeat = metres per atlas UV unit / tile size, from outfit.json):
//   normal   whiteout blend of the scan's normal onto the atlas normal
//   rough    scan roughness modulates the material roughness (subtle variation, stays matte)
//   tone     scan luminance modulates the base colour (heather / indigo variation), print keeps its texture too
import * as THREE from "three";

// several shader patches on one material (cloth offsets + textile detail)
export function addPatch(material, key, fn) {
  const ud = material.userData;
  ud.patches = ud.patches || {};
  ud.patches[key] = fn;
  material.onBeforeCompile = (sh) => { for (const f of Object.values(ud.patches)) f(sh); };
  material.customProgramCacheKey = () => Object.keys(ud.patches).sort().join("+");
  material.needsUpdate = true;
}

const cache = new Map();
function tex(url, srgb, renderer) {
  if (cache.has(url)) return cache.get(url);
  const t = new THREE.TextureLoader().load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  cache.set(url, t);
  return t;
}

export function addTextileDetail(material, renderer, { base, kind, repeat, normalScale = 0.6, roughAmp = 0.08, toneAmp = 0.1 }) {
  const u = {
    uDetNor: { value: tex(`${base}/tex/${kind}_nor.jpg`, false, renderer) },
    uDetRough: { value: tex(`${base}/tex/${kind}_rough.jpg`, false, renderer) },
    uDetDiff: { value: tex(`${base}/tex/${kind}_diff.jpg`, true, renderer) },
    uDetRep: { value: repeat },
    uDetNorScale: { value: normalScale },
    uDetRoughAmp: { value: roughAmp },
    uDetToneAmp: { value: toneAmp },
  };
  material.userData.textile = u;
  const nfm = THREE.ShaderChunk.normal_fragment_maps.replace(
    "mapN.xy *= normalScale;",
    `mapN.xy *= normalScale;
	{ vec3 dN = texture2D( uDetNor, vMapUv * uDetRep ).xyz * 2.0 - 1.0; dN.xy *= uDetNorScale;
	  mapN = normalize( vec3( mapN.xy + dN.xy, mapN.z * dN.z ) ); }`,
  );
  addPatch(material, "textile", (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
uniform sampler2D uDetNor; uniform sampler2D uDetRough; uniform sampler2D uDetDiff;
uniform float uDetRep; uniform float uDetNorScale; uniform float uDetRoughAmp; uniform float uDetToneAmp;`)
      .replace("#include <map_fragment>", `#include <map_fragment>
	{ float dl = dot( texture2D( uDetDiff, vMapUv * uDetRep ).rgb, vec3( 0.3333 ) );
	  diffuseColor.rgb *= clamp( 1.0 + ( dl - 0.5 ) * 2.0 * uDetToneAmp, 0.0, 2.0 ); }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
	roughnessFactor = clamp( roughnessFactor * ( 1.0 + ( texture2D( uDetRough, vMapUv * uDetRep ).g - 0.5 ) * 2.0 * uDetRoughAmp ), 0.05, 1.0 );`)
      .replace("#include <normal_fragment_maps>", nfm);
  });
}

// sharper atlas sampling on every textured material
export function maxAnisotropy(root, renderer) {
  const a = renderer.capabilities.getMaxAnisotropy();
  root.traverse((o) => {
    const m = o.material;
    if (!m) return;
    for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"]) if (m[k]) { m[k].anisotropy = a; m[k].needsUpdate = true; }
  });
}
