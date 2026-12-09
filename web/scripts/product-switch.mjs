// Collection switching used like a visitor: cards, size, body, quick repeated choices, a choice during a drag.  node product-switch.mjs <out dir> [w h]
import { chromium } from "playwright-core"; import fs from "node:fs";
const [out, W = 1440, Hh = 900] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: +W, height: +Hh } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/black-hoodie?debug`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForTimeout(1500);
const state = () => p.evaluate(() => ({ title: document.querySelector("#pTitle").textContent, price: document.querySelector("#pPrice").textContent, size: document.querySelector("#sizeLabel").textContent, guide: document.querySelector("#guideTitle").textContent, chart: [...document.querySelectorAll("#chart thead th")].map((x) => x.textContent).join(" "), cards: [...document.querySelectorAll("#cards .card")].map((c) => c.querySelector("[data-id]")?.dataset.id || (c.querySelector(".card-btn") ? "inert" : "empty")).join(","), fit: document.querySelector("#fitState").textContent, product: window.app.product || "black-hoodie", colour: window.app.garment.hoodie.material.color.toArray().map((v) => +v.toFixed(3)).join(","), mode: window.app.input.mode, grab: !!window.app.input.grab }));
const log = async (t) => console.log(t, JSON.stringify(await state()));
await log("start"); await p.screenshot({ path: `${out}/01_page_start.png`, fullPage: true });
await p.click('[data-id="grey-hoodie"]'); await p.waitForTimeout(800); await log("grey"); await p.locator("#stage").screenshot({ path: `${out}/02_grey_stage.png` }); await p.screenshot({ path: `${out}/03_page_grey.png`, fullPage: true });
await p.click("#sizingBtn"); await p.click("#sizeBtn"); await p.click("#opt-XS"); await p.$eval("#fitH", (e) => { e.value = "200"; e.dispatchEvent(new Event("input", { bubbles: true })); }); await p.click('#fitB [data-build="broad"]'); await p.waitForTimeout(2500); await log("grey 200 broad XS"); await p.locator("#stage").screenshot({ path: `${out}/04_grey_200_broad_XS.png` });
await p.click('[data-id="black-hoodie"]'); await p.waitForTimeout(1500); await log("back to black (size and body kept?)"); await p.locator("#stage").screenshot({ path: `${out}/05_black_200_broad_XS.png` });
await p.click('[data-id="taupe-tee"]', { force: true }).catch(() => {}); await p.waitForTimeout(300); await log("inert tee card clicked");
await p.evaluate(() => { for (const id of ["grey-hoodie", "black-hoodie", "grey-hoodie", "black-hoodie", "grey-hoodie"]) document.querySelector(`[data-id="${id}"]`)?.click(); }); await p.waitForTimeout(1500); await log("five quick clicks (only those cards present at each moment)");
// a choice while the fabric is being pulled
const box = await p.locator("#stage canvas").boundingBox(); const cx = box.x + box.width * 0.5, cy = box.y + box.height * 0.62;
await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 40, cy + 30, { steps: 8 }); await log("dragging");
await p.evaluate(() => document.querySelector("#cards [data-id]").click()); await p.waitForTimeout(300); await log("card chosen during drag");
await p.mouse.move(cx + 80, cy + 50, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(1500); await log("after release"); await p.locator("#stage").screenshot({ path: `${out}/06_after_drag_switch.png` });
console.log("errors:", errs.length ? errs : "none"); await b.close();
