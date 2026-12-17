import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
export default defineConfig(({ mode }) => {
  const local = loadEnv(mode, fileURLToPath(new URL(".", import.meta.url)), "API_PROXY_");
  const proxyTarget = process.env.API_PROXY_TARGET || local.API_PROXY_TARGET || "http://127.0.0.1:3001";
  return {
    test: { include: ["src/**/*.test.{ts,tsx}"] },
    plugins: [react()],
    resolve: { alias: { "@transporte/shared/route-report": fileURLToPath(new URL("../shared/route-report.ts", import.meta.url)) } },
    optimizeDeps: { include: ["@transporte/shared"] },
    build: { commonjsOptions: { include: [/node_modules/, /shared[\\/]dist/] } },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { "/api": { target: proxyTarget, changeOrigin: true } },
    },
    preview: {
      port: 5173,
      strictPort: true,
      proxy: { "/api": { target: proxyTarget, changeOrigin: true } },
    },
  };
});
