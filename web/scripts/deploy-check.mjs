// Is the pushed version live on Vercel? (8 Dec 2026)   node --env-file=../.env scripts/deploy-check.mjs [base] [expected index-*.js]
// Signs in through the gate (password from the environment, never printed), then: which index-*.js the site serves (against the local
// build, or the name given), the product routes, a few trouser files that must / must not exist, and the same files WITHOUT the cookie
// (must be refused). WAIT=<seconds>: keep checking until the expected build is served.
const base = process.argv[2] || "https://amainleveemember3d.vercel.app";
import fs from "node:fs";
const want = process.argv[3] || (fs.readFileSync(new URL("../dist/index.html", import.meta.url), "utf8").match(/assets\/index-[^"]+\.js/) || [])[0];
const pw = process.env.DEMO_PASSWORD; if (!pw) { console.log("no DEMO_PASSWORD in the environment"); process.exit(2); }
const H = { accept: "text/html" };
const login = async () => { const r = await fetch(`${base}/password`, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded", ...H }, body: new URLSearchParams({ password: pw }) }); const c = (r.headers.get("set-cookie") || "").split(";")[0]; return { status: r.status, cookie: c }; };
const check = async () => {
  const L = await login(); if (!L.cookie) return { ok: false, line: `login ${L.status}, no session cookie` };
  const g = (p, auth = true, html = false) => fetch(base + p, { redirect: "manual", headers: { ...(auth ? { cookie: L.cookie } : {}), ...(html ? H : {}) } });
  const page = await g("/washed-black-denim", true, true), body = await page.text(), served = (body.match(/assets\/index-[^"]+\.js/) || [])[0];
  const out = { login: L.status, served, want, live: served === want, routes: {}, files: {}, noCookie: {} };
  for (const r of ["/black-hoodie", "/washed-black-denim", "/black-sweatpants", "/blue-tshirt"]) out.routes[r] = (await g(r, true, true)).status;
  for (const f of ["/live/trousers/denim/mesh.bin", "/live/trousers/denim/orig_W28.bin", "/live/trousers/denim/170_average_W30.bin", "/live/trousers/sweat/180_slim_S.bin", "/live/shoes_37.bin"]) out.files[f] = (await g(f)).status;
  for (const f of ["/live/trousers/denim/mesh.bin", "/live/shoes_37.bin", "/live/character_fashion_w.glb"]) out.noCookie[f] = (await g(f, false)).status;
  out.lastModified = page.headers.get("last-modified"); out.age = page.headers.get("age");
  return { ok: out.live, line: JSON.stringify(out) };
};
const until = Date.now() + 1000 * +(process.env.WAIT || 0);
for (;;) { const r = await check(); console.log(new Date().toISOString().slice(11, 19), r.line); if (r.ok || Date.now() > until) process.exit(r.ok ? 0 : 1); await new Promise((s) => setTimeout(s, 30000)); }
