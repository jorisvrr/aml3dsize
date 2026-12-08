// Which requests fail (status >= 400) on the AML trouser pages, demo model and 170 cm average (8 Dec 2026).
//   node --env-file=../.env scripts/net-404.mjs
import { chromium } from "playwright-core";
const B = `http://127.0.0.1:${process.env.PORT || 4175}`;
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await (await b.newContext()).newPage();
p.on("response", (r) => { if (r.status() >= 400) console.log(r.status(), r.url().replace(B, "")); });
const settle = async () => { await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1500); };
for (const id of ["washed-black-denim", "black-sweatpants", "blue-tshirt"]) {
  await p.goto(`${B}/${id}?debug&noadapt`); if (await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); }
  await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await settle(); console.log("--", id);
  await p.evaluate(() => { if (document.getElementById("modelPanel").hidden) document.getElementById("modelBtn").click(); const r = document.getElementById("fitH"); r.value = "170"; r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector('#fitB button[data-build="average"]').click(); }); await settle(); console.log("--", id, "170");
}
// the record-feet.mjs path: product changes by click at 170 cm, then sweat XXL
for (const id of ["washed-black-denim", "black-sweatpants"]) { await p.evaluate((id) => document.querySelector(`#cards a[data-id="${id}"]`).click(), id); await settle(); console.log("-- click", id); }
await p.evaluate(() => document.querySelector('#sizeList li[data-size="XXL"]')?.click()); await settle(); console.log("-- XXL");
await b.close();
