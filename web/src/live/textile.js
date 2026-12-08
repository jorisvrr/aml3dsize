// Fabrics of the outfit: fitted maps for this model's UVs (colour, seam relief, roughness, stitch rows) + yarn-level tiles
// at true size. Authored in aml-hoodie-render/live/tools/20..22; source maps in aml-hoodie-render/live/materials.
//   *_base    dye, wash and wear; no light, no shadow
//   *_relief  R,G slope of the construction (turned edges, puckers, stitch grooves), B roughness
//   *_stitch  R side offset from the row (+-4 mm), (G,B) angle = length along the row (8 stitches per turn), length = row here
//   tile_*    R,G slope of the yarns, B yarn tone (twill: pale weft; its tone is a separate map)
// Print = separate layer on its own UV set. Vertex data: color = rib (jeans: button), -, ambient occlusion, inside (jeans: 0 = patch).
import * as THREE from "three";
import { v, hasAsset } from "./asset.js";
import { OU, OCC_PARS, on as liveShadow } from "./contact.js";

// every picture this material uses has arrived. One that failed is asked for again (a fresh request in its place) and this attempt waits
// for that one: it succeeds if the picture now loads, and fails (the page offers "Try again") if not. Until 8 Dec 2026 the attempt failed
// at once: a picture that failed while the network was down had its fresh request fail too, so the first "Try again" always failed.
let retries = 0;
export function texturesReady(m) {
  const slots = [[m, "map"], ...Object.values(m.userData?.u || {}).map((x) => [x, "value"])].filter(([o, k]) => o?.[k]?.isTexture && o[k].userData?.ready);
  return Promise.all(slots.map(([o, k]) => o[k].userData.ready.catch((e) => { const t = o[k], u0 = t.userData.url.split("?")[0], n = t.userData.rebuild ? t.userData.rebuild() : loadTex(`${u0}?retry=${++retries}`, t.userData.opts, t.userData.renderer); /* a new address: the browser keeps a failed picture for its old one */ for (const [o2, k2] of slots) if (o2[k2] === t) o2[k2] = n; if (m.map === n) m.needsUpdate = true; return n.userData.ready; })));
}

// Every picture the materials under `root` use, sent to the GPU one at a time (performance phase 2.5, 8 Dec 2026): the same upload
// three.js otherwise does inside the first frame that draws them (renderer.initTexture is that code), but each in its own task, so the
// page keeps answering between them instead of stopping for all of them at once. Pictures not loaded yet, and render targets, are left
// to three.js as before.
const nextTask = () => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); }));
// visibleOnly: only what is shown (the scene at start: not the hidden parts of the character); a garment being prepared out of sight: all of it
export async function uploadTextures(renderer, root, visibleOnly = false) {
  const set = new Set(), add = (m) => { for (const k in m) if (m[k]?.isTexture) set.add(m[k]); for (const u of Object.values(m.userData?.u || {})) if (u?.value?.isTexture) set.add(u.value); };
  root[visibleOnly ? "traverseVisible" : "traverse"]((o) => { for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) add(m); if (o.customDepthMaterial) add(o.customDepthMaterial); });
  for (const t of set) {
    if (t.isRenderTargetTexture || !(t.version > 0) || renderer.properties.get(t).__version === t.version) continue;
    renderer.initTexture(t); await nextTask();
  }
}

export function addPatch(material, key, fn) {
  const ud = material.userData;
  ud.patches = ud.patches || {};
  ud.patches[key] = fn;
  material.onBeforeCompile = (sh) => { for (const f of Object.values(ud.patches)) f(sh); };
  material.customProgramCacheKey = () => material.name + ":" + Object.keys(ud.patches).sort().join("+");
  material.needsUpdate = true;
}

const cache = new Map();
// Several small tiling pictures in one texture array (one texture unit instead of one each): the hoodie's knit tiles (jersey, rib, loop)
// and its far detail. Each layer is the picture at `size` (the 512 px loop tile is drawn at 1024), flipped like a loaded picture.
const arrays = new Map();
function tileArray(base, names, size, renderer, attempt = 0) {
  const key = `${base}|${names}`; if (!attempt && arrays.has(key)) return arrays.get(key);
  const t = new THREE.DataArrayTexture(new Uint8Array(size * size * 4 * names.length), size, size, names.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const layer = (n, i) => new Promise((ok, bad) => {
    const im = new Image(); im.crossOrigin = "anonymous"; im.onerror = () => bad(new Error(`${base}/tex/${n}.webp did not load`));
    im.onload = () => { const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high";
      g.translate(0, size); g.scale(1, -1); g.drawImage(im, 0, 0, size, size); t.image.data.set(g.getImageData(0, 0, size, size).data, i * size * size * 4); ok(); };
    const u = v(`${base}/tex/${n}.webp`); im.src = attempt ? `${u}${u.includes("?") ? "&" : "?"}retry=${attempt}` : u;
  });
  const ready = Promise.all(names.map(layer)).then(() => { t.needsUpdate = true; }); ready.catch(() => {});
  t.userData.ready = ready; t.userData.url = key; t.userData.rebuild = () => { const n = tileArray(base, names, size, renderer, ++retries); arrays.set(key, n); return n; };
  arrays.set(key, t); return t;
}

// every texture made through this module (for the GPU trim: trim.js releases the ones no shown product uses)
export const knownTextures = () => [...cache.values(), ...arrays.values()];

// KTX2 / Basis Universal trial (performance phase 3; ?ktx2=uastc | etc1s, off by default): a picture that has a KTX2 version
// (public/live/ktx2/<mode>/<name>.ktx2, scripts/perf/ktx2-encode.mjs: same resolution, flipped there where the page flips, mipmaps made
// there) is transcoded in a worker to a format this GPU reads compressed (ASTC, BC7, ETC2, ...) and stays compressed in GPU memory.
// If it cannot be loaded, the WebP is used after all (decoded to the same texture object, mipmaps made on the GPU as before).
// Rejected as default (download 5-8x the WebP, block compression bends the stitch data; docs/perf/phase3): only in a build or dev server
// started with VITE_KTX2_TRIAL=1, otherwise left out of the bundle entirely. The KTX2 files and the transcoder are in web/archive/live.
const KTX = import.meta.env.VITE_KTX2_TRIAL === "1" && ["uastc", "etc1s"].includes(new URLSearchParams(location.search).get("ktx2")) ? new URLSearchParams(location.search).get("ktx2") : null;
let ktx2Loader = null;
export const ktx2Stats = { n: 0, ms: 0, formats: {}, failed: 0 };
// &ktx2skip=stitch,print_back: maps (name contains one of these) that stay on the original picture, to judge the formats per map
const KTX_SKIP = (new URLSearchParams(location.search).get("ktx2skip") || "").split(",").filter(Boolean);
if (KTX) globalThis.__ktx2 = ktx2Stats;   // read by scripts/perf/gpu-textures.mjs
// the loader is only fetched with ?ktx2 (not part of the default bundle)
function ktx2(renderer) {
  return (ktx2Loader ||= import("three/examples/jsm/loaders/KTX2Loader.js").then(({ KTX2Loader }) => { const L = new KTX2Loader().setTranscoderPath("/live/basis/").detectSupport(renderer); L.setWorkerLimit(2); return L; }));
}
function loadKtx2(url, k, { srgb, repeat }, renderer) {
  const t = new THREE.CompressedTexture([], 1, 1); let ok, bad; const ready = new Promise((a, b) => { ok = a; bad = b; }); ready.catch(() => {});
  t.userData.ready = ready; t.userData.url = url; t.userData.ktx2 = k; t.userData.opts = { srgb, repeat, flipY: false }; t.userData.renderer = renderer;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false;
  const t0 = performance.now();
  const fallback = () => {   // the WebP's pixels into this texture (RGBA, flipped as the page would, GPU mipmaps)
    ktx2Stats.failed++; const im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d", { willReadFrequently: true }); if (t.userData.flipWebp) { g.translate(0, c.height); g.scale(1, -1); } g.drawImage(im, 0, 0);
      Object.assign(t, { mipmaps: [{ data: new Uint8Array(g.getImageData(0, 0, c.width, c.height).data.buffer), width: c.width, height: c.height }], image: { width: c.width, height: c.height }, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      t.needsUpdate = true; ok(); };
    im.onerror = () => { cache.delete(url); bad(new Error(`${url} did not load`)); }; im.src = v(url);
  };
  ktx2(renderer).then((L) => L.load(k, (c) => {
    Object.assign(t, { mipmaps: c.mipmaps, image: c.image, format: c.format, type: c.type, minFilter: c.mipmaps.length > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
    ktx2Stats.n++; ktx2Stats.ms += performance.now() - t0; ktx2Stats.formats[c.format] = (ktx2Stats.formats[c.format] || 0) + 1;
    c.dispose?.(); t.needsUpdate = true; ok();
  }, undefined, fallback), fallback);
  return t;
}

export function loadTex(url, { srgb = false, repeat = true, flipY = true } = {}, renderer) {
  if (cache.has(url)) return cache.get(url);
  if (KTX && !url.includes("retry=")) { const k = url.replace(/\/tex\/([^/?]+)\.webp(\?.*)?$/, `/ktx2/${KTX}/$1.ktx2`); if (k !== url && hasAsset(k) && !KTX_SKIP.some((n) => k.includes(n))) { const t = loadKtx2(url, k, { srgb, repeat }, renderer); t.userData.flipWebp = flipY; cache.set(url, t); return t; } }
  let ok, bad; const ready = new Promise((a, b) => { ok = a; bad = b; }); ready.catch(() => {});
  const t = new THREE.TextureLoader().load(url, () => ok(), undefined, () => { cache.delete(url); bad(new Error(`${url} did not load`)); });
  t.userData.ready = ready; t.userData.url = url; t.userData.opts = { srgb, repeat, flipY }; t.userData.renderer = renderer;                       // resolves once the picture is there (garment switch: nothing is shown untextured)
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

// Prints placed in the sewing pattern (collection garments): uPA = ( panel base, centre x, top y, width ) in metres, uPB = ( height / width,
// mirror, on, artwork 0 | 1 ), uPR = turn of each print (radians, counter-clockwise as seen from outside), uPC = the part of the artwork
// used ( u0, v0, u1, v1 in texture uv, v up; default the whole picture), so two parts of one artwork can be placed apart. Two print textures at most
// (the 16 texture units of a phone leave no room for more). vPr = ( panel base + pattern x, 1 - pattern y ).
const SLOT = `uniform sampler2D tBack, tChest; uniform vec4 uPA[ 4 ], uPB[ 4 ], uPC[ 4 ], uPR; uniform vec3 uInk; varying vec2 vPr; vec2 cGx, cGy; float cInk;
float ink( sampler2D t, vec2 p ) { float f = textureGrad( t, clamp( p, 0.0, 1.0 ), cGx, cGy ).r, w = clamp( ( abs( dFdx( f ) ) + abs( dFdy( f ) ) ) * 0.75, 0.02, 0.5 ); vec2 q = step( vec2( 0.002 ), p ) * step( p, vec2( 0.998 ) );
  return q.x * q.y * smoothstep( 0.5 - w, 0.5 + w, f ); }
float slot( vec4 A, vec4 B, vec4 C, float R ) {
  if ( B.z < 0.5 || abs( vPr.x - A.x ) > 1.0 ) return 0.0;
  float hh = A.w * B.x, c = cos( R ), s = sin( R ); vec2 d = vec2( vPr.x - A.x - A.y, 1.0 - vPr.y - A.z + 0.5 * hh ), r = vec2( c * d.x + s * d.y, - s * d.x + c * d.y );
  vec2 p = vec2( B.y * r.x / A.w + 0.5, 0.5 + r.y / hh ); vec2 gx = cGx, gy = cGy, cs = C.zw - C.xy;
  cGx = cs * vec2( B.y * ( c * gx.x - s * gx.y ) / A.w, ( - s * gx.x - c * gx.y ) / hh ); cGy = cs * vec2( B.y * ( c * gy.x - s * gy.y ) / A.w, ( - s * gy.x - c * gy.y ) / hh );
  vec2 q = step( vec2( 0.0 ), p ) * step( p, vec2( 1.0 ) ); p = C.xy + clamp( p, 0.0, 1.0 ) * cs;
  float i = q.x * q.y * ( B.w < 0.5 ? ink( tChest, p ) : ink( tBack, p ) ); cGx = gx; cGy = gy; return i; }`;
const AO = `#include <aomap_fragment>
  reflectedLight.indirectSpecular = clamp( reflectedLight.indirectSpecular, 0.0, 64.0 );   // on some GPUs one channel of the environment reflection comes out NaN / negative on single pixels (a black dot on light cloth)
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

const R1 = (name) => name === "hoodie_r1" || /^(tee|ls|sweat)_r/.test(name);   // the build_r hoodie and the collection garments made the same way
export function cottonMaterial(renderer, base, mpu, name = "hoodie") {
  const { map, ...f } = fitted(renderer, base, name), L = (n, o) => loadTex(`${base}/tex/${n}.webp`, o, renderer);
  const m = new THREE.MeshPhysicalMaterial({ name: "AML_Cotton", map, color: R1(name) ? new THREE.Color(0.104, 0.104, 0.105) : new THREE.Color(0.125, 0.125, 0.125), roughness: 1, metalness: 0, specularIntensity: 0.35, sheen: 0.1, sheenRoughness: 0.85, sheenColor: new THREE.Color(0.12, 0.12, 0.122), envMapIntensity: 1 });
  const u = m.userData.u = {
    ...f, tKnit: { value: tileArray(base, ["tile_jersey", "tile_rib", "tile_loop", "detail_cotton_far"], 1024, renderer) }, tDet: { value: L(R1(name) && NEW ? "detail_cotton2" : "detail_cotton") }, uCm: { value: 0.146 }, uNor: { value: 0.8 }, uRough: { value: 0.35 }, uFr: { value: 0.075 }, uDet: { value: name === "hoodie_r1" && NEW ? 1.5 : 0.36 }, uWear: { value: name === "hoodie_r1" ? 0.55 : 0 }, uFar: { value: 2.6 },
    tBack: { value: L("print_back", { repeat: false }) }, tChest: { value: L("print_chest", { repeat: false }) },
    // collection garments: up to four prints placed in the sewing pattern (setPrints)
    uPA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(-1, 0, 0, 1)) }, uPB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(1, 1, 0, 0)) }, uPC: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 1)) }, uPR: { value: new THREE.Vector4() },
    uM: { value: mpu, base }, uInk: { value: new THREE.Color(0.60, 0.592, 0.565) }, uThread: { value: new THREE.Color(0.030, 0.0296, 0.030) }, uTh: { value: new THREE.Vector2(0.0026, 0.00026) },
    uAo: { value: 1 }, uTone: { value: 1.0 }, uYarn: { value: 0.55 }, uRelief: { value: 1.0 }, uStitch: { value: 0.9 },
  };
  const N = R1(name) && NEW; lab("C", u, m); m.userData.renderer = renderer;
  addPatch(m, "cottonV", VERT(true));
  addPatch(m, "cotton", (sh) => {
    Object.assign(sh.uniforms, u, OU);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
#define AO_K 0.85
${COMMON}
uniform sampler2D tDet; uniform highp sampler2DArray tKnit; uniform float uDet, uWear, uFar, uCm, uNor, uRough, uFr; float cRib, cVar, cWear, cRo = 0.0; vec3 cYarn, cDet;
${SLOT}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
  cM = vT * uM; cPx = 0.5 * ( length( dFdx( cM ) ) + length( dFdy( cM ) ) ); cFade = 1.0 - smoothstep( 0.00012, 0.00042, cPx );   // yarns as small as a pixel fade instead of sparkling
  cRib = smoothstep( 0.4, 0.6, vC.r ); cRel = texture2D( tRelief, vMapUv ).rgb; stitches( vMapUv );
  vec3 yJ = texture( tKnit, vec3( cM / 0.050, 0.0 ), 0.4 ).rgb, yR = texture( tKnit, vec3( cM / 0.066, 1.0 ), 0.3 ).rgb, yL = texture( tKnit, vec3( cM / 0.040, 2.0 ), 0.4 ).rgb;
  cYarn = mix( mix( yJ, yL, step( 0.5, vC.a ) ), yR, cRib );
${N ? `  // supplied jersey: knit columns upright, one column 0.77 mm; its own tone and relief strength. Further away only slubs and wash remain (no stripes, no grid)
  cDet = texture2D( tDet, cM / uCm, -0.3 ).rgb; vec3 fA = texture( tKnit, vec3( cM / uCm, 3.0 ) ).rgb, fB = texture( tKnit, vec3( vec2( cM.y, - cM.x ) / 0.27 + 0.37, 3.0 ) ).rgb;
  float tone = ( ( cDet.r - 0.5 ) * uDet + ( fA.r - 0.5 + fB.r - 0.5 ) * uFr ) * ( 1.0 - cRib ); tone = mix( tone, ( cYarn.b - 0.52 ) * 2.0 * uTone, step( 0.5, vC.a ) ); tone += ( cYarn.b - 0.52 ) * 4.0 * cRib; cVar = 1.0; cRo = ( fA.g - 0.5 ) * uRough * ( 1.0 - cRib );
` : `  float slow = texture( tKnit, vec3( cM.yx / 0.37, 0.0 ) ).b + texture( tKnit, vec3( cM / 0.91 + 0.3, 0.0 ) ).b - 1.04; cVar = clamp( 1.0 + 5.0 * slow, 0.55, 1.35 );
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
  cGx = dFdx( vPr ); cGy = dFdy( vPr ); if ( vPr.x < 15.0 ) { float iA = ink( tChest, vPr - vec2( 10.0, 0.0 ) ), iB = ink( tBack, vPr ); cInk = vPr.x > 5.0 ? iA : iB; if ( dot( cGx, cGx ) + dot( cGy, cGy ) > 0.02 ) cInk = 0.0; }
  else { cInk = max( max( slot( uPA[ 0 ], uPB[ 0 ], uPC[ 0 ], uPR.x ), slot( uPA[ 1 ], uPB[ 1 ], uPC[ 1 ], uPR.y ) ), max( slot( uPA[ 2 ], uPB[ 2 ], uPC[ 2 ], uPR.z ), slot( uPA[ 3 ], uPB[ 3 ], uPC[ 3 ], uPR.w ) ) ); if ( dot( cGx, cGx ) + dot( cGy, cGy ) > 0.0004 ) cInk = 0.0; }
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

// Colourways of the same cotton material (same mesh, same prints): only colours and wash change. "black" is the approved look, unchanged.
// "grey": heather grey fleece with a white print (from the supplied product photos; colours matched by eye, not measured).
export const LOOKS = {
  black: { color: [0.104, 0.104, 0.105], sheen: [0.12, 0.12, 0.122], ink: [0.60, 0.592, 0.565], thread: [0.030, 0.0296, 0.030], wear: 0.55 },
  green: { color: [0.0626, 0.2766, 0.186], sheen: [0.10, 0.16, 0.14], ink: [1.35, 0.50, 0.005], thread: [0.020, 0.090, 0.060], wear: 0.35 },   // deep green, golden-orange print (three-product picture + green back picture)
  grey: { color: [2.55, 2.55, 2.53], sheen: [0.45, 0.45, 0.45], ink: [1.0, 1.0, 0.99], thread: [0.30, 0.30, 0.30], wear: 0.10 },
  // T-shirts and long sleeves (development preview, plain until the prints exist). Colours by eye from the product photos, not measured.
  white: { color: [5.6, 5.6, 5.45], sheen: [0.55, 0.55, 0.54], ink: [0.55, 0.55, 0.55], thread: [0.80, 0.80, 0.78], wear: 0.0 },
  blackJersey: { color: [0.085, 0.085, 0.088], sheen: [0.10, 0.10, 0.10], ink: [0.60, 0.60, 0.60], thread: [0.03, 0.03, 0.03], wear: 0.15 },
  taupe: { color: [2.05, 1.62, 1.28], sheen: [0.32, 0.28, 0.24], ink: [0.35, 0.05, 0.05], thread: [0.45, 0.36, 0.28], wear: 0.05 },
  blue: { color: [2.35, 3.05, 3.85], sheen: [0.35, 0.40, 0.46], ink: [0.35, 0.05, 0.05], thread: [0.55, 0.68, 0.82], wear: 0.05 },
  // final colourways, measured against the original AML product photos (source/collection/references): flat, evenly lit areas of the
  // front, compared with the same area of the browser picture (web/scripts/colour-match.mjs). Ink: the print colour in the same photos.
  // Measured: flat front patch, same place in the browser picture; the approved black hoodie renders ~10 % darker than its own photo in this
  // light, so every colour is matched to that same ratio (all products stay consistent with the approved one). Rounds: colour-match.py.
  frost: { color: [3.40, 4.54, 9.80], sheen: [0.40, 0.45, 0.55], ink: [0.130, 0.0039, 0.0052], thread: [0.62, 0.72, 0.92], wear: 0.05 },      // Washed Frost, ink burgundy
  portabella: { color: [1.77, 1.18, 1.08], sheen: [0.30, 0.25, 0.24], ink: [0.07, 0.006, 0.005], thread: [0.40, 0.31, 0.28], wear: 0.05 },   // Washed Portabella
  opticWhite: { color: [12.1, 12.5, 12.7], sheen: [0.55, 0.55, 0.55], ink: [0.45, 0.45, 0.45], thread: [0.85, 0.85, 0.85], wear: 0.0 },     // Optic White
  // black straight-leg sweatpants: matte black knit (measuring-diagram photo), golden-orange tiger as on the green hoodie (same reference ink)
  sweatBlack: { color: [0.088, 0.088, 0.091], sheen: [0.085, 0.085, 0.088], ink: [1.35, 0.50, 0.005], thread: [0.025, 0.025, 0.026], wear: 0.05 },
  jetBlack: { color: [0.101, 0.096, 0.096], sheen: [0.10, 0.10, 0.10], ink: [0.30, 0.30, 0.30], thread: [0.03, 0.03, 0.03], wear: 0.05 },   // Jet Black
};
// Prints of one product on a collection garment: [{ art, panel: "F" | "B" | "SL" | "SR", cx, top, width (m, size-M pattern), aspect, mirror,
// rot, crop: [u0, v0, u1, v1] the part of the artwork used (width / aspect then describe that part) }], at most
// two different artworks (the material's two print textures). art = a print file in /live/tex (white artwork on black, as print_chest /
// print_back). The hoodie keeps its own fixed prints (its own coordinates; this is not used for it).
const PANEL = { F: 20, B: 30, SL: 40, SR: 50, FL: 60, BL: 70, FR: 80, BR: 90 }, ASPECT = { print_chest: 1008 / 1512, print_back: 1206 / 1848 };
export function setPrints(m, prints = []) {
  const u = m?.userData?.u; if (!u) return false; const base = u.uM.base, arts = [...new Set(prints.map((p) => p.art))].slice(0, 2);
  arts.forEach((a, i) => { (i ? u.tBack : u.tChest).value = loadTex(`${base}/tex/${a}.webp`, { repeat: false }, m.userData.renderer); });
  for (let i = 0; i < 4; i++) {
    const p = prints[i], A = u.uPA.value[i], B = u.uPB.value[i];
    if (!p || !arts.includes(p.art)) { B.z = 0; u.uPR.value.setComponent(i, 0); continue; }
    A.set(PANEL[p.panel], p.cx, p.top, p.width); B.set(p.aspect || ASPECT[p.art] || 1, p.mirror ? -1 : 1, 1, arts.indexOf(p.art)); u.uPR.value.setComponent(i, p.rot || 0); u.uPC.value[i].set(...(p.crop || [0, 0, 1, 1]));
  }
  return true;
}

export function setLook(m, name) {
  const L = LOOKS[name]; if (!L || !m?.userData?.u) return false; const u = m.userData.u;
  m.color.setRGB(...L.color); m.sheenColor.setRGB(...L.sheen); u.uInk.value.setRGB(...L.ink); u.uThread.value.setRGB(...L.thread); u.uWear.value = L.wear; lab("C", u, m); return true;
}

// opts (AML washed black denim, collection trousers): name of its fitted maps, prints: true (the hand-sewn tiger patches), blue / paleC /
// pale: the dye (the blue jeans keep their values); detail / detailM: another weave tile and its real size in metres
// (detail_denim6: Poly Haven "Denim Fabric 06", 25.4 cm, tools/denim6_tile.py)
export function denimMaterial(renderer, base, mpu, opts = {}) {
  const PR = !!opts.prints, { map, ...f } = fitted(renderer, base, opts.name || "jeans"), L = (n, o) => loadTex(`${base}/tex/${n}.webp`, o, renderer);
  const m = new THREE.MeshPhysicalMaterial({ name: "AML_Denim", map, color: 0xffffff, roughness: 1, metalness: 0, specularIntensity: 0.35, sheen: 0.06, sheenRoughness: 0.9, sheenColor: new THREE.Color(0.3, 0.34, 0.4) });
  const u = m.userData.u = { ...f, tTwill: { value: L("tile_twill") }, tTw: { value: L("tile_twill_tone") }, tDet: { value: L(opts.detail ? (small() ? `${opts.detail}_1k` : opts.detail) : NEW ? "detail_denim2" : "detail_denim") }, tFar: { value: L("detail_denim_far") }, uDm: { value: opts.detailM ?? 0.288 }, uNor: { value: 1 }, uRough: { value: 0.5 }, uFr: { value: 0.07 }, uTwill: { value: 0 }, uDet: { value: 0.75 }, uFar: { value: 1.9 }, uBlue: { value: new THREE.Vector3(1.24, 1.12, 1.00) }, uM: { value: mpu }, uThread: { value: new THREE.Color(0.225, 0.160, 0.088) }, uTh: { value: new THREE.Vector2(0.0030, 0.00031) },
    uAo: { value: 1 }, uTone: { value: 0.95 }, uYarn: { value: 0.5 }, uRelief: { value: 1.0 }, uStitch: { value: 0.85 }, uPale: { value: opts.pale ?? 0.21 }, uPaleC: { value: new THREE.Color(...(opts.paleC || [0.30, 0.36, 0.43])) } };
  if (opts.blue) u.uBlue.value.set(...opts.blue);
  if (opts.thread) u.uThread.value.setRGB(...opts.thread);
  if (PR) Object.assign(u, { tBack: { value: L("print_back", { repeat: false }) }, tChest: { value: L("print_chest", { repeat: false }) }, uPA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(-1, 0, 0, 1)) }, uPB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(1, 1, 0, 0)) }, uPC: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 1)) }, uPR: { value: new THREE.Vector4() }, uInk: { value: new THREE.Color(...(opts.ink || [0.8, 0.79, 0.76])) }, uM: { value: mpu, base } });
  if (opts.name) m.name = `AML_Denim_${opts.name}`;
  m.userData.renderer = renderer;
  lab("D", u, m);
  addPatch(m, "denimV", VERT(PR));
  addPatch(m, "denim", (sh) => {
    Object.assign(sh.uniforms, u, OU);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
#define AO_K 0.62
${COMMON}
${PR ? SLOT : ""}
uniform sampler2D tTwill, tTw, tDet, tFar; uniform vec3 uBlue, uPaleC; uniform float uPale, uDet, uFar, uDm, uNor, uRough, uFr, uTwill; float dBtn, dCloth, dRo = 0.0; vec3 cYarn; vec2 dSl = vec2( 0.0 );`)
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
  diffuseColor.rgb = mix( diffuseColor.rgb, uPaleC, pale );
  diffuseColor.rgb *= 1.0 - 0.35 * cHole;
  diffuseColor.rgb *= 1.0 - 0.22 * cNear * exp( -sq( cSide / ( uTh.y * 2.2 ) ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, uThread * ( 1.0 + 0.3 * tone ), cThread );${PR ? `
  // hand-sewn patches: the printed tiger sits on the cloth, a little of the twill shows through, worn like the rest
  cGx = dFdx( vPr ); cGy = dFdy( vPr ); cInk = max( max( slot( uPA[ 0 ], uPB[ 0 ], uPC[ 0 ], uPR.x ), slot( uPA[ 1 ], uPB[ 1 ], uPC[ 1 ], uPR.y ) ), max( slot( uPA[ 2 ], uPB[ 2 ], uPC[ 2 ], uPR.z ), slot( uPA[ 3 ], uPB[ 3 ], uPC[ 3 ], uPR.w ) ) );
  if ( dot( cGx, cGx ) + dot( cGy, cGy ) > 0.0004 ) cInk = 0.0; cInk *= clamp( 0.93 + 0.9 * tone, 0.0, 1.0 );
  diffuseColor.rgb = mix( diffuseColor.rgb, uInk * ( 1.0 + 0.4 * tone ), cInk );` : ""}`)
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
