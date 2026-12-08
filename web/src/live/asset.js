// Versioned asset addresses: every file under /live gets ?v=<first 10 hex of its SHA-1> (computed at build time, vite.config.ts).
// The server lets the browser keep such a file for a year without asking again (it can never change: a new file has a new hash),
// while the page itself and every unversioned address are still checked on each visit. So a new release can never be mixed with
// stored files of an older one, and a repeat visit downloads nothing that did not change. Protection is unchanged: every request
// that reaches the server still passes the password gate; the cached copies are "private" (this browser only, no shared caches).
import * as THREE from "three";
import VERSIONS from "virtual:asset-versions";

export function v(url) {
  if (typeof url !== "string" || url.startsWith("data:") || url.startsWith("blob:")) return url;
  let u; try { u = new URL(url, location.href); } catch { return url; }
  if (u.origin !== location.origin) return url;
  const h = VERSIONS[decodeURIComponent(u.pathname)]; if (!h || u.searchParams.has("v")) return url;
  return url + (url.includes("?") ? "&" : "?") + "v=" + h;
}
export const vfetch = (url, init) => fetch(v(url), init);
export const hasAsset = (url) => { try { return !!VERSIONS[decodeURIComponent(new URL(url, location.href).pathname)]; } catch { return false; } };
// three.js loaders (textures, glTF, HDR) all resolve their addresses through the default loading manager
THREE.DefaultLoadingManager.setURLModifier(v);
