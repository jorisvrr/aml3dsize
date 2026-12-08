// Image views in the viewer: thumbnails per product (only verified flat lays), flat lay over the paused model, back to 3D with camera /
// pose / size unchanged, product change goes back to 3D and never shows the previous product's pictures.
//   node --env-file=../.env scripts/views-check.mjs <outdir> [w] [h]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, W = "1280", H = "860"] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await (await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1.5, hasTouch: +W < 600 })).newPage();
p.on("pageerror", (e) => console.log("ERR", String(e)));
await p.goto(`http://127.0.0.1:4175/blue-tshirt?debug&noadapt`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(500); };
await settle(); let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", m); };
const st = () => p.evaluate(() => { const L = window.live, a = window.app, c = a.camera; return { views: !document.getElementById("views").hidden, btn: [...document.querySelectorAll(".view-btn")].filter((x) => !x.hidden).map((x) => x.dataset.view + (x.getAttribute("aria-pressed") === "true" ? "*" : "") + (x.querySelector("img")?.getAttribute("src") ? ":" + x.querySelector("img").getAttribute("src").split("/").pop() : "")).join(" "), flat: document.getElementById("flat").classList.contains("on"), img: document.getElementById("flatImg").getAttribute("src"), paused: !!L.paused, cam: c.position.toArray().map((v) => +v.toFixed(4)).join(","), t: +a.character.action.time.toFixed(3), size: document.getElementById("sizeLabel").textContent, resetShown: getComputedStyle(document.getElementById("reset3d")).display !== "none", hShown: getComputedStyle(document.getElementById("modelH")).display !== "none" }; });
let s0 = await st(); console.log(JSON.stringify(s0)); ok(s0.btn.includes("front") && s0.btn.includes("back") && s0.btn.includes("3d*"), "tee: front, back, 3D (3D active)");
await p.locator("#stage").screenshot({ path: `${out}/v_3d.png` });
await p.click('.view-btn[data-view="front"]'); await p.waitForTimeout(700); let s1 = await st(); await p.waitForTimeout(600); let s1b = await st(); console.log(JSON.stringify(s1));
ok(s1.flat && s1.paused && s1.img.endsWith("blue-tshirt-front.webp") && !s1.resetShown && !s1.hShown && s1.btn.includes("front*"), "front flat lay shown, model paused, reset + height hidden");
ok(s1.t === s1b.t, "idle does not advance while paused");
await p.locator("#stage").screenshot({ path: `${out}/v_front.png` });
await p.click('.view-btn[data-view="back"]'); await p.waitForTimeout(700); const s2 = await st(); ok(s2.img.endsWith("blue-tshirt-back.webp") && s2.btn.includes("back*"), "back flat lay");
await p.locator("#stage").screenshot({ path: `${out}/v_back.png` });
await p.click('.view-btn[data-view="3d"]'); await p.waitForTimeout(700); const s3 = await st(); ok(!s3.flat && !s3.paused && s3.cam === s0.cam && s3.resetShown && s3.hShown, "3D back: camera unchanged, running, controls shown");
await p.waitForTimeout(500); const s3b = await st(); ok(s3b.t !== s3.t, "idle runs again");
// rAF count: one loop only (frames per second roughly as before)
const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const o = window.live.step.bind(window.live); window.live.step = (dt) => { n++; return o(dt); }; setTimeout(() => { window.live.step = o; r(n); }, 1000); })); ok(fps < 75, `one loop: ${fps} steps / s`);
// product change while a flat lay is shown -> 3D, the new product's thumbnails
await p.click('.view-btn[data-view="front"]'); await p.waitForTimeout(500);
await p.evaluate(() => document.querySelector('#cards a[data-id="washed-black-denim"]').click()); await settle(); const s4 = await st(); console.log(JSON.stringify(s4));
ok(!s4.flat && !s4.paused && s4.btn === "front:washed-black-denim-front.webp back:washed-black-denim-back.webp 3d*", "denim: back to 3D, its front and back offered (flat lays supplied 8 Dec 2026)");
await p.locator("#stage").screenshot({ path: `${out}/v_denim3d.png` });
await p.click('.view-btn[data-view="front"]'); await p.waitForTimeout(700); await p.locator("#stage").screenshot({ path: `${out}/v_denimfront.png` });
await p.evaluate(() => document.querySelector('#cards a[data-id="black-hoodie"]').click()); await settle(); const s5 = await st(); ok(!s5.views && !s5.flat && !s5.paused, "black hoodie: no verified flat lay, no thumbnails, 3D");
await p.evaluate(() => document.querySelector('#cards a[data-id="green-hoodie"]').click()); await settle(); const s6 = await st(); ok(s6.btn.includes("green-hoodie-front") && s6.btn.includes("green-hoodie-back"), "green hoodie: front and back");
await p.click('.view-btn[data-view="back"]'); await p.waitForTimeout(700); await p.locator("#stage").screenshot({ path: `${out}/v_greenback.png` });
await p.goBack(); await settle(); const s7 = await st(); ok(!s7.flat && !s7.views, "back button -> black hoodie in 3D");
console.log(fails ? `${fails} FAILED` : "all ok"); await b.close();
