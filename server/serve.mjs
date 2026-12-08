// Local production server for the private preview: password gate in front of web/dist.
// Run from the project root:  node --env-file=.env server/serve.mjs   (PORT defaults to 4173)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { createGate, PRODUCT_PATHS } from "./gate.mjs";

const ROOT = process.env.DIST ? path.resolve(process.env.DIST) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "web", "dist");   // DIST: another build (tests)
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "127.0.0.1";
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".csv": "text/csv; charset=utf-8",
  ".woff2": "font/woff2", ".ico": "image/x-icon", ".hdr": "application/octet-stream",
};
const COMPRESS = new Set([".html", ".js", ".css", ".json", ".glb", ".svg", ".csv", ".hdr"]);
const gzCache = new Map();

if (!fs.existsSync(path.join(ROOT, "index.html"))) {
  console.error(`No build found at ${ROOT}. Run the web build first.`);
  process.exit(1);
}
const gate = createGate({ cookie: `aml_demo_${PORT}` }); // own cookie per port, so two local servers do not log each other out

const server = http.createServer(async (req, res) => {
  try {
    if (await gate.handle(req, res)) return;
    const url = new URL(req.url, "http://local");
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith("/")) rel += "index.html";
    const file = path.resolve(ROOT, "." + rel);
    if (!file.startsWith(ROOT + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    let target = file;
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      // product pages are the one page (index.html), which picks the product from the address; anything else does not exist
      if (!PRODUCT_PATHS.includes(rel.replace(/\/+$/, "").replace(/\/index\.html$/, ""))) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" }).end("Not found."); return; }
      target = path.join(ROOT, "index.html");
    }
    const ext = path.extname(target).toLowerCase();
    const headers = {
      "Content-Type": TYPES[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-store" : (rel.startsWith("/assets/") || (rel.startsWith("/live/") && url.searchParams.has("v"))) ? "private, max-age=31536000, immutable" : "private, no-cache",   // as vercel.json: content-versioned files may be kept
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      Vary: "Accept-Encoding, Cookie",
    };
    const st = fs.statSync(target);
    headers.ETag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`; // "no-cache": the browser asks first (and so passes the gate) before it uses a stored copy
    if (req.headers["if-none-match"] === headers.ETag) { res.writeHead(304, headers).end(); return; }
    const body = fs.readFileSync(target);
    if (COMPRESS.has(ext) && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
      const key = target + ":" + fs.statSync(target).mtimeMs;
      let gz = gzCache.get(key);
      if (!gz) gzCache.set(key, (gz = zlib.gzipSync(body, { level: 9 })));
      res.writeHead(200, { ...headers, "Content-Encoding": "gzip", "Content-Length": gz.length });
      res.end(req.method === "HEAD" ? undefined : gz);
      return;
    }
    res.writeHead(200, { ...headers, "Content-Length": body.length });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("Server error");
  }
});
server.listen(PORT, HOST, () => console.log(`AML preview (password protected) on http://${HOST}:${PORT}`));
