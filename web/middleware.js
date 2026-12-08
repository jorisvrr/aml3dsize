// Password gate on Vercel (routing middleware): runs before EVERY file, so pages, scripts, models and textures are all behind it.
// Same behaviour and page as server/gate.mjs (the local server). The password lives only in the project's environment variable
// DEMO_PASSWORD. If that variable is missing, nothing is served at all.
export const config = { runtime: "edge" };

// the product pages (the ids in src/products.json; also in vercel.json's rewrites); the first one is where a login lands by default
const PRODUCT_PATHS = ["/black-hoodie", "/grey-hoodie", "/green-hoodie", "/taupe-tshirt", "/blue-tshirt", "/white-longsleeve", "/black-longsleeve", "/washed-black-denim", "/black-sweatpants"], HOME = PRODUCT_PATHS[0];
const COOKIE = "aml_demo", SESSION_MS = 8 * 3600_000, MAX_ATTEMPTS = 12, WINDOW_MS = 60_000;
const enc = new TextEncoder(), attempts = new Map();

function safeNext(next) {
  // only one of this site's own product pages (with its query); anything else (other sites, //host, \\, the entry page) -> the first product
  if (typeof next !== "string" || next.length > 512 || /[\\\s\u0000-\u001f]/.test(next)) return HOME;
  let u; try { u = new URL(next, "http://local"); } catch { return HOME; }
  if (u.origin !== "http://local" || !next.startsWith("/") || next.startsWith("//")) return HOME;
  return PRODUCT_PATHS.includes(u.pathname.replace(/\/+$/, "")) ? u.pathname.replace(/\/+$/, "") + u.search : HOME;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function gatePage({ next = HOME, error = "" } = {}) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="icon" href="data:,">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>À Main Levée · Private preview</title>
<style>
  :root { color-scheme: light; --ink: #111; --mute: #6b6b6b; --line: #d9d9d9; }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; background: #fff; color: var(--ink);
    font: 16px/1.4 ui-sans-serif, -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif; }
  body { display: grid; place-items: center; padding: 24px; padding-bottom: max(24px, env(safe-area-inset-bottom)); }
  main { width: 100%; max-width: 340px; text-align: center; }
  .mark { font-weight: 500; letter-spacing: 0.14em; font-size: 20px; margin: 0 0 6px; }
  .sub { color: var(--mute); font-size: 14px; margin: 0 0 36px; }
  form { display: grid; gap: 12px; }
  label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  input { width: 100%; height: 48px; border: 1px solid var(--line); border-radius: 0; padding: 0 14px;
    font: inherit; font-size: 16px; background: #fff; color: var(--ink); }
  input:focus { outline: 2px solid var(--ink); outline-offset: -1px; border-color: var(--ink); }
  button { height: 48px; border: 0; border-radius: 0; background: #222; color: #fff; font: inherit; font-weight: 500;
    letter-spacing: 0.02em; cursor: pointer; }
  button:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
  .err { color: #a3261b; font-size: 14px; min-height: 20px; margin: 4px 0 0; }
</style>
</head>
<body>
<main>
  <p class="mark">À MAIN LEVÉE</p>
  <p class="sub">Private preview</p>
  <form method="post" action="/password" autocomplete="off">
    ${next === HOME ? "" : `<input type="hidden" name="next" value="${escapeHtml(next)}">`}
    <label for="pw">Password</label>
    <input id="pw" name="password" type="password" placeholder="Password" required autofocus
      autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="err"${error ? ' aria-invalid="true"' : ""}>
    <button type="submit">Enter</button>
    <p class="err" id="err" role="alert">${escapeHtml(error)}</p>
  </form>
</main>
</body>
</html>`;
}


const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha = (s) => crypto.subtle.digest("SHA-256", enc.encode(String(s)));
function same(a, b) { const x = new Uint8Array(a), y = new Uint8Array(b); if (x.length !== y.length) return false; let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0; }
// sessions are signed with the password itself plus this project's own ids: changing the password ends every session
async function key() { return crypto.subtle.importKey("raw", await sha(`aml-session:${process.env.SESSION_SECRET || ""}:${process.env.VERCEL_PROJECT_ID || ""}:${process.env.DEMO_PASSWORD}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); }
async function sign(nonce) { return b64(await crypto.subtle.sign("HMAC", await key(), enc.encode(`v2:${nonce}`))); }
async function issue() { const nonce = `${(Date.now() + SESSION_MS).toString(36)}-${b64(crypto.getRandomValues(new Uint8Array(16)))}`; return `${nonce}.${await sign(nonce)}`; }
async function valid(token) {
  if (typeof token !== "string") return false;
  const [nonce, mac] = token.split("."); if (!nonce || !mac) return false;
  return same(enc.encode(mac), enc.encode(await sign(nonce))) && parseInt(nonce.split("-")[0], 36) > Date.now();
}
function cookieOf(request) { for (const part of (request.headers.get("cookie") || "").split(";")) { const i = part.indexOf("="); if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim(); } return undefined; }
function limited(ip) { const now = Date.now(), rec = attempts.get(ip) || { n: 0, t: now }; if (now - rec.t > WINDOW_MS) Object.assign(rec, { n: 0, t: now }); rec.n += 1; attempts.set(ip, rec); if (attempts.size > 5000) attempts.clear(); return rec.n > MAX_ATTEMPTS; }
const send = (status, body, headers = {}) => new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "same-origin", "X-Content-Type-Options": "nosniff", ...headers } });
const redirect = (to, headers = {}) => new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store", ...headers } });

export default async function middleware(request) {
  const url = new URL(request.url);
  if (!process.env.DEMO_PASSWORD) return send(503, "Private preview: not available right now.", { "Content-Type": "text/plain; charset=utf-8" });
  const authed = await valid(cookieOf(request));
  if (url.pathname === "/enter") return redirect(`/password${url.search}`);           // the entry page's earlier address
  if (url.pathname === "/password") {
    if (request.method === "POST") {
      if (limited((request.headers.get("x-forwarded-for") || "?").split(",")[0].trim())) return send(429, gatePage({ error: "Too many attempts. Wait a minute and try again." }), { "Retry-After": "60" });
      const text = await request.text(); if (text.length > 4096) return send(413, gatePage({ error: "Request too large." }));
      const form = new URLSearchParams(text), next = safeNext(form.get("next") ?? HOME);
      if (!same(await sha(form.get("password") ?? ""), await sha(process.env.DEMO_PASSWORD))) return send(401, gatePage({ next, error: "That password is not correct." }));
      return redirect(next, { "Set-Cookie": `${COOKIE}=${await issue()}; Path=/; HttpOnly; SameSite=Lax${url.protocol === "https:" ? "; Secure" : ""}` });
    }
    const next = safeNext(url.searchParams.get("next") ?? HOME);
    return authed ? redirect(next) : send(200, gatePage({ next }));                    // already signed in: no password page
  }
  if (url.pathname === "/") return redirect(authed ? `${HOME}${url.search}` : "/password");
  if (authed) return undefined;       // on to the file (product pages: rewritten to index.html in vercel.json)
  const wantsHtml = (request.headers.get("accept") || "").includes("text/html") || request.headers.get("sec-fetch-dest") === "document";
  if (request.method === "GET" && wantsHtml) { const back = safeNext(url.pathname + url.search); return redirect(back === HOME && !PRODUCT_PATHS.includes(url.pathname) ? "/password" : `/password?next=${encodeURIComponent(back)}`); }
  return send(401, "Password required.", { "Content-Type": "text/plain; charset=utf-8" });
}
