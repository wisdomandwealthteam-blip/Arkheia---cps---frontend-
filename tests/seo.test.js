import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { tabFromLocation } from "../src/utils/navigation.js";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const TITLE = "ARKHEIA 7™ & ClearCheck™ | Execution & Account Verification";
const DESCRIPTION = "Pre-execution authority powered by ARKHEIA 7™ and deterministic account consistency verification with ClearCheck™ and ARKHEIA DVE™.";
const ORIGIN = "https://ericscott.ai";
const decode = (value) => value.replaceAll("&amp;", "&");

function attribute(tag, name) {
  return decode(tag.match(new RegExp(`\\b${name}="([^"]*)"`, "i"))?.[1] || "");
}

function meta(head, key) {
  const tags = [...head.matchAll(/<meta\b[^>]*>/gi)].map(([tag]) => tag);
  const matching = tags.filter((tag) => attribute(tag, "name") === key || attribute(tag, "property") === key);
  assert.equal(matching.length, 1, `one initial ${key} tag`);
  return attribute(matching[0], "content");
}

async function sourceFiles(directory) {
  const entries = await readdir(new URL(directory, root), { withFileTypes: true });
  const paths = await Promise.all(entries.map((entry) => entry.isDirectory()
    ? sourceFiles(`${directory}/${entry.name}`)
    : [`${directory}/${entry.name}`]));
  return paths.flat().filter((path) => /\.(jsx?|tsx?)$/.test(path));
}

test("initial HTML includes the exact canonical SEO and matching social tags", async () => {
  const html = await read("index.html");
  const head = html.match(/<head>([\s\S]*?)<\/head>/i)?.[1];
  assert.ok(head);
  const titles = [...head.matchAll(/<title>([^<]*)<\/title>/gi)];
  assert.equal(titles.length, 1);
  assert.equal(decode(titles[0][1]), TITLE);
  assert.equal(meta(head, "description"), DESCRIPTION);
  const canonicals = [...head.matchAll(/<link\b[^>]*>/gi)]
    .map(([tag]) => tag).filter((tag) => attribute(tag, "rel") === "canonical");
  assert.equal(canonicals.length, 1);
  assert.equal(attribute(canonicals[0], "href"), `${ORIGIN}/`);
  assert.equal(meta(head, "og:title"), TITLE);
  assert.equal(meta(head, "og:description"), DESCRIPTION);
  assert.equal(meta(head, "og:url"), `${ORIGIN}/`);
  assert.equal(meta(head, "og:type"), "website");
  assert.equal(meta(head, "og:site_name"), "ClearCheck™ by ARKHEIA DVE™");
  assert.equal(meta(head, "twitter:card"), "summary");
  assert.equal(meta(head, "twitter:title"), TITLE);
  assert.equal(meta(head, "twitter:description"), DESCRIPTION);
  assert.ok(TITLE.length < 60, "title under 60 characters");
  assert.ok(DESCRIPTION.length < 155, "description under 155 characters");
  assert.doesNotMatch(head, /netlify\.app|deploy-preview|localhost|onrender\.com/i, "no leftover preview or non-canonical origins in head");
});

test("JSON-LD structured data describes ARKHEIA 7™ and ClearCheck™ on the canonical origin", async () => {
  const html = await read("index.html");
  const head = html.match(/<head>([\s\S]*?)<\/head>/i)?.[1];
  const scripts = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1, "one JSON-LD block");
  const data = JSON.parse(scripts[0][1]);
  assert.equal(data["@context"], "https://schema.org");
  const names = data["@graph"].map((node) => node.name);
  assert.ok(names.includes("ARKHEIA 7™ — Deterministic Agent Gate"));
  assert.ok(names.includes("ClearCheck™ by ARKHEIA DVE™"));
  for (const node of data["@graph"]) {
    assert.equal(node.url, `${ORIGIN}/`);
  }
  const clearcheck = data["@graph"].find((node) => node.name === "ClearCheck™ by ARKHEIA DVE™");
  assert.match(clearcheck.description, /Informational only\./);
});

test("readable H1, H2, and ClearCheck text exist inside the original mount before JavaScript", async () => {
  const html = await read("index.html");
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1];
  assert.ok(body);
  const introduction = body.match(/<div id="root">([\s\S]*?)<\/div>/)?.[1];
  assert.ok(introduction);
  assert.match(introduction, /<h1\b[^>]*>ARKHEIA 7™ &amp; ClearCheck™<\/h1>/);
  assert.match(introduction, /<h2\b[^>]*>Execution &amp; Account Verification<\/h2>/);
  assert.ok(decode(introduction).includes(DESCRIPTION));
  assert.match(introduction, /informational/);
  assert.doesNotMatch(introduction, /<noscript|<script|\bhidden\b|aria-hidden|display\s*:\s*none|visibility\s*:\s*hidden|sr-only|opacity-0/i);
  assert.ok(body.indexOf('id="root"') < body.indexOf('<script type="module"'));
  const main = await read("src/main.jsx");
  assert.match(main, /ReactDOM\.createRoot\(document\.getElementById\("root"\)\)\.render\(/);
  assert.doesNotMatch(main, /hydrateRoot|innerHTML\s*=|replaceChildren\(/);
});

test("application source does not overwrite the initial title, description, or canonical tags", async () => {
  for (const path of await sourceFiles("src")) {
    const source = await read(path);
    assert.doesNotMatch(source, /document\.title\s*=|document\.head|react-helmet|<Helmet\b|querySelector\([^)]*(?:description|canonical|og:|twitter:)/i, path);
  }
});

test("robots and sitemap use only the canonical origin and existing distinct public paths", async () => {
  assert.equal(await read("public/robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  const xml = await read("public/sitemap.xml");
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, content]) => content);
  const routes = { "/": "home", "/privacy": "privacy", "/terms": "terms" };
  const urls = [];
  for (const entry of entries) {
    const location = entry.match(/<loc>([^<]+)<\/loc>/)?.[1];
    const url = new URL(location);
    assert.equal(url.origin, ORIGIN);
    assert.equal(url.search, "");
    assert.equal(url.hash, "");
    assert.ok(Object.hasOwn(routes, url.pathname), `distinct real route ${url.pathname}`);
    assert.equal(tabFromLocation(url), routes[url.pathname]);
    const lastmod = entry.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
    assert.match(lastmod, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(lastmod).toISOString().slice(0, 10), lastmod);
    assert.ok(new Date(lastmod).getTime() <= Date.now(), "lastmod is not in the future");
    assert.match(entry, /<changefreq>monthly<\/changefreq>/);
    urls.push(location);
  }
  assert.deepEqual(urls.sort(), Object.keys(routes).map((path) => `${ORIGIN}${path}`).sort());
});

test("Netlify publishes the Vite static build while retaining the existing SPA rewrite", async () => {
  const config = await read("netlify.toml");
  assert.match(config, /\[build\][\s\S]*command = "npm run build"[\s\S]*publish = "dist"/);
  assert.match(config, /VITE_API_BASE_URL = "https:\/\/arkheia-cps-10\.onrender\.com"/);
  const redirects = await read("public/_redirects");
  assert.match(redirects, /^\/sandbox \/index\.html 200$/m);
  assert.match(redirects, /^\/docs \/index\.html 200$/m);
  assert.match(redirects, /^\/\* \/404\.html 404$/m);
  assert.doesNotMatch(redirects, /^\/\*\s+\/index\.html\s+200$/m);
  assert.equal(JSON.parse(await read("package.json")).scripts.build, "vite build");
});
