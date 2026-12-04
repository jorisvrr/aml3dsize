// Fit-preview note: visible under the size selector and in the fit panel next to the fit state, desktop and phone.  node --env-file=../.env fit-note-visible.mjs <outdir>
import { chromium } from "playwright-core"; const U = "http://127.0.0.1:4173", out = process.argv[2];
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const s = await b.newContext(), q = await s.newPage(); await q.goto(U + "/password"); await q.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([q.waitForNavigation(), q.keyboard.press("Enter")]); const st = await s.storageState(); await s.close();
for (const [n, w, h, mob] of [["desk", 1440, 900, 0], ["phone", 390, 844, 1]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: !!mob, hasTouch: !!mob, storageState: st }), p = await c.newPage();
  await p.goto(U + "/blue-tshirt"); await p.waitForSelector('body[data-ready="true"]', { timeout: 120000 }); await p.waitForTimeout(1500);
  const el = p.locator("#fitDisclaimer"); await el.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${out}/note_${n}.png` });
  console.log(n, await el.evaluate((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { visible: r.height > 0, w: Math.round(r.width), fs: cs.fontSize, color: cs.color, text: e.textContent }; }));
  await p.click("#sizingBtn"); await p.waitForTimeout(300); await p.fill("#fitH", "165"); await p.dispatchEvent("#fitH", "input"); await p.click("#fitB button[data-build='broad']"); await p.waitForTimeout(2500);
  const f = p.locator("#fit"); await f.scrollIntoViewIfNeeded(); await f.screenshot({ path: `${out}/note_fit_${n}.png` }); console.log(n, "state:", await p.textContent("#fitState"), "| notes in panel:", await p.locator("#fit .fit-disclaimer").count(), "| top still visible:", await p.locator("#fitDisclaimer").isVisible());
  await c.close(); }
await b.close();
