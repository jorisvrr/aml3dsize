// Password gate for the whole private preview (used by the production server and the Vite dev/preview servers).
// - The password is checked server-side against process.env.DEMO_PASSWORD (exact, case-sensitive).
// - Success sets an HttpOnly session cookie without Expires/Max-Age, so it lasts for the browser session.
// - Every other route (pages, model, textures, images) requires that cookie.
// Routes: /password is the entry page; / goes to /password (signed out) or the first product (signed in); every product has its own
// page (/black-hoodie, /grey-hoodie, ...). After the password, the visitor goes back to the product page they asked for, else /black-hoodie.
import crypto from "node:crypto";
import fs from "node:fs";

// the product pages: the ids in web/src/products.json (also listed in web/middleware.js and web/vercel.json for Vercel)
export const PRODUCT_PATHS = JSON.parse(fs.readFileSync(new URL("../web/src/products.json", import.meta.url), "utf8")).products.map((p) => `/${p.id}`);
export const HOME = PRODUCT_PATHS[0];

const SESSION_MS = 8 * 3600_000; // a login ends after 8 hours, also when the browser restores its old session
const MAX_ATTEMPTS = 12; // per IP per window
const WINDOW_MS = 60_000;

function sha256(s) {
  return crypto.createHash("sha256").update(String(s), "utf8").digest();
}

function parseCookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* a broken cookie is ignored */ }
  }
  return out;
}

export function safeNext(next) {
  // only one of this site's own product pages (with its query, e.g. ?debug); anything else (other sites, //host, \\, the entry page) -> the first product
  if (typeof next !== "string" || next.length > 512 || /[\\\s\u0000-\u001f]/.test(next)) return HOME;
  let u; try { u = new URL(next, "http://local"); } catch { return HOME; }
  if (u.origin !== "http://local" || !next.startsWith("/") || next.startsWith("//")) return HOME;
  return PRODUCT_PATHS.includes(u.pathname.replace(/\/+$/, "")) ? u.pathname.replace(/\/+$/, "") + u.search : HOME;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function gatePage({ next = HOME, error = "" } = {}) {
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

function readBody(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("body too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

export function createGate({ password = process.env.DEMO_PASSWORD, cookie: COOKIE = "aml_demo" } = {}) {
  if (!password) throw new Error("DEMO_PASSWORD is not set; refusing to serve the preview without a password.");
  const expected = sha256(password);
  const secret = crypto.randomBytes(32); // sessions end when the server restarts
  const attempts = new Map();

  const sign = (nonce) => crypto.createHmac("sha256", secret).update(`v2:${nonce}`).digest("base64url");
  const issue = () => {
    const nonce = `${(Date.now() + SESSION_MS).toString(36)}-${crypto.randomBytes(16).toString("base64url")}`;
    return `${nonce}.${sign(nonce)}`;
  };
  const valid = (token) => {
    if (typeof token !== "string") return false;
    const [nonce, mac] = token.split(".");
    if (!nonce || !mac) return false;
    const a = Buffer.from(mac);
    const b = Buffer.from(sign(nonce));
    return a.length === b.length && crypto.timingSafeEqual(a, b) && parseInt(nonce.split("-")[0], 36) > Date.now();
  };
  const limited = (ip) => {
    const now = Date.now();
    const rec = attempts.get(ip) || { n: 0, t: now };
    if (now - rec.t > WINDOW_MS) Object.assign(rec, { n: 0, t: now });
    rec.n += 1;
    attempts.set(ip, rec);
    return rec.n > MAX_ATTEMPTS;
  };

  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    });
    res.end(body);
  };

  /** Returns true when the request was answered by the gate (caller must stop). */
  async function handle(req, res) {
    const url = new URL(req.url, "http://local");
    const authed = valid(parseCookies(req.headers.cookie)[COOKIE]);
    const go = (to) => { res.writeHead(303, { Location: to, "Cache-Control": "no-store" }); res.end(); return true; };
    if (url.pathname === "/enter") return go(`/password${url.search}`);           // the entry page's earlier address
    if (url.pathname === "/password") {
      if (req.method === "POST") {
        const ip = req.socket.remoteAddress || "?";
        if (limited(ip)) {
          send(res, 429, gatePage({ error: "Too many attempts. Wait a minute and try again." }), { "Retry-After": "60" });
          return true;
        }
        let form;
        try {
          form = new URLSearchParams(await readBody(req));
        } catch {
          send(res, 413, gatePage({ error: "Request too large." }));
          return true;
        }
        const next = safeNext(form.get("next") ?? HOME);
        const ok = crypto.timingSafeEqual(sha256(form.get("password") ?? ""), expected);
        if (!ok) {
          send(res, 401, gatePage({ next, error: "That password is not correct." }));
          return true;
        }
        const secure = req.socket.encrypted || req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
        res.writeHead(303, {
          Location: next,
          "Set-Cookie": `${COOKIE}=${issue()}; Path=/; HttpOnly; SameSite=Lax${secure}`,
          "Cache-Control": "no-store",
        });
        res.end();
        return true;
      }
      if (authed) return go(safeNext(url.searchParams.get("next") ?? HOME));      // already signed in: no password page
      send(res, 200, gatePage({ next: safeNext(url.searchParams.get("next") ?? HOME) }));
      return true;
    }
    if (url.pathname === "/") return go(authed ? `${HOME}${url.search}` : "/password");
    if (authed) return false;
    const wantsHtml = (req.headers.accept || "").includes("text/html") || req.headers["sec-fetch-dest"] === "document";
    if (req.method === "GET" && wantsHtml) {
      const back = safeNext(url.pathname + url.search);
      return go(back === HOME && !PRODUCT_PATHS.includes(url.pathname) ? "/password" : `/password?next=${encodeURIComponent(back)}`);
    }
    res.writeHead(401, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    res.end("Password required.");
    return true;
  }

  return { handle };
}

/** Connect-style middleware for Vite's dev and preview servers. */
export function gateMiddleware(opts) {
  const gate = createGate(opts);
  return (req, res, next) => {
    gate.handle(req, res).then((done) => (done ? undefined : next()), next);
  };
}
