import { defineConfig, loadEnv, type Plugin } from "vite";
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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, "..", "");
  const password = env.DEMO_PASSWORD || process.env.DEMO_PASSWORD || "";
  if (!password) throw new Error("DEMO_PASSWORD missing: copy .env.example to .env in the project root.");
  return {
    plugins: [passwordGate(password)],
    server: { host: "127.0.0.1", port: 5173 },
    preview: { host: "127.0.0.1", port: 4173 },
    build: { target: "es2022", assetsInlineLimit: 0 },
  };
});
