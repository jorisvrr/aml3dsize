// Flat lays on the two trouser pages (8 Dec 2026, supplied front + back sheet), desktop and phone. Per page and viewport:
//   - the thumbnails offered: front, back, 3D (3D active on arrival);
//   - front, then back: the page's own file, decoded at its full size, shown contained (whole picture, its own proportions, not upscaled
//     past the stage), the model paused under it; front and back drawn at the same size (one canvas, one scale);
//   - back to 3D: model running again, camera, size and the trousers' fit exactly as before, no "No 3D preview" cover;
//   - screenshots of 3D / front / back.
//   node --env-file=../.env scripts/trouser-views.mjs <outdir> [base]
import fs from "node:fs"; import { chromium } from "playwright-core";
const [out, base = `http://127.0.0.1:${process.env.PORT || 4175}`] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
// front = AML's product photo, back = the generated sheet's back on the same canvas (8 Dec 2026, revised), labelled as a mockup
const NAT = { "washed-black-denim": "508,763", "black-sweatpants": "506,764" }, MOCK = "Illustration (mockup), not an AML product photo";
let fails = 0; const ok = (c, m, d = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", m, d ? JSON.stringify(d) : ""); };
for (const [vp, W, H, touch] of [["desktop", 1440, 900, false], ["phone", 390, 844, true]]) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: touch ? 3 : 1.5, hasTouch: touch, isMobile: touch }), p = await ctx.newPage(), errs = [];
  p.on("pageerror", (e) => errs.push(String(e).slice(0, 160))); p.on("response", (r) => { if (r.status() >= 400 && /\/page\/flat\//.test(r.url())) errs.push(`${r.status()} ${r.url()}`); });
  let first = true;
  for (const id of ["washed-black-denim", "black-sweatpants"]) {
    await p.goto(`${base}/${id}?debug&noadapt`); if (first && await p.$("#pw")) { await p.fill("#pw", process.env.DEMO_PASSWORD); await Promise.all([p.waitForNavigation(), p.keyboard.press("Enter")]); } first = false;
    await p.waitForSelector('body[data-ready="true"]', { timeout: 180000 }); await p.waitForFunction(() => !document.getElementById("veil").classList.contains("on"), null, { timeout: 120000 }); await p.waitForTimeout(1200);
    await p.locator("#stage").scrollIntoViewIfNeeded();
    const st = () => p.evaluate(() => { const o = window.app.orbit, B = window.live.bottoms, it = B.done[B.kind], im = document.getElementById("flatImg"), r = im.getBoundingClientRect(), sr = document.getElementById("stage").getBoundingClientRect();
      // the picture's drawn box inside the <img> box (object-fit: contain)
      const k = Math.min(r.width / (im.naturalWidth || 1), r.height / (im.naturalHeight || 1)), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
      return { btn: [...document.querySelectorAll(".view-btn")].filter((x) => !x.hidden).map((x) => x.dataset.view + (x.getAttribute("aria-pressed") === "true" ? "*" : "") + (x.querySelector("img")?.getAttribute("src") ? ":" + x.querySelector("img").getAttribute("src").split("/").pop() : "")).join(" "),
        flat: document.getElementById("stage").classList.contains("flat-on"), paused: !!window.live.paused, cover: !document.getElementById("noPreview").hidden, src: im.getAttribute("src"), nat: [im.naturalWidth, im.naturalHeight], fit: getComputedStyle(im).objectFit,
        drawn: [Math.round(dw), Math.round(dh)], inStage: r.left >= sr.left - 1 && r.right <= sr.right + 1 && r.top >= sr.top - 1 && r.bottom <= sr.bottom + 1, aspect: +(dw / dh).toFixed(4), natAspect: +((im.naturalWidth || 1) / (im.naturalHeight || 1)).toFixed(4),
        cam: [o.yaw, o.pitch, o.dist, ...o.target.toArray()].map((v) => +v.toFixed(4)).join(), size: document.getElementById("sizeLabel").textContent, fitState: JSON.stringify(it?.state), note: document.getElementById("flatNote").hidden ? "" : document.getElementById("flatNote").textContent, t: +window.app.character.action.time.toFixed(3) }; });
    const s0 = await st(); ok(s0.btn === `front:${id}-front.webp back:${id}-back.webp 3d*` && !s0.flat && !s0.cover, `${vp} ${id}: front, back and 3D offered, 3D active`, s0.btn);
    await p.locator("#stage").screenshot({ path: `${out}/${vp}_${id}_3d.png` });
    const drawn = {};
    for (const side of ["front", "back"]) {
      await p.click(`.view-btn[data-view="${side}"]`); await p.waitForTimeout(900); const s = await st(); drawn[side] = s.drawn;
      ok(s.flat && s.paused && s.src === `/page/flat/${id}-${side}.webp` && s.nat.join() === NAT[id] && s.fit === "contain" && Math.abs(s.aspect - s.natAspect) < 0.002 && s.inStage && s.note === (side === "back" ? MOCK : ""),
        `${vp} ${id} ${side}: own file at full size (${NAT[id]}), contained, proportions kept, inside the stage, model paused, ${side === "back" ? "labelled as a mockup" : "AML photo, no label"}`, { drawn: s.drawn, aspect: [s.aspect, s.natAspect], flat: s.flat, paused: s.paused, src: s.src, nat: s.nat, fit: s.fit, inStage: s.inStage, note: s.note });
      await p.locator("#stage").screenshot({ path: `${out}/${vp}_${id}_${side}.png` });
    }
    ok(drawn.front.join() === drawn.back.join(), `${vp} ${id}: front and back drawn at the same size`, drawn);
    await p.click('.view-btn[data-view="3d"]'); await p.waitForTimeout(900); const s3 = await st(); await p.waitForTimeout(500); const s3b = await st();
    ok(!s3.flat && !s3.paused && !s3.cover && s3.cam === s0.cam && s3.size === s0.size && s3.fitState === s0.fitState && s3b.t !== s3.t, `${vp} ${id}: back to 3D — camera, size and fit unchanged, model running`, { fit: s3.fitState, size: s3.size });
  }
  ok(!errs.length, `${vp}: no page errors, no missing flat lays`, errs); await ctx.close();
}
console.log(fails ? `${fails} FAILED` : "all ok"); await b.close();
