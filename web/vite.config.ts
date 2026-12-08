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
// those files for a year). Files listed in perf-exclude.json (legacy iterations no default page path requests) are left out of
// the build output; the originals stay in public/ for local comparisons.
function liveVersions(): Plugin {
  const root = path.resolve(__dirname, "public"), ID = "virtual:asset-versions", RID = "\0" + ID;
  const excluded = new Set<string>(JSON.parse(fs.readFileSync(path.resolve(__dirname, "perf-exclude.json"), "utf8")).files);
  let build = false, outDir = "";
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  let memo: Record<string, string> | null = null;   // one pass over the files per build (in dev: every time, files may change)
  const versions = () => {
    if (build && memo) return memo;
    const out: Record<string, string> = {};
    for (const f of walk(path.join(root, "live"))) {
      const rel = "/" + path.relative(root, f).split(path.sep).join("/");
      if (build && excluded.has(rel)) continue;
      out[rel] = createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 10);
    }
    return build ? (memo = out) : out;
  };
  return {
    name: "aml-live-versions",
    configResolved(c) { build = c.command === "build"; outDir = path.resolve(c.root, c.build.outDir); },
    resolveId(id) { return id === ID ? RID : null; },
    load(id) { return id === RID ? `export default ${JSON.stringify(versions())};` : null; },
    // the page's own early downloads (<link rel="preload">) get the same versioned address as the loaders ask for, so they are one
    // download and one stored copy
    transformIndexHtml(html) { const V = versions(); return html.replace(/(href|src)="(\/live\/[^"?#]+)"/g, (m, a, u) => (V[u] ? `${a}="${u}?v=${V[u]}"` : m)); },
    closeBundle() { if (!build) return; let n = 0, bytes = 0; for (const rel of excluded) { const f = path.join(outDir, rel); if (fs.existsSync(f)) { bytes += fs.statSync(f).size; fs.rmSync(f); n++; } } console.log(`perf-exclude: ${n} legacy files (${(bytes / 1e6).toFixed(1)} MB) left out of ${path.basename(outDir)}`); },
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
