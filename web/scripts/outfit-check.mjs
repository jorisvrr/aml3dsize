// Outfit per product: tops with the blue jeans, AML trousers with the black hoodie; never carried over, on clicks, direct addresses,
// refresh and back / forward; rapid switching ends on the last product. Every frame is sampled: while the white veil is not fully
// opaque the model must show either the outfit before or the outfit after a change, never a mix.
//   node --env-file=../.env scripts/outfit-check.mjs
import { chromium } from "playwright-core";
const B = `http://127.0.0.1:${process.env.PORT || 4175}`, TOPS = ["black-hoodie", "grey-hoodie", "green-hoodie", "taupe-tshirt", "blue-tshirt", "white-longsleeve", "black-longsleeve"], BOTS = { "washed-black-denim": "denim", "black-sweatpants": "sweat" };
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
const login = async (id) => { await p.goto(`${B}/${id}?debug&noadapt`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); } await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await settle(); await sampler(); };
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(450); };
const sampler = () => p.evaluate(() => { window.__s = []; const v = document.getElementById("veil"); const f = () => { const a = window.app, g = a.garment; window.__s.push({ o: +getComputedStyle(v).opacity, c: `${a.product}+${window.live.bottoms.kind || (g.meshes.Jeans?.visible ? "jeans" : "none")}`, n: Object.values(g.slots).filter((s) => s?.mesh?.parent).length }); requestAnimationFrame(f); }; requestAnimationFrame(f); });
const state = () => p.evaluate(() => { const a = window.app, g = a.garment; return { path: location.pathname, title: document.getElementById("pTitle").textContent, top: a.product, bot: window.live.bottoms.kind || null, jeans: !!g.meshes.Jeans?.visible, tops: Object.entries(g.slots).filter(([, s]) => s?.mesh?.parent).map(([k]) => k), size: document.getElementById("sizeLabel").textContent }; });
let fails = 0;
const check = async (label, id, before) => {
  const s = await state(), want = BOTS[id] ? { top: "black-hoodie", bot: BOTS[id], jeans: false } : { top: id, bot: null, jeans: true };
  const S = await p.evaluate(() => window.__s.splice(0)), after = `${s.top}+${s.bot || (s.jeans ? "jeans" : "none")}`;
  const mixed = S.filter((x) => x.o < 0.98 && x.c !== before && x.c !== after), extra = S.filter((x) => x.n !== 1);
  const ok = s.path === `/${id}` && s.top === want.top && s.bot === want.bot && s.jeans === want.jeans && s.tops.length === 1 && !mixed.length && !extra.length;
  if (!ok) fails++;
  console.log(ok ? "ok  " : "FAIL", label.padEnd(44), after.padEnd(32), `tops ${s.tops.join(",")}`, `size ${s.size}`, mixed.length ? `MIX ${[...new Set(mixed.map((x) => x.c))]}` : "", extra.length ? `n!=1 ${extra.length}` : "");
  return after;
};
const combo = async () => { const s = await state(); return `${s.top}+${s.bot || (s.jeans ? "jeans" : "none")}`; };
const click = async (id) => { const before = await combo(); await p.evaluate((id) => document.querySelector(`#cards a[data-id="${id}"]`).click(), id); await settle(); return before; };
// 1 every top after each AML trouser, and back to the trousers from every top
for (const bot of Object.keys(BOTS)) {
  await login(bot); await check(`direct ${bot}`, bot, "");
  for (const t of TOPS) { let x = await click(t); await check(`${bot} -> ${t}`, t, x); x = await click(bot); await check(`${t} -> ${bot}`, bot, x); }
}
// 2 denim <-> sweatpants
let x = await click("washed-black-denim"); await check("sweat -> denim", "washed-black-denim", x);
x = await click("black-sweatpants"); await check("denim -> sweat", "black-sweatpants", x);
// 3 back / forward
x = await combo(); await p.goBack(); await settle(); await check("back (to denim)", "washed-black-denim", x);
x = await combo(); await p.goBack(); await settle(); await check("back (to sweat)", "black-sweatpants", x);
x = await combo(); await p.goBack(); await settle(); await check("back (to black-longsleeve)", "black-longsleeve", x);
x = await combo(); await p.goForward(); await settle(); await check("forward (to sweat)", "black-sweatpants", x);
// 4 refresh on a top page after the trousers, direct top address
x = await click("blue-tshirt"); await check("sweat -> blue-tshirt", "blue-tshirt", x);
await p.reload(); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await settle(); await sampler(); await check("refresh blue-tshirt", "blue-tshirt", "");
x = await click("black-sweatpants"); await p.reload(); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await settle(); await sampler(); await check("refresh black-sweatpants", "black-sweatpants", "");
await login("green-hoodie"); await check("direct green-hoodie (after sweat)", "green-hoodie", "");
// 5 rapid switching: the last click wins
x = await combo(); await p.evaluate(async () => { for (const id of ["washed-black-denim", "taupe-tshirt", "black-sweatpants", "white-longsleeve"]) { document.querySelector(`#cards a[data-id="${id}"]`)?.click(); await new Promise((r) => setTimeout(r, 120)); } });
await settle(); await check("rapid denim,taupe,sweat,white-longsleeve", "white-longsleeve", x);
x = await combo(); await p.evaluate(async () => { for (const id of ["black-sweatpants", "black-longsleeve", "washed-black-denim"]) { document.querySelector(`#cards a[data-id="${id}"]`)?.click(); await new Promise((r) => setTimeout(r, 60)); } });
await settle(); await check("rapid sweat,black-longsleeve,denim", "washed-black-denim", x);
// 6 sizes: every page opens with its default size chosen (M; denim "30–32"), a picked size comes back on that product only
let s0 = await state(); const worn = await p.evaluate(() => { const B = window.live.bottoms; return B.kind ? B.done[B.kind].state.size : null; });
console.log("default size on", s0.path, s0.size, "model wears", worn, s0.size === "30–32" && worn === "W30" ? "ok" : "FAIL"); if (!(s0.size === "30–32" && worn === "W30")) fails++;
await click("grey-hoodie"); s0 = await state(); if (s0.size !== "M") fails++; console.log("grey-hoodie opens with", s0.size);
await p.evaluate(() => document.querySelector('#sizeList li[data-size="L"]').click()); await settle();
const g1 = await p.evaluate(() => window.app.fit?.state?.size); await click("black-sweatpants"); const s1 = await state(); await click("taupe-tshirt"); const s2 = await state(); await click("grey-hoodie"); const s3 = await state();
const g3 = await p.evaluate(() => window.app.fit?.state?.size);
console.log("sizes: grey-hoodie L (model", g1, ") -> sweat", s1.size, "-> taupe tee", s2.size, "-> grey-hoodie", s3.size, "(model", g3, ")", s1.size === "M" && s2.size === "M" && s3.size === "L" && g3 === "L" ? "ok" : "FAIL"); if (!(s1.size === "M" && s2.size === "M" && s3.size === "L" && g3 === "L")) fails++;
// 7: the black hoodie under the AML trousers is always its default size (the approved fit), whatever was picked on the hoodie's own page
await click("black-hoodie"); await p.evaluate(() => document.querySelector('#sizeList li[data-size="XL"]').click()); await settle();
const h1 = await p.evaluate(() => window.app.fit?.state?.size); await click("washed-black-denim"); const h2 = await p.evaluate(() => window.app.fit?.state?.size);
await click("black-sweatpants"); const h3 = await p.evaluate(() => window.app.fit?.state?.size); await click("black-hoodie"); const h4 = await state(); const h5 = await p.evaluate(() => window.app.fit?.state?.size);
const hok = h1 === "XL" && h2 === "M" && h3 === "M" && h4.size === "XL" && h5 === "XL"; if (!hok) fails++;
console.log("hoodie under trousers: picked XL on its page (model", h1, ") -> denim model", h2, "-> sweat model", h3, "-> back on the hoodie", h4.size, "(model", h5, ")", hok ? "ok" : "FAIL");
console.log(fails ? `${fails} FAILED` : "all ok"); await b.close();
