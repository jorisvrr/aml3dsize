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
type Product = { id: string; title: string; short: string; price: string; garment: string; part?: string; keys3d?: Record<string, string>; flatNotes?: Record<string, string>; look: string; prints: Print[]; sizes: string[]; sizes3d: string[]; defaultSize: string; guideTitle: string; desc: string; guide: Record<string, string[]>; thumb: string; flats?: string[] };
const products = catalog.products as unknown as Product[];
// Every product has its own address: /black-hoodie, /grey-hoodie, /green-hoodie, /taupe-tshirt, /blue-tshirt, /white-longsleeve, /black-longsleeve,
// /washed-black-denim, /black-sweatpants.
// The page never reloads between them: the garment on the model changes in place, and back / forward bring the right one back.
const byPath = (path: string) => products.find((p) => `/${p.id}` === path.replace(/\/+$/, "")) || null;
let product: Product = byPath(location.pathname) || products[0];
if (`/${product.id}` !== location.pathname) history.replaceState({ id: product.id }, "", `/${product.id}${location.search}`);
// ?rev=r1: the first T-shirt / long sleeve (size M on the demo model only), for comparison
const Q = new URLSearchParams(location.search), DEV1 = Q.get("rev") === "r1";
if (DEV1) for (const p of products) if (p.garment !== "hoodie") p.sizes3d = ["M"];
// the viewer's start view per kind of product (first load, product change and reset all use these): tops = the approved upper-body view
// trousers = the lower body, waistband to shoes, from the front at hip height (scaled with the body's height, so short and tall both fit)
const VIEWS: Record<string, View> = { top: { yaw: 0.06, pitch: 0.01, dist: 2.73, target: [0, 1.368, 0] }, bottom: { yaw: 0.06, pitch: 0.04, dist: 2.6, target: [0, 0.5, 0] } };
const isBottom = (p: Product | null) => p?.part === "bottom";
const viewOf = (p: Product): View => {
  if (!isBottom(p)) return VIEWS.top;
  const k = (body.h ?? DEMO) / DEMO, v = VIEWS.bottom;
  return { ...v, dist: v.dist * k, target: [v.target[0], v.target[1] * k, v.target[2]] };
};
// chosen size and body, kept for a refresh of this tab
const KEEP = "aml-fit";
const kept = (() => { try { return JSON.parse(sessionStorage.getItem(KEEP) || "null"); } catch { return null; } })() as { h?: number | null; build?: string; picked?: Record<string, string> } | null;
// the outfit: one top and one pair of trousers (null = the blue jeans), set by the page's product alone (never carried over from the
// previous product): a top page = that top + the blue jeans; a trouser page = those trousers + the black hoodie. Same on a click, a direct
// address, a refresh and back / forward. Top and trouser sizes are kept apart.
const byId = (id?: string | null) => products.find((p) => p.id === id) || null;
const HOODIE = byId("black-hoodie") || products[0];
const outfit = (p: Product) => (isBottom(p) ? { top: HOODIE, bot: p } : { top: p, bot: null });
let topP: Product = outfit(product).top;
let botP: Product | null = outfit(product).bot;
// Size: every product page opens with a size chosen, and the model wears exactly that size. The default is M (hoodies, T-shirts, long
// sleeves, sweatpants); the AML denim chart has waist labels, no letters, so its M is defined here: the sweatpants chart gives M as
// waist 30–32 (inches), which is the denim label "30–32" (3D drape W30). A size the visitor picks is kept per product (this tab) and comes
// back on that product's page; otherwise its default. Top and trouser sizes are never mixed.
const M_EQUIV: Record<string, string> = { "washed-black-denim": "30–32" };
const picked: Record<string, string> = kept?.picked && typeof kept.picked === "object" ? kept.picked : {};
const defaultOf = (p: Product) => M_EQUIV[p.id] ?? (p.sizes.includes("M") ? "M" : p.defaultSize);
const sizeOf = (p: Product) => (p.sizes3d.includes(picked[p.id]) ? picked[p.id] : defaultOf(p));
// the black hoodie worn with the AML trousers is always its own default size (the approved fit), never a size picked on the hoodie's page
const topSizeOf = (top: Product, page: Product) => (isBottom(page) ? defaultOf(top) : sizeOf(top));
let topSize = topSizeOf(topP, product), botSize = botP ? sizeOf(botP) : "";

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
let live: LiveScene | null = null, size = isBottom(product) ? botSize : topSize, active = -1, opts: HTMLElement[] = [], usable: HTMLElement[] = [];
// a size the visitor picked, per part (top / trousers): it stays picked when the other part's page is visited in between
const chosen = true;                                                    // a size is always chosen (the default or the visitor's)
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
  size = s; picked[product.id] = s; if (isBottom(product)) botSize = s; else topSize = s;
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
function flatShown() { return document.getElementById("stage")!.classList.contains("flat-on"); }
const say = (t = "") => { if (DEV1 && !t && product.garment !== "hoodie") { fitState.textContent = "First version (r1): size M on the demo model."; return; } const n = t ? "" : (isBottom(product) && botP ? live?.bottomNote?.(botP.garment, botFit()) : live?.fitNote?.()) || ""; fitState.textContent = t || (body.h === null ? `Demo model, ${DEMO} cm, size ${size}` : `${body.h} cm, ${body.build} build, size ${size}`) + (n ? `. ${n}` : "");
  // the asked size / body has no 3D fit yet: say so next to the size, with the fit the model wears instead
  const w = !t && isBottom(product) && botP ? live?.bottomWorn?.(botP.garment) : null, warn = $("fitWarn");
  if (w) { const lab = Object.entries(botP!.keys3d || {}).find(([, k]) => k === w.size)?.[0] ?? w.size;
    void lab; warn.textContent = `No 3D preview for size ${botSize}${body.h === null ? " on the demo model" : ` at ${body.h} cm, ${body.build} build`} yet.`; }
  warn.hidden = !w;
  // trousers: sizes without a checked 3D fit for the model as now set are marked in the size list before they are picked (still selectable:
  // the size chart and the warning above apply); tops have a fit for every body, their sizes outside sizes3d are disabled in paintSizes
  if (isBottom(product) && botP && live) opts.forEach((o) => { const s = o.dataset.size!, no = o.getAttribute("aria-disabled") !== "true" && !live!.bottomHas(botP!.garment, { h: body.h, build: body.build, size: botP!.keys3d?.[s] ?? s });
    let t = o.querySelector<HTMLElement>("small.no3d"); if (no && !t) { t = document.createElement("small"); t.className = "no3d"; o.append(t); } if (t) { t.hidden = !no; t.textContent = no ? "No 3D for this model" : ""; } });
  // and the model is covered: the fit on show belongs to another size or body (it is never shown under these labels)
  $("noPreview").hidden = !w; $("noPreviewText").textContent = w ? warn.textContent : ""; $("stage").classList.toggle("nopreview-on", !!w); if (live) live.paused = !!w || flatShown(); };
// "Model settings" under the size: collapsed it says what the model is now; the height also shows at the bottom left of the viewer
const modelBtn = $<HTMLButtonElement>("modelBtn"), modelPanel = $("modelPanel"), modelSum = $("modelSum"), modelH = $("modelH");
const BUILD: Record<string, string> = { slim: "Slim", average: "Average", broad: "Broad" };
modelBtn.addEventListener("click", () => { const open = !!modelPanel.hidden; modelPanel.hidden = !open; modelBtn.setAttribute("aria-expanded", String(open)); });
const paint = () => {
  fitOut.textContent = `${fitH.value} cm`;
  const cm = body.h ?? DEMO;
  modelSum.textContent = `Model: ${cm} cm · ${body.h === null ? "Demo model" : BUILD[body.build]}`;
  modelH.textContent = `Model · ${cm} cm`;
  builds.forEach((b) => { const on = body.h !== null && b.dataset.build === body.build; b.setAttribute("aria-checked", String(on)); b.tabIndex = on || (body.h === null && b.dataset.build === "average") ? 0 : -1; });
  fitReset.disabled = body.h === null;
  try { sessionStorage.setItem(KEEP, JSON.stringify({ size, picked, h: body.h, build: body.build, top: topP.id, topSize, bot: botP?.id || null, botSize })); } catch { /* private mode */ }
};
// One change at a time, newest wins: another product (garment, colour, prints) or another size or body. While the slider moves, only the
// newest choice is kept. The product on the model always matches the page text before the size or body changes.
let busy = false, again = false, failed = false, shown: Product | null = null, shownTop: Product | null = null, shownBot: Product | null | undefined;
const botFit = () => ({ h: body.h, build: body.build, size: botP ? botP.keys3d?.[botSize] ?? botSize : "" });
async function show() {
  paint();
  if (!live) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    const slow = setTimeout(() => say(shown && shown.garment !== product.garment ? "Loading…" : "Fitting…"), 250);
    do {
      again = false; const want = product, tp = topP, bp = botP, fit = { h: body.h, build: body.build, size: topSize }, bfit = botFit();
      if (shownTop !== tp) { if (await live.setProduct(tp, fit)) shownTop = tp; else again = true; }
      else await live.setFit(fit);
      if (await live.setBottom(bp?.garment ?? null, bfit)) shownBot = bp; else again = true;
      shown = shownTop === topP && shownBot === botP ? want : null;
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
  const o = outfit(p);
  product = p;
  topP = o.top; topSize = topSizeOf(topP, p); botP = o.bot; botSize = botP ? sizeOf(botP) : "";
  size = isBottom(p) ? botSize : topSize;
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
  failed = false; showView("3d", true); paintViews(); live.setView(viewOf(product)); show();
  while ((busy || shown !== product) && !failed) { await sleep(30); if (id !== tId) return; }
  if (failed) { veil.classList.add("failed"); veilFail.hidden = false; $("loading").textContent = ""; return; }
  await frames(2);                                                  // drawn at least once behind the veil
  const left = MIN_MS - (performance.now() - t0); if (left > 0) await sleep(left);
  if (id !== tId) return;
  paintProduct(); paintSizes(); paintCards(); lockBody(); say(); $("loading").textContent = "";
  cards.classList.remove("fading"); veil.classList.remove("on");
  if (!first) setTimeout(() => { if (id === tId) live?.trimGpu(); }, 0);   // GPU memory: only this product and the one before stay uploaded
}
$("retry").addEventListener("click", () => (live?.lost ? location.reload() : transition()));   // a 3D view that did not come back: the page again

// ------------------------------------------------------------------ image views (top left of the viewer): the product's own front / back
// flat lay (web/scripts/flats.py; only verified pictures, a side without one is not offered, no thumbnails at all without any) and the 3D
// model. 3D is the default. A flat lay fades in over the model, contained in the same area; the model's loop pauses under it (camera,
// pose, idle, size and body wait where they are) and goes on from there when 3D comes back. A product change goes back to 3D under the
// loading veil, and the thumbnails are redrawn there, so the previous product's pictures are never shown.
type ViewKind = "3d" | "front" | "back";
const views = $("views"), flat = $("flat"), flatImg = $<HTMLImageElement>("flatImg"), vbtn = [...views.querySelectorAll<HTMLButtonElement>(".view-btn")];
let view: ViewKind = "3d", viewId = 0;
const flatSrc = (p: Product, side: string) => `/page/flat/${p.id}-${side}.webp`;
function paintViews() {
  const f = product.flats || []; views.hidden = !f.length;
  for (const b of vbtn) { const v = b.dataset.view as ViewKind; if (v !== "3d") { b.hidden = !f.includes(v); const im = b.querySelector("img")!; if (f.includes(v)) im.src = flatSrc(product, v); else im.removeAttribute("src"); } b.setAttribute("aria-pressed", String(v === view)); }
}
async function showView(v: ViewKind, instant = false) {
  if (v !== "3d" && !(product.flats || []).includes(v)) v = "3d";
  const id = ++viewId; view = v; vbtn.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
  if (v === "3d") {
    if (live) live.paused = !$("noPreview").hidden;                  // the model draws again before the flat lay fades out (unless covered: no 3D fit)
    flat.classList.toggle("instant", instant); flat.classList.remove("on"); stage.classList.remove("flat-on"); return;
  }
  live?.app?.input?.cancel?.();
  const src = flatSrc(product, v); if (!flatImg.src.endsWith(src)) { flatImg.src = src; await flatImg.decode().catch(() => {}); }
  if (id !== viewId) return;
  const fnote = product.flatNotes?.[v] || "", fn = $("flatNote"); fn.textContent = fnote; fn.hidden = !fnote;   // a side that is not AML photography says so (trouser backs: generated mockups)
  flatImg.alt = `${product.short}, ${v} view${fnote ? ` (${fnote})` : ""}`; flat.classList.remove("instant"); flat.classList.add("on"); stage.classList.add("flat-on");
  setTimeout(() => { if (id === viewId && live) live.paused = true; }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 100 : 300);
}
vbtn.forEach((b) => b.addEventListener("click", () => showView(b.dataset.view as ViewKind)));
paintViews();

// ------------------------------------------------------------------ reset (button at the bottom right of the model): CAMERA ONLY. The view
// glides back to this product's start view; product, size, height, build, pose, cloth and idle stay exactly as they are.
$("reset3d").addEventListener("click", () => live?.resetCamera(viewOf(product)));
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
  const scene = new LiveScene(host, { base: "/live", kind: topP.garment, view: viewOf(product), onProgress: (p) => (loading.textContent = p < 1 ? `Loading… ${Math.round(p * 100)}%` : "") });
  // test hooks only with ?debug (automated verification); nothing is exposed otherwise
  if (new URLSearchParams(location.search).has("debug")) Object.assign(window as unknown as Record<string, unknown>, { live: scene, app: scene.app });
  // the GPU took the 3D view away (memory pressure, driver reset): the veil covers it until it is back, with the same pose and camera;
  // if it does not come back within 8 s, "Try again" reloads the page
  const failText = veilFail.querySelector("span")!, failText0 = failText.textContent; let lostT = 0;
  scene.onContextLost = () => { veil.classList.add("on"); veil.classList.remove("failed"); veilFail.hidden = true; loading.textContent = "Restoring the 3D view…"; clearTimeout(lostT);
    lostT = window.setTimeout(() => { if (scene.lost) { veil.classList.add("failed"); failText.textContent = "The 3D view could not be restored."; veilFail.hidden = false; loading.textContent = ""; } }, 8000); };
  scene.onContextRestored = () => { clearTimeout(lostT); failText.textContent = failText0; veilFail.hidden = true; veil.classList.remove("failed"); loading.textContent = ""; frames(2).then(() => { if (!scene.lost) veil.classList.remove("on"); }); };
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
