import "./style.css";
import { LiveScene, type View } from "./live/scene.js";
import catalog from "./products.json";
import { scrollFriendlyTouch } from "./touch";

// Focused demo page: one live 3D scene, one size list, one inline size guide. Everything else on the page is inert markup.
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $("stage"), loading = $("loading"), note = $("photoNote");
const host = document.createElement("div");
host.className = "scene";
stage.appendChild(host);

type Print = { art: string; panel: string; cx: number; top: number; width: number; mirror?: boolean };
type Product = { id: string; title: string; short: string; price: string; garment: string; look: string; prints: Print[]; sizes: string[]; sizes3d: string[]; defaultSize: string; guideTitle: string; desc: string; guide: Record<string, string[]>; thumb: string };
const products = catalog.products as unknown as Product[];
// Every product has its own address: /black-hoodie, /grey-hoodie, /taupe-tshirt, /blue-tshirt, /white-longsleeve, /black-longsleeve.
// The page never reloads between them: the garment on the model changes in place, and back / forward bring the right one back.
const byPath = (path: string) => products.find((p) => `/${p.id}` === path.replace(/\/+$/, "")) || null;
let product: Product = byPath(location.pathname) || products[0];
if (`/${product.id}` !== location.pathname) history.replaceState({ id: product.id }, "", `/${product.id}${location.search}`);
// ?rev=r1: the first T-shirt / long sleeve (size M on the demo model only), for comparison
const Q = new URLSearchParams(location.search), DEV1 = Q.get("rev") === "r1";
if (DEV1) for (const p of products) if (p.garment !== "hoodie") p.sizes3d = ["M"];
// the viewer's start view per kind of product (first load, product change and reset all use these): tops = the approved upper-body view
const VIEWS: Record<string, View> = { top: { yaw: 0.06, pitch: 0.01, dist: 2.73, target: [0, 1.368, 0] } };
const viewOf = (p: Product): View => VIEWS[p.garment === "denim" || p.garment === "sweatpants" ? "bottom" : "top"] || VIEWS.top;
// chosen size and body, kept for a refresh of this tab
const KEEP = "aml-fit";
const kept = (() => { try { return JSON.parse(sessionStorage.getItem(KEEP) || "null"); } catch { return null; } })() as { size?: string; chosen?: boolean; h?: number | null; build?: string } | null;

// ------------------------------------------------------------------ product text and size chart (redrawn when another product is chosen)
const highlight = (s: string) => document.querySelectorAll<HTMLElement>("#chart [data-size]").forEach((c) => c.toggleAttribute("data-on", c.dataset.size === s));
function paintProduct() {
  $("pTitle").textContent = product.title;
  $("pPrice").textContent = product.price; $("pPrice").hidden = !product.price;      // no price was supplied for some products: none is shown
  document.title = `${product.short} · À Main Levée (private demo)`;
  stage.setAttribute("aria-label", `Moving 3D model wearing the ${product.short}. Drag an arm to move it, pull the fabric, drag beside the model to turn, scroll or pinch to come closer.`);
  $("guideTitle").textContent = product.guideTitle;
  $("guideDesc").innerHTML = product.desc; $("guideDesc").hidden = !product.desc;
  const guide = product.guide;
  $("chart").innerHTML = `<thead><tr><td></td>${product.sizes.map((s) => `<th scope="col" data-size="${s}">${s}</th>`).join("")}</tr></thead><tbody>` +
    Object.entries(guide).map(([k, v]) => `<tr><th scope="row">${k}</th>${v.map((x, i) => `<td data-size="${product.sizes[i]}">${x.replace("–", "–<wbr>")}</td>`).join("")}</tr>`).join("") + "</tbody>";
  highlight(size);
}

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
let live: LiveScene | null = null, size = kept?.size && product.sizes3d.includes(kept.size) ? kept.size : product.defaultSize, active = -1, opts: HTMLElement[] = [], usable: HTMLElement[] = [], chosen = !!kept?.chosen && size === kept?.size;
function paintSizes() {
  list.innerHTML = product.sizes.map((s) => { const on = product.sizes3d.includes(s); return `<li role="option" id="opt-${s}" data-size="${s}" aria-selected="${chosen && s === size}" ${on ? "" : 'aria-disabled="true"'}><span>${s}</span>${on ? "" : "<small>Not in 3D</small>"}</li>`; }).join("");
  opts = [...list.querySelectorAll<HTMLElement>("li")]; usable = opts.filter((o) => o.getAttribute("aria-disabled") !== "true");
  usable.forEach((o) => { o.addEventListener("click", () => choose(o.dataset.size!)); o.addEventListener("pointermove", () => mark(o)); });
  label.textContent = chosen ? size : "Select Size";
}
const mark = (o?: HTMLElement) => { opts.forEach((x) => x.classList.toggle("at", x === o)); if (o) { list.setAttribute("aria-activedescendant", o.id); active = usable.indexOf(o); } };
const openList = (open: boolean, focusBtn = true) => {
  list.hidden = !open;
  sizeBtn.setAttribute("aria-expanded", String(open));
  if (open) { mark(usable.find((o) => o.dataset.size === size)); list.focus({ preventScroll: true }); } else if (focusBtn) sizeBtn.focus({ preventScroll: true });
};
const choose = (s: string) => {
  size = s; chosen = true;
  label.textContent = s;
  opts.forEach((o) => o.setAttribute("aria-selected", String(o.dataset.size === s)));
  highlight(s);
  show();
  openList(false);
};
sizeBtn.addEventListener("click", () => openList(!!list.hidden));
paintProduct(); paintSizes();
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
const DEMO = 188, body: { h: number | null; build: string } = { h: typeof kept?.h === "number" ? Math.min(200, Math.max(160, kept.h)) : null, build: ["slim", "average", "broad"].includes(kept?.build || "") ? kept!.build! : "average" };
if (body.h !== null) fitH.value = String(body.h);
const say = (t = "") => { if (DEV1 && !t && product.garment !== "hoodie") { fitState.textContent = "First version (r1): size M on the demo model."; return; } const n = t ? "" : live?.fitNote?.() || ""; fitState.textContent = t || (body.h === null ? `Demo model, ${DEMO} cm, size ${size}` : `${body.h} cm, ${body.build} build, size ${size}`) + (n ? `. ${n}` : ""); };
const paint = () => {
  fitOut.textContent = `${fitH.value} cm`;
  builds.forEach((b) => { const on = body.h !== null && b.dataset.build === body.build; b.setAttribute("aria-checked", String(on)); b.tabIndex = on || (body.h === null && b.dataset.build === "average") ? 0 : -1; });
  fitReset.disabled = body.h === null;
  try { sessionStorage.setItem(KEEP, JSON.stringify({ size, chosen, h: body.h, build: body.build })); } catch { /* private mode */ }
};
// One change at a time, newest wins: another product (garment, colour, prints) or another size or body. While the slider moves, only the
// newest choice is kept. The product on the model always matches the page text before the size or body changes.
let busy = false, again = false, failed = false, shown: Product | null = null;
async function show() {
  paint();
  if (!live) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    const slow = setTimeout(() => say(shown && shown.garment !== product.garment ? "Loading…" : "Fitting…"), 250);
    do {
      again = false; const want = product, fit = { h: body.h, build: body.build, size };
      if (shown !== want) { if (await live.setProduct(want, fit)) shown = want; else again = true; }
      else await live.setFit(fit);
      if (shown !== product) again = true;
    } while (again);
    clearTimeout(slow); say();
  } catch (e) { console.warn(e); failed = true; say("This fit could not be loaded. Please try again."); } finally { busy = false; }
}
fitH.addEventListener("input", () => { body.h = +fitH.value; show(); });
builds.forEach((b, i) => {
  b.addEventListener("click", () => { body.build = b.dataset.build!; if (body.h === null) body.h = +fitH.value; show(); });
  b.addEventListener("keydown", (e) => { const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0; if (d) { e.preventDefault(); const n = builds[(i + d + builds.length) % builds.length]; n.focus(); n.click(); } });
});
fitReset.addEventListener("click", () => { body.h = null; body.build = "average"; fitH.value = String(DEMO); show(); });
paint(); say();
const lockBody = () => { const off = DEV1 && product.garment !== "hoodie"; fitH.disabled = off; builds.forEach((b) => (b.disabled = off)); if (off) fitReset.disabled = true; };
lockBody();

// ------------------------------------------------------------------ "You may also like": the five other products (8 slots; the other 3 stay empty)
// Each card is a real link to that product's page (opens in a new tab with the usual keys or menu). A plain click changes the product
// here, without reloading: height and build stay; the size stays when the new product has it in 3D, otherwise its default size.
const cards = $<HTMLUListElement>("cards");
function paintCards() {
  const others = products.filter((p) => p.id !== product.id);
  cards.innerHTML = Array.from({ length: 8 }, (_, i) => {
    const p = others[i]; if (!p) return '<li class="card"></li>';
    const inner = p.thumb ? `<img src="${p.thumb}" alt="" width="400" height="500" loading="lazy" decoding="async" draggable="false">` : `<span class="card-name">${p.short}${p.price ? `<br>${p.price}` : ""}</span>`;
    return `<li class="card"><a class="card-btn" href="/${p.id}" data-id="${p.id}" aria-label="${p.short}${p.price ? `, ${p.price}` : ""}" draggable="false">${inner}</a></li>`;
  }).join("");
}
cards.addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-id]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // new tab / window: the browser's own
  e.preventDefault(); cards.querySelectorAll(".picked").forEach((c) => c.classList.remove("picked")); a.parentElement?.classList.add("picked"); go(a.dataset.id!, true);
});
function go(id: string, push: boolean) {
  const p = products.find((x) => x.id === id); if (!p) return;
  if (push && p.id !== product.id) history.pushState({ id: p.id }, "", `/${p.id}${location.search}`);
  if (p.id === product.id) return;
  live?.app?.input?.cancel?.();                                   // an arm or fabric drag in progress is let go at once
  product = p;
  if (!product.sizes3d.includes(size)) { size = product.sizes3d.includes(product.defaultSize) ? product.defaultSize : product.sizes3d[0]; chosen = false; }
  openList(false, false);
  transition();
}

// ------------------------------------------------------------------ product change: a white veil with the Nolita tiger covers the model,
// the garment, colour and prints load behind it, then the page text and the cards change and the new garment fades in. At least ~0.6 s,
// longer while loading. Quick clicks: the last one wins (an older change never reveals). A failed load offers "Try again".
const veil = $("veil"), veilFail = $("veilFail"), MIN_MS = 600;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frames = (n: number) => new Promise<void>((r) => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
let tId = 0;
async function transition(first = false) {
  const id = ++tId, t0 = performance.now();
  veil.classList.add("on"); veil.classList.remove("failed"); veilFail.hidden = true; cards.classList.add("fading");
  if (!first) await sleep(matchMedia("(prefers-reduced-motion: reduce)").matches ? 90 : 240);   // covered before anything changes
  if (id !== tId || !live) return;
  failed = false; live.setView(viewOf(product)); show();
  while ((busy || shown !== product) && !failed) { await sleep(30); if (id !== tId) return; }
  if (failed) { veil.classList.add("failed"); veilFail.hidden = false; $("loading").textContent = ""; return; }
  await frames(2);                                                  // drawn at least once behind the veil
  const left = MIN_MS - (performance.now() - t0); if (left > 0) await sleep(left);
  if (id !== tId) return;
  paintProduct(); paintSizes(); paintCards(); lockBody(); say(); $("loading").textContent = "";
  cards.classList.remove("fading"); veil.classList.remove("on");
}
$("retry").addEventListener("click", () => transition());

// ------------------------------------------------------------------ reset (button at the bottom right of the model): the viewer as it was
// when this product's page opened: start view, demo body, default size, arms, cloth and idle from the start. The product and the page stay.
$("reset3d").addEventListener("click", () => {
  if (!live) return;
  body.h = null; body.build = "average"; fitH.value = String(DEMO);
  size = product.defaultSize; chosen = false; openList(false, false); paintSizes(); highlight(size);
  live.reset(viewOf(product)); show();
});
addEventListener("popstate", () => { const p = byPath(location.pathname); if (p) go(p.id, false); });
paintCards();

// ------------------------------------------------------------------ 3D scene
function fallback(msg: string) {
  console.warn(msg);
  host.remove();
  veil.classList.remove("on");
  note.textContent = "3D is not available in this browser.";
}

async function boot() {
  const scene = new LiveScene(host, { base: "/live", kind: product.garment, view: viewOf(product), onProgress: (p) => (loading.textContent = p < 1 ? `Loading… ${Math.round(p * 100)}%` : "") });
  // test hooks only with ?debug (automated verification); nothing is exposed otherwise
  if (new URLSearchParams(location.search).has("debug")) Object.assign(window as unknown as Record<string, unknown>, { live: scene, app: scene.app });
  await scene.load();
  live = scene;
  scrollFriendlyTouch(scene);
  stage.classList.add("live");
  await transition(true);                                           // the first garment comes in the same way as a product change
  document.body.dataset.ready = "true";
}

try {
  if (!document.createElement("canvas").getContext("webgl2")) throw new Error("WebGL2 unavailable");
  boot().catch((e) => fallback(String(e)));
} catch (e) {
  fallback(String(e));
}
