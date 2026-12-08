import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

function connectRoute(server) {
  server.middlewares.use((req, res, next) => {
    if (/^\/wasm\/verification\//.test(req.url)) {
      res.setHeader("Cache-Control", "no-cache");
      if (/\.wasm(?:\?|$)/.test(req.url)) res.setHeader("Content-Type", "application/wasm");
    }
    if (/^\/connect\/?(?:\?|$)/.test(req.url)) {
      req.url = req.url.replace(/^\/connect\/?/, "/connect.html");
    }
    next();
  });
}

export default defineConfig({
  plugins: [react(), { name: "connect-route", configureServer: connectRoute, configurePreviewServer: connectRoute }],
  build: {
    rollupOptions: {
      input: { main: "index.html", harmony: "harmony.html" },
    },
  },
  server: {
    port: 5173,
  },
});
