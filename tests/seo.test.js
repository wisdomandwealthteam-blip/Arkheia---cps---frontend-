import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PAGE_METADATA, PUBLIC_ROUTES, SITE_NAME, SITE_ORIGIN, SOCIAL_IMAGE } from "../src/utils/pageMetadata.js";
import { pageFile } from "../scripts/generate-public-pages.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const { title: TITLE, description: DESCRIPTION } = PAGE_METADATA["/"];
const ORIGIN = SITE_ORIGIN;
const decode = (value) => value.replaceAll("&amp;", "&").replaceAll("&quot;", '"');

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

test("initial homepage includes canonical buyer SEO and matching social tags", async () => {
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
  assert.equal(meta(head, "robots"), "index, follow");
  assert.equal(meta(head, "og:title"), TITLE);
  assert.equal(meta(head, "og:description"), DESCRIPTION);
  assert.equal(meta(head, "og:url"), `${ORIGIN}/`);
  assert.equal(meta(head, "og:type"), "website");
  assert.equal(meta(head, "og:site_name"), SITE_NAME);
  assert.equal(meta(head, "og:image"), SOCIAL_IMAGE);
  assert.equal(meta(head, "twitter:card"), "summary");
  assert.equal(meta(head, "twitter:title"), TITLE);
  assert.equal(meta(head, "twitter:description"), DESCRIPTION);
  assert.equal(meta(head, "twitter:image"), SOCIAL_IMAGE);
  assert.ok(TITLE.length < 60, "title under 60 characters");
  assert.ok(DESCRIPTION.length <= 160, "description under 160 characters");
  assert.doesNotMatch(head, /netlify\.app|deploy-preview|localhost|onrender\.com/i, "no leftover preview or non-canonical origins in head");
});

test("JSON-LD describes the public homepage honestly on the canonical origin", async () => {
  const html = await read("index.html");
  const head = html.match(/<head>([\s\S]*?)<\/head>/i)?.[1];
  const scripts = [...head.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1, "one JSON-LD block");
  const data = JSON.parse(scripts[0][1]);
  assert.equal(data["@context"], "https://schema.org");
  const website = data["@graph"].find((node) => node["@type"] === "WebSite");
  const webpage = data["@graph"].find((node) => node["@type"] === "WebPage");
  assert.equal(website.name, SITE_NAME);
  assert.equal(webpage.name, TITLE);
  assert.equal(webpage.description, DESCRIPTION);
  for (const node of data["@graph"]) assert.equal(node.url, `${ORIGIN}/`);
  assert.equal(data["@graph"].some((node) => node["@type"] === "Review" || node.aggregateRating || node.offers), false, "no invented reviews or commercial claims");
});

test("readable payment-verification hero and simulation exist before JavaScript", async () => {
  const html = await read("index.html");
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1];
  assert.ok(body);
  const introduction = body.match(/<div id="root">([\s\S]*?)<\/div>/)?.[1];
  assert.ok(introduction);
  assert.match(introduction, /<h1\b[^>]*>Verify AI-initiated payments before money moves\.<\/h1>/);
  assert.match(introduction, /PAYMENT VERIFICATION FOR FINANCE TEAMS/);
  assert.match(introduction, /<h2\b[^>]*>Try a \$12,500 sample payment<\/h2>/);
  assert.match(introduction, /When AI proposes a vendor payment, check it against your rules before money moves\. Try a sample payment and see why it passes or gets held\./);
  for (const phrase of ["$10,000.00", "$13,000.00", "Held", "Allowed (simulated)", "Verifier unavailable", "Simulation. No invoice is scanned and no money moves.", "does not authorize settlement"]) assert.ok(introduction.includes(phrase), phrase);
  assert.match(introduction, /Try the payment demo/);
  assert.doesNotMatch(introduction, /id="platform-architecture"/);
  assert.match(introduction, /href="\/#payment-demo"/);
  assert.match(introduction, /href="\/pilot"/);
  assert.doesNotMatch(introduction, /<noscript|<script|\bhidden\b|aria-hidden|display\s*:\s*none|visibility\s*:\s*hidden|sr-only|opacity-0/i);
  assert.ok(body.indexOf('id="root"') < body.indexOf('<script type="module"'));
  const main = await read("src/main.jsx");
  assert.match(main, /ReactDOM\.createRoot\(document\.getElementById\("root"\)\)\.render\(/);
  assert.doesNotMatch(main, /hydrateRoot|innerHTML\s*=|replaceChildren\(/);
});

test("client metadata updates are centralized and browser-free safe", async () => {
  const component = await read("src/components/PageMetadata.jsx");
  assert.match(component, /useEffect/);
  assert.match(component, /updatePageMetadata\(currentPath\)/);
  assert.match(component, /pathname \?\? path/);
  const utility = await read("src/utils/pageMetadata.js");
  assert.match(utility, /if \(!doc\?\.head \|\| typeof doc\.createElement !== "function"\) return metadata/);
  assert.doesNotMatch(utility, /innerHTML|outerHTML|localStorage|sessionStorage/);
  for (const path of await sourceFiles("src")) {
    if (path === "src/utils/pageMetadata.js") continue;
    const source = await read(path);
    assert.doesNotMatch(source, /document\.title\s*=|document\.head|react-helmet|<Helmet\b|querySelector\([^)]*(?:description|canonical|og:|twitter:)/i, path);
  }
});

test("robots and sitemap use the canonical public buyer routes and exclude private tools", async () => {
  assert.equal(await read("public/robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  const xml = await read("public/sitemap.xml");
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, content]) => content);
  const urls = [];
  for (const entry of entries) {
    const location = entry.match(/<loc>([^<]+)<\/loc>/)?.[1];
    const url = new URL(location);
    assert.equal(url.origin, ORIGIN);
    assert.equal(url.search, "");
    assert.equal(url.hash, "");
    assert.ok(PUBLIC_ROUTES.includes(url.pathname), `intended public route ${url.pathname}`);
    assert.equal(PAGE_METADATA[url.pathname].private, undefined);
    const lastmod = entry.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
    if (lastmod) {
      assert.match(lastmod, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(new Date(lastmod).toISOString().slice(0, 10), lastmod);
      assert.ok(new Date(lastmod).getTime() <= Date.now(), "lastmod is not in the future");
    }
    assert.match(entry, /<changefreq>monthly<\/changefreq>/);
    urls.push(location);
  }
  assert.equal(new Set(urls).size, urls.length, "no duplicate sitemap URLs");
  assert.deepEqual(urls.sort(), PUBLIC_ROUTES.map((path) => `${ORIGIN}${path}`).sort());
});

test("Netlify retains vite build, exact static pages, legacy assets, and true 404", async () => {
  const config = await read("netlify.toml");
  assert.match(config, /\[build\][\s\S]*command = "npm run build"[\s\S]*publish = "dist"/);
  assert.doesNotMatch(config, /^\s*VITE_API_BASE_URL\s*=/m);
  assert.match(config, /\[build\.processing\.html\]\s+pretty_urls = false/);
  assert.doesNotMatch(config, /\[\[redirects\]\]/, "one authoritative generated routing file");
  const redirects = (await read("public/_redirects")).trim().split("\n");
  for (const path of Object.keys(PAGE_METADATA)) assert.ok(redirects.includes(`${path} /${pageFile(path)} ${path === "/" ? "200" : "200!"}`), path);
  assert.ok(redirects.includes("/connect /connect.html 200!"));
  assert.ok(redirects.includes("/musicguard /provenance 301"));
  assert.ok(redirects.includes("/custos /custody 301"));
  assert.ok(redirects.includes("/* /404.html 404"));
  assert.equal(redirects.some((line) => /^\/\*\s+\/index\.html\s+200$/.test(line)), false);
  assert.equal(JSON.parse(await read("package.json")).scripts.build, "vite build");
  const vite = await read("vite.config.js");
  assert.match(vite, /main: "index\.html", harmony: "harmony\.html"/);
  assert.match(vite, /application\/wasm/);
  assert.doesNotMatch(vite, /VITE_API_BASE_URL|puppeteer|playwright/);
});
