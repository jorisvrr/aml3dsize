// Screenshots of every product page (top of the page and the recommendations row), desktop and phone.  node --env-file=../.env product-pages.mjs <outdir> [id,id,...]
import fs from "node:fs"; import { chromium } from "playwright-core";
const out = process.argv[2], U = `http://127.0.0.1:${process.env.PORT || 4173}`; fs.mkdirSync(out, { recursive: true });
const ids = (process.argv[3] || JSON.parse(fs.readFileSync(new URL("../src/products.json", import.meta.url))).products.map((p) => p.id).join(",")).split(",");
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const s = await b.newContext(), q = await s.newPage(); await q.goto(U + "/password"); await q.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([q.waitForNavigation(), q.keyboard.press("Enter")]); const st = await s.storageState(); await s.close();
for (const [n, w, h, mob, dpr] of [["desk", 1440, 900, 0, 1], ["phone", 390, 844, 1, 2]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: !!mob, hasTouch: !!mob, storageState: st }), p = await c.newPage();
  p.on("pageerror", (e) => console.log(n, "ERR", String(e))); p.on("response", (r) => r.status() >= 400 && console.log(n, r.status(), r.url()));
  for (const id of ids) { await p.goto(`${U}/${id}`); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on")); await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/${id}_${n}.png` }); const k = p.locator(".card").first(); await k.scrollIntoViewIfNeeded(); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${id}_${n}_recs.png` });
    console.log(n, id, await p.evaluate(() => [document.querySelector("h1")?.textContent?.trim(), [...document.querySelectorAll(".card")].map((x) => x.querySelector("a")?.getAttribute("href")).join(" ")].join(" | "))); }
  await c.close(); }
await b.close();
