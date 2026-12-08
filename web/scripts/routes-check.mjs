// Routes, password, product pages, recommendation links, back/forward, loading veil and reset, in a real browser. Never prints the password.
//   PORT=4173 node --env-file=../.env scripts/routes-check.mjs <outdir>
import { chromium } from "playwright-core"; import fs from "node:fs";
const out = process.argv[2] || "/tmp/routes"; fs.mkdirSync(out, { recursive: true });
const base = `http://127.0.0.1:${process.env.PORT || 4173}`, PW = process.env.DEMO_PASSWORD; let fails = 0;
const ok = (n, v, d = "") => { if (!v) fails++; console.log(v ? "PASS" : "FAIL", n, d === "" ? "" : typeof d === "string" ? d : JSON.stringify(d)); };
const IDS = JSON.parse(fs.readFileSync(new URL("../src/products.json", import.meta.url))).products.map((p) => p.id);
const P = JSON.parse(fs.readFileSync(new URL("../src/products.json", import.meta.url))).products;
// 1. signed out (plain HTTP)
const get = async (u, h = { accept: "text/html" }) => { const r = await fetch(base + u, { redirect: "manual", headers: h }); await r.arrayBuffer(); return [r.status, r.headers.get("location")]; };
ok("/ signed out -> /password", (await get("/"))[1] === "/password", await get("/"));
for (const id of IDS) { const r = await get(`/${id}`); ok(`/${id} signed out -> password, back to it after`, r[0] === 303 && r[1] === `/password?next=%2F${id}`, r); }
ok("unknown page signed out -> /password (no next)", (await get("/whatever"))[1] === "/password");
for (const u of ["/live/outfit_lite.glb", "/live/dev/tee_r2.bin", "/page/thumbs/blue-tshirt.webp", "/live/dev/fit_tee/map.bin"]) ok(`${u} refused without password`, (await get(u, {}))[0] === 401);
ok("/password page served", (await get("/password"))[0] === 200);
for (const t of ["//evil.com", "https://evil.com/x", "/\\evil.com", "/password", "javascript:alert(1)"]) { const r = await fetch(base + "/password", { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ password: PW, next: t }) }); ok(`return address ${t} -> first product only`, r.headers.get("location") === "/black-hoodie", r.headers.get("location")); }
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const login = async (p) => { await p.fill("#pw", PW); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); };
const ready = (p) => p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
const state = (p) => p.evaluate(() => ({ path: location.pathname, title: document.getElementById("pTitle").textContent, price: document.getElementById("pPrice").textContent, kind: window.app?.garment?.kind, bkind: window.live?.bottoms?.kind ?? null, product: window.app?.product, cards: [...document.querySelectorAll("#cards a")].map((a) => a.getAttribute("href")), chart: [...document.querySelectorAll("#chart thead th")].map((t) => t.textContent), veil: getComputedStyle(document.getElementById("veil")).opacity }));
// 2. login lands on the first product; a protected link returns to that product; signed in, /password and / skip ahead
let c = await b.newContext({ viewport: { width: 1280, height: 900 } }), p = await c.newPage();
await p.goto(base + "/"); ok("fresh browser: password page", !!(await p.$("#pw")) && p.url().endsWith("/password"));
await p.fill("#pw", "wrong"); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); ok("wrong password stays on the password page", !!(await p.$("#pw")));
await login(p); ok("login -> /black-hoodie", new URL(p.url()).pathname === "/black-hoodie", p.url());
await p.goto(base + "/password"); ok("signed in: /password skipped", new URL(p.url()).pathname === "/black-hoodie");
await p.goto(base + "/"); ok("signed in: / -> /black-hoodie", new URL(p.url()).pathname === "/black-hoodie");
ok("unknown page signed in -> 404", (await (await c.request.get(base + "/whatever", { headers: { accept: "text/html" }, maxRedirects: 0 })).status()) === 404);
await c.close();
c = await b.newContext({ viewport: { width: 1280, height: 900 } }); p = await c.newPage(); await p.goto(base + "/white-longsleeve?debug&noadapt"); await login(p);
ok("protected link -> after login back on that product (query kept)", new URL(p.url()).pathname === "/white-longsleeve" && p.url().includes("debug"), p.url());
await ready(p);
// 3. every product page directly, and refreshed
for (const pr of P) {
  // the veil fades out over 0.32 s after "ready" (before performance phase 2.5 a long first frame hid that fade from this check)
  await p.goto(`${base}/${pr.id}?debug&noadapt`); await ready(p); await p.waitForFunction(() => getComputedStyle(document.getElementById("veil")).opacity === "0", null, { timeout: 2000 }).catch(() => {}); const s = await state(p);
  const others = P.filter((x) => x.id !== pr.id).map((x) => `/${x.id}`);
  ok(`/${pr.id}: garment, name, price, sizes, cards`, (pr.part === "bottom" ? s.bkind === pr.garment && s.product === "black-hoodie" : s.kind === pr.garment && s.product === pr.id) && s.title === pr.title && s.price === pr.price && JSON.stringify(s.chart) === JSON.stringify(pr.sizes) && JSON.stringify(s.cards) === JSON.stringify(others) && s.veil === "0", (pr.part === "bottom" ? s.bkind : s.kind) + " " + s.title);
  await p.screenshot({ path: `${out}/page_${pr.id}.jpg`, quality: 80 });
}
await p.reload(); await ready(p); ok("refresh keeps the product", (await state(p)).path === `/${P.at(-1).id}`);
// 4. card click: URL, product, veil never shows the wrong garment; back / forward
await p.goto(`${base}/black-hoodie?debug&noadapt`); await ready(p);
const watch = () => p.evaluate(() => { const v = document.getElementById("veil"); window.__log = []; const f = () => { window.__log.push({ t: performance.now(), o: +getComputedStyle(v).opacity, kind: window.app.garment.kind, prod: window.app.product, title: document.getElementById("pTitle").textContent }); if (window.__log.length < 2000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
const judge = async (from, to, label) => { const L = await p.evaluate(() => window.__log); const covered = L.filter((x) => x.o > 0.99), start = L.findIndex((x) => x.o > 0.01);
  const shownWrong = L.filter((x) => x.o < 0.99 && x.prod !== from && x.prod !== to); const newBeforeCover = L.slice(0, L.findIndex((x) => x.o > 0.99)).filter((x) => x.prod === to && from !== to);
  const titleEarly = L.filter((x) => x.o < 0.99 && x.title !== P.find((q) => q.id === from).title && x.prod !== to);
  const t0 = L[start]?.t, end = L.findLastIndex((x) => x.o > 0.99), dur = end > start ? L[end].t - t0 : 0;
  ok(`${label}: veil covered ${Math.round(dur)} ms, no other garment visible, text changes only under the veil`, covered.length > 0 && dur >= 450 && !shownWrong.length && !newBeforeCover.length && !titleEarly.length, { dur: Math.round(dur), wrong: shownWrong.length, early: newBeforeCover.length, titleEarly: titleEarly.length }); };
await watch(); await p.click('#cards a[data-id="blue-tshirt"]'); await p.waitForFunction(() => window.app.product === "blue-tshirt" && getComputedStyle(document.getElementById("veil")).opacity === "0", null, { timeout: 60000 }); await p.waitForTimeout(400);
await judge("black-hoodie", "blue-tshirt", "hoodie -> blue tee (new mesh)"); let s = await state(p); ok("card click: URL and product", s.path === "/blue-tshirt" && s.kind === "tee");
await p.screenshot({ path: `${out}/after_click_blue.jpg`, quality: 80 });
await watch(); await p.click('#cards a[data-id="taupe-tshirt"]'); await p.waitForFunction(() => window.app.product === "taupe-tshirt" && getComputedStyle(document.getElementById("veil")).opacity === "0", null, { timeout: 60000 }); await p.waitForTimeout(400);
await judge("blue-tshirt", "taupe-tshirt", "blue tee -> taupe tee (cached mesh, own colour)");
await p.goBack(); await p.waitForFunction(() => window.app.product === "blue-tshirt" && getComputedStyle(document.getElementById("veil")).opacity === "0", null, { timeout: 60000 }); s = await state(p); ok("back -> blue tee", s.path === "/blue-tshirt" && s.title.includes("Frost"));
await p.goBack(); await p.waitForFunction(() => window.app.product === "black-hoodie" && getComputedStyle(document.getElementById("veil")).opacity === "0", null, { timeout: 60000 }); s = await state(p); ok("back -> black hoodie", s.path === "/black-hoodie" && s.kind === "hoodie");
await p.goForward(); await p.waitForFunction(() => window.app.product === "blue-tshirt" && getComputedStyle(document.getElementById("veil")).opacity === "0", null, { timeout: 60000 }); ok("forward -> blue tee", (await state(p)).path === "/blue-tshirt");
// 5. rapid clicks: the last one wins
await p.evaluate(() => { for (const id of ["white-longsleeve", "grey-hoodie", "black-longsleeve", "taupe-tshirt"]) document.querySelector(`#cards a[data-id="${id}"]`)?.click(); });
await p.waitForFunction(() => getComputedStyle(document.getElementById("veil")).opacity === "0" && window.app.product, null, { timeout: 90000 }); await p.waitForTimeout(800);
s = await state(p); ok("rapid clicks -> last one (taupe)", s.path === "/taupe-tshirt" && s.product === "taupe-tshirt" && s.kind === "tee", s.product);
// 6. a drag in progress when a product is chosen is let go
const box = await p.locator("#stage canvas").boundingBox(); await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.45); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.5, { steps: 5 });
await p.evaluate(() => document.querySelector('#cards a[data-id="black-longsleeve"]').click()); await p.mouse.up();
await p.waitForFunction(() => window.app.product === "black-longsleeve" && getComputedStyle(document.getElementById("veil")).opacity === "0", null, { timeout: 60000 });
ok("drag let go on product change", await p.evaluate(() => !window.app.input.grab && !window.app.input.mode && Object.values(window.app.ik.arms).every((a) => a.goal === 0)));
// 7. new tab with the usual keys: a real link
const [tab] = await Promise.all([c.waitForEvent("page"), p.click('#cards a[data-id="grey-hoodie"]', { modifiers: ["Meta"] })]); await tab.waitForLoadState(); ok("cmd-click opens the product in a new tab", new URL(tab.url()).pathname === "/grey-hoodie", tab.url()); ok("…and this tab stays", (await state(p)).path === "/black-longsleeve"); await tab.close();
// 8. failed load -> "Try again", then it loads
await p.route("**/live/tex/hoodie_r1_base.webp*", (r) => r.abort());   // * : the ?v=<hash> since performance phase 1
await p.goto(`${base}/white-longsleeve?debug&noadapt`); await ready(p); await p.evaluate(() => document.querySelector('#cards a[data-id="black-hoodie"]').click());
await p.waitForSelector("#veilFail:not([hidden])", { timeout: 30000 }).catch(() => {}); const failVisible = await p.isVisible("#retry"); ok("failed load shows 'Try again' (no endless animation)", failVisible && await p.evaluate(() => getComputedStyle(document.querySelector(".veil-tiger")).animationName === "none"));
await p.screenshot({ path: `${out}/load_failed.jpg`, quality: 80 });
await p.unroute("**/live/tex/hoodie_r1_base.webp*"); await p.click("#retry"); await p.waitForFunction(() => window.app.product === "black-hoodie" && getComputedStyle(document.getElementById("veil")).opacity === "0", null, { timeout: 60000 }).catch(() => {});
ok("retry loads the product", (await state(p)).product === "black-hoodie");
await c.close();
// 9. reduced motion: tiger still
c = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" }); p = await c.newPage(); await p.goto(`${base}/blue-tshirt?debug`); await login(p);
ok("reduced motion: tiger does not pulse", await p.evaluate(() => getComputedStyle(document.querySelector(".veil-tiger")).animationName === "none")); await ready(p); await c.close();
await b.close(); console.log(fails ? `${fails} FAILED` : "ALL PASSED");
