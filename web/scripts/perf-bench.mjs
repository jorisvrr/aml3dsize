// Runs the ?perf bench (src/live/perf.js) in Chrome with a phone-sized page, per product, and prints the tables.
//   PORT=4175 node --env-file=../.env scripts/perf-bench.mjs [products comma list] [extra query, e.g. "mobile"] [dpr 3] [cpu throttle 1]
// Desktop GPU and CPU are much faster than a phone: use it for the split (where the time goes) and for before/after, not as phone numbers.
import { chromium } from "playwright-core";
const ids = (process.argv[2] || "black-hoodie,blue-tshirt,white-longsleeve").split(","), extra = process.argv[3] || "mobile", dpr = +(process.argv[4] || 3), cpu = +(process.argv[5] || 1);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const id of ids) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on("pageerror", (e) => console.log("ERR", String(e)));
  if (cpu > 1) { const s = await c.newCDPSession(p); await s.send("Emulation.setCPUThrottlingRate", { rate: cpu }); }
  await p.goto(`http://127.0.0.1:${process.env.PORT || 4175}/${id}?perf&${extra}`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]);
  const t0 = Date.now(); await p.waitForSelector('body[data-ready="true"]', { timeout: 180000 }); const load = Date.now() - t0;
  await p.waitForTimeout(3500);
  const done = new Promise((r) => p.on("console", (m) => { if (m.text().startsWith("[perf]")) r(m.text()); }));
  await p.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent === "Bench").click());
  console.log(`== ${id}  load ${load} ms  (${extra}, dpr ${dpr}, cpu x${cpu})\n` + (await done));
  await c.close();
}
await b.close();
