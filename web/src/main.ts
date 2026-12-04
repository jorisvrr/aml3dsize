import "./style.css";
import { LiveScene } from "./live/scene.js";
import product from "./product.json";
import { scrollFriendlyTouch } from "./touch";

// Focused demo page: one live 3D scene, one size list, one inline size guide. Everything else on the page is inert markup.
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $("stage"), loading = $("loading"), note = $("photoNote");
const host = document.createElement("div");
host.className = "scene";
stage.appendChild(host);

$("pTitle").textContent = `${product.brand} / ${product.name} ‘${product.colourway} ${product.garment}’`;
$("pPrice").textContent = product.price;

// ------------------------------------------------------------------ size chart
const guide = product.guide as Record<string, string[]>;
$("chart").innerHTML = `<thead><tr><td></td>${product.sizes.map((s) => `<th scope="col" data-size="${s}">${s}</th>`).join("")}</tr></thead><tbody>` +
  Object.entries(guide).map(([k, v]) => `<tr><th scope="row">${k}</th>${v.map((x, i) => `<td data-size="${product.sizes[i]}">${x.replace("–", "–<wbr>")}</td>`).join("")}</tr>`).join("") + "</tbody>";
const highlight = (s: string) => document.querySelectorAll<HTMLElement>("#chart [data-size]").forEach((c) => c.toggleAttribute("data-on", c.dataset.size === s));
highlight(product.defaultSize);

// ------------------------------------------------------------------ Sizing row (the only accordion)
const sizingBtn = $<HTMLButtonElement>("sizingBtn"), sizing = $("sizing"), wrap = $("tableWrap");
const tableFocus = () => { const over = wrap.scrollWidth > wrap.clientWidth + 1; if (over) wrap.tabIndex = 0; else wrap.removeAttribute("tabindex"); };
sizingBtn.addEventListener("click", () => {
  const open = !!sizing.hidden;
  sizing.hidden = !open;
  sizingBtn.setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("sizing-open", open);
  tableFocus();
});
addEventListener("resize", tableFocus);

// ------------------------------------------------------------------ size list
const sizeBtn = $<HTMLButtonElement>("sizeBtn"), list = $<HTMLUListElement>("sizeList"), label = $("sizeLabel");
let live: LiveScene | null = null, size = product.defaultSize, active = -1;
list.innerHTML = product.sizes.map((s) => { const on = product.sizes3d.includes(s); return `<li role="option" id="opt-${s}" data-size="${s}" aria-selected="false" ${on ? "" : 'aria-disabled="true"'}><span>${s}</span>${on ? "" : "<small>Not in 3D</small>"}</li>`; }).join("");
const opts = [...list.querySelectorAll<HTMLElement>("li")], usable = opts.filter((o) => o.getAttribute("aria-disabled") !== "true");
const mark = (o?: HTMLElement) => { opts.forEach((x) => x.classList.toggle("at", x === o)); if (o) { list.setAttribute("aria-activedescendant", o.id); active = usable.indexOf(o); } };
const openList = (open: boolean, focusBtn = true) => {
  list.hidden = !open;
  sizeBtn.setAttribute("aria-expanded", String(open));
  if (open) { mark(usable.find((o) => o.dataset.size === size)); list.focus({ preventScroll: true }); } else if (focusBtn) sizeBtn.focus({ preventScroll: true });
};
const choose = (s: string) => {
  size = s;
  label.textContent = s;
  opts.forEach((o) => o.setAttribute("aria-selected", String(o.dataset.size === s)));
  highlight(s);
  show();
  openList(false);
};
sizeBtn.addEventListener("click", () => openList(!!list.hidden));
usable.forEach((o) => { o.addEventListener("click", () => choose(o.dataset.size!)); o.addEventListener("pointermove", () => mark(o)); });
list.addEventListener("keydown", (e) => {
  const go = (k: number) => { e.preventDefault(); mark(usable[Math.max(0, Math.min(usable.length - 1, k))]); };
  if (e.key === "ArrowDown") go(active + 1);
  else if (e.key === "ArrowUp") go(active - 1);
  else if (e.key === "Home") go(0);
  else if (e.key === "End") go(usable.length - 1);
  else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (usable[active]) choose(usable[active].dataset.size!); }
  else if (e.key === "Escape") { e.preventDefault(); openList(false); }
  else if (e.key === "Tab") openList(false, false);
});
sizeBtn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); openList(true); } });
document.addEventListener("pointerdown", (e) => { if (!list.hidden && !$("sizeSelect").contains(e.target as Node)) openList(false, false); });

// ------------------------------------------------------------------ fit preview: height and build (nothing chosen = the demo model)
const fitH = $<HTMLInputElement>("fitH"), fitOut = $("fitHOut"), fitState = $("fitState"), fitReset = $<HTMLButtonElement>("fitReset"), builds = [...document.querySelectorAll<HTMLButtonElement>("#fitB button")];
const DEMO = 188, body: { h: number | null; build: string } = { h: null, build: "average" };
const say = (t = "") => (fitState.textContent = t || (body.h === null ? `Demo model, ${DEMO} cm, size ${size}` : `${body.h} cm, ${body.build} build, size ${size}`));
const paint = () => {
  fitOut.textContent = `${fitH.value} cm`;
  builds.forEach((b) => { const on = body.h !== null && b.dataset.build === body.build; b.setAttribute("aria-checked", String(on)); b.tabIndex = on || (body.h === null && b.dataset.build === "average") ? 0 : -1; });
  fitReset.disabled = body.h === null;
};
let busy = false, again = false;
async function show() {      // one fitting at a time; while the slider moves, only the newest choice is kept
  paint();
  if (!live) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    const slow = setTimeout(() => say("Fitting…"), 250);
    do { again = false; await live.setFit({ h: body.h, build: body.build, size }); } while (again);
    clearTimeout(slow); say();
  } catch (e) { console.warn(e); say("This fit could not be loaded. Please try again."); } finally { busy = false; }
}
fitH.addEventListener("input", () => { body.h = +fitH.value; show(); });
builds.forEach((b, i) => {
  b.addEventListener("click", () => { body.build = b.dataset.build!; if (body.h === null) body.h = +fitH.value; show(); });
  b.addEventListener("keydown", (e) => { const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0; if (d) { e.preventDefault(); const n = builds[(i + d + builds.length) % builds.length]; n.focus(); n.click(); } });
});
fitReset.addEventListener("click", () => { body.h = null; body.build = "average"; fitH.value = String(DEMO); show(); });
paint(); say();

// ------------------------------------------------------------------ 3D scene
function fallback(msg: string) {
  console.warn(msg);
  host.remove();
  loading.textContent = "";
  note.textContent = "3D is not available in this browser.";
}

async function boot() {
  const scene = new LiveScene(host, { base: "/live", onProgress: (p) => (loading.textContent = p < 1 ? `Loading… ${Math.round(p * 100)}%` : "") });
  // test hooks only with ?debug (automated verification); nothing is exposed otherwise
  if (new URLSearchParams(location.search).has("debug")) Object.assign(window as unknown as Record<string, unknown>, { live: scene, app: scene.app });
  await scene.load();
  live = scene;
  // page framing: straight from the front, head to upper thigh (only the starting camera; turning and zooming are unchanged)
  const o = scene.app.orbit as { yaw: number; pitch: number; dist: number; goal: { yaw: number; pitch: number; dist: number }; target: { set(x: number, y: number, z: number): void }; goalTarget: { set(x: number, y: number, z: number): void } };
  o.yaw = o.goal.yaw = 0.06; o.pitch = o.goal.pitch = 0.01; o.dist = o.goal.dist = 2.73;
  o.target.set(0, 1.368, 0); o.goalTarget.set(0, 1.368, 0);
  scrollFriendlyTouch(scene);
  loading.remove();
  stage.classList.add("live");
  document.body.dataset.ready = "true";
  if (size !== product.defaultSize || body.h !== null) show();
}

try {
  if (!document.createElement("canvas").getContext("webgl2")) throw new Error("WebGL2 unavailable");
  boot().catch((e) => fallback(String(e)));
} catch (e) {
  fallback(String(e));
}
