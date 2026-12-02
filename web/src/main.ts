import "./style.css";
import { LiveScene } from "./live/scene.js";

// "On model" = one live 3D scene: the mannequin plays Catwalk Idle continuously; the model itself is the interface
// (arm, fabric, camera). No visible controls; the gesture hint lives in the info column.
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $("stage");
const loading = $("loading");
const note = $("photoNote");
const host = document.createElement("div");
host.className = "scene";
stage.appendChild(host);

function fallback(msg: string) {
  console.warn(msg);
  host.remove();
  loading.textContent = "";
  note.textContent = "3D is not available in this browser.";
}

async function boot() {
  const live = new LiveScene(host, { base: "/live", onProgress: (p) => (loading.textContent = p < 1 ? `Loading… ${Math.round(p * 100)}%` : "") });
  // test hooks only with ?debug (automated verification); nothing is exposed otherwise
  if (new URLSearchParams(location.search).has("debug")) Object.assign(window as unknown as Record<string, unknown>, { live, app: live.app });
  await live.load();
  // Explore the fit: illustrative size variants of the same garment on the same body
  const pills = [...document.querySelectorAll<HTMLButtonElement>(".fit-explore [data-size]")];
  pills.forEach((b) => b.addEventListener("click", () => {
    pills.forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    live.setSize(b.dataset.size || "M");
  }));
  loading.remove();
  stage.classList.add("live");
  document.body.dataset.ready = "true";
}

try {
  if (!document.createElement("canvas").getContext("webgl2")) throw new Error("WebGL2 unavailable");
  boot().catch((e) => fallback(String(e)));
} catch (e) {
  fallback(String(e));
}
