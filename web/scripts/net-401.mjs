// Which requests fail (status >= 400) from opening the page to logging in, loading and switching products.  node net-401.mjs
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); let phase = "open";
p.on("response", (r) => { if (r.status() >= 400) console.log(phase, r.status(), r.request().method(), r.request().resourceType(), new URL(r.url()).pathname); });
p.on("console", (m) => { if (m.type() === "error") console.log(phase, "console:", m.text(), JSON.stringify(m.location()), "page:", new URL(p.url()).pathname); });
p.context().on("request", (r) => { if (/favicon/.test(r.url())) console.log(phase, "request", new URL(r.url()).pathname); });
p.on("requestfailed", (r) => console.log(phase, "FAILED", new URL(r.url()).pathname, r.failure()?.errorText));
await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/`); await p.waitForTimeout(800);
phase = "login"; await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForTimeout(1500);
phase = "switch"; for (const id of ["grey-hoodie", "black-hoodie", "grey-hoodie"]) { await p.click(`[data-id="${id}"]`); await p.waitForTimeout(400); }
phase = "sizes"; await p.click("#sizingBtn"); await p.click("#sizeBtn"); await p.click("#opt-XS"); await p.waitForTimeout(1500);
console.log("done"); await b.close();
