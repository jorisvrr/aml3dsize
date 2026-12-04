// The fit line under the controls, used like a visitor: open Sizing, pick a size, move the height slider, pick a build.
//   node fit-note-check.mjs <out dir> "h:build:size,..."
import { chromium } from "playwright-core"; import fs from "node:fs";
const [out, list] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 });
await p.click("#sizingBtn");
for (const it of list.split(",")) {
  const [h, build, size] = it.split(":");
  await p.click("#sizeBtn"); await p.click(`#opt-${size}`);
  await p.$eval("#fitH", (e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, h);
  await p.click(`#fitB [data-build="${build}"]`); await p.waitForTimeout(1500);
  const t = await p.textContent("#fitState"); console.log(it, "|", t);
  await p.locator("#fit").screenshot({ path: `${out}/${it.replace(/:/g, "_")}_note.png` });
}
await b.close();
