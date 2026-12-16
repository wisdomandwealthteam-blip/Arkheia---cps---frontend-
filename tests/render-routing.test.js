import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PAGE_METADATA, PRIVATE_ROUTES, SITE_ORIGIN } from "../src/utils/pageMetadata.js";
import { ROUTES } from "../src/utils/navigation.js";
import {
  STATIC_PAGE_PATHS, LEGACY_REDIRECTS, escapeHtml, generatePublicPages, pageFile,
  routeIndexFile, renderPageHtml, renderNetlifyRedirects,
  renderRenderBlueprint, renderRenderHeaders, renderRenderRoutes,
} from "../scripts/generate-public-pages.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = await readFile(resolve(root, "index.html"), "utf8");
const scrub = (html) => html.match(/<script id="payment-return-scrub">[\s\S]*?<\/script>/)?.[0];
const routes = renderRenderRoutes();

// Deliberately small LOCAL MODEL of documented Render routing precedence.
// It is not an HTTP server, a live Render smoke test, or a redirect/query simulator.
// The production rule set is exact-only; this model rejects wildcard rules.
function modelRenderRequest(url, files, rules = routes) {
  const path = new URL(url, "https://ericscott.ai").pathname;
  const directoryIndex = path === "/" ? "/index.html" : `${path.replace(/\/$/, "")}/index.html`;
  const physicalFile = [path, directoryIndex].find((candidate) => files.has(candidate));
  if (physicalFile) return { status: 200, file: physicalFile, via: "file" };
  assert.ok(rules.every(({ source }) => !source.includes("*")), "model supports exact rules only");
  const rule = rules.find(({ source }) => source === path);
  if (!rule) return { status: 404, via: "native-not-found" };
  if (rule.type === "redirect") return { status: 301, location: rule.destination, via: "redirect" };
  return files.has(rule.destination)
    ? { status: 200, file: rule.destination, via: "rewrite" }
    : { status: 404, via: "native-not-found" };
}

const physicalFiles = () => new Set([
  ...STATIC_PAGE_PATHS.map((path) => `/${routeIndexFile(path)}`),
  ...STATIC_PAGE_PATHS.map((path) => `/${pageFile(path)}`),
  "/connect.html", "/harmony.html", "/assets/main-fixture.js", "/404.html",
]);

test("Render Blueprint snapshot matches the pure renderer and uses the supported static-site fields", async () => {
  const snapshot = await readFile(resolve(root, "render.yaml"), "utf8");
  assert.equal(snapshot, renderRenderBlueprint(), "regenerate render.yaml when the registry changes");
  assert.match(snapshot, /^services:\n  - type: web\n    name: Arkheia---cps---frontend-\n    runtime: static\n    repo: https:\/\/github\.com\/wisdomandwealthteam-blip\/Arkheia---cps---frontend-\n    branch: main\n    autoDeployTrigger: commit\n    buildCommand: "npm install && npm run build"\n    staticPublishPath: dist\n/m);
  assert.match(snapshot, /key: VITE_API_BASE_URL\n        value: "https:\/\/arkheia-cps-10\.onrender\.com"/);
  const snapshotRoutes = [...snapshot.matchAll(/^      - type: (rewrite|redirect)\n        source: (".*")\n        destination: (".*")$/gm)]
    .map(([, type, from, to]) => ({ type, source: JSON.parse(from), destination: JSON.parse(to) }));
  assert.deepEqual(snapshotRoutes, routes);
  const snapshotHeaders = [...snapshot.matchAll(/^      - path: (".*")\n        name: (".*")\n        value: (".*")$/gm)]
    .map(([, path, name, value]) => ({ path: JSON.parse(path), name: JSON.parse(name), value: JSON.parse(value) }));
  assert.deepEqual(snapshotHeaders, renderRenderHeaders());
  assert.doesNotMatch(snapshot, /^\s+(?:status|statusCode|redirectCode|startCommand|dockerfilePath|plan):/m);
  assert.equal(new Set(routes.map(({ source }) => source)).size, routes.length, "no duplicate rule sources");
  for (const rule of routes) {
    assert.deepEqual(Object.keys(rule), ["type", "source", "destination"]);
    assert.ok(!rule.source.includes("*"), "no catchall or broad product fallback");
    assert.notEqual(rule.destination, "/404.html", "a rewrite to 404.html returns 200, not a true 404");
    assert.notEqual(rule.source, "/", "Render does not apply rules at the domain root");
    assert.notEqual(rule.destination, "/index.html", "no homepage fallback");
  }
});

test("every client route has an exact clean/slash Render rule to its own HTML, including Connect", () => {
  assert.equal(STATIC_PAGE_PATHS.length, 29);
  assert.deepEqual(new Set(STATIC_PAGE_PATHS), new Set(Object.values(ROUTES).filter((path) => path !== "/connect")));
  assert.equal(routeIndexFile("/"), "index.html");
  assert.equal(routeIndexFile("/products/arkheia"), "products/arkheia/index.html");
  assert.equal(new Set(STATIC_PAGE_PATHS.map(routeIndexFile)).size, STATIC_PAGE_PATHS.length);
  assert.deepEqual(modelRenderRequest("/", physicalFiles()), { status: 200, file: "/index.html", via: "file" });
  for (const path of Object.values(ROUTES)) {
    for (const source of path === "/" ? [] : [path, `${path}/`]) {
      const destination = path === "/connect" ? "/connect.html" : `/${routeIndexFile(path)}`;
      assert.deepEqual(routes.find((rule) => rule.source === source), { type: "rewrite", source, destination });
      const result = modelRenderRequest(`${source}?campaign=one&session_id=cs_test_private_return`, physicalFiles());
      assert.equal(result.status, 200, source);
      assert.equal(result.file, destination, source);
    }
  }
});

test("legacy aliases are exact redirects in both forms and never claim nested routes", () => {
  const redirectRules = routes.filter(({ type }) => type === "redirect");
  assert.deepEqual(redirectRules, [
    { type: "redirect", source: "/musicguard", destination: "/provenance" },
    { type: "redirect", source: "/musicguard/", destination: "/provenance" },
    { type: "redirect", source: "/custos", destination: "/custody" },
    { type: "redirect", source: "/custos/", destination: "/custody" },
  ]);
  for (const [path, location] of Object.entries(LEGACY_REDIRECTS)) {
    for (const source of [path, `${path}/`]) {
      assert.deepEqual(modelRenderRequest(source, physicalFiles()), { status: 301, location, via: "redirect" });
    }
    assert.deepEqual(modelRenderRequest(`${path}/unknown`, physicalFiles()), { status: 404, via: "native-not-found" });
  }
});

test("local routing model preserves file shadowing and first match; unknown paths reach native 404", () => {
  const files = physicalFiles();
  for (const path of ["/missing", "/missing/", "/products/unknown", "/products/unknown/", "/products/arkheia/unknown", "/docs/missing", "/industries/unknown", "/industries", "/__proto__", "/constructor", "/connect/unknown", "/api/pilot/inquiries"]) {
    assert.deepEqual(modelRenderRequest(`${path}?tab=home`, files), { status: 404, via: "native-not-found" }, path);
  }
  for (const path of ["/harmony.html", "/assets/main-fixture.js", "/404.html", "/pages/proof.html"]) {
    assert.deepEqual(modelRenderRequest(path, files), { status: 200, file: path, via: "file" });
  }
  assert.deepEqual(modelRenderRequest("/proof", files, [{ type: "rewrite", source: "/proof", destination: "/index.html" }]), { status: 200, file: "/proof/index.html", via: "file" });
  const duplicateRules = [
    { type: "rewrite", source: "/example", destination: "/connect.html" },
    { type: "rewrite", source: "/example", destination: "/index.html" },
  ];
  assert.deepEqual(modelRenderRequest("/example", files, duplicateRules), { status: 200, file: "/connect.html", via: "rewrite" });
  assert.deepEqual(modelRenderRequest("/connect/", files), { status: 200, file: "/connect.html", via: "rewrite" });
  assert.deepEqual(modelRenderRequest("/musicguard", new Set([...files, "/musicguard"])), { status: 200, file: "/musicguard", via: "file" });
});

test("Render headers preserve baseline policies and no-store/noindex on every private shell form", () => {
  const headers = renderRenderHeaders();
  for (const [name, value] of [["Referrer-Policy", "no-referrer"], ["X-Content-Type-Options", "nosniff"], ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"]]) {
    assert.ok(headers.some((header) => header.path === "/*" && header.name === name && header.value === value));
  }
  for (const path of PRIVATE_ROUTES) {
    for (const shellPath of [path, `${path}/`, `/${routeIndexFile(path)}`, `/${pageFile(path)}`]) {
      assert.ok(headers.some((header) => header.path === shellPath && header.name === "Cache-Control" && header.value === "no-store"), shellPath);
      assert.ok(headers.some((header) => header.path === shellPath && header.name === "X-Robots-Tag" && header.value === "noindex, nofollow"), shellPath);
    }
  }
  assert.ok(headers.some((header) => header.path === "/sw.js" && header.value === "no-cache"));
  assert.ok(headers.some((header) => header.path === "/wasm/verification/*" && header.value === "no-cache"));
  assert.ok(headers.some((header) => header.path === "/wasm/verification/*.wasm" && header.value === "application/wasm"));
});

test("generator writes all directory indexes equal to pages HTML with metadata, resources, and unchanged early scrub", async (t) => {
  const output = await mkdtemp(resolve(root, ".render-routing-test-"));
  t.after(() => rm(output, { recursive: true, force: true }));
  const template = source.replace('src="/src/main.jsx"', 'src="/assets/main-fixture.js"')
    .replace("</head>", '  <link rel="stylesheet" href="/assets/main-fixture.css" />\n  </head>');
  const resources = { "main-fixture.js": "/* deterministic built module fixture */\n", "main-fixture.css": "/* deterministic built CSS fixture */\n" };
  await mkdir(resolve(output, "assets"));
  for (const [file, content] of Object.entries(resources)) await writeFile(resolve(output, "assets", file), content);
  await writeFile(resolve(output, "index.html"), template);
  const preserved = {
    "connect.html": await readFile(resolve(root, "public/connect.html"), "utf8"),
    "404.html": await readFile(resolve(root, "public/404.html"), "utf8"),
    "harmony.html": '<!doctype html><title>Harmony physical entry fixture</title><script src="/assets/harmony-fixture.js"></script>\n',
  };
  for (const [file, content] of Object.entries(preserved)) await writeFile(resolve(output, file), content);
  const generated = await generatePublicPages({ outDir: output });
  assert.equal(generated.length, STATIC_PAGE_PATHS.length);
  for (const path of STATIC_PAGE_PATHS) {
    const html = await readFile(resolve(output, routeIndexFile(path)), "utf8");
    const metadata = PAGE_METADATA[path];
    assert.equal(html, await readFile(resolve(output, pageFile(path)), "utf8"), path);
    assert.equal(html, renderPageHtml(template, path), path);
    assert.ok(html.includes(`<title>${escapeHtml(metadata.title)}</title>`), path);
    assert.ok(html.includes(`<meta name="description" content="${escapeHtml(metadata.description)}" />`), path);
    assert.ok(html.includes(`<meta name="robots" content="${metadata.robots}" />`), path);
    assert.ok(html.includes(`rel="canonical" href="${SITE_ORIGIN}${path}"`), path);
    assert.ok(html.includes(`property="og:url" content="${SITE_ORIGIN}${path}"`), path);
    assert.ok(html.includes(`name="twitter:title" content="${escapeHtml(metadata.title)}"`), path);
    assert.ok(html.includes(escapeHtml(metadata.heading)), path);
    assert.equal(scrub(html), scrub(template), "original early scrub is copied byte-for-byte");
    assert.ok(html.indexOf(scrub(html)) < html.search(/<link\b|<script\b[^>]*\bsrc=/i), "scrub precedes linked resources");
    assert.match(html, /src="\/assets\/main-fixture\.js"/);
    assert.match(html, /href="\/assets\/main-fixture\.css"/);
    assert.doesNotMatch(html, /src="\/src\/main\.jsx"|cs_test_private_return/);
    if (metadata.private) assert.doesNotMatch(html, /application\/ld\+json|<input\b|<textarea\b/);
    else assert.match(html, /id="page-structured-data" type="application\/ld\+json"/);
  }
  assert.equal(await readFile(resolve(output, "_redirects"), "utf8"), renderNetlifyRedirects());
  assert.equal(await readFile(resolve(output, "_redirects"), "utf8"), await readFile(resolve(root, "public/_redirects"), "utf8"), "Netlify snapshot remains portable and unchanged");
  for (const [file, content] of Object.entries(preserved)) assert.equal(await readFile(resolve(output, file), "utf8"), content, `${file} remains untouched`);
  for (const [file, content] of Object.entries(resources)) assert.equal(await readFile(resolve(output, "assets", file), "utf8"), content);
});
