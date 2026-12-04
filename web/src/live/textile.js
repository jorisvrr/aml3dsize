// Fabrics of the outfit: fitted maps for this model's UVs (colour, seam relief, roughness, stitch rows) + yarn-level tiles
// at true size. Authored in aml-hoodie-render/live/tools/20..22; source maps in aml-hoodie-render/live/materials.
//   *_base    dye, wash and wear; no light, no shadow
//   *_relief  R,G slope of the construction (turned edges, puckers, stitch grooves), B roughness
//   *_stitch  R side offset from the row (+-4 mm), (G,B) angle = length along the row (8 stitches per turn), length = row here
//   tile_*    R,G slope of the yarns, B yarn tone (twill: pale weft; its tone is a separate map)
// Print = separate layer on its own UV set. Vertex data: color = rib (jeans: button), -, ambient occlusion, inside (jeans: 0 = patch).
import * as THREE from "three";
import { OU, OCC_PARS, on as liveShadow } from "./contact.js";

export function addPatch(material, key, fn) {
  const ud = material.userData;
  ud.patches = ud.patches || {};
  ud.patches[key] = fn;
  material.onBeforeCompile = (sh) => { for (const f of Object.values(ud.patches)) f(sh); };
  material.customProgramCacheKey = () => material.name + ":" + Object.keys(ud.patches).sort().join("+");
  material.needsUpdate = true;
}

const cache = new Map();
export function loadTex(url, { srgb = false, repeat = true, flipY = true } = {}, renderer) {
  if (cache.has(url)) return cache.get(url);
  const t = new THREE.TextureLoader().load(url);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.flipY = flipY;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  cache.set(url, t);
  return t;
}

const VERT = (uv1) => (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", `#include <common>
attribute vec4 color; ${uv1 ? "attribute vec2 uv1; varying vec2 vPr;" : ""} varying vec4 vC; varying vec2 vT;`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>
  vC = color; vT = vec2( uv.x, 1.0 - uv.y ); ${uv1 ? "vPr = vec2( uv1.x, 1.0 - uv1.y );" : ""}`);
};

const COMMON = `${OCC_PARS}
uniform float uAo, uM, uTone, uYarn, uRelief, uStitch; uniform sampler2D tRelief, tStitch; uniform vec3 uThread; uniform vec2 uTh; varying vec4 vC; varying vec2 vT;
float sq( float x ) { return x * x; }
vec2 cM; float cFade, cPx, cHole, cThread, cSide, cNear; vec3 cRel;
// gradient of a surface quantity (per metre) in view space: lets every relief be a slope on the same normal
vec3 gPx, gPy, gR1, gR2; float gDet;
void gInit( vec3 N ) { gPx = dFdx( -vViewPosition ); gPy = dFdy( -vViewPosition ); gR1 = cross( gPy, N ); gR2 = cross( N, gPx ); gDet = dot( gPx, gR1 ); gDet = abs( gDet ) < 1e-12 ? 1e-12 : gDet; }
vec3 gOf( float q ) { return ( gR1 * dFdx( q ) + gR2 * dFdy( q ) ) / gDet; }
vec3 gLim( vec3 g ) { float l = length( g ); return l > 1.6 ? g * ( 1.6 / l ) : g; }
// individual stitches: capsules along the row; further away than about 1 mm per pixel they become their average tint
void stitches( vec2 uv ) {
  vec3 s = texture2D( tStitch, uv ).rgb; vec2 a = s.gb * 2.0 - 1.0; float on = smoothstep( 0.35, 0.6, length( a ) );
  cSide = ( s.r - 0.5 ) * 0.008; float ph = fract( atan( a.y, abs( a.x ) < 1e-4 ? 1e-4 : a.x ) / 6.2831853 * 8.0 ) - 0.5, L = abs( ph ) * uTh.x;
  float d = length( vec2( max( L - uTh.x * 0.36 + uTh.y, 0.0 ), cSide ) ) - uTh.y, w = max( cPx * 0.7, 0.00006 );
  cNear = 1.0 - smoothstep( 0.00055, 0.0012, cPx );
  float far = smoothstep( 0.05, 0.6, length( a ) ) * min( 1.0, uTh.y * 1.5 / max( cPx, 0.0009 ) ) * 0.75;
  cThread = mix( far, on * ( 1.0 - smoothstep( -w, w, d ) ), cNear ); cThread *= uStitch;
  cNear *= on; cHole = cNear * exp( -sq( length( vec2( ( 0.5 - abs( ph ) ) * uTh.x, cSide ) ) / ( uTh.y * 1.1 ) ) ); }
`;
const AO = `#include <aomap_fragment>
  float fAo = mix( 1.0, vC.b, AO_K * uAo );
  reflectedLight.indirectDiffuse *= fAo; reflectedLight.indirectSpecular *= fAo * fAo;
  reflectedLight.directDiffuse *= mix( 1.0, fAo, 0.55 ); reflectedLight.directSpecular *= fAo;
  float lO = occLive( vViewPosition.z ); reflectedLight.indirectDiffuse *= lO; reflectedLight.indirectSpecular *= lO; reflectedLight.directDiffuse *= mix( 1.0, lO, uOccD );
  #ifdef USE_SHEEN
  sheenSpecularIndirect *= fAo * lO; sheenSpecularDirect *= fAo;
  #endif`;
const THREAD_N = `
    { vec3 gs = gOf( cSide ); float x = clamp( cSide / uTh.y, -1.0, 1.0 ); g -= gs * x / sqrt( max( 1.0 - x * x, 0.25 ) ) * 0.5 * cThread * cNear; }`;

// Fabric: the supplied photo sets at their true thread size, with their own relief strength (?fabric=before shows the previous mix).
// ?lab=D.uDm:0.288;C.uNor:1 changes one value of one cloth, for side-by-side tests only.
const Q = new URLSearchParams(location.search), NEW = Q.get("fabric") !== "before";
function lab(k, u, m) { for (const t of (Q.get("lab") || "").split(";")) { const [n, v] = t.split(":"); if (!n || n[0] !== k || n[1] !== ".") continue; const f = n.slice(2); if (u[f]?.value?.isColor || u[f]?.value?.isVector3) u[f].value.set(...v.split(",").map(Number)); else if (u[f]) u[f].value = +v; else if (f in m) m[f] = +v; } }

const small = () => new URLSearchParams(location.search).has("mobile") || (matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820);
function fitted(renderer, base, g) {
  const L = (f, o) => loadTex(`${base}/tex/${f}.webp`, o, renderer), o = { flipY: false, repeat: false };
  return { tRelief: { value: L(`${g}_relief`, o) }, tStitch: { value: L(small() ? `${g}_stitch_2k` : `${g}_stitch`, o) }, map: L(g === "jeans" ? "jeans_base_r2" : `${g}_base`, { ...o, srgb: true }) };
}

export function cottonMaterial(renderer, base, mpu, name = "hoodie") {
  const { map, ...f } = fitted(renderer, base, name), L = (n, o) => loadTex(`${base}/tex/${n}.webp`, o, renderer);
  const m = new THREE.MeshPhysicalMaterial({ name: "AML_Cotton", map, color: name === "hoodie_r1" ? new THREE.Color(0.104, 0.104, 0.105) : new THREE.Color(0.125, 0.125, 0.125), roughness: 1, metalness: 0, specularIntensity: 0.35, sheen: 0.1, sheenRoughness: 0.85, sheenColor: new THREE.Color(0.12, 0.12, 0.122), envMapIntensity: 1 });
  const u = m.userData.u = {
    ...f, tJersey: { value: L("tile_jersey") }, tRib: { value: L("tile_rib") }, tLoop: { value: L("tile_loop") }, tDet: { value: L(name === "hoodie_r1" && NEW ? "detail_cotton2" : "detail_cotton") }, tFar: { value: L("detail_cotton_far") }, uCm: { value: 0.146 }, uNor: { value: 0.8 }, uRough: { value: 0.35 }, uFr: { value: 0.075 }, uDet: { value: name === "hoodie_r1" && NEW ? 1.5 : 0.36 }, uWear: { value: name === "hoodie_r1" ? 0.55 : 0 }, uFar: { value: 2.6 },
    tBack: { value: L("print_back", { repeat: false }) }, tChest: { value: L("print_chest", { repeat: false }) },
    uM: { value: mpu }, uInk: { value: new THREE.Color(0.60, 0.592, 0.565) }, uThread: { value: new THREE.Color(0.030, 0.0296, 0.030) }, uTh: { value: new THREE.Vector2(0.0026, 0.00026) },
    uAo: { value: 1 }, uTone: { value: 1.0 }, uYarn: { value: 0.55 }, uRelief: { value: 1.0 }, uStitch: { value: 0.9 },
  };
  const N = name === "hoodie_r1" && NEW; lab("C", u, m);
  addPatch(m, "cottonV", VERT(true));
  addPatch(m, "cotton", (sh) => {
    Object.assign(sh.uniforms, u, OU);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
#define AO_K 0.85
${COMMON}
uniform sampler2D tJersey, tRib, tLoop, tBack, tChest, tDet, tFar; uniform vec3 uInk; uniform float uDet, uWear, uFar, uCm, uNor, uRough, uFr; varying vec2 vPr; vec2 cGx, cGy; float cRib, cInk, cVar, cWear, cRo = 0.0; vec3 cYarn, cDet;
float ink( sampler2D t, vec2 p ) { float f = textureGrad( t, clamp( p, 0.0, 1.0 ), cGx, cGy ).r, w = clamp( ( abs( dFdx( f ) ) + abs( dFdy( f ) ) ) * 0.75, 0.02, 0.5 ); vec2 q = step( vec2( 0.002 ), p ) * step( p, vec2( 0.998 ) );
  return q.x * q.y * smoothstep( 0.5 - w, 0.5 + w, f ); }`)
      .replace("#include <map_fragment>", `#include <map_fragment>
  cM = vT * uM; cPx = 0.5 * ( length( dFdx( cM ) ) + length( dFdy( cM ) ) ); cFade = 1.0 - smoothstep( 0.00012, 0.00042, cPx );   // yarns as small as a pixel fade instead of sparkling
  cRib = smoothstep( 0.4, 0.6, vC.r ); cRel = texture2D( tRelief, vMapUv ).rgb; stitches( vMapUv );
  vec3 yJ = texture2D( tJersey, cM / 0.050, 0.4 ).rgb, yR = texture2D( tRib, cM / 0.066, 0.3 ).rgb, yL = texture2D( tLoop, cM / 0.040, 0.4 ).rgb;
  cYarn = mix( mix( yJ, yL, step( 0.5, vC.a ) ), yR, cRib );
${N ? `  // supplied jersey: knit columns upright, one column 0.77 mm; its own tone and relief strength. Further away only slubs and wash remain (no stripes, no grid)
  cDet = texture2D( tDet, cM / uCm, -0.3 ).rgb; vec3 fA = texture2D( tFar, cM / uCm ).rgb, fB = texture2D( tFar, vec2( cM.y, - cM.x ) / 0.27 + 0.37 ).rgb;
  float tone = ( ( cDet.r - 0.5 ) * uDet + ( fA.r - 0.5 + fB.r - 0.5 ) * uFr ) * ( 1.0 - cRib ); tone = mix( tone, ( cYarn.b - 0.52 ) * 2.0 * uTone, step( 0.5, vC.a ) ); tone += ( cYarn.b - 0.52 ) * 4.0 * cRib; cVar = 1.0; cRo = ( fA.g - 0.5 ) * uRough * ( 1.0 - cRib );
` : `  float slow = texture2D( tJersey, cM.yx / 0.37 ).b + texture2D( tJersey, cM / 0.91 + 0.3 ).b - 1.04; cVar = clamp( 1.0 + 5.0 * slow, 0.55, 1.35 );
  float tone = ( cYarn.b - 0.52 ) * 2.0 * uTone * mix( mix( 0.35, 1.0, cFade ), 1.0, cRib );
  // supplied cotton set: weave close by; from further away its slubs stay readable instead of averaging out to a flat tone
  cDet = texture2D( tDet, cM / 0.26 ).rgb; cDet.r += 0.6 * ( texture2D( tDet, cM.yx / 0.61 + 0.37 ).r - 0.5 );
  tone += ( cDet.r - 0.5 ) * uDet * mix( uFar, 1.0, cFade ) * ( 1.0 - cRib ); tone += ( cYarn.b - 0.52 ) * 2.0 * cRib;
`}  // wash: raised folds and edges lose a little dye, deep folds keep it (from the shape of the cloth, not from any light)
  cWear = ( vC.g - 0.5 ) * 2.0; diffuseColor.rgb *= 1.0 + uWear * ( cWear > 0.0 ? cWear : 0.5 * cWear ) * ( 1.0 + 1.5 * ( cDet.r - 0.5 ) );
  diffuseColor.rgb *= 1.0 + tone;
  diffuseColor.rgb *= 1.0 - 0.10 * cHole;
  diffuseColor.rgb *= 1.0 - 0.22 * cNear * exp( -sq( cSide / ( uTh.y * 2.4 ) ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, uThread, cThread );
  cGx = dFdx( vPr ); cGy = dFdy( vPr ); { float iA = ink( tChest, vPr - vec2( 10.0, 0.0 ) ), iB = ink( tBack, vPr ); cInk = vPr.x > 5.0 ? iA : iB; if ( dot( cGx, cGx ) + dot( cGy, cGy ) > 0.02 ) cInk = 0.0; }
  cInk *= clamp( 0.955 + 0.8 * tone, 0.0, 1.0 );                                       // the ink sits on the yarns, a little fabric shows between them
  diffuseColor.rgb = mix( diffuseColor.rgb, uInk * ( 1.0 + 0.35 * tone ), cInk );`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = mix( clamp( cRel.b + cRo, 0.5, 1.0 ), 0.80, cInk );`)
      .replace("#include <normal_fragment_maps>", `
  { gInit( normal ); vec3 gx = gOf( cM.x ), gy = gOf( cM.y ), g; vec2 y = ${N ? "( mix( ( cDet.gb - 0.5 ) * uNor, ( cYarn.rg - 0.5 ) * 4.0 * uYarn, max( cRib, step( 0.5, vC.a ) ) * mix( 0.6, 1.0, cFade ) ) ) * ( 1.0 - 0.5 * cInk ) * ( 1.0 - 0.8 * cThread * cNear )" : "( cYarn.rg - 0.5 ) * 4.0 * uYarn * mix( cVar, 1.0, cRib ) * mix( mix( 0.12, 1.0, cFade ), mix( 0.6, 1.0, cFade ), cRib ) * ( 1.0 - 0.35 * cInk ) * ( 1.0 - 0.8 * cThread * cNear ) + ( cDet.gb - 0.5 ) * 0.5 * mix( 0.25, 1.0, cFade ) * ( 1.0 - cRib ) * ( 1.0 - 0.6 * cInk )"}, r = ( cRel.rg - 0.5 ) * 3.0 * uRelief;
    g = ( y.x + r.x ) * gx + ( y.y + r.y ) * gy;${THREAD_N}
    normal = normalize( normal - gLim( g ) ); }`)
      .replace("#include <aomap_fragment>", AO);
  });
  return m;
}

export function denimMaterial(renderer, base, mpu) {
  const { map, ...f } = fitted(renderer, base, "jeans"), L = (n, o) => loadTex(`${base}/tex/${n}.webp`, o, renderer);
  const m = new THREE.MeshPhysicalMaterial({ name: "AML_Denim", map, color: 0xffffff, roughness: 1, metalness: 0, specularIntensity: 0.35, sheen: 0.06, sheenRoughness: 0.9, sheenColor: new THREE.Color(0.3, 0.34, 0.4) });
  const u = m.userData.u = { ...f, tTwill: { value: L("tile_twill") }, tTw: { value: L("tile_twill_tone") }, tDet: { value: L(NEW ? "detail_denim2" : "detail_denim") }, tFar: { value: L("detail_denim_far") }, uDm: { value: 0.288 }, uNor: { value: 1 }, uRough: { value: 0.5 }, uFr: { value: 0.07 }, uTwill: { value: 0 }, uDet: { value: 0.75 }, uFar: { value: 1.9 }, uBlue: { value: new THREE.Vector3(1.24, 1.12, 1.00) }, uM: { value: mpu }, uThread: { value: new THREE.Color(0.225, 0.160, 0.088) }, uTh: { value: new THREE.Vector2(0.0030, 0.00031) },
    uAo: { value: 1 }, uTone: { value: 0.95 }, uYarn: { value: 0.5 }, uRelief: { value: 1.0 }, uStitch: { value: 0.85 }, uPale: { value: 0.21 } };
  lab("D", u, m);
  addPatch(m, "denimV", VERT(false));
  addPatch(m, "denim", (sh) => {
    Object.assign(sh.uniforms, u, OU);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
#define AO_K 0.62
${COMMON}
uniform sampler2D tTwill, tTw, tDet, tFar; uniform vec3 uBlue; uniform float uPale, uDet, uFar, uDm, uNor, uRough, uFr, uTwill; float dBtn, dCloth, dRo = 0.0; vec3 cYarn; vec2 dSl = vec2( 0.0 );`)
      .replace("#include <map_fragment>", `#include <map_fragment>
  cM = vT * uM; cPx = 0.5 * ( length( dFdx( cM ) ) + length( dFdy( cM ) ) ); cFade = 1.0 - smoothstep( 0.00012, 0.00042, cPx );   // yarns as small as a pixel fade instead of sparkling
  dBtn = step( 0.5, vC.r ); dCloth = ( 1.0 - dBtn ) * step( 0.5, vC.a ); cRel = texture2D( tRelief, vMapUv ).rgb; stitches( vMapUv ); cThread *= 1.0 - dBtn;
  cYarn = texture2D( tTwill, cM / 0.102, 0.5 ).rgb;
${NEW ? `  // supplied denim: one 3/1 twill at its true size (26 yarns per cm: the photo covers 0.69 m, this cut-out 0.288 m); pale cross threads come from its own tone
  vec3 dd = texture2D( tDet, cM / uDm, -0.3 ).rgb, dA = texture2D( tFar, cM / uDm ).rgb, dB = texture2D( tFar, cM.yx / 0.67 + 0.41 ).rgb; float tw = mix( dd.r - 0.5, ( texture2D( tTw, cM / 0.110 ).r - 0.54 ) * 4.0, uTwill );
  float tone = ( tw * uDet + ( dA.r - 0.5 + 0.7 * ( dB.r - 0.5 ) ) * uFr ) * dCloth, pale = uPale * ( 0.30 + 0.9 * clamp( tw + 0.5 * ( dA.r - 0.5 ), -0.3, 0.6 ) ) * dCloth;
  dRo = ( dA.g - 0.5 ) * uRough * dCloth; dSl = mix( ( dd.gb - 0.5 ) * uNor, ( cYarn.rg - 0.5 ) * 0.75 * uNor, uTwill );
` : `  float tone = ( texture2D( tTw, cM / 0.102, 0.5 ).r - 0.57 ) * 2.0 * uTone * dCloth * mix( 0.4, 1.0, cFade ), pale = mix( 0.22, cYarn.b, mix( 0.35, 1.0, cFade ) ) * uPale * dCloth;
  // supplied denim set: real weave and slubs at true size, kept readable from further away
  float dd = texture2D( tDet, cM / 0.187 ).r - 0.5; dd += 0.5 * ( texture2D( tDet, cM / 0.313 + 0.41 ).r - 0.5 ); tone += dd * uDet * mix( uFar, 1.0, cFade ) * dCloth;
`}  diffuseColor.rgb *= mix( vec3( 1.0 ), uBlue, dCloth );
  diffuseColor.rgb *= max( 0.2, 1.0 + tone );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.30, 0.36, 0.43 ), pale );
  diffuseColor.rgb *= 1.0 - 0.35 * cHole;
  diffuseColor.rgb *= 1.0 - 0.22 * cNear * exp( -sq( cSide / ( uTh.y * 2.2 ) ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, uThread * ( 1.0 + 0.3 * tone ), cThread );`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp( cRel.b + dRo, 0.4, 1.0 );")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = dBtn;")
      .replace("#include <normal_fragment_maps>", `
  { gInit( normal ); vec3 gx = gOf( cM.x ), gy = gOf( cM.y ), g; vec2 y = ${NEW ? "dSl" : "( cYarn.rg - 0.5 ) * 4.0 * uYarn * mix( 0.10, 1.0, cFade )"} * dCloth * ( 1.0 - 0.8 * cThread * cNear ), r = ( cRel.rg - 0.5 ) * 3.0 * uRelief * ( 1.0 - dBtn );
    g = ( y.x + r.x ) * gx + ( y.y + r.y ) * gy;${THREAD_N.replace("* cNear; }", "* cNear * ( 1.0 - dBtn ); }")}
    normal = normalize( normal - gLim( g ) ); }`)
      .replace("#include <aomap_fragment>", AO);
  });
  return m;
}

export function maxAnisotropy(root, renderer) {
  const a = renderer.capabilities.getMaxAnisotropy();
  root.traverse((o) => { for (const k of ["map", "normalMap"]) if (o.material?.[k]) o.material[k].anisotropy = a; });
}
