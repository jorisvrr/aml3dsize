// Local stand-in for Vercel: runs web/middleware.js in front of a folder of files.  PORT=4197 node --env-file=../../.env edge-serve.mjs <dist>
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const mw = (await import(pathToFileURL(path.resolve(import.meta.dirname, "../middleware.js")))).default, ROOT = path.resolve(process.argv[2] || "../dist"), T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
http.createServer(async (q, s) => {
  const ch = []; for await (const c of q) ch.push(c);
  const r = await mw(new Request(`http://127.0.0.1:${process.env.PORT}${q.url}`, { method: q.method, headers: Object.fromEntries(Object.entries(q.headers).map(([k, v]) => [k, String(v)])), body: ["GET", "HEAD"].includes(q.method) ? undefined : Buffer.concat(ch) }));
  if (r) { s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer())); }
  let f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(ROOT)) return s.writeHead(403).end(); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html"); if (!fs.existsSync(f)) return s.writeHead(404).end();
  s.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); s.end(q.method === "HEAD" ? undefined : fs.readFileSync(f));
}).listen(+process.env.PORT, "127.0.0.1", () => console.log("edge stand-in on", process.env.PORT));
