// Product switching in the T-shirt / long-sleeve dev preview, used like a visitor: the two colourways of one mesh, size and body kept,
// quick repeated choices, a choice while the fabric is being pulled, and the size grid (every chart size on a body).
//   node --env-file=../.env product-switch-dev.mjs <out dir> <tee|ls>
import { chromium } from "playwright-core"; import fs from "node:fs";
const [out, g = "tee"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const ids = g === "tee" ? ["taupe-tee", "blue-tee"] : ["white-longsleeve", "black-longsleeve"], sizes = g === "tee" ? ["S", "XXL"] : ["XS", "XXL"];
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/?debug&garment=${g}`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForTimeout(1500);
const state = () => p.evaluate(() => ({ title: document.querySelector("#pTitle").textContent, size: document.querySelector("#sizeLabel").textContent, fit: document.querySelector("#fitState").textContent, h: document.querySelector("#fitH").value, hDisabled: document.querySelector("#fitH").disabled, product: window.app?.product }));
const log = async (t) => console.log(t, JSON.stringify(await state()));
let n = 1; const shot = async (t) => p.locator("#stage").screenshot({ path: `${out}/${String(n++).padStart(2, "0")}_${t}.png` });
await log("start"); await shot("start");
await p.click(`[data-id="${ids[1]}"]`); await p.waitForTimeout(800); await log("second colourway"); await shot(ids[1]);
await p.click("#sizingBtn"); await p.click("#sizeBtn"); await p.click(`#opt-${sizes[0]}`); await p.$eval("#fitH", (e) => { e.value = "165"; e.dispatchEvent(new Event("input", { bubbles: true })); }); await p.click('#fitB [data-build="slim"]'); await p.waitForTimeout(2500); await log(`165 slim ${sizes[0]} (between two solved heights)`); await shot(`165_slim_${sizes[0]}`);
await p.click(`[data-id="${ids[0]}"]`); await p.waitForTimeout(1500); await log("back to the first colourway (size and body kept?)"); await shot(`${ids[0]}_165_slim_${sizes[0]}`);
await p.click("#sizeBtn"); await p.click(`#opt-${sizes[1]}`); await p.$eval("#fitH", (e) => { e.value = "200"; e.dispatchEvent(new Event("input", { bubbles: true })); }); await p.click('#fitB [data-build="broad"]'); await p.waitForTimeout(2500); await log(`200 broad ${sizes[1]}`); await shot(`200_broad_${sizes[1]}`);
await p.evaluate((ids) => { for (const id of [ids[1], ids[0], ids[1], ids[0], ids[1]]) document.querySelector(`[data-id="${id}"]`)?.click(); }, ids); await p.waitForTimeout(1500); await log("five quick clicks (the last one wins)"); await shot("after_quick_clicks");
const box = await p.locator("#stage canvas").boundingBox(); const cx = box.x + box.width * 0.5, cy = box.y + box.height * 0.62;
await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 40, cy + 30, { steps: 8 }); await log("dragging");
await p.evaluate((id) => document.querySelector(`[data-id="${id}"]`).click(), ids[0]); await p.waitForTimeout(300); await log("card chosen during drag");
await p.mouse.move(cx + 80, cy + 50, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(1500); await log("after release"); await shot("after_drag_switch");
await p.click("#fitReset"); await p.waitForTimeout(1500); await log("reset to the demo model"); await shot("reset");
console.log("errors:", errs.length ? errs : "none"); await b.close();
