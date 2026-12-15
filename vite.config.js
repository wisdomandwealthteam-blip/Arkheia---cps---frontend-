import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PAGE_METADATA } from "./src/utils/pageMetadata.js";
import { generatePublicPages, LEGACY_REDIRECTS, pageFile, renderPageHtml, STATIC_PAGE_PATHS } from "./scripts/generate-public-pages.mjs";

function connectRoute(server) {
  const verificationAssets = new Map([
    ["/wasm/verification/verification_wasm.js", "text/javascript; charset=utf-8"],
    ["/wasm/verification/verification_wasm_bg.wasm", "application/wasm"],
  ]);
  server.middlewares.use(async (req, res, next) => {
    if (/^\/wasm\/verification\//.test(req.url)) {
      res.setHeader("Cache-Control", "no-cache");
      if (/\.wasm(?:\?|$)/.test(req.url)) res.setHeader("Content-Type", "application/wasm");
    }
    const path = req.url.split("?", 1)[0];
    if (["GET", "HEAD"].includes(req.method) && verificationAssets.has(path)) {
      try {
        // Exact keys only: no decoded, user-provided relative filesystem paths.
        const file = resolve(server.config.publicDir, path.slice(1));
        const body = await readFile(file);
        res.statusCode = 200;
        res.setHeader("Content-Type", verificationAssets.get(path));
        res.setHeader("Content-Length", body.length);
        return res.end(req.method === "HEAD" ? "" : body);
      } catch (error) { return next(error); }
    }
    if (/^\/connect\/?(?:\?|$)/.test(req.url)) {
      req.url = req.url.replace(/^\/connect\/?/, "/connect.html");
    }
    next();
  });
}

function keepScrubFirst(html) {
  // Vite's dev transform prepends refresh/client scripts. Move the original
  // scrub, unmodified, ahead of those injected resources in the response.
  const scrub = html.match(/<script id="payment-return-scrub">[\s\S]*?<\/script>/)?.[0];
  if (!scrub) throw new Error("Missing payment-return scrub in HTML response.");
  return html.replace(scrub, "").replace(/<head\b[^>]*>/i, (head) => `${head}\n    ${scrub}`);
}

function publicPagesPlugin() {
  let config;
  async function serveHtml(server, preview) {
    server.middlewares.use(async (req, res, next) => {
      if (!["GET", "HEAD"].includes(req.method)) return next();
      let url;
      try { url = new URL(req.url, "http://vite.local"); } catch { return next(); }
      const path = url.pathname;
      const canonicalPath = path === "/" ? "/" : path.replace(/\/$/, "");
      const alias = Object.hasOwn(LEGACY_REDIRECTS, canonicalPath) ? LEGACY_REDIRECTS[canonicalPath] : null;
      if (alias || (path !== canonicalPath && STATIC_PAGE_PATHS.includes(canonicalPath))) {
        res.statusCode = 301;
        res.setHeader("Location", `${alias || canonicalPath}${url.search}`);
        return res.end();
      }
      if (!STATIC_PAGE_PATHS.includes(path)) {
        // Leave public files, API paths, and Vite's own modules alone. Unknown
        // document routes receive the existing real 404, never the SPA home.
        if (path.startsWith("/api/") || path.startsWith("/@") || path === "/__vite_ping" || path.startsWith("/src/") || path.startsWith("/node_modules/") || /\.[^/]+$/.test(path) || (req.headers.accept && !req.headers.accept.includes("text/html") && !req.headers.accept.includes("*/*"))) return next();
        try {
          const html = await readFile(resolve(config.root, "public/404.html"), "utf8");
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("X-Robots-Tag", "noindex, nofollow");
          return res.end(req.method === "HEAD" ? "" : html);
        } catch (error) { return next(error); }
      }
      try {
        let html;
        if (preview) {
          html = await readFile(resolve(config.root, config.build.outDir, pageFile(path)), "utf8");
        } else {
          const source = await readFile(resolve(config.root, "index.html"), "utf8");
          html = await server.transformIndexHtml(path, renderPageHtml(source, path), req.url);
        }
        html = keepScrubFirst(html);
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", PAGE_METADATA[path].private ? "no-store" : "no-cache");
        if (PAGE_METADATA[path].private) res.setHeader("X-Robots-Tag", "noindex, nofollow");
        return res.end(req.method === "HEAD" ? "" : html);
      } catch (error) { return next(error); }
    });
  }
  return {
    name: "route-specific-public-html",
    configResolved(resolved) { config = resolved; },
    configureServer(server) { serveHtml(server, false); },
    configurePreviewServer(server) { serveHtml(server, true); },
    async closeBundle() {
      if (config.command !== "build") return;
      const pages = await generatePublicPages({ outDir: resolve(config.root, config.build.outDir) });
      config.logger.info(`Generated ${pages.length} route-specific static HTML pages.`);
    },
  };
}

export default defineConfig({
  plugins: [react(), { name: "connect-route", configureServer: connectRoute, configurePreviewServer: connectRoute }, publicPagesPlugin()],
  build: {
    rollupOptions: {
      input: { main: "index.html", harmony: "harmony.html" },
    },
  },
  server: {
    port: 5173,
  },
});
