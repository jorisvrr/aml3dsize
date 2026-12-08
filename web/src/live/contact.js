// Live shadows. Nothing here is painted into a texture: both parts are worked out from the shape on screen, every frame.
//   1 key light: sharp where two surfaces touch, softer the further the shadow-maker is away (as under a large soft box)
//   2 room light (fill + soft boxes): blocked in narrow gaps, measured from a depth picture of the moving cloth
// ?shadow=before: the shadows up to 3 Dec 2026.   ?soft=size,search,max,bias  ?occ=radius,strength,up,power,direct  (tests only)
// ?ks=lit (test only, phase 3): no soft filter where the blocker search finds nothing. -8 % GPU, but it changes the fine contact lines
// (hem, pocket, cuff creases; up to 0.11 % of pixels > 6 levels), so it is not used.
import * as THREE from "three";
import { PROXY_LAYER } from "./shadowproxy.js";

const Q = new URLSearchParams(location.search);
export const on = () => Q.get("shadow") !== "before" && Q.get("light") !== "before" && Q.get("light") !== "face";
const num = (k, d) => { const v = (Q.get(k) || "").split(","); return d.map((x, i) => (v[i] ? +v[i] : x)); };
export const SOFT = num("soft", [0.35, 0.050, 0.070, 0.0016]);   // light size (shadow edge per metre of distance), search radius m, widest edge m, offset m
export const OCC = num("occ", [0.12, 1.9, 0.8, 1.2, 0.15]);   // radius m, strength, share of light from above, contrast, part that also dims direct light

// --- 1. key light -------------------------------------------------------------------------------------------------------------------
const PCF = Q.get("pcf");   // tests: step = the hardware comparison's result, emulated; cost = one fetch per tap (the cost of hardware PCF, wrong image)
export function installSoftShadow(quality, span, depth) {
  const [NN, BB] = num("taps", quality.name === "mobile" ? [12, 9] : [24, 16]), N = NN, B = BB, f = (x) => x.toFixed(6);
  const src = THREE.ShaderChunk.shadowmap_pars_fragment, a = src.lastIndexOf("float getShadow("), end = src.indexOf("#endif\n", src.indexOf("return mix( 1.0, shadow, shadowIntensity );", a)), tail = src.lastIndexOf("}", end) + 1;
  if (src.includes("softDisc")) return;
  if (a < 0 || end < 0) return console.warn("soft key shadow: three.js shader text changed, plain shadow kept");
  const fn = `
  vec2 softDisc( int i, int n, float phi ) { float r = sqrt( ( float( i ) + 0.5 ) / float( n ) ), t = float( i ) * 2.399963229728653 + phi; return vec2( cos( t ), sin( t ) ) * r; }
  ${PCF === "cost" ? `float softTap( sampler2D m, vec2 size, vec2 uv, float z ) { return smoothstep( z - ${f(0.0007 / depth)}, z, texture2D( m, uv ).r ); }` : ""}
  ${PCF === "cost" ? "float softTap0" : "float softTap"}( sampler2D m, vec2 size, vec2 uv, float z ) { vec2 p = uv * size - 0.5, i = floor( p ), w = p - i; i = ( i + 0.5 ) / size; vec2 e = 1.0 / size;
    vec4 d = vec4( texture2D( m, i ).r, texture2D( m, i + vec2( e.x, 0.0 ) ).r, texture2D( m, i + vec2( 0.0, e.y ) ).r, texture2D( m, i + e ).r );
    d = ${PCF === "step" ? `step( vec4( z - ${f(0.00035 / depth)} ), d )` : `smoothstep( vec4( z - ${f(0.0007 / depth)} ), vec4( z ), d )`}; return mix( mix( d.x, d.y, w.x ), mix( d.z, d.w, w.x ), w.y ); }
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    shadowCoord.xyz /= shadowCoord.w;
    if ( any( lessThan( shadowCoord.xy, vec2( 0.0 ) ) ) || any( greaterThan( shadowCoord.xyz, vec3( 1.0 ) ) ) ) return 1.0;
    float phi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853, zr = shadowCoord.z - ${f(SOFT[3] / depth)};
    // slope of this surface as the light sees it (metres per metre), so a surface turned away from the light does not shade itself
    vec3 pl = ( shadowCoord.xyz ) * vec3( ${f(span)}, ${f(span)}, ${f(depth)} ), px = dFdx( pl ), py = dFdy( pl ); float det = px.x * py.y - px.y * py.x; vec2 sl = abs( det ) < 1e-14 ? vec2( 0.0 ) : vec2( py.y * px.z - px.y * py.z, px.x * py.z - py.x * px.z ) / det; float ll = length( sl ); sl *= min( 1.0, 10.0 / max( ll, 1e-4 ) ); float cone = 0.35 + 0.2 * min( ll, 10.0 );
    // who blocks the light here: something to the side only counts if it stands far enough above this spot to be inside the light's cone
    float n = 0.0, g = 0.0;
    for ( int i = 0; i < ${B}; i ++ ) { vec2 o = softDisc( i, ${B}, phi ); o *= length( o ) * ${f(SOFT[1])}; float r = length( o ), raw = ( zr - texture2D( shadowMap, shadowCoord.xy + o / ${f(span)} ).r ) * ${f(depth)} + dot( o, sl ), k = smoothstep( 0.0, 0.002, raw - 1.2 * r ); n += k; g += raw * k; }
    ${Q.get("ks") === "lit" ? "if ( n == 0.0 ) return 1.0;" : ""}
    float w = clamp( g / max( n, 0.01 ) * ${f(SOFT[0])} * 0.5, ${f((1.4 * span) / quality.shadowSize)}, ${f(SOFT[2])} ), s = 0.0;
    for ( int i = 0; i < ${N}; i ++ ) { vec2 o = softDisc( i, ${N}, phi ) * w; s += softTap( shadowMap, shadowMapSize, shadowCoord.xy + o / ${f(span)}, zr + ( dot( o, sl ) - length( o ) * cone ) * ${f(1 / depth)} ); }
    return mix( 1.0, s / ${N}.0, shadowIntensity );
  }`;
  THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, a) + fn.trim() + "\n" + src.slice(tail);
}

// --- 2. room light ------------------------------------------------------------------------------------------------------------------
export const OU = { tOcc: { value: null }, tOccZ: { value: null }, uOccR: { value: new THREE.Vector4(1, 1, 1, 1) }, uOccP: { value: new THREE.Vector2(1, 1) }, uOccOn: { value: 0 }, uOccD: { value: OCC[4] } };
// added to every material of the figure: how much of the room this spot can see (1 = all), read from the four nearest measured spots at the same depth
export const OCC_PARS = `
uniform highp sampler2D tOcc, tOccZ; uniform vec4 uOccR; uniform vec2 uOccP; uniform float uOccOn, uOccD;
float occLive( float vz ) { if ( uOccOn < 0.5 ) return 1.0; vec2 p = gl_FragCoord.xy * uOccR.zw - 0.5, i = floor( p ), w = p - i; float s = 0.0, t = 0.0;
  for ( int k = 0; k < 4; k ++ ) { vec2 o = vec2( float( k & 1 ), float( k >> 1 ) ), uv = ( i + o + 0.5 ) * uOccR.xy; float d = uOccP.y / ( texture2D( tOccZ, uv ).r * 2.0 - 1.0 + uOccP.x ), b = ( o.x > 0.5 ? w.x : 1.0 - w.x ) * ( o.y > 0.5 ? w.y : 1.0 - w.y );
    b = ( b + 0.02 ) / ( 1.0 + abs( d - vz ) * 400.0 ); s += b * texture2D( tOcc, uv ).r; t += b; } return s / t; }`;

export function occludable(material, addPatch) {   // plain materials (sneakers): same room-light blocking
  addPatch(material, "occ", (sh) => { Object.assign(sh.uniforms, OU);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${OCC_PARS}`).replace("#include <aomap_fragment>", `#include <aomap_fragment>
  float lO = occLive( 1.0 / gl_FragCoord.w ); reflectedLight.indirectDiffuse *= lO; reflectedLight.indirectSpecular *= lO; reflectedLight.directDiffuse *= mix( 1.0, lO, uOccD );`); });
}

const FS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
export class Contact {
  constructor(app) {
    this.app = app; this.enabled = on(); this.scale = app.quality.name === "mobile" ? 0.4 : 0.5; this.busy = false; this.size = new THREE.Vector2();
    const dt = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType); this.pre = new THREE.WebGLRenderTarget(2, 2, { depthTexture: dt, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const rt = () => new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.a = rt(); this.b = rt();
    OU.tOcc.value = this.b.texture; OU.tOccZ.value = dt;
    const U = (this.u = { tZ: { value: dt }, tA: { value: this.a.texture }, uS: { value: new THREE.Vector2() }, uP: { value: new THREE.Vector4() }, uUp: { value: new THREE.Vector3() }, uR: { value: OCC[0] }, uK: { value: new THREE.Vector3(OCC[1], OCC[2], OCC[3]) } });
    const D = app.quality.name === "mobile" ? 5 : 8, S = app.quality.name === "mobile" ? 4 : 6;
    const head = `varying vec2 vUv; uniform highp sampler2D tZ, tA; uniform vec2 uS; uniform vec4 uP; uniform vec3 uUp, uK; uniform float uR;
float lin( float d ) { return uP.w / ( d * 2.0 - 1.0 + uP.z ); }
vec3 pos( vec2 uv ) { float z = lin( texture2D( tZ, uv ).r ); return vec3( ( uv * 2.0 - 1.0 ) * z / uP.xy, - z ); }`;
    const mat = (fragmentShader) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: FS, fragmentShader: head + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
    this.mA = mat(`
void main() { float raw = texture2D( tZ, vUv ).r; if ( raw >= 0.99999 ) { gl_FragColor = vec4( 1.0 ); return; }
  vec2 e = 1.0 / uS; vec3 P = pos( vUv ), l = P - pos( vUv - vec2( e.x, 0.0 ) ), r = pos( vUv + vec2( e.x, 0.0 ) ) - P, d = P - pos( vUv - vec2( 0.0, e.y ) ), u = pos( vUv + vec2( 0.0, e.y ) ) - P;
  vec3 N = normalize( cross( abs( l.z ) < abs( r.z ) ? l : r, abs( d.z ) < abs( u.z ) ? d : u ) );
  float px = uR * uP.y * 0.5 * uS.y / - P.z; vec2 c = mod( floor( gl_FragCoord.xy ), 4.0 ); float k = c.x * 4.0 + c.y, rot = fract( k * 0.618034 ), jit = fract( k * 0.754878 + 0.31 );
  float occ = 0.0, wt = 0.0;
  for ( int i = 0; i < ${D}; i ++ ) { float a = ( float( i ) + rot ) * ${(Math.PI * 2 / D).toFixed(6)}; vec2 dir = vec2( cos( a ), sin( a ) ); float h = 0.0;
    for ( int s = 0; s < ${S}; s ++ ) { float t = ( float( s ) + 0.35 + 0.65 * jit ) / ${S}.0; t = t * t; vec2 o = dir * max( t * px, 1.2 + float( s ) ); vec2 uv = vUv + ( floor( o ) + 0.0 ) * e; float zr = texture2D( tZ, uv ).r; if ( zr >= 0.99999 ) continue;
      vec3 V = pos( uv ) - P; float L = length( V ); float f = clamp( 1.0 - ( L * L ) / ( uR * uR ), 0.0, 1.0 ); h = max( h, ( dot( V, N ) / max( L, 1e-5 ) - 0.14 - 0.0012 / max( L, 0.001 ) * 0.5 ) * f ); }
    // light comes mostly from the boxes above and beside: what blocks the upper side counts more
    vec3 T = vec3( dir, 0.0 ); T = normalize( T - N * dot( T, N ) + 1e-4 ); float w = max( 0.15, 1.0 + uK.y * dot( normalize( T + 0.6 * N ), uUp ) * 1.4 ); h = clamp( h * 1.12, 0.0, 1.0 ); occ += w * h; wt += w; }
  float v = pow( clamp( 1.0 - uK.x * occ / wt, 0.0, 1.0 ), uK.z ); gl_FragColor = vec4( v, 0.0, 0.0, 1.0 ); }`);
    this.mB = mat(`
void main() { float raw = texture2D( tZ, vUv ).r; if ( raw >= 0.99999 ) { gl_FragColor = vec4( 1.0 ); return; } vec2 e = 1.0 / uS; float z = lin( raw ), s = 0.0, t = 0.0;
  // expected depth slope, so a tilted surface is not mistaken for an edge
  float zx1 = lin( texture2D( tZ, vUv + vec2( e.x, 0.0 ) ).r ) - z, zx0 = z - lin( texture2D( tZ, vUv - vec2( e.x, 0.0 ) ).r ), zy1 = lin( texture2D( tZ, vUv + vec2( 0.0, e.y ) ).r ) - z, zy0 = z - lin( texture2D( tZ, vUv - vec2( 0.0, e.y ) ).r );
  vec2 g = vec2( abs( zx1 ) < abs( zx0 ) ? zx1 : zx0, abs( zy1 ) < abs( zy0 ) ? zy1 : zy0 );
  for ( int y = 0; y < 4; y ++ ) for ( int x = 0; x < 4; x ++ ) { vec2 o = vec2( float( x ), float( y ) ) - 2.0 + 0.0; vec2 uv = vUv + o * e; float zi = lin( texture2D( tZ, uv ).r ); float w = exp( - abs( zi - z - dot( g, o ) ) * 350.0 ); s += w * texture2D( tA, uv ).r; t += w; }
  gl_FragColor = vec4( s / max( t, 1e-4 ), 0.0, 0.0, 1.0 ); }`);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mA); this.quad.frustumCulled = false; this.fs = new THREE.Scene(); this.fs.add(this.quad); this.fc = new THREE.Camera();
    app.scene.onBeforeRender = (r, s, cam, target) => { if (!this.busy && cam.isPerspectiveCamera && !target) this.update(r, cam); };
  }

  // the parts that stand in each other's light: hoodie, jeans, body, eyes, sneakers (drawn with the very same moving-cloth code)
  // (filled into one array that is kept: no new arrays, colours or closures per frame)
  // the meshes drawn into the depth picture; a garment with a lighter depth copy (shadowproxy.js) is replaced by it (this.swapped)
  collect() { const a = (this._list ||= []), h = (this.swapped ||= []), st = this.app.studio; a.length = 0; h.length = 0; this.app.scene.traverse(this._visit ||= (o) => { if (!o.isMesh || o === st.floor || o === st.ao) return; if (o.userData.depthProxy?.parent === o) h.push(o); else a.push(o); }); return a; }

  update(r, cam) {
    OU.uOccOn.value = this.enabled ? 1 : 0; if (!this.enabled) return; this.busy = true;
    const s = this.size; r.getDrawingBufferSize(s); const W = Math.max(8, Math.round(s.x * this.scale)), H = Math.max(8, Math.round(s.y * this.scale));
    if (this.pre.width !== W || this.pre.height !== H) for (const t of [this.pre, this.a, this.b]) t.setSize(W, H);
    const p = cam.projectionMatrix.elements; this.u.uS.value.set(W, H); this.u.uP.value.set(p[0], p[5], -p[10], -p[14]); this.u.uUp.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse);
    // distance from a depth value: z = -p14 / (ndc + p10) ... with p10 and p14 of the projection
    this.u.uP.value.z = p[10]; this.u.uP.value.w = p[14]; OU.uOccP.value.set(p[10], p[14]); OU.uOccR.value.set(1 / W, 1 / H, W / s.x, H / s.y);
    const auto = r.shadowMap.autoUpdate, tm = r.toneMapping, ca = (this._ca ||= new THREE.Color()), al = r.getClearAlpha(); r.getClearColor(ca); r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping;
    const list = this.collect(), keep = (this._keep ||= []), st = this.app.studio, fl0 = st.floor.visible, fl1 = st.ao.visible; keep.length = 0; for (const m of list) keep.push(m.material); st.floor.visible = st.ao.visible = false;
    for (const m of list) { const d = m.customDepthMaterial || (m.userData.preDepth ||= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })); m.userData.preSide = d.side; d.side = Array.isArray(m.material) ? THREE.DoubleSide : m.material.side; m.material = d; }
    const ov = this.app.scene.environment; this.app.scene.environment = null;
    const h = this.swapped, cl = cam.layers.mask, hm = (this._hm ||= []); hm.length = 0; for (const m of h) { hm.push(m.layers.mask); m.layers.mask = 0; } if (h.length) cam.layers.enable(PROXY_LAYER);
    r.setRenderTarget(this.pre); r.setClearColor(0xffffff, 1); r.clear(); r.render(this.app.scene, cam);
    cam.layers.mask = cl; for (let i = 0; i < h.length; i++) h[i].layers.mask = hm[i];
    for (let i = 0; i < list.length; i++) { const m = list[i]; m.material.side = m.userData.preSide; m.material = keep[i]; } this.app.scene.environment = ov; st.floor.visible = fl0; st.ao.visible = fl1;
    this.quad.material = this.mA; r.setRenderTarget(this.a); r.render(this.fs, this.fc); this.quad.material = this.mB; r.setRenderTarget(this.b); r.render(this.fs, this.fc);
    r.setRenderTarget(null); r.setClearColor(ca, al); r.shadowMap.autoUpdate = auto; r.toneMapping = tm; this.busy = false;
  }
}
