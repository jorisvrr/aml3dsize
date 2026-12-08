// Refined head: the same mannequin, finer. face.bin (made by visual-match/work/face/mesh/face_build.py) adds points to the head of the
// existing body, float normals, plain sculpted eyeballs and, per point, how open it is to the room (cavities: nostrils, lids, ears).
// Nothing is removed from the body file; ?noface shows the head as it was. face_r4 (4 Dec, default): featureless mannequin head (smooth
// egg face, no nose/eyes/mouth, plain ear reliefs), rebuilt as a new surface by visual-match/face-tools-r4 (README there); same points
// and skin weights; chin drawn back and rounded (user note 4 Dec), ?face=r4a = before that. ?face=r3 the smoothed head, ?face=r2 the detailed one.
// face_r2 (4 Dec: shallower nostrils, smoother cheeks, even lid rims,
// eyeball 0.25 mm forward) is the default; ?face=r1 shows the approved previous version, ?face=before the first one.
import * as THREE from "three";
import { vfetch } from "./asset.js";
import { OU, OCC_PARS, on as liveShadow } from "./contact.js";

export const FACE = {
  color: "#b4afa9", roughness: 0.74, specular: 0.32, env: 1.0,   // matte grey
  grain: 0.045, tone: 0.014, rough: 0.05,                          // fine texture: relief, brightness, shine
  cavity: 1.0, bias: 0.2, soft: 0.0055,                          // shading of cavities; face shadow: offset and softness
  liveBias: 3.0,   // r4 head: shadow offset on the head in live-shadow mode (was 0.6 for crisp nose/lid shadows, which no longer exist; under the rounded chin it gave blotchy acne)
};
export const on = () => !new URLSearchParams(location.search).has("noface");

// the mannequin's finish: one shader for face, neck, ears and hands
export function mannequinShader(mat, sumShadow) {
  const U = (mat.userData.face = { uGrain: { value: FACE.grain }, uTone: { value: FACE.tone }, uRough: { value: FACE.rough }, uCav: { value: FACE.cavity } });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, OU);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aFace;\nvarying vec2 vFace;\nvarying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFace = aFace; vRest = position;")
      .replace("#include <shadowmap_vertex>", THREE.ShaderChunk.shadowmap_vertex.replace("shadowNormalBias", `shadowNormalBias * mix( 1.0, ${(liveShadow() ? FACE.liveBias : FACE.bias).toFixed(3)}, aFace.y )`));
    let fs = sh.fragmentShader.replace("#include <common>", `#include <common>
${OCC_PARS}
varying vec2 vFace; varying vec3 vRest; uniform float uGrain, uTone, uRough, uCav;
float fh( vec3 p ) { p = fract( p * vec3( 0.1031, 0.11369, 0.13787 ) ); p += dot( p, p.yzx + 19.19 ); return fract( ( p.x + p.y ) * p.z ); }
float fn( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( fh( i ), fh( i + vec3( 1, 0, 0 ) ), f.x ), mix( fh( i + vec3( 0, 1, 0 ) ), fh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( fh( i + vec3( 0, 0, 1 ) ), fh( i + vec3( 1, 0, 1 ) ), f.x ), mix( fh( i + vec3( 0, 1, 1 ) ), fh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ) - 0.5; }
// relief that fades out before it would get smaller than a screen pixel, so it never sparkles
vec3 fgrain( vec3 n, vec3 vp, vec3 r, float s, float a ) { float w = length( fwidth( r ) ) * s; float k = a * ( 1.0 - smoothstep( 0.25, 0.75, w ) ); if ( k <= 0.0 ) return n;
  float h = fn( r * s ); vec3 dx = dFdx( vp ), dy = dFdy( vp ); vec3 r1 = cross( dy, n ), r2 = cross( n, dx ); float det = dot( dx, r1 ); vec3 g = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ) * k / s; return normalize( abs( det ) * n - g ); }`)
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat fTone = 0.6 * fn( vRest * 38.0 ) + 0.4 * fn( vRest * 150.0 ); diffuseColor.rgb *= 1.0 + uTone * 2.0 * fTone;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor + uRough * 2.0 * fn( vRest * 90.0 + 7.0 ), 0.3, 1.0 );")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = fgrain( normal, - vViewPosition, vRest, 2200.0, uGrain ); normal = fgrain( normal, - vViewPosition, vRest, 700.0, uGrain * 0.6 );");
    if (sumShadow) fs = fs.replace("#include <lights_fragment_begin>", sumShadow(`mix( 1.0, ${(FACE.soft / 0.015).toFixed(3)}, vFace.y )`));
    // cavities: less light from the room; deep inside (nostril, lip line, ear canal) also less direct light, which a shadow map cannot resolve at this size
    fs = fs.replace("#include <aomap_fragment>", `float fAo = mix( 1.0, vFace.x, uCav ); float fIn = mix( 1.0, smoothstep( 0.25, 0.8, vFace.x ), uCav );
float lO = occLive( vViewPosition.z ); lO = mix( lO, mix( 1.0, lO, 0.6 ), vFace.y ); fAo *= lO; fIn *= mix( 1.0, lO, uOccD );
reflectedLight.indirectDiffuse *= fAo; reflectedLight.indirectSpecular *= fAo; reflectedLight.directDiffuse *= fIn; reflectedLight.directSpecular *= fIn;`);
    sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => "mannequin-face";
}

const blank = (g) => { if (!g.attributes.aFace) g.setAttribute("aFace", new THREE.BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 2 }, (_, i) => +(i % 2 === 0)), 2)); };

export async function shapeFace(character, base) {
  const { body, root } = character, meshes = []; root.traverse((o) => { if (o.isMesh && o.material.name === "Mannequin") { meshes.push(o); } }); meshes.forEach((m) => blank(m.geometry));
  const buf = await vfetch(`${base}/${({ before: "face", r1: "face_r1", r2: "face_r2", r3: "face_r3", r4a: "face_r4a" })[new URLSearchParams(location.search).get("face")] || "face_r4"}.bin`).then((r) => r.arrayBuffer()), hl = new Uint32Array(buf, 0, 1)[0], man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), get = (k, T) => new T(buf.slice(4 + hl + man[k][0], 4 + hl + man[k][0] + man[k][1] * T.BYTES_PER_ELEMENT));
  const g = body.geometry, n0 = g.attributes.position.count; if (n0 !== man.n0) throw new Error("face.bin does not belong to this body");
  const pos = get("pos", Float32Array), nor = get("nor", Float32Array), ao = get("ao", Float32Array), n = pos.length / 3, nn = n - n0, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), f = new Float32Array(n * 2), os = g.attributes.skinIndex, ow = g.attributes.skinWeight;
  for (let i = 0; i < n0; i++) for (let k = 0; k < 4; k++) { si[i * 4 + k] = os.getComponent(i, k); sw[i * 4 + k] = ow.getComponent(i, k); }
  si.set(get("nsi", Uint16Array), n0 * 4); sw.set(get("nsw", Float32Array), n0 * 4);
  for (let i = 0; i < n; i++) { f[i * 2] = ao[i]; f[i * 2 + 1] = THREE.MathUtils.smoothstep(pos[i * 3 + 1], 1.58, 1.64); }
  const mk = (p, nr, a, b, fc, ix) => { const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.BufferAttribute(p, 3)); o.setAttribute("normal", new THREE.BufferAttribute(nr, 3)); o.setAttribute("skinIndex", new THREE.BufferAttribute(a, 4)); o.setAttribute("skinWeight", new THREE.BufferAttribute(b, 4)); o.setAttribute("aFace", new THREE.BufferAttribute(fc, 2)); o.setIndex(new THREE.BufferAttribute(ix, 1)); return o; };
  body.geometry = mk(pos, nor, si, sw, f, get("idx", Uint32Array));
  // eyeballs: plain, sculpted, in place of the drilled pupil and iris
  if (!man.epos || man.epos[1] === 0) { for (const m of meshes) if (["Pupil", "Iris", "Sclera", "Teeth", "Tongue"].includes(m.userData.part)) m.visible = false; return { added: nn, eyes: null }; }   // r3: no eyeballs at all (closed in the geometry)
  const ea = get("eao", Float32Array), ef = new Float32Array(ea.length * 2); for (let i = 0; i < ea.length; i++) { ef[i * 2] = ea[i]; ef[i * 2 + 1] = 1; }
  const eyes = new THREE.SkinnedMesh(mk(get("epos", Float32Array), get("enor", Float32Array), get("esi", Uint16Array), get("esw", Float32Array), ef, get("eidx", Uint32Array)), body.material);
  eyes.name = "AML_Eyes"; eyes.castShadow = false; eyes.receiveShadow = true; eyes.frustumCulled = false; body.parent.add(eyes); eyes.position.copy(body.position); eyes.quaternion.copy(body.quaternion); eyes.scale.copy(body.scale); eyes.bind(body.skeleton, body.bindMatrix); root.updateMatrixWorld(true);
  for (const m of meshes) if (["Pupil", "Iris", "Sclera"].includes(m.userData.part)) m.visible = false;
  return { added: nn, eyes };
}
