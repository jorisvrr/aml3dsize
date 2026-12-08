import { defineConfig, loadEnv, type Plugin } from "vite";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
// @ts-expect-error plain ESM module shared with the production server
import { gateMiddleware } from "../server/gate.mjs";

// The whole preview (dev and `vite preview`) sits behind the same server-side password gate.
function passwordGate(password: string): Plugin {
  return {
    name: "aml-password-gate",
    configureServer(server) {
      server.middlewares.use(gateMiddleware({ password }));
    },
    configurePreviewServer(server) {
      server.middlewares.use(gateMiddleware({ password }));
    },
  };
}

// Content versions of everything under public/live (src/live/asset.js appends ?v=<hash>; the server may then let browsers keep
// those files for a year). Legacy iterations that no default page path requests live in web/archive/live (performance phase 3): outside
// public/, so never in the build or the deployment. The dev server still serves them under /live/... (and lists them, so hasAsset() sees
// them), so every debug switch keeps working locally; server/serve.mjs does the same for a build with ARCHIVE=1.
function liveVersions(): Plugin {
  const root = path.resolve(__dirname, "public"), archive = path.resolve(__dirname, "archive"), ID = "virtual:asset-versions", RID = "\0" + ID;
  let build = false;
  const walk = (d: string): string[] => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
  let memo: Record<string, string> | null = null;   // one pass over the files per build (in dev: every time, files may change)
  const versions = () => {
    if (build && memo) return memo;
    const out: Record<string, string> = {};
    for (const top of build ? [root] : [archive, root])   // dev: public/ wins over the archive for the same name
      for (const f of walk(path.join(top, "live"))) out["/" + path.relative(top, f).split(path.sep).join("/")] = createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 10);
    return build ? (memo = out) : out;
  };
  return {
    name: "aml-live-versions",
    configResolved(c) { build = c.command === "build"; },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rel = decodeURIComponent((req.url || "").split("?")[0]);
        if (!rel.startsWith("/live/") || fs.existsSync(path.join(root, rel))) return next();
        const a = path.resolve(archive, "." + rel);
        if (!a.startsWith(archive + path.sep) || !fs.existsSync(a) || fs.statSync(a).isDirectory()) return next();
        res.setHeader("Cache-Control", "no-store"); fs.createReadStream(a).pipe(res);
      });
    },
    resolveId(id) { return id === ID ? RID : null; },
    load(id) { return id === RID ? `export default ${JSON.stringify(versions())};` : null; },
    // /live/ addresses in index.html (if any) get the same versioned address as the loaders ask for, so they are one download and
    // one stored copy
    transformIndexHtml(html) { const V = versions(); return html.replace(/(href|src)="(\/live\/[^"?#]+)"/g, (m, a, u) => (V[u] ? `${a}="${u}?v=${V[u]}"` : m)); },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, "..", "");
  const password = env.DEMO_PASSWORD || process.env.DEMO_PASSWORD || "";
  if (!password) throw new Error("DEMO_PASSWORD missing: copy .env.example to .env in the project root.");
  return {
    plugins: [passwordGate(password), liveVersions()],
    server: { host: "127.0.0.1", port: 5173 },
    preview: { host: "127.0.0.1", port: 4173 },
    build: { target: "es2022", assetsInlineLimit: 0 },
  };
});
