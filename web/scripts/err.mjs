import { browser } from "./hand-lib.mjs"; const b = await browser(), c = await b.newContext({ viewport: { width: 600, height: 800 } }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", e.stack?.slice(0, 400))); p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(m.type(), m.text().slice(0, 400)));
p.on("response", (r) => r.status() >= 400 && console.log(r.status(), r.url().slice(-60)));
await p.goto(`http://127.0.0.1:${process.env.PORT}/?debug`); await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); await p.waitForTimeout(+process.argv[2] || 15000); console.log("ready", await p.evaluate(() => document.body.dataset.ready)); await b.close();
