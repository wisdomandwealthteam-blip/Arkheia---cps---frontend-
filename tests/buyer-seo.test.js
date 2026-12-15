import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, createServer, preview } from "vite";
import { PAGE_METADATA, PUBLIC_ROUTES, PRIVATE_ROUTES, SITE_ORIGIN, getPageMetadata, updatePageMetadata } from "../src/utils/pageMetadata.js";
import { escapeHtml, pageFile, renderMetadata, renderNetlifyRedirects, renderPageHtml, STATIC_PAGE_PATHS } from "../scripts/generate-public-pages.mjs";
import { PAYMENT_CASES, SIMULATION_NOTICE } from "../src/utils/paymentCases.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = await readFile(resolve(root, "index.html"), "utf8");
const scrub = (html) => html.match(/<script id="payment-return-scrub">[\s\S]*?<\/script>/)?.[0];
const scrubHash = "602992b80aee6941f1837915d61a4356ec74ab415e13241729aa9ad16e2a2b7b";
const decode = (value) => value.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#39;", "'");
function content(html, key) {
  const matches = [...html.matchAll(/<meta\b[^>]*>/g)].map(([tag]) => tag).filter((tag) => tag.includes(`name="${key}"`) || tag.includes(`property="${key}"`));
  assert.equal(matches.length, 1, `exactly one ${key}`);
  return decode(matches[0].match(/content="([^"]*)"/)[1]);
}
function assertRoute(html, path) {
  const metadata = PAGE_METADATA[path];
  assert.equal(decode(html.match(/<title>([^<]*)<\/title>/)[1]), metadata.title);
  assert.equal(content(html, "description"), metadata.description);
  assert.equal(content(html, "robots"), metadata.robots);
  assert.equal(content(html, "og:title"), metadata.title);
  assert.equal(content(html, "og:description"), metadata.description);
  assert.equal(content(html, "og:url"), `${SITE_ORIGIN}${path}`);
  assert.equal(content(html, "twitter:title"), metadata.title);
  assert.equal(content(html, "twitter:description"), metadata.description);
  assert.equal([...html.matchAll(/rel="canonical"/g)].length, 1);
  assert.match(html, new RegExp(`rel="canonical" href="${SITE_ORIGIN}${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
  assert.ok(html.includes(`<h1 class="mt-4 font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">${escapeHtml(metadata.heading)}</h1>`));
  assert.match(html, /<main\b/);
  assert.match(html, /href="\/docs"/);
  assert.equal(createHash("sha256").update(scrub(html)).digest("hex"), scrubHash, "original payment scrub unchanged");
  const scrubPosition = html.indexOf('id="payment-return-scrub"');
  const resource = html.search(/<link\b|<script\b[^>]*\bsrc=/i);
  assert.ok(resource > scrubPosition, "scrub precedes all linked resources and module scripts");
}

let devServer;
let previewServer;
let temporaryOutput;
let devOrigin;
let previewOrigin;
test.before(async () => {
  temporaryOutput = await mkdtemp(resolve(tmpdir(), "ericscott-route-seo-"));
  await build({ root, logLevel: "silent", build: { outDir: temporaryOutput, emptyOutDir: true } });
  devServer = await createServer({ root, logLevel: "silent", server: { host: "127.0.0.1", port: 0, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  await devServer.listen();
  devOrigin = `http://127.0.0.1:${devServer.httpServer.address().port}`;
  previewServer = await preview({ root, logLevel: "silent", build: { outDir: temporaryOutput }, preview: { host: "127.0.0.1", port: 0 } });
  previewOrigin = `http://127.0.0.1:${previewServer.httpServer.address().port}`;
});
test.after(async () => {
  if (devServer) await devServer.close();
  if (previewServer) await new Promise((resolveClose, reject) => previewServer.httpServer.close((error) => error ? reject(error) : resolveClose()));
  if (temporaryOutput) await rm(temporaryOutput, { recursive: true, force: true });
});

test("public buyer titles and descriptions are distinct canonical route metadata", () => {
  assert.equal(new Set(PUBLIC_ROUTES.map((path) => PAGE_METADATA[path].title)).size, PUBLIC_ROUTES.length);
  assert.equal(new Set(PUBLIC_ROUTES.map((path) => PAGE_METADATA[path].description)).size, PUBLIC_ROUTES.length);
  for (const path of PUBLIC_ROUTES) {
    assert.equal(PAGE_METADATA[path].canonical, `${SITE_ORIGIN}${path}`);
    assert.equal(PAGE_METADATA[path].robots, "index, follow");
    assert.ok(PAGE_METADATA[path].title.length <= 60);
    assert.ok(PAGE_METADATA[path].description.length <= 160);
  }
});

test("metadata normalization ignores queries and unknown routes are non-indexable", () => {
  assert.equal(getPageMetadata("/products/arkheia/?campaign=one#detail"), PAGE_METADATA["/products/arkheia"]);
  assert.equal(getPageMetadata({ pathname: "/docs/", search: "?session_id=secret" }), PAGE_METADATA["/docs"]);
  for (const path of ["/missing", "/products/unknown", "/docs/missing", "/__proto__", "/constructor"]) {
    assert.equal(getPageMetadata(path).robots, "noindex, nofollow");
    assert.equal(getPageMetadata(path).canonical, null);
  }
});

for (const path of PUBLIC_ROUTES) {
  test(`${path} has meaningful route-specific initial HTML in raw dev and static preview`, async () => {
    for (const origin of [devOrigin, previewOrigin]) {
      const response = await fetch(`${origin}${path}?campaign=one&session_id=cs_test_private_return_sentinel`, { headers: { Accept: "text/html", "User-Agent": "Googlebot" } });
      assert.equal(response.status, 200);
      const html = await response.text();
      assertRoute(html, path);
      assert.doesNotMatch(html, /cs_test_private_return_sentinel|campaign=one/, "request query never enters static metadata or body");
      if (path !== "/") assert.doesNotMatch(html, /<h1\b[^>]*>Verify AI-initiated payments before money moves<\/h1>/, "no homepage fallback");
    }
  });
}

for (const path of PRIVATE_ROUTES) {
  test(`${path} serves a private noindex shell without account data in dev and preview`, async () => {
    for (const origin of [devOrigin, previewOrigin]) {
      const response = await fetch(`${origin}${path}`, { headers: { Accept: "text/html" } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
      assert.equal(response.headers.get("cache-control"), "no-store");
      const html = await response.text();
      assertRoute(html, path);
      assert.doesNotMatch(html, /<input\b|<textarea\b|<pre\b|DEMO_ONLY_NON_AUTHORIZING|application\/ld\+json/);
      assert.match(html, /No owner token, customer identity, report, order, or billing record is embedded/);
    }
  });
}

test("unknown document routes return real 404 in dev and preview, including prototype-like paths", async () => {
  for (const origin of [devOrigin, previewOrigin]) for (const path of ["/missing", "/products/unknown", "/docs/missing", "/industries/unknown", "/__proto__", "/constructor"]) {
    const response = await fetch(`${origin}${path}?tab=home`, { headers: { Accept: "text/html", "User-Agent": "Twitterbot" } });
    assert.equal(response.status, 404, path);
    assert.match(await response.text(), /<h1>Page Not Found<\/h1>/);
  }
});

test("exact aliases, trailing slashes, HEAD responses, and standalone Connect remain working", async () => {
  for (const origin of [devOrigin, previewOrigin]) {
    for (const [path, destination] of [["/musicguard", "/provenance"], ["/custos", "/custody"], ["/pilot/", "/pilot"], ["/pilots/", "/pilots"], ["/products/musicguard/", "/products/musicguard"]]) {
      const response = await fetch(`${origin}${path}?campaign=one`, { redirect: "manual" });
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), `${destination}?campaign=one`);
    }
    const head = await fetch(`${origin}/proof`, { method: "HEAD" });
    assert.equal(head.status, 200); assert.equal(await head.text(), "");
    const connect = await fetch(`${origin}/connect`);
    assert.equal(connect.status, 200);
    assert.match(await connect.text(), /Connect with Eric Scott/);
  }
});

test("allowlisted verification JS and WASM serve original bytes before Vite public import handling", async () => {
  for (const origin of [devOrigin, previewOrigin]) {
    for (const [filename, mime] of [["verification_wasm.js", "text/javascript"], ["verification_wasm_bg.wasm", "application/wasm"]]) {
      const response = await fetch(`${origin}/wasm/verification/${filename}?import&t=synthetic`);
      assert.equal(response.status, 200);
      assert.ok(response.headers.get("content-type").startsWith(mime));
      assert.equal(response.headers.get("cache-control"), "no-cache");
      const expected = await readFile(resolve(root, "public/wasm/verification", filename));
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected, "original static asset, not a Vite publicDir import error");
    }
  }
});

test("static generation covers every supported route and retains built module resources", async () => {
  assert.equal(new Set(STATIC_PAGE_PATHS.map(pageFile)).size, STATIC_PAGE_PATHS.length);
  const generatedRules = await readFile(resolve(temporaryOutput, "_redirects"), "utf8");
  assert.equal(generatedRules, renderNetlifyRedirects());
  assert.equal(generatedRules, await readFile(resolve(root, "public/_redirects"), "utf8"), "checked-in routing snapshot cannot drift");
  const redirects = generatedRules.trim().split("\n");
  for (const path of STATIC_PAGE_PATHS) {
    assert.ok(redirects.includes(`${path} /${pageFile(path)} ${path === "/" ? "200" : "200!"}`), path);
    const html = await readFile(resolve(temporaryOutput, pageFile(path)), "utf8");
    assertRoute(html, path);
    assert.match(html, /src="\/assets\/main-[^"/]+\.js"/);
    const resources = [...html.matchAll(/(?:src|href)="(\/assets\/[^"?]+)"/g)];
    assert.ok(resources.length >= 2, "built JS and CSS remain linked");
    for (const [, resource] of resources) assert.ok((await readFile(resolve(temporaryOutput, resource.slice(1)))).length > 0);
    assert.doesNotMatch(html, /src="\/src\/main\.jsx"/);
  }
  const index = await readFile(resolve(temporaryOutput, "index.html"), "utf8");
  assertRoute(index, "/");
  assert.equal(index, await readFile(resolve(temporaryOutput, pageFile("/")), "utf8"), "file-shadowed root uses the same generated homepage");
  for (const file of ["404.html", "connect.html"]) {
    assert.equal(await readFile(resolve(temporaryOutput, file), "utf8"), await readFile(resolve(root, "public", file), "utf8"), `${file} copied intact`);
  }
  await assert.rejects(readFile(resolve(temporaryOutput, "pilot-inquiry-form.html")), { code: "ENOENT" });
  const harmony = await readFile(resolve(temporaryOutput, "harmony.html"), "utf8");
  assert.match(harmony, /src="\/assets\/harmony-[^"/]+\.js"/);
  assert.equal(redirects.at(-1), "/* /404.html 404");
  assert.throws(() => renderPageHtml(source, "/unknown"), /Unsupported static page/);
  assert.throws(() => renderPageHtml(source.replace(scrub(source), ""), "/docs"), /Missing required early payment-return scrub/);
});

test("payment proof is complete synthetic evidence and ClearCheck has no static sensitive intake", () => {
  const proof = renderPageHtml(source, "/proof");
  assert.match(proof, /id="sample-record"/);
  assert.match(proof, new RegExp(SIMULATION_NOTICE.replaceAll(".", "\\.")));
  for (const record of PAYMENT_CASES) for (const value of Object.values(record)) {
    if (value === record.ruleId) continue;
    assert.ok(proof.includes(escapeHtml(value)), value);
  }
  assert.match(proof, /does not independently recompute canonical hashes or verify Ed25519/);
  for (const path of ["/products/clearcheck", "/clearcheck"]) {
    const html = renderPageHtml(source, path);
    assert.doesNotMatch(html, /<input\b|<textarea\b|<form\b|consumer_name|ssn_last4/);
    assert.match(html, /informational/i);
  }
  assert.match(renderPageHtml(source, "/products/musicguard"), /does not establish ownership, clear rights/);
  const edge = renderPageHtml(source, "/products/edgeverify");
  for (const field of ["node_attestation_valid", "telemetry_within_bounds", "offline_queue_hash"]) assert.ok(edge.includes(field));
  assert.doesNotMatch(edge, /firmware|environment fields|device integrity/);
  const music = renderPageHtml(source, "/products/musicguard");
  for (const field of ["isrc", "audio_fingerprint_sha256", "rights_cleared", "splits_bps", "10000"]) assert.ok(music.includes(field));
  for (const path of ["/products/arkheia", "/products/clearcheck", "/products/musicguard", "/products/edgeverify"]) {
    const html = renderPageHtml(source, path);
    const headings = [...html.matchAll(/<h2\b[^>]*>([^<]+)<\/h2>/g)].map(([, value]) => decode(value));
    assert.deepEqual(headings, ["Who it’s for", "What it checks", "Example", "What it does not do", "One next step"]);
  }
  assert.equal(escapeHtml('<img src="x" onerror=\'y\'>&'), "&lt;img src=&quot;x&quot; onerror=&#39;y&#39;&gt;&amp;");
  assert.equal([...renderMetadata("/docs").matchAll(/<title>/g)].length, 1);
});

function mockDocument() {
  const nodes = [];
  const head = {
    appendChild(node) { nodes.push(node); node.parentNode = head; },
    querySelectorAll(selector) {
      return nodes.filter((node) => selector.split(",").some((part) => {
        const match = part.trim().match(/^(\w+)\[(\w+)="([^"]+)"\]$/);
        return match && node.tagName === match[1] && node.attributes[match[2]] === match[3];
      }));
    },
  };
  return { nodes, head, title: "", createElement(tagName) { return { tagName, attributes: {}, parentNode: null, textContent: "", setAttribute(key, value) { this.attributes[key] = value; }, remove() { nodes.splice(nodes.indexOf(this), 1); this.parentNode = null; } }; } };
}

test("client navigation replaces metadata without duplicates and clears indexability on private and missing routes", () => {
  const doc = mockDocument();
  updatePageMetadata("/", doc);
  const duplicate = doc.createElement("meta"); duplicate.setAttribute("name", "description"); doc.head.appendChild(duplicate);
  for (const path of ["/products/clearcheck", "/proof", "/pilot", "/signin", "/dashboard", "/docs"]) {
    const metadata = updatePageMetadata(path, doc);
    assert.equal(doc.title, metadata.title);
    assert.equal(doc.head.querySelectorAll('meta[name="description"]').length, 1);
    assert.equal(doc.head.querySelectorAll('meta[name="description"]')[0].attributes.content, metadata.description);
    assert.equal(doc.head.querySelectorAll('meta[name="robots"]')[0].attributes.content, metadata.robots);
    assert.equal(doc.head.querySelectorAll('link[rel="canonical"]')[0].attributes.href, metadata.canonical);
    assert.equal(doc.head.querySelectorAll('script[id="page-structured-data"]').length, metadata.private ? 0 : 1);
  }
  updatePageMetadata("/missing", doc);
  assert.equal(doc.head.querySelectorAll('link[rel="canonical"]').length, 0);
  assert.equal(doc.head.querySelectorAll('meta[property="og:url"]').length, 0);
  assert.equal(doc.head.querySelectorAll('script[id="page-structured-data"]').length, 0);
  assert.equal(doc.head.querySelectorAll('meta[name="robots"]')[0].attributes.content, "noindex, nofollow");
});

test("metadata utility safely does nothing when document is absent or incomplete", () => {
  const original = globalThis.document;
  try {
    delete globalThis.document;
    assert.equal(updatePageMetadata("/docs"), PAGE_METADATA["/docs"]);
    assert.equal(updatePageMetadata("/signin", null), PAGE_METADATA["/signin"]);
    assert.equal(updatePageMetadata("/pilot", {}), PAGE_METADATA["/pilot"]);
  } finally { if (original !== undefined) globalThis.document = original; }
});
